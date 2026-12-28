import * as THREE from 'three';
import type { LevelConfig } from './levels';

export function createTerrainTexture(cfg?: LevelConfig): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  drawBiomeTerrain(ctx, cfg);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function updateTerrainTexture(tex: THREE.CanvasTexture, cfg: LevelConfig): void {
  const c = tex.image as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  drawBiomeTerrain(ctx, cfg);
  tex.needsUpdate = true;
}

function drawBiomeTerrain(ctx: CanvasRenderingContext2D, cfg?: LevelConfig): void {
  const base = cfg?.grassColor ?? '#78cf68';
  const style = cfg?.propStyle ?? 'sakura';
  const petals = cfg?.petalColors ?? ['#ffb7d5', '#ffd9e8', '#fff5b8'];
  const canopies = cfg?.canopyColors ?? ['#ffb3d1', '#ff8fb8'];

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Painterly anime brush blotches for rich depth
  for (let i = 0; i < 65; i++) {
    const x = (i * 97) % 512;
    const y = (i * 151) % 512;
    const r = 24 + (i % 4) * 18;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.12)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.3, r * 0.85, (i % 6) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (style === 'hell') {
    // Glowing lava cracks across obsidian hell crust
    ctx.strokeStyle = '#ff4500';
    ctx.shadowColor = '#ff7b00';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      let x = (i * 83) % 512;
      let y = (i * 119) % 512;
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += ((i + s) % 2 === 0 ? 1 : -1) * (32 + (s * 17) % 45);
        y += 38 + (i * 7) % 35;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (style === 'neon') {
    // Cyber-Tokyo neon grid & rain-slicked reflections
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    for (let p = 0; p < 512; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(232, 121, 249, 0.35)' : 'rgba(56, 189, 248, 0.35)';
      ctx.fillRect((i * 71) % 480, (i * 113) % 480, 36, 8);
    }
  } else if (style === 'void') {
    // Swirling starlight nebula & arcane rings
    ctx.strokeStyle = 'rgba(217, 70, 239, 0.45)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc((i * 137) % 460 + 26, (i * 179) % 460 + 26, 26 + (i % 3) * 14, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = petals[i % petals.length];
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc((i * 73) % 512, (i * 131) % 512, 1.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (style === 'cloud') {
    // Fluffy golden-lit clouds
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(254, 240, 138, 0.42)';
      ctx.beginPath();
      ctx.arc((i * 67) % 512, (i * 97) % 512, 32 + (i % 4) * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Lush anime meadow tufts, colorful wildflowers, maple leaves or snowflakes!
    for (let i = 0; i < 90; i++) {
      const x = (i * 61 + 17) % 512;
      const y = (i * 103 + 29) % 512;
      ctx.fillStyle = i % 3 === 0 ? canopies[i % canopies.length] : petals[i % petals.length];
      ctx.globalAlpha = style === 'snow' ? 0.85 : 0.78;
      ctx.beginPath();
      ctx.ellipse(x, y, 6 + (i % 4) * 2, 3.5 + (i % 3), (i * 0.7) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export function createRiverTexture(cfg?: LevelConfig): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  drawBiomeRiver(ctx, cfg);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function updateRiverTexture(tex: THREE.CanvasTexture, cfg: LevelConfig): void {
  const c = tex.image as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  drawBiomeRiver(ctx, cfg);
  tex.needsUpdate = true;
}

function drawBiomeRiver(ctx: CanvasRenderingContext2D, cfg?: LevelConfig): void {
  const base = cfg?.riverColor ?? '#67d8e8';
  const glow = cfg?.riverEmissive ?? '#38bdf8';
  const style = cfg?.propStyle ?? 'sakura';
  const petals = cfg?.petalColors ?? ['#ffb7d5', '#ffffff'];

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, glow);
  grad.addColorStop(0.5, base);
  grad.addColorStop(1, glow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Sparkling anime water ripples / molten magma currents
  for (let i = 0; i < 36; i++) {
    const x = (i * 53) % 210 + 20;
    const y = (i * 89) % 490 + 10;
    ctx.fillStyle = style === 'hell' ? 'rgba(255, 235, 120, 0.72)' : 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x, y, 22 + (i % 3) * 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Floating sakura petals / embers
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = petals[i % petals.length];
    ctx.beginPath();
    ctx.arc((i * 47) % 230 + 12, (i * 71) % 490 + 10, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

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

  // Flagstones / ornate anime temple stepping stones with luminous bevels
  const lineCol =
    style === 'hell'
      ? 'rgba(255, 80, 0, 0.85)'
      : style === 'void'
        ? 'rgba(232, 121, 249, 0.6)'
        : style === 'neon'
          ? 'rgba(56, 189, 248, 0.55)'
          : 'rgba(110, 82, 74, 0.28)';
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = style === 'hell' ? 5 : 4;
  for (let row = 0; row < 4; row++) {
    const y = row * 128;
    // Soft highlight bevel under each stone seam
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(42, y + 3, 428, 7);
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
    ctx.shadowColor = '#ff2a00';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      let cx = 60 + (i * 53) % 390;
      let cy = (i * 71) % 512;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += ((i + s) % 2 === 0 ? 1 : -1) * 42;
        cy += 48;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  // Ornate colorful side curbs + golden trim line
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 34, 512);
  ctx.fillRect(478, 0, 34, 512);
  ctx.fillStyle = cfg?.lanternColor ?? '#fde047';
  ctx.fillRect(34, 0, 6, 512);
  ctx.fillRect(472, 0, 6, 512);

  // Scattered vivid petals / embers / crystals
  for (let i = 0; i < 64; i++) {
    const x = 44 + (i * 67) % 424;
    const y = (i * 97) % 512;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i * 1.1) % (Math.PI * 2));
    ctx.fillStyle = petals[i % petals.length];
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // Glowing center shrine guide markers
  ctx.fillStyle = style === 'hell' ? 'rgba(255, 180, 60, 0.85)' : 'rgba(255, 250, 225, 0.72)';
  for (let y = 16; y < 512; y += 96) {
    roundRect(ctx, 251, y, 10, 44, 5);
    ctx.fill();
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
