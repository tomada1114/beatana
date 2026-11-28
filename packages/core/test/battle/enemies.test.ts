import { describe, expect, it } from "vitest";

import {
  BATTLE_CONFIG,
  applyMove,
  type BattleConfig,
  type Cell,
  type Move,
  type State,
} from "../../src/battle/index.js";

import { attackOf, enemyOf, rowCells, stateOf, streamAt } from "./helpers.js";

const WAIT: Move = { t: "wait" };

// With one weight the draw has one outcome, so a cycle's timing is tested
// apart from the seed.
const ALWAYS_ATTACK: BattleConfig = {
  ...BATTLE_CONFIG,
  weights: { attack: 1, step: 0, pause: 0 },
};

function play(state: State, moves: readonly Move[]): State[] {
  const states: State[] = [];
  let current = state;
  for (const move of moves) {
    current = applyMove(current, move);
    states.push(current);
  }
  return states;
}

function waits(count: number): Move[] {
  return Array.from({ length: count }, () => WAIT);
}

describe("a Spearman", () => {
  it("thrusts along its row every 3 beats, announced 2 beats ahead", () => {
    const state = stateOf({
      config: ALWAYS_ATTACK,
      player: { col: 1, row: 1 },
      enemies: [enemyOf("spearman", 5, 3)],
    });
    const thrust = attackOf("thrust", rowCells(3, 4), 2);

    const beats = play(state, waits(6)).map((after) => ({
      timer: after.enemies[0]?.timer,
      announced: after.enemies[0]?.announced,
      lastBeat: after.lastBeat,
    }));

    expect(beats).toStrictEqual([
      { timer: 2, announced: [], lastBeat: [] },
      { timer: 1, announced: [], lastBeat: [] },
      {
        timer: 3,
        announced: [thrust],
        lastBeat: [
          {
            t: "announce",
            enemy: 0,
            attack: "thrust",
            cells: rowCells(3, 4),
            beats: 2,
          },
        ],
      },
      { timer: 2, announced: [{ ...thrust, beats: 1 }], lastBeat: [] },
      {
        timer: 1,
        announced: [],
        lastBeat: [{ t: "land", enemy: 0, attack: "thrust", cells: rowCells(3, 4) }],
      },
      {
        timer: 3,
        announced: [thrust],
        lastBeat: [
          {
            t: "announce",
            enemy: 0,
            attack: "thrust",
            cells: rowCells(3, 4),
            beats: 2,
          },
        ],
      },
    ]);
  });

  it.each([5, 6, 7])("in column %d thrusts over every cell in front of it", (col) => {
    const state = stateOf({
      config: ALWAYS_ATTACK,
      enemies: [enemyOf("spearman", col, 1, { timer: 1 })],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies[0]?.announced).toStrictEqual([
      attackOf("thrust", rowCells(1, col - 1), 2),
    ]);
  });

  it("hits a player who stays in its row for 2", () => {
    const state = stateOf({
      config: ALWAYS_ATTACK,
      enemies: [enemyOf("spearman", 6, 2)],
    });

    const after = play(state, waits(5)).map((each) => each.player.health);

    expect(after).toStrictEqual([10, 10, 10, 10, 8]);
  });
});

describe("an Archer", () => {
  it("marks the player's cell every 2 beats, 1 beat ahead, and the mark stays", () => {
    const state = stateOf({
      config: ALWAYS_ATTACK,
      player: { col: 3, row: 1 },
      enemies: [enemyOf("archer", 7, 3)],
    });
    const moves: Move[] = [WAIT, WAIT, { t: "move", dir: "down" }, WAIT];

    const beats = play(state, moves).map((after) => ({
      health: after.player.health,
      announced: after.enemies[0]?.announced,
      lastBeat: after.lastBeat,
    }));

    const first = [{ col: 3, row: 1 }];
    const second = [{ col: 3, row: 2 }];
    expect(beats).toStrictEqual([
      { health: 10, announced: [], lastBeat: [] },
      {
        health: 10,
        announced: [attackOf("mark", first, 1)],
        lastBeat: [{ t: "announce", enemy: 0, attack: "mark", cells: first, beats: 1 }],
      },
      {
        health: 10,
        announced: [],
        lastBeat: [{ t: "land", enemy: 0, attack: "mark", cells: first }],
      },
      {
        health: 10,
        announced: [attackOf("mark", second, 1)],
        lastBeat: [
          { t: "announce", enemy: 0, attack: "mark", cells: second, beats: 1 },
        ],
      },
    ]);
  });

  it("marks the cell the player has just stepped to", () => {
    const state = stateOf({
      config: ALWAYS_ATTACK,
      enemies: [enemyOf("archer", 7, 3, { timer: 1 })],
    });

    const next = applyMove(state, { t: "move", dir: "forward" });

    expect(next.enemies[0]?.announced).toStrictEqual([
      attackOf("mark", [{ col: 3, row: 2 }], 1),
    ]);
  });
});

describe("a Powder thrower", () => {
  it("announces a plus of 5 cells on the player every 4 beats, 3 beats ahead", () => {
    const state = stateOf({
      config: ALWAYS_ATTACK,
      enemies: [enemyOf("thrower", 6, 1)],
    });
    const plus = [
      { col: 2, row: 2 },
      { col: 2, row: 1 },
      { col: 2, row: 3 },
      { col: 1, row: 2 },
      { col: 3, row: 2 },
    ];

    const beats = play(state, waits(7)).map((after) => ({
      health: after.player.health,
      announced: after.enemies[0]?.announced,
    }));

    expect(beats).toStrictEqual([
      { health: 10, announced: [] },
      { health: 10, announced: [] },
      { health: 10, announced: [] },
      { health: 10, announced: [attackOf("blast", plus, 3)] },
      { health: 10, announced: [attackOf("blast", plus, 2)] },
      { health: 10, announced: [attackOf("blast", plus, 1)] },
      { health: 7, announced: [] },
    ]);
  });

  const corner: readonly (readonly [number, number, Cell[]])[] = [
    [
      1,
      1,
      [
        { col: 1, row: 1 },
        { col: 1, row: 2 },
        { col: 2, row: 1 },
      ],
    ],
    [
      3,
      3,
      [
        { col: 3, row: 3 },
        { col: 3, row: 2 },
        { col: 2, row: 3 },
        { col: 4, row: 3 },
      ],
    ],
    [
      3,
      2,
      [
        { col: 3, row: 2 },
        { col: 3, row: 1 },
        { col: 3, row: 3 },
        { col: 2, row: 2 },
        { col: 4, row: 2 },
      ],
    ],
  ];

  it.each(corner)(
    "keeps only the cells of the board for a player at column %d row %d",
    (col, row, cells) => {
      const state = stateOf({
        config: ALWAYS_ATTACK,
        player: { col, row },
        enemies: [enemyOf("thrower", 6, 1, { timer: 1 })],
      });

      const next = applyMove(state, WAIT);

      expect(next.enemies[0]?.announced).toStrictEqual([attackOf("blast", cells, 3)]);
    },
  );
});

describe("a Charger", () => {
  it("rushes the row it shares with the player 2 beats later, one rush at a time", () => {
    const state = stateOf({ enemies: [enemyOf("charger", 6, 2)] });
    const rush = attackOf("rush", rowCells(2, 5), 2);
    const announce = {
      t: "announce",
      enemy: 0,
      attack: "rush",
      cells: rowCells(2, 5),
      beats: 2,
    };
    const land = { t: "land", enemy: 0, attack: "rush", cells: rowCells(2, 5) };

    const beats = play(state, waits(4)).map((after) => ({
      health: after.player.health,
      announced: after.enemies[0]?.announced,
      lastBeat: after.lastBeat,
    }));

    expect(beats).toStrictEqual([
      { health: 10, announced: [rush], lastBeat: [announce] },
      { health: 10, announced: [{ ...rush, beats: 1 }], lastBeat: [] },
      {
        health: 8,
        announced: [rush],
        lastBeat: [land, { t: "hit", target: "player", enemy: 0, damage: 2 }, announce],
      },
      { health: 8, announced: [{ ...rush, beats: 1 }], lastBeat: [] },
    ]);
  });

  it.each([1, 3])("leaves a player in row %d alone", (row) => {
    const state = stateOf({ player: { row }, enemies: [enemyOf("charger", 6, 2)] });

    const after = play(state, waits(3));

    expect(after.map((each) => each.enemies[0]?.announced)).toStrictEqual([[], [], []]);
    expect(after.map((each) => each.lastBeat)).toStrictEqual([[], [], []]);
  });

  it("sees the player step into its row on that same beat", () => {
    const state = stateOf({ player: { row: 1 }, enemies: [enemyOf("charger", 5, 2)] });

    const next = applyMove(state, { t: "move", dir: "down" });

    expect(next.enemies[0]?.announced).toStrictEqual([
      attackOf("rush", rowCells(2, 4), 2),
    ]);
  });

  it("does not see a player who steps out of its row on that same beat", () => {
    const state = stateOf({ enemies: [enemyOf("charger", 5, 2)] });

    const next = applyMove(state, { t: "move", dir: "up" });

    expect(next.enemies[0]?.announced).toStrictEqual([]);
  });

  it("keeps rushing the row it announced after the player leaves it", () => {
    const state = stateOf({ enemies: [enemyOf("charger", 7, 2)] });
    const moves: Move[] = [WAIT, { t: "move", dir: "up" }, WAIT];

    const after = play(state, moves);

    expect(after.map((each) => each.player.health)).toStrictEqual([10, 10, 10]);
    expect(after[2]?.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "rush", cells: rowCells(2, 6) },
    ]);
    expect(after[2]?.enemies[0]?.announced).toStrictEqual([]);
  });
});

