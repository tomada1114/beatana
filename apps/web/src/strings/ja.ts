import type {
  ArtId,
  Direction,
  EnemyKind,
  FusionId,
  SubWeaponId,
  WeaponId,
} from "@beatana/core";

/** Every item a build can hold. */
export type ItemId = WeaponId | SubWeaponId | ArtId | FusionId;

/**
 * Every string the player reads, keyed by an English id. One language ships; a
 * second is a second module with the same keys.
 */
export const strings = {
  loadFailed: "読み込めませんでした。タップでやり直し",

  daily: (day: string): string => `デイリー · ${day}`,
  bestToday: (best: number): string => `今日のベスト ${String(best)}`,
  playDaily: "デイリーで遊ぶ",
  practice: "練習",
  howToPlay: "行動ひとつで一拍すすむ",
  credits: "クレジット",
  creditsKind: { sprite: "スプライト", font: "フォント" },
  creditsCode: "コード",

  back: "← 戻る",
  chooseWeapon: "武器を選ぶ",
  startRun: "出陣",
  weaponNumbers: (strike: string, charge: number, parry: number): string =>
    `攻撃 ${strike} · 溜め +${String(charge)} · 弾き ${String(parry)}`,

  battleOf: (battle: number, total: number): string =>
    `合戦 ${String(battle)}/${String(total)}`,
  score: (points: number): string => `得点 ${String(points)}`,
  health: (health: number, max: number): string =>
    `体力 ${String(health)}/${String(max)}`,
  spirit: (gauge: number, size: number): string =>
    `気 ${String(gauge)}/${String(size)}`,
  spiritGain: (amount: number): string => `+${String(amount)}`,
  charge: (held: number, max: number): string =>
    `溜め ${"●".repeat(held)}${"○".repeat(Math.max(0, max - held))}`,
  strike: "攻撃",
  chargeAction: "溜め",
  parry: "弾き",
  wait: "待つ",
  step: { up: "▲", down: "▼", back: "◀", forward: "▶" } satisfies Record<
    Direction,
    string
  >,
  intentAttack: (beats: number): string => `攻${String(beats)}`,
  intentStep: (beats: number): string => `移${String(beats)}`,
  intentPause: (beats: number): string => `待${String(beats)}`,
  itemLevel: (name: string, level: number): string => `${name} ${String(level)}`,
  firesIn: (beats: number): string => `あと${String(beats)}拍`,
  firesWithStrike: "攻撃と同時",
  emptySlot: "—",

  pause: "⏸",
  resume: "再開",
  giveUp: "あきらめる",
  giveUpQuestion: "この出陣をあきらめますか?",
  yes: "はい",
  no: "いいえ",

  hints: [
    "数字は攻撃が届くまでの拍数",
    "近くに立つほど強く当たる",
    "1のマスで弾くと反撃",
  ],

  chooseOne: "ひとつ選ぶ",
  tagNew: "新",
  tagLevel: (from: number, to: number): string => `Lv ${String(from)} → ${String(to)}`,
  tagFusion: "合成",
  fusionParts: (weapon: string, level: number, art: string): string =>
    `${weapon} ${String(level)} + ${art}`,
  healthCard: (amount: number): string => `体力 +${String(amount)}`,
  healthCardDetail: "体力を回復する",
  reroll: (left: number): string => `引き直し · 残り${String(left)}`,

  battleCleared: (battle: number): string => `合戦 ${String(battle)} 突破`,
  nextBattle: (battle: number, total: number): string =>
    `次は 合戦 ${String(battle)}/${String(total)}`,
  yourBuild: "装備",
  continue: "次へ",

  cleared: "踏破!",
  fallen: "力尽きた",
  breakdown: (spirit: number, healthBonus: number): string =>
    `気 ${String(spirit)} + 体力 ${String(healthBonus)}`,
  newBest: "自己ベスト!",
  reached: (battle: number, total: number): string =>
    `合戦 ${String(battle)}/${String(total)} まで到達`,
  copyResult: "結果をコピー",
  again: "もう一度",
  title: "タイトル",
  shareBoxLabel: "コピー用の結果",
  share: (
    title: string,
    day: string,
    points: number,
    names: readonly string[],
  ): string => `${title} ${day} — ${String(points)} — ${names.join(" / ")}`,
  buildSeparator: " · ",

  item: {
    blade: "刀",
    spear: "槍",
    shortblade: "小太刀",
    drawcut: "居合",
    stars: "手裏剣",
    firepot: "焙烙玉",
    chain: "分銅鎖",
    double: "影分身",
    starstorm: "星嵐",
    lunge: "踏み込み",
    breath: "深呼吸",
    eye: "見切り",
    afterguard: "残心",
    hands: "早業",
    fervor: "闘志",
  } satisfies Record<ItemId, string>,

  itemDescription: {
    blade: "前の列に立つほど強く斬る",
    spear: "同じ段の敵をまとめて貫く",
    shortblade: "弾きの反撃が重い",
    drawcut: "前の列からの攻撃が段を貫く最大溜めになる",
    stars: "数拍ごとに同じ段の手前の敵へ飛ぶ",
    firepot: "数拍ごとに敵ひとりを十字に爆破する",
    chain: "数拍ごとにいちばん近い敵の次の手を遅らせる",
    double: "攻撃が隣の段でもくり返される",
    starstorm: "数拍ごとにすべての段の敵を撃つ",
    lunge: "前の列からの攻撃が強くなる",
    breath: "溜めの威力が上がる",
    eye: "弾きの反撃が強くなる",
    afterguard: "攻めた直後に受ける傷が減る",
    hands: "副武器が早く動く",
    fervor: "攻めるたびに気が多くたまる",
  } satisfies Record<ItemId, string>,

  enemy: {
    spearman: "槍兵",
    archer: "弓兵",
    thrower: "火薬兵",
    charger: "突撃兵",
    boss: "大将",
  } satisfies Record<EnemyKind, string>,

  /** The one-character mark a placeholder enemy carries on the board. */
  enemyMark: {
    spearman: "槍",
    archer: "弓",
    thrower: "火",
    charger: "突",
    boss: "将",
  } satisfies Record<EnemyKind, string>,
} as const;
