import * as Phaser from "phaser";

import { GAME_TITLE } from "../game-info.js";
import { warn } from "../platform/diagnostics.js";
import { type Platform } from "../platform/platform.js";
import { strings } from "../strings/ja.js";
import { colors, layout, type } from "../theme/tokens.js";
import { bootStep } from "../view/boot-state.js";

import { SceneKey } from "./keys.js";
import { addText } from "./ui.js";

const FONT_KEY = "DotGothic16";

interface BootData {
  readonly retry?: boolean;
}

/** Loads the assets behind a progress bar, then opens Title. */
export class BootScene extends Phaser.Scene {
  private failed: string[] = [];
  private retrying = false;

  private readonly platform: Platform;

  constructor(platform: Platform) {
    super(SceneKey.boot);
    this.platform = platform;
  }

  init(data: BootData): void {
    this.failed = [];
    this.retrying = data.retry === true;
  }

  preload(): void {
    // A retry reruns the same preload; the portal already heard that loading started.
    if (!this.retrying) this.platform.loadingStart();
    const cx = layout.designWidth / 2;
    const cy = layout.designHeight / 2;
    addText(this, cx, cy - layout.tapMin, GAME_TITLE, type.title);
    const left = cx - layout.progressWidth / 2;
    this.add
      .rectangle(left, cy, layout.progressWidth, layout.barHeight, colors.surface.hex)
      .setOrigin(0, 0.5);
    const bar = this.add
      .rectangle(left, cy, layout.progressWidth, layout.barHeight, colors.accent.hex)
      .setOrigin(0, 0.5)
      .setScale(0, 1);
    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      bar.setScale(value, 1);
    });
    this.failed = [];
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      this.failed.push(file.key);
    });
    this.load.font(FONT_KEY, "assets/fonts/DotGothic16-Regular.ttf", "truetype");
  }

  create(): void {
    // Phaser's font loader only warns on a failed font and reports it complete, so
    // Boot checks that the face actually arrived.
    const fontLoaded = [...document.fonts].some(
      (face) =>
        face.family.replaceAll('"', "") === FONT_KEY && face.status === "loaded",
    );
    if (!fontLoaded && !this.failed.includes(FONT_KEY)) this.failed.push(FONT_KEY);
    const step = bootStep(this.failed);
    if (step.t === "title") {
      this.scene.start(SceneKey.title);
      return;
    }
    warn(step.warning);
    addText(
      this,
      layout.designWidth / 2,
      layout.designHeight / 2 + layout.tapMin,
      strings.loadFailed,
      type.body,
    );
    const retry = (): void => {
      this.scene.restart({ retry: true } satisfies BootData);
    };
    this.input.once(Phaser.Input.Events.POINTER_UP, retry);
    this.input.keyboard?.once("keydown-ENTER", retry);
    this.input.keyboard?.once("keydown-SPACE", retry);
  }
}
