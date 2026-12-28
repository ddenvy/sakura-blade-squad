import * as THREE from 'three';

const smooth = THREE.MathUtils.smoothstep;

// Reuse the boss texture. A rising, broken gold edge eats through the silhouette.
export class Victory extends THREE.Group {
  time = 0;
  readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private portrait = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { art: { value: null as THREE.Texture | null }, burn: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D art;
      uniform float burn;
      varying vec2 vUv;
      void main(){
        vec4 c = texture2D(art, vUv);
        if(c.a < .08) discard;
        vec2 cell = floor(vUv * 72.);
        float noise = fract(sin(dot(cell,vec2(41.31,19.67))) * 4312.8);
        float edge = .66*vUv.y + .24*noise + .1*sin(13.*vUv.x+vUv.y*9.) + .12 - burn*1.25;
        if(edge < 0.) discard;
        vec3 ash = mix(c.rgb, vec3(.21,.025,.18), burn);
        gl_FragColor = vec4(mix(vec3(1.,.69,.16), ash, smoothstep(.015,.12,edge)),c.a);
        #include <colorspace_fragment>
      }`,
  }));
  private sparks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false }),
    168,
  );
  private piece = new THREE.Object3D();
  readonly origin = new THREE.Vector3();

  constructor() {
    super();
    this.visible = false;
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 5;
    const colors = ['#fff4af', '#ffbb35', '#ff91bb', '#fff8ed', '#ff578f'];
    for (let i = 0; i < this.sparks.instanceMatrix.count; i++) {
      this.sparks.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    }
    this.add(this.portrait, this.sparks);
  }

  start(art: THREE.Texture, x: number, y: number, z: number, size: number, camera: THREE.Camera) {
    this.time = 0;
    this.visible = true;
    this.origin.set(x, y, z);
    this.portrait.material.uniforms.art.value = art;
    this.portrait.material.uniforms.burn.value = 0;
    this.portrait.visible = true;
    this.portrait.position.copy(this.origin);
    this.portrait.quaternion.copy(camera.quaternion);
    this.portrait.scale.setScalar(size);
    this.sparks.count = 0;
  }

  get cheer() { return this.reduced ? 0 : smooth(this.time, .65, 1.6); }

  tick(dt: number) {
    const t = this.time += dt;
    const burn = smooth(t, .14, 1.18);
    this.portrait.material.uniforms.burn.value = burn;
    this.portrait.visible = t < 1.18;
    if (this.reduced) return t >= 1.4;
    this.portrait.position.y = this.origin.y + .48 * Math.sin(Math.PI * smooth(t, 0, .54)) - burn;
    this.portrait.position.z = this.origin.z - 1.6 * smooth(t, 0, .48);
    this.portrait.rotation.z = -.22 * burn;

    // The first shower rises from the seal. Twin fountains then flank the party.
    let count = 0;
    for (let i = 0; i < this.sparks.instanceMatrix.count; i++) {
      const ember = i < 66;
      const u = (i * .618034) % 1, v = (i * .414214) % 1;
      const age = t - (ember ? .21 + u * .72 : 1.12 + (i % 4) * .19 + v * .32);
      const life = ember ? .95 : 1.75;
      if (age <= 0 || age >= life) continue;
      const piece = this.piece;
      const dir = i % 2 ? 1 : -1;
      if (ember) {
        piece.position.set(this.origin.x + dir * v * (2 + age * 6),
          this.origin.y + (u - .5) * 5 + age * (5 + 6*v - 6*age), this.origin.z + age * 5);
      } else {
        piece.position.set(dir * (4.3 - age * (u * 8 - 1)), .25 + age * (11 + 5*v - 8*age), 5 + Math.sin(i)*4);
      }
      const size = .24 * Math.min(1, age * 12, (life - age) * 4);
      piece.scale.set(size * .55, size * (1 + u), 1);
      piece.rotation.set(age * (5 + u), i + age * 3, i + age * 6);
      piece.updateMatrix();
      this.sparks.setMatrixAt(count++, piece.matrix);
    }
    this.sparks.count = count;
    this.sparks.instanceMatrix.needsUpdate = true;
    return t >= 3.25;
  }

  dispose() {
    this.portrait.geometry.dispose();
    this.portrait.material.dispose();
    this.sparks.geometry.dispose();
    this.sparks.material.dispose();
    this.sparks.dispose();
  }
}
