import * as THREE from "three";

export const START = { x: 0, z: 49 };
export const HOME = { x: 0, z: 40 };
/** the ruined tower and its guardian, in the north-west of the forest */
export const ARENA = { x: -46, z: -82, r: 15 };
export const TOWER = { x: -46, z: -103, r: 5, base: 4, h: 14 };
/** the village plaza and the castle behind it, in the middle of the map */
export const TOWN = { x: 0, z: -46, r: 20 };
export const CASTLE = { x: 0, z: -82, r: 13 };
/** inside the village or the castle: no monsters here */
export function inTown(x: number, z: number) {
  return Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 6 || (Math.abs(x - CASTLE.x) < CASTLE.r + 4 && z < CASTLE.z + CASTLE.r + 6 && z > CASTLE.z - CASTLE.r - 4);
}
/** the old castle in the snowfield where the second boss waits */
export const RUINS = { x: 0, z: -178, r: 15, y: 7.4 };
export const FORD_X = 54;
export const WATER_Y = -11;
export const SWAMP_Y = -0.75;
export const PLATEAU = 4;
export const BOUNDS = { x0: -72, x1: 72, z0: -116, z1: 56 };
export const WIND = [
  {name:'표류 해안',x:4,z:38}, {name:'푸른샘 마을',x:6,z:-34},
  {name:'숲의 갈림길',x:-32,z:-62},
];

/** gaps in the ridges between regions */
export const PASS = { west: { x: -77, z: 8 }, east: { x: 77, z: -24 }, north: { x: 24, z: -122 } };
export const LAKES = [
  { x: -102, z: -18, r: 15 }, { x: -114, z: 26, r: 9 }, { x: -94, z: -72, r: 12 }, { x: -120, z: -56, r: 8 }, { x: -96, z: 40, r: 7 },
];
export const MESAS = [
  { x: 102, z: -62, r: 7 }, { x: 118, z: -6, r: 6 }, { x: 94, z: 12, r: 4.5 }, { x: 120, z: -100, r: 8 }, { x: 94, z: -108, r: 5 }, { x: 122, z: 36, r: 6 },
];

export type RegionId = 0 | 1 | 2 | 3;
export const REGIONS = [
  { id: 0, name: "아르카디아", diff: "쉬움", color: "#7bd16a", lv: [1, 3] },
  { id: 1, name: "안개 호수와 습지", diff: "보통", color: "#5fc6c9", lv: [4, 7] },
  { id: 2, name: "붉은 바위 고원", diff: "어려움", color: "#ff8a4c", lv: [8, 11] },
  { id: 3, name: "북쪽 설원과 옛 성터", diff: "가장 어려움", color: "#b9a6ff", lv: [12, 15] },
] as const;

export function regionAt(x: number, z: number): RegionId {
  if (z < -122) return 3;
  if (x < -77) return 1;
  if (x > 77) return 2;
  return 0;
}

const X0 = -156, X1 = 156, Z0 = -234, Z1 = 87, CELL = 1.5;
const NX = Math.round((X1 - X0) / CELL), NZ = Math.round((Z1 - Z0) / CELL);

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function smooth(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export const canyonZ = (x: number) => -12 + 3.2 * Math.sin(x * 0.045);

export const PATHS: number[][][] = [
  [[0, 34], [0, 6], [0, -3]],
  [[0, -21], [0, -68]],
  [[2, 30], [18, 22], [36, 12], [50, 6], [54, -2], [54, -20], [44, -36], [24, -44], [8, -46]],
  // village to the ruined tower
  [[-6, -62], [-24, -63], [-46, -67]],
  // west to the swamp
  [[-3, 32], [-24, 22], [-50, 12], [-77, 8], [-96, 2], [-112, -6], [-110, -40], [-100, -96]],
  // east to the plateau
  [[54, -20], [77, -24], [98, -30], [108, -48], [106, -84], [110, -112]],
  // north past the tower to the old castle
  [[8, -62], [24, -64], [24, -98], [24, -112], [24, -126], [14, -146], [4, -160]],
];

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
export function pathDist(x: number, z: number) {
  let d = 1e9;
  for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]));
  return d;
}

