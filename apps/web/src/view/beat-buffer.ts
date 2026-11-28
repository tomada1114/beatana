/** The one-input buffer of a beat: `docs/design/ux-guidelines.md` § Input. */
export interface BeatBuffer<Input> {
  /**
   * Offers an input.
   *
   * @returns `true` when no beat animates and the caller plays it now; `false`
   *   when it was held instead, in place of any input held before it.
   */
  offer(input: Input): boolean;
  /** A beat's animation started: inputs are held until `end`. */
  begin(): void;
  /**
   * The beat's animation ended.
   *
   * @returns The held input, for the caller to play now; `undefined` when none.
   */
  end(): Input | undefined;
  /** Drops the held input: a Pick opened, the battle ended, or the pause panel opened. */
  clear(): void;
}

/** Creates an empty buffer with no beat animating. */
export function createBeatBuffer<Input>(): BeatBuffer<Input> {
  let animating = false;
  let held: Input | undefined;
  return {
    offer(input) {
      if (!animating) return true;
      held = input;
      return false;
    },
    begin() {
      animating = true;
    },
    end() {
      const next = held;
      animating = false;
      held = undefined;
      return next;
    },
    clear() {
      held = undefined;
    },
  };
}
