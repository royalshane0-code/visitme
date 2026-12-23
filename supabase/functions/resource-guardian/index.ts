import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const BUCKETS = ["avatars", "profile-covers", "post-media", "group-media", "message-attachments"];
const GRACE_DAYS = 7;
const ABANDONED_UPLOAD_HOURS = 24;
const PAGE_SIZE = 100;
const MAX_OBJECTS_PER_BUCKET = 20_000;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Standalone Edge Function queries a small dynamic set of tables without importing the app schema.
type AdminClient = SupabaseClient<any, "public", "public", any, any>;

type ObjectEntry = {
  name: string;
  id?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string | null;
  updated_at?: string | null;
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function normalizeStoragePath(value: string): string | null {
  let raw = value.trim();
  if (!raw) return null;

  try {
    if (/^https?:\/\//i.test(raw)) {
      const url = new URL(raw);
      const segments = url.pathname.split("/").filter(Boolean).map(segment => {
        try { return decodeURIComponent(segment); } catch { return segment; }
      });
      const objectIndex = segments.findIndex(segment => segment === "object");
      if (objectIndex >= 0 && ["public", "sign", "authenticated"].includes(segments[objectIndex + 1] ?? "")) {
        raw = segments.slice(objectIndex + 3).join("/");
      } else {
        raw = segments.join("/");
      }
    } else {
      raw = raw.split("/").map(segment => {
        try { return decodeURIComponent(segment); } catch { return segment; }
      }).join("/");
    }
  } catch {
    return null;
  }

  raw = raw.replace(/^\/+/, "");
  const firstSegment = raw.split("/", 1)[0];
  if (BUCKETS.includes(firstSegment)) raw = raw.slice(firstSegment.length + 1);
  return raw || null;
}

function addPath(set: Set<string>, value: unknown) {
  if (typeof value !== "string") return;
  const normalized = normalizeStoragePath(value);
  if (normalized) set.add(normalized);
}

async function readReferences(admin: AdminClient) {
  const refs = new Set<string>();
  const readTable = async (table: string, columns: string, consume: (row: Record<string, unknown>) => void) => {
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await admin.from(table).select(columns).range(offset, offset + pageSize - 1);
      if (error) throw new Error(`${table} reference scan failed: ${error.message}`);
      const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
      for (const row of rows) consume(row);
      if (rows.length < pageSize) break;
    }
  };
  // A failed or partial reference scan must stop the entire cleanup run.
  await readTable("profiles", "avatar_path,cover_path", row => {
    addPath(refs, row.avatar_path); addPath(refs, row.cover_path);
  });
  await readTable("post_media", "bucket_id,object_path", row => addPath(refs, row.object_path));
  await readTable("messages", "attachment_path", row => addPath(refs, row.attachment_path));
  await readTable("community_groups", "cover_image_path", row => addPath(refs, row.cover_image_path));
  await readTable("places", "cover_image_path", row => addPath(refs, row.cover_image_path));
  return refs;
}

async function listAllObjects(admin: AdminClient, bucket: string) {
  const found: Array<{ path: string; entry: ObjectEntry }> = [];
  const walk = async (prefix: string): Promise<void> => {
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await admin.storage.from(bucket).list(prefix, {
        limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`Storage listing failed for ${bucket}/${prefix}: ${error.message}`);
      const entries = (data ?? []) as ObjectEntry[];
      for (const entry of entries) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        // Storage folder entries have no object id/metadata; recurse, never ledger folders.
        if (!entry.id && !entry.metadata) await walk(path);
        else found.push({ path, entry });
        if (found.length > MAX_OBJECTS_PER_BUCKET) {
          throw new Error(`Safety limit exceeded in ${bucket}; refusing a partial inventory.`);
        }
      }
      if (entries.length < PAGE_SIZE) break;
    }
  };
  await walk("");
  return found;
}

