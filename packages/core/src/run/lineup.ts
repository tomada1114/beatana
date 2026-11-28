import { isEnemyCell } from "../battle/board.js";
import type { EnemySpawn } from "../battle/create.js";
import type { Cell } from "../battle/state.js";
import type { Prng } from "../prng.js";

import type { RunConfig } from "./config.js";

/** The cells of the enemy territory, column by column from the neutral side. */
export function enemyCells(config: RunConfig): Cell[] {
  const { columns, rows } = config.board;
  return Array.from({ length: columns }, (_unused, index) => index + 1)
    .flatMap((col) =>
      Array.from({ length: rows }, (_unused, index) => ({ col, row: index + 1 })),
    )
    .filter((cell) => isEnemyCell(config, cell));
}

/**
 * Draws every battle's line-up: the regular battles in order, then the boss
 * alone.
 *
 * @remarks
 * The order of draws is part of the rules: battle by battle, each enemy
 * drawing its kind and then its cell among the ones still free; the boss draws
 * only its cell.
 */
export function drawLineups(prng: Prng, config: RunConfig): EnemySpawn[][] {
  const { sizes, regulars } = config.run;
  const cells = enemyCells(config);
  const battles = sizes.map((size) => {
    const free = [...cells];
    const lineup: EnemySpawn[] = [];
    for (let drawn = 0; drawn < size; drawn += 1) {
      const kind = prng.nextInt(regulars.length);
      const cell = prng.nextInt(free.length);
      lineup.push(
        ...regulars
          .slice(kind, kind + 1)
          .flatMap((drawnKind) =>
            free.splice(cell, 1).map((spawn) => ({ kind: drawnKind, ...spawn })),
          ),
      );
    }
    return lineup;
  });
  const boss = prng.nextInt(cells.length);
  return [
    ...battles,
    cells.slice(boss, boss + 1).map((spawn) => ({ kind: "boss" as const, ...spawn })),
  ];
}
