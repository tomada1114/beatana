import * as Phaser from "phaser";

import { titleLines } from "../daily/daily.js";
import { GAME_SLUG, GAME_TITLE } from "../game-info.js";
import { type Platform } from "../platform/platform.js";
import { type RunStart } from "../run/run.js";
import { strings } from "../strings/ja.js";
import { colors, layout, space, type } from "../theme/tokens.js";
import { isActivation, moveFocus } from "../view/focus.js";

import { SceneKey, practiceSeed } from "./keys.js";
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

/** The game's name, the day and its best, Play daily and Practice, and one line of how to play. */
export class TitleScene extends Phaser.Scene {
  private loadingStopped = false;
  private leaving = false;

  private readonly platform: Platform;
  private readonly sessionDay: () => string;

  constructor(platform: Platform, sessionDay: () => string) {
    super(SceneKey.title);
    this.platform = platform;
    this.sessionDay = sessionDay;
  }

  create(): void {
    this.leaving = false;
    fadeIn(this);
    const cx = layout.designWidth / 2;
    const cy = layout.designHeight / 2;
    const day = this.sessionDay();
    const lines = titleLines(this.platform.storage, GAME_SLUG, day);
    addText(this, cx, cy - layout.cellSize * 3.5, GAME_TITLE, type.title);
    addText(this, cx, cy - layout.cellSize * 2.5, lines.daily, type.body);
    if (lines.best !== null) {
      addText(
        this,
        cx,
        cy - layout.cellSize * 2,
        lines.best,
        type.caption,
        colors.textMuted.css,
      );
    }

    const pitch = layout.tapMin + space.unit * 3;
    const top = cy - pitch / 2;
    const buttons: Button[] = [
      addButton(this, {
        x: cx,
        y: top,
        width: layout.buttonWidth,
        label: strings.playDaily,
        primary: true,
        activate: () => {
          this.leave({ day });
        },
      }),
      addButton(this, {
        x: cx,
        y: top + pitch,
        width: layout.buttonWidth,
        label: strings.practice,
        activate: () => {
          this.leave({ seed: practiceSeed() });
        },
      }),
      addButton(this, {
        x: cx,
        y: top + pitch * 2,
        width: layout.buttonWidth,
        label: strings.credits,
        activate: () => {
          this.leave();
        },
      }),
    ];
    addText(
      this,
      cx,
      cy + layout.cellSize * 2.5,
      strings.howToPlay,
      type.caption,
      colors.textMuted.css,
    );

    let focused = 0;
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
        case "ArrowUp":
          focus(moveFocus(focused, -1, buttons.length));
          break;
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
    markScene(this, SceneKey.title);

    if (!this.loadingStopped) {
      this.loadingStopped = true;
      this.platform.loadingStop();
    }
    document.body.dataset["ready"] = "true";
  }

  /** Starts a run with `start`, or opens Credits when it is omitted. */
  private leave(start?: RunStart): void {
    if (this.leaving) return;
    this.leaving = true;
    delete document.body.dataset["ready"];
    if (start === undefined) fadeTo(this, SceneKey.credits);
    else fadeTo(this, SceneKey.weaponSelect, start);
  }
}
