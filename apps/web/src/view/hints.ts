import { type KeyValueStore } from "../platform/platform.js";
import { strings } from "../strings/ja.js";

import { type BattleMove } from "./battle-input.js";

/** The storage key that holds `"1"` once all three hints were dismissed. */
export function hintsKey(slug: string): string {
  return `${slug}:hintsSeen`;
}

// Which move dismisses each hint, in turn: any beat reads the numbers, a
// strike stands closer, a parry counters.
const DISMISSED_BY: readonly ((move: BattleMove) => boolean)[] = [
  () => true,
  (move) => move.t === "strike",
  (move) => move.t === "parry",
];

/**
 * The hint battle `battle` opens with: the first, in battle 1 while the key is
 * unset; `null` for none. Unreadable storage reads as unset, so the hints show
 * again.
 */
export function firstHint(
  storage: KeyValueStore,
  slug: string,
  battle: number,
): number | null {
  return battle === 1 && storage.getItem(hintsKey(slug)) !== "1" ? 0 : null;
}

/**
 * The hint shown after `move` was played: the next one when `move` is the
 * action the current hint describes. Dismissing the last stores the key.
 */
export function hintAfter(
  storage: KeyValueStore,
  slug: string,
  hint: number | null,
  move: BattleMove,
): number | null {
  if (hint === null) return null;
  if (DISMISSED_BY[hint]?.(move) !== true) return hint;
  const next = hint + 1;
  if (next < DISMISSED_BY.length) return next;
  storage.setItem(hintsKey(slug), "1");
  return null;
}

/** The line a hint shows; empty for none. */
export function hintText(hint: number | null): string {
  return hint === null ? "" : (strings.hints[hint] ?? "");
}
