import * as THREE from "three";

const N = 18;

/** glowing ribbon left behind by the blade during a swing */
export class Trail {
  mesh: THREE.Mesh;
  private pos = new Float32Array(N * 2 * 3);
  private col = new Float32Array(N * 2 * 3);
  private pts: { a: THREE.Vector3; b: THREE.Vector3; age: number }[] = [];
  private color = new THREE.Color("#ffffff");
  private geo = new THREE.BufferGeometry();

  constructor(scene: THREE.Object3D) {
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  setColor(hex: string, k = 1.4) { this.color.set(hex).multiplyScalar(k); }

  /** add the blade's base and tip this frame (world space), or null when not swinging */
  update(dt: number, base: THREE.Vector3 | null, tip: THREE.Vector3 | null) {
    for (const p of this.pts) p.age += dt;
    if (base && tip) this.pts.unshift({ a: base.clone(), b: tip.clone(), age: 0 });
    while (this.pts.length > N || (this.pts.length && this.pts[this.pts.length - 1].age > 0.16)) this.pts.pop();
    const n = this.pts.length;
    this.mesh.visible = n > 1;
    if (n < 2) return;
    for (let i = 0; i < N; i++) {
      const p = this.pts[Math.min(i, n - 1)];
      const f = i < n ? Math.max(0, 1 - p.age / 0.16) * (1 - i / N) : 0;
      // the inner edge fades harder so the ribbon reads as a crescent
      this.pos.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6);
      const c = this.color;
      this.col.set([c.r * f * 0.15, c.g * f * 0.15, c.b * f * 0.15, c.r * f, c.g * f, c.b * f], i * 6);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.computeBoundingSphere();
  }
}
