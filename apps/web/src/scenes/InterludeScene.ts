import * as Phaser from "phaser";

import { play, type Run } from "../run/run.js";
import { strings } from "../strings/ja.js";
import { colors, layout, space, type } from "../theme/tokens.js";
import { slotRect, topBarY } from "../view/battle-layout.js";
import { isActivation, moveFocus } from "../view/focus.js";
import { toInterludeView } from "../view/interlude-view.js";

import { SceneKey } from "./keys.js";
import {
  CAPTURED_KEYS,
  FocusRing,
  addButton,
  addText,
  fadeIn,
  fadeTo,
  markScene,
  type Button,
} from "./ui.js";

const CHIPS_PER_ROW = 4;

/** Between two battles: the health and score, the next line-up, the build, and Continue. */
export class InterludeScene extends Phaser.Scene {
  private run!: Run;
  private leaving = false;

  constructor() {
    super(SceneKey.interlude);
  }

  init(run: Run): void {
    this.run = run;
    this.leaving = false;
  }

  create(): void {
    fadeIn(this);
    const view = toInterludeView(this.run.state);
    const cx = layout.designWidth / 2;
    const line = layout.tapMin;
    let y = topBarY + line;
    addText(this, cx, y, view.headline, type.heading);
    y += line;
    addText(this, cx - layout.designWidth / 4, y, view.health, type.body);
    addText(this, cx + layout.designWidth / 4, y, view.score, type.body);
    y += line;
    addText(this, cx, y, view.next, type.body);
    y += line / 2 + space.unit;
    addText(this, cx, y, view.lineup, type.body);
    y += line;
    addText(this, cx, y, strings.yourBuild, type.caption, colors.textMuted.css);
    y += line / 2 + space.unit;

    const chipPitch = layout.tapMin + space.unit;
    const rows = Math.ceil(view.items.length / CHIPS_PER_ROW);
    const strip = addText(
      this,
      cx,
      y + rows * chipPitch + space.unit * 2,
      "",
      type.caption,
    );
    const chips: Button[] = view.items.map((item, index) => {
      const column = slotRect(0, index % CHIPS_PER_ROW);
      return addButton(this, {
        x: column.x + column.width / 2,
        y: y + Math.floor(index / CHIPS_PER_ROW) * chipPitch + layout.tapMin / 2,
        width: column.width,
        label: item.label,
        textSize: type.caption,
        activate: () => {
          strip.setText(item.description);
        },
      });
    });
    const buttons: Button[] = [
      ...chips,
      addButton(this, {
        x: cx,
        y: y + rows * chipPitch + line * 2,
        width: layout.buttonWidth,
        label: strings.continue,
        primary: true,
        activate: () => {
          this.continue();
        },
      }),
    ];

    // Continue, the last control, is the one focused when the screen opens.
    let focused = buttons.length - 1;
    const ring = new FocusRing(this);
    const focus = (index: number): void => {
      focused = index;
      const button = buttons[focused];
      if (button) ring.show(button);
    };
    this.input.keyboard?.addCapture(CAPTURED_KEYS);
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (isActivation(event)) {
        buttons[focused]?.activate();
        return;
      }
      switch (event.key) {
        case "ArrowLeft":
        case "ArrowUp":
          focus(moveFocus(focused, -1, buttons.length));
          break;
        case "ArrowRight":
        case "ArrowDown":
          focus(moveFocus(focused, 1, buttons.length));
          break;
        case "Enter":
        case " ":
          break;
        default:
          focus(focused);
      }
    });
    markScene(this, SceneKey.interlude);
  }

  private continue(): void {
    if (this.leaving) return;
    const next = play(this.run, { t: "continue" });
    if (next === null) return;
    this.leaving = true;
    fadeTo(this, SceneKey.battle, next);
  }
}
