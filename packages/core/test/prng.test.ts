import { describe, expect, it } from "vitest";

import { createPrng } from "../src/index.js";
// Not exported from the package entry yet: the game's rules reach it inside core.
import { resumePrng } from "../src/prng.js";

// The expected sequences come from an independent BigInt implementation of
// splitmix32 and xoshiro128**, itself checked against the reference outputs of
// xoshiro128** for the state (1, 2, 3, 4): 11520, 0, 5927040, 70819200, …
const SEED_0 = [
  1789933344, 44971166, 2521387044, 3848737593, 1138324114, 749234105, 1899511038,
  1995189375, 3629653958, 19166872, 1711213692, 48427069,
];
const SEED_1 = [
  393288148, 2174103013, 3814759091, 2092745082, 1865176206, 2179171167, 3207394750,
  2858353069,
];
const SEED_MAX = [
  4104197751, 1825856343, 1152209388, 2427537429, 3685145430, 609215610, 4161674276,
  1502890106,
];

function draw(count: number, next: () => number): number[] {
  return Array.from({ length: count }, next);
}

describe("createPrng", () => {
  it.each([
    ["0", 0, SEED_0],
    ["1", 1, SEED_1],
    ["0xFFFFFFFF", 0xffffffff, SEED_MAX],
  ])("gives the xoshiro128** sequence of seed %s", (_label, seed, expected) => {
    const prng = createPrng(seed);

    expect(draw(expected.length, () => prng.nextU32())).toEqual(expected);
  });

  it.each([
    ["a seed above 2^32 wraps", 2 ** 32 + 1, SEED_1],
    ["a negative seed is its unsigned twin", -1, SEED_MAX],
    ["a fractional seed is truncated", 1.9, SEED_1],
    ["NaN is seed 0", Number.NaN, SEED_0],
    ["MAX_SAFE_INTEGER keeps its low 32 bits", Number.MAX_SAFE_INTEGER, SEED_MAX],
  ])("reads the seed as a 32-bit integer: %s", (_label, seed, expected) => {
    const prng = createPrng(seed);

    expect(draw(expected.length, () => prng.nextU32())).toEqual(expected);
  });

  it("keeps each generator's sequence its own", () => {
    const first = createPrng(0);
    const second = createPrng(0);

    const interleaved = [0, 1, 2, 3].flatMap(() => [first.nextU32(), second.nextU32()]);

    expect(interleaved).toEqual(SEED_0.slice(0, 4).flatMap((value) => [value, value]));
  });
});

describe("nextU32", () => {
  it("returns unsigned 32-bit integers", () => {
    const prng = createPrng(20261105);

    for (const value of draw(1000, () => prng.nextU32())) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(2 ** 32);
    }
  });
});

describe("nextInt", () => {
  it.each([1, 2, 3, 5, 25, 1000, 2 ** 31, 2 ** 31 + 1, 2 ** 32 - 1, 2 ** 32])(
    "returns integers in [0, %d)",
    (maxExclusive) => {
      const prng = createPrng(maxExclusive);

      for (const value of draw(300, () => prng.nextInt(maxExclusive))) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(maxExclusive);
      }
    },
  );

  it("rejects a draw at or above the bound and draws again", () => {
    const prng = createPrng(0);

    // Under the bound 3 a draw keeps its low two bits. Those bits of SEED_0 are
    // 0 2 0 1 2 1 2 3 2 0 0: the eighth draw is 3 and is skipped, never folded
    // back into range.
    expect(draw(10, () => prng.nextInt(3))).toEqual([0, 2, 0, 1, 2, 1, 2, 2, 0, 0]);
  });

  it("rejects under the smallest mask that covers the bound", () => {
    const prng = createPrng(1);

    // The low five bits of the SEED_1 sequence are 20 5 19 26 14 31 30 13 19 10
    // 25 24 0 16 11: every value from 25 up is skipped.
    expect(draw(11, () => prng.nextInt(25))).toEqual([
      20, 5, 19, 14, 13, 19, 10, 24, 0, 16, 11,
    ]);
  });

  it("consumes one draw for the bound 1", () => {
    const prng = createPrng(0);

    expect(draw(3, () => prng.nextInt(1))).toEqual([0, 0, 0]);
    expect(prng.nextU32()).toBe(SEED_0[3]);
  });

  it("returns the raw sequence for the bound 2^32", () => {
    const prng = createPrng(0);

    expect(draw(SEED_0.length, () => prng.nextInt(2 ** 32))).toEqual(SEED_0);
  });

  it("spreads its results evenly over the range", () => {
    const prng = createPrng(7);
    const counts = Array.from({ length: 25 }, () => 0);

    for (const value of draw(25_000, () => prng.nextInt(25))) {
      counts[value] = (counts[value] ?? 0) + 1;
    }

    // 1,000 expected per value; ±150 is more than four standard deviations.
    expect(Math.min(...counts)).toBeGreaterThan(850);
    expect(Math.max(...counts)).toBeLessThan(1150);
  });

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    2 ** 32 + 1,
    Number.MAX_SAFE_INTEGER,
  ])(
    "throws a RangeError for the bound %d without consuming a draw",
    (maxExclusive) => {
      const prng = createPrng(0);

      expect(() => prng.nextInt(maxExclusive)).toThrow(RangeError);
      expect(prng.nextU32()).toBe(SEED_0[0]);
    },
  );
});

