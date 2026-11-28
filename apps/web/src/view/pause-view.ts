import { type Platform } from "../platform/platform.js";
import { strings } from "../strings/ja.js";

import { moveFocus } from "./focus.js";

/** The pause panel: its buttons, or the give-up question, and which button has focus. */
export interface PausePanel {
  readonly confirming: boolean;
  readonly focus: number;
}

/** What a pause panel button does. */
export type PauseAction = "resume" | "giveUp" | "yes" | "no";

/** What the panel asks of Battle after an input. */
export type PauseStep =
  | { readonly t: "panel"; readonly panel: PausePanel }
  | { readonly t: "resume" }
  | { readonly t: "giveUp" };

/** What the panel draws. */
export interface PauseView {
  /** The give-up question; empty on the first panel. */
  readonly heading: string;
  readonly buttons: readonly { readonly label: string; readonly action: PauseAction }[];
  readonly focus: number;
}

/** The panel as it opens: Resume focused. */
export function openPause(): PausePanel {
  return { confirming: false, focus: 0 };
}

/** Maps the panel to what it draws. */
export function toPauseView(panel: PausePanel): PauseView {
  return panel.confirming
    ? {
        heading: strings.giveUpQuestion,
        buttons: [
          { label: strings.yes, action: "yes" },
          { label: strings.no, action: "no" },
        ],
        focus: panel.focus,
      }
    : {
        heading: "",
        buttons: [
          { label: strings.resume, action: "resume" },
          { label: strings.giveUp, action: "giveUp" },
        ],
        focus: panel.focus,
      };
}

// The question opens on No and No returns to Give up, so a stray Enter never
// gives the run up.
const ASKING: PausePanel = { confirming: true, focus: 1 };
const ASKED: PausePanel = { confirming: false, focus: 1 };

/** What a button press does. */
export function pauseActivate(action: PauseAction): PauseStep {
  switch (action) {
    case "resume":
      return { t: "resume" };
    case "giveUp":
      return { t: "panel", panel: ASKING };
    case "yes":
      return { t: "giveUp" };
    case "no":
      return { t: "panel", panel: ASKED };
  }
}

/**
 * Maps a key press on the panel: Up/Down move the focus, Enter or Space press
 * the focused button, Esc resumes, or steps back from the question.
 *
 * @returns `undefined` for any other key and for an auto-repeat.
 */
export function pauseKey(
  event: { readonly code: string; readonly repeat: boolean },
  panel: PausePanel,
): PauseStep | undefined {
  if (event.repeat) return undefined;
  const { buttons } = toPauseView(panel);
  switch (event.code) {
    case "ArrowUp":
    case "ArrowDown": {
      const delta = event.code === "ArrowUp" ? -1 : 1;
      return {
        t: "panel",
        panel: { ...panel, focus: moveFocus(panel.focus, delta, buttons.length) },
      };
    }
    case "Enter":
    case "NumpadEnter":
    case "Space": {
      const button = buttons[panel.focus];
      return button === undefined ? undefined : pauseActivate(button.action);
    }
    case "Escape":
      return panel.confirming ? { t: "panel", panel: ASKED } : { t: "resume" };
    default:
      return undefined;
  }
}

/**
 * Gives the run up at most once: the first call fires `gameplayStop` and
 * returns `true`, so Battle leaves for Title; every later call does nothing.
 */
export function giveUpOnce(platform: Pick<Platform, "gameplayStop">): () => boolean {
  let done = false;
  return () => {
    if (done) return false;
    done = true;
    platform.gameplayStop();
    return true;
  };
}
