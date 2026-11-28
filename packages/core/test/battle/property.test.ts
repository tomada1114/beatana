import { describe, expect, it } from "vitest";

import { InvalidMoveError, createPrng, seedFrom, type Prng } from "../../src/index.js";
import {
  BATTLE_CONFIG,
  applyMove,
  canApply,
  createBattle,
  type AnnouncedAttack,
  type EnemyKind,
  type EnemySpawn,
  type Move,
  type State,
} from "../../src/battle/index.js";
import { thrownBy } from "../thrown-by.js";

const SEEDS = Array.from({ length: 300 }, (_unused, seed) => seed);

// Long enough for a random player to fall or win in most battles; a battle
// still running at the cap has been checked beat by beat all the same.
const BEAT_CAP = 150;

const KINDS: readonly EnemyKind[] = [
  "spearman",
  "archer",
  "thrower",
  "charger",
  "boss",
];

// Strike and parry are listed twice, so a random player fights back often
// enough for battles to be won and attacks to be parried.
const MOVES: readonly Move[] = [
  { t: "move", dir: "up" },
  { t: "move", dir: "down" },
  { t: "move", dir: "forward" },
  { t: "move", dir: "back" },
  { t: "strike" },
  { t: "strike" },
  { t: "charge" },
  { t: "parry" },
  { t: "parry" },
  { t: "wait" },
];

function pick<T>(prng: Prng, items: readonly T[]): T[] {
  const index = prng.nextInt(items.length);
  return items.slice(index, index + 1);
}

// One to three enemies of any kind on distinct cells of the enemy territory,
// drawn from a generator of the test's own.
function lineupOf(prng: Prng): EnemySpawn[] {
  const cells = [5, 6, 7].flatMap((col) => [1, 2, 3].map((row) => ({ col, row })));
  const lineup: EnemySpawn[] = [];
  const size = 1 + prng.nextInt(3);
  for (let drawn = 0; drawn < size; drawn += 1) {
    const [cell] = cells.splice(prng.nextInt(cells.length), 1);
    for (const kind of pick(prng, KINDS)) {
      lineup.push({ kind, col: cell?.col ?? 0, row: cell?.row ?? 0 });
    }
  }
  return lineup;
}

function attacksOf(state: State, enemy: number): AnnouncedAttack[] {
  return (state.enemies[enemy]?.announced ?? []).flatMap((announced) =>
    announced.t === "attack" ? [announced] : [],
  );
}

interface Played {
  readonly start: State;
  readonly end: State;
  readonly moves: readonly Move[];
  /** Health the player lost to attacks over the battle. */
  readonly damageTaken: number;
  readonly parries: number;
}

