import type * as core from "@beatana/core";
import { describe, expect, it } from "vitest";

import { layout } from "../../src/theme/tokens.js";
import {
  pickCommand,
  pickLayout,
  pickTap,
  toPickView,
  type PickView,
} from "../../src/view/pick-view.js";

import { battleState } from "./states.js";

const THREE: readonly core.Option[] = [
  { t: "sub", id: "stars" },
  { t: "level", id: "blade", level: 2 },
  { t: "fuse", id: "drawcut" },
];

function pickState(change: Partial<core.State> = {}): core.State {
  return battleState({
    phase: "pick",
    options: THREE,
    rerolls: 2,
    picks: 1,
    ...change,
  });
}

const key = (code: string, repeat = false) => ({ code, repeat });

describe("toPickView", () => {
  it("tags each card NEW, Lv a → b or FUSION, the fusion naming its parts", () => {
    const view = toPickView(pickState());

    expect(view.heading).toBe("ひとつ選ぶ");
    expect(view.cards).toEqual([
      { tag: "新", name: "手裏剣", detail: "数拍ごとに同じ段の手前の敵へ飛ぶ" },
      { tag: "Lv 1 → 2", name: "刀", detail: "前の列に立つほど強く斬る" },
      { tag: "合成", name: "居合", detail: "刀 3 + 踏み込み" },
    ]);
  });

  it("names the star storm's parts", () => {
    const view = toPickView(pickState({ options: [{ t: "fuse", id: "starstorm" }] }));

    expect(view.cards[0]?.detail).toBe("手裏剣 3 + 早業");
  });

  it("shows an art as NEW and a single health card when nothing is left", () => {
    expect(
      toPickView(pickState({ options: [{ t: "art", id: "lunge" }] })).cards,
    ).toEqual([{ tag: "新", name: "踏み込み", detail: "前の列からの攻撃が強くなる" }]);
    expect(
      toPickView(pickState({ options: [{ t: "health", amount: 1 }] })).cards,
    ).toEqual([{ tag: "", name: "体力 +1", detail: "体力を回復する" }]);
  });

  it("labels the reroll with the rerolls left and disables it at 0", () => {
    expect(toPickView(pickState()).reroll).toEqual({
      label: "引き直し · 残り2",
      enabled: true,
    });
    expect(toPickView(pickState({ rerolls: 0 })).reroll).toEqual({
      label: "引き直し · 残り0",
      enabled: false,
    });
  });
});

describe("pickCommand", () => {
  const view = toPickView(pickState());
  const late = 1000;

  it("ignores every key for the first 250 ms", () => {
    expect(pickCommand(key("Digit2"), 0, view, 100)).toBeUndefined();
    expect(pickCommand(key("Digit2"), 0, view, 249)).toBeUndefined();
    expect(pickCommand(key("Digit2"), 0, view, 250)).toEqual({ t: "take", slot: 1 });
    expect(pickCommand(key("Digit2"), 0, view, 300)).toEqual({ t: "take", slot: 1 });
  });

  it("takes a card by its number on the row or the keypad", () => {
    expect(pickCommand(key("Digit1"), 2, view, late)).toEqual({ t: "take", slot: 0 });
    expect(pickCommand(key("Numpad3"), 0, view, late)).toEqual({ t: "take", slot: 2 });
  });

  it("ignores a number with no card", () => {
    const single: PickView = { ...view, cards: view.cards.slice(0, 1) };

    expect(pickCommand(key("Digit2"), 0, single, late)).toBeUndefined();
    expect(pickCommand(key("Digit4"), 0, view, late)).toBeUndefined();
  });

  it("moves focus with Up and Down, clamped, and takes the focused card with Enter or Space", () => {
    expect(pickCommand(key("ArrowDown"), 0, view, late)).toEqual({
      t: "focus",
      index: 1,
    });
    expect(pickCommand(key("ArrowDown"), 2, view, late)).toEqual({
      t: "focus",
      index: 2,
    });
    expect(pickCommand(key("ArrowUp"), 0, view, late)).toEqual({
      t: "focus",
      index: 0,
    });
    expect(pickCommand(key("Enter"), 1, view, late)).toEqual({ t: "take", slot: 1 });
    expect(pickCommand(key("Space"), 2, view, late)).toEqual({ t: "take", slot: 2 });
  });

  it("rerolls with R only while rerolls are left", () => {
    expect(pickCommand(key("KeyR"), 0, view, late)).toEqual({ t: "reroll" });
    const none = toPickView(pickState({ rerolls: 0 }));
    expect(pickCommand(key("KeyR"), 0, none, late)).toBeUndefined();
  });

  it("does nothing for Esc, an auto-repeat or any other key", () => {
    expect(pickCommand(key("Escape"), 0, view, late)).toBeUndefined();
    expect(pickCommand(key("Digit1", true), 0, view, late)).toBeUndefined();
    expect(pickCommand(key("KeyZ"), 0, view, late)).toBeUndefined();
  });
});

describe("pickTap", () => {
  const view = toPickView(pickState());

  it("takes a tapped card only after 250 ms", () => {
    expect(pickTap({ t: "take", slot: 1 }, view, 100)).toBeUndefined();
    expect(pickTap({ t: "take", slot: 1 }, view, 300)).toEqual({ t: "take", slot: 1 });
  });

  it("rerolls on a tap only while rerolls are left", () => {
    expect(pickTap({ t: "reroll" }, view, 300)).toEqual({ t: "reroll" });
    const none = toPickView(pickState({ rerolls: 0 }));
    expect(pickTap({ t: "reroll" }, none, 300)).toBeUndefined();
  });
});

describe("pickLayout", () => {
  it("stacks the cards under the heading and the reroll under them, inside the frame", () => {
    const { heading, cards, reroll } = pickLayout(3);

    expect(cards).toHaveLength(3);
    let above = heading.y;
    for (const card of [...cards, reroll]) {
      expect(card.y - card.height / 2).toBeGreaterThan(above);
      expect(card.height).toBeGreaterThanOrEqual(layout.tapMin);
      expect(card.x - card.width / 2).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width / 2).toBeLessThanOrEqual(layout.designWidth);
      above = card.y + card.height / 2;
    }
    expect(above).toBeLessThanOrEqual(layout.designHeight);
  });

  it("lays out a single card", () => {
    expect(pickLayout(1).cards).toHaveLength(1);
  });
});