function ageHours(dateValue: string | null | undefined, now: number) {
  if (!dateValue) return 0;
  const time = Date.parse(dateValue);
  return Number.isFinite(time) ? (now - time) / 3_600_000 : 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST required." }, 405);
  const expected = Deno.env.get("RESOURCE_GUARDIAN_CRON_SECRET");
  const supplied = req.headers.get("x-resource-guardian-token") ?? "";
  if (!expected || !safeEqual(expected, supplied)) return json({ error: "Unauthorized." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      serviceKey = keys.default ?? Object.values(keys)[0] as string | undefined;
    } catch { serviceKey = undefined; }
  }
  if (!supabaseUrl || !serviceKey) return json({ error: "Server configuration is incomplete." }, 503);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const deleteEnabled = Deno.env.get("RESOURCE_GUARDIAN_DELETE_ENABLED") === "true";
  const now = Date.now();
  let runId: string | null = null;

  try {
    const { data: run, error: runError } = await admin.from("resource_guardian_runs")
      .insert({ dry_run: !deleteEnabled }).select("id").single();
    if (runError || !run) throw new Error("Could not open cleanup run ledger: " + (runError?.message ?? "unknown error"));
    runId = run.id;

    // Read every known reference before listing or changing any object.
    const refs = await readReferences(admin);
    const summary = {
      run_id: runId, dry_run: !deleteEnabled, scanned_objects: 0,
      referenced_objects: 0, quarantined_objects: 0, deleted_objects: 0,
      protected_objects: 0, duplicate_groups_reported: 0,
      candidates: [] as Array<{ bucket: string; path: string; state: string; reason: string }>,
    };
    const fingerprints = new Map<string, number>();

    for (const bucket of BUCKETS) {
      const objects = await listAllObjects(admin, bucket);
      summary.scanned_objects += objects.length;
      for (const { path, entry } of objects) {
        const size = Number(entry.metadata?.size ?? 0);
        const etag = String(entry.metadata?.eTag ?? entry.metadata?.etag ?? "");
        if (etag && size > 0) {
          const key = `${size}:${etag}`;
          fingerprints.set(key, (fingerprints.get(key) ?? 0) + 1);
        }
        if (refs.has(path)) {
          summary.referenced_objects++;
          const { error } = await admin.from("resource_guardian_ledger")
            .update({ state: "restored", consecutive_unreferenced_scans: 0, last_checked_at: new Date(now).toISOString(), last_run_id: runId, last_error: null, updated_at: new Date(now).toISOString() })
            .eq("bucket_id", bucket).eq("object_path", path).in("state", ["quarantined", "held", "error"]);
          if (error) throw new Error("Could not restore referenced ledger item: " + error.message);
          continue;
        }

        const createdAt = entry.created_at ?? entry.updated_at ?? null;
        const isStaging = bucket === "post-media" && path.split("/").includes("staging");
        const expirySatisfied = !isStaging || ageHours(createdAt, now) >= ABANDONED_UPLOAD_HOURS;
        if (!expirySatisfied) { summary.protected_objects++; continue; }

        const { data: prior, error: priorError } = await admin.from("resource_guardian_ledger")
          .select("id,state,first_seen_unreferenced_at,last_seen_unreferenced_at,consecutive_unreferenced_scans")
          .eq("bucket_id", bucket).eq("object_path", path).maybeSingle();
        if (priorError) throw new Error("Ledger lookup failed: " + priorError.message);

        const wasQuarantined = prior?.state === "quarantined";
        const nowIso = new Date(now).toISOString();
        // A restored/error/held object starts a fresh quarantine period; old grace time must never carry over.
        const firstSeen = wasQuarantined ? prior.first_seen_unreferenced_at : nowIso;
        // Repeated manual runs on the same day do not count as independent verification scans.
        const previousScanAt = wasQuarantined && prior.last_seen_unreferenced_at
          ? Date.parse(prior.last_seen_unreferenced_at)
          : Number.NaN;
        const independentScan = !wasQuarantined ||
          !Number.isFinite(previousScanAt) ||
          now - previousScanAt >= 24 * 60 * 60 * 1000;
        const scans = wasQuarantined
          ? Number(prior.consecutive_unreferenced_scans ?? 0) + (independentScan ? 1 : 0)
          : 1;
        const lastUnreferencedScanAt = independentScan ? nowIso : prior.last_seen_unreferenced_at;
        const ledgerRow = {
          bucket_id: bucket, object_path: path, object_size: size || null,
          object_etag: etag || null, object_created_at: createdAt,
          first_seen_unreferenced_at: firstSeen, last_seen_unreferenced_at: lastUnreferencedScanAt,
          consecutive_unreferenced_scans: scans, state: "quarantined",
          quarantine_reason: isStaging ? "Unreferenced staging upload exceeded its 24-hour expiry." : "No matching reference exists in the audited VISITME path columns.",
          quarantined_at: wasQuarantined ? undefined : nowIso,
          last_checked_at: new Date(now).toISOString(), last_run_id: runId,
          last_error: null, updated_at: new Date(now).toISOString(),
        };
        const { error: upsertError } = await admin.from("resource_guardian_ledger").upsert(ledgerRow, { onConflict: "bucket_id,object_path" });
        if (upsertError) throw new Error("Could not record cleanup candidate: " + upsertError.message);
        summary.quarantined_objects++;

        const graceElapsed = now - Date.parse(firstSeen) >= GRACE_DAYS * 86_400_000;
        const eligible = deleteEnabled && graceElapsed && scans >= 2 && prior?.state === "quarantined";
        summary.candidates.push({
          bucket, path,
          state: eligible ? "eligible_after_final_reference_check" : "quarantined",
          reason: ledgerRow.quarantine_reason,
        });
        if (!eligible) continue;

        // Final independent reference check immediately before deletion.
        const finalRefs = await readReferences(admin);
        if (finalRefs.has(path)) {
          await admin.from("resource_guardian_ledger").update({
            state: "restored", consecutive_unreferenced_scans: 0,
            last_checked_at: new Date().toISOString(), last_run_id: runId,
            updated_at: new Date().toISOString(),
          }).eq("bucket_id", bucket).eq("object_path", path);
          summary.protected_objects++;
          continue;
        }

        const { error: removeError } = await admin.storage.from(bucket).remove([path]);
        if (removeError) {
          await admin.from("resource_guardian_ledger").update({
            state: "error", last_error: removeError.message, last_run_id: runId,
            updated_at: new Date().toISOString(),
          }).eq("bucket_id", bucket).eq("object_path", path);
          continue;
        }
        await admin.from("resource_guardian_ledger").update({
          state: "deleted", deleted_at: new Date().toISOString(),
          last_checked_at: new Date().toISOString(), last_run_id: runId,
          updated_at: new Date().toISOString(), last_error: null,
        }).eq("bucket_id", bucket).eq("object_path", path);
        summary.deleted_objects++;
      }
    }

    summary.duplicate_groups_reported = [...fingerprints.values()].filter(count => count > 1).length;
    await admin.from("resource_guardian_runs").update({
      status: "completed", completed_at: new Date().toISOString(),
      scanned_objects: summary.scanned_objects, referenced_objects: summary.referenced_objects,
      quarantined_objects: summary.quarantined_objects, deleted_objects: summary.deleted_objects,
      protected_objects: summary.protected_objects,
    }).eq("id", runId);
    return json(summary);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Resource Guardian error.";
    if (runId) await admin.from("resource_guardian_runs").update({
      status: "failed", completed_at: new Date().toISOString(), error_summary: message.slice(0, 1000),
    }).eq("id", runId);
    return json({ error: message, run_id: runId, cleanup_aborted: true }, 500);
  }
});