/** canyon profile at x: floor half width, wall width, ford factor */
export function canyonAt(x: number) {
  const ford = 1 - smooth(5, 28, Math.abs(x - FORD_X));
  const narrow = 1 - smooth(4, 22, Math.abs(x));
  return { ford, hw: lerp(lerp(5.5, 2.0, narrow), 4.5, ford), wall: lerp(1.4, 12, ford) };
}

const gap = (v: number, c: number) => smooth(6, 11, Math.abs(v - c));

/** how far into a mountain (0 = walkable land) */
export function mountainAmt(x: number, z: number) {
  if(x>450)return Math.max(0,Math.hypot(x-Math.round(x/900)*900,z)-53);
  const outer = Math.max(Math.abs(x) - 144, z - 68, -z - 212, 0);
  const ridgeW = z > -126 ? Math.max(0, 7 - Math.abs(x - PASS.west.x)) * gap(z, PASS.west.z) : 0;
  const ridgeE = z > -126 ? Math.max(0, 7 - Math.abs(x - PASS.east.x)) * gap(z, PASS.east.z) : 0;
  const ridgeN = Math.max(0, 7 - Math.abs(z - PASS.north.z)) * gap(x, PASS.north.x);
  return Math.max(outer, ridgeW, ridgeE, ridgeN);
}

function rawH(x: number, z: number) {
  let h = 0.7 * Math.sin(x * 0.07 + 1.3) * Math.cos(z * 0.06) + 0.45 * Math.sin(x * 0.13 + z * 0.11) + 0.25 * Math.cos(x * 0.23 - z * 0.19);
  h += smooth(-20, -48, z) * PLATEAU;
  // snowfield climbs a little higher
  h += smooth(-124, -146, z) * 3;
  // swamp: low and soggy with lakes
  const sw = smooth(-80, -92, x) * (1 - smooth(-118, -126, z));
  if (sw > 0) {
    let s = 0.25 + 0.35 * Math.sin(x * 0.21) * Math.cos(z * 0.17);
    for (const l of LAKES) s = lerp(s, -2.1, 1 - smooth(l.r * 0.55, l.r, Math.hypot(x - l.x, z - l.z)));
    h = lerp(h, s, sw);
  }
  // red plateau: raised land with steep flat-topped mesas
  const pl = smooth(80, 98, x) * (1 - smooth(-118, -126, z));
  if (pl > 0) {
    h += pl * 6;
    for (const m of MESAS) h += pl * 8 * (1 - smooth(m.r, m.r + 2.4, Math.hypot(x - m.x, z - m.z)));
  }
  h = lerp(0.2, h, smooth(11, 17, Math.hypot(x - START.x, z - 38)));
  h = lerp(PLATEAU, h, smooth(17, 23, Math.hypot(x - ARENA.x, z - ARENA.z)));
  h = lerp(PLATEAU, h, smooth(TOWN.r + 2, TOWN.r + 9, Math.hypot(x - TOWN.x, z - TOWN.z)));
  h = lerp(PLATEAU, h, smooth(CASTLE.r + 4, CASTLE.r + 10, Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z))));
  h = lerp(PLATEAU, h, smooth(11, 16, Math.hypot(x - TOWER.x, z - TOWER.z)));
  h = lerp(RUINS.y, h, smooth(RUINS.r + 3, RUINS.r + 10, Math.hypot(x - RUINS.x, z - RUINS.z)));
  const m = Math.min(14, mountainAmt(x, z));
  if (m > 0) h += m * 1.4 + m * m * 0.075 + 2.5 * Math.abs(Math.sin(x * 0.11) * Math.cos(z * 0.09)) * Math.min(1, m / 4);
  const c = canyonAt(x);
  const d = Math.abs(z - canyonZ(x));
  const floorY = lerp(-11.6, h - 1.2, c.ford);
  const k = (1 - smooth(c.hw, c.hw + c.wall, d)) * (1 - smooth(68, 76, Math.abs(x)));
  h = lerp(h, floorY, k);
  if (c.ford > 0.3 && k > 0.1) h += 0.3 * Math.sin(x * 1.3) * Math.cos(z * 1.1) * c.ford;
  h=lerp(h,.2,(1-smooth(2.5,5,Math.abs(x)))*(1-smooth(9,15,Math.abs(z+12))));
  if(z< -14 && z> -37)h=lerp(h,.2+3.8*smooth(-14,-23,z),(1-smooth(3.4,8,Math.abs(x)))*smooth(-14,-18,z));
  if(z>41)h=lerp(h,.3-.045*(z-45)-smooth(54,65,z)*3,smooth(41,46,z));
  return h;
}

