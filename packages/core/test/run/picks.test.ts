import { describe, expect, it } from "vitest";

import {
  applyMove,
  canApply,
  createPrng,
  resumePrng,
  type Build,
  type Move,
  type Option,
  type State,
} from "../../src/index.js";
import { streamAt } from "../battle/helpers.js";

import {
  EVERY_MOVE,
  quiet,
  refusalOf,
  refused,
  runOf,
  type RunChange,
} from "./helpers.js";

const HEALTH: Option = { t: "health", amount: 1 };
const SEEDS = Array.from({ length: 300 }, (_unused, seed) => seed);

function pickOf(change: RunChange = {}): State {
  return runOf({ phase: "pick", picks: 1, options: [HEALTH], ...change });
}

function rerolled(state: State, seed: number): State {
  return applyMove(
    {
      ...state,
      phase: "pick",
      picks: 1,
      rerolls: 1,
      options: [HEALTH],
      streams: { ...state.streams, offers: streamAt(seed, 0) },
    },
    { t: "reroll" },
  );
}

function sorted(options: readonly Option[]): string[] {
  return options.map((option) => JSON.stringify(option)).sort();
}

// Everything a build is ever offered, over 300 positions of the offers stream.
function offeredTo(build: Partial<Build>): string[] {
  const state = runOf({ build });
  const seen = new Set<string>();
  for (const seed of SEEDS) {
    for (const option of rerolled(state, seed).options) {
      seen.add(JSON.stringify(option));
    }
  }
  return [...seen].sort();
}

const NEW_SUBS: Option[] = [
  { t: "sub", id: "stars" },
  { t: "sub", id: "firepot" },
  { t: "sub", id: "chain" },
  { t: "sub", id: "double" },
];
const NEW_ARTS: Option[] = [
  { t: "art", id: "lunge" },
  { t: "art", id: "breath" },
  { t: "art", id: "eye" },
  { t: "art", id: "afterguard" },
  { t: "art", id: "hands" },
  { t: "art", id: "fervor" },
];

const MAXED: Build = {
  main: [{ id: "spear", level: 3 }],
  subs: [
    { id: "firepot", level: 3, timer: 2 },
    { id: "chain", level: 3, timer: 1 },
    { id: "double", level: 3, timer: 0 },
  ],
  arts: [
    { id: "breath", level: 3 },
    { id: "eye", level: 3 },
    { id: "fervor", level: 3 },
  ],
};

