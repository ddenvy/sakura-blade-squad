import type { Lang } from './types';

export type PropStyle = 'sakura' | 'peach' | 'lotus' | 'maple' | 'bamboo' | 'snow' | 'neon' | 'cloud' | 'void' | 'hell';

export type BossPattern = 'fan' | 'charge' | 'summon' | 'homing' | 'barrage';

export interface LevelConfig {
  id: number;
  name: Record<Lang, string>;
  subtitle: Record<Lang, string>;
  bossName: Record<Lang, string>;
  bossSprite: string;
  bossSheet?: string;
  hordeSprite: string;
  bossPattern: BossPattern;
  speedMult: number;
  combatMult: number;
  bossHp: number;
  waves: { at: number; count: number; eliteSlots: number }[];
  skyTop: string;
  skyMid: string;
  skyBot: string;
  sunColor: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  dirColor: string;
  roadBase: string;
  roadAccent: string;
  roadEdge: string;
  grassColor: string;
  riverColor: string;
  riverEmissive: string;
  toriiColor: string;
  lanternColor: string;
  canopyColors: string[];
  trunkColor: string;
  petalColors: string[];
  propStyle: PropStyle;
  propSprite: string;
  customSkyUrl?: string;
}

export const STAGE_DURATION = 60;

function buildWaves(stage: number): LevelConfig['waves'] {
  const multiplier = 1.2 ** (stage - 1);
  let baseTotal = 14;
  let total = Math.round(baseTotal * multiplier);
  const eliteLimit = Math.min(4, 1 + Math.floor(stage / 3));
  function eliteSlotsAt(at: number): number {
    if (stage === 1) return at > 15 ? 1 : 0;
    // Preserve early-stage pressure. Give the fastest hordes a gradual ranged buildup.
    return stage <= 5 ? eliteLimit : Math.min(eliteLimit, Math.floor(at / 7));
  }
  const waves = [{ at: 0, count: total, eliteSlots: eliteSlotsAt(0) }];

  // Use the original first-stage rhythm. Round the running total only, so
  // neither frame rate nor rounding each wave changes the final headcount.
  let previous = 0;
  for (let at = 1.6; at < STAGE_DURATION; at += 2.2 - 0.65 * at / STAGE_DURATION) {
    baseTotal += Math.round(18 + 44 * at / STAGE_DURATION);
    const next = Math.round(baseTotal * multiplier);
    const count = next - total;
    const groups = Math.ceil(count / 88);
    // Splitting a formation must not multiply its ranged elite slots.
    const elites = eliteSlotsAt(at);
    for (let i = 1; i <= groups; i++) {
      waves.push({
        at: previous + (at - previous) * i / groups,
        count: Math.floor(count / groups) + (i <= count % groups ? 1 : 0),
        eliteSlots: Math.floor(elites / groups) + (i <= elites % groups ? 1 : 0),
      });
    }
    total = next;
    previous = at;
  }
  return waves;
}