// The words come from the same independent BigInt implementation as the
// sequences above: splitmix32's first four values for the seed, then the
// xoshiro128** state after four draws.
const WORDS = [
  ["0", 0, SEED_0, [1684164658, 3653269916, 2939563536, 2141751570]],
  ["1", 1, SEED_1, [1580013426, 350525680, 3524174333, 3011703609]],
  [
    "0xFFFFFFFF",
    0xffffffff,
    SEED_MAX,
    [3950124170, 4293442868, 1302505678, 2762329221],
  ],
] as const;
const WORDS_AFTER_4 = [
  ["0", 0, [1315614963, 1733097625, 3382595350, 4014626318]],
  ["1", 1, [3625405972, 2780867747, 1914069795, 193454890]],
  ["0xFFFFFFFF", 0xffffffff, [2631324031, 1978114308, 2655544549, 1723048295]],
] as const;

describe("state", () => {
  it.each(WORDS)(
    "is the four splitmix32 words of seed %s",
    (_label, seed, _sequence, words) => {
      expect(createPrng(seed).state()).toStrictEqual(words);
    },
  );

  it.each(WORDS_AFTER_4)("follows the draws of seed %s", (_label, seed, words) => {
    const prng = createPrng(seed);
    draw(4, () => prng.nextU32());

    expect(prng.state()).toStrictEqual(words);
  });

  it("consumes no draw and is a copy of its own", () => {
    const prng = createPrng(0);

    const first = prng.state();
    const second = prng.state();

    expect(second).toStrictEqual(first);
    expect(second).not.toBe(first);
    expect(prng.nextU32()).toBe(SEED_0[0]);
    expect(first).toStrictEqual(WORDS[0][3]);
  });

  it("survives a round trip through JSON", () => {
    const state = createPrng(0xffffffff).state();

    expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
  });
});

describe("resumePrng", () => {
  // The reference outputs of xoshiro128** for the state (1, 2, 3, 4).
  it("draws the reference sequence of the state 1, 2, 3, 4", () => {
    const prng = resumePrng([1, 2, 3, 4]);

    expect(draw(4, () => prng.nextU32())).toEqual([11520, 0, 5927040, 70819200]);
    expect(prng.state()).toStrictEqual([27274249, 25704967, 31982592, 12605441]);
  });

  it.each(WORDS)(
    "continues the sequence of seed %s from its words",
    (_label, _seed, sequence, words) => {
      const prng = resumePrng(words);

      expect(draw(sequence.length, () => prng.nextU32())).toEqual(sequence);
    },
  );

  it.each([0, 1, 5, 11])(
    "continues seed 0 where a generator stood after %d draws",
    (drawn) => {
      const first = createPrng(0);
      draw(drawn, () => first.nextU32());

      const resumed = resumePrng(first.state());

      expect(draw(SEED_0.length - drawn, () => resumed.nextU32())).toEqual(
        SEED_0.slice(drawn),
      );
    },
  );

  it("leaves the words it was given untouched", () => {
    const words = [1, 2, 3, 4] as const;
    const prng = resumePrng(words);

    prng.nextU32();

    expect(words).toStrictEqual([1, 2, 3, 4]);
  });

  it("draws bounded integers like the generator it resumes", () => {
    const prng = resumePrng(WORDS[1][3]);

    expect(draw(11, () => prng.nextInt(25))).toEqual([
      20, 5, 19, 14, 13, 19, 10, 24, 0, 16, 11,
    ]);
  });

  it.each([
    ["all zero, which xoshiro128** never leaves", [0, 0, 0, 0]],
    ["three words", [1, 2, 3]],
    ["five words", [1, 2, 3, 4, 5]],
    ["a negative word", [1, -2, 3, 4]],
    ["a fractional word", [1, 2.5, 3, 4]],
    ["a word of 2^32", [1, 2, 3, 2 ** 32]],
    ["NaN", [1, 2, Number.NaN, 4]],
    ["a word that is not a number", [1, 2, "3", 4]],
    ["no list at all", "1234"],
  ])("throws a RangeError for %s", (_label, words) => {
    // A state arrives as JSON, so its stream is checked as a value of unknown shape.
    expect(() => resumePrng(words as never)).toThrow(RangeError);
  });
});