describe("what a pick offers", () => {
  it("is a level of the weapon, any sub-weapon and any art to a fresh build", () => {
    expect(offeredTo({})).toStrictEqual(
      sorted([{ t: "level", id: "blade", level: 2 }, ...NEW_SUBS, ...NEW_ARTS]),
    );
  });

  it("is a level of each owned item below level 3, and what is not owned", () => {
    const offered = offeredTo({
      main: [{ id: "shortblade", level: 2 }],
      subs: [
        { id: "chain", level: 1, timer: 4 },
        { id: "stars", level: 3, timer: 3 },
      ],
      arts: [
        { id: "eye", level: 2 },
        { id: "lunge", level: 3 },
      ],
    });

    expect(offered).toStrictEqual(
      sorted([
        { t: "level", id: "shortblade", level: 3 },
        { t: "level", id: "chain", level: 2 },
        { t: "level", id: "eye", level: 3 },
        { t: "sub", id: "firepot" },
        { t: "sub", id: "double" },
        { t: "art", id: "breath" },
        { t: "art", id: "afterguard" },
        { t: "art", id: "hands" },
        { t: "art", id: "fervor" },
      ]),
    );
  });

  it("is only level-ups once every sub-weapon and art slot is full", () => {
    const offered = offeredTo({
      main: [{ id: "spear", level: 3 }],
      subs: [
        { id: "firepot", level: 1, timer: 5 },
        { id: "chain", level: 2, timer: 3 },
        { id: "double", level: 3, timer: 0 },
      ],
      arts: [
        { id: "breath", level: 1 },
        { id: "eye", level: 3 },
        { id: "fervor", level: 2 },
      ],
    });

    expect(offered).toStrictEqual(
      sorted([
        { t: "level", id: "firepot", level: 2 },
        { t: "level", id: "chain", level: 3 },
        { t: "level", id: "breath", level: 2 },
        { t: "level", id: "fervor", level: 3 },
      ]),
    );
  });

  it("still offers arts when only the sub-weapon slots are full, and the reverse", () => {
    expect(offeredTo({ ...MAXED, arts: [] })).toStrictEqual(sorted(NEW_ARTS));
    expect(offeredTo({ ...MAXED, subs: [] })).toStrictEqual(sorted(NEW_SUBS));
  });

  it.each(SEEDS.slice(0, 40))(
    "is 3 different options to a fresh build: offers seed %d",
    (seed) => {
      const { options } = rerolled(runOf(), seed);

      expect(options).toHaveLength(3);
      expect(new Set(sorted(options)).size).toBe(3);
    },
  );

  it("is 2 options when only 2 are left", () => {
    const build = {
      ...MAXED,
      arts: [
        { id: "breath", level: 2 },
        { id: "eye", level: 3 },
        { id: "fervor", level: 2 },
      ],
    } as const;

    for (const seed of SEEDS.slice(0, 20)) {
      expect(sorted(rerolled(runOf({ build }), seed).options)).toStrictEqual(
        sorted([
          { t: "level", id: "breath", level: 3 },
          { t: "level", id: "fervor", level: 3 },
        ]),
      );
    }
  });

  it("is 1 health alone when every slot is full at level 3 with no fusion left", () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const next = rerolled(runOf({ build: MAXED }), seed);

      expect(next.options).toStrictEqual([{ t: "health", amount: 1 }]);
      expect(next.streams.offers).toStrictEqual(streamAt(seed, 1));
    }
  });

  it("does not depend on the order the build was taken in", () => {
    const first = runOf({
      build: {
        subs: [
          { id: "chain", level: 1, timer: 4 },
          { id: "stars", level: 2, timer: 3 },
        ],
        arts: [
          { id: "fervor", level: 1 },
          { id: "lunge", level: 1 },
        ],
      },
    });
    const second = runOf({
      build: {
        subs: [
          { id: "stars", level: 2, timer: 1 },
          { id: "chain", level: 1, timer: 2 },
        ],
        arts: [
          { id: "lunge", level: 1 },
          { id: "fervor", level: 1 },
        ],
      },
    });

    for (const seed of SEEDS.slice(0, 40)) {
      expect(rerolled(second, seed).options).toStrictEqual(
        rerolled(first, seed).options,
      );
    }
  });

  // The draw, spelled out: one value of the offers stream seeds the opening's
  // own generator, which takes the options one by one out of the pool in table
  // order: the weapon's level, the sub-weapons, the arts.
  it.each([0, 1, 2, 3])(
    "draws 3 of the 11 without putting any back: seed %d",
    (seed) => {
      const pool = [{ t: "level", id: "blade", level: 2 }, ...NEW_SUBS, ...NEW_ARTS];
      const prng = createPrng(resumePrng(streamAt(seed, 0)).nextU32());
      const drawn = [11, 10, 9].flatMap((left) => pool.splice(prng.nextInt(left), 1));

      expect(rerolled(runOf(), seed).options).toStrictEqual(drawn);
    },
  );
});

