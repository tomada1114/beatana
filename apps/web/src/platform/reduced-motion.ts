/** The media query a player's reduced-motion setting answers. */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Whether the player asked the system for reduced motion.
 *
 * @remarks
 * Asked again on every call, so a setting changed mid-run applies from the
 * next beat or scene change. Anywhere `matchMedia` is missing or answers
 * something else, the answer is `false`.
 */
export function prefersReducedMotion(): boolean {
  const matchMedia: unknown = Reflect.get(globalThis, "matchMedia");
  if (typeof matchMedia !== "function") return false;
  const list: unknown = Reflect.apply(matchMedia, globalThis, [REDUCED_MOTION_QUERY]);
  if (typeof list !== "object" || list === null) return false;
  return Reflect.get(list, "matches") === true;
}
