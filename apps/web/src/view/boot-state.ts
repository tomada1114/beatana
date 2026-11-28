/** What Boot does once its loader completes. */
export type BootStep =
  { readonly t: "title" } | { readonly t: "retry"; readonly warning: string };

/**
 * Opens Title when every file loaded; otherwise shows the retry prompt, with a
 * `console.warn` line naming the keys that failed.
 */
export function bootStep(failed: readonly string[]): BootStep {
  return failed.length === 0
    ? { t: "title" }
    : { t: "retry", warning: `Boot: could not load ${failed.join(", ")}` };
}
