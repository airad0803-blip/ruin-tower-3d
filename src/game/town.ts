import * as THREE from "three";
import { CASTLE, TOWN, groundH, rng } from "./terrain";
import { Physics, makeBox } from "./physics";
import * as M from "./models";
import type { Rig } from "./models";
import { makePlayer, randomLook, type Extra, type Look } from "./avatar";
import { hang } from "./pose";
import type { Gear } from "./gear";

export type ShopId = "tailor" | "smith" | "merchant" | "barber" | "lord";
export const SHOP_INFO: Record<ShopId, { who: string; title: string; hello: string }> = {
  tailor: { who: "재단사 실비", title: "재단사", hello: "가죽을 가져오면 튼튼한 옷을 지어 드려요" },
  smith: { who: "대장장이 무쇠", title: "대장장이", hello: "같은 등급 무기 셋을 가져오면 하나로 벼려 주지" },
  merchant: { who: "상인 덕배", title: "상인", hello: "가죽이든 무기든 사요, 사! 물약도 있어요" },
  barber: { who: "미용사 보라", title: "미용실", hello: "거울 앞에 앉아 봐요. 모습은 언제든 공짜로 바꿔 드려요" },
  lord: { who: "레온 영주", title: "성", hello: "젊은 모험가여, 성에 온 것을 환영하네" },
};
/** where the crystal is set down: beside the lord */
export const PEDESTAL = { x: 3.4, z: CASTLE.z + 2 };

const LINES = [
  "성 아래 마을에 온 걸 환영해요!",
  "마을 안에는 몬스터가 못 들어와요. 여기선 푹 쉬어요",
  "재단사한테 가죽을 가져가면 옷을 지어 준대요",
  "같은 등급 무기 셋이면 대장장이가 더 좋은 걸로 바꿔 줘요",
  "북쪽 설원은 너무 추워요. 털가죽 옷은 있어야죠",
  "물약은 상인 덕배 아저씨가 팔아요",
  "북서쪽 숲 무너진 탑에 수호자가 깨어났대요",
  "그 차림으로 숲에 다녀왔어요? 옷부터 한 벌 맞춰요",
  "동쪽 고원 바위 골렘은 정말 단단해요",
];

type Npc = {
  name: string; shop: ShopId | null; rig: Rig; pos: THREE.Vector3; yaw: number; baseYaw: number;
  path: THREE.Vector3[]; wi: number; wait: number; phase: number; talkT: number; speed: number;
};

