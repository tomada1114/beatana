import { describe, expect, it } from "vitest";

import { createPrng, dailySeed } from "../src/index.js";

// Every expected value here is a literal, produced once and frozen. A value
// that changes means recorded runs no longer replay to the same result: after
// the first release, that is a RULES_VERSION bump in the same change, never an
// edited literal. The salt is the literal "golden", never the game's slug. The
// run's own golden values are in run/golden.test.ts.
describe("golden values", () => {
  it("derives the daily seed of 2026-11-05", () => {
    expect(dailySeed("2026-11-05", "golden")).toBe(1507154587);
  });

  it("draws the sequence of the daily seed", () => {
    const prng = createPrng(1507154587);

    expect([
      prng.nextU32(),
      prng.nextU32(),
      prng.nextInt(25),
      prng.nextInt(25),
      prng.nextInt(1000),
    ]).toEqual([3194974475, 3514243218, 20, 22, 527]);
  });
});
