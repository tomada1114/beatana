import { describe, expect, it } from "vitest";

import {
  applyMove,
  type Build,
  type Move,
  type State,
  type SubWeapon,
} from "../../src/run/index.js";
import { attackOf, streamAt } from "../battle/helpers.js";

import { CHARGE, PARRY, STRIKE, WAIT, play, quiet, runOf } from "./helpers.js";

type SubId = SubWeapon["id"];

function sub(id: SubId, level = 1, timer = 1): SubWeapon {
  return { id, level, timer };
}

// One enemy on every cell of columns 5 and 6 and one behind in row 2, each
// with health to spare, so a test reads who was hit off the damage.
const GRID = [
  quiet("boss", 5, 1),
  quiet("boss", 5, 2),
  quiet("boss", 5, 3),
  quiet("boss", 6, 1),
  quiet("boss", 6, 2),
  quiet("boss", 6, 3),
  quiet("boss", 7, 2),
];

function lost(state: State): number[] {
  return state.enemies.map((enemy) => 30 - enemy.health);
}

function fires(state: State): unknown[] {
  return state.lastBeat.filter((event) => event.t === "fire");
}

function timers(state: State): number[] {
  return state.build.subs.map((each) => each.timer);
}

function armed(
  subs: readonly SubWeapon[],
  change: Parameters<typeof runOf>[0] = {},
): State {
  return runOf({ enemies: GRID, ...change, build: { ...change.build, subs } });
}

describe("a sub-weapon's cadence", () => {
  it.each([
    ["stars", 3],
    ["firepot", 5],
    ["chain", 4],
    ["starstorm", 3],
  ] as const)("fires the %s every %d beats, waits included", (id, interval) => {
    const state = armed([sub(id, 1, interval)]);

    const states = play(
      state,
      Array.from({ length: interval * 2 }, () => WAIT),
    );

    expect(states.map((each) => fires(each).length)).toStrictEqual(
      Array.from({ length: interval * 2 }, (_unused, beat) =>
        (beat + 1) % interval === 0 ? 1 : 0,
      ),
    );
    expect(states.map((each) => timers(each))).toStrictEqual(
      Array.from({ length: interval * 2 }, (_unused, beat) => [
        interval - ((beat + 1) % interval),
      ]),
    );
  });

  it.each([STRIKE, CHARGE, PARRY, WAIT, { t: "move", dir: "up" }] as const)(
    "counts a beat spent on $t",
    (move) => {
      const next = applyMove(armed([sub("stars", 1, 2)]), move);

      expect(timers(next)).toStrictEqual([1]);
    },
  );

  it("fires after the player's action and before any enemy advances", () => {
    const mark = attackOf("mark", [{ col: 2, row: 2 }], 1);
    const state = armed([sub("stars")], {
      enemies: [quiet("boss", 5, 2, { announced: [mark] })],
    });

    const next = applyMove(state, STRIKE);

    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 0, damage: 2 },
      { t: "fire", sub: "stars", rows: [2] },
      { t: "hit", target: "enemy", enemy: 0, damage: 1 },
      { t: "land", enemy: 0, attack: "mark", cells: [{ col: 2, row: 2 }] },
      { t: "hit", target: "player", enemy: 0, damage: 1 },
      { t: "spirit", amount: 1 },
    ]);
  });

  it("fires the sub-weapons in the order they were taken", () => {
    const next = applyMove(armed([sub("chain"), sub("stars"), sub("firepot")]), WAIT);

    expect(fires(next).map((event) => (event as { sub: string }).sub)).toStrictEqual([
      "chain",
      "stars",
      "firepot",
    ]);
  });

  it("earns no spirit", () => {
    const next = applyMove(armed([sub("stars"), sub("firepot")]), WAIT);

    expect(next.spirit).toBe(0);
    expect(next.lastBeat.filter((event) => event.t === "spirit")).toStrictEqual([]);
  });

  it("ends the battle when it brings the last enemy to 0", () => {
    const state = armed([sub("stars")], {
      enemies: [quiet("archer", 6, 2, { health: 1 })],
    });

    const next = applyMove(state, WAIT);

    expect(next.phase).toBe("interlude");
    expect(lost(next)).toStrictEqual([30]);
  });

  it("stands still once no enemy stands", () => {
    const state = armed(
      [sub("stars", 1, 1), sub("firepot", 1, 2), sub("chain", 1, 1)],
      {
        player: { col: 3 },
        enemies: [quiet("archer", 6, 2, { health: 1 })],
      },
    );

    const next = applyMove(state, STRIKE);

    expect(next.phase).toBe("interlude");
    expect(timers(next)).toStrictEqual([1, 2, 1]);
    expect(fires(next)).toStrictEqual([]);
    expect(next.streams.enemy).toStrictEqual(state.streams.enemy);
  });

  it("leaves a later sub-weapon due when an earlier one fells the last enemy", () => {
    const state = armed([sub("stars"), sub("firepot"), sub("chain", 1, 3)], {
      enemies: [quiet("archer", 6, 2, { health: 1 })],
    });

    const next = applyMove(state, WAIT);

    expect(timers(next)).toStrictEqual([3, 1, 3]);
    expect(fires(next)).toStrictEqual([{ t: "fire", sub: "stars", rows: [2] }]);
  });
});

