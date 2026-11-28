/**
 * The design tokens: the only place in `apps/web` that writes a colour, size,
 * radius, spacing, or duration. Values come from the design lock,
 * `.claude/skills/designing-ui/references/design-lock.md`.
 */

function color<const Hex extends number, const Css extends string>(hex: Hex, css: Css) {
  return { hex, css } as const;
}

/** Each colour as a `0xRRGGBB` number for Phaser and a `css` string for the DOM. */
export const colors = {
  bg: color(0x0c0c0e, "#0C0C0E"),
  surface: color(0x161619, "#161619"),
  surfaceRaised: color(0x1f1f23, "#1F1F23"),
  control: color(0x26262b, "#26262B"),
  controlBorder: color(0x6e6e77, "#6E6E77"),
  text: color(0xf2f1ef, "#F2F1EF"),
  textMuted: color(0x9c9ba3, "#9C9BA3"),
  accent: color(0xee3f2c, "#EE3F2C"),
  onAccent: color(0x140504, "#140504"),
  accentSoft: color(0x3a1710, "#3A1710"),
  onAccentSoft: color(0xffb4a3, "#FFB4A3"),
  danger: color(0xe8a93a, "#E8A93A"),
  health: color(0x47c27f, "#47C27F"),
  enemyBar: color(0xe4e3e0, "#E4E3E0"),
} as const;

/** The font stack and the type scale, in design pixels. */
export const type = {
  font: '"DotGothic16", "Hiragino Sans", "Noto Sans JP", sans-serif',
  title: 64,
  heading: 48,
  body: 32,
  caption: 24,
  cellDigit: 48,
} as const;

/** Corner radii, in design pixels: every shape is square. */
export const radius = {
  tile: 0,
  button: 0,
} as const;

/** The spacing unit and the outline width, in design pixels; every gap is a multiple of the unit. */
export const space = {
  unit: 8,
  outline: 4,
} as const;

/** Durations in milliseconds, distances in design pixels, and the action tween's easing. */
export const motion = {
  playerMs: 120,
  playerEase: "Cubic.easeOut",
  enemyMs: 120,
  /** Enemy and sub-weapon actions start this long after the player's. */
  enemyDelayMs: 80,
  flashMs: 60,
  /** No element flashes more often than this in any one second. */
  flashesPerSecondMax: 3,
  shakePx: 4,
  shakeMs: 120,
  damageNumberMs: 400,
  /** How far a damage number rises while it fades. */
  damageRisePx: 24,
  sceneFadeMs: 150,
  pickInputDelayMs: 250,
} as const;

/** Layout sizes, in design pixels of the 720×1280 frame unless noted. */
export const layout = {
  designWidth: 720,
  designHeight: 1280,
  tapMin: 88,
  focusRing: 4,
  focusOffset: 4,
  cellSize: 96,
  /** Integer only: 6 for 16 px sprites, 3 for 32 px. */
  spriteScale: 6,
  dpadArm: 96,
  actionButton: 120,
  /** Milliseconds before the next screen: a pause, not a transition. */
  resultPauseMs: 300,
  /** The board's left and right margin: seven cells and two margins fill the frame. */
  boardMargin: 24,
  /** Height of a build slot in Battle's HUD. */
  slotHeight: 56,
  /** Pitch of the HUD's health and spirit rows. */
  hudRow: 48,
  /** Width a HUD row keeps for its label, before the bar. */
  hudLabel: 240,
  /** Height of the health, spirit and loading bars. */
  barHeight: 16,
  /** Width of Boot's loading bar. */
  progressWidth: 400,
  /** Height of a weapon card on Weapon select. */
  cardHeight: 160,
  buttonWidth: 320,
  /** Width of Result's three buttons in one row. */
  rowButtonWidth: 176,
} as const;
