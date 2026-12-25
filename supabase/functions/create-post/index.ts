import "../edge-runtime.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "omni-moderation-latest";
const RULESET_VERSION = "visitme-post-safety-1.0.0";
const MAX_BODY_LENGTH = 5000;
const RATE_LIMIT_WINDOW_MINUTES = 10;
const RATE_LIMIT_MAX = 5;
const POST_CATEGORIES = new Set(["general", "Places & Travel", "Art & Design", "Local Experiences", "Nature & Wildlife", "Music", "Games", "Business", "Fun & Entertainment"]);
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

type ModerationResult = {
  flagged: boolean;
  categories: Record<string, boolean>;
  category_scores: Record<string, number>;
};

function normalizeForModeration(text: string): string {
  const normalized = text.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").toLowerCase();
  const spacedLetters = normalized.replace(/\b(?:[a-z0-9][\s._*~-]){2,}[a-z0-9]\b/g, (value) => value.replace(/[\s._*~-]/g, ""));
  return spacedLetters
    .replace(/([a-z])0(?=[a-z]|\b)/g, "$1o")
    .replace(/([a-z])1(?=[a-z]|\b)/g, "$1i")
    .replace(/([a-z])3(?=[a-z]|\b)/g, "$1e")
    .replace(/([a-z])4(?=[a-z]|\b)/g, "$1a")
    .replace(/([a-z])5(?=[a-z]|\b)/g, "$1s")
    .replace(/([a-z])7(?=[a-z]|\b)/g, "$1t");
}

function looksLikeSuspectedChildSexualExploitation(text: string): boolean {
  const minor = /\b(?:under\s*(?:1[0-7]|18)|underage|minor|child|children|kid|little\s+(?:girl|boy))\b/i;
  const sexual = /\b(?:sex(?:ual)?|nude|naked|porn(?:ography)?|explicit|rape|molest|groom(?:ing)?|touch(?:ing)?)\b/i;
  return minor.test(text) && sexual.test(text);
}

