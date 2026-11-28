import { describe, expect, it } from "vitest";

import { InvalidMoveError, type InvalidMoveReason } from "../../src/index.js";
import {
  applyMove,
  canApply,
  type Direction,
  type Move,
  type Phase,
  type State,
} from "../../src/battle/index.js";
import { thrownBy } from "../thrown-by.js";

import { enemyOf, stateOf, streamAt } from "./helpers.js";

const BEAT_MOVES: readonly Move[] = [
  { t: "move", dir: "up" },
  { t: "move", dir: "down" },
  { t: "move", dir: "forward" },
  { t: "move", dir: "back" },
  { t: "strike" },
  { t: "charge" },
  { t: "parry" },
  { t: "wait" },
];

// The steps that leave the player's territory (columns 1-3, rows 1-3).
const OFF_TERRITORY: readonly (readonly [number, number, Direction])[] = [
  [1, 2, "back"],
  [1, 1, "back"],
  [3, 2, "forward"],
  [3, 3, "forward"],
  [2, 1, "up"],
  [3, 1, "up"],
  [2, 3, "down"],
  [1, 3, "down"],
];

// A move arrives as JSON from a replay record, so it can be of any shape.
const MALFORMED: readonly (readonly [string, unknown])[] = [
  ["another phase's move", { t: "take", slot: 0 }],
  ["an unknown tag", { t: "dance" }],
  ["no tag", {}],
  ["an unknown direction", { t: "move", dir: "sideways" }],
  ["a direction named like an object member", { t: "move", dir: "constructor" }],
  ["a numeric direction", { t: "move", dir: 1 }],
  ["no direction", { t: "move" }],
];

// What a refused move must look like from outside: canApply false, applyMove
// throwing ERR_INVALID_MOVE for the reason given, and the state as it was.
function rejected(reason: InvalidMoveReason): unknown {
  return { applies: false, code: "ERR_INVALID_MOVE", reason, unchanged: true };
}

function outcomeOf(state: State, move: Move): unknown {
  const before = JSON.stringify(state);
  const error = thrownBy(() => applyMove(state, move));
  if (!(error instanceof InvalidMoveError)) {
    return { thrown: error };
  }
  return {
    applies: canApply(state, move),
    code: error.code,
    reason: error.reason,
    unchanged: JSON.stringify(state) === before,
  };
}

describe("canApply and applyMove", () => {
  it.each(BEAT_MOVES)("accept $t $dir in a battle", (move) => {
    const state = stateOf();

    expect(canApply(state, move)).toBe(true);
    expect(thrownBy(() => applyMove(state, move))).toBeUndefined();
  });

  it.each(OFF_TERRITORY)(
    "reject a step off the territory: from column %d row %d, %s",
    (col, row, dir) => {
      const state = stateOf({ player: { col, row } });

      expect(outcomeOf(state, { t: "move", dir })).toStrictEqual(
        rejected("off-territory"),
      );
    },
  );

  it("reject the issue's example: at column 1, move back", () => {
    const state = stateOf({ player: { col: 1, row: 2 } });
    const before = JSON.stringify(state);

    expect(canApply(state, { t: "move", dir: "back" })).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
  });

  it.each([
    ["weapon", "wrong-phase"],
    ["pick", "wrong-phase"],
    ["interlude", "wrong-phase"],
    ["over", "game-over"],
  ] as const)(
    "reject every battle move in phase %s as %s",
    (phase: Phase, reason: InvalidMoveReason) => {
      const state = stateOf({ phase });

      expect(BEAT_MOVES.map((move) => outcomeOf(state, move))).toStrictEqual(
        BEAT_MOVES.map(() => rejected(reason)),
      );
    },
  );

  it.each(MALFORMED)("reject %s", (_label, move) => {
    expect(outcomeOf(stateOf(), move as Move)).toStrictEqual(rejected("not-a-move"));
  });

  it("answer without changing the state", () => {
    const state = stateOf({ player: { charge: 1 } });
    const before = JSON.stringify(state);

    for (const move of BEAT_MOVES) {
      canApply(state, move);
      applyMove(state, move);
    }

    expect(JSON.stringify(state)).toBe(before);
  });

  it("return a new state", () => {
    const state = stateOf();

    const next = applyMove(state, { t: "wait" });

    expect(next).not.toBe(state);
    expect(next.player).not.toBe(state.player);
    expect(next.enemies).not.toBe(state.enemies);
    expect(next.config).toBe(state.config);
  });
});

