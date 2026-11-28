import * as Phaser from "phaser";

import { prefersReducedMotion } from "../platform/reduced-motion.js";
import { colors, layout, radius, space, type } from "../theme/tokens.js";
import { sceneFadeMs } from "../view/feedback.js";
import { channels, focusRect } from "../view/focus.js";
import { createFirstDelivery } from "../view/key-delivery.js";

/** A text style from the tokens. */
export function textStyle(
  size: number,
  fill: string = colors.text.css,
): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: type.font, fontSize: `${String(size)}px`, color: fill };
}

/** Adds a centred text object. */
export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  fill?: string,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, textStyle(size, fill)).setOrigin(0.5);
}

/** A control centred at `x`, `y`. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A tappable, keyboard-focusable button. */
export interface Button extends Box {
  readonly activate: () => void;
  /** Redraws the button as the primary one (accent) or a secondary one. */
  readonly setPrimary: (primary: boolean) => void;
  /** Removes what the button drew and its tap zone. */
  readonly destroy: () => void;
}

/** What `addButton` draws. */
export interface ButtonOptions {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  /** Defaults to `layout.tapMin`. */
  readonly height?: number;
  readonly label: string;
  /** The label's type size; defaults to `type.body`. */
  readonly textSize?: number;
  /** Whether it is the screen's one accent button; defaults to `false`. */
  readonly primary?: boolean;
  /** Draws the label in `textMuted`, for a control that does nothing now; defaults to `false`. */
  readonly muted?: boolean;
  /** The depth of everything it draws; defaults to 0. */
  readonly depth?: number;
  readonly activate: () => void;
}

/**
 * Draws a button of at least `layout.tapMin` in each direction and wires its
 * tap: the primary one filled in `accent`, any other in `control` with an
 * outline.
 */
export function addButton(scene: Phaser.Scene, options: ButtonOptions): Button {
  const { x, y, label, activate } = options;
  const width = Math.max(options.width, layout.tapMin);
  const height = Math.max(options.height ?? layout.tapMin, layout.tapMin);
  const body = scene.add.graphics();
  const text = addText(scene, x, y, label, options.textSize ?? type.body);
  const setPrimary = (primary: boolean): void => {
    body
      .clear()
      .fillStyle(primary ? colors.accent.hex : colors.control.hex)
      .fillRoundedRect(x - width / 2, y - height / 2, width, height, radius.button);
    if (!primary) {
      const inset = space.outline / 2;
      body
        .lineStyle(space.outline, colors.controlBorder.hex)
        .strokeRoundedRect(
          x - width / 2 + inset,
          y - height / 2 + inset,
          width - space.outline,
          height - space.outline,
          radius.button,
        );
    }
    const fill = options.muted === true ? colors.textMuted.css : colors.text.css;
    text.setColor(primary ? colors.onAccent.css : fill);
  };
  setPrimary(options.primary === true);
  const zone = scene.add.zone(x, y, width, height);
  onTap(zone, activate);
  const depth = options.depth ?? 0;
  body.setDepth(depth);
  text.setDepth(depth);
  zone.setDepth(depth);
  const destroy = (): void => {
    body.destroy();
    text.destroy();
    zone.destroy();
  };
  return { x, y, width, height, activate, setPrimary, destroy };
}

/**
 * Makes `zone` interactive and calls `activate` on a release only when the press
 * also started on it, so a drag that ends over the zone does not activate it.
 */
export function onTap(zone: Phaser.GameObjects.Zone, activate: () => void): void {
  let pressed = false;
  zone
    .setInteractive({ useHandCursor: true })
    .on(Phaser.Input.Events.POINTER_DOWN, () => {
      pressed = true;
    })
    .on(Phaser.Input.Events.POINTER_OUT, () => {
      pressed = false;
    })
    .on(Phaser.Input.Events.POINTER_UP, () => {
      if (!pressed) return;
      pressed = false;
      activate();
    });
}

/** Keys the scenes use that would otherwise scroll a host page around an iframe. */
export const CAPTURED_KEYS = "UP,DOWN,LEFT,RIGHT,SPACE";

/**
 * Calls `handle` once per DOM `keydown` while the scene runs. Register every
 * scene's key listener through this rather than `input.keyboard.on("keydown")`,
 * which repeats an event when another key arrives in the same frame.
 */
export function onKeyDown(
  scene: Phaser.Scene,
  handle: (event: KeyboardEvent) => void,
): void {
  const first = createFirstDelivery();
  scene.input.keyboard?.on(
    Phaser.Input.Keyboard.Events.ANY_KEY_DOWN,
    (event: KeyboardEvent) => {
      if (first(event)) handle(event);
    },
  );
}

/** Strokes the focus ring around a control: `accent`, `layout.focusOffset` outside it. */
export function strokeFocusRing(graphics: Phaser.GameObjects.Graphics, box: Box): void {
  const ring = focusRect(box.x, box.y, box.width, box.height);
  graphics
    .lineStyle(layout.focusRing, colors.accent.hex)
    .strokeRoundedRect(
      ring.x,
      ring.y,
      ring.width,
      ring.height,
      radius.button + layout.focusOffset,
    );
}

/**
 * The keyboard focus ring: hidden until a key is pressed, hidden again by a
 * pointer press.
 */
export class FocusRing {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private keyboardUsed = false;

  constructor(scene: Phaser.Scene, depth = 1) {
    this.graphics = scene.add.graphics().setDepth(depth);
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      this.keyboardUsed = false;
      this.graphics.clear();
    });
  }

  /** Records keyboard use and draws the ring around a control. */
  show(box: Box): void {
    this.keyboardUsed = true;
    this.graphics.clear();
    strokeFocusRing(this.graphics, box);
  }

  /** Draws the ring around `box` only while the keyboard is in use. */
  follow(box: Box): void {
    if (this.keyboardUsed) this.show(box);
  }

  /** Clears the ring, keeping whether the keyboard is in use. */
  hide(): void {
    this.graphics.clear();
  }
}

/**
 * Names the scene in `document.body.dataset.scene` while it runs, for the
 * browser tests; call it once the scene's input listeners are registered.
 */
export function markScene(scene: Phaser.Scene, name: string): void {
  document.body.dataset["scene"] = name;
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    if (document.body.dataset["scene"] === name) delete document.body.dataset["scene"];
  });
}

/** Fades the camera out to `bg`, then starts `key` with `data`; a cut under reduced motion. */
export function fadeTo(scene: Phaser.Scene, key: string, data?: object): void {
  const ms = sceneFadeMs(prefersReducedMotion());
  // A 0 ms camera fade is not relied on to report its end: a cut starts at once.
  if (ms === 0) {
    scene.scene.start(key, data);
    return;
  }
  const [r, g, b] = channels(colors.bg.hex);
  scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    scene.scene.start(key, data);
  });
  scene.cameras.main.fadeOut(ms, r, g, b);
}

/** Fades the camera in from `bg` as a scene opens; a cut under reduced motion. */
export function fadeIn(scene: Phaser.Scene): void {
  const ms = sceneFadeMs(prefersReducedMotion());
  if (ms === 0) return;
  const [r, g, b] = channels(colors.bg.hex);
  scene.cameras.main.fadeIn(ms, r, g, b);
}
