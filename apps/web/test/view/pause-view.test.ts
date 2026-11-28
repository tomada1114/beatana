import { describe, expect, it, vi } from "vitest";

import {
  giveUpOnce,
  openPause,
  pauseActivate,
  pauseKey,
  toPauseView,
  type PausePanel,
} from "../../src/view/pause-view.js";

const key = (code: string, repeat = false) => ({ code, repeat });
const confirming: PausePanel = { confirming: true, focus: 1 };

describe("toPauseView", () => {
  it("opens on Resume, focused, then Give up", () => {
    expect(toPauseView(openPause())).toEqual({
      heading: "",
      buttons: [
        { label: "再開", action: "resume" },
        { label: "あきらめる", action: "giveUp" },
      ],
      focus: 0,
    });
  });

  it("asks before giving up, with Yes and No", () => {
    expect(toPauseView(confirming)).toEqual({
      heading: "この出陣をあきらめますか?",
      buttons: [
        { label: "はい", action: "yes" },
        { label: "いいえ", action: "no" },
      ],
      focus: 1,
    });
  });
});

describe("pauseActivate", () => {
  it("resumes, asks, gives up or goes back to the panel", () => {
    expect(pauseActivate("resume")).toEqual({ t: "resume" });
    expect(pauseActivate("giveUp")).toEqual({ t: "panel", panel: confirming });
    expect(pauseActivate("yes")).toEqual({ t: "giveUp" });
    expect(pauseActivate("no")).toEqual({
      t: "panel",
      panel: { confirming: false, focus: 1 },
    });
  });
});

describe("pauseKey", () => {
  it("moves focus with Up and Down, clamped", () => {
    expect(pauseKey(key("ArrowDown"), openPause())).toEqual({
      t: "panel",
      panel: { confirming: false, focus: 1 },
    });
    expect(pauseKey(key("ArrowUp"), openPause())).toEqual({
      t: "panel",
      panel: { confirming: false, focus: 0 },
    });
    expect(pauseKey(key("ArrowDown"), confirming)).toEqual({
      t: "panel",
      panel: confirming,
    });
  });

  it("activates the focused button with Enter or Space", () => {
    expect(pauseKey(key("Enter"), openPause())).toEqual({ t: "resume" });
    expect(pauseKey(key("Space"), { confirming: false, focus: 1 })).toEqual({
      t: "panel",
      panel: confirming,
    });
    expect(pauseKey(key("Enter"), { confirming: true, focus: 0 })).toEqual({
      t: "giveUp",
    });
  });

  it("resumes on Esc, or steps back from the question", () => {
    expect(pauseKey(key("Escape"), openPause())).toEqual({ t: "resume" });
    expect(pauseKey(key("Escape"), confirming)).toEqual({
      t: "panel",
      panel: { confirming: false, focus: 1 },
    });
  });

  it("ignores an auto-repeat and any other key", () => {
    expect(pauseKey(key("Enter", true), openPause())).toBeUndefined();
    expect(pauseKey(key("KeyZ"), openPause())).toBeUndefined();
  });
});

describe("giveUpOnce", () => {
  it("fires gameplayStop once, however often the player confirms", () => {
    const platform = { gameplayStop: vi.fn() };
    const giveUp = giveUpOnce(platform);

    expect(giveUp()).toBe(true);
    expect(giveUp()).toBe(false);
    expect(platform.gameplayStop).toHaveBeenCalledTimes(1);
  });
});
