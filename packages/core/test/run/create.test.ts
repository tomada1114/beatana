import { describe, expect, it } from "vitest";

import { createPrng } from "../../src/index.js";
import { BEATANA_CONFIG, createGame, type RunConfig } from "../../src/run/index.js";
import { thrownBy } from "../thrown-by.js";

const SEEDS = Array.from({ length: 200 }, (_unused, seed) => seed);

function configOf(run: Partial<RunConfig["run"]>): RunConfig {
  return { ...BEATANA_CONFIG, run: { ...BEATANA_CONFIG.run, ...run } };
}

describe("createGame", () => {
  it("starts in phase weapon with a full-health player and an empty build", () => {
    const state = createGame(7, BEATANA_CONFIG);

    expect(state).toMatchObject({
      phase: "weapon",
      seed: 7,
      battle: 0,
      player: { col: 2, row: 2, health: 10, charge: 0 },
      enemies: [],
      build: { main: [], subs: [], arts: [] },
      gauge: 0,
      spirit: 0,
      rerolls: 2,
      picks: 0,
      options: [],
      guard: 0,
      lastBeat: [],
    });
    expect(state.config).toBe(BEATANA_CONFIG);
    expect(Object.keys(state).sort()).toStrictEqual([
      "battle",
      "build",
      "config",
      "enemies",
      "gauge",
      "guard",
      "lastBeat",
      "lineups",
      "options",
      "phase",
      "picks",
      "player",
      "rerolls",
      "seed",
      "spirit",
      "streams",
    ]);
  });

  it.each(SEEDS)(
    "draws five line-ups of 2, 2, 3, 3 and the boss alone: seed %d",
    (seed) => {
      const { lineups } = createGame(seed, BEATANA_CONFIG);

      expect(lineups.map((lineup) => lineup.length)).toStrictEqual([2, 2, 3, 3, 1]);
      expect(lineups[4]?.map((spawn) => spawn.kind)).toStrictEqual(["boss"]);
      for (const lineup of lineups.slice(0, 4)) {
        for (const spawn of lineup) {
          expect(["spearman", "archer", "thrower", "charger"]).toContain(spawn.kind);
        }
      }
      for (const lineup of lineups) {
        const cells = lineup.map(
          (spawn) => String(spawn.col) + ":" + String(spawn.row),
        );
        expect(new Set(cells).size).toBe(cells.length);
        for (const spawn of lineup) {
          expect([5, 6, 7]).toContain(spawn.col);
          expect([1, 2, 3]).toContain(spawn.row);
        }
      }
    },
  );

  it("draws every regular kind and every enemy cell somewhere in seeds 0 to 199", () => {
    const spawns = SEEDS.flatMap((seed) =>
      createGame(seed, BEATANA_CONFIG).lineups.flat(),
    );
    const bosses = spawns.filter((spawn) => spawn.kind === "boss");

    expect(new Set(spawns.map((spawn) => spawn.kind)).size).toBe(5);
    expect(new Set(bosses.map((spawn) => spawn.col * 10 + spawn.row)).size).toBe(9);
    expect(
      new Set(
        spawns
          .filter((spawn) => spawn.kind !== "boss")
          .map((spawn) => spawn.col * 10 + spawn.row),
      ).size,
    ).toBe(9);
  });

  it("gives another seed other line-ups", () => {
    const lineups = SEEDS.slice(0, 20).map((seed) =>
      JSON.stringify(createGame(seed, BEATANA_CONFIG).lineups),
    );

    expect(new Set(lineups).size).toBe(20);
  });

  // Stream i is seeded by the i-th value of the run seed's own generator.
  it.each([0, 1, 0xffffffff])("seeds three streams of their own: seed %d", (seed) => {
    const root = createPrng(seed);
    const [lineup, offers, enemy] = [root.nextU32(), root.nextU32(), root.nextU32()];

    const { streams } = createGame(seed, BEATANA_CONFIG);

    expect(streams.offers).toStrictEqual(createPrng(offers).state());
    expect(streams.enemy).toStrictEqual(createPrng(enemy).state());
    // The line-ups are already drawn, so that stream has moved on.
    expect(streams.lineup).not.toStrictEqual(createPrng(lineup).state());
    expect(Object.keys(streams)).toStrictEqual(["lineup", "offers", "enemy"]);
    for (const stream of Object.values(streams)) {
      expect(stream).toHaveLength(4);
    }
  });

  it("draws the line-ups from the lineup stream alone", () => {
    const lineup = createPrng(createPrng(3).nextU32());

    const state = createGame(3, configOf({ sizes: [1], regulars: ["archer"] }));

    // One regular battle of one archer: a kind out of 1, a cell out of 9, then
    // the boss's cell out of 9.
    const cells = [5, 6, 7].flatMap((col) => [1, 2, 3].map((row) => ({ col, row })));
    lineup.nextInt(1);
    const first = cells[lineup.nextInt(9)];
    const boss = cells[lineup.nextInt(9)];
    expect(state.lineups).toStrictEqual([
      [{ kind: "archer", ...first }],
      [{ kind: "boss", ...boss }],
    ]);
    expect(state.streams.lineup).toStrictEqual(lineup.state());
  });

  it.each([
    ["a negative one is its unsigned twin", -1, 0xffffffff],
    ["one above 2^32 wraps", 2 ** 32 + 5, 5],
    ["a fractional one is truncated", 7.9, 7],
    ["NaN is 0", Number.NaN, 0],
  ])("reads the seed as an unsigned 32-bit integer: %s", (_label, given, kept) => {
    const state = createGame(given, BEATANA_CONFIG);

    expect(state.seed).toBe(kept);
    expect(state).toStrictEqual(createGame(kept, BEATANA_CONFIG));
  });

  it("gives the same state for the same seed, as JSON data", () => {
    const state = createGame(20261128, BEATANA_CONFIG);

    expect(createGame(20261128, BEATANA_CONFIG)).toStrictEqual(state);
    expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
  });

  it.each([
    ["no regular battle size is below 1", configOf({ sizes: [2, 0] })],
    ["no battle holds more enemies than cells", configOf({ sizes: [10] })],
    ["a size is an integer", configOf({ sizes: [1.5] })],
    ["there is a regular kind to draw", configOf({ regulars: [] })],
    ["a regular kind is a known one", configOf({ regulars: ["ogre" as never] })],
    ["a pick offers at least one option", configOf({ options: 0 })],
    ["the option count is an integer", configOf({ options: 2.5 })],
    ["rerolls are not negative", configOf({ rerolls: -1 })],
    ["rerolls are an integer", configOf({ rerolls: 0.5 })],
    [
      "the gauge holds at least 1",
      { ...BEATANA_CONFIG, gauge: { ...BEATANA_CONFIG.gauge, size: 0 } },
    ],
    [
      "the gauge size is an integer",
      { ...BEATANA_CONFIG, gauge: { ...BEATANA_CONFIG.gauge, size: 2.5 } },
    ],
  ])("throws a RangeError unless %s", (_label, config) => {
    expect(thrownBy(() => createGame(0, config))).toBeInstanceOf(RangeError);
  });

  it("accepts a run of the boss alone and no reroll", () => {
    const state = createGame(0, configOf({ sizes: [], rerolls: 0 }));

    expect(
      state.lineups.map((lineup) => lineup.map((spawn) => spawn.kind)),
    ).toStrictEqual([["boss"]]);
    expect(state.rerolls).toBe(0);
  });
});
