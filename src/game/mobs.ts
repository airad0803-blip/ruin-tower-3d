import * as THREE from "three";
import { clamp, groundH, inTown, mountainAmt } from "./terrain";
import type { Physics } from "./physics";
import { rbox } from "./models";

export interface Target {
  pos: THREE.Vector3;
  radius: number;
  height: number;
  readonly alive: boolean;
  boss?: boolean;
  /** open to a critical hit right now (recovering, staggered) */
  readonly open?: boolean;
  hit(dmg: number, from: THREE.Vector3, kb: number, quiet?: boolean): void;
  slow?(sec: number): void;
}

const FROST = new THREE.Color(0.05, 0.22, 0.42);

export type MobKind = "wolf" | "goblin" | "shroom" | "boar" | "lizard" | "wisp" | "golem" | "archer" | "alpha" | "swolf" | "knight";

type Spec = {
  name: string; hp: number; speed: number; dmg: number; reach: number; wind: number; cd: number; radius: number; height: number;
  ranged: boolean; aggro: number; dash: number; heavy?: boolean; blood: string; shot?: { color: string; arc: number; speed: number; size: number };
};
const SPEC: Record<MobKind, Spec> = {
  wolf: { name: "숲 늑대", hp: 45, speed: 6.2, dmg: 8, reach: 2.2, wind: 0.5, cd: 1.3, radius: 0.7, height: 1.2, ranged: false, aggro: 13, dash: 9, blood: "#9a9ca6" },
  goblin: { name: "덤불 도깨비", hp: 75, speed: 3.6, dmg: 13, reach: 2.4, wind: 0.75, cd: 1.7, radius: 0.7, height: 1.7, ranged: false, aggro: 11, dash: 4, blood: "#7fae4e" },
  shroom: { name: "독버섯", hp: 40, speed: 1.8, dmg: 10, reach: 14, wind: 0.95, cd: 2.4, radius: 0.65, height: 1.5, ranged: true, aggro: 14, dash: 0, blood: "#b84ad8", shot: { color: "#c45cff", arc: 3.2, speed: 1, size: 0.28 } },
  boar: { name: "멧돼지", hp: 60, speed: 5.6, dmg: 11, reach: 2.4, wind: 0.6, cd: 1.6, radius: 0.8, height: 1.2, ranged: false, aggro: 13, dash: 12, blood: "#7a5236" },
  lizard: { name: "늪 도마뱀", hp: 66, speed: 4.6, dmg: 12, reach: 2.4, wind: 0.55, cd: 1.3, radius: 0.75, height: 1.0, ranged: false, aggro: 12, dash: 6, blood: "#5f8f4a" },
  wisp: { name: "물정령", hp: 45, speed: 2.4, dmg: 11, reach: 15, wind: 0.9, cd: 2.2, radius: 0.6, height: 1.7, ranged: true, aggro: 15, dash: 0, blood: "#7fe0ff", shot: { color: "#5fd0ff", arc: 2.2, speed: 1.15, size: 0.3 } },
  golem: { name: "바위 골렘", hp: 130, speed: 2.5, dmg: 18, reach: 3.0, wind: 1.05, cd: 2.3, radius: 1.1, height: 2.4, ranged: false, aggro: 12, dash: 2, heavy: true, blood: "#b8653e" },
  archer: { name: "해골 궁수", hp: 55, speed: 3.0, dmg: 12, reach: 18, wind: 0.85, cd: 2.0, radius: 0.6, height: 1.8, ranged: true, aggro: 18, dash: 0, blood: "#ece6d6", shot: { color: "#ffe2a6", arc: 0.7, speed: 1.9, size: 0.18 } },
  alpha: { name: "늑대 우두머리", hp: 95, speed: 7.0, dmg: 14, reach: 2.6, wind: 0.45, cd: 1.1, radius: 0.95, height: 1.5, ranged: false, aggro: 15, dash: 11, blood: "#6e4a3a" },
  swolf: { name: "설원 늑대", hp: 60, speed: 7.2, dmg: 12, reach: 2.4, wind: 0.42, cd: 1.0, radius: 0.75, height: 1.25, ranged: false, aggro: 15, dash: 10, blood: "#dce6f2" },
  knight: { name: "해골 기사", hp: 120, speed: 3.9, dmg: 17, reach: 2.9, wind: 0.8, cd: 1.6, radius: 0.85, height: 2.0, ranged: false, aggro: 13, dash: 5, heavy: true, blood: "#ece6d6" },
};

export const MOB_NAME = Object.fromEntries(Object.entries(SPEC).map(([k, v]) => [k, v.name])) as Record<MobKind, string>;

