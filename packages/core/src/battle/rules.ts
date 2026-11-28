import { InvalidMoveError, type InvalidMoveReason } from "../errors.js";
import { resumePrng } from "../prng.js";

import { hitRow, openBeat, plainKit, type Arena, type Beat } from "./beat.js";
import { isPlayerCell } from "./board.js";
import { advanceEnemies } from "./enemies.js";
import type { BeatEvent, Cell, Move, Phase, State } from "./state.js";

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

function phaseRefusal(phase: Phase): InvalidMoveReason | undefined {
  switch (phase) {
    case "battle":
      return undefined;
    case "over":
      return "game-over";
    case "weapon":
    case "pick":
    case "interlude":
      return "wrong-phase";
  }
}

/**
 * Reads a move against the state: the action to play, or why there is none.
 *
 * @remarks
 * `game-over` for a finished state, `wrong-phase` for any other state not in
 * a battle, `not-a-move` for a kind that is not a battle move or a step
 * without a direction, and `off-territory` for a step off the territory.
 */
function actionOf(state: Arena, move: Move): Action | InvalidMoveReason {
  const refusal = phaseRefusal(state.phase);
  if (refusal !== undefined) {
    return refusal;
  }
  if (!MOVE_KINDS.has(move.t)) {
    return "not-a-move";
  }
  switch (move.t) {
    case "move": {
      const step = STEPS.get(move.dir);
      if (step === undefined) {
        return "not-a-move";
      }
      const to = { col: state.player.col + step.col, row: state.player.row + step.row };
      return isPlayerCell(state.config, to) ? { t: "move", to } : "off-territory";
    }
    case "strike":
    case "charge":
    case "parry":
    case "wait":
      return move;
  }
}

function strike(beat: Beat): void {
  const { player, config, kit } = beat;
  const { chargeMax } = config.player;
  const full =
    player.charge >= chargeMax ||
    (kit.frontFull && player.col === config.board.territory);
  const charged = full ? Math.max(chargeMax, player.charge) : player.charge;
  // A slice, not an index: a column the table does not list adds nothing.
  const damage = kit.strikeDamage
    .slice(player.col - 1, player.col)
    .reduce((sum, byColumn) => sum + byColumn, kit.chargeDamage * charged);
  const reach = full ? beat.enemies.length : kit.reach;
  const hits = hitRow(beat, player.row, damage, reach);
  beat.strike = { col: player.col, damage, reach, hits, full };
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

/** What a beat is played with, beside the state and the move. */
export interface BeatParts extends Pick<Beat, "kit" | "prng" | "events"> {
  /** Step 2 of a beat: each sub-weapon due fires. */
  readonly fireSubWeapons: (beat: Beat) => void;
  /** Step 4 of a beat: the spirit the beat earned is added. */
  readonly fillGauge: (beat: Beat) => void;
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
export function canApply(state: Arena, move: Move): boolean {
  return refusalOf(state, move) === undefined;
}

/**
 * Why the state refuses the move, or `undefined` when `canApply` is true.
 *
 * @remarks
 * The run reads a battle move's refusal through it, so `InvalidMoveError`
 * names the same reason through the run as through a bare battle.
 */
export function refusalOf(state: Arena, move: Move): InvalidMoveReason | undefined {
  const action = actionOf(state, move);
  return typeof action === "string" ? action : undefined;
}

/**
 * Plays the first four steps of a beat on a copy of the state, in the order
 * the rules fix: the player's action, the sub-weapons due, every enemy's
 * advance, then the gauge.
 *
 * @remarks
 * The one place the order of a beat lives: a bare battle and the run both
 * play through it, and each then reads the end of the beat off the copy.
 *
 * @returns The copy as the beat left it; `state` is left unchanged.
 * @throws InvalidMoveError (`ERR_INVALID_MOVE`) exactly when
 *   `canApply(state, move)` is false.
 */
export function playBeat(state: Arena, move: Move, parts: BeatParts): Beat {
  const action = actionOf(state, move);
  if (typeof action === "string") {
    throw new InvalidMoveError(action);
  }
  const beat = openBeat(state, parts);
  act(beat, action);
  parts.fireSubWeapons(beat);
  advanceEnemies(beat);
  parts.fillGauge(beat);
  return beat;
}

function nothing(): void {
  // A bare battle has no build: no sub-weapon fires and no gauge fills.
}

/**
 * Plays one beat of a bare battle: the player's action, every enemy's
 * advance, then the end check.
 *
 * @returns A new state whose `lastBeat` lists what the beat did; `state` is
 *   left unchanged. A battle whose every enemy is at 0 moves to `interlude`,
 *   and one whose player is at 0 to `over`.
 * @throws InvalidMoveError (`ERR_INVALID_MOVE`) exactly when
 *   `canApply(state, move)` is false.
 */
export function applyMove(state: State, move: Move): State {
  const prng = resumePrng(state.streams.enemy);
  const events: BeatEvent[] = [];
  const beat = playBeat(state, move, {
    kit: plainKit(state.config),
    prng,
    events,
    fireSubWeapons: nothing,
    fillGauge: nothing,
  });
  return {
    ...state,
    phase: phaseAfter(beat),
    streams: { ...state.streams, enemy: prng.state() },
    player: beat.player,
    enemies: beat.enemies,
    lastBeat: events,
  };
}
