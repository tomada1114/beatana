import type { EnemySpawn } from "../battle/create.js";
import type {
  BeatEvent as BattleEvent,
  Cell,
  Enemy,
  Move as BattleMove,
  Phase,
  Player,
} from "../battle/state.js";
import type { Stream } from "../battle/stream.js";

import type { ArtId, FusionId, RunConfig, SubWeaponId, WeaponId } from "./config.js";

/**
 * One choice of a run. Every choice that changes the state or draws
 * randomness is a move, so a run replays from its moves alone.
 */
export type Move =
  | BattleMove
  /** Phase `weapon`: takes the main weapon and starts battle 1. */
  | { readonly t: "weapon"; readonly id: WeaponId }
  /** Phase `pick`: takes the option at `slot`, an index in `State.options`. */
  | { readonly t: "take"; readonly slot: number }
  /** Phase `pick`: redraws the options, for one of the run's rerolls. */
  | { readonly t: "reroll" }
  /** Phase `interlude`: starts the next battle. */
  | { readonly t: "continue" };

/** An item of the build at its level, from 1. */
export interface Item<Id extends string> {
  readonly id: Id;
  readonly level: number;
}

/** A sub-weapon of the build. */
export interface SubWeapon extends Item<SubWeaponId | "starstorm"> {
  /**
   * Beats until it fires; it fires on the beat that brings it to 0. Always 0
   * for the shadow double, which fires with a strike instead.
   */
  readonly timer: number;
}

/** What the player fights with, each list in the order it was taken. */
export interface Build {
  /** The main weapon: empty in phase `weapon`, one item from then on. */
  readonly main: readonly Item<WeaponId | "drawcut">[];
  readonly subs: readonly SubWeapon[];
  readonly arts: readonly Item<ArtId>[];
}

/** One thing a pick offers. */
export type Option =
  | { readonly t: "sub"; readonly id: SubWeaponId }
  | { readonly t: "art"; readonly id: ArtId }
  /** One more level of an owned item; `level` is the level it reaches. */
  | {
      readonly t: "level";
      readonly id: WeaponId | SubWeaponId | ArtId;
      readonly level: number;
    }
  /** The fusion of a level-3 weapon with its paired art, which stays owned. */
  | { readonly t: "fuse"; readonly id: FusionId }
  /** What a pick with nothing left to offer gives instead. */
  | { readonly t: "health"; readonly amount: number };

/**
 * One thing that happened in a beat, in the order it happened: the battle's
 * events, a sub-weapon firing (its hits follow it), and the spirit earned.
 */
export type BeatEvent =
  | BattleEvent
  | {
      readonly t: "fire";
      readonly sub: "stars" | "starstorm" | "double";
      /** The rows it reaches, the player's own first. */
      readonly rows: readonly number[];
    }
  | { readonly t: "fire"; readonly sub: "firepot"; readonly cells: readonly Cell[] }
  /** `enemy` is the index of the enemy whose next choice is put off. */
  | { readonly t: "fire"; readonly sub: "chain"; readonly enemy: number }
  | { readonly t: "spirit"; readonly amount: number };

/**
 * A run in progress or finished, as JSON data.
 *
 * @remarks
 * A state survives a round trip through JSON unchanged, which is how a run is
 * compared.
 */
export interface State {
  readonly phase: Phase;
  /** The parameters the run is played under. */
  readonly config: RunConfig;
  /** The seed the run was created from, as an unsigned 32-bit integer. */
  readonly seed: number;
  /** Where each random stream stands. */
  readonly streams: {
    /** Drawn only by `createGame`: every battle's line-up. */
    readonly lineup: Stream;
    /** Drawn only by a pick opening and by a reroll, one value each. */
    readonly offers: Stream;
    /** Drawn by every random choice of a battle. */
    readonly enemy: Stream;
  };
  /** The battle being fought or just fought, from 1; 0 in phase `weapon`. */
  readonly battle: number;
  /** Every battle's line-up, in order, drawn when the run was created. */
  readonly lineups: readonly (readonly EnemySpawn[])[];
  readonly player: Player;
  /** The current battle's enemies; empty in phase `weapon`. */
  readonly enemies: readonly Enemy[];
  readonly build: Build;
  /** Spirit in the gauge, below the config's gauge size. */
  readonly gauge: number;
  /** All spirit earned in the run. */
  readonly spirit: number;
  /** Rerolls left. */
  readonly rerolls: number;
  /** Picks earned and not taken yet, the open one included. */
  readonly picks: number;
  /** The open pick's options; empty outside phase `pick`. */
  readonly options: readonly Option[];
  /** Beats the afterguard still takes damage off, the next one first. */
  readonly guard: number;
  /** What happened in the beat just played; replaced by every beat. */
  readonly lastBeat: readonly BeatEvent[];
}
