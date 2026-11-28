import { describe, expect, it } from "vitest";

import { toInterludeView } from "../../src/view/interlude-view.js";

import { battleState, enemyOf } from "./states.js";

describe("toInterludeView", () => {
  it("reports the battle cleared, the health and score, and the next battle", () => {
    const state = battleState({
      phase: "interlude",
      battle: 2,
      spirit: 64,
      player: { col: 3, row: 1, health: 6, charge: 0 },
      enemies: [enemyOf({ health: 0 })],
      lineups: [
        [],
        [],
        [
          { kind: "archer", col: 5, row: 1 },
          { kind: "charger", col: 7, row: 3 },
          { kind: "archer", col: 6, row: 2 },
        ],
        [],
        [{ kind: "boss", col: 6, row: 2 }],
      ],
    });

    expect(toInterludeView(state)).toEqual({
      headline: "合戦 2 突破",
      health: "体力 6/10",
      score: "得点 64",
      next: "次は 合戦 3/5",
      lineup: "弓兵 · 突撃兵 · 弓兵",
      items: [
        {
          id: "blade",
          name: "刀",
          label: "刀 1",
          description: "前の列に立つほど強く斬る",
        },
      ],
    });
  });

  it("reads the line-up before battle 5 as the boss", () => {
    const state = battleState({ phase: "interlude", battle: 4 });

    expect(toInterludeView(state)).toMatchObject({
      headline: "合戦 4 突破",
      next: "次は 合戦 5/5",
      lineup: "大将",
    });
  });

  it("lists the whole build in order", () => {
    const state = battleState({
      phase: "interlude",
      build: {
        main: [{ id: "spear", level: 2 }],
        subs: [{ id: "chain", level: 1, timer: 4 }],
        arts: [
          { id: "eye", level: 3 },
          { id: "afterguard", level: 1 },
        ],
      },
    });

    expect(toInterludeView(state).items.map((item) => item.label)).toEqual([
      "槍 2",
      "分銅鎖 1",
      "見切り 3",
      "残心 1",
    ]);
  });

  it("does not mutate the state", () => {
    const state = battleState({ phase: "interlude" });
    const copy = structuredClone(state);

    toInterludeView(state);

    expect(state).toStrictEqual(copy);
  });
});
