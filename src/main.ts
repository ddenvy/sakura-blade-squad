import './style.css';
import { RewardedAdService } from './game/ads';
import { CursedRushEngine, type HudSnapshot } from './game/engine';
import { MenuHeroStage } from './game/heroStage';
import { LEVELS, getLevelConfig } from './game/levels';
import { getUpgradeLevel, loadSave, persistSave } from './game/storage';
import {
  HERO_DEFS,
  I18N,
  UPGRADE_DEFS,
  WEAPON_NAMES,
  heroUpgradeCost,
  heroHaste,
  heroHp,
  requiredHeroLevel,
  upgradeCost,
  type CardDef,
  type HeroId,
  type Lang,
  type SkillId,
} from './game/types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Resolve CSS background art URLs relative to document URL (works on localhost, subpath GitHub Pages & WeChat)
(function initCssArtUrls() {
  const root = document.documentElement.style;
  const resolve = (p: string) => `url("${new URL(p, window.location.href).href}")`;
  root.setProperty('--bg-splash', resolve('./art/splash_bg.jpg'));
  root.setProperty('--seal-icons', resolve('./art/seals.webp'));
  root.setProperty('--bg-menu', resolve('./art/menu_bg.jpg'));
  root.setProperty('--btn-primary', resolve('./art/btn_primary.png'));
  root.setProperty('--btn-ad', resolve('./art/btn_ad.png'));
  root.setProperty('--btn-secondary', resolve('./art/btn_secondary.png'));
  root.setProperty('--btn-domain', resolve('./art/btn_domain.png'));
})();

const save = loadSave();
const ads = new RewardedAdService();
ads.bindModal();

let toastTimer = 0;
let flashTimer = 0;
let dmgTimer = 0;
let currentOfferedCards: CardDef[] = [];
let lastVictory = false;
let lastRewardCoins = 0;
let paidBeforeRevive = 0;
let tripleClaimed = false;
let canReviveNow = true;

const canvas = $<HTMLCanvasElement>('game-canvas');
const hudTop = $('hud-top');
const squadBadge = $('squad-badge');
const squadSize = $('squad-size');
const squadHp = $('squad-hp');
const bossHealth = $('boss-health');
const bossPortrait = $<HTMLImageElement>('boss-portrait');
const hudBottom = $('hud-bottom');
const bannerToast = $('banner-toast');
const fxFlash = $('fx-flash');
const fxDmg = $('fx-dmg');

const overlayMenu = $('overlay-menu');
const overlayHeroes = $('overlay-heroes');
const overlayDojo = $('overlay-dojo');
const overlayCards = $('overlay-cards');
const overlayPause = $('overlay-pause');
const overlayEnd = $('overlay-end');

const heroStage = new MenuHeroStage(
  $<HTMLCanvasElement>('menu-hero-canvas'),
  $('menu-hero-stage'),
  $('hero-glow-aura')
);

const engine = new CursedRushEngine(canvas, save, {
  onHudUpdate: updateHud,
  onSquadPosition(x, y) {
    squadBadge.style.setProperty('--x', `${Math.round(x * window.innerWidth)}px`);
    squadBadge.style.setProperty('--y', `${Math.round(y * window.innerHeight)}px`);
  },
  onToast: showToast,
  onSkillFlash: triggerSkillFlash,
  onDamageFlash: triggerDamageFlash,
  onShowCards: showCardsOverlay,
  onEnd: handleRunEnd,
});

type Glyph = 'coin' | 'trophy' | 'pause' | 'sound' | 'muted' | 'left' | 'right' | 'lock'
  | 'swords' | 'heroes' | 'up' | 'home' | 'again' | 'play';

function glyph(name: Glyph): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('ui-icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#glyph-' + name);
  svg.append(use);
  return svg;
}

function action(id: string, icon: Glyph, label: string): void {
  $(id).replaceChildren(glyph(icon), label);
}

function rewardAction(id: string, label: string): void {
  const badge = document.createElement('small');
  badge.textContent = I18N[save.lang].adLabel;
  $(id).replaceChildren(label, badge);
}

document.querySelectorAll('.coin-chip, .reward-value').forEach(el => el.prepend(glyph('coin')));
document.querySelector('.record-chip')!.prepend(glyph('trophy'));
document.querySelector('.kill-chip')!.prepend(glyph('swords'));
$('btn-pause').append(glyph('pause'));
$('btn-lvl-prev').append(glyph('left'));
for (const id of ['btn-mute', 'btn-menu-mute']) {
  $(id).append(glyph('sound'));
  $(id).setAttribute('aria-pressed', 'true');
}

