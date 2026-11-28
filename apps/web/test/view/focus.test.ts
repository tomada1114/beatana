import { describe, expect, it } from "vitest";

import { colors, layout } from "../../src/theme/tokens.js";
import { channels, focusRect, isActivation, moveFocus } from "../../src/view/focus.js";

describe("moveFocus", () => {
  it("moves through Again, Practice, Title and clamps at both ends", () => {
    expect(moveFocus(0, 1, 3)).toBe(1);
    expect(moveFocus(2, 1, 3)).toBe(2);
    expect(moveFocus(0, -1, 3)).toBe(0);
    expect(moveFocus(0, 1, 1)).toBe(0);
  });
});

describe("focusRect", () => {
  it("puts a 4 px ring 4 px outside the control", () => {
    expect(layout.focusRing).toBe(4);
    expect(layout.focusOffset).toBe(4);
    // The stroke is centred on the path: 4 px gap plus half the 4 px ring.
    expect(focusRect(100, 200, 112, 112)).toEqual({
      x: 38,
      y: 138,
      width: 124,
      height: 124,
    });
  });
});

describe("channels", () => {
  it("splits bg into its RGB channels", () => {
    expect(channels(colors.bg.hex)).toEqual([0x0c, 0x0c, 0x0e]);
    expect(channels(0xffffff)).toEqual([255, 255, 255]);
    expect(channels(0)).toEqual([0, 0, 0]);
  });
});

describe("isActivation", () => {
  it("accepts a first Enter or Space press", () => {
    expect(isActivation({ key: "Enter", repeat: false })).toBe(true);
    expect(isActivation({ key: " ", repeat: false })).toBe(true);
  });

  it("ignores auto-repeat and other keys", () => {
    expect(isActivation({ key: "Enter", repeat: true })).toBe(false);
    expect(isActivation({ key: " ", repeat: true })).toBe(false);
    expect(isActivation({ key: "ArrowUp", repeat: false })).toBe(false);
  });
});
