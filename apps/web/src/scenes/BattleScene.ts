import { type Direction } from "@beatana/core";
import * as Phaser from "phaser";

import { GAME_SLUG } from "../game-info.js";
import { type Platform } from "../platform/platform.js";
import { prefersReducedMotion } from "../platform/reduced-motion.js";
import { beatCount, play, type Run } from "../run/run.js";
import { strings } from "../strings/ja.js";
import { colors, layout, motion, space, type } from "../theme/tokens.js";
import {
  battleInput,
  type BattleInput,
  type BattleMove,
} from "../view/battle-input.js";
import {
  actionButtons,
  dpad,
  hatchLines,
  hud,
  topBarY,
  type ActionButton,
  type Rect,
} from "../view/battle-layout.js";
import { toBattleView, type BattleView, type EnemyView } from "../view/battle-view.js";
import { createBeatBuffer, type BeatBuffer } from "../view/beat-buffer.js";
import { BEAT_MS, toBeatView, type BeatView } from "../view/beat-view.js";
import {
  planFeedback,
  type FlashLog,
  type FlashView,
  type FloatingNumberView,
} from "../view/feedback.js";
import { firstHint, hintAfter, hintText } from "../view/hints.js";
import {
  giveUpOnce,
  openPause,
  pauseActivate,
  pauseKey,
  toPauseView,
  type PausePanel,
  type PauseStep,
} from "../view/pause-view.js";
import {
  pickCommand,
  pickLayout,
  pickTap,
  toPickView,
  type PickCommand,
} from "../view/pick-view.js";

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
  type Button,
} from "./ui.js";

/** A placeholder enemy: a container that moves as one, and the parts a redraw changes. */
interface EnemyUnit {
  readonly body: Phaser.GameObjects.Container;
  readonly mark: Phaser.GameObjects.Text;
  readonly intent: Phaser.GameObjects.Text;
  readonly bar: Phaser.GameObjects.Graphics;
}

interface SlotText {
  readonly label: Phaser.GameObjects.Text;
  readonly detail: Phaser.GameObjects.Text;
}

const PLAYER_SIZE = layout.cellSize - space.unit * 4;
const ENEMY_SIZE = layout.cellSize - space.unit * 7;
const ENEMY_BAR_WIDTH = layout.cellSize - space.unit * 4;
const EDGE_OFFSET = layout.cellSize / 2 - space.unit * 2;
/** Overlays draw above the board, its digits, the hit feedback and the controls. */
const OVERLAY_DEPTH = 10;
/** Hit flashes draw over the units and the announcement digits, numbers over the flashes. */
const FLASH_DEPTH = 4;
const NUMBER_DEPTH = 5;
const DIM_ALPHA = 0.85;

/** What covers the battle: nothing, the Pick overlay, or the pause panel. */
type Overlay =
  | { readonly t: "none" }
  | { readonly t: "pick"; readonly openedAt: number; readonly focus: number }
  | { readonly t: "pause"; readonly panel: PausePanel };

/**
 * Runs one battle of a run: holds the run (the core state and the moves
 * played), draws `toBattleView(state)`, and turns each input into one beat.
 */
export class BattleScene extends Phaser.Scene {
  private run!: Run;
  private buffer: BeatBuffer<BattleMove> = createBeatBuffer();
  private leaving = false;

  private score!: Phaser.GameObjects.Text;
  private announcements!: Phaser.GameObjects.Graphics;
  private digits: Phaser.GameObjects.Text[] = [];
  private player!: Phaser.GameObjects.Graphics;
  private enemies: EnemyUnit[] = [];
  private gauges!: Phaser.GameObjects.Graphics;
  private health!: Phaser.GameObjects.Text;
  private spirit!: Phaser.GameObjects.Text;
  private charge!: Phaser.GameObjects.Text;
  private slots: SlotText[] = [];
  private parry!: Button;
  private parryLit = false;
  private mirror: HTMLElement | null = null;
  /** What `draw` last drew: where the units stand before the next beat moves them. */
  private view!: BattleView;
  private overlay: Overlay = { t: "none" };
  /** What the open overlay drew, removed when it changes or closes. */
  private overlayParts: { destroy(): void }[] = [];
  private overlayButtons: Button[] = [];
  private ring!: FocusRing;
  private hint: number | null = null;
  private hintLine!: Phaser.GameObjects.Text;
  private giveUp: () => boolean = () => false;
  private flashLog: FlashLog = new Map();

