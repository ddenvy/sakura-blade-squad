import * as THREE from 'three';
import type { BossPattern, LevelConfig } from './levels';

type Lane = { x: number; half: number };
type Result = 'dodge' | 'hit' | 'parry';
const clamp = THREE.MathUtils.clamp;
const patterns: BossPattern[] = ['fan', 'charge', 'summon', 'homing', 'barrage'];

// All attacks resolve at the squad's central seal. The warning and damage test
// use exactly the same intervals, including the gaps between projectiles.
export function attackLanes(kind: BossPattern, aim: number, phase: number, turn: number): Lane[] {
  const sign = aim > 0 ? 1 : aim < 0 ? -1 : turn % 2 ? 1 : -1;
  switch (kind) {
    case 'charge': return [{ x: aim, half: 1.8 + phase * 0.25 }];
    case 'homing': return [{ x: aim, half: 1.2 + phase * 0.22 }];
    case 'fan': {
      const offset = clamp(aim - Math.round(aim / 3.6) * 3.6, -1, 1);
      return [-3.6, 0, 3.6].map(x => ({ x: x + offset, half: 0.66 + phase * 0.08 }));
    }
    case 'summon':
      return [{ x: sign * 2.6, half: 3.2 }, { x: -sign * 4.6, half: 1 + phase * 0.22 }];
    case 'barrage': {
      const gap = -sign * (turn % 3 === 0 ? 1.5 : 2.8);
      const room = 1.95 - phase * 0.18;
      const left = gap - room, right = gap + room;
      return [{ x: (left - 5.4) / 2, half: (left + 5.4) / 2 },
              { x: (right + 5.4) / 2, half: (5.4 - right) / 2 }];
    }
  }
}

const laneMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: true,
  uniforms: { progress: { value: 0 }, time: { value: 0 }, width: { value: 0 } },
  vertexShader: `varying vec2 vUv;
    void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec2 vUv; uniform float progress, time, width;
    void main(){
      float d = min(vUv.x,1.-vUv.x)*width;
      float line = 1.-smoothstep(.038,.082,d);
      float stripes = smoothstep(.73,.82,fract(vUv.y*13.-abs(vUv.x-.5)*width*.72+time*1.8));
      float front = 1.-smoothstep(.008,.035,abs(1.-vUv.y-progress));
      float strike = 1.-smoothstep(.002,.007,abs(vUv.y-.095));
      vec3 col=mix(vec3(.63,.001,.043),vec3(1.,.027,.004),progress);
      col=mix(col,vec3(1.,.75,.3),max(line, max(front,strike)));
      gl_FragColor=vec4(col,min(.95,.25+.14*progress+.18*stripes+.6*line+.52*front+.62*strike));
      #include <colorspace_fragment>
    }`,
});

export class BossDuel extends THREE.Group {
  phase = 1;
  elapsed = 0;
  turn = 0;
  kind: BossPattern = 'fan';
  lanes: Lane[] = [];
  result: Result | null = null;
  windup = 0;
  flight = 0;
  private wait = 1.9;
  private duration = 0;
  private parry = 0;
  private impactX = 0;
  private impactAge = 10;
  counterLanded = false;
  private returnX = 0;
  private returnZ = -11;
  private armorBudget = 65;
  private phaseBreak = 0;
  private readonly quad = new THREE.PlaneGeometry(1, 1);
  private warnings = Array.from({ length: 3 }, () => new THREE.Mesh(this.quad, laneMaterial()));
  private weapons: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  private counter: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private seal: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private signature: BossPattern = 'fan';
  private stage = 1;
  private combatMult = 1;

