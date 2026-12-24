// Supabase Edge Runtime global used by waitUntil for background work.
// The runtime supplies this global; this file only makes it visible to Deno's
// standalone type checker.
declare const EdgeRuntime: {
  waitUntil(promise: Promise<unknown>): void;
};
