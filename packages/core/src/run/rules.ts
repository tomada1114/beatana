import type { Beat } from "../battle/beat.js";
import { createBattle } from "../battle/create.js";
import { canApply as canPlayBeat, playBeat } from "../battle/rules.js";
import type { Move as BattleMove } from "../battle/state.js";
import { InvalidMoveError, type InvalidMoveReason } from "../errors.js";
import { resumePrng } from "../prng.js";

import { kitOf } from "./build.js";
import type { RunConfig, WeaponId } from "./config.js";
import type { BeatEvent, Move, State } from "./state.js";

// A move arrives as JSON, so its kind is checked at runtime before any switch
// trusts it.
const BATTLE_MOVES: ReadonlySet<string> = new Set<BattleMove["t"]>([
  "move",
  "strike",
  "charge",
  "parry",
  "wait",
]);

function isBattleMove(move: Move): move is BattleMove {
  return BATTLE_MOVES.has(move.t);
}

/**
 * Why the state refuses the move, or `undefined` when it takes it.
 *
 * @remarks
 * The reasons are the nearest of the two `InvalidMoveError` knows: `game-over`
 * for a finished run, `cell-out-of-range` for everything else.
 */
function refusalOf(state: State, move: Move): InvalidMoveReason | undefined {
  const refused = (legal: boolean): InvalidMoveReason | undefined =>
    legal ? undefined : "cell-out-of-range";
  switch (state.phase) {
    case "weapon":
      return refused(
        move.t === "weapon" && Object.hasOwn(state.config.weapons, move.id),
      );
    case "battle":
      return refused(isBattleMove(move) && canPlayBeat(state, move));
    case "pick":
      return refused(false);
    case "interlude":
      return refused(move.t === "continue");
    case "over":
      return "game-over";
  }
}

/** The value a table lists for a 1-based position; 0 where it lists none. */
function listed(table: readonly number[], position: number): number {
  return table.slice(position - 1, position).reduce((sum, value) => sum + value, 0);
}

/** The spirit a beat earned: what its risky action is worth. */
function spiritOf(config: RunConfig, beat: Beat): number {
  const { column, fullCharge, parry } = config.gauge;
  const { strike } = beat;
  const struck =
    strike !== undefined && strike.hits > 0
      ? listed(column, strike.col) + (strike.full ? fullCharge : 0)
      : 0;
  return struck + (beat.parried > 0 ? parry : 0);
}

/** Step 5 of a beat, and where a state stands between moves. */
function settle(state: State): State {
  if (state.player.health === 0) {
    return { ...state, phase: "over" };
  }
  if (state.enemies.some((enemy) => enemy.health > 0)) {
    return { ...state, phase: "battle" };
  }
  return {
    ...state,
    phase: state.battle >= state.lineups.length ? "over" : "interlude",
  };
}

function startBattle(state: State, battle: number): State {
  const fresh = createBattle(state.config, {
    health: state.player.health,
    enemies: state.lineups.slice(battle - 1, battle).flat(),
    enemyStream: state.streams.enemy,
  });
  return {
    ...state,
    phase: "battle",
    battle,
    player: fresh.player,
    enemies: fresh.enemies,
    lastBeat: [],
  };
}

function chooseWeapon(state: State, id: WeaponId): State {
  const armed = { ...state, build: { ...state.build, main: [{ id, level: 1 }] } };
  return startBattle(armed, 1);
}

function beat(state: State, move: BattleMove): State {
  const prng = resumePrng(state.streams.enemy);
  const events: BeatEvent[] = [];
  let gained = 0;
  const played = playBeat(state, move, {
    kit: kitOf(state),
    prng,
    events,
    fireSubWeapons: () => undefined,
    fillGauge: (open) => {
      gained = spiritOf(state.config, open);
    },
  });
  return settle({
    ...state,
    streams: { ...state.streams, enemy: prng.state() },
    player: played.player,
    enemies: played.enemies,
    spirit: state.spirit + gained,
    lastBeat: events,
  });
}

/**
 * Whether the state takes the move: the one legality check.
 *
 * @remarks
 * False for a move the phase does not take, a step off the player's
 * territory, a weapon the run cannot start with, an option that is not
 * offered, a reroll with none left, and any move of a finished run.
 * `applyMove` throws exactly when this is false, and a refused move changes
 * nothing.
 */
export function canApply(state: State, move: Move): boolean {
  return refusalOf(state, move) === undefined;
}

/**
 * Plays one move of the run.
 *
 * @returns A new state; `state` is left unchanged.
 * @throws InvalidMoveError (`ERR_INVALID_MOVE`) exactly when
 *   `canApply(state, move)` is false.
 */
export function applyMove(state: State, move: Move): State {
  const refusal = refusalOf(state, move);
  if (refusal !== undefined) {
    throw new InvalidMoveError(refusal);
  }
  switch (move.t) {
    case "weapon":
      return chooseWeapon(state, move.id);
    case "take":
    case "reroll":
      return state;
    case "continue":
      return startBattle(state, state.battle + 1);
    case "move":
    case "strike":
    case "charge":
    case "parry":
    case "wait":
      return beat(state, move);
  }
}

/** Whether the run is finished, won or lost. */
export function isOver(state: State): boolean {
  return state.phase === "over";
}

/**
 * The run's score: all spirit earned, plus the config's points per health
 * left when the run was won. A run in progress scores its spirit so far.
 */
export function score(state: State): number {
  const won = state.phase === "over" && state.player.health > 0;
  return state.spirit + (won ? state.player.health * state.config.score.health : 0);
}