describe("move", () => {
  it.each([
    ["up", 2, 1],
    ["down", 2, 3],
    ["forward", 3, 2],
    ["back", 1, 2],
  ] as const)("steps one cell %s", (dir, col, row) => {
    const next = applyMove(stateOf(), { t: "move", dir });

    expect(next.player).toStrictEqual({ col, row, health: 10, charge: 0 });
  });

  it("reaches every cell of the territory", () => {
    const path: Direction[] = ["back", "up", "forward", "forward", "down", "down"];
    const visited = [];
    let state = stateOf({ enemies: [enemyOf("thrower", 7, 3, { timer: 99 })] });

    for (const dir of path) {
      state = applyMove(state, { t: "move", dir });
      visited.push([state.player.col, state.player.row]);
    }

    expect(visited).toStrictEqual([
      [1, 2],
      [1, 1],
      [2, 1],
      [3, 1],
      [3, 2],
      [3, 3],
    ]);
  });

  it.each([1, 2])("keeps a charge of %d", (charge) => {
    const next = applyMove(stateOf({ player: { charge } }), { t: "move", dir: "up" });

    expect(next.player.charge).toBe(charge);
  });
});

describe("strike", () => {
  it("plays the issue's example: from column 3, a Spearman at 6 drops to 3", () => {
    const state = stateOf({
      player: { col: 3, row: 2 },
      enemies: [enemyOf("spearman", 5, 2)],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([3]);
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage: 3 },
    ]);
  });

  // Requirements §3.2: 1 back, 2 middle, 3 front, +2 per charged beat.
  it.each([
    [1, 0, 1],
    [2, 0, 2],
    [3, 0, 3],
    [1, 1, 3],
    [2, 1, 4],
    [3, 1, 5],
    [1, 2, 5],
    [2, 2, 6],
    [3, 2, 7],
  ])("from column %d with a charge of %d deals %d", (col, charge, damage) => {
    const state = stateOf({
      player: { col, row: 2, charge },
      enemies: [enemyOf("charger", 6, 2, { health: 30, timer: 99 })],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([30 - damage]);
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage },
    ]);
  });

  it("hits only the first enemy in the player's row", () => {
    const state = stateOf({
      enemies: [
        enemyOf("spearman", 7, 2),
        enemyOf("thrower", 5, 1),
        enemyOf("spearman", 5, 2),
        enemyOf("spearman", 6, 2),
      ],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([6, 8, 4, 6]);
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 2, damage: 2 },
    ]);
  });

  it("does not pierce with a charge of 1", () => {
    const state = stateOf({
      player: { charge: 1 },
      enemies: [enemyOf("spearman", 6, 2), enemyOf("spearman", 5, 2)],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([6, 2]);
  });

  it("pierces every enemy in the row with a charge of 2, nearest first", () => {
    const state = stateOf({
      player: { col: 1, charge: 2 },
      enemies: [
        enemyOf("spearman", 7, 2),
        enemyOf("thrower", 5, 3),
        enemyOf("thrower", 5, 2),
      ],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([1, 8, 3]);
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 2, damage: 5 },
      { t: "hit", target: "enemy", enemy: 0, damage: 5 },
    ]);
  });

  it("stops an enemy's health at 0 and reports the full damage", () => {
    const state = stateOf({
      player: { col: 3, charge: 2 },
      enemies: [enemyOf("spearman", 5, 2), enemyOf("spearman", 7, 3)],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([0, 6]);
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage: 7 },
    ]);
  });

  it("passes a defeated enemy and hits the one behind it", () => {
    const state = stateOf({
      enemies: [enemyOf("spearman", 5, 2, { health: 0 }), enemyOf("spearman", 6, 2)],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([0, 4]);
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 1, damage: 2 },
    ]);
  });

  it("spends the beat and hits nothing with no enemy in the row", () => {
    const state = stateOf({ enemies: [enemyOf("spearman", 5, 1)] });

    const next = applyMove(state, { t: "strike" });

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([6]);
    expect(next.lastBeat).toStrictEqual([]);
    expect(next.enemies.map((enemy) => enemy.timer)).toStrictEqual([2]);
  });

  it.each([
    ["on a hit", 2],
    ["on a miss", 1],
  ])("spends the charge %s", (_label, row) => {
    const state = stateOf({
      player: { charge: 2 },
      enemies: [enemyOf("thrower", 6, row)],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.player.charge).toBe(0);
  });
});

