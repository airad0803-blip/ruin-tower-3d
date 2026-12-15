import * as THREE from "three";
import { CASTLE, TOWN, groundH, rng } from "./terrain";
import { Physics, makeBox } from "./physics";
import * as M from "./models";
import type { Rig } from "./models";
import { makePlayer, randomLook, type Extra, type Look } from "./avatar";
import { hang } from "./pose";
import type { Gear } from "./gear";

export type ShopId = "tailor" | "smith" | "merchant" | "barber" | "lord" | "hunter";
export const services={tailor:'옷 구매',smith:'강화·주문',merchant:'물약·판매',barber:'외모 변경',lord:'표류자 안내',hunter:'희귀 사냥'};
export const names={tailor:'리아',smith:'브롬',merchant:'에르단',barber:'세린',lord:'레온',hunter:'카일'};
export const SHOP_INFO: Record<ShopId, { who: string; title: string; hello: string }> = {
  tailor: { who: "재단사 리아", title: "재단사", hello: "튼튼한 옷을 골라 보세요" },
  smith: { who: "대장장이 브롬", title: "대장장이", hello: "무기 분해와 장비 주문은 내게 맡겨" },
  merchant: { who: "상인 에르단", title: "상인", hello: "가죽이든 무기든 사요, 사! 물약도 있어요" },
  barber: { who: "미용사 세린", title: "미용실", hello: "거울 앞에 앉아 봐요. 모습은 언제든 공짜로 바꿔 드려요" },
  hunter:{who:'사냥꾼 카일',title:'사냥꾼',hello:'동쪽 초원에서 별빛 갈기를 봤어.'},
  lord: { who: "레온 영주", title: "기록관", hello: "젊은 모험가여, 기록관에 온 것을 환영하네" },
};
/** where the crystal is set down: beside the lord */
export const PEDESTAL = { x: 3.4, z: CASTLE.z + 2 };

const LINES = [
  "성 아래 마을에 온 걸 환영해요!",
  "마을 안에는 몬스터가 못 들어와요. 여기선 푹 쉬어요",
  "재단사한테서 튼튼한 옷을 살 수 있어요",
  "무기를 분해하면 대장장이에게 새 무기를 주문할 수 있어요",
  "남쪽 해변에 별꽃 약초가 많아요",
  "물약은 상인 에르단 아저씨가 팔아요",
  "북서쪽 숲 고대 첨탑 앞에 수호자가 깨어났대요",
  "그 차림으로 숲에 다녀왔어요? 옷부터 한 벌 맞춰요",
  "동쪽 초원의 별빛 갈기는 멀리서도 눈에 띄죠",
];

type Npc = {
  name: string; shop: ShopId | null; rig: Rig; pos: THREE.Vector3; yaw: number; baseYaw: number;
  path: THREE.Vector3[]; wi: number; wait: number; phase: number; talkT: number; speed: number;
};

export class Town {
  private flow:(dt:number)=>void;
  npcs: Npc[] = [];
  constructor(private scene: THREE.Scene, phys: Physics) {
    const r = rng(77);
    buildCastle(scene, phys);this.flow=springTown(scene,phys);
    const C = TOWN;
    // plaza well
    well(scene, phys, C.x, C.z);
    // four shops around the plaza, each facing the well
    const stalls: [ShopId, number, number, string][] = [
      ["tailor", C.x - 12, C.z + 8, "#d9668f"], ["smith", C.x + 12, C.z + 8, "#6f7480"],
      ["merchant", C.x - 12, C.z - 9, "#e0a33a"], ["barber", C.x + 12, C.z - 9, "#6aa6d9"],
    ];
    const keepers: Record<ShopId, [Look, Gear, Extra, string?, string?]> = {
      tailor: [{ ...randomLook(r, "리아"), sex: 1, hair: 5, hairColor: 2, beard: 0, blush: true }, { head: 0, body: 1, legs: 1, feet: 1 }, "tailor", "#c45a86"],
      smith: [{ ...randomLook(r, "브롬"), sex: 0, hair: 7, beard: 2, hairColor: 5, build: 2, height: 2 }, { head: 0, body: 1, legs: 2, feet: 2 }, "smith", "#7a6a5c"],
      merchant: [{ ...randomLook(r, "에르단"), sex: 0, hair: 0, beard: 1, hairColor: 0, build: 2 }, { head: 0, body: 1, legs: 1, feet: 1 }, "merchant", "#3f7a5a"],
      barber: [{ ...randomLook(r, "세린"), sex: 1, hair: 6, hairColor: 9, beard: 0, blush: true }, { head: 0, body: 1, legs: 1, feet: 1 }, "barber", "#8a6ac0"],
      hunter:[{...randomLook(r,'카일'),sex:0,hair:2},{head:0,body:2,legs:1,feet:1},'merchant','#567450'],
      lord: [{ ...randomLook(r, "레온"), sex: 0, hair: 4, hairColor: 6, beard: 2, build: 1, height: 2 }, { head: 0, body: 1, legs: 3, feet: 3 }, "lord", "#5a2f86", "#3a2a52"],
    };
    for (const [id, x, z, col] of stalls) {
      const yaw = Math.atan2(C.x - x, C.z - z);
      stall(scene, phys, id, x, z, yaw, col);
      const [look, gear, extra, top, bottom] = keepers[id];
      const back = new THREE.Vector3(x - Math.sin(yaw) * 0.9, 0, z - Math.cos(yaw) * 0.9);
      this.add(SHOP_INFO[id].who, id, makePlayer(look, gear, { extra, top, bottom }), back, yaw);
    }
    const [hl,hg,he,ht]=keepers.hunter;
    this.add(SHOP_INFO.hunter.who,'hunter',makePlayer(hl,hg,{extra:he,top:ht}),new THREE.Vector3(4,0,-58),Math.PI/6);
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
    let best: Npc | null = null, bd = 6;
    for (const n of this.npcs) {
      if (!n.shop) continue;
      const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
      if (d < bd && Math.abs(n.pos.y - p.y) < 2.2) { bd = d; best = n; }
    }
    return best;
  }

