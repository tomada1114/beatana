import { ConfigMismatchError, RulesVersionError } from "../errors.js";
import { RULES_VERSION } from "../rules-version.js";

import { BEATANA_CONFIG, type RunConfig } from "./config.js";
import { createGame } from "./create.js";
import { applyMove, score } from "./rules.js";
import type { Move, State } from "./state.js";

/** Everything needed to reproduce a run, as plain JSON. */
export interface ReplayRecord {
  /** The `RULES_VERSION` the run was played under. */
  readonly v: number;
  /** The seed the run was created from. */
  readonly seed: number;
  /** The config the run was played under; `replay` accepts only the values of `BEATANA_CONFIG`. */
  readonly config: RunConfig;
  /** The moves played, in order. */
  readonly moves: readonly Move[];
}

/** Where a replayed run ends. */
export interface ReplayResult {
  /** The state after the last recorded move. */
  readonly state: State;
  /** The score of that state. */
  readonly score: number;
}

/**
 * Whether a carried value holds everything the rules' value does: the same
 * number at every leaf, a list of the same length for a list, and every field
 * of a table, whatever other fields the carried table holds.
 */
function holds(carried: unknown, rules: unknown): boolean {
  if (typeof rules !== "object" || rules === null) {
    return carried === rules;
  }
  if (
    typeof carried !== "object" ||
    carried === null ||
    Array.isArray(carried) !== Array.isArray(rules) ||
    (Array.isArray(carried) && carried.length !== Object.keys(rules).length)
  ) {
    return false;
  }
  const fields: Readonly<Record<string, unknown>> = { ...carried };
  return Object.entries(rules).every(([key, value]) => holds(fields[key], value));
}

/**
 * Reproduces a run: `applyMove` folded over `record.moves`, starting from
 * `createGame(record.seed, BEATANA_CONFIG)`.
 *
 * @remarks
 * The rules version decides the config; the record's copy is only compared,
 * so a record cannot set its own gauge or health bonus and with them its own
 * score.
 *
 * @throws RulesVersionError (`ERR_RULES_VERSION`) when `record.v` is not
 *   `RULES_VERSION`.
 * @throws ConfigMismatchError (`ERR_CONFIG_MISMATCH`) when `record.config`
 *   does not hold every value of `BEATANA_CONFIG`, at every depth; checked
 *   after the version and before any move.
 * @throws InvalidMoveError (`ERR_INVALID_MOVE`) when a recorded move is one
 *   `applyMove` rejects.
 */
export function replay(record: ReplayRecord): ReplayResult {
  if (record.v !== RULES_VERSION) {
    throw new RulesVersionError(RULES_VERSION);
  }
  // A record arrives as JSON, so its config is checked as a value of unknown shape.
  if (!holds(record.config, BEATANA_CONFIG)) {
    throw new ConfigMismatchError();
  }
  const state = record.moves.reduce<State>(
    (current, move) => applyMove(current, move),
    createGame(record.seed, BEATANA_CONFIG),
  );
  return { state, score: score(state) };
}