  private readonly platform: Platform;

  constructor(platform: Platform) {
    super(SceneKey.battle);
    this.platform = platform;
  }

  init(run: Run): void {
    this.run = run;
    this.buffer = createBeatBuffer();
    this.leaving = false;
    this.digits = [];
    this.enemies = [];
    this.slots = [];
    this.parryLit = false;
    this.overlay = { t: "none" };
    this.overlayParts = [];
    this.overlayButtons = [];
    this.hint = null;
    this.giveUp = giveUpOnce(this.platform);
    this.flashLog = new Map();
  }

  create(): void {
    fadeIn(this);
    const view = toBattleView(this.run.state);
    this.createBoard(view);
    this.createHud(view);
    this.createControls();
    this.mirror = document.getElementById("debug-moves");
    this.hint = firstHint(this.platform.storage, GAME_SLUG, this.run.state.battle);
    this.hintLine = addText(
      this,
      layout.designWidth / 2,
      dpad.up.y - layout.dpadArm,
      hintText(this.hint),
      type.body,
    );
    this.ring = new FocusRing(this, OVERLAY_DEPTH + 1);

    this.input.keyboard?.addCapture(CAPTURED_KEYS);
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      this.key(event);
    });
    markScene(this, SceneKey.battle);

    this.draw(view);
    if (this.run.state.battle === 1) this.platform.gameplayStart();
  }

  private createBoard(view: BattleView): void {
    addButton(this, {
      x: layout.boardMargin + layout.tapMin / 2,
      y: topBarY,
      width: layout.tapMin,
      label: strings.pause,
      activate: () => {
        this.press({ t: "pause" });
      },
    });
    addText(this, layout.designWidth / 2, topBarY, view.battle, type.body);
    this.score = this.add
      .text(layout.designWidth - layout.boardMargin, topBarY, "", textStyle(type.body))
      .setOrigin(1, 0.5);

    const grid = this.add.graphics();
    for (const cell of view.cells) {
      grid
        .fillStyle(cell.zone === "neutral" ? colors.bg.hex : colors.surface.hex)
        .fillRect(cell.x, cell.y, cell.width, cell.height);
    }
    grid.lineStyle(space.outline, colors.controlBorder.hex);
    for (const cell of view.cells) {
      grid.strokeRect(cell.x, cell.y, cell.width, cell.height);
      this.digits.push(
        addText(
          this,
          cell.x + cell.width / 2,
          cell.y + cell.height / 2,
          "",
          type.cellDigit,
          colors.danger.css,
        ).setDepth(3),
      );
    }
    this.announcements = this.add.graphics().setDepth(2);

    const half = PLAYER_SIZE / 2;
    this.player = this.add
      .graphics({ x: view.player.x, y: view.player.y })
      .setDepth(1)
      .lineStyle(space.outline, colors.text.hex)
      .strokeRect(-half, -half, PLAYER_SIZE, PLAYER_SIZE);
    // One unit per entry of `State.enemies`, so an event's index finds its unit.
    this.enemies = this.run.state.enemies.map(() => this.createEnemy());
    for (const enemy of view.enemies) {
      this.enemies[enemy.index]?.body.setPosition(enemy.x, enemy.y);
    }
  }

  private createEnemy(): EnemyUnit {
    const half = ENEMY_SIZE / 2;
    const frame = this.add
      .graphics()
      .lineStyle(space.outline, colors.text.hex)
      .strokeRect(-half, -half, ENEMY_SIZE, ENEMY_SIZE);
    const mark = addText(this, 0, 0, "", type.caption);
    const intent = addText(this, 0, -EDGE_OFFSET, "", type.caption, colors.danger.css);
    const bar = this.add.graphics();
    const body = this.add.container(0, 0, [frame, mark, intent, bar]).setDepth(1);
    return { body, mark, intent, bar };
  }

  private createHud(view: BattleView): void {
    const frame = this.add.graphics();
    frame
      .fillStyle(colors.surface.hex)
      .fillRect(hud.rect.x, hud.rect.y, hud.rect.width, hud.rect.height);
    this.gauges = this.add.graphics();
    this.health = this.add
      .text(hud.labelX, hud.health.y, "", textStyle(type.body))
      .setOrigin(0, 0.5);
    this.spirit = this.add
      .text(hud.labelX, hud.spirit.y, "", textStyle(type.body))
      .setOrigin(0, 0.5);
    this.charge = this.add
      .text(hud.chargeX, hud.spirit.y, "", textStyle(type.body))
      .setOrigin(1, 0.5);

    frame.lineStyle(space.outline, colors.controlBorder.hex);
    for (const slot of view.slots) {
      const { x, y, width, height } = slot.rect;
      frame.fillStyle(colors.surface.hex).fillRect(x, y, width, height);
      this.strokeInside(frame, slot.rect);
      const cx = x + width / 2;
      this.slots.push({
        label: addText(this, cx, y + height / 2, "", type.caption),
        detail: addText(
          this,
          cx,
          y + height - space.unit * 2,
          "",
          type.caption,
          colors.textMuted.css,
        ),
      });
    }
  }

  private createControls(): void {
    const arm = (dir: Direction): void => {
      addButton(this, {
        ...dpad[dir],
        width: layout.dpadArm,
        height: layout.dpadArm,
        label: strings.step[dir],
        activate: () => {
          this.press({ t: "move", dir });
        },
      });
    };
    arm("up");
    arm("down");
    arm("back");
    arm("forward");

    const action = (button: ActionButton, label: string): Button =>
      addButton(this, {
        ...actionButtons[button],
        width: layout.actionButton,
        height: layout.actionButton,
        label,
        activate: () => {
          this.press({ t: button });
        },
      });
    action("strike", strings.strike);
    action("charge", strings.chargeAction);
    this.parry = action("parry", strings.parry);
    action("wait", strings.wait);
  }

  /** Routes a key to the open overlay, or to the battle when none is open. */
  private key(event: KeyboardEvent): void {
    if (this.leaving) return;
    switch (this.overlay.t) {
      case "pick": {
        const view = toPickView(this.run.state);
        const command = pickCommand(
          event,
          this.overlay.focus,
          view,
          this.time.now - this.overlay.openedAt,
        );
        if (command !== undefined) this.pick(command);
        return;
      }
      case "pause": {
        const step = pauseKey(event, this.overlay.panel);
        if (step !== undefined) this.pauseStep(step, true);
        return;
      }
      case "none": {
        const input = battleInput(event);
        if (input !== undefined) this.press(input);
        return;
      }
    }
  }

  /** Pointer and keyboard both land here, so the two cannot disagree about a move. */
  private press(input: BattleInput): void {
    if (this.leaving || this.overlay.t !== "none") return;
    if (input.t === "pause") {
      this.pause();
      return;
    }
    if (this.buffer.offer(input)) this.beat(input);
  }

  /** Opening the pause panel drops the held input. */
  private pause(): void {
    this.buffer.clear();
    this.overlay = { t: "pause", panel: openPause() };
    this.drawPause();
  }

  private pauseStep(step: PauseStep, keyboard: boolean): void {
    switch (step.t) {
      case "panel":
        this.overlay = { t: "pause", panel: step.panel };
        this.drawPause();
        if (keyboard) this.showRing(step.panel.focus);
        return;
      case "resume":
        this.closeOverlay();
        return;
      case "giveUp":
        // The run is discarded: Title starts with no start data.
        if (!this.giveUp()) return;
        this.leaving = true;
        this.closeOverlay();
        fadeTo(this, SceneKey.title);
        return;
    }
  }

  private drawPause(): void {
    if (this.overlay.t !== "pause") return;
    const view = toPauseView(this.overlay.panel);
    this.openOverlay();
    const cx = layout.designWidth / 2;
    const cy = layout.designHeight / 2;
    if (view.heading !== "") {
      this.overlayPart(
        addText(this, cx, cy - layout.tapMin * 2, view.heading, type.body),
      );
    }
    this.overlayButtons = view.buttons.map((button, index) =>
      addButton(this, {
        x: cx,
        y: cy + (index - 0.5) * (layout.tapMin + space.unit * 2),
        width: layout.buttonWidth,
        label: button.label,
        primary: index === view.focus,
        depth: OVERLAY_DEPTH,
        activate: () => {
          this.pauseStep(pauseActivate(button.action), false);
        },
      }),
    );
    this.ring.follow(this.focusBox(view.focus));
  }

  /** Opens the Pick for the pick the state holds; held input is dropped first. */
  private openPick(): void {
    this.buffer.clear();
    this.overlay = { t: "pick", openedAt: this.time.now, focus: 0 };
    this.drawPick();
  }

  private pick(command: PickCommand): void {
    if (this.overlay.t !== "pick") return;
    switch (command.t) {
      case "focus":
        this.overlay = { ...this.overlay, focus: command.index };
        this.showRing(command.index);
        return;
      case "reroll": {
        const rerolled = play(this.run, { t: "reroll" });
        if (rerolled === null) return;
        this.run = rerolled;
        this.drawPick();
        return;
      }
      case "take": {
        const taken = play(this.run, { t: "take", slot: command.slot });
        if (taken === null) return;
        this.run = taken;
        this.closeOverlay();
        this.draw(toBattleView(this.run.state));
        const { phase } = this.run.state;
        if (phase === "pick") this.openPick();
        else if (phase === "interlude" || phase === "over")
          this.finish(phase === "over");
        return;
      }
    }
  }

  private drawPick(): void {
    if (this.overlay.t !== "pick") return;
    const { openedAt } = this.overlay;
    const view = toPickView(this.run.state);
    const boxes = pickLayout(view.cards.length);
    this.openOverlay();
    this.overlayPart(
      addText(this, boxes.heading.x, boxes.heading.y, view.heading, type.heading),
    );
    const tap = (command: Exclude<PickCommand, { readonly t: "focus" }>): void => {
      const accepted = pickTap(command, view, this.time.now - openedAt);
      if (accepted !== undefined) this.pick(accepted);
    };
    this.overlayButtons = view.cards.map((card, slot) => {
      const box = boxes.cards[slot] ?? boxes.reroll;
      const head = card.tag === "" ? card.name : `${card.tag}  ${card.name}`;
      return addButton(this, {
        ...box,
        label: `${head}\n${card.detail}`,
        depth: OVERLAY_DEPTH,
        activate: () => {
          tap({ t: "take", slot });
        },
      });
    });
    this.overlayParts.push(
      addButton(this, {
        ...boxes.reroll,
        label: view.reroll.label,
        textSize: type.caption,
        muted: !view.reroll.enabled,
        depth: OVERLAY_DEPTH,
        activate: () => {
          tap({ t: "reroll" });
        },
      }),
    );
    this.ring.follow(this.focusBox(this.overlay.focus));
  }

  /** Clears what an overlay drew and dims the battle under a zone that takes every tap. */
  private openOverlay(): void {
    this.clearOverlay();
    const dim = this.add
      .graphics()
      .setDepth(OVERLAY_DEPTH)
      .fillStyle(colors.bg.hex, DIM_ALPHA)
      .fillRect(0, 0, layout.designWidth, layout.designHeight);
    const blocker = this.add
      .zone(
        layout.designWidth / 2,
        layout.designHeight / 2,
        layout.designWidth,
        layout.designHeight,
      )
      .setDepth(OVERLAY_DEPTH)
      .setInteractive();
    this.overlayParts.push(dim, blocker);
  }

  private overlayPart(text: Phaser.GameObjects.Text): void {
    this.overlayParts.push(text.setDepth(OVERLAY_DEPTH));
  }

  private clearOverlay(): void {
    for (const part of [...this.overlayParts, ...this.overlayButtons]) part.destroy();
    this.overlayParts = [];
    this.overlayButtons = [];
    this.ring.hide();
  }

  private closeOverlay(): void {
    this.clearOverlay();
    this.overlay = { t: "none" };
  }

  private focusBox(
    index: number,
  ): Button | { x: number; y: number; width: number; height: number } {
    return this.overlayButtons[index] ?? { x: 0, y: 0, width: 0, height: 0 };
  }

  private showRing(index: number): void {
    const button = this.overlayButtons[index];
    if (button !== undefined) this.ring.show(button);
  }

  private beat(move: BattleMove): void {
    const before = this.run;
    const played = play(before, move);
    // A move the state refuses does nothing visible and spends no beat.
    if (played === null) return;
    this.run = played;
    this.hint = hintAfter(this.platform.storage, GAME_SLUG, this.hint, move);
    this.hintLine.setText(hintText(this.hint));
    this.buffer.begin();
    const drawn = this.view;
    this.draw(toBattleView(this.run.state));
    this.animate(toBeatView(before.state, played.state), drawn);

    const { phase } = this.run.state;
    if (phase === "interlude" || phase === "over") {
      this.finish(phase === "over");
      return;
    }
    // A pick opens as the beat lands and takes the input from there: what is
    // pressed during this beat is routed to the overlay, never held for the battle.
    if (phase === "pick") this.openPick();
    this.time.delayedCall(BEAT_MS, () => {
      const held = this.buffer.end();
      if (held !== undefined && !this.leaving && this.overlay.t === "none")
        this.beat(held);
    });
  }

  /** Redraws everything a beat can change except where the units stand, which `animate` moves. */
  private draw(view: BattleView): void {
    this.view = view;
    this.score.setText(view.score);
    if (this.mirror) this.mirror.textContent = String(beatCount(this.run));

    this.announcements.clear();
    view.cells.forEach((cell, index) => {
      const digit = this.digits[index];
      digit?.setText(cell.announce?.digit ?? "");
      if (cell.announce === null) return;
      this.announcements.lineStyle(space.outline, colors.danger.hex);
      this.strokeInside(this.announcements, {
        x: cell.x + space.outline,
        y: cell.y + space.outline,
        width: cell.width - space.outline * 2,
        height: cell.height - space.outline * 2,
      });
      if (!cell.announce.hatched) return;
      this.announcements.lineStyle(space.outline / 2, colors.danger.hex);
      for (const line of hatchLines(cell, space.unit * 2)) {
        this.announcements.lineBetween(line.x1, line.y1, line.x2, line.y2);
      }
    });

    this.enemies.forEach((unit, index) => {
      const enemy = view.enemies.find((candidate) => candidate.index === index);
      unit.body.setVisible(enemy !== undefined);
      if (enemy !== undefined) this.drawEnemy(unit, enemy);
    });

    this.health.setText(view.health.label);
    this.spirit.setText(view.spirit.label);
    this.charge.setText(view.charge);
    this.gauges.clear();
    this.drawBar(hud.health.bar, view.health.ratio, colors.health.hex);
    this.drawBar(hud.spirit.bar, view.spirit.ratio, colors.accent.hex);

    view.slots.forEach((slot, index) => {
      const text = this.slots[index];
      if (text === undefined) return;
      const { y, height } = slot.rect;
      text.label
        .setText(slot.label)
        .setColor(slot.empty ? colors.textMuted.css : colors.text.css)
        .setY(slot.detail === "" ? y + height / 2 : y + space.unit * 2);
      text.detail.setText(slot.detail);
    });

    if (view.parry !== this.parryLit) {
      this.parryLit = view.parry;
      this.parry.setPrimary(view.parry);
    }
  }

  private drawEnemy(unit: EnemyUnit, enemy: EnemyView): void {
    unit.mark.setText(enemy.mark);
    unit.intent.setText(enemy.intent);
    const left = -ENEMY_BAR_WIDTH / 2;
    unit.bar
      .clear()
      .fillStyle(colors.enemyBar.hex)
      .fillRect(
        left,
        EDGE_OFFSET,
        (ENEMY_BAR_WIDTH * enemy.health) / enemy.healthMax,
        space.unit,
      );
  }

  private drawBar(bar: Rect, ratio: number, fill: number): void {
    this.gauges
      .fillStyle(fill)
      .fillRect(bar.x, bar.y, bar.width * ratio, bar.height)
      .lineStyle(space.outline / 2, colors.controlBorder.hex)
      .strokeRect(bar.x, bar.y, bar.width, bar.height);
  }

  /** Strokes a rectangle with the line inside its edge. */
  private strokeInside(graphics: Phaser.GameObjects.Graphics, rect: Rect): void {
    const inset = space.outline / 2;
    graphics.strokeRect(
      rect.x + inset,
      rect.y + inset,
      rect.width - space.outline,
      rect.height - space.outline,
    );
  }

  /** Tweens the units a beat moved, from where `before` drew them. */
  private animate(beat: BeatView, before: BattleView): void {
    this.tweens.killTweensOf([this.player, ...this.enemies.map((unit) => unit.body)]);
    this.player.setPosition(before.player.x, before.player.y);
    for (const enemy of before.enemies) {
      this.enemies[enemy.index]?.body.setPosition(enemy.x, enemy.y);
    }
    if (beat.player !== null) {
      this.tweens.add({
        targets: this.player,
        x: beat.player.to.x,
        y: beat.player.to.y,
        duration: motion.playerMs,
        ease: motion.playerEase,
      });
    }
    for (const step of beat.enemySteps) {
      const unit = this.enemies[step.enemy];
      if (unit === undefined) continue;
      this.tweens.add({
        targets: unit.body,
        x: step.to.x,
        y: step.to.y,
        delay: motion.enemyDelayMs,
        duration: motion.enemyMs,
        ease: motion.playerEase,
      });
    }
    this.feedback(beat);
  }

  /**
   * Shows a beat's flashes, numbers and shake. Each is an object of its own at
   * the hit's cell, never a tween of a unit, so the next beat's
   * `killTweensOf` cannot cut it short.
   */
  private feedback(beat: BeatView): void {
    const plan = planFeedback(beat, {
      now: this.time.now,
      reducedMotion: prefersReducedMotion(),
      flashLog: this.flashLog,
    });
    this.flashLog = plan.flashLog;
    for (const flash of plan.flashes) this.flash(flash);
    for (const number of plan.numbers) this.floatNumber(number);
    const { shake } = plan;
    if (shake !== null) {
      this.time.delayedCall(shake.delayMs, () => {
        const camera = this.cameras.main;
        camera.shake(
          shake.durationMs,
          new Phaser.Math.Vector2(shake.px / camera.width, shake.px / camera.height),
        );
      });
    }
  }

  private flash(flash: FlashView): void {
    const size = flash.target === "player" ? PLAYER_SIZE : ENEMY_SIZE;
    const cover = this.add
      .graphics({ x: flash.at.x, y: flash.at.y })
      .setDepth(FLASH_DEPTH)
      .setVisible(false)
      .fillStyle(colors.text.hex)
      .fillRect(-size / 2, -size / 2, size, size);
    this.time.delayedCall(flash.delayMs, () => {
      cover.setVisible(true);
      this.time.delayedCall(flash.durationMs, () => {
        cover.destroy();
      });
    });
  }

  private floatNumber(number: FloatingNumberView): void {
    const text = addText(this, number.from.x, number.from.y, number.text, type.body)
      .setOrigin(number.originX, 0.5)
      .setDepth(NUMBER_DEPTH)
      .setAlpha(0);
    this.tweens.add({
      targets: text,
      x: number.to.x,
      y: number.to.y,
      alpha: { from: 1, to: 0 },
      delay: number.delayMs,
      duration: number.durationMs,
      onComplete: () => {
        text.destroy();
      },
    });
  }

  /** The battle ended: a pause on the final board, then Interlude, or Result when the run is over. */
  private finish(over: boolean): void {
    this.leaving = true;
    this.buffer.clear();
    if (over) delete document.body.dataset["scene"];
    const finished = this.run;
    this.time.delayedCall(layout.resultPauseMs, () => {
      if (over) this.platform.gameplayStop();
      fadeTo(this, over ? SceneKey.result : SceneKey.interlude, finished);
    });
  }
}
