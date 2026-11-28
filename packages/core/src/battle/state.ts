import type { AttackKind, BattleConfig, EnemyKind } from "./config.js";
import type { Stream } from "./stream.js";

/** One cell of the board: columns from 1 at the player's back edge, rows from 1 at the top. */
export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** What the game accepts next; only a `battle` state takes a battle move. */
export type Phase = "weapon" | "battle" | "pick" | "interlude" | "over";

/** A one-cell step; `forward` is toward the enemy territory. */
export type Direction = "up" | "down" | "forward" | "back";

/** One player action in a battle; each spends one beat. */
export type Move =
  | { readonly t: "move"; readonly dir: Direction }
  | { readonly t: "strike" }
  | { readonly t: "charge" }
  | { readonly t: "parry" }
  | { readonly t: "wait" };

/** An attack an enemy has announced and that has not landed yet. */
export interface AnnouncedAttack {
  readonly t: "attack";
  readonly attack: AttackKind;
  /** The cells it lands on; they do not follow the player or the attacker. */
  readonly cells: readonly Cell[];
  /** Beats until it lands: at `1` it lands during the next beat. */
  readonly beats: number;
  /** Health the player loses when standing on one of `cells` as it lands. */
  readonly damage: number;
}

/** A step an enemy has announced and not taken yet. */
export interface AnnouncedStep {
  readonly t: "step";
  /** The cell the enemy steps to. */
  readonly to: Cell;
  /** Beats until it steps: at `1` it steps during the next beat. */
  readonly beats: number;
}

/** A move an enemy has drawn and shown, waiting for its beat. */
export type Announced = AnnouncedAttack | AnnouncedStep;

/** The player in a battle. */
export interface Player {
  readonly col: number;
  readonly row: number;
  readonly health: number;
  /** Charged beats held, from `0` to the config's `chargeMax`. */
  readonly charge: number;
}

/**
 * One enemy of a battle, named by its index in `State.enemies`.
 *
 * @remarks
 * A defeated enemy stays in the list at health `0`, so an index names the same
 * enemy for the whole battle. It occupies no cell and announces nothing.
 */
export interface Enemy {
  readonly kind: EnemyKind;
  readonly col: number;
  readonly row: number;
  readonly health: number;
  /** The attack it announces when it next attacks; only the boss's changes. */
  readonly attack: AttackKind;
  /** Beats until its cycle comes round and it chooses its next move. */
  readonly timer: number;
  /** The moves it has announced, oldest first; nothing lands that is not here. */
  readonly announced: readonly Announced[];
}

/**
 * One thing that happened in a beat, in the order it happened.
 *
 * @remarks
 * `enemy` is an index in `State.enemies`. A `hit` on the player names the
 * attacker; a `hit` on an enemy names the enemy hit.
 */
export type BeatEvent =
  | {
      readonly t: "hit";
      readonly target: "enemy" | "player";
      readonly enemy: number;
      readonly damage: number;
    }
  | { readonly t: "parry"; readonly enemy: number }
  | {
      readonly t: "announce";
      readonly enemy: number;
      readonly attack: AttackKind;
      readonly cells: readonly Cell[];
      readonly beats: number;
    }
  | {
      readonly t: "land";
      readonly enemy: number;
      readonly attack: AttackKind;
      readonly cells: readonly Cell[];
    }
  | {
      readonly t: "step";
      readonly enemy: number;
      readonly col: number;
      readonly row: number;
    };

/**
 * A battle in progress or finished, as JSON data.
 *
 * @remarks
 * A state survives a round trip through JSON unchanged, which is how a run is
 * compared.
 */
export interface State {
  readonly phase: Phase;
  /** The parameters the battle is played under. */
  readonly config: BattleConfig;
  /** Where each random stream stands. */
  readonly streams: {
    /** The stream every enemy choice is drawn from. */
    readonly enemy: Stream;
  };
  readonly player: Player;
  readonly enemies: readonly Enemy[];
  /** What happened in the beat just played; replaced by every beat. */
  readonly lastBeat: readonly BeatEvent[];
}
