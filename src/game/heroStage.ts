import * as THREE from 'three';
import type { HeroDef, HeroId } from './types';

const CHROMA_VERT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uLive2d;
  uniform float uBounce;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Gentle Live2D-style deformation when displaying static PNG (uLive2d = 1.0)
    // and subtle micro-motion accent when displaying video (uLive2d = 0.0)
    if (uLive2d > 0.5) {
      // Anchor feet near uv.y = 0, animate upper body / hair / sleeves
      float h = clamp(uv.y, 0.0, 1.0);
      float upper = smoothstep(0.18, 0.85, h);
      float breath = sin(uTime * 2.4) * 0.018;
      // Chest breathing expansion + lift
      float torso = sin(clamp((h - 0.15) / 0.65, 0.0, 1.0) * 3.14159);
      pos.x *= 1.0 + breath * torso * 1.1;
      pos.y += breath * upper * 0.75;

      // Gentle head/body lean side-to-side like looking at the player
      float sway = sin(uTime * 1.35) * 0.028 * upper * upper;
      pos.x += sway;

      // Flowing hair / ribbon breeze on outer edges & upper regions
      float edge = abs(uv.x - 0.5) * 2.0;
      float hairZone = smoothstep(0.22, 0.9, h) * smoothstep(0.18, 0.85, edge);
      pos.x += sin(uTime * 3.6 + h * 7.5 + uv.x * 4.0) * 0.022 * hairZone;
      pos.y += cos(uTime * 2.9 + uv.x * 6.0) * 0.012 * hairZone;
    }

    // Playful tap / switch bounce
    float b = sin(uBounce * 3.14159);
    pos.y += b * 0.12;
    pos.x *= 1.0 - b * 0.05;
    pos.y *= 1.0 + b * 0.06;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CHROMA_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uChromaKey;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec2 uUvScale;
  uniform vec2 uUvOffset;
  uniform vec3 uAccent;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv * uUvScale + uUvOffset;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      discard;
    }
    vec4 tex = texture2D(uMap, uv);
    vec3 col = tex.rgb;
    float alpha = tex.a;

    if (uChromaKey > 0.5) {
      // High-precision green screen chroma key + edge despill for H.264/MP4 anime video
      float rbMax = max(col.r, col.b);
      float greenExcess = col.g - rbMax;

      // Soft matte threshold: pure green (#00FF00) has greenExcess ~ 0.8-1.0
      float keyMask = 1.0 - smoothstep(0.11, 0.28, greenExcess);

      // Protect dark outlines even if slight green compression noise bleeds in
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      if (lum < 0.14 && col.g < 0.28) {
        keyMask = max(keyMask, 1.0 - smoothstep(0.16, 0.34, greenExcess));
      }

      // Despill green halo from semi-transparent anti-aliased fringe
      if (col.g > rbMax) {
        float spill = col.g - rbMax;
        col.g = mix(col.g, rbMax + spill * 0.15, smoothstep(0.02, 0.22, spill));
        // Slight warm compensation so pink hair & cyan blade stay vivid
        col.r = min(1.0, col.r + spill * 0.06);
        col.b = min(1.0, col.b + spill * 0.04);
      }

      // Fade extreme frame borders softly & feather bottom edge smoothly so bust floats gracefully
      float borderFade = smoothstep(0.0, 0.025, uv.x) * smoothstep(1.0, 0.975, uv.x)
                       * smoothstep(0.0, 0.11, uv.y) * smoothstep(1.0, 0.975, uv.y);

      alpha = keyMask * borderFade;
      if (alpha < 0.02) discard;
    } else {
      float bottomFade = smoothstep(0.0, 0.09, uv.y);
      alpha *= bottomFade;
      if (alpha < 0.02) discard;
      // Subtle anime gloss sheen sweeping diagonally on static Live2D fallback
      float sheenWave = sin((uv.x * 2.2 - uv.y * 1.4) + uTime * 1.8);
      float sheen = smoothstep(0.94, 1.0, sheenWave) * 0.14;
      col += mix(vec3(1.0), uAccent, 0.45) * sheen;
    }

    gl_FragColor = vec4(col, alpha * uOpacity);
  }
