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
let tripleClaimed = false;
let canReviveNow = true;

const canvas = $<HTMLCanvasElement>('game-canvas');
const hudTop = $('hud-top');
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
  onToast: showToast,
  onSkillFlash: triggerSkillFlash,
  onDamageFlash: triggerDamageFlash,
  onShowCards: showCardsOverlay,
  onEnd: handleRunEnd,
});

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

function refreshLevelPicker(): void {
  if (save.stage > save.maxStage) save.stage = save.maxStage;
  if (save.stage < 1) save.stage = 1;
  const cfg = getLevelConfig(save.stage);
  const t = I18N[save.lang];
  $('lvl-name').textContent = `${cfg.id}/10 · ${cfg.name[save.lang]}`;
  $('lvl-sub').textContent = `${cfg.subtitle[save.lang]} · ${t.speedLabel} ${cfg.speedMult.toFixed(2)}×`;
  const prevBtn = $<HTMLButtonElement>('btn-lvl-prev');
  const nextBtn = $<HTMLButtonElement>('btn-lvl-next');
  prevBtn.disabled = save.stage <= 1;
  const nextLocked = save.stage >= save.maxStage;
  nextBtn.disabled = nextLocked;
  nextBtn.textContent = save.stage >= LEVELS.length ? '✓' : nextLocked ? '🔒' : '▶';
  engine.applyBiome(save.stage);
}

function applyLang(lang: Lang): void {
  save.lang = lang;
  persistSave(save);
  engine.setSave(save);

  const t = I18N[lang];
  $('btn-lang-zh').classList.toggle('active', lang === 'zh');
  $('btn-lang-en').classList.toggle('active', lang === 'en');

  $('menu-kicker').textContent = t.kicker;
  $('menu-title-main').textContent = t.titleMain;
  $('menu-subtitle').textContent = t.subtitle;
  $('btn-play').textContent = t.play;
  $('btn-play-ad').textContent = t.playBoost;
  $('btn-heroes').textContent = t.heroes;
  $('btn-dojo').textContent = t.dojo;
  $('controls-hint').textContent = t.controls;

  $('heroes-title').textContent = t.heroesTitle;
  $('btn-heroes-ad').textContent = t.heroFreeLv;
  $('btn-heroes-close').textContent = t.back;

  $('dojo-title').textContent = t.dojo;
  $('btn-dojo-ad').textContent = t.dojoAdCoins;
  $('btn-dojo-close').textContent = t.back;

  $('cards-title').textContent = t.checkpointTitle;
  $('cards-sub').textContent = t.checkpointSub;
  $('btn-cards-all').textContent = t.allCardsAd;
  $('btn-cards-reroll').textContent = t.rerollAd;

  $('pause-title').textContent = t.pause;
  $('btn-resume').textContent = t.resume;
  $('btn-restart').textContent = t.restart;
  $('btn-quit').textContent = t.quit;

  $('end-kills-k').textContent = t.kills;
  $('end-coins-k').textContent = t.reward;
  $('end-squad-k').textContent = t.squad;
  $('btn-end-dojo').textContent = t.dojo;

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
  const hero = HERO_DEFS.find((h) => h.id === save.selectedHero) ?? HERO_DEFS[0];
  heroStage.setHero(hero);
  const lv = save.heroLevels[hero.id] ?? 1;
  $('champ-name').textContent = `${hero.name[save.lang]} Lv.${lv}`;
  $('champ-role').textContent = hero.role[save.lang];
  HERO_DEFS.forEach((h) => {
    $(`champ-${h.id}`).classList.toggle('active', h.id === save.selectedHero);
    $(`champ-${h.id}-lv`).textContent = `Lv.${save.heroLevels[h.id] ?? 1}`;
  });
}

