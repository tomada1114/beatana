import { GAME_TITLE } from "../game-info.js";
import { strings } from "../strings/ja.js";

/** The kinds of asset the credits file lists, in the order Credits shows them. */
export const CREDIT_KINDS = ["sprite", "font"] as const;

/** A kind of asset. */
export type CreditKind = (typeof CREDIT_KINDS)[number];

/** One entry of `apps/web/src/credits/credits.json`. */
export interface CreditEntry {
  readonly kind: CreditKind;
  readonly name: string;
  readonly author: string;
  readonly source: string;
  readonly licence: string;
  /** The date the licence was read, `YYYY-MM-DD`. */
  readonly read: string;
}

/** Thrown by `parseCredits` for a malformed credits file. */
export class CreditsError extends Error {
  readonly code = "ERR_INVALID_CREDITS" as const;
  /** The field that is wrong: `entries`, `entry`, or an entry's field name. */
  readonly field: string;

  constructor(field: string) {
    super(`credits.json: invalid ${field}`);
    this.name = "CreditsError";
    this.field = field;
  }
}

function isKind(value: unknown): value is CreditKind {
  return CREDIT_KINDS.some((kind) => kind === value);
}

/**
 * Checks the credits file's shape.
 *
 * @throws {CreditsError} when it is not an array of complete entries.
 */
export function parseCredits(raw: unknown): readonly CreditEntry[] {
  if (!Array.isArray(raw)) throw new CreditsError("entries");
  return raw.map((item: unknown): CreditEntry => {
    if (typeof item !== "object" || item === null) throw new CreditsError("entry");
    const record = item as Record<string, unknown>;
    const kind = record["kind"];
    if (!isKind(kind)) throw new CreditsError("kind");
    const text = (field: Exclude<keyof CreditEntry, "kind">): string => {
      const value = record[field];
      if (typeof value !== "string" || value === "") throw new CreditsError(field);
      return value;
    };
    return {
      kind,
      name: text("name"),
      author: text("author"),
      source: text("source"),
      licence: text("licence"),
      read: text("read"),
    };
  });
}

/** One line pair of the Credits list. */
export interface CreditLine {
  readonly title: string;
  readonly detail: string;
}

/** A heading and its entries. */
export interface CreditSection {
  readonly heading: string;
  readonly entries: readonly CreditLine[];
}

/** The year the game's code is credited to. */
export const CODE_YEAR = 2026;

/**
 * The Credits list: a section per kind that has an entry, sprites first, one
 * entry per asset, then the game's own code. A kind with no entry has no heading.
 */
export function toCreditsView(
  entries: readonly CreditEntry[],
): readonly CreditSection[] {
  const sections = CREDIT_KINDS.map((kind): CreditSection => ({
    heading: strings.creditsKind[kind],
    entries: entries
      .filter((entry) => entry.kind === kind)
      .map((entry) => ({
        title: `${entry.name} — ${entry.author}`,
        detail: `${entry.licence} · ${entry.source}`,
      })),
  })).filter((section) => section.entries.length > 0);
  return [
    ...sections,
    {
      heading: strings.creditsCode,
      entries: [{ title: `${GAME_TITLE}, ${String(CODE_YEAR)}`, detail: "" }],
    },
  ];
}

/** Scrolls the list by `delta`, clamped to its overflow past `viewHeight`. */
export function creditsScroll(
  offset: number,
  delta: number,
  contentHeight: number,
  viewHeight: number,
): number {
  const max = Math.max(0, contentHeight - viewHeight);
  return Math.min(Math.max(offset + delta, 0), max);
}
