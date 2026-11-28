import * as core from "@beatana/core";
import { describe, expect, it } from "vitest";

import { weaponCards } from "../../src/view/weapon-view.js";

describe("weaponCards", () => {
  it("offers the blade first, then the spear and the short blade", () => {
    expect(weaponCards(core.BEATANA_CONFIG)).toEqual([
      {
        id: "blade",
        name: "刀",
        trait: "前の列に立つほど強く斬る",
        numbers: "攻撃 1 / 2 / 3 · 溜め +2 · 弾き 4",
        move: { t: "weapon", id: "blade" },
      },
      {
        id: "spear",
        name: "槍",
        trait: "同じ段の敵をまとめて貫く",
        numbers: "攻撃 2 / 2 / 2 · 溜め +3 · 弾き 4",
        move: { t: "weapon", id: "spear" },
      },
      {
        id: "shortblade",
        name: "小太刀",
        trait: "弾きの反撃が重い",
        numbers: "攻撃 1 / 2 / 3 · 溜め +2 · 弾き 6",
        move: { t: "weapon", id: "shortblade" },
      },
    ]);
  });

  it("offers only moves a fresh run takes", () => {
    const start = core.createGame(1, core.BEATANA_CONFIG);

    for (const card of weaponCards(core.BEATANA_CONFIG)) {
      expect(core.canApply(start, card.move)).toBe(true);
    }
  });

  it("reads the numbers from the config it is given", () => {
    const tuned: core.RunConfig = {
      ...core.BEATANA_CONFIG,
      weapons: {
        ...core.BEATANA_CONFIG.weapons,
        blade: { strikeDamage: [2, 3, 5], chargeDamage: 4, reach: 1, parryDamage: 9 },
      },
    };

    expect(weaponCards(tuned)[0]?.numbers).toBe("攻撃 2 / 3 / 5 · 溜め +4 · 弾き 9");
  });
});
