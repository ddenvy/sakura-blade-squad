export class SoundEngine {
  private ctx: AudioContext | null = null;
  private lastShotAt = 0;
  private lastHitAt = 0;
  private muted = false;
  private bgmEl: HTMLAudioElement | null = null;
  private currentTrack = '';
  private baseBgmVol = 0.42;
  private ducked = false;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.bgmEl && !this.muted && this.bgmEl.paused) {
      this.bgmEl.play().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.bgmEl) {
      this.bgmEl.muted = muted;
      if (!muted && this.bgmEl.paused) {
        this.bgmEl.play().catch(() => {});
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setBgmDucked(ducked: boolean): void {
    this.ducked = ducked;
    if (this.bgmEl) {
      this.bgmEl.volume = ducked ? this.baseBgmVol * 0.25 : this.baseBgmVol;
    }
  }

  playMenuBgm(): void {
    this.playTrack('./audio/bgm_menu.mp3');
  }

  playBgm(stage: number): void {
    const clamped = Math.max(1, Math.min(10, stage));
    this.playTrack(`./audio/bgm_${String(clamped).padStart(2, '0')}.mp3`);
  }

  private playTrack(url: string): void {
    if (this.currentTrack === url && this.bgmEl) {
      if (!this.muted && this.bgmEl.paused) {
        this.bgmEl.play().catch(() => {});
      }
      return;
    }
    this.currentTrack = url;
    if (this.bgmEl) {
      this.bgmEl.pause();
      this.bgmEl.src = '';
    }
    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';
    audio.muted = this.muted;
    audio.volume = this.ducked ? this.baseBgmVol * 0.25 : this.baseBgmVol;
    this.bgmEl = audio;
    if (!this.muted) {
      audio.play().catch(() => {});
    }
  }

  stopBgm(): void {
    if (this.bgmEl) {
      this.bgmEl.pause();
    }
  }

  private getReadyCtx(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  playShot(weaponTier: number): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastShotAt < 0.06) return;
    this.lastShotAt = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = weaponTier >= 2 ? 'sawtooth' : 'triangle';
    const base = weaponTier === 0 ? 520 : weaponTier === 1 ? 660 : 280;
    osc.frequency.setValueAtTime(base + (Math.random() - 0.5) * 80, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + 0.065);

    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.068);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.072);
  }

  playHit(isKill: boolean): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastHitAt < 0.045) return;
    this.lastHitAt = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isKill ? 'square' : 'sine';
    osc.frequency.setValueAtTime(isKill ? 240 + Math.random() * 120 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    gain.gain.setValueAtTime(isKill ? 0.028 : 0.015, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playGate(positive: boolean): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = positive ? [523, 659, 784] : [220, 175];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.055, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.17);
    });
  }

  playExplosion(kind: 'ice' | 'void' | 'relic'): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'ice' ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(kind === 'ice' ? 920 : kind === 'relic' ? 580 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'ice' ? 280 : kind === 'relic' ? 980 : 42, now + 0.28);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  playDomain(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep sub bass drop + shimmering harmonic
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(140, now);
    bass.frequency.exponentialRampToValueAtTime(38, now + 0.75);
    bGain.gain.setValueAtTime(0.11, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.8);

    bass.connect(filter);
    filter.connect(bGain);
    bGain.connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.88);

    const chime = ctx.createOscillator();
    const cGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(880, now);
    chime.frequency.exponentialRampToValueAtTime(440, now + 0.55);
    cGain.gain.setValueAtTime(0.06, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    chime.connect(cGain);
    cGain.connect(ctx.destination);
    chime.start(now);
    chime.stop(now + 0.62);
  }

  playSkill(skill: 'dash' | 'slash' | 'blackflash'): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (skill === 'dash') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (skill === 'slash') {
      [520, 740, 980].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const t = now + idx * 0.04;
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.28, t + 0.14);
        g.gain.setValueAtTime(0.055, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    } else {
      // Black Flash: deep thunder crack + electric snap!
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(160, now);
      bass.frequency.exponentialRampToValueAtTime(32, now + 0.42);
      bg.gain.setValueAtTime(0.14, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      bass.connect(bg);
      bg.connect(ctx.destination);
      bass.start(now);
      bass.stop(now + 0.48);

      const snap = ctx.createOscillator();
      const sg = ctx.createGain();
      snap.type = 'square';
      snap.frequency.setValueAtTime(1240, now);
      snap.frequency.exponentialRampToValueAtTime(180, now + 0.18);
      sg.gain.setValueAtTime(0.075, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      snap.connect(sg);
      sg.connect(ctx.destination);
      snap.start(now);
      snap.stop(now + 0.22);
    }
  }

  playOutcome(victory: boolean): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = victory ? [392, 523, 659, 784] : [262, 233, 196];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
}
