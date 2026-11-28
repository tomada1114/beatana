import { describe, expect, it } from "vitest";

import {
  BEATANA_CONFIG,
  applyMove,
  isOver,
  score,
  type Move,
  type RunConfig,
} from "../../src/run/index.js";
import { attackOf, streamAt } from "../battle/helpers.js";

import {
  CHARGE,
  PARRY,
  STRIKE,
  WAIT,
  quiet,
  runOf,
  type RunChange,
} from "./helpers.js";

const HERE = [{ col: 2, row: 2 }];
const MARK = attackOf("mark", HERE, 1);
const ROW = [quiet("spearman", 5, 2), quiet("archer", 6, 2), quiet("thrower", 7, 2)];

// Requirements §3.5: middle-column hit +1, front-column hit +2, full-charge
// hit +3, successful parry +5. The column and the charge are separate risks,
// so a charged hit earns both.
const EARNED: readonly (readonly [string, RunChange, Move, number])[] = [
  ["a back-column hit", { player: { col: 1 } }, STRIKE, 0],
  ["a middle-column hit", { player: { col: 2 } }, STRIKE, 1],
  ["a front-column hit", { player: { col: 3 } }, STRIKE, 2],
  ["a half-charged hit, which is no full charge", { player: { charge: 1 } }, STRIKE, 1],
  ["a full-charge hit from the back", { player: { col: 1, charge: 2 } }, STRIKE, 3],
  [
    "a full-charge hit from the middle",
    { player: { charge: 2 }, enemies: [quiet("charger", 5, 2)] },
    STRIKE,
    4,
  ],
  [
    "a full-charge hit from the front",
    { player: { col: 3, charge: 2 }, enemies: [quiet("charger", 5, 2)] },
    STRIKE,
    5,
  ],
  [
    "a full charge through three enemies, once",
    { player: { charge: 2 }, enemies: ROW },
    STRIKE,
    4,
  ],
  ["a front-column strike that hits no one", { player: { col: 3, row: 1 } }, STRIKE, 0],
  ["a full charge that hits no one", { player: { row: 3, charge: 2 } }, STRIKE, 0],
  [
    "a parry that negates an attack",
    { enemies: [quiet("archer", 6, 1, { announced: [MARK] })] },
    PARRY,
    5,
  ],
  [
    "a parry that negates two attacks, once",
    {
      enemies: [
        quiet("archer", 6, 1, { announced: [MARK] }),
        quiet("thrower", 7, 3, { announced: [attackOf("blast", HERE, 1)] }),
      ],
    },
    PARRY,
    5,
  ],
  ["a parry on a beat nothing lands", {}, PARRY, 0],
  [
    "a parry beside the attack",
    { player: { row: 1 }, enemies: [quiet("archer", 6, 1, { announced: [MARK] })] },
    PARRY,
    0,
  ],
  ["a charged beat", {}, CHARGE, 0],
  ["a wait", {}, WAIT, 0],
  ["a step forward", {}, { t: "move", dir: "forward" }, 0],
];

