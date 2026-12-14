import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const mats = new Map<string, THREE.MeshLambertMaterial>();
export function mat(hex: string) {
  let m = mats.get(hex);
  if (!m) mats.set(hex, (m = new THREE.MeshLambertMaterial({ color: hex })));
  return m;
}
export const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });

const rgeos = new Map<string, THREE.BufferGeometry>();
/** box with softly rounded edges (cached per size) */
export function rbox(w: number, h: number, d: number) {
  const key = `${w},${h},${d}`;
  let g = rgeos.get(key);
  if (!g) rgeos.set(key, (g = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.3)));
  return g;
}
const cgeos = new Map<string, THREE.BufferGeometry>();
function capGeo(r: number, len: number) {
  const key = `${r},${len}`;
  let g = cgeos.get(key);
  if (!g) cgeos.set(key, (g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10)));
  return g;
}
export function cap(r: number, len: number, hex: string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(capGeo(r, len), mat(hex));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
export function ball(r: number, hex: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat(hex));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}

/** push vertices around by a hash of their position, so welded copies move together */
export function jitter(g: THREE.BufferGeometry, amt: number, seed = 1) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = (k: number) => {
      const s = Math.sin(x * 12.9898 * k + y * 78.233 + z * 37.719 + seed * 4.1) * 43758.5453;
      return (s - Math.floor(s)) * 2 - 1;
    };
    p.setXYZ(i, x + h(1) * amt, y + h(2) * amt * 0.7, z + h(3) * amt);
  }
  g.computeVertexNormals();
  return g;
}

/** paint with a vertical gradient (dark at the bottom of the piece, light at the top) */
function shade(g: THREE.BufferGeometry, bot: string, top: string, m?: THREE.Matrix4) {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute("uv");
  geo.computeBoundingBox();
  const b = geo.boundingBox!, p = geo.attributes.position, a = new Float32Array(p.count * 3);
  const c0 = new THREE.Color(bot), c1 = new THREE.Color(top), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(c0).lerp(c1, (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1));
    a.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  if (m) geo.applyMatrix4(m);
  return geo;
}

export function paint(g: THREE.BufferGeometry, hex: string, m?: THREE.Matrix4) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (m) geo.applyMatrix4(m);
  geo.deleteAttribute("uv");
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return geo;
}
const T = (x: number, y: number, z: number, ry = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));