export class Town {
  npcs: Npc[] = [];
  constructor(private scene: THREE.Scene, phys: Physics) {
    const r = rng(77);
    buildCastle(scene, phys);
    const C = TOWN;
    // plaza well
    well(scene, phys, C.x, C.z);
    // four shops around the plaza, each facing the well
    const stalls: [ShopId, number, number, string][] = [
      ["tailor", C.x - 12, C.z + 8, "#d9668f"], ["smith", C.x + 12, C.z + 8, "#6f7480"],
      ["merchant", C.x - 12, C.z - 9, "#e0a33a"], ["barber", C.x + 12, C.z - 9, "#6aa6d9"],
    ];
    const keepers: Record<ShopId, [Look, Gear, Extra, string?, string?]> = {
      tailor: [{ ...randomLook(r, "실비"), sex: 1, hair: 5, hairColor: 2, beard: 0, blush: true }, { head: 0, body: 1, legs: 1, feet: 1 }, "tailor", "#c45a86"],
      smith: [{ ...randomLook(r, "무쇠"), sex: 0, hair: 7, beard: 2, hairColor: 5, build: 2, height: 2 }, { head: 0, body: 1, legs: 2, feet: 2 }, "smith", "#7a6a5c"],
      merchant: [{ ...randomLook(r, "덕배"), sex: 0, hair: 0, beard: 1, hairColor: 0, build: 2 }, { head: 0, body: 1, legs: 1, feet: 1 }, "merchant", "#3f7a5a"],
      barber: [{ ...randomLook(r, "보라"), sex: 1, hair: 6, hairColor: 9, beard: 0, blush: true }, { head: 0, body: 1, legs: 1, feet: 1 }, "barber", "#8a6ac0"],
      lord: [{ ...randomLook(r, "레온"), sex: 0, hair: 4, hairColor: 6, beard: 2, build: 1, height: 2 }, { head: 0, body: 1, legs: 3, feet: 3 }, "lord", "#5a2f86", "#3a2a52"],
    };
    for (const [id, x, z, col] of stalls) {
      const yaw = Math.atan2(C.x - x, C.z - z);
      stall(scene, phys, id, x, z, yaw, col);
      const [look, gear, extra, top, bottom] = keepers[id];
      const back = new THREE.Vector3(x - Math.sin(yaw) * 0.9, 0, z - Math.cos(yaw) * 0.9);
      this.add(SHOP_INFO[id].who, id, makePlayer(look, gear, { extra, top, bottom }), back, yaw);
    }
    const [ll, lg, le, lt, lb] = keepers.lord;
    this.add(SHOP_INFO.lord.who, "lord", makePlayer(ll, lg, { extra: le, top: lt, bottom: lb }), new THREE.Vector3(CASTLE.x, 0, CASTLE.z + 1.5), 0);
    // houses around the edge
    const houses: [number, number, string, string][] = [
      [C.x - 21, C.z + 14, "#efe2c6", "#c6553a"], [C.x + 20, C.z + 15, "#e9d8b8", "#4f7ab0"], [C.x - 25, C.z, "#f2e6cc", "#7a5a9a"],
      [C.x - 22, C.z - 13, "#e6d4b2", "#c6553a"], [C.x + 23, C.z - 12, "#efe2c6", "#5f8f4a"],
    ];
    for (const [x, z, wall, roof] of houses) house(scene, phys, x, z, Math.atan2(C.x - x, C.z - z), wall, roof);
    // lamps, crates and flowers
    for (const [x, z] of [[-5, 6], [5, 6], [-5, -6], [5, -6], [-3, -17], [3, -17]]) lamp(scene, phys, C.x + x, C.z + z);
    for (const [x, z, k] of [[-15, 11, 0], [-16, 9.5, 1], [15.5, 11, 0], [-15.5, -12, 1], [-14, -13, 0], [16, -12, 0]]) prop(scene, phys, C.x + x, C.z + z, k, r);
    for (const [x, z] of [[-8, 16], [8, 16], [-18, 4], [18, 4], [-17, -5], [17, -4]]) flowers(scene, C.x + x, C.z + z, r);
    // villagers strolling the plaza
    const clothes = ["#c9563a", "#4f7ab0", "#5f8f4a", "#d6a23a", "#8a6ac0", "#e7e1d3", "#3f8a8a"];
    for (let i = 0; i < 6; i++) {
      const look = randomLook(r);
      const gear: Gear = { head: 0, body: r() < 0.5 ? 1 : 0, legs: r() < 0.6 ? 1 : 0, feet: 1 };
      const path: THREE.Vector3[] = [];
      if (i === 5) path.push(new THREE.Vector3(C.x + 1.4, 0, C.z + 14), new THREE.Vector3(C.x + 1.4, 0, C.z - 18));
      else {
        const rad = 5 + (i % 3) * 1.6, a0 = i * 1.4;
        for (let k = 0; k < 5; k++) { const a = a0 + (k / 5) * Math.PI * 2; path.push(new THREE.Vector3(C.x + Math.cos(a) * rad, 0, C.z + Math.sin(a) * rad)); }
        if (i % 2) path.reverse();
      }
      const n = this.add(look.name, null, makePlayer(look, gear, { top: clothes[i % clothes.length], bottom: r() < 0.5 ? "#5a4a3a" : undefined }), path[0].clone(), 0);
      n.path = path;
      n.speed = 1.2 + r() * 0.5;
      n.wait = r() * 3;
    }
  }

