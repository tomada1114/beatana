import * as core from "@beatana/core";

/** What a run starts from: a Practice seed, or the session's UTC day of the Daily. */
export type RunStart = { readonly seed: number } | { readonly day: string };

/**
 * A run as the scenes hand it on: the current core state and the moves that
 * led to it. Plain data, so it travels as scene start data.
 */
export interface Run {
  readonly seed: number;
  /** The session's UTC day of a Daily run; `null` for Practice. */
  readonly day: string | null;
  readonly state: core.State;
  /** Every move played, in order; with the seed they make the replay record. */
  readonly moves: readonly core.Move[];
}

/** Starts a run in phase `weapon`; a Daily derives its seed from the day and the slug. */
export function startRun(start: RunStart, slug: string): Run {
  const seed = "day" in start ? core.dailySeed(start.day, slug) : start.seed;
  const state = core.createGame(seed, core.BEATANA_CONFIG);
  return { seed: state.seed, day: "day" in start ? start.day : null, state, moves: [] };
}

/**
 * Plays one move: the legality check first, then the move.
 *
 * @returns The run after the move; `null` when the state does not take it, so
 *   the caller shows nothing and spends no beat.
 */
export function play(run: Run, move: core.Move): Run | null {
  // The guard comes first: an invalid input does nothing visible, and catching
  // ERR_INVALID_MOVE as control flow would hide a real bug.
  if (!core.canApply(run.state, move)) return null;
  return {
    ...run,
    state: core.applyMove(run.state, move),
    moves: [...run.moves, move],
  };
}

/**
 * Takes the first option of every open pick, until the run leaves phase `pick`.
 *
 * @remarks
 * Stands in for the Pick overlay: the overlay replaces the one call of this.
 */
export function takeFirstOptions(run: Run): Run {
  let current = run;
  while (current.state.phase === "pick") {
    const taken = play(current, { t: "take", slot: 0 });
    if (taken === null) return current;
    current = taken;
  }
  return current;
}

function isBeat(move: core.Move): boolean {
  switch (move.t) {
    case "move":
    case "strike":
    case "charge":
    case "parry":
    case "wait":
      return true;
    case "weapon":
    case "take":
    case "reroll":
    case "continue":
      return false;
  }
}

/** The beats played in the run: its battle moves, and no other move. */
export function beatCount(run: Run): number {
  return run.moves.filter(isBeat).length;
}

/** The record `core.replay` reproduces the run from. */
export function replayRecord(run: Run): core.ReplayRecord {
  return {
    v: core.RULES_VERSION,
    seed: run.seed,
    config: run.state.config,
    moves: run.moves,
  };
}

/** What "Again" starts from: the same day for a Daily, the same seed for Practice. */
export function restartOf(run: Run): RunStart {
  return run.day === null ? { seed: run.seed } : { day: run.day };
}
