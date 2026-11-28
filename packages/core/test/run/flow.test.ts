import { describe, expect, it } from "vitest";

import {
  BEATANA_CONFIG,
  applyMove,
  canApply,
  createGame,
  isOver,
  score,
  type Move,
} from "../../src/index.js";
import { attackOf, streamAt } from "../battle/helpers.js";

import {
  EVERY_MOVE,
  LINEUPS,
  STRIKE,
  WAIT,
  after,
  quiet,
  refusalOf,
  refused,
  runOf,
} from "./helpers.js";

// A move arrives as JSON, so a kind the rules do not know is refused, not read.
const UNKNOWN = { t: "dance" } as unknown as Move;

describe("phase weapon", () => {
  const start = { ...createGame(11, BEATANA_CONFIG), lineups: LINEUPS };

  it.each(["blade", "spear", "shortblade"] as const)(
    "takes the %s at level 1 and starts battle 1",
    (id) => {
      const frozen = JSON.stringify(start);

      expect(canApply(start, { t: "weapon", id })).toBe(true);
      const next = applyMove(start, { t: "weapon", id });

      expect(next).toStrictEqual({
        ...start,
        phase: "battle",
        battle: 1,
        build: { main: [{ id, level: 1 }], subs: [], arts: [] },
        enemies: [
          {
            kind: "spearman",
            col: 5,
            row: 2,
            health: 6,
            attack: "thrust",
            timer: 3,
            announced: [],
          },
          {
            kind: "archer",
            col: 7,
            row: 1,
            health: 6,
            attack: "mark",
            timer: 2,
            announced: [],
          },
        ],
      });
      expect(JSON.stringify(start)).toBe(frozen);
    },
  );

  it.each(["drawcut", "starstorm", "stars", "constructor", "", "axe"])(
    "refuses the weapon %o",
    (id) => {
      expect(refusalOf(start, { t: "weapon", id } as unknown as Move)).toStrictEqual(
        refused("unknown-weapon"),
      );
    },
  );

  it.each(EVERY_MOVE.filter((move) => move.t !== "weapon"))("refuses $t", (move) => {
    expect(refusalOf(start, move)).toStrictEqual(refused("wrong-phase"));
  });

  it("refuses a kind of move the rules do not know", () => {
    expect(refusalOf(start, UNKNOWN)).toStrictEqual(refused("not-a-move"));
  });
});

describe("phase battle", () => {
  it("plays a battle move as one beat", () => {
    const state = runOf({ enemies: [quiet("spearman", 5, 2, { timer: 2 })] });

    const next = applyMove(state, { t: "move", dir: "forward" });

    expect(next).toStrictEqual({
      ...state,
      player: { col: 3, row: 2, health: 10, charge: 0 },
      enemies: [quiet("spearman", 5, 2, { timer: 1 })],
    });
    expect(next.streams.enemy).not.toBe(state.streams.enemy);
  });

  it("leaves the state it was given untouched", () => {
    const state = runOf({ player: { charge: 1 } });
    const frozen = JSON.stringify(state);

    applyMove(state, STRIKE);

    expect(JSON.stringify(state)).toBe(frozen);
  });

  it("moves only the enemy stream, by the draws of the beat", () => {
    // On the default stream the Spearman's draw is a step and its cell: 2 values.
    const state = runOf({ enemies: [quiet("spearman", 6, 2, { timer: 1 })] });

    const next = applyMove(state, WAIT);

    expect(next.streams).toStrictEqual({
      lineup: streamAt(9, 0),
      offers: streamAt(8, 0),
      enemy: streamAt(0, 3),
    });
  });

  it.each([
    { t: "move", dir: "back" },
    { t: "move", dir: "up" },
  ] as const)("refuses a step off the territory: $dir", (move) => {
    expect(refusalOf(runOf({ player: { col: 1, row: 1 } }), move)).toStrictEqual(
      refused("off-territory"),
    );
  });

  it.each([
    { t: "move", dir: "sideways" },
    { t: "move", dir: "constructor" },
    { t: "move" },
    UNKNOWN,
  ])("refuses the malformed move %o", (move) => {
    expect(refusalOf(runOf(), move as Move)).toStrictEqual(refused("not-a-move"));
  });

  it.each([
    { t: "weapon", id: "blade" },
    { t: "take", slot: 0 },
    { t: "reroll" },
    { t: "continue" },
  ] as const)("refuses $t", (move) => {
    expect(refusalOf(runOf(), move)).toStrictEqual(refused("wrong-phase"));
  });

  it("fights bare-handed, by the config's own numbers, without a main weapon", () => {
    const state = runOf({ build: { main: [] } });

    const next = applyMove(state, STRIKE);

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([4]);
  });
});

