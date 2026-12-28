import * as THREE from 'three';

// History is limited by distance as well as sample count, so a ricochet never
// draws a straight streak through a corner and high frame rates stay bounded.
const SAMPLES = 14;
export class FlightPath {
  readonly points = new Float32Array(SAMPLES * 2);
  count = 1;

  constructor(x: number, z: number) {
    this.points[0] = x;
    this.points[1] = z;
  }

  push(x: number, z: number): void {
    if (this.count < 2 || Math.hypot(x - this.points[2], z - this.points[3]) > 0.42) {
      this.points.copyWithin(2, 0, (SAMPLES - 1) * 2);
      this.count = Math.min(SAMPLES, this.count + 1);
    }
    this.points[0] = x;
    this.points[1] = z;
  }
}

const colors = {
  mage: new THREE.Color('#ff970c'),
  ninja: new THREE.Color('#be39ff'),
  parry: new THREE.Color('#1abadf'),
  enemy: new THREE.Color('#ed003c'),
  slash: new THREE.Color('#fa163b'),
};
const CAPACITY = 4096;

// A single draw call for every trail. UV.x measures distance across the ribbon,
// UV.y the normalized distance travelled from the projectile back to its tail.
export class AttackTrails extends THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  private positions = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3);
  private tints = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3);
  private coords = new THREE.BufferAttribute(new Float32Array(CAPACITY * 2), 2);
  private vertices = 0;
  private indices = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(CAPACITY * 3), 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 tint;
        varying vec3 ink;
        varying vec2 trail;
        void main() {
          ink = tint;
          trail = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec3 ink;
        varying vec2 trail;
        void main() {
          float t = trail.y;
          float d = abs(trail.x);
          float core = 1. - smoothstep(.035, .19, d);
          float thread = 1. - smoothstep(.015, .08, abs(d - .53 - .14 * sin(t * 7.)));
          float halo = 1. - smoothstep(.06, 1., d);
          vec3 col = mix(ink, vec3(1.), .93 * core + .47 * thread);
          float alpha = min(1., .77 * halo + .56 * core + .46 * thread);
          gl_FragColor = vec4(col, alpha * (1. - smoothstep(.08, 1., t)));
          #include <colorspace_fragment>
        }`,
    });
    super(geometry, material);
    material.forceSinglePass = true;
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('tint', this.tints);
    geometry.setAttribute('uv', this.coords);
    for (const attr of [this.positions, this.tints, this.coords, geometry.index!]) {
      attr.setUsage(THREE.DynamicDrawUsage);
    }
    geometry.setDrawRange(0, 0);
    this.frustumCulled = false;
    this.renderOrder = 2;
  }

  begin(): void {
    this.vertices = this.indices = 0;
    this.geometry.setDrawRange(0, 0);
  }

  draw(path: FlightPath, y: number, kind: keyof typeof colors, width: number, length: number): void {
    if (path.count < 2 || this.vertices + path.count * 2 > CAPACITY) return;
    const tint = colors[kind], p = path.points;
    let distance = 0;
    for (let i = 0; i < path.count; i++) {
      const j = i * 2, prev = Math.max(0, j - 2), next = Math.min(path.count * 2 - 2, j + 2);
      distance += Math.hypot(p[j] - p[prev], p[j + 1] - p[prev + 1]);
      const t = Math.min(1, distance / length);
      const dx = p[next] - p[prev], dz = p[next + 1] - p[prev + 1];
      const scale = width * (1 - t * 0.94) / Math.max(0.001, Math.hypot(dx, dz));
      const v = this.vertices;
      for (let side = -1; side <= 1; side += 2) {
        const k = this.vertices++;
        this.positions.setXYZ(k, p[j] + side * dz * scale, y, p[j + 1] - side * dx * scale);
        this.tints.setXYZ(k, tint.r, tint.g, tint.b);
        this.coords.setXY(k, side, t);
      }
      if (i > 0) {
        this.geometry.index!.setXYZ(this.indices, v - 2, v - 1, v);
        this.geometry.index!.setXYZ(this.indices + 3, v, v - 1, v + 1);
        this.indices += 6;
      }
      if (t >= 1) break;
    }
  }

  finish(): void {
    this.geometry.setDrawRange(0, this.indices);
    if (!this.indices) return;
    for (const attr of [this.positions, this.tints, this.coords, this.geometry.index!]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, attr === this.geometry.index ? this.indices : this.vertices * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}
