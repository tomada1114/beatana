/**
 * Logs one `console.warn` line for a recoverable failure the player is already
 * shown, such as a file Boot could not load; never `console.error`.
 */
export function warn(message: string): void {
  console.warn(message);
}
