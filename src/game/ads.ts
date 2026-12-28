import type { Lang } from './types';

export type AdPlacement =
  | 'revive'
  | 'all_cards'
  | 'reroll_cards'
  | 'triple_coins'
  | 'start_boost'
  | 'free_coins'
  | 'free_hero_lv';

interface WeChatRewardedVideoAd {
  show: () => Promise<void>;
  load: () => Promise<void>;
  onClose: (cb: (res?: { isEnded?: boolean }) => void) => void;
  offClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
}

declare global {
  interface Window {
    wx?: {
      createRewardedVideoAd?: (opts: { adUnitId: string }) => WeChatRewardedVideoAd;
    };
  }
}

export interface AdServiceOptions {
  adUnitId?: string;
}

/**
 * Rewarded Video Ad adapter:
 * - In WeChat Mini Game runtime (`window.wx.createRewardedVideoAd`), triggers real Rewarded Video.
 * - In Web preview, plays a crisp 2.5s simulated Rewarded Ad modal so every monetization loop can be tested live.
 */
export class RewardedAdService {
  private adUnitId: string;
  private modal: HTMLElement | null = null;
  private titleEl: HTMLElement | null = null;
  private descEl: HTMLElement | null = null;
  private timerEl: HTMLElement | null = null;
  private barEl: HTMLElement | null = null;

  constructor(opts: AdServiceOptions = {}) {
    this.adUnitId = opts.adUnitId ?? 'adunit-cursed-rush-rewarded';
  }

  bindModal(): void {
    this.modal = document.getElementById('overlay-ad');
    this.titleEl = document.getElementById('ad-title');
    this.descEl = document.getElementById('ad-desc');
    this.timerEl = document.getElementById('ad-timer');
    this.barEl = document.getElementById('ad-bar-fill');
  }

  async showRewarded(placement: AdPlacement, lang: Lang): Promise<boolean> {
    // Real WeChat Mini Game SDK path
    if (typeof window !== 'undefined' && window.wx?.createRewardedVideoAd) {
      try {
        const ad = window.wx.createRewardedVideoAd({ adUnitId: this.adUnitId });
        return await new Promise<boolean>((resolve) => {
          const handler = (res?: { isEnded?: boolean }) => {
            ad.offClose?.(handler);
            resolve(Boolean(res?.isEnded));
          };
          ad.onClose(handler);
          ad.show().catch(() => {
            ad.load().then(() => ad.show()).catch(() => resolve(false));
          });
        });
      } catch {
        return false;
      }
    }

    // Web preview interactive simulated Rewarded Video (2.2s)
    if (!this.modal || !this.titleEl || !this.descEl || !this.timerEl || !this.barEl) {
      return true;
    }

    const labels: Record<AdPlacement, Record<Lang, string>> = {
      revive: { zh: '满血复活 + 清屏爆发', en: 'Full Revive + Horde Blast' },
      all_cards: { zh: '全都要！3张咒印全收', en: 'Claim ALL 3 Seals!' },
      reroll_cards: { zh: '刷新咒印选择', en: 'Reroll Seal Choices' },
      triple_coins: { zh: '五倍咒币奖励 ×5', en: '5× Coin Reward Multiplier!' },
      start_boost: { zh: '本局补足英雄等级、二阶武器、满能领域', en: 'Meet the hero level for this run, Lv.2 weapon + full Domain' },
      free_coins: { zh: '+180 咒币补给', en: '+180 Cursed Coins' },
      free_hero_lv: { zh: '免费升级当前英雄 +1 级', en: 'Free +1 Level for Active Hero' },
    };

    this.titleEl.textContent = lang === 'zh' ? '激励视频广告' : 'Rewarded ad';
    this.descEl.textContent = labels[placement][lang];
    this.modal.classList.remove('hidden');

    const totalMs = 2200;
    const started = performance.now();

    return await new Promise<boolean>((resolve) => {
      const tick = () => {
        const elapsed = performance.now() - started;
        const pct = Math.min(1, elapsed / totalMs);
        const left = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
        if (this.timerEl) {
          this.timerEl.textContent =
            lang === 'zh' ? `${left} 秒后领取奖励...` : `Reward in ${left}s...`;
        }
        if (this.barEl) {
          this.barEl.style.width = `${Math.round(pct * 100)}%`;
        }
        if (pct >= 1) {
          this.modal?.classList.add('hidden');
          resolve(true);
        } else {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    });
  }
}
