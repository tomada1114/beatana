import * as core from "@beatana/core";

import { bestKey, recordBest } from "../daily/daily.js";
import { type KeyValueStore } from "../platform/platform.js";
import { type Run } from "../run/run.js";
import { strings } from "../strings/ja.js";

import { buildItems, buildLine } from "./build-view.js";

/** What a Result button does. */
export type ResultAction = "copy" | "again" | "practice" | "title";

/** Everything Result draws, derived from the finished run. */
export interface ResultView {
  readonly headline: string;
  readonly score: string;
  /** The spirit and the health bonus the score adds up from; on a clear only. */
  readonly breakdown: string | null;
  /** "New best!"; on a Daily whose stored best rose only. */
  readonly newBest: string | null;
  /** How far the run got; on a fallen run only. */
  readonly reached: string | null;
  /** The final build on one line. */
  readonly build: string;
  /** The text Copy result copies; `null` for Practice. */
  readonly share: string | null;
  /** The buttons in focus order; Copy result on a Daily only. */
  readonly buttons: readonly {
    readonly action: ResultAction;
    readonly label: string;
  }[];
}

/**
 * Stores a finished Daily run's score when it is a new best.
 *
 * @returns Whether the stored best rose; always `false` for Practice, which
 *   keeps no best.
 */
export function recordRunBest(
  storage: KeyValueStore,
  slug: string,
  run: Pick<Run, "state" | "day">,
): boolean {
  if (run.day === null) return false;
  return recordBest(storage, bestKey(slug, run.day), core.score(run.state));
}

/**
 * Maps a finished run to what Result draws.
 *
 * @param title - The game's display name, which opens the share text.
 * @param newBest - Whether the stored Daily best rose with this run.
 */
export function toResultView(
  run: Pick<Run, "state" | "day">,
  title: string,
  newBest: boolean,
): ResultView {
  const { state, day } = run;
  const points = core.score(state);
  const won = state.player.health > 0;
  const daily = day !== null;
  return {
    headline: won ? strings.cleared : strings.fallen,
    score: strings.score(points),
    // The bonus is what core's score adds to the spirit: the rule stays in core.
    breakdown: won ? strings.breakdown(state.spirit, points - state.spirit) : null,
    newBest: daily && newBest ? strings.newBest : null,
    reached: won ? null : strings.reached(state.battle, state.lineups.length),
    build: buildLine(state.build),
    share: daily
      ? strings.share(
          title,
          day,
          points,
          buildItems(state.build).map((item) => item.name),
        )
      : null,
    buttons: [
      ...(daily ? [{ action: "copy" as const, label: strings.copyResult }] : []),
      { action: "again", label: strings.again },
      { action: "practice", label: strings.practice },
      { action: "title", label: strings.title },
    ],
  };
}
