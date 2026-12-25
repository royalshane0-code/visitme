// Type-only declaration for the Supabase Edge Runtime global.
// Supabase supplies EdgeRuntime at runtime; this module emits no runtime code.
declare global {
  const EdgeRuntime: {
    waitUntil(promise: Promise<unknown>): void;
  };
}
export {};