const H = new Float32Array((NX + 1) * (NZ + 1));
for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) H[j * (NX + 1) + i] = rawH(X0 + i * CELL, Z0 + j * CELL);
const hAt = (i: number, j: number) => H[clamp(j, 0, NZ) * (NX + 1) + clamp(i, 0, NX)];

/** height of the rendered terrain surface (same triangles as the mesh) */
export function groundH(x: number, z: number) {
  if(x>450){
    const i=Math.round(x/900),u=x-i*900,r=Math.hypot(u,z);
    const relief=i===6?5*smooth(15,3,z)-3*smooth(-5,-23,z):i===7?6*smooth(34,14,z)-4*smooth(0,-22,z):i===8?1.8*Math.cos(u*.18)*smooth(-12,8,z):0;
    return relief+1+Math.sin(u*.14+i)*Math.cos(z*.13)*.85+Math.sin(z*.17+u*.08)*.45+smooth(14,45,-z)*2-smooth(54,64,r)*6;
  }
  const fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
  const i = Math.floor(fx), j = Math.floor(fz);
  const u = fx - i, v = fz - j;
  const h00 = hAt(i, j), h10 = hAt(i + 1, j), h01 = hAt(i, j + 1), h11 = hAt(i + 1, j + 1);
  if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

const C = (hex: string) => new THREE.Color(hex);
const P = {
  grassA: C("#76ad45"), grassB: C("#94c856"), grassN: C("#a9c75e"), dirt: C("#c9a571"), dirtB: C("#d8b982"), stone: C("#c9c0ad"),
  sand: C("#cdbd8b"), bandA: C("#c08f66"), bandB: C("#a77452"), mtn: C("#96939e"), mtnB: C("#86838f"), peak: C("#eef2f7"),
  swampA: C("#56763f"), swampB: C("#6b8b4a"), mud: C("#5a573a"), swampRock: C("#6d6a5c"),
  redA: C("#c97a4c"), redB: C("#dc9564"), dry: C("#b8a25c"), redRockA: C("#a7533a"), redRockB: C("#c46c46"),
  snowA: C("#eef3f8"), snowB: C("#dbe4ee"), snowRock: C("#8a909c"), snowPath: C("#c9d1db"),
};
const tc = new THREE.Color(), tc2 = new THREE.Color();

function noise(x: number, z: number) {
  return Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.25 + Math.sin(x * 0.31 + z * 0.23) * 0.25 + 0.5;
}

/** ground colour for a spot; g is the slope (rise per metre) */
export function colorAt(x: number, z: number, h: number, g: number, out: THREE.Color) {
  const n = noise(x, z), n2 = Math.sin(x * 0.13 + 2) * Math.cos(z * 0.11) * 0.5 + 0.5;
  const rock = smooth(0.75, 1.15, g);
  const mtn = mountainAmt(x, z);
  const band = Math.floor((h + 30) / 1.6) % 2;
  // forest
  out.copy(P.grassA).lerp(P.grassB, n).lerp(P.grassN, smooth(-18, -32, z) * 0.7);
  tc.copy(band ? P.bandA : P.bandB);
  if (mtn > 1) tc.copy(n > 0.5 ? P.mtn : P.mtnB);
  out.lerp(tc, rock);
  // swamp
  const ws = smooth(-74, -84, x);
  if (ws > 0) {
    tc2.copy(P.swampA).lerp(P.swampB, n).lerp(P.mud, smooth(-0.1, -0.9, h)).lerp(P.swampRock, rock);
    out.lerp(tc2, ws);
  }
  // plateau
  const wp = smooth(74, 84, x);
  if (wp > 0) {
    tc2.copy(P.redA).lerp(P.redB, n).lerp(P.dry, smooth(0.55, 0.85, n2) * 0.8).lerp(band ? P.redRockA : P.redRockB, rock);
    out.lerp(tc2, wp);
  }
  // snow
  const wn = smooth(-116, -128, z);
  if (wn > 0) {
    tc2.copy(P.snowA).lerp(P.snowB, n).lerp(P.snowRock, rock * 0.9);
    out.lerp(tc2, wn);
  }
  if (mtn > 1 && h > 15 && rock < 0.9) out.lerp(P.peak, 0.85);
  if (h < -10.2) out.copy(P.sand).lerp(P.dirtB, n * 0.4);
  // paths and plazas
  const pd = pathDist(x, z), pw = (1 - smooth(1.1, 2.3, pd)) * (1 - rock);
  if (pw > 0) out.lerp(wn > 0.5 ? P.snowPath : tc.copy(P.dirt).lerp(P.dirtB, n), pw * (wp > 0.5 ? 0.5 : 0.9));
  const ar = Math.max(1 - smooth(ARENA.r - 1, ARENA.r + 1, Math.hypot(x - ARENA.x, z - ARENA.z)), 1 - smooth(RUINS.r - 1, RUINS.r + 1, Math.hypot(x - RUINS.x, z - RUINS.z)));
  if (ar > 0) out.lerp(tc.copy(P.stone).multiplyScalar(0.92 + n * 0.12), ar);
  // cobbled plaza and castle yard
  const tw = Math.max(1 - smooth(TOWN.r * 0.45, TOWN.r * 0.55, Math.hypot(x - TOWN.x, z - TOWN.z)), 1 - smooth(CASTLE.r - 1, CASTLE.r + 1, Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z))));
  if (tw > 0) out.lerp(tc.copy(P.dirtB).lerp(P.stone, 0.55).multiplyScalar(0.92 + n * 0.12), tw);
  if(z>39)out.lerp(P.sand,smooth(39,46,z));
  return out;
}

