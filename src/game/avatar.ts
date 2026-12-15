import * as THREE from "three";
import { ARM, ball, box, cap, mat, type Rig } from "./models";
import type { Gear } from "./gear";

/** what the player picked in the character maker */
export type Look = {
  name: string; sex: 0 | 1; hair: number; hairColor: number; eyes: number; eyeColor: number;
  brow: number; blush: boolean; beard: number; skin: number; height: number; build: number;
};

export const SKIN = ["#f8dcc0", "#f1c7a0", "#e2ad80", "#c98d5e", "#9c6743", "#6e452b"];
export const HAIR_COLOR = ["#26201e", "#5a3a24", "#8c5c34", "#d0a25a", "#efdc9a", "#b8432c", "#80868f", "#f4f4f2", "#3f66c8", "#d4689c"];
export const EYE_COLOR = ["#2a2230", "#6a4226", "#3a7cc0", "#3f8a48", "#8a4fc0"];
export const HAIR_NAME = ["짧은 머리", "덮은 머리", "뾰족 머리", "묶은 꽁지", "단발", "긴 생머리", "양갈래", "민머리"];
export const EYE_NAME = ["동글", "가늘게", "큼직"];
export const BROW_NAME = ["가늘게", "보통", "굵게"];
export const BEARD_NAME = ["없음", "짧게", "덥수룩"];
export const HEIGHT_NAME = ["작게", "보통", "크게"];
export const BUILD_NAME = ["마른", "보통", "건장"];
const NAMES = [["도윤", "하준", "서진", "태오", "민혁", "건우", "재민", "우진"], ["서아", "하린", "지유", "윤슬", "다온", "채원", "소율", "예린"]];

export function defaultLook(sex: 0 | 1 = 0): Look {
  return { name: "", sex, hair: sex ? 4 : 0, hairColor: 1, eyes: 0, eyeColor: 0, brow: sex ? 0 : 1, blush: !!sex, beard: 0, skin: 1, height: 1, build: 1 };
}

export function randomLook(r: () => number = Math.random, keepName?: string): Look {
  const pick = (n: number) => Math.floor(r() * n);
  const sex = (r() < 0.5 ? 0 : 1) as 0 | 1;
  return {
    name: keepName ?? NAMES[sex][pick(8)], sex, hair: sex ? [3, 4, 5, 6, 0, 1][pick(6)] : [0, 1, 2, 3, 7, 0][pick(6)],
    hairColor: r() < 0.75 ? pick(5) : pick(10), eyes: pick(3), eyeColor: pick(5), brow: pick(3), blush: r() < (sex ? 0.7 : 0.25),
    beard: !sex && r() < 0.3 ? 1 + pick(2) : 0, skin: pick(6), height: pick(3), build: pick(3),
  };
}

export function validLook(l: any): l is Look {
  return l && typeof l === "object" && typeof l.name === "string" && (l.sex === 0 || l.sex === 1) && [l.hair, l.hairColor, l.eyes, l.eyeColor, l.brow, l.beard, l.skin, l.height, l.build].every((v) => Number.isInteger(v) && v >= 0);
}

/** extra props for villagers and shopkeepers */
export type Extra = "smith" | "tailor" | "merchant" | "barber" | "lord";
export type MakeOpts = { top?: string; bottom?: string; extra?: Extra };

type BodyPal = { main: string; dark: string; light: string; trim: string; sleeve: string; bracer: string };
const BODY: BodyPal[] = [
  { main: "#b9a789", dark: "#8f7d62", light: "#cdbb98", trim: "#8a7650", sleeve: "skin", bracer: "#d8c9a8" },
  { main: "#a8743f", dark: "#6f4a2a", light: "#c08a52", trim: "#5a3a22", sleeve: "#d9ccb0", bracer: "#6f4a2a" },
  { main: "#66703a", dark: "#454b26", light: "#7f8a4a", trim: "#3a2c1c", sleeve: "#4f5630", bracer: "#3a2c1c" },
  { main: "#b5503a", dark: "#7f3326", light: "#d9774f", trim: "#c9c2b5", sleeve: "#8a3a2a", bracer: "#c9c2b5" },
  { main: "#e9eef4", dark: "#bfcbd8", light: "#ffffff", trim: "#4f72ab", sleeve: "#d7e0ea", bracer: "#f6f8fb" },
];
const PANTS = ["#8c7a5e", "#7a5232", "#4a4630", "#5a3c34", "#c9d3df"];
const METAL = "#c9c2b5";

