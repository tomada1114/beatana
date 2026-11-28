import { describe, expect, it } from "vitest";

import { layout } from "../../src/theme/tokens.js";
import {
  actionButtons,
  boardRect,
  cellCenter,
  cellRect,
  dpad,
  hatchLines,
  hud,
  slotRect,
  topBarY,
} from "../../src/view/battle-layout.js";

describe("the board", () => {
  it("fills the frame's width under the top row: seven cells and two margins", () => {
    expect(topBarY).toBe(60);
    expect(boardRect).toEqual({ x: 24, y: 120, width: 672, height: 288 });
    expect(boardRect.x * 2 + boardRect.width).toBe(layout.designWidth);
  });

  it("places cells from column 1 on the left and row 1 at the top", () => {
    expect(cellRect(1, 1)).toEqual({ x: 24, y: 120, width: 96, height: 96 });
    expect(cellRect(7, 3)).toEqual({ x: 600, y: 312, width: 96, height: 96 });
    expect(cellCenter(1, 1)).toEqual({ x: 72, y: 168 });
    expect(cellCenter(2, 2)).toEqual({ x: 168, y: 264 });
    expect(cellCenter(7, 3)).toEqual({ x: 648, y: 360 });
  });
});

describe("the HUD", () => {
  it("stacks a health row and a spirit row under the board", () => {
    expect(hud.rect).toEqual({ x: 24, y: 424, width: 672, height: 96 });
    expect(hud.labelX).toBe(32);
    expect(hud.health).toEqual({
      y: 448,
      bar: { x: 264, y: 440, width: 424, height: 16 },
    });
    expect(hud.spirit).toEqual({
      y: 496,
      bar: { x: 264, y: 488, width: 216, height: 16 },
    });
    expect(hud.chargeX).toBe(688);
  });

  it("lays four build slots a row across the board's width", () => {
    expect(slotRect(0, 0)).toEqual({ x: 24, y: 536, width: 162, height: 56 });
    expect(slotRect(0, 3)).toEqual({ x: 534, y: 536, width: 162, height: 56 });
    expect(slotRect(1, 2)).toEqual({ x: 364, y: 600, width: 162, height: 56 });
    expect(slotRect(0, 3).x + slotRect(0, 3).width).toBe(boardRect.x + boardRect.width);
  });
});

describe("the controls", () => {
  it("puts the d-pad at the bottom left, forward on the right", () => {
    expect(dpad).toEqual({
      up: { x: 168, y: 1008 },
      down: { x: 168, y: 1200 },
      back: { x: 72, y: 1104 },
      forward: { x: 264, y: 1104 },
    });
  });

  it("puts strike and charge above parry and wait at the bottom right", () => {
    expect(actionButtons).toEqual({
      strike: { x: 508, y: 1040 },
      charge: { x: 636, y: 1040 },
      parry: { x: 508, y: 1168 },
      wait: { x: 636, y: 1168 },
    });
  });

  it("keeps every control a full tap target inside the frame", () => {
    expect(layout.dpadArm).toBeGreaterThanOrEqual(layout.tapMin);
    expect(layout.actionButton).toBeGreaterThanOrEqual(layout.tapMin);
    expect(dpad.down.y + layout.dpadArm / 2).toBeLessThanOrEqual(layout.designHeight);
    expect(dpad.back.x - layout.dpadArm / 2).toBeGreaterThanOrEqual(0);
    expect(actionButtons.wait.x + layout.actionButton / 2).toBeLessThanOrEqual(
      layout.designWidth,
    );
    expect(dpad.forward.x + layout.dpadArm / 2).toBeLessThan(
      actionButtons.strike.x - layout.actionButton / 2,
    );
  });
});

describe("hatchLines", () => {
  it("draws diagonals a gap apart, clipped to the rectangle", () => {
    expect(hatchLines({ x: 0, y: 0, width: 96, height: 96 }, 48)).toEqual([
      { x1: 48, y1: 0, x2: 0, y2: 48 },
      { x1: 96, y1: 0, x2: 0, y2: 96 },
      { x1: 96, y1: 48, x2: 48, y2: 96 },
    ]);
  });

  it("offsets the lines by the rectangle's corner", () => {
    expect(hatchLines({ x: 24, y: 120, width: 96, height: 96 }, 96)).toEqual([
      { x1: 120, y1: 120, x2: 24, y2: 216 },
    ]);
  });

  it("clips to a rectangle that is not square", () => {
    expect(hatchLines({ x: 0, y: 0, width: 96, height: 48 }, 48)).toEqual([
      { x1: 48, y1: 0, x2: 0, y2: 48 },
      { x1: 96, y1: 0, x2: 48, y2: 48 },
    ]);
  });

  it("draws nothing for a gap that is not positive", () => {
    expect(hatchLines({ x: 0, y: 0, width: 96, height: 96 }, 0)).toEqual([]);
  });
});
