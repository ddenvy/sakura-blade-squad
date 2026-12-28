export type Lang = 'zh' | 'en';

export type HeroId = 'katana' | 'mage' | 'ninja';

export type SkillId = 'dash' | 'slash' | 'blackflash';

export type GamePhase = 'menu' | 'playing' | 'cards' | 'paused' | 'celebrating' | 'victory' | 'defeat';

export type GateKind = 'hero' | 'rate' | 'dmg' | 'weapon' | 'cd' | 'domain';

export type WeaponTier = 0 | 1 | 2;

export type BarrelKind = 'ice' | 'void' | 'relic';

export type UpgradeId = 'squad' | 'damage' | 'cooldown' | 'income' | 'domain';

export type CardId =
  | 'ricochet'
  | 'lightning'
  | 'shadowClone'
  | 'rapidFire'
  | 'purpleAmp'
  | 'magnetShield';

export interface SaveData {
  lang: Lang;
  coins: number;
  stage: number;
  maxStage: number;
  bestKills: number;
  selectedHero: HeroId;
  heroLevels: Record<HeroId, number>;
  upgrades: Record<UpgradeId, number>;
}

export interface HeroDef {
  id: HeroId;
  sprite: string;
  previewSprite: string;
  previewVideo?: string;
  accent: string;
  name: Record<Lang, string>;
  role: Record<Lang, string>;
  ability: Record<Lang, string>;
  baseAtk: number;
  baseHp: number;
}

export const HERO_DEFS: HeroDef[] = [
  {
    id: 'katana',
    sprite: './art/ally_katana.png',
    previewSprite: './art/portrait_katana.png',
    previewVideo: './video/hero_katana.mp4',
    accent: '#38bdf8',
    name: { zh: '樱刃 · 凛', en: 'Rin · Katana' },
    role: { zh: '近战 · 飞剑环绕', en: 'Melee · Orbiting blades' },
    ability: {
      zh: '三把飞剑环绕攻击附近敌人，斩击伤害 +25%',
      en: 'Three orbiting blades strike nearby foes. +25% Slash damage.',
    },
    baseAtk: 25,
    baseHp: 5,
  },
  {
    id: 'mage',
    sprite: './art/ally_mage.png',
    previewSprite: './art/portrait_mage.png',
    previewVideo: './video/hero_mage.mp4',
    accent: '#fbbf24',
    name: { zh: '灵巫 · 雪', en: 'Yuki · Miko' },
    role: { zh: '远程法术 · 爆裂', en: 'Ranged Magic · AoE' },
    ability: {
      zh: '释放追踪灵符爆裂弹，大范围爆炸，领域充能 +30%',
      en: 'Homing talisman orbs explode in AoE, +30% Domain charge',
    },
    baseAtk: 24,
    baseHp: 4,
  },
  {
    id: 'ninja',
    sprite: './art/ally_ninja.png',
    previewSprite: './art/portrait_ninja.png',
    previewVideo: './video/hero_ninja.mp4',
    accent: '#c084fc',
    name: { zh: '影刃 · 紫', en: 'Murasaki · Fan' },
    role: { zh: '扇形连射 · 急速', en: 'Fan Volley · Speed' },
    ability: {
      zh: '每次攻击放出三连扇形飞刃，技能冷却 -15% 攻速 +20%',
      en: 'Fires a 3-blade fan spread every shot, -15% Skill CD & +20% SPD',
    },
    baseAtk: 15,
    baseHp: 4,
  },
];

export function requiredHeroLevel(stage: number): number {
  return stage;
}

// Veteran leaders can withstand and intercept faster late-game waves.
export function heroHp(base: number, level: number): number {
  return base + Math.floor((level - 1) / 2) + Math.max(0, level - 5);
}

export function heroHaste(level: number): number {
  return 12 * Math.max(0, Math.min(10, level) - 5);
}

export function heroUpgradeCost(level: number): number {
  return 120 + (level - 1) * 140;
}

export interface RunModifiers {
  ricochet: number;
  lightning: number;
  shadowClone: number;
  rapidFire: number;
  purpleAmp: number;
  magnetShield: number;
}

export interface CardDef {
  id: CardId;
  tag: Record<Lang, string>;
  title: Record<Lang, string>;
  desc: Record<Lang, string>;
}

export interface UpgradeDef {
  id: UpgradeId;
  baseCost: number;
  costStep: number;
  maxLevel: number;
  title: Record<Lang, string>;
  desc: (lvl: number, lang: Lang) => string;
}