describe("the spirit gauge", () => {
  it.each(EARNED)("earns from %s", (_label, change, move, amount) => {
    const state = runOf({ gauge: 3, spirit: 40, ...change });

    const next = applyMove(state, move);

    expect(next.gauge).toBe(3 + amount);
    expect(next.spirit).toBe(40 + amount);
    expect(next.lastBeat.filter((event) => event.t === "spirit")).toStrictEqual(
      amount === 0 ? [] : [{ t: "spirit", amount }],
    );
    expect(next.lastBeat.at(-1)?.t === "spirit").toBe(amount > 0);
    expect(next.phase).toBe("battle");
    expect(next.picks).toBe(0);
    expect(next.options).toStrictEqual([]);
  });

  it("empties at 10 and opens a pick after the beat: 8 + 2 from the front column", () => {
    const state = runOf({ gauge: 8, player: { col: 3 } });

    const next = applyMove(state, STRIKE);

    expect(next.gauge).toBe(0);
    expect(next.phase).toBe("pick");
    expect(next.picks).toBe(1);
    expect(next.options).toHaveLength(3);
    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage: 3 },
      { t: "spirit", amount: 2 },
    ]);
  });

  it.each([
    ["9 + 2 leaves 1", 9, { player: { col: 3 } }, STRIKE, 1],
    ["9 + 5 leaves 4", 9, { player: { col: 3, charge: 2 } }, STRIKE, 4],
    [
      "6 + 5 leaves 1",
      6,
      { enemies: [quiet("archer", 6, 1, { announced: [MARK] })] },
      PARRY,
      1,
    ],
  ] as const)("keeps what passes 10: %s", (_label, gauge, change, move, left) => {
    const next = applyMove(runOf({ gauge, ...change }), move);

    expect(next.gauge).toBe(left);
    expect(next.picks).toBe(1);
    expect(next.phase).toBe("pick");
  });

  it("opens the pick from the offers stream, one value on, and no other", () => {
    const state = runOf({ gauge: 9 });

    const next = applyMove(state, STRIKE);

    expect(next.streams).toStrictEqual({
      lineup: streamAt(9, 0),
      offers: streamAt(8, 1),
      enemy: streamAt(0, 1),
    });
  });

  it("stays in the battle below 10", () => {
    const next = applyMove(runOf({ gauge: 7, player: { col: 3 } }), STRIKE);

    expect(next).toMatchObject({ gauge: 9, phase: "battle", picks: 0, options: [] });
    expect(next.streams.offers).toStrictEqual(streamAt(8, 0));
  });

  describe("crossed twice in one beat", () => {
    const small: RunConfig = {
      ...BEATANA_CONFIG,
      gauge: { ...BEATANA_CONFIG.gauge, size: 4 },
    };
    const state = runOf({
      config: small,
      gauge: 3,
      enemies: [quiet("archer", 6, 1, { announced: [MARK] })],
    });

    it("queues two picks: 3 + 5 in a gauge of 4", () => {
      const next = applyMove(state, PARRY);

      expect(next).toMatchObject({ gauge: 0, spirit: 5, picks: 2, phase: "pick" });
      expect(next.options).toHaveLength(3);
      expect(next.streams.offers).toStrictEqual(streamAt(8, 1));
    });

    it("opens the second pick as the first is taken, then returns to the battle", () => {
      const first = applyMove(state, PARRY);

      const second = applyMove(first, { t: "take", slot: 0 });
      const back = applyMove(second, { t: "take", slot: 0 });

      expect(second).toMatchObject({ picks: 1, phase: "pick" });
      expect(second.options).toHaveLength(3);
      expect(second.streams.offers).toStrictEqual(streamAt(8, 2));
      expect(back).toMatchObject({ picks: 0, phase: "battle", options: [] });
      expect(back.streams.offers).toStrictEqual(streamAt(8, 2));
    });
  });

  describe("filled on the beat a battle ends", () => {
    const lastBlow = runOf({
      gauge: 9,
      spirit: 30,
      player: { col: 3, health: 5 },
      enemies: [quiet("spearman", 5, 2, { health: 1 })],
    });

    it("opens the pick first, then goes to the interlude", () => {
      const pick = applyMove(lastBlow, STRIKE);
      const next = applyMove(pick, { t: "take", slot: 0 });

      expect(pick).toMatchObject({ phase: "pick", picks: 1, gauge: 1 });
      expect(next).toMatchObject({
        phase: "interlude",
        picks: 0,
        options: [],
        battle: 1,
      });
    });

    it("opens the pick first on the last battle too, then ends the run", () => {
      const pick = applyMove({ ...lastBlow, battle: 5 }, STRIKE);
      const next = applyMove(pick, { t: "take", slot: 0 });

      expect(pick).toMatchObject({ phase: "pick", picks: 1 });
      expect(isOver(pick)).toBe(false);
      expect(next).toMatchObject({ phase: "over", picks: 0, options: [] });
      expect(score(next)).toBe(32 + next.player.health * 10);
    });

    it("drops the pick when the player falls on that beat", () => {
      const state = runOf({
        gauge: 9,
        player: { col: 3, health: 1 },
        enemies: [
          quiet("spearman", 5, 2, {
            announced: [attackOf("mark", [{ col: 3, row: 2 }], 1)],
          }),
        ],
      });

      const next = applyMove(state, STRIKE);

      expect(next).toMatchObject({ phase: "over", picks: 0, options: [], gauge: 1 });
      expect(next.spirit).toBe(2);
      expect(next.streams.offers).toStrictEqual(streamAt(8, 0));
    });
  });
});
