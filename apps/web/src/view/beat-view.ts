import type * as core from "@beatana/core";

import { motion } from "../theme/tokens.js";

import { cellCenter, type Point } from "./battle-layout.js";

/**
 * How long a beat animates: the enemies' actions start `motion.enemyDelayMs`
 * after the player's and take `motion.enemyMs`. One input is held meanwhile.
 */
export const BEAT_MS = motion.enemyDelayMs + motion.enemyMs;

/** A hit to show: its target, where the target stands, and the damage. */
export interface HitView {
  readonly target: "enemy" | "player";
  /** The enemy hit, or the enemy whose attack hit the player: an index in `State.enemies`. */
  readonly enemy: number;
  readonly damage: number;
  readonly at: Point;
}

/** What one beat changed on screen, read from the states around it and `lastBeat`. */
export interface BeatView {
  /** Where the player's action moved the player; `null` when it stayed. */
  readonly player: { readonly from: Point; readonly to: Point } | null;
  /** The enemies that stepped, in order. */
  readonly enemySteps: readonly { readonly enemy: number; readonly to: Point }[];
  /**
   * The hits, in order.
   *
   * @remarks
   * Once the player is at 0 health, the attacks still landing that beat keep
   * reporting hits; those are left out, so a fallen player is hit once. A hit
   * the afterguard took down to 0 damage stays in, as a hit of 0.
   */
  readonly hits: readonly HitView[];
  /** Spirit the beat earned; 0 when none. */
  readonly spirit: number;
}

function hitOf(
  event: Extract<core.BeatEvent, { readonly t: "hit" }>,
): Omit<HitView, "at"> {
  return { target: event.target, enemy: event.enemy, damage: event.damage };
}

/**
 * Reads a beat for the scene to animate.
 *
 * @param before - The state the beat's move was played on.
 * @param after - The state `applyMove` returned for it.
 */
export function toBeatView(before: core.State, after: core.State): BeatView {
  const from = cellCenter(before.player.col, before.player.row);
  const to = cellCenter(after.player.col, after.player.row);
  const standing = before.enemies.map((enemy) => cellCenter(enemy.col, enemy.row));
  const enemySteps: { enemy: number; to: Point }[] = [];
  const hits: HitView[] = [];
  let health = before.player.health;
  let spirit = 0;
  for (const event of after.lastBeat) {
    switch (event.t) {
      case "step": {
        const cell = cellCenter(event.col, event.row);
        standing[event.enemy] = cell;
        enemySteps.push({ enemy: event.enemy, to: cell });
        break;
      }
      case "hit":
        if (event.target === "enemy") {
          hits.push({ ...hitOf(event), at: standing[event.enemy] ?? to });
        } else if (health > 0) {
          health = Math.max(0, health - event.damage);
          hits.push({ ...hitOf(event), at: to });
        }
        break;
      case "spirit":
        spirit += event.amount;
        break;
      case "parry":
      case "announce":
      case "land":
      case "fire":
        break;
    }
  }
  return {
    player: from.x === to.x && from.y === to.y ? null : { from, to },
    enemySteps,
    hits,
    spirit,
  };
}