  update(dt: number, player: THREE.Vector3, say: (who: string, line: string) => void) {
    this.flow(dt);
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
      else if(n.shop)hang(r.armR,r.elbowR,-.8+Math.sin(n.phase*(n.shop==='smith'?3:1.8))*.59,.92);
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
  g.add(sign);
  const mark=(x:number,h:number,w:number,v:number,a=0)=>{const m=M.box(w,v,.08,col,x,3.25+h,.94);m.rotation.z=a;g.add(m)};
  if(id==='smith'){mark(0,0,.075,.41,-.61);mark(.09,.113,.43,.14,-.61);g.add(M.box(.45,1.71,.44,'#534b49',1,3.1,-1.2))}
  if(id==='merchant'){for(let j=-1;j<=1;j++)mark(j*.19,-.06,.13,.23);mark(0,.12,.52,.1);g.add(M.box(3.52,.19,3.12,col,0,2.92,-.42))}
  if(id==='tailor'){mark(0,-.04,.29,.32);for(const d of [-1,1]){mark(d*.19,.07,.14,.19,d*.54);g.add(M.box(.46,1.92,.06,col,d*1.38,1.72,.87))}}
  if(id==='barber'){for(const d of [-1,1]){mark(0,0,.055,.54,d*.85);mark(d*.18,-.15,.11,.11);g.add(M.box(1.94,.12,2.85,col,d*.83,3.16,-.42)).children.at(-1)!.rotation.z=-d*.41}}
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
  const r = new THREE.Mesh(new THREE.ConeGeometry(3.9, 2.4, 4), M.mat(roof==='#c6553a'?'#245471':'#357784'));
  r.position.y = 4.15;
  r.rotation.y = Math.PI / 4;
  r.scale.z = 0.92;
  g.add(r);
  for(const d of [-1,1]){
    g.add(M.box(1.43,.24,.46,'#87543b',1.37*d,1.31,2.32),M.box(.12,1.04,.1,'#846143',1.4*d,1.83,2.23));
    for(let k=-2;k<=2;k++)g.add(M.ball(.148,k%2?'#fda46a':'#d6454b',1.38*d+k*.26,1.54,2.44));
  }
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
    phys.boxes.add(makeBox(mx, mz, T / 2, L / 2, -yaw, gy - 3, gy + H, true));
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
    phys.circles.add({ x: tx, z: tz, r: 2.2, y0: gy - 3, y1: gy + 9, walk: true, on: true });
  }
  // gatehouse: two posts, a lintel above head height and banners
  for (const sx of [-1, 1]) {
    const px = cx + sx * (gap + 0.7);
    scene.add(place(M.box(1.6, 7.2, 2.0, "#a9a296", 0, 3.6, 0), px, S));
    scene.add(place(M.box(1.0, 2.6, 0.08, "#3f66c8", 0, 4.4, 1.05), px, S));
    scene.add(place(M.box(0.5, 0.5, 0.1, "#f2c84b", 0, 4.6, 1.1), px, S));
    phys.boxes.add(makeBox(px, S, 0.8, 1.0, 0, gy - 3, gy + 7.2, true));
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
  phys.boxes.add(makeBox(cx, kz, 6, 4, 0, gy - 3, gy + 12, true));
  for (const sx of [-1, 1]) phys.circles.add({ x: cx + sx * 6, z: kz + 4, r: 1.7, y0: gy - 3, y1: gy + 14, walk: true, on: true });
  // little gardens in the yard
  for (const sx of [-1, 1]) {
    const hedge = M.box(3.6, 0.9, 1.2, "#4f8a3f", 0, 0.45, 0);
    scene.add(place(hedge, cx + sx * 7.5, cz + 6));
    phys.boxes.add(makeBox(cx + sx * 7.5, cz + 6, 1.8, 0.6, 0, gy - 2, gy + 0.9, true));
  }
}

function springTown(scene:THREE.Scene,phys:Physics){
 const mill=new THREE.Group(),banners=new THREE.Group(),tiles=new THREE.Group(),y=groundH(0,-46),timber='#694638',teal='#246579',gold='#f2c56c',stone='#cfc5ac';scene.add(tiles,banners,mill);
 const slab=(x:number,h:number,z:number,w:number,v:number,d:number,c:string)=>{const m=M.box(w,v,d,c,x,y+h,z);tiles.add(m);return m};
 const ring=(x:number,h:number,z:number,r:number,t:number,c:string)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(r,t,6,32),M.mat(c));m.position.set(x,y+h,z);tiles.add(m);return m};
 for(let j=0;j<46;j++){
   const z=-23-j,base=groundH(0,z)-y;
   if(Math.abs(z+46)>2.5)slab(0,base+.025,z,5.4,.065,.965,j%2?'#d4cab2':'#e1d8c4');
   if(j<14){slab(-7,base+.09,z,2.4,.14,1.04,'#4ab8c1');for(const d of [-1,1])slab(-7+d*1.31,base+.155,z,.23,.31,1,stone)}
 }
 for(let j=-16;j<=16;j++){
   slab(j,.038,-28,1,.06,4.36,j%2?'#55bcc4':'#60c6cd');if(Math.abs(j)>3)for(const d of [-1,1])slab(j,.15,-28+d*2.28,.98,.37,.38,stone);
 }
 for(let j=-5;j<=5;j++){const h=.08+.51*Math.cos(j*.29);slab(0,h,-28+j*.62,5.7,.26,.64,stone);for(const d of [-1,1]){slab(d*2.67,h+.45,-28+j*.62,.26,.95,.29,timber);slab(d*2.67,h+.94,-28+j*.62,.37,.16,.69,'#955b40')}
 phys.boxes.add(makeBox(0,-28+j*.62,2.84,.31,0,y-.4,y+h+.13,true))}
 mill.position.set(-10,y+2.6,-28);const wheel=ring(-10,2.6,-28,2.35,.19,timber);mill.attach(wheel);
 for(let j=0;j<12;j++){const a=j*Math.PI/6;const rod=M.box(.16,4.62,.18,timber,0,0,0);rod.rotation.z=a;const blade=M.box(.75,.32,1.25,'#a8693e',2.41*Math.sin(a),2.41*Math.cos(a),0);blade.rotation.z=-a;mill.add(rod,blade)}
 slab(-10,2.38,-30.6,5,5,3.7,'#eadcbd');for(const d of [-1,1])slab(-10+d*1.52,5.77,-30.6,3.85,.37,5,teal).rotation.z=-d*.55;
 phys.boxes.add(makeBox(-10,-30.6,2.5,1.85,0,y-1,y+6,false));
 const clock=-89;slab(0,13,clock,5,14,4.6,'#eddcb8');for(const d of [-1,1])slab(d*2.38,13,clock+2.28,.31,14,.25,timber);
 const roof=new THREE.Mesh(new THREE.ConeGeometry(4.5,7,4),M.mat(teal));roof.position.set(0,y+23.4,clock);roof.rotation.y=Math.PI/4;tiles.add(roof);ring(0,17.36,clock+2.4,1.58,.16,gold);slab(0,17.95,clock+2.45,.16,1.38,.21,timber);slab(.47,17.1,clock+2.47,1.19,.15,.18,timber).rotation.z=-.49;
 for(let j=0;j<12;j++){const a=j*Math.PI/6;slab(Math.sin(a)*1.25,17.36+Math.cos(a)*1.25,clock+2.43,.12,.31,.14,teal).rotation.z=-a;}
 const pool=ring(0,.36,-46,2.54,.27,stone);pool.rotation.x=1.57;const water=new THREE.Mesh(new THREE.CircleGeometry(2.51,32),M.mat('#53bad2'));water.rotation.x=-1.57;water.position.set(0,y+.38,-46);tiles.add(water);
 for(let j=0;j<8;j++){const a=j*.7854;const jet=ring(Math.sin(a)*1.46,.46,-46+Math.cos(a)*1.46,.86,.053,'#a4e9f4');jet.rotation.y=a+1.57;jet.scale.y=1.55}
 for(const d of [-1,1]){
  for(let j=0;j<10;j++){const u=d*(j+2.5);for(const z of [-38,-55])slab(u,.028,z,.97,.072,2.9,stone)}
  for(const z of [-32,-41,-52,-60]){slab(d*4,2.31,z,.23,4.72,.23,timber);slab(d*4,4.87,z,.62,.67,.62,gold);banners.add(M.box(1.67,2.47,.09,d===1?teal:'#d25643',d*4,y+3.4,z+.19))}
 }
 return (dt:number)=>{mill.rotation.z-=dt*.46;banners.rotation.y=Math.sin(performance.now()*.002)*.028};
}
