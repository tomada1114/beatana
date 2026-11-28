import { type Direction } from "@beatana/core";
import * as Phaser from "phaser";

import { type Platform } from "../platform/platform.js";
import { beatCount, play, takeFirstOptions, type Run } from "../run/run.js";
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

import { SceneKey } from "./keys.js";
import {
  CAPTURED_KEYS,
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
  }

  create(): void {
    fadeIn(this);
    const view = toBattleView(this.run.state);
    this.createBoard(view);
    this.createHud(view);
    this.createControls();
    this.mirror = document.getElementById("debug-moves");

    this.input.keyboard?.addCapture(CAPTURED_KEYS);
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => {
      const input = battleInput(event);
      if (input !== undefined) this.press(input);
    });
    markScene(this, SceneKey.battle);

    this.draw(view);
    if (this.run.state.battle === 1) this.platform.gameplayStart();
  }

  private createBoard(view: BattleView): void {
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

  /** Pointer and keyboard both land here, so the two cannot disagree about a move. */
  private press(input: BattleInput): void {
    if (this.leaving) return;
    if (input.t === "pause") {
      this.pause();
      return;
    }
    if (this.buffer.offer(input)) this.beat(input);
  }

  /** Opening the pause panel drops the held input; the panel itself is not drawn yet. */
  private pause(): void {
    this.buffer.clear();
  }

  private beat(move: BattleMove): void {
    const before = this.run;
    const played = play(before, move);
    // A move the state refuses does nothing visible and spends no beat.
    if (played === null) return;
    const pickOpened = played.state.phase === "pick";
    this.run = takeFirstOptions(played);
    this.buffer.begin();
    const drawn = this.view;
    this.draw(toBattleView(this.run.state));
    this.animate(toBeatView(before.state, played.state), drawn);

    const { phase } = this.run.state;
    if (phase === "interlude" || phase === "over") {
      this.finish(phase === "over");
      return;
    }
    this.time.delayedCall(BEAT_MS, () => {
      // A pick opens between beats and takes the input from there: what was
      // pressed during this beat is not played into the battle after it.
      if (pickOpened) this.buffer.clear();
      const held = this.buffer.end();
      if (held !== undefined && !this.leaving) this.beat(held);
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
