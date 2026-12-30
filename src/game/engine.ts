import * as THREE from 'three';
import { Victory } from './victory';
import { BossDuel } from './bossDuel';
import { AttackEffects } from './attackEffects';
import { FlightPath } from './attackTrails';
import { OrbitBlades } from './orbitBlades';
import { SoundEngine } from './audio';
import { getLevelConfig, STAGE_DURATION, type LevelConfig } from './levels';
import {
  createBiomeSkyTexture,
  createDomainCircleTexture,
  createGateTexture,
  createLabelSprite,
  createOrbTexture,
  createRiverTexture,
  createRoadTexture,
  createTerrainTexture,
  updateGateTexture,
  updateLabelSprite,
  updateRiverTexture,
  updateRoadTexture,
  updateTerrainTexture,
} from './textures';
import {
  CARD_DEFS,
  HERO_DEFS,
  heroUpgradeCost,
  heroHaste,
  heroHp,
  requiredHeroLevel,
  I18N,
  type BarrelKind,
  type CardDef,
  type CardId,
  type GamePhase,
  type GateKind,
  type HeroId,
  type Lang,
  type RunModifiers,
  type SaveData,
  type SkillId,
  type WeaponTier,
} from './types';

interface GateEntity {
  id: number;
  x: number;
  z: number;
  width: number;
  kind: GateKind;
  value: number;
  maxValueHint: number;
  hitAccum: number;
  stepCost: number;
  group: THREE.Group;
  panelTex: THREE.CanvasTexture;
  panelMat: THREE.MeshBasicMaterial;
  used: boolean;
  hitFlash: number;
  pairId: number;
}

type EnemyKind = 'blade' | 'runner' | 'tank' | 'bomber' | 'witch' | 'boss';

interface EnemyEntity {
  kind: EnemyKind;
  x: number;
  z: number;
  speed: number;
  hp: number;
  maxHp: number;
  radius: number;
  isElite: boolean;
  isBoss: boolean;
  freezeTimer: number;
  hitFlash: number;
  attackTimer: number;
  bobOffset: number;
  baseW: number;
  baseH: number;
  mesh?: THREE.Group;
  sprite?: THREE.Object3D;
  spriteMat?: THREE.SpriteMaterial | THREE.MeshBasicMaterial;
  bossRing?: THREE.Mesh;
  bossShadow?: THREE.Mesh;
  bossSheetTex?: THREE.Texture;
  bossFrame?: number;
  bossPoseTimer?: number;
  bossUniforms?: {
    uTime: { value: number };
    uWindup: { value: number };
    uHit: { value: number };
  };
}

interface EnemyProjectile {
  trail: FlightPath;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  parried: boolean;
  mesh: THREE.Mesh;
}

interface SlashWaveEntity {
  trail: FlightPath;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  life: number;
  mesh: THREE.Mesh;
}

interface LightningBolt {
  line: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  life: number;
  maxLife: number;
}

interface BarrelEntity {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  kind: BarrelKind;
  group: THREE.Group;
  hpSprite: THREE.Sprite;
  hitFlash: number;
}

interface BulletEntity {
  trail: FlightPath;
  style: 'mage' | 'ninja';
  spin: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  tier: WeaponTier;
  bouncesLeft: number;
  pierceLeft: number;
  splashRadius: number;
  homing: boolean;
  life: number;
}

interface ParticleEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

interface RingWaveEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface DyingEnemyEntity {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  spinZ: number;
  spinY: number;
  life: number;
  maxLife: number;
}

interface GardenProp {
  group: THREE.Group;
  swayPhase: number;
  swayAmp: number;
}

interface PetalEntity {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  phase: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  stage: number;
  levelName: string;
  speedMult: number;
  progress: number;
  coinsRun: number;
  kills: number;
  combo: number;
  squadCount: number;
  squadHp: number;
  weaponTier: WeaponTier;
  skillCooldowns: Record<SkillId, number>;
  domainCharge: number;
  domainActive: boolean;
  boss: { name: string; phase: number; hp: number; maxHp: number; cue: BossDuel['cue']; danger: boolean } | null;
  canRevive: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onSquadPosition: (x: number, y: number) => void;
  onToast: (text: string) => void;
  onSkillFlash: (kind: SkillId) => void;
  onDamageFlash: () => void;
  onShowCards: (cards: CardDef[]) => void;
  onEnd: (victory: boolean, kills: number, rewardCoins: number, squadLeft: number) => void;
}

const ROAD_HALF_WIDTH = 5.4;
const PLAYER_Z = 8.5;
const MAX_HEROES = 5;
const ALLY_HP = 4;
// Allow overlapping late-stage waves, including enemies slowed by ice or Domain.
const MAX_HORDE_MINIONS = 1536;
const RUN_SCROLL_SPEED = 7.4;

// A wave can award a short burst of charge. Sustained kills refill the meter
// in about half a stage at base rate, regardless of late-game horde density.
const DOMAIN_KILL_BURST = 8;
const DOMAIN_KILL_RATE = 3.2;

const SKILL_CD_MAX: Record<SkillId, number> = {
  dash: 3.2,
  slash: 5.0,
  blackflash: 6.8,
};

export class CursedRushEngine {
  private canvas: HTMLCanvasElement;
  private save: SaveData;
  private cb: EngineCallbacks;
  private sound = new SoundEngine();

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private fog: THREE.FogExp2;
  private camBaseY = 11.2;
  private camBaseZ = 19.4;

  private texLoader = new THREE.TextureLoader();
  private allyTextures: THREE.Texture[] = [];
  private allySheetFrames = 12;
  private allySheetCols = 4;
  private allySheetRows = 3;
  private hordeAnimUniform = { value: 0 };
  private hordeTextures: Record<'blade' | 'runner' | 'tank' | 'bomber', THREE.Texture>;
  private monsterSource = new THREE.Source(null);
  private monsterTiles = Array.from({ length: 6 }, () => {
    const tile = new THREE.Texture();
    tile.source = this.monsterSource;
    return tile;
  });
  private strikeDelay = 0;
  private monsterSheet = '';
  private eliteTex: THREE.Texture;
  private duel: BossDuel;
  private victory = new Victory();
  private bossTexCache = new Map<string, THREE.Texture>();
  private skyTexCache = new Map<string, THREE.Texture>();
  private propTexCache = new Map<string, THREE.Texture>();
  private relicTex: THREE.Texture;
  private skyTex: THREE.Texture;

  private roadTex: THREE.CanvasTexture;
  private terrainTex: THREE.CanvasTexture;
  private riverTex: THREE.CanvasTexture;
  private skyMesh!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private dynamicSkyTex: THREE.Texture | null = null;
  private grassMat!: THREE.MeshStandardMaterial;
  private riverMat!: THREE.MeshStandardMaterial;
  private railMat!: THREE.MeshStandardMaterial;
  private lacquer = new THREE.Color();
  private meadow!: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private grassArt!: THREE.Texture;
  private susukiArt!: THREE.Texture;
  private gateGeometry = new THREE.PlaneGeometry(ROAD_HALF_WIDTH - 0.55, 3.2);
  private lanternMat!: THREE.MeshStandardMaterial;
  private bambooMist = { value: 0 };
  private propGeo = new THREE.PlaneGeometry(1, 1);
  private propMaterial = new THREE.MeshBasicMaterial({
    transparent: true, alphaTest: 0.22, side: THREE.DoubleSide,
  });
  private envPropsGroup = new THREE.Group();
  private toriiGroup: Array<{
    group: THREE.Group;
    arch: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    crown: THREE.Mesh;
    lanterns: THREE.Group[];
    phase: number;
  }> = [];
  private gardenProps: GardenProp[] = [];
  private petals: PetalEntity[] = [];
  private petalGeo = new THREE.ShapeGeometry(new THREE.Shape([
    [0.18, 0], [0.06, 0.09], [-0.08, 0.11], [-0.18, 0.06], [-0.13, 0],
    [-0.18, -0.06], [-0.08, -0.11], [0.06, -0.09],
  ].map(([x, y]) => new THREE.Vector2(x, y))));
  private leafGeo = new THREE.ShapeGeometry(new THREE.Shape([
    [-0.24, -0.04], [-0.08, 0.06], [0.12, 0.06], [0.24, 0.02], [-0.08, -0.04],
  ].map(([x, y]) => new THREE.Vector2(x, y))));
  private sparkGeo = new THREE.ShapeGeometry(new THREE.Shape([
    [0, 0.18], [0.03, 0.03], [0.1, 0], [0.03, -0.03],
    [0, -0.18], [-0.03, -0.03], [-0.1, 0], [-0.03, 0.03],
  ].map(([x, y]) => new THREE.Vector2(x, y))));
  private snowGeo = new THREE.CircleGeometry(0.085, 8);
  private levelCfg: LevelConfig = getLevelConfig(1);
  private reviveUsed = false;
  private checkpointCount = 0;

  private squadRoot = new THREE.Group();
  private allyInsts: THREE.InstancedMesh[] = [];
  private auraInst: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly squadAnchor = new THREE.Vector3();

  private hordeInsts: Record<'blade' | 'runner' | 'tank' | 'bomber', THREE.InstancedMesh>;
  private minionShadowInst: THREE.InstancedMesh;

  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private castPulse = 0;
  private dashLunge = 0;
  private orbitAngle = 0;
  private orbitBlades = new OrbitBlades(MAX_HEROES);
  private get meleeRadius(): number {
    return 3.7 + this.weaponTier * 0.55;
  }
  private katanaVortexGroup = new THREE.Group();
  private katanaVortexMeshes: THREE.Mesh[] = [];
  private bladeHitTime = 0;

  // Domain Expansion VFX (Hollow Purple Orb + Dome + Magic Circle)
  private domainGroup = new THREE.Group();
  private domainRingMesh: THREE.Mesh;
  private domainBeamMesh: THREE.Mesh;
  private domainDomeMesh: THREE.Mesh;
  private hollowOrbMesh: THREE.Mesh;
  private ambientLight: THREE.AmbientLight;
  private dirLight: THREE.DirectionalLight;
  private rimLight: THREE.PointLight;

  // Shared geometries & drawn anime VFX materials for each heroine's signature attack!
  private katanaWaveGeo = new THREE.PlaneGeometry(7.2, 7.2);
  private mageOrbGeo = new THREE.PlaneGeometry(1.45, 1.45);
  private ninjaFanGeo = new THREE.PlaneGeometry(1.32, 1.32);
  private heroBulletMats: Record<HeroId, THREE.MeshBasicMaterial>;
  private shots: Record<'mage' | 'ninja', THREE.InstancedMesh>;
  private enemyOrbGeo = new THREE.PlaneGeometry(1.55, 1.55);
  private enemyWeapon = new THREE.MeshBasicMaterial({
    map: this.monsterTiles[5], transparent: true, alphaTest: .1, depthWrite: false, toneMapped: false,
  });
  private orbMaterials = [false, true].map(parried => new THREE.MeshBasicMaterial({
    map: createOrbTexture(parried), transparent: true, depthWrite: false, toneMapped: false,
  }));
  private attackFx: AttackEffects;
  private particleGeo = new THREE.OctahedronGeometry(0.18, 0);
  private ringGeo = new THREE.RingGeometry(0.7, 1.0, 28);
  private shadowGeo = new THREE.CircleGeometry(0.58, 14);
  private shadowMat = new THREE.MeshBasicMaterial({ color: '#3b2e4a', transparent: true, opacity: 0.34 });

  // Entities
  private gates: GateEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private enemyOrbs: EnemyProjectile[] = [];
  private slashWaves: SlashWaveEntity[] = [];
  private bolts: LightningBolt[] = [];
  private barrels: BarrelEntity[] = [];
  private bullets: BulletEntity[] = [];
  private particles: ParticleEntity[] = [];
  private rings: RingWaveEntity[] = [];
  private dyingEnemies: DyingEnemyEntity[] = [];
  private strafeVel = 0;

  // Simulation state
  private phase: GamePhase = 'menu';
  private stage = 1;
  private elapsed = 0;
  private playerX = 0;
  private targetPlayerX = 0;
  private prevPlayerX = 0;
  private squadCount = 1;
  private squadHp = 0;
  private leaderHp = 0;
  private invulnTimer = 0;
  private weaponTier: WeaponTier = 0;
  private fireRateMult = 1;
  private damageMult = 1;
  private cdMult = 1;
  private fireTimer = 0;
  private shotCounter = 0;
  private nextWave = 0;
  private gateSpawnTimer = 0;
  private barrelSpawnTimer = 0;
  private kills = 0;
  private coinsRun = 0;
  private mobCount = 0;
  private runLevel = 1;
  private combo = 0;
  private comboTimer = 0;
  private domainCharge = 0;
  private domainTimer = 0;
  private domainKillBudget = DOMAIN_KILL_BURST;
  private skillCooldowns: Record<SkillId, number> = { dash: 0, slash: 0, blackflash: 0 };
  private checkpointDone = false;
  private bossSpawned = false;
  private bossAlive = false;
  private screenShake = 0;
  private hitstopTimer = 0;
  private nextId = 1;
  private hudEmitTimer = 0;
  private animTime = 0;

  private mods: RunModifiers = {
    ricochet: 0,
    lightning: 0,
    shadowClone: 0,
    rapidFire: 0,
    purpleAmp: 0,
    magnetShield: 0,
  };

  // Input state
  private dragging = false;
  private dragStartX = 0;
  private dragStartPlayerX = 0;
  private keys = new Set<string>();
  private rafId = 0;
  private lastFrame = 0;

  constructor(canvas: HTMLCanvasElement, save: SaveData, cb: EngineCallbacks) {
    this.canvas = canvas;
    this.save = save;
    this.cb = cb;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#ffdce8');
    this.fog = new THREE.FogExp2('#f7d9e8', 0.0082);
    this.scene.fog = this.fog;

    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.1, 195);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.updateCameraProjection(w, h);

    this.allyTextures = [
      this.loadSpriteSheetTexture('./art/sheet_katana.png', this.allySheetCols, this.allySheetRows),
      this.loadSpriteSheetTexture('./art/sheet_mage.png', this.allySheetCols, this.allySheetRows),
      this.loadSpriteSheetTexture('./art/sheet_ninja.png', this.allySheetCols, this.allySheetRows),
    ];
    const [blade, runner, tank, bomber, elite, weapon] = this.monsterTiles;
    this.hordeTextures = { blade, runner, tank, bomber };
    this.eliteTex = elite;
    this.duel = new BossDuel([
      weapon, this.loadArtTexture('./art/shot_storm.webp'), this.loadArtTexture('./art/shot_counter.webp'), bomber,
    ], PLAYER_Z);
    this.scene.add(this.duel, this.victory);
    this.relicTex = this.loadArtTexture('./art/chibi_chest.png');
    this.skyTex = this.loadArtTexture('./art/sakura_sky.jpg');

    this.ambientLight = new THREE.AmbientLight('#fff4eb', 1.15);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight('#fff7dc', 1.45);
    this.dirLight.position.set(12, 24, 16);
    this.scene.add(this.dirLight);

    this.rimLight = new THREE.PointLight('#7dd3fc', 1.5, 28);
    this.rimLight.position.set(0, 4.5, PLAYER_Z - 1);
    this.scene.add(this.rimLight);

    this.attackFx = new AttackEffects(this.loadArtTexture('./art/vfx_attacks.webp'));
    this.scene.add(this.attackFx);
    this.katanaWaveGeo.rotateX(-Math.PI / 2);
    // Orient the painted flame tail behind the shot and spin fans in their own plane.
    this.mageOrbGeo.rotateZ(Math.PI);
    this.mageOrbGeo.translate(0, -0.27, 0);

