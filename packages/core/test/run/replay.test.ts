import { describe, expect, it } from "vitest";

import {
  ConfigMismatchError,
  InvalidMoveError,
  RULES_VERSION,
  RulesVersionError,
} from "../../src/index.js";
import {
  BEATANA_CONFIG,
  applyMove,
  createGame,
  isOver,
  replay,
  score,
  type Move,
  type ReplayRecord,
} from "../../src/run/index.js";
import { thrownBy } from "../thrown-by.js";

const OPENING: readonly Move[] = [
  { t: "weapon", id: "spear" },
  { t: "move", dir: "forward" },
  { t: "charge" },
  { t: "strike" },
];

function recordOf(moves: readonly Move[], seed = 1): ReplayRecord {
  return { v: 1, seed, config: BEATANA_CONFIG, moves };
}

// A record arrives as JSON, so a test builds one the same way, config of any shape.
function parsedRecord(config: unknown, moves: readonly Move[] = []): ReplayRecord {
  return JSON.parse(JSON.stringify({ v: 1, seed: 1, config, moves })) as ReplayRecord;
}

function withGauge(gauge: unknown): unknown {
  return { ...BEATANA_CONFIG, gauge };
}

// A player who only waits falls in the first battle: every seed here does.
function lostRun(seed: number): Move[] {
  const moves: Move[] = [{ t: "weapon", id: "blade" }];
  let state = applyMove(createGame(seed, BEATANA_CONFIG), { t: "weapon", id: "blade" });
  while (!isOver(state) && moves.length < 2000) {
    state = applyMove(state, { t: "wait" });
    moves.push({ t: "wait" });
  }
  return moves;
}

