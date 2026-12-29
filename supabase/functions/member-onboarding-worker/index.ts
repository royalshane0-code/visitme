import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  classifyBrevoResponse,
  constantTimeEqual,
  firstNameFromDisplayName,
  isAllowedBrevoListId,
  MAX_ONBOARDING_ATTEMPTS,
  retryDelaySeconds,
  safeErrorCode,
  shouldMoveToManualReview,
} from "./lib.ts";

type QueueEvent = {
  event_id: string;
  user_id: string;
  attempt_count: number;
  contact_synced_at: string | null;
  welcome_send_started_at: string | null;
  lock_token: string;
};

type OnboardingDatabase = {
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

type AdminClient = SupabaseClient<OnboardingDatabase>;

type EventStatus =
  | "processing"
  | "retry"
  | "contact_synced"
  | "sent"
  | "dead"
  | "review";

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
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

function failureStatus(status: number, attemptCount: number): {
  status: EventStatus;
  errorCode: string;
  retryAfterSeconds?: number;
} {
  const classification = classifyBrevoResponse(status);
  if (classification === "retry" && attemptCount < MAX_ONBOARDING_ATTEMPTS) {
    return {
      status: "retry",
      errorCode: safeErrorCode("brevo_provider_http", status),
      retryAfterSeconds: Math.min(180, retryDelaySeconds(attemptCount)),
    };
  }
  if (classification === "review") {
    return {
      status: "review",
      errorCode: safeErrorCode("brevo_configuration_http", status),
    };
  }
  return {
    status: "dead",
    errorCode: safeErrorCode("brevo_rejected_http", status),
  };
}

async function callBrevo(
  apiKey: string,
  path: string,
  body: Record<string, unknown>,
  options: { apiVersion?: "v3" | "v4"; idempotencyKey?: string } = {},
): Promise<Response> {
  const apiVersion = options.apiVersion ?? "v3";
  return await fetch(`https://api.brevo.com/${apiVersion}/${path}`, {
    method: "POST",
    headers: {
      "accept": "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
      ...(options.idempotencyKey
        ? { "Idempotency-Key": options.idempotencyKey }
        : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

async function processEvent(
  admin: AdminClient,
  event: QueueEvent,
  config: {
    brevoApiKey: string;
    listId: number;
    welcomeEnabled: boolean;
    welcomeTemplateId: string | null;
  },
  counts: Record<string, number>,
) {
  // The claim RPC returns the counter for the stage it claimed. Complete contact
  // synchronization as its own stage before a later claim can spend welcome retries.
  const contactSyncStage = !event.contact_synced_at;
  let userEmail = "";
  let displayName = "";
  let firstName: string | null = null;

  try {
    const { data: authData, error: authError } = await admin.auth.admin
      .getUserById(event.user_id);
    if (authError) {
      if (event.attempt_count >= MAX_ONBOARDING_ATTEMPTS) {
        await updateEvent(admin, event, "dead", {
          errorCode: "auth_lookup_failed",
        });
        counts.dead += 1;
      } else {
        await updateEvent(admin, event, "retry", {
          errorCode: "auth_lookup_failed",
          retryAfterSeconds: retryDelaySeconds(event.attempt_count),
        });
        counts.retry += 1;
      }
      return;
    }

    const user = authData.user;
    if (!user?.email || !(user.email_confirmed_at ?? user.confirmed_at)) {
      await updateEvent(admin, event, "dead", {
        errorCode: "confirmed_member_missing",
      });
      counts.dead += 1;
      return;
    }
    userEmail = user.email;

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", event.user_id)
      .maybeSingle();

    if (profileError) {
      if (event.attempt_count >= MAX_ONBOARDING_ATTEMPTS) {
        await updateEvent(admin, event, "dead", {
          errorCode: "profile_lookup_failed",
        });
        counts.dead += 1;
      } else {
        await updateEvent(admin, event, "retry", {
          errorCode: "profile_lookup_failed",
          retryAfterSeconds: retryDelaySeconds(event.attempt_count),
        });
        counts.retry += 1;
      }
      return;
    }

    displayName = typeof profile?.display_name === "string"
      ? profile.display_name.trim()
      : "";
    firstName = firstNameFromDisplayName(displayName);

    if (!event.contact_synced_at) {
      let contactResponse: Response;
      try {
        contactResponse = await callBrevo(config.brevoApiKey, "contacts", {
          email: userEmail,
          attributes: firstName ? { FIRSTNAME: firstName } : {},
          listIds: [config.listId],
          updateEnabled: true,
        });
      } catch {
        if (event.attempt_count >= MAX_ONBOARDING_ATTEMPTS) {
          await updateEvent(admin, event, "dead", {
            errorCode: "brevo_contact_network_error",
          });
          counts.dead += 1;
        } else {
          await updateEvent(admin, event, "retry", {
            errorCode: "brevo_contact_network_error",
            retryAfterSeconds: retryDelaySeconds(event.attempt_count),
          });
          counts.retry += 1;
        }
        return;
      }

      if (!contactResponse.ok) {
        const failure = failureStatus(
          contactResponse.status,
          event.attempt_count,
        );
        await updateEvent(admin, event, failure.status, {
          errorCode: safeErrorCode("brevo_contact", contactResponse.status),
          retryAfterSeconds: failure.retryAfterSeconds,
        });
        counts[failure.status] += 1;
        return;
      }

      const contactSaved = await updateEvent(admin, event, "processing", {
        contactSynced: true,
      });
      if (!contactSaved) {
        counts.lock_lost += 1;
        return;
      }
      event.contact_synced_at = new Date().toISOString();
      counts.contacts_synced += 1;
    }

    if (contactSyncStage) {
      await updateEvent(admin, event, "contact_synced");
      counts.waiting_for_welcome_configuration += 1;
      return;
    }

    if (!config.welcomeEnabled || !config.welcomeTemplateId) {
      await updateEvent(admin, event, "contact_synced");
      counts.waiting_for_welcome_configuration += 1;
      return;
    }

    if (shouldMoveToManualReview(event.welcome_send_started_at)) {
      await updateEvent(admin, event, "review", {
        errorCode: "welcome_delivery_uncertain",
      });
      counts.review += 1;
      return;
    }

    if (!event.welcome_send_started_at) {
      const marked = await updateEvent(admin, event, "processing", {
        welcomeSendStarted: true,
      });
      if (!marked) {
        counts.lock_lost += 1;
        return;
      }
      event.welcome_send_started_at = new Date().toISOString();
    }

    let welcomeResponse: Response;
    try {
      welcomeResponse = await callBrevo(
        config.brevoApiKey,
        "smtp/email",
        {
          templateId: config.welcomeTemplateId,
          to: [{
            email: userEmail,
            ...(displayName ? { name: displayName } : {}),
          }],
          params: { FIRSTNAME: firstName ?? "there" },
          tags: ["visitme-member-welcome"],
        },
        { apiVersion: "v4", idempotencyKey: event.event_id },
      );
    } catch {
      if (shouldMoveToManualReview(event.welcome_send_started_at)) {
        await updateEvent(admin, event, "review", {
          errorCode: "welcome_delivery_uncertain",
        });
        counts.review += 1;
      } else if (event.attempt_count >= MAX_ONBOARDING_ATTEMPTS) {
        await updateEvent(admin, event, "review", {
          errorCode: "welcome_network_outcome_unknown",
        });
        counts.review += 1;
      } else {
        await updateEvent(admin, event, "retry", {
          errorCode: "welcome_network_outcome_unknown",
          retryAfterSeconds: Math.min(
            120,
            retryDelaySeconds(event.attempt_count),
          ),
        });
        counts.retry += 1;
      }
      return;
    }

    if (!welcomeResponse.ok) {
      const classification = classifyBrevoResponse(welcomeResponse.status);
      const withinIdempotencyWindow = !shouldMoveToManualReview(
        event.welcome_send_started_at,
      );
      if (
        classification === "retry" && withinIdempotencyWindow &&
        event.attempt_count < MAX_ONBOARDING_ATTEMPTS
      ) {
        await updateEvent(admin, event, "retry", {
          errorCode: safeErrorCode(
            "brevo_welcome_http",
            welcomeResponse.status,
          ),
          retryAfterSeconds: Math.min(
            120,
            retryDelaySeconds(event.attempt_count),
          ),
        });
        counts.retry += 1;
      } else if (classification === "dead") {
        await updateEvent(admin, event, "review", {
          errorCode: safeErrorCode(
            "brevo_welcome_http",
            welcomeResponse.status,
          ),
        });
        counts.review += 1;
      } else {
        await updateEvent(admin, event, "review", {
          errorCode: safeErrorCode(
            "welcome_delivery_uncertain",
            welcomeResponse.status,
          ),
        });
        counts.review += 1;
      }
      return;
    }

    const sentMarked = await updateEvent(admin, event, "sent", {
      markSent: true,
    });
    if (!sentMarked) {
      counts.lock_lost += 1;
      return;
    }
    counts.welcome_queued += 1;
  } catch {
    // Never log recipient data or raw provider responses.
    if (event.welcome_send_started_at) {
      await updateEvent(admin, event, "review", {
        errorCode: "welcome_delivery_uncertain",
      });
      counts.review += 1;
    } else if (event.attempt_count >= MAX_ONBOARDING_ATTEMPTS) {
      await updateEvent(admin, event, "dead", {
        errorCode: "worker_unexpected_error",
      });
      counts.dead += 1;
    } else {
      await updateEvent(admin, event, "retry", {
        errorCode: "worker_unexpected_error",
        retryAfterSeconds: retryDelaySeconds(event.attempt_count),
      });
      counts.retry += 1;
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

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) {
    try {
      const secretKeys = JSON.parse(
        Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}",
      );
      serviceRoleKey = typeof secretKeys.default === "string"
        ? secretKeys.default
        : undefined;
    } catch {
      serviceRoleKey = undefined;
    }
  }
  const brevoApiKey = Deno.env.get("BREVO_API_KEY");
  if (!supabaseUrl || !serviceRoleKey || !brevoApiKey) {
    return json({ error: "Server configuration is incomplete." }, 503);
  }

  const listIdValue = Deno.env.get("BREVO_LIST_ID") ?? "";
  const listId = /^\d+$/.test(listIdValue) ? Number(listIdValue) : Number.NaN;
  const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
  if (
    !isAllowedBrevoListId(
      listId,
      projectRef,
      Deno.env.get("BREVO_ALLOW_PRODUCTION_LIST") === "true",
    )
  ) {
    return json({
      error:
        "Brevo list configuration is invalid or production list is blocked.",
    }, 503);
  }

  const welcomeTemplateValue = Deno.env.get("BREVO_WELCOME_TEMPLATE_ID") ?? "";
  const welcomeTemplateId = /^\d+$/.test(welcomeTemplateValue)
    ? welcomeTemplateValue
    : null;
  const welcomeEnabled =
    Deno.env.get("BREVO_WELCOME_SENDING_ENABLED") === "true" &&
    welcomeTemplateId !== null;

  const admin = createClient<OnboardingDatabase>(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: events, error: claimError } = await admin.rpc(
    "claim_member_onboarding_events",
    {
      p_limit: 5,
      p_include_welcome: welcomeEnabled,
    },
  );
  if (claimError) {
    return json({ error: "Could not claim onboarding events." }, 500);
  }

  const counts: Record<string, number> = {
    claimed: events?.length ?? 0,
    contacts_synced: 0,
    welcome_queued: 0,
    waiting_for_welcome_configuration: 0,
    retry: 0,
    dead: 0,
    review: 0,
    lock_lost: 0,
  };

  const config = { brevoApiKey, listId, welcomeEnabled, welcomeTemplateId };
  for (const event of (events ?? []) as QueueEvent[]) {
    await processEvent(admin, event, config, counts);
  }

  return json({ ok: true, counts });
}

if (import.meta.main) {
  Deno.serve(handleRequest);
}
