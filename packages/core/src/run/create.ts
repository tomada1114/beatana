import { createPrng } from "../prng.js";

import type { RunConfig } from "./config.js";
import { drawLineups, enemyCells } from "./lineup.js";
import type { State } from "./state.js";

function isCount(value: number, min: number): boolean {
  return Number.isInteger(value) && value >= min;
}

function assertValidConfig(config: RunConfig): void {
  const { sizes, regulars, rerolls, options } = config.run;
  const cells = enemyCells(config).length;
  if (!sizes.every((size) => isCount(size, 1) && size <= cells)) {
    throw new RangeError(
      "config.run.sizes must be integers from 1 to the number of enemy cells.",
    );
  }
  if (
    (sizes.length > 0 && regulars.length === 0) ||
    !regulars.every((kind) => Object.hasOwn(config.enemies, kind))
  ) {
    throw new RangeError("config.run.regulars must list known enemy kinds.");
  }
  // A gauge of size 0 would never stop emptying.
  if (!isCount(config.gauge.size, 1) || !isCount(options, 1) || !isCount(rerolls, 0)) {
    throw new RangeError(
      "config needs integers: gauge.size and run.options of at least 1, run.rerolls of at least 0.",
    );
  }
}

/**
 * Starts a run: every battle's line-up drawn, the main weapon still to choose.
 *
 * @remarks
 * The run has three random streams, so that neither line-ups nor offers depend
 * on how many beats a player spends. Stream `i` is seeded by the `i`-th value
 * of the run seed's own generator: `lineup`, `offers`, `enemy`, in that order.
 * The same seed and config give the same state on every JavaScript engine.
 *
 * @param seed - Read as an unsigned 32-bit integer (`seed >>> 0`), which is the
 *   value the returned state carries.
 * @param config - The parameters the run is played under; the state carries
 *   them.
 * @throws RangeError when a battle size is not an integer from 1 to the number
 *   of enemy cells, a regular kind is unknown or none is listed, or the gauge
 *   size, option count or reroll count is not a usable integer; before
 *   anything is drawn.
 */
export function createGame(seed: number, config: RunConfig): State {
  assertValidConfig(config);
  const unsignedSeed = seed >>> 0;
  const root = createPrng(unsignedSeed);
  const lineup = createPrng(root.nextU32());
  const offers = createPrng(root.nextU32());
  const enemy = createPrng(root.nextU32());
  const lineups = drawLineups(lineup, config);
  const { startCol, startRow, health } = config.player;
  return {
    phase: "weapon",
    config,
    seed: unsignedSeed,
    streams: { lineup: lineup.state(), offers: offers.state(), enemy: enemy.state() },
    battle: 0,
    lineups,
    player: { col: startCol, row: startRow, health, charge: 0 },
    enemies: [],
    build: { main: [], subs: [], arts: [] },
    gauge: 0,
    spirit: 0,
    rerolls: config.run.rerolls,
    picks: 0,
    options: [],
    guard: 0,
    lastBeat: [],
  };
}