  private add(name: string, shop: ShopId | null, rig: Rig, at: THREE.Vector3, yaw: number) {
    at.y = groundH(at.x, at.z);
    rig.root.position.copy(at);
    rig.root.rotation.y = yaw;
    rig.root.traverse((o) => { o.castShadow = true; });
    this.scene.add(rig.root);
    const n: Npc = { name, shop, rig, pos: at, yaw, baseYaw: yaw, path: [], wi: 0, wait: 0, phase: Math.random() * 6, talkT: 0, speed: 1.3 };
    this.npcs.push(n);
    return n;
  }

  /** the shopkeeper (or the lord) the player is standing in front of */
  nearShop(p: THREE.Vector3) {
    let best: Npc | null = null, bd = 3.3;
    for (const n of this.npcs) {
      if (!n.shop) continue;
      const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
      if (d < bd && Math.abs(n.pos.y - p.y) < 2.2) { bd = d; best = n; }
    }
    return best;
  }

  update(dt: number, player: THREE.Vector3, say: (who: string, line: string) => void) {
    for (const n of this.npcs) {
      const dx = player.x - n.pos.x, dz = player.z - n.pos.z, dist = Math.hypot(dx, dz);
      const r = n.rig;
      r.root.visible = dist < 90;
      if (!r.root.visible) continue;
      n.talkT -= dt;
      let moving = 0;
      if (n.path.length && dist > 2.6) {
        if (n.wait > 0) n.wait -= dt;
        else {
          const t = n.path[n.wi];
          const tx = t.x - n.pos.x, tz = t.z - n.pos.z, td = Math.hypot(tx, tz);
          if (td < 0.3) { n.wi = (n.wi + 1) % n.path.length; if (Math.random() < 0.4) n.wait = 1 + Math.random() * 3; }
          else {
            const want = Math.atan2(tx, tz);
            n.yaw += wrap(want - n.yaw) * Math.min(1, dt * 6);
            n.pos.x += Math.sin(n.yaw) * n.speed * dt;
            n.pos.z += Math.cos(n.yaw) * n.speed * dt;
            n.pos.y = groundH(n.pos.x, n.pos.z);
            moving = 1;
          }
        }
      }
      if (!moving) {
        const face = dist < 6 ? Math.atan2(dx, dz) : n.baseYaw;
        if (dist < 6 || !n.path.length) n.yaw += wrap(face - n.yaw) * Math.min(1, dt * 4);
      }
      if (dist < (n.shop ? 4.2 : 3.4) && n.talkT <= 0) {
        n.talkT = n.shop ? 40 : 14;
        say(n.shop ? SHOP_INFO[n.shop].who : n.name, n.shop ? SHOP_INFO[n.shop].hello : LINES[Math.floor(Math.random() * LINES.length)]);
      }
      n.phase += dt * (moving ? 7 : 1.6);
      const sw = moving ? Math.sin(n.phase) : 0;
      r.root.position.copy(n.pos);
      r.root.rotation.y = n.yaw;
      r.legL.rotation.x = sw * 0.7;
      r.legR.rotation.x = -sw * 0.7;
      r.kneeL.rotation.x = Math.max(0, sw) * 0.8 + 0.05;
      r.kneeR.rotation.x = Math.max(0, -sw) * 0.8 + 0.05;
      r.body.position.y = Math.abs(sw) * 0.05 + (moving ? 0 : Math.sin(n.phase) * 0.012);
      if (!moving && n.shop && dist < 5) hang(r.armR, r.elbowR, -0.25 + Math.sin(n.phase * 2) * 0.12, 0.9);
      else hang(r.armR, r.elbowR, -sw * 0.6, 0.25);
      hang(r.armL, r.elbowL, sw * 0.6, 0.25);
      r.cape.rotation.x = 0.08 + moving * 0.15;
    }
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** stand an object on the ground at x,z; its own position becomes an offset */
function place(o: THREE.Object3D, x: number, z: number, yaw = 0) {
  o.position.set(x + o.position.x, groundH(x, z) + o.position.y, z + o.position.z);
  o.rotation.y = yaw;
  o.traverse((c) => { c.castShadow = true; c.receiveShadow = true; });
  return o;
}

function well(scene: THREE.Scene, phys: Physics, x: number, z: number) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.95, 14, 1, true), new THREE.MeshLambertMaterial({ color: "#a9a196", side: THREE.DoubleSide }));
  ring.position.y = 0.47;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.14, 6, 18), M.mat("#bdb5a8"));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.95;
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.15, 16), M.mat("#3f8fbf"));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.6;
  g.add(ring, lip, water, M.box(0.18, 2.6, 0.18, "#7a5234", -1.15, 1.3, 0), M.box(0.18, 2.6, 0.18, "#7a5234", 1.15, 1.3, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.9, 4), M.mat("#c6553a"));
  roof.position.y = 2.95;
  roof.rotation.y = Math.PI / 4;
  g.add(roof, M.box(2.4, 0.12, 0.12, "#6b4a2f", 0, 2.2, 0));
  scene.add(place(g, x, z));
  phys.circles.add({ x, z, r: 1.45, y0: -10, y1: groundH(x, z) + 1, walk: false, on: true });
}

