import {
  BEATANA_CONFIG,
  InvalidMoveError,
  applyMove,
  canApply,
  type Build,
  type Enemy,
  type EnemySpawn,
  type InvalidMoveReason,
  type Move,
  type Player,
  type State,
} from "../../src/index.js";
import { enemyOf, streamAt } from "../battle/helpers.js";
import { thrownBy } from "../thrown-by.js";

/** Five line-ups written by hand, so a hand-built run does not depend on createGame. */
export const LINEUPS: readonly (readonly EnemySpawn[])[] = [
  [
    { kind: "spearman", col: 5, row: 2 },
    { kind: "archer", col: 7, row: 1 },
  ],
  [
    { kind: "thrower", col: 6, row: 3 },
    { kind: "charger", col: 7, row: 2 },
  ],
  [
    { kind: "archer", col: 5, row: 1 },
    { kind: "spearman", col: 6, row: 2 },
    { kind: "thrower", col: 7, row: 3 },
  ],
  [
    { kind: "charger", col: 5, row: 3 },
    { kind: "archer", col: 6, row: 1 },
    { kind: "spearman", col: 7, row: 2 },
  ],
  [{ kind: "boss", col: 6, row: 2 }],
];

/** What a hand-built run replaces in the default one. */
export interface RunChange extends Partial<
  Omit<State, "player" | "build" | "streams">
> {
  readonly player?: Partial<Player>;
  readonly build?: Partial<Build>;
  readonly streams?: Partial<State["streams"]>;
}

/**
 * A run built by hand: battle 1 against one Spearman that is far from its
 * cycle, the player at column 2, row 2 with 10 health and a level-1 blade.
 */
export function runOf(change: RunChange = {}): State {
  const { player, build, streams, ...rest } = change;
  return {
    phase: "battle",
    config: BEATANA_CONFIG,
    seed: 0,
    battle: 1,
    lineups: LINEUPS,
    enemies: [quiet("spearman", 5, 2)],
    gauge: 0,
    spirit: 0,
    rerolls: 2,
    picks: 0,
    options: [],
    guard: 0,
    lastBeat: [],
    ...rest,
    // Each stream stands somewhere of its own, so a test sees which one moved.
    streams: {
      lineup: streamAt(9, 0),
      offers: streamAt(8, 0),
      enemy: streamAt(0, 1),
      ...streams,
    },
    player: { col: 2, row: 2, health: 10, charge: 0, ...player },
    build: { main: [{ id: "blade", level: 1 }], subs: [], arts: [], ...build },
  };
}

/** An enemy whose cycle is far off, so a test's beats are the player's alone. */
export function quiet(
  kind: Enemy["kind"],
  col: number,
  row: number,
  change: Partial<Enemy> = {},
): Enemy {
  return enemyOf(kind, col, row, { timer: 99, ...change });
}

/** Every state a list of moves passes through, the last one last. */
export function play(state: State, moves: readonly Move[]): State[] {
  const states: State[] = [];
  let current = state;
  for (const move of moves) {
    current = applyMove(current, move);
    states.push(current);
  }
  return states;
}

/** The state a list of moves ends on. */
export function after(state: State, moves: readonly Move[]): State {
  return moves.reduce((current, move) => applyMove(current, move), state);
}

export const WAIT: Move = { t: "wait" };
export const STRIKE: Move = { t: "strike" };
export const PARRY: Move = { t: "parry" };
export const CHARGE: Move = { t: "charge" };

/** Every kind of move, with a legal value where it carries one. */
export const EVERY_MOVE: readonly Move[] = [
  { t: "weapon", id: "blade" },
  { t: "move", dir: "up" },
  STRIKE,
  CHARGE,
  PARRY,
  WAIT,
  { t: "take", slot: 0 },
  { t: "reroll" },
  { t: "continue" },
];

/** How a state answers a move it must refuse. */
export function refusalOf(state: State, move: Move): unknown {
  const frozen = JSON.stringify(state);
  const error = thrownBy(() => applyMove(state, move));
  return {
    can: canApply(state, move),
    code: error instanceof InvalidMoveError ? error.code : error,
    reason: error instanceof InvalidMoveError ? error.reason : undefined,
    untouched: JSON.stringify(state) === frozen,
  };
}

/** What `refusalOf` gives for a move refused for `reason`: nothing applied, nothing changed. */
export function refused(reason: InvalidMoveReason): unknown {
  return { can: false, code: "ERR_INVALID_MOVE", reason, untouched: true };
}
