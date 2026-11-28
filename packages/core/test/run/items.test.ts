import { describe, expect, it } from "vitest";

import { applyMove, type Build, type State } from "../../src/run/index.js";
import { attackOf } from "../battle/helpers.js";

import { CHARGE, PARRY, STRIKE, WAIT, play, quiet, runOf } from "./helpers.js";

// Three enemies in the player's row with health to spare, nearest first.
const ROW = [quiet("boss", 5, 2), quiet("boss", 6, 2), quiet("boss", 7, 2)];

function lost(state: State): number[] {
  return state.enemies.map((enemy) => 30 - enemy.health);
}

function struck(build: Partial<Build>, col: number, charge = 0): State {
  return applyMove(runOf({ build, player: { col, charge }, enemies: ROW }), STRIKE);
}

function weapon(
  id: "blade" | "spear" | "shortblade" | "drawcut",
  level = 1,
): Partial<Build> {
  return { main: [{ id, level }] };
}

const HERE = [{ col: 2, row: 2 }];
const MARK = attackOf("mark", HERE, 1);
const BLAST = attackOf("blast", HERE, 1);

function parried(build: Partial<Build>): State {
  return applyMove(
    runOf({ build, enemies: [quiet("boss", 6, 1, { announced: [MARK] })] }),
    PARRY,
  );
}

describe("the main weapon", () => {
  it.each([
    ["blade", 1, 1],
    ["blade", 2, 2],
    ["blade", 3, 3],
    ["shortblade", 1, 1],
    ["shortblade", 2, 2],
    ["shortblade", 3, 3],
    ["spear", 1, 2],
    ["spear", 2, 2],
    ["spear", 3, 2],
  ] as const)("%s from column %d deals %d", (id, col, damage) => {
    const next = struck(weapon(id), col);

    expect(lost(next).slice(0, 1)).toStrictEqual([damage]);
  });

  it.each([
    ["blade", [2, 0, 0]],
    ["shortblade", [2, 0, 0]],
    ["spear", [2, 2, 0]],
  ] as const)("%s reaches the row as far as %o", (id, damage) => {
    expect(lost(struck(weapon(id), 2))).toStrictEqual(damage);
  });

  it.each([
    ["blade", 1, [4, 0, 0]],
    ["blade", 2, [6, 6, 6]],
    ["shortblade", 2, [6, 6, 6]],
    ["spear", 1, [5, 5, 0]],
    ["spear", 2, [8, 8, 8]],
  ] as const)("%s charged %d beats deals %o", (id, charge, damage) => {
    expect(lost(struck(weapon(id), 2, charge))).toStrictEqual(damage);
  });

  it.each([
    ["blade", 4],
    ["spear", 4],
    ["shortblade", 6],
  ] as const)("%s counters a parried attack for %d", (id, damage) => {
    const next = parried(weapon(id));

    expect(lost(next)).toStrictEqual([damage]);
    expect(next.lastBeat).toContainEqual({
      t: "hit",
      target: "enemy",
      enemy: 0,
      damage,
    });
  });

  it.each([
    ["blade", 2, 1, 2],
    ["blade", 2, 3, 4],
    ["blade", 3, 1, 3],
    ["blade", 3, 2, 4],
    ["spear", 2, 1, 3],
    ["spear", 3, 3, 4],
    ["shortblade", 3, 3, 5],
  ] as const)("%s at level %d from column %d deals %d", (id, level, col, damage) => {
    expect(lost(struck(weapon(id, level), col)).slice(0, 1)).toStrictEqual([damage]);
  });

  it("gains nothing but strike damage from its level", () => {
    const charged = struck(weapon("spear", 3), 1, 1);
    const countered = parried(weapon("shortblade", 3));

    // 4 from the level-3 spear and 3 for the charged beat, to 2 enemies.
    expect(lost(charged)).toStrictEqual([7, 7, 0]);
    expect(lost(countered)).toStrictEqual([6]);
  });
});