function evaluate(result: ModerationResult) {
  const categories = Object.entries(result.categories ?? {}).filter(([, flagged]) => flagged).map(([name]) => name);
  const scores = Object.values(result.category_scores ?? {}).filter(Number.isFinite);
  const score = Math.max(0, ...scores);
  if (result.flagged || categories.length > 0 || score >= 0.70) {
    return { decision: "review" as const, categories, score, reason: "Potentially harmful or ambiguous content has been held for review." };
  }
  if (score >= 0.25) {
    return { decision: "review" as const, categories, score, reason: "Potentially harmful or ambiguous content has been held for review." };
  }
  return { decision: "allow" as const, categories, score, reason: "No moderation concern was detected by the current checks." };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return respond(origin, { error: "Method not allowed." }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond(origin, { error: "Sign in before publishing a post." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!anonKey) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
      anonKey = keys.default ?? Object.values(keys)[0] as string | undefined;
    } catch { anonKey = undefined; }
  }
  let serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      serviceRoleKey = keys.default ?? Object.values(keys)[0] as string | undefined;
    } catch { serviceRoleKey = undefined; }
  }
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !openAiKey) {
    return respond(origin, { error: "Post protection is temporarily unavailable. Your post has not been published." }, 503);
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
    if (authError || !user) return respond(origin, { error: "Your session could not be verified. Please sign in again." }, 401);

    const { data: activeProfile, error: activeProfileError } = await userClient
      .from("profiles").select("id").eq("id", user.id).maybeSingle();
    if (activeProfileError) return respond(origin, { error: "Your account status could not be verified. Please retry." }, 503);
    if (!activeProfile) return respond(origin, { error: "This account is suspended or no longer active." }, 403);

    const payload = await req.json();
    const mode = payload?.mode === "edit" ? "edit" : "create";
    const postId = typeof payload?.post_id === "string" ? payload.post_id : null;
    const body = typeof payload?.body === "string" ? payload.body.trim() : "";
    const visibility = payload?.visibility === "connections" ? "connections" : "public";
    const category = typeof payload?.category === "string" ? payload.category : "general";
    if (!POST_CATEGORIES.has(category)) return respond(origin, { error: "Choose a valid discovery category." }, 400);
    if (mode === "edit" && !postId) return respond(origin, { error: "The post to edit could not be identified." }, 400);
    if (mode === "edit") {
      const { data: ownedPost, error: ownedError } = await admin.from("posts").select("id,author_id").eq("id", postId).eq("author_id", user.id).maybeSingle();
      if (ownedError || !ownedPost) return respond(origin, { error: "You can only edit your own posts." }, 404);
    }
    const mediaPath = typeof payload?.media_path === "string" ? payload.media_path : null;
    const altText = typeof payload?.alt_text === "string" ? payload.alt_text.trim().slice(0, 300) : null;
    const requestId = mode === "create" && typeof payload?.client_request_id === "string"
      ? payload.client_request_id
      : null;
    if (mode === "create" && !requestId) return respond(origin, { error: "The publishing request could not be verified. Please start a new attempt." }, 400);
    if (requestId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      return respond(origin, { error: "The publishing request could not be verified. Please start a new attempt." }, 400);
    }

    if (mediaPath) {
      const prefix = `${user.id}/staging/`;
      const filename = mediaPath.split("/").pop() ?? "";
      if (!mediaPath.startsWith(prefix) || !/^[a-zA-Z0-9-]+\.webp$/.test(filename)) {
        return respond(origin, { error: "The selected image could not be verified." }, 400);
      }
      const { data: files, error: fileError } = await admin.storage.from("post-media").list(`${user.id}/staging`, { search: filename, limit: 2 });
      const file = files?.find((item) => item.name === filename);
      if (fileError || !file || Number(file.metadata?.size ?? 0) > 1_048_576 || file.metadata?.mimetype !== "image/webp") {
        return respond(origin, { error: "Images must be verified WebP files no larger than 1 MB." }, 400);
      }
    }
    // Resolve a retry before repeating moderation, rate-limit accounting, or post creation.
    if (requestId) {
      const { data: priorPost, error: priorError } = await admin.from("posts")
        .select("*")
        .eq("author_id", user.id)
        .eq("client_request_id", requestId)
        .maybeSingle();
      if (priorError) return respond(origin, { error: "We could not confirm whether this post was already saved. Retry this same attempt; do not create a new one." }, 503);
      if (priorPost) {
        if (priorPost.body !== body || priorPost.visibility !== visibility || priorPost.category !== category) {
          return respond(origin, { error: "This request ID belongs to a different post. Start a new publishing attempt." }, 409);
        }
        if (mediaPath) await admin.storage.from("post-media").remove([mediaPath]);
        const decision = priorPost.moderation_status === "review" ? "review" : "allow";
        return respond(origin, { decision, post: priorPost, message: "This post was already saved. No duplicate was created." }, 200);
      }
    }

    if ((!body && !mediaPath) || body.length > MAX_BODY_LENGTH) {
      return respond(origin, { error: `Posts must contain a caption or photo, and captions cannot exceed ${MAX_BODY_LENGTH} characters.` }, 400);
    }

    const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60_000).toISOString();
    const { count: recentCount, error: countError } = await admin.from("posts")
      .select("id", { count: "exact", head: true })
      .eq("author_id", user.id)
      .gte("created_at", since);
    if (countError || typeof recentCount !== "number") return respond(origin, { error: "Post protection could not verify the rate limit. Please retry." }, 503);
    if (recentCount >= RATE_LIMIT_MAX) return respond(origin, { error: "You have published too frequently. Please wait a few minutes." }, 429);

    const pendingValues = {
      body,
      moderation_status: "review",
      moderation_categories: [],
      moderation_score: null,
      moderation_provider: null,
      moderation_model: null,
      moderation_ruleset_version: RULESET_VERSION,
      moderation_reason: null,
      moderated_at: null,
    };
    const postWrite = mode === "edit"
      ? await admin.from("posts").update({
          ...pendingValues,
          category,
          visibility,
        }).eq("id", postId).eq("author_id", user.id).select("*").single()
      : await admin.from("posts").insert({
          author_id: user.id,
          ...pendingValues,
          category,
          visibility,
          group_id: null,
          place_id: null,
          client_request_id: requestId,
        }).select("*").single();
    const post = postWrite.data;

    if ((postWrite.error || !post) && mode === "create" && requestId) {
      const { data: existingPost } = await admin.from("posts").select("*")
        .eq("author_id", user.id).eq("client_request_id", requestId).maybeSingle();
      if (existingPost && existingPost.body === body && existingPost.visibility === visibility && existingPost.category === category) {
        if (mediaPath) await admin.storage.from("post-media").remove([mediaPath]);
        return respond(origin, { decision: "pending", post: existingPost }, 202);
      }
    }
    if (postWrite.error || !post) return respond(origin, { error: "The post could not be saved. Please retry this same attempt; it will not create a duplicate." }, 500);

    if (mediaPath && mode === "create") {
      const { error: mediaError } = await admin.from("post_media").insert({
        post_id: post.id,
        uploader_id: user.id,
        bucket_id: "post-media",
        object_path: mediaPath,
        media_type: "image",
        alt_text: altText,
      });
      if (mediaError) {
        await admin.from("posts").delete().eq("id", post.id).eq("author_id", user.id);
        await admin.storage.from("post-media").remove([mediaPath]);
        return respond(origin, { error: "The image could not be attached. Your post was not published." }, 500);
      }
    }

    const postIdToModerate = post.id;
    const postUpdatedAt = post.updated_at;
    EdgeRuntime.waitUntil((async () => {
      try {
        let decision: "allow" | "review" = "allow";
        let categories: string[] = [];
        let score = 0;
        let reason = "No moderation concern was detected by the current checks.";
        let provider = "openai";
        let model = MODEL;

        const normalizedBody = normalizeForModeration(body);
        const moderationInput = normalizedBody === body ? body : `${body}\n${normalizedBody}`;
        if (!body && mediaPath) {
          // A photo-only post has no caption to text-screen. Keep it private for
          // authorized human review rather than treating an empty text result as approval.
          decision = "review";
          categories = ["photo_without_caption_manual_review"];
          reason = "A photo-only post requires authorized human review because there is no caption to screen.";
          provider = "local_safety_gate";
          model = "photo-only-manual-review-1";
        } else if (looksLikeSuspectedChildSexualExploitation(body) || looksLikeSuspectedChildSexualExploitation(normalizedBody)) {
          decision = "review";
          categories = ["child_safety_manual_review"];
          reason = "A child-safety signal requires authorized human review. This text was not sent to an external moderation provider.";
          provider = "local_safety_gate";
          model = "local-pattern-screen-1";
        } else {
          const response = await fetch("https://api.openai.com/v1/moderations", {
            method: "POST",
            headers: { "Authorization": `Bearer ${openAiKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({ model: MODEL, input: moderationInput }),
            signal: AbortSignal.timeout(12_000),
          });
          if (!response.ok) throw new Error("Moderation provider unavailable");
          const moderationJson = await response.json();
          const result = moderationJson?.results?.[0] as ModerationResult | undefined;
          if (!result || typeof result.flagged !== "boolean" || !result.category_scores) throw new Error("Incomplete moderation result");
          const evaluated = evaluate(result);
          decision = evaluated.decision === "allow" ? "allow" : "review";
          categories = evaluated.categories;
          score = evaluated.score;
          reason = evaluated.reason;
          model = typeof moderationJson.model === "string" ? moderationJson.model : MODEL;
        }

        const { data: eventId, error: eventError } = await admin.rpc("record_post_moderation_event", {
          _actor_id: user.id, _decision: decision, _categories: categories, _score: score,
          _provider: provider, _model: model, _ruleset_version: RULESET_VERSION, _reason: reason,
        });
        if (eventError || typeof eventId !== "string") throw new Error("Moderation audit could not be recorded");

        const { error: updateError } = await admin.from("posts").update({
          moderation_status: decision === "allow" ? "approved" : "review",
          moderation_categories: categories,
          moderation_score: score,
          moderation_provider: provider,
          moderation_model: model,
          moderation_ruleset_version: RULESET_VERSION,
          moderation_reason: reason,
          moderated_at: new Date().toISOString(),
        }).eq("id", postIdToModerate).eq("body", body).eq("updated_at", postUpdatedAt);
        if (updateError) throw new Error("Moderation result could not be saved");

        await admin.rpc("link_post_moderation_event", { _event_id: eventId, _post_id: postIdToModerate });
      } catch {
        const { data: errorEventId } = await admin.rpc("record_post_moderation_event", {
          _actor_id: user.id, _decision: "error", _categories: ["moderation_service_unavailable"], _score: 0,
          _provider: "moderation_service", _model: MODEL, _ruleset_version: RULESET_VERSION,
          _reason: "The safety check could not be completed. The post remains private.",
        });
        if (typeof errorEventId === "string") {
          await admin.rpc("link_post_moderation_event", { _event_id: errorEventId, _post_id: postIdToModerate });
        }
        await admin.from("posts").update({
          moderation_status: "review",
          moderation_provider: "moderation_service",
          moderation_model: MODEL,
          moderation_ruleset_version: RULESET_VERSION,
          moderation_reason: "The safety check could not be completed. This post remains private.",
          moderated_at: new Date().toISOString(),
        }).eq("id", postIdToModerate).eq("body", body).eq("updated_at", postUpdatedAt);
      }
    })());

    return respond(origin, { decision: "pending", post }, 202);
  } catch {
    return respond(origin, { error: "Post protection encountered a temporary error. Your post has not been published." }, 503);
  }
});
