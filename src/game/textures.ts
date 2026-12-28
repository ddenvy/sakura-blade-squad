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
  const random = seededBrush(cfg?.id ?? 1);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Overlapping washes and paired strokes suggest banks of leaves in dappled light.
  for (let i = 0; i < 95; i++) {
    const x = random() * 512, y = random() * 512;
    const r = 15 + random() * 43;
    const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, i % 3 ? '#15144142' : '#fff8b75c');
    wash.addColorStop(1, '#15144100');
    ctx.fillStyle = wash;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  if (style === 'hell') {
    // Fractured basalt with narrow hot cores branching from the main fissures.
    ctx.shadowColor = '#ff4600';
    ctx.shadowBlur = 9;
    for (let i = 0; i < 14; i++) {
      let x = random() * 512, y = random() * 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 7; j++) {
        x += random() * 92 - 46;
        y += random() * 54;
        ctx.lineTo(x, y);
        if (j % 3 === 0) {
          ctx.lineTo(x + 42, y - 9);
          ctx.lineTo(x + 64, y + 12);
          ctx.moveTo(x, y);
        }
      }
      ctx.strokeStyle = '#e63000';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#ffd057';
      ctx.lineWidth = 1.8;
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
    for (let i = 0; i < 420; i++) {
      const x = random() * 512, y = random() * 512;
      if (style === 'lotus') {
        ctx.fillStyle = i % 2 ? '#258a9060' : '#78c9ce44';
        ctx.beginPath();
        ctx.ellipse(x, y, 12, 7, 0, 0.2, 6);
        ctx.lineTo(x, y);
        ctx.fill();
      } else if (style !== 'snow') {
        for (let j = -2; j <= 2; j++) {
          ctx.fillStyle = j % 2 ? '#16335255' : '#fffbad66';
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + j * 2, y - 9, x + j * 7 + 4, y - random() * 18);
          ctx.lineTo(x + 5, y);
          ctx.fill();
        }
      }
      if (i % 5 === 0 || style === 'snow') {
        blossom(ctx, x, y, style === 'snow' ? 2 : 6, petals[i % petals.length]);
      }
    }
  }
}