describe("the throwing stars", () => {
  it.each([
    [1, 2, [2], [0, 1, 0, 0, 0, 0, 0]],
    [2, 2, [2, 1], [1, 1, 0, 0, 0, 0, 0]],
    [3, 2, [2, 1, 3], [1, 1, 1, 0, 0, 0, 0]],
    [1, 1, [1], [1, 0, 0, 0, 0, 0, 0]],
    [2, 1, [1, 2], [1, 1, 0, 0, 0, 0, 0]],
    [3, 1, [1, 2], [1, 1, 0, 0, 0, 0, 0]],
    [2, 3, [3, 2], [0, 1, 1, 0, 0, 0, 0]],
    [3, 3, [3, 2], [0, 1, 1, 0, 0, 0, 0]],
  ])(
    "at level %d from row %d throw 1 damage along rows %o",
    (level, row, rows, damage) => {
      const next = applyMove(armed([sub("stars", level)], { player: { row } }), WAIT);

      expect(fires(next)).toStrictEqual([{ t: "fire", sub: "stars", rows }]);
      expect(lost(next)).toStrictEqual(damage);
      expect(timers(next)).toStrictEqual([3]);
    },
  );

  it("fly along the row the player has just stepped into", () => {
    const next = applyMove(armed([sub("stars")]), { t: "move", dir: "down" });

    expect(fires(next)).toStrictEqual([{ t: "fire", sub: "stars", rows: [3] }]);
    expect(lost(next)).toStrictEqual([0, 0, 1, 0, 0, 0, 0]);
  });

  it("pass a fallen enemy and hit the one behind, or no one", () => {
    const state = armed([sub("stars", 2)], {
      enemies: [quiet("boss", 5, 2, { health: 0 }), quiet("boss", 7, 2)],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([0, 29]);
    expect(next.lastBeat).toStrictEqual([
      { t: "fire", sub: "stars", rows: [2, 1] },
      { t: "hit", target: "enemy", enemy: 1, damage: 1 },
    ]);
  });
});

describe("the star storm", () => {
  it("hits every enemy in all three rows for 1", () => {
    const next = applyMove(armed([sub("starstorm", 3)], { player: { row: 1 } }), WAIT);

    expect(fires(next)).toStrictEqual([
      { t: "fire", sub: "starstorm", rows: [1, 2, 3] },
    ]);
    expect(lost(next)).toStrictEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(timers(next)).toStrictEqual([3]);
  });

  it("passes the fallen", () => {
    const state = armed([sub("starstorm", 3)], {
      enemies: [quiet("boss", 5, 2, { health: 0 }), quiet("boss", 7, 3)],
    });

    expect(applyMove(state, WAIT).enemies.map((enemy) => enemy.health)).toStrictEqual([
      0, 29,
    ]);
  });
});

// The default enemy stream continues 44971166, 2521387044, 3848737593
// (prng.test.ts, seed 0, after its first value). The target is drawn among the
// standing enemies: out of 7 or 5 the low three bits (6, then 4, then 1), out
// of 3 the low two (2), out of 2 the low bit (0).
describe("the fire pot", () => {
  it("blasts a plus of 2 on an enemy drawn from the enemy stream", () => {
    const state = armed([sub("firepot")]);

    const next = applyMove(state, WAIT);

    // The seventh enemy, at column 7, row 2: the plus reaches column 6, row 2.
    expect(fires(next)).toStrictEqual([
      {
        t: "fire",
        sub: "firepot",
        cells: [
          { col: 7, row: 2 },
          { col: 7, row: 1 },
          { col: 7, row: 3 },
          { col: 6, row: 2 },
        ],
      },
    ]);
    expect(lost(next)).toStrictEqual([0, 0, 0, 0, 2, 0, 2]);
    expect(next.streams.enemy).toStrictEqual(streamAt(0, 2));
    expect(timers(next)).toStrictEqual([5]);
  });

  it("hits every enemy standing on the plus", () => {
    // Out of 5 the draw is 6, rejected, then 4: the fifth enemy, in the middle.
    const state = armed([sub("firepot")], {
      enemies: [
        quiet("boss", 5, 2),
        quiet("boss", 6, 1),
        quiet("boss", 6, 3),
        quiet("boss", 5, 3),
        quiet("boss", 6, 2),
      ],
    });

    const next = applyMove(state, WAIT);

    expect(fires(next)).toStrictEqual([
      {
        t: "fire",
        sub: "firepot",
        cells: [
          { col: 6, row: 2 },
          { col: 6, row: 1 },
          { col: 6, row: 3 },
          { col: 5, row: 2 },
          { col: 7, row: 2 },
        ],
      },
    ]);
    // Column 5, row 3 is off the plus.
    expect(lost(next)).toStrictEqual([2, 2, 2, 0, 2]);
    expect(next.streams.enemy).toStrictEqual(streamAt(0, 3));
  });

  it.each([
    [1, 2],
    [2, 3],
    [3, 4],
  ])("at level %d deals %d", (level, damage) => {
    const state = armed([sub("firepot", level)], { enemies: GRID.slice(0, 2) });

    const next = applyMove(state, WAIT);

    // Out of 2 the draw is the first enemy, whose plus holds the second.
    expect(lost(next)).toStrictEqual([damage, damage]);
  });

  it("draws among the enemies still standing", () => {
    const state = armed([sub("firepot")], {
      enemies: [
        quiet("boss", 5, 1, { health: 0 }),
        quiet("boss", 7, 1),
        quiet("boss", 5, 3, { health: 0 }),
        quiet("boss", 7, 3),
        quiet("boss", 5, 2),
      ],
    });

    const next = applyMove(state, WAIT);

    // Out of 3 standing the draw is the third: column 5, row 2.
    expect(next.enemies.map((enemy) => enemy.health)).toStrictEqual([0, 30, 0, 30, 28]);
  });
});

describe("the weighted chain", () => {
  it("puts the nearest enemy's next choice off by 1 beat", () => {
    const state = armed([sub("chain")], {
      enemies: [quiet("boss", 6, 2, { timer: 5 }), quiet("boss", 5, 2, { timer: 5 })],
    });

    const next = applyMove(state, WAIT);

    expect(fires(next)).toStrictEqual([{ t: "fire", sub: "chain", enemy: 1 }]);
    expect(next.enemies.map((enemy) => enemy.timer)).toStrictEqual([4, 5]);
    expect(timers(next)).toStrictEqual([4]);
  });

  it.each([
    ["the nearer column", [quiet("boss", 7, 2), quiet("boss", 5, 2)], 1],
    [
      "the nearer row at the same column",
      [quiet("boss", 5, 1), quiet("boss", 5, 3)],
      1,
    ],
    ["column and row together", [quiet("boss", 5, 1), quiet("boss", 6, 3)], 1],
    ["the first of two as near", [quiet("boss", 6, 3), quiet("boss", 5, 2)], 0],
    [
      "one still standing",
      [quiet("boss", 5, 3, { health: 0 }), quiet("boss", 7, 1)],
      1,
    ],
  ])("reaches for %s", (_label, enemies, enemy) => {
    const next = applyMove(
      armed([sub("chain")], { player: { row: 3 }, enemies }),
      WAIT,
    );

    expect(fires(next)).toStrictEqual([{ t: "fire", sub: "chain", enemy }]);
  });

  it("leaves what the enemy has announced to land on its beat", () => {
    const mark = attackOf("mark", [{ col: 1, row: 1 }], 2);
    const state = armed([sub("chain")], {
      enemies: [quiet("archer", 6, 2, { timer: 1, announced: [mark] })],
    });

    const next = applyMove(state, WAIT);

    expect(next.enemies[0]).toMatchObject({
      timer: 1,
      announced: [{ ...mark, beats: 1 }],
    });
    expect(next.streams.enemy).toStrictEqual(state.streams.enemy);
  });

  it.each([
    [1, 4],
    [2, 3],
    [3, 2],
  ])("at level %d comes round again %d beats later", (level, interval) => {
    expect(timers(applyMove(armed([sub("chain", level)]), WAIT))).toStrictEqual([
      interval,
    ]);
  });
});

describe("the quick hands", () => {
  function reloaded(id: SubId, level: number, hands: number): number[] {
    const state = armed([sub(id, level)], {
      build: { arts: [{ id: "hands", level: hands }] },
    });
    return timers(applyMove(state, WAIT));
  }

  it.each([
    ["stars", 1, 1, 3],
    ["stars", 1, 2, 2],
    ["stars", 1, 3, 2],
    ["starstorm", 3, 2, 2],
    ["firepot", 1, 1, 5],
    ["firepot", 1, 2, 4],
    ["firepot", 3, 3, 3],
    ["chain", 1, 2, 3],
    ["chain", 1, 3, 2],
    ["chain", 2, 2, 2],
  ] as const)(
    "bring the %s at level %d round sooner at level %d: every %d beats",
    (id, level, hands, interval) => {
      expect(reloaded(id, level, hands)).toStrictEqual([interval]);
    },
  );

  it.each([
    [2, 3],
    [3, 2],
    [3, 3],
  ])(
    "never bring the chain at level %d under 2 beats: hands at level %d",
    (level, hands) => {
      expect(reloaded("chain", level, hands)).toStrictEqual([2]);
    },
  );

  it("set the first timer of a sub-weapon taken with them", () => {
    const state = runOf({
      phase: "pick",
      picks: 1,
      options: [{ t: "sub", id: "firepot" }],
      build: { arts: [{ id: "hands", level: 3 }] },
    });

    const next = applyMove(state, { t: "take", slot: 0 });

    expect(next.build.subs).toStrictEqual([{ id: "firepot", level: 1, timer: 3 }]);
  });

  it("leave a timer that is already counting as it is", () => {
    const state = armed([sub("firepot", 1, 5)], {
      build: { arts: [{ id: "hands", level: 3 }] },
    });

    expect(timers(applyMove(state, WAIT))).toStrictEqual([4]);
  });
});

describe("the shadow double", () => {
  const double = (level: number): SubWeapon => sub("double", level, 0);

  function struck(
    subs: readonly SubWeapon[],
    player: { col?: number; row?: number; charge?: number },
    build: Partial<Build> = {},
    move: Move = STRIKE,
  ): State {
    return applyMove(armed(subs, { player, build }), move);
  }

  it.each([
    [1, 2, [1], [1, 3, 0, 0, 0, 0, 0]],
    [2, 2, [1, 3], [1, 3, 1, 0, 0, 0, 0]],
    [3, 2, [1, 3], [3, 3, 3, 0, 0, 0, 0]],
    [1, 1, [2], [3, 1, 0, 0, 0, 0, 0]],
    [2, 1, [2], [3, 1, 0, 0, 0, 0, 0]],
    [3, 3, [2], [0, 3, 3, 0, 0, 0, 0]],
  ])(
    "at level %d repeats a front-column strike from row %d in rows %o",
    (level, row, rows, damage) => {
      const next = struck([double(level)], { col: 3, row });

      expect(fires(next)).toStrictEqual([{ t: "fire", sub: "double", rows }]);
      expect(lost(next)).toStrictEqual(damage);
      expect(timers(next)).toStrictEqual([0]);
    },
  );

  it.each([
    ["1 stays 1", { col: 1 }, 1, 1],
    ["2 halves to 1", { col: 2 }, 2, 1],
    ["3 halves to 1", { col: 3 }, 3, 1],
    ["5 halves to 2", { col: 3, charge: 1 }, 5, 2],
    ["7 halves to 3", { col: 3, charge: 2 }, 7, 3],
  ])("halves the damage, rounded down, at least 1: %s", (_label, player, own, half) => {
    const next = struck([double(1)], player);

    expect(lost(next).slice(0, 2)).toStrictEqual([half, own]);
  });

  it("repeats the strike's reach: the spear's 2, a full charge's whole row", () => {
    const spear = { main: [{ id: "spear", level: 1 }] } as const;

    expect(lost(struck([double(3)], { row: 1 }, spear))).toStrictEqual([
      2, 2, 0, 2, 2, 0, 0,
    ]);
    expect(lost(struck([double(2)], { col: 1, row: 1, charge: 2 }))).toStrictEqual([
      5, 2, 0, 5, 2, 0, 2,
    ]);
  });

  it("repeats a strike that hit no one in its own row, and earns no spirit by it", () => {
    const state = armed([double(1)], {
      player: { col: 3 },
      enemies: [quiet("boss", 5, 1)],
    });

    const next = applyMove(state, STRIKE);

    expect(next.lastBeat).toStrictEqual([
      { t: "fire", sub: "double", rows: [1] },
      { t: "hit", target: "enemy", enemy: 0, damage: 1 },
    ]);
    expect(next.spirit).toBe(0);
  });

  it.each([WAIT, CHARGE, PARRY, { t: "move", dir: "up" }] as const)(
    "does nothing on a beat spent on $t",
    (move) => {
      const next = struck([double(3)], {}, {}, move);

      expect(fires(next)).toStrictEqual([]);
      expect(lost(next)).toStrictEqual([0, 0, 0, 0, 0, 0, 0]);
    },
  );

  it("follows the strike and comes before a sub-weapon taken after it", () => {
    const next = struck([double(1), sub("stars")], { col: 3 });

    expect(next.lastBeat).toStrictEqual([
      { t: "hit", target: "enemy", enemy: 1, damage: 3 },
      { t: "fire", sub: "double", rows: [1] },
      { t: "hit", target: "enemy", enemy: 0, damage: 1 },
      { t: "fire", sub: "stars", rows: [2] },
      { t: "hit", target: "enemy", enemy: 1, damage: 1 },
      { t: "spirit", amount: 2 },
    ]);
  });
});
