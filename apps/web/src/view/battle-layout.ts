import { BEATANA_CONFIG, type Direction } from "@beatana/core";

import { layout, space } from "../theme/tokens.js";

/** A point of the 720×1280 frame, in design pixels. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A rectangle of the frame, from its top-left corner. */
export interface Rect extends Point {
  readonly width: number;
  readonly height: number;
}

/** A straight line of the frame. */
export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

const { columns: COLUMNS, rows: ROWS } = BEATANA_CONFIG.board;
const MARGIN = space.unit * 2;
const GAP = space.unit;
const BOARD_WIDTH = COLUMNS * layout.cellSize;

/** The vertical centre of the row every screen keeps at its top. */
export const topBarY = MARGIN + layout.tapMin / 2;

/** The rectangle the board occupies, under the top row. */
export const boardRect: Rect = {
  x: layout.boardMargin,
  y: MARGIN * 2 + layout.tapMin,
  width: BOARD_WIDTH,
  height: ROWS * layout.cellSize,
};

/** The rectangle of a cell; columns and rows count from 1, as in core. */
export function cellRect(col: number, row: number): Rect {
  return {
    x: boardRect.x + (col - 1) * layout.cellSize,
    y: boardRect.y + (row - 1) * layout.cellSize,
    width: layout.cellSize,
    height: layout.cellSize,
  };
}

/** The centre of a cell; columns and rows count from 1, as in core. */
export function cellCenter(col: number, row: number): Point {
  const rect = cellRect(col, row);
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

const HUD_TOP = boardRect.y + boardRect.height + MARGIN;
const BAR_X = boardRect.x + layout.hudLabel;
const BAR_WIDTH = BOARD_WIDTH - layout.hudLabel;

function hudRow(
  index: number,
  barWidth: number,
): { readonly y: number; readonly bar: Rect } {
  const y = HUD_TOP + layout.hudRow * index + layout.hudRow / 2;
  return {
    y,
    bar: {
      x: BAR_X,
      y: y - layout.barHeight / 2,
      width: barWidth,
      height: layout.barHeight,
    },
  };
}

/**
 * The HUD under the board: a health row and a spirit row, each a label from
 * `labelX` and a bar, with the charge at the right end of the spirit row.
 */
export const hud = {
  rect: {
    x: boardRect.x,
    y: HUD_TOP,
    width: BOARD_WIDTH,
    height: layout.hudRow * 2,
  } satisfies Rect,
  labelX: boardRect.x + GAP,
  health: hudRow(0, BAR_WIDTH - GAP),
  spirit: hudRow(1, BAR_WIDTH / 2),
  chargeX: boardRect.x + BOARD_WIDTH - GAP,
} as const;

const SLOTS_PER_ROW = 4;
const SLOT_WIDTH = (BOARD_WIDTH - GAP * (SLOTS_PER_ROW - 1)) / SLOTS_PER_ROW;
const SLOTS_TOP = HUD_TOP + layout.hudRow * 2 + MARGIN;

/**
 * The rectangle of a build slot: row 0 holds the main weapon and the
 * sub-weapons, row 1 the arts, each from the left.
 */
export function slotRect(row: number, index: number): Rect {
  return {
    x: boardRect.x + index * (SLOT_WIDTH + GAP),
    y: SLOTS_TOP + row * (layout.slotHeight + GAP),
    width: SLOT_WIDTH,
    height: layout.slotHeight,
  };
}

const CONTROLS_Y = layout.designHeight - MARGIN * 2 - layout.dpadArm * 1.5;
const DPAD_X = layout.boardMargin + layout.dpadArm * 1.5;

/** The centre of each d-pad arm; forward is toward the enemies, on the right. */
export const dpad: Readonly<Record<Direction, Point>> = {
  up: { x: DPAD_X, y: CONTROLS_Y - layout.dpadArm },
  down: { x: DPAD_X, y: CONTROLS_Y + layout.dpadArm },
  back: { x: DPAD_X - layout.dpadArm, y: CONTROLS_Y },
  forward: { x: DPAD_X + layout.dpadArm, y: CONTROLS_Y },
};

/** The moves an action button plays. */
export type ActionButton = "strike" | "charge" | "parry" | "wait";

const ACTION_PITCH = layout.actionButton + GAP;
const ACTION_RIGHT = layout.designWidth - layout.boardMargin - layout.actionButton / 2;

/** The centre of each action button: strike and charge above parry and wait. */
export const actionButtons: Readonly<Record<ActionButton, Point>> = {
  strike: { x: ACTION_RIGHT - ACTION_PITCH, y: CONTROLS_Y - ACTION_PITCH / 2 },
  charge: { x: ACTION_RIGHT, y: CONTROLS_Y - ACTION_PITCH / 2 },
  parry: { x: ACTION_RIGHT - ACTION_PITCH, y: CONTROLS_Y + ACTION_PITCH / 2 },
  wait: { x: ACTION_RIGHT, y: CONTROLS_Y + ACTION_PITCH / 2 },
};

/**
 * The diagonal lines that hatch a rectangle, `gap` apart along its edges, each
 * clipped to it.
 */
export function hatchLines(rect: Rect, gap: number): Segment[] {
  const lines: Segment[] = [];
  if (gap <= 0) return lines;
  for (let reach = gap; reach < rect.width + rect.height; reach += gap) {
    lines.push({
      x1: rect.x + Math.min(reach, rect.width),
      y1: rect.y + Math.max(0, reach - rect.width),
      x2: rect.x + Math.max(0, reach - rect.height),
      y2: rect.y + Math.min(reach, rect.height),
    });
  }
  return lines;
}