function showToast(text: string): void {
  bannerToast.textContent = text;
  bannerToast.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    bannerToast.classList.add('hidden');
  }, 1500);
}

function triggerSkillFlash(kind: SkillId): void {
  fxFlash.className = `fx-flash ${kind}`;
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    fxFlash.className = 'fx-flash';
  }, kind === 'blackflash' ? 160 : 100);
}

function triggerDamageFlash(): void {
  fxDmg.className = 'fx-dmg hit';
  window.clearTimeout(dmgTimer);
  dmgTimer = window.setTimeout(() => {
    fxDmg.className = 'fx-dmg';
  }, 140);
}

function comboRank(c: number): string {
  if (c >= 120) return 'SSS';
  if (c >= 80) return 'SS';
  if (c >= 50) return 'S';
  if (c >= 25) return 'A';
  if (c >= 12) return 'B';
  return 'C';
}

function trainingState() {
  const level = save.heroLevels[save.selectedHero];
  const required = requiredHeroLevel(save.stage);
  const short = Math.max(0, heroUpgradeCost(level) - save.coins);
  const replay = Math.min(save.stage, level);
  return { level, required, short, replay, needsTraining: level < required };
}

function refreshEntry(): void {
  const t = I18N[save.lang];
  const { required, level, needsTraining, short, replay } = trainingState();
  const zh = save.lang === 'zh';
  const cfg = getLevelConfig(save.stage);
  $('lvl-sub').textContent = needsTraining
    ? (zh ? `英雄 Lv.${level} · 需要 Lv.${required}` : `Hero Lv.${level} · Requires Lv.${required}`)
    : `${cfg.subtitle[save.lang]} · ${t.speedLabel} ${cfg.speedMult.toFixed(2)}×`;
  if (needsTraining && short) action('btn-play', 'again', zh ? `重玩第 ${replay} 关` : `Replay stage ${replay}`);
  else action('btn-play', needsTraining ? 'up' : 'swords', needsTraining ? t.heroes : t.play);
  rewardAction('btn-play-ad', needsTraining
    ? (zh ? `本局 Lv.${required} + 满大招` : `Lv.${required} this run + Domain`) : t.playBoost);
}

function refreshLevelPicker(): void {
  if (save.stage > save.maxStage) save.stage = save.maxStage;
  if (save.stage < 1) save.stage = 1;
  const cfg = getLevelConfig(save.stage);
  $('lvl-name').textContent = `${cfg.id}/10 · ${cfg.name[save.lang]}`;
  refreshEntry();
  const prevBtn = $<HTMLButtonElement>('btn-lvl-prev');
  const nextBtn = $<HTMLButtonElement>('btn-lvl-next');
  prevBtn.disabled = save.stage <= 1;
  const nextLocked = save.stage >= save.maxStage;
  nextBtn.disabled = nextLocked;
  nextBtn.replaceChildren(glyph(nextLocked && save.stage < LEVELS.length ? 'lock' : 'right'));
  engine.applyBiome(save.stage);
}

function applyLang(lang: Lang): void {
  save.lang = lang;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  persistSave(save);
  engine.setSave(save);

  const t = I18N[lang];
  for (const locale of ['zh', 'en']) {
    const button = $(`btn-lang-${locale}`);
    button.classList.toggle('active', lang === locale);
    button.setAttribute('aria-pressed', String(lang === locale));
  }

  $('btn-lvl-prev').setAttribute('aria-label', t.previous);
  $('btn-lvl-next').setAttribute('aria-label', t.following);
  $('btn-pause').setAttribute('aria-label', t.pause);
  for (const id of ['btn-mute', 'btn-menu-mute']) $(id).setAttribute('aria-label', t.sound);
  $('menu-kicker').textContent = t.kicker;
  $('menu-title-main').textContent = t.titleMain;
  $('menu-subtitle').textContent = t.subtitle;
  action('btn-heroes', 'heroes', t.heroes);
  action('btn-dojo', 'up', t.dojo);
  $('controls-hint').textContent = t.controls;

  $('heroes-title').textContent = t.heroesTitle;
  rewardAction('btn-heroes-ad', t.heroFreeLv);
  action('btn-heroes-close', 'left', t.back);

  $('dojo-title').textContent = t.dojo;
  rewardAction('btn-dojo-ad', t.dojoAdCoins);
  action('btn-dojo-close', 'left', t.back);

  $('cards-title').textContent = t.checkpointTitle;
  $('cards-sub').textContent = t.checkpointSub;
  rewardAction('btn-cards-all', t.allCardsAd);
  rewardAction('btn-cards-reroll', t.rerollAd);
  action('btn-end-menu', 'home', t.menu);

  $('pause-title').textContent = t.pause;
  action('btn-resume', 'play', t.resume);
  action('btn-restart', 'again', t.restart);
  action('btn-quit', 'home', t.quit);

  $('end-kills-k').textContent = t.kills;
  $('end-coins-k').textContent = t.reward;
  $('end-squad-k').textContent = t.squad;
  action('btn-end-dojo', 'up', t.dojo);

  $('domain-title').textContent = t.domainTitle;

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && t[key]) el.textContent = t[key];
  });

  refreshMenuMeta();
  refreshChampionPreview();
  refreshLevelPicker();
  renderHeroes();
  renderDojo();
}

