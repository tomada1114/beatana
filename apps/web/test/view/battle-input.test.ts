import { describe, expect, it } from "vitest";

import { battleInput } from "../../src/view/battle-input.js";

describe("battleInput", () => {
  it.each([
    ["ArrowUp", { t: "move", dir: "up" }],
    ["ArrowDown", { t: "move", dir: "down" }],
    ["ArrowRight", { t: "move", dir: "forward" }],
    ["ArrowLeft", { t: "move", dir: "back" }],
    ["KeyZ", { t: "strike" }],
    ["KeyX", { t: "charge" }],
    ["KeyC", { t: "parry" }],
    ["Space", { t: "wait" }],
    ["Escape", { t: "pause" }],
  ])("maps %s", (code, input) => {
    expect(battleInput({ code, repeat: false })).toEqual(input);
  });

  it.each(["Enter", "KeyA", "KeyV", "Digit1", "constructor", "toString", ""])(
    "ignores %s",
    (code) => {
      expect(battleInput({ code, repeat: false })).toBeUndefined();
    },
  );

  it.each(["ArrowUp", "KeyZ", "Space", "Escape"])(
    "does not repeat a held %s",
    (code) => {
      expect(battleInput({ code, repeat: true })).toBeUndefined();
    },
  );
});