export type Camp = { x: number; z: number; kinds: MobKind[]; lv: number };
export const CAMPS: Camp[] = [
  {x:38,z:19,kinds:['alpha'],lv:3},
  { x: -30, z: 16, kinds: ["wolf", "wolf", "wolf"], lv: 1 },
  { x: 32, z: 44, kinds: ["goblin", "goblin", "shroom"], lv: 1 },
  { x: -46, z: 46, kinds: ["shroom", "goblin", "shroom"], lv: 2 },
  { x: 30, z: 0, kinds: ["wolf", "goblin"], lv: 2 },
  { x: -30, z: -38, kinds: ["goblin", "goblin", "shroom"], lv: 3 },
  { x: 52, z: -32, kinds: ["wolf", "wolf"], lv: 2 },
  { x: 44, z: -86, kinds: ["wolf", "goblin", "wolf"], lv: 3 },
  { x: -60, z: -54, kinds: ["goblin", "shroom", "shroom"], lv: 3 },
  // swamp
  { x: -92, z: 14, kinds: ["boar", "boar", "lizard"], lv: 4 },
  { x: -118, z: 6, kinds: ["wisp", "lizard", "lizard"], lv: 5 },
  { x: -88, z: -42, kinds: ["boar", "boar", "boar", "lizard"], lv: 5 },
  { x: -122, z: -30, kinds: ["wisp", "wisp", "lizard"], lv: 6 },
  { x: -108, z: -92, kinds: ["lizard", "lizard", "wisp", "boar"], lv: 7 },
  { x: -112, z: 50, kinds: ["boar", "wisp", "lizard"], lv: 5 },
  { x: -90, z: -106, kinds: ["wisp", "boar", "boar"], lv: 6 },
  // plateau
  { x: 96, z: -30, kinds: ["golem", "archer"], lv: 8 },
  { x: 116, z: -36, kinds: ["alpha", "archer", "archer"], lv: 9 },
  { x: 110, z: 18, kinds: ["alpha", "alpha", "archer"], lv: 9 },
  { x: 102, z: -84, kinds: ["golem", "golem", "archer"], lv: 10 },
  { x: 104, z: 46, kinds: ["golem", "archer", "archer"], lv: 10 },
  { x: 118, z: -74, kinds: ["alpha", "golem", "archer", "archer"], lv: 11 },
  // snowfield
  { x: 40, z: -140, kinds: ["swolf", "swolf", "swolf"], lv: 12 },
  { x: -30, z: -142, kinds: ["knight", "swolf", "swolf"], lv: 13 },
  { x: -100, z: -140, kinds: ["swolf", "swolf", "knight"], lv: 13 },
  { x: 70, z: -170, kinds: ["swolf", "swolf", "swolf", "swolf"], lv: 13 },
  { x: 104, z: -150, kinds: ["knight", "swolf", "swolf"], lv: 14 },
  { x: -70, z: -168, kinds: ["knight", "knight", "swolf"], lv: 14 },
  { x: 34, z: -194, kinds: ["knight", "knight", "swolf", "swolf"], lv: 15 },
  { x: -36, z: -196, kinds: ["knight", "knight", "swolf"], lv: 15 },
  { x:-137, z:34, kinds:['wisp','boar','lizard'], lv:6 },
  { x:138, z:-54, kinds:['alpha','archer','golem'], lv:11 },
  { x:-136, z:-175, kinds:['knight','swolf'], lv:15 },
  { x:46, z:65, kinds:['goblin','wolf'], lv:3 },
];

type Ctx = {
  scene: THREE.Scene;
  phys: Physics;
  playerPos: THREE.Vector3;
  playerDown(): boolean;
  impact(at:THREE.Vector3,region:number,color:string):void;
  hurtPlayer(dmg: number, from: THREE.Vector3, kind: string): void;
  burst(at: THREE.Vector3, color: string, n: number, speed: number, size?: number): void;
  onKill(m: Mob): void;
};

type Rig = { root: THREE.Group; body: THREE.Group; legs: THREE.Group[]; head: THREE.Object3D; arm?: THREE.Group; mats: THREE.MeshLambertMaterial[]; baseY: number; float?: boolean };

function rigMaker() {
  const mats: THREE.MeshLambertMaterial[] = [];
  const cache = new Map<string, THREE.MeshLambertMaterial>();
  const m = (hex: string) => {
    let x = cache.get(hex);
    if (!x) { x = new THREE.MeshLambertMaterial({ color: hex }); cache.set(hex, x); mats.push(x); }
    return x;
  };
  const b = (w: number, h: number, d: number, hex: string, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(rbox(w, h, d), m(hex));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    return mesh;
  };
  const s = (r: number, hex: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), m(hex));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    return mesh;
  };
  const eye = (hex: string, w: number, h: number, x: number, y: number, z: number) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: hex }));
    e.scale.set(w, h, 0.04);
    e.position.set(x, y, z);
    return e;
  };
  const leg = (w: number, h: number, hex: string, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(b(w, h, w, hex, 0, -h / 2, 0));
    return g;
  };
  return { mats, m, b, s, eye, leg };
}

function makeWolf(c = { fur: "#8d8f99", chest: "#a7a9b2", head: "#9a9ca6", dark: "#7b7d88", eye: "#ffd23f" }): Rig {
  const { mats, b, s, eye, leg } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 0.62;
  body.add(s(0.36, c.fur, 0, 0.1, -0.08, 0.9, 0.78, 1.55), s(0.38, c.chest, 0, 0.16, 0.36, 0.95, 0.9, 0.85));
  const head = new THREE.Group();
  head.position.set(0, 0.38, 0.72);
  head.add(s(0.25, c.head, 0, 0, 0, 1, 0.9, 1), b(0.24, 0.18, 0.34, "#c9c3b8", 0, -0.08, 0.3), s(0.055, "#2a2230", 0, -0.02, 0.48));
  head.add(eye(c.eye, 0.09, 0.06, -0.11, 0.06, 0.225), eye(c.eye, 0.09, 0.06, 0.11, 0.06, 0.225));
  const earL = b(0.12, 0.2, 0.08, c.dark, -0.14, 0.26, -0.06), earR = b(0.12, 0.2, 0.08, c.dark, 0.14, 0.26, -0.06);
  head.add(earL, earR);
  body.add(head);
  const tail = s(0.1, c.dark, 0, 0.3, -0.75, 1, 1, 3.4);
  tail.rotation.x = -0.6;
  body.add(tail);
  const legs = [leg(0.16, 0.6, c.dark, -0.2, 0, 0.4), leg(0.16, 0.6, c.dark, 0.2, 0, 0.4), leg(0.16, 0.6, c.dark, -0.2, 0, -0.38), leg(0.16, 0.6, c.dark, 0.2, 0, -0.38)];
  body.add(...legs);
  return { root, body, legs, head, mats, baseY: 0.62 };
}