const stageDefinitions: Omit<LevelConfig, 'combatMult' | 'bossHp' | 'waves'>[] = [
  {
    id: 1,
    name: { zh: '樱花神社', en: 'Sakura Shrine' },
    subtitle: { zh: '春风初起', en: 'Spring Breeze' },
    bossName: { zh: '樱骸鬼王', en: 'Thorn Oni' },
    bossSprite: './art/lord_01.webp',
    bossSheet: './art/lord_01_sheet.webp',
    hordeSprite: './art/horde_01.webp',
    bossPattern: 'fan',
    speedMult: 1.0,
    skyTop: '#87ceeb',
    skyMid: '#ffd6e8',
    skyBot: '#fff0d6',
    sunColor: '#fff7d6',
    fogColor: '#f7d9e8',
    fogDensity: 0.008,
    ambientColor: '#fff4eb',
    ambientIntensity: 1.15,
    dirColor: '#fff7dc',
    roadBase: '#dfd2bc',
    roadAccent: '#c4b195',
    roadEdge: '#65bf62',
    grassColor: '#78cf68',
    riverColor: '#67d8e8',
    riverEmissive: '#38bdf8',
    toriiColor: '#e63946',
    lanternColor: '#ffb703',
    canopyColors: ['#ffb3d1', '#ff8fb8', '#ffd1e3'],
    trunkColor: '#7c4d3a',
    petalColors: ['#ffb7d5', '#ffd9e8', '#ff96c0'],
    propStyle: 'sakura',
    propSprite: './art/prop_sakura.png',
    customSkyUrl: './art/sakura_sky.jpg',
  },
  {
    id: 2,
    name: { zh: '桃源夕阳', en: 'Peach Sunset' },
    subtitle: { zh: '落日余晖', en: 'Golden Dusk' },
    bossName: { zh: '噬日狮王', en: 'Sun Devourer' },
    bossSprite: './art/lord_02.webp',
    bossSheet: './art/lord_02_sheet.webp',
    hordeSprite: './art/horde_02.webp',
    bossPattern: 'charge',
    speedMult: 1.09,
    skyTop: '#5b3a78',
    skyMid: '#e87a64',
    skyBot: '#ffd27d',
    sunColor: '#ffef9f',
    fogColor: '#f4a988',
    fogDensity: 0.0085,
    ambientColor: '#ffdfc4',
    ambientIntensity: 1.1,
    dirColor: '#ffc978',
    roadBase: '#d8b798',
    roadAccent: '#b88f6d',
    roadEdge: '#a2a847',
    grassColor: '#98b454',
    riverColor: '#f59e0b',
    riverEmissive: '#fb923c',
    toriiColor: '#c06028',
    lanternColor: '#fde047',
    canopyColors: ['#ff9ebb', '#ffb570', '#ffd6a5'],
    trunkColor: '#6b3e2e',
    petalColors: ['#ffb570', '#ff9ebb', '#fde68a'],
    propStyle: 'peach',
    propSprite: './art/prop_peach.webp',
    customSkyUrl: './art/sky_02.jpg',
  },
  {
    id: 3,
    name: { zh: '翠竹幽径', en: 'Bamboo Mist' },
    subtitle: { zh: '竹影婆娑', en: 'Emerald Grove' },
    bossName: { zh: '翠镰妖将', en: 'Jade Reaper' },
    bossSprite: './art/lord_03.webp',
    bossSheet: './art/lord_03_sheet.webp',
    hordeSprite: './art/horde_03.webp',
    bossPattern: 'summon',
    speedMult: 1.16,
    skyTop: '#164e4a',
    skyMid: '#2f8578',
    skyBot: '#a7f3d0',
    sunColor: '#ecfdf5',
    fogColor: '#7dd3be',
    fogDensity: 0.01,
    ambientColor: '#d1fae5',
    ambientIntensity: 1.05,
    dirColor: '#a7f3d0',
    roadBase: '#b8cbbd',
    roadAccent: '#8ea895',
    roadEdge: '#15803d',
    grassColor: '#2e8b57',
    riverColor: '#14b8a6',
    riverEmissive: '#2dd4bf',
    toriiColor: '#148372',
    lanternColor: '#bef264',
    canopyColors: ['#22c55e', '#4ade80', '#16a34a'],
    trunkColor: '#166534',
    petalColors: ['#86efac', '#bef264', '#d9f99d'],
    propStyle: 'bamboo',
    propSprite: './art/prop_bamboo.png',
    customSkyUrl: './art/sky_03.jpg',
  },
  {
    id: 4,
    name: { zh: '月影莲池', en: 'Moonlit Lotus' },
    subtitle: { zh: '月华流照', en: 'Midnight Magic' },
    bossName: { zh: '月渊蛟龙', en: 'Moon Wyrm' },
    bossSprite: './art/lord_04.webp',
    bossSheet: './art/lord_04_sheet.webp',
    hordeSprite: './art/horde_04.webp',
    bossPattern: 'homing',
    speedMult: 1.24,
    skyTop: '#0f172a',
    skyMid: '#1e3a8a',
    skyBot: '#38bdf8',
    sunColor: '#e0f2fe',
    fogColor: '#1e3a6e',
    fogDensity: 0.0095,
    ambientColor: '#93c5fd',
    ambientIntensity: 0.95,
    dirColor: '#bae6fd',
    roadBase: '#475569',
    roadAccent: '#334155',
    roadEdge: '#38bdf8',
    grassColor: '#1e293b',
    riverColor: '#0284c7',
    riverEmissive: '#38bdf8',
    toriiColor: '#6860bd',
    lanternColor: '#7dd3fc',
    canopyColors: ['#60a5fa', '#818cf8', '#f472b6'],
    trunkColor: '#312e81',
    petalColors: ['#7dd3fc', '#f9a8d4', '#e0f2fe'],
    propStyle: 'lotus',
    propSprite: './art/prop_lotus.webp',
    customSkyUrl: './art/sky_04.jpg',
  },
  {
    id: 5,
    name: { zh: '红叶古寺', en: 'Crimson Temple' },
    subtitle: { zh: '枫火连天', en: 'Autumn Blaze' },
    bossName: { zh: '血羽天狗', en: 'Blood Tengu' },
    bossSprite: './art/lord_05.webp',
    bossSheet: './art/lord_05_sheet.webp',
    hordeSprite: './art/horde_05.webp',
    bossPattern: 'fan',
    speedMult: 1.32,
    skyTop: '#451a03',
    skyMid: '#b45309',
    skyBot: '#fdba74',
    sunColor: '#fef3c7',
    fogColor: '#c26d3a',
    fogDensity: 0.0095,
    ambientColor: '#fed7aa',
    ambientIntensity: 1.05,
    dirColor: '#fdba74',
    roadBase: '#a8846c',
    roadAccent: '#825f49',
    roadEdge: '#ea580c',
    grassColor: '#9a3412',
    riverColor: '#ea580c',
    riverEmissive: '#f97316',
    toriiColor: '#912522',
    lanternColor: '#fbbf24',
    canopyColors: ['#ef4444', '#f97316', '#f59e0b'],
    trunkColor: '#5c2d16',
    petalColors: ['#ef4444', '#fb923c', '#facc15'],
    propStyle: 'maple',
    propSprite: './art/prop_maple.png',
    customSkyUrl: './art/sky_05.jpg',
  },
  {
    id: 6,
    name: { zh: '雪狐圣峰', en: 'Kitsune Snow Peak' },
    subtitle: { zh: '冰霜灵境', en: 'Frost Wind' },
    bossName: { zh: '九尾霜狐', en: 'Nine Tails' },
    bossSprite: './art/lord_06.webp',
    bossSheet: './art/lord_06_sheet.webp',
    hordeSprite: './art/horde_06.webp',
    bossPattern: 'homing',
    speedMult: 1.4,
    skyTop: '#1e1b4b',
    skyMid: '#4f46e5',
    skyBot: '#c7d2fe',
    sunColor: '#f8fafc',
    fogColor: '#a5b4fc',
    fogDensity: 0.0095,
    ambientColor: '#e0e7ff',
    ambientIntensity: 1.15,
    dirColor: '#ffffff',
    roadBase: '#dbeafe',
    roadAccent: '#93c5fd',
    roadEdge: '#60a5fa',
    grassColor: '#e2e8f0',
    riverColor: '#38bdf8',
    riverEmissive: '#7dd3fc',
    toriiColor: '#569cd4',
    lanternColor: '#a5f3fc',
    canopyColors: ['#e0f2fe', '#bae6fd', '#c4b5fd'],
    trunkColor: '#475569',
    petalColors: ['#ffffff', '#bae6fd', '#e0e7ff'],
    propStyle: 'snow',
    propSprite: './art/prop_snow.png',
    customSkyUrl: './art/sky_06.jpg',
  },
  {
    id: 7,
    name: { zh: '霓虹涩谷', en: 'Neon Shibuya' },
    subtitle: { zh: '涩谷事变', en: 'Cursed Metro' },
    bossName: { zh: '霓光虎煞', en: 'Neon Fang' },
    bossSprite: './art/lord_07.webp',
    bossSheet: './art/lord_07_sheet.webp',
    hordeSprite: './art/horde_07.webp',
    bossPattern: 'charge',
    speedMult: 1.48,
    skyTop: '#090717',
    skyMid: '#3b0764',
    skyBot: '#7e22ce',
    sunColor: '#f5d0fe',
    fogColor: '#1b1138',
    fogDensity: 0.0105,
    ambientColor: '#c084fc',
    ambientIntensity: 0.9,
    dirColor: '#e0f2fe',
    roadBase: '#1e1b38',
    roadAccent: '#111026',
    roadEdge: '#38bdf8',
    grassColor: '#0f0c24',
    riverColor: '#4c1d95',
    riverEmissive: '#a855f7',
    toriiColor: '#fa149e',
    lanternColor: '#38bdf8',
    canopyColors: ['#38bdf8', '#a855f7', '#fb7185'],
    trunkColor: '#1e1b4b',
    petalColors: ['#38bdf8', '#e879f9', '#fb7185'],
    propStyle: 'neon',
    propSprite: './art/prop_neon.png',
    customSkyUrl: './art/shibuya_sky.jpg',
  },
  {
    id: 8,
    name: { zh: '云海仙宫', en: 'Skyline Sanctuary' },
    subtitle: { zh: '九天云阶', en: 'Cloud Palace' },
    bossName: { zh: '六臂天尊', en: 'Six Armed Sun' },
    bossSprite: './art/lord_08.webp',
    bossSheet: './art/lord_08_sheet.webp',
    hordeSprite: './art/horde_08.webp',
    bossPattern: 'barrage',
    speedMult: 1.56,
    skyTop: '#1d4ed8',
    skyMid: '#60a5fa',
    skyBot: '#fef08a',
    sunColor: '#ffffff',
    fogColor: '#dbeafe',
    fogDensity: 0.0082,
    ambientColor: '#fef9c3',
    ambientIntensity: 1.25,
    dirColor: '#ffffff',
    roadBase: '#f8fafc',
    roadAccent: '#fde68a',
    roadEdge: '#f59e0b',
    grassColor: '#e0f2fe',
    riverColor: '#fbbf24',
    riverEmissive: '#fde047',
    toriiColor: '#e9a52e',
    lanternColor: '#fef08a',
    canopyColors: ['#ffffff', '#fef08a', '#bae6fd'],
    trunkColor: '#d97706',
    petalColors: ['#fde047', '#ffffff', '#93c5fd'],
    propStyle: 'cloud',
    propSprite: './art/prop_cloud.png',
    customSkyUrl: './art/sky_08.jpg',
  },
  {
    id: 9,
    name: { zh: '虚空裂隙', en: 'Void Rift' },
    subtitle: { zh: '无量深渊', en: 'Astral Fracture' },
    bossName: { zh: '深渊魔眼', en: 'Void Maw' },
    bossSprite: './art/lord_09.webp',
    bossSheet: './art/lord_09_sheet.webp',
    hordeSprite: './art/horde_09.webp',
    bossPattern: 'summon',
    speedMult: 1.64,
    skyTop: '#090314',
    skyMid: '#4c1d95',
    skyBot: '#c026d3',
    sunColor: '#f0abfc',
    fogColor: '#2e1065',
    fogDensity: 0.011,
    ambientColor: '#d8b4fe',
    ambientIntensity: 0.95,
    dirColor: '#f0abfc',
    roadBase: '#271745',
    roadAccent: '#140a29',
    roadEdge: '#d946ef',
    grassColor: '#130726',
    riverColor: '#701a75',
    riverEmissive: '#e879f9',
    toriiColor: '#8626d4',
    lanternColor: '#f0abfc',
    canopyColors: ['#a855f7', '#d946ef', '#6366f1'],
    trunkColor: '#1e1b4b',
    petalColors: ['#e879f9', '#a855f7', '#38bdf8'],
    propStyle: 'void',
    propSprite: './art/prop_void.png',
    customSkyUrl: './art/sky_09.jpg',
  },
  {
    id: 10,
    name: { zh: '炼狱魔境', en: 'MAGICAL HELL' },
    subtitle: { zh: '终章 · 魔焰炼狱', en: 'Final · Demon Throne' },
    bossName: { zh: '炼狱龙皇', en: 'Hell Emperor' },
    bossSprite: './art/lord_10.webp',
    bossSheet: './art/lord_10_sheet.webp',
    hordeSprite: './art/horde_10.webp',
    bossPattern: 'barrage',
    speedMult: 1.72,
    skyTop: '#160408',
    skyMid: '#7f1d1d',
    skyBot: '#f97316',
    sunColor: '#ff4500',
    fogColor: '#450a0a',
    fogDensity: 0.012,
    ambientColor: '#fca5a5',
    ambientIntensity: 1.0,
    dirColor: '#fb923c',
    roadBase: '#261418',
    roadAccent: '#dc2626',
    roadEdge: '#f97316',
    grassColor: '#1c090c',
    riverColor: '#ea580c',
    riverEmissive: '#ff4500',
    toriiColor: '#b0270a',
    lanternColor: '#ff2a5f',
    canopyColors: ['#ef4444', '#f97316', '#991b1b'],
    trunkColor: '#18181b',
    petalColors: ['#ff4500', '#fbbf24', '#fb7185'],
    propStyle: 'hell',
    propSprite: './art/prop_hell.png',
    customSkyUrl: './art/sky_10.jpg',
  },
];

// Enemy stats compound independently of the road speed and wave density.
export const LEVELS: LevelConfig[] = stageDefinitions.map(level => ({
  ...level,
  waves: buildWaves(level.id),
  combatMult: 1.1 ** (level.id - 1),
  bossHp: 3333 + 500 * (level.id - 1),
}));

export function getLevelConfig(stage: number): LevelConfig {
  const idx = Math.max(0, Math.min(LEVELS.length - 1, stage - 1));
  return LEVELS[idx];
}
