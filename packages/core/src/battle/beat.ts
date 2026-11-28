import type { Prng } from "../prng.js";

import type { BattleConfig } from "./config.js";
import type { Announced, BeatEvent, Enemy, Player, State } from "./state.js";

type Draft<T> = { -readonly [K in keyof T]: T[K] };

/** An enemy while a beat is being played. */
export type DraftEnemy = Draft<Omit<Enemy, "announced">> & { announced: Announced[] };

/** What a beat reads of a state: a wider state fits, whatever else it holds. */
export type Arena = Pick<State, "phase" | "config" | "player" | "enemies">;

/**
 * The numbers the player fights a beat with.
 *
 * @remarks
 * A bare battle plays `plainKit`; the run derives a kit from the build, so the
 * battle rules never know an item.
 */
export interface Kit {
  /** Strike damage by column, from the back column to the front one. */
  readonly strikeDamage: readonly number[];
  /** Strike damage added per charged beat. */
  readonly chargeDamage: number;
  /** Standing enemies a strike below a full charge reaches along the row. */
  readonly reach: number;
  /** Whether a strike from the front column counts as a full charge. */
  readonly frontFull: boolean;
  /** Damage a successful parry deals to the attacker. */
  readonly parryDamage: number;
  /** Health every attack that lands on the player this beat takes less. */
  readonly guard: number;
}

/** The strike played in a beat, as it resolved. */
export interface Strike {
  /** The column it was played from. */
  readonly col: number;
  /** Damage dealt to each enemy it reached. */
  readonly damage: number;
  /** Standing enemies it could reach along a row. */
  readonly reach: number;
  /** Enemies it hit in the player's row. */
  readonly hits: number;
  /** Whether it was a full charge, or counted as one. */
  readonly full: boolean;
}

/**
 * Where a beat's events go, in the order they happen. A list of a wider event
 * type fits, so the run's steps add events of their own to the same list.
 */
export interface EventSink {
  push(event: BeatEvent): unknown;
}

/**
 * A beat being played: a working copy of the state the steps of the beat
 * change in turn, so the state it was opened from is never touched.
 */
export interface Beat {
  readonly config: BattleConfig;
  readonly kit: Kit;
  /** The enemy stream's generator for this beat. */
  readonly prng: Prng;
  readonly player: Draft<Player>;
  readonly enemies: readonly DraftEnemy[];
  /** What has happened so far, in order; it becomes `State.lastBeat`. */
  readonly events: EventSink;
  /** Whether the player's action this beat is a parry. */
  parrying: boolean;
  /** The strike the player's action was, hit or miss. */
  strike: Strike | undefined;
  /** Attacks the parry negated this beat. */
  parried: number;
}

/** The kit of a bare battle: the config's own numbers, nothing added. */
export function plainKit(config: BattleConfig): Kit {
  const { strikeDamage, chargeDamage, parryDamage } = config.player;
  return {
    strikeDamage,
    chargeDamage,
    reach: 1,
    frontFull: false,
    parryDamage,
    guard: 0,
  };
}

/** Opens a beat on a copy of the state. */
export function openBeat(
  arena: Arena,
  parts: Pick<Beat, "kit" | "prng" | "events">,
): Beat {
  return {
    config: arena.config,
    kit: parts.kit,
    prng: parts.prng,
    player: { ...arena.player },
    enemies: arena.enemies.map((enemy) => ({
      ...enemy,
      announced: [...enemy.announced],
    })),
    events: parts.events,
    parrying: false,
    strike: undefined,
    parried: 0,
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

/**
 * Hits the standing enemies of a row, nearest the player first, up to `reach`
 * of them.
 *
 * @returns How many it hit.
 */
export function hitRow(beat: Beat, row: number, damage: number, reach: number): number {
  const reached = [...beat.enemies.entries()]
    .filter(([, enemy]) => enemy.health > 0 && enemy.row === row)
    .sort(([, first], [, second]) => first.col - second.col)
    .slice(0, reach);
  for (const [index, enemy] of reached) {
    hurtEnemy(beat, index, enemy, damage);
  }
  return reached.length;
}
