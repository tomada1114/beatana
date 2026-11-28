import * as Phaser from "phaser";

import { GAME_SLUG } from "../game-info.js";
import { play, startRun, type Run, type RunStart } from "../run/run.js";
import { strings } from "../strings/ja.js";
import { colors, layout, space, type } from "../theme/tokens.js";
import { topBarY } from "../view/battle-layout.js";
import { isActivation, moveFocus } from "../view/focus.js";
import { weaponCards, type WeaponCard } from "../view/weapon-view.js";

import { SceneKey } from "./keys.js";
import {
  CAPTURED_KEYS,
  addButton,
  fadeIn,
  fadeTo,
  markScene,
  onTap,
  strokeFocusRing,
  textStyle,
  type Box,
} from "./ui.js";

/** The three main weapons, the first selected; Start run plays the weapon move into Battle 1. */
export class WeaponSelectScene extends Phaser.Scene {
  private run!: Run;
  private cards: readonly WeaponCard[] = [];
  private boxes: Box[] = [];
  private selected = 0;
  private ring!: Phaser.GameObjects.Graphics;
  private leaving = false;

  constructor() {
    super(SceneKey.weaponSelect);
  }

  init(start: RunStart): void {
    this.run = startRun(start, GAME_SLUG);
    this.cards = weaponCards(this.run.state.config);
    this.boxes = [];
    this.selected = 0;
    this.leaving = false;
  }

  create(): void {
    fadeIn(this);
    const cx = layout.designWidth / 2;
    const width = layout.designWidth - layout.boardMargin * 2;
    const backWidth = layout.rowButtonWidth;
    addButton(this, {
      x: layout.boardMargin + backWidth / 2,
      y: topBarY,
      width: backWidth,
      label: strings.back,
      activate: () => {
        this.back();
      },
    });
    this.add
      .text(
        layout.designWidth - layout.boardMargin,
        topBarY,
        strings.chooseWeapon,
        textStyle(type.body),
      )
      .setOrigin(1, 0.5);

    const pitch = layout.cardHeight + space.unit * 3;
    const top = topBarY + layout.tapMin + layout.cardHeight / 2;
    const panel = this.add.graphics();
    this.cards.forEach((card, index) => {
      const box = { x: cx, y: top + index * pitch, width, height: layout.cardHeight };
      const left = box.x - width / 2;
      const inset = space.outline / 2;
      panel
        .fillStyle(colors.surfaceRaised.hex)
        .fillRect(left, box.y - box.height / 2, width, box.height)
        .lineStyle(space.outline, colors.controlBorder.hex)
        .strokeRect(
          left + inset,
          box.y - box.height / 2 + inset,
          width - space.outline,
          box.height - space.outline,
        );
      const textX = left + space.unit * 3;
      this.add
        .text(textX, box.y - space.unit * 5, card.name, textStyle(type.heading))
        .setOrigin(0, 0.5);
      this.add
        .text(textX, box.y + space.unit, card.trait, textStyle(type.caption))
        .setOrigin(0, 0.5);
      this.add
        .text(
          textX,
          box.y + space.unit * 6,
          card.numbers,
          textStyle(type.caption, colors.textMuted.css),
        )
        .setOrigin(0, 0.5);
      onTap(this.add.zone(box.x, box.y, box.width, box.height), () => {
        this.select(index);
      });
      this.boxes.push(box);
    });

    addButton(this, {
      x: cx,
      y: top + this.cards.length * pitch - layout.cardHeight / 2 + layout.tapMin,
      width: layout.buttonWidth,
      label: strings.startRun,
      primary: true,
      activate: () => {
        this.start();
      },
    });

    this.ring = this.add.graphics().setDepth(1);
    this.select(this.selected);
    this.input.keyboard?.addCapture(CAPTURED_KEYS);
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      if (isActivation(event)) {
        this.start();
        return;
      }
      switch (event.key) {
        case "ArrowUp":
          this.select(moveFocus(this.selected, -1, this.cards.length));
          break;
        case "ArrowDown":
          this.select(moveFocus(this.selected, 1, this.cards.length));
          break;
        case "Escape":
          this.back();
          break;
        default:
      }
    });
    markScene(this, SceneKey.weaponSelect);
  }

  /** Pointer and keyboard both land here; the ring always shows the selected card. */
  private select(index: number): void {
    const box = this.boxes[index];
    if (box === undefined) return;
    this.selected = index;
    this.ring.clear();
    strokeFocusRing(this.ring, box);
  }

  private start(): void {
    const card = this.cards[this.selected];
    if (this.leaving || card === undefined) return;
    const armed = play(this.run, card.move);
    if (armed === null) return;
    this.leaving = true;
    fadeTo(this, SceneKey.battle, armed);
  }

  private back(): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, SceneKey.title);
  }
}
