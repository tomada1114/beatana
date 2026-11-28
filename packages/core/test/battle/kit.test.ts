import { describe, expect, it } from "vitest";

import { InvalidMoveError, createPrng } from "../../src/index.js";
import {
  BATTLE_CONFIG,
  plainKit,
  playBeat,
  type Beat,
  type BeatEvent,
  type Kit,
  type Move,
  type State,
} from "../../src/battle/index.js";
import { thrownBy } from "../thrown-by.js";

import { attackOf, enemyOf, rowCells, stateOf } from "./helpers.js";

const PLAIN = plainKit(BATTLE_CONFIG);

interface Played {
  readonly beat: Beat;
  readonly events: readonly (BeatEvent | string)[];
}

// Plays one beat under a kit. Each step leaves its name in the events, so a
// test reads where in the beat the step ran.
function play(state: State, move: Move, kit: Partial<Kit> = {}): Played {
  const events: (BeatEvent | string)[] = [];
  const beat = playBeat(state, move, {
    kit: { ...PLAIN, ...kit },
    prng: createPrng(0),
    events,
    fireSubWeapons: () => events.push("sub-weapons"),
    fillGauge: () => events.push("gauge"),
  });
  return { beat, events };
}

function healths(played: Played): number[] {
  return played.beat.enemies.map((enemy) => enemy.health);
}

const ROW_OF_THREE = [
  enemyOf("spearman", 5, 2, { timer: 99 }),
  enemyOf("archer", 6, 2, { timer: 99 }),
  enemyOf("thrower", 7, 2, { timer: 99 }),
];

describe("plainKit", () => {
  it("is the config's own numbers: one enemy reached, nothing guarded", () => {
    expect(PLAIN).toStrictEqual({
      strikeDamage: [1, 2, 3],
      chargeDamage: 2,
      reach: 1,
      frontFull: false,
      parryDamage: 4,
      guard: 0,
    });
  });
});

describe("a beat played under a kit", () => {
  it("runs the sub-weapons after the action and the gauge after the enemies", () => {
    const thrust = attackOf("thrust", rowCells(2, 4), 1);
    const state = stateOf({
      enemies: [enemyOf("spearman", 5, 2, { timer: 99, announced: [thrust] })],
    });

    const played = play(state, { t: "strike" });

    expect(played.events).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage: 2 },
      "sub-weapons",
      { t: "land", enemy: 0, attack: "thrust", cells: rowCells(2, 4) },
      { t: "hit", target: "player", enemy: 0, damage: 2 },
      "gauge",
    ]);
  });

  it("leaves the state it was opened from untouched", () => {
    const state = stateOf({ player: { charge: 1 } });
    const frozen = JSON.stringify(state);

    const played = play(state, { t: "strike" });

    expect(JSON.stringify(state)).toBe(frozen);
    expect(played.beat.player).toStrictEqual({ col: 2, row: 2, health: 10, charge: 0 });
  });

  it.each([
    [{ t: "move", dir: "back" }, { col: 1 }],
    [{ t: "wait" }, { col: 2 }],
  ] as const)("refuses %o off the territory or outside a battle", (move, player) => {
    const state = stateOf({ phase: "interlude", player });
    const refused = stateOf({ player: { col: 1 } });

    expect(thrownBy(() => play(state, move))).toBeInstanceOf(InvalidMoveError);
    expect(thrownBy(() => play(state, move))).toMatchObject({
      code: "ERR_INVALID_MOVE",
      reason: "wrong-phase",
    });
    expect(thrownBy(() => play(refused, { t: "move", dir: "back" }))).toMatchObject({
      code: "ERR_INVALID_MOVE",
      reason: "off-territory",
    });
  });
});