describe("replay", () => {
  it("returns the start state and a score of 0 for a record with no move", () => {
    expect(replay(recordOf([]))).toStrictEqual({
      state: createGame(1, BEATANA_CONFIG),
      score: 0,
    });
  });

  it("applies the recorded moves in order", () => {
    const state = OPENING.reduce(
      (current, move) => applyMove(current, move),
      createGame(1, BEATANA_CONFIG),
    );

    expect(replay(recordOf(OPENING))).toStrictEqual({ state, score: score(state) });
    expect(replay(recordOf(OPENING)).state.build.main).toStrictEqual([
      { id: "spear", level: 1 },
    ]);
  });

  it("creates the run from the record's seed, under the rules' own config", () => {
    const result = replay(parsedRecord(BEATANA_CONFIG));

    expect(replay(recordOf([], 77)).state).toStrictEqual(
      createGame(77, BEATANA_CONFIG),
    );
    expect(result.state.config).toBe(BEATANA_CONFIG);
  });

  it("scores a lost run by its spirit alone", () => {
    const result = replay(recordOf(lostRun(3), 3));

    expect(result.state.phase).toBe("over");
    expect(result.state.player.health).toBe(0);
    expect(result.score).toBe(0);
  });

  it.each([
    ["a larger health bonus", { ...BEATANA_CONFIG, score: { health: 1000 } }],
    ["a smaller gauge", withGauge({ ...BEATANA_CONFIG.gauge, size: 1 })],
    ["a richer parry", withGauge({ ...BEATANA_CONFIG.gauge, parry: 50 })],
    ["a richer column", withGauge({ ...BEATANA_CONFIG.gauge, column: [0, 1, 20] })],
    ["a shorter column table", withGauge({ ...BEATANA_CONFIG.gauge, column: [0, 1] })],
    [
      "a longer column table",
      withGauge({ ...BEATANA_CONFIG.gauge, column: [0, 1, 2, 3] }),
    ],
    [
      "a weaker boss",
      {
        ...BEATANA_CONFIG,
        enemies: { ...BEATANA_CONFIG.enemies, boss: { health: 1 } },
      },
    ],
    [
      "a shorter run",
      { ...BEATANA_CONFIG, run: { ...BEATANA_CONFIG.run, sizes: [1] } },
    ],
    [
      "a healthier player",
      { ...BEATANA_CONFIG, player: { ...BEATANA_CONFIG.player, health: 99 } },
    ],
  ])(
    "throws ERR_CONFIG_MISMATCH for a record that sets itself %s",
    (_label, config) => {
      const error = thrownBy(() => replay(parsedRecord(config, OPENING)));

      expect(error).toBeInstanceOf(ConfigMismatchError);
      expect(error).toMatchObject({ code: "ERR_CONFIG_MISMATCH" });
    },
  );

  const withoutScore = Object.fromEntries(
    Object.entries(BEATANA_CONFIG).filter(([key]) => key !== "score"),
  );
  const withoutParry = Object.fromEntries(
    Object.entries(BEATANA_CONFIG.gauge).filter(([key]) => key !== "parry"),
  );

  it.each([
    ["missing", undefined],
    ["null", null],
    ["a string", "beatana"],
    ["a number", 7],
    ["an array", []],
    ["an empty object", {}],
    ["a field of another type", withGauge({ ...BEATANA_CONFIG.gauge, size: "10" })],
    [
      "a table where a number belongs",
      withGauge({ ...BEATANA_CONFIG.gauge, size: [10] }),
    ],
    ["a number where a table belongs", withGauge(10)],
    ["null where a table belongs", withGauge(null)],
    ["a list where a table belongs", withGauge([10, 3, 5])],
    [
      "a table where a list belongs",
      withGauge({ ...BEATANA_CONFIG.gauge, column: { 0: 0, 1: 1, 2: 2 } }),
    ],
    ["a missing field", withoutScore],
    ["a missing nested field", withGauge(withoutParry)],
  ])("throws ERR_CONFIG_MISMATCH for a config that is %s", (_label, config) => {
    expect(thrownBy(() => replay(parsedRecord(config)))).toBeInstanceOf(
      ConfigMismatchError,
    );
  });

  it("accepts a config equal by value to BEATANA_CONFIG", () => {
    const parsed = replay(parsedRecord(BEATANA_CONFIG, OPENING));

    expect(parsed).toStrictEqual(replay(recordOf(OPENING)));
  });

  it("ignores a config key BEATANA_CONFIG does not have, at any depth", () => {
    const config = {
      ...BEATANA_CONFIG,
      bonus: 1000,
      gauge: { ...BEATANA_CONFIG.gauge, bonus: 1000 },
    };

    expect(replay(parsedRecord(config, OPENING))).toStrictEqual(
      replay(recordOf(OPENING)),
    );
  });

  it("checks the version before the config", () => {
    const record = parsedRecord(withGauge(null));

    expect(thrownBy(() => replay({ ...record, v: 2 }))).toBeInstanceOf(
      RulesVersionError,
    );
  });

  it("checks the config before the moves", () => {
    const record = parsedRecord(withGauge(null), [{ t: "continue" }]);

    expect(thrownBy(() => replay(record))).toBeInstanceOf(ConfigMismatchError);
  });

  it("leaves the record unchanged", () => {
    const record = recordOf(OPENING);
    const copy: unknown = JSON.parse(JSON.stringify(record));

    replay(record);

    expect(record).toStrictEqual(copy);
  });

  it("starts the rules history at the version it accepts", () => {
    expect(() => replay({ ...recordOf([]), v: RULES_VERSION })).not.toThrow();
  });

  it.each([2, 0, -1, 1.5, Number.NaN])(
    "throws ERR_RULES_VERSION for a record of version %d",
    (v) => {
      const error = thrownBy(() => replay({ ...recordOf([]), v }));

      expect(error).toBeInstanceOf(RulesVersionError);
      expect(error).toMatchObject({ code: "ERR_RULES_VERSION", expected: 1 });
    },
  );

  it("checks the version before it reads the moves", () => {
    const error = thrownBy(() => replay({ ...recordOf([{ t: "continue" }]), v: 2 }));

    expect(error).toBeInstanceOf(RulesVersionError);
  });

  it.each([
    ["a battle move before the weapon is chosen", [{ t: "wait" }]],
    ["a second weapon", [...OPENING, { t: "weapon", id: "blade" }]],
    ["a take with no pick open", [...OPENING, { t: "take", slot: 0 }]],
  ] as const)("throws ERR_INVALID_MOVE for %s", (_label, moves) => {
    const error = thrownBy(() => replay(recordOf(moves)));

    expect(error).toBeInstanceOf(InvalidMoveError);
    expect(error).toMatchObject({
      code: "ERR_INVALID_MOVE",
      reason: "cell-out-of-range",
    });
  });

  it("throws ERR_INVALID_MOVE for a move recorded after the run is over", () => {
    const moves = lostRun(3);

    const error = thrownBy(() => replay(recordOf([...moves, { t: "wait" }], 3)));

    expect(error).toBeInstanceOf(InvalidMoveError);
    expect(error).toMatchObject({ code: "ERR_INVALID_MOVE", reason: "game-over" });
  });
});
