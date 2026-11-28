import { describe, expect, it } from "vitest";

import { createFirstDelivery } from "../../src/view/key-delivery.js";

describe("createFirstDelivery", () => {
  it("accepts an event the first time and refuses the same event again", () => {
    const first = createFirstDelivery();
    const down = { key: "ArrowDown" };
    expect(first(down)).toBe(true);
    expect(first(down)).toBe(false);
    expect(first(down)).toBe(false);
  });

  it("accepts each distinct event once, even with equal fields, in a replayed queue", () => {
    const first = createFirstDelivery();
    const downPress = { key: "ArrowDown", type: "keydown", timeStamp: 10 };
    const downAgain = { key: "ArrowDown", type: "keydown", timeStamp: 10 };
    const enter = { key: "Enter", type: "keydown", timeStamp: 11 };
    // Phaser walks the whole frame's queue on every new event.
    const delivered = [
      downPress,
      downPress,
      downAgain,
      downPress,
      downAgain,
      enter,
    ].filter(first);
    expect(delivered).toEqual([downPress, downAgain, enter]);
    expect(delivered[1]).toBe(downAgain);
  });

  it("keeps each check separate, so two listeners each see an event once", () => {
    const a = createFirstDelivery();
    const b = createFirstDelivery();
    const enter = { key: "Enter" };
    expect(a(enter)).toBe(true);
    expect(b(enter)).toBe(true);
    expect(a(enter)).toBe(false);
    expect(b(enter)).toBe(false);
  });
});
