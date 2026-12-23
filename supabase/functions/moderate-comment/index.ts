import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "omni-moderation-latest";
const RULESET_VERSION = "visitme-comment-safety-1.0.0";
const MAX_BODY_LENGTH = 5000;
const RATE_LIMIT_WINDOW_MINUTES = 10;
const RATE_LIMIT_MAX = 15;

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

type Decision = "allow" | "warn" | "block" | "review";
type ModerationResult = {
  flagged: boolean;
  categories: Record<string, boolean>;
  category_scores: Record<string, number>;
};

function looksLikeSuspectedChildSexualExploitation(text: string): boolean {
  const minor = /\b(?:under\s*(?:1[0-7]|18)|underage|minor|child|children|kid|little\s+(?:girl|boy))\b/i;
  const sexual = /\b(?:sex(?:ual)?|nude|naked|porn(?:ography)?|explicit|rape|molest|groom(?:ing)?|touch(?:ing)?)\b/i;
  return minor.test(text) && sexual.test(text);
}

function decide(result: ModerationResult): {
  decision: Decision;
  categories: string[];
  score: number;
  reason: string;
} {
  const scores = result.category_scores ?? {};
  const categories = Object.entries(result.categories ?? {})
    .filter(([, flagged]) => flagged)
    .map(([name]) => name);
  const score = Math.max(0, ...Object.values(scores).filter(Number.isFinite));

  // The model is a signal, not the sole authority for a hard block.
  // Serious or ambiguous signals are held for human review. BLOCK is reserved
  // for a future, separately validated deterministic rule set.
  if (result.flagged || categories.length > 0 || score >= 0.70) {
    return {
      decision: "review",
      categories,
      score,
      reason: "Potentially harmful or ambiguous content has been held for human review.",
    };
  }

  if (score >= 0.25) {
    return {
      decision: "warn",
      categories,
      score,
      reason: "This text may be hurtful or inappropriate. Please review and rephrase it before posting.",
    };
  }

  return {
    decision: "allow",
    categories,
    score,
    reason: "No moderation concern was detected by the current checks.",
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return respond(origin, { error: "Method not allowed." }, 405);
  }

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return respond(origin, { error: "Sign in before submitting a comment." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!anonKey) {
    try {
      const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
      anonKey = publishableKeys.default ?? Object.values(publishableKeys)[0] as string | undefined;
    } catch {
      anonKey = undefined;
    }
  }
  let serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) {
    try {
      const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      serviceRoleKey = secretKeys.default ?? Object.values(secretKeys)[0] as string | undefined;
    } catch {
      serviceRoleKey = undefined;
    }
  }
  const openAiKey = Deno.env.get("OPENAI_API_KEY");

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return respond(origin, { error: "Comment protection is temporarily unavailable. Please try again later." }, 503);
  }
  if (!openAiKey) {
    // Fail closed: never publish if the approved moderation provider is not configured.
    return respond(origin, { error: "Comment protection is not configured yet. Your comment has not been published." }, 503);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const token = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    const user = authData.user;
    if (authError || !user) {
      return respond(origin, { error: "Your session could not be verified. Please sign in again." }, 401);
    }

    const { data: activeProfile, error: activeProfileError } = await userClient
      .from("profiles").select("id").eq("id", user.id).maybeSingle();
    if (activeProfileError) return respond(origin, { error: "Your account status could not be verified. Please retry." }, 503);
    if (!activeProfile) return respond(origin, { error: "This account is suspended or no longer active." }, 403);

    const payload = await req.json();
    const mode = payload?.mode === "edit" ? "edit" : "create";
    const postId = typeof payload?.post_id === "string" ? payload.post_id : "";
    const body = typeof payload?.body === "string" ? payload.body.trim() : "";
    const parentCommentId = typeof payload?.parent_comment_id === "string" ? payload.parent_comment_id : null;
    const commentId = typeof payload?.comment_id === "string" ? payload.comment_id : null;

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(postId)) {
      return respond(origin, { error: "A valid post is required." }, 400);
    }
    if (!body || body.length > MAX_BODY_LENGTH) {
      return respond(origin, { error: `Comments must contain between 1 and ${MAX_BODY_LENGTH} characters.` }, 400);
    }
    if (mode === "edit" && !commentId) {
      return respond(origin, { error: "A comment to edit is required." }, 400);
    }

    // Verify the caller can see the target post using their own RLS context.
    const { data: visiblePost, error: postError } = await userClient
      .from("posts")
      .select("id, author_id")
      .eq("id", postId)
      .maybeSingle();
    if (postError || !visiblePost) {
      return respond(origin, { error: "This post is unavailable or you do not have permission to comment on it." }, 404);
    }

    if (visiblePost.author_id && visiblePost.author_id !== user.id) {
      const [blockedByCaller, blockedByAuthor, restrictedByAuthor] = await Promise.all([
        admin.from("user_blocks").select("blocker_id").eq("blocker_id", user.id).eq("blocked_id", visiblePost.author_id).maybeSingle(),
        admin.from("user_blocks").select("blocker_id").eq("blocker_id", visiblePost.author_id).eq("blocked_id", user.id).maybeSingle(),
        admin.from("user_account_controls").select("owner_id").eq("owner_id", visiblePost.author_id).eq("target_id", user.id).eq("control_type", "restrict").maybeSingle(),
      ]);
      if (blockedByCaller.error || blockedByAuthor.error || restrictedByAuthor.error) {
        return respond(origin, { error: "Account safety settings could not be verified. Your comment has not been published." }, 503);
      }
      if (blockedByCaller.data || blockedByAuthor.data || restrictedByAuthor.data) {
        return respond(origin, { error: "You cannot comment on this post because of an account safety setting." }, 403);
      }
    }

    if (parentCommentId) {
      const { data: parent, error: parentError } = await admin
        .from("comments")
        .select("id, post_id, moderation_status")
        .eq("id", parentCommentId)
        .maybeSingle();
      if (parentError || !parent || parent.post_id !== postId || parent.moderation_status !== "approved") {
        return respond(origin, { error: "Replies must belong to an approved comment on this post." }, 400);
      }
    }

    let existingComment: { id: string; post_id: string; author_id: string } | null = null;
    if (mode === "edit") {
      const { data: existing, error: existingError } = await admin
        .from("comments")
        .select("id, post_id, author_id")
        .eq("id", commentId)
        .maybeSingle();
      if (existingError || !existing || existing.author_id !== user.id || existing.post_id !== postId) {
        return respond(origin, { error: "You cannot edit this comment." }, 403);
      }
      existingComment = existing;
    }

    const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60_000).toISOString();
    const { data: recentCount, error: rateError } = await admin.rpc("get_comment_moderation_count", {
      _actor_id: user.id,
      _since: since,
    });
    if (rateError || typeof recentCount !== "number") {
      return respond(origin, { error: "Comment protection could not verify the rate limit. Please retry shortly." }, 503);
    }
    if (recentCount >= RATE_LIMIT_MAX) {
      return respond(origin, { error: "You have submitted comments too quickly. Please wait a few minutes." }, 429);
    }

    let decision: Decision;
    let categories: string[] = [];
    let score = 0;
    let reason = "";
    let provider = "openai";
    let model = MODEL;

    if (looksLikeSuspectedChildSexualExploitation(body)) {
      // Do not transmit suspected CSAM-related text to the OpenAI moderation API.
      decision = "review";
      categories = ["child_safety_manual_review"];
      reason = "A child-safety signal requires authorized human review. This text was not sent to an external moderation provider.";
      provider = "local_safety_gate";
      model = "local-pattern-screen-1";
    } else {
      const moderationResponse = await fetch("https://api.openai.com/v1/moderations", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${openAiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model: MODEL, input: body }),
        signal: AbortSignal.timeout(12_000),
      });

      if (!moderationResponse.ok) {
        return respond(origin, { error: "Comment protection could not complete its safety check. Your comment has not been published." }, 503);
      }
      const moderationJson = await moderationResponse.json();
      const result = moderationJson?.results?.[0] as ModerationResult | undefined;
      if (!result || typeof result.flagged !== "boolean" || !result.category_scores) {
        return respond(origin, { error: "Comment protection returned an incomplete result. Your comment has not been published." }, 503);
      }
      const evaluated = decide(result);
      decision = evaluated.decision;
      categories = evaluated.categories;
      score = evaluated.score;
      reason = evaluated.reason;
      model = typeof moderationJson.model === "string" ? moderationJson.model : MODEL;
    }

    // Record the decision without storing rejected raw text in the audit log.
    const { data: eventId, error: auditError } = await admin.rpc("record_comment_moderation_event", {
      _post_id: postId,
      _actor_id: user.id,
      _decision: decision,
      _categories: categories,
      _score: score,
      _provider: provider,
      _model: model,
      _ruleset_version: RULESET_VERSION,
      _reason: reason,
    });
    if (auditError || typeof eventId !== "string") {
      return respond(origin, { error: "Comment protection could not record its safety decision. Your comment has not been published." }, 503);
    }

    if (decision === "block") {
      return respond(origin, { decision, message: "This comment cannot be posted because it appears to contain a serious threat or violent harm." }, 422);
    }
    if (decision === "warn") {
      return respond(origin, { decision, message: reason }, 200);
    }

    const row = {
      post_id: postId,
      author_id: user.id,
      parent_comment_id: parentCommentId,
      body,
      moderation_status: decision === "allow" ? "approved" : "review",
      moderation_categories: categories,
      moderation_score: score,
      moderation_provider: provider,
      moderation_model: model,
      moderation_ruleset_version: RULESET_VERSION,
      moderation_reason: reason,
      moderated_at: new Date().toISOString(),
    };

    const write = mode === "edit"
      ? await admin.from("comments").update(row).eq("id", existingComment!.id).eq("author_id", user.id).select("id, post_id, author_id, parent_comment_id, body, created_at, updated_at, moderation_status").single()
      : await admin.from("comments").insert(row).select("id, post_id, author_id, parent_comment_id, body, created_at, updated_at, moderation_status").single();

    if (write.error || !write.data) {
      return respond(origin, { error: "The comment could not be saved. Nothing has been published." }, 500);
    }

    const { error: linkError } = await admin.rpc("link_comment_moderation_event", {
      _event_id: eventId,
      _comment_id: write.data.id,
    });
    if (linkError) {
      // The comment's moderation decision is still enforced. The event exists
      // even if linking the resulting comment ID needs later reconciliation.
    }

    if (decision === "review") {
      return respond(origin, {
        decision,
        comment: write.data,
        message: "Your comment has been submitted privately for review. It is not visible to other members yet.",
      }, 202);
    }

    return respond(origin, {
      decision,
      comment: write.data,
      message: "Your comment has been checked and published.",
    });
  } catch {
    // Never echo raw input or provider error details to the client or logs.
    return respond(origin, { error: "Comment protection encountered a temporary error. Your comment has not been published." }, 503);
  }
});
