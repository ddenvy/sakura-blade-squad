import * as THREE from 'three';
import type { LevelConfig } from './levels';

export function createRoadTexture(cfg?: LevelConfig): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  drawBiomeRoad(ctx, cfg);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function updateRoadTexture(tex: THREE.CanvasTexture, cfg: LevelConfig): void {
  const c = tex.image as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  drawBiomeRoad(ctx, cfg);
  tex.needsUpdate = true;
}

function drawBiomeRoad(ctx: CanvasRenderingContext2D, cfg?: LevelConfig): void {
  const base = cfg?.roadBase ?? '#dfd2bc';
  const accent = cfg?.roadAccent ?? '#c4b195';
  const edge = cfg?.roadEdge ?? '#65bf62';
  const style = cfg?.propStyle ?? 'sakura';
  const petals = cfg?.petalColors ?? ['#ffb7d5', '#ffd9e8'];

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, accent);
  grad.addColorStop(0.5, base);
  grad.addColorStop(1, accent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Flagstones / obsidian cracks
  ctx.strokeStyle = style === 'hell' ? 'rgba(255, 69, 0, 0.72)' : style === 'void' ? 'rgba(232, 121, 249, 0.45)' : 'rgba(100, 90, 80, 0.25)';
  ctx.lineWidth = style === 'hell' ? 5 : 4;
  for (let row = 0; row < 4; row++) {
    const y = row * 128;
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(472, y);
    ctx.stroke();
    const offset = row % 2 === 0 ? 0 : 80;
    for (let x = 80 + offset; x < 450; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 128);
      ctx.stroke();
    }
  }

  // Hell molten lava veins glowing through cracked basalt!
  if (style === 'hell') {
    ctx.strokeStyle = '#ff6b00';
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      let cx = 60 + Math.random() * 390;
      let cy = Math.random() * 512;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (Math.random() - 0.5) * 90;
        cy += (Math.random() - 0.5) * 90;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }

  // Side borders (grass / neon / lava / gold)
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 32, 512);
  ctx.fillRect(480, 0, 32, 512);

  // Scattered petals / embers / crystals
  for (let i = 0; i < 48; i++) {
    const x = 44 + Math.random() * 424;
    const y = Math.random() * 512;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI * 2);
    ctx.fillStyle = petals[i % petals.length];
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // Center temple guide line
  ctx.fillStyle = style === 'hell' ? 'rgba(255, 160, 40, 0.7)' : 'rgba(255, 250, 235, 0.52)';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(253, y, 6, 44);
  }
}

