import { InvalidMoveError, type InvalidMoveReason } from "../errors.js";

import { hurtEnemy, openBeat, type Beat } from "./beat.js";
import { isPlayerCell } from "./board.js";
import { advanceEnemies } from "./enemies.js";
import type { Cell, Move, Phase, State } from "./state.js";
import { openStream } from "./stream.js";

/** A move found legal: a step carries the cell it leads to. */
type Action =
  { readonly t: "move"; readonly to: Cell } | Exclude<Move, { readonly t: "move" }>;

// A Map, not an object: a direction arrives as JSON, and "constructor" must
// not find a member.
const STEPS: ReadonlyMap<string, Cell> = new Map([
  ["up", { col: 0, row: -1 }],
  ["down", { col: 0, row: 1 }],
  ["forward", { col: 1, row: 0 }],
  ["back", { col: -1, row: 0 }],
]);

// A move arrives as JSON, so an unknown kind is checked at runtime before the
// exhaustive switch below.
const MOVE_KINDS: ReadonlySet<string> = new Set<Move["t"]>([
  "move",
  "strike",
  "charge",
  "parry",
  "wait",
]);

/**
 * Reads a move against the state: the action to play, or why there is none.
 *
 * @remarks
 * The reasons are the nearest of the two `InvalidMoveError` knows: `game-over`
 * for a state that is not in a battle, `cell-out-of-range` for a step off the
 * territory and for a move that is not a battle move.
 */
function actionOf(state: State, move: Move): Action | InvalidMoveReason {
  if (state.phase !== "battle") {
    return "game-over";
  }
  if (!MOVE_KINDS.has(move.t)) {
    return "cell-out-of-range";
  }
  switch (move.t) {
    case "move": {
      const step = STEPS.get(move.dir);
      if (step === undefined) {
        return "cell-out-of-range";
      }
      const to = { col: state.player.col + step.col, row: state.player.row + step.row };
      return isPlayerCell(state.config, to) ? { t: "move", to } : "cell-out-of-range";
    }
    case "strike":
    case "charge":
    case "parry":
    case "wait":
      return move;
  }
}

function strike(beat: Beat): void {
  const { player, config } = beat;
  const { strikeDamage, chargeDamage, chargeMax } = config.player;
  // A slice, not an index: a column the table does not list adds nothing.
  const damage = strikeDamage
    .slice(player.col - 1, player.col)
    .reduce((sum, byColumn) => sum + byColumn, chargeDamage * player.charge);
  const inRow = [...beat.enemies.entries()]
    .filter(([, enemy]) => enemy.health > 0 && enemy.row === player.row)
    .sort(([, first], [, second]) => first.col - second.col);
  const reached = player.charge >= chargeMax ? inRow : inRow.slice(0, 1);
  for (const [index, enemy] of reached) {
    hurtEnemy(beat, index, enemy, damage);
  }
  player.charge = 0;
}

function act(beat: Beat, action: Action): void {
  const { player, config } = beat;
  switch (action.t) {
    case "move":
      player.col = action.to.col;
      player.row = action.to.row;
      return;
    case "strike":
      strike(beat);
      return;
    case "charge":
      player.charge = Math.min(config.player.chargeMax, player.charge + 1);
      return;
    case "parry":
      beat.parrying = true;
      return;
    case "wait":
      return;
  }
}

function fireSubWeapons(): void {
  // Step 2 of a beat. No sub-weapon exists yet: the build fires the ones due
  // here, after the player's action and before any enemy advances.
}

function fillGauge(): void {
  // Step 4 of a beat. No gauge exists yet: the run adds the spirit the beat
  // earned here, before the end check.
}

function phaseAfter(beat: Beat): Phase {
  if (beat.player.health === 0) {
    return "over";
  }
  return beat.enemies.every((enemy) => enemy.health === 0) ? "interlude" : "battle";
}

/**
 * Whether the state takes the move: a battle move, in phase `battle`, that
 * keeps the player inside the territory.
 *
 * @remarks
 * The only legality check: `applyMove` throws exactly when this is false, and
 * a move it refuses spends no beat.
 */
export function canApply(state: State, move: Move): boolean {
  return typeof actionOf(state, move) !== "string";
}

/**
 * Plays one beat: the player's action, the sub-weapons due, every enemy's
 * advance, the gauge, then the end check, in that order.
 *
 * @returns A new state whose `lastBeat` lists what the beat did; `state` is
 *   left unchanged. A battle whose every enemy is at 0 moves to `interlude`,
 *   and one whose player is at 0 to `over`.
 * @throws InvalidMoveError (`ERR_INVALID_MOVE`) exactly when
 *   `canApply(state, move)` is false.
 */
export function applyMove(state: State, move: Move): State {
  const action = actionOf(state, move);
  if (typeof action === "string") {
    throw new InvalidMoveError(action);
  }
  const stream = openStream(state.streams.enemy);
  const beat = openBeat(state, stream.prng);
  act(beat, action);
  fireSubWeapons();
  advanceEnemies(beat);
  fillGauge();
  return {
    ...state,
    phase: phaseAfter(beat),
    streams: { ...state.streams, enemy: stream.next },
    player: beat.player,
    enemies: beat.enemies,
    lastBeat: beat.events,
  };
}
