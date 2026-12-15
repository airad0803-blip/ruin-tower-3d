import * as THREE from "three";
import { ARENA, BOUNDS, HOME, RUINS, SWAMP_Y, TOWER, WATER_Y, buildTerrain, inTown, groundH, mountainAmt, pathDist, regionAt, rng, treeSpots } from "./terrain";
import { Physics, makeBox, type Circle } from "./physics";
import * as M from "./models";
import { makeWaterMat } from "./water";
import { PEDESTAL } from "./town";
import type { Quality } from "./quality";

export type Tree = { id: number; x: number; z: number; kind: number; mesh: THREE.Mesh; stump: THREE.Mesh; col: Circle; hits: number; down: boolean; fall: number; fallDir: number; shake: number };

export function buildWorld(scene: THREE.Scene, phys: Physics, q: Quality) {
  const sky = M.makeSky();
  scene.add(sky, buildTerrain(q.detail));
  const clouds = M.makeClouds();
  scene.add(clouds);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(150, 34, 1, 1), makeWaterMat("#1f6f9c", "#3fa6cf"));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_Y, -12);
  scene.add(water);
  const swamp = new THREE.Mesh(new THREE.PlaneGeometry(58, 190), makeWaterMat("#24463f", "#3f6d5f", 0.9));
  swamp.rotation.x = -Math.PI / 2;
  swamp.position.set(-104, SWAMP_Y, -28);
  scene.add(swamp);

  const sea=new THREE.Mesh(new THREE.PlaneGeometry(380,160),makeWaterMat('#16758a','#65e1df'));
  sea.rotation.x=-Math.PI/2;sea.position.set(0,-.06,124);scene.add(sea);
  for(let n=0;n<31;n++)scene.add(M.box(4.55,.16,.59,n%3?'#ad7950':'#96643d',0,.14,-3-n*.58));
  for(const side of [-1,1])for(let n=0;n<8;n++){
    const post=M.box(.24,1.4,.24,'#83512e',side*2.25,.73,-3-n*2.5);scene.add(post);
    if(n<7)scene.add(M.box(.15,.17,2.6,'#a17446',side*2.25,1.25,-4.25-n*2.5));
  }
  // trees
  const trees: Tree[] = treeSpots().map((t, id) => {
    const y = groundH(t.x, t.z);
    const mesh = new THREE.Mesh(M.treeGeos[t.kind], M.treeMat);
    mesh.position.set(t.x, y - 0.1, t.z);
    mesh.scale.setScalar(t.s);
    mesh.rotation.y = id * 2.3;
    mesh.castShadow = true;
    const stump = new THREE.Mesh(M.stumpGeo, M.treeMat);
    stump.position.copy(mesh.position);
    stump.visible = false;
    scene.add(mesh, stump);
    const col: Circle = { x: t.x, z: t.z, r: 0.5 * t.s, y0: y - 1, y1: y + 7, walk: false, on: true };
    phys.circles.add(col);
    return { id, x: t.x, z: t.z, kind: t.kind, mesh, stump, col, hits: 0, down: false, fall: 0, fallDir: 0, shake: 0 };
  });

  // lumpy rocks, coloured by region, drawn as a few instanced batches
  const rocks: THREE.Vector3[] = [];
  const slots:{batch:THREE.InstancedMesh;slot:number;matrix:THREE.Matrix4}[]=[];
  const hidden=new THREE.Matrix4().makeScale(0,0,0);
  function showRock(index:number,visible:boolean){
    const ref=slots[index];if(!ref)return;
    ref.batch.setMatrixAt(ref.slot,visible?ref.matrix:hidden);
    ref.batch.instanceMatrix.needsUpdate=true;
  }
  const rockCol = [["#a7a196", "#b9b3a6"], ["#6f6c5e", "#7d7a69"], ["#b0603f", "#c77a52"], ["#9aa1ad", "#b5bcc7"]];
  const r = rng(11);
  const rockMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const batches = M.rockGeos.map((g) => new THREE.InstancedMesh(g, rockMat, 160));
  const counts = batches.map(() => 0);
  const mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(), sc = new THREE.Vector3(), v = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < 1400 && counts.reduce((a, b) => a + b) < 470; i++) {
    const x = BOUNDS.x0 + r() * (BOUNDS.x1 - BOUNDS.x0), z = BOUNDS.z0 + r() * (BOUNDS.z1 - BOUNDS.z0), s = 0.4 + r() * 1.2;
    if (Math.hypot(x - HOME.x, z - HOME.z) < 9 || Math.hypot(x - ARENA.x, z - ARENA.z) < 17 || Math.hypot(x - RUINS.x, z - RUINS.z) < RUINS.r + 3 || Math.abs(x) < 5 && z > -60 || inTown(x, z)) continue;
    if (z>43||Math.hypot(x+32,z+66)<4||Math.hypot(x+38,z+59)<3||pathDist(x, z) < 2.2 || mountainAmt(x, z) > 2) continue;
    const reg = regionAt(x, z), b = i % batches.length;
    if (counts[b] >= 160) continue;
    const big = reg === 2 && r() < 0.3 ? 1.8 : 1;
    mtx.compose(v.set(x, groundH(x, z) + s * 0.25 * big, z), quat.setFromEuler(eul.set(r() * 3, r() * 3, r() * 3)), sc.set(s * big, s * (0.6 + r() * 0.5) * big, s * big));
    rocks.push(v.clone());slots.push({batch:batches[b],slot:counts[b],matrix:mtx.clone()});
    batches[b].setMatrixAt(counts[b], mtx);
    batches[b].setColorAt(counts[b], col.set(rockCol[reg][i % 2]).multiplyScalar(0.9 + r() * 0.2));
    counts[b]++;
  }
  batches.forEach((b, i) => {
    b.count = counts[i];
    b.castShadow = b.receiveShadow = true;
    b.computeBoundingSphere();
    scene.add(b);
  });

  // home: campfire + pedestal
  const fire = M.makeCampfire();
  const hy = groundH(HOME.x, HOME.z);
  fire.g.position.set(HOME.x, hy, HOME.z);
  const fireLight = new THREE.PointLight("#ffa040", 6, 14, 1.6);
  fireLight.position.set(HOME.x, hy + 1.4, HOME.z);
  const pedestal = M.makePedestal();
  pedestal.position.set(PEDESTAL.x, groundH(PEDESTAL.x, PEDESTAL.z), PEDESTAL.z);
  phys.boxes.add(makeBox(PEDESTAL.x, PEDESTAL.z, 0.5, 0.5, 0, pedestal.position.y - 1, pedestal.position.y + 1.26, false));
  const homeCrystal = M.makeCrystal(0.35);
  homeCrystal.position.set(PEDESTAL.x, pedestal.position.y + 1.8, PEDESTAL.z);
  homeCrystal.visible = false;
  scene.add(fire.g, fireLight, pedestal, homeCrystal);
  // small tent so the start reads as home
  const tent = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.6, 4), M.mat("#e98b55"));
  tent.position.set(HOME.x - 5, groundH(HOME.x - 5, HOME.z + 3) + 1.3, HOME.z + 3);
  tent.rotation.y = Math.PI / 4;
  tent.castShadow = true;
  scene.add(tent);
  phys.circles.add({ x: tent.position.x, z: tent.position.z, r: 1.5, y0: -5, y1: tent.position.y + 1.3, walk: false, on: true });

  // tower
  const tb = TOWER.base, top = tb + TOWER.h;
  const tower = new THREE.Group();
  const bands = 4;
  for (let i = 0; i < bands; i++) {
    const h = TOWER.h / bands;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(TOWER.r - i * 0.05, TOWER.r + 0.3 - i * 0.05, h, 10), M.mat(i % 2 ? "#8f8577" : "#a3978a"));
    m.position.y = tb + h * (i + 0.5);
    m.castShadow = m.receiveShadow = true;
    tower.add(m);
  }
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(TOWER.r + 0.4, TOWER.r + 0.2, 0.5, 10), M.mat("#7c7366"));
  lip.position.y = top - 0.25;
  tower.add(lip);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3, mo = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.3), M.mat("#6f9e4a"));
    mo.position.set(Math.cos(a) * (TOWER.r + 0.2), tb + 2 + (i % 3) * 3.5, Math.sin(a) * (TOWER.r + 0.2));
    mo.rotation.y = -a + Math.PI / 2;
    tower.add(mo);
  }
  tower.position.set(TOWER.x, 0, TOWER.z);
  scene.add(tower);
  phys.circles.add({ x: TOWER.x, z: TOWER.z, r: TOWER.r, y0: tb - 2, y1: top, walk: true, on: true });

  // ruined battlement on the south side of the top (north stays open for the view)
  const rr = rng(5);
  for (let a = 0.15; a < 2.3; a += 0.36) {
    const hgt = 1.5 + rr() * (a > 0.8 && a < 1.9 ? 9 : 3);
    const cx = TOWER.x + Math.cos(a) * (TOWER.r - 0.4), cz = TOWER.z + Math.sin(a) * (TOWER.r - 0.4);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, hgt, 1.9), M.mat(rr() > 0.5 ? "#a3978a" : "#958a7c"));
    m.position.set(cx, top + hgt / 2, cz);
    m.rotation.y = -a;
    m.castShadow = true;
    scene.add(m);
    phys.boxes.add(makeBox(cx, cz, 0.4, 0.95, -a, top, top + hgt));
  }
  // spiral stair: 31 steps up the outside
  const a0 = Math.PI / 2 + 0.25;
  for (let i = 0; i < 31; i++) {
    const a = a0 + i * 0.25, y1 = tb + 0.45 * (i + 1);
    const cx = TOWER.x + Math.cos(a) * 6.3, cz = TOWER.z + Math.sin(a) * 6.3;
    const y0 = i < 2 ? tb - 1 : y1 - 0.55;
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.6, y1 - y0, 1.9), M.mat(i % 2 ? "#b4aa9a" : "#a69c8c"));
    m.position.set(cx, (y0 + y1) / 2, cz);
    m.rotation.y = -a;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    phys.boxes.add(makeBox(cx, cz, 1.3, 0.95, -a, y0, y1));
  }
  // beacon crystal floating above the tower: visible from the start clearing
  const beacon = M.makeCrystal(1.1);
  beacon.position.set(TOWER.x - 1.5, top + 11, TOWER.z + 1);
  scene.add(beacon);

  // seal around the tower until the guardian falls
  const sealMat = new THREE.MeshBasicMaterial({ color: "#6fe6ff", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 22, 24, 1, true), sealMat);
  seal.position.set(TOWER.x, tb + 11, TOWER.z);
  scene.add(seal);
  const sealCol: Circle = { x: TOWER.x, z: TOWER.z, r: 8.6, y0: tb - 4, y1: tb + 30, walk: false, on: true, noCam: true };
  phys.circles.add(sealCol);

  // arena: broken pillars ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    if (Math.abs(Math.sin(a) - 1) < 0.2) continue;
    const px = ARENA.x + Math.cos(a) * (ARENA.r + 1), pz = ARENA.z + Math.sin(a) * (ARENA.r + 1);
    const h = 2 + ((i * 7) % 5);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, h, 6), M.mat("#b2a898"));
    m.position.set(px, groundH(px, pz) + h / 2, pz);
    m.castShadow = true;
    scene.add(m);
    phys.circles.add({ x: px, z: pz, r: 0.9, y0: -10, y1: m.position.y + h / 2, walk: true, on: true });
  }

  // chest on top
  const chest = M.makeChest();
  chest.g.position.set(TOWER.x - 1, top, TOWER.z - 2);
  chest.g.rotation.y = Math.PI;
  scene.add(chest.g);

  const next = M.makeNextRegion();
  scene.add(next.g);
  const mist = M.makeMist();
  scene.add(mist.mesh);

  const ruins = buildRuins(scene, phys);

  return { sky, swamp, ruins, rocks, showRock, trees, clouds, water, fire, fireLight, pedestal, homeCrystal, beacon, seal, sealMat, sealCol, chest, next, mist };
}
export type World = ReturnType<typeof buildWorld>;

