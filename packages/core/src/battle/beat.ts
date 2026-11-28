import type { Prng } from "../prng.js";

import type { BattleConfig } from "./config.js";
import type { Announced, BeatEvent, Enemy, Player, State } from "./state.js";

type Draft<T> = { -readonly [K in keyof T]: T[K] };

/** An enemy while a beat is being played. */
export type DraftEnemy = Draft<Omit<Enemy, "announced">> & { announced: Announced[] };

/**
 * A beat being played: a working copy of the state the steps of the beat
 * change in turn, so the state it was opened from is never touched.
 */
export interface Beat {
  readonly config: BattleConfig;
  /** The enemy stream's generator for this beat. */
  readonly prng: Prng;
  readonly player: Draft<Player>;
  readonly enemies: readonly DraftEnemy[];
  /** What has happened so far, in order; it becomes `State.lastBeat`. */
  readonly events: BeatEvent[];
  /** Whether the player's action this beat is a parry. */
  parrying: boolean;
}

/** Opens a beat on a copy of the state. */
export function openBeat(state: State, prng: Prng): Beat {
  return {
    config: state.config,
    prng,
    player: { ...state.player },
    enemies: state.enemies.map((enemy) => ({
      ...enemy,
      announced: [...enemy.announced],
    })),
    events: [],
    parrying: false,
  };
}

/**
 * Takes health from an enemy, down to 0, and reports the hit. An enemy that
 * reaches 0 loses everything it had announced.
 */
export function hurtEnemy(
  beat: Beat,
  index: number,
  enemy: DraftEnemy,
  damage: number,
): void {
  enemy.health = Math.max(0, enemy.health - damage);
  beat.events.push({ t: "hit", target: "enemy", enemy: index, damage });
  if (enemy.health === 0) {
    enemy.announced = [];
  }
}
