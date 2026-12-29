export const MAX_ONBOARDING_ATTEMPTS = 8;
export const BREVO_IDEMPOTENCY_SAFE_WINDOW_MS = 10 * 60 * 1000;

export function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export function firstNameFromDisplayName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized) return null;
  return normalized.split(" ", 1)[0].slice(0, 80);
}

export function retryDelaySeconds(attemptCount: number): number {
  const safeAttempt = Math.max(
    1,
    Math.min(attemptCount, MAX_ONBOARDING_ATTEMPTS),
  );
  return Math.min(21_600, 60 * 2 ** (safeAttempt - 1));
}

export function shouldMoveToManualReview(
  welcomeSendStartedAt: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!welcomeSendStartedAt) return false;
  const startedAt = Date.parse(welcomeSendStartedAt);
  if (!Number.isFinite(startedAt)) return true;
  return nowMs - startedAt >= BREVO_IDEMPOTENCY_SAFE_WINDOW_MS;
}

export function classifyBrevoResponse(
  status: number,
): "retry" | "review" | "dead" {
  if (status === 429 || status >= 500) return "retry";
  if (status === 401 || status === 403 || status === 404) return "review";
  return "dead";
}

export function safeErrorCode(prefix: string, status?: number): string {
  const base = prefix.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(
    /^_+|_+$/g,
    "",
  );
  const suffix = typeof status === "number"
    ? `_${Math.max(0, Math.min(999, Math.trunc(status)))}`
    : "";
  return `${base || "worker_error"}${suffix}`.slice(0, 64);
}

export function isAllowedBrevoListId(
  listId: number,
  projectRef: string,
  allowProductionList: boolean,
): boolean {
  return Number.isSafeInteger(listId) && listId > 0 &&
    (listId !== 5 ||
      (projectRef === "eoglvwystpfmvmcyxjgk" && allowProductionList));
}

export function parseBrevoTemplateId(
  value: string | null | undefined,
): number | null {
  if (!value || !/^\\d+$/.test(value)) return null;
  const templateId = Number(value);
  return Number.isSafeInteger(templateId) && templateId > 0
    ? templateId
    : null;
}

export function withBrevoIdempotencyKey(
  body: Record<string, unknown>,
  idempotencyKey: string,
): Record<string, unknown> {
  const existingHeaders = body.headers &&
      typeof body.headers === "object" &&
      !Array.isArray(body.headers)
    ? body.headers as Record<string, unknown>
    : {};
  return {
    ...body,
    headers: {
      ...existingHeaders,
      idempotencyKey,
    },
  };
}