// Plays one battle with random legal moves, checking every beat as it goes.
function playChecked(seed: number): Played {
  const prng = createPrng(seedFrom("battle:" + String(seed)));
  const start = createBattle(BATTLE_CONFIG, {
    health: 10,
    enemies: lineupOf(prng),
    enemyStream: createPrng(seed).state(),
  });
  const moves: Move[] = [];
  let state = start;
  let damageTaken = 0;
  let parries = 0;

  while (state.phase === "battle" && moves.length < BEAT_CAP) {
    const before = state;
    const frozen = JSON.stringify(before);
    for (const refused of MOVES.filter((move) => !canApply(before, move))) {
      expect(thrownBy(() => applyMove(before, refused))).toBeInstanceOf(
        InvalidMoveError,
      );
    }
    const [move] = pick(
      prng,
      MOVES.filter((each) => canApply(before, each)),
    );
    if (move === undefined) {
      throw new Error("a battle state must accept at least one move");
    }

    const after = applyMove(before, move);

    expect(JSON.stringify(before)).toBe(frozen);
    expect(JSON.parse(JSON.stringify(after))).toStrictEqual(after);

    // REQ-003: whatever lands was in the state, one beat from landing, before
    // the player chose this move.
    let hits = 0;
    for (const event of after.lastBeat) {
      if (event.t === "land") {
        expect(attacksOf(before, event.enemy)).toContainEqual({
          t: "attack",
          attack: event.attack,
          cells: event.cells,
          beats: 1,
          damage: BATTLE_CONFIG.attacks[event.attack].damage,
        });
      }
      if (event.t === "hit" && event.target === "player") {
        const sources = attacksOf(before, event.enemy).filter(
          (announced) =>
            announced.beats === 1 &&
            announced.damage === event.damage &&
            announced.cells.some(
              (cell) => cell.col === after.player.col && cell.row === after.player.row,
            ),
        );
        expect(sources.length).toBeGreaterThanOrEqual(1);
        hits += event.damage;
      }
      if (event.t === "parry") {
        parries += 1;
      }
    }
    // No damage without a hit event, and so none without an announcement.
    expect(before.player.health - after.player.health).toBe(
      Math.min(before.player.health, hits),
    );
    damageTaken += before.player.health - after.player.health;

    // Whatever is announced now was announced before with one more beat to go,
    // or was announced this beat at least one beat ahead.
    for (const [index] of after.enemies.entries()) {
      for (const announced of attacksOf(after, index)) {
        expect(announced.beats).toBeGreaterThanOrEqual(1);
        const carried = attacksOf(before, index).some(
          (earlier) =>
            earlier.beats === announced.beats + 1 &&
            JSON.stringify(earlier.cells) === JSON.stringify(announced.cells),
        );
        const fresh = after.lastBeat.some(
          (event) =>
            event.t === "announce" &&
            event.enemy === index &&
            event.beats === announced.beats &&
            JSON.stringify(event.cells) === JSON.stringify(announced.cells),
        );
        expect(carried || fresh).toBe(true);
      }
    }

    // Standing enemies stay on distinct cells of their own territory.
    const standing = after.enemies.filter((enemy) => enemy.health > 0);
    const occupied = standing.map(
      (enemy) => String(enemy.col) + ":" + String(enemy.row),
    );
    expect(new Set(occupied).size).toBe(occupied.length);
    for (const enemy of standing) {
      expect(enemy.col).toBeGreaterThanOrEqual(5);
      expect(enemy.col).toBeLessThanOrEqual(7);
      expect(enemy.row).toBeGreaterThanOrEqual(1);
      expect(enemy.row).toBeLessThanOrEqual(3);
    }

    moves.push(move);
    state = after;
  }

  return { start, end: state, moves, damageTaken, parries };
}

describe("a battle played with random moves", () => {
  // Each case is named after its seed, so a failure reproduces from its name.
  it.each(SEEDS)("lands no damage that was not announced: seed %d", (seed) => {
    const played = playChecked(seed);

    expect(played.end.player.health).toBe(10 - played.damageTaken);
    expect(played.moves.length).toBeLessThanOrEqual(BEAT_CAP);
  });

  it.each(SEEDS.filter((seed) => seed % 10 === 0))(
    "replays to the same state from the same moves: seed %d",
    (seed) => {
      const played = playChecked(seed);

      const replayed = played.moves.reduce(
        (state, move) => applyMove(state, move),
        played.start,
      );

      expect(replayed).toStrictEqual(played.end);
    },
  );

  // A property that never meets an attack proves nothing, so the first 60
  // seeds must between them see each outcome the checks above are about.
  it("takes damage, parries, wins and loses somewhere in seeds 0 to 59", () => {
    const some = SEEDS.slice(0, 60).map((seed) => playChecked(seed));

    const ends = some.map((played) => played.end.phase);
    expect(some.filter((played) => played.damageTaken > 0).length).toBeGreaterThan(10);
    expect(some.filter((played) => played.parries > 0).length).toBeGreaterThan(10);
    expect(ends.filter((phase) => phase === "over").length).toBeGreaterThan(10);
    expect(ends.filter((phase) => phase === "interlude").length).toBeGreaterThan(10);
  });
});
