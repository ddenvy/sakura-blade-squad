import * as THREE from 'three';

const BLADE_COUNT = 3;

// Local +X follows the blade. Each section runs from the spine to the cutting edge.
// Facets share one unlit material so that the steel stays legible in night stages.
function swordGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  type Point = [number, number, number];
  function quad(a: Point, b: Point, c: Point, d: Point, tint: string) {
    color.set(tint);
    for (const point of [a, b, c, a, c, d]) {
      vertices.push(...point);
      colors.push(color.r, color.g, color.b);
    }
  }

  const sections = [
    [0, 0, 0.16], [0.55, 0, 0.15], [1.13, -0.065, 0.138],
    [1.5, -0.16, 0.115], [1.68, -0.26, 0.065], [1.82, -0.39, 0],
  ];
  const bands = [-1, -0.74, -0.34, 0.38, 0.82, 1];
  const steel = ['#101641', '#2154aa', '#2ae6ff', '#faffff', '#157ddb'];
  function edge([x, z, width]: number[], band: number): Point {
    return [x, width * (1 - Math.abs(band)) * 0.52, z + width * band];
  }
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    steel.forEach((tint, j) => {
      quad(edge(a, bands[j]), edge(b, bands[j]), edge(b, bands[j + 1]), edge(a, bands[j + 1]), tint);
    });
  }

  // Octagonal grip, gold pommel, braid and flared tsuba.
  function collar(x: number, length: number, radius: number, light: string, shadow: string) {
    function point(at: number, i: number): Point {
      return [at, Math.cos(i * Math.PI / 4) * radius, Math.sin(i * Math.PI / 4) * radius];
    }
    for (let i = 0; i < 8; i++) {
      quad(point(x, i), point(x + length, i), point(x + length, i + 1), point(x, i + 1),
        i === 0 || i === 7 ? light : shadow);
      for (const end of [x, x + length]) {
        quad(point(end, i), point(end, i + 1), [end, 0, 0], [end, 0, 0], shadow);
      }
    }
  }
  collar(-0.82, 0.72, 0.103, '#413670', '#16102e');
  collar(-0.9, 0.1, 0.14, '#ffea90', '#b86516');
  for (let i = 0; i < 4; i++) collar(-0.72 + i * 0.15, 0.06, 0.11, '#ff9bc1', '#a02661');
  collar(-0.2, 0.16, 0.33, '#ffe696', '#9b4513');
  collar(-0.16, 0.07, 0.35, '#fffacb', '#ffb537');
  collar(-0.04, 0.16, 0.17, '#fff7b7', '#f0a439');

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

export class OrbitBlades extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  private pose = new THREE.Object3D();

  constructor(maxOwners: number) {
    super(swordGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      maxOwners * BLADE_COUNT);
    this.count = 0;
    this.frustumCulled = false;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  addOrbit(x: number, z: number, radius: number, angle: number, heroScale: number): void {
    // The 2.72-unit sword should span about 46% of the 2.38-unit running sprite.
    const scale = 0.4 * heroScale;
    this.pose.scale.setScalar(scale);
    // Keep the tip on the combat radius as the weapon levels up.
    const pitch = 0.48;
    const reach = scale * (1.82 * Math.cos(pitch) + 0.39 * Math.sin(pitch));
    const tangent = scale * (1.82 * Math.sin(pitch) - 0.39 * Math.cos(pitch));
    const orbit = Math.sqrt(radius * radius - tangent * tangent) - reach;
    for (let i = 0; i < BLADE_COUNT; i++) {
      const a = angle + i * 2 * Math.PI / BLADE_COUNT;
      this.pose.position.set(x + orbit * Math.cos(a), 0.86 + 0.12 * Math.sin(a * 2), z - orbit * Math.sin(a));
      this.pose.rotation.set(0, a - pitch, 0);
      this.pose.updateMatrix();
      this.setMatrixAt(this.count++, this.pose.matrix);
    }
    this.instanceMatrix.needsUpdate = true;
  }
}