export function box(w: number, h: number, d: number, hex: string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(rbox(w, h, d), mat(hex));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

const TS = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const trunk = (r0: number, r1: number, h: number, bark = "#5f3f26", light = "#946640", m = T(0, h / 2, 0)) =>
  shade(jitter(new THREE.CylinderGeometry(r0, r1, h, 9, 4).toNonIndexed(), 0.03, h), bark, light, m);
const foliage = (g: THREE.BufferGeometry, bot: string, top: string, m: THREE.Matrix4, j = 0.16, seed = 1) =>
  shade(jitter(g.toNonIndexed(), j, seed), bot, top, m);

function pine(snow: boolean) {
  const parts = [trunk(0.2, 0.36, 2.6)];
  const layers = 5;
  for (let i = 0; i < layers; i++) {
    const k = i / (layers - 1), r = 2.1 - k * 1.45, h = 2.0 - k * 0.6, y = 2.0 + i * 0.95;
    parts.push(foliage(new THREE.ConeGeometry(r, h, 10, 2), snow ? "#1f4a3c" : "#24603a", snow ? "#3d7a5e" : "#4f9a52", T(0, y + h / 2, 0, i * 0.7), 0.13, i + 1));
    if (snow) parts.push(foliage(new THREE.ConeGeometry(r * 0.72, h * 0.45, 10, 1), "#dfe9f2", "#ffffff", T(0, y + h * 0.82, 0, i * 0.7), 0.06, i + 9));
  }
  return mergeGeometries(parts)!;
}
function broadleaf() {
  const parts = [trunk(0.22, 0.4, 2.8)];
  const br1 = new THREE.CylinderGeometry(0.08, 0.13, 1.4, 6);
  parts.push(shade(br1, "#5f3f26", "#8a5d3a", TS(0.45, 2.6, 0, 0, 0, -0.8)), shade(br1.clone(), "#5f3f26", "#8a5d3a", TS(-0.4, 2.8, 0.2, 0.3, 0, 0.7)));
  const blobs: [number, number, number, number][] = [[0, 4.1, 0, 1.75], [1.15, 3.6, 0.3, 1.15], [-1.0, 3.8, -0.4, 1.2], [0.3, 4.9, -0.5, 1.15], [-0.3, 3.5, 1.0, 1.05]];
  blobs.forEach(([x, y, z, r], i) => parts.push(foliage(new THREE.IcosahedronGeometry(r, 1), "#3f7f34", "#86c35a", T(x, y, z), r * 0.16, i + 3)));
  return mergeGeometries(parts)!;
}
function willow() {
  const parts = [trunk(0.3, 0.5, 2.4, "#4a3a2a", "#6e5a40")];
  parts.push(foliage(new THREE.IcosahedronGeometry(2.3, 1), "#3e5f3a", "#78985a", TS(0, 3.6, 0, 0, 0, 0, 1, 0.7, 1), 0.3, 5));
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7, rr = 1.6 + (i % 3) * 0.3;
    parts.push(foliage(new THREE.ConeGeometry(0.42, 2.4, 6, 2, true), "#4b7046", "#6f9256", TS(Math.cos(a) * rr, 2.4, Math.sin(a) * rr, Math.PI, 0, 0), 0.08, i + 20));
  }
  return mergeGeometries(parts)!;
}
function flattop() {
  const parts = [trunk(0.13, 0.26, 2.2, "#5a3b28", "#7f5638"), shade(new THREE.CylinderGeometry(0.1, 0.14, 1.6, 6), "#5a3b28", "#7f5638", TS(0.45, 2.8, 0, 0, 0, -0.55))];
  parts.push(foliage(new THREE.IcosahedronGeometry(1.9, 1), "#6f7a34", "#a6ad55", TS(0.6, 3.6, 0, 0, 0, 0, 1.25, 0.32, 1.1), 0.18, 7));
  parts.push(foliage(new THREE.IcosahedronGeometry(1.1, 1), "#6f7a34", "#a6ad55", TS(-0.5, 3.1, 0.4, 0, 0, 0, 1.2, 0.35, 1.1), 0.12, 8));
  return mergeGeometries(parts)!;
}
export const treeGeos = [pine(false), broadleaf(), willow(), flattop(), pine(true)];
export const stumpGeo = shade(new THREE.CylinderGeometry(0.34, 0.44, 0.5, 9), "#6b4a2f", "#c49a68", T(0, 0.25, 0));
/** a felled tree's height (for chopping hit checks) */
export const TREE_H = [6, 5.5, 4.5, 4, 6.5];

/** lumpy rock shapes */
export const rockGeos = [1, 2, 3].map((s) => jitter(new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), 0.22, s));

/** the character faces +z; its right side is -x */
export type Rig = {
  root: THREE.Group; body: THREE.Group; torso: THREE.Group; head: THREE.Mesh;
  armL: THREE.Group; armR: THREE.Group; elbowL: THREE.Group; elbowR: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; kneeL: THREE.Group; kneeR: THREE.Group;
  cape: THREE.Group; capeTip: THREE.Group;
  /** weapon holders on the torso, placed at the hands each frame */
  wR: THREE.Group; wL: THREE.Group;
};

export const ARM = { x: 0.39, y: 0.6, upper: 0.34, fore: 0.34 };

export type GuardianRig = {
  root: THREE.Group; body: THREE.Group; armL: THREE.Group; armR: THREE.Group; head: THREE.Group;
  eye: THREE.MeshBasicMaterial; core: THREE.MeshBasicMaterial; stone: THREE.MeshLambertMaterial[];
};