function stall(scene: THREE.Scene, phys: Physics, id: ShopId, x: number, z: number, yaw: number, col: string) {
  const g = new THREE.Group();
  g.add(M.box(3.0, 1.0, 0.8, "#9a6a3c", 0, 0.5, 0.35), M.box(3.2, 0.12, 1.0, "#c08a52", 0, 1.04, 0.35));
  for (const [px, pz] of [[-1.5, 0.75], [1.5, 0.75], [-1.5, -1.6], [1.5, -1.6]]) g.add(M.box(0.16, pz > 0 ? 2.5 : 2.9, 0.16, "#6b4a2f", px, pz > 0 ? 1.25 : 1.45, pz));
  // striped awning
  for (let i = 0; i < 6; i++) {
    const s = M.box(0.55, 0.08, 2.8, i % 2 ? "#f6f1e6" : col, -1.37 + i * 0.55, 2.75, -0.42);
    s.rotation.x = -0.18;
    g.add(s);
  }
  g.add(M.box(3.3, 0.14, 2.6, "#7a5234", 0, 0.06, -0.4));
  const sign = M.box(1.4, 0.5, 0.08, "#f6f1e6", 0, 3.25, 0.85);
  g.add(sign, M.box(0.5, 0.3, 0.1, col, 0, 3.25, 0.9));
  if (id === "tailor") {
    for (let i = 0; i < 4; i++) {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.7, 10), M.mat(["#c45a86", "#a8743f", "#6aa6d9", "#f2c84b"][i]));
      roll.rotation.z = Math.PI / 2;
      roll.position.set(-0.9 + i * 0.6, 1.25, 0.35);
      g.add(roll);
    }
    const dummy = new THREE.Group();
    dummy.add(M.box(0.08, 1.1, 0.08, "#6b4a2f", 0, 0.55, 0), M.ball(0.3, "#a8743f", 0, 1.35, 0, 1, 1.3, 0.7));
    dummy.position.set(2.2, 0, -0.6);
    g.add(dummy);
  } else if (id === "smith") {
    const forge = M.box(1.3, 1.1, 1.2, "#7d7a74", 2.3, 0.55, -0.7);
    const coal = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.8), new THREE.MeshBasicMaterial({ color: "#ff8a2e" }));
    coal.position.set(2.3, 1.12, -0.7);
    const anvil = new THREE.Group();
    anvil.add(M.box(0.3, 0.5, 0.3, "#4a4a50", 0, 0.25, 0), M.box(0.8, 0.22, 0.34, "#5a5a62", 0.05, 0.6, 0));
    anvil.position.set(-2.2, 0, 1.2);
    g.add(forge, coal, anvil, M.box(0.9, 0.08, 0.12, "#c9c2b5", 0.4, 1.15, 0.35), M.box(0.12, 0.08, 0.6, "#6b4a2f", -0.5, 1.15, 0.35));
  } else if (id === "merchant") {
    for (let i = 0; i < 5; i++) g.add(M.ball(0.11, i % 2 ? "#ff5a4d" : "#ef3b3b", -1 + i * 0.5, 1.22, 0.35, 1, 1.2, 1));
    g.add(M.box(0.8, 0.8, 0.8, "#b5884f", 2.2, 0.4, -0.2), M.box(0.6, 0.6, 0.6, "#a87a44", 2.2, 1.1, -0.2));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 1, 10), M.mat("#8a5a34"));
    barrel.position.set(-2.2, 0.5, -0.5);
    g.add(barrel);
  } else if (id === "barber") {
    const frame = M.box(1.0, 1.7, 0.1, "#e8c35a", 2.2, 1.35, -0.9);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.45), new THREE.MeshBasicMaterial({ color: "#cfe9f7" }));
    glass.position.set(2.2, 1.35, -0.84);
    g.add(frame, glass, M.box(0.7, 0.5, 0.7, "#c9472f", 2.2, 0.45, 0.2), M.box(0.7, 0.8, 0.12, "#c9472f", 2.2, 0.95, -0.1));
    g.add(M.box(0.12, 0.3, 0.06, "#6aa6d9", -0.6, 1.25, 0.35), M.box(0.2, 0.06, 0.4, "#f2f2ee", 0.4, 1.14, 0.35));
  }
  scene.add(place(g, x, z, yaw));
  const gy = groundH(x, z), c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c] as const;
  const [cx, cz] = at(0, 0.35);
  phys.boxes.add(makeBox(cx, cz, 1.55, 0.45, -yaw, gy - 2, gy + 1.1, false));
  const [fx, fz] = at(id === "smith" || id === "barber" || id === "tailor" ? 2.25 : 2.2, -0.5);
  phys.boxes.add(makeBox(fx, fz, 0.6, 0.7, -yaw, gy - 2, gy + 1.2, false));
}

