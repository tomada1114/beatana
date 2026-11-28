import { describe, expect, it } from "vitest";

import credits from "../../src/credits/credits.json";
import {
  CreditsError,
  creditsScroll,
  parseCredits,
  toCreditsView,
  type CreditEntry,
} from "../../src/view/credits-view.js";

const font: CreditEntry = {
  kind: "font",
  name: "DotGothic16",
  author: "The DotGothic16 Project Authors",
  source: "https://github.com/google/fonts/tree/main/ofl/dotgothic16",
  licence: "SIL OFL 1.1",
  read: "2026-11-27",
};
const sprite: CreditEntry = {
  kind: "sprite",
  name: "Pack",
  author: "Someone",
  source: "https://example.com/pack",
  licence: "CC0",
  read: "2026-11-27",
};
const code = { heading: "コード", entries: [{ title: "Beatana, 2026", detail: "" }] };

describe("parseCredits", () => {
  it("reads the shipped credits file, with the font in it", () => {
    expect(parseCredits(credits)).toEqual([font]);
  });

  it("rejects an entry with a missing field or an unknown kind", () => {
    const fieldOf = (raw: unknown): unknown => {
      try {
        parseCredits(raw);
      } catch (error) {
        expect(error).toBeInstanceOf(CreditsError);
        expect((error as CreditsError).code).toBe("ERR_INVALID_CREDITS");
        return (error as CreditsError).field;
      }
      return "no error";
    };
    expect(fieldOf([{ ...font, author: undefined }])).toBe("author");
    expect(fieldOf([{ ...font, author: "" }])).toBe("author");
    expect(fieldOf([{ ...font, kind: "music" }])).toBe("kind");
    expect(fieldOf({})).toBe("entries");
    expect(fieldOf([null])).toBe("entry");
  });
});

describe("toCreditsView", () => {
  it("omits the Sprites heading when only the font needs credit", () => {
    expect(toCreditsView([font])).toEqual([
      {
        heading: "フォント",
        entries: [
          {
            title: "DotGothic16 — The DotGothic16 Project Authors",
            detail:
              "SIL OFL 1.1 · https://github.com/google/fonts/tree/main/ofl/dotgothic16",
          },
        ],
      },
      code,
    ]);
  });

  it("lists sprites first, one entry per asset", () => {
    const view = toCreditsView([font, sprite, sprite]);
    expect(view.map((section) => section.heading)).toEqual([
      "スプライト",
      "フォント",
      "コード",
    ]);
    expect(view[0]?.entries).toEqual([
      { title: "Pack — Someone", detail: "CC0 · https://example.com/pack" },
      { title: "Pack — Someone", detail: "CC0 · https://example.com/pack" },
    ]);
  });

  it("keeps the Code section when nothing needs credit", () => {
    expect(toCreditsView([])).toEqual([code]);
  });
});

describe("creditsScroll", () => {
  it("scrolls within the overflow, clamped at both ends", () => {
    expect(creditsScroll(0, 50, 1000, 600)).toBe(50);
    expect(creditsScroll(380, 50, 1000, 600)).toBe(400);
    expect(creditsScroll(10, -50, 1000, 600)).toBe(0);
  });

  it("does not scroll a list that fits", () => {
    expect(creditsScroll(0, 50, 500, 600)).toBe(0);
  });
});