/** the old castle: broken snowy walls in a ring, a gate to the south and four towers */
function buildRuins(scene: THREE.Scene, phys: Physics) {
  const R = RUINS.r + 2.5, y = RUINS.y, rr = rng(31);
  const stone = ["#8e96a3", "#a2a9b4", "#7d8592"];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    // gate faces +z (the way in from the snowfield path)
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.28) continue;
    const broken = rr() < 0.3;
    const h = broken ? 1 + rr() * 1.4 : 3.2 + rr() * 1.8;
    const cx = RUINS.x + Math.cos(a) * R, cz = RUINS.z + Math.sin(a) * R, w = (2 * Math.PI * R) / 28 + 0.15;
    const g = groundH(cx, cz);
    const m = new THREE.Mesh(M.rbox(1.4, h + (g - y) + 1, w), M.mat(stone[i % 3]));
    m.position.set(cx, (y + h + g - 1) / 2, cz);
    m.rotation.y = -a;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const cap = new THREE.Mesh(M.rbox(1.6, 0.3, w + 0.1), M.mat("#f2f6fa"));
    cap.position.set(cx, y + h + 0.1, cz);
    cap.rotation.y = -a;
    scene.add(cap);
    phys.boxes.add(makeBox(cx, cz, 0.7, w / 2, -a, g - 2, y + h, true));
  }
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const cx = RUINS.x + Math.cos(a) * (R + 0.5), cz = RUINS.z + Math.sin(a) * (R + 0.5), h = 7 + rr() * 3;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, h, 12), M.mat("#8a919d"));
    t.position.set(cx, y + h / 2 - 1, cz);
    t.castShadow = true;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.5, 12), M.mat("#f2f6fa"));
    top.position.set(cx, y + h - 0.8, cz);
    scene.add(t, top);
    phys.circles.add({ x: cx, z: cz, r: 2.3, y0: y - 3, y1: y + h, walk: true, on: true });
  }
  // a cracked throne at the back
  const throne = new THREE.Group();
  throne.add(M.box(3, 0.6, 2, "#6f7886", 0, 0.3, 0), M.box(3, 3.4, 0.6, "#7a8392", 0, 2, -0.8), M.box(0.5, 1.4, 1.6, "#7a8392", -1.3, 1.2, 0), M.box(0.5, 1.4, 1.6, "#7a8392", 1.3, 1.2, 0));
  throne.position.set(RUINS.x, y, RUINS.z - RUINS.r + 3);
  scene.add(throne);
  phys.boxes.add(makeBox(RUINS.x, RUINS.z - RUINS.r + 2.6, 1.6, 1.1, 0, y - 1, y + 3.6, true));
  // banners on the gate posts
  const gateY = groundH(RUINS.x, RUINS.z + R);
  for (const sx of [-1, 1]) {
    const post = M.box(1.2, 6, 1.2, "#7d8592", RUINS.x + sx * 4.6, gateY + 3, RUINS.z + R);
    const flag = M.box(1.0, 2.4, 0.08, "#4f6a9e", RUINS.x + sx * 4.6, gateY + 4.2, RUINS.z + R + 0.66);
    scene.add(post, flag);
    phys.boxes.add(makeBox(RUINS.x + sx * 4.6, RUINS.z + R, 0.6, 0.6, 0, gateY - 2, gateY + 6, true));
  }
  return { throne };
}
