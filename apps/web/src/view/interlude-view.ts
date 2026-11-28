import * as core from "@beatana/core";

import { strings } from "../strings/ja.js";

import { buildItems, type BuildItemView } from "./build-view.js";

/** Everything Interlude draws, derived from a core `State` in phase `interlude`. */
export interface InterludeView {
  readonly headline: string;
  readonly health: string;
  readonly score: string;
  /** Which battle comes next. */
  readonly next: string;
  /** The next battle's line-up by name; the boss's battle reads as the boss alone. */
  readonly lineup: string;
  readonly items: readonly BuildItemView[];
}

/** Maps a core state to what Interlude draws; never mutates `state`. */
export function toInterludeView(state: core.State): InterludeView {
  const { player, config, battle, lineups } = state;
  // `battle` counts from 1, so it is also the next line-up's index.
  const next = lineups.slice(battle, battle + 1).flat();
  return {
    headline: strings.battleCleared(battle),
    health: strings.health(player.health, config.player.health),
    score: strings.score(core.score(state)),
    next: strings.nextBattle(battle + 1, lineups.length),
    lineup: next.map((spawn) => strings.enemy[spawn.kind]).join(strings.buildSeparator),
    items: buildItems(state.build),
  };
}