export function makeGuardian(colors = ["#a29b8e", "#857d71", "#6f9e4a"], glow = "#5ff0ff"): GuardianRig {
  const stone = colors.map((c) => new THREE.MeshLambertMaterial({ color: c, emissive: "#000000" }));
  const b = (w: number, h: number, d: number, m: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(rbox(w, h, d), stone[m]);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    return mesh;
  };
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 1.5;
  body.add(b(2.3, 1.9, 1.5, 0, 0, 0.9, 0));
  body.add(b(2.5, 0.5, 1.7, 1, 0, 1.9, 0));
  body.add(b(1.0, 0.3, 1.0, 2, -0.7, 2.25, -0.1));
  body.add(b(1.6, 0.6, 1.2, 1, 0, -0.2, 0));
  const eye = new THREE.MeshBasicMaterial({ color: glow });
  const core = new THREE.MeshBasicMaterial({ color: glow });
  const coreM = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), core);
  coreM.position.set(0, 1.0, 0.8);
  body.add(coreM);
  const head = new THREE.Group();
  head.position.set(0, 2.3, 0.3);
  head.add(b(1.0, 0.8, 0.9, 0, 0, 0.3, 0));
  const eyeM = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.05), eye);
  eyeM.position.set(0, 0.35, 0.46);
  head.add(eyeM);
  body.add(head);
  const arm = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 1.55, 1.7, 0);
    g.add(b(0.8, 0.8, 0.8, 1, 0, 0, 0));
    g.add(b(0.7, 1.5, 0.7, 0, 0, -1.0, 0));
    g.add(b(1.05, 0.9, 1.05, 1, 0, -2.0, 0.05));
    g.add(b(0.5, 0.2, 0.6, 2, 0, 0.45, 0));
    body.add(g);
    return g;
  };
  const armL = arm(-1), armR = arm(1);
  body.add(b(0.8, 1.2, 0.8, 1, -0.6, -1.0, 0), b(0.8, 1.2, 0.8, 1, 0.6, -1.0, 0));
  return { root, body, armL, armR, head, eye, core, stone };
}

export function makeCampfire() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const log = box(0.22, 0.22, 1.3, "#7a4f2c", 0, 0.12, 0);
    log.rotation.y = (i * Math.PI) / 4;
    g.add(log);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(box(0.35, 0.25, 0.35, "#9a948a", Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95));
  }
  const flame = new THREE.Group();
  const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 5), new THREE.MeshBasicMaterial({ color: "#ff9d2e" }));
  f1.position.y = 0.6;
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.7, 5), new THREE.MeshBasicMaterial({ color: "#ffe36b" }));
  f2.position.y = 0.5;
  flame.add(f1, f2);
  g.add(flame);
  return { g, flame };
}

export function makePedestal() {
  const g = new THREE.Group();
  g.add(box(1.0, 0.3, 1.0, "#b8b0a0", 0, 0.15, 0), box(0.6, 0.8, 0.6, "#cfc7b6", 0, 0.7, 0), box(0.9, 0.16, 0.9, "#b8b0a0", 0, 1.18, 0));
  return g;
}

export function makeCrystal(size = 0.4) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(size), new THREE.MeshBasicMaterial({ color: "#7af0ff" }));
  m.scale.y = 1.6;
  return m;
}

export function makeChest() {
  const g = new THREE.Group();
  g.add(box(1.2, 0.6, 0.8, "#9a6232", 0, 0.3, 0), box(1.26, 0.1, 0.86, "#e2b84a", 0, 0.3, 0));
  const lid = new THREE.Group();
  lid.position.set(0, 0.6, -0.4);
  lid.add(box(1.2, 0.3, 0.8, "#a86c38", 0, 0.15, 0.4), box(0.2, 0.2, 0.1, "#e2b84a", 0, 0.05, 0.82));
  g.add(lid);
  return { g, lid };
}

export const PIECE_SIZE = {
  floor: { w: 2, h: 0.3, d: 2 },
  plank: { w: 2, h: 0.22, d: 1.6 },
  wall: { w: 2, h: 2.5, d: 0.24 },
};

export function makePiece(type: "floor" | "wall" | "plank") {
  const s = PIECE_SIZE[type];
  if (type === "floor") {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) g.add(box(0.48, s.h, 1.96, i % 2 ? "#c48a4f" : "#b77c44", -0.75 + i * 0.5, -s.h / 2, 0));
    return g;
  }
  if (type === "plank") {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) g.add(box(0.46, s.h, 1.6, i % 2 ? "#d39a5a" : "#c48a4f", -0.75 + i * 0.5, -s.h / 2, 0));
    g.add(box(0.12, 0.14, 1.66, "#7a4f2c", -0.9, -s.h - 0.02, 0), box(0.12, 0.14, 1.66, "#7a4f2c", 0.9, -s.h - 0.02, 0));
    return g;
  }
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) g.add(box(1.96, 0.48, s.d, i % 2 ? "#b77c44" : "#a86f3c", 0, 0.25 + i * 0.5, 0));
  g.add(box(0.2, s.h, s.d + 0.08, "#7a4f2c", -0.9, s.h / 2, 0), box(0.2, s.h, s.d + 0.08, "#7a4f2c", 0.9, s.h / 2, 0));
  return g;
}

