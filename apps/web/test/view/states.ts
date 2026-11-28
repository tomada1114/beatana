import * as core from "@beatana/core";

/** The start of battle 1 of seed 1 with the blade, with any field replaced. */
export function battleState(change: Partial<core.State> = {}): core.State {
  const start = core.applyMove(core.createGame(1, core.BEATANA_CONFIG), {
    t: "weapon",
    id: "blade",
  });
  return { ...start, ...change };
}

/** A spearman on column 6 of the middle row with nothing announced, with any field replaced. */
export function enemyOf(change: Partial<core.Enemy> = {}): core.Enemy {
  return {
    kind: "spearman",
    col: 6,
    row: 2,
    health: 6,
    attack: "thrust",
    timer: 3,
    announced: [],
    ...change,
  };
}

/** An announced attack on the given cells. */
export function attackOn(
  beats: number,
  ...cells: readonly (readonly [col: number, row: number])[]
): core.AnnouncedAttack {
  return {
    t: "attack",
    attack: "mark",
    cells: cells.map(([col, row]) => ({ col, row })),
    beats,
    damage: 1,
  };
}
