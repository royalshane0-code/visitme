import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://visitme-7sy3.onrender.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const categories = new Set([
  "harassment", "bullying", "hate", "threats", "sexual_exploitation",
  "scam_or_fraud", "impersonation", "spam", "privacy_violation",
  "unsafe_content", "other",
]);
const targetTypes = new Set(["member", "post", "comment", "message"]);
type TargetType = "member" | "post" | "comment" | "message";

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
function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return respond(origin, { error: "Method not allowed." }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond(origin, { error: "Please sign in to continue." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return respond(origin, { error: "Reporting is temporarily unavailable." }, 503);

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const token = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return respond(origin, { error: "Your session could not be verified. Please sign in again." }, 401);
    const actor = authData.user;
    const { data: activeProfile, error: activeProfileError } = await userClient
      .from("profiles").select("id").eq("id", actor.id).maybeSingle();
    if (activeProfileError) return respond(origin, { error: "Your account status could not be verified. Please retry." }, 503);
    if (!activeProfile) return respond(origin, { error: "This account is suspended or no longer active." }, 403);

    const payload = await req.json();
    const action = cleanText(payload?.action, 40);

    const requirePermission = async (permission: string) => {
      const { data, error } = await userClient.rpc("has_report_moderator_permission", { _permission: permission });
      if (error || data !== true) throw Object.assign(new Error("You do not have permission to perform this safety action."), { status: 403 });
    };

    if (action === "submit-report") {
      const targetType = cleanText(payload?.target_type, 20) as TargetType;
      const targetId = payload?.target_id;
      const category = cleanText(payload?.category, 80);
      const details = cleanText(payload?.details, 2000);
      const requestId = payload?.request_id;
      if (!targetTypes.has(targetType) || !isUuid(targetId) || !categories.has(category) || !isUuid(requestId)) {
        return respond(origin, { error: "Choose a valid report target and reason." }, 400);
      }
      if (details.length > 2000) return respond(origin, { error: "Report details are too long." }, 400);

      let evidence: Record<string, unknown>;
      let reportedUserId: string | null = null;
      let postId: string | null = null;
      let commentId: string | null = null;

      if (targetType === "member") {
        if (targetId === actor.id) return respond(origin, { error: "You cannot report your own account." }, 400);
        const { data, error } = await admin.from("profiles").select("id,display_name,username").eq("id", targetId).maybeSingle();
        if (error || !data) return respond(origin, { error: "That member could not be found." }, 404);
        reportedUserId = data.id;
        evidence = { member_id: data.id, display_name: data.display_name, username: data.username };
      } else if (targetType === "post") {
        const { data, error } = await userClient.from("posts").select("id,author_id,body,category,created_at").eq("id", targetId).maybeSingle();
        if (error || !data) return respond(origin, { error: "That post is unavailable or you do not have access to it." }, 404);
        if (data.author_id === actor.id) return respond(origin, { error: "You cannot report your own post." }, 400);
        postId = data.id;
        reportedUserId = data.author_id;
        evidence = { post_id: data.id, author_id: data.author_id, body: data.body, category: data.category, created_at: data.created_at };
      } else if (targetType === "comment") {
        const { data, error } = await userClient.from("comments").select("id,author_id,post_id,body,created_at").eq("id", targetId).maybeSingle();
        if (error || !data) return respond(origin, { error: "That comment is unavailable or you do not have access to it." }, 404);
        if (data.author_id === actor.id) return respond(origin, { error: "You cannot report your own comment." }, 400);
        commentId = data.id;
        postId = data.post_id;
        reportedUserId = data.author_id;
        evidence = { comment_id: data.id, post_id: data.post_id, author_id: data.author_id, body: data.body, created_at: data.created_at };
      } else {
        // A private message is examined only after the reporter selects it.
        // RLS on the caller's client proves conversation membership. Only this
        // message is snapshotted; no conversation transcript is collected.
        const { data, error } = await userClient.from("messages")
          .select("id,sender_id,conversation_id,body,created_at")
          .eq("id", targetId).maybeSingle();
        if (error || !data) return respond(origin, { error: "That message is unavailable or you are not a participant." }, 404);
        if (data.sender_id === actor.id) return respond(origin, { error: "You cannot report your own message." }, 400);
        reportedUserId = data.sender_id;
        evidence = { message_id: data.id, sender_id: data.sender_id, conversation_id: data.conversation_id, body: data.body, created_at: data.created_at };
      }

      const { data: previousReport, error: previousError } = await admin.from("reports")
        .select("id,status,created_at,target_id,target_type,category").eq("reporter_id", actor.id).eq("request_id", requestId).maybeSingle();
      if (previousError) return respond(origin, { error: "Your report could not be confirmed. Please retry." }, 503);
      if (previousReport && (previousReport.target_id !== targetId || previousReport.target_type !== targetType || previousReport.category !== category)) {
        return respond(origin, { error: "That request reference is already associated with a different report." }, 409);
      }
      let savedReport = previousReport;
      if (!savedReport) {
        const { data: allowed, error: limitError } = await admin.rpc("consume_report_submission_slot", { _reporter_id: actor.id, _request_id: requestId });
        if (limitError) return respond(origin, { error: "The reporting safety limit could not be checked. Please try again." }, 503);
        if (allowed !== true) return respond(origin, { error: "You have submitted several reports recently. Please wait a few minutes before trying again." }, 429);

        const { data: report, error: insertError } = await admin.from("reports").insert({
          reporter_id: actor.id, reported_user_id: reportedUserId, post_id: postId, comment_id: commentId,
          target_type: targetType, target_id: targetId, category, reason: category,
          details, request_id: requestId, status: "open",
        }).select("id,status,created_at,target_id,target_type,category").single();

        if (insertError?.code === "23505") {
          const { data: existing, error: existingError } = await admin.from("reports")
            .select("id,status,created_at,target_id,target_type,category").eq("reporter_id", actor.id).eq("request_id", requestId).maybeSingle();
          if (existingError || !existing) return respond(origin, { error: "Your report could not be confirmed. Please retry." }, 503);
          if (existing.target_id !== targetId || existing.target_type !== targetType || existing.category !== category) {
            return respond(origin, { error: "That request reference is already associated with a different report." }, 409);
          }
          savedReport = existing;
        } else if (insertError || !report) {
          return respond(origin, { error: "Your report could not be saved. Please try again." }, 503);
        } else {
          savedReport = report;
        }
      }

      if (!savedReport) return respond(origin, { error: "Your report could not be confirmed. Please retry." }, 503);
      const evidenceResult = await admin.rpc("record_report_evidence", {
        _report_id: savedReport.id, _evidence_type: "content_snapshot", _source_type: targetType,
        _source_id: targetId, _snapshot: evidence, _captured_by: actor.id,
      });
      if (evidenceResult.error && evidenceResult.error.code !== "23505") {
        return respond(origin, { error: "The report was saved, but its evidence could not be secured. Please contact support with the report reference." }, 503);
      }
      const eventResult = await admin.rpc("record_report_case_event", {
        _report_id: savedReport.id, _actor_id: actor.id, _event_type: "submitted",
        _to_status: "open", _details: { target_type: targetType, category },
      });
      if (eventResult.error && eventResult.error.code !== "23505") {
        return respond(origin, { error: "The report was saved, but its audit record needs administrator attention." }, 503);
      }
      const notificationResult = await admin.rpc("notify_report_case_created", { _report_id: savedReport.id });
      if (notificationResult.error) {
        return respond(origin, { error: "Your report was saved, but moderator notification could not be confirmed. Please retry safely." }, 503);
      }
      return respond(origin, { success: true, report: savedReport });
    }

    if (action === "submit-appeal") {
      const reportId = payload?.report_id;
      const grounds = cleanText(payload?.grounds, 4000);
      if (!isUuid(reportId) || grounds.length < 20) return respond(origin, { error: "Please provide at least 20 characters explaining your appeal." }, 400);
      const { data: report, error: reportError } = await admin.from("reports")
        .select("id,reporter_id,reported_user_id,status").eq("id", reportId).maybeSingle();
      if (reportError || !report) return respond(origin, { error: "That case could not be found." }, 404);
      if (report.reporter_id !== actor.id && report.reported_user_id !== actor.id) {
        return respond(origin, { error: "You are not a participant in this case." }, 403);
      }
      if (!["resolved", "dismissed"].includes(report.status)) return respond(origin, { error: "This case must have a decision before it can be appealed." }, 409);
      const { data, error } = await admin.rpc("submit_report_appeal", {
        _report_id: reportId, _appellant_id: actor.id, _grounds: grounds,
      });
      if (error) return respond(origin, { error: error.code === "23505" ? "An appeal is already pending for this case." : "Your appeal could not be submitted." }, 409);
      const appeal = Array.isArray(data) ? data[0] : data;
      return respond(origin, { success: true, appeal });
    }

    if (action === "list-cases") {
      await requirePermission("case_view");
      const status = cleanText(payload?.status, 20);
      let query = admin.from("reports").select("*").order("created_at", { ascending: false }).limit(100);
      if (["open", "reviewing", "resolved", "dismissed"].includes(status)) query = query.eq("status", status);
      const { data, error } = await query;
      if (error) return respond(origin, { error: "The report queue could not be loaded." }, 503);
      return respond(origin, { cases: data ?? [] });
    }

    if (action === "get-case") {
      await requirePermission("case_view");
      await requirePermission("appeal_view");
      const reportId = payload?.report_id;
      if (!isUuid(reportId)) return respond(origin, { error: "Choose a valid case." }, 400);
      const { data: report, error } = await admin.from("reports").select("*").eq("id", reportId).maybeSingle();
      if (error || !report) return respond(origin, { error: "That case could not be found." }, 404);
      const [evidence, events, appeals] = await Promise.all([
        admin.rpc("get_report_case_evidence", { _report_id: reportId }),
        admin.rpc("get_report_case_events", { _report_id: reportId }),
        admin.rpc("list_report_appeals", { _report_id: reportId }),
      ]);
      if (evidence.error || events.error || appeals.error) return respond(origin, { error: "The case record could not be fully loaded." }, 503);
      return respond(origin, { report, evidence: evidence.data ?? [], events: events.data ?? [], appeals: appeals.data ?? [] });
    }

    if (action === "update-case") {
      await requirePermission("case_decide");
      const reportId = payload?.report_id;
      const nextStatus = cleanText(payload?.status, 20);
      const note = cleanText(payload?.note, 4000);
      const resolutionCode = cleanText(payload?.resolution_code, 80);
      if (!isUuid(reportId) || !["open", "reviewing", "resolved", "dismissed"].includes(nextStatus)) {
        return respond(origin, { error: "Choose a valid case and status." }, 400);
      }
      if (note.length < 8) return respond(origin, { error: "Record a decision note of at least 8 characters." }, 400);
      if (["resolved", "dismissed"].includes(nextStatus) && resolutionCode.length < 2) {
        return respond(origin, { error: "Choose a resolution code before closing the case." }, 400);
      }
      const { data, error } = await admin.rpc("transition_report_case", {
        _report_id: reportId, _actor_id: actor.id, _status: nextStatus,
        _note: note, _resolution_code: resolutionCode || null,
      });
      if (error) return respond(origin, { error: "The case decision could not be saved. Check that it is still open for review." }, 409);
      const result = Array.isArray(data) ? data[0] : data;
      return respond(origin, { success: true, report: result });
    }

    if (action === "list-appeals") {
      await requirePermission("appeal_view");
      const { data, error } = await admin.rpc("list_report_appeals", { _report_id: null });
      if (error) return respond(origin, { error: "The appeal queue could not be loaded." }, 503);
      return respond(origin, { appeals: data ?? [] });
    }

    if (action === "decide-appeal") {
      await requirePermission("appeal_decide");
      const appealId = payload?.appeal_id;
      const decision = cleanText(payload?.decision, 20);
      const reason = cleanText(payload?.reason, 4000);
      if (!isUuid(appealId) || !["accepted", "rejected"].includes(decision) || reason.length < 8) {
        return respond(origin, { error: "Choose a decision and record a reason of at least 8 characters." }, 400);
      }
      const { data, error } = await admin.rpc("decide_report_appeal", {
        _appeal_id: appealId, _decided_by: actor.id, _status: decision, _reason: reason,
      });
      if (error) return respond(origin, { error: "The appeal could not be decided. It may already have been reviewed." }, 409);
      const result = Array.isArray(data) ? data[0] : data;
      return respond(origin, { success: true, appeal: result });
    }

    if (action === "assign-case") {
      await requirePermission("case_assign");
      const reportId = payload?.report_id;
      const moderatorId = payload?.moderator_id;
      const note = cleanText(payload?.note, 1000);
      if (!isUuid(reportId) || !isUuid(moderatorId) || note.length < 8) {
        return respond(origin, { error: "Choose a case, an active moderator and an assignment reason." }, 400);
      }
      const { data, error } = await admin.rpc("assign_report_case", {
        _report_id: reportId, _moderator_id: moderatorId, _actor_id: actor.id, _note: note,
      });
      if (error || data !== true) return respond(origin, { error: "The case could not be assigned. Confirm that the moderator is active." }, 409);
      return respond(origin, { success: true });
    }

    if (action === "search-moderator-candidates") {
      await requirePermission("manage_moderators");
      const query = cleanText(payload?.query, 80);
      if (query.length < 2) return respond(origin, { error: "Enter at least two characters to search members." }, 400);
      const term = query.replace(/[,%()]/g, " ").trim();
      const { data, error } = await admin.from("profiles")
        .select("id,display_name,username")
        .or(`display_name.ilike.%${term}%,username.ilike.%${term}%`)
        .limit(12);
      if (error) return respond(origin, { error: "Moderator candidates could not be searched." }, 503);
      return respond(origin, { members: data ?? [] });
    }

    if (action === "list-moderators") {
      await requirePermission("manage_moderators");
      const { data, error } = await admin.rpc("list_report_moderators");
      if (error) return respond(origin, { error: "Moderator assignments could not be loaded." }, 503);
      return respond(origin, { moderators: data ?? [] });
    }

    if (action === "set-moderator-role") {
      await requirePermission("manage_moderators");
      const targetUserId = payload?.target_user_id;
      const role = cleanText(payload?.role, 40);
      const active = payload?.active === true;
      const reason = cleanText(payload?.reason, 1000);
      if (!isUuid(targetUserId) || (active && !["case_reviewer", "case_lead", "safety_admin"].includes(role)) || reason.length < 8) {
        return respond(origin, { error: "Choose a valid member, moderator role and reason." }, 400);
      }
      if (targetUserId === actor.id) return respond(origin, { error: "You cannot change your own moderator assignment." }, 400);
      const { data, error } = await admin.rpc("set_report_moderator_role", {
        _target_user_id: targetUserId, _role: active ? role : null,
        _active: active, _actor_id: actor.id, _reason: reason,
      });
      if (error || data !== true) return respond(origin, { error: "The moderator role could not be updated." }, 409);
      return respond(origin, { success: true });
    }

    if (action === "apply-enforcement") {
      const reportId = payload?.report_id;
      const enforcement = cleanText(payload?.enforcement, 40);
      const reason = cleanText(payload?.reason, 1000);
      if (!isUuid(reportId) || reason.length < 8) {
        return respond(origin, { error: "Choose a valid case and record an enforcement reason." }, 400);
      }
      const { data: report, error: reportError } = await admin.from("reports")
        .select("id,status,resolution_code,target_type,reported_user_id")
        .eq("id", reportId).maybeSingle();
      if (reportError || !report || report.status !== "resolved" || report.resolution_code !== "policy_violation") {
        return respond(origin, { error: "Enforcement is available only after a confirmed policy-violation decision." }, 409);
      }
      if (enforcement === "hide_content") {
        await requirePermission("enforce_content");
        if (!["post", "comment"].includes(report.target_type)) {
          return respond(origin, { error: "This target type cannot currently be hidden through case enforcement." }, 400);
        }
        const { data, error } = await admin.rpc("apply_report_content_enforcement", {
          _report_id: reportId, _actor_id: actor.id, _note: reason,
        });
        if (error || data !== true) return respond(origin, { error: "The reported content could not be hidden. No deletion was performed." }, 409);
        return respond(origin, { success: true, enforcement: "content_hidden" });
      }
      if (enforcement === "suspend_account") {
        await requirePermission("enforce_account");
        if (!report.reported_user_id) return respond(origin, { error: "This case has no active reported account to suspend." }, 409);
        const duration = ["24h", "168h", "720h", "876000h"].includes(payload?.duration) ? payload.duration : "168h";
        const response = await fetch(`${supabaseUrl}/functions/v1/manage-accounts`, {
          method: "POST",
          headers: { Authorization: authorization, apikey: anonKey, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "suspend", target_user_id: report.reported_user_id, reason, duration }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result?.success !== true) {
          return respond(origin, { error: result?.error || "The account suspension could not be completed." }, response.status || 503);
        }
        const eventResult = await admin.rpc("record_report_case_event", {
          _report_id: reportId, _actor_id: actor.id, _event_type: "enforcement_applied",
          _details: { action: "account_suspended", duration },
        });
        if (eventResult.error) return respond(origin, { error: "The account was suspended, but the case enforcement audit needs administrator attention." }, 503);
        return respond(origin, { success: true, enforcement: "account_suspended" });
      }
      return respond(origin, { error: "Choose a supported enforcement action." }, 400);
    }

    return respond(origin, { error: "Choose a supported reporting action." }, 400);
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status: number }).status) : 500;
    return respond(origin, { error: status === 403 ? "Administrator access is required." : "The reporting workflow encountered an unexpected error." }, status);
  }
});
