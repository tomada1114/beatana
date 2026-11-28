import * as core from "@beatana/core";
import { describe, expect, it } from "vitest";

import { toBattleView } from "../../src/view/battle-view.js";

import { attackOn, battleState, enemyOf } from "./states.js";

function cellAt(state: core.State, col: number, row: number) {
  const cell = toBattleView(state).cells.find(
    (candidate) => candidate.col === col && candidate.row === row,
  );
  if (cell === undefined) throw new Error("the view has no such cell");
  return cell;
}

describe("toBattleView cells", () => {
  it("lists the 21 cells row by row with their rectangle", () => {
    const { cells } = toBattleView(battleState());

    expect(cells).toHaveLength(21);
    expect(cells[0]).toEqual({
      col: 1,
      row: 1,
      zone: "player",
      announce: null,
      x: 24,
      y: 120,
      width: 96,
      height: 96,
    });
    expect(cells.map((cell) => [cell.col, cell.row]).slice(6, 8)).toEqual([
      [7, 1],
      [1, 2],
    ]);
    expect(cells[20]).toMatchObject({ col: 7, row: 3, x: 600, y: 312 });
  });

  it("splits the columns into the player's, the neutral one and the enemies'", () => {
    const { cells } = toBattleView(battleState());

    expect(cells.filter((cell) => cell.row === 1).map((cell) => cell.zone)).toEqual([
      "player",
      "player",
      "player",
      "neutral",
      "enemy",
      "enemy",
      "enemy",
    ]);
  });

  it("shows the beats until an announced attack lands, hatched at 1", () => {
    const state = battleState({
      enemies: [
        enemyOf({ announced: [attackOn(2, [1, 2], [2, 2])] }),
        enemyOf({ col: 7, row: 1, announced: [attackOn(1, [3, 1])] }),
      ],
    });

    expect(cellAt(state, 1, 2).announce).toEqual({
      beats: 2,
      digit: "2",
      hatched: false,
    });
    expect(cellAt(state, 2, 2).announce).toEqual({
      beats: 2,
      digit: "2",
      hatched: false,
    });
    expect(cellAt(state, 3, 1).announce).toEqual({
      beats: 1,
      digit: "1",
      hatched: true,
    });
    expect(cellAt(state, 3, 2).announce).toBeNull();
  });

  it("shows the soonest attack on a cell several attacks cover", () => {
    const state = battleState({
      enemies: [
        enemyOf({ announced: [attackOn(3, [2, 2]), attackOn(2, [2, 2])] }),
        enemyOf({ col: 7, row: 1, announced: [attackOn(1, [2, 2])] }),
        enemyOf({ col: 7, row: 3, announced: [attackOn(3, [2, 2])] }),
      ],
    });

    expect(cellAt(state, 2, 2).announce).toEqual({
      beats: 1,
      digit: "1",
      hatched: true,
    });
  });

  it("announces on neutral and enemy cells too: a thrust crosses them", () => {
    const state = battleState({
      enemies: [enemyOf({ col: 7, announced: [attackOn(2, [6, 2], [5, 2], [4, 2])] })],
    });

    expect(cellAt(state, 4, 2)).toMatchObject({
      zone: "neutral",
      announce: { beats: 2 },
    });
    expect(cellAt(state, 6, 2)).toMatchObject({
      zone: "enemy",
      announce: { beats: 2 },
    });
  });

  it("shows no digit for an announced step", () => {
    const state = battleState({
      enemies: [
        enemyOf({ announced: [{ t: "step", to: { col: 5, row: 2 }, beats: 1 }] }),
      ],
    });

    expect(toBattleView(state).cells.every((cell) => cell.announce === null)).toBe(
      true,
    );
  });
});

describe("toBattleView units", () => {
  it("places the player on the centre of its cell", () => {
    const state = battleState({ player: { col: 3, row: 1, health: 10, charge: 0 } });

    expect(toBattleView(state).player).toEqual({ x: 264, y: 168 });
  });

  it("describes each standing enemy by its index, mark, cell and health", () => {
    const state = battleState({
      enemies: [
        enemyOf({ kind: "archer", col: 5, row: 1, health: 4, timer: 2 }),
        enemyOf({ kind: "boss", col: 7, row: 3, health: 30, timer: 1 }),
      ],
    });

    expect(toBattleView(state).enemies).toEqual([
      {
        index: 0,
        kind: "archer",
        mark: "弓",
        intent: "待2",
        health: 4,
        healthMax: 6,
        x: 456,
        y: 168,
      },
      {
        index: 1,
        kind: "boss",
        mark: "将",
        intent: "待1",
        health: 30,
        healthMax: 30,
        x: 648,
        y: 360,
      },
    ]);
  });

  it("does not draw a defeated enemy, and keeps the others' indices", () => {
    const state = battleState({
      enemies: [
        enemyOf({ health: 0 }),
        enemyOf({ kind: "thrower", col: 7, health: 8 }),
      ],
    });

    expect(
      toBattleView(state).enemies.map((enemy) => [enemy.index, enemy.mark]),
    ).toEqual([[1, "火"]]);
  });

  it.each([
    ["an attack", [attackOn(2, [1, 2])], "攻2"],
    ["a step", [{ t: "step", to: { col: 5, row: 2 }, beats: 1 }], "移1"],
    ["the soonest of two", [attackOn(3, [1, 2]), attackOn(1, [1, 1])], "攻1"],
    [
      "the older of two due on the same beat",
      [{ t: "step", to: { col: 5, row: 2 }, beats: 1 }, attackOn(1, [1, 1])],
      "移1",
    ],
  ] satisfies [string, core.Announced[], string][])(
    "marks the intent of an enemy that announced %s",
    (_name, announced, intent) => {
      const state = battleState({ enemies: [enemyOf({ announced })] });

      expect(toBattleView(state).enemies[0]?.intent).toBe(intent);
    },
  );
});