function makeBoar(): Rig {
  const { mats, b, s, eye, leg } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 0.55;
  body.add(s(0.45, "#6e4a33", 0, 0.12, -0.05, 0.95, 0.8, 1.4), s(0.3, "#4f3424", 0, 0.42, 0.1, 0.7, 0.5, 1.5));
  const head = new THREE.Group();
  head.position.set(0, 0.22, 0.66);
  head.add(s(0.3, "#7a5238", 0, 0, 0, 1, 0.9, 1.1), b(0.26, 0.2, 0.2, "#c99a82", 0, -0.06, 0.3));
  head.add(eye("#ff6a3a", 0.07, 0.05, -0.13, 0.08, 0.27), eye("#ff6a3a", 0.07, 0.05, 0.13, 0.08, 0.27));
  for (const sx of [-1, 1]) {
    const tusk = b(0.05, 0.05, 0.24, "#f3ecd8", sx * 0.15, -0.08, 0.32);
    tusk.rotation.x = -0.7;
    head.add(tusk, b(0.1, 0.16, 0.06, "#4f3424", sx * 0.2, 0.24, -0.05));
  }
  body.add(head);
  const legs = [leg(0.16, 0.48, "#4f3424", -0.22, 0, 0.36), leg(0.16, 0.48, "#4f3424", 0.22, 0, 0.36), leg(0.16, 0.48, "#4f3424", -0.22, 0, -0.38), leg(0.16, 0.48, "#4f3424", 0.22, 0, -0.38)];
  body.add(...legs);
  return { root, body, legs, head, mats, baseY: 0.55 };
}

function makeLizard(): Rig {
  const { mats, b, s, eye, leg } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 0.36;
  body.add(s(0.34, "#4f7a46", 0, 0.08, 0, 0.95, 0.55, 1.7));
  for (let i = 0; i < 4; i++) body.add(b(0.08, 0.14, 0.12, "#c9a24a", 0, 0.28, 0.35 - i * 0.24));
  const head = new THREE.Group();
  head.position.set(0, 0.14, 0.64);
  head.add(s(0.2, "#5d8c50", 0, 0, 0.08, 1, 0.65, 1.6));
  head.add(eye("#ffe24a", 0.07, 0.07, -0.13, 0.08, 0.12), eye("#ffe24a", 0.07, 0.07, 0.13, 0.08, 0.12));
  body.add(head);
  const tail = s(0.16, "#47703f", 0, 0.04, -0.85, 0.8, 0.5, 3.2);
  body.add(tail);
  const legs = [leg(0.12, 0.32, "#3f6537", -0.3, 0.05, 0.32), leg(0.12, 0.32, "#3f6537", 0.3, 0.05, 0.32), leg(0.12, 0.32, "#3f6537", -0.3, 0.05, -0.3), leg(0.12, 0.32, "#3f6537", 0.3, 0.05, -0.3)];
  legs.forEach((l, i) => (l.rotation.z = i % 2 ? -0.5 : 0.5));
  body.add(...legs);
  return { root, body, legs, head, mats, baseY: 0.36 };
}

function makeWisp(): Rig {
  const { mats, m, s, eye } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 1.0;
  const core = s(0.32, "#5fd0ff");
  (core.material as THREE.MeshLambertMaterial).emissive.set("#2a9fd6");
  const shellMat = new THREE.MeshLambertMaterial({ color: "#bdf0ff", transparent: true, opacity: 0.45, emissive: "#3aa7d8", depthWrite: false });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), shellMat);
  shell.scale.y = 1.25;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 12, 1, true), shellMat);
  tail.rotation.x = Math.PI;
  tail.position.y = -0.7;
  body.add(core, shell, tail);
  const head = new THREE.Group();
  head.add(eye("#ffffff", 0.1, 0.13, -0.13, 0.1, 0.5), eye("#ffffff", 0.1, 0.13, 0.13, 0.1, 0.5));
  body.add(head);
  void m;
  return { root, body, legs: [], head, mats, baseY: 1.0, float: true };
}

function makeGolem(): Rig {
  const { mats, b, s, eye, leg } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 0.95;
  body.add(s(0.75, "#a65a3c", 0, 0.75, 0, 1.15, 0.95, 0.85), s(0.5, "#8c4a32", 0, 1.35, -0.12, 1.4, 0.6, 0.9));
  body.add(b(0.36, 0.26, 0.2, "#ffb05a", 0, 0.78, 0.6));
  const head = new THREE.Group();
  head.position.set(0, 1.55, 0.25);
  head.add(s(0.36, "#b8653e", 0, 0, 0, 1.1, 0.8, 1), eye("#ffb347", 0.3, 0.07, 0, 0.04, 0.34));
  body.add(head);
  const arm = new THREE.Group();
  arm.position.set(0.95, 1.2, 0);
  arm.add(s(0.32, "#8c4a32"), s(0.3, "#a65a3c", 0, -0.55, 0, 1, 1.4, 1), s(0.42, "#7a4029", 0, -1.1, 0.12));
  const armL = new THREE.Group();
  armL.position.set(-0.95, 1.2, 0);
  armL.add(s(0.32, "#8c4a32"), s(0.3, "#a65a3c", 0, -0.55, 0, 1, 1.4, 1), s(0.42, "#7a4029", 0, -1.1, 0.12));
  body.add(arm, armL);
  const legs = [leg(0.4, 0.75, "#7a4029", -0.35, 0.15, 0), leg(0.4, 0.75, "#7a4029", 0.35, 0.15, 0)];
  body.add(...legs);
  return { root, body, legs, head, arm, mats, baseY: 0.95 };
}

