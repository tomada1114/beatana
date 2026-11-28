import { strings } from "../strings/ja.js";
import { motion, space, type } from "../theme/tokens.js";

import { hud, type Point } from "./battle-layout.js";
import type { BeatView, HitCause, HitView } from "./beat-view.js";

const SECOND_MS = 1000;

/** A white flash over a unit a hit struck. */
export interface FlashView {
  readonly target: HitView["target"];
  /** The enemy flashed, an index in `State.enemies`; for the player, the attacker. */
  readonly enemy: number;
  readonly at: Point;
  /** From the start of the beat. */
  readonly delayMs: number;
  readonly durationMs: number;
}

/** A number that moves from `from` to `to` while it fades out; it never takes input. */
export interface FloatingNumberView {
  readonly text: string;
  readonly from: Point;
  readonly to: Point;
  /** 0.5 centres the text on `from`; 1 ends it there. */
  readonly originX: 0.5 | 1;
  readonly delayMs: number;
  readonly durationMs: number;
}

/** A camera shake. */
export interface ShakeView {
  readonly delayMs: number;
  readonly durationMs: number;
  readonly px: number;
}

/**
 * When each element last flashed, in scene time, keyed by element; the
 * scene keeps it from one beat to the next.
 */
export type FlashLog = ReadonlyMap<string, readonly number[]>;

/** What {@link planFeedback} plans from. */
export interface FeedbackOptions {
  /** The scene time the beat starts at. */
  readonly now: number;
  /** Whether the player asked for reduced motion: no flash and no shake then. */
  readonly reducedMotion: boolean;
  /** The flashes earlier beats showed. */
  readonly flashLog: FlashLog;
}

/** The feedback one beat shows, and the flash log to plan the next beat with. */
export interface FeedbackPlan {
  readonly flashes: readonly FlashView[];
  readonly numbers: readonly FloatingNumberView[];
  readonly shake: ShakeView | null;
  readonly flashLog: FlashLog;
}

/** The player's strike lands with the player's action; everything else with the enemies'. */
function delayOf(cause: HitCause): number {
  switch (cause) {
    case "strike":
    case "full":
      return 0;
    case "counter":
    case "sub":
    case "attack":
      return motion.enemyDelayMs;
  }
}

function shakes(cause: HitCause): boolean {
  switch (cause) {
    case "full":
    case "counter":
    case "attack":
      return true;
    case "strike":
    case "sub":
      return false;
  }
}

function keyOf(hit: HitView): string {
  return hit.target === "player" ? "player" : `enemy ${String(hit.enemy)}`;
}

/**
 * Plans the feedback of one beat: a flash and a rising damage number for
 * every hit, a shake for a full-charge hit, a parry counter or a hit on the
 * player, and "+n" beside the spirit gauge.
 *
 * @remarks
 * An element flashes once for the hits it takes at the same moment, and a
 * flash that would make it flash more than `motion.flashesPerSecondMax`
 * times in a second is dropped; its number still shows. Under reduced motion
 * only the numbers are planned.
 */
export function planFeedback(beat: BeatView, options: FeedbackOptions): FeedbackPlan {
  const { now, reducedMotion } = options;
  const flashLog = new Map(options.flashLog);
  const flashes: FlashView[] = [];
  const numbers: FloatingNumberView[] = [];
  const stacked = new Map<string, number>();
  let shake: ShakeView | null = null;

  for (const hit of beat.hits) {
    const key = keyOf(hit);
    const delayMs = delayOf(hit.cause);
    const level = stacked.get(key) ?? 0;
    stacked.set(key, level + 1);
    const from = { x: hit.at.x, y: hit.at.y - level * type.body };
    numbers.push({
      text: String(hit.damage),
      from,
      to: { x: from.x, y: from.y - motion.damageRisePx },
      originX: 0.5,
      delayMs,
      durationMs: motion.damageNumberMs,
    });
    if (reducedMotion) continue;

    const shownAt = now + delayMs;
    const recent = (flashLog.get(key) ?? []).filter(
      (time) => time > shownAt - SECOND_MS,
    );
    if (!recent.includes(shownAt) && recent.length < motion.flashesPerSecondMax) {
      flashLog.set(key, [...recent, shownAt]);
      flashes.push({
        target: hit.target,
        enemy: hit.enemy,
        at: hit.at,
        delayMs,
        durationMs: motion.flashMs,
      });
    }
    if (shake === null && shakes(hit.cause)) {
      shake = { delayMs, durationMs: motion.shakeMs, px: motion.shakePx };
    }
  }

  if (beat.spirit > 0) {
    const beside = { x: hud.spirit.bar.x - space.unit, y: hud.spirit.y };
    numbers.push({
      text: strings.spiritGain(beat.spirit),
      from: beside,
      to: beside,
      originX: 1,
      delayMs: 0,
      durationMs: motion.damageNumberMs,
    });
  }

  return { flashes, numbers, shake, flashLog };
}

/** How long a scene fade lasts: a cut, 0 ms, under reduced motion. */
export function sceneFadeMs(reducedMotion: boolean): number {
  return reducedMotion ? 0 : motion.sceneFadeMs;
}
