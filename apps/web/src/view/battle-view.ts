import * as core from "@beatana/core";

import { strings } from "../strings/ja.js";

import {
  cellCenter,
  cellRect,
  slotRect,
  type Point,
  type Rect,
} from "./battle-layout.js";

/** Whose columns a cell belongs to. */
export type Zone = "player" | "neutral" | "enemy";

/** The attack announced on a cell: the soonest one, when several cover it. */
export interface AnnounceView {
  /** Beats until it lands. */
  readonly beats: number;
  /** The digit the cell shows. */
  readonly digit: string;
  /** Whether it lands on the next beat: the cell is hatched, not only outlined. */
  readonly hatched: boolean;
}

/** One cell of the board as Battle draws it. */
export interface CellView extends Rect {
  readonly col: number;
  readonly row: number;
  readonly zone: Zone;
  readonly announce: AnnounceView | null;
}

/** A standing enemy as Battle draws it. */
export interface EnemyView extends Point {
  /** Its index in `State.enemies`, which names it for the whole battle. */
  readonly index: number;
  readonly kind: core.EnemyKind;
  /** The one-character mark of its kind. */
  readonly mark: string;
  /** What it does next and in how many beats: a mark with a digit. */
  readonly intent: string;
  readonly health: number;
  readonly healthMax: number;
}

/** A labelled bar of the HUD. */
export interface GaugeView {
  readonly label: string;
  /** The filled part of the bar, from 0 to 1. */
  readonly ratio: number;
}

/** One build slot of the HUD. */
export interface SlotView {
  readonly rect: Rect;
  /** The item and its level, or the empty-slot mark. */
  readonly label: string;
  /** A sub-weapon's beats until it next fires; empty for anything else. */
  readonly detail: string;
  readonly empty: boolean;
}

/** Everything Battle draws, derived from a core `State` and nothing else. */
export interface BattleView {
  readonly battle: string;
  readonly score: string;
  readonly cells: readonly CellView[];
  readonly player: Point;
  /** The standing enemies; a defeated one is not drawn. */
  readonly enemies: readonly EnemyView[];
  readonly health: GaugeView;
  readonly spirit: GaugeView;
  readonly charge: string;
  readonly slots: readonly SlotView[];
  /** Whether an attack lands on the player's cell on the next beat: Parry is highlighted. */
  readonly parry: boolean;
}

function zoneOf(state: core.State, col: number): Zone {
  const { columns, territory } = state.config.board;
  if (col <= territory) return "player";
  return col > columns - territory ? "enemy" : "neutral";
}

/** The beats until the soonest attack announced on a cell lands; `null` when none is. */
function soonestOn(state: core.State, col: number, row: number): number | null {
  const beats = state.enemies.flatMap((enemy) =>
    enemy.announced.flatMap((announced) =>
      announced.t === "attack" &&
      announced.cells.some((cell) => cell.col === col && cell.row === row)
        ? [announced.beats]
        : [],
    ),
  );
  return beats.length === 0 ? null : Math.min(...beats);
}

function cellsOf(state: core.State): CellView[] {
  const { columns, rows } = state.config.board;
  const cells: CellView[] = [];
  for (let row = 1; row <= rows; row += 1) {
    for (let col = 1; col <= columns; col += 1) {
      const beats = soonestOn(state, col, row);
      cells.push({
        col,
        row,
        zone: zoneOf(state, col),
        announce:
          beats === null ? null : { beats, digit: String(beats), hatched: beats <= 1 },
        ...cellRect(col, row),
      });
    }
  }
  return cells;
}

function intentOf(enemy: core.Enemy): string {
  // The oldest of the soonest: `announced` lists the oldest first.
  const next = enemy.announced.reduce<core.Announced | undefined>(
    (soonest, announced) =>
      soonest === undefined || announced.beats < soonest.beats ? announced : soonest,
    undefined,
  );
  if (next === undefined) return strings.intentPause(enemy.timer);
  switch (next.t) {
    case "attack":
      return strings.intentAttack(next.beats);
    case "step":
      return strings.intentStep(next.beats);
  }
}

function enemiesOf(state: core.State): EnemyView[] {
  return state.enemies.flatMap((enemy, index) =>
    enemy.health > 0
      ? [
          {
            index,
            kind: enemy.kind,
            mark: strings.enemyMark[enemy.kind],
            intent: intentOf(enemy),
            health: enemy.health,
            healthMax: state.config.enemies[enemy.kind].health,
            ...cellCenter(enemy.col, enemy.row),
          },
        ]
      : [],
  );
}

function gauge(label: string, value: number, max: number): GaugeView {
  return { label, ratio: max > 0 ? Math.min(1, Math.max(0, value / max)) : 0 };
}

function slot(row: number, index: number, label: string, detail = ""): SlotView {
  return { rect: slotRect(row, index), label, detail, empty: false };
}

function emptySlots(row: number, from: number, to: number): SlotView[] {
  return Array.from({ length: Math.max(0, to - from) }, (_unused, offset) => ({
    rect: slotRect(row, from + offset),
    label: strings.emptySlot,
    detail: "",
    empty: true,
  }));
}

function label(item: core.Item<keyof typeof strings.item>): string {
  return strings.itemLevel(strings.item[item.id], item.level);
}

function slotsOf(state: core.State): SlotView[] {
  const { main, subs, arts } = state.build;
  const { subSlots, artSlots } = state.config.build;
  // Row 0 is the main weapon's slot and the sub-weapons'; row 1 the arts'.
  return [
    ...main.map((weapon) => slot(0, 0, label(weapon))),
    ...emptySlots(0, main.length, 1),
    ...subs.map((sub, index) =>
      slot(
        0,
        1 + index,
        label(sub),
        sub.id === "double" ? strings.firesWithStrike : strings.firesIn(sub.timer),
      ),
    ),
    ...emptySlots(0, 1 + subs.length, 1 + subSlots),
    ...arts.map((art, index) => slot(1, index, label(art))),
    ...emptySlots(1, arts.length, artSlots),
  ];
}

/** Maps a core state to what Battle draws; never mutates `state`. */
export function toBattleView(state: core.State): BattleView {
  const { player, config } = state;
  const cells = cellsOf(state);
  return {
    battle: strings.battleOf(state.battle, state.lineups.length),
    score: strings.score(core.score(state)),
    cells,
    player: cellCenter(player.col, player.row),
    enemies: enemiesOf(state),
    health: gauge(
      strings.health(player.health, config.player.health),
      player.health,
      config.player.health,
    ),
    spirit: gauge(
      strings.spirit(state.gauge, config.gauge.size),
      state.gauge,
      config.gauge.size,
    ),
    charge: strings.charge(player.charge, config.player.chargeMax),
    slots: slotsOf(state),
    parry: cells.some(
      (cell) =>
        cell.col === player.col &&
        cell.row === player.row &&
        cell.announce?.hatched === true,
    ),
  };
}
