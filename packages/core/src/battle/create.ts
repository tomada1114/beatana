import { resumePrng } from "../prng.js";

import { isEnemyCell, sameCell } from "./board.js";
import type { AttackKind, BattleConfig, EnemyKind } from "./config.js";
import { cycleOf } from "./enemies.js";
import type { State } from "./state.js";
import type { Stream } from "./stream.js";

/** One enemy of a line-up: its kind and the cell it starts on. */
export interface EnemySpawn {
  readonly kind: EnemyKind;
  readonly col: number;
  readonly row: number;
}

/** What a battle starts from; the run supplies it. */
export interface BattleSetup {
  /** The health the player enters the battle with. */
  readonly health: number;
  /** The line-up: at least one enemy, on distinct cells of the enemy territory. */
  readonly enemies: readonly EnemySpawn[];
  /** Where the enemy stream stands; the state keeps a copy. */
  readonly enemyStream: Stream;
}

const FIRST_ATTACK: Readonly<Record<EnemyKind, AttackKind>> = {
  spearman: "thrust",
  archer: "mark",
  thrower: "blast",
  charger: "rush",
  boss: "thrust",
};

function isValidSpawn(
  config: BattleConfig,
  spawn: EnemySpawn,
  index: number,
  spawns: readonly EnemySpawn[],
): boolean {
  return (
    Object.hasOwn(config.enemies, spawn.kind) &&
    Number.isInteger(spawn.col) &&
    Number.isInteger(spawn.row) &&
    isEnemyCell(config, spawn) &&
    spawns.findIndex((other) => sameCell(other, spawn)) === index
  );
}

/**
 * Starts a battle: the player on the config's start cell with no charge, each
 * enemy at its kind's health with its first cycle ahead of it, and nothing
 * announced.
 *
 * @param config - The parameters the battle is played under; the state
 *   carries them.
 * @throws RangeError when `setup.health` is not an integer of at least 1, when
 *   there is no enemy, when an enemy has an unknown kind, stands outside the
 *   enemy territory, or shares its cell with another, or when
 *   `setup.enemyStream` is not a generator's four words.
 */
export function createBattle(config: BattleConfig, setup: BattleSetup): State {
  if (!Number.isInteger(setup.health) || setup.health < 1) {
    throw new RangeError("setup.health must be an integer of at least 1.");
  }
  if (
    setup.enemies.length === 0 ||
    !setup.enemies.every((spawn, index, spawns) =>
      isValidSpawn(config, spawn, index, spawns),
    )
  ) {
    throw new RangeError(
      "setup.enemies needs enemies of known kinds on distinct cells of the enemy territory.",
    );
  }
  return {
    phase: "battle",
    config,
    streams: { enemy: resumePrng(setup.enemyStream).state() },
    player: {
      col: config.player.startCol,
      row: config.player.startRow,
      health: setup.health,
      charge: 0,
    },
    enemies: setup.enemies.map(({ kind, col, row }) => {
      const fresh = {
        kind,
        health: config.enemies[kind].health,
        attack: FIRST_ATTACK[kind],
      };
      return { ...fresh, col, row, timer: cycleOf(config, fresh), announced: [] };
    }),
    lastBeat: [],
  };
}