export const CARD_DEFS: CardDef[] = [
  {
    id: 'ricochet',
    tag: { zh: '术式', en: 'TECHNIQUE' },
    title: { zh: '咒弹弹射', en: 'Seal Ricochet' },
    desc: {
      zh: '咒力弹可额外弹射 1 次',
      en: 'Shots bounce to 1 more enemy',
    },
  },
  {
    id: 'lightning',
    tag: { zh: '雷属性', en: 'ELEMENT' },
    title: { zh: '黑闪雷链', en: 'Black Lightning' },
    desc: {
      zh: '每命中 6 次，雷链攻击 3 名敌人',
      en: 'Every 6th hit shocks 3 nearby enemies',
    },
  },
  {
    id: 'shadowClone',
    tag: { zh: '小队', en: 'SQUAD' },
    title: { zh: '小队共鸣', en: 'Squad Resonance' },
    desc: {
      zh: '队员 +1（上限 5），技能冷却 -20%',
      en: '+1 heroine (max 5), -20% skill cooldowns',
    },
  },
  {
    id: 'rapidFire',
    tag: { zh: '攻速', en: 'TEMPO' },
    title: { zh: '咒力涌动', en: 'Cursed Surge' },
    desc: {
      zh: '全队射速 +30%',
      en: '+30% squad attack speed',
    },
  },
  {
    id: 'purpleAmp',
    tag: { zh: '虚式', en: 'VOID' },
    title: { zh: '茈之共鸣', en: 'Hollow Resonance' },
    desc: {
      zh: '领域充能速度 +35%，伤害 +40%',
      en: '+35% Domain charge rate, +40% damage',
    },
  },
  {
    id: 'magnetShield',
    tag: { zh: '结界', en: 'BARRIER' },
    title: { zh: '结界护符', en: 'Shrine Ward' },
    desc: {
      zh: '受到伤害 -35%，击杀咒币 +20%',
      en: '-35% damage taken & +20% mob coins',
    },
  },
];

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: 'squad',
    baseCost: 220,
    costStep: 260,
    maxLevel: 4,
    title: { zh: '英雄生命', en: 'Champion HP' },
    desc: (lvl, lang) =>
      lang === 'zh' ? `出战英雄生命值 +${lvl}` : `Selected champion gets +${lvl} HP`,
  },
  {
    id: 'damage',
    baseCost: 150,
    costStep: 170,
    maxLevel: 15,
    title: { zh: '咒力强度', en: 'Cursed Power' },
    desc: (lvl, lang) =>
      lang === 'zh' ? `全队基础伤害 +${lvl * 15}%` : `Squad base damage +${lvl * 15}%`,
  },
  {
    id: 'cooldown',
    baseCost: 180,
    costStep: 190,
    maxLevel: 10,
    title: { zh: '术式急速', en: 'Skill Haste' },
    desc: (lvl, lang) =>
      lang === 'zh' ? `所有技能冷却 -${lvl * 5}%` : `All technique cooldowns -${lvl * 5}%`,
  },
  {
    id: 'income',
    baseCost: 180,
    costStep: 200,
    maxLevel: 10,
    title: { zh: '招财符咒', en: 'Fortune Charm' },
    desc: (lvl, lang) =>
      lang === 'zh' ? `击杀咒币 +${lvl * 20}%` : `Mob coins +${lvl * 20}%`,
  },
  {
    id: 'domain',
    baseCost: 200,
    costStep: 210,
    maxLevel: 10,
    title: { zh: '领域核心', en: 'Domain Core' },
    desc: (lvl, lang) =>
      lang === 'zh' ? `领域充能效率 +${lvl * 12}%` : `Domain charge rate +${lvl * 12}%`,
  },
];

export const WEAPON_NAMES: Record<WeaponTier, Record<Lang, { name: string; sub: string }>> = {
  0: {
    zh: { name: '咒力弹', sub: '1阶 · 苍蓝' },
    en: { name: 'Cursed Bolt', sub: 'Lv.1 · Azure' },
  },
  1: {
    zh: { name: '斩击符', sub: '2阶 · 利刃' },
    en: { name: 'Slash Seal', sub: 'Lv.2 · Blade' },
  },
  2: {
    zh: { name: '虚式·茈', sub: '3阶 · 爆裂' },
    en: { name: 'Hollow Purple', sub: 'Lv.3 · Blast' },
  },
};