function makeSkeleton(knight: boolean): Rig {
  const { mats, m, b, s, eye, leg } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 0.8;
  const bone = "#ece6d6", rust = knight ? "#5f6b7d" : "#7a5a3a";
  body.add(b(0.1, 0.62, 0.1, bone, 0, 0.4, 0));
  for (let i = 0; i < 3; i++) body.add(b(0.44 - i * 0.06, 0.06, 0.24, bone, 0, 0.62 - i * 0.12, 0));
  if (knight) body.add(b(0.62, 0.55, 0.38, rust, 0, 0.5, 0), b(0.3, 0.3, 0.06, "#8fd8ff", 0, 0.52, 0.2), b(0.78, 0.14, 0.42, "#454f5e", 0, 0.8, 0));
  else body.add(b(0.5, 0.16, 0.3, rust, 0, 0.1, 0));
  const head = new THREE.Group();
  head.position.set(0, 1.0, 0.02);
  head.add(s(0.22, bone, 0, 0.12, 0, 1, 1.05, 1.05), b(0.22, 0.1, 0.16, bone, 0, -0.04, 0.06));
  head.add(eye(knight ? "#8fd8ff" : "#ff5a3a", 0.08, 0.08, -0.08, 0.12, 0.215), eye(knight ? "#8fd8ff" : "#ff5a3a", 0.08, 0.08, 0.08, 0.12, 0.215));
  if (knight) head.add(s(0.26, "#5f6b7d", 0, 0.2, -0.02, 1, 0.75, 1.05), b(0.06, 0.3, 0.06, "#c94a3a", 0, 0.44, -0.04));
  body.add(head);
  const arm = new THREE.Group();
  arm.position.set(0.32, 0.72, 0);
  arm.add(b(0.07, 0.5, 0.07, bone, 0, -0.25, 0));
  if (knight) arm.add(b(0.08, 0.08, 1.2, "#b9c3cf", 0, -0.5, 0.5), b(0.3, 0.06, 0.08, "#8a6a3a", 0, -0.5, -0.06));
  const armL = new THREE.Group();
  armL.position.set(-0.32, 0.72, 0);
  armL.add(b(0.07, 0.5, 0.07, bone, 0, -0.25, 0));
  if (knight) armL.add(b(0.55, 0.65, 0.08, "#5f6b7d", -0.02, -0.4, 0.12));
  else {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.025, 5, 16, Math.PI), m("#6b4a2f"));
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
    bow.position.set(0, -0.48, 0.12);
    armL.add(bow);
  }
  body.add(arm, armL);
  const legs = [leg(0.08, 0.8, bone, -0.13, 0, 0), leg(0.08, 0.8, bone, 0.13, 0, 0)];
  body.add(...legs);
  return { root, body, legs, head, arm, mats, baseY: 0.8 };
}

function makeGoblin(): Rig {
  const { mats, b, s, eye, leg } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 0.55;
  body.add(s(0.32, "#7a5a3a", 0, 0.32, 0, 1, 0.95, 0.72), b(0.66, 0.16, 0.44, "#4f8a3a", 0, 0.05, 0));
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0.02);
  head.add(s(0.3, "#7fae4e", 0, 0.2, 0, 1, 0.9, 0.95), b(0.22, 0.1, 0.28, "#7fae4e", -0.36, 0.26, -0.04), b(0.22, 0.1, 0.28, "#7fae4e", 0.36, 0.26, -0.04));
  head.add(eye("#ff4b3a", 0.1, 0.07, -0.12, 0.24, 0.27), eye("#ff4b3a", 0.1, 0.07, 0.12, 0.24, 0.27), b(0.2, 0.05, 0.04, "#3a2a20", 0, 0.08, 0.26));
  head.add(s(0.3, "#5a3a24", 0, 0.36, -0.02, 1.05, 0.4, 1.0));
  body.add(head);
  const arm = new THREE.Group();
  arm.position.set(0.4, 0.56, 0);
  arm.add(b(0.15, 0.5, 0.15, "#7fae4e", 0, -0.25, 0));
  const club = b(0.18, 0.18, 0.85, "#8a5a34", 0, -0.5, 0.36);
  arm.add(club, s(0.17, "#6b4a2f", 0, -0.5, 0.72));
  const armL = new THREE.Group();
  armL.position.set(-0.4, 0.56, 0);
  armL.add(b(0.15, 0.5, 0.15, "#7fae4e", 0, -0.25, 0));
  body.add(arm, armL);
  const legs = [leg(0.19, 0.55, "#5a4630", -0.15, 0, 0), leg(0.19, 0.55, "#5a4630", 0.15, 0, 0)];
  body.add(...legs);
  return { root, body, legs, head, arm, mats, baseY: 0.55 };
}

function makeShroom(): Rig {
  const { mats, m, s, eye } = rigMaker();
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.85, 12), m("#efe6d2"));
  stem.position.y = 0.42;
  stem.castShadow = true;
  body.add(stem, eye("#3a1d3a", 0.09, 0.12, -0.12, 0.55, 0.31), eye("#3a1d3a", 0.09, 0.12, 0.12, 0.55, 0.31));
  const head = new THREE.Group();
  head.position.y = 0.85;
  const capM = new THREE.Mesh(new THREE.SphereGeometry(0.78, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m("#b84ad8"));
  capM.castShadow = true;
  head.add(capM);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    head.add(s(0.09, "#f5ecff", Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5, 1, 0.5, 1));
  }
  head.add(s(0.1, "#f5ecff", 0, 0.78, 0, 1, 0.5, 1));
  body.add(head);
  return { root, body, legs: [], head, mats, baseY: 0 };
}

function makeRig(kind: MobKind): Rig {
  switch (kind) {
    case "wolf": return makeWolf();
    case "alpha": return makeWolf({ fur: "#5a4038", chest: "#7a5a48", head: "#664a40", dark: "#3e2b25", eye: "#ff4a2a" });
    case "swolf": return makeWolf({ fur: "#dfe6ee", chest: "#f4f7fb", head: "#e8eef5", dark: "#b8c4d2", eye: "#6fd0ff" });
    case "goblin": return makeGoblin();
    case "shroom": return makeShroom();
    case "boar": return makeBoar();
    case "lizard": return makeLizard();
    case "wisp": return makeWisp();
    case "golem": return makeGolem();
    case "archer": return makeSkeleton(false);
    case "knight": return makeSkeleton(true);
  }
}

