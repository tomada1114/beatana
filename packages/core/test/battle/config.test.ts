import { describe, expect, it } from "vitest";

import { BATTLE_CONFIG } from "../../src/battle/index.js";

import { leaves } from "./helpers.js";

describe("BATTLE_CONFIG", () => {
  it("holds the battle rules' parameters", () => {
    expect(BATTLE_CONFIG).toStrictEqual({
      board: { columns: 7, rows: 3, territory: 3 },
      player: {
        health: 10,
        startCol: 2,
        startRow: 2,
        strikeDamage: [1, 2, 3],
        chargeDamage: 2,
        chargeMax: 2,
        parryDamage: 4,
      },
      attacks: {
        thrust: { cycle: 3, lead: 2, damage: 2 },
        mark: { cycle: 2, lead: 1, damage: 1 },
        blast: { cycle: 4, lead: 3, damage: 3 },
        rush: { cycle: 1, lead: 2, damage: 2 },
      },
      weights: { attack: 2, step: 1, pause: 1 },
      stepLead: 1,
      bossHaste: 1,
      enemies: {
        spearman: { health: 6 },
        archer: { health: 6 },
        thrower: { health: 8 },
        charger: { health: 10 },
        boss: { health: 30 },
      },
    });
  });

  it("is JSON data whose every value is an integer", () => {
    expect(JSON.parse(JSON.stringify(BATTLE_CONFIG))).toStrictEqual(BATTLE_CONFIG);
    for (const leaf of leaves(BATTLE_CONFIG)) {
      expect(Number.isInteger(leaf)).toBe(true);
    }
  });

  it.each(["thrust", "mark", "blast", "rush"] as const)(
    "announces a %s at least one beat before it lands",
    (attack) => {
      expect(BATTLE_CONFIG.attacks[attack].lead).toBeGreaterThanOrEqual(1);
    },
  );
});