/** grainy detail texture multiplied over the vertex colours */
function detailTexture() {
  const S = 128, c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d")!, img = x.createImageData(S, S);
  const r = rng(99);
  const v = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) v[i] = r();
  // blur a little twice for soft grain plus a sharp speckle
  for (let i = 0; i < S * S; i++) {
    const px = i % S, py = (i / S) | 0;
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += v[((py + dy + S) % S) * S + ((px + dx + S) % S)];
    const g = 0.86 + (s / 9 - 0.5) * 0.35 + (v[i] - 0.5) * 0.12;
    const b = Math.round(clamp(g, 0, 1) * 255);
    img.data.set([b, b, b, 255], i * 4);
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildTerrain(detail = true) {
  const W = NX + 1, n = W * (NZ + 1);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const c = new THREE.Color();
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const k = j * W + i, x = X0 + i * CELL, z = Z0 + j * CELL, h = hAt(i, j);
      pos.set([x, h, z], k * 3);
      uv.set([x / 5, z / 5], k * 2);
      const gx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * CELL), gz = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * CELL);
      colorAt(x, z, h, Math.hypot(gx, gz), c);
      // tiny per-vertex jitter so large fields do not look flat
      const jit = 0.94 + (Math.abs((i * 73856093) ^ (j * 19349663)) % 1000) / 1000 * 0.1;
      col.set([c.r * jit, c.g * jit, c.b * jit], k * 3);
    }
  const idx = new Uint32Array(NX * NZ * 6);
  let o = 0;
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const a = j * W + i, b = a + 1, d = a + W, e = d + 1;
      // same split as groundH: (i,j)(i,j+1)(i+1,j) and (i+1,j+1)(i+1,j)(i,j+1)
      idx.set([a, d, b, e, b, d], o);
      o += 6;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: detail ? detailTexture() : null }));
  mesh.receiveShadow = true;
  return mesh;
}