class Bar {
  g = new THREE.Group();
  fill: THREE.Mesh;
  constructor(scene: THREE.Scene, elite: boolean, label: string, color: string) {
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.2), new THREE.MeshBasicMaterial({ color: elite ? "#ffd36b" : "#1d2328", depthTest: false, transparent: true, opacity: 0.85 }));
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.11), new THREE.MeshBasicMaterial({ color: "#1d2328", depthTest: false }));
    const geo = new THREE.PlaneGeometry(1.2, 0.11);
    geo.translate(0.6, 0, 0);
    this.fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: elite ? "#ff8a2e" : "#e5483d", depthTest: false }));
    this.fill.position.set(-0.6, 0, 0.001);
    inner.position.z = 0.0005;
    bg.renderOrder = inner.renderOrder = 10;
    this.fill.renderOrder = 11;
    // level tag above the bar
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 48;
    const x = cv.getContext("2d")!;
    x.font = "700 30px Pretendard, 'Apple SD Gothic Neo', sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.lineWidth = 6;
    x.strokeStyle = "rgba(20,24,30,0.85)";
    x.strokeText(label, 128, 25);
    x.fillStyle = color;
    x.fillText(label, 128, 25);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.36), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
    tag.position.y = 0.3;
    tag.renderOrder = 12;
    this.g.add(bg, inner, this.fill, tag);
    this.g.visible = false;
    scene.add(this.g);
  }
}

type Spit = { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; dmg: number; arc: number; color: string };

export class Mob implements Target {
  spec: Spec;
  lv: number;
  private dmgMul: number;
  rig: Rig;
  pos = new THREE.Vector3();
  yaw = 0;
  hp: number;
  maxHp: number;
  state: "idle" | "chase" | "windup" | "strike" | "recover" | "stagger" | "dead" | "gone" = "idle";
  t = 0;
  cd = 1;
  flash = 0;
  radius: number;
  height: number;
  oneShot=false;
  respawnT = 0;
  detach(){this.rig.root.removeFromParent();this.bar.g.removeFromParent()}
  attach(){this.c.scene.add(this.rig.root,this.bar.g)}
  private bar: Bar;
  private wander = new THREE.Vector3();
  private kb = new THREE.Vector2();
  private walk = 0;
  private aim = new THREE.Vector3();
  private seen = false;

  private followed=false;
  constructor(public kind: MobKind, public camp: Camp, public elite: boolean, private c: Ctx, private mobs: MobManager) {
    this.spec = SPEC[kind];
    this.lv = camp.lv + (elite ? 1 : 0);
    this.rig = makeRig(kind);
    const s = (elite ? 1.35 : 1) * (kind === "alpha" ? 1.3 : 1);
    this.rig.root.scale.setScalar(s);
    const animal=['wolf','swolf','alpha','boar','lizard'].includes(kind),frost=kind==='swolf',mage=kind==='shroom'||kind==='wisp';
    const pigment=frost?'#8ce8ff':elite?'#ffbb48':mage?'#c3ff89':animal?'#ffe4ad':'#ca573b';
    for(const d of [-1,1])for(let j=0;j<(animal?3:2);j++){
      const horn=new THREE.Mesh(new THREE.ConeGeometry(animal?.102:.14,mage?.44:.33+j*.072,5),new THREE.MeshLambertMaterial({color:pigment}));
      horn.position.set(d*(.18+j*.064),kind==='boar'?-.08:mage?.31:.18,kind==='boar'?.49:-j*.15);horn.rotation.set(kind==='boar'?.79:-.44,0,-d*(mage?1.25:.33+j*.19));this.rig.head.add(horn);
    }
    if(animal)this.rig.body.scale.z=kind==='lizard'?1.42:1.17;
    if(kind==='golem'||kind==='knight')this.rig.body.scale.x=1.32;
    if(kind==='archer')this.rig.body.scale.y=1.22;
    this.radius = this.spec.radius * (elite ? 1.35 : 1);
    this.height = this.spec.height * (elite ? 1.35 : 1);
    this.dmgMul = 1.53*(1+(this.lv-1)*.072);
    this.maxHp = this.hp = Math.round(2.12*this.spec.hp * (elite ? 3 : 1) * (1 + (this.lv - 1) * 0.09));
    c.scene.add(this.rig.root);
    this.bar = new Bar(c.scene, elite, `Lv.${this.lv} ${this.name}`, elite ? "#ffd36b" : this.lv >= 12 ? "#d9c9ff" : this.lv >= 8 ? "#ffc29a" : this.lv >= 4 ? "#a8f0ee" : "#ffffff");
    if(this.rare)for(let j=-2;j<=2;j++){
      const tuft=new THREE.Mesh(new THREE.OctahedronGeometry(.25),new THREE.MeshBasicMaterial({color:'#67fff4'}));
      tuft.position.set(j*.16,1.25,.2);tuft.scale.y=2;tuft.rotation.z=-j*.32;this.rig.root.add(tuft);
    }
    this.spawn();
  }

  get alive() { return this.state !== "dead" && this.state !== "gone"; }
  get open() { return this.state === "recover" || this.state === "stagger"; }
  hide(){this.rig.root.visible=false;this.bar.g.visible=false}
  get rare(){return this.kind==='alpha'&&this.camp.x===38;}
  get name() { if(this.rare)return '희귀 · 별빛 갈기';return (this.elite ? "정예 " : "") + this.spec.name; }
  get aggro() { return this.state === "chase" || this.state === "windup" || this.state === "strike" || this.state === "recover"; }

