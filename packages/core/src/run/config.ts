import { BATTLE_CONFIG, type BattleConfig, type EnemyKind } from "../battle/config.js";

/** The main weapons a run can start with. */
export type WeaponId = "blade" | "spear" | "shortblade";

/** The sub-weapons a pick can add. */
export type SubWeaponId = "stars" | "firepot" | "chain" | "double";

/** The arts a pick can add. */
export type ArtId = "lunge" | "breath" | "eye" | "afterguard" | "hands" | "fervor";

/** What a level-3 weapon and its paired art fuse into. */
export type FusionId = "drawcut" | "starstorm";

/** The numbers of one main weapon at level 1. */
export interface WeaponConfig {
  /** Strike damage by column, from the back column to the front one. */
  readonly strikeDamage: readonly number[];
  /** Strike damage added per charged beat. */
  readonly chargeDamage: number;
  /** Standing enemies a strike below a full charge reaches along the row. */
  readonly reach: number;
  /** Damage a successful parry deals to the attacker. */
  readonly parryDamage: number;
}

/**
 * The run's parameters, as plain JSON integers: the battle's, and everything
 * the run adds to them.
 *
 * @remarks
 * A state carries the config it was created with. A table indexed by level
 * lists levels 1, 2, 3 in order.
 */
export interface RunConfig extends BattleConfig {
  readonly run: {
    /** Enemies in each regular battle, in order; the boss alone follows them. */
    readonly sizes: readonly number[];
    /** The kinds a regular battle's line-up is drawn from. */
    readonly regulars: readonly EnemyKind[];
    /** Rerolls a run starts with. */
    readonly rerolls: number;
    /** Options a pick offers at most. */
    readonly options: number;
  };
  readonly gauge: {
    /** Spirit that empties the gauge and queues a pick. */
    readonly size: number;
    /** Spirit of a strike that hits, by column from the back to the front. */
    readonly column: readonly number[];
    /** Spirit a strike at full charge that hits adds to its column's. */
    readonly fullCharge: number;
    /** Spirit of a beat whose parry negated an attack. */
    readonly parry: number;
  };
  readonly score: {
    /** Points per health left at the end of a won run. */
    readonly health: number;
  };
  readonly build: {
    readonly subSlots: number;
    readonly artSlots: number;
    /** The highest level of an item. */
    readonly maxLevel: number;
    /** Strike damage a main weapon gains per level above 1, in every column. */
    readonly weaponLevelDamage: number;
    /** Health the option of a pick with nothing left to offer gives. */
    readonly pickHealth: number;
  };
  readonly weapons: Readonly<Record<WeaponId, WeaponConfig>>;
  readonly subs: {
    /** The fewest beats between two firings, whatever shortens them. */
    readonly floor: number;
    readonly stars: {
      readonly interval: number;
      /** Damage of one star; a level adds a star to one more row. */
      readonly damage: number;
    };
    readonly firepot: {
      readonly interval: number;
      readonly damage: number;
      /** Damage added per level above 1. */
      readonly levelDamage: number;
    };
    readonly chain: {
      readonly interval: number;
      /** Beats the interval loses per level above 1. */
      readonly levelSooner: number;
      /** Beats the nearest enemy's next choice is put off. */
      readonly delay: number;
    };
    readonly double: {
      /** Adjacent rows a strike repeats in, by level. */
      readonly rows: readonly number[];
      /** Whether the repeat deals half damage (1) or all of it (0), by level. */
      readonly halved: readonly number[];
    };
  };
  readonly arts: {
    /** Front-column strike damage per level. */
    readonly lunge: { readonly front: number };
    /** Damage per charged beat, per level. */
    readonly breath: { readonly charge: number };
    /** Parry damage per level. */
    readonly eye: { readonly counter: number };
    /** Damage taken less on a guarded beat; a level guards one more beat. */
    readonly afterguard: { readonly guard: number };
    /** Beats every sub-weapon fires sooner, by level. */
    readonly hands: { readonly sooner: readonly number[] };
    /** Spirit a risky action earns more, per level. */
    readonly fervor: { readonly spirit: number };
  };
}

/**
 * The parameters of the current rules version: `replay` plays every record
 * under these, never under the copy the record carries.
 */
export const BEATANA_CONFIG: RunConfig = {
  ...BATTLE_CONFIG,
  run: {
    sizes: [2, 2, 3, 3],
    regulars: ["spearman", "archer", "thrower", "charger"],
    rerolls: 2,
    options: 3,
  },
  gauge: { size: 10, column: [0, 1, 2], fullCharge: 3, parry: 5 },
  score: { health: 10 },
  build: { subSlots: 3, artSlots: 3, maxLevel: 3, weaponLevelDamage: 1, pickHealth: 1 },
  weapons: {
    // The blade is the battle's own baseline, so its numbers are stated once.
    blade: {
      strikeDamage: BATTLE_CONFIG.player.strikeDamage,
      chargeDamage: BATTLE_CONFIG.player.chargeDamage,
      reach: 1,
      parryDamage: BATTLE_CONFIG.player.parryDamage,
    },
    spear: { strikeDamage: [2, 2, 2], chargeDamage: 3, reach: 2, parryDamage: 4 },
    shortblade: {
      strikeDamage: BATTLE_CONFIG.player.strikeDamage,
      chargeDamage: BATTLE_CONFIG.player.chargeDamage,
      reach: 1,
      parryDamage: 6,
    },
  },
  subs: {
    floor: 2,
    stars: { interval: 3, damage: 1 },
    firepot: { interval: 5, damage: 2, levelDamage: 1 },
    chain: { interval: 4, levelSooner: 1, delay: 1 },
    double: { rows: [1, 2, 2], halved: [1, 1, 0] },
  },
  arts: {
    lunge: { front: 1 },
    breath: { charge: 1 },
    eye: { counter: 2 },
    afterguard: { guard: 1 },
    hands: { sooner: [0, 1, 2] },
    fervor: { spirit: 1 },
  },
};
