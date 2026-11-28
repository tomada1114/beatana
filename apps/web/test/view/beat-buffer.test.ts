import { describe, expect, it } from "vitest";

import { createBeatBuffer } from "../../src/view/beat-buffer.js";

describe("createBeatBuffer", () => {
  it("lets an input through while no beat animates", () => {
    const buffer = createBeatBuffer<string>();

    expect(buffer.offer("strike")).toBe(true);
    expect(buffer.offer("wait")).toBe(true);
    expect(buffer.end()).toBeUndefined();
  });

  it("holds one input during a beat and hands it back when the beat ends", () => {
    const buffer = createBeatBuffer<string>();
    buffer.begin();

    expect(buffer.offer("parry")).toBe(false);
    expect(buffer.end()).toBe("parry");
    expect(buffer.offer("wait")).toBe(true);
  });

  it("plays only the last of three inputs pressed during one beat", () => {
    const buffer = createBeatBuffer<string>();
    buffer.begin();

    expect(["up", "strike", "charge"].map((input) => buffer.offer(input))).toEqual([
      false,
      false,
      false,
    ]);
    expect(buffer.end()).toBe("charge");
    expect(buffer.end()).toBeUndefined();
  });

  it("hands a held input back once", () => {
    const buffer = createBeatBuffer<string>();
    buffer.begin();
    buffer.offer("wait");
    buffer.end();
    buffer.begin();

    expect(buffer.end()).toBeUndefined();
  });

  it("drops the held input when cleared, and keeps holding until the beat ends", () => {
    const buffer = createBeatBuffer<string>();
    buffer.begin();
    buffer.offer("strike");
    buffer.clear();

    expect(buffer.offer("parry")).toBe(false);
    buffer.clear();
    expect(buffer.end()).toBeUndefined();
    expect(buffer.offer("wait")).toBe(true);
  });
});