describe("a fusion", () => {
  const bladeAndLunge: Partial<Build> = {
    main: [{ id: "blade", level: 3 }],
    arts: [{ id: "lunge", level: 1 }],
  };
  const starsAndHands: Partial<Build> = {
    subs: [{ id: "stars", level: 3, timer: 2 }],
    arts: [{ id: "hands", level: 1 }],
  };

  it("is offered first, at every pick, once the level-3 weapon and its art are owned", () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const draw = rerolled(runOf({ build: bladeAndLunge }), seed).options;
      const storm = rerolled(runOf({ build: starsAndHands }), seed).options;

      expect(draw).toHaveLength(3);
      expect(draw[0]).toStrictEqual({ t: "fuse", id: "drawcut" });
      expect(storm[0]).toStrictEqual({ t: "fuse", id: "starstorm" });
      expect(new Set(sorted(draw)).size).toBe(3);
    }
  });

  it("offers both fusions ahead of one drawn option", () => {
    const build = {
      main: [{ id: "blade", level: 3 }],
      subs: [{ id: "stars", level: 3, timer: 2 }],
      arts: [
        { id: "hands", level: 1 },
        { id: "lunge", level: 2 },
      ],
    } as const;

    for (const seed of SEEDS.slice(0, 40)) {
      const { options } = rerolled(runOf({ build }), seed);

      expect(options.slice(0, 2)).toStrictEqual([
        { t: "fuse", id: "drawcut" },
        { t: "fuse", id: "starstorm" },
      ]);
      expect(options).toHaveLength(3);
      expect(options[2]?.t).not.toBe("fuse");
    }
  });

  it("is the only option left to a build that is otherwise complete", () => {
    const build = {
      main: [{ id: "blade", level: 3 }],
      subs: MAXED.subs,
      arts: [
        { id: "lunge", level: 3 },
        { id: "eye", level: 3 },
        { id: "fervor", level: 3 },
      ],
    } as const;

    expect(offeredTo(build)).toStrictEqual(sorted([{ t: "fuse", id: "drawcut" }]));
  });

  it.each([
    [
      "the blade is at level 2",
      { ...bladeAndLunge, main: [{ id: "blade", level: 2 }] },
    ],
    ["the lunge is not owned", { main: [{ id: "blade", level: 3 }] }],
    [
      "the weapon is the spear",
      { ...bladeAndLunge, main: [{ id: "spear", level: 3 }] },
    ],
    [
      "the stars are at level 2",
      { ...starsAndHands, subs: [{ id: "stars", level: 2, timer: 2 }] },
    ],
    ["the quick hands are not owned", { subs: [{ id: "stars", level: 3, timer: 2 }] }],
    [
      "the blade is already the draw cut",
      { ...bladeAndLunge, main: [{ id: "drawcut", level: 3 }] },
    ],
    [
      "the stars are already the star storm",
      { ...starsAndHands, subs: [{ id: "starstorm", level: 3, timer: 2 }] },
    ],
  ] as const)("is not offered while %s", (_label, build) => {
    expect(offeredTo(build).filter((option) => option.includes("fuse"))).toStrictEqual(
      [],
    );
  });

  it("offers a fused weapon no level, and the stars not again", () => {
    const offered = offeredTo({
      main: [{ id: "drawcut", level: 3 }],
      subs: [
        { id: "starstorm", level: 3, timer: 2 },
        { id: "firepot", level: 3, timer: 2 },
        { id: "chain", level: 3, timer: 2 },
      ],
      arts: [
        { id: "lunge", level: 3 },
        { id: "hands", level: 3 },
        { id: "eye", level: 3 },
      ],
    });
    const free = offeredTo({
      main: [{ id: "drawcut", level: 3 }],
      subs: [{ id: "starstorm", level: 3, timer: 2 }],
      arts: MAXED.arts,
    });

    expect(offered).toStrictEqual(sorted([HEALTH]));
    expect(free).toStrictEqual(
      sorted([
        { t: "sub", id: "firepot" },
        { t: "sub", id: "chain" },
        { t: "sub", id: "double" },
      ]),
    );
  });
});

