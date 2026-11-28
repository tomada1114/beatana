/** The enemy kinds a battle can hold. */
export type EnemyKind = "spearman" | "archer" | "thrower" | "charger" | "boss";

/** The shapes an enemy attack takes. */
export type AttackKind = "thrust" | "mark" | "blast" | "rush";

/** The numbers of one attack shape. */
export interface AttackConfig {
  /** Beats between two turns to act of an enemy that is about to use it. */
  readonly cycle: number;
  /** Beats from the announcement to the landing; at least 1. */
  readonly lead: number;
  /** Health the player loses when it lands on the player's cell. */
  readonly damage: number;
}

/**
 * The battle rules' parameters, as plain JSON integers.
 *
 * @remarks
 * A state carries the config it was created with, and `applyMove` honours no
 * other. The run's config extends this one.
 */
export interface BattleConfig {
  readonly board: {
    /** Columns of the board, numbered from 1 at the player's back edge. */
    readonly columns: number;
    /** Rows of the board, numbered from 1 at the top. */
    readonly rows: number;
    /**
     * Columns of each territory: the player's are `1` to `territory`, the
     * enemies' the last `territory` columns, and the ones between are neutral.
     */
    readonly territory: number;
  };
  readonly player: {
    /** Health at the start of a run. */
    readonly health: number;
    /** The column a battle starts the player in. */
    readonly startCol: number;
    /** The row a battle starts the player in. */
    readonly startRow: number;
    /** Strike damage by column, from the back column to the front one. */
    readonly strikeDamage: readonly number[];
    /** Strike damage added per charged beat. */
    readonly chargeDamage: number;
    /** The most charged beats held; a strike at this charge pierces the row. */
    readonly chargeMax: number;
    /** Damage a successful parry deals to the attacker. */
    readonly parryDamage: number;
  };
  /** Each attack shape's numbers. */
  readonly attacks: Readonly<Record<AttackKind, AttackConfig>>;
  /** The weighted table a regular enemy draws its move from. */
  readonly weights: {
    readonly attack: number;
    readonly step: number;
    readonly pause: number;
  };
  /** Beats from an announced step to the step itself; at least 1. */
  readonly stepLead: number;
  /** Beats the boss's cycles lose at half health or below. */
  readonly bossHaste: number;
  /** Each enemy kind's numbers. */
  readonly enemies: Readonly<Record<EnemyKind, { readonly health: number }>>;
}

/** The parameters battles are played under. */
export const BATTLE_CONFIG: BattleConfig = {
  board: { columns: 7, rows: 3, territory: 3 },
  player: {
    health: 10,
    startCol: 2,
    startRow: 2,
    strikeDamage: [1, 2, 3],
    chargeDamage: 2,
    chargeMax: 2,
    parryDamage: 4,
  },
  attacks: {
    thrust: { cycle: 3, lead: 2, damage: 2 },
    mark: { cycle: 2, lead: 1, damage: 1 },
    blast: { cycle: 4, lead: 3, damage: 3 },
    rush: { cycle: 1, lead: 2, damage: 2 },
  },
  weights: { attack: 2, step: 1, pause: 1 },
  stepLead: 1,
  bossHaste: 1,
  enemies: {
    spearman: { health: 6 },
    archer: { health: 6 },
    thrower: { health: 8 },
    charger: { health: 10 },
    boss: { health: 30 },
  },
};