function refreshChampionPreview(): void {
  refreshEntry();
  if (!overlayEnd.classList.contains('hidden')) refreshEndProgress();
  const hero = HERO_DEFS.find((h) => h.id === save.selectedHero) ?? HERO_DEFS[0];
  heroStage.setHero(hero);
  const lv = save.heroLevels[hero.id] ?? 1;
  $('champ-name').textContent = `${hero.name[save.lang]} Lv.${lv}`;
  $('champ-role').textContent = hero.role[save.lang];
  HERO_DEFS.forEach((h) => {
    $(`champ-${h.id}`).setAttribute('aria-pressed', String(h.id === save.selectedHero));
    $(`champ-${h.id}`).classList.toggle('active', h.id === save.selectedHero);
    $(`champ-${h.id}-lv`).textContent = `Lv.${save.heroLevels[h.id] ?? 1}`;
  });
}

function renderHeroes(): void {
  const list = $('heroes-list');
  list.innerHTML = '';
  $('heroes-coins').textContent = `${save.coins}`;
  const t = I18N[save.lang];

  $<HTMLButtonElement>('btn-heroes-ad').disabled = save.heroLevels[save.selectedHero] >= 20;
  for (const h of HERO_DEFS) {
    const lv = save.heroLevels[h.id] ?? 1;
    const isSel = save.selectedHero === h.id;
    const isMax = lv >= 20;
    const cost = heroUpgradeCost(lv);
    const atk = Math.round(h.baseAtk * (1 + (lv - 1) * 0.18));
    const hp = heroHp(h.baseHp, lv) + save.upgrades.squad;
    const haste = heroHaste(lv);

    const card = document.createElement('div');
    card.className = `hero-card${isSel ? ' selected' : ''}`;
    card.innerHTML = `
      <img class="hero-avatar" src="${h.previewSprite}" alt="${h.id}" />
      <div class="hero-meta">
        <div class="hero-title-row">
          <div class="hero-name">${h.name[save.lang]} <span class="level-tag">Lv.${lv}</span></div>
        </div>
        <div class="hero-role">${h.role[save.lang]}</div>
        <div class="hero-ability">${h.ability[save.lang]}</div>
        <div class="hero-stats">ATK ${atk} · HP ${hp}${haste ? ` · ${save.lang === 'zh' ? '攻速' : 'ASPD'} +${haste}%` : ''}</div>
      </div>
    `;

    const actions = document.createElement('div');
    actions.className = 'hero-actions';

    const selBtn = document.createElement('button');
    selBtn.className = `hero-sel-btn${isSel ? ' active' : ''}`;
    selBtn.setAttribute('aria-pressed', String(isSel));
    selBtn.textContent = isSel ? t.heroSelected : t.heroSelect;
    selBtn.addEventListener('click', () => {
      save.selectedHero = h.id;
      persistSave(save);
      engine.setSave(save);
      refreshChampionPreview();
      renderHeroes();
    });

    const upBtn = document.createElement('button');
    upBtn.className = 'hero-up-btn';
    if (isMax) upBtn.textContent = t.max;
    else upBtn.append(t.heroUpgrade, glyph('coin'), String(cost));
    upBtn.disabled = isMax || save.coins < cost;
    upBtn.addEventListener('click', () => {
      if (isMax || save.coins < cost) return;
      save.coins -= cost;
      save.heroLevels[h.id] = lv + 1;
      persistSave(save);
      engine.setSave(save);
      refreshMenuMeta();
      refreshChampionPreview();
      renderHeroes();
    });

    actions.append(selBtn, upBtn);
    card.appendChild(actions);
    list.appendChild(card);
  }
}

