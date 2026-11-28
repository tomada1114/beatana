import { createPrng } from "../../src/index.js";
import {
  BATTLE_CONFIG,
  type AnnouncedAttack,
  type AttackKind,
  type BattleConfig,
  type Cell,
  type Enemy,
  type EnemyKind,
  type Phase,
  type Player,
  type State,
  type Stream,
} from "../../src/battle/index.js";

/**
 * Where the generator of `seed` stands after `drawn` values: the stream a
 * test expects, counted along the sequences prng.test.ts freezes.
 */
export function streamAt(seed: number, drawn: number): Stream {
  const prng = createPrng(seed);
  for (let count = 0; count < drawn; count += 1) {
    prng.nextU32();
  }
  return prng.state();
}

// What requirements §3.3 gives each kind as a battle starts, spelled out so a
// hand-built state does not depend on createBattle.
const FRESH: Record<EnemyKind, Pick<Enemy, "health" | "attack" | "timer">> = {
  spearman: { health: 6, attack: "thrust", timer: 3 },
  archer: { health: 6, attack: "mark", timer: 2 },
  thrower: { health: 8, attack: "blast", timer: 4 },
  charger: { health: 10, attack: "rush", timer: 1 },
  boss: { health: 30, attack: "thrust", timer: 3 },
};

/** An enemy as a battle starts it, with any field replaced. */
export function enemyOf(
  kind: EnemyKind,
  col: number,
  row: number,
  change: Partial<Enemy> = {},
): Enemy {
  return { kind, col, row, ...FRESH[kind], announced: [], ...change };
}

// Requirements §3.3 leaves the damage of each attack open; these are the
// config's starting values, restated so a test names what it expects.
const DAMAGE: Record<AttackKind, number> = { thrust: 2, mark: 1, blast: 3, rush: 2 };

/** The cells of one row from `fromCol` back to column 1, as a thrust lists them. */
export function rowCells(row: number, fromCol: number): Cell[] {
  return Array.from({ length: fromCol }, (_unused, index) => ({
    col: fromCol - index,
    row,
  }));
}

/** An attack as an enemy holds it between its announcement and its landing. */
export function attackOf(
  attack: AttackKind,
  cells: readonly Cell[],
  beats: number,
): AnnouncedAttack {
  return { t: "attack", attack, cells, beats, damage: DAMAGE[attack] };
}

/** What a hand-built state replaces in the default one. */
export interface StateChange {
  readonly phase?: Phase;
  readonly config?: BattleConfig;
  /**
   * The seed the enemy stream is named by. The stream stands one value into
   * that seed's sequence, so a beat's draws are the values after the first.
   */
  readonly stream?: number;
  readonly player?: Partial<Player>;
  readonly enemies?: readonly Enemy[];
  readonly lastBeat?: State["lastBeat"];
}

/** A battle state built by hand: the player at column 2, row 2, with 10 health. */
export function stateOf(change: StateChange = {}): State {
  return {
    phase: change.phase ?? "battle",
    config: change.config ?? BATTLE_CONFIG,
    streams: { enemy: streamAt(change.stream ?? 0, 1) },
    player: { col: 2, row: 2, health: 10, charge: 0, ...change.player },
    enemies: change.enemies ?? [enemyOf("spearman", 5, 2)],
    lastBeat: change.lastBeat ?? [],
  };
}

/** Every leaf of a JSON value, however deep. */
export function leaves(value: unknown): unknown[] {
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap((inner) => leaves(inner));
  }
  return [value];
}
