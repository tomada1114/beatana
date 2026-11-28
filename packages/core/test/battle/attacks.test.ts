import { describe, expect, it } from "vitest";

import { applyMove, canApply, type Move } from "../../src/battle/index.js";

import { attackOf, enemyOf, rowCells, stateOf } from "./helpers.js";

const WAIT: Move = { t: "wait" };
const PARRY: Move = { t: "parry" };

// A mark on the cell the default player stands on: column 2, row 2.
const MARK_CELLS = [{ col: 2, row: 2 }];

describe("an announced attack", () => {
  it("counts down one beat at a time until it lands", () => {
    const thrust = attackOf("thrust", rowCells(1, 4), 3);
    let state = stateOf({
      enemies: [enemyOf("spearman", 5, 1, { timer: 99, announced: [thrust] })],
    });
    const seen = [];

    for (let beat = 0; beat < 3; beat += 1) {
      state = applyMove(state, WAIT);
      seen.push({ announced: state.enemies[0]?.announced, lastBeat: state.lastBeat });
    }

    expect(seen).toStrictEqual([
      { announced: [{ ...thrust, beats: 2 }], lastBeat: [] },
      { announced: [{ ...thrust, beats: 1 }], lastBeat: [] },
      {
        announced: [],
        lastBeat: [{ t: "land", enemy: 0, attack: "thrust", cells: rowCells(1, 4) }],
      },
    ]);
  });

  it("hits the player standing on one of its cells as it lands", () => {
    const state = stateOf({
      player: { col: 1, row: 2 },
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(next.player).toStrictEqual({ col: 1, row: 2, health: 8, charge: 0 });
    expect(next.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "thrust", cells: rowCells(2, 4) },
      { t: "hit", target: "player", enemy: 0, damage: 2 },
    ]);
    expect(next.phase).toBe("battle");
  });

  it.each([
    ["mark", 9],
    ["thrust", 8],
    ["rush", 8],
    ["blast", 7],
  ] as const)("of kind %s leaves a player at 10 health with %d", (attack, health) => {
    const state = stateOf({
      enemies: [
        enemyOf("boss", 6, 2, {
          timer: 99,
          announced: [attackOf(attack, MARK_CELLS, 1)],
        }),
      ],
    });

    expect(applyMove(state, WAIT).player.health).toBe(health);
  });

  it("misses a player who steps off its cells on the beat it lands", () => {
    const state = stateOf({
      enemies: [
        enemyOf("archer", 6, 1, {
          timer: 99,
          announced: [attackOf("mark", MARK_CELLS, 1)],
        }),
      ],
    });

    const next = applyMove(state, { t: "move", dir: "up" });

    expect(next.player.health).toBe(10);
    expect(next.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "mark", cells: MARK_CELLS },
    ]);
  });

  it("hits a player who steps onto its cells on the beat it lands", () => {
    const state = stateOf({
      enemies: [
        enemyOf("archer", 6, 1, {
          timer: 99,
          announced: [attackOf("mark", [{ col: 2, row: 1 }], 1)],
        }),
      ],
    });

    const next = applyMove(state, { t: "move", dir: "up" });

    expect(next.player.health).toBe(9);
  });

  it.each([
    ["a move", { t: "move", dir: "back" }, 0],
    ["a wait", { t: "wait" }, 0],
    ["a charge", { t: "charge" }, 0],
  ] as const)("clears the charge when it hits during %s", (_label, move, charge) => {
    const state = stateOf({
      player: { charge: 1 },
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
      ],
    });

    expect(applyMove(state, move).player.charge).toBe(charge);
  });

  it("keeps the charge when it lands beside the player", () => {
    const state = stateOf({
      player: { charge: 2 },
      enemies: [
        enemyOf("spearman", 5, 1, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(1, 4), 1)],
        }),
      ],
    });

    expect(applyMove(state, WAIT).player.charge).toBe(2);
  });

  it("lands every attack due on the beat, in enemy order", () => {
    const state = stateOf({
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
        enemyOf("archer", 6, 3, {
          timer: 99,
          announced: [attackOf("mark", MARK_CELLS, 1)],
        }),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(next.player.health).toBe(7);
    expect(next.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "thrust", cells: rowCells(2, 4) },
      { t: "hit", target: "player", enemy: 0, damage: 2 },
      { t: "land", enemy: 1, attack: "mark", cells: MARK_CELLS },
      { t: "hit", target: "player", enemy: 1, damage: 1 },
    ]);
  });

  it("is dropped when a strike defeats its attacker on the beat it would land", () => {
    const state = stateOf({
      player: { col: 3 },
      enemies: [
        enemyOf("spearman", 5, 2, {
          health: 3,
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
        enemyOf("thrower", 7, 1, { timer: 99 }),
      ],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.player.health).toBe(10);
    expect(next.enemies[0]).toMatchObject({ health: 0, announced: [] });
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage: 3 },
    ]);
  });
});