describe("toBattleView HUD", () => {
  it("labels the battle and the score", () => {
    const view = toBattleView(battleState({ battle: 2, spirit: 64 }));

    expect(view.battle).toBe("合戦 2/5");
    expect(view.score).toBe("得点 64");
  });

  it("fills the health and spirit bars in proportion", () => {
    const view = toBattleView(
      battleState({ player: { col: 2, row: 2, health: 6, charge: 1 }, gauge: 7 }),
    );

    expect(view.health).toEqual({ label: "体力 6/10", ratio: 0.6 });
    expect(view.spirit).toEqual({ label: "気 7/10", ratio: 0.7 });
    expect(view.charge).toBe("溜め ●○");
  });

  it("keeps a bar inside its track when health passes the starting health", () => {
    const view = toBattleView(
      battleState({ player: { col: 2, row: 2, health: 11, charge: 2 } }),
    );

    expect(view.health).toEqual({ label: "体力 11/10", ratio: 1 });
    expect(view.charge).toBe("溜め ●●");
  });

  it("shows the main weapon and three empty sub-weapon and art slots at the start", () => {
    const { slots } = toBattleView(battleState());

    expect(slots.map((slot) => [slot.label, slot.detail, slot.empty])).toEqual([
      ["刀 1", "", false],
      ["—", "", true],
      ["—", "", true],
      ["—", "", true],
      ["—", "", true],
      ["—", "", true],
      ["—", "", true],
    ]);
    expect(slots[0]?.rect).toEqual({ x: 24, y: 536, width: 162, height: 56 });
    expect(slots[3]?.rect).toEqual({ x: 534, y: 536, width: 162, height: 56 });
    expect(slots[4]?.rect).toEqual({ x: 24, y: 600, width: 162, height: 56 });
    expect(slots[6]?.rect).toEqual({ x: 364, y: 600, width: 162, height: 56 });
  });

  it("shows each sub-weapon's beats until it fires, and each art's level", () => {
    const { slots } = toBattleView(
      battleState({
        build: {
          main: [{ id: "drawcut", level: 3 }],
          subs: [
            { id: "stars", level: 2, timer: 3 },
            { id: "double", level: 1, timer: 0 },
          ],
          arts: [{ id: "fervor", level: 2 }],
        },
      }),
    );

    expect(slots.map((slot) => [slot.label, slot.detail])).toEqual([
      ["居合 3", ""],
      ["手裏剣 2", "あと3拍"],
      ["影分身 1", "攻撃と同時"],
      ["—", ""],
      ["闘志 2", ""],
      ["—", ""],
      ["—", ""],
    ]);
  });
});

describe("toBattleView parry", () => {
  it("highlights Parry when an attack lands on the player's cell next beat", () => {
    const state = battleState({
      player: { col: 2, row: 2, health: 10, charge: 0 },
      enemies: [enemyOf({ announced: [attackOn(1, [2, 2])] })],
    });

    expect(toBattleView(state).parry).toBe(true);
  });

  it.each([
    ["the attack is two beats away", [attackOn(2, [2, 2])]],
    ["the attack lands on another cell", [attackOn(1, [1, 2], [3, 2])]],
    ["nothing is announced", []],
  ] satisfies [string, core.Announced[]][])("does not when %s", (_name, announced) => {
    const state = battleState({
      player: { col: 2, row: 2, health: 10, charge: 0 },
      enemies: [enemyOf({ announced })],
    });

    expect(toBattleView(state).parry).toBe(false);
  });
});

describe("toBattleView", () => {
  it("does not mutate the state", () => {
    const state = battleState({
      enemies: [enemyOf({ announced: [attackOn(1, [2, 2])] })],
    });
    const copy = structuredClone(state);

    toBattleView(state);

    expect(state).toStrictEqual(copy);
  });

  it("draws every beat of a real battle of seed 1", () => {
    let state = battleState();
    for (let beat = 0; beat < 12 && state.phase === "battle"; beat += 1) {
      state = core.applyMove(state, { t: "wait" });
      const view = toBattleView(state);

      expect(view.cells).toHaveLength(21);
      expect(view.enemies.every((enemy) => enemy.intent.length >= 2)).toBe(true);
    }
  });
});
