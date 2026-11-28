import type * as core from "@beatana/core";

import { strings } from "../strings/ja.js";

// The order Weapon select lists them in; the first is selected when it opens.
const WEAPONS: readonly core.WeaponId[] = ["blade", "spear", "shortblade"];

/** One main weapon as Weapon select offers it. */
export interface WeaponCard {
  readonly id: core.WeaponId;
  readonly name: string;
  /** One line on what sets the weapon apart. */
  readonly trait: string;
  /** Its strike damage by column, charge damage and parry damage, read from the config. */
  readonly numbers: string;
  /** The move that starts the run with it. */
  readonly move: core.Move;
}

/** The weapons a run can start with, the default one first. */
export function weaponCards(config: core.RunConfig): WeaponCard[] {
  return WEAPONS.map((id) => {
    const { strikeDamage, chargeDamage, parryDamage } = config.weapons[id];
    return {
      id,
      name: strings.item[id],
      trait: strings.itemDescription[id],
      numbers: strings.weaponNumbers(
        strikeDamage.join(" / "),
        chargeDamage,
        parryDamage,
      ),
      move: { t: "weapon", id },
    };
  });
}
