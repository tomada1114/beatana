import { createPrng, resumePrng } from "../prng.js";

import { levelOf, newSub } from "./build.js";
import type { ArtId, SubWeaponId } from "./config.js";
import type { Build, Option, State } from "./state.js";

// The order every pool lists items in, whatever order a build took them in:
// the same build is offered the same options.
const SUBS: readonly SubWeaponId[] = ["stars", "firepot", "chain", "double"];
const ARTS: readonly ArtId[] = [
  "lunge",
  "breath",
  "eye",
  "afterguard",
  "hands",
  "fervor",
];

/** The fusions the build is ready for: the weapon at the top level, its art owned. */
function fusionsOf(state: State): Option[] {
  const { main, subs, arts } = state.build;
  const { maxLevel } = state.config.build;
  const ready: Option[] = [];
  if (levelOf(main, "blade") >= maxLevel && levelOf(arts, "lunge") > 0) {
    ready.push({ t: "fuse", id: "drawcut" });
  }
  if (levelOf(subs, "stars") >= maxLevel && levelOf(arts, "hands") > 0) {
    ready.push({ t: "fuse", id: "starstorm" });
  }
  return ready;
}

/** Everything else a pick can offer: levels of owned items, then new ones. */
function poolOf(state: State): Option[] {
  const { main, subs, arts } = state.build;
  const { maxLevel, subSlots, artSlots } = state.config.build;
  const owned = [...main, ...subs, ...arts];
  const levels = (["blade", "spear", "shortblade", ...SUBS, ...ARTS] as const).flatMap(
    (id): Option[] => {
      const level = levelOf(owned, id);
      return level > 0 && level < maxLevel
        ? [{ t: "level", id, level: level + 1 }]
        : [];
    },
  );
  // The star storm holds the stars' slot, so the stars are not offered again.
  const hasStars = levelOf(subs, "stars") + levelOf(subs, "starstorm") > 0;
  const newSubs = SUBS.filter(
    (id) =>
      subs.length < subSlots &&
      levelOf(subs, id) === 0 &&
      !(id === "stars" && hasStars),
  ).map((id): Option => ({ t: "sub", id }));
  const newArts = ARTS.filter(
    (id) => arts.length < artSlots && levelOf(arts, id) === 0,
  ).map((id): Option => ({ t: "art", id }));
  return [...levels, ...newSubs, ...newArts];
}

/**
 * Opens a pick: phase `pick`, with options drawn from the `offers` stream.
 *
 * @remarks
 * The order of draws is part of the rules. An opening takes exactly one value
 * of the stream, whatever it offers, and that value seeds the opening's own
 * generator: the stream stands the same after the n-th opening for every
 * build, so the same seed, pick number and build meet the same options. Ready
 * fusions come first; the other options are drawn one by one out of the pool,
 * none twice. A pick with nothing to offer gives health instead.
 */
export function openPick(state: State): State {
  const source = resumePrng(state.streams.offers);
  const prng = createPrng(source.nextU32());
  const { options: count } = state.config.run;
  const options = fusionsOf(state).slice(0, count);
  const pool = poolOf(state);
  while (options.length < count && pool.length > 0) {
    options.push(...pool.splice(prng.nextInt(pool.length), 1));
  }
  if (options.length === 0) {
    options.push({ t: "health", amount: state.config.build.pickHealth });
  }
  return {
    ...state,
    phase: "pick",
    options,
    streams: { ...state.streams, offers: source.state() },
  };
}

function raise<T extends { readonly id: string; readonly level: number }>(
  items: readonly T[],
  id: string,
): T[] {
  return items.map((item) =>
    item.id === id ? { ...item, level: item.level + 1 } : item,
  );
}

function built(state: State, build: Partial<Build>): State {
  return { ...state, build: { ...state.build, ...build } };
}

/** The state with an option taken: the build or the health it changes. */
export function takeOption(state: State, option: Option): State {
  const { main, subs, arts } = state.build;
  switch (option.t) {
    case "sub":
      return built(state, { subs: [...subs, newSub(state.config, option.id)] });
    case "art":
      return built(state, { arts: [...arts, { id: option.id, level: 1 }] });
    case "level":
      return built(state, {
        main: raise(main, option.id),
        subs: raise(subs, option.id),
        arts: raise(arts, option.id),
      });
    case "fuse":
      return option.id === "drawcut"
        ? built(state, {
            main: main.map((weapon) => ({ ...weapon, id: "drawcut" as const })),
          })
        : built(state, {
            subs: subs.map((sub) =>
              sub.id === "stars" ? { ...sub, id: "starstorm" as const } : sub,
            ),
          });
    case "health":
      return {
        ...state,
        player: { ...state.player, health: state.player.health + option.amount },
      };
  }
}