export function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function slopeAt(x: number, z: number) {
  return Math.hypot(groundH(x + 0.6, z) - groundH(x - 0.6, z), groundH(x, z + 0.6) - groundH(x, z - 0.6)) / 1.2;
}

export function inLake(x: number, z: number) {
  return regionAt(x, z) === 1 && groundH(x, z) < SWAMP_Y + 0.05;
}

/** tree kinds: 0 pine, 1 round, 2 willow (swamp), 3 flat-top (plateau), 4 snowy pine */
export function treeSpots() {
  const out: { x: number; z: number; kind: number; s: number }[] = [
    { x: -10, z: 29, kind: 0, s: 1 }, { x: 10.5, z: 31, kind: 1, s: 1 }, { x: -12, z: 41, kind: 1, s: 1.05 },
    { x: 12, z: 44, kind: 0, s: 0.95 }, { x: -7, z: 49, kind: 0, s: 1.1 },
  ];
  const r = rng(7);
  for (let n = 0; n < 2400 && out.length < 150; n++) {
    const x = -70 + r() * 140, z = -110 + r() * 172;
    const kind = r() < 0.55 ? 0 : 1, s = 0.8 + r() * 0.5;
    if (Math.hypot(x - START.x, z - 38) < 15) continue;
    if (pathDist(x, z) < 3.2) continue;
    if (Math.abs(x) < 8 && z > -4 && z < 34) continue;
    const c = canyonAt(x);
    if (Math.abs(z - canyonZ(x)) < c.hw + c.wall + 2.5) continue;
    if (Math.hypot(x - ARENA.x, z - ARENA.z) < 24 || Math.hypot(x - TOWER.x, z - TOWER.z) < 15) continue;
    if (inTown(x, z) || Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 10) continue;
    if (mountainAmt(x, z) > 1) continue;
    if (z < -24 && r() < 0.55) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 4)) continue;
    out.push({ x, z, kind, s });
  }
  // new regions
  const r2 = rng(8);
  const want = [0, 75, 45, 80];
  const got = [0, 0, 0, 0];
  for (let n = 0; n < 9000; n++) {
    const x = -128+r2()*256, z = -206+r2()*266;
    const reg = regionAt(x, z);
    const s = 0.8 + r2() * 0.55;
    if (reg === 0 || got[reg] >= want[reg]) continue;
    if (z < -204.6 || mountainAmt(x, z) > 0.6 || pathDist(x, z) < 3.4 || slopeAt(x, z) > 0.55) continue;
    if (reg === 1 && groundH(x, z) < SWAMP_Y + 0.3) continue;
    if (Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r + 9) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < (reg === 2 ? 7 : 4.5))) continue;
    got[reg]++;
    out.push({ x, z, kind: reg === 1 ? 2 : reg === 2 ? 3 : 4, s });
  }
  for(let i=0;i<24;i++) for(const side of [-1,1]){
    const x=side*(134+r2()*8), z=-204+i*11;
    out.push({x,z,kind:z<-122?4:side<0?2:3,s:.8+r2()*.6});
  }
  for(const t of out) if(WIND.some(w=>Math.hypot(w.x-t.x,w.z-t.z)<4)) t.x+=5;
  return out.filter(t=>t.z<43&&Math.hypot(t.x+32,t.z+66)>4&&Math.hypot(t.x+38,t.z+59)>3&&Math.hypot(t.x-23,t.z-28)>2);
}
