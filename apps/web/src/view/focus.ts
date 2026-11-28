import { layout } from "../theme/tokens.js";

/** Moves focus within a list of `count` controls, clamping at both ends. */
export function moveFocus(index: number, delta: number, count: number): number {
  return Math.min(Math.max(index + delta, 0), count - 1);
}

/**
 * The rectangle of the focus ring around a control centred at `x`, `y`: drawn
 * `layout.focusOffset` outside it, so it sits in the gap around the control.
 */
export function focusRect(
  x: number,
  y: number,
  width: number,
  height: number,
): {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
} {
  const grow = layout.focusOffset + layout.focusRing / 2;
  return {
    x: x - width / 2 - grow,
    y: y - height / 2 - grow,
    width: width + grow * 2,
    height: height + grow * 2,
  };
}

/** Splits a `0xRRGGBB` colour into the 0–255 channels Phaser's camera fade takes. */
export function channels(hex: number): readonly [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

/** Enter and Space activate a control; their auto-repeat does not activate again. */
export function isActivation(event: {
  readonly key: string;
  readonly repeat: boolean;
}): boolean {
  return (event.key === "Enter" || event.key === " ") && !event.repeat;
}
