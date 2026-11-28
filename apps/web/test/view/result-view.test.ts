import type * as core from "@beatana/core";
import { describe, expect, it } from "vitest";

import { type KeyValueStore } from "../../src/platform/platform.js";
import { recordRunBest, toResultView } from "../../src/view/result-view.js";

import { battleState } from "./states.js";

const DAY = "2026-11-26";
const KEY = "beatana:best:2026-11-26";

function storeOf(entries: Record<string, string> = {}): KeyValueStore & {
  readonly map: Map<string, string>;
} {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const BUILD: core.Build = {
  main: [{ id: "blade", level: 3 }],
  subs: [{ id: "stars", level: 3, timer: 2 }],
  arts: [{ id: "lunge", level: 1 }],
};

/** A run cleared after battle 5 with the given spirit and health left. */
function cleared(spirit: number, health: number): core.State {
  return battleState({
    phase: "over",
    battle: 5,
    spirit,
    player: { col: 3, row: 2, health, charge: 0 },
    build: BUILD,
  });
}

/** A run that fell in the given battle. */
function fallen(spirit: number, battle: number): core.State {
  return battleState({
    phase: "over",
    battle,
    spirit,
    player: { col: 1, row: 2, health: 0, charge: 0 },
    build: BUILD,
  });
}

describe("a Daily clear with spirit 127, health 6 and a stored best of 150", () => {
  it("stores 187 as the new best and says so", () => {
    const store = storeOf({ [KEY]: "150" });
    const run = { state: cleared(127, 6), day: DAY };

    const newBest = recordRunBest(store, "beatana", run);
    const view = toResultView(run, "Beatana", newBest);

    expect(newBest).toBe(true);
    expect(store.map.get(KEY)).toBe("187");
    expect(view).toEqual({
      headline: "踏破!",
      score: "得点 187",
      breakdown: "気 127 + 体力 60",
      newBest: "自己ベスト!",
      reached: null,
      build: "刀 3 · 手裏剣 3 · 踏み込み 1",
      share: "Beatana 2026-11-26 — 187 — 刀 / 手裏剣 / 踏み込み",
      buttons: [
        { action: "copy", label: "結果をコピー" },
        { action: "again", label: "もう一度" },
        { action: "practice", label: "練習" },
        { action: "title", label: "タイトル" },
      ],
    });
  });
});

describe("recordRunBest", () => {
  it("stores the first Daily score of the day", () => {
    const store = storeOf();

    expect(recordRunBest(store, "beatana", { state: fallen(12, 2), day: DAY })).toBe(
      true,
    );
    expect(store.map.get(KEY)).toBe("12");
  });

  it.each([
    ["a lower score", 100],
    ["an equal score", 150],
  ])("keeps the stored best over %s", (_name, spirit) => {
    const store = storeOf({ [KEY]: "150" });

    expect(
      recordRunBest(store, "beatana", { state: fallen(spirit, 3), day: DAY }),
    ).toBe(false);
    expect(store.map.get(KEY)).toBe("150");
  });

  it("never stores a score of 0", () => {
    const store = storeOf();

    expect(recordRunBest(store, "beatana", { state: fallen(0, 1), day: DAY })).toBe(
      false,
    );
    expect(store.map.size).toBe(0);
  });

  it("keeps no best for Practice", () => {
    const store = storeOf();

    expect(recordRunBest(store, "beatana", { state: cleared(127, 6), day: null })).toBe(
      false,
    );
    expect(store.map.size).toBe(0);
  });

  it("stores under the day and slug it is given", () => {
    const store = storeOf();

    recordRunBest(store, "other-game", { state: fallen(5, 1), day: "2026-12-01" });

    expect([...store.map]).toEqual([["other-game:best:2026-12-01", "5"]]);
  });
});

describe("toResultView", () => {
  it("shows a fallen run's score without a health bonus, and how far it got", () => {
    const view = toResultView({ state: fallen(64, 4), day: DAY }, "Beatana", false);

    expect(view).toMatchObject({
      headline: "力尽きた",
      score: "得点 64",
      breakdown: null,
      newBest: null,
      reached: "合戦 4/5 まで到達",
      share: "Beatana 2026-11-26 — 64 — 刀 / 手裏剣 / 踏み込み",
    });
  });

  it("shows no best line and no Copy result for Practice", () => {
    const view = toResultView({ state: cleared(127, 6), day: null }, "Beatana", false);

    expect(view.newBest).toBeNull();
    expect(view.share).toBeNull();
    expect(view.buttons.map((button) => button.action)).toEqual([
      "again",
      "practice",
      "title",
    ]);
    expect(view.breakdown).toBe("気 127 + 体力 60");
  });

  it("shows no best line on a Daily whose stored best did not rise", () => {
    const view = toResultView({ state: cleared(127, 6), day: DAY }, "Beatana", false);

    expect(view.newBest).toBeNull();
    expect(view.buttons.map((button) => button.action)).toEqual([
      "copy",
      "again",
      "practice",
      "title",
    ]);
  });

  it("shows a clear with every health lost but one as a clear", () => {
    const view = toResultView({ state: cleared(40, 1), day: null }, "Beatana", false);

    expect(view).toMatchObject({
      headline: "踏破!",
      score: "得点 50",
      breakdown: "気 40 + 体力 10",
      reached: null,
    });
  });

  it("lists every item of the build in the share text, without levels", () => {
    const state = {
      ...cleared(10, 10),
      build: {
        main: [{ id: "drawcut" as const, level: 3 }],
        subs: [
          { id: "starstorm" as const, level: 3, timer: 1 },
          { id: "double" as const, level: 2, timer: 0 },
        ],
        arts: [
          { id: "lunge" as const, level: 2 },
          { id: "hands" as const, level: 1 },
        ],
      },
    };

    expect(toResultView({ state, day: DAY }, "Beatana", false).share).toBe(
      "Beatana 2026-11-26 — 110 — 居合 / 星嵐 / 影分身 / 踏み込み / 早業",
    );
  });
});
