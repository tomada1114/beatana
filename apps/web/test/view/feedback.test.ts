import { describe, expect, it } from "vitest";

import {
  type BeatView,
  type HitCause,
  type HitView,
} from "../../src/view/beat-view.js";
import { planFeedback, sceneFadeMs, type FlashLog } from "../../src/view/feedback.js";

const ENEMY_CELL = { x: 552, y: 264 };
const PLAYER_CELL = { x: 168, y: 264 };

function enemyHit(enemy: number, damage: number, cause: HitCause = "strike"): HitView {
  return { target: "enemy", enemy, damage, cause, at: ENEMY_CELL };
}

function playerHit(damage: number): HitView {
  return { target: "player", enemy: 0, damage, cause: "attack", at: PLAYER_CELL };
}

function beatOf(hits: readonly HitView[], spirit = 0): BeatView {
  return { player: null, enemySteps: [], hits, spirit };
}

const none: FlashLog = new Map();

function plan(beat: BeatView, now = 0, reducedMotion = false, flashLog = none) {
  return planFeedback(beat, { now, reducedMotion, flashLog });
}

describe("planFeedback", () => {
  it("plans nothing for a beat without a hit or spirit", () => {
    expect(plan(beatOf([]))).toEqual({
      flashes: [],
      numbers: [],
      shake: null,
      flashLog: new Map(),
    });
  });

  it("flashes an ordinary hit's target, raises its damage, and does not shake", () => {
    const planned = plan(beatOf([enemyHit(0, 3)]));

    expect(planned.flashes).toEqual([
      { target: "enemy", enemy: 0, at: ENEMY_CELL, delayMs: 0, durationMs: 60 },
    ]);
    expect(planned.numbers).toEqual([
      {
        text: "3",
        from: { x: 552, y: 264 },
        to: { x: 552, y: 240 },
        originX: 0.5,
        delayMs: 0,
        durationMs: 400,
      },
    ]);
    expect(planned.shake).toBeNull();
  });

  it("shakes on a parry counter, on top of the flash and the number", () => {
    const planned = plan(beatOf([enemyHit(1, 4, "counter")]));

    expect(planned.flashes).toEqual([
      { target: "enemy", enemy: 1, at: ENEMY_CELL, delayMs: 80, durationMs: 60 },
    ]);
    expect(planned.numbers.map((number) => [number.text, number.delayMs])).toEqual([
      ["4", 80],
    ]);
    expect(planned.shake).toEqual({ delayMs: 80, durationMs: 120, px: 4 });
  });

  it.each([
    ["strike", null],
    ["sub", null],
    ["full", { delayMs: 0, durationMs: 120, px: 4 }],
    ["counter", { delayMs: 80, durationMs: 120, px: 4 }],
  ] as const)("shakes for a hit caused by %s: %o", (cause, shake) => {
    expect(plan(beatOf([enemyHit(0, 2, cause)])).shake).toEqual(shake);
  });

  it("shakes, flashes and numbers a hit on the player, even one of 0 damage", () => {
    const planned = plan(beatOf([playerHit(0)]));

    expect(planned.flashes).toEqual([
      { target: "player", enemy: 0, at: PLAYER_CELL, delayMs: 80, durationMs: 60 },
    ]);
    expect(planned.numbers.map((number) => number.text)).toEqual(["0"]);
    expect(planned.shake).toEqual({ delayMs: 80, durationMs: 120, px: 4 });
  });

  it("shakes once, from the first hit that shakes", () => {
    const planned = plan(beatOf([enemyHit(0, 5, "full"), playerHit(1)]));

    expect(planned.shake).toEqual({ delayMs: 0, durationMs: 120, px: 4 });
  });

  it("keeps only the numbers under reduced motion: no flash, no shake", () => {
    const planned = plan(beatOf([enemyHit(1, 4, "counter")]), 0, true);

    expect(planned.flashes).toEqual([]);
    expect(planned.shake).toBeNull();
    expect(planned.numbers.map((number) => number.text)).toEqual(["4"]);
    expect(planned.flashLog).toEqual(new Map());
  });

  it("flashes an element once for the hits it takes at the same moment, and stacks every number", () => {
    const planned = plan(
      beatOf([
        enemyHit(0, 1, "sub"),
        enemyHit(0, 2, "sub"),
        enemyHit(0, 3, "sub"),
        enemyHit(0, 4, "sub"),
      ]),
    );

    expect(planned.flashes).toHaveLength(1);
    expect(
      planned.numbers.map((number) => [number.text, number.from.y, number.to.y]),
    ).toEqual([
      ["1", 264, 240],
      ["2", 232, 208],
      ["3", 200, 176],
      ["4", 168, 144],
    ]);
  });

  it("flashes two elements hit in one beat, each once", () => {
    const planned = plan(beatOf([enemyHit(0, 1), enemyHit(1, 1), playerHit(1)]));

    expect(planned.flashes.map((flash) => [flash.target, flash.enemy])).toEqual([
      ["enemy", 0],
      ["enemy", 1],
      ["player", 0],
    ]);
    expect(planned.numbers.map((number) => number.from.y)).toEqual([264, 264, 264]);
  });

  it("drops the flashes that would flash one element more than 3 times in a second, keeping the numbers", () => {
    let flashLog = none;
    const flashed: number[] = [];
    const numbered: number[] = [];
    for (const now of [0, 200, 400, 600, 999, 1000]) {
      const planned = plan(beatOf([enemyHit(0, 1)]), now, false, flashLog);
      flashLog = planned.flashLog;
      flashed.push(planned.flashes.length);
      numbered.push(planned.numbers.length);
    }

    expect(flashed).toEqual([1, 1, 1, 0, 0, 1]);
    expect(numbered).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("counts a flash at the moment it shows, its delay included", () => {
    const first = plan(beatOf([enemyHit(0, 1, "sub")]), 0);

    expect(first.flashLog).toEqual(new Map([["enemy 0", [80]]]));
  });

  it("limits each element on its own", () => {
    const flashLog: FlashLog = new Map([["enemy 0", [0, 100, 200]]]);

    const planned = plan(
      beatOf([enemyHit(0, 1), enemyHit(1, 1)]),
      300,
      false,
      flashLog,
    );

    expect(planned.flashes.map((flash) => flash.enemy)).toEqual([1]);
    expect(planned.flashLog).toEqual(
      new Map([
        ["enemy 0", [0, 100, 200]],
        ["enemy 1", [300]],
      ]),
    );
  });

  it("forgets the flashes older than a second", () => {
    const flashLog: FlashLog = new Map([["player", [0, 100, 200]]]);

    const planned = plan(beatOf([playerHit(1)]), 1020, false, flashLog);

    expect(planned.flashes).toHaveLength(1);
    expect(planned.flashLog).toEqual(new Map([["player", [200, 1100]]]));
  });

  it("shows the spirit a beat earned beside the gauge, under reduced motion too", () => {
    for (const reducedMotion of [false, true]) {
      expect(plan(beatOf([], 5), 0, reducedMotion).numbers).toEqual([
        {
          text: "+5",
          from: { x: 256, y: 496 },
          to: { x: 256, y: 496 },
          originX: 1,
          delayMs: 0,
          durationMs: 400,
        },
      ]);
    }
  });
});

describe("sceneFadeMs", () => {
  it("fades scenes for 150 ms, and cuts under reduced motion", () => {
    expect(sceneFadeMs(false)).toBe(150);
    expect(sceneFadeMs(true)).toBe(0);
  });
});
