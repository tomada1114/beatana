import { describe, expect, it } from "vitest";

import { dailySeed } from "../../src/index.js";
import {
  BEATANA_CONFIG,
  createGame,
  replay,
  type Move,
  type RunConfig,
} from "../../src/run/index.js";

// Every expected value here is a literal, produced once and frozen. A value
// that changes means recorded runs no longer replay to the same result: after
// the first release, that is a RULES_VERSION bump in the same change, never an
// edited literal. The salt is the literal "golden", never the game's slug, and
// the config is spelled out so a changed BEATANA_CONFIG default fails here too.
const CONFIG: RunConfig = {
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
  run: {
    sizes: [2, 2, 3, 3],
    regulars: ["spearman", "archer", "thrower", "charger"],
    rerolls: 2,
    options: 3,
  },
  gauge: { size: 10, column: [0, 1, 2], fullCharge: 3, parry: 5 },
  score: { health: 10 },
  build: { subSlots: 3, artSlots: 3, maxLevel: 3, weaponLevelDamage: 1, pickHealth: 1 },
  weapons: {
    blade: { strikeDamage: [1, 2, 3], chargeDamage: 2, reach: 1, parryDamage: 4 },
    spear: { strikeDamage: [2, 2, 2], chargeDamage: 3, reach: 2, parryDamage: 4 },
    shortblade: { strikeDamage: [1, 2, 3], chargeDamage: 2, reach: 1, parryDamage: 6 },
  },
  subs: {
    floor: 2,
    stars: { interval: 3, damage: 1 },
    firepot: { interval: 5, damage: 2, levelDamage: 1 },
    chain: { interval: 4, levelSooner: 1, delay: 1 },
    double: { rows: [1, 2, 2], halved: [1, 1, 0] },
  },
  arts: {
    lunge: { front: 1 },
    breath: { charge: 1 },
    eye: { counter: 2 },
    afterguard: { guard: 1 },
    hands: { sooner: [0, 1, 2] },
    fervor: { spirit: 1 },
  },
};

// One letter a move, so a whole run is one line: B, S, K take the blade, the
// spear or the short blade; u, d, f, b step; s strikes, c charges, p parries,
// w waits; 0, 1, 2 take that option, r rerolls; n continues.
const MOVES: Readonly<Record<string, Move>> = {
  B: { t: "weapon", id: "blade" },
  S: { t: "weapon", id: "spear" },
  K: { t: "weapon", id: "shortblade" },
  u: { t: "move", dir: "up" },
  d: { t: "move", dir: "down" },
  f: { t: "move", dir: "forward" },
  b: { t: "move", dir: "back" },
  s: { t: "strike" },
  c: { t: "charge" },
  p: { t: "parry" },
  w: { t: "wait" },
  0: { t: "take", slot: 0 },
  1: { t: "take", slot: 1 },
  2: { t: "take", slot: 2 },
  r: { t: "reroll" },
  n: { t: "continue" },
};

function movesOf(letters: string): Move[] {
  return Array.from({ length: letters.length }, (_unused, index) =>
    letters.charAt(index),
  ).flatMap((letter) => {
    const move = MOVES[letter];
    return move === undefined ? [] : [move];
  });
}

function replayed(seed: number, letters: string): ReturnType<typeof replay> {
  const moves = movesOf(letters);

  expect(moves).toHaveLength(letters.length);
  return replay({ v: 1, seed, config: CONFIG, moves });
}

const DAILY_SEED = 1507154587;
const DAILY_LINEUPS = [
  [
    { kind: "archer", col: 6, row: 2 },
    { kind: "thrower", col: 6, row: 1 },
  ],
  [
    { kind: "thrower", col: 5, row: 3 },
    { kind: "spearman", col: 6, row: 3 },
  ],
  [
    { kind: "spearman", col: 6, row: 3 },
    { kind: "thrower", col: 6, row: 2 },
    { kind: "spearman", col: 7, row: 1 },
  ],
  [
    { kind: "charger", col: 7, row: 1 },
    { kind: "archer", col: 5, row: 3 },
    { kind: "charger", col: 6, row: 3 },
  ],
  [{ kind: "boss", col: 6, row: 1 }],
];

