import { plainKit, type Kit } from "../battle/beat.js";

import type { State } from "./state.js";

/**
 * The numbers the player fights the next beat with: the main weapon's.
 *
 * @remarks
 * A state without a main weapon fights with the config's own numbers.
 */
export function kitOf(state: State): Kit {
  const { config } = state;
  const plain = plainKit(config);
  return state.build.main.reduce<Kit>((kit, weapon) => {
    if (weapon.id === "drawcut") {
      return kit;
    }
    return { ...kit, ...config.weapons[weapon.id] };
  }, plain);
}
