import { describe, expect, it } from "vitest";

import { InvalidMoveError, RULES_VERSION } from "../../src/index.js";
import {
  BEATANA_CONFIG,
  applyMove,
  canApply,
  createGame,
  isOver,
  replay,
  score,
  type Move,
  type ReplayRecord,
  type State,
} from "../../src/run/index.js";
import { thrownBy } from "../thrown-by.js";

import { MOVE_CAP, playRun, type PlayedRun } from "./player.js";

const SEEDS = Array.from({ length: 300 }, (_unused, seed) => seed);

// A careful player wins every run, so the seeds take turns at being careless:
// between them the runs are won and lost, short and long.
function carelessness(seed: number): number {
  return [0, 25, 45, 60][seed % 4] ?? 0;
}

function played(seed: number): PlayedRun {
  return playRun(seed, carelessness(seed));
}

// Every kind of move, legal somewhere and refused elsewhere.
const CANDIDATES: readonly Move[] = [
  { t: "weapon", id: "blade" },
  { t: "weapon", id: "spear" },
  { t: "weapon", id: "shortblade" },
  { t: "move", dir: "up" },
  { t: "move", dir: "down" },
  { t: "move", dir: "forward" },
  { t: "move", dir: "back" },
  { t: "strike" },
  { t: "charge" },
  { t: "parry" },
  { t: "wait" },
  { t: "take", slot: 0 },
  { t: "take", slot: 1 },
  { t: "take", slot: 2 },
  { t: "take", slot: 3 },
  { t: "reroll" },
  { t: "continue" },
];

const BATTLE_MOVES = new Set(["move", "strike", "charge", "parry", "wait"]);

function spots(state: State): unknown[] {
  return state.enemies.map(({ kind, col, row }) => ({ kind, col, row }));
}

// The line-up each battle of a run started with, by battle number.
function battleStarts(run: PlayedRun): Map<number, unknown[]> {
  const starts = new Map<number, unknown[]>();
  for (const [index, move] of run.moves.entries()) {
    const after = run.states[index + 1];
    if (after !== undefined && (move.t === "weapon" || move.t === "continue")) {
      starts.set(after.battle, spots(after));
    }
  }
  return starts;
}

function ids(state: State): string[] {
  const { main, subs, arts } = state.build;
  return [...main, ...subs, ...arts].map((item) => item.id);
}

