import { describe, expect, it } from "vitest";

import { colors, layout, motion, radius, space, type } from "../src/theme/tokens.js";

describe("tokens", () => {
  it("holds the design lock's colours and the sample's, as numbers and css strings", () => {
    expect(colors).toEqual({
      bg: { hex: 0x0c0c0e, css: "#0C0C0E" },
      surface: { hex: 0x161619, css: "#161619" },
      surfaceRaised: { hex: 0x1f1f23, css: "#1F1F23" },
      control: { hex: 0x26262b, css: "#26262B" },
      controlBorder: { hex: 0x6e6e77, css: "#6E6E77" },
      text: { hex: 0xf2f1ef, css: "#F2F1EF" },
      textMuted: { hex: 0x9c9ba3, css: "#9C9BA3" },
      accent: { hex: 0xee3f2c, css: "#EE3F2C" },
      onAccent: { hex: 0x140504, css: "#140504" },
      accentSoft: { hex: 0x3a1710, css: "#3A1710" },
      onAccentSoft: { hex: 0xffb4a3, css: "#FFB4A3" },
      danger: { hex: 0xe8a93a, css: "#E8A93A" },
      health: { hex: 0x47c27f, css: "#47C27F" },
      enemyBar: { hex: 0xe4e3e0, css: "#E4E3E0" },
      sampleTile0: { hex: 0xe69f00, css: "#E69F00" },
      sampleTile1: { hex: 0x2f8fd8, css: "#2F8FD8" },
      sampleTile2: { hex: 0x009e73, css: "#009E73" },
      sampleTile3: { hex: 0xcc79a7, css: "#CC79A7" },
      sampleGlyphOnTile: { hex: 0x15171c, css: "#15171C" },
    });
  });

  it("holds the lock's type, radius, spacing, motion and layout values", () => {
    expect(type).toEqual({
      font: '"DotGothic16", "Hiragino Sans", "Noto Sans JP", sans-serif',
      title: 64,
      heading: 48,
      body: 32,
      caption: 24,
      cellDigit: 48,
    });
    expect(radius).toEqual({ tile: 0, button: 0 });
    expect(space).toEqual({ unit: 8, outline: 4 });
    expect(motion).toEqual({
      playerMs: 120,
      playerEase: "Cubic.easeOut",
      enemyMs: 120,
      enemyDelayMs: 80,
      flashMs: 60,
      shakePx: 4,
      shakeMs: 120,
      damageNumberMs: 400,
      sceneFadeMs: 150,
      pickInputDelayMs: 250,
    });
    expect(layout).toMatchObject({
      designWidth: 720,
      designHeight: 1280,
      tapMin: 88,
      focusRing: 4,
      focusOffset: 4,
      cellSize: 96,
      spriteScale: 6,
      dpadArm: 96,
      actionButton: 120,
      resultPauseMs: 300,
    });
  });

  it("fits seven cells and their side margins in the frame", () => {
    expect(layout.cellSize * 7 + 24 * 2).toBe(layout.designWidth);
  });

  it("keeps Result's three buttons in one row of the frame, each a full tap target", () => {
    expect(layout.rowButtonWidth).toBeGreaterThanOrEqual(layout.tapMin);
    expect(layout.rowButtonWidth * 3 + space.unit * 4).toBeLessThanOrEqual(
      layout.designWidth,
    );
  });
});
