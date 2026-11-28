import { describe, expect, it } from "vitest";

import { bootStep } from "../../src/view/boot-state.js";

describe("bootStep", () => {
  it("opens Title when every file loaded", () => {
    expect(bootStep([])).toEqual({ t: "title" });
  });

  it("shows the retry prompt and names the files that failed", () => {
    expect(bootStep(["DotGothic16"])).toEqual({
      t: "retry",
      warning: "Boot: could not load DotGothic16",
    });
    expect(bootStep(["DotGothic16", "player"])).toEqual({
      t: "retry",
      warning: "Boot: could not load DotGothic16, player",
    });
  });
});
