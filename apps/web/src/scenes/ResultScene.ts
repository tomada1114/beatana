import * as Phaser from "phaser";

import { SHARE_BOX_STYLE, copyText } from "../daily/daily.js";
import { GAME_SLUG, GAME_TITLE } from "../game-info.js";
import { type Platform } from "../platform/platform.js";
import { restartOf, type Run, type RunStart } from "../run/run.js";
import { strings } from "../strings/ja.js";
import { colors, layout, space, type } from "../theme/tokens.js";
import { isActivation, moveFocus } from "../view/focus.js";
import { recordRunBest, toResultView, type ResultAction } from "../view/result-view.js";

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

/**
 * The outcome and score of a run, with Again, Practice and Title; a Daily run
 * also records its best and offers Copy result.
 */
export class ResultScene extends Phaser.Scene {
  private leaving = false;
  private shareBox: HTMLTextAreaElement | null = null;
  private capturesReleased = false;

  private readonly platform: Platform;

  constructor(platform: Platform) {
    super(SceneKey.result);
    this.platform = platform;
  }

  create(run: Run): void {
    this.leaving = false;
    fadeIn(this);
    const newBest = recordRunBest(this.platform.storage, GAME_SLUG, run);
    if (newBest) this.platform.happytime();
    const view = toResultView(run, GAME_TITLE, newBest);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.removeShareBox();
    });

    const cx = layout.designWidth / 2;
    const line = layout.tapMin;
    let y = line * 2;
    addText(this, cx, y, view.headline, type.title);
    y += line + space.unit * 2;
    addText(this, cx, y, view.score, type.heading);
    y += line;
    const lines: readonly (readonly [text: string | null, fill: string])[] = [
      [view.breakdown, colors.text.css],
      [view.newBest, colors.accent.css],
      [view.reached, colors.text.css],
    ];
    for (const [text, fill] of lines) {
      if (text === null) continue;
      addText(this, cx, y, text, type.body, fill);
      y += line - space.unit * 3;
    }
    y += space.unit * 3;
    addText(this, cx, y, view.build, type.caption, colors.textMuted.css)
      .setAlign("center")
      .setWordWrapWidth(layout.designWidth - layout.boardMargin * 2);

    const share = view.share ?? "";
    const actions: Readonly<Record<ResultAction, () => void>> = {
      copy: () => {
        void copyText(share, globalThis.navigator.clipboard).then((copied) => {
          if (!copied && !this.leaving && this.sys.isActive()) this.showShareBox(share);
        });
      },
      again: () => {
        this.leave(SceneKey.weaponSelect, restartOf(run));
      },
      practice: () => {
        this.leave(SceneKey.weaponSelect, { seed: practiceSeed() });
      },
      // Leaving Result for Title sends no platform event: Battle already sent gameplayStop.
      title: () => {
        this.leave(SceneKey.title);
      },
    };

    const row = view.buttons.filter((button) => button.action !== "copy");
    const pitch = layout.rowButtonWidth + space.unit * 2;
    const copyY = layout.designHeight / 2 + line * 2;
    const rowY = copyY + line + space.unit * 3;
    const buttons: Button[] = view.buttons.map((button, index) => {
      const column = row.indexOf(button);
      const inRow = column >= 0;
      return addButton(this, {
        x: inRow ? cx + (column - (row.length - 1) / 2) * pitch : cx,
        y: inRow ? rowY : copyY,
        width: inRow ? layout.rowButtonWidth : layout.buttonWidth,
        label: button.label,
        primary: index === 0,
        activate: actions[button.action],
      });
    });

    let focused = 0;
    const ring = new FocusRing(this);
    const focus = (index: number): void => {
      focused = index;
      const button = buttons[focused];
      if (button) ring.show(button);
    };
    this.input.keyboard?.addCapture(CAPTURED_KEYS);
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (this.shareBox !== null && event.target === this.shareBox) return;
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
    markScene(this, SceneKey.result);
  }

  private showShareBox(text: string): void {
    if (this.shareBox) return;
    const box = document.createElement("textarea");
    box.readOnly = true;
    box.value = text;
    box.rows = 3;
    box.setAttribute("aria-label", strings.shareBoxLabel);
    for (const [property, value] of Object.entries(SHARE_BOX_STYLE)) {
      box.style.setProperty(property, value);
    }
    Object.assign(box.style, {
      position: "absolute",
      left: "50%",
      bottom: `${String(space.unit * 2)}px`,
      transform: "translateX(-50%)",
      font: `${String(type.body / 2)}px ${type.font}`,
    });
    // While the box has focus the browser must see arrows, Space and Enter so
    // the player can select text; the scene's captures would swallow them.
    box.addEventListener("focus", () => {
      this.releaseCaptures();
    });
    box.addEventListener("blur", () => {
      this.restoreCaptures();
    });
    document.body.append(box);
    this.shareBox = box;
    box.focus();
    box.select();
  }

  private releaseCaptures(): void {
    if (this.capturesReleased) return;
    this.capturesReleased = true;
    this.input.keyboard?.removeCapture(CAPTURED_KEYS);
  }

  private restoreCaptures(): void {
    if (!this.capturesReleased) return;
    this.capturesReleased = false;
    this.input.keyboard?.addCapture(CAPTURED_KEYS);
  }

  private removeShareBox(): void {
    const box = this.shareBox;
    this.shareBox = null;
    box?.remove();
    this.restoreCaptures();
  }

  private leave(key: string, start?: RunStart): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, key, start);
  }
}
