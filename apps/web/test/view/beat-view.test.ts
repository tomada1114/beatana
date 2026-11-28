import * as core from "@beatana/core";
import { describe, expect, it } from "vitest";

import { BEAT_MS, toBeatView } from "../../src/view/beat-view.js";

import { attackOn, battleState, enemyOf } from "./states.js";

function after(
  before: core.State,
  lastBeat: readonly core.BeatEvent[],
  change: Partial<core.State> = {},
): core.State {
  return { ...before, ...change, lastBeat };
}

describe("BEAT_MS", () => {
  it("lasts from the player's action to the end of the enemies'", () => {
    expect(BEAT_MS).toBe(200);
  });
});

describe("toBeatView", () => {
  it("is empty for a beat in which nothing moved or hit", () => {
    const before = battleState();

    expect(toBeatView(before, after(before, []))).toEqual({
      player: null,
      enemySteps: [],
      hits: [],
      spirit: 0,
    });
  });

  it("moves the player from the old cell's centre to the new one's", () => {
    const before = battleState({ player: { col: 2, row: 2, health: 10, charge: 0 } });
    const moved = core.applyMove(before, { t: "move", dir: "forward" });

    expect(toBeatView(before, moved).player).toEqual({
      from: { x: 168, y: 264 },
      to: { x: 264, y: 264 },
    });
  });

  it("lists the enemies that stepped with the cell they stepped to", () => {
    const before = battleState({ enemies: [enemyOf(), enemyOf({ col: 7, row: 1 })] });

    const beat = toBeatView(
      before,
      after(before, [
        { t: "step", enemy: 1, col: 7, row: 2 },
        { t: "step", enemy: 0, col: 5, row: 2 },
      ]),
    );

    expect(beat.enemySteps).toEqual([
      { enemy: 1, to: { x: 648, y: 264 } },
      { enemy: 0, to: { x: 456, y: 264 } },
    ]);
  });

  it("places a hit on an enemy where the enemy stands when it is hit", () => {
    const before = battleState({ enemies: [enemyOf({ col: 6, row: 2 })] });

    const beat = toBeatView(
      before,
      after(before, [
        { t: "hit", target: "enemy", enemy: 0, damage: 3 },
        { t: "step", enemy: 0, col: 5, row: 2 },
        { t: "hit", target: "enemy", enemy: 0, damage: 1 },
      ]),
    );

    expect(beat.hits).toEqual([
      { target: "enemy", enemy: 0, damage: 3, cause: "strike", at: { x: 552, y: 264 } },
      { target: "enemy", enemy: 0, damage: 1, cause: "sub", at: { x: 456, y: 264 } },
    ]);
  });

  it.each([
    ["a strike at full charge", { charge: 2, col: 3, main: "blade" }, "full"],
    ["a strike below a full charge", { charge: 1, col: 3, main: "blade" }, "strike"],
    [
      "a draw cut strike from the front column",
      { charge: 0, col: 3, main: "drawcut" },
      "full",
    ],
    [
      "a draw cut strike behind the front column",
      { charge: 0, col: 2, main: "drawcut" },
      "strike",
    ],
  ] as const)("names %s as the cause of its hit", (_name, setup, cause) => {
    const before = battleState({
      player: { col: setup.col, row: 2, health: 10, charge: setup.charge },
      enemies: [enemyOf({ col: 5, row: 2 })],
      build: { main: [{ id: setup.main, level: 1 }], subs: [], arts: [] },
    });
    const struck = core.applyMove(before, { t: "strike" });

    expect(
      toBeatView(before, struck).hits.map((hit) => [hit.target, hit.cause]),
    ).toEqual([["enemy", cause]]);
  });

  it("names a parry's counter as the cause of the hit it deals", () => {
    const before = battleState({
      player: { col: 2, row: 2, health: 10, charge: 0 },
      enemies: [enemyOf({ announced: [attackOn(1, [2, 2])] })],
    });
    const parried = core.applyMove(before, { t: "parry" });

    expect(
      toBeatView(before, parried).hits.map((hit) => [hit.target, hit.cause]),
    ).toEqual([["enemy", "counter"]]);
  });

  it("names a sub-weapon as the cause of a hit after its fire", () => {
    const before = battleState({ enemies: [enemyOf()] });

    const beat = toBeatView(
      before,
      after(before, [
        { t: "fire", sub: "stars", rows: [2] },
        { t: "hit", target: "enemy", enemy: 0, damage: 1 },
      ]),
    );

    expect(beat.hits.map((hit) => hit.cause)).toEqual(["sub"]);
  });

  it("places a hit on the player on the cell the player moved to", () => {
    const before = battleState({ player: { col: 2, row: 2, health: 10, charge: 0 } });

    const beat = toBeatView(
      before,
      after(before, [{ t: "hit", target: "player", enemy: 1, damage: 2 }], {
        player: { col: 3, row: 2, health: 8, charge: 0 },
      }),
    );

    expect(beat.hits).toEqual([
      {
        target: "player",
        enemy: 1,
        damage: 2,
        cause: "attack",
        at: { x: 264, y: 264 },
      },
    ]);
  });

  it("leaves out the hits that land after the player is already at 0 health", () => {
    const before = battleState({ player: { col: 2, row: 2, health: 3, charge: 0 } });

    const beat = toBeatView(
      before,
      after(
        before,
        [
          { t: "hit", target: "player", enemy: 0, damage: 2 },
          { t: "hit", target: "player", enemy: 1, damage: 3 },
          { t: "hit", target: "player", enemy: 2, damage: 1 },
          { t: "hit", target: "enemy", enemy: 0, damage: 1 },
        ],
        { phase: "over", player: { col: 2, row: 2, health: 0, charge: 0 } },
      ),
    );

    expect(beat.hits.map((hit) => [hit.target, hit.enemy, hit.damage])).toEqual([
      ["player", 0, 2],
      ["player", 1, 3],
      ["enemy", 0, 1],
    ]);
  });

  it("keeps a hit the afterguard took down to 0 damage", () => {
    const before = battleState({ player: { col: 2, row: 2, health: 1, charge: 0 } });

    const beat = toBeatView(
      before,
      after(before, [
        { t: "hit", target: "player", enemy: 0, damage: 0 },
        { t: "hit", target: "player", enemy: 1, damage: 1 },
      ]),
    );

    expect(beat.hits.map((hit) => hit.damage)).toEqual([0, 1]);
  });

  it("drops a hit on a player who entered the beat at 0 health", () => {
    const before = battleState({ player: { col: 2, row: 2, health: 0, charge: 0 } });

    const beat = toBeatView(
      before,
      after(before, [{ t: "hit", target: "player", enemy: 0, damage: 1 }]),
    );

    expect(beat.hits).toEqual([]);
  });

  it("reports the spirit the beat earned", () => {
    const before = battleState();

    expect(toBeatView(before, after(before, [{ t: "spirit", amount: 5 }])).spirit).toBe(
      5,
    );
  });

  it("ignores the events that draw nothing of their own", () => {
    const before = battleState();

    expect(
      toBeatView(
        before,
        after(before, [
          { t: "parry", enemy: 0 },
          {
            t: "announce",
            enemy: 0,
            attack: "mark",
            cells: [{ col: 2, row: 2 }],
            beats: 1,
          },
          { t: "land", enemy: 0, attack: "mark", cells: [{ col: 2, row: 2 }] },
          { t: "fire", sub: "stars", rows: [2] },
        ]),
      ),
    ).toEqual({ player: null, enemySteps: [], hits: [], spirit: 0 });
  });

  it("reads a real beat: a lethal attack on a player who only waits", () => {
    const before = battleState({
      player: { col: 2, row: 2, health: 1, charge: 0 },
      enemies: [enemyOf({ announced: [attackOn(1, [2, 2])] })],
    });
    const fallen = core.applyMove(before, { t: "wait" });

    expect(fallen.phase).toBe("over");
    expect(toBeatView(before, fallen).hits).toEqual([
      {
        target: "player",
        enemy: 0,
        damage: 1,
        cause: "attack",
        at: { x: 168, y: 264 },
      },
    ]);
  });
});