describe("the end of a battle", () => {
  const lastBlow = runOf({
    player: { col: 3, health: 7 },
    enemies: [
      quiet("spearman", 5, 2, { health: 0 }),
      quiet("archer", 7, 2, { health: 3 }),
    ],
    gauge: 4,
    spirit: 14,
  });

  it.each([1, 2, 3, 4])(
    "moves battle %d to the interlude when every enemy is at 0",
    (battle) => {
      const next = applyMove({ ...lastBlow, battle }, STRIKE);

      expect(next.phase).toBe("interlude");
      expect(next.battle).toBe(battle);
      expect(isOver(next)).toBe(false);
      expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([0, 0]);
    },
  );

  it("stays in the battle while an enemy stands", () => {
    const state = { ...lastBlow, player: { ...lastBlow.player, col: 1 } };

    expect(applyMove(state, STRIKE).phase).toBe("battle");
  });

  it("ends the run when the last battle is won", () => {
    const next = applyMove({ ...lastBlow, battle: 5 }, STRIKE);

    expect(next.phase).toBe("over");
    expect(isOver(next)).toBe(true);
  });

  it("ends the run when the player falls, even on the beat the battle is won", () => {
    const mark = attackOf("mark", [{ col: 3, row: 2 }], 1);
    const state = runOf({
      player: { col: 3, health: 1 },
      enemies: [
        quiet("spearman", 5, 2, { health: 1 }),
        quiet("archer", 7, 1, { health: 0 }),
      ],
    });
    const struck = {
      ...state,
      enemies: [quiet("spearman", 5, 2, { health: 9, announced: [mark] })],
    };

    const fallen = applyMove(struck, STRIKE);

    expect(fallen.phase).toBe("over");
    expect(fallen.player.health).toBe(0);
    expect(isOver(fallen)).toBe(true);
    expect(applyMove(state, STRIKE).phase).toBe("interlude");
  });
});

describe("phase interlude", () => {
  const won = runOf({
    phase: "interlude",
    battle: 1,
    player: { col: 3, row: 1, health: 6, charge: 2 },
    enemies: [quiet("spearman", 5, 2, { health: 0 })],
    gauge: 7,
    spirit: 27,
    rerolls: 1,
    guard: 2,
    build: {
      main: [{ id: "spear", level: 2 }],
      subs: [{ id: "stars", level: 1, timer: 2 }],
      arts: [{ id: "lunge", level: 1 }],
    },
    lastBeat: [{ t: "hit", target: "enemy", enemy: 0, damage: 3 }],
  });

  it("continues to the next battle, carrying health, gauge, rerolls and build", () => {
    const next = applyMove(won, { t: "continue" });

    expect(next).toStrictEqual({
      ...won,
      phase: "battle",
      battle: 2,
      player: { col: 2, row: 2, health: 6, charge: 0 },
      enemies: [
        {
          kind: "thrower",
          col: 6,
          row: 3,
          health: 8,
          attack: "blast",
          timer: 4,
          announced: [],
        },
        {
          kind: "charger",
          col: 7,
          row: 2,
          health: 10,
          attack: "rush",
          timer: 1,
          announced: [],
        },
      ],
      lastBeat: [],
    });
  });

  it.each([2, 3, 4])("starts battle %d + 1 with its own line-up", (battle) => {
    const next = applyMove({ ...won, battle }, { t: "continue" });

    expect(next.battle).toBe(battle + 1);
    expect(
      next.enemies.map(({ kind, col, row }) => ({ kind, col, row })),
    ).toStrictEqual(LINEUPS[battle]);
  });

  it.each(EVERY_MOVE.filter((move) => move.t !== "continue"))("refuses $t", (move) => {
    expect(refusalOf(won, move)).toStrictEqual(refused("wrong-phase"));
  });

  it("refuses a kind of move the rules do not know", () => {
    expect(refusalOf(won, UNKNOWN)).toStrictEqual(refused("not-a-move"));
  });
});

describe("phase over", () => {
  it.each([...EVERY_MOVE, UNKNOWN])("refuses $t", (move) => {
    expect(refusalOf(runOf({ phase: "over" }), move)).toStrictEqual(
      refused("game-over"),
    );
    expect(
      refusalOf(runOf({ phase: "over", player: { health: 0 } }), move),
    ).toStrictEqual(refused("game-over"));
  });
});

describe("score", () => {
  it("is the spirit earned plus 10 a health left for a won run: 127 + 6 × 10", () => {
    const won = runOf({
      phase: "over",
      battle: 5,
      spirit: 127,
      player: { health: 6 },
      enemies: [quiet("boss", 6, 2, { health: 0 })],
    });

    expect(score(won)).toBe(187);
  });

  it("keeps the spirit of a lost run and adds no health", () => {
    const lost = runOf({ phase: "over", battle: 3, spirit: 41, player: { health: 0 } });

    expect(score(lost)).toBe(41);
  });

  it.each(["weapon", "battle", "pick", "interlude"] as const)(
    "is the spirit earned so far in phase %s",
    (phase) => {
      const state = runOf({ phase, spirit: 33, player: { health: 9 } });

      expect(score(state)).toBe(33);
      expect(isOver(state)).toBe(false);
    },
  );

  it("counts what the last blow of the run earned", () => {
    const state = runOf({
      battle: 5,
      spirit: 20,
      player: { col: 3, health: 4 },
      enemies: [quiet("boss", 5, 2, { health: 2 })],
    });

    // A front-column hit is worth 2.
    expect(score(after(state, [STRIKE]))).toBe(20 + 2 + 4 * 10);
  });
});
