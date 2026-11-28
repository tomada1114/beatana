import type { PrngState } from "../prng.js";

/**
 * Where a random stream stands, kept in `State`: the four words its generator
 * continues from. A rule that draws resumes the generator from them and
 * returns the words it ends on in the new state.
 */
export type Stream = PrngState;
