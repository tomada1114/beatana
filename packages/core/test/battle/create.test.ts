import { describe, expect, it } from "vitest";

import {
  BATTLE_CONFIG,
  createBattle,
  type BattleSetup,
  type EnemyKind,
  type EnemySpawn,
} from "../../src/battle/index.js";
import { thrownBy } from "../thrown-by.js";

const SETUP: BattleSetup = {
  health: 10,
  enemies: [
    { kind: "spearman", col: 5, row: 2 },
    { kind: "archer", col: 7, row: 1 },
  ],
  enemyStream: [7, 8, 9, 10],
};

function setupOf(enemies: readonly EnemySpawn[], health = 10): BattleSetup {
  return { health, enemies, enemyStream: [7, 8, 9, 10] };
}

describe("createBattle", () => {
  it("starts a battle with the player on the start cell and every enemy fresh", () => {
    expect(createBattle(BATTLE_CONFIG, SETUP)).toStrictEqual({
      phase: "battle",
      config: BATTLE_CONFIG,
      streams: { enemy: [7, 8, 9, 10] },
      player: { col: 2, row: 2, health: 10, charge: 0 },
      enemies: [
        {
          kind: "spearman",
          col: 5,
          row: 2,
          health: 6,
          attack: "thrust",
          timer: 3,
          announced: [],
        },
        {
          kind: "archer",
          col: 7,
          row: 1,
          health: 6,
          attack: "mark",
          timer: 2,
          announced: [],
        },
      ],
      lastBeat: [],
    });
  });

  it.each([
    ["spearman", 6, "thrust", 3],
    ["archer", 6, "mark", 2],
    ["thrower", 8, "blast", 4],
    ["charger", 10, "rush", 1],
    ["boss", 30, "thrust", 3],
  ] as const)(
    "gives a %s %d health, the %s and a first cycle of %d beats",
    (kind, health, attack, timer) => {
      const state = createBattle(BATTLE_CONFIG, setupOf([{ kind, col: 6, row: 2 }]));

      expect(state.enemies).toStrictEqual([
        { kind, col: 6, row: 2, health, attack, timer, announced: [] },
      ]);
    },
  );

  it.each([1, 4, 10, 11])("carries the %d health the player enters with", (health) => {
    const state = createBattle(BATTLE_CONFIG, setupOf(SETUP.enemies, health));

    expect(state.player).toStrictEqual({ col: 2, row: 2, health, charge: 0 });
  });

  it("keeps a copy of the enemy stream's four words", () => {
    const state = createBattle(BATTLE_CONFIG, SETUP);

    expect(state.streams).toStrictEqual({ enemy: [7, 8, 9, 10] });
    expect(state.streams.enemy).not.toBe(SETUP.enemyStream);
  });

  it.each([
    ["all zero", [0, 0, 0, 0]],
    ["three words", [7, 8, 9]],
    ["a negative word", [7, -8, 9, 10]],
    ["a fractional word", [7, 8.5, 9, 10]],
    ["one number", 7],
  ])("refuses an enemy stream that is not a generator's words: %s", (_label, given) => {
    // A setup can come from stored JSON, so the tuple type proves nothing.
    const setup = { ...SETUP, enemyStream: given as never };

    expect(thrownBy(() => createBattle(BATTLE_CONFIG, setup))).toBeInstanceOf(
      RangeError,
    );
  });

  it("accepts every cell of the enemy territory", () => {
    const cells = [5, 6, 7].flatMap((col) => [1, 2, 3].map((row) => ({ col, row })));
    const enemies = cells.map((cell) => ({ kind: "archer" as const, ...cell }));

    const state = createBattle(BATTLE_CONFIG, setupOf(enemies));

    expect(state.enemies.map(({ col, row }) => ({ col, row }))).toStrictEqual(cells);
  });

  it("is JSON data", () => {
    const state = createBattle(BATTLE_CONFIG, SETUP);

    expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
  });

  it("leaves the setup unchanged", () => {
    const before = JSON.stringify(SETUP);

    createBattle(BATTLE_CONFIG, SETUP);

    expect(JSON.stringify(SETUP)).toBe(before);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects a health of %d",
    (health) => {
      const error = thrownBy(() =>
        createBattle(BATTLE_CONFIG, setupOf(SETUP.enemies, health)),
      );

      expect(error).toBeInstanceOf(RangeError);
    },
  );

  it("rejects a battle with no enemy", () => {
    expect(thrownBy(() => createBattle(BATTLE_CONFIG, setupOf([])))).toBeInstanceOf(
      RangeError,
    );
  });

  it.each(["ninja", "constructor", "toString", ""])(
    "rejects the unknown enemy kind %j",
    (kind) => {
      const enemies = [{ kind: kind as EnemyKind, col: 5, row: 2 }];

      expect(
        thrownBy(() => createBattle(BATTLE_CONFIG, setupOf(enemies))),
      ).toBeInstanceOf(RangeError);
    },
  );

  it.each([
    ["the player's territory", 3, 2],
    ["the neutral column", 4, 2],
    ["a column past the board", 8, 2],
    ["a row above the board", 5, 0],
    ["a row below the board", 5, 4],
    ["a fractional column", 5.5, 2],
    ["a fractional row", 5, 1.5],
  ])("rejects an enemy on %s", (_label, col, row) => {
    const enemies = [{ kind: "spearman" as const, col, row }];

    expect(
      thrownBy(() => createBattle(BATTLE_CONFIG, setupOf(enemies))),
    ).toBeInstanceOf(RangeError);
  });

  it("rejects two enemies on one cell", () => {
    const enemies = [
      { kind: "spearman" as const, col: 6, row: 3 },
      { kind: "archer" as const, col: 5, row: 1 },
      { kind: "thrower" as const, col: 6, row: 3 },
    ];

    expect(
      thrownBy(() => createBattle(BATTLE_CONFIG, setupOf(enemies))),
    ).toBeInstanceOf(RangeError);
  });
});
