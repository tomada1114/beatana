/** Scene keys, one per scene file. */
export const SceneKey = {
  boot: "boot",
  title: "title",
  weaponSelect: "weapon-select",
  battle: "battle",
  interlude: "interlude",
  result: "result",
  credits: "credits",
} as const;

/** A fresh Practice seed; randomness stays in `apps/web` and enters core as a value. */
export function practiceSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
