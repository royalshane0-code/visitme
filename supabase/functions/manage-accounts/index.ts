import { createClient } from "npm:@supabase/supabase-js@2";

type StorageCleanupClient = {
  storage: {
    from: (bucket: string) => {
      list: (path: string, options: { limit: number; offset: number }) => Promise<{
        data: Array<{ id: string | null; name: string }> | null;
        error: { message: string } | null;
      }>;
      remove: (paths: string[]) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
  };
};

const allowedOrigins = new Set([
  "https://visitme-7sy3.onrender.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(origin: string | null) {
  const permitted = origin && allowedOrigins.has(origin) ? origin : "https://visitme-7sy3.onrender.com";
  return {
    "Access-Control-Allow-Origin": permitted,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function respond(origin: string | null, body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

function readRecentAuthTime(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
    return typeof claims.auth_time === "number" ? claims.auth_time : null;
  } catch {
    return null;
  }
}

async function removePersonalImages(admin: StorageCleanupClient, userId: string) {
  for (const bucket of ["avatars", "profile-covers"]) {
    const paths: string[] = [];
    let offset = 0;
    while (true) {
      const { data: files, error: listError } = await admin.storage.from(bucket).list(userId, { limit: 1000, offset });
      if (listError) throw new Error("Your profile images could not be securely prepared for account deletion.");
      const page = files ?? [];
      paths.push(...page.filter((file) => Boolean(file.id) && Boolean(file.name)).map((file) => userId + "/" + file.name));
      if (page.length < 1000) break;
      offset += page.length;
    }
    if (paths.length) {
      const { error: removeError } = await admin.storage.from(bucket).remove(paths);
      if (removeError) throw new Error("Your profile images could not be securely removed. Your account has not been deleted.");
    }
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return respond(origin, { error: "Method not allowed." }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond(origin, { error: "Please sign in again." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!anonKey) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
      anonKey = keys.default ?? Object.values(keys)[0] as string | undefined;
    } catch { anonKey = undefined; }
  }
  let serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      serviceKey = keys.default ?? Object.values(keys)[0] as string | undefined;
    } catch { serviceKey = undefined; }
  }
  if (!supabaseUrl || !anonKey || !serviceKey) return respond(origin, { error: "Account safety is temporarily unavailable." }, 503);

  const token = authorization.slice("Bearer ".length);
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return respond(origin, { error: "Your session could not be verified. Please sign in again." }, 401);
    const actor = authData.user;
    const payload = await req.json();
    const action = payload?.action;

    if (action === "self-delete") {
      if (payload?.confirmation !== "DELETE MY ACCOUNT") {
        return respond(origin, { error: "The confirmation phrase did not match." }, 400);
      }
      const authTime = readRecentAuthTime(token);
      if (!authTime || Date.now() / 1000 - authTime > 10 * 60) {
        return respond(origin, { error: "For your protection, sign out and sign back in before deleting your account." }, 401);
      }
      await removePersonalImages(admin, actor.id);
      const { error: storageOwnershipError } = await admin.rpc('release_visitme_storage_ownership', { _target_user_id: actor.id });
      if (storageOwnershipError) return respond(origin, { error: 'Shared media ownership could not be safely released. Your account has not been deleted.' }, 503);
      const { error: deleteError } = await admin.auth.admin.deleteUser(actor.id);
      if (deleteError) return respond(origin, { error: "Your account could not be deleted. Please contact support before trying again." }, 500);
      return respond(origin, { success: true, message: "Your account and private profile information have been deleted. Your shared posts, comments and conversation history remain with an anonymous author." });
    }

    const { data: isAdmin, error: roleError } = await userClient.rpc("is_visitme_admin");
    if (action === "suspend") {
      const { data: canEnforceAccount, error: permissionError } = await userClient.rpc(
        "has_report_moderator_permission", { _permission: "enforce_account" },
      );
      if (permissionError || canEnforceAccount !== true) {
        return respond(origin, { error: "Account-enforcement permission is required." }, 403);
      }
    } else if (roleError || isAdmin !== true) {
      return respond(origin, { error: "Administrator access is required." }, 403);
    }

    if (action === "list-users") {
      const rawQuery = typeof payload?.query === "string" ? payload.query.trim() : "";
      if (rawQuery.length < 2) return respond(origin, { error: "Enter at least two characters to search members." }, 400);
      const term = rawQuery.replace(/[,%()]/g, " ").trim();
      const [profileMatches, authUsers] = await Promise.all([
        admin.from("profiles").select("id, display_name, username").or(`display_name.ilike.%${term}%,username.ilike.%${term}%`).limit(20),
        admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);
      if (profileMatches.error || authUsers.error) return respond(origin, { error: "Member records could not be searched." }, 503);
      const emailMatches = authUsers.data.users.filter((item) => item.email?.toLowerCase().includes(rawQuery.toLowerCase()));
      const ids = [...new Set([...(profileMatches.data ?? []).map((item) => item.id), ...emailMatches.map((item) => item.id)])].slice(0, 20);
      const profiles = ids.length
        ? await admin.from("profiles").select("id, display_name, username").in("id", ids)
        : { data: [], error: null };
      if (profiles.error) return respond(origin, { error: "Member profiles could not be loaded." }, 503);
      const profileById = new Map((profiles.data ?? []).map((item) => [item.id, item]));
      const emailById = new Map(authUsers.data.users.map((item) => [item.id, item.email ?? null]));
      const results = ids.map((id) => ({
        id,
        email: emailById.get(id) ?? null,
        display_name: profileById.get(id)?.display_name ?? "VISITME member",
        username: profileById.get(id)?.username ?? null,
      }));
      return respond(origin, { users: results });
    }

    const targetUserId = typeof payload?.target_user_id === "string" ? payload.target_user_id : "";
    const reason = typeof payload?.reason === "string" ? payload.reason.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)) {
      return respond(origin, { error: "Choose a valid member account." }, 400);
    }
    if (reason.length < 8 || reason.length > 1000) return respond(origin, { error: "Provide an administrative reason of at least 8 characters." }, 400);

    const { data: targetIsAdmin, error: targetRoleError } = await admin.rpc("is_visitme_admin_target", { _target_user_id: targetUserId });
    if (targetRoleError) return respond(origin, { error: "The target account role could not be verified. No action was taken." }, 503);
    if (targetIsAdmin === true) return respond(origin, { error: "Administrator accounts are protected from suspension or deletion through this tool." }, 403);
    if (action === "suspend" && targetUserId === actor.id) {
      return respond(origin, { error: "You cannot suspend your own account through moderator enforcement." }, 400);
    }
    if (action === "suspend" && isAdmin !== true) {
      const { data: moderatorRows, error: moderatorRowsError } = await admin.rpc("list_report_moderators");
      if (moderatorRowsError) return respond(origin, { error: "Moderator protection could not be checked. No suspension was applied." }, 503);
      const targetIsModerator = (moderatorRows ?? []).some((row: { user_id: string; is_active: boolean }) =>
        row.user_id === targetUserId && row.is_active === true);
      if (targetIsModerator) return respond(origin, { error: "A moderator account cannot be suspended by another moderator. An administrator must review this action." }, 403);
    }

    if (action === "suspend") {
      const duration = payload?.duration === "24h" || payload?.duration === "168h" || payload?.duration === "720h" || payload?.duration === "876000h"
        ? payload.duration
        : "720h";
      const { error: initialAuditError } = await admin.rpc("record_visitme_admin_audit", {
        _actor_id: actor.id, _target_user_id: targetUserId, _action: "suspend", _reason: reason,
        _details: { duration, phase: "requested" },
      });
      if (initialAuditError) return respond(origin, { error: "The moderation audit service is unavailable. No action was taken." }, 503);
      const { error: databaseSuspensionError } = await admin.rpc("set_visitme_suspension", {
        _target_user_id: targetUserId,
        _duration: duration,
        _actor_id: actor.id,
        _reason: reason,
      });
      if (databaseSuspensionError) return respond(origin, { error: "The account suspension could not be enforced across the app. No Auth ban was applied." }, 503);
      const { error: suspendError } = await admin.auth.admin.updateUserById(targetUserId, { ban_duration: duration });
      if (suspendError) return respond(origin, { error: "The account is blocked from app data immediately. The Auth sign-in ban needs administrator attention." }, 500);
      const { error: completionAuditError } = await admin.rpc("record_visitme_admin_audit", {
        _actor_id: actor.id, _target_user_id: targetUserId, _action: "suspend", _reason: reason,
        _details: { duration, phase: "completed" },
      });
      if (completionAuditError) return respond(origin, { error: "The account was suspended. Its initial audit entry was saved, but the completion entry needs attention." }, 503);
      return respond(origin, { success: true, message: "The account has been suspended and both audit entries recorded." });
    }

    if (action === "delete") {
      if (targetUserId === actor.id) return respond(origin, { error: "Use the personal account deletion flow to delete your own account." }, 400);
      const { error: initialAuditError } = await admin.rpc("record_visitme_admin_audit", {
        _actor_id: actor.id, _target_user_id: targetUserId, _action: "delete", _reason: reason,
        _details: { phase: "requested" },
      });
      if (initialAuditError) return respond(origin, { error: "The moderation audit service is unavailable. No action was taken." }, 503);
      await removePersonalImages(admin, targetUserId);
      const { error: storageOwnershipError } = await admin.rpc('release_visitme_storage_ownership', { _target_user_id: targetUserId });
      if (storageOwnershipError) return respond(origin, { error: 'Shared media ownership could not be safely released. The account has not been deleted.' }, 503);
      const { error: deleteError } = await admin.auth.admin.deleteUser(targetUserId);
      if (deleteError) return respond(origin, { error: "The deletion failed. The attempted action remains in the audit log." }, 500);
      const { error: completionAuditError } = await admin.rpc("record_visitme_admin_audit", {
        _actor_id: actor.id, _target_user_id: targetUserId, _action: "delete", _reason: reason,
        _details: { phase: "completed" },
      });
      if (completionAuditError) return respond(origin, { error: "The account was deleted. Its initial audit entry was saved, but the completion entry needs attention." }, 503);
      return respond(origin, { success: true, message: "The account was deleted and both audit entries recorded." });
    }

    return respond(origin, { error: "Choose a supported account action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Account safety encountered an unexpected error.";
    return respond(origin, { error: message }, 500);
  }
});
