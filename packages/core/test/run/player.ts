import { createPrng, seedFrom, type Prng } from "../../src/index.js";
import {
  BEATANA_CONFIG,
  applyMove,
  canApply,
  createGame,
  isOver,
  type Move,
  type State,
} from "../../src/run/index.js";

const BATTLE_MOVES: readonly Move[] = [
  { t: "move", dir: "up" },
  { t: "move", dir: "down" },
  { t: "move", dir: "forward" },
  { t: "move", dir: "back" },
  { t: "strike" },
  { t: "charge" },
  { t: "parry" },
  { t: "wait" },
];

const WEAPONS: readonly Move[] = [
  { t: "weapon", id: "blade" },
  { t: "weapon", id: "spear" },
  { t: "weapon", id: "shortblade" },
];

function drawn<T>(prng: Prng, items: readonly T[], fallback: T): T {
  return items[prng.nextInt(Math.max(1, items.length))] ?? fallback;
}

// Whether an announced attack lands on the cell during the next beat.
function landsOn(state: State, col: number, row: number): boolean {
  return state.enemies.some((enemy) =>
    enemy.announced.some(
      (announced) =>
        announced.t === "attack" &&
        announced.beats === 1 &&
        announced.cells.some((cell) => cell.col === col && cell.row === row),
    ),
  );
}

// The move of a player who reads the announcements: parry what lands, close
// in on a row with an enemy, strike from the front column, sometimes charged.
function careful(state: State, prng: Prng): Move {
  const { col, row, charge } = state.player;
  if (landsOn(state, col, row)) {
    return { t: "parry" };
  }
  const standing = state.enemies.filter((enemy) => enemy.health > 0);
  if (standing.some((enemy) => enemy.row === row)) {
    if (col < 3) {
      return landsOn(state, col + 1, row)
        ? { t: "charge" }
        : { t: "move", dir: "forward" };
    }
    return charge < 2 && prng.nextInt(3) === 0 ? { t: "charge" } : { t: "strike" };
  }
  const above = standing.some((enemy) => enemy.row < row);
  const next = above ? row - 1 : row + 1;
  if (landsOn(state, col, next)) {
    return { t: "wait" };
  }
  return { t: "move", dir: above ? "up" : "down" };
}

/**
 * One move of a scripted player, drawn from a generator of the test's own.
 * `carelessness` is the chance out of 100 that a beat is spent on any legal
 * battle move instead of a careful one, and that a pick is rerolled.
 */
export function scriptedMove(state: State, prng: Prng, carelessness: number): Move {
  switch (state.phase) {
    case "weapon":
      return drawn(prng, WEAPONS, { t: "weapon", id: "blade" });
    case "pick": {
      if (prng.nextInt(100) < carelessness && canApply(state, { t: "reroll" })) {
        return { t: "reroll" };
      }
      return { t: "take", slot: prng.nextInt(state.options.length) };
    }
    case "interlude":
      return { t: "continue" };
    case "battle": {
      if (prng.nextInt(100) < carelessness) {
        const legal = BATTLE_MOVES.filter((move) => canApply(state, move));
        return drawn(prng, legal, { t: "wait" });
      }
      const move = careful(state, prng);
      return canApply(state, move) ? move : { t: "wait" };
    }
    case "over":
      return { t: "wait" };
  }
}

/** A run played to its end, with every state it passed through. */
export interface PlayedRun {
  readonly seed: number;
  /** `states[i]` is the state `moves[i]` was played on; the last one is the end. */
  readonly states: readonly State[];
  readonly moves: readonly Move[];
  readonly end: State;
}

/** How many moves a scripted run may take; none comes near it. */
export const MOVE_CAP = 4000;

/**
 * Plays a whole run with the scripted player. `salt` names the generator the
 * moves come from, so two runs of one seed can be played differently.
 */
export function playRun(seed: number, carelessness: number, salt = "run"): PlayedRun {
  const prng = createPrng(seedFrom(salt + ":" + String(seed)));
  const states: State[] = [createGame(seed, BEATANA_CONFIG)];
  const moves: Move[] = [];
  let state = states[0] ?? createGame(seed, BEATANA_CONFIG);
  while (!isOver(state) && moves.length < MOVE_CAP) {
    const move = scriptedMove(state, prng, carelessness);
    state = applyMove(state, move);
    moves.push(move);
    states.push(state);
  }
  return { seed, states, moves, end: state };
}
