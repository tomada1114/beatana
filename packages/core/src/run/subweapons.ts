import { hitRow, hurtEnemy, type Beat, type DraftEnemy } from "../battle/beat.js";
import { isOnBoard, sameCell } from "../battle/board.js";
import { plus } from "../battle/enemies.js";

import { intervalOf, listed } from "./build.js";
import type { BeatEvent, State, SubWeapon } from "./state.js";

/** The rows beside the player's, the one above first, as far as the board goes. */
function adjacentRows(beat: Beat): number[] {
  const { row } = beat.player;
  return [row - 1, row + 1].filter(
    (other) => other >= 1 && other <= beat.config.board.rows,
  );
}

/** The enemies still standing, each with its index, in list order. */
function standing(beat: Beat): [number, DraftEnemy][] {
  return [...beat.enemies.entries()].filter(([, enemy]) => enemy.health > 0);
}

/** The shadow double: the beat's strike again, in the rows beside the player's. */
function repeatStrike(
  beat: Beat,
  state: State,
  sub: SubWeapon,
  events: BeatEvent[],
): void {
  const { strike } = beat;
  if (strike === undefined) {
    return;
  }
  const { rows: byLevel, halved } = state.config.subs.double;
  const rows = adjacentRows(beat).slice(0, listed(byLevel, sub.level));
  const damage =
    listed(halved, sub.level) > 0
      ? Math.max(1, Math.floor(strike.damage / 2))
      : strike.damage;
  events.push({ t: "fire", sub: "double", rows });
  for (const row of rows) {
    hitRow(beat, row, damage, strike.reach);
  }
}

/** One firing of a sub-weapon. */
function fire(beat: Beat, state: State, sub: SubWeapon, events: BeatEvent[]): void {
  const { stars, firepot, chain } = state.config.subs;
  switch (sub.id) {
    case "stars": {
      const rows = [beat.player.row, ...adjacentRows(beat)].slice(0, sub.level);
      events.push({ t: "fire", sub: "stars", rows });
      for (const row of rows) {
        hitRow(beat, row, stars.damage, 1);
      }
      return;
    }
    case "starstorm": {
      const rows = Array.from(
        { length: beat.config.board.rows },
        (_unused, index) => index + 1,
      );
      events.push({ t: "fire", sub: "starstorm", rows });
      for (const row of rows) {
        hitRow(beat, row, stars.damage, beat.enemies.length);
      }
      return;
    }
    case "firepot": {
      const alive = standing(beat);
      const drawn = beat.prng.nextInt(alive.length);
      const damage = firepot.damage + (sub.level - 1) * firepot.levelDamage;
      for (const [, target] of alive.slice(drawn, drawn + 1)) {
        const cells = plus({ col: target.col, row: target.row }).filter((cell) =>
          isOnBoard(beat.config, cell),
        );
        events.push({ t: "fire", sub: "firepot", cells });
        for (const [index, enemy] of alive) {
          if (cells.some((cell) => sameCell(cell, enemy))) {
            hurtEnemy(beat, index, enemy, damage);
          }
        }
      }
      return;
    }
    case "chain": {
      const { player } = beat;
      const far = ([, enemy]: [number, DraftEnemy]): number =>
        enemy.col - player.col + Math.abs(enemy.row - player.row);
      // The sort is stable, so of two enemies as near the first listed wins.
      const nearest = standing(beat)
        .sort((first, second) => far(first) - far(second))
        .slice(0, 1);
      for (const [index, enemy] of nearest) {
        enemy.timer += chain.delay;
        events.push({ t: "fire", sub: "chain", enemy: index });
      }
      return;
    }
    case "double":
      repeatStrike(beat, state, sub, events);
      return;
  }
}

/**
 * Step 2 of a beat: each sub-weapon, in the order it was taken, counts the
 * beat and fires when it is due; the shadow double fires with a strike.
 *
 * @remarks
 * The order of draws is part of the rules: the fire pot draws its target from
 * the enemy stream here, before any enemy chooses. A sub-weapon neither counts
 * nor fires once no enemy stands.
 *
 * @returns The sub-weapons with their timers after the beat.
 */
export function fireSubWeapons(
  beat: Beat,
  state: State,
  events: BeatEvent[],
): SubWeapon[] {
  return state.build.subs.map((sub) => {
    if (standing(beat).length === 0) {
      return sub;
    }
    // The shadow double keeps no count: it is due on every beat, for the strike.
    if (sub.id !== "double" && sub.timer > 1) {
      return { ...sub, timer: sub.timer - 1 };
    }
    fire(beat, state, sub, events);
    return { ...sub, timer: intervalOf(state, sub) };
  });
}