describe("the player at 0 health", () => {
  it.each([
    ["exactly", 2],
    ["with damage to spare", 1],
  ])("ends the run, %s", (_label, health) => {
    const state = stateOf({
      player: { health },
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(next.phase).toBe("over");
    expect(next.player.health).toBe(0);
    expect(next.lastBeat).toContainEqual({
      t: "hit",
      target: "player",
      enemy: 0,
      damage: 2,
    });
    expect(canApply(next, WAIT)).toBe(false);
  });

  it("does not end a run that still has 1 health", () => {
    const state = stateOf({
      player: { health: 3 },
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(next.phase).toBe("battle");
    expect(next.player.health).toBe(1);
  });
});

describe("parry", () => {
  it("plays the issue's example: a mark at 1 is negated and the Archer takes 4", () => {
    const state = stateOf({
      player: { charge: 1 },
      enemies: [
        enemyOf("archer", 6, 1, {
          timer: 99,
          announced: [attackOf("mark", MARK_CELLS, 1)],
        }),
      ],
    });

    const next = applyMove(state, PARRY);

    expect(next.player).toStrictEqual({ col: 2, row: 2, health: 10, charge: 1 });
    expect(next.enemies[0]).toMatchObject({ health: 2, announced: [] });
    expect(next.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "mark", cells: MARK_CELLS },
      { t: "parry", enemy: 0 },
      { t: "hit", target: "enemy", enemy: 0, damage: 4 },
    ]);
  });

  it("does nothing on a beat no attack lands, and the beat is spent", () => {
    const mark = attackOf("mark", MARK_CELLS, 2);
    const state = stateOf({
      stream: 0,
      enemies: [enemyOf("archer", 6, 1, { timer: 99, announced: [mark] })],
    });

    const next = applyMove(state, PARRY);

    expect(next.player).toStrictEqual(state.player);
    expect(next.enemies[0]).toMatchObject({
      health: 6,
      timer: 98,
      announced: [{ ...mark, beats: 1 }],
    });
    expect(next.lastBeat).toStrictEqual([]);
    expect(next.streams.enemy).not.toBe(0);
  });

  it("does nothing against an attack that lands beside the player", () => {
    const state = stateOf({
      enemies: [
        enemyOf("spearman", 5, 3, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(3, 4), 1)],
        }),
      ],
    });

    const next = applyMove(state, PARRY);

    expect(next.enemies[0]?.health).toBe(6);
    expect(next.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "thrust", cells: rowCells(3, 4) },
    ]);
  });

  it("does not carry over to the next beat", () => {
    const state = stateOf({
      enemies: [
        enemyOf("archer", 6, 1, {
          timer: 99,
          announced: [attackOf("mark", MARK_CELLS, 2)],
        }),
      ],
    });

    const next = applyMove(applyMove(state, PARRY), WAIT);

    expect(next.player.health).toBe(9);
    expect(next.enemies[0]?.health).toBe(6);
  });

  it("negates every attack landing on the player and counters each attacker", () => {
    const state = stateOf({
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
        enemyOf("thrower", 7, 3, { timer: 99 }),
        enemyOf("archer", 6, 1, {
          timer: 99,
          announced: [attackOf("mark", MARK_CELLS, 1)],
        }),
      ],
    });

    const next = applyMove(state, PARRY);

    expect(next.player.health).toBe(10);
    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([2, 8, 2]);
    expect(next.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "thrust", cells: rowCells(2, 4) },
      { t: "parry", enemy: 0 },
      { t: "hit", target: "enemy", enemy: 0, damage: 4 },
      { t: "land", enemy: 2, attack: "mark", cells: MARK_CELLS },
      { t: "parry", enemy: 2 },
      { t: "hit", target: "enemy", enemy: 2, damage: 4 },
    ]);
  });

  it("ends the battle when its counter defeats the last enemy", () => {
    const state = stateOf({
      enemies: [
        enemyOf("archer", 6, 1, {
          health: 4,
          timer: 1,
          announced: [attackOf("mark", MARK_CELLS, 1)],
        }),
      ],
    });

    const next = applyMove(state, PARRY);

    expect(next.phase).toBe("interlude");
    expect(next.enemies[0]).toMatchObject({ health: 0, timer: 1, announced: [] });
  });

  it("drops everything else an attacker had announced when its counter defeats it", () => {
    const state = stateOf({
      enemies: [
        enemyOf("boss", 6, 2, {
          health: 3,
          timer: 99,
          announced: [
            attackOf("mark", MARK_CELLS, 1),
            attackOf("thrust", rowCells(2, 5), 1),
            attackOf("blast", MARK_CELLS, 2),
          ],
        }),
        enemyOf("thrower", 7, 1, { timer: 99 }),
      ],
    });

    const next = applyMove(state, PARRY);

    expect(next.player.health).toBe(10);
    expect(next.enemies[0]).toMatchObject({ health: 0, announced: [] });
    expect(next.lastBeat).toStrictEqual([
      { t: "land", enemy: 0, attack: "mark", cells: MARK_CELLS },
      { t: "parry", enemy: 0 },
      { t: "hit", target: "enemy", enemy: 0, damage: 4 },
    ]);
  });
});