function shift(hex: string, k: number) {
  return "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();
}

/** a fresh material per hex keeps the shared cache; hair and skin are plain colours */
function hairPart(group: THREE.Object3D, m: THREE.Mesh, kind: "top" | "hang") {
  m.userData.hair = kind;
  group.add(m);
  return m;
}

function buildHair(head: THREE.Mesh, style: number, c: string) {
  const top = (m: THREE.Mesh) => hairPart(head, m, "top");
  const hang = (m: THREE.Mesh) => hairPart(head, m, "hang");
  if (style === 7) return;
  const capM = new THREE.Mesh(new THREE.SphereGeometry(style === 1 ? 0.258 : 0.25, 16, 10, 0, Math.PI * 2, 0, Math.PI * (style === 1 ? 0.6 : 0.55)), mat(c));
  capM.position.set(0, 0.03, -0.02);
  capM.rotation.x = style === 1 ? -0.12 : -0.35;
  capM.castShadow = true;
  top(capM);
  top(ball(0.2, c, 0, 0.03, -0.09, 1.2, 1.05, 0.9));
  const fringe = () => {
    top(ball(0.09, c, -0.08, 0.17, 0.14, 1.6, 0.6, 0.8));
    top(ball(0.07, c, 0.1, 0.16, 0.15, 1.4, 0.6, 0.8));
  };
  if (style === 0) {
    fringe();
    const tuft = ball(0.07, c, -0.05, 0.27, 0.02, 1, 1.5, 1);
    tuft.rotation.set(0.5, 0.3, 0.3);
    top(tuft);
  } else if (style === 1) {
    const f = box(0.42, 0.08, 0.1, c, 0, 0.15, 0.18);
    f.rotation.x = 0.35;
    top(f);
    top(ball(0.08, c, -0.2, 0.04, 0.08, 0.7, 1.2, 1));
    top(ball(0.08, c, 0.2, 0.04, 0.08, 0.7, 1.2, 1));
  } else if (style === 2) {
    fringe();
    const cone = new THREE.ConeGeometry(0.065, 0.24, 6);
    const spikes: [number, number, number, number, number][] = [[0, 0.28, 0.06, -0.3, 0], [-0.11, 0.25, 0, -0.2, 0.5], [0.11, 0.25, 0, -0.2, -0.5], [0, 0.24, -0.12, -0.9, 0], [-0.12, 0.18, -0.12, -0.8, 0.6], [0.12, 0.18, -0.12, -0.8, -0.6]];
    for (const [x, y, z, rx, rz] of spikes) {
      const s = new THREE.Mesh(cone, mat(c));
      s.position.set(x, y, z);
      s.rotation.set(rx, 0, rz);
      top(s);
    }
  } else if (style === 3) {
    fringe();
    hang(ball(0.06, c, 0, 0.1, -0.25));
    const tail = cap(0.065, 0.26, c, 0, -0.08, -0.31);
    tail.rotation.x = 0.35;
    hang(tail);
  } else if (style === 4) {
    const f = ball(0.12, c, 0.06, 0.16, 0.15, 1.8, 0.6, 0.8);
    f.rotation.z = -0.25;
    top(f);
    hang(ball(0.2, c, -0.14, -0.05, -0.01, 0.5, 1.0, 1.0));
    hang(ball(0.2, c, 0.14, -0.05, -0.01, 0.5, 1.0, 1.0));
    hang(ball(0.22, c, 0, -0.05, -0.1, 1.15, 0.95, 0.85));
  } else if (style === 5) {
    fringe();
    hang(box(0.42, 0.56, 0.12, c, 0, -0.22, -0.16));
    hang(cap(0.07, 0.3, c, -0.19, -0.13, -0.02));
    hang(cap(0.07, 0.3, c, 0.19, -0.13, -0.02));
  } else if (style === 6) {
    fringe();
    for (const sx of [-1, 1]) {
      hang(ball(0.06, c, sx * 0.21, 0.08, -0.1));
      const t = cap(0.065, 0.3, c, sx * 0.27, -0.14, -0.12);
      t.rotation.z = sx * 0.2;
      hang(t);
    }
  }
}