function seededBrush(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function blossom(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    ctx.rotate(2 * Math.PI / 5);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.57, r * 0.32, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff2ad';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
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
  tex.anisotropy = 4;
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

  const rand = seededBrush(cfg?.id ?? 1);
  const glow = cfg?.lanternColor ?? '#ffdc92';
  const wood = style === 'peach' || style === 'maple' || style === 'bamboo';
  const magic = style === 'void' || style === 'hell' || style === 'neon';
  const trim = style === 'hell' ? '#ff9037' : magic ? glow : style === 'snow' || style === 'lotus' ? '#baf8ff' : '#ffe4a3';
  const rows = style === 'bamboo' ? 24 : wood ? 12 : style === 'cloud' ? 4 : 6;
  const h = 512 / rows;
  ctx.save();

  // Setts, lacquered planks, bundled bamboo or glass panels, with chipped bevels.
  for (let row = 0; row < rows; row++) {
    const y = row * h;
    const joints = wood || style === 'neon' ? [] : row % 2 ? [148, 364] : [256];
    const ends = [32, ...joints, 480];
    for (let j = 1; j < ends.length; j++) {
      const x = ends[j - 1], w = ends[j] - x;
      const shade = ctx.createLinearGradient(0, y, 0, y + h);
      shade.addColorStop(0, '#231b4070');
      shade.addColorStop(0.04, '#fffbea70');
      shade.addColorStop(0.12, rand() > 0.5 ? '#ffffec23' : '#4523450e');
      shade.addColorStop(1, style === 'bamboo' ? '#12372d88' : '#21183922');
      ctx.fillStyle = shade;
      roundRect(ctx, x + 1, y, w - 2, h, wood ? 2 : 7);
      ctx.fill();
      ctx.strokeStyle = magic ? trim + '66' : '#30223e40';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      for (let i = 0; i < (wood ? 13 : 28); i++) {
        ctx.fillStyle = rand() > 0.5 ? '#fff6d726' : '#21113112';
        ctx.beginPath();
        ctx.ellipse(x + 15 + rand() * (w - 30), y + 4 + rand() * (h - 8),
          wood ? rand() * 43 : rand() * 12, 0.4 + rand() * 1.4, wood ? 0 : -0.38, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Leave the middle quiet. Concentrate shadows, glints and debris at the verges.
  for (const side of [1, -1]) {
    ctx.save();
    if (side < 0) { ctx.translate(512, 0); ctx.scale(-1, 1); }
    const shade = ctx.createLinearGradient(28, 0, 160, 0);
    shade.addColorStop(0, '#23163765');
    shade.addColorStop(1, '#23163700');
    ctx.fillStyle = shade;
    ctx.fillRect(28, 0, 132, 512);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 32, 512);
    ctx.fillStyle = '#180f35a6';
    ctx.fillRect(0, 0, 32, 512);
    ctx.fillStyle = trim;
    ctx.fillRect(3, 0, 2, 512);
    ctx.fillRect(28, 0, 3, 512);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6;
    for (let y = 32; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(16, y - 31);
      ctx.lineTo(26, y);
      ctx.lineTo(16, y + 31);
      ctx.lineTo(6, y);
      ctx.closePath();
      ctx.stroke();
      if (magic) ctx.fillRect(14, y - 12, 4, 24);
      else blossom(ctx, 16, y, 8, trim);
    }
    if (['sakura', 'peach', 'maple', 'bamboo'].includes(style)) {
      // Soft canopy silhouettes stop short of the central running lane.
      for (let cluster = 0; cluster < 2; cluster++) {
        const cy = 94 + cluster * 264 + rand() * 55;
        ctx.fillStyle = '#26184612';
        for (let i = 0; i < 28; i++) {
          ctx.beginPath();
          ctx.ellipse(33 + rand() * 116, cy + rand() * 94 - 47,
            9 + rand() * 22, 3 + rand() * 9, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    for (let i = 0; i < 65; i++) {
      const x = 38 + rand() ** 2 * 159, y = 20 + rand() * 472;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(style === 'neon' ? 0 : rand() * Math.PI);
      const color = petals[i % petals.length];
      ctx.fillStyle = color;
      if (style === 'neon') {
        ctx.fillStyle = i % 2 ? '#1cfaff55' : '#ff1dc455';
        ctx.fillRect(-2, -17, 4, 34);
      } else if (style === 'void' || style === 'snow' || style === 'cloud') {
        ctx.fill(new Path2D('M0 -9 L2 -2 L6 0 L2 2 L0 9 L-2 2 L-6 0 L-2 -2Z'));
      } else if (style === 'maple') {
        ctx.fill(new Path2D('M0 10 L-1 3 L-9 4 L-5 0 L-10 -5 L-3 -3 L0 -11 L3 -3 L10 -5 L5 0 L9 4 L1 3Z'));
      } else if (style === 'bamboo' || style === 'hell') {
        ctx.fill(new Path2D('M-10 2 Q0 -5 12 -2 Q2 3 -10 2'));
      } else if (i % 9 === 0) {
        blossom(ctx, 0, 0, 9, color);
      } else {
        ctx.fill(new Path2D('M-6 0 Q0 -6 6 -2 L4 0 L6 2 Q0 6 -6 0'));
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // A different inlaid seal in each district.
  const seals = {
    sakura: '', peach: 'M0 -26 Q46 17 0 29 Q-46 17 0 -26 M0 27 Q14 7 0 -26',
    bamboo: 'M-22 27 L16 -30 M-8 5 Q-40 0 -28 -20 Q-8 -13 -8 5 M3 -10 Q29 -20 32 -4 Q11 4 3 -10',
    lotus: 'M0 22 Q-23 1 0 -25 Q23 1 0 22 M0 22 Q-29 23 -32 -9 Q-8 -7 0 22 Q29 23 32 -9 Q8 -7 0 22',
    maple: 'M0 32 V15 L-28 9 L-19 2 L-30 -16 L-9 -8 L0 -33 L9 -8 L30 -16 L19 2 L28 9 L0 15',
    snow: 'M0 -32 V32 M-28 -16 L28 16 M-28 16 L28 -16 M-10 -23 L0 -15 L10 -23 M-10 23 L0 15 L10 23',
    cloud: 'M-32 12 H24 A10 10 0 1 0 16 -4 A17 17 0 0 0 -17 -4 A9 9 0 0 0 -32 12 M-7 23 H12',
    neon: 'M-36 22 L0 -4 L36 22 M-36 0 L0 -26 L36 0',
    void: 'M0 -36 L25 0 L0 36 L-25 0 Z M0 -17 L10 0 L0 17 L-10 0 Z',
    hell: 'M-23 0 L-10 7 L0 -32 L10 7 L23 0 L0 32 Z',
  };
  ctx.translate(256, 256);
  ctx.globalAlpha = magic ? 0.55 : 0.4;
  ctx.strokeStyle = trim;
  ctx.lineWidth = 3;
  if (style !== 'neon') {
    for (const r of [43, 49]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (style === 'sakura') blossom(ctx, 0, 0, 30, '#fff7dd');
  else ctx.stroke(new Path2D(seals[style]));
  ctx.restore();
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

  ctx.save();
  const [light, ink, rim] = !positive ? ['#fc3258', '#580e2c', '#ffb3a0']
    : special === 'weapon' ? ['#ffbb27', '#853317', '#fff3b4']
    : special === 'rate' ? ['#a366fd', '#34217b', '#f4cbff']
    : ['#10c9fa', '#113477', '#a0ffff'];
  const gold = '#ffda81';
  const panel = ctx.createLinearGradient(0, 50, 0, h);
  panel.addColorStop(0, ink);
  panel.addColorStop(0.56, light);
  panel.addColorStop(1, ink);
  ctx.fillStyle = panel;
  ctx.fillRect(30, 44, 452, 224);

  // Seigaiha waves woven into the lower edge of the banner.
  ctx.strokeStyle = rim;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let row = 0; row < 3; row++) {
    for (let x = row % 2 ? 64 : 96; x <= 448; x += 64) {
      for (let r = 8; r <= 32; r += 8) {
        const y = 227 + 20 * row;
        ctx.moveTo(x - r, y);
        ctx.arc(x, y, r, Math.PI, 2 * Math.PI);
      }
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = rim;
  ctx.fillRect(30, 262, 452, 6);
  for (const x of [21, 461]) {
    const post = ctx.createLinearGradient(x, 0, x + 30, 0);
    post.addColorStop(0, '#201536');
    post.addColorStop(0.35, rim);
    post.addColorStop(0.5, light);
    post.addColorStop(1, ink);
    ctx.fillStyle = post;
    ctx.fillRect(x, 36, 30, 239);
    ctx.fillStyle = '#24162b';
    ctx.fillRect(x - 6, 240, 42, 40);
    ctx.fillStyle = gold;
    for (const y of [59, 73, 236, 250]) ctx.fillRect(x - 5, y, 40, 7);
    blossom(ctx, x + 15, 153, 16, gold);
  }

  const eaves = new Path2D('M5 4 Q98 25 256 22 Q414 25 507 4 L488 50 Q256 74 24 50Z');
  ctx.fillStyle = '#261d39';
  ctx.fill(eaves);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 6;
  ctx.stroke(eaves);
  ctx.strokeStyle = light;
  ctx.beginPath();
  ctx.moveTo(32, 34);
  ctx.quadraticCurveTo(256, 57, 480, 34);
  ctx.stroke();
  ctx.fillStyle = ink;
  const crest = new Path2D('M256 3 L300 40 L256 77 L212 40Z');
  ctx.fill(crest);
  ctx.strokeStyle = gold;
  ctx.stroke(crest);
  blossom(ctx, 256, 40, 22, gold);

  ctx.fillStyle = ink;
  roundRect(ctx, 87, 187, 338, 62, 24);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = ink;
  ctx.fillStyle = '#fffef3';
  ctx.font = '900 113px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.strokeText(label, w / 2, 130, 374);
  ctx.fillText(label, w / 2, 130, 374);
  ctx.font = '900 47px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillText(sublabel, w / 2, 216, 308);
  ctx.restore();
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

// Two fine sword cuts with a white-hot intersection and scattered steel sparks.
export function createCutTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(128, 128);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 92);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.23, '#93faffdb');
  glow.addColorStop(1, '#168eff00');
  ctx.fillStyle = glow;
  ctx.fillRect(-92, -92, 184, 184);
  function glint(angle: number, start: number, end: number, width: number) {
    ctx.save();
    ctx.rotate(angle);
    ctx.translate((start + end) / 2, 0);
    for (const color of ['#1072d9', '#57f7ff', '#fff']) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo((start - end) / 2, 0);
      ctx.lineTo(0, -width);
      ctx.lineTo((end - start) / 2, 0);
      ctx.lineTo(0, width);
      ctx.fill();
      width *= 0.57;
    }
    ctx.restore();
  }
  glint(-0.63, -146, 146, 10);
  glint(0.85, -87, 99, 7);
  for (let i = 0; i < 9; i++) glint(i * 2.4, 18 + i * 3, 62 + (i * 23) % 59, 3.5);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Preserve a white core in both the hostile and reflected projectiles.
export function createOrbTexture(parried: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(64, 64);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.15, parried ? '#c6ffff' : '#fff6c8');
  glow.addColorStop(0.32, parried ? '#31ecff' : '#ff3046');
  glow.addColorStop(0.49, parried ? '#0082f4' : '#d60037');
  glow.addColorStop(0.56, '#240c37');
  glow.addColorStop(0.65, parried ? '#58d4ff' : '#ff174e');
  glow.addColorStop(1, parried ? '#208cff00' : '#ff003f00');
  ctx.fillStyle = glow;
  ctx.fillRect(-64, -64, 128, 128);
  ctx.strokeStyle = parried ? '#d4ffff' : '#ffccc2';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(2 * Math.PI / 3);
    ctx.beginPath();
    ctx.arc(0, 0, 47, 0, 1.5);
    ctx.lineTo(0, 58);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