function refreshMenuMeta(): void {
  refreshEntry();
  if (!overlayEnd.classList.contains('hidden')) refreshEndProgress();
  $('meta-coins').textContent = `${save.coins}`;
  $('meta-best').textContent = `${save.bestKills}`;
  $('dojo-coins').textContent = `${save.coins}`;
  $('heroes-coins').textContent = `${save.coins}`;
}

const duelCues = {
  en: {
    phase: 'Next phase · Faster attacks',
    ready: 'Move the diamond out of red', fan: 'Blade fan · Dodge or parry',
    homing: 'Locked on · Move now', tracking: 'Tracking…', charge: 'Rush · Sidestep',
    summon: 'Spirits · Find the gap', barrage: 'Blade rain · Find the gap',
    hit: 'Hit!', dodge: 'Dodge · Counterstrike', parry: 'Perfect parry!',
  },
  zh: {
    phase: '下一阶段 · 攻击加速',
    ready: '移动菱形标记，避开红区', fan: '飞刃 · 闪避或弹反',
    homing: '已锁定 · 快闪避', tracking: '追踪中…', charge: '冲锋 · 向两侧闪避',
    summon: '召唤 · 寻找空隙', barrage: '剑雨 · 寻找空隙',
    hit: '受到攻击！', dodge: '闪避 · 反击', parry: '完美弹反！',
  },
};

function updateHud(snap: HudSnapshot): void {
  const t = I18N[save.lang];
  canReviveNow = snap.canRevive;
  const playing = snap.phase === 'playing';
  squadBadge.classList.toggle('hidden', !playing);
  if (playing) {
    const size = `${snap.squadCount}/5`;
    const hp = String(snap.squadHp);
    if (squadSize.textContent !== size) squadSize.textContent = size;
    if (squadHp.textContent !== hp) squadHp.textContent = hp;
  }
  const hideHud = snap.phase === 'menu' || snap.phase === 'celebrating' || snap.phase === 'victory';
  const ribbon = $('victory-ribbon');
  ribbon.classList.toggle('hidden', snap.phase !== 'celebrating');
  if (snap.phase === 'celebrating') {
    bannerToast.classList.add('hidden');
    ribbon.querySelector('strong')!.textContent = t.victoryKicker;
    ribbon.querySelector('span')!.textContent = snap.levelName;
  }
  hudTop.classList.toggle('hidden', hideHud);
  hudBottom.classList.toggle('hidden', hideHud);
  overlayMenu.classList.toggle('hidden', snap.phase !== 'menu');
  heroStage.setVisible(snap.phase === 'menu');
  overlayPause.classList.toggle('hidden', snap.phase !== 'paused');
  if (snap.phase === 'paused') $('btn-restart').classList.toggle('hidden', trainingState().needsTraining);
  overlayCards.classList.toggle('hidden', snap.phase !== 'cards');
  overlayEnd.classList.toggle('hidden', snap.phase !== 'victory' && snap.phase !== 'defeat');

  const boss = snap.boss;
  const cue = $('duel-cue');
  hudTop.classList.toggle('duel', !!boss);
  bossHealth.classList.toggle('hidden', !boss || !playing);
  cue.classList.toggle('hidden', !boss || !playing);
  if (boss) {
    $('stage-label').textContent = `${t.bossPrefix} ${['I','II','III'][boss.phase - 1]} · ${boss.name}`;
    const portrait = getLevelConfig(snap.stage).bossSprite;
    if (bossPortrait.getAttribute('src') !== portrait) bossPortrait.src = portrait;
    const ratio = boss.hp / boss.maxHp;
    bossHealth.style.setProperty('--hp', String(ratio));
    bossHealth.setAttribute('aria-label', `${boss.name} HP`);
    bossHealth.setAttribute('aria-valuemax', String(boss.maxHp));
    bossHealth.setAttribute('aria-valuenow', String(boss.hp));
    $('boss-hp-value').textContent = `HP  ${boss.hp} / ${boss.maxHp}`;
    $('boss-hp-percent').textContent = `${Math.max(1, Math.round(ratio * 100))}%`;
    cue.textContent = duelCues[save.lang][boss.cue];
    cue.classList.toggle('danger', boss.danger || boss.cue === 'hit');
    cue.classList.toggle('success', boss.cue === 'dodge' || boss.cue === 'parry');
  } else {
    $('stage-label').textContent = `${snap.stage}/10 · ${snap.levelName} (${snap.speedMult.toFixed(2)}×)`;
    $('progress-fill').style.width = `${snap.progress * 100}%`;
  }
  $('hud-coins').textContent = `${snap.coinsRun}`;
  $('hud-kills').textContent = `${snap.kills}`;

  const comboBadge = $('combo-badge');
  if (snap.combo >= 4 && playing) {
    comboBadge.classList.remove('hidden');
    $('combo-count').textContent = `${snap.combo}`;
    $('combo-label').textContent = `${comboRank(snap.combo)} · ${t.combo}`;
  } else {
    comboBadge.classList.add('hidden');
  }

  const wInfo = WEAPON_NAMES[snap.weaponTier][save.lang];
  $('weapon-name').textContent = wInfo.name;
  $('weapon-sub').textContent = wInfo.sub;

  (['dash', 'slash', 'blackflash'] as SkillId[]).forEach((sk) => {
    const cd = snap.skillCooldowns[sk];
    const btn = $<HTMLButtonElement>(`skill-${sk}`);
    const cdEl = $(`cd-${sk}`);
    btn.disabled = cd > 0;
    if (cd > 0) {
      cdEl.classList.add('active');
      cdEl.textContent = cd >= 1 ? `${Math.ceil(cd)}` : cd.toFixed(1);
    } else {
      cdEl.classList.remove('active');
      cdEl.textContent = '';
    }
  });

  const btnDomain = $<HTMLButtonElement>('btn-domain');
  const pct = Math.floor(snap.domainCharge);
  $('domain-pct').textContent = snap.domainActive ? 'MAX' : `${pct}%`;
  const ready = !snap.domainActive && pct >= 100;
  btnDomain.disabled = !ready;
  btnDomain.classList.toggle('ready', ready);
  $('domain-title').textContent = t.domainTitle;
}