describe("an announced step", () => {
  it("counts down, then moves the enemy", () => {
    let state = stateOf({
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [{ t: "step", to: { col: 5, row: 1 }, beats: 2 }],
        }),
      ],
    });
    const seen = [];

    for (let beat = 0; beat < 2; beat += 1) {
      state = applyMove(state, WAIT);
      const enemy = state.enemies[0];
      seen.push({
        cell: [enemy?.col, enemy?.row],
        announced: enemy?.announced,
        lastBeat: state.lastBeat,
      });
    }

    expect(seen).toStrictEqual([
      {
        cell: [5, 2],
        announced: [{ t: "step", to: { col: 5, row: 1 }, beats: 1 }],
        lastBeat: [],
      },
      {
        cell: [5, 1],
        announced: [],
        lastBeat: [{ t: "step", enemy: 0, col: 5, row: 1 }],
      },
    ]);
  });
});

describe("one beat", () => {
  it("lists what happened in order: the strike, the landings, then the announcements", () => {
    const state = stateOf({
      player: { col: 3, row: 2 },
      enemies: [
        enemyOf("spearman", 5, 2, {
          timer: 99,
          announced: [attackOf("thrust", rowCells(2, 4), 1)],
        }),
        enemyOf("charger", 7, 2, { timer: 1 }),
      ],
    });

    const next = applyMove(state, { t: "strike" });

    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage: 3 },
      { t: "land", enemy: 0, attack: "thrust", cells: rowCells(2, 4) },
      { t: "hit", target: "player", enemy: 0, damage: 2 },
      { t: "announce", enemy: 1, attack: "rush", cells: rowCells(2, 6), beats: 2 },
    ]);
  });
});