describe("take", () => {
  const owned: Partial<Build> = {
    main: [{ id: "blade", level: 3 }],
    subs: [
      { id: "firepot", level: 1, timer: 2 },
      { id: "stars", level: 3, timer: 1 },
    ],
    arts: [
      { id: "lunge", level: 2 },
      { id: "hands", level: 1 },
    ],
  };
  const options: Option[] = [
    { t: "sub", id: "chain" },
    { t: "art", id: "fervor" },
    { t: "level", id: "firepot", level: 2 },
  ];
  const pick = pickOf({ build: owned, options, streams: { offers: streamAt(5, 3) } });

  it("adds the sub-weapon at level 1, its first firing a whole interval away", () => {
    const next = applyMove(pick, { t: "take", slot: 0 });

    expect(next).toStrictEqual({
      ...pick,
      phase: "battle",
      picks: 0,
      options: [],
      build: {
        ...owned,
        subs: [...(owned.subs ?? []), { id: "chain", level: 1, timer: 4 }],
      },
    });
  });

  it.each([
    ["stars", 3],
    ["firepot", 5],
    ["chain", 4],
    ["double", 0],
  ] as const)("starts the %s with a timer of %d", (id, timer) => {
    const state = pickOf({ options: [{ t: "sub", id }] });

    const next = applyMove(state, { t: "take", slot: 0 });

    expect(next.build.subs).toStrictEqual([{ id, level: 1, timer }]);
  });

  it("adds the art at level 1", () => {
    const next = applyMove(pick, { t: "take", slot: 1 });

    expect(next.build).toStrictEqual({
      ...owned,
      arts: [...(owned.arts ?? []), { id: "fervor", level: 1 }],
    });
  });

  it.each([
    [
      { t: "level", id: "firepot", level: 2 },
      "subs",
      0,
      { id: "firepot", level: 2, timer: 2 },
    ],
    [{ t: "level", id: "hands", level: 2 }, "arts", 1, { id: "hands", level: 2 }],
    [{ t: "level", id: "lunge", level: 3 }, "arts", 0, { id: "lunge", level: 3 }],
  ] as const)("raises the item of %o in its slot", (option, list, slot, item) => {
    const next = applyMove({ ...pick, options: [option] }, { t: "take", slot: 0 });

    expect(next.build[list][slot]).toStrictEqual(item);
    expect(next.build[list]).toHaveLength(2);
    expect(next.build.main).toStrictEqual(owned.main);
  });

  it("raises the main weapon", () => {
    const state = pickOf({ options: [{ t: "level", id: "blade", level: 2 }] });

    const next = applyMove(state, { t: "take", slot: 0 });

    expect(next.build).toStrictEqual({
      main: [{ id: "blade", level: 2 }],
      subs: [],
      arts: [],
    });
  });

  it("fuses the blade into the draw cut and keeps the lunge", () => {
    const state = { ...pick, options: [{ t: "fuse", id: "drawcut" }] as const };

    const next = applyMove(state, { t: "take", slot: 0 });

    expect(next.build).toStrictEqual({ ...owned, main: [{ id: "drawcut", level: 3 }] });
  });

  it("fuses the stars into the star storm in their slot, timer and quick hands kept", () => {
    const state = { ...pick, options: [{ t: "fuse", id: "starstorm" }] as const };

    const next = applyMove(state, { t: "take", slot: 0 });

    expect(next.build).toStrictEqual({
      ...owned,
      subs: [
        { id: "firepot", level: 1, timer: 2 },
        { id: "starstorm", level: 3, timer: 1 },
      ],
    });
  });

  it.each([
    [3, 4],
    [10, 11],
  ])(
    "gives the health of a pick with nothing to offer: %d becomes %d",
    (health, raised) => {
      const state = pickOf({
        player: { health },
        options: [{ t: "health", amount: 1 }],
      });

      const next = applyMove(state, { t: "take", slot: 0 });

      expect(next.player).toStrictEqual({ col: 2, row: 2, health: raised, charge: 0 });
      expect(next.build).toStrictEqual(state.build);
    },
  );

  it("leaves every stream alone when no pick is queued behind it", () => {
    const next = applyMove(pick, { t: "take", slot: 2 });

    expect(next.streams).toStrictEqual(pick.streams);
  });

  it("opens the next queued pick from the offers stream, one value on", () => {
    const next = applyMove({ ...pick, picks: 3 }, { t: "take", slot: 1 });

    expect(next).toMatchObject({ phase: "pick", picks: 2 });
    expect(next.options).toHaveLength(3);
    expect(next.streams).toStrictEqual({ ...pick.streams, offers: streamAt(5, 4) });
    // The art just taken is offered at its next level, never as new again.
    expect(sorted(next.options)).not.toContain(JSON.stringify(options[1]));
  });

  it("moves the offers stream the same one value whatever the build", () => {
    const rich = { ...pick, picks: 2 };
    const poor = pickOf({ picks: 2, options, streams: { offers: streamAt(5, 3) } });
    const full = pickOf({
      picks: 2,
      build: MAXED,
      options: [HEALTH],
      streams: { offers: streamAt(5, 3) },
    });

    for (const state of [rich, poor, full]) {
      const next = applyMove(state, { t: "take", slot: 0 });

      expect(next.streams.offers).toStrictEqual(streamAt(5, 4));
    }
  });

  // Requirements §3.7 and the ruleset: the same seed, the same pick number and
  // the same build give the same options, whichever order the build came in.
  it.each(SEEDS.slice(0, 30))(
    "offers the same third pick after the same two items in either order: seed %d",
    (seed) => {
      const start = pickOf({ picks: 3, streams: { offers: streamAt(seed, 0) } });
      const stars: Option = { t: "sub", id: "stars" };
      const eye: Option = { t: "art", id: "eye" };
      const take = (state: State, option: Option): State =>
        applyMove({ ...state, options: [option] }, { t: "take", slot: 0 });

      const one = take(take(start, stars), eye);
      const other = take(take(start, eye), stars);

      expect(one.options).toStrictEqual(other.options);
      expect(one.streams.offers).toStrictEqual(streamAt(seed, 2));
      expect(other.streams.offers).toStrictEqual(streamAt(seed, 2));
    },
  );

  it.each([3, -1, 0.5, Number.NaN, "0", null])("refuses the slot %o", (slot) => {
    const move = { t: "take", slot } as unknown as Move;

    expect(refusalOf(pick, move)).toStrictEqual(refused("not-offered"));
  });

  it("takes only slot 0 of a lone option", () => {
    const state = pickOf();

    expect(canApply(state, { t: "take", slot: 0 })).toBe(true);
    expect(refusalOf(state, { t: "take", slot: 1 })).toStrictEqual(
      refused("not-offered"),
    );
  });

  it.each(EVERY_MOVE.filter((move) => move.t !== "take" && move.t !== "reroll"))(
    "phase pick refuses $t",
    (move) => {
      expect(refusalOf(pick, move)).toStrictEqual(refused("wrong-phase"));
      expect(refusalOf(pick, { t: "dance" } as unknown as Move)).toStrictEqual(
        refused("not-a-move"),
      );
    },
  );
});

