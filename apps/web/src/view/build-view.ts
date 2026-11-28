import type * as core from "@beatana/core";

import { strings, type ItemId } from "../strings/ja.js";

/** One item of the build as a screen shows it. */
export interface BuildItemView {
  readonly id: ItemId;
  readonly name: string;
  /** The name with the level. */
  readonly label: string;
  /** One line on what the item does. */
  readonly description: string;
}

/** The build's items in the order screens list them: main weapon, sub-weapons, arts. */
export function buildItems(build: core.Build): BuildItemView[] {
  return [...build.main, ...build.subs, ...build.arts].map(({ id, level }) => ({
    id,
    name: strings.item[id],
    label: strings.itemLevel(strings.item[id], level),
    description: strings.itemDescription[id],
  }));
}

/** The build on one line, each item with its level. */
export function buildLine(build: core.Build): string {
  return buildItems(build)
    .map((item) => item.label)
    .join(strings.buildSeparator);
}
