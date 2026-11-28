import type * as core from "@beatana/core";

/** The moves a beat is spent on. */
export type BattleMove = Extract<
  core.Move,
  { readonly t: "move" | "strike" | "charge" | "parry" | "wait" }
>;

/** What a key or a control asks of Battle: a beat's move, or the pause panel. */
export type BattleInput = BattleMove | { readonly t: "pause" };

// A Map, not an object: "constructor" must not find a member.
const KEYS: ReadonlyMap<string, BattleInput> = new Map<string, BattleInput>([
  ["ArrowUp", { t: "move", dir: "up" }],
  ["ArrowDown", { t: "move", dir: "down" }],
  ["ArrowRight", { t: "move", dir: "forward" }],
  ["ArrowLeft", { t: "move", dir: "back" }],
  ["KeyZ", { t: "strike" }],
  ["KeyX", { t: "charge" }],
  ["KeyC", { t: "parry" }],
  ["Space", { t: "wait" }],
  ["Escape", { t: "pause" }],
]);

/**
 * Maps a key press to Battle's input: arrows move (Right is forward, toward
 * the enemies), Z strikes, X charges, C parries, Space waits, Esc pauses.
 *
 * @param event - `code` names the physical key, so an input method or Caps
 *   Lock cannot change the map.
 * @returns `undefined` for any other key, and for an auto-repeat: a held key
 *   does not repeat, because every beat is a decision.
 */
export function battleInput(event: {
  readonly code: string;
  readonly repeat: boolean;
}): BattleInput | undefined {
  return event.repeat ? undefined : KEYS.get(event.code);
}