describe("the draw cut", () => {
  const drawcut = weapon("drawcut", 3);

  it("pierces the row from the front column as a full charge, with none held", () => {
    const next = struck(drawcut, 3);

    // The level-3 blade's 5 from the front column and 2 for each of 2 beats.
    expect(lost(next)).toStrictEqual([9, 9, 9]);
    expect(next.lastBeat.at(-1)).toStrictEqual({ t: "spirit", amount: 5 });
    expect(next.player.charge).toBe(0);
  });

  it.each([
    [1, [3, 0, 0], []],
    [2, [4, 0, 0], [{ t: "spirit", amount: 1 }]],
  ])("is the level-3 blade from column %d", (col, damage, spirit) => {
    const next = struck(drawcut, col);

    expect(lost(next)).toStrictEqual(damage);
    expect(next.lastBeat.filter((event) => event.t === "spirit")).toStrictEqual(spirit);
  });

  it("deals no more from the front column with a charge held", () => {
    expect(lost(struck(drawcut, 3, 2))).toStrictEqual([9, 9, 9]);
    expect(lost(struck(drawcut, 3, 1))).toStrictEqual([9, 9, 9]);
  });

  it("counters like the blade", () => {
    expect(lost(parried(drawcut))).toStrictEqual([4]);
  });

  it("adds the lunge it was fused with and the deep breath", () => {
    const build = {
      ...drawcut,
      arts: [
        { id: "lunge", level: 2 },
        { id: "breath", level: 1 },
      ],
    } as const;

    // 5 + 2 from the lunge, then 2 + 1 for each of the 2 beats it counts as.
    expect(lost(struck(build, 3))).toStrictEqual([13, 13, 13]);
  });
});

describe("the lunge", () => {
  it.each([
    [1, 3, 4],
    [2, 3, 5],
    [3, 3, 6],
    [3, 2, 2],
    [3, 1, 1],
  ])("at level %d from column %d makes a blade strike %d", (level, col, damage) => {
    const next = struck({ arts: [{ id: "lunge", level }] }, col);

    expect(lost(next)).toStrictEqual([damage, 0, 0]);
  });

  it("adds to the spear's front-column strike too", () => {
    const build = { ...weapon("spear"), arts: [{ id: "lunge", level: 2 }] } as const;

    expect(lost(struck(build, 3))).toStrictEqual([4, 4, 0]);
    expect(lost(struck(build, 2))).toStrictEqual([2, 2, 0]);
  });
});

describe("the deep breath", () => {
  it.each([
    [1, 1, 5],
    [1, 2, 8],
    [2, 1, 6],
    [3, 2, 12],
    [3, 0, 2],
  ])("at level %d makes a blade charged %d beats deal %d", (level, charge, damage) => {
    const next = struck({ arts: [{ id: "breath", level }] }, 2, charge);

    expect(lost(next).slice(0, 1)).toStrictEqual([damage]);
  });

  it("adds to the spear's 3 a charged beat", () => {
    const build = { ...weapon("spear"), arts: [{ id: "breath", level: 2 }] } as const;

    expect(lost(struck(build, 1, 1))).toStrictEqual([7, 7, 0]);
  });
});

describe("the keen eye", () => {
  it.each([
    ["blade", 1, 6],
    ["blade", 2, 8],
    ["blade", 3, 10],
    ["shortblade", 1, 8],
    ["shortblade", 3, 12],
  ] as const)("%s with the eye at level %d counters for %d", (id, level, damage) => {
    const next = parried({ ...weapon(id), arts: [{ id: "eye", level }] });

    expect(lost(next)).toStrictEqual([damage]);
  });
});

describe("the fervor", () => {
  it.each([
    [1, 2],
    [2, 3],
    [3, 4],
  ])("at level %d makes a middle-column hit earn %d", (level, amount) => {
    const next = struck({ arts: [{ id: "fervor", level }] }, 2);

    expect(next.spirit).toBe(amount);
    expect(next.gauge).toBe(amount);
    expect(next.lastBeat.at(-1)).toStrictEqual({ t: "spirit", amount });
  });

  it("adds once to a beat, whatever the action earned", () => {
    const fervor = { arts: [{ id: "fervor", level: 3 }] } as const;

    expect(struck(fervor, 3, 2).spirit).toBe(8);
    expect(parried(fervor).spirit).toBe(8);
  });

  it.each([
    ["a back-column hit", STRIKE, { col: 1 }],
    ["a strike that hits no one", STRIKE, { col: 3, row: 3 }],
    ["a wait", WAIT, {}],
    ["a charged beat", CHARGE, {}],
    ["a parry of nothing", PARRY, {}],
  ])("adds nothing to %s, which is no risky action", (_label, move, player) => {
    const state = runOf({ build: { arts: [{ id: "fervor", level: 3 }] }, player });

    const next = applyMove(state, move);

    expect(next.spirit).toBe(0);
    expect(next.lastBeat.filter((event) => event.t === "spirit")).toStrictEqual([]);
  });
});