  spawn() {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 5;
      const x = this.camp.x + Math.cos(a) * r, z = this.camp.z + Math.sin(a) * r;
      if (groundH(x, z) > -2 && mountainAmt(x, z) <= 0) { this.pos.set(x, groundH(x, z), z); break; }
      this.pos.set(this.camp.x, groundH(this.camp.x, this.camp.z), this.camp.z);
    }
    this.hp = this.maxHp;
    this.state = "idle";
    this.t = 0;
    this.seen = false;
    this.yaw = Math.random() * Math.PI * 2;
    this.wander.copy(this.pos);
    this.rig.root.visible = true;
    this.rig.root.position.copy(this.pos);
    this.rig.body.rotation.set(0, 0, 0);
  }

  slowT = 0;
  slow(sec: number) { this.slowT = Math.max(this.slowT, sec); }

  hit(dmg: number, from: THREE.Vector3, kb: number, quiet = false) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = quiet ? Math.max(this.flash, 0.4) : 1;
    this.seen = true;
    if (!quiet) {
      const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
      const k = (this.elite ? 0.4 : 1) * (kb || 2.5);
      this.kb.set((dx / d) * k, (dz / d) * k);
      this.c.burst(this.pos.clone().setY(this.pos.y + this.height * 0.6), this.kind === "shroom" ? "#e2b6ff" : this.kind === "wisp" ? "#bdf0ff" : "#fff1c4", 7, 6, 0.14);
    }
    if (this.hp <= 0) {
      this.state = "dead";
      this.t = 0;
      this.bar.g.visible = false;
      this.c.burst(this.pos.clone().setY(this.pos.y + 0.8), this.spec.blood, 18, 7, 0.22);
      this.c.onKill(this);
      return;
    }
    // heavy hits break small enemies' attacks
    if (quiet) { this.mobs.alert(this.camp); return; }
    const attacking = this.state === "windup" || this.state === "strike";
    const tough = this.elite || !!this.spec.heavy;
    if (attacking ? kb >= 7 && !tough : !tough || kb >= 7) {
      this.state = "stagger";
      this.t = 0;
    }
    this.mobs.alert(this.camp);
  }

  wake() { if (this.state === "idle") { this.state = "chase"; this.t = 0; this.cd = 0.4 + Math.random() * 0.8; this.seen = true; } }

  private faceTo(x: number, z: number, rate: number, dt: number) {
    let d = Math.atan2(x - this.pos.x, z - this.pos.z) - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += clamp(d, -rate * dt, rate * dt);
  }

  private step(dx: number, dz: number) {
    const nx = this.pos.x + dx, nz = this.pos.z + dz;
    const h = groundH(nx, nz);
    if (h < -2.5 || Math.abs(h - this.pos.y) > 0.8 || mountainAmt(nx, nz) > 0.5) return false;
    if (Math.hypot(nx - this.camp.x, nz - this.camp.z) > 26 || inTown(nx, nz)) return false;
    const q = { x: nx, z: nz };
    this.c.phys.pushOut(q, this.pos.y, this.height, this.radius * 0.8);
    if (Math.abs(groundH(q.x, q.z) - this.pos.y) > 0.8) return false;
    this.pos.x = q.x;
    this.pos.z = q.z;
    return true;
  }

  update(dt0: number, cam: THREE.Camera) {
    const c = this.c, r = this.rig, s = this.spec;
    this.slowT = Math.max(0, this.slowT - dt0);
    const dt = this.slowT > 0 && this.alive ? dt0 * 0.45 : dt0;
    this.flash = Math.max(0, this.flash - dt0 * 7);
    for (const m of r.mats) {
      m.emissive.setScalar(this.flash * 0.85);
      if (this.slowT > 0) m.emissive.add(FROST);
    }
    if (this.state === "gone") {
      this.respawnT -= dt;
      if (this.respawnT <= 0 && Math.hypot(c.playerPos.x - this.camp.x, c.playerPos.z - this.camp.z) > 34) this.spawn();
      return;
    }
    this.t += dt;
    if (this.state === "dead") {
      r.body.rotation.z = Math.min(1, this.t * 4) * 1.4;
      r.root.position.y = this.pos.y - Math.max(0, this.t - 0.6) * 1.2;
      if (this.t > 1.3) { this.state = "gone"; r.root.visible = false; this.respawnT = this.oneShot?Infinity:60; }
      return;
    }
    const p = c.playerPos, dx = p.x - this.pos.x, dz = p.z - this.pos.z, dist = Math.hypot(dx, dz);
    // far away and calm: skip the work and the drawing
    if (this.state === "idle" && dist > this.mobs.cull) { r.root.visible = false; this.bar.g.visible = false; return; }
    r.root.visible = true;
    const down = c.playerDown()||Math.hypot(p.x-Math.round(p.x/900)*900,p.z-44)<10||inTown(p.x,p.z);
    let move = 0;
    // knockback
    if (this.kb.lengthSq() > 0.01) {
      this.step(this.kb.x * dt, this.kb.y * dt);
      this.kb.multiplyScalar(Math.pow(0.004, dt));
    }

    if(down&&this.aggro){this.state="idle";this.wander.set(this.camp.x,0,this.camp.z)}
    switch (this.state) {
      case "idle": {
        if (Math.hypot(this.wander.x - this.pos.x, this.wander.z - this.pos.z) < 0.6 || this.t > 5) {
          if (Math.random() < dt * 0.8) {
            const a = Math.random() * Math.PI * 2, rr = Math.random() * 6;
            this.wander.set(this.camp.x + Math.cos(a) * rr, 0, this.camp.z + Math.sin(a) * rr);
            this.t = 0;
          }
        } else {
          this.faceTo(this.wander.x, this.wander.z, 3, dt);
          if (this.step(Math.sin(this.yaw) * s.speed * 0.3 * dt, Math.cos(this.yaw) * s.speed * 0.3 * dt)) move = 0.4;
          else this.wander.copy(this.pos);
        }
        if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.2 * dt);
        if (!down && dist < (this.oneShot?s.aggro:Math.min(s.aggro,this.lv<=5?10:14)) && Math.abs(p.y - this.pos.y) < 4) { this.wake(); this.mobs.alert(this.camp); }
        break;
      }
      case "chase": {
        if (down || Math.hypot(p.x - this.camp.x, p.z - this.camp.z) > 30 || inTown(p.x, p.z)) { this.state = "idle"; this.t = 0; this.wander.set(this.camp.x, 0, this.camp.z); break; }
        this.faceTo(p.x, p.z, 6, dt);
        this.cd -= dt;
        let want = 0;
        if (s.ranged) want = dist > 11 ? 1 : dist < 6 ? -0.8 : 0;
        else want = dist > s.reach * 0.75 ? 1 : 0;
        if (want) {
          // simple separation from the pack
          let sx = 0, sz = 0;
          for (const o of this.mobs.list) {
            if (o === this || !o.alive) continue;
            const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z, od = Math.hypot(ox, oz);
            if (od < 1.6 && od > 0.01) { sx += ox / od; sz += oz / od; }
          }
          if(dist>2.5 && dist<9 && ['wolf','swolf','alpha'].includes(this.kind)){
            const flank=this.camp.x>0?1.55:-1.55;
            sx+=Math.cos(this.yaw)*flank; sz-=Math.sin(this.yaw)*flank;
          }
          const sp = s.speed * 1.15 * want * (this.elite ? 1.1 : 1);
          if (this.step((Math.sin(this.yaw) * sp + sx * 2) * dt, (Math.cos(this.yaw) * sp + sz * 2) * dt)) move = Math.abs(want);
        }
        if (this.cd <= 0 && dist < s.reach && Math.abs(p.y - this.pos.y) < 3 && this.mobs.turn()) {
          this.state = "windup";
          this.t = 0;
          if (s.ranged) this.aim.set(p.x, groundH(p.x, p.z), p.z);
        }
        break;
      }
      case "windup": {
        const wind = s.wind * (this.elite ? 0.85 : 1);
        this.faceTo(s.ranged ? this.aim.x : p.x, s.ranged ? this.aim.z : p.z, s.ranged ? 4 : 2.2, dt);
        if (this.t >= wind) {
          this.state = "strike";
          this.t = 0;
          if (s.ranged) {
            this.mobs.spit(this.pos.clone().setY(this.pos.y + this.height * 0.9), this.aim.clone(), Math.round(s.dmg * this.dmgMul * (this.elite ? 1.5 : 1)), s.shot!);
          }
        }
        break;
      }
      case "strike": {
        if (!s.ranged) {
          if (this.t < 0.2) this.step(Math.sin(this.yaw) * s.dash * dt, Math.cos(this.yaw) * s.dash * dt);
          if (this.t - dt < 0.12 && this.t >= 0.12) {
            const f = s.reach * 0.55, cx = this.pos.x + Math.sin(this.yaw) * f * 0.6, cz = this.pos.z + Math.cos(this.yaw) * f * 0.6;
            c.impact(new THREE.Vector3(cx,this.pos.y,cz),-1,s.heavy?'#ffc067':'#ffe8ab');
            if (Math.hypot(p.x - cx, p.z - cz) < s.reach * 0.6 + 0.6 + (this.elite ? 0.3 : 0) && Math.abs(p.y - this.pos.y) < 1.8)
              c.hurtPlayer(Math.round(s.dmg * this.dmgMul * (this.elite ? 1.6 : 1)), this.pos, s.heavy ? "heavy" : "light");
          }
        }
        if (this.t > 0.3) { this.state = "recover"; this.t = 0; }
        break;
      }
      case "recover":
        if(!s.ranged && !this.followed && this.t>=.23 && this.t-dt<.23 && dist<s.reach*1.2 && !down && Math.random()<.28&&this.mobs.turn()){
          this.followed=true;this.state='windup';this.t=0;break;
        }
        if (this.t > 0.55) { this.state = "chase"; this.t = 0; this.followed=false; this.cd = .85 * s.cd * (0.7 + Math.random() * 0.6); }
        break;
      case "stagger":
        if (this.t > 0.32) { this.state = "chase"; this.t = 0; this.cd = Math.max(this.cd, 0.4); }
        break;
    }

    // ground + pose
    this.pos.y = groundH(this.pos.x, this.pos.z);
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    this.walk += dt * (move * s.speed * 2.2);
    const sw = Math.sin(this.walk) * Math.min(1, move);
    const legs = r.legs;
    if (legs.length === 4) { legs[0].rotation.x = legs[3].rotation.x = sw * 0.8; legs[1].rotation.x = legs[2].rotation.x = -sw * 0.8; }
    else if (legs.length === 2) { legs[0].rotation.x = sw * 0.8; legs[1].rotation.x = -sw * 0.8; }
    let lean = 0, armX = -0.2, squash = 1;
    if (this.state === "windup") {
      const k = Math.min(1, this.t / s.wind);
      lean = -0.35 * k;
      armX = -2.6 * k;
      squash = 1 - 0.25 * k;
      this.rig.head.position.x = Math.sin(this.t * 40) * 0.03 * k;
    } else if (this.state === "strike") {
      lean = 0.35;
      armX = 0.4;
      squash = 1.2;
    } else if (this.state === "stagger") lean = -0.3;
    r.body.rotation.x = lean+(s.heavy&&this.state==='windup'?.45:0);
    if (r.arm) r.arm.rotation.x = armX;
    if (this.kind === "shroom") { r.body.scale.set(2 - squash, squash, 2 - squash); r.body.position.y = Math.abs(Math.sin(this.walk)) * 0.1; }
    else if (r.float) { r.body.position.y = r.baseY + Math.sin(this.t * 2.4 + this.camp.x) * 0.15; r.body.scale.setScalar(2 - squash * 0.9 - 0.1 + (squash - 1) * 0.1); }
    else if (legs.length === 4) r.body.position.y = r.baseY + (this.state === "strike" ? 0.25 : 0);

    const bar = this.bar.g;
    bar.visible = (this.seen || dist < 20) && dist < 40 && cam.position.distanceTo(bar.position.set(this.pos.x, this.pos.y + this.height + 0.55, this.pos.z)) > 3.2;
    if (bar.visible) {
      bar.position.set(this.pos.x, this.pos.y + this.height + 0.55, this.pos.z);
      bar.quaternion.copy(cam.quaternion);
      this.bar.fill.scale.x = Math.max(0.001, this.hp / this.maxHp);
    }
  }
}

