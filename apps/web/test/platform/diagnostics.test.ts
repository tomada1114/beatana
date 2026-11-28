import { describe, expect, it, vi } from "vitest";

import { warn } from "../../src/platform/diagnostics.js";

describe("warn", () => {
  it("logs one console.warn line and no console.error", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    warn("Boot: could not load DotGothic16");

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith("Boot: could not load DotGothic16");
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
