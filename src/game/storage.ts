import type { HeroId, SaveData, UpgradeId } from './types';

const STORAGE_KEY = 'cursed_rush_save_v3';

const DEFAULT_SAVE: SaveData = {
  lang: 'zh',
  coins: 0,
  stage: 1,
  maxStage: 1,
  bestKills: 0,
  selectedHero: 'katana',
  heroLevels: {
    katana: 1,
    mage: 1,
    ninja: 1,
  },
  upgrades: {
    squad: 0,
    damage: 0,
    cooldown: 0,
    income: 0,
    domain: 0,
  },
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const maxStage =
      typeof parsed.maxStage === 'number' && parsed.maxStage >= 1
        ? Math.min(10, Math.floor(parsed.maxStage))
        : 1;
    const stage =
      typeof parsed.stage === 'number' && parsed.stage >= 1
        ? Math.min(maxStage, Math.floor(parsed.stage))
        : 1;
    const selectedHero: HeroId =
      parsed.selectedHero === 'mage' || parsed.selectedHero === 'ninja' ? parsed.selectedHero : 'katana';
    return {
      lang: parsed.lang === 'en' ? 'en' : 'zh',
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 0,
      stage,
      maxStage,
      bestKills: typeof parsed.bestKills === 'number' && parsed.bestKills >= 0 ? Math.floor(parsed.bestKills) : 0,
      selectedHero,
      heroLevels: {
        katana: clampHeroLvl(parsed.heroLevels?.katana),
        mage: clampHeroLvl(parsed.heroLevels?.mage),
        ninja: clampHeroLvl(parsed.heroLevels?.ninja),
      },
      upgrades: {
        squad: clampLvl(parsed.upgrades?.squad),
        damage: clampLvl(parsed.upgrades?.damage),
        cooldown: clampLvl(parsed.upgrades?.cooldown),
        income: clampLvl(parsed.upgrades?.income),
        domain: clampLvl(parsed.upgrades?.domain),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

function clampLvl(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function clampHeroLvl(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(20, Math.floor(v)) : 1;
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore
  }
}

export function getUpgradeLevel(save: SaveData, id: UpgradeId): number {
  return save.upgrades[id] ?? 0;
}
