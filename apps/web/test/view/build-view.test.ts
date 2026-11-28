import type * as core from "@beatana/core";
import { describe, expect, it } from "vitest";

import { buildItems, buildLine } from "../../src/view/build-view.js";

const BUILD: core.Build = {
  main: [{ id: "blade", level: 3 }],
  subs: [
    { id: "stars", level: 2, timer: 1 },
    { id: "double", level: 1, timer: 0 },
  ],
  arts: [{ id: "lunge", level: 1 }],
};

describe("buildItems", () => {
  it("lists the main weapon, then the sub-weapons, then the arts", () => {
    expect(buildItems(BUILD)).toEqual([
      {
        id: "blade",
        name: "刀",
        label: "刀 3",
        description: "前の列に立つほど強く斬る",
      },
      {
        id: "stars",
        name: "手裏剣",
        label: "手裏剣 2",
        description: "数拍ごとに同じ段の手前の敵へ飛ぶ",
      },
      {
        id: "double",
        name: "影分身",
        label: "影分身 1",
        description: "攻撃が隣の段でもくり返される",
      },
      {
        id: "lunge",
        name: "踏み込み",
        label: "踏み込み 1",
        description: "前の列からの攻撃が強くなる",
      },
    ]);
  });

  it("names the fused weapons", () => {
    const fused: core.Build = {
      main: [{ id: "drawcut", level: 3 }],
      subs: [{ id: "starstorm", level: 3, timer: 2 }],
      arts: [],
    };

    expect(buildItems(fused).map((item) => item.label)).toEqual(["居合 3", "星嵐 3"]);
  });

  it("is empty before the weapon is chosen", () => {
    expect(buildItems({ main: [], subs: [], arts: [] })).toEqual([]);
  });
});

describe("buildLine", () => {
  it("joins the items on one line", () => {
    expect(buildLine(BUILD)).toBe("刀 3 · 手裏剣 2 · 影分身 1 · 踏み込み 1");
  });

  it("is empty for an empty build", () => {
    expect(buildLine({ main: [], subs: [], arts: [] })).toBe("");
  });
});