describe("golden values of a run", () => {
  it("plays under the config spelled out here", () => {
    expect(BEATANA_CONFIG).toStrictEqual(CONFIG);
  });

  it("creates the run of seed 0", () => {
    expect(createGame(0, CONFIG)).toStrictEqual({
      phase: "weapon",
      config: CONFIG,
      seed: 0,
      streams: {
        lineup: [3967233569, 2756160565, 2403212528, 2484622127],
        offers: [2585541834, 2485441514, 3621021668, 302085492],
        enemy: [2398715076, 731976439, 3454954515, 3467170711],
      },
      battle: 0,
      lineups: [
        [
          { kind: "thrower", col: 5, row: 3 },
          { kind: "spearman", col: 7, row: 3 },
        ],
        [
          { kind: "spearman", col: 5, row: 3 },
          { kind: "charger", col: 7, row: 1 },
        ],
        [
          { kind: "archer", col: 5, row: 3 },
          { kind: "thrower", col: 5, row: 2 },
          { kind: "archer", col: 6, row: 1 },
        ],
        [
          { kind: "thrower", col: 7, row: 2 },
          { kind: "archer", col: 5, row: 2 },
          { kind: "archer", col: 5, row: 1 },
        ],
        [{ kind: "boss", col: 7, row: 2 }],
      ],
      player: { col: 2, row: 2, health: 10, charge: 0 },
      enemies: [],
      build: { main: [], subs: [], arts: [] },
      gauge: 0,
      spirit: 0,
      rerolls: 2,
      picks: 0,
      options: [],
      guard: 0,
      lastBeat: [],
    });
  });

  it("creates the run of seed 1", () => {
    const state = createGame(1, CONFIG);

    expect(state.streams).toStrictEqual({
      lineup: [731732344, 912665437, 4129505888, 1294641542],
      offers: [1707931002, 3683015847, 2887993173, 1325209191],
      enemy: [3386122017, 994792935, 3714144833, 358582768],
    });
    expect(state.lineups).toStrictEqual([
      [
        { kind: "thrower", col: 5, row: 2 },
        { kind: "charger", col: 6, row: 3 },
      ],
      [
        { kind: "archer", col: 5, row: 3 },
        { kind: "charger", col: 6, row: 3 },
      ],
      [
        { kind: "spearman", col: 5, row: 2 },
        { kind: "archer", col: 6, row: 3 },
        { kind: "spearman", col: 7, row: 3 },
      ],
      [
        { kind: "archer", col: 6, row: 1 },
        { kind: "charger", col: 7, row: 2 },
        { kind: "archer", col: 6, row: 3 },
      ],
      [{ kind: "boss", col: 7, row: 2 }],
    ]);
  });

  it("draws the line-ups of the daily seed of 2026-11-05", () => {
    expect(dailySeed("2026-11-05", "golden")).toBe(DAILY_SEED);
    expect(createGame(DAILY_SEED, CONFIG).lineups).toStrictEqual(DAILY_LINEUPS);
  });

  it("replays an opening on seed 0, a blast taken on its eighth move", () => {
    const { state, score } = replayed(0, "Sfccspus");

    expect(score).toBe(0);
    expect(state).toMatchObject({
      phase: "battle",
      battle: 1,
      streams: {
        lineup: [3967233569, 2756160565, 2403212528, 2484622127],
        offers: [2585541834, 2485441514, 3621021668, 302085492],
      },
      player: { col: 3, row: 1, health: 7, charge: 0 },
      enemies: [
        {
          kind: "thrower",
          health: 8,
          attack: "blast",
          col: 5,
          row: 3,
          timer: 1,
          announced: [],
        },
        {
          kind: "spearman",
          health: 6,
          attack: "thrust",
          col: 7,
          row: 2,
          timer: 2,
          announced: [],
        },
      ],
      build: { main: [{ id: "spear", level: 1 }], subs: [], arts: [] },
      gauge: 0,
      spirit: 0,
      lastBeat: [
        {
          t: "land",
          enemy: 0,
          attack: "blast",
          cells: [
            { col: 3, row: 2 },
            { col: 3, row: 1 },
            { col: 3, row: 3 },
            { col: 2, row: 2 },
            { col: 4, row: 2 },
          ],
        },
        { t: "hit", target: "player", enemy: 0, damage: 3 },
        { t: "step", enemy: 1, col: 7, row: 2 },
      ],
    });
  });

  it("replays a won run of the daily seed: 96 spirit and 10 health", () => {
    const { state, score } = replayed(
      DAILY_SEED,
      "Bfccsucp1sndfcssss1nfsssucsdds0pnufp2sp0ddsp1snufs0cpp1ss2s",
    );

    expect(score).toBe(196);
    expect(state).toStrictEqual({
      phase: "over",
      config: BEATANA_CONFIG,
      seed: DAILY_SEED,
      streams: {
        lineup: [2774099512, 391157726, 666039096, 1981030862],
        offers: [1649758976, 1243706667, 4283456118, 1178991080],
        enemy: [100419188, 4050964582, 1293910039, 1981330649],
      },
      battle: 5,
      lineups: DAILY_LINEUPS,
      player: { col: 3, row: 1, health: 10, charge: 0 },
      enemies: [
        {
          kind: "boss",
          health: 0,
          attack: "blast",
          col: 6,
          row: 1,
          timer: 1,
          announced: [],
        },
      ],
      build: {
        main: [{ id: "blade", level: 2 }],
        subs: [
          { id: "firepot", level: 2, timer: 2 },
          { id: "chain", level: 1, timer: 4 },
        ],
        arts: [
          { id: "breath", level: 2 },
          { id: "fervor", level: 2 },
          { id: "eye", level: 1 },
        ],
      },
      gauge: 6,
      spirit: 96,
      rerolls: 2,
      picks: 0,
      options: [],
      guard: 0,
      lastBeat: [
        { t: "hit", target: "enemy", enemy: 0, damage: 4 },
        { t: "spirit", amount: 4 },
      ],
    });
  });

  it("replays a scrappy win of the daily seed: 80 spirit and 2 health", () => {
    const { state, score } = replayed(
      DAILY_SEED,
      "Bpbfswfcpwwcbcfbcpfwsduubdfsr0sncbwfsdpfswpr1ssnfs2bfpswwsspuwccdcs1npcppfsucpdsucws1ddcpcp2nbduupp0cffdppcwuwdbsp2",
    );

    expect(score).toBe(100);
    expect(state).toMatchObject({
      phase: "over",
      streams: {
        lineup: [2774099512, 391157726, 666039096, 1981030862],
        offers: [1848762307, 3609492573, 3757006710, 610670691],
        enemy: [3872169341, 3498122678, 535497811, 1406905280],
      },
      battle: 5,
      player: { col: 2, row: 2, health: 2, charge: 0 },
      enemies: [
        {
          kind: "boss",
          health: 0,
          attack: "blast",
          col: 6,
          row: 1,
          timer: 3,
          announced: [],
        },
      ],
      build: {
        main: [{ id: "blade", level: 2 }],
        subs: [{ id: "stars", level: 1, timer: 1 }],
        arts: [
          { id: "afterguard", level: 3 },
          { id: "lunge", level: 1 },
          { id: "eye", level: 2 },
        ],
      },
      gauge: 0,
      spirit: 80,
      rerolls: 0,
      picks: 0,
      options: [],
      guard: 2,
      lastBeat: [
        {
          t: "land",
          enemy: 0,
          attack: "thrust",
          cells: [
            { col: 5, row: 1 },
            { col: 4, row: 1 },
            { col: 3, row: 1 },
            { col: 2, row: 1 },
            { col: 1, row: 1 },
          ],
        },
        { t: "land", enemy: 0, attack: "mark", cells: [{ col: 2, row: 2 }] },
        { t: "parry", enemy: 0 },
        { t: "hit", target: "enemy", enemy: 0, damage: 8 },
        { t: "spirit", amount: 5 },
      ],
    });
  });
});
