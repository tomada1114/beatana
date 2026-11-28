import type * as core from "@beatana/core";

import { strings, type ItemId } from "../strings/ja.js";
import { layout, motion, space } from "../theme/tokens.js";

import { type Point } from "./battle-layout.js";
import { moveFocus } from "./focus.js";

/** One card of the Pick overlay. */
export interface PickCardView {
  /** NEW, Lv a → b, or FUSION; empty on the health card. */
  readonly tag: string;
  readonly name: string;
  /** What the item does; for a fusion, its two parts. */
  readonly detail: string;
}

/** Everything the Pick overlay draws, derived from a core `State` in phase `pick`. */
export interface PickView {
  readonly heading: string;
  readonly cards: readonly PickCardView[];
  readonly reroll: { readonly label: string; readonly enabled: boolean };
}

/** What an input asks of the Pick overlay. */
export type PickCommand =
  | { readonly t: "take"; readonly slot: number }
  | { readonly t: "reroll" }
  | { readonly t: "focus"; readonly index: number };

// The weapon and the art each fusion is made of, as core's offers pair them.
const FUSION_PARTS: Readonly<
  Record<core.FusionId, readonly [weapon: ItemId, art: ItemId]>
> = {
  drawcut: ["blade", "lunge"],
  starstorm: ["stars", "hands"],
};

function card(option: core.Option, maxLevel: number): PickCardView {
  switch (option.t) {
    case "sub":
    case "art":
      return {
        tag: strings.tagNew,
        name: strings.item[option.id],
        detail: strings.itemDescription[option.id],
      };
    case "level":
      return {
        tag: strings.tagLevel(option.level - 1, option.level),
        name: strings.item[option.id],
        detail: strings.itemDescription[option.id],
      };
    case "fuse": {
      const [weapon, art] = FUSION_PARTS[option.id];
      return {
        tag: strings.tagFusion,
        name: strings.item[option.id],
        detail: strings.fusionParts(strings.item[weapon], maxLevel, strings.item[art]),
      };
    }
    case "health":
      return {
        tag: "",
        name: strings.healthCard(option.amount),
        detail: strings.healthCardDetail,
      };
  }
}

/** Maps a core state in phase `pick` to what the overlay draws; never mutates `state`. */
export function toPickView(state: core.State): PickView {
  return {
    heading: strings.chooseOne,
    cards: state.options.map((option) => card(option, state.config.build.maxLevel)),
    reroll: { label: strings.reroll(state.rerolls), enabled: state.rerolls > 0 },
  };
}

const NUMBER_KEYS: ReadonlyMap<string, number> = new Map([
  ["Digit1", 0],
  ["Digit2", 1],
  ["Digit3", 2],
  ["Numpad1", 0],
  ["Numpad2", 1],
  ["Numpad3", 2],
]);

/**
 * Checks a take or a reroll against the overlay: nothing before
 * `motion.pickInputDelayMs`, no card that is not there, no reroll at 0.
 */
export function pickTap(
  command: Exclude<PickCommand, { readonly t: "focus" }>,
  view: PickView,
  elapsedMs: number,
): PickCommand | undefined {
  if (elapsedMs < motion.pickInputDelayMs) return undefined;
  switch (command.t) {
    case "take":
      return command.slot < view.cards.length ? command : undefined;
    case "reroll":
      return view.reroll.enabled ? command : undefined;
  }
}

/**
 * Maps a key press in the Pick overlay: 1/2/3 take a card, Up/Down move the
 * focus and Enter or Space take the focused card, R rerolls. Esc does nothing:
 * a pick cannot be skipped.
 *
 * @param elapsedMs - Time since this pick opened; keys before
 *   `motion.pickInputDelayMs` are ignored, as is an auto-repeat.
 */
export function pickCommand(
  event: { readonly code: string; readonly repeat: boolean },
  focus: number,
  view: PickView,
  elapsedMs: number,
): PickCommand | undefined {
  if (event.repeat || elapsedMs < motion.pickInputDelayMs) return undefined;
  const slot = NUMBER_KEYS.get(event.code);
  if (slot !== undefined) return pickTap({ t: "take", slot }, view, elapsedMs);
  switch (event.code) {
    case "ArrowUp":
      return { t: "focus", index: moveFocus(focus, -1, view.cards.length) };
    case "ArrowDown":
      return { t: "focus", index: moveFocus(focus, 1, view.cards.length) };
    case "Enter":
    case "NumpadEnter":
    case "Space":
      return pickTap({ t: "take", slot: focus }, view, elapsedMs);
    case "KeyR":
      return pickTap({ t: "reroll" }, view, elapsedMs);
    default:
      return undefined;
  }
}

/** A control of the overlay, centred at `x`, `y`. */
export interface PickBox extends Point {
  readonly width: number;
  readonly height: number;
}

const CARD_WIDTH = layout.designWidth - layout.boardMargin * 2;
const CARD_PITCH = layout.cardHeight + space.unit * 2;
const HEADING_Y = layout.tapMin * 3;

/** Where the overlay puts its heading, `count` cards, and the reroll button. */
export function pickLayout(count: number): {
  readonly heading: Point;
  readonly cards: readonly PickBox[];
  readonly reroll: PickBox;
} {
  const cx = layout.designWidth / 2;
  const top = HEADING_Y + layout.tapMin;
  const cards = Array.from({ length: count }, (_, index) => ({
    x: cx,
    y: top + index * CARD_PITCH + layout.cardHeight / 2,
    width: CARD_WIDTH,
    height: layout.cardHeight,
  }));
  return {
    heading: { x: cx, y: HEADING_Y },
    cards,
    reroll: {
      x: cx,
      y: top + count * CARD_PITCH + layout.tapMin / 2,
      width: layout.buttonWidth,
      height: layout.tapMin,
    },
  };
}