function house(scene: THREE.Scene, phys: Physics, x: number, z: number, yaw: number, wall: string, roof: string) {
  const g = new THREE.Group();
  g.add(M.box(4.6, 3.0, 4.2, wall, 0, 1.5, 0));
  // timber frame
  for (const px of [-2.25, 2.25]) g.add(M.box(0.22, 3.0, 0.22, "#7a5234", px, 1.5, 2.1), M.box(0.22, 3.0, 0.22, "#7a5234", px, 1.5, -2.1));
  g.add(M.box(4.7, 0.2, 0.24, "#7a5234", 0, 2.95, 2.1), M.box(4.7, 0.2, 0.24, "#7a5234", 0, 0.1, 2.1));
  const r = new THREE.Mesh(new THREE.ConeGeometry(3.9, 2.4, 4), M.mat(roof));
  r.position.y = 4.15;
  r.rotation.y = Math.PI / 4;
  r.scale.z = 0.92;
  g.add(r);
  g.add(M.box(1.0, 1.8, 0.1, "#5a3a24", 0, 0.9, 2.12), M.box(0.1, 0.1, 0.1, "#e8c35a", 0.3, 0.95, 2.2));
  for (const sx of [-1.4, 1.4]) g.add(M.box(0.75, 0.7, 0.08, "#ffe7a3", sx, 1.85, 2.13), M.box(0.9, 0.1, 0.14, "#7a5234", sx, 1.45, 2.16));
  g.add(M.box(0.6, 1.6, 0.6, "#9a948a", 1.3, 4.4, -0.8));
  scene.add(place(g, x, z, yaw));
  const gy = groundH(x, z);
  phys.boxes.add(makeBox(x, z, 2.35, 2.15, -yaw, gy - 3, gy + 5.2, false));
}