function buildFace(head: THREE.Mesh, l: Look, skin: string) {
  const fem = l.sex === 1, ec = EYE_COLOR[l.eyeColor], hc = HAIR_COLOR[l.hairColor];
  for (const sx of [-1, 1]) {
    const x = sx * 0.085;
    if (l.eyes === 1) head.add(ball(0.03, ec, x, 0, 0.217, 1.35, 0.6, 0.6));
    else if (l.eyes === 2) head.add(ball(0.042, ec, x, -0.005, 0.212, 1, 1.2, 0.6), ball(0.015, "#ffffff", x + 0.012, 0.018, 0.236));
    else head.add(ball(0.032, ec, x, 0, 0.215, 1, 1.25, 0.6), ball(0.011, "#ffffff", x + 0.01, 0.015, 0.232));
    if (fem) {
      const lash = box(0.07, 0.016, 0.02, "#2a2230", x + sx * 0.008, l.eyes === 2 ? 0.05 : 0.04, 0.214);
      lash.rotation.z = -sx * 0.18;
      head.add(lash);
    }
    const bh = [0.012, 0.02, 0.032][l.brow];
    const brow = box(0.08, bh, 0.02, shift(hc, 0.75), sx * 0.09, 0.08, 0.214);
    brow.rotation.z = sx * 0.12;
    head.add(brow);
    if (l.blush) head.add(ball(0.035, "#ec9a88", sx * 0.145, -0.07, 0.18, 1.2, 0.6, 0.5));
    head.add(ball(0.045, skin, sx * 0.235, 0, 0, 0.5, 1, 0.8));
  }
  head.add(ball(0.025, shift(skin, 0.93), 0, -0.03, 0.235, 1, 0.9, 0.8));
  if (fem) head.add(ball(0.022, "#d46e66", 0, -0.1, 0.218, 1.4, 0.55, 0.5));
  else head.add(box(0.055, 0.012, 0.012, "#8a4a3a", 0, -0.1, 0.226));
  if (l.beard) {
    const big = l.beard === 2;
    head.add(ball(big ? 0.2 : 0.17, hc, 0, big ? -0.15 : -0.12, 0.05, 1.12, big ? 0.95 : 0.62, 1));
    head.add(box(big ? 0.15 : 0.11, 0.035, 0.035, hc, 0, -0.07, 0.226));
  }
}

function buildHeadGear(head: THREE.Mesh, tier: number) {
  if (!tier) return;
  const dome = (r: number, c: string, open = 0.52, rx = -0.12) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * open), mat(c));
    m.position.set(0, 0.02, -0.01);
    m.rotation.x = rx;
    m.castShadow = true;
    head.add(m);
    return m;
  };
  const ring = (r: number, t: number, c: string, y: number) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 20), mat(c));
    m.rotation.x = Math.PI / 2 - 0.12;
    m.position.y = y;
    head.add(m);
  };
  if (tier === 1) {
    dome(0.262, "#9a6a3c");
    ring(0.25, 0.028, "#6f4a2a", 0.05);
  } else if (tier === 2) {
    dome(0.265, "#5f6936");
    ring(0.3, 0.035, "#454b26", 0.04);
    head.add(box(0.05, 0.12, 0.04, "#3a2c1c", -0.2, -0.08, 0.06), box(0.05, 0.12, 0.04, "#3a2c1c", 0.2, -0.08, 0.06));
  } else if (tier === 3) {
    dome(0.272, METAL, 0.56);
    ring(0.265, 0.03, "#a39b8e", 0.02);
    head.add(box(0.04, 0.14, 0.04, "#a39b8e", 0, 0.0, 0.26));
    head.add(box(0.05, 0.1, 0.36, "#b5463a", 0, 0.29, -0.02));
  } else {
    dome(0.282, "#f3f6f9", 0.55, -0.08);
    ring(0.265, 0.065, "#ffffff", 0.03);
    head.add(ball(0.08, "#f6f8fb", -0.23, -0.1, 0, 0.7, 1.3, 1), ball(0.08, "#f6f8fb", 0.23, -0.1, 0, 0.7, 1.3, 1));
    head.add(ball(0.06, "#4f72ab", 0, 0.31, -0.02));
  }
  head.traverse((o) => { if (o.userData.hair === "top") o.visible = false; });
}

