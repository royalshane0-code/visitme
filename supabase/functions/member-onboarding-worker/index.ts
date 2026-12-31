import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type QueueEvent = {
  event_id: string;
  user_id: string;
  attempt_count: number;
  contact_synced_at: string | null;
  welcome_send_started_at: string | null;
  lock_token: string;
};

type EventStatus =
  | "processing"
  | "retry"
  | "contact_synced"
  | "sent"
  | "dead"
  | "review";

type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; display_name: string | null };
        Insert: { id?: string; display_name?: string | null };
        Update: { display_name?: string | null };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      claim_member_onboarding_events: {
        Args: { p_limit?: number; p_include_welcome?: boolean };
        Returns: QueueEvent[];
      };
      update_member_onboarding_event: {
        Args: {
          p_event_id: string;
          p_lock_token: string;
          p_status: EventStatus;
          p_error_code?: string | null;
          p_retry_after_seconds?: number | null;
          p_contact_synced?: boolean;
          p_welcome_send_started?: boolean;
          p_mark_sent?: boolean;
        };
        Returns: boolean;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

type AdminClient = SupabaseClient<Database>;

const MAX_ATTEMPTS = 8;

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) {
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return difference === 0;
}

function retryDelaySeconds(attempt: number): number {
  const safe = Math.max(1, Math.min(attempt, MAX_ATTEMPTS));
  return Math.min(21_600, 60 * 2 ** (safe - 1));
}

function safeCode(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 64) || "worker_error";
}

function validGoogleEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "script.google.com" &&
      url.port === "" &&
      /^\/macros\/s\/[^/]+\/exec$/.test(url.pathname) &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

async function updateEvent(
  admin: AdminClient,
  event: QueueEvent,
  status: EventStatus,
  options: {
    errorCode?: string | null;
    retryAfterSeconds?: number;
    contactSynced?: boolean;
    welcomeSendStarted?: boolean;
    markSent?: boolean;
  } = {},
): Promise<boolean> {
  const { data, error } = await admin.rpc("update_member_onboarding_event", {
    p_event_id: event.event_id,
    p_lock_token: event.lock_token,
    p_status: status,
    p_error_code: options.errorCode ?? null,
    p_retry_after_seconds: options.retryAfterSeconds ?? null,
    p_contact_synced: options.contactSynced ?? false,
    p_welcome_send_started: options.welcomeSendStarted ?? false,
    p_mark_sent: options.markSent ?? false,
  });
  if (error) throw new Error("queue_update_failed");
  return data === true;
}

async function failEvent(
  admin: AdminClient,
  event: QueueEvent,
  counts: Record<string, number>,
  code: string,
  classification: "retry" | "review" | "dead",
): Promise<void> {
  if (classification === "retry" && event.attempt_count < MAX_ATTEMPTS) {
    const ok = await updateEvent(admin, event, "retry", {
      errorCode: safeCode(code),
      retryAfterSeconds: Math.min(180, retryDelaySeconds(event.attempt_count)),
    });
    if (ok) counts.retry++;
    else counts.lock_lost++;
    return;
  }
  const finalStatus = classification === "dead" ? "dead" : "review";
  const ok = await updateEvent(admin, event, finalStatus, {
    errorCode: safeCode(code),
  });
  if (ok) counts[finalStatus]++;
  else counts.lock_lost++;
}