function showCardsOverlay(cards: CardDef[]): void {
  currentOfferedCards = cards;
  const grid = $('cards-grid');
  grid.innerHTML = '';
  for (const card of cards) {
    const btn = document.createElement('button');
    btn.className = 'rogue-card';
    btn.dataset.seal = card.id;
    btn.innerHTML = `
      <span class="rogue-icon" aria-hidden="true"></span>
      <span class="rogue-copy">
        <span class="rogue-heading">
          <strong>${card.title[save.lang]}</strong>
          <span class="rogue-tag">${card.tag[save.lang]}</span>
        </span>
        <span class="rogue-desc">${card.desc[save.lang]}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      overlayCards.classList.add('hidden');
      engine.applyCard(card.id);
    });
    grid.appendChild(btn);
  }
  overlayCards.classList.remove('hidden');
  overlayCards.scrollTop = 0;
  grid.querySelector('button')?.focus({ preventScroll: true });
}

overlayCards.addEventListener('keydown', (event) => {
  const controls = Array.from(overlayCards.querySelectorAll('button'));
  const index = controls.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
  const backward = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
  if (!forward && !backward && event.key !== 'Tab') return;
  event.preventDefault();
  const step = backward || (event.key === 'Tab' && event.shiftKey) ? -1 : 1;
  controls[(index + step + controls.length) % controls.length].focus();
});

function refreshEndProgress(): void {
  const t = I18N[save.lang];
  const { required, level, short, replay, needsTraining } = trainingState();
  const hint = $('end-progress');
  hint.classList.toggle('hidden', !needsTraining);
  if (!needsTraining) {
    action('btn-end-next', lastVictory ? 'right' : 'again', lastVictory ? t.next : t.retry);
    return;
  }
  const zh = save.lang === 'zh';
  const target = zh ? `第 ${save.stage} 关需英雄 Lv.${required}` : `Stage ${save.stage} needs Lv.${required}`;
  const detail = short
    ? (zh ? `升到 Lv.${level + 1} 还差 ${short} 咒币` : `${short} more coins for Lv.${level + 1}`)
    : (zh ? '可以升级了' : 'Upgrade ready');
  hint.textContent = `${target} · ${detail}`;
  if (short) action('btn-end-next', 'again', zh ? `重玩第 ${replay} 关` : `Replay stage ${replay}`);
  else action('btn-end-next', 'up', t.heroes);
}

function handleRunEnd(victory: boolean, kills: number, rewardCoins: number, squadLeft: number): void {
  const t = I18N[save.lang];
  lastVictory = victory;
  lastRewardCoins = rewardCoins;
  tripleClaimed = false;

  // A revived run includes the kills already credited on the defeat screen.
  save.coins += Math.max(0, rewardCoins - paidBeforeRevive);
  paidBeforeRevive = 0;
  if (kills > save.bestKills) save.bestKills = kills;
  if (victory && save.stage < LEVELS.length) {
    const unlocked = Math.min(LEVELS.length, save.stage + 1);
    save.maxStage = Math.max(save.maxStage, unlocked);
    save.stage = unlocked;
  }
  persistSave(save);
  engine.setSave(save);
  refreshMenuMeta();
  refreshLevelPicker();

  $('end-kicker').replaceChildren(glyph(victory ? 'trophy' : 'swords'), victory ? t.victoryKicker : t.defeatKicker);
  $('end-title').textContent = victory ? t.victoryTitle : t.defeatTitle;
  $('end-kills').textContent = `${kills}`;
  $('end-coins').textContent = `${rewardCoins}`;
  $('end-squad').textContent = `${squadLeft}/5`;
  refreshEndProgress();

  // Rewarded Ad CTA on End Screen: Revive on defeat (1st time), or ×5 Coins on victory / post-revive defeat!
  rewardAction('btn-end-ad', !victory && canReviveNow ? t.reviveAd : t.tripleAd);
  $('btn-end-ad').classList.toggle('hidden', !rewardCoins && (victory || !canReviveNow));
}

function renderDojo(): void {
  const list = $('dojo-list');
  list.innerHTML = '';
  $('dojo-coins').textContent = `${save.coins}`;
  const t = I18N[save.lang];

  for (const def of UPGRADE_DEFS) {
    const lvl = getUpgradeLevel(save, def.id);
    const isMax = lvl >= def.maxLevel;
    const cost = upgradeCost(def, lvl);
    const canBuy = !isMax && save.coins >= cost;

    const row = document.createElement('div');
    row.className = 'dojo-item';
    row.dataset.seal = {
      squad: 'shadowClone', damage: 'lightning', cooldown: 'rapidFire', income: 'magnetShield', domain: 'purpleAmp',
    }[def.id];
    row.innerHTML = `
      <span class="rogue-icon" aria-hidden="true"></span>
      <div class="dojo-info">
        <div class="dojo-name">${def.title[save.lang]} <span class="level-tag">Lv.${lvl}</span></div>
        <div class="dojo-desc">${def.desc(lvl, save.lang)}</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.className = 'dojo-buy';
    if (isMax) btn.textContent = t.max;
    else btn.append(glyph('coin'), String(cost));
    btn.setAttribute('aria-label', `${def.title[save.lang]} · ${isMax ? t.max : cost + ' ' + t.coins}`);
    btn.disabled = !canBuy;
    btn.addEventListener('click', () => {
      if (save.coins < cost || lvl >= def.maxLevel) return;
      save.coins -= cost;
      save.upgrades[def.id] = lvl + 1;
      persistSave(save);
      engine.setSave(save);
      refreshMenuMeta();
      renderDojo();
    });
    row.appendChild(btn);
    list.appendChild(row);
  }
}