function arm(x: number, tier: number, skin: string, pal: BodyPal, top?: string) {
  const g = new THREE.Group();
  g.rotation.order = "YXZ";
  g.position.set(x, ARM.y, 0);
  const sleeve = pal.sleeve === "skin" ? skin : top && tier <= 1 ? shift(top, 1.1) : pal.sleeve;
  g.add(ball(0.13, top ? shift(top, 0.85) : pal.dark, 0, 0.02, 0, 1.1, 0.85, 1.1));
  g.add(cap(0.082, ARM.upper - 0.1, sleeve, 0, -ARM.upper / 2, 0));
  if (tier === 0) g.add(cap(0.09, 0.05, top ?? pal.main, 0, -0.08, 0));
  if (tier >= 2) g.add(ball(tier === 4 ? 0.16 : 0.15, tier === 3 ? METAL : tier === 4 ? "#ffffff" : pal.dark, 0, 0.06, 0, 1.15, 0.6, 1.15));
  const el = new THREE.Group();
  el.position.y = -ARM.upper;
  el.add(cap(0.068, 0.16, tier >= 3 ? pal.sleeve : skin, 0, -0.1, 0));
  el.add(cap(0.085, 0.06, pal.bracer, 0, -0.22, 0));
  el.add(ball(0.075, skin, 0, -ARM.fore, 0, 1, 1.1, 1.05));
  el.add(ball(.04,skin,.054,-ARM.fore+.02,.028),cap(.087,.036,'#edb75e',0,-.19,0),ball(.078,pal.bracer,0,0,0));
  g.add(el);
  return { g, el };
}

function leg(x: number, legs: number, feet: number, skin: string, bottom?: string) {
  const g = new THREE.Group();
  g.position.set(x, 0.95, 0);
  const pc = bottom ?? PANTS[legs];
  g.add(cap(0.11, 0.26, pc, 0, -0.22, 0));
  const kn = new THREE.Group();
  kn.position.y = -0.44;
  const bare = legs === 0 && !bottom;
  kn.add(cap(0.095, 0.18, bare ? skin : pc, 0, -0.12, 0));
  if (bare) kn.add(cap(0.104, 0.03, shift(pc, 0.85), 0, -0.01, 0));
  if (legs === 3) kn.add(ball(0.07, METAL, 0, 0.0, 0.08, 1.1, 1, 0.6));
  if (legs === 4) kn.add(cap(0.11, 0.02, "#ffffff", 0, -0.04, 0));
  if (feet === 0) {
    kn.add(cap(0.072, 0.1, skin, 0, -0.33, 0));
    kn.add(box(0.16, 0.08, 0.27, skin, 0, -0.44, 0.05));
  } else {
    const c = ["", "#6b4a2f", "#4a3a24", "#8f3f2a", "#f2f5f8"][feet];
    kn.add(cap(feet >= 2 ? 0.115 : 0.105, feet >= 2 ? 0.12 : 0.04, c, 0, feet >= 2 ? -0.3 : -0.36, 0.01));
    kn.add(box(0.21, 0.12, 0.33, c, 0, -0.43, 0.05));
    if (feet === 3) kn.add(box(0.16, 0.08, 0.1, METAL, 0, -0.42, 0.19));
    if (feet === 4) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.05, 6, 14), mat("#ffffff"));
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.2;
      kn.add(cuff);
      kn.add(box(0.22, 0.04, 0.34, "#4f72ab", 0, -0.49, 0.05));
    }
  }
  g.add(kn);
  return { g, kn };
}

