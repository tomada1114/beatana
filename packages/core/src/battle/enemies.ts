import { hurtEnemy, type Beat, type DraftEnemy } from "./beat.js";
import { isEnemyCell, isOnBoard, sameCell } from "./board.js";
import type { AttackKind, BattleConfig } from "./config.js";
import type { AnnouncedAttack, Cell, Enemy } from "./state.js";

// The boss's rotation. A rush is never part of it.
const BOSS_NEXT: Readonly<Record<AttackKind, AttackKind>> = {
  thrust: "mark",
  mark: "blast",
  blast: "thrust",
  rush: "rush",
};

/**
 * The beats until an enemy's cycle next comes round: the cycle of the attack
 * it is about to use, shortened for a boss at half health or below.
 */
export function cycleOf(
  config: BattleConfig,
  enemy: Pick<Enemy, "kind" | "health" | "attack">,
): number {
  const { cycle } = config.attacks[enemy.attack];
  const hasted =
    enemy.kind === "boss" && enemy.health * 2 <= config.enemies.boss.health;
  return hasted ? Math.max(1, cycle - config.bossHaste) : cycle;
}

/** The cell and its four neighbours, in the order every rule lists them. */
export function plus(centre: Cell): Cell[] {
  return [
    centre,
    { col: centre.col, row: centre.row - 1 },
    { col: centre.col, row: centre.row + 1 },
    { col: centre.col - 1, row: centre.row },
    { col: centre.col + 1, row: centre.row },
  ];
}

function targetCells(beat: Beat, enemy: DraftEnemy): Cell[] {
  const target = { col: beat.player.col, row: beat.player.row };
  switch (enemy.attack) {
    case "thrust":
    case "rush":
      return Array.from({ length: enemy.col - 1 }, (_unused, index) => ({
        col: enemy.col - 1 - index,
        row: enemy.row,
      }));
    case "mark":
      return [target];
    case "blast":
      return plus(target).filter((cell) => isOnBoard(beat.config, cell));
  }
}

function announceAttack(beat: Beat, index: number, enemy: DraftEnemy): void {
  const { attack } = enemy;
  const { lead, damage } = beat.config.attacks[attack];
  const cells = targetCells(beat, enemy);
  enemy.announced.push({ t: "attack", attack, cells, beats: lead, damage });
  beat.events.push({ t: "announce", enemy: index, attack, cells, beats: lead });
}

function announceStep(beat: Beat, enemy: DraftEnemy): void {
  const taken = beat.enemies
    .filter((other) => other.health > 0)
    .flatMap((other) => [
      { col: other.col, row: other.row },
      ...other.announced.flatMap((announced) =>
        announced.t === "step" ? [announced.to] : [],
      ),
    ]);
  const [, ...around] = plus(enemy);
  const free = around.filter(
    (cell) =>
      isEnemyCell(beat.config, cell) && !taken.some((other) => sameCell(other, cell)),
  );
  if (free.length === 0) {
    return;
  }
  const choice = beat.prng.nextInt(free.length);
  enemy.announced.push(
    ...free
      .slice(choice, choice + 1)
      .map((to) => ({ t: "step" as const, to, beats: beat.config.stepLead })),
  );
}

function drawMove(beat: Beat, index: number, enemy: DraftEnemy): void {
  const { attack, step, pause } = beat.config.weights;
  const roll = beat.prng.nextInt(attack + step + pause);
  if (roll < attack) {
    announceAttack(beat, index, enemy);
  } else if (roll < attack + step) {
    announceStep(beat, enemy);
  }
}

function chooseMove(beat: Beat, index: number, enemy: DraftEnemy): void {
  switch (enemy.kind) {
    case "spearman":
    case "archer":
    case "thrower":
      drawMove(beat, index, enemy);
      return;
    case "charger":
      if (enemy.row === beat.player.row && enemy.announced.length === 0) {
        announceAttack(beat, index, enemy);
      }
      return;
    case "boss":
      announceAttack(beat, index, enemy);
      enemy.attack = BOSS_NEXT[enemy.attack];
      return;
  }
}

function land(
  beat: Beat,
  index: number,
  enemy: DraftEnemy,
  announced: AnnouncedAttack,
): void {
  const { player } = beat;
  const { attack, cells, damage } = announced;
  beat.events.push({ t: "land", enemy: index, attack, cells });
  if (!cells.some((cell) => sameCell(cell, player))) {
    return;
  }
  if (beat.parrying) {
    beat.parried += 1;
    beat.events.push({ t: "parry", enemy: index });
    hurtEnemy(beat, index, enemy, beat.kit.parryDamage);
    return;
  }
  const taken = Math.max(0, damage - beat.kit.guard);
  player.health = Math.max(0, player.health - taken);
  player.charge = 0;
  beat.events.push({ t: "hit", target: "player", enemy: index, damage: taken });
}

function resolveAnnounced(beat: Beat, index: number, enemy: DraftEnemy): void {
  const due = enemy.announced.filter((announced) => announced.beats <= 1);
  enemy.announced = enemy.announced
    .filter((announced) => announced.beats > 1)
    .map((announced) => ({ ...announced, beats: announced.beats - 1 }));
  for (const announced of due) {
    if (enemy.health === 0) {
      return;
    }
    if (announced.t === "step") {
      enemy.col = announced.to.col;
      enemy.row = announced.to.row;
      beat.events.push({ t: "step", enemy: index, col: enemy.col, row: enemy.row });
    } else {
      land(beat, index, enemy, announced);
    }
  }
}

/**
 * Step 3 of a beat: everything announced lands, steps or counts down, enemy by
 * enemy, then every standing enemy whose cycle comes round chooses its next
 * move and announces it.
 *
 * @remarks
 * The order of draws is part of the rules: enemies choose in list order, a
 * regular enemy drawing its move and then, for a step, its cell.
 */
export function advanceEnemies(beat: Beat): void {
  for (const [index, enemy] of beat.enemies.entries()) {
    resolveAnnounced(beat, index, enemy);
  }
  for (const [index, enemy] of beat.enemies.entries()) {
    if (enemy.health === 0) {
      continue;
    }
    enemy.timer -= 1;
    if (enemy.timer > 0) {
      continue;
    }
    chooseMove(beat, index, enemy);
    enemy.timer = cycleOf(beat.config, enemy);
  }
}
