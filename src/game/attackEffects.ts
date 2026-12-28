import * as THREE from 'three';
import { AttackTrails } from './attackTrails';
import { createCutTexture } from './textures';

const tiles = { mage: 0, ninja: 1, void: 2, dash: 3, slash: 4, flash: 5 };
type Effect = keyof typeof tiles;
type Burst = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  age: number;
  duration: number;
  size: number;
  turn: number;
  travel: number;
};

// Reuse the same six UV windows and one atlas, including for moving slash waves.
export class AttackEffects extends THREE.Group {
  readonly trails = new AttackTrails();
  private readonly quads: THREE.PlaneGeometry[] = [];
  private readonly material: THREE.MeshBasicMaterial;
  private readonly cutTexture = createCutTexture();
  private readonly cutQuad = new THREE.PlaneGeometry(1, 1);
  private readonly bursts: Burst[] = [];
  private cursor = 0;

  constructor(atlas: THREE.Texture) {
    super();
    this.add(this.trails);
    this.material = new THREE.MeshBasicMaterial({
      map: atlas, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, alphaTest: 0.025,
    });
    for (const tile of Object.values(tiles)) {
      const quad = new THREE.PlaneGeometry(1, 1);
      const uv = quad.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const u = 0.009 + uv.getX(i) * 0.982;
        const v = 0.009 + uv.getY(i) * 0.982;
        uv.setXY(i, (tile % 3 + u) / 3, (1 - Math.floor(tile / 3) + v) / 2);
      }
      this.quads.push(quad);
    }
    // Reserve a bounded set of independently fading stamps for rapid hits.
    for (let i = 0; i < 32; i++) {
      const mesh = this.make('mage');
      mesh.visible = false;
      this.add(mesh);
      this.bursts.push({ mesh, age: 0, duration: 0, size: 0, turn: 0, travel: 0 });
    }
  }

  make(effect: Effect) {
    const mesh = new THREE.Mesh(this.quads[tiles[effect]], this.material.clone());
    mesh.renderOrder = 4;
    return mesh;
  }

  burst(effect: Effect | 'cut', x: number, y: number, z: number, size: number, duration = 0.23, travel = 0): void {
    const b = this.bursts[this.cursor];
    this.cursor = (this.cursor + 1) % this.bursts.length;
    b.age = 0;
    b.duration = duration;
    b.size = size;
    b.travel = travel;
    b.turn = effect === 'dash' ? 0.65 : effect === 'void' ? 2.4 : (Math.random() - 0.5) * 0.48;
    b.mesh.geometry = effect === 'cut' ? this.cutQuad : this.quads[tiles[effect]];
    b.mesh.material.map = effect === 'cut' ? this.cutTexture : this.material.map;
    b.mesh.rotation.set(-0.53, 0, -b.turn * 0.45);
    b.mesh.position.set(x, Math.max(y, size * 0.27), z);
    b.mesh.visible = true;
    this.animate(b, 0);
  }

  private animate(b: Burst, dt: number): void {
    b.age += dt;
    const t = Math.min(1, b.age / b.duration);
    const expansion = 1 - Math.pow(1 - t, 3);
    b.mesh.scale.setScalar(b.size * (0.42 + 0.58 * expansion));
    b.mesh.material.opacity = 1 - THREE.MathUtils.smoothstep(t, 0.23, 1);
    b.mesh.rotation.z += b.turn * dt / b.duration;
    b.mesh.position.z -= b.travel * dt / b.duration;
    b.mesh.visible = t < 1;
  }

  tick(dt: number): void {
    for (const b of this.bursts) if (b.mesh.visible) this.animate(b, dt);
    this.trails.begin();
  }

  reset(): void {
    for (const b of this.bursts) b.mesh.visible = false;
    this.trails.begin();
  }

  dispose(): void {
    for (const b of this.bursts) b.mesh.material.dispose();
    for (const geometry of this.quads) geometry.dispose();
    this.cutTexture.dispose();
    this.cutQuad.dispose();
    this.material.map?.dispose();
    this.material.dispose();
    this.trails.material.dispose();
    this.trails.geometry.dispose();
  }
}