// Level selector arrows (only unlocked levels 1..maxStage!)
$('btn-lvl-prev').addEventListener('click', () => {
  if (save.stage <= 1) return;
  save.stage -= 1;
  persistSave(save);
  refreshMenuMeta();
  refreshLevelPicker();
});

$('btn-lvl-next').addEventListener('click', () => {
  if (save.stage >= save.maxStage) return;
  save.stage += 1;
  persistSave(save);
  refreshMenuMeta();
  refreshLevelPicker();
});

$('btn-lang-zh').addEventListener('click', () => applyLang('zh'));
$('btn-lang-en').addEventListener('click', () => applyLang('en'));

function startOrTrain(): void {
  paidBeforeRevive = 0;
  const { needsTraining, short, replay } = trainingState();
  if (needsTraining) {
    if (!short) {
      openHeroes();
      return;
    }
    save.stage = replay;
    persistSave(save);
  }
  engine.startStage(save.stage, false);
}

$('btn-play').addEventListener('click', startOrTrain);

// Ad Placement 1: Start Boost (level 2 weapon + 100% Domain)
$('btn-play-ad').addEventListener('click', async () => {
  const ok = await ads.showRewarded('start_boost', save.lang);
  if (ok) {
    paidBeforeRevive = 0;
    engine.startStage(save.stage, true);
  }
});