describe("the afterguard", () => {
  function guarded(level: number, guard = 0): State {
    return runOf({
      guard,
      build: { arts: [{ id: "afterguard", level }] },
      enemies: [quiet("boss", 5, 2)],
    });
  }

  // The health left after each beat when a blast of 3 lands on every one.
  function healthsUnderBlasts(state: State, moves: readonly (typeof WAIT)[]): number[] {
    const healths: number[] = [];
    let current = state;
    for (const move of moves) {
      const enemies = current.enemies.map((enemy) => ({
        ...enemy,
        announced: [BLAST],
      }));
      current = applyMove({ ...current, enemies }, move);
      healths.push(current.player.health);
    }
    return healths;
  }

  it.each([
    [1, [1, 0, 0, 0]],
    [2, [2, 1, 0, 0]],
    [3, [3, 2, 1, 0]],
  ])("at level %d guards the %d beats after a risky action", (level, guards) => {
    const states = play(guarded(level), [STRIKE, WAIT, WAIT, WAIT]);

    expect(states.map((state) => state.guard)).toStrictEqual(guards);
  });

  it.each([
    [1, [7, 5, 2]],
    [2, [7, 5, 3]],
    [3, [7, 5, 3]],
  ])(
    "at level %d takes 1 less while it guards: a blast of 3 every beat",
    (level, healths) => {
      const state = {
        ...guarded(level),
        player: { col: 2, row: 2, health: 10, charge: 0 },
      };

      // The strike's own beat is not guarded; the level decides how many of the
      // next ones are.
      expect(healthsUnderBlasts(state, [STRIKE, WAIT, WAIT]).slice(0, 3)).toStrictEqual(
        healths,
      );
    },
  );

  it("reports the hit at what it took, down to nothing", () => {
    const state = {
      ...guarded(1, 1),
      player: { col: 2, row: 2, health: 10, charge: 2 },
      enemies: [quiet("boss", 5, 1, { announced: [MARK] })],
    };

    const next = applyMove(state, WAIT);

    expect(next.player).toStrictEqual({ col: 2, row: 2, health: 10, charge: 0 });
    expect(next.lastBeat).toContainEqual({
      t: "hit",
      target: "player",
      enemy: 0,
      damage: 0,
    });
    expect(next.guard).toBe(0);
  });

  it.each([
    ["a back-column hit", STRIKE, { col: 1 }],
    ["a strike that hits no one", STRIKE, { row: 1 }],
    ["a wait", WAIT, {}],
    ["a parry of nothing", PARRY, {}],
  ])("is not armed by %s", (_label, move, player) => {
    const state = {
      ...guarded(3),
      player: { col: 2, row: 2, health: 10, charge: 0, ...player },
    };

    expect(applyMove(state, move).guard).toBe(0);
  });

  it("is armed by a parry that negates an attack", () => {
    const state = {
      ...guarded(2),
      enemies: [quiet("boss", 5, 1, { announced: [MARK] })],
    };

    expect(applyMove(state, PARRY).guard).toBe(2);
  });

  it("counts down, and a new risky action arms it afresh", () => {
    const states = play(guarded(3), [STRIKE, WAIT, STRIKE, WAIT]);

    expect(states.map((state) => state.guard)).toStrictEqual([3, 2, 3, 2]);
  });

  it("keeps a longer guard a state already holds", () => {
    expect(applyMove(guarded(1, 3), STRIKE).guard).toBe(2);
    expect(applyMove(guarded(1, 3), WAIT).guard).toBe(2);
  });

  it("stays at 0 without the art", () => {
    const states = play(runOf({ enemies: [quiet("boss", 5, 2)] }), [STRIKE, WAIT]);

    expect(states.map((state) => state.guard)).toStrictEqual([0, 0]);
  });
});