describe("charge", () => {
  it.each([
    [0, 1],
    [1, 2],
    [2, 2],
  ])("from %d charged beats holds %d", (before, after) => {
    const next = applyMove(stateOf({ player: { charge: before } }), { t: "charge" });

    expect(next.player).toStrictEqual({ col: 2, row: 2, health: 10, charge: after });
  });

  it("spends the beat at a charge of 2", () => {
    const state = stateOf({ player: { charge: 2 } });

    const next = applyMove(state, { t: "charge" });

    expect(next.enemies.map((enemy) => enemy.timer)).toStrictEqual([2]);
    expect(next.lastBeat).toStrictEqual([]);
  });
});

describe("wait and parry", () => {
  it.each([{ t: "wait" }, { t: "parry" }] as const)(
    "$t changes nothing of the player and keeps the charge",
    (move) => {
      const state = stateOf({ player: { col: 3, row: 1, health: 7, charge: 2 } });

      const next = applyMove(state, move);

      expect(next.player).toStrictEqual({ col: 3, row: 1, health: 7, charge: 2 });
    },
  );
});

describe("a beat", () => {
  it.each([0, 1, 0xffffffff])(
    "leaves the enemy stream where it stood when no enemy draws: seed %d",
    (stream) => {
      const state = stateOf({ stream });

      const next = applyMove(state, { t: "wait" });

      expect(next.streams).toStrictEqual({ enemy: streamAt(stream, 1) });
      expect(next.streams.enemy).not.toBe(state.streams.enemy);
    },
  );

  it("carries over what a wider state holds beside the battle", () => {
    const state = {
      ...stateOf(),
      streams: { enemy: streamAt(0, 1), offers: 9 },
      spirit: 4,
    };

    const next = applyMove(state, { t: "wait" });

    expect(next).toMatchObject({
      spirit: 4,
      streams: { enemy: streamAt(0, 1), offers: 9 },
    });
  });

  it("replaces the previous beat's events", () => {
    const state = stateOf({
      lastBeat: [{ t: "hit", target: "enemy", enemy: 0, damage: 3 }],
    });

    expect(applyMove(state, { t: "wait" }).lastBeat).toStrictEqual([]);
  });
});

describe("the end of a battle", () => {
  it("comes when a strike leaves every enemy at 0", () => {
    const state = stateOf({
      player: { col: 3 },
      enemies: [
        enemyOf("spearman", 5, 2, { health: 3 }),
        enemyOf("archer", 6, 1, { health: 0 }),
      ],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.phase).toBe("interlude");
    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([0, 0]);
    expect(canApply(next, { t: "wait" })).toBe(false);
  });

  it("does not come while one enemy stands", () => {
    const state = stateOf({
      player: { col: 3 },
      enemies: [enemyOf("spearman", 5, 2, { health: 3 }), enemyOf("thrower", 6, 1)],
    });

    expect(applyMove(state, { t: "strike" }).phase).toBe("battle");
  });
});