describe("the kit's strike", () => {
  it.each([
    [1, [3, 6, 8]],
    [2, [3, 3, 8]],
    [3, [3, 3, 5]],
    [9, [3, 3, 5]],
  ])("reaches the first %d standing enemies of the row", (reach, left) => {
    const state = stateOf({ player: { col: 3 }, enemies: ROW_OF_THREE });

    const played = play(state, { t: "strike" }, { reach });

    expect(healths(played)).toStrictEqual(left);
  });

  it("takes its damage by column and per charged beat from the kit", () => {
    const state = stateOf({ player: { col: 1, charge: 1 } });

    const played = play(
      state,
      { t: "strike" },
      { strikeDamage: [2, 2, 2], chargeDamage: 3 },
    );

    expect(healths(played)).toStrictEqual([1]);
    expect(played.beat.strike).toStrictEqual({
      col: 1,
      damage: 5,
      reach: 1,
      hits: 1,
      full: false,
    });
  });

  it("reports a strike that reaches no one with no hit", () => {
    const state = stateOf({ enemies: [enemyOf("spearman", 5, 1)] });

    const played = play(state, { t: "strike" });

    expect(played.beat.strike).toStrictEqual({
      col: 2,
      damage: 2,
      reach: 1,
      hits: 0,
      full: false,
    });
  });

  it.each([{ t: "wait" }, { t: "charge" }, { t: "parry" }] as const)(
    "reports no strike for $t",
    (move) => {
      expect(play(stateOf(), move).beat.strike).toBeUndefined();
    },
  );

  it("counts a full charge as full and pierces the row", () => {
    const state = stateOf({ player: { col: 1, charge: 2 }, enemies: ROW_OF_THREE });

    const played = play(state, { t: "strike" });

    expect(healths(played)).toStrictEqual([1, 1, 3]);
    expect(played.beat.strike).toMatchObject({ damage: 5, hits: 3, full: true });
  });

  it("counts a front-column strike as a full charge when the kit says so", () => {
    const state = stateOf({ player: { col: 3 }, enemies: ROW_OF_THREE });

    const played = play(state, { t: "strike" }, { frontFull: true });

    // 3 from the front column and 2 for each of the 2 charged beats.
    expect(healths(played)).toStrictEqual([0, 0, 1]);
    expect(played.beat.strike).toStrictEqual({
      col: 3,
      damage: 7,
      reach: 3,
      hits: 3,
      full: true,
    });
  });

  it.each([1, 2])("leaves a strike from column %d as it is under that kit", (col) => {
    const state = stateOf({ player: { col }, enemies: ROW_OF_THREE });

    const played = play(state, { t: "strike" }, { frontFull: true });

    expect(healths(played)).toStrictEqual([6 - col, 6, 8]);
    expect(played.beat.strike).toMatchObject({ hits: 1, full: false });
  });
});

describe("the kit's parry and guard", () => {
  const mark = attackOf("mark", [{ col: 2, row: 2 }], 1);
  const blast = attackOf("blast", [{ col: 2, row: 2 }], 1);

  it("counters with the kit's parry damage and counts each attack parried", () => {
    const state = stateOf({
      enemies: [
        enemyOf("archer", 6, 1, { timer: 99, announced: [mark] }),
        enemyOf("thrower", 7, 3, { timer: 99, announced: [blast] }),
      ],
    });

    const played = play(state, { t: "parry" }, { parryDamage: 6 });

    expect(healths(played)).toStrictEqual([0, 2]);
    expect(played.beat.parried).toBe(2);
    expect(played.beat.player.health).toBe(10);
  });

  it("counts no parry on a beat nothing lands", () => {
    expect(play(stateOf(), { t: "parry" }).beat.parried).toBe(0);
  });

  it.each([
    ["takes 1 less from a blast of 3", blast, 1, 2],
    ["takes nothing from a mark of 1", mark, 1, 0],
    ["never heals from a guard above the damage", mark, 5, 0],
    ["takes the whole blast without a guard", blast, 0, 3],
  ])("%s", (_label, announced, guard, taken) => {
    const state = stateOf({
      player: { charge: 2 },
      enemies: [enemyOf("archer", 6, 1, { timer: 99, announced: [announced] })],
    });

    const played = play(state, { t: "wait" }, { guard });

    expect(played.beat.player).toStrictEqual({
      col: 2,
      row: 2,
      health: 10 - taken,
      charge: 0,
    });
    expect(played.events).toContainEqual({
      t: "hit",
      target: "player",
      enemy: 0,
      damage: taken,
    });
  });
});