function buildBody(shape: THREE.Group, tier: number, fem: boolean, pal: BodyPal, opts: MakeOpts) {
  const main = opts.top ?? pal.main, dark = opts.top ? shift(opts.top, 0.75) : pal.dark, light = opts.top ? shift(opts.top, 1.15) : pal.light;
  const tunic = new THREE.Mesh(new THREE.CylinderGeometry(fem ? 0.26 : 0.27, fem ? 0.21 : 0.23, 0.62, 16, 1), mat(main));
  tunic.scale.z = 0.62;
  tunic.position.y = 0.36;
  tunic.castShadow = true;
  shape.add(tunic);
  shape.add(ball(0.27, main, 0, 0.62, 0, 1.15, 0.45, 0.66));
  shape.add(ball(0.2, light, 0, 0.45, 0.07, 1, 1.15, 0.5));
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(fem ? 0.23 : 0.24, fem ? 0.31 : 0.29, 0.24, tier === 0 ? 7 : 16, 1, true), new THREE.MeshLambertMaterial({ color: dark, side: THREE.DoubleSide, flatShading: tier === 0 }));
  hem.scale.z = 0.7;
  hem.position.y = -0.08;
  hem.castShadow = true;
  shape.add(hem);
  const belt = (c: string, t = 0.05) => {
    const b = new THREE.Mesh(new THREE.TorusGeometry(fem ? 0.215 : 0.235, t, 6, 18), mat(c));
    b.rotation.x = Math.PI / 2;
    b.scale.y = 0.66;
    b.position.y = 0.06;
    shape.add(b);
  };
  if (tier === 0) {
    belt(pal.trim, 0.03);
    shape.add(box(0.1, 0.09, 0.02, pal.dark, 0.1, 0.46, 0.16), box(0.08, 0.08, 0.02, "#d8c69e", -0.12, 0.24, 0.15));
    for (const a of [-0.9, 0.2, 1.4, 2.6]) {
      const r = box(0.07, 0.07, 0.02, dark, Math.sin(a) * 0.27, -0.22, Math.cos(a) * 0.19);
      r.rotation.set(0, a, 0.78);
      shape.add(r);
    }
  } else {
    belt(pal.trim);
    shape.add(box(0.12, 0.09, 0.04, tier === 3 ? "#e8c35a" : "#d6b25a", 0, 0.06, 0.17));
  }
  if (tier === 1) {
    const strap = box(0.08, 0.78, 0.38, pal.dark, 0, 0.36, 0);
    strap.rotation.z = 0.72;
    shape.add(strap);
    shape.add(box(0.13, 0.15, 0.1, "#8a6040", 0.26, 0.0, 0.1));
  } else if (tier === 2) {
    for (const s of [-1, 1]) {
      const strap = box(0.07, 0.8, 0.38, pal.trim, 0, 0.36, 0);
      strap.rotation.z = 0.68 * s;
      shape.add(strap);
    }
  } else if (tier === 3) {
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.255 - i * 0.012, 0.03, 5, 18), mat(i % 2 ? pal.light : pal.dark));
      band.rotation.x = Math.PI / 2;
      band.scale.y = 0.64;
      band.position.y = 0.2 + i * 0.13;
      shape.add(band);
    }
    shape.add(box(0.3, 0.26, 0.06, METAL, 0, 0.47, 0.16));
  } else if (tier === 4) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.075, 7, 16), mat("#ffffff"));
    collar.rotation.x = Math.PI / 2;
    collar.scale.y = 0.75;
    collar.position.y = 0.7;
    shape.add(collar);
    shape.add(box(0.06, 0.5, 0.04, pal.trim, 0, 0.36, 0.17));
  }
  if (opts.extra === "smith") shape.add(box(0.42, 0.56, 0.04, "#3b3530", 0, 0.22, 0.19));
  if (opts.extra === "barber") shape.add(box(0.4, 0.5, 0.04, "#f2f2ee", 0, 0.24, 0.19));
  if (opts.extra === "tailor") {
    const tape = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 4, 16, Math.PI * 1.3), mat("#f2c84b"));
    tape.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI * 0.85);
    tape.position.set(0, 0.68, 0.04);
    shape.add(tape);
  }
  if (opts.extra === "lord") {
    shape.add(box(0.08, 0.66, 0.04, "#e8c35a", 0, 0.3, 0.18));
    const fur = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 7, 16), mat("#f6f2ea"));
    fur.rotation.x = Math.PI / 2;
    fur.scale.y = 0.7;
    fur.position.y = 0.7;
    shape.add(fur);
  }
}

