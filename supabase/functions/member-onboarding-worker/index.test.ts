import {
  BREVO_IDEMPOTENCY_SAFE_WINDOW_MS,
  classifyBrevoResponse,
  constantTimeEqual,
  firstNameFromDisplayName,
  isAllowedBrevoListId,
  parseBrevoTemplateId,
  retryDelaySeconds,
  safeErrorCode,
  shouldMoveToManualReview,
  withBrevoIdempotencyKey,
} from "./lib.ts";
import { assertEquals } from "@std/assert";

Deno.test("constant-time token comparison checks equality and length", () => {
  assertEquals(constantTimeEqual("secret-token", "secret-token"), true);
  assertEquals(constantTimeEqual("secret-token", "secret-t0ken"), false);
  assertEquals(constantTimeEqual("short", "longer"), false);
});

Deno.test("display-name greeting is trimmed and safely reduced to a first name", () => {
  assertEquals(firstNameFromDisplayName("  Rose   Zulu  "), "Rose");
  assertEquals(firstNameFromDisplayName("Peaceful Shane"), "Peaceful");
  assertEquals(firstNameFromDisplayName("   "), null);
  assertEquals(firstNameFromDisplayName(null), null);
});

Deno.test("retry backoff is exponential and capped at six hours", () => {
  assertEquals(retryDelaySeconds(1), 60);
  assertEquals(retryDelaySeconds(2), 120);
  assertEquals(retryDelaySeconds(3), 240);
  assertEquals(retryDelaySeconds(8), 7_680);
  assertEquals(retryDelaySeconds(99), 7_680);
});

Deno.test("Brevo status classification avoids blind retries on permanent or auth errors", () => {
  assertEquals(classifyBrevoResponse(429), "retry");
  assertEquals(classifyBrevoResponse(503), "retry");
  assertEquals(classifyBrevoResponse(401), "review");
  assertEquals(classifyBrevoResponse(404), "review");
  assertEquals(classifyBrevoResponse(400), "dead");
});

Deno.test("welcome retries stop before Brevo idempotency expires", () => {
  const now = Date.parse("2026-12-29T12:00:00.000Z");
  assertEquals(shouldMoveToManualReview(null, now), false);
  assertEquals(
    shouldMoveToManualReview("2026-12-29T11:55:00.000Z", now),
    false,
  );
  assertEquals(shouldMoveToManualReview("2026-12-29T11:50:00.000Z", now), true);
  assertEquals(BREVO_IDEMPOTENCY_SAFE_WINDOW_MS, 600_000);
});

Deno.test("error codes contain no provider response text or personal data", () => {
  assertEquals(
    safeErrorCode("Brevo Contact HTTP", 429),
    "brevo_contact_http_429",
  );
  assertEquals(
    safeErrorCode("worker:unexpected failure"),
    "worker_unexpected_failure",
  );
});

Deno.test("production Brevo list is blocked unless explicitly allowed", () => {
  assertEquals(isAllowedBrevoListId(5, "ncpljejnpmekacvavyfi", true), false);
  assertEquals(isAllowedBrevoListId(5, "eoglvwystpfmvmcyxjgk", false), false);
  assertEquals(isAllowedBrevoListId(5, "eoglvwystpfmvmcyxjgk", true), true);
  assertEquals(isAllowedBrevoListId(6, "ncpljejnpmekacvavyfi", false), true);
  assertEquals(isAllowedBrevoListId(0, "eoglvwystpfmvmcyxjgk", true), false);
  assertEquals(
    isAllowedBrevoListId(Number.NaN, "eoglvwystpfmvmcyxjgk", true),
    false,
  );
});

Deno.test("Brevo template IDs are validated and converted to safe positive integers", () => {
  assertEquals(parseBrevoTemplateId("27"), 27);
  assertEquals(parseBrevoTemplateId("0"), null);
  assertEquals(parseBrevoTemplateId("-1"), null);
  assertEquals(parseBrevoTemplateId("27.5"), null);
  assertEquals(parseBrevoTemplateId("template-27"), null);
  assertEquals(parseBrevoTemplateId("9007199254740992"), null);
  assertEquals(parseBrevoTemplateId(""), null);
  assertEquals(parseBrevoTemplateId(null), null);
});

Deno.test("Brevo idempotency key is included in the JSON body headers", () => {
  const payload = withBrevoIdempotencyKey(
    {
      templateId: 27,
      to: [{ email: "member@example.invalid" }],
      headers: { "X-Mailin-custom": "visitme" },
    },
    "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d",
  );
  assertEquals(payload, {
    templateId: 27,
    to: [{ email: "member@example.invalid" }],
    headers: {
      "X-Mailin-custom": "visitme",
      idempotencyKey: "a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d",
    },
  });
});