export const I18N: Record<Lang, Record<string, string>> = {
  zh: {
    kicker: '咒术割草 · 动作跑酷',
    titleMain: '樱刃少女团',
    subtitle: 'SAKURA BLADE SQUAD',
    stageWord: '关卡',
    coins: '咒币',
    best: '最高击杀',
    play: '开始战斗',
    playBoost: '二阶武器 + 满大招',
    heroes: '英雄养成',
    heroesTitle: '选择并强化英雄',
    heroSelect: '出战',
    heroSelected: '已出战',
    heroUpgrade: '升级',
    heroFreeLv: '免费升1级',
    dojo: '强化升级',
    dojoAdCoins: '免费领 +180 咒币',
    reviveAd: '满血复活 + 清屏',
    tripleAd: '领取 5 倍咒币',
    allCardsAd: '全选三张',
    rerollAd: '刷新咒印',
    adLabel: '广告',
    sound: '声音',
    previous: '上一关',
    following: '下一关',
    menu: '主页',
    speedLabel: '速度',
    back: '返回',
    controls: '拖动走位 · 1-3 释放咒术技 · 空格 领域展开',
    skillDash: '苍·突进',
    skillSlash: '赫·斩击',
    skillBlackFlash: '黑闪',
    dashToast: '苍·冲击波！（弹反）',
    slashToast: '赫·交叉斩击！',
    blackFlashToast: '黑闪爆发！×2.5',
    domainTitle: '领域展开',
    domainToast: '领域展开 · 无量空处！',
    weaponToast: '术式进化',
    bossToast: '特级咒灵降临！',
    iceToast: '冰封符咒',
    voidToast: '虚空引力',
    checkpointTitle: '选择咒印',
    checkpointSub: '三选一 · 本局生效',
    pause: '已暂停',
    resume: '继续战斗',
    restart: '重新开始',
    quit: '返回主页',
    victoryKicker: '通关胜利',
    victoryTitle: '咒灵已被祓除',
    defeatKicker: '挑战失败',
    defeatTitle: '小队全灭',
    kills: '击杀',
    reward: '咒币奖励',
    squad: '存活小队',
    next: '下一关',
    retry: '再战一次',
    combo: '连击',
    max: '已满',
    ratePrefix: '攻速',
    dmgPrefix: '攻击',
    cdPrefix: '技能冷却',
    domainPrefix: '领域充能',
    heroPrefix: '新队员',
    splashLoading: '正在召唤咒术小队...',
    bossPrefix: '首领',
  },
  en: {
    kicker: 'ANIME CURSED ACTION RUNNER',
    titleMain: 'SAKURA BLADE',
    subtitle: '樱刃少女团',
    stageWord: 'Stage',
    coins: 'Coins',
    best: 'Best',
    play: 'Play',
    playBoost: 'Lv.2 weapon + Domain',
    heroes: 'Heroes',
    heroesTitle: 'Heroes',
    heroSelect: 'Select',
    heroSelected: 'Active',
    heroUpgrade: 'Upgrade',
    heroFreeLv: 'Hero level +1',
    dojo: 'Upgrades',
    dojoAdCoins: 'Claim 180 coins',
    reviveAd: 'Revive + blast',
    tripleAd: 'Claim 5× coins',
    allCardsAd: 'Take all 3',
    rerollAd: 'Reroll',
    adLabel: 'Ad',
    sound: 'Sound',
    previous: 'Previous level',
    following: 'Next level',
    menu: 'Menu',
    speedLabel: 'Speed',
    back: 'Back',
    controls: 'Drag to move · 1-3 Combat Skills · Space Domain',
    skillDash: 'Dash',
    skillSlash: 'Slash',
    skillBlackFlash: 'B.Flash',
    dashToast: 'AZURE DASH! (PARRY)',
    slashToast: 'CRIMSON CROSS-SLASH!',
    blackFlashToast: 'BLACK FLASH! ×2.5',
    domainTitle: 'Domain',
    domainToast: 'DOMAIN EXPANSION!',
    weaponToast: 'TECHNIQUE EVOLVED',
    bossToast: 'SPECIAL-GRADE BOSS!',
    iceToast: 'ICE SEAL',
    voidToast: 'VOID RUPTURE',
    checkpointTitle: 'Choose a Seal',
    checkpointSub: 'Pick one for this run',
    pause: 'Paused',
    resume: 'Resume',
    restart: 'Restart',
    quit: 'Main menu',
    victoryKicker: 'VICTORY',
    victoryTitle: 'Stage Cleared!',
    defeatKicker: 'DEFEAT',
    defeatTitle: 'Squad Fallen',
    kills: 'Kills',
    reward: 'Reward',
    squad: 'Squad',
    next: 'Next stage',
    retry: 'Retry',
    combo: 'COMBO',
    max: 'MAX',
    ratePrefix: 'Speed',
    dmgPrefix: 'Attack',
    cdPrefix: 'Skill CD',
    domainPrefix: 'Domain',
    heroPrefix: 'Heroine',
    splashLoading: 'Summoning Squad...',
    bossPrefix: 'BOSS',
  },
};

export function upgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}