function lamp(scene: THREE.Scene, phys: Physics, x: number, z: number) {
  const g = new THREE.Group();
  g.add(M.box(0.16, 2.6, 0.16, "#3f3a36", 0, 1.3, 0), M.box(0.36, 0.08, 0.36, "#3f3a36", 0, 2.62, 0));
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), new THREE.MeshBasicMaterial({ color: "#ffe08a" }));
  glow.position.y = 2.82;
  g.add(glow, M.box(0.38, 0.08, 0.38, "#3f3a36", 0, 3.02, 0));
  scene.add(place(g, x, z));
  phys.circles.add({ x, z, r: 0.25, y0: -10, y1: groundH(x, z) + 3, walk: false, on: true });
}

function prop(scene: THREE.Scene, phys: Physics, x: number, z: number, kind: number, r: () => number) {
  const g = new THREE.Group();
  if (kind === 0) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 1, 10), M.mat("#8a5a34"));
    b.position.y = 0.5;
    g.add(b);
    for (const y of [0.2, 0.8]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.03, 4, 14), M.mat("#4a4a50"));
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = y;
      g.add(hoop);
    }
  } else g.add(M.box(0.8, 0.8, 0.8, "#b5884f", 0, 0.4, 0));
  scene.add(place(g, x, z, r() * 3));
  phys.circles.add({ x, z, r: 0.5, y0: -10, y1: groundH(x, z) + 0.9, walk: true, on: true });
}

function flowers(scene: THREE.Scene, x: number, z: number, r: () => number) {
  const g = new THREE.Group();
  g.add(M.box(1.8, 0.3, 0.7, "#7a5234", 0, 0.15, 0), M.box(1.6, 0.12, 0.5, "#5a3a24", 0, 0.32, 0));
  for (let i = 0; i < 6; i++) g.add(M.ball(0.11, ["#ff6b8a", "#ffd36b", "#ffffff", "#c58aff"][Math.floor(r() * 4)], -0.65 + i * 0.26, 0.48, (r() - 0.5) * 0.25));
  scene.add(place(g, x, z, Math.atan2(TOWN.x - x, TOWN.z - z)));
}