export function createBiomeSkyTexture(cfg: LevelConfig): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 576;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 576);
  grad.addColorStop(0, cfg.skyTop);
  grad.addColorStop(0.55, cfg.skyMid);
  grad.addColorStop(1, cfg.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 576);

  // Celestial body (Sun / Moon / Blood Eclipse for Hell!)
  const cx = 512;
  const cy = 175;
  const halo = ctx.createRadialGradient(cx, cy, 40, cx, cy, 200);
  halo.addColorStop(0, cfg.sunColor);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 200, 0, Math.PI * 2);
  ctx.fill();

  if (cfg.propStyle === 'hell') {
    // Apocalyptic Blood Eclipse in Magical Hell!
    ctx.fillStyle = '#ff3b00';
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#120206';
    ctx.beginPath();
    ctx.arc(cx, cy, 72, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = cfg.sunColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized anime clouds
  ctx.fillStyle = cfg.propStyle === 'hell' ? 'rgba(127, 29, 29, 0.52)' : 'rgba(255, 255, 255, 0.28)';
  for (let i = 0; i < 14; i++) {
    const x = (i * 92 + 40) % 1024;
    const y = 110 + (i % 4) * 58;
    ctx.beginPath();
    ctx.ellipse(x, y, 85 + (i % 3) * 35, 22 + (i % 2) * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant mountain / volcano / pagoda silhouettes
  ctx.fillStyle = cfg.propStyle === 'hell' ? '#1c050a' : cfg.propStyle === 'void' ? '#14062b' : 'rgba(25, 20, 48, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, 576);
  ctx.lineTo(0, 420);
  const peaks = [120, 260, 410, 560, 720, 880, 1024];
  peaks.forEach((px, idx) => {
    const py = cfg.propStyle === 'hell' ? 320 + (idx % 2) * 65 : 370 + (idx % 3) * 28;
    ctx.lineTo(px, py);
  });
  ctx.lineTo(1024, 576);
  ctx.closePath();
  ctx.fill();

  // Hell volcanic lava glow lines on mountains
  if (cfg.propStyle === 'hell') {
    ctx.strokeStyle = '#ff5500';
    ctx.lineWidth = 4;
    for (const vx of [260, 720]) {
      ctx.beginPath();
      ctx.moveTo(vx, 325);
      ctx.lineTo(vx - 18, 440);
      ctx.moveTo(vx, 325);
      ctx.lineTo(vx + 22, 460);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGateTexture(
  label: string,
  sublabel: string,
  positive: boolean,
  special: 'none' | 'rate' | 'dmg' | 'weapon' = 'none'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 280;
  const ctx = c.getContext('2d')!;
  drawGateCanvas(ctx, c.width, c.height, label, sublabel, positive, special);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function updateGateTexture(
  tex: THREE.CanvasTexture,
  label: string,
  sublabel: string,
  positive: boolean,
  special: 'none' | 'rate' | 'dmg' | 'weapon' = 'none'
): void {
  const c = tex.image as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  drawGateCanvas(ctx, c.width, c.height, label, sublabel, positive, special);
  tex.needsUpdate = true;
}

function drawGateCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string,
  sublabel: string,
  positive: boolean,
  special: 'none' | 'rate' | 'dmg' | 'weapon'
): void {
  ctx.clearRect(0, 0, w, h);

  let top = positive ? 'rgba(14, 165, 233, 0.86)' : 'rgba(225, 29, 72, 0.86)';
  let bot = positive ? 'rgba(59, 7, 100, 0.65)' : 'rgba(127, 29, 29, 0.65)';
  let border = positive ? '#7dd3fc' : '#fda4af';

  if (special === 'weapon') {
    top = 'rgba(245, 158, 11, 0.9)';
    bot = 'rgba(120, 53, 15, 0.72)';
    border = '#fde68a';
  } else if (special === 'rate' && positive) {
    top = 'rgba(168, 85, 247, 0.88)';
    bot = 'rgba(30, 58, 138, 0.68)';
    border = '#e9d5ff';
  }

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bot);

  roundRect(ctx, 10, 10, w - 20, h - 20, 26);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = border;
  ctx.stroke();

  // Inner arcane ring
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Corner talisman accents
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(28, 28, 26, 6);
  ctx.fillRect(w - 54, 28, 26, 6);
  ctx.fillRect(28, h - 34, 26, 6);
  ctx.fillRect(w - 54, h - 34, 26, 6);

  // Main label
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 14;
  ctx.font = '900 108px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillText(label, w / 2, sublabel ? h / 2 - 14 : h / 2);

  if (sublabel) {
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(sublabel, w / 2, h - 54);
  }
  ctx.shadowBlur = 0;
}

export function createLabelSprite(text: string, color = '#ffffff', bg = 'rgba(15, 23, 42, 0.72)'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  drawBadgeCanvas(ctx, c.width, c.height, text, color, bg);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.9, 1);
  return sprite;
}

export function updateLabelSprite(
  sprite: THREE.Sprite,
  text: string,
  color = '#ffffff',
  bg = 'rgba(15, 23, 42, 0.72)'
): void {
  const mat = sprite.material as THREE.SpriteMaterial;
  const tex = mat.map as THREE.CanvasTexture;
  const c = tex.image as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  drawBadgeCanvas(ctx, c.width, c.height, text, color, bg);
  tex.needsUpdate = true;
}

function drawBadgeCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  color: string,
  bg: string
): void {
  ctx.clearRect(0, 0, w, h);
  if (bg !== 'transparent') {
    roundRect(ctx, 22, 12, w - 44, h - 24, 34);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(125,211,252,0.75)';
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 54px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 10;
  ctx.fillText(text, w / 2, h / 2 + 2);
  ctx.shadowBlur = 0;
}

export function createDomainCircleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  ctx.clearRect(0, 0, 512, 512);
  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
  grad.addColorStop(0, 'rgba(168, 85, 247, 0.25)');
  grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.14)');
  grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 175, 0, Math.PI * 2);
  ctx.stroke();

  // Star geometry
  ctx.strokeStyle = 'rgba(240, 171, 252, 0.75)';
  ctx.lineWidth = 4;
  for (let s = 0; s < 2; s++) {
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const a = (i * Math.PI) / 2 + (s * Math.PI) / 4;
      const x = cx + Math.cos(a) * 175;
      const y = cy + Math.sin(a) * 175;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
