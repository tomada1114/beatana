import { createPrng, type Prng } from "../prng.js";

/**
 * Where a random stream stands, kept in `State`: the unsigned 32-bit seed the
 * generator of its next beat is created from.
 */
export type Stream = number;

/** A stream opened for one beat. */
export interface OpenStream {
  /** The generator every draw of the beat is taken from, in rule order. */
  readonly prng: Prng;
  /** Where the stream stands after the beat, whatever the beat draws. */
  readonly next: Stream;
}

/**
 * Opens a stream for one beat.
 *
 * @remarks
 * The order of draws is part of the rules: the next position is the
 * generator's first value, taken before any draw of the beat, so it never
 * depends on how many draws the beat makes.
 */
export function openStream(stream: Stream): OpenStream {
  const prng = createPrng(stream);
  const next = prng.nextU32();
  return { prng, next };
}