function buildCastle(scene: THREE.Scene, phys: Physics) {
  const { x: cx, z: cz, r: R } = CASTLE;
  const stone = ["#c2bbae", "#b3ac9f"], H = 4.8, T = 1.4;
  const gy = groundH(cx, cz);
  const wall = (x0: number, z0: number, x1: number, z1: number, k: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, yaw = Math.atan2(x1 - x0, z1 - z0);
    const g = new THREE.Group();
    g.add(M.box(T, H + 2, L, stone[k % 2], 0, (H - 2) / 2, 0));
    for (let i = 0; i < Math.floor(L / 1.6); i++) g.add(M.box(T + 0.1, 0.7, 0.8, stone[(k + 1) % 2], 0, H + 0.35, -L / 2 + 0.8 + i * 1.6));
    g.position.set(mx, gy, mz);
    g.rotation.y = yaw;
    g.traverse((c) => { c.castShadow = c.receiveShadow = true; });
    scene.add(g);
    phys.boxes.add(makeBox(mx, mz, T / 2, L / 2, -yaw, gy - 3, gy + H, false));
  };
  const S = cz + R, N = cz - R, W = cx - R, E = cx + R, gap = 2.8;
  wall(W, N, E, N, 0);
  wall(W, N, W, S, 1);
  wall(E, N, E, S, 1);
  wall(W, S, cx - gap, S, 0);
  wall(cx + gap, S, E, S, 0);
  for (const [tx, tz] of [[W, N], [E, N], [W, S], [E, S]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 8, 12), M.mat("#b9b2a6"));
    t.position.set(tx, gy + 3, tz);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.4, 12), M.mat("#3f66c8"));
    roof.position.set(tx, gy + 8.7, tz);
    t.castShadow = roof.castShadow = true;
    scene.add(t, roof);
    phys.circles.add({ x: tx, z: tz, r: 2.2, y0: gy - 3, y1: gy + 9, walk: false, on: true });
  }
  // gatehouse: two posts, a lintel above head height and banners
  for (const sx of [-1, 1]) {
    const px = cx + sx * (gap + 0.7);
    scene.add(place(M.box(1.6, 7.2, 2.0, "#a9a296", 0, 3.6, 0), px, S));
    scene.add(place(M.box(1.0, 2.6, 0.08, "#3f66c8", 0, 4.4, 1.05), px, S));
    scene.add(place(M.box(0.5, 0.5, 0.1, "#f2c84b", 0, 4.6, 1.1), px, S));
    phys.boxes.add(makeBox(px, S, 0.8, 1.0, 0, gy - 3, gy + 7.2, false));
  }
  scene.add(place(M.box(gap * 2 + 0.4, 1.4, 2.0, "#b3ac9f", 0, 6.3, 0), cx, S));
  // keep
  const kz = cz - 6;
  const keep = new THREE.Group();
  keep.add(M.box(12, 8, 8, "#d3ccbf", 0, 4, 0));
  for (let i = 0; i < 7; i++) keep.add(M.box(0.9, 0.8, 8.2, "#c2bbae", -5.4 + i * 1.8, 8.4, 0));
  const kr = new THREE.Mesh(new THREE.ConeGeometry(6.4, 4.2, 4), M.mat("#3f66c8"));
  kr.position.y = 10.6;
  kr.rotation.y = Math.PI / 4;
  kr.scale.set(1.2, 1, 0.82);
  keep.add(kr);
  for (const sx of [-1, 1]) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 12, 12), M.mat("#c9c2b5"));
    tw.position.set(sx * 6, 6, 4);
    const tr = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.6, 12), M.mat("#c9472f"));
    tr.position.set(sx * 6, 13.8, 4);
    keep.add(tw, tr, M.box(0.08, 1.6, 1.0, "#c9472f", sx * 6, 16.2, 4.4));
    keep.add(M.box(0.7, 1.2, 0.1, "#3a3a46", sx * 3, 5, 4.02), M.box(0.7, 1.2, 0.1, "#3a3a46", sx * 3, 2.2, 4.02));
  }
  keep.add(M.box(2.6, 3.6, 0.2, "#4a3524", 0, 1.8, 4.02), M.box(3.2, 0.4, 0.3, "#a9a296", 0, 3.8, 4.1), M.box(4.2, 0.3, 1.6, "#b3ac9f", 0, 0.15, 4.8));
  keep.add(M.box(1.4, 0.9, 0.12, "#f2c84b", 0, 6.2, 4.06));
  scene.add(place(keep, cx, kz));
  phys.boxes.add(makeBox(cx, kz, 6, 4, 0, gy - 3, gy + 12, false));
  for (const sx of [-1, 1]) phys.circles.add({ x: cx + sx * 6, z: kz + 4, r: 1.7, y0: gy - 3, y1: gy + 14, walk: false, on: true });
  // little gardens in the yard
  for (const sx of [-1, 1]) {
    const hedge = M.box(3.6, 0.9, 1.2, "#4f8a3f", 0, 0.45, 0);
    scene.add(place(hedge, cx + sx * 7.5, cz + 6));
    phys.boxes.add(makeBox(cx + sx * 7.5, cz + 6, 1.8, 0.6, 0, gy - 2, gy + 0.9, true));
  }
}