/** the character faces +z; its right side is -x */
export function makePlayer(look: Look, gear: Gear, opts: MakeOpts = {}): Rig {
  const fem = look.sex === 1, skin = SKIN[look.skin] ?? SKIN[1];
  const pal = BODY[gear.body] ?? BODY[0];
  const root = new THREE.Group(), body = new THREE.Group(), torso = new THREE.Group();
  root.add(body);
  body.add(torso);
  torso.position.y = 0.95;
  root.scale.setScalar([0.92, 1, 1.07][look.height] ?? 1);
  const bw = ([0.88, 1, 1.14][look.build] ?? 1) * (fem ? 0.93 : 1.03);
  const shape = new THREE.Group();
  shape.scale.set(bw, 1, 1 + (bw - 1) * 0.6);
  torso.add(shape);
  buildBody(shape, gear.body, fem, pal, opts);
  torso.add(cap(0.07, 0.04, skin, 0, 0.74, 0));
  const head = ball(0.235, skin, 0, 0.94, 0, fem ? 0.96 : 1, 1.05, 1);
  buildHair(head, look.hair, HAIR_COLOR[look.hairColor] ?? HAIR_COLOR[1]);
  buildFace(head, look, skin);
  head.scale.multiplyScalar(1.19);head.position.y+=.045;
  const hair=HAIR_COLOR[look.hairColor];
  if(look.hair<6)for(let i=-3;i<=3;i++){
    const lock=new THREE.Mesh(new THREE.ConeGeometry(.056,.13+.04*Math.cos(i*2+look.hair),6),mat(i%2?hair:shift(hair,1.18)));
    lock.position.set(i*.055,.144+.018*Math.abs(i),.211-i*i*.006);lock.rotation.set(.24,0,Math.PI+.32*Math.sin(look.hair+i*.45));head.add(lock);
  }
  for(const side of [-1,1]){
    head.add(ball(.044,'#fff9e8',side*.085,-.002,.205,1.07,look.eyes===1?.47:1,.34));
    head.add(ball(.009,'#fff',side*.085-.01,.009,.239));
    if(!opts.extra)head.add(ball(.016,'#ffcb68',side*.239,-.041,.01,1,1.5,1));
  }
  buildHeadGear(head, gear.head);
  if (opts.extra === "merchant" && !gear.head) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 18), mat("#6a4a8a"));
    brim.position.y = 0.14;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.2, 14), mat("#6a4a8a"));
    crown.position.y = 0.24;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.05, 14), mat("#e8c35a"));
    band.position.y = 0.17;
    head.add(brim, crown, band);
  }
  if (opts.extra === "lord") {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.1, 10, 1, true), new THREE.MeshLambertMaterial({ color: "#f2c84b", side: THREE.DoubleSide }));
    crown.position.y = 0.25;
    head.add(crown);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 4), mat("#f2c84b"));
      s.position.set(Math.cos(a) * 0.17, 0.33, Math.sin(a) * 0.17);
      head.add(s);
    }
  }
  torso.add(head);
  // cape in two parts so it can bend; only better armour has one
  const cape = new THREE.Group();
  cape.position.set(0, 0.66, -0.2 * (1 + (bw - 1) * 0.6));
  const capeTip = new THREE.Group();
  capeTip.position.y = -0.5;
  cape.add(capeTip);
  const capeCol = opts.extra === "lord" ? ["#6a3a9a", "#5a2f86", "#f2c84b"] : gear.body === 2 ? ["#4f5630", "", ""] : gear.body === 3 ? ["#c9472f", "#b53d28", "#f2b33d"] : gear.body === 4 ? ["#4f72ab", "#42639a", "#ffffff"] : null;
  if (capeCol) {
    cape.add(box(0.56, 0.5, 0.04, capeCol[0], 0, -0.25, 0));
    if (capeCol[1]) {
      capeTip.add(box(0.6, 0.42, 0.04, capeCol[1], 0, -0.21, 0));
      capeTip.add(box(0.6, 0.06, 0.05, capeCol[2], 0, -0.42, 0));
    }
  }
  torso.add(cape);
  const ax = ARM.x * (0.94 + (bw - 0.93) * 0.5);
  const R = arm(-ax, gear.body, skin, pal, opts.top), L = arm(ax, gear.body, skin, pal, opts.top);
  torso.add(R.g, L.g);
  const wR = new THREE.Group(), wL = new THREE.Group();
  torso.add(wR, wL);
  const lL = leg(fem ? 0.14 : 0.15, gear.legs, gear.feet, skin, opts.bottom), lR = leg(fem ? -0.14 : -0.15, gear.legs, gear.feet, skin, opts.bottom);
  body.add(lL.g, lR.g);
  for(const leg of [lL,lR]){leg.kn.add(ball(.1,'#513a36',0,-.395,.049,1.07,.62,1.6),cap(.105,.045,'#b58550',0,-.26,0))}
  if(!opts.extra){const sash=box(.093,.71,.037,'#604136',0,.37,.208);sash.rotation.z=-.59;torso.add(sash,ball(.065,'#efbd66',.115,.54,.233,1,1,.45),ball(.243,opts.top??'#20636a',0,.672,0,1,.26,.88));}
  return { root, body, torso, head, armL: L.g, armR: R.g, elbowL: L.el, elbowR: R.el, legL: lL.g, legR: lR.g, kneeL: lL.kn, kneeR: lR.kn, cape, capeTip, wR, wL };
}

