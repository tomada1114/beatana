/**
 * The four 32-bit words a generator stands on, each an integer in `[0, 2^32)`
 * and not all zero: plain JSON, so game state can hold a generator.
 */
export type PrngState = readonly [number, number, number, number];

/** A seeded generator of unsigned 32-bit integers. */
export interface Prng {
  /**
   * Draws the next value of the sequence.
   *
   * @returns An integer in `[0, 2^32)`.
   */
  nextU32(): number;

  /**
   * Draws a uniformly distributed integer below a bound.
   *
   * @remarks
   * Every call consumes at least one value of the sequence, and more when a
   * draw is rejected, so the number of calls is part of the order of draws.
   *
   * @param maxExclusive - An integer in `[1, 2^32]`.
   * @returns An integer in `[0, maxExclusive)`.
   * @throws RangeError when `maxExclusive` is not an integer in `[1, 2^32]`.
   */
  nextInt(maxExclusive: number): number;

  /**
   * Reads where the generator stands, without drawing.
   *
   * @returns A fresh copy of the four words; `resumePrng` continues the
   *   sequence from them.
   */
  state(): PrngState;
}

const UINT32_COUNT = 0x1_0000_0000;

function isState(state: unknown): state is PrngState {
  return (
    Array.isArray(state) &&
    state.length === 4 &&
    state.every((word) => Number.isInteger(word) && word >= 0 && word < UINT32_COUNT) &&
    state.some((word) => word !== 0)
  );
}

/**
 * Continues a generator from the words `Prng.state()` returned: the resumed
 * generator draws exactly what the original would have drawn next.
 *
 * @remarks
 * This is how a rule that draws after `createGame` stays pure: the state holds
 * the words, and the new state holds the words after the draws.
 *
 * @param state - Left untouched; the generator works on a copy.
 * @throws RangeError when `state` is not four integers in `[0, 2^32)`, or is
 *   all zero, the one state xoshiro128** never leaves.
 */
export function resumePrng(state: PrngState): Prng {
  // A state arrives as JSON, so the tuple type proves nothing here.
  if (!isState(state)) {
    throw new RangeError(
      "state must be four integers from 0 to 2^32 - 1 that are not all zero.",
    );
  }
  let [word0, word1, word2, word3] = state;

  const nextU32 = (): number => {
    const scaled = Math.imul(word1, 5);
    const result = Math.imul((scaled << 7) | (scaled >>> 25), 9) >>> 0;
    const shifted = word1 << 9;
    word2 ^= word0;
    word3 ^= word1;
    word1 ^= word2;
    word0 ^= word3;
    word2 ^= shifted;
    word3 = (word3 << 11) | (word3 >>> 21);
    return result;
  };

  const nextInt = (maxExclusive: number): number => {
    if (
      !Number.isInteger(maxExclusive) ||
      maxExclusive < 1 ||
      maxExclusive > UINT32_COUNT
    ) {
      throw new RangeError("maxExclusive must be an integer from 1 to 2^32.");
    }
    // Rejection sampling under the smallest all-ones mask that covers the
    // bound: `nextU32() % maxExclusive` would favour the low results.
    let mask = maxExclusive - 1;
    mask |= mask >>> 1;
    mask |= mask >>> 2;
    mask |= mask >>> 4;
    mask |= mask >>> 8;
    mask |= mask >>> 16;
    let value = (nextU32() & mask) >>> 0;
    while (value >= maxExclusive) {
      value = (nextU32() & mask) >>> 0;
    }
    return value;
  };

  const words = (): PrngState => [word0 >>> 0, word1 >>> 0, word2 >>> 0, word3 >>> 0];

  return { nextU32, nextInt, state: words };
}

/**
 * Creates the repository's only random generator: xoshiro128** on four 32-bit
 * words, filled from the seed by splitmix32.
 *
 * @remarks
 * The same seed gives the same sequence on every JavaScript engine: the
 * generator uses 32-bit integer operations only.
 *
 * @param seed - Read as a 32-bit integer (`seed | 0`), so two seeds that differ
 *   by a multiple of `2^32` give the same sequence.
 */
export function createPrng(seed: number): Prng {
  let counter = seed | 0;
  const splitmix32 = (): number => {
    counter = (counter + 0x9e3779b9) | 0;
    let mixed = counter ^ (counter >>> 16);
    mixed = Math.imul(mixed, 0x21f0aaad);
    mixed ^= mixed >>> 15;
    mixed = Math.imul(mixed, 0x735a2d97);
    return (mixed ^ (mixed >>> 15)) >>> 0;
  };

  // xoshiro128** never leaves the all-zero state. splitmix32 maps its counter
  // one to one, so these four words differ and cannot all be zero.
  return resumePrng([splitmix32(), splitmix32(), splitmix32(), splitmix32()]);
}