`;

export class MenuHeroStage {
  private canvas: HTMLCanvasElement;
  private container: HTMLElement;
  private auraEl: HTMLElement | null;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  private texLoader = new THREE.TextureLoader();
  private imgCache = new Map<string, THREE.Texture>();
  private videoEls = new Map<HeroId, HTMLVideoElement>();
  private videoTexs = new Map<HeroId, THREE.VideoTexture>();
  private videoReady = new Set<HeroId>();
  private videoFailed = new Set<HeroId>();

  private currentHero: HeroDef | null = null;
  private rafId = 0;
  private visible = true;
  private startTime = performance.now();
  private bounceProgress = 0;
  private fadeProgress = 1;
  private targetTiltX = 0;
  private targetTiltY = 0;
  private curTiltX = 0;
  private curTiltY = 0;
  private lastW = 0;
  private lastH = 0;

  constructor(canvas: HTMLCanvasElement, container: HTMLElement, auraEl: HTMLElement | null) {
    this.canvas = canvas;
    this.container = container;
    this.auraEl = auraEl;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    this.camera.position.z = 2;

    const geo = new THREE.PlaneGeometry(1.9, 1.9, 24, 24);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: CHROMA_VERT,
      fragmentShader: CHROMA_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: null },
        uChromaKey: { value: 0.0 },
        uLive2d: { value: 1.0 },
        uTime: { value: 0.0 },
        uBounce: { value: 0.0 },
        uOpacity: { value: 1.0 },
        uUvScale: { value: new THREE.Vector2(1, 1) },
        uUvOffset: { value: new THREE.Vector2(0, 0) },
        uAccent: { value: new THREE.Color('#38bdf8') },
      },
    });

    this.mesh = new THREE.Mesh(geo, this.mat);
    this.scene.add(this.mesh);

    this.bindInteraction();
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
    this.loop();
  }

  private bindInteraction(): void {
    // Gentle 3D tilt following cursor/touch on the menu
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!this.visible) return;
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        this.targetTiltY = THREE.MathUtils.clamp(nx * 10, -10, 10);
        this.targetTiltX = THREE.MathUtils.clamp(-ny * 7, -7, 7);
      },
      { passive: true }
    );

    // Clicking/tapping the heroine makes her bounce happily!
    this.canvas.addEventListener('pointerdown', () => {
      this.triggerBounce();
    });
  }

  public triggerBounce(): void {
    this.bounceProgress = 0.001;
  }

  public setVisible(vis: boolean): void {
    this.visible = vis;
    for (const [id, v] of this.videoEls) {
      if (vis && this.currentHero?.id === id && this.videoReady.has(id)) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    }
  }

  public setHero(hero: HeroDef): void {
    const changed = this.currentHero?.id !== hero.id;
    this.currentHero = hero;

    if (changed) {
      this.fadeProgress = 0.15;
      this.triggerBounce();
    }

    // Update elemental glow aura behind heroine
    this.mat.uniforms.uAccent.value.set(hero.accent);
    if (this.auraEl) {
      this.auraEl.style.background = `radial-gradient(circle, ${hero.accent}66, rgba(255, 224, 130, 0.22) 52%, transparent 72%)`;
    }

    // Pause other videos
    for (const [id, v] of this.videoEls) {
      if (id !== hero.id) v.pause();
    }

    // Load fallback PNG texture immediately so there's zero blank frame
    this.applyImageFallback(hero);

    // If hero has a looping green-screen anime video, stream & chroma-key it!
    if (hero.previewVideo && !this.videoFailed.has(hero.id)) {
      this.ensureVideo(hero);
    }
  }

  private applyImageFallback(hero: HeroDef): void {
    let tex = this.imgCache.get(hero.previewSprite);
    if (!tex) {
      tex = this.texLoader.load(hero.previewSprite, (loaded) => {
        if (this.currentHero?.id === hero.id && !this.videoReady.has(hero.id)) {
          this.fitPlaneAspect(loaded.image.width, loaded.image.height, false);
        }
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      this.imgCache.set(hero.previewSprite, tex);
    }

    if (!this.videoReady.has(hero.id)) {
      this.mat.uniforms.uMap.value = tex;
      this.mat.uniforms.uChromaKey.value = 0.0;
      this.mat.uniforms.uLive2d.value = 1.0;
      this.mat.uniforms.uUvScale.value.set(1, 1);
      this.mat.uniforms.uUvOffset.value.set(0, 0);
      if (tex.image && tex.image.width) {
        this.fitPlaneAspect(tex.image.width, tex.image.height, false);
      }
    }
  }

  private ensureVideo(hero: HeroDef): void {
    const id = hero.id;
    if (this.videoReady.has(id)) {
      this.activateVideo(id);
      return;
    }
    if (this.videoEls.has(id)) {
      const existing = this.videoEls.get(id)!;
      if (existing.readyState >= 2) {
        this.videoReady.add(id);
        this.activateVideo(id);
      }
      return;
    }

    const video = document.createElement('video');
    video.src = hero.previewVideo!;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.autoplay = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';

    const onReady = () => {
      if (video.videoWidth === 0 || video.videoHeight === 0) return;
      this.videoReady.add(id);
      if (!this.videoTexs.has(id)) {
        const vtex = new THREE.VideoTexture(video);
        vtex.minFilter = THREE.LinearFilter;
        vtex.magFilter = THREE.LinearFilter;
        vtex.colorSpace = THREE.SRGBColorSpace;
        this.videoTexs.set(id, vtex);
      }
      if (this.currentHero?.id === id && this.visible) {
        this.activateVideo(id);
      }
    };

    video.addEventListener('loadeddata', onReady, { once: true });
    video.addEventListener('canplay', onReady, { once: true });
    video.addEventListener(
      'error',
      () => {
        this.videoFailed.add(id);
      },
      { once: true }
    );

    this.videoEls.set(id, video);
    video.load();
    video.play().catch(() => {});
  }

  private activateVideo(id: HeroId): void {
    const video = this.videoEls.get(id);
    const vtex = this.videoTexs.get(id);
    if (!video || !vtex) return;

    this.mat.uniforms.uMap.value = vtex;
    this.mat.uniforms.uChromaKey.value = 1.0;
    this.mat.uniforms.uLive2d.value = 0.0;

    // For widescreen 16:9 green-screen clips, crop gently to center character square-ish frame
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const vidAspect = vw / vh;
    if (vidAspect > 1.25) {
      // Crop horizontal padding so centered chibi fills the stage generously
      const targetAspect = 1.05;
      const scaleX = targetAspect / vidAspect;
      this.mat.uniforms.uUvScale.value.set(scaleX, 1.0);
      this.mat.uniforms.uUvOffset.value.set((1.0 - scaleX) * 0.5, 0.0);
      this.fitPlaneAspect(targetAspect, 1.0, true);
    } else {
      this.mat.uniforms.uUvScale.value.set(1.0, 1.0);
      this.mat.uniforms.uUvOffset.value.set(0.0, 0.0);
      this.fitPlaneAspect(vw, vh, true);
    }

    if (this.visible) {
      video.play().catch(() => {});
    }
  }

  private fitPlaneAspect(w: number, h: number, isVideo: boolean): void {
    const aspect = Math.max(0.5, Math.min(2.0, w / Math.max(1, h)));
    const scale = isVideo ? 1.04 : 0.94;
    if (aspect >= 1) {
      this.mesh.scale.set(scale, scale / aspect, 1);
    } else {
      this.mesh.scale.set(scale * aspect, scale, 1);
    }
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const size = Math.max(180, Math.min(rect.width || 320, rect.height || 300, 360));
    if (Math.abs(size - this.lastW) < 2 && Math.abs(size - this.lastH) < 2) return;
    this.lastW = size;
    this.lastH = size;
    this.renderer.setSize(size, size, false);
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
  }

  private loop = (): void => {
    this.rafId = requestAnimationFrame(this.loop);
    if (!this.visible) return;

    const now = performance.now();
    const t = (now - this.startTime) * 0.001;
    this.mat.uniforms.uTime.value = t;

    if (this.fadeProgress < 1) {
      this.fadeProgress = Math.min(1, this.fadeProgress + 0.07);
    }
    this.mat.uniforms.uOpacity.value = this.fadeProgress;

    if (this.bounceProgress > 0) {
      this.bounceProgress += 0.055;
      if (this.bounceProgress >= 1) this.bounceProgress = 0;
    }
    this.mat.uniforms.uBounce.value = this.bounceProgress;

    // Smooth 3D tilt following cursor/touch + gentle idle float
    this.curTiltX += (this.targetTiltX - this.curTiltX) * 0.08;
    this.curTiltY += (this.targetTiltY - this.curTiltY) * 0.08;
    const floatY = Math.sin(t * 2.1) * 4;
    this.canvas.style.transform = `perspective(700px) translateY(${floatY.toFixed(1)}px) rotateX(${this.curTiltX.toFixed(2)}deg) rotateY(${this.curTiltY.toFixed(2)}deg)`;

    this.handleResize();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