describe("the boss", () => {
  it("cycles the thrust, the mark and the blast, each after its own cycle", () => {
    const state = stateOf({ player: { row: 1 }, enemies: [enemyOf("boss", 6, 2)] });

    const announcements = play(state, waits(12)).map((after) => ({
      attack: after.enemies[0]?.attack,
      timer: after.enemies[0]?.timer,
      announced: after.lastBeat.flatMap((event) =>
        event.t === "announce" ? [event.attack] : [],
      ),
    }));

    expect(announcements).toStrictEqual([
      { attack: "thrust", timer: 2, announced: [] },
      { attack: "thrust", timer: 1, announced: [] },
      { attack: "mark", timer: 2, announced: ["thrust"] },
      { attack: "mark", timer: 1, announced: [] },
      { attack: "blast", timer: 4, announced: ["mark"] },
      { attack: "blast", timer: 3, announced: [] },
      { attack: "blast", timer: 2, announced: [] },
      { attack: "blast", timer: 1, announced: [] },
      { attack: "thrust", timer: 3, announced: ["blast"] },
      { attack: "thrust", timer: 2, announced: [] },
      { attack: "thrust", timer: 1, announced: [] },
      { attack: "mark", timer: 2, announced: ["thrust"] },
    ]);
  });

  it("announces each attack with that attack's cells, lead and damage", () => {
    const state = stateOf({
      player: { col: 1, row: 3 },
      enemies: [enemyOf("boss", 7, 3, { timer: 1, attack: "blast" })],
    });

    const next = applyMove(state, WAIT);

    const cells = [
      { col: 1, row: 3 },
      { col: 1, row: 2 },
      { col: 2, row: 3 },
    ];
    expect(next.enemies[0]?.announced).toStrictEqual([attackOf("blast", cells, 3)]);
    expect(next.lastBeat).toStrictEqual([
      { t: "announce", enemy: 0, attack: "blast", cells, beats: 3 },
    ]);
  });

  // Half of 30 is 15: at 15 or below every cycle is 1 beat shorter.
  it.each([
    [30, "thrust", "mark", 2],
    [16, "thrust", "mark", 2],
    [15, "thrust", "mark", 1],
    [14, "thrust", "mark", 1],
    [16, "mark", "blast", 4],
    [15, "mark", "blast", 3],
    [16, "blast", "thrust", 3],
    [15, "blast", "thrust", 2],
    [1, "blast", "thrust", 2],
  ] as const)(
    "at %d health, after its %s, waits for its %s %d beats",
    (health, attack, following, timer) => {
      const state = stateOf({
        player: { row: 1 },
        enemies: [enemyOf("boss", 6, 2, { health, timer: 1, attack })],
      });

      const next = applyMove(state, WAIT);

      expect(next.enemies[0]).toMatchObject({ health, attack: following, timer });
    },
  );

  it("starts its shorter cycles at the next cycle, not in the one running", () => {
    const state = stateOf({
      player: { col: 3, row: 2, charge: 2 },
      enemies: [enemyOf("boss", 6, 2, { health: 22, timer: 3 })],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies[0]).toMatchObject({ health: 15, attack: "thrust", timer: 2 });
  });

  it("never waits less than 1 beat, however much its cycles shorten", () => {
    const config: BattleConfig = { ...BATTLE_CONFIG, bossHaste: 9 };
    const state = stateOf({
      config,
      player: { row: 1 },
      enemies: [enemyOf("boss", 6, 2, { health: 15, timer: 1 })],
    });

    expect(applyMove(state, WAIT).enemies[0]?.timer).toBe(1);
  });

  it("can have two attacks land on one beat at half health", () => {
    const state = stateOf({
      enemies: [enemyOf("boss", 6, 2, { health: 15, timer: 1 })],
    });

    const after = play(state, waits(3));

    expect(after.map((each) => each.player.health)).toStrictEqual([10, 10, 7]);
    expect(after[2]?.lastBeat.map((event) => event.t)).toStrictEqual([
      "land",
      "hit",
      "land",
      "hit",
    ]);
  });
});

describe("a defeated enemy", () => {
  it("does nothing when its cycle would come round", () => {
    const state = stateOf({
      enemies: [
        enemyOf("charger", 6, 2, { health: 0 }),
        enemyOf("boss", 7, 2, { health: 0, timer: 1 }),
        enemyOf("thrower", 7, 1),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies.map((enemy) => enemy.announced)).toStrictEqual([[], [], []]);
    expect(next.enemies.map((enemy) => enemy.timer)).toStrictEqual([1, 1, 3]);
    expect(next.lastBeat).toStrictEqual([]);
  });
});

// A stream named by a seed stands one value into that seed's sequence, so the
// draws of a beat are the generator's values after the first, and the stream
// the beat leaves stands where its draws ended: a move is one value, a step's
// cell one more. From prng.test.ts, seed 0 continues 44971166, 2521387044,
// 3848737593; seed 1 continues 2174103013, 3814759091, 2092745082, 1865176206;
// seed 0xFFFFFFFF continues 1825856343. A move is drawn from 4 weights, so it is
// the value's low two bits: 0 or 1 attacks, 2 steps, 3 pauses.
describe("a regular enemy's draw", () => {
  it("is an attack on seed 1", () => {
    const state = stateOf({
      stream: 1,
      enemies: [enemyOf("spearman", 6, 2, { timer: 1 })],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies[0]).toMatchObject({
      timer: 3,
      announced: [attackOf("thrust", rowCells(2, 5), 2)],
    });
    expect(next.streams).toStrictEqual({ enemy: streamAt(1, 2) });
  });

  it("is a pause on seed 4294967295", () => {
    const state = stateOf({
      stream: 0xffffffff,
      enemies: [enemyOf("spearman", 6, 2, { timer: 1 })],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies[0]).toMatchObject({ col: 6, row: 2, timer: 3, announced: [] });
    expect(next.lastBeat).toStrictEqual([]);
    expect(next.streams).toStrictEqual({ enemy: streamAt(0xffffffff, 2) });
  });

  it("is a step up on seed 0, taken 1 beat later", () => {
    const state = stateOf({
      stream: 0,
      enemies: [enemyOf("spearman", 6, 2, { timer: 1 })],
    });

    const [drawn, stepped] = play(state, waits(2));

    expect(drawn?.enemies[0]).toMatchObject({
      col: 6,
      row: 2,
      timer: 3,
      announced: [{ t: "step", to: { col: 6, row: 1 }, beats: 1 }],
    });
    expect(drawn?.lastBeat).toStrictEqual([]);
    expect(drawn?.streams).toStrictEqual({ enemy: streamAt(0, 3) });
    expect(stepped?.enemies[0]).toMatchObject({
      col: 6,
      row: 1,
      timer: 2,
      announced: [],
    });
    expect(stepped?.lastBeat).toStrictEqual([{ t: "step", enemy: 0, col: 6, row: 1 }]);
  });

  it("follows enemy order on seed 1: an attack, a pause, then a step forward", () => {
    const state = stateOf({
      stream: 1,
      player: { col: 1, row: 3 },
      enemies: [
        enemyOf("spearman", 5, 1, { timer: 1 }),
        enemyOf("archer", 5, 3, { timer: 1 }),
        enemyOf("thrower", 7, 2, { timer: 1 }),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies.map((enemy) => enemy.announced)).toStrictEqual([
      [attackOf("thrust", rowCells(1, 4), 2)],
      [],
      [{ t: "step", to: { col: 6, row: 2 }, beats: 1 }],
    ]);
    expect(next.enemies.map((enemy) => enemy.timer)).toStrictEqual([3, 2, 4]);
    // An attack, a pause, a step and the step's cell: four values.
    expect(next.streams).toStrictEqual({ enemy: streamAt(1, 5) });
  });

  it("skips an enemy whose cycle has not come round on seed 1", () => {
    const state = stateOf({
      stream: 1,
      enemies: [
        enemyOf("spearman", 5, 1, { timer: 2 }),
        enemyOf("spearman", 5, 3, { timer: 1 }),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies.map((enemy) => enemy.announced)).toStrictEqual([
      [],
      [attackOf("thrust", rowCells(3, 4), 2)],
    ]);
  });

  // On seed 0 the Spearman in the corner draws a step. Up and forward leave the
  // enemy territory, so it chooses between down and back.
  it.each([
    ["between the two free cells", [], [{ col: 5, row: 2 }]],
    [
      "away from a cell an enemy stands on",
      [enemyOf("archer", 5, 2, { timer: 99 })],
      [{ col: 6, row: 1 }],
    ],
    [
      "away from a cell an enemy is about to step to",
      [
        enemyOf("archer", 7, 3, {
          timer: 99,
          announced: [{ t: "step", to: { col: 5, row: 2 }, beats: 2 }],
        }),
      ],
      [{ col: 6, row: 1 }],
    ],
    [
      "onto a cell a defeated enemy lies on",
      [enemyOf("archer", 5, 2, { health: 0 })],
      [{ col: 5, row: 2 }],
    ],
    [
      "nowhere when every cell around it is taken",
      [enemyOf("archer", 5, 2, { timer: 99 }), enemyOf("archer", 6, 1, { timer: 99 })],
      [],
    ],
  ] as const)("chooses a step on seed 0: %s", (_label, others, steps) => {
    const state = stateOf({
      stream: 0,
      enemies: [enemyOf("spearman", 5, 1, { timer: 1 }), ...others],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies[0]?.announced).toStrictEqual(
      steps.map((to) => ({ t: "step", to, beats: 1 })),
    );
    expect(next.enemies[0]?.timer).toBe(3);
  });
});