function renderHeroes(): void {
  const list = $('heroes-list');
  list.innerHTML = '';
  $('heroes-coins').textContent = `${save.coins}`;
  const t = I18N[save.lang];

  for (const h of HERO_DEFS) {
    const lv = save.heroLevels[h.id] ?? 1;
    const isSel = save.selectedHero === h.id;
    const isMax = lv >= 20;
    const cost = heroUpgradeCost(lv);
    const atk = Math.round(h.baseAtk * (1 + (lv - 1) * 0.18));
    const hp = h.baseHp + Math.floor((lv - 1) / 2);

    const card = document.createElement('div');
    card.className = `hero-card${isSel ? ' selected' : ''}`;
    card.innerHTML = `
      <img class="hero-avatar" src="${h.previewSprite}" alt="${h.id}" />
      <div class="hero-meta">
        <div class="hero-title-row">
          <div class="hero-name">${h.name[save.lang]} <span style="color:${h.accent}">Lv.${lv}</span></div>
        </div>
        <div class="hero-role">${h.role[save.lang]}</div>
        <div class="hero-ability">${h.ability[save.lang]}</div>
        <div class="hero-stats">ATK ${atk} · ♥ ${hp}</div>
      </div>
    `;

    const actions = document.createElement('div');
    actions.className = 'hero-actions';

    const selBtn = document.createElement('button');
    selBtn.className = `hero-sel-btn${isSel ? ' active' : ''}`;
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
    upBtn.textContent = isMax ? t.max : `${t.heroUpgrade} ✦${cost}`;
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
  $('meta-coins').textContent = `${save.coins}`;
  $('meta-best').textContent = `${save.bestKills}`;
  $('dojo-coins').textContent = `${save.coins}`;
  $('heroes-coins').textContent = `${save.coins}`;
}

function updateHud(snap: HudSnapshot): void {
  const t = I18N[save.lang];
  canReviveNow = snap.canRevive;
  const playing = snap.phase === 'playing';
  hudTop.classList.toggle('hidden', snap.phase === 'menu');
  hudBottom.classList.toggle('hidden', snap.phase === 'menu');
  overlayMenu.classList.toggle('hidden', snap.phase !== 'menu');
  heroStage.setVisible(snap.phase === 'menu');
  overlayPause.classList.toggle('hidden', snap.phase !== 'paused');
  overlayCards.classList.toggle('hidden', snap.phase !== 'cards');
  overlayEnd.classList.toggle('hidden', snap.phase !== 'victory' && snap.phase !== 'defeat');

  $('stage-label').textContent = snap.bossActive
    ? `${t.bossPrefix} · ${snap.stage}/10 ${snap.levelName}`
    : `${snap.stage}/10 · ${snap.levelName} (${snap.speedMult.toFixed(2)}×)`;

  $('progress-fill').style.width = `${Math.round(snap.progress * 100)}%`;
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
    btn.innerHTML = `
      <div class="rogue-icon">${card.icon}</div>
      <div class="rogue-tag">${card.tag[save.lang]}</div>
      <div class="rogue-title">${card.title[save.lang]}</div>
      <div class="rogue-desc">${card.desc[save.lang]}</div>
    `;
    btn.addEventListener('click', () => {
      overlayCards.classList.add('hidden');
      engine.applyCard(card.id);
    });
    grid.appendChild(btn);
  }
  overlayCards.classList.remove('hidden');
}