/** colours of the first-person arm: sleeve and skin */
export function armColors(look: Look, gear: Gear) {
  const pal = BODY[gear.body] ?? BODY[0], skin = SKIN[look.skin] ?? SKIN[1];
  return { skin, sleeve: pal.sleeve === "skin" ? skin : pal.sleeve, fore: gear.body >= 3 ? pal.sleeve : skin, bracer: pal.bracer };
}

export function uniform(r:Rig,id:number,tint?:string){
 const old=r.torso.getObjectByName('uniform');if(old)old.removeFromParent();
 const g=new THREE.Group();g.name='uniform';r.torso.add(g);
 const color=tint||['#326180','#603fa2','#33475a','#397653','#855530','#96415e','#9c4637','#584043','#1f817b','#894c1f','#344984','#704092','#18737a','#644338'][id];
 const gold='#edc376',plate=[0,2,6,7,10,13].includes(id),robe=[1,8,11].includes(id);
 for(const d of [-1,1]){
  const size=plate?.187:.128;
  const pad=ball(size,d===1||plate?color:gold,d*.327,.617,0,1.16,.76,1.22);g.add(pad);
  if(plate)g.add(ball(size,gold,d*.327,.592,0,1.2,.52,1.24));
  const fabric=box(robe?.35:.18,robe?.91:.48,.05,color,d*.132,.07,-.244);fabric.rotation.z=d*(robe?.16:.27);fabric.rotation.x=.17;g.add(fabric);
  if([3,4,12].includes(id))g.add(box(.19,.23,.12,color,d*.23,.064,.12),box(.16,.045,.13,gold,d*.23,.088,.12));
 }
 g.add(ball(.275,color,0,.657,0,1,.28,.89),ball(.068,gold,0,.646,.27,1,1,.4));
 for(let j=0;j<1+id%4;j++){const pin=box(.042,.20+j*.05,.04,gold,.34+j*.047,.68,-.06);pin.rotation.z=-.42;g.add(pin)}
 if(robe){const hood=new THREE.Mesh(new THREE.ConeGeometry(.39,.56,9),mat(color));hood.position.set(0,1.45,-.06);hood.rotation.x=-.28;g.add(hood,ball(.425,gold,0,1.199,0,1,.07,1))}
}
