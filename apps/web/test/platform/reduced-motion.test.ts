import { describe, expect, it, vi } from "vitest";

import {
  REDUCED_MOTION_QUERY,
  prefersReducedMotion,
} from "../../src/platform/reduced-motion.js";

describe("prefersReducedMotion", () => {
  it.each([true, false])("reads the media query's answer (%s)", (matches) => {
    const matchMedia = vi.fn(() => ({ matches }));
    vi.stubGlobal("matchMedia", matchMedia);

    expect(prefersReducedMotion()).toBe(matches);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
  });

  it("asks again on every call, so a changed setting applies at once", () => {
    let matches = false;
    vi.stubGlobal("matchMedia", () => ({ matches }));

    expect(prefersReducedMotion()).toBe(false);
    matches = true;
    expect(prefersReducedMotion()).toBe(true);
  });

  it.each([
    ["no matchMedia", undefined],
    ["a matchMedia that is not a function", "reduce"],
    ["a matchMedia that answers nothing", () => undefined],
    ["a matchMedia without a boolean answer", () => ({ matches: "yes" })],
  ])("answers false with %s", (_name, matchMedia) => {
    vi.stubGlobal("matchMedia", matchMedia);

    expect(prefersReducedMotion()).toBe(false);
  });

  it("names the reduce query", () => {
    expect(REDUCED_MOTION_QUERY).toBe("(prefers-reduced-motion: reduce)");
  });
});