export function makeSky() {
  const geo = new THREE.SphereGeometry(650, 32, 16);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const top = new THREE.Color("#3f97df"), mid = new THREE.Color("#8cc8ef"), hor = new THREE.Color("#e4f3fa"), low = new THREE.Color("#c9dfe8");
  const sun = new THREE.Vector3(0.45, 0.8, 0.3).normalize(), v = new THREE.Vector3(), glow = new THREE.Color("#fff3d6");
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 650;
    if (y < 0) c.copy(hor).lerp(low, Math.min(1, -y * 4));
    else c.copy(hor).lerp(mid, Math.min(1, y * 3.2)).lerp(top, Math.max(0, (y - 0.3) / 0.7) ** 0.8);
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    c.lerp(glow, Math.max(0, v.dot(sun)) ** 6 * 0.6);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  // sun disc with a soft halo
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const x = cv.getContext("2d")!, grd = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,245,1)");
  grd.addColorStop(0.12, "rgba(255,250,225,1)");
  grd.addColorStop(0.2, "rgba(255,236,190,0.55)");
  grd.addColorStop(1, "rgba(255,230,180,0)");
  x.fillStyle = grd;
  x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true }));
  disc.position.copy(sun).multiplyScalar(600);
  disc.scale.setScalar(150);
  g.add(disc);
  g.renderOrder = -2;
  return g;
}

export function makeClouds() {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff", fog: false, transparent: true, opacity: 0.94, emissive: "#c8d6e6", emissiveIntensity: 0.55 });
  const puff = [0, 1, 2, 3].map((k) => jitter(new THREE.IcosahedronGeometry(1, 2).toNonIndexed(), 0.08, k));
  for (let i = 0; i < 18; i++) {
    const c = new THREE.Group();
    const n = 4 + (i % 3);
    for (let k = 0; k < n; k++) {
      const r = 9 + ((k * 7 + i) % 5) * 2.5;
      const p = new THREE.Mesh(puff[k % 4], m);
      p.renderOrder = -1;
      p.position.set(k * 11 - n * 5, Math.sin(k * 1.7 + i) * 3 + (k % 2) * 3, ((k * 5 + i) % 3) * 4 - 4);
      p.scale.set(r, r * 0.55, r * 0.8);
      c.add(p);
    }
    const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.12;
    c.position.set(Math.cos(a) * (330 + (i % 3) * 70), 115 + (i % 4) * 20, Math.sin(a) * (330 + (i % 3) * 70));
    c.lookAt(0, c.position.y, 0);
    g.add(c);
  }
  return g;
}

/** the distant next region: floating island with a spire, beyond the northern mist */
export function makeNextRegion() {
  const g = new THREE.Group();
  const M = (c: string) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, fog: false, emissive: "#6d7f9a", emissiveIntensity: 0.35 });
  const island = (x: number, y: number, z: number, r: number) => {
    const i = new THREE.Group();
    const under = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.1, 8), M("#a99a8f"));
    under.rotation.x = Math.PI;
    under.position.y = -r * 0.55;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.95, 3, 8), M("#9ccf7a"));
    i.add(under, top);
    i.position.set(x, y, z);
    g.add(i);
    return i;
  };
  const main = island(0, 48, -330, 48);
  for (let k = 0; k < 9; k++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(4, 10, 6), M("#5d9e6a"));
    t.position.set(Math.cos(k * 1.7) * 30, 6, Math.sin(k * 1.7) * 30);
    main.add(t);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(3, 7, 46, 6), M("#eae4f2"));
  spire.position.set(0, 24, 0);
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(6), new THREE.MeshBasicMaterial({ color: "#c79bff", fog: false }));
  tip.position.set(0, 54, 0);
  tip.scale.y = 1.6;
  main.add(spire, tip);
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(8, 60), new THREE.MeshBasicMaterial({ color: "#e6f6ff", transparent: true, opacity: 0.8, fog: false }));
  fall.position.set(20, -28, 44);
  main.add(fall);
  island(-90, 30, -300, 18);
  island(95, 62, -350, 22);
  return { g, tip };
}

export function makeMist() {
  const cv = document.createElement("canvas");
  cv.width = 4;
  cv.height = 128;
  const ctx = cv.getContext("2d")!;
  const grd = ctx.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, "rgba(232,240,248,0)");
  grd.addColorStop(0.45, "rgba(232,240,248,0.85)");
  grd.addColorStop(1, "rgba(232,240,248,1)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 190), m);
  mesh.position.set(0, 65, -262);
  return { mesh, m };
}
