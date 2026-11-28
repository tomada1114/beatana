import { plainKit, type Kit } from "../battle/beat.js";

import type { SubWeaponId } from "./config.js";
import type { Item, State, SubWeapon } from "./state.js";

/** The value a table lists for a 1-based position; 0 where it lists none. */
export function listed(table: readonly number[], position: number): number {
  return table.slice(position - 1, position).reduce((sum, value) => sum + value, 0);
}

/** The level an item is owned at; 0 when it is not owned. */
export function levelOf(items: readonly Item<string>[], id: string): number {
  return items.reduce((level, item) => (item.id === id ? item.level : level), 0);
}

/**
 * The beats between two firings of a sub-weapon, with what its level and the
 * quick hands take off, never under the config's floor; 0 for the shadow
 * double, which fires with a strike instead.
 */
export function intervalOf(
  state: Pick<State, "config" | "build">,
  sub: Pick<SubWeapon, "id" | "level">,
): number {
  const { floor, stars, firepot, chain } = state.config.subs;
  const sooner = listed(
    state.config.arts.hands.sooner,
    levelOf(state.build.arts, "hands"),
  );
  const paced = (interval: number): number => Math.max(floor, interval - sooner);
  switch (sub.id) {
    case "stars":
    case "starstorm":
      return paced(stars.interval);
    case "firepot":
      return paced(firepot.interval);
    case "chain":
      return paced(chain.interval - (sub.level - 1) * chain.levelSooner);
    case "double":
      return 0;
  }
}

/** A sub-weapon as a pick adds it: level 1, a whole interval from firing. */
export function newSub(
  state: Pick<State, "config" | "build">,
  id: SubWeaponId,
): SubWeapon {
  return { id, level: 1, timer: intervalOf(state, { id, level: 1 }) };
}

/**
 * The numbers the player fights the next beat with: the main weapon's at its
 * level, with what the arts add.
 *
 * @remarks
 * The draw cut is the blade it was fused from, with a front-column strike that
 * counts as a full charge. A state without a main weapon fights with the
 * config's own numbers.
 */
export function kitOf(state: State): Kit {
  const { config, build } = state;
  const { arts } = config;
  const front = config.board.territory;
  const lunge = levelOf(build.arts, "lunge") * arts.lunge.front;
  return build.main.reduce<Kit>(
    (plain, weapon) => {
      const base = config.weapons[weapon.id === "drawcut" ? "blade" : weapon.id];
      const levels = (weapon.level - 1) * config.build.weaponLevelDamage;
      return {
        ...plain,
        strikeDamage: base.strikeDamage.map(
          (damage, index) => damage + levels + (index + 1 === front ? lunge : 0),
        ),
        chargeDamage:
          base.chargeDamage + levelOf(build.arts, "breath") * arts.breath.charge,
        reach: base.reach,
        frontFull: weapon.id === "drawcut",
        parryDamage: base.parryDamage + levelOf(build.arts, "eye") * arts.eye.counter,
      };
    },
    { ...plainKit(config), guard: state.guard > 0 ? arts.afterguard.guard : 0 },
  );
}
