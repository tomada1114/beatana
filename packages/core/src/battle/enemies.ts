import type { BattleConfig } from "./config.js";
import type { Enemy } from "./state.js";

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