describe("a run played by a scripted player", () => {
  // Each case is named after its seed, so a failure reproduces from its name.
  it.each(SEEDS)("replays to the fold of applyMove: seed %d", (seed) => {
    const run = played(seed);
    const record: ReplayRecord = {
      v: RULES_VERSION,
      seed,
      config: BEATANA_CONFIG,
      moves: run.moves,
    };
    const half = run.moves.length >> 1;

    expect(run.moves.length).toBeLessThan(MOVE_CAP);
    expect(isOver(run.end)).toBe(true);
    expect(replay(record)).toStrictEqual({ state: run.end, score: score(run.end) });
    expect(replay(JSON.parse(JSON.stringify(record)) as ReplayRecord)).toStrictEqual({
      state: run.end,
      score: score(run.end),
    });
    expect(replay({ ...record, moves: run.moves.slice(0, half) }).state).toStrictEqual(
      run.states[half],
    );
  });

  it.each(SEEDS.slice(0, 100))(
    "never changes the state it is given, and gives JSON data: seed %d",
    (seed) => {
      const run = played(seed);

      for (const [index, move] of run.moves.entries()) {
        const before = run.states[index] ?? run.end;
        const frozen = JSON.stringify(before);

        const after = applyMove(before, move);

        expect(JSON.stringify(before)).toBe(frozen);
        expect(after).not.toBe(before);
        expect(after).toStrictEqual(run.states[index + 1]);
        expect(JSON.parse(JSON.stringify(after))).toStrictEqual(after);
      }
    },
  );

  it.each(SEEDS.slice(0, 100))(
    "throws exactly for the moves canApply refuses: seed %d",
    (seed) => {
      const run = played(seed);

      for (const state of run.states) {
        for (const move of CANDIDATES) {
          const error = thrownBy(() => applyMove(state, move));

          expect(error === undefined).toBe(canApply(state, move));
          expect(error === undefined || error instanceof InvalidMoveError).toBe(true);
        }
        expect(CANDIDATES.some((move) => canApply(state, move))).toBe(!isOver(state));
      }
    },
  );

  // REQ-002: the line-ups belong to the seed, not to the way the run is played.
  it.each(SEEDS.slice(0, 100))(
    "meets the seed's line-ups however it is played: seed %d",
    (seed) => {
      const { lineups, streams } = createGame(seed, BEATANA_CONFIG);
      const runs = [playRun(seed, 0, "calm"), playRun(seed, 30, "bold"), played(seed)];

      for (const run of runs) {
        for (const state of run.states) {
          expect(state.lineups).toBe(run.states[0]?.lineups);
          expect(state.streams.lineup).toStrictEqual(streams.lineup);
        }
        for (const [battle, enemies] of battleStarts(run)) {
          expect(enemies).toStrictEqual(lineups[battle - 1]);
        }
      }
      // The runs differ, and the careful one fights all five battles.
      expect(runs[0]?.moves).not.toStrictEqual(runs[1]?.moves);
      expect([...battleStarts(runs[0] ?? played(seed)).keys()]).toStrictEqual([
        1, 2, 3, 4, 5,
      ]);
    },
  );

  it.each(SEEDS.slice(0, 100))("keeps the run's books straight: seed %d", (seed) => {
    const run = played(seed);

    for (const [index, move] of run.moves.entries()) {
      const before = run.states[index] ?? run.end;
      const after = run.states[index + 1] ?? run.end;
      const beat = BATTLE_MOVES.has(move.t);
      const earned = after.lastBeat.reduce(
        (sum, event) => sum + (event.t === "spirit" ? event.amount : 0),
        0,
      );

      // Each stream moves only for what draws from it.
      const opened = move.t === "reroll" || after.phase === "pick";
      expect(
        JSON.stringify(after.streams.offers) !== JSON.stringify(before.streams.offers),
      ).toBe(opened);
      if (!beat) {
        expect(after.streams.enemy).toStrictEqual(before.streams.enemy);
        expect(after.spirit).toBe(before.spirit);
        expect(after.gauge).toBe(before.gauge);
      }

      // The gauge, the spirit and the picks agree with what the beat reports.
      expect(after.gauge).toBeGreaterThanOrEqual(0);
      expect(after.gauge).toBeLessThan(10);
      if (beat) {
        expect(after.spirit).toBe(before.spirit + earned);
        expect(after.gauge).toBe((before.gauge + earned) % 10);
        expect(after.picks).toBe(
          after.player.health === 0 ? 0 : Math.floor((before.gauge + earned) / 10),
        );
      }
      expect(after.picks > 0).toBe(after.phase === "pick");
      expect(after.options.length > 0).toBe(after.phase === "pick");
      expect(after.options.length).toBeLessThanOrEqual(3);
      expect(new Set(after.options.map((option) => JSON.stringify(option))).size).toBe(
        after.options.length,
      );
      expect(after.rerolls).toBe(before.rerolls - (move.t === "reroll" ? 1 : 0));
      expect(after.rerolls).toBeGreaterThanOrEqual(0);
      expect(after.battle).toBe(
        before.battle + (move.t === "weapon" || move.t === "continue" ? 1 : 0),
      );

      // The build stays inside its slots and levels, and nothing is owned twice.
      expect(after.build.main).toHaveLength(1);
      expect(after.build.subs.length).toBeLessThanOrEqual(3);
      expect(after.build.arts.length).toBeLessThanOrEqual(3);
      expect(new Set(ids(after)).size).toBe(ids(after).length);
      for (const item of [
        ...after.build.main,
        ...after.build.subs,
        ...after.build.arts,
      ]) {
        expect([1, 2, 3]).toContain(item.level);
      }

      // The score is the spirit, with the health of a won run on top.
      const won = after.phase === "over" && after.player.health > 0;
      expect(score(after)).toBe(after.spirit + (won ? after.player.health * 10 : 0));
      expect(isOver(after)).toBe(after.phase === "over");
      if (won) {
        expect(after.battle).toBe(5);
        expect(after.enemies.every((enemy) => enemy.health === 0)).toBe(true);
      }
    }
  });

  // A property that never meets a pick or a lost run proves little, so the
  // first 120 seeds must between them see what the checks above are about.
  it("wins, loses, picks, rerolls and fuses somewhere in seeds 0 to 119", () => {
    const runs = SEEDS.slice(0, 120).map((seed) => played(seed));
    const count = (test: (run: PlayedRun) => boolean): number =>
      runs.filter(test).length;
    const taken = (run: PlayedRun, kind: string): boolean =>
      run.moves.some(
        (move, index) =>
          move.t === "take" && run.states[index]?.options[move.slot]?.t === kind,
      );

    expect(count((run) => run.end.player.health > 0)).toBeGreaterThan(30);
    expect(count((run) => run.end.player.health === 0)).toBeGreaterThan(15);
    expect(
      count((run) => run.end.player.health === 0 && run.end.battle < 5),
    ).toBeGreaterThan(5);
    expect(
      count((run) => run.moves.some((move) => move.t === "reroll")),
    ).toBeGreaterThan(30);
    expect(count((run) => run.end.rerolls === 0)).toBeGreaterThan(10);
    for (const kind of ["sub", "art", "level"]) {
      expect(count((run) => taken(run, kind))).toBeGreaterThan(30);
    }
    // A fusion needs a level-3 weapon and its art, which random picks rarely build.
    expect(count((run) => taken(run, "fuse"))).toBeGreaterThan(0);
    for (const id of ["blade", "spear", "shortblade", "drawcut"]) {
      expect(count((run) => run.end.build.main[0]?.id === id)).toBeGreaterThan(0);
    }
    for (const id of ["stars", "firepot", "chain", "double"]) {
      expect(
        count((run) => run.end.build.subs.some((sub) => sub.id === id)),
      ).toBeGreaterThan(10);
    }
  });
});