export class MobManager {
  list: Mob[] = [];
  cull = 110;
  private spits: Spit[] = [];
  private spitGeo = new THREE.IcosahedronGeometry(1, 1);
  private spitMats = new Map<string, THREE.MeshBasicMaterial>();

  constructor(private c: Ctx) {
    this.enter(0);
  }
  challenge(x:number,z:number,level:number,count:number){
    const kinds:MobKind[]=level>10?['knight','lizard','archer','swolf']:level>5?['boar','wolf','shroom','archer']:['wolf','goblin','wolf'];
    const camp={x,z,kinds,lv:level};
    return Array.from({length:count},(_,i)=>{const m=new Mob(kinds[i%kinds.length],camp,i===0&&level>=8,this.c,this);m.oneShot=true;m.wake();this.list.push(m);return m});
  }
  private zones=new Map<number,Mob[]>();
  private gate=0;
  private alarm=false;
  private supportCooldown=0;
  campAlarm?:THREE.Mesh;
  turn(){if(this.gate>0)return false;this.gate=this.list.length<34?.52:.38;return true}
  enter(id:number){
    if(this.zones.get(id)===this.list)return;
    this.calm();for(const m of this.list){m.hide();m.detach()}
    for(const s of this.spits)this.c.scene.remove(s.mesh);this.spits=[];
    if(this.campAlarm)this.c.scene.remove(this.campAlarm);
    this.alarm=id>0;this.supportCooldown=0;
    if(id){const marker=new THREE.Mesh(new THREE.OctahedronGeometry(.72),new THREE.MeshBasicMaterial({color:'#ff6459'}));const x=id*900+13;marker.position.set(x,groundH(x,24)+1.35,24);this.c.scene.add(marker);this.campAlarm=marker}
    if(this.zones.has(id)){this.list=this.zones.get(id)!;for(const m of this.list)m.attach();return}
    this.list=[];this.zones.set(id,this.list);
    const local:MobKind[][]=[[],['golem','goblin','archer','wolf'],['swolf','swolf','wisp','knight'],['boar','shroom','archer','lizard'],['lizard','wisp','golem','archer'],['knight','swolf','wisp','archer'],['golem','wolf','archer'],['boar','goblin','shroom'],['knight','wisp','swolf']];
    const tier=[0,4,6,8,10,13,7,11,15][id];
    const packs:Camp[]=id?[[-28,30],[28,30],[-41,7],[40,6],[-14,5],[13,-7],[-40,-19],[41,-22]].map(([x,z],j)=>{
      const count=tier<6?3+j%2:tier<10?4+j%3:j>=5?6+j%4:5;
      const pool=local[id];return {x:id*900+x,z,lv:tier+j%2,kinds:Array.from({length:count},(_,i)=>pool[(j+i)%pool.length])};
    }):CAMPS.filter(c=>Math.abs(c.x)<=68&&c.z>=-110&&c.z<=48&&!inTown(c.x,c.z));
    for(const [j,camp] of packs.entries()){
      const group=camp.kinds.slice();while(group.length<3)group.push(j%2?'wolf':'goblin');
      group.forEach((k,i)=>this.list.push(new Mob(k,camp,i===0&&(camp.x===38||j>=5),this.c,this)));
    }
  }
  disarm(){if(!this.alarm)return false;this.alarm=false;if(this.campAlarm)this.c.scene.remove(this.campAlarm);return true}
  alert(camp: { x: number; z: number }) {
    let reinforcements=this.supportCooldown>0?0:2;
    for(const m of this.list){
      if(!m.alive||m.aggro)continue;
      if(m.camp===camp)m.wake();
      else if(this.alarm&&reinforcements&&camp.z<20&&Math.hypot(camp.x-m.camp.x,camp.z-m.camp.z)<28&&m.pos.distanceTo(this.c.playerPos)<24){m.wake();this.supportCooldown=14;reinforcements--}
    }
  }