// Champion quick-select buttons directly on Main Menu
(['katana', 'mage', 'ninja'] as HeroId[]).forEach((hid) => {
  $(`champ-${hid}`).addEventListener('click', () => {
    save.selectedHero = hid;
    persistSave(save);
    engine.setSave(save);
    refreshChampionPreview();
    renderHeroes();
  });
});

function openHeroes(): void {
  renderHeroes();
  overlayHeroes.classList.remove('hidden');
  $('heroes-list').scrollTop = 0;
}
$('btn-heroes').addEventListener('click', openHeroes);

$('btn-heroes-close').addEventListener('click', () => {
  overlayHeroes.classList.add('hidden');
});

$('btn-heroes-ad').addEventListener('click', async () => {
  const curLv = save.heroLevels[save.selectedHero] ?? 1;
  if (curLv >= 20) return;
  const ok = await ads.showRewarded('free_hero_lv', save.lang);
  if (ok) {
    save.heroLevels[save.selectedHero] = curLv + 1;
    persistSave(save);
    engine.setSave(save);
    refreshChampionPreview();
    renderHeroes();
    showToast(`Lv.${curLv + 1}!`);
  }
});

$('btn-dojo').addEventListener('click', () => {
  renderDojo();
  overlayDojo.classList.remove('hidden');
  $('dojo-list').scrollTop = 0;
});

// Ad Placement 2: Free +180 coins in Dojo
$('btn-dojo-ad').addEventListener('click', async () => {
  const ok = await ads.showRewarded('free_coins', save.lang);
  if (ok) {
    save.coins += 180;
    persistSave(save);
    engine.setSave(save);
    refreshMenuMeta();
    renderDojo();
    showToast('+180 ' + I18N[save.lang].coins);
  }
});

$('btn-dojo-close').addEventListener('click', () => {
  overlayDojo.classList.add('hidden');
});

// Prevent repeated selections (including keyboard activation) behind the reward overlay.
async function requestSealReward(placement: 'all_cards' | 'reroll_cards'): Promise<void> {
  const controls = overlayCards.querySelectorAll('button');
  const previous = document.activeElement as HTMLElement | null;
  controls.forEach(button => { button.disabled = true; });
  let granted = false;
  try {
    granted = await ads.showRewarded(placement, save.lang);
  } finally {
    controls.forEach(button => { button.disabled = false; });
    if (!granted) previous?.focus();
  }
  if (!granted) return;
  if (placement === 'reroll_cards') {
    engine.rerollCards();
  } else {
    overlayCards.classList.add('hidden');
    engine.applyAllCards(currentOfferedCards.map(card => card.id));
  }
}

$('btn-cards-all').addEventListener('click', () => requestSealReward('all_cards'));
$('btn-cards-reroll').addEventListener('click', () => requestSealReward('reroll_cards'));

// Ad Placement 5: Revive on defeat OR 5× Coins on victory / after revive
$('btn-end-ad').addEventListener('click', async () => {
  if (!lastVictory && canReviveNow) {
    const ok = await ads.showRewarded('revive', save.lang);
    if (ok) {
      overlayEnd.classList.add('hidden');
      paidBeforeRevive = lastRewardCoins;
      engine.reviveFromAd();
    }
  } else if (!tripleClaimed) {
    const ok = await ads.showRewarded('triple_coins', save.lang);
    if (ok) {
      tripleClaimed = true;
      const bonus = lastRewardCoins * 4;
      save.coins += bonus;
      persistSave(save);
      engine.setSave(save);
      refreshMenuMeta();
      $('end-coins').textContent = `${lastRewardCoins * 5}`;
      $('btn-end-ad').classList.add('hidden');
      showToast(`×5! +${bonus} ${I18N[save.lang].coins}`);
    }
  }
});

function handleToggleMute(): void {
  const muted = engine.toggleMute();
  for (const id of ['btn-mute', 'btn-menu-mute']) {
    $(id).replaceChildren(glyph(muted ? 'muted' : 'sound'));
    $(id).setAttribute('aria-pressed', String(!muted));
  }
}