function handleRunEnd(victory: boolean, kills: number, rewardCoins: number, squadLeft: number): void {
  const t = I18N[save.lang];
  lastVictory = victory;
  lastRewardCoins = rewardCoins;
  tripleClaimed = false;

  save.coins += rewardCoins;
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

  $('end-kicker').textContent = victory ? t.victoryKicker : t.defeatKicker;
  $('end-kicker').style.color = victory ? '#38bdf8' : '#fb7185';
  $('end-title').textContent = victory ? t.victoryTitle : t.defeatTitle;
  $('end-kills').textContent = `${kills}`;
  $('end-coins').textContent = `${rewardCoins}`;
  $('end-squad').textContent = `${squadLeft}/5`;
  $('btn-end-next').textContent = victory ? t.next : t.retry;

  // Rewarded Ad CTA on End Screen: Revive on defeat (1st time), or ×5 Coins on victory / post-revive defeat!
  const endAdBtn = $('btn-end-ad');
  if (!victory && canReviveNow) {
    endAdBtn.textContent = t.reviveAd;
    endAdBtn.classList.remove('hidden');
  } else {
    endAdBtn.textContent = t.tripleAd;
    endAdBtn.classList.remove('hidden');
  }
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
    row.innerHTML = `
      <div class="dojo-info">
        <div class="dojo-name">${def.title[save.lang]} <span style="color:#38bdf8">Lv.${lvl}</span></div>
        <div class="dojo-desc">${def.desc(lvl, save.lang)}</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.className = 'dojo-buy';
    btn.textContent = isMax ? t.max : `✦ ${cost}`;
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

$('btn-play').addEventListener('click', () => {
  overlayMenu.classList.add('hidden');
  engine.startStage(save.stage, false);
});

// Ad Placement 1: Start Boost (5/5 Heroines + 100% Domain)
$('btn-play-ad').addEventListener('click', async () => {
  const ok = await ads.showRewarded('start_boost', save.lang);
  if (ok) {
    overlayMenu.classList.add('hidden');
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

$('btn-heroes').addEventListener('click', () => {
  renderHeroes();
  overlayHeroes.classList.remove('hidden');
});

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
    showToast('+180 ✦');
  }
});

$('btn-dojo-close').addEventListener('click', () => {
  overlayDojo.classList.add('hidden');
});

// Ad Placement 3 & 4: Take ALL 3 Cards or Reroll Cards
$('btn-cards-all').addEventListener('click', async () => {
  const ok = await ads.showRewarded('all_cards', save.lang);
  if (ok) {
    overlayCards.classList.add('hidden');
    engine.applyAllCards(currentOfferedCards.map((c) => c.id));
  }
});

$('btn-cards-reroll').addEventListener('click', async () => {
  const ok = await ads.showRewarded('reroll_cards', save.lang);
  if (ok) {
    engine.rerollCards();
  }
});

// Ad Placement 5: Revive on defeat OR 5× Coins on victory / after revive
$('btn-end-ad').addEventListener('click', async () => {
  if (!lastVictory && canReviveNow) {
    const ok = await ads.showRewarded('revive', save.lang);
    if (ok) {
      overlayEnd.classList.add('hidden');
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
      showToast(`×5! +${bonus} ✦`);
    }
  }
});

function handleToggleMute(): void {
  const muted = engine.toggleMute();
  const icon = muted ? '🔇' : '🔊';
  $('btn-mute').textContent = icon;
  $('btn-menu-mute').textContent = icon;
}

$('btn-pause').addEventListener('click', () => engine.pause());
$('btn-mute').addEventListener('click', handleToggleMute);
$('btn-menu-mute').addEventListener('click', handleToggleMute);
$('btn-resume').addEventListener('click', () => engine.resume());
$('btn-restart').addEventListener('click', () => engine.startStage(save.stage, false));
$('btn-quit').addEventListener('click', () => {
  refreshMenuMeta();
  refreshLevelPicker();
  engine.quitToMenu();
});

$('btn-end-next').addEventListener('click', () => {
  engine.startStage(save.stage, false);
});
$('btn-end-dojo').addEventListener('click', () => {
  renderDojo();
  overlayDojo.classList.remove('hidden');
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
    './art/enemy_blade.png',
    './art/enemy_runner.png',
    './art/enemy_tank.png',
    './art/enemy_bomber.png',
    './art/enemy_witch.png',
    './art/boss_01.png',
    './art/boss_queen.png',
    './art/vfx_katana_spin.png',
    './art/vfx_mage_talisman.png',
    './art/vfx_ninja_fan.png',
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
