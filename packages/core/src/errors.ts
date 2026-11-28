/**
 * Why a move was rejected.
 *
 * @remarks
 * - `not-a-move`: no move the rules know: an unknown kind, or a step without
 *   one of the four directions.
 * - `wrong-phase`: a move the current phase does not take.
 * - `off-territory`: a step that leaves the player's territory.
 * - `unknown-weapon`: a weapon the run cannot start with.
 * - `not-offered`: a take of a slot that holds no option.
 * - `no-reroll`: a reroll with none left.
 * - `game-over`: any move once the run is over.
 */
export type InvalidMoveReason =
  | "not-a-move"
  | "wrong-phase"
  | "off-territory"
  | "unknown-weapon"
  | "not-offered"
  | "no-reroll"
  | "game-over";

const INVALID_MOVE_MESSAGES: Record<InvalidMoveReason, string> = {
  "not-a-move": "move must be a move the rules know, and a step must name a direction.",
  "wrong-phase": "move must be one the current phase takes.",
  "off-territory": "A step must keep the player inside the territory.",
  "unknown-weapon": "move.id must name a weapon the run can start with.",
  "not-offered": "move.slot must be the index of an offered option.",
  "no-reroll": "No reroll is left.",
  "game-over": "The run is over: no further move is accepted.",
};

/**
 * Thrown by `applyMove` for a move the rules do not accept.
 *
 * @remarks
 * It marks a caller bug: check `canApply` before calling.
 */
export class InvalidMoveError extends Error {
  /** The stable identifier to branch on. */
  readonly code = "ERR_INVALID_MOVE" as const;

  /** Which rejection happened. */
  readonly reason: InvalidMoveReason;

  /**
   * @param reason - Which rejection happened.
   */
  constructor(reason: InvalidMoveReason) {
    super(INVALID_MOVE_MESSAGES[reason]);
    this.name = "InvalidMoveError";
    this.reason = reason;
  }
}

/**
 * Thrown by `replay` for a record played under another rules version.
 *
 * @remarks
 * Such a record is rejected, never reinterpreted under the current rules.
 */
export class RulesVersionError extends Error {
  /** The stable identifier to branch on. */
  readonly code = "ERR_RULES_VERSION" as const;

  /** The only rules version this build replays. */
  readonly expected: number;

  /**
   * @param expected - The only rules version this build replays.
   */
  constructor(expected: number) {
    super("record.v must be rules version " + String(expected) + ".");
    this.name = "RulesVersionError";
    this.expected = expected;
  }
}

/**
 * Thrown by `replay` for a record whose config is not the one its rules
 * version is played under.
 *
 * @remarks
 * Such a record is rejected, never replayed under the config it carries.
 */
export class ConfigMismatchError extends Error {
  /** The stable identifier to branch on. */
  readonly code = "ERR_CONFIG_MISMATCH" as const;

  constructor() {
    super("record.config must be the config of the record's rules version.");
    this.name = "ConfigMismatchError";
  }
}