$('btn-pause').addEventListener('click', () => engine.pause());
$('btn-mute').addEventListener('click', handleToggleMute);
$('btn-menu-mute').addEventListener('click', handleToggleMute);
$('btn-resume').addEventListener('click', () => engine.resume());
$('btn-restart').addEventListener('click', () => {
  if (trainingState().needsTraining) returnToMenu();
  else startOrTrain();
});
function returnToMenu(): void {
  paidBeforeRevive = 0;
  refreshMenuMeta();
  refreshLevelPicker();
  engine.quitToMenu();
}
$('btn-quit').addEventListener('click', returnToMenu);
$('btn-end-menu').addEventListener('click', returnToMenu);

$('btn-end-next').addEventListener('click', startOrTrain);
$('btn-end-dojo').addEventListener('click', () => {
  renderDojo();
  overlayDojo.classList.remove('hidden');
  $('dojo-list').scrollTop = 0;
});

$('btn-domain').addEventListener('click', () => engine.triggerDomain());

(['dash', 'slash', 'blackflash'] as SkillId[]).forEach((sk) => {
  $(`skill-${sk}`).addEventListener('click', () => engine.useSkill(sk));
});

applyLang(save.lang);

// Start menu BGM immediately during the splash loading screen (auto-plays in WeChat / unlocked browsers)
engine.startMenuMusic();

// Fallback unlock on first gesture if browser autoplay policy blocked initial playback
const unlockMenuAudio = () => {
  const inSplash = !$('overlay-splash').classList.contains('hidden');
  const inMenu = !overlayMenu.classList.contains('hidden');
  if (inSplash || inMenu) {
    engine.startMenuMusic();
  }
  window.removeEventListener('pointerdown', unlockMenuAudio);
  window.removeEventListener('touchstart', unlockMenuAudio);
  window.removeEventListener('keydown', unlockMenuAudio);
};
window.addEventListener('pointerdown', unlockMenuAudio);
window.addEventListener('touchstart', unlockMenuAudio);
window.addEventListener('keydown', unlockMenuAudio);

// Splash Screen asset preloader -> smooth reveal into Main Menu
(function runSplashPreload() {
  const splash = $('overlay-splash');
  const bar = $('splash-bar-fill');
  const pctEl = $('splash-pct');
  const statusEl = $('splash-status');

  const assets = [
    './art/splash_bg.jpg',
    './art/menu_bg.jpg',
    './art/portrait_katana.png',
    './art/portrait_mage.png',
    './art/portrait_ninja.png',
    './art/sheet_katana.png',
    './art/sheet_mage.png',
    './art/sheet_ninja.png',
    './art/ally_katana.png',
    './art/ally_mage.png',
    './art/ally_ninja.png',
    getLevelConfig(save.stage).hordeSprite,
    getLevelConfig(save.stage).bossSprite,
    './art/shot_storm.webp',
    './art/shot_counter.webp',
    './art/vfx_katana_spin.png',
    './art/vfx_mage_talisman.png',
    './art/vfx_ninja_fan.png',
    './art/seals.webp',
    './art/vfx_attacks.webp',
    './art/icon_skill_dash.png',
    './art/icon_skill_slash.png',
    './art/icon_skill_blackflash.png',
    './art/sakura_sky.jpg',
    './art/shibuya_sky.jpg',
  ];

  statusEl.textContent = I18N[save.lang].splashLoading;
  let loaded = 0;
  let shownPct = 0;
  const startedAt = performance.now();

  assets.forEach((src) => {
    const img = new Image();
    img.onload = img.onerror = () => {
      loaded++;
    };
    img.src = src;
  });

  const tick = () => {
    const elapsed = performance.now() - startedAt;
    const realPct = (loaded / assets.length) * 100;
    const timePct = Math.min(100, (elapsed / 1450) * 100);
    const target = Math.min(realPct, timePct);
    shownPct += (target - shownPct) * 0.25 + 0.5;
    if (loaded >= assets.length && elapsed >= 1350) shownPct = 100;
    const clamped = Math.min(100, Math.round(shownPct));
    bar.style.width = `${clamped}%`;
    pctEl.textContent = `${clamped}%`;

    if (clamped >= 100) {
      overlayMenu.classList.remove('hidden');
      splash.classList.add('fade-out');
      window.setTimeout(() => splash.classList.add('hidden'), 460);
    } else {
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
})();