  constructor(private readonly art: THREE.Texture[], private readonly playerZ: number) {
    super();
    const weapon = (map: THREE.Texture) => {
      const mesh = new THREE.Mesh(this.quad, new THREE.MeshBasicMaterial({
        map, transparent: true, alphaTest: 0.08, depthWrite: false, depthTest: false, toneMapped: false,
      }));
      mesh.rotation.x = -0.7;
      mesh.renderOrder = 6;
      return mesh;
    };
    this.weapons = Array.from({ length: 8 }, () => weapon(art[0]));
    this.counter = weapon(art[2]);
    this.halo = weapon(art[2]);
    this.halo.renderOrder = -1;
    this.halo.material.opacity = 0.56;
    this.seal = new THREE.Mesh(new THREE.RingGeometry(.31,.42,4), new THREE.MeshBasicMaterial({
      color: '#fffcad', transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.seal.rotation.x = -Math.PI/2;
    this.seal.renderOrder = 7;
    for (const mesh of this.warnings) {
      mesh.rotation.x = -Math.PI/2;
      mesh.renderOrder = 1;
    }
    this.add(...this.warnings, ...this.weapons, this.counter, this.halo, this.seal);
    this.visible = false;
  }

  start(level: LevelConfig) {
    this.visible = true;
    this.stage = level.id;
    this.combatMult = level.combatMult;
    this.signature = this.kind = level.bossPattern;
    this.turn = this.elapsed = this.phaseBreak = 0;
    this.phase = 1;
    this.armorBudget = 65;
    this.clearAttack();
    this.wait = 1.9;
  }

  clearAttack() {
    this.result = null;
    this.impactAge = 10;
    this.counterLanded = false;
    this.lanes = [];
    this.flight = this.windup = this.parry = 0;
    this.wait = 1.3;
    for (const mesh of [...this.warnings, ...this.weapons, this.counter]) mesh.visible = false;
  }

  // Armor limits sustained damage from huge rapid-fire squads. Dodging opens
  // the weak point for a guaranteed counter, even for a solo melee leader.
  absorb(damage: number) {
    const effective = Math.min(this.armorBudget, damage / (6.45 * this.combatMult));
    this.armorBudget -= effective;
    return effective;
  }

  counterDamage() {
    const damage = (this.result === 'parry' ? 172 : 140) + this.armorBudget;
    this.armorBudget = 0;
    return damage;
  }

  get reflectable() { return this.kind === 'fan' || this.kind === 'homing'; }
  get tracking() { return this.kind === 'homing' && this.windup > 0 && this.windup < .42; }
  get cue() {
    if (this.phaseBreak > 0) return 'phase';
    if (this.lanes.length) return this.tracking ? 'tracking' : this.kind;
    if (this.impactAge < .95 && this.result) return this.result;
    return 'ready';
  }

  dash() {
    if (this.lanes.length && this.reflectable) this.parry = .38;
  }

  tick(dt: number, playerX: number, boss: { x: number; z: number; hp: number; maxHp: number }): Result | null {
    this.elapsed += dt;
    this.counterLanded = this.impactAge < .36 && this.impactAge + dt >= .36 && this.result !== 'hit';
    this.impactAge += dt;
    this.phaseBreak = Math.max(0, this.phaseBreak - dt);
    this.parry = Math.max(0, this.parry - dt);
    this.armorBudget = Math.min(65, this.armorBudget + dt * 21);
    this.seal.position.set(playerX, .22, this.playerZ);
    this.seal.scale.setScalar(1 + .12 * Math.sin(this.elapsed * 7));
    boss.x = Math.sin(this.elapsed * .86 * this.combatMult) * (1.55 + this.phase * .38);
    boss.z = -11 - 16 * (1 - THREE.MathUtils.smoothstep(this.elapsed, 0, 1.7));
    if (this.impactAge < .65) {
      const t = THREE.MathUtils.smoothstep(this.impactAge, 0, .65);
      boss.x = THREE.MathUtils.lerp(this.returnX, boss.x, t);
      boss.z = THREE.MathUtils.lerp(this.returnZ, boss.z, t);
    }
    this.halo.rotation.z = this.elapsed * .45;
    this.halo.material.opacity = .45 + this.phase * .12;
    this.halo.scale.setScalar(10.6 + this.phase * .55);
    this.halo.position.set(boss.x, 4.4, boss.z - .5);
    this.counter.visible = this.result !== 'hit' && this.impactAge < .36;
    if (this.counter.visible) {
      const t = this.impactAge / .36;
      this.counter.position.set(THREE.MathUtils.lerp(this.impactX,boss.x,t), 1 + t * 3, THREE.MathUtils.lerp(this.playerZ,boss.z,t));
      this.counter.rotation.z = t * 9;
      this.counter.scale.setScalar(2.1 + t * 2);
    }
    if (!this.lanes.length) {
      this.wait -= dt;
      if (this.wait > 0) return null;
      const phase = boss.hp > boss.maxHp * 2/3 ? 1 : boss.hp > boss.maxHp/3 ? 2 : 3;
      if (phase !== this.phase) {
        this.phase = phase;
        this.phaseBreak = this.wait = 1.1;
        return null;
      }
      const next = patterns[(this.stage + this.turn + this.phase) % patterns.length];
      this.kind = this.turn % 3 === 0 ? this.signature : next === this.kind
        ? patterns[(patterns.indexOf(next) + 1) % patterns.length] : next;
      this.lanes = attackLanes(this.kind, playerX, this.phase, this.turn);
      this.duration = (2.38 - .21 * this.phase) / this.combatMult;
      this.windup = this.flight = 0;
    }
    this.windup = Math.min(1, this.windup + dt / this.duration);
    if (this.tracking) this.lanes[0].x = playerX;
    this.flight = clamp((this.windup - .58) / .42, 0, 1);
    if (this.kind === 'charge') {
      boss.x = THREE.MathUtils.lerp(boss.x, this.lanes[0].x, this.windup);
      boss.z += this.flight * 11;
    }
    this.halo.position.set(boss.x, 4.4, boss.z - .5);
    this.paint(boss);
    if (this.windup < 1) return null;
    const contact = this.lanes.some(lane => Math.abs(playerX - lane.x) <= lane.half);
    const result = contact ? this.reflectable && this.parry > 0 ? 'parry' : 'hit' : 'dodge';
    this.clearAttack();
    this.result = result;
    this.returnX = boss.x;
    this.returnZ = boss.z;
    this.impactX = playerX;
    this.impactAge = 0;
    this.turn++;
    this.wait = (2.48 - .23 * this.phase) / this.combatMult;
    return result;
  }


  private paint(boss: { x: number; z: number }) {
    const charge = this.kind === 'charge';
    const summon = this.kind === 'summon';
    const map = this.art[summon ? 3 : this.kind === 'homing' ? 1 : 0];
    let used = 0;
    this.lanes.forEach(({x, half}, i) => {
      const zone = this.warnings[i];
      zone.visible = true;
      // Extend the danger strip behind the player, with the strike line at the seal.
      const len = (this.playerZ + 10) / .905;
      zone.position.set(x, .12, -10 + len * .5);
      zone.scale.set(half * 2, len, 1);
      const uniforms = zone.material.uniforms;
      uniforms.progress.value = this.windup * .905;
      uniforms.time.value = this.elapsed;
      uniforms.width.value = half * 2;
      const count = charge || this.reflectable ? 1 : Math.ceil(half / 1.05);
      for (let j = 0; j < count; j++) {
        const w = this.weapons[used++];
        const target = x + ((2 * j + 1) / count - 1) * half;
        w.visible = true;
        w.material.map = map;
        const t = this.flight;
        const origin = charge || this.kind === 'fan' || this.kind === 'homing' ? boss.x : target;
        w.position.set(THREE.MathUtils.lerp(origin,target,t), 1 + 1.3 * (1-t), -9 + (this.playerZ + 9) * t);
        w.rotation.z = summon ? 0 : this.elapsed * (charge ? 11 : 6);
        w.scale.setScalar((charge ? 4 : this.kind === 'homing' ? 2.9 : 1.95) * (.28 + .72 * Math.min(1, this.windup * 2)));
      }
    });
  }

  dispose() {
    for (const mesh of [...this.warnings, ...this.weapons, this.counter, this.halo, this.seal]) mesh.material.dispose();
    this.seal.geometry.dispose();
    this.quad.dispose();
    // The level owns the weapon and summon tiles.
    this.art[1].dispose();
    this.art[2].dispose();
  }
}