  spit(from: THREE.Vector3, to: THREE.Vector3, dmg: number, shot: NonNullable<Spec["shot"]>) {
    let mat = this.spitMats.get(shot.color);
    if (!mat) this.spitMats.set(shot.color, (mat = new THREE.MeshBasicMaterial({ color: shot.color })));
    const mesh = new THREE.Mesh(this.spitGeo, mat);
    mesh.scale.setScalar(shot.size);
    if (shot.arc < 1) mesh.scale.z = shot.size * 4;
    mesh.position.copy(from);
    this.c.scene.add(mesh);
    this.spits.push({ mesh, from, to, t: 0, dur: (0.75 + from.distanceTo(to) * 0.025) / shot.speed, dmg, arc: shot.arc, color: shot.color });
  }

  update(dt: number, cam: THREE.Camera) {
    this.gate-=dt;this.supportCooldown-=dt;
    if(this.alarm&&this.campAlarm)this.campAlarm.rotation.y+=dt*2;
    for(let i=this.list.length-1;i>=0;i--){
      const m=this.list[i];
      if(m.oneShot&&m.state==='gone'){m.detach();this.list.splice(i,1);continue}
      if(m.state==='idle'&&m.pos.distanceToSquared(this.c.playerPos)>Math.min(this.cull,49)**2){m.hide();continue}
      m.update(dt,cam);
    }
    const p = this.c.playerPos;
    for (let i = this.spits.length - 1; i >= 0; i--) {
      const s = this.spits[i];
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      s.mesh.position.lerpVectors(s.from, s.to, k);
      s.mesh.position.y += Math.sin(k * Math.PI) * s.arc;
      if (s.arc < 1) s.mesh.lookAt(s.to); else s.mesh.rotation.x += dt * 9;
      if (k >= 1) {
        this.c.impact(s.to,-1,s.color);
        this.c.burst(s.to.clone().setY(s.to.y + 0.3), s.color, 14, 5, 0.18);
        if (Math.hypot(p.x - s.to.x, p.z - s.to.z) < 1.6 && Math.abs(p.y - s.to.y) < 1.6) this.c.hurtPlayer(s.dmg, s.to, "light");
        this.c.scene.remove(s.mesh);
        this.spits.splice(i, 1);
      }
    }
  }

  /** player died or respawned: calm everyone down */
  calm() {
    for (const m of this.list) if (m.alive) { m.state = "idle"; m.t = 0; }
  }
}
