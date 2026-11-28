import * as core from "@beatana/core";
import { describe, expect, it } from "vitest";

import {
  beatCount,
  play,
  replayRecord,
  restartOf,
  startRun,
  takeFirstOptions,
  type Run,
} from "../../src/run/run.js";

const BLADE: core.Move = { t: "weapon", id: "blade" };
const WAIT: core.Move = { t: "wait" };

function played(run: Run, ...moves: core.Move[]): Run {
  return moves.reduce((current, move) => {
    const next = play(current, move);
    if (next === null) throw new Error("the test played a move the state refuses");
    return next;
  }, run);
}

describe("startRun", () => {
  it("starts a Practice run from its seed, with the weapon still to choose", () => {
    const run = startRun({ seed: 7 }, "beatana");

    expect(run).toStrictEqual({
      seed: 7,
      day: null,
      state: core.createGame(7, core.BEATANA_CONFIG),
      moves: [],
    });
    expect(run.state.phase).toBe("weapon");
  });

  it("derives a Daily run's seed from the day and the slug", () => {
    const run = startRun({ day: "2026-11-26" }, "beatana");

    expect(run.day).toBe("2026-11-26");
    expect(run.seed).toBe(core.dailySeed("2026-11-26", "beatana"));
    expect(run.state.seed).toBe(run.seed);
  });

  it("reads a Practice seed as an unsigned 32-bit integer, as the state does", () => {
    expect(startRun({ seed: -1 }, "beatana").seed).toBe(4294967295);
  });
});

describe("play", () => {
  it("plays the weapon move into battle 1 and records it", () => {
    const run = played(startRun({ seed: 7 }, "beatana"), BLADE);

    expect(run.state.phase).toBe("battle");
    expect(run.state.battle).toBe(1);
    expect(run.state.build.main).toEqual([{ id: "blade", level: 1 }]);
    expect(run.moves).toEqual([BLADE]);
  });

  it("refuses a move the state does not take, leaving the run as it was", () => {
    const start = startRun({ seed: 7 }, "beatana");
    const battle = played(start, BLADE);
    const atBackEdge = played(battle, { t: "move", dir: "back" });

    expect(play(start, WAIT)).toBeNull();
    expect(play(atBackEdge, { t: "move", dir: "back" })).toBeNull();
    expect(play(battle, { t: "continue" })).toBeNull();
    expect(atBackEdge.moves).toHaveLength(2);
  });

  it("does not mutate the run it was given", () => {
    const battle = played(startRun({ seed: 7 }, "beatana"), BLADE);
    const copy = structuredClone(battle);

    play(battle, WAIT);

    expect(battle).toStrictEqual(copy);
  });
});

describe("beatCount", () => {
  it("counts battle moves only: the weapon move is not a beat", () => {
    const battle = played(startRun({ seed: 7 }, "beatana"), BLADE);

    expect(beatCount(startRun({ seed: 7 }, "beatana"))).toBe(0);
    expect(beatCount(battle)).toBe(0);
    expect(beatCount(played(battle, WAIT))).toBe(1);
    expect(
      beatCount(played(battle, WAIT, { t: "move", dir: "up" }, { t: "charge" })),
    ).toBe(3);
  });

  it("leaves takes, rerolls and continues out of the count", () => {
    const run: Run = {
      ...startRun({ seed: 7 }, "beatana"),
      moves: [
        BLADE,
        { t: "strike" },
        { t: "take", slot: 0 },
        { t: "reroll" },
        { t: "parry" },
        { t: "continue" },
        { t: "move", dir: "forward" },
      ],
    };

    expect(beatCount(run)).toBe(3);
  });
});

// A run in phase `pick`, built from a real battle state with two picks earned.
function atPick(picks: number): Run {
  const battle = played(startRun({ seed: 7 }, "beatana"), BLADE);
  const gauge = battle.state.config.gauge.size * picks - 1;
  const primed: Run = {
    ...battle,
    state: {
      ...battle.state,
      gauge,
      build: { ...battle.state.build, arts: [{ id: "fervor", level: 3 }] },
      enemies: battle.state.enemies.map((enemy, index) =>
        index === 0
          ? { ...enemy, col: 5, row: battle.state.player.row, health: 99 }
          : { ...enemy, row: battle.state.player.row === 1 ? 2 : 1 },
      ),
      player: { ...battle.state.player, col: 3 },
    },
  };
  return played(primed, { t: "strike" });
}

describe("takeFirstOptions", () => {
  it("takes slot 0 of an open pick and records the take", () => {
    const pick = atPick(1);
    expect(pick.state.phase).toBe("pick");
    const first = pick.state.options[0];

    const taken = takeFirstOptions(pick);

    expect(taken.state.phase).toBe("battle");
    expect(taken.state.picks).toBe(0);
    expect(taken.moves.slice(pick.moves.length)).toEqual([{ t: "take", slot: 0 }]);
    expect(taken.state).toStrictEqual(
      core.applyMove(pick.state, { t: "take", slot: 0 }),
    );
    expect(first).toBeDefined();
  });

  it("takes every queued pick, one after the other", () => {
    const pick = atPick(2);
    expect(pick.state.picks).toBe(2);

    const taken = takeFirstOptions(pick);

    expect(taken.state.phase).toBe("battle");
    expect(taken.moves.slice(pick.moves.length)).toEqual([
      { t: "take", slot: 0 },
      { t: "take", slot: 0 },
    ]);
  });

  it("keeps the beat's events for the scene to animate", () => {
    const pick = atPick(1);

    expect(takeFirstOptions(pick).state.lastBeat).toStrictEqual(pick.state.lastBeat);
    expect(pick.state.lastBeat.length).toBeGreaterThan(0);
  });

  it("returns a run outside a pick as it is", () => {
    const battle = played(startRun({ seed: 7 }, "beatana"), BLADE);

    expect(takeFirstOptions(battle)).toBe(battle);
  });
});

describe("replayRecord", () => {
  it("replays to the run's own state and score", () => {
    const run = takeFirstOptions(
      played(startRun({ seed: 7 }, "beatana"), BLADE, WAIT, { t: "charge" }, WAIT),
    );

    const record = replayRecord(run);

    expect(record).toStrictEqual({
      v: 1,
      seed: 7,
      config: core.BEATANA_CONFIG,
      moves: run.moves,
    });
    expect(core.replay(record)).toStrictEqual({
      state: run.state,
      score: core.score(run.state),
    });
  });
});

describe("restartOf", () => {
  it("starts a Daily again from its day and Practice from its seed", () => {
    expect(restartOf(startRun({ day: "2026-11-26" }, "beatana"))).toEqual({
      day: "2026-11-26",
    });
    expect(restartOf(startRun({ seed: 7 }, "beatana"))).toEqual({ seed: 7 });
  });
});