    const katanaSpinTex = this.loadArtTexture('./art/vfx_katana_spin.png');
    const mageTalismanTex = this.loadArtTexture('./art/vfx_mage_talisman.png');
    const ninjaFanTex = this.loadArtTexture('./art/vfx_ninja_fan.png');
    this.heroBulletMats = {
      katana: new THREE.MeshBasicMaterial({
        map: katanaSpinTex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      mage: new THREE.MeshBasicMaterial({
        map: mageTalismanTex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      ninja: new THREE.MeshBasicMaterial({
        map: ninjaFanTex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    };

    const shotBatch = (geo: THREE.PlaneGeometry, material: THREE.MeshBasicMaterial) => {
      material.side = THREE.FrontSide;
      material.toneMapped = false;
      const batch = new THREE.InstancedMesh(geo, material, 256);
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      batch.frustumCulled = false;
      batch.renderOrder = 3;
      batch.count = 0;
      this.scene.add(batch);
      return batch;
    };
    this.shots = {
      mage: shotBatch(this.mageOrbGeo, this.heroBulletMats.mage),
      ninja: shotBatch(this.ninjaFanGeo, this.heroBulletMats.ninja),
    };

    this.roadTex = createRoadTexture(this.levelCfg);
    this.terrainTex = createTerrainTexture(this.levelCfg);
    this.riverTex = createRiverTexture(this.levelCfg);
    this.scene.add(this.envPropsGroup);
    this.buildGardenEnvironment();
    this.buildFallingPetals();
    this.applyBiome(this.save.stage);

    // 3 Different Anime Heroine Animated Sprite-Sheet InstancedMeshes (12-frame running cycle!)
    const spriteGeo = new THREE.PlaneGeometry(2.1, 2.38);
    for (const tex of this.allyTextures) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.25,
        side: THREE.DoubleSide,
      });
      const inst = new THREE.InstancedMesh(spriteGeo, mat, MAX_HEROES);
      inst.renderOrder = 2;
      inst.count = 0;
      this.allyInsts.push(inst);
      this.squadRoot.add(inst);
    }

    const auraGeo = new THREE.RingGeometry(0.42, 0.65, 18);
    auraGeo.rotateX(-Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.auraInst = new THREE.InstancedMesh(auraGeo, auraMat, MAX_HEROES);

    this.squadRoot.add(this.auraInst);
    this.resetToChampion();
    this.scene.add(this.squadRoot);

    // The translucent slash trail rotates independently of the running sprites.
    for (let k = 0; k < MAX_HEROES; k++) {
      const bladeMesh = new THREE.Mesh(this.katanaWaveGeo, this.heroBulletMats.katana);
      bladeMesh.visible = false;
      this.katanaVortexMeshes.push(bladeMesh);
      this.katanaVortexGroup.add(bladeMesh);
    }
    this.scene.add(this.katanaVortexGroup, this.orbitBlades);

    // 4 Horde Minion InstancedMeshes with live GPU leg-stride & hair-wind vertex animation!
    const makeHordeInst = (tex: THREE.Texture, w: number, h: number) => {
      const geo = new THREE.PlaneGeometry(w, h, 5, 7);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.25,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uAnimTime = this.hordeAnimUniform;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float uAnimTime;'
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            #ifdef USE_INSTANCING
              float instPhase = instanceMatrix[3].x * 1.9 + instanceMatrix[3].z * 0.7;
            #else
              float instPhase = 0.0;
            #endif
            float uvh = clamp(uv.y, 0.0, 1.0);
            float legZone = 1.0 - smoothstep(0.0, 0.42, uvh);
            float legSide = (uv.x - 0.5) * 2.0;
            // Scissors leg stride animation at bottom of sprite
            transformed.y += sin(uAnimTime * 15.0 + instPhase + legSide * 2.4) * 0.095 * legZone;
            transformed.x += sin(uAnimTime * 15.0 + instPhase) * 0.075 * legZone;
            // Hair, cloak & weapon flutter in upper/outer regions
            float upperWave = smoothstep(0.35, 0.95, uvh) * (0.35 + abs(legSide) * 0.65);
            transformed.x += sin(uAnimTime * 9.5 + instPhase + uvh * 5.0) * 0.07 * upperWave;
            // Subtle torso breathing / battle posture lean
            float mid = sin(uvh * 3.14159);
            transformed.x *= 1.0 + sin(uAnimTime * 7.5 + instPhase) * 0.03 * mid;`
          );
      };
      const inst = new THREE.InstancedMesh(geo, mat, MAX_HORDE_MINIONS);
      inst.count = 0;
      this.scene.add(inst);
      return inst;
    };

    this.hordeInsts = {
      blade: makeHordeInst(this.hordeTextures.blade, 2.0, 1.9),
      runner: makeHordeInst(this.hordeTextures.runner, 1.85, 1.8),
      tank: makeHordeInst(this.hordeTextures.tank, 2.7, 2.65),
      bomber: makeHordeInst(this.hordeTextures.bomber, 1.85, 1.85),
    };

    const mShadowGeo = new THREE.CircleGeometry(0.55, 12);
    mShadowGeo.rotateX(-Math.PI / 2);
    this.minionShadowInst = new THREE.InstancedMesh(mShadowGeo, this.shadowMat, MAX_HORDE_MINIONS);
    this.minionShadowInst.count = 0;
    this.scene.add(this.minionShadowInst);

    // Domain Expansion VFX + Hollow Purple Orb
    const circleTex = createDomainCircleTexture();
    const ringMat = new THREE.MeshBasicMaterial({
      map: circleTex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.domainRingMesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), ringMat);
    this.domainRingMesh.rotation.x = -Math.PI / 2;
    this.domainRingMesh.position.set(0, 0.14, -4);

    const beamGeo = new THREE.CylinderGeometry(1.4, 2.0, 88, 16, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#d946ef',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.domainBeamMesh = new THREE.Mesh(beamGeo, beamMat);
    this.domainBeamMesh.position.set(0, 1.45, -36);

    this.hollowOrbMesh = this.attackFx.make('void');
    this.hollowOrbMesh.rotation.x = -0.6;
    this.hollowOrbMesh.scale.setScalar(5);
    this.hollowOrbMesh.position.set(0, 2.0, 2);

    const domeGeo = new THREE.SphereGeometry(30, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const domeMat = new THREE.MeshBasicMaterial({
      color: '#a855f7',
      wireframe: true,
      transparent: true,
      opacity: 0.09,
    });
    this.domainDomeMesh = new THREE.Mesh(domeGeo, domeMat);
    this.domainDomeMesh.position.set(0, -1, 0);

    this.domainGroup.add(this.domainRingMesh, this.domainBeamMesh, this.hollowOrbMesh, this.domainDomeMesh);
    this.domainGroup.visible = false;
    this.scene.add(this.domainGroup);

    this.updateSquadInstances(0);
    this.bindEvents();
    this.lastFrame = performance.now();
    this.loop(this.lastFrame);
  }

  private updateCameraProjection(w: number, h: number): void {
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    if (aspect < 0.78) {
      const t = THREE.MathUtils.clamp((0.78 - aspect) / 0.35, 0, 1);
      this.camera.fov = THREE.MathUtils.lerp(56, 68, t);
      this.camBaseY = THREE.MathUtils.lerp(12.2, 14.2, t);
      this.camBaseZ = THREE.MathUtils.lerp(20.6, 23.4, t);
    } else {
      this.camera.fov = 52;
      this.camBaseY = 11.2;
      this.camBaseZ = 19.4;
    }
    this.camera.position.set(0, this.camBaseY, this.camBaseZ);
    this.camera.lookAt(0, 1.0, -2.5);
    this.camera.updateProjectionMatrix();
  }

  private loadArtTexture(url: string): THREE.Texture {
    const tex = this.texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  private loadSpriteSheetTexture(url: string, cols: number, rows: number): THREE.Texture {
    const tex = this.texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / cols, 1 / rows);
    tex.offset.set(0, (rows - 1) / rows);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  private buildGardenEnvironment(): void {
    // Curved panoramic anime horizon backdrop (wraps seamlessly around the entire sky!)
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTex,
      fog: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const skyGeo = new THREE.CylinderGeometry(122, 122, 92, 32, 1, true, Math.PI * 0.56, Math.PI * 0.88);
    skyGeo.scale(-1, 1, 1);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.position.set(0, 34, 16);
    this.scene.add(this.skyMesh);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 136),
      new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.72, metalness: 0.08 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -40);
    this.scene.add(road);

    this.railMat = new THREE.MeshStandardMaterial({ color: '#d9534f', roughness: 0.45 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 136), this.railMat);
      rail.position.set(side * (ROAD_HALF_WIDTH + 0.08), 0.08, -40);
      this.scene.add(rail);
    }

    this.grassMat = new THREE.MeshStandardMaterial({
      map: this.terrainTex,
      color: '#ffffff',
      roughness: 0.85,
    });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(190, 180), this.grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -0.06, -45);
    this.scene.add(grass);

    this.riverMat = new THREE.MeshStandardMaterial({
      map: this.riverTex,
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.28,
      roughness: 0.18,
    });
    for (const side of [-1, 1]) {
      const pond = new THREE.Mesh(new THREE.PlaneGeometry(15, 155), this.riverMat);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(side * 19.5, -0.02, -40);
      this.scene.add(pond);
    }

    this.grassArt = this.loadArtTexture('./art/grass.webp');
    this.susukiArt = this.loadArtTexture('./art/susuki.webp');
    this.meadow = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ map: this.grassArt, alphaTest: 0.35 }),
      240
    );
    // Two identical 60-unit stretches, translated together for a seamless wrap.
    const blade = new THREE.Object3D();
    for (let i = 0; i < 120; i++) {
      const side = i % 2 ? 1 : -1;
      const size = 0.55 + (i * 37 % 19) / 19;
      blade.position.set(side * (ROAD_HALF_WIDTH + 0.65 + (i * 31 % 17) * 0.11), -0.08, 18 - Math.floor(i / 2));
      blade.rotation.set(-0.35, side * (i % 5 - 2) * 0.21, 0);
      blade.scale.set(size * 1.5, size, 1);
      for (let j = 0; j < 2; j++) {
        blade.updateMatrix();
        this.meadow.setMatrixAt(i + 120 * j, blade.matrix);
        blade.position.z -= 60;
      }
    }
    this.scene.add(this.meadow);

    // The bamboo illustration is cropped at the top. Dissolve its cut edge into the mist.
    this.propMaterial.onBeforeCompile = shader => {
      shader.uniforms.bambooMist = this.bambooMist;
      shader.fragmentShader = 'uniform float bambooMist;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.a *= 1.0 - bambooMist * smoothstep(0.78, 1.0, vMapUv.y);`
      );
    };

    const archArt = this.loadArtTexture('./art/torii.webp');
    const archGeo = new THREE.PlaneGeometry(21, 10.8).translate(0, 5.25, 0);
    const crownGeo = new THREE.PlaneGeometry(15, 2.3);
    const uv = crownGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.79 + uv.getY(i) * 0.21);
    const darkCapMat = new THREE.MeshStandardMaterial({ color: '#2b2d42', roughness: 0.6 });
    this.lanternMat = new THREE.MeshStandardMaterial({
      color: '#fff1c1',
      emissive: '#ffb703',
      emissiveIntensity: 0.85,
    });

    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const lacquerMat = new THREE.MeshBasicMaterial({
        map: archArt, transparent: true, alphaTest: 0.04, depthWrite: false,
      });
      // Repaint only the red lacquer, preserving the gold hardware and highlights.
      lacquerMat.onBeforeCompile = shader => {
        shader.uniforms.lacquer = { value: this.lacquer };
        shader.fragmentShader = 'uniform vec3 lacquer;\n' + shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 c = diffuseColor.rgb;
          float paint = smoothstep(0.0, 0.12, c.r - 3.8 * c.g);
          diffuseColor.rgb = mix(c, vec3(c.g) + lacquer * c.r * 1.35, paint);`
        );
      };
      const arch = new THREE.Mesh(archGeo, lacquerMat);
      const crown = new THREE.Mesh(crownGeo, lacquerMat);
      crown.position.set(0, 10.08, -0.05);
      // Hordes sort as one instanced batch. Depth-test the arch after their cutouts.
      crown.renderOrder = arch.renderOrder = 1;
      g.add(arch, crown);

      const lanterns: THREE.Group[] = [];
      for (const lx of [-ROAD_HALF_WIDTH + 0.5, ROAD_HALF_WIDTH - 0.5]) {
        const pivot = new THREE.Group();
        pivot.position.set(lx, 7.3, 0.1);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 6), darkCapMat);
        cord.position.y = -0.32;
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), this.lanternMat);
        body.scale.set(0.95, 1.25, 0.95);
        body.position.y = -0.9;
        const rimTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), darkCapMat);
        rimTop.position.y = -0.5;
        const rimBot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10), darkCapMat);
        rimBot.position.y = -1.3;
        pivot.add(cord, body, rimTop, rimBot);
        g.add(pivot);
        lanterns.push(pivot);
      }

      g.position.z = -i * 36;
      this.scene.add(g);
      this.toriiGroup.push({ group: g, arch, crown, lanterns, phase: i * 1.3 });
    }
  }

  private loadMonsters(url: string): void {
    if (this.monsterSheet === url) return;
    this.monsterSheet = url;
    new THREE.ImageLoader().load(url, image => {
      if (this.monsterSheet !== url) return;
      this.monsterSource.data = image;
      this.monsterTiles.forEach((tex, index) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.repeat.set(.984 / 3, .984 / 2);
        tex.offset.set((index % 3 + .008) / 3, (1 - Math.floor(index / 3) + .008) / 2);
        tex.needsUpdate = true;
      });
    }, undefined, () => {
      if (this.monsterSheet === url && url !== './art/horde_01.webp') this.loadMonsters('./art/horde_01.webp');
    });
  }

  public applyBiome(stage: number): void {
    const cfg = getLevelConfig(stage);
    this.levelCfg = cfg;
    this.loadMonsters(cfg.hordeSprite);
    this.getBossTexture(cfg.bossSprite);
    if (cfg.bossSheet) this.getBossSheetTexture(cfg.bossSheet);

    // Update sky backdrop: every single level 1..10 uses bespoke hand-painted anime art!
    if (this.dynamicSkyTex) {
      this.dynamicSkyTex.dispose();
      this.dynamicSkyTex = null;
    }
    if (cfg.customSkyUrl) {
      let cached = this.skyTexCache.get(cfg.customSkyUrl);
      if (!cached) {
        cached = this.loadArtTexture(cfg.customSkyUrl);
        this.skyTexCache.set(cfg.customSkyUrl, cached);
      }
      this.skyMat.map = cached;
    } else {
      this.dynamicSkyTex = createBiomeSkyTexture(cfg);
      this.skyMat.map = this.dynamicSkyTex;
    }
    this.skyMat.needsUpdate = true;

    // Update lush anime road, scrolling side terrain, sparkling rivers, lighting & crisp vibrant fog
    updateRoadTexture(this.roadTex, cfg);
    updateTerrainTexture(this.terrainTex, cfg);
    updateRiverTexture(this.riverTex, cfg);
    this.scene.background = new THREE.Color(cfg.fogColor);
    this.fog.color.set(cfg.fogColor);
    this.fog.density = cfg.fogDensity * 0.65;
    this.ambientLight.color.set(cfg.ambientColor);
    this.ambientLight.intensity = cfg.ambientIntensity * 1.12;
    this.dirLight.color.set(cfg.dirColor);
    this.grassMat.color.set('#ffffff');
    this.riverMat.color.set('#ffffff');
    this.riverMat.emissive.set(cfg.riverEmissive);
    this.riverMat.emissiveIntensity = cfg.propStyle === 'hell' ? 0.85 : cfg.propStyle === 'void' || cfg.propStyle === 'neon' ? 0.45 : 0.22;
    this.railMat.color.set(cfg.toriiColor);
    this.lacquer.set(cfg.toriiColor);
    for (const { group, crown, lanterns } of this.toriiGroup) {
      crown.visible = ['lotus', 'maple', 'cloud', 'hell'].includes(cfg.propStyle);
      group.scale.y = cfg.propStyle === 'cloud' ? 1.24 : cfg.propStyle === 'bamboo' ? 1.12 : 1;
      for (const lantern of lanterns) lantern.scale.y = cfg.propStyle === 'neon' ? 1.65 : 1;
    }
    const reeds = ['peach', 'lotus', 'maple', 'snow', 'cloud'].includes(cfg.propStyle);
    this.meadow.visible = !['neon', 'void', 'hell'].includes(cfg.propStyle);
    this.meadow.material.map = reeds ? this.susukiArt : this.grassArt;
    this.meadow.material.color.set(cfg.propStyle === 'lotus' ? '#77afff' :
      cfg.propStyle === 'snow' ? '#a6efff' : cfg.propStyle === 'maple' ? '#ff9250' :
      cfg.propStyle === 'bamboo' ? '#66ecb5' : '#ffffff');
    this.meadow.scale.y = reeds ? 1.4 : 1;
    this.lanternMat.emissive.set(cfg.lanternColor);

    // Recolor fluttering petals / fireflies / embers / snow
    const particle = cfg.propStyle === 'snow' ? this.snowGeo :
      cfg.propStyle === 'bamboo' ? this.leafGeo :
      ['sakura', 'peach', 'maple'].includes(cfg.propStyle) ? this.petalGeo : this.sparkGeo;
    this.petals.forEach((p, idx) => {
      p.mesh.geometry = particle;
      (p.mesh.material as THREE.MeshBasicMaterial).color.set(cfg.petalColors[idx % cfg.petalColors.length]);
      p.vy = cfg.propStyle === 'hell' || cfg.propStyle === 'void' ? 1.5 + Math.random() * 1.4 : -1.1 - Math.random() * 0.9;
    });

    // Rebuild flanking 2-row hand-painted anime roadside props!
    while (this.envPropsGroup.children.length > 0) {
      this.envPropsGroup.remove(this.envPropsGroup.children[0]);
    }
    this.gardenProps = [];

    let propTex = this.propTexCache.get(cfg.propSprite);
    const propCards: THREE.Mesh[] = [];
    const applyPropAspect = (imgW: number, imgH: number) => {
      const aspect = Math.max(0.42, Math.min(1.45, imgW / Math.max(1, imgH)));
      for (const m of propCards) {
        const flip = m.userData.flip as number;
        const baseH = m.userData.baseH as number;
        m.scale.set(flip * baseH * aspect, baseH, 1);
      }
    };
    if (!propTex) {
      propTex = this.texLoader.load(cfg.propSprite, (loaded) => {
        if (loaded.image && loaded.image.width) {
          applyPropAspect(loaded.image.width, loaded.image.height);
        }
      });
      propTex.colorSpace = THREE.SRGBColorSpace;
      propTex.minFilter = THREE.LinearMipmapLinearFilter;
      propTex.magFilter = THREE.LinearFilter;
      this.propTexCache.set(cfg.propSprite, propTex);
    }

    this.propMaterial.map = propTex;
    this.bambooMist.value = cfg.propStyle === 'bamboo' ? 1 : 0;

    const loadedImg = propTex.image as { width?: number; height?: number } | undefined;
    const initAspect =
      loadedImg && loadedImg.width && loadedImg.height
        ? Math.max(0.42, Math.min(1.45, loadedImg.width / loadedImg.height))
        : 0.92;

    // 32 lush painted anime props arranged in 2 layered parallax rows on both sides of the shrine road!
    for (let i = 0; i < 32; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const isOuter = i % 4 >= 2;
      const rowIdx = Math.floor(i / 2);
      const z = -104 + rowIdx * 8.0 + (isOuter ? 2.4 : 0);
      const prop = new THREE.Group();

      const baseH = isOuter ? 10.2 + (i % 3) * 1.4 : 7.6 + (i % 3) * 1.05;
      const flip = rowIdx % 3 === 0 ? side : -side;

      const card = new THREE.Mesh(this.propGeo, this.propMaterial);
      card.userData.flip = flip;
      card.userData.baseH = baseH;
      card.scale.set(flip * baseH * initAspect, baseH, 1);
      card.position.y = baseH * 0.48;
      // Gently angle props slightly toward the road center for lush 3D parallax depth
      card.rotation.y = side * -0.18;
      prop.add(card);
      propCards.push(card);

      // Soft ground shadow anchor beneath each painted tree/spire
      const sh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.03;
      sh.scale.setScalar(isOuter ? 4.2 : 3.2);
      prop.add(sh);

      const distX = isOuter
        ? ROAD_HALF_WIDTH + 7.2 + (i % 3) * 1.6
        : ROAD_HALF_WIDTH + 3.2 + (i % 2) * 1.25;
      prop.position.set(side * distX, 0, z);
      this.envPropsGroup.add(prop);
      this.gardenProps.push({
        group: prop,
        swayPhase: i * 0.85,
        swayAmp: cfg.propStyle === 'neon' ? 0.0 : cfg.propStyle === 'hell' ? 0.018 : 0.038,
      });
    }
  }

  private buildFallingPetals(): void {
    const petalMats = [
      new THREE.MeshBasicMaterial({ color: '#ffb7d5', side: THREE.DoubleSide, transparent: true, opacity: 0.94 }),
      new THREE.MeshBasicMaterial({ color: '#ffd9e8', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
      new THREE.MeshBasicMaterial({ color: '#ff96c0', side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
    ];

    for (let i = 0; i < 105; i++) {
      const mesh = new THREE.Mesh(this.petalGeo, petalMats[i % petalMats.length]);
      mesh.position.set((Math.random() - 0.5) * 28, 1 + Math.random() * 15, -48 + Math.random() * 72);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);
      this.petals.push({
        mesh,
        vx: -1.6 - Math.random() * 1.5,
        vy: -1.1 - Math.random() * 0.9,
        vz: 2.6 + Math.random() * 2.6,
        spinX: 1.5 + Math.random() * 2.5,
        spinY: 1.2 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  setSave(save: SaveData): void {
    this.save = save;
    if (this.phase === 'menu') this.resetToChampion();
  }

  private get maxSquadHp(): number {
    return this.squadCount > 0 ? this.leaderHp + (this.squadCount - 1) * ALLY_HP : 0;
  }

  private resetToChampion(): void {
    const champ = this.save.selectedHero;
    const level = this.phase === 'menu' ? this.save.heroLevels[champ] : this.runLevel;
    const def = HERO_DEFS.find(hero => hero.id === champ) ?? HERO_DEFS[0];
    // Keep purchased levels under the original save key, now as permanent HP.
    this.leaderHp = heroHp(def.baseHp, level) + this.save.upgrades.squad;
    this.squadCount = 1;
    this.squadHp = this.leaderHp;
  }

  startStage(stage?: number, withAdBoost = false): void {
    const next = getLevelConfig(stage ?? this.save.stage);
    const level = this.save.heroLevels[this.save.selectedHero];
    const required = requiredHeroLevel(next.id);
    if (!withAdBoost && level < required) return;
    this.runLevel = Math.max(required, level);
    this.mobCount = next.waves.reduce((sum, wave) => sum + wave.count, 0);
    this.sound.unlock();
    this.clearDynamicEntities();
    this.stage = next.id;
    this.applyBiome(this.stage);
    this.sound.setBgmDucked(false);
    this.sound.playBgm(this.stage);
    this.phase = 'playing';
    this.elapsed = 0;
    this.playerX = 0;
    this.targetPlayerX = 0;
    this.prevPlayerX = 0;
    this.resetToChampion();
    const champ = this.save.selectedHero;
    this.invulnTimer = 0;
    this.weaponTier = withAdBoost ? 1 : 0;
    this.fireRateMult = (champ === 'ninja' ? 1.2 : 1.0) * (1 + heroHaste(this.runLevel) / 100);
    this.damageMult = 1 + this.save.upgrades.damage * 0.15;
    this.cdMult = Math.max(0.4, (1 - (this.save.upgrades.cooldown ?? 0) * 0.05) * (champ === 'ninja' ? 0.85 : 1.0));
    this.orbitAngle = 0;
    this.bladeHitTime = 0;
    this.fireTimer = 0;
    this.shotCounter = 0;
    this.strikeDelay = 0;
    this.gateSpawnTimer = 4.2 / this.levelCfg.speedMult;
    this.barrelSpawnTimer = 7.0 / this.levelCfg.speedMult;
    this.kills = 0;
    this.coinsRun = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.domainCharge = withAdBoost ? 100 : 0;
    this.domainKillBudget = DOMAIN_KILL_BURST;
    this.domainTimer = 0;
    this.skillCooldowns = { dash: 0, slash: 0, blackflash: 0 };
    this.checkpointDone = false;
    this.checkpointCount = 0;
    this.reviveUsed = false;
    this.bossSpawned = false;
    this.bossAlive = false;
    this.domainGroup.visible = false;
    this.resetGardenLighting();
    this.mods = {
      ricochet: 0,
      lightning: 0,
      shadowClone: 0,
      rapidFire: 0,
      purpleAmp: 0,
      magnetShield: 0,
    };

    this.spawnGatePair(-13, true);
    const opening = this.levelCfg.waves[0];
    this.spawnHordeWave(-42, opening.count, opening.eliteSlots);
    this.nextWave = 1;
    this.updateSquadInstances(0);
    this.emitHud();
  }

  public reviveFromAd(): void {
    if (this.phase !== 'defeat' || this.reviveUsed) return;
    this.reviveUsed = true;
    this.sound.unlock();
    this.resetToChampion();
    this.invulnTimer = 2.5;
    this.domainCharge = Math.min(100, this.domainCharge + 50);
    this.phase = 'playing';

    // Clear enemy projectiles & knock back/blast nearby enemies!
    for (const o of this.enemyOrbs) {
      this.scene.remove(o.mesh);
    }
    this.enemyOrbs = [];
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      if (!en.isBoss && en.z > -18) {
        if (en.spriteMat) en.spriteMat.dispose();
        if (en.mesh) this.scene.remove(en.mesh);
        this.enemies.splice(i, 1);
      } else if (en.isBoss) {
        this.duel.clearAttack();
      }
    }
    this.spawnRing(this.playerX, 0.4, PLAYER_Z, '#fbbf24', 14);
    this.sound.setBgmDucked(false);
    this.sound.playDomain();
    this.updateSquadInstances(this.animTime);
    this.emitHud();
  }

  public startMenuMusic(): void {
    this.sound.unlock();
    this.sound.setBgmDucked(false);
    this.sound.playMenuBgm();
  }

  public toggleMute(): boolean {
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    return next;
  }

  public setBgmDucked(ducked: boolean): void {
    this.sound.setBgmDucked(ducked);
  }

  public applyAllCards(ids: CardId[]): void {
    for (const id of ids) {
      this.mods[id] += 1;
      if (id === 'shadowClone') {
        this.addHero(1);
        this.cdMult *= 0.85;
      } else if (id === 'rapidFire') {
        this.fireRateMult *= 1.3;
      } else if (id === 'purpleAmp') {
        this.damageMult *= 1.4;
      }
    }
    this.spawnRing(this.playerX, 0.35, PLAYER_Z, '#fbbf24', 7.5);
    this.sound.playDomain();
    this.sound.setBgmDucked(false);
    this.phase = 'playing';
    this.emitHud();
  }

  public rerollCards(): void {
    if (this.phase !== 'cards') return;
    this.openCardSelection();
  }

  private resetGardenLighting(): void {
    this.fog.color.set(this.levelCfg.fogColor);
    this.ambientLight.color.set(this.levelCfg.ambientColor);
    this.ambientLight.intensity = this.levelCfg.ambientIntensity;
  }

  // ===== ACTIVE FIGHTING TECHNIQUES =====
  useSkill(skill: SkillId): void {
    if (this.phase !== 'playing' || this.skillCooldowns[skill] > 0 || this.squadCount <= 0) return;
    this.sound.unlock();
    this.skillCooldowns[skill] = SKILL_CD_MAX[skill] * this.cdMult;
    this.sound.playSkill(skill);
    this.cb.onSkillFlash(skill);

    const t = I18N[this.save.lang];
    const power = (1 + Math.pow(Math.max(1, this.squadCount) - 1, 0.44) * 0.25) * this.damageMult;

    if (skill === 'dash') {
      // 1. Azure Dash Shockwave: knocks back horde + PARRIES enemy orbs!
      this.dashLunge = 1.0;
      this.screenShake = Math.max(this.screenShake, 0.55);
      this.hitstopTimer = 0.04;
      this.cb.onToast(t.dashToast);
      this.attackFx.burst('dash', this.playerX, 1.5, PLAYER_Z - 2, 11.5, 0.56, 12);
      this.spawnSparks(this.playerX, 1.4, PLAYER_Z - 2.0, '#38bdf8', 22);

      if (this.bossAlive) this.duel.dash();
      // Parry all enemy projectiles within range!
      let parriedCount = 0;
      for (const orb of this.enemyOrbs) {
        if (!orb.parried && orb.z > PLAYER_Z - 13 && orb.z < PLAYER_Z + 3) {
          orb.parried = true;
          orb.trail = new FlightPath(orb.x, orb.z);
          this.attackFx.burst('dash', orb.x, 1.2, orb.z, 3.3);
          orb.vz = -42;
          orb.vx = -orb.vx * 0.5;
          orb.mesh.material = this.orbMaterials[1];
          orb.mesh.clear();
          parriedCount++;
        }
      }
      if (parriedCount > 0 && this.domainTimer <= 0) {
        this.domainCharge = Math.min(100, this.domainCharge + Math.min(3, parriedCount) * 1.5);
      }

      // Knockback + damage close horde
      this.forEachDamageTarget((en, i) => {
        if (en.z > PLAYER_Z - 15 && en.z < PLAYER_Z + 2.5 && Math.abs(en.x - this.playerX) < 5.5) {
          if (!en.isBoss) en.z -= 7.5;
          this.damageEnemy(en, i, 55 * power, '#38bdf8');
        }
      });
    } else if (skill === 'slash') {
      // 2. Crimson Triple Cross-Slash: 3 giant glowing crescent waves slicing through the entire horde!
      this.castPulse = 1.6;
      this.screenShake = Math.max(this.screenShake, 0.65);
      this.hitstopTimer = 0.05;
      this.cb.onToast(t.slashToast);

      const slashChampMult = this.save.selectedHero === 'katana' ? 1.25 : 1.0;
      const angles = [-0.28, 0, 0.28];
      for (const ang of angles) {
        const mesh = this.attackFx.make('slash');
        mesh.rotation.set(-0.48, 0, -ang * 2.1);
        mesh.scale.set(5.5, 4.2, 1);
        mesh.position.set(this.playerX, 1.85, PLAYER_Z - 1.5);
        this.scene.add(mesh);

        this.slashWaves.push({
          trail: new FlightPath(this.playerX, PLAYER_Z - 1.5),
          x: this.playerX,
          z: PLAYER_Z - 1.5,
          vx: Math.sin(ang) * 14,
          vz: -36,
          damage: 78 * power * slashChampMult,
          radius: 2.3,
          life: 1.4,
          mesh,
        });
      }
    } else {
      // 3. BLACK FLASH! Signature Jujutsu impact frame + 3D black-crimson lightning bolts!
      this.castPulse = 2.0;
      this.screenShake = 1.0;
      this.hitstopTimer = 0.11;
      this.cb.onToast(t.blackFlashToast);
      this.attackFx.burst('flash', this.playerX, 1.6, PLAYER_Z - 2, 7, 0.32);

      // Strike up to 8 closest/most dangerous enemies with 3D jagged lightning bolts!
      const targets = [...this.enemies]
        .sort((a, b) => (b.isBoss ? 100 : b.z) - (a.isBoss ? 100 : a.z))
        .slice(0, 8);

      if (targets.length && this.domainTimer <= 0) {
        this.domainCharge = Math.min(100, this.domainCharge + 4);
      }
      for (const target of targets) {
        const idx = this.enemies.indexOf(target);
        if (idx === -1) continue;
        this.spawnLightningBolt(
          new THREE.Vector3(this.playerX, 1.4, PLAYER_Z - 1.0),
          new THREE.Vector3(target.x, target.isBoss ? 2.8 : 1.1, target.z),
          '#fb7185'
        );
        this.spawnLightningBolt(
          new THREE.Vector3(target.x, 12, target.z),
          new THREE.Vector3(target.x, 0.5, target.z),
          '#18181b'
        );
        this.attackFx.burst('flash', target.x, target.isBoss ? 2.8 : 1.1, target.z, target.isBoss ? 9 : 4.6, 0.38);
        const bfDmg = target.isBoss ? 240 * power : 185 * power;
        this.damageEnemy(target, idx, bfDmg, '#fb7185');
      }
    }
    this.emitHud();
  }

  private spawnLightningBolt(start: THREE.Vector3, end: THREE.Vector3, color: string): void {
    const pts: THREE.Vector3[] = [];
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(start, end, t);
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 1.6;
        p.y += (Math.random() - 0.5) * 1.1;
        p.z += (Math.random() - 0.5) * 1.2;
      }
      pts.push(p);
    }
    // Tapered ink stroke with a bright rim. Unlike WebGL lines this has a
    // readable width even on a high-DPI phone.
    const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
    const dark = color === '#18181b';
    const edge = new THREE.Color(dark ? '#ff163d' : color);
    const core = new THREE.Color(dark ? '#14051b' : '#fff7e2');
    const side = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      side.subVectors(pts[Math.min(i + 1, segs)], pts[Math.max(0, i - 1)])
        .cross(this.camera.position.clone().sub(pts[i])).normalize()
        .multiplyScalar((dark ? 0.26 : 0.15) * (i === 0 || i === segs ? 0 : 1 - 0.5 * i / segs));
      for (const offset of [-1, -0.48, 0.48, 1]) {
        const p = pts[i].clone().addScaledVector(side, offset);
        vertices.push(p.x, p.y, p.z);
        const tint = Math.abs(offset) === 1 ? edge : core;
        colors.push(tint.r, tint.g, tint.b);
      }
      if (i > 0) for (let k = i * 4; k < i * 4 + 3; k++) {
        indices.push(k - 4, k - 3, k, k, k - 3, k + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    mat.forceSinglePass = true;
    const line = new THREE.Mesh(geo, mat);
    line.renderOrder = 3;
    this.scene.add(line);
    this.bolts.push({ line, life: 0.28, maxLife: 0.28 });
  }

  triggerDomain(): void {
    if (this.phase !== 'playing' || this.domainCharge < 100 || this.domainTimer > 0) return;
    this.sound.unlock();
    this.domainCharge = 0;
    this.domainKillBudget = DOMAIN_KILL_BURST;
    this.domainTimer = 4.4 + this.mods.purpleAmp * 0.7;
    this.screenShake = 0.85;
    this.hitstopTimer = 0.08;
    this.sound.playDomain();
    this.domainGroup.visible = true;
    this.attackFx.burst('void', this.playerX, 1.4, PLAYER_Z - 4, 11, 0.6);
    this.hollowOrbMesh.position.set(this.playerX, 2.0, PLAYER_Z - 3);
    this.cb.onToast(I18N[this.save.lang].domainToast);
    this.spawnRing(0, 0.25, PLAYER_Z - 2, '#d946ef', 13);
    this.emitHud();
  }

  applyCard(id: CardId): void {
    this.sound.unlock();
    this.mods[id] += 1;
    if (id === 'shadowClone') {
      this.addHero(1);
      this.cdMult *= 0.8;
      this.spawnRing(this.playerX, 0.3, PLAYER_Z, '#38bdf8', 4.5);
    } else if (id === 'rapidFire') {
      this.fireRateMult *= 1.3;
    } else if (id === 'purpleAmp') {
      this.damageMult *= 1.4;
    }
    this.sound.playGate(true);
    this.sound.setBgmDucked(false);
    this.phase = 'playing';
    this.emitHud();
  }

  private addHero(delta: number): void {
    const prev = this.squadCount;
    this.squadCount = Math.max(1, Math.min(MAX_HEROES, this.squadCount + delta));
    if (this.squadCount > prev) {
      this.squadHp = Math.min(this.maxSquadHp, this.squadHp + (this.squadCount - prev) * ALLY_HP);
    } else {
      this.squadHp = Math.min(this.maxSquadHp, this.squadHp + 3);
      this.damageMult *= 1.15;
    }
  }

  private takeSquadDamage(baseDamage: number): void {
    if (this.invulnTimer > 0) return;
    // Keep fractional hits so a 10% increase also matters for one-point attacks.
    const shield = Math.max(0.35, 1 - this.mods.magnetShield * 0.35);
    const amount = Math.max(1, baseDamage * this.levelCfg.combatMult * shield);
    this.invulnTimer = this.stage === 1 ? 0.24 : 0.14;
    this.squadHp = Math.max(0, this.squadHp - amount);
    const alliesLeft = Math.ceil(Math.max(0, this.squadHp - this.leaderHp) / ALLY_HP);
    this.squadCount = this.squadHp > 0 ? Math.min(this.squadCount, 1 + alliesLeft) : 0;
    this.cb.onDamageFlash();
  }

  pause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.sound.setBgmDucked(true);
      this.emitHud();
    }
  }

  resume(): void {
    if (this.phase === 'paused') {
      this.sound.unlock();
      this.sound.setBgmDucked(false);
      this.phase = 'playing';
      this.emitHud();
    }
  }

  quitToMenu(): void {
    this.clearDynamicEntities();
    this.phase = 'menu';
    this.sound.setBgmDucked(false);
    this.sound.playMenuBgm();
    this.domainTimer = 0;
    this.domainGroup.visible = false;
    this.resetGardenLighting();
    this.resetToChampion();
    this.playerX = 0;
    this.targetPlayerX = 0;
    this.updateSquadInstances(0);
    this.emitHud();
  }

  private clearDynamicEntities(): void {
    this.victory.visible = false;
    this.duel.visible = false;
    this.duel.clearAttack();
    this.bossAlive = false;
    this.attackFx.reset();
    for (const g of this.gates) {
      g.panelTex.dispose();
      g.panelMat.dispose();
      this.scene.remove(g.group);
    }
    this.gates = [];
    for (const e of this.enemies) {
      if (e.spriteMat) e.spriteMat.dispose();
      if (e.mesh) this.scene.remove(e.mesh);
    }
    this.enemies = [];
    for (const k of ['blade', 'runner', 'tank', 'bomber'] as const) {
      this.hordeInsts[k].count = 0;
    }
    this.minionShadowInst.count = 0;
    for (const o of this.enemyOrbs) {
      this.scene.remove(o.mesh);
    }
    this.enemyOrbs = [];
    for (const s of this.slashWaves) {
      (s.mesh.material as THREE.Material).dispose();
      this.scene.remove(s.mesh);
    }
    this.slashWaves = [];
    for (const b of this.bolts) {
      b.line.material.dispose();
      b.line.geometry.dispose();
      this.scene.remove(b.line);
    }
    this.bolts = [];
    for (const b of this.barrels) this.scene.remove(b.group);
    this.barrels = [];
    this.shots.mage.count = this.shots.ninja.count = 0;
    this.bullets = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    for (const r of this.rings) {
      (r.mesh.material as THREE.Material).dispose();
      this.scene.remove(r.mesh);
    }
    this.rings = [];
    for (const d of this.dyingEnemies) {
      d.mesh.geometry.dispose();
      d.mat.dispose();
      this.scene.remove(d.mesh);
    }
    this.dyingEnemies = [];
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.clearDynamicEntities();
    this.duel.dispose();
    this.victory.dispose();
    this.enemyWeapon.dispose();
    for (const tile of this.monsterTiles) tile.dispose();
    for (const tex of this.bossTexCache.values()) tex.dispose();
    this.attackFx.dispose();
    for (const mat of this.orbMaterials) {
      mat.map?.dispose();
      mat.dispose();
    }
    this.enemyOrbGeo.dispose();
    for (const batch of Object.values(this.shots)) {
      batch.geometry.dispose();
      batch.dispose();
    }
    for (const mat of Object.values(this.heroBulletMats)) {
      mat.map?.dispose();
      mat.dispose();
    }
    (this.hollowOrbMesh.material as THREE.Material).dispose();
    this.orbitBlades.geometry.dispose();
    this.orbitBlades.material.dispose();
    this.orbitBlades.dispose();
    this.renderer.dispose();
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.updateCameraProjection(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase === 'celebrating' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      if (!e.repeat && this.victory.time > 1.4) this.finishRun(true);
      return;
    }
    this.keys.add(e.code);
    if (this.phase === 'playing') {
      if (e.code === 'Digit1' || e.code === 'KeyQ') this.useSkill('dash');
      if (e.code === 'Digit2' || e.code === 'KeyW') this.useSkill('slash');
      if (e.code === 'Digit3' || e.code === 'KeyE') this.useSkill('blackflash');
      if (e.code === 'Space') {
        e.preventDefault();
        this.triggerDomain();
      }
      if (e.code === 'Escape' || e.code === 'KeyP') this.pause();
    } else if (this.phase === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
      this.resume();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase === 'celebrating' && this.victory.time > 1.4) this.finishRun(true);
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    this.dragging = true;
    this.dragStartX = e.clientX;
    this.dragStartPlayerX = this.targetPlayerX;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging || this.phase !== 'playing') return;
    const dx = e.clientX - this.dragStartX;
    const effectiveWidth = Math.min(window.innerWidth, 460);
    const sens = (ROAD_HALF_WIDTH * 2.35) / Math.max(240, effectiveWidth);
    this.targetPlayerX = THREE.MathUtils.clamp(
      this.dragStartPlayerX + dx * sens,
      -ROAD_HALF_WIDTH + 0.9,
      ROAD_HALF_WIDTH - 0.9
    );
  };

  private onPointerUp = (): void => {
    this.dragging = false;
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(rawDt, 0.05);
    this.animTime += dt;
    this.hordeAnimUniform.value = this.animTime;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.phase === 'playing') {
      this.stepSimulation(dt);
    } else if (this.phase === 'celebrating') {
      this.updateVictory(dt);
    } else {
      this.animateGarden(dt * 0.32);
      this.updateSquadInstances(this.animTime);
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private stepSimulation(dt: number): void {
    const lang: Lang = this.save.lang;
    this.elapsed += dt;
    this.attackFx.tick(dt);
    if (this.castPulse > 0) this.castPulse = Math.max(0, this.castPulse - dt * 6);
    if (this.dashLunge > 0) this.dashLunge = Math.max(0, this.dashLunge - dt * 5);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.bladeHitTime > 0) this.bladeHitTime = Math.max(0, this.bladeHitTime - dt);
    this.orbitAngle = (this.orbitAngle + dt * (4.4 + this.bladeHitTime * 8)) % (2 * Math.PI);

    // Tick active skill cooldowns
    for (const k of ['dash', 'slash', 'blackflash'] as SkillId[]) {
      if (this.skillCooldowns[k] > 0) {
        this.skillCooldowns[k] = Math.max(0, this.skillCooldowns[k] - dt);
      }
    }

    let moveDir = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) moveDir -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) moveDir += 1;
    if (moveDir !== 0) {
      this.targetPlayerX = THREE.MathUtils.clamp(
        this.targetPlayerX + moveDir * 12 * dt,
        -ROAD_HALF_WIDTH + 0.9,
        ROAD_HALF_WIDTH - 0.9
      );
    }
    this.prevPlayerX = this.playerX;
    this.playerX = THREE.MathUtils.lerp(this.playerX, this.targetPlayerX, Math.min(1, dt * 16));
    const instantVx = (this.playerX - this.prevPlayerX) / Math.max(0.001, dt);
    this.strafeVel = THREE.MathUtils.lerp(this.strafeVel, instantVx, Math.min(1, dt * 12));

    const speedMult = (this.bossAlive ? 0.15 : this.domainTimer > 0 ? 1.15 : 1) * this.levelCfg.speedMult;
    this.animateGarden(dt * speedMult);

    const progress = Math.min(1, this.elapsed / STAGE_DURATION);
    // 2 roguelite card checkpoints per level (at 33% and 68%) for deeper mid-run builds!
    if (this.checkpointCount === 0 && progress >= 0.33) {
      this.checkpointCount = 1;
      this.openCardSelection();
      return;
    }
    if (this.checkpointCount === 1 && progress >= 0.68) {
      this.checkpointCount = 2;
      this.openCardSelection();
      return;
    }

    if (this.domainTimer > 0) {
      this.domainGroup.visible = true;
      this.domainRingMesh.rotation.z += dt * 1.8;
      this.domainDomeMesh.rotation.y += dt * 0.45;
      this.domainBeamMesh.position.x = this.playerX;
      this.hollowOrbMesh.position.x = this.playerX;
      this.hollowOrbMesh.position.z -= dt * 13;
      if (this.hollowOrbMesh.position.z < -48) this.hollowOrbMesh.position.z = PLAYER_Z - 3;
      this.hollowOrbMesh.rotation.z -= dt * 3.8;
      this.hollowOrbMesh.scale.setScalar(5.4 + Math.sin(this.animTime * 13) * 0.36);

      this.fog.color.set('#3b1764');
      this.ambientLight.color.set('#e9d5ff');
      this.ambientLight.intensity = 1.25;

      this.forEachDamageTarget((en, i) => {
        if (Math.abs(en.x - this.playerX) < 3.8 || en.isBoss) {
          this.damageEnemy(en, i, (85 + this.stage * 18) * dt * (1 + this.mods.purpleAmp * 0.35), '#f0abfc');
        }
      });

      // Keep the last damage tick inside Domain so those kills cannot recharge it.
      this.domainTimer -= dt;
      if (this.domainTimer <= 0) {
        this.domainTimer = 0;
        this.domainGroup.visible = false;
        this.resetGardenLighting();
      }
    } else {
      this.domainKillBudget = Math.min(DOMAIN_KILL_BURST, this.domainKillBudget + DOMAIN_KILL_RATE * dt);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    if (!this.bossSpawned) {
      const { waves } = this.levelCfg;
      while (this.nextWave < waves.length && this.elapsed >= waves[this.nextWave].at) {
        const wave = waves[this.nextWave++];
        this.spawnHordeWave(-54, wave.count, wave.eliteSlots);
      }

      this.gateSpawnTimer -= dt;
      if (this.gateSpawnTimer <= 0) {
        this.spawnGatePair(-58, false);
        this.gateSpawnTimer = Math.max(3.6, 5.0 / this.levelCfg.speedMult);
      }

      this.barrelSpawnTimer -= dt;
      if (this.barrelSpawnTimer <= 0) {
        this.spawnBarrel(-52);
        this.barrelSpawnTimer = Math.max(5.5, 8.2 / this.levelCfg.speedMult);
      }

      if (progress >= 1) {
        this.bossSpawned = true;
        this.spawnBoss();
        this.cb.onToast(`${this.levelCfg.bossName[lang]} · ${I18N[lang].bossToast}`);
      }
    }

    // Auto-fire: 1 projectile per heroine in your 1-5 squad, cleanly aligned with each girl!
    const domainFireBoost = this.domainTimer > 0 ? 2.1 : 1;
    const baseRate = (this.weaponTier === 0 ? 5.2 : this.weaponTier === 1 ? 6.0 : 4.4) * this.fireRateMult * domainFireBoost;
    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && this.squadCount > 0) {
      this.fireTimer = 1 / baseRate;
      this.fireVolley(this.squadCount);
    }

    this.updateBullets(dt);
    this.updateSlashWaves(dt);
    this.updateEnemyOrbs(dt);
    this.attackFx.trails.finish();
    this.updateBolts(dt);
    this.updateGates(dt, speedMult);
    this.updateBarrels(dt, speedMult);
    this.updateEnemies(dt);
    this.updateDyingEnemies(dt);
    this.updateParticles(dt);
    this.updateRings(dt);
    this.updateSquadInstances(this.animTime);

    if (this.squadCount <= 0) {
      this.squadCount = 0;
      this.finishRun(false);
      return;
    }

    this.hudEmitTimer -= dt;
    if (this.hudEmitTimer <= 0) {
      this.hudEmitTimer = 0.06;
      this.emitHud();
    }
  }

  private animateGarden(dt: number): void {
    const travel = RUN_SCROLL_SPEED * dt;
    // Rotating the XY planes onto XZ makes increasing V point away from the camera.
    this.roadTex.offset.y += travel * this.roadTex.repeat.y / 136;
    this.terrainTex.offset.y += travel * this.terrainTex.repeat.y / 180;
    this.meadow.position.z = (this.meadow.position.z + travel) % 60;
    this.riverTex.offset.y -= dt * 1.15;

    for (const item of this.toriiGroup) {
      item.group.position.z += RUN_SCROLL_SPEED * dt;
      if (item.group.position.z > 8) item.group.position.z -= 144;
      // Fade the lintel before it can cross the player's sight line.
      const distance = -item.group.position.z;
      item.arch.material.opacity = THREE.MathUtils.smoothstep(distance, 7, 21)
        * (1 - THREE.MathUtils.smoothstep(distance, 40, 67));
      item.group.visible = !this.bossAlive && item.arch.material.opacity > 0;
      if (!item.group.visible) continue;
      item.lanterns.forEach((l, idx) => {
        l.scale.x = l.scale.z = item.arch.material.opacity;
        l.rotation.z = Math.sin(this.animTime * 2.6 + item.phase + idx) * 0.16;
        l.rotation.x = Math.cos(this.animTime * 2.1 + item.phase) * 0.08;
      });
    }

    for (const prop of this.gardenProps) {
      prop.group.position.z += RUN_SCROLL_SPEED * dt;
      if (prop.group.position.z > 24) prop.group.position.z -= 126;
      prop.group.rotation.z = Math.sin(this.animTime * 2.2 + prop.swayPhase) * prop.swayAmp;
      prop.group.rotation.x = Math.cos(this.animTime * 1.7 + prop.swayPhase) * prop.swayAmp * 0.6;
    }

    for (const p of this.petals) {
      p.mesh.position.x += (p.vx + Math.sin(this.animTime * 2.5 + p.phase) * 1.2) * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(1 - THREE.MathUtils.smoothstep(p.mesh.position.z, 8, 17));
      p.mesh.rotation.x += p.spinX * dt;
      p.mesh.rotation.y += p.spinY * dt;
      const rising = p.vy > 0;
      if (
        (!rising && p.mesh.position.y < 0.2) ||
        (rising && p.mesh.position.y > 15) ||
        p.mesh.position.z > 17 ||
        p.mesh.position.x < -14
      ) {
        p.mesh.position.set(
          12 - Math.random() * 22,
          rising ? 0.3 + Math.random() * 2 : 10 + Math.random() * 6,
          -40 + Math.random() * 55
        );
      }
    }
  }

  private getMemberHeroId(slotIdx: number): HeroId {
    const order: HeroId[] =
      this.save.selectedHero === 'mage'
        ? ['mage', 'katana', 'ninja']
        : this.save.selectedHero === 'ninja'
          ? ['ninja', 'katana', 'mage']
          : ['katana', 'mage', 'ninja'];
    return order[slotIdx % order.length];
  }

  private heroIdToInstIdx(id: HeroId): number {
    return id === 'katana' ? 0 : id === 'mage' ? 1 : 2;
  }

  private fireVolley(volley: number): void {
    this.sound.playShot(this.weaponTier);
    this.castPulse = Math.max(this.castPulse, 0.7);
    const tierMult = this.weaponTier === 0 ? 1.0 : this.weaponTier === 1 ? 1.45 : 2.1;

    for (let i = 0; i < volley; i++) {
      const heroId = this.getMemberHeroId(i);
      const heroDef = HERO_DEFS.find((h) => h.id === heroId) ?? HERO_DEFS[0];
      const heroLv = heroId === this.save.selectedHero ? this.runLevel : this.save.heroLevels[heroId];
      const heroDmg = heroDef.baseAtk * (1 + (heroLv - 1) * 0.18) * this.damageMult * tierMult;

      const { ox, oz } = this.getSquadOffset(i, volley);
      const bx = THREE.MathUtils.clamp(this.playerX + ox, -ROAD_HALF_WIDTH + 0.5, ROAD_HALF_WIDTH - 0.5);
      const bz = PLAYER_Z + oz - 1.2;

      if (heroId === 'katana') {
        const meleeRadius = this.meleeRadius;
        let contact: { x: number; z: number } | undefined;
        let hitBossMelee = false;

        // The orbit is visual only. Deal one area hit per volley.
        this.forEachDamageTarget((en, ei) => {
          const dist = Math.hypot(en.x - bx, en.z - (PLAYER_Z + oz));
          if (dist < meleeRadius + en.radius) {
            contact ??= en;
            if (en.isBoss) hitBossMelee = true;
            else en.z -= 0.25;
            this.damageEnemy(en, ei, heroDmg, '#38bdf8');
          }
        });

        // Hit barrels & flip gates in close slash reach
        for (let bi = this.barrels.length - 1; bi >= 0; bi--) {
          const br = this.barrels[bi];
          if (Math.hypot(br.x - bx, br.z - (PLAYER_Z + oz)) < meleeRadius + 1.1) {
            contact ??= br;
            br.hp -= heroDmg * 1.25;
            br.hitFlash = 0.1;
            if (br.hp <= 0) this.explodeBarrel(br, bi);
            else updateLabelSprite(br.hpSprite, `${Math.ceil(br.hp)}`, '#fff', 'rgba(15,23,42,0.82)');
          }
        }
        for (const g of this.gates) {
          if (!g.used && Math.abs(g.z - (PLAYER_Z + oz)) < meleeRadius + 0.6 && Math.abs(g.x - bx) < g.width * 0.6) {
            contact ??= g;
            this.hitGate(g, heroDmg);
          }
        }

        // Launch a forward sword-wave slash when the boss is outside melee orbit
        if (this.bossAlive && !hitBossMelee) {
          const boss = this.enemies.find((e) => e.isBoss && e.hp > 0);
          if (boss) {
            const dx = boss.x - bx;
            const dz = boss.z - bz;
            const len = Math.max(0.001, Math.hypot(dx, dz));
            const speed = 44;
            this.bullets.push({
              style: 'ninja',
              spin: -Math.atan2(dx, -dz),
              trail: new FlightPath(bx, bz),
              x: bx,
              y: 1.15,
              z: bz,
              vx: (dx / len) * speed,
              vz: (dz / len) * speed,
              damage: heroDmg * 0.95,
              radius: 0.92,
              tier: this.weaponTier,
              bouncesLeft: 0,
              pierceLeft: 0,
              splashRadius: 0,
              homing: true,
              life: 1.8,
            });
            contact ??= { x: bx, z: bz - 0.6 };
          }
        }

        if (contact) {
          this.bladeHitTime = 0.42;
          this.attackFx.burst('cut', contact.x, 1.2, contact.z, 3.6, 0.17);
        }
      } else if (heroId === 'mage') {
        // LONG-RANGE HOMING GOLDEN TALISMAN ORB with AoE explosion!
        this.bullets.push({
          style: 'mage',
          spin: 0,
          trail: new FlightPath(bx, bz),
          x: bx,
          y: 1.2,
          z: bz,
          vx: 0,
          vz: -38,
          damage: heroDmg,
          radius: 0.72,
          tier: this.weaponTier,
          bouncesLeft: this.mods.ricochet,
          pierceLeft: 0,
          splashRadius: 2.8 + this.weaponTier * 0.5,
          homing: true,
          life: 1.9,
        });
      } else {
        // KUNOICHI 3-BLADE FAN SPREAD VOLLEY!
        const fanAngles = [-0.24, 0, 0.24];
        for (const ang of fanAngles) {
          this.bullets.push({
            style: 'ninja',
            spin: -ang,
            trail: new FlightPath(bx, bz),
            x: bx,
            y: 1.12,
            z: bz,
            vx: Math.sin(ang) * 46,
            vz: -Math.cos(ang) * 46,
            damage: heroDmg,
            radius: 0.55,
            tier: this.weaponTier,
            bouncesLeft: this.mods.ricochet,
            pierceLeft: 0,
            splashRadius: 0,
            homing: false,
            life: 1.35,
          });
        }
      }
    }
  }

  private updateSlashWaves(dt: number): void {
    for (let i = this.slashWaves.length - 1; i >= 0; i--) {
      const s = this.slashWaves[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.mesh.position.set(s.x, 1.85, s.z);
      const reach = 1 + Math.min(0.3, (1.4 - s.life) * 0.45);
      s.mesh.scale.set(5.5 * reach, 4.2 * reach, 1);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, s.life * 4);
      s.trail.push(s.x, s.z);
      this.attackFx.trails.draw(s.trail, 0.94, 'slash', 0.9, 6);

      this.forEachDamageTarget((en, ei) => {
        if (Math.hypot(en.x - s.x, en.z - s.z) < s.radius + en.radius) {
          this.damageEnemy(en, ei, s.damage * dt * 8, '#fb7185');
        }
      });

      if (s.life <= 0 || s.z < -62) {
        (s.mesh.material as THREE.MeshBasicMaterial).dispose();
        this.scene.remove(s.mesh);
        this.slashWaves.splice(i, 1);
      }
    }
  }

  private spawnEnemyOrb(x: number, z: number, vx: number, vz: number): void {
    const mesh = new THREE.Mesh(this.enemyOrbGeo, this.orbMaterials[0]);
    mesh.position.set(x, 1.2, z);
    this.scene.add(mesh);
    mesh.rotation.x = -0.56;
    mesh.renderOrder = 5;
    const blades = new THREE.Mesh(this.enemyOrbGeo, this.enemyWeapon);
    blades.scale.setScalar(1.24);
    blades.renderOrder = 6;
    mesh.add(blades);
    this.enemyOrbs.push({ trail: new FlightPath(x, z), x, z, vx, vz, life: 4.5, parried: false, mesh });
  }

  private updateEnemyOrbs(dt: number): void {
    for (let i = this.enemyOrbs.length - 1; i >= 0; i--) {
      const orb = this.enemyOrbs[i];
      orb.life -= dt;
      orb.x += orb.vx * dt;
      orb.z += orb.vz * dt;
      orb.mesh.position.set(orb.x, 1.2 + Math.sin(this.animTime * 12 + i) * 0.15, orb.z);
      orb.mesh.rotation.z += dt * 5;
      orb.mesh.scale.setScalar(1 + Math.sin(this.animTime * 18) * 0.12);
      orb.trail.push(orb.x, orb.z);
      this.attackFx.trails.draw(orb.trail, orb.mesh.position.y, orb.parried ? 'parry' : 'enemy', 0.58, 3.6);

      let dead = orb.life <= 0 || orb.z > 20 || orb.z < -62;

      if (!dead && orb.parried) {
        // Parried orb blasts enemies!
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const en = this.enemies[ei];
          if (Math.hypot(en.x - orb.x, en.z - orb.z) < 1.6 + en.radius) {
            this.attackFx.burst('cut', orb.x, 1.1, orb.z, 4.5);
            this.damageEnemy(en, ei, 140 * this.damageMult, '#38bdf8');
            dead = true;
            break;
          }
        }
      } else if (!dead && Math.abs(orb.z - PLAYER_Z) < 1.2 && Math.abs(orb.x - this.playerX) < 2.2) {
        this.screenShake = Math.max(this.screenShake, 0.45);
        this.takeSquadDamage(2);
        this.spawnSparks(orb.x, 1.2, orb.z, '#fb7185', 10);
        dead = true;
      }

      if (dead) {
        this.scene.remove(orb.mesh);
        this.enemyOrbs.splice(i, 1);
      }
    }
  }

  private updateBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.line.material.opacity = Math.max(0, b.life / b.maxLife);
      if (b.life <= 0) {
        b.line.geometry.dispose();
        b.line.material.dispose();
        this.scene.remove(b.line);
        this.bolts.splice(i, 1);
      }
    }
  }

  private updateBullets(dt: number): void {
    this.shots.mage.count = this.shots.ninja.count = 0;
    const density = this.squadCount > 3 ? 0.82 : 1;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const bl = this.bullets[i];
      bl.life -= dt;

      // Miko Mage homing guidance toward nearest enemy
      if (bl.homing && this.enemies.length > 0) {
        let nearest: EnemyEntity | null = null;
        let bestD = 18 * 18;
        for (const en of this.enemies) {
          if (en.z > bl.z) continue;
          const d = (en.x - bl.x) ** 2 + (en.z - bl.z) ** 2;
          if (d < bestD) {
            bestD = d;
            nearest = en;
          }
        }
        if (nearest) {
          const desiredVx = THREE.MathUtils.clamp((nearest.x - bl.x) * 4.5, -14, 14);
          bl.vx = THREE.MathUtils.lerp(bl.vx, desiredVx, Math.min(1, dt * 8));
        }
      }

      bl.x += bl.vx * dt;
      bl.z += bl.vz * dt;
      const magic = bl.style === 'mage';
      bl.trail.push(bl.x, bl.z);
      this.attackFx.trails.draw(bl.trail, bl.y - 0.05, bl.style,
        (magic ? 0.68 : 0.43) * density, (magic ? 5.2 : 3.8) * density);

      let consumed = bl.life <= 0 || bl.z < -68;

      if (!consumed) {
        for (const g of this.gates) {
          if (!g.used && Math.abs(bl.z - g.z) < 0.95 && Math.abs(bl.x - g.x) < g.width * 0.48) {
            this.attackFx.burst(bl.style, bl.x, bl.y, bl.z + 0.3, 1.55, 0.15);
            this.hitGate(g, bl.damage);
            consumed = true;
            break;
          }
        }
      }

      if (!consumed) {
        for (let bi = this.barrels.length - 1; bi >= 0; bi--) {
          const br = this.barrels[bi];
          if (Math.abs(bl.z - br.z) < 1.15 && Math.abs(bl.x - br.x) < 1.2) {
            this.attackFx.burst(bl.style, br.x, 1.15, br.z, 2.35);
            br.hp -= bl.damage;
            br.hitFlash = 0.1;
            this.spawnSparks(br.x, 1.1, br.z, br.kind === 'ice' ? '#38bdf8' : br.kind === 'relic' ? '#fbbf24' : '#d946ef', 2);
            if (br.hp <= 0) {
              this.explodeBarrel(br, bi);
            } else {
              updateLabelSprite(br.hpSprite, `${Math.ceil(br.hp)}`, '#fff', 'rgba(15,23,42,0.82)');
            }
            consumed = true;
            break;
          }
        }
      }

      if (!consumed) {
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const en = this.enemies[ei];
          const dx = bl.x - en.x;
          const dz = bl.z - en.z;
          const rr = bl.radius + en.radius;
          if (dx * dx + dz * dz < rr * rr) {
            this.shotCounter++;
            const sparkCol = magic ? '#fde047' : '#e879f9';
            this.attackFx.burst(bl.style, bl.x, bl.y, bl.z, magic ? bl.splashRadius * 1.68 : 2.75);
            this.damageEnemy(en, ei, bl.damage, sparkCol);

            // Miko Mage AoE splash explosion!
            if (bl.splashRadius > 0) {
              this.forEachDamageTarget((other, j) => {
                if (other !== en && Math.hypot(other.x - bl.x, other.z - bl.z) < bl.splashRadius) {
                  this.damageEnemy(other, j, bl.damage * 0.55, '#fde047');
                }
              });
            }

            if (this.mods.lightning > 0 && this.shotCounter % 6 === 0) {
              let chained = 0;
              this.forEachDamageTarget((other, j) => {
                if (chained < 3 && other !== en && Math.hypot(other.x - bl.x, other.z - bl.z) < 8.5) {
                  this.spawnLightningBolt(
                    new THREE.Vector3(bl.x, 1.0, bl.z),
                    new THREE.Vector3(other.x, 1.0, other.z),
                    '#fde047'
                  );
                  this.damageEnemy(other, j, bl.damage * (0.7 + this.mods.lightning * 0.25), '#fde047');
                  chained++;
                }
              });
            }

            // Katana piercing cleaves straight through multiple enemies!
            if (bl.pierceLeft > 0) {
              bl.pierceLeft--;
              bl.z -= 1.2;
              consumed = false;
            } else if (bl.bouncesLeft > 0) {
              bl.bouncesLeft--;
              const next = this.findNearestEnemy(bl.x, bl.z, en);
              if (next) {
                const ang = Math.atan2(next.x - bl.x, next.z - bl.z);
                bl.vx = Math.sin(ang) * 32;
                bl.vz = Math.cos(ang) * 32;
                consumed = false;
              } else {
                consumed = true;
              }
            } else {
              consumed = true;
            }
            break;
          }
        }
      }

      if (consumed) {
        this.bullets.splice(i, 1);
        continue;
      }

      const batch = this.shots[bl.style];
      if (batch.count >= batch.instanceMatrix.count) continue;
      this.dummy.position.set(bl.x, bl.y, bl.z);
      bl.spin = magic ? -Math.atan2(bl.vx, -bl.vz) : bl.spin + dt * 12;
      this.dummy.rotation.set(-0.62, 0, bl.spin);
      if (magic) this.dummy.scale.set(1.14, 1.64, 1).multiplyScalar(density * (1 + Math.sin(bl.life * 18) * 0.09));
      else this.dummy.scale.setScalar(1.14 * density);
      this.dummy.updateMatrix();
      batch.setMatrixAt(batch.count++, this.dummy.matrix);
    }
    this.shots.mage.instanceMatrix.needsUpdate = true;
    this.shots.ninja.instanceMatrix.needsUpdate = true;
  }

  private findNearestEnemy(x: number, z: number, exclude: EnemyEntity): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = 12 * 12;
    for (const en of this.enemies) {
      if (en === exclude) continue;
      const d = (en.x - x) ** 2 + (en.z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = en;
      }
    }
    return best;
  }

  private spawnGatePair(z: number, opening: boolean): void {
    const pairId = this.nextId++;
    const lang = this.save.lang;
    const roadHalf = ROAD_HALF_WIDTH - 0.3;
    const gateW = roadHalf - 0.25;
    const progress = Math.min(1, this.elapsed / STAGE_DURATION);

    const specs: Array<{ kind: GateKind; value: number }> = opening
      ? [
          { kind: 'hero', value: 1 },
          { kind: 'dmg', value: 25 },
        ]
      : this.rollGatePair();

    specs.forEach((spec, idx) => {
      const x = idx === 0 ? -roadHalf * 0.52 : roadHalf * 0.52;
      const group = new THREE.Group();
      const { label, sub, positive, special } = this.formatGate(spec.kind, spec.value, lang);
      const tex = createGateTexture(label, sub, positive, special);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1 });
      const panel = new THREE.Mesh(this.gateGeometry, mat);
      panel.position.y = 1.6;
      group.add(panel);
      group.position.set(x, 0, z);
      this.scene.add(group);

      this.gates.push({
        id: this.nextId++,
        x,
        z,
        width: gateW,
        kind: spec.kind,
        value: spec.value,
        maxValueHint: spec.kind === 'dmg' || spec.kind === 'rate' ? 50 : 40,
        hitAccum: 0,
        stepCost: Math.round(28 + progress * 24 + (this.stage - 1) * 10),
        group,
        panelTex: tex,
        panelMat: mat,
        used: false,
        hitFlash: 0,
        pairId,
      });
    });
  }

  private rollGatePair(): Array<{ kind: GateKind; value: number }> {
    const r = Math.random();
    if (this.squadCount < MAX_HEROES && r < 0.75) {
      const buffPool: Array<{ kind: GateKind; value: number }> = [
        { kind: 'rate', value: 25 },
        { kind: 'dmg', value: 30 },
        { kind: 'cd', value: 20 },
        { kind: 'weapon', value: 1 },
      ];
      const buff = buffPool[Math.floor(Math.random() * buffPool.length)];
      return Math.random() < 0.5
        ? [{ kind: 'hero', value: 1 }, buff]
        : [buff, { kind: 'hero', value: 1 }];
    }
    if (r < 0.58) {
      return [
        { kind: 'dmg', value: -15 },
        { kind: 'cd', value: 20 },
      ];
    }
    if (r < 0.78) {
      return [
        { kind: 'rate', value: -15 },
        { kind: 'domain', value: 12 },
      ];
    }
    return [
      { kind: 'weapon', value: 1 },
      { kind: 'dmg', value: 30 },
    ];
  }

  private formatGate(kind: GateKind, value: number, lang: Lang): {
    label: string;
    sub: string;
    positive: boolean;
    special: 'none' | 'rate' | 'dmg' | 'weapon';
  } {
    const t = I18N[lang];
    if (kind === 'hero') return { label: `+${value}`, sub: t.heroPrefix, positive: true, special: 'none' };
    if (kind === 'rate') return { label: `${value >= 0 ? '+' : ''}${value}%`, sub: t.ratePrefix, positive: value >= 0, special: 'rate' };
    if (kind === 'dmg') return { label: `${value >= 0 ? '+' : ''}${value}%`, sub: t.dmgPrefix, positive: value >= 0, special: 'dmg' };
    if (kind === 'cd') return { label: `-${value}%`, sub: t.cdPrefix, positive: true, special: 'rate' };
    if (kind === 'domain') return { label: `+${value}%`, sub: t.domainPrefix, positive: true, special: 'rate' };
    return { label: '⬆', sub: lang === 'zh' ? '术式进化' : 'SKILL UP', positive: true, special: 'weapon' };
  }

  private hitGate(g: GateEntity, dmg: number): void {
    if ((g.kind !== 'dmg' && g.kind !== 'rate') || g.value >= g.maxValueHint) return;
    g.hitAccum += dmg;
    g.hitFlash = 0.08;
    if (g.hitAccum < g.stepCost) return;

    const steps = Math.floor(g.hitAccum / g.stepCost);
    g.hitAccum -= steps * g.stepCost;
    const prevPositive = g.value >= 0;
    g.value = Math.min(g.maxValueHint, g.value + steps * 5);
    const nowPositive = g.value >= 0;
    const info = this.formatGate(g.kind, g.value, this.save.lang);
    updateGateTexture(g.panelTex, info.label, info.sub, info.positive, info.special);
    if (!prevPositive && nowPositive) {
      this.sound.playGate(true);
      this.spawnSparks(g.x, 1.5, g.z, '#38bdf8', 8);
    }
  }

  private updateGates(dt: number, speedMult: number): void {
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i];
      g.z += RUN_SCROLL_SPEED * speedMult * dt;
      g.group.position.z = g.z;
      if (g.hitFlash > 0) {
        g.hitFlash -= dt;
        const s = 1 + g.hitFlash * 0.9;
        g.group.scale.set(s, s, 1);
      } else {
        g.group.scale.set(1, 1, 1);
      }

      if (!g.used && g.z >= PLAYER_Z - 0.7 && g.z <= PLAYER_Z + 1.0) {
        if (Math.abs(this.playerX - g.x) <= g.width * 0.56) {
          this.applyGate(g);
          for (const other of this.gates) {
            if (other.pairId === g.pairId) other.used = true;
          }
        }
      }

      if (g.used || g.z > 24) {
        g.panelTex.dispose();
        g.panelMat.dispose();
        this.scene.remove(g.group);
        this.gates.splice(i, 1);
      }
    }
  }

  private applyGate(g: GateEntity): void {
    const lang = this.save.lang;
    let positive = g.value >= 0;
    if (g.kind === 'hero') {
      this.addHero(g.value);
    } else if (g.kind === 'rate') {
      this.fireRateMult = Math.max(0.55, this.fireRateMult * (1 + g.value / 100));
    } else if (g.kind === 'dmg') {
      this.damageMult = Math.max(0.6, this.damageMult * (1 + g.value / 100));
    } else if (g.kind === 'cd') {
      this.cdMult = Math.max(0.45, this.cdMult * (1 - g.value / 100));
    } else if (g.kind === 'domain') {
      this.domainCharge = Math.min(100, this.domainCharge + g.value);
    } else if (g.kind === 'weapon') {
      positive = true;
      this.upgradeWeapon();
    }
    this.sound.playGate(positive);
    this.spawnRing(this.playerX, 0.28, PLAYER_Z, positive ? '#38bdf8' : '#fb7185', 3.8);
    if (g.kind === 'weapon') this.cb.onToast(I18N[lang].weaponToast);
  }

  private upgradeWeapon(): void {
    if (this.weaponTier < 2) {
      this.weaponTier = (this.weaponTier + 1) as WeaponTier;
    } else {
      this.damageMult *= 1.2;
    }
    this.emitHud();
  }

  private spawnBarrel(z: number): void {
    const kinds: BarrelKind[] = ['ice', 'void', 'relic'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const x = (Math.random() - 0.5) * (ROAD_HALF_WIDTH * 1.35);
    const group = new THREE.Group();

    const tint = kind === 'ice' ? '#bae6fd' : kind === 'relic' ? '#ffffff' : '#f0abfc';
    const auraCol = kind === 'ice' ? '#38bdf8' : kind === 'relic' ? '#fbbf24' : '#d946ef';

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.relicTex,
        color: tint,
        transparent: true,
        alphaTest: 0.2,
      })
    );
    sprite.scale.set(2.2, 2.0, 1);
    sprite.position.y = 1.1;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.18, 24),
      new THREE.MeshBasicMaterial({
        color: auraCol,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;

    const hp = Math.round((kind === 'relic' ? 110 : 80) * (1 + (this.stage - 1) * 0.35));
    const hpSprite = createLabelSprite(`${hp}`, '#fff', 'rgba(15,23,42,0.82)');
    hpSprite.scale.set(1.85, 0.7, 1);
    hpSprite.position.set(0, 2.45, 0);

    group.add(sprite, ring, hpSprite);
    group.position.set(x, 0, z);
    this.scene.add(group);

    this.barrels.push({ x, z, hp, maxHp: hp, kind, group, hpSprite, hitFlash: 0 });
  }

  private updateBarrels(dt: number, speedMult: number): void {
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const br = this.barrels[i];
      br.z += RUN_SCROLL_SPEED * speedMult * 0.9 * dt;
      br.group.position.z = br.z;
      const bounce = Math.sin(this.animTime * 4.5 + i);
      br.group.children[0].position.y = 1.1 + bounce * 0.14;
      br.group.children[1].rotation.z += dt * 1.5;
      if (br.hitFlash > 0) {
        br.hitFlash -= dt;
        br.group.scale.set(1 + br.hitFlash * 1.8, 1 - br.hitFlash * 1.0, 1);
      } else {
        br.group.scale.set(1 + bounce * 0.04, 1 - bounce * 0.04, 1);
      }
      if (br.z > 22) {
        this.scene.remove(br.group);
        this.barrels.splice(i, 1);
      }
    }
  }

  private explodeBarrel(br: BarrelEntity, idx: number): void {
    this.sound.playExplosion(br.kind);
    this.screenShake = Math.max(this.screenShake, 0.45);
    const col = br.kind === 'ice' ? '#38bdf8' : br.kind === 'relic' ? '#fbbf24' : '#d946ef';
    this.spawnRing(br.x, 0.25, br.z, col, br.kind === 'void' ? 8.5 : 7.0);
    this.spawnSparks(br.x, 1.0, br.z, col, 16);

    if (br.kind === 'ice') {
      this.cb.onToast(I18N[this.save.lang].iceToast);
      for (const en of this.enemies) {
        if (Math.hypot(en.x - br.x, en.z - br.z) < 15) {
          en.freezeTimer = 4.2;
        }
      }
    } else if (br.kind === 'void') {
      this.cb.onToast(I18N[this.save.lang].voidToast);
      this.forEachDamageTarget((en, ei) => {
        if (Math.hypot(en.x - br.x, en.z - br.z) < 11) {
          this.damageEnemy(en, ei, 125 + this.stage * 35, '#e879f9');
        }
      });
    } else {
      this.upgradeWeapon();
      this.cb.onToast(I18N[this.save.lang].weaponToast);
    }

    this.scene.remove(br.group);
    this.barrels.splice(idx, 1);
  }

  private spawnHordeWave(zBase: number, count: number, eliteSlots: number): void {
    const progress = Math.min(1, this.elapsed / STAGE_DURATION);
    const { combatMult } = this.levelCfg;
    const baseHp = 11 + progress * 12;
    const cols = Math.min(11, Math.max(5, Math.ceil(Math.sqrt(count * 2.0))));
    const laneCenter = (Math.random() - 0.5) * 1.4;

    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = THREE.MathUtils.clamp(
        laneCenter + (col - (cols - 1) / 2) * 0.88 + (Math.random() - 0.5) * 0.32,
        -ROAD_HALF_WIDTH + 0.65,
        ROAD_HALF_WIDTH - 0.65
      );
      const z = zBase - row * 1.05 - Math.random() * 0.35;

      if (i < eliteSlots && Math.random() < 0.65) {
        this.spawnSpecialEnemy(x, z, true, false);
        continue;
      }

      // Mix 4 distinct horde roles: Blade (core), Fast Zigzag Runner, Heavy Shield Tank, Chain Bomber!
      const roll = Math.random();
      let kind: 'blade' | 'runner' | 'tank' | 'bomber' = 'blade';
      if (row === 0 && roll < 0.24) {
        kind = 'tank'; // Shield tanks march in front!
      } else if (roll < 0.44) {
        kind = 'runner'; // Fast zigzag fox-ninjas!
      } else if (roll < 0.58 && (progress > 0.12 || this.stage >= 2)) {
        kind = 'bomber'; // Explosive lantern alchemists!
      }

      const hpFactor = kind === 'runner' ? 0.55 : kind === 'tank' ? 2.2 : kind === 'bomber' ? 1.05 : 1.0;
      const spdFactor = kind === 'runner' ? 1.4 : kind === 'tank' ? 0.72 : kind === 'bomber' ? 1.12 : 1.0;
      const maxHp = Math.max(6, Math.round(baseHp * hpFactor)) * combatMult;

      this.enemies.push({
        kind,
        x,
        z,
        speed: (10.4 + Math.random() * 1.8 + progress * 2.0) * combatMult * spdFactor,
        hp: maxHp,
        maxHp,
        radius: kind === 'tank' ? 0.92 : kind === 'runner' ? 0.58 : 0.68,
        isElite: false,
        isBoss: false,
        freezeTimer: 0,
        hitFlash: 0,
        attackTimer: 99,
        bobOffset: Math.random() * Math.PI * 2,
        baseW: kind === 'tank' ? 2.7 : kind === 'blade' ? 2 : 1.85,
        baseH: kind === 'tank' ? 2.65 : kind === 'blade' ? 1.9 : 1.85,
      });
    }
  }

  private getBossTexture(url: string): THREE.Texture {
    let tex = this.bossTexCache.get(url);
    if (!tex) {
      tex = this.loadArtTexture(url);
      this.bossTexCache.set(url, tex);
    }
    return tex;
  }

  private getBossSheetTexture(url: string): THREE.Texture {
    let tex = this.bossTexCache.get(url);
    if (!tex) {
      tex = this.loadSpriteSheetTexture(url, 2, 2);
      tex.offset.set(0, 0.5);
      this.bossTexCache.set(url, tex);
    }
    return tex;
  }

  private spawnBoss(): void {
    // Clear the runner lane before the duel. No stray hits during the entrance.
    this.clearDynamicEntities();
    this.bossAlive = true;
    this.duel.start(this.levelCfg);
    this.spawnSpecialEnemy(0, -27, true, true);
  }

  private spawnSpecialEnemy(x: number, z: number, isElite: boolean, isBoss: boolean): void {
    const group = new THREE.Group();
    const baseTint = isBoss ? 0xffffff : 0xffe4e6;

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    shadow.scale.setScalar(isBoss ? 4.4 : 1.75);
    group.add(shadow);

    const baseW = isBoss ? 8.8 : 2.9;
    const baseH = isBoss ? 8.8 : 2.9;
    let sprite: THREE.Object3D;
    let spriteMat: THREE.SpriteMaterial | THREE.MeshBasicMaterial;
    let bossUniforms: EnemyEntity['bossUniforms'];
    let bossSheetTex: THREE.Texture | undefined;

    if (isBoss) {
      bossUniforms = {
        uTime: { value: 0 },
        uWindup: { value: 0 },
        uHit: { value: 0 },
      };
      if (this.levelCfg.bossSheet) {
        bossSheetTex = this.getBossSheetTexture(this.levelCfg.bossSheet);
        bossSheetTex.offset.set(0, 0.5);
      }
      const geo = new THREE.PlaneGeometry(baseW, baseH, 8, 10);
      const mat = new THREE.MeshBasicMaterial({
        map: bossSheetTex ?? this.getBossTexture(this.levelCfg.bossSprite),
        color: baseTint,
        toneMapped: false,
        transparent: true,
        alphaTest: 0.2,
        side: THREE.DoubleSide,
      });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = bossUniforms!.uTime;
        shader.uniforms.uWindup = bossUniforms!.uWindup;
        shader.uniforms.uHit = bossUniforms!.uHit;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float uTime;\nuniform float uWindup;\nuniform float uHit;'
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float uvh = clamp(uv.y, 0.0, 1.0);
            float uvc = (uv.x - 0.5) * 2.0;
            float edge = smoothstep(0.18, 0.95, abs(uvc));
            // Heavy chest breathing and menacing shoulder sway
            float breathWave = sin(uTime * 2.9) * (1.0 + uWindup * 0.85);
            float torso = smoothstep(0.15, 0.72, uvh) * (1.0 - smoothstep(0.82, 1.0, uvh));
            transformed.x *= 1.0 + breathWave * 0.042 * torso;
            transformed.y += breathWave * 0.16 * smoothstep(0.2, 0.9, uvh);
            // Flame / mane / cloak billowing outward from center
            float flutter = sin(uTime * 6.2 + uvh * 4.5 + uvc * 2.2) * edge * smoothstep(0.22, 1.0, uvh);
            transformed.x += flutter * (0.24 + uWindup * 0.22);
            transformed.y += cos(uTime * 5.0 + uvc * 3.0) * edge * 0.11 * uvh;
            // Grounded feet anchor with top lunge lean
            transformed.z += sin(uTime * 2.4) * 0.14 * uvh + uWindup * 0.65 * uvh - uHit * 0.35 * uvh;
            // Subtle stomp bob across lower limbs
            transformed.x += sin(uTime * 2.9) * 0.11 * (1.0 - smoothstep(0.0, 0.35, uvh));`
          );
      };
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = baseH * 0.46;
      mesh.rotation.x = -0.14;
      group.add(mesh);
      sprite = mesh;
      spriteMat = mat;
    } else {
      const mat = new THREE.SpriteMaterial({
        map: this.eliteTex,
        color: baseTint,
        toneMapped: false,
        transparent: true,
        alphaTest: 0.2,
      });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(baseW, baseH, 1);
      spr.position.y = baseH * 0.48;
      group.add(spr);
      sprite = spr;
      spriteMat = mat;
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(isBoss ? 2.15 : 0.95, isBoss ? 2.75 : 1.18, 28),
      new THREE.MeshBasicMaterial({
        color: isBoss ? '#fb7185' : '#f59e0b',
        transparent: true,
        opacity: isBoss ? 0.72 : 0.85,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    const { combatMult, bossHp } = this.levelCfg;
    const maxHp = isBoss ? bossHp : 145 * combatMult;

    group.position.set(x, 0, z);
    this.scene.add(group);

    this.enemies.push({
      kind: isBoss ? 'boss' : 'witch',
      x,
      z,
      speed: (isBoss ? 4.4 : 11.0) * combatMult,
      hp: maxHp,
      maxHp,
      radius: isBoss ? 2.1 : 0.95,
      isElite,
      isBoss,
      freezeTimer: 0,
      hitFlash: 0,
      attackTimer: isBoss ? 1.7 : 2.1 / combatMult,
      bobOffset: Math.random() * Math.PI * 2,
      baseW,
      baseH,
      mesh: group,
      sprite,
      spriteMat,
      bossRing: isBoss ? ring : undefined,
      bossShadow: isBoss ? shadow : undefined,
      bossSheetTex,
      bossFrame: 0,
      bossPoseTimer: 0,
      bossUniforms,
    });
  }

  private updateBoss(en: EnemyEntity, index: number, dt: number): void {
    const duel = this.duel;
    const previousPhase = duel.phase;
    const wasAiming = duel.lanes.length > 0;
    const result = duel.tick(dt, this.playerX, en);
    if (previousPhase !== duel.phase) {
      this.attackFx.burst('flash', en.x, 4, en.z, 12, .55);
      this.screenShake = .48;
      this.squadHp = Math.min(this.maxSquadHp, this.squadHp + 1);
      this.sound.playExplosion('void');
    }
    if (!wasAiming && duel.lanes.length) this.sound.playShot(2);
    if (result === 'hit') {
      this.takeSquadDamage(this.squadCount === 1 ? 1 : 2);
      this.attackFx.burst('flash', this.playerX, 1, PLAYER_Z, 4.7);
      this.screenShake = .5;
      this.sound.playGate(false);
    } else if (result) {
      this.sound.playGate(true);
      this.attackFx.burst('cut', this.playerX, 1, PLAYER_Z, 3.6);
      if (result === 'parry' && this.domainTimer <= 0) {
        this.domainCharge = Math.min(100, this.domainCharge + 1.5);
      }
    }
    if (duel.counterLanded) {
      this.attackFx.burst('mage', en.x, 3.6, en.z, 7, .33);
      this.bladeHitTime = .42;
      // The return strike spends unused armor damage for close-range parties.
      const damage = duel.counterDamage();
      this.damageEnemy(en, index, damage, '#ffdc6d', true);
      if (!this.bossAlive) return;
    }
    const recoil = Math.max(0, en.hitFlash / .09);
    const breath = Math.sin(duel.elapsed * 3.1);
    const stride = Math.sin(duel.elapsed * 2.1);
    const lift = Math.sin(duel.windup * Math.PI);
    const isCharging = duel.kind === 'charge' && duel.flight > 0;

    // 4-state boss sprite sheet: 0=Idle, 1=Windup, 2=Attack, 3=Enraged/Roar
    if (en.bossSheetTex) {
      const cue = duel.cue;
      let frame = 0;
      if (cue === 'phase' || (duel.elapsed > 0.9 && duel.elapsed < 1.85)) {
        frame = 3;
      } else if (duel.flight > 0.02) {
        frame = 2;
      } else if (duel.lanes.length > 0) {
        frame = 1;
      } else if (cue === 'hit' || cue === 'dodge' || cue === 'parry') {
        frame = recoil > 0.35 ? 3 : 2;
      } else if (duel.phase >= 2 && Math.sin(duel.elapsed * 1.35) > 0.42) {
        frame = 3;
      }
      if (frame !== en.bossFrame) {
        en.bossFrame = frame;
        en.bossPoseTimer = 0.16;
        const col = frame % 2;
        const row = Math.floor(frame / 2);
        en.bossSheetTex.offset.set(col * 0.5, (1 - row) * 0.5);
      }
    }
    en.bossPoseTimer = Math.max(0, (en.bossPoseTimer ?? 0) - dt);
    const posePop = en.bossPoseTimer > 0 ? Math.sin((en.bossPoseTimer / 0.16) * Math.PI) * 0.1 : 0;

    en.mesh!.position.set(en.x, 0, en.z);
    en.sprite!.position.y = en.baseH * .46 + .22 * Math.abs(stride) + lift * .55 - recoil * .14;
    if (en.bossUniforms) {
      en.bossUniforms.uTime.value = duel.elapsed;
      en.bossUniforms.uWindup.value = Math.max(lift, duel.flight);
      en.bossUniforms.uHit.value = recoil;
      const sx = 1 + lift * .08 + .028 * breath + recoil * .06 + posePop;
      const sy = 1 + lift * .05 - .022 * breath - recoil * .05 + posePop * 0.65;
      en.sprite!.scale.set(sx, sy, 1);
      en.sprite!.rotation.set(
        -0.14 + (isCharging ? 0.24 : lift * 0.14) - recoil * 0.1,
        stride * 0.08,
        Math.sin(duel.elapsed * 2.4) * 0.045 - 0.09 * duel.flight
      );
    } else {
      en.sprite!.scale.setScalar(en.baseW * (1 + lift * .07 + .015 * breath - recoil * .014));
      if (en.spriteMat instanceof THREE.SpriteMaterial) {
        en.spriteMat.rotation = .026 * Math.sin(duel.elapsed * 2.8) - .06 * duel.flight;
      }
    }
    if (en.bossShadow) {
      const sh = 4.2 + lift * 0.55 - Math.abs(stride) * 0.28;
      en.bossShadow.scale.set(sh, sh, 1);
    }
    if (en.bossRing) {
      const pulse = 1 + Math.sin(duel.elapsed * 5.2) * 0.07 + lift * 0.16;
      en.bossRing.scale.setScalar(pulse);
      en.bossRing.rotation.z = duel.elapsed * (0.9 + duel.phase * 0.35);
      const rm = en.bossRing.material as THREE.MeshBasicMaterial;
      rm.opacity = 0.55 + Math.sin(duel.elapsed * 5.2) * 0.18 + lift * 0.22;
      rm.color.setHex(lift > 0.25 ? 0xff4d2e : 0xfb7185);
    }
    en.spriteMat!.color.setRGB(1 + recoil * .45, 1 - lift * .24 - recoil * .1, 1 - lift * .32 - recoil * .1);
  }

  private updateEnemies(dt: number): void {
    const { combatMult } = this.levelCfg;
    const hordeCounts: Record<'blade' | 'runner' | 'tank' | 'bomber', number> = {
      blade: 0,
      runner: 0,
      tank: 0,
      bomber: 0,
    };
    let shadowIdx = 0;
    this.strikeDelay -= dt;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      const slow = en.freezeTimer > 0 ? 0.25 : 1.0;
      if (en.freezeTimer > 0) en.freezeTimer -= dt;
      if (en.hitFlash > 0) en.hitFlash -= dt;

      if (en.isBoss) {
        this.updateBoss(en, i, dt);
        continue;
      }
      const distZ = PLAYER_Z - en.z;
      const isLunging = en.kind !== 'tank' && distZ > 0 && distZ < 10.5;
      const lungeMult = isLunging ? 1.24 : 1.0;

      // Unique movement per role: Runners weave fast in zigzags!
      const prevEnX = en.x;
      if (en.kind === 'runner') {
        en.x = THREE.MathUtils.clamp(
          en.x + Math.sin(this.animTime * 6.5 * combatMult + en.bobOffset) * 5.2 * combatMult * dt * slow,
          -ROAD_HALF_WIDTH + 0.65,
          ROAD_HALF_WIDTH - 0.65
        );
      } else {
        const pull = isLunging ? 2.6 : 1.1;
        const dx = this.playerX - en.x;
        en.x += THREE.MathUtils.clamp(dx, -pull, pull) * combatMult * dt * slow;
      }
      const enMoveX = (en.x - prevEnX) / Math.max(0.001, dt);
      en.z += en.speed * lungeMult * dt * slow * (this.domainTimer > 0 ? 0.42 : 1);

      if (en.isElite && en.z > -38 && en.z < PLAYER_Z - 5 && en.freezeTimer <= 0) {
        en.attackTimer -= dt;
        if (en.attackTimer <= 0) {
          en.attackTimer = 2.6 / combatMult;
          const tx = this.playerX - en.x;
          const tz = PLAYER_Z - en.z;
          const speed = 18.8 * combatMult / Math.max(1, Math.hypot(tx, tz));
          this.attackFx.burst('void', en.x, 1.35, en.z, 2.5, .28);
          this.spawnEnemyOrb(en.x, en.z + 1, tx * speed, tz * speed);
        }
      }

      // Show the swing just before contact. Keep the front row readable in crowds.
      if (distZ > 1.1 && distZ < 3.7 && Math.abs(en.x - this.playerX) < 2.3 && this.strikeDelay <= 0 && en.freezeTimer <= 0) {
        const effect = en.kind === 'runner' ? 'cut' : en.kind === 'blade' ? 'slash' : en.kind === 'witch' ? 'void' : en.kind === 'tank' ? 'mage' : 'flash';
        this.attackFx.burst(effect, en.x, 1, en.z + .8, en.kind === 'tank' ? 3.7 : 2.6, .21);
        this.strikeDelay = .14;
      }

      // Collision with squad
      if (en.z >= PLAYER_Z - 1.1 && en.z <= PLAYER_Z + 1.5 && Math.abs(en.x - this.playerX) < 2.3) {
        const baseDamage = en.kind === 'bomber' || en.kind === 'tank' || en.isElite ? 2 : 1;
        this.screenShake = Math.max(this.screenShake, en.kind === 'bomber' ? 0.55 : 0.28);
        this.takeSquadDamage(baseDamage);
        if (en.kind === 'bomber') {
          this.spawnRing(en.x, 0.35, en.z, '#f97316', 5.5);
          this.sound.playExplosion('void');
        }
        this.spawnSparks(en.x, 1.0, en.z, '#fb7185', 6);
        if (en.spriteMat) en.spriteMat.dispose();
        if (en.mesh) this.scene.remove(en.mesh);
        this.enemies.splice(i, 1);
        continue;
      }

      if (en.z > 20) {
        if (en.spriteMat) en.spriteMat.dispose();
        if (en.mesh) this.scene.remove(en.mesh);
        this.enemies.splice(i, 1);
        continue;
      }

      const hopPhase = this.animTime * (en.kind === 'runner' ? 11.5 : isLunging ? 10.0 : 8.0) * slow + en.bobOffset;
      const hop = Math.abs(Math.sin(hopPhase));
      const squash = Math.cos(hopPhase) * 0.045;

      if (en.mesh && en.sprite && en.spriteMat) {
        en.mesh.position.set(en.x, 0, en.z);
        const windup = en.attackTimer < 0.45 && en.freezeTimer <= 0 ? (0.45 - en.attackTimer) * 0.42 : 0;
        en.sprite.position.y = en.baseH * 0.48 + hop * 0.22 + windup * 0.42;
        if (en.hitFlash > 0) {
          en.sprite.scale.set(en.baseW * 1.18, en.baseH * 0.84, 1);
          en.spriteMat.color.setHex(0xffc2d4);
        } else {
          en.sprite.scale.set(en.baseW * (1 - squash + windup * 0.45), en.baseH * (1 + squash + windup * 0.45), 1);
          en.spriteMat.color.setHex(en.freezeTimer > 0 ? 0x7dd3fc : 0xffffff);
        }
        if (en.spriteMat instanceof THREE.SpriteMaterial) {
          en.spriteMat.rotation = Math.sin(hopPhase) * 0.06 - THREE.MathUtils.clamp(enMoveX * 0.025, -0.1, 0.1);
        }
      } else if (en.kind === 'blade' || en.kind === 'runner' || en.kind === 'tank' || en.kind === 'bomber') {
        const inst = this.hordeInsts[en.kind];
        const idx = hordeCounts[en.kind];
        if (idx < MAX_HORDE_MINIONS) {
          const sx = en.hitFlash > 0 ? 1.18 : 1 - squash;
          const sy = en.hitFlash > 0 ? 0.84 : 1 + squash;
          const yawTurn = THREE.MathUtils.clamp(enMoveX * 0.025, -0.12, 0.12);
          const bankLean = -THREE.MathUtils.clamp(enMoveX * 0.02, -0.08, 0.08);
          this.dummy.position.set(en.x, en.baseH * 0.47 + hop * (isLunging ? 0.24 : 0.17), en.z);
          this.dummy.rotation.set(
            -0.14 + (isLunging ? 0.14 : 0),
            yawTurn,
            Math.sin(hopPhase) * (en.kind === 'runner' ? 0.08 : 0.045) + bankLean
          );
          this.dummy.scale.set(sx, sy, 1);
          this.dummy.updateMatrix();
          inst.setMatrixAt(idx, this.dummy.matrix);

          this.tmpColor.setHex(
            en.hitFlash > 0 ? 0xffffff : en.freezeTimer > 0 ? 0x7dd3fc : isLunging ? 0xffa8bd : 0xffffff
          );
          inst.setColorAt(idx, this.tmpColor);
          hordeCounts[en.kind]++;
        }

        if (shadowIdx < MAX_HORDE_MINIONS) {
          this.dummy.position.set(en.x, 0.04, en.z);
          this.dummy.rotation.set(0, 0, 0);
          const sh = (en.kind === 'tank' ? 1.35 : 1.0) - hop * 0.18;
          this.dummy.scale.set(sh, sh, 1);
          this.dummy.updateMatrix();
          this.minionShadowInst.setMatrixAt(shadowIdx++, this.dummy.matrix);
        }
      }
    }

    for (const k of ['blade', 'runner', 'tank', 'bomber'] as const) {
      this.hordeInsts[k].count = hordeCounts[k];
      this.hordeInsts[k].instanceMatrix.needsUpdate = true;
      if (this.hordeInsts[k].instanceColor) this.hordeInsts[k].instanceColor.needsUpdate = true;
    }
    this.minionShadowInst.count = shadowIdx;
    this.minionShadowInst.instanceMatrix.needsUpdate = true;
  }

  // A bomber can remove several earlier targets during a single area hit.
  // Snapshot the order so each survivor is hit once, even in nested explosions.
  private forEachDamageTarget(visit: (enemy: EnemyEntity, index: number) => void): void {
    const targets = this.enemies.slice();
    for (let i = targets.length - 1; i >= 0; i--) {
      const enemy = targets[i];
      if (enemy.hp <= 0) continue;
      const index = this.enemies[i] === enemy ? i : this.enemies.indexOf(enemy);
      if (index >= 0) visit(enemy, index);
    }
  }

  private damageEnemy(en: EnemyEntity, idx: number, dmg: number, sparkColor: string, counter = false): void {
    if (en.isBoss && !counter) {
      dmg = this.duel.absorb(dmg);
      if (this.domainTimer > 0) dmg *= 2;
      if (dmg <= 0) return;
    }
    en.hp -= dmg;
    en.hitFlash = 0.09;
    if (en.hp <= 0) {
      this.sound.playHit(true);
      this.kills++;
      this.combo++;
      this.comboTimer = 2.8;

      if (this.mods.shadowClone > 0 && this.combo % 30 === 0) {
        this.squadHp = Math.min(this.maxSquadHp, this.squadHp + 1);
      }

      // Pay for the share of the wave plan defeated, independent of horde growth.
      if (!en.isBoss) {
        const income = 1 + (this.save.upgrades.income + this.mods.magnetShield) * 0.2;
        this.coinsRun = Math.round(heroUpgradeCost(this.stage) * 0.04 * income * this.kills / this.mobCount);
      }

      if (this.domainTimer <= 0 && this.domainCharge < 100) {
        const base = en.isElite ? 1.1 : en.kind === 'tank' ? 0.48 : 0.24;
        const earned = Math.min(base, this.domainKillBudget);
        this.domainKillBudget -= earned;
        const mageBonus = this.save.selectedHero === 'mage' ? 1.3 : 1;
        const chargeMult = (1 + this.save.upgrades.domain * 0.12 + this.mods.purpleAmp * 0.35) * mageBonus;
        this.domainCharge = Math.min(100, this.domainCharge + earned * chargeMult);
      }

      const deadX = en.x;
      const deadZ = en.z;
      const wasBomber = en.kind === 'bomber';
      const wasBoss = en.isBoss;

      if (wasBoss) {
        this.phase = 'celebrating';
        this.bossAlive = false;
        this.duel.visible = false;
        this.dragging = false;
        this.hitstopTimer = this.victory.reduced ? 0 : .1;
        this.victory.start(this.getBossTexture(this.levelCfg.bossSprite), deadX,
          en.sprite!.position.y, deadZ, en.baseW, this.camera);
        this.emitHud();
      } else {
        this.spawnDyingEnemy(en);
        this.spawnSparks(deadX, .9, deadZ, wasBomber ? '#f97316' : sparkColor, wasBomber ? 12 : 4);
      }
      if (en.spriteMat) en.spriteMat.dispose();
      if (en.mesh) this.scene.remove(en.mesh);
      this.enemies.splice(idx, 1);

      // Bomber chain-explosion damages nearby enemies when killed from afar!
      if (wasBomber) {
        this.sound.playExplosion('void');
        this.attackFx.burst('flash', deadX, 1, deadZ, 4, .24);
        this.spawnRing(deadX, 0.3, deadZ, '#f97316', 5.2);
        this.forEachDamageTarget((other, j) => {
          if (Math.hypot(other.x - deadX, other.z - deadZ) < 4.5) {
            this.damageEnemy(other, j, 55 * this.damageMult, '#fb923c');
          }
        });
      }

    } else {
      this.sound.playHit(false);
    }
  }

  private updateVictory(dt: number): void {
    const scene = this.victory;
    const before = scene.time;
    if (before === 0) {
      // Clear lingering attacks only after the killing hit has left its update loop.
      this.clearDynamicEntities();
      scene.visible = true;
      this.domainTimer = this.castPulse = this.dashLunge = this.strafeVel = 0;
      this.domainGroup.visible = false;
      this.resetGardenLighting();
      this.sound.setBgmDucked(true);
      this.sound.playExplosion('relic');
      if (!scene.reduced) {
        const { x, y, z } = scene.origin;
        this.attackFx.burst('cut', x, y, z, 12, .54);
        this.spawnRing(x, .2, z, '#ffca66', 9);
      }
    }
    const done = scene.tick(dt);
    if (before < 1.1 && scene.time >= 1.1) {
      this.sound.playOutcome(true);
      if (!scene.reduced) this.spawnRing(0, .2, PLAYER_Z, '#ffe38b', 5);
    }
    this.playerX *= Math.exp(-dt * 5 * scene.cheer);
    this.attackFx.tick(dt);
    this.updateRings(dt);
    this.updateSquadInstances(this.animTime);
    if (done) this.finishRun(true);
  }

  private spawnDyingEnemy(en: EnemyEntity): void {
    if (en.kind === 'boss' || this.dyingEnemies.length >= 36) return;
    const tex = en.kind === 'witch' ? this.eliteTex : this.hordeTextures[en.kind];
    const geo = new THREE.PlaneGeometry(en.baseW, en.baseH);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.96,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      color: 0xffd1e0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(en.x, en.baseH * 0.48, en.z);
    this.scene.add(mesh);
    const sideDir = en.x >= this.playerX ? 1 : -1;
    this.dyingEnemies.push({
      mesh,
      mat,
      vx: sideDir * (3.2 + Math.random() * 4.5) + (Math.random() - 0.5) * 2.5,
      vy: 6.8 + Math.random() * 3.8,
      vz: -(5.5 + Math.random() * 6.0),
      spinZ: (Math.random() > 0.5 ? 1 : -1) * (9.5 + Math.random() * 7.5),
      spinY: (Math.random() > 0.5 ? 1 : -1) * (6.0 + Math.random() * 6.0),
      life: 0.52,
      maxLife: 0.52,
    });
  }

  private updateDyingEnemies(dt: number): void {
    for (let i = this.dyingEnemies.length - 1; i >= 0; i--) {
      const d = this.dyingEnemies[i];
      d.life -= dt;
      d.vy -= 22 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y = Math.max(0.2, d.mesh.position.y + d.vy * dt);
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.z += d.spinZ * dt;
      d.mesh.rotation.y += d.spinY * dt;
      const ratio = Math.max(0, d.life / d.maxLife);
      d.mat.opacity = ratio;
      d.mesh.scale.setScalar(0.55 + ratio * 0.5);
      if (d.life <= 0) {
        d.mesh.geometry.dispose();
        d.mat.dispose();
        this.scene.remove(d.mesh);
        this.dyingEnemies.splice(i, 1);
      }
    }
  }

  private spawnSparks(x: number, y: number, z: number, color: string, count: number): void {
    if (this.particles.length > 160) return;
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 11,
        vy: 2.8 + Math.random() * 7,
        vz: (Math.random() - 0.5) * 11,
        life: 0.42 + Math.random() * 0.24,
        maxLife: 0.66,
        mesh: m,
      });
    }
  }

  private spawnRing(x: number, y: number, z: number, color: string, maxScale: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, life: 0.42, maxLife: 0.42, maxScale });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, Math.max(0.05, p.y), p.z);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 7;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateRings(dt: number): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.mesh.scale.setScalar(0.5 + t * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.MeshBasicMaterial).dispose();
        this.rings.splice(i, 1);
      }
    }
  }

  private updateSquadInstances(t: number): void {
    // Advance 12-frame running sprite-sheet animation for each heroine class (faster as stage speed climbs!)
    const cheering = this.phase === 'celebrating';
    const fps = this.phase === 'playing' ? 14 * this.levelCfg.speedMult : 7;
    for (let c = 0; c < this.allyTextures.length; c++) {
      const frame = cheering && this.victory.time > 1.25 ? 0 : Math.floor(t * fps + c * 4) % this.allySheetFrames;
      const col = frame % this.allySheetCols;
      const row = Math.floor(frame / this.allySheetCols);
      this.allyTextures[c].offset.set(
        col / this.allySheetCols,
        (this.allySheetRows - 1 - row) / this.allySheetRows
      );
    }

    const visible = Math.min(MAX_HEROES, Math.max(0, this.squadCount));
    const heroScale = visible <= 2 ? 1.28 : 1.15;
    const strafeTilt = THREE.MathUtils.clamp(-this.strafeVel * 0.028, -0.28, 0.28);
    const strafeYaw = THREE.MathUtils.clamp(-this.strafeVel * 0.048, -0.46, 0.46);
    const recoil = this.castPulse * 0.09;
    const dashOffsetZ = -this.dashLunge * 1.4;
    const skillPitch = -0.34 - this.dashLunge * 0.26 - this.castPulse * 0.09;

    const counts = [0, 0, 0];

    for (const vm of this.katanaVortexMeshes) vm.visible = false;
    this.orbitBlades.count = 0;
    this.heroBulletMats.katana.opacity = 0.22 + this.bladeHitTime * 0.75;
    let vortexIdx = 0;

    for (let i = 0; i < visible; i++) {
      const { ox, oz } = this.getSquadOffset(i, visible);
      const stride = t * 13.0 + i * 1.1;
      const hop = Math.abs(Math.sin(stride));
      const waddle = Math.sin(stride) * 0.11;
      const squash = Math.cos(stride * 2) * 0.065;
      const idleLookY = this.phase === 'menu' ? Math.sin(t * 1.6 + i * 1.1) * 0.26 : Math.sin(stride * 0.5) * 0.12;

      const spread = cheering ? 1 - .19 * this.victory.cheer : 1;
      const wx = THREE.MathUtils.clamp(this.playerX + ox * spread, -ROAD_HALF_WIDTH + 0.75, ROAD_HALF_WIDTH - 0.75);
      const wz = PLAYER_Z + oz + dashOffsetZ;

      const memberId = this.getMemberHeroId(i);
      this.dummy.position.set(wx, 1.15 * heroScale + hop * 0.14, wz);
      this.dummy.rotation.set(skillPitch, strafeYaw + idleLookY, strafeTilt + waddle);
      const cls = this.heroIdToInstIdx(memberId);
      const leaderBoost = i === 0 ? 1.12 : 1.0;
      this.dummy.scale.set(
        heroScale * leaderBoost * (1 - squash + recoil),
        heroScale * leaderBoost * (1 + squash + recoil),
        1
      );
      if (cheering && !this.victory.reduced) {
        // Stagger the two leaps and compress the landing before the second one.
        const age = this.victory.time - 1.27 - i * .072;
        const cycle = Math.max(0, age) % .72;
        const air = THREE.MathUtils.clamp(cycle / .56, 0, 1);
        const jump = age < 1.44 ? 4 * air * (1 - air) : 0;
        const land = age < 1.44 && cycle > .56 ? Math.sin((cycle - .56) * Math.PI / .16) : 0;
        this.dummy.position.y += jump * (i === 0 ? 1.9 : 1.4) - land * .18;
        this.dummy.rotation.z += (i % 2 ? 1 : -1) * .26 * jump;
        this.dummy.scale.y *= 1 + jump * .08 - land * .13;
        this.dummy.scale.x *= 1 + land * .1;
      }
      this.dummy.updateMatrix();
      this.allyInsts[cls].setMatrixAt(counts[cls]++, this.dummy.matrix);

      if (memberId === 'katana' && this.phase === 'playing') {
        const angle = this.orbitAngle + i * 0.85;
        this.orbitBlades.addOrbit(wx, wz, this.meleeRadius, angle, heroScale * leaderBoost);
        const trail = this.katanaVortexMeshes[vortexIdx++];
        trail.visible = true;
        trail.position.set(wx, 0.55, wz);
        trail.rotation.y = angle;
        trail.scale.setScalar(this.meleeRadius / 3.6);
      }

      const auraPulse = 1 + Math.sin(t * 5 + i) * 0.1;
      this.dummy.position.set(wx, 0.08, wz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(heroScale * auraPulse, heroScale * auraPulse, heroScale * auraPulse);
      this.dummy.updateMatrix();
      this.auraInst.setMatrixAt(i, this.dummy.matrix);
    }

    for (let c = 0; c < this.allyInsts.length; c++) {
      this.allyInsts[c].count = counts[c];
      this.allyInsts[c].instanceMatrix.needsUpdate = true;
    }
    this.auraInst.material.color.setHex(cheering ? 0xffca49 : 0x38bdf8);
    this.auraInst.count = visible;
    this.auraInst.instanceMatrix.needsUpdate = true;

    this.rimLight.position.set(this.playerX, 4.2, PLAYER_Z - 1.2);
  }

  private getSquadOffset(idx: number, total: number): { ox: number; oz: number } {
    const layouts: Record<number, Array<{ ox: number; oz: number }>> = {
      1: [{ ox: 0, oz: 0 }],
      2: [
        { ox: -1.15, oz: 0 },
        { ox: 1.15, oz: 0 },
      ],
      3: [
        { ox: 0, oz: -0.55 },
        { ox: -1.65, oz: 0.75 },
        { ox: 1.65, oz: 0.75 },
      ],
      4: [
        { ox: -1.05, oz: -0.55 },
        { ox: 1.05, oz: -0.55 },
        { ox: -2.25, oz: 1.0 },
        { ox: 2.25, oz: 1.0 },
      ],
      5: [
        { ox: 0, oz: -0.85 },
        { ox: -1.7, oz: 0.35 },
        { ox: 1.7, oz: 0.35 },
        { ox: -3.1, oz: 1.55 },
        { ox: 3.1, oz: 1.55 },
      ],
    };
    const arr = layouts[Math.max(1, Math.min(MAX_HEROES, total))];
    return arr[idx] ?? { ox: 0, oz: 0 };
  }

  private updateCamera(dt: number): void {
    const targetX = this.playerX * 0.24;
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 2.2);

    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetX, Math.min(1, dt * 6)) + shakeX;
    const cheer = this.victory.visible ? this.victory.cheer : 0;
    const zoom = this.squadCount > 3 ? .65 : 1;
    this.camera.position.y = this.camBaseY + shakeY - 4.6 * cheer * zoom;
    this.camera.position.z = this.camBaseZ - 3 * cheer * zoom;
    this.camera.lookAt(this.playerX * .14, 1 + cheer, -2.5 + 8.5 * cheer);
    if (this.phase === 'playing') {
      // Project after camera movement so the HUD follows the party even during a dash.
      this.camera.updateMatrixWorld();
      const anchor = this.squadAnchor.set(this.playerX, 3.38, PLAYER_Z - .3 - this.dashLunge * 1.4)
        .project(this.camera);
      this.cb.onSquadPosition((1 + anchor.x) * .5, (1 - anchor.y) * .5);
    }
  }

  private openCardSelection(): void {
    this.phase = 'cards';
    this.sound.setBgmDucked(true);
    const pool = [...CARD_DEFS];
    const picked: CardDef[] = [];
    for (let i = 0; i < 3 && pool.length > 0; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    this.cb.onShowCards(picked);
    this.emitHud();
  }

  private finishRun(victory: boolean): void {
    this.victory.visible = false;
    this.phase = victory ? 'victory' : 'defeat';
    this.sound.setBgmDucked(true);
    this.domainTimer = 0;
    this.domainGroup.visible = false;
    this.resetGardenLighting();
    if (!victory) this.sound.playOutcome(false);

    // Four clears always fund the next required level, even with very few kills.
    const bonus = victory ? Math.ceil(heroUpgradeCost(this.stage) / 4) : 0;
    const totalReward = this.coinsRun + bonus;
    this.cb.onEnd(victory, this.kills, totalReward, this.squadCount);
    this.emitHud();
  }

  private emitHud(): void {
    const boss = this.bossAlive ? this.enemies.find(enemy => enemy.isBoss) : undefined;
    this.cb.onHudUpdate({
      phase: this.phase,
      stage: this.stage,
      levelName: this.levelCfg.name[this.save.lang],
      speedMult: this.levelCfg.speedMult,
      progress: Math.min(1, this.elapsed / STAGE_DURATION),
      coinsRun: this.coinsRun,
      kills: this.kills,
      combo: this.combo,
      squadCount: this.squadCount,
      squadHp: Math.ceil(this.squadHp),
      weaponTier: this.weaponTier,
      skillCooldowns: { ...this.skillCooldowns },
      domainCharge: this.domainCharge,
      domainActive: this.domainTimer > 0,
      boss: boss ? {
        name: this.levelCfg.bossName[this.save.lang],
        hp: Math.max(0, Math.ceil(boss.hp)),
        maxHp: boss.maxHp,
        phase: this.duel.phase,
        cue: this.duel.cue,
        danger: this.duel.lanes.length > 0,
      } : null,
      canRevive: !this.reviveUsed,
    });
  }
}