describe("reroll", () => {
  const pick = pickOf({
    picks: 2,
    rerolls: 2,
    enemies: [quiet("archer", 6, 1)],
    options: [
      { t: "sub", id: "chain" },
      { t: "art", id: "fervor" },
      { t: "level", id: "blade", level: 2 },
    ],
  });

  it("redraws the options from the offers stream for one of the 2 rerolls", () => {
    const next = applyMove(pick, { t: "reroll" });

    expect(next).toStrictEqual({
      ...pick,
      rerolls: 1,
      options: next.options,
      streams: { ...pick.streams, offers: streamAt(8, 1) },
    });
    expect(next.options).toHaveLength(3);
    expect(next.streams.enemy).toStrictEqual(pick.streams.enemy);
  });

  it("can be played again while one is left, and no more", () => {
    const once = applyMove(pick, { t: "reroll" });
    const twice = applyMove(once, { t: "reroll" });

    expect(twice.rerolls).toBe(0);
    expect(twice.streams.offers).toStrictEqual(streamAt(8, 2));
    expect(canApply(once, { t: "reroll" })).toBe(true);
    expect(refusalOf(twice, { t: "reroll" })).toStrictEqual(refused("no-reroll"));
    expect(canApply(twice, { t: "take", slot: 0 })).toBe(true);
  });

  it("is refused with 0 left", () => {
    expect(refusalOf({ ...pick, rerolls: 0 }, { t: "reroll" })).toStrictEqual(
      refused("no-reroll"),
    );
  });

  it("draws other options somewhere in 20 positions of the stream", () => {
    const draws = SEEDS.slice(0, 20).map((seed) =>
      JSON.stringify(rerolled(pick, seed).options),
    );

    expect(new Set(draws).size).toBeGreaterThan(10);
  });
});