async function processEvent(
  admin: AdminClient,
  event: QueueEvent,
  config: { googleUrl: string; bridgeToken: string },
  counts: Record<string, number>,
): Promise<void> {
  try {
    const { data: authData, error: authError } =
      await admin.auth.admin.getUserById(event.user_id);
    if (authError) {
      await failEvent(admin, event, counts, "auth_lookup_failed", "retry");
      return;
    }

    const user = authData.user;
    if (!user?.email || !(user.email_confirmed_at ?? user.confirmed_at)) {
      await failEvent(admin, event, counts, "confirmed_member_missing", "dead");
      return;
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", event.user_id)
      .maybeSingle();

    if (profileError) {
      await failEvent(admin, event, counts, "profile_lookup_failed", "retry");
      return;
    }

    const displayName = typeof profile?.display_name === "string"
      ? profile.display_name.trim().slice(0, 80)
      : "";

    // The former first stage only synchronized a contact to Brevo. That
    // external audience is not used by the Google welcome-email bridge.
    // Preserve the existing two-stage queue contract by completing that
    // stage without an external side effect.
    if (!event.contact_synced_at) {
      const advanced = await updateEvent(admin, event, "contact_synced", {
        contactSynced: true,
      });
      if (advanced) counts.legacy_contact_stage_skipped++;
      else counts.lock_lost++;
      return;
    }

    // Preserve the durable marker before attempting delivery. The Apps Script
    // endpoint deduplicates by event_id, so retries after an uncertain response
    // safely receive duplicate:true once the send has been recorded.
    if (!event.welcome_send_started_at) {
      const marked = await updateEvent(admin, event, "processing", {
        welcomeSendStarted: true,
      });
      if (!marked) {
        counts.lock_lost++;
        return;
      }
    }

    let response: Response;
    try {
      response = await fetch(config.googleUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token: config.bridgeToken,
          event_id: event.event_id,
          email: user.email,
          display_name: displayName || "there",
        }),
        redirect: "follow",
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      await failEvent(
        admin,
        event,
        counts,
        "google_bridge_network_error",
        "retry",
      );
      return;
    }

    let payload: Record<string, unknown> | null = null;
    try {
      const parsed = await response.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      payload = null;
    }

    if (response.ok && payload?.ok === true &&
      (payload.sent === true || payload.duplicate === true)) {
      const markedSent = await updateEvent(admin, event, "sent", {
        markSent: true,
      });
      if (markedSent) {
        counts.welcome_sent_or_previously_sent++;
      } else {
        counts.lock_lost++;
      }
      return;
    }

    if (payload?.error === "Unauthorized" ||
      payload?.error === "Bridge not configured") {
      await failEvent(
        admin,
        event,
        counts,
        "google_bridge_configuration_error",
        "review",
      );
      return;
    }

    if (payload?.error === "Invalid recipient address" ||
      payload?.error === "Invalid event ID") {
      await failEvent(
        admin,
        event,
        counts,
        "google_bridge_rejected_payload",
        "dead",
      );
      return;
    }

    if (response.status === 429 || response.status >= 500 ||
      !response.ok || !payload) {
      await failEvent(
        admin,
        event,
        counts,
        "google_bridge_delivery_failed",
        "retry",
      );
      return;
    }

    await failEvent(
      admin,
      event,
      counts,
      "google_bridge_unexpected_response",
      "review",
    );
  } catch {
    // Never log recipient data, tokens, or raw provider responses.
    const ok = await updateEvent(
      admin,
      event,
      event.welcome_send_started_at ? "review" : "retry",
      {
        errorCode: event.welcome_send_started_at
          ? "google_bridge_outcome_uncertain"
          : "worker_unexpected_error",
        ...(!event.welcome_send_started_at
          ? { retryAfterSeconds: retryDelaySeconds(event.attempt_count) }
          : {}),
      },
    );
    if (ok) {
      if (event.welcome_send_started_at) counts.review++;
      else counts.retry++;
    } else {
      counts.lock_lost++;
    }
  }
}

async function handleRequest(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "POST required." }, 405);

  const expectedToken = Deno.env.get("ONBOARDING_WORKER_TOKEN") ?? "";
  const suppliedToken = req.headers.get("x-onboarding-worker-token") ?? "";
  if (!expectedToken || !constantTimeEqual(expectedToken, suppliedToken)) {
    return json({ error: "Unauthorized." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  let serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceRoleKey) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      serviceRoleKey = typeof keys.default === "string" ? keys.default : "";
    } catch {
      serviceRoleKey = "";
    }
  }

  const googleUrl = Deno.env.get("GOOGLE_APPS_SCRIPT_URL") ?? "";
  const bridgeToken = Deno.env.get("GOOGLE_BRIDGE_TOKEN") ?? "";

  if (!supabaseUrl || !serviceRoleKey || !expectedToken) {
    return json({ error: "Worker configuration is incomplete." }, 503);
  }
  if (!validGoogleEndpoint(googleUrl) || bridgeToken.length < 32) {
    return json({ error: "Google bridge configuration is incomplete." }, 503);
  }

  const admin = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: events, error: claimError } = await admin.rpc(
    "claim_member_onboarding_events",
    { p_limit: 5, p_include_welcome: true },
  );
  if (claimError) return json({ error: "Could not claim onboarding events." }, 500);

  const counts: Record<string, number> = {
    claimed: events?.length ?? 0,
    legacy_contact_stage_skipped: 0,
    welcome_sent_or_previously_sent: 0,
    retry: 0,
    dead: 0,
    review: 0,
    lock_lost: 0,
  };

  for (const event of (events ?? []) as QueueEvent[]) {
    await processEvent(admin, event, { googleUrl, bridgeToken }, counts);
  }

  return json({ ok: true, counts });
}

if (import.meta.main) {
  Deno.serve(handleRequest);
}
