import * as THREE from "three";
import { ARENA, HOME, RUINS, TOWER, SWAMP_Y, groundH, inTown, mountainAmt, pathDist, regionAt, rng } from "./terrain";
import { paint } from "./models";

/** shared wind clock for every swaying material */
export const wind = { value: 0 };

/** Lambert material whose vertices sway with the wind; sway grows with the local height (y) of the blade */
function swayMat(stiff = 1) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 wpos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float h = max(position.y, 0.0);
        float ph = uWind * 1.7 + wpos.x * 0.21 + wpos.z * 0.17;
        float gust = 0.6 + 0.4 * sin(uWind * 0.45 + wpos.x * 0.03);
        transformed.x += sin(ph) * h * h * ${(0.22 / stiff).toFixed(3)} * gust;
        transformed.z += cos(ph * 0.8) * h * h * ${(0.12 / stiff).toFixed(3)} * gust;`,
      );
  };
  return m;
}

function tuftGeo(col: string, tip: string, tall = 1) {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, lean = 0.12 + (i % 2) * 0.08, h = (0.32 + (i % 3) * 0.1) * tall;
    const g = new THREE.BufferGeometry();
    const w = 0.05;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, lean * 0.5, h, lean], 3));
    g.computeVertexNormals();
    const m = new THREE.Matrix4().makeRotationY(a).setPosition(Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06);
    const p = paint(g, col, m);
    const c = p.attributes.color as THREE.BufferAttribute, t = new THREE.Color(tip);
    c.setXYZ(2, t.r, t.g, t.b);
    parts.push(p);
  }
  return merge(parts);
}

function flowerGeo(petal: string) {
  const parts: THREE.BufferGeometry[] = [];
  const stem = new THREE.CylinderGeometry(0.012, 0.016, 0.34, 3);
  stem.translate(0, 0.17, 0);
  parts.push(paint(stem, "#4f8f3a"));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = new THREE.BoxGeometry(0.09, 0.02, 0.05);
    p.translate(0.05, 0, 0);
    parts.push(paint(p, petal, new THREE.Matrix4().makeRotationY(a).setPosition(0, 0.35, 0)));
  }
  const c = new THREE.BoxGeometry(0.05, 0.04, 0.05);
  parts.push(paint(c, "#ffe36a", new THREE.Matrix4().setPosition(0, 0.36, 0)));
  for (const s of [-1, 1]) {
    const leaf = new THREE.BoxGeometry(0.1, 0.01, 0.04);
    leaf.translate(0.05, 0, 0);
    parts.push(paint(leaf, "#5fa646", new THREE.Matrix4().makeRotationY(s > 0 ? 0.4 : 3.5).setPosition(0, 0.12, 0)));
  }
  return merge(parts);
}

function merge(parts: THREE.BufferGeometry[]) {
  let n = 0;
  for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array as Float32Array, o * 3);
    col.set(p.attributes.color.array as Float32Array, o * 3);
    o += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function okSpot(x: number, z: number) {
  if (Math.hypot(x - HOME.x, z - HOME.z) < 4.5 || inTown(x, z)) return false;
  if (Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 1 || Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER.r + 3 || Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r + 4) return false;
  if (pathDist(x, z) < 1.9 || mountainAmt(x, z) > 0.6) return false;
  const y = groundH(x, z);
  if (y < -9.5 || y > 16) return false;
  if (regionAt(x, z) === 1 && y < SWAMP_Y + 0.08) return false;
  // keep off steep slopes (canyon walls)
  const dx = groundH(x + 0.6, z) - groundH(x - 0.6, z), dz = groundH(x, z + 0.6) - groundH(x, z - 0.6);
  return Math.hypot(dx, dz) < 0.55;
}

type Box = { x0: number; x1: number; z0: number; z1: number; reg: number; dense?: boolean };
function scatter(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, seed: number, s0: number, s1: number, cluster = 0, box: Box = { x0: -74, x1: 74, z0: -118, z1: 64, reg: 0, dense: true }) {
  count = Math.max(1, Math.round(count));
  const r = rng(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  let n = 0, cx = 0, cz = 0;
  for (let tries = 0; n < count && tries < count * 6; tries++) {
    let x: number, z: number;
    if (cluster && n % cluster) { x = cx + (r() - 0.5) * 3; z = cz + (r() - 0.5) * 3; }
    else { x = box.x0 + r() * (box.x1 - box.x0); z = box.z0 + r() * (box.z1 - box.z0); cx = x; cz = z; }
    // denser near the start so the first view is lush
    if (box.dense && Math.hypot(x - HOME.x, z - HOME.z) > 45 && r() < 0.35) continue;
    if (regionAt(x, z) !== box.reg || !okSpot(x, z)) continue;
    const s = s0 + r() * (s1 - s0);
    m.compose(v.set(x, groundH(x, z) - 0.03, z), q.setFromEuler(e.set(0, r() * 6.28, 0)), sc.set(s, s * (0.8 + r() * 0.5), s));
    mesh.setMatrixAt(n++, m);
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** floating light motes that drift around the player */
export class Motes {
  points: THREE.Points;
  private base: Float32Array;
  private N = 70;
  constructor(scene: THREE.Scene) {
    const r = rng(5);
    this.base = new Float32Array(this.N * 4);
    for (let i = 0; i < this.N; i++) this.base.set([(r() - 0.5) * 36, r() * 4 + 0.3, (r() - 0.5) * 36, r() * 6.28], i * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.N * 3), 3));
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const x = c.getContext("2d")!;
    const grd = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, "rgba(255,255,230,1)");
    grd.addColorStop(0.35, "rgba(255,240,170,0.6)");
    grd.addColorStop(1, "rgba(255,230,150,0)");
    x.fillStyle = grd;
    x.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ map: tex, size: 0.32, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color("#fff6c8").multiplyScalar(1.4), fog: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  private snowK = 0;
  /** snow = 1 turns the motes into falling snowflakes (snowfield) */
  update(t: number, center: THREE.Vector3, snow = 0, dt = 0.016) {
    this.snowK += (snow - this.snowK) * Math.min(1, dt * 1.5);
    const sk = this.snowK, mat = this.points.material as THREE.PointsMaterial;
    mat.color.setRGB(1.4, 1.38 - sk * 0.02, 1.12 + sk * 0.3);
    mat.blending = sk > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    mat.size = 0.32 - sk * 0.08;
    const p = this.points.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.N; i++) {
      const b = i * 4, ph = this.base[b + 3];
      // wrap each mote into a 36 m box around the player
      const wx = ((((this.base[b] + Math.sin(t * 0.3 + ph) * 2 - center.x) % 36) + 54) % 36) - 18 + center.x;
      const wz = ((((this.base[b + 2] + Math.cos(t * 0.25 + ph) * 2 - center.z) % 36) + 54) % 36) - 18 + center.z;
      const float = this.base[b + 1] + Math.sin(t * 0.9 + ph * 2) * 0.4;
      const fall = ((((this.base[b + 1] * 2 - t * 1.3 - ph) % 9) + 9) % 9) + 0.1;
      const wy = groundH(wx, wz) + float + (fall - float) * sk;
      p.setXYZ(i, wx, wy, wz);
    }
    p.needsUpdate = true;
  }
}

/** grass, flowers and reeds; k scales every count (quality setting) */
export function buildNature(scene: THREE.Scene, k = 1) {
  const grass = swayMat(1), flower = swayMat(1.4), reed = swayMat(0.8);
  const list: THREE.InstancedMesh[] = [];
  // the forest is split in halves so the half behind the camera is skipped
  const forestN: Box = { x0: -76, x1: 76, z0: -122, z1: -28, reg: 0 }, forestS: Box = { x0: -76, x1: 76, z0: -28, z1: 64, reg: 0, dense: true };
  for (const [b, f] of [[forestN, 0.45], [forestS, 0.6]] as const) {
    list.push(
      scatter(tuftGeo("#5e9e3a", "#b6e070"), grass, 2600 * f * k, 21 + b.z0, 0.9, 1.5, 6, b),
      scatter(tuftGeo("#6aa83e", "#d4e889"), grass, 1200 * f * k, 22 + b.z0, 0.8, 1.3, 4, b),
      scatter(flowerGeo("#ffffff"), flower, 260 * f * k, 31 + b.z0, 0.9, 1.3, 5, b),
      scatter(flowerGeo("#ff8fb1"), flower, 220 * f * k, 32 + b.z0, 0.9, 1.3, 5, b),
      scatter(flowerGeo("#9fb6ff"), flower, 180 * f * k, 33 + b.z0, 0.9, 1.3, 5, b),
      scatter(flowerGeo("#ffd34d"), flower, 200 * f * k, 34 + b.z0, 0.9, 1.3, 5, b),
    );
  }
  const swamp: Box = { x0: -132, x1: -76, z0: -122, z1: 64, reg: 1 };
  list.push(
    scatter(tuftGeo("#3f6b36", "#8aa860"), grass, 1500 * k, 41, 1.0, 1.7, 6, swamp),
    scatter(tuftGeo("#5a6f3a", "#b9b878", 1.8), reed, 700 * k, 42, 1.0, 1.6, 7, swamp),
    scatter(flowerGeo("#e6f0ff"), flower, 160 * k, 43, 0.9, 1.2, 4, swamp),
  );
  const plateau: Box = { x0: 76, x1: 132, z0: -122, z1: 64, reg: 2 };
  list.push(
    scatter(tuftGeo("#9c8a4a", "#e0cf86"), grass, 900 * k, 51, 0.8, 1.3, 5, plateau),
    scatter(flowerGeo("#ff7a3a"), flower, 120 * k, 52, 0.8, 1.1, 3, plateau),
  );
  const snow: Box = { x0: -132, x1: 132, z0: -206, z1: -124, reg: 3 };
  list.push(scatter(tuftGeo("#8fa0a8", "#e8f0f4"), grass, 600 * k, 61, 0.7, 1.1, 4, snow));
  for (const m of list) { m.receiveShadow = false; scene.add(m); }
}
