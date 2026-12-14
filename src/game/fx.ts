import * as THREE from "three";

type P = { m: THREE.Mesh; v: THREE.Vector3; life: number; max: number; grav: number; spin: number };

export class Fx {
  private parts: P[] = [];
  private pool: THREE.Mesh[] = [];
  private geo = new THREE.BoxGeometry(1, 1, 1);
  private texts: { el: HTMLDivElement; p: THREE.Vector3; life: number; max: number }[] = [];
  private v = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private overlay: HTMLElement) {}

  burst(at: THREE.Vector3, color: string, n: number, speed: number, size = 0.15, grav = 18, life = 0.6) {
    for (let i = 0; i < n; i++) {
      const m = this.pool.pop() ?? new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ transparent: true }));
      (m.material as THREE.MeshBasicMaterial).color.set(color);
      (m.material as THREE.MeshBasicMaterial).opacity = 1;
      m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      m.position.copy(at);
      m.visible = true;
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.9 + 0.1;
      const v = new THREE.Vector3(Math.cos(a) * (1 - u * 0.5), u + 0.2, Math.sin(a) * (1 - u * 0.5)).multiplyScalar(speed * (0.5 + Math.random() * 0.7));
      const l = life * (0.7 + Math.random() * 0.6);
      this.parts.push({ m, v, life: l, max: l, grav, spin: (Math.random() - 0.5) * 12 });
    }
  }

  private rings: { m: THREE.Mesh; life: number; r: number }[] = [];
  private ringGeo = new THREE.RingGeometry(0.82, 1, 40);

  /** flat shockwave on the ground */
  ring(at: THREE.Vector3, r: number, color: string) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(at);
    this.scene.add(m);
    this.rings.push({ m, life: 0.45, r });
  }

  private beams: { m: THREE.Mesh; life: number; max: number }[] = [];

  /** vertical light column (lightning strike) */
  pillar(at: THREE.Vector3, color: string, h: number) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    m.scale.set(0.7, h, 0.7);
    m.position.set(at.x, at.y + h / 2, at.z);
    this.scene.add(m);
    this.beams.push({ m, life: 0.35, max: 0.35 });
  }

  /** short zig line between two points */
  bolt(a: THREE.Vector3, b: THREE.Vector3, color: string) {
    const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8));
    for (const [p, q] of [[a, mid], [mid, b]]) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      const len = p.distanceTo(q);
      m.scale.set(0.09, 0.09, len);
      m.position.copy(p).lerp(q, 0.5);
      m.lookAt(q);
      this.scene.add(m);
      this.beams.push({ m, life: 0.18, max: 0.18 });
    }
  }

  text(at: THREE.Vector3, s: string, cls: string) {
    const el = document.createElement("div");
    el.className = `fx-text ${cls}`;
    el.textContent = s;
    this.overlay.appendChild(el);
    this.texts.push({ el, p: at.clone(), life: 0.9, max: 0.9 });
  }

  update(dt: number, cam: THREE.Camera, w: number, h: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.m.visible = false;
        this.scene.remove(p.m);
        this.pool.push(p.m);
        this.parts.splice(i, 1);
        continue;
      }
      p.v.y -= p.grav * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += p.spin * dt;
      p.m.rotation.y += p.spin * dt;
      (p.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (p.life / p.max) * 2);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const g = this.beams[i];
      g.life -= dt;
      (g.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, g.life / g.max);
      if (g.life <= 0) { this.scene.remove(g.m); (g.m.material as THREE.Material).dispose(); this.beams.splice(i, 1); }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i];
      g.life -= dt;
      const k = 1 - Math.max(0, g.life) / 0.45;
      g.m.scale.setScalar(0.4 + g.r * k);
      (g.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
      if (g.life <= 0) { this.scene.remove(g.m); (g.m.material as THREE.Material).dispose(); this.rings.splice(i, 1); }
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { t.el.remove(); this.texts.splice(i, 1); continue; }
      const k = 1 - t.life / t.max;
      this.v.copy(t.p).setY(t.p.y + k * 1.2).project(cam);
      if (this.v.z > 1) { t.el.style.opacity = "0"; continue; }
      const x = (this.v.x * 0.5 + 0.5) * w, y = (-this.v.y * 0.5 + 0.5) * h;
      t.el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${k < 0.15 ? 0.6 + k * 4 : 1.2 - k * 0.3})`;
      t.el.style.opacity = String(Math.min(1, t.life * 3));
    }
  }
}

/** red ground marker: outline + fill that grows as the attack charges */
export class Telegraph {
  g = new THREE.Group();
  private fill: THREE.Mesh;
  private ring: THREE.Mesh;
  constructor(scene: THREE.Scene, ringShape = false) {
    const mk = (geo: THREE.BufferGeometry, op: number) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#ff3b2f", transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.rotation.x = -Math.PI / 2;
      return m;
    };
    this.ring = mk(new THREE.RingGeometry(0.93, 1, 40), 0.9);
    this.fill = mk(ringShape ? new THREE.RingGeometry(0.0, 1, 40) : new THREE.CircleGeometry(1, 40), 0.35);
    this.g.add(this.ring, this.fill);
    this.g.visible = false;
    scene.add(this.g);
  }
  show(x: number, y: number, z: number, r: number) {
    this.g.position.set(x, y + 0.06, z);
    this.g.scale.setScalar(r);
    this.g.visible = true;
  }
  progress(k: number, t: number) {
    this.fill.scale.setScalar(Math.max(0.02, k));
    (this.fill.material as THREE.MeshBasicMaterial).opacity = 0.25 + k * 0.3;
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.4 * Math.sin(t * 30) * (k > 0.7 ? 1 : 0.3);
  }
  hide() { this.g.visible = false; }
}

/** short-lived expanding ring (impact wave / slash arc) */
export class Wave {
  m: THREE.Mesh;
  life = 0;
  constructor(scene: THREE.Scene, color: string, inner = 0.85, theta = Math.PI * 2) {
    this.m = new THREE.Mesh(new THREE.RingGeometry(inner, 1, 48, 1, 0, theta), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.m.visible = false;
    scene.add(this.m);
  }
  fire(dur: number) { this.life = dur; this.max = dur; this.m.visible = true; }
  max = 1;
  update(dt: number, r0: number, r1: number) {
    if (this.life <= 0) return;
    this.life -= dt;
    const k = 1 - Math.max(0, this.life) / this.max;
    this.m.scale.setScalar(r0 + (r1 - r0) * k);
    (this.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
    if (this.life <= 0) this.m.visible = false;
  }
}
