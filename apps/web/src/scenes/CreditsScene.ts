import * as Phaser from "phaser";

import credits from "../credits/credits.json";
import { strings } from "../strings/ja.js";
import { colors, layout, space, type } from "../theme/tokens.js";
import { isActivation } from "../view/focus.js";
import { creditsScroll, parseCredits, toCreditsView } from "../view/credits-view.js";

import { SceneKey } from "./keys.js";
import {
  CAPTURED_KEYS,
  FocusRing,
  addButton,
  addText,
  fadeIn,
  fadeTo,
  markScene,
  textStyle,
} from "./ui.js";

/** Every asset's author, source and licence, drawn from the credits file. */
export class CreditsScene extends Phaser.Scene {
  private leaving = false;

  constructor() {
    super(SceneKey.credits);
  }

  create(): void {
    this.leaving = false;
    fadeIn(this);
    const header = layout.tapMin + space.unit * 4;
    const margin = space.unit * 4;
    const leave = (): void => {
      if (this.leaving) return;
      this.leaving = true;
      fadeTo(this, SceneKey.title);
    };

    const list = this.add.container(0, header);
    const wrap = layout.designWidth - margin * 2;
    let y = 0;
    for (const section of toCreditsView(parseCredits(credits))) {
      const heading = this.add.text(margin, y, section.heading, textStyle(type.body));
      list.add(heading);
      y += heading.height + space.unit;
      for (const entry of section.entries) {
        for (const [line, fill] of [
          [entry.title, colors.text.css],
          [entry.detail, colors.textMuted.css],
        ] as const) {
          if (line === "") continue;
          const text = this.add
            .text(margin * 2, y, line, {
              ...textStyle(type.caption, fill),
              wordWrap: { width: wrap - margin, useAdvancedWrap: true },
            })
            .setOrigin(0, 0);
          list.add(text);
          y += text.height + space.unit;
        }
        y += space.unit;
      }
      y += space.unit * 2;
    }
    const contentHeight = y;
    const viewHeight = layout.designHeight - header;
    const mask = this.make.graphics({}, false);
    mask.fillRect(0, header, layout.designWidth, viewHeight);
    list.setMask(mask.createGeometryMask());

    let offset = 0;
    const scrollBy = (delta: number): void => {
      offset = creditsScroll(offset, delta, contentHeight, viewHeight);
      list.y = header - offset;
    };

    // Drawn after the list so the header stays above it.
    this.add.rectangle(0, 0, layout.designWidth, header, colors.bg.hex).setOrigin(0, 0);
    const back = addButton(this, {
      x: margin + layout.buttonWidth / 4,
      y: header / 2,
      width: layout.buttonWidth / 2,
      label: strings.back,
      activate: leave,
    });
    addText(
      this,
      layout.designWidth - margin - layout.buttonWidth / 4,
      header / 2,
      strings.credits,
      type.body,
    );

    const ring = new FocusRing(this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (pointer.isDown) scrollBy(pointer.prevPosition.y - pointer.y);
    });
    this.input.keyboard?.addCapture(CAPTURED_KEYS);
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (isActivation(event)) {
        back.activate();
        return;
      }
      switch (event.key) {
        case "Escape":
          leave();
          break;
        case "ArrowUp":
          scrollBy(-layout.cellSize);
          break;
        case "ArrowDown":
          scrollBy(layout.cellSize);
          break;
        default:
          ring.show(back);
      }
    });
    markScene(this, SceneKey.credits);
  }
}
