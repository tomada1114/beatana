import type { Beat } from "../battle/beat.js";
import { createBattle } from "../battle/create.js";
import { playBeat, refusalOf as battleRefusal } from "../battle/rules.js";
import type { Move as BattleMove } from "../battle/state.js";
import { InvalidMoveError, type InvalidMoveReason } from "../errors.js";
import { resumePrng } from "../prng.js";

import { kitOf, levelOf, listed } from "./build.js";
import type { WeaponId } from "./config.js";
import { openPick, takeOption } from "./offers.js";
import type { BeatEvent, Move, Option, State } from "./state.js";
import { fireSubWeapons } from "./subweapons.js";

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

/** A move found legal: a `take` carries the option it takes. */
type Action =
  | Exclude<Move, { readonly t: "take" }>
  | { readonly t: "take"; readonly option: Option };

const RUN_MOVES: ReadonlySet<string> = new Set<Move["t"]>([
  "weapon",
  "move",
  "strike",
  "charge",
  "parry",
  "wait",
  "take",
  "reroll",
  "continue",
]);

/**
 * Reads a move against the state: the action to play, or why there is none.
 *
 * @remarks
 * `game-over` for any move of a finished run, `not-a-move` for a kind the
 * rules do not know, `wrong-phase` for a move the phase does not take,
 * `unknown-weapon`, `not-offered` and `no-reroll` for the refusals of their
 * phase, and a battle move's own refusal from the battle's rules.
 */
function actionOf(state: State, move: Move): Action | InvalidMoveReason {
  if (state.phase === "over") {
    return "game-over";
  }
  if (!RUN_MOVES.has(move.t)) {
    return "not-a-move";
  }
  switch (state.phase) {
    case "weapon":
      if (move.t !== "weapon") {
        return "wrong-phase";
      }
      return Object.hasOwn(state.config.weapons, move.id) ? move : "unknown-weapon";
    case "battle":
      if (!isBattleMove(move)) {
        return "wrong-phase";
      }
      return battleRefusal(state, move) ?? move;
    case "pick":
      return pickAction(state, move);
    case "interlude":
      return move.t === "continue" ? move : "wrong-phase";
  }
}

function pickAction(state: State, move: Move): Action | InvalidMoveReason {
  switch (move.t) {
    case "reroll":
      return state.rerolls > 0 ? move : "no-reroll";
    case "take": {
      const option = Number.isInteger(move.slot) ? state.options[move.slot] : undefined;
      return option === undefined ? "not-offered" : { t: "take", option };
    }
    case "weapon":
    case "continue":
    case "move":
    case "strike":
    case "charge":
    case "parry":
    case "wait":
      return "wrong-phase";
  }
}

/**
 * The spirit a beat earned: what its risky action is worth, and the fervor's
 * bonus on top. A beat without a risky action earns nothing.
 */
function spiritOf(state: State, beat: Beat): number {
  const { column, fullCharge, parry } = state.config.gauge;
  const { strike } = beat;
  const struck =
    strike !== undefined && strike.hits > 0
      ? listed(column, strike.col) + (strike.full ? fullCharge : 0)
      : 0;
  const risked = struck + (beat.parried > 0 ? parry : 0);
  const fervor = levelOf(state.build.arts, "fervor") * state.config.arts.fervor.spirit;
  return risked > 0 ? risked + fervor : 0;
}

/**
 * Step 5 of a beat, and where a run stands after a pick: a fallen player ends
 * the run and drops the picks still queued; a queued pick opens before
 * anything else; then a battle with no enemy standing ends, and the last one
 * ends the run.
 */
function settle(state: State): State {
  if (state.player.health === 0) {
    return { ...state, phase: "over", picks: 0, options: [] };
  }
  if (state.picks > 0) {
    return openPick(state);
  }
  const closed = { ...state, options: [] };
  if (state.enemies.some((enemy) => enemy.health > 0)) {
    return { ...closed, phase: "battle" };
  }
  return {
    ...closed,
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
  let { subs } = state.build;
  const played = playBeat(state, move, {
    kit: kitOf(state),
    prng,
    events,
    fireSubWeapons: (open) => {
      subs = fireSubWeapons(open, state, events);
    },
    fillGauge: (open) => {
      gained = spiritOf(state, open);
      if (gained > 0) {
        events.push({ t: "spirit", amount: gained });
      }
    },
  });
  // What passes the gauge's size stays in it: no spirit earned is wasted.
  const { size } = state.config.gauge;
  const filled = state.gauge + gained;
  // A risky action arms the afterguard for as many beats as its level.
  const armed = gained > 0 ? levelOf(state.build.arts, "afterguard") : 0;
  return settle({
    ...state,
    streams: { ...state.streams, enemy: prng.state() },
    player: played.player,
    enemies: played.enemies,
    build: { ...state.build, subs },
    gauge: filled % size,
    spirit: state.spirit + gained,
    picks: state.picks + Math.floor(filled / size),
    guard: Math.max(state.guard - 1, armed, 0),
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
  return typeof actionOf(state, move) !== "string";
}

/**
 * Plays one move of the run.
 *
 * @returns A new state; `state` is left unchanged.
 * @throws InvalidMoveError (`ERR_INVALID_MOVE`) exactly when
 *   `canApply(state, move)` is false.
 */
export function applyMove(state: State, move: Move): State {
  const action = actionOf(state, move);
  if (typeof action === "string") {
    throw new InvalidMoveError(action);
  }
  switch (action.t) {
    case "weapon":
      return chooseWeapon(state, action.id);
    case "take":
      return settle({ ...takeOption(state, action.option), picks: state.picks - 1 });
    case "reroll":
      return { ...openPick(state), rerolls: state.rerolls - 1 };
    case "continue":
      return startBattle(state, state.battle + 1);
    case "move":
    case "strike":
    case "charge":
    case "parry":
    case "wait":
      return beat(state, action);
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
