import * as THREE from "three";
import {family, type Base, type Swing, type WType, type WeaponDef } from "./weapons";
import { ARM } from "./models";

/** a weapon pose: where its grip is and which way it points (blade = local +z, edge = local y) */
export type Key = { p: THREE.Vector3; q: THREE.Quaternion };

const ZERO = new THREE.Vector3(), mtx = new THREE.Matrix4();
export function K(p: number[], d: number[], u: number[] = [0, 1, 0]): Key {
  const dir = new THREE.Vector3(d[0], d[1], d[2]).normalize();
  let up = new THREE.Vector3(u[0], u[1], u[2]).normalize();
  if (Math.abs(dir.dot(up)) > 0.97) up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  mtx.lookAt(dir, ZERO, up);
  return { p: new THREE.Vector3(p[0], p[1], p[2]), q: new THREE.Quaternion().setFromRotationMatrix(mtx) };
}
export function mirror(k: Key): Key {
  return { p: new THREE.Vector3(-k.p.x, k.p.y, k.p.z), q: new THREE.Quaternion(k.q.x, -k.q.y, -k.q.z, k.q.w) };
}
const shift = (k: Key, x: number, y = 0, z = 0): Key => ({ p: k.p.clone().add(new THREE.Vector3(x, y, z)), q: k.q.clone() });
export const newKey = (): Key => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });
function copyKey(o: Key, k: Key) { o.p.copy(k.p); o.q.copy(k.q); return o; }
function mix(o: Key, a: Key, b: Key, t: number) {
  o.p.lerpVectors(a.p, b.p, t);
  o.q.slerpQuaternions(a.q, b.q, t);
  return o;
}
/** walk a path of keys with t in 0..1 */
function path(o: Key, keys: Key[], t: number) {
  if (keys.length === 1) return copyKey(o, keys[0]);
  const f = Math.min(0.9999, Math.max(0, t)) * (keys.length - 1), i = Math.floor(f);
  return mix(o, keys[i], keys[i + 1], f - i);
}
const rev = (keys: Key[]) => [...keys].reverse().map((k) => ({ p: k.p, q: k.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI)) }));

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeIO = (k: number) => k * k * (3 - 2 * k);

type Fam = "one" | "dagger" | "dual" | "two" | "hammer" | "spear" | "bow";
const FAM: Record<Base, Fam> = { sword: "one", greatsword: "two", dagger: "dagger", dual: "dual", spear: "spear", hammer: "hammer", bow: "bow" };

/** where the hands hold two-handed weapons, along the weapon */
export const GRIP: Partial<Record<WType, [number, number]>> = { greatsword: [0, -0.27], hammer: [0.42, 0.08], spear: [0, 0.46] };
/** first-person weapon size */
export const FP_SCALE: Record<Base, number> = { sword: 0.62, greatsword: 0.5, dagger: 0.8, dual: 0.66, spear: 0.58, hammer: 0.52, bow: 0.6 };

type Set = { idle: Key; h: Key[]; v: Key[]; slam: Key[]; thrust: Key[]; spin: Key; guardL?: Key };

// ---------- third person, in the torso's frame (faces +z, right hand on -x, shoulders at y 0.6)
const TP_ONE: Set = {
  idle: K([-0.3, 0.16, 0.32], [0.05, 0.75, 0.66], [0, 0, 1]),
  h: [K([-0.5, 0.46, 0.04], [-0.72, 0.28, -0.62], [0, 0, 1]), K([-0.16, 0.42, 0.5], [0, 0.06, 1], [1, 0, 0]), K([0.05, 0.36, 0.44], [0.82, -0.06, 0.55], [0, 0, -1])],
  v: [K([-0.2, 0.98, -0.02], [0.05, 0.4, -0.92], [0, 1, 0]), K([-0.16, 0.86, 0.38], [0, 0.78, 0.62], [0, 0, 1]), K([-0.15, 0.22, 0.47], [0, -0.58, 0.82], [0, -1, 0])],
  slam: [K([-0.14, 1.05, -0.08], [0, 0.2, -0.98], [0, 1, 0]), K([-0.12, 0.9, 0.38], [0, 0.82, 0.58], [0, 0, 1]), K([-0.1, 0.08, 0.46], [0, -0.86, 0.5], [0, -1, 0])],
  thrust: [K([-0.38, 0.34, -0.1], [0.04, 0.06, 1], [0, 1, 0]), K([-0.2, 0.42, 0.58], [0, 0.02, 1], [0, 1, 0])],
  spin: K([-0.52, 0.4, 0.2], [-0.85, 0.06, 0.52], [0, 0, 1]),
  guardL: K([0.32, 0.26, 0.26], [0, 0, 1]),
};
const TP_DAGGER: Set = { ...TP_ONE, idle: K([-0.3, 0.12, 0.3], [0.06, 0.3, 0.95], [0, 1, 0]) };
const TP_DUAL: Set = { ...TP_ONE, idle: K([-0.3, 0.12, 0.28], [0.14, 0.34, 0.93], [0, 1, 0]) };
const TP_TWO: Set = {
  idle: K([-0.06, 0.34, 0.38], [-0.32, 0.8, 0.5], [0, 0, 1]),
  h: [K([-0.3, 0.38, 0.18], [-0.8, 0.24, -0.55], [0, 0, 1]), K([-0.05, 0.36, 0.46], [0, 0.1, 1], [1, 0, 0]), K([0.14, 0.32, 0.34], [0.82, -0.08, 0.55], [0, 0, -1])],
  v: [K([-0.06, 1.0, -0.06], [0, 0.32, -0.95], [0, 1, 0]), K([-0.05, 0.9, 0.34], [0, 0.82, 0.57], [0, 0, 1]), K([-0.04, 0.24, 0.46], [0, -0.6, 0.8], [0, -1, 0])],
  slam: [K([-0.05, 1.06, -0.1], [0, 0.12, -0.99], [0, 1, 0]), K([-0.05, 0.92, 0.34], [0, 0.86, 0.5], [0, 0, 1]), K([-0.04, 0.1, 0.46], [0, -0.9, 0.42], [0, -1, 0])],
  thrust: [K([-0.2, 0.3, 0.0], [0.1, 0.06, 1], [0, 1, 0]), K([-0.08, 0.36, 0.4], [0.04, 0.02, 1], [0, 1, 0])],
  spin: K([-0.16, 0.36, 0.42], [-0.78, 0.04, 0.62], [0, 0, 1]),
};
const TP_HAMMER: Set = {
  ...TP_TWO,
  idle: K([0.02, 0.2, 0.34], [-0.3, 0.8, 0.5], [1, 0, 0]),
  v: [K([0.0, 0.7, -0.12], [0, 0.3, -0.95], [0, 0, -1]), K([0.0, 0.62, 0.22], [0, 0.85, 0.52], [1, 0, 0]), K([0.0, 0.05, 0.3], [0, -0.55, 0.84], [1, 0, 0])],
  slam: [K([0.0, 0.76, -0.16], [0, 0.15, -0.99], [0, 0, -1]), K([0.0, 0.64, 0.2], [0, 0.88, 0.47], [1, 0, 0]), K([0.0, -0.04, 0.3], [0, -0.85, 0.52], [1, 0, 0])],
  spin: K([0.0, 0.3, 0.3], [-0.8, 0.1, 0.6], [1, 0, 0]),
};
const TP_SPEAR: Set = {
  ...TP_TWO,
  idle: K([-0.22, 0.12, 0.08], [0.55, 0.32, 0.77], [0, 1, 0]),
  thrust: [K([-0.34, 0.22, -0.16], [0.6, 0.1, 0.8], [0, 1, 0]), K([-0.12, 0.34, 0.24], [0.6, 0.06, 0.8], [0, 1, 0])],
  h: [K([-0.3, 0.3, 0.06], [-0.4, 0.2, 0.9], [0, 1, 0]), K([-0.18, 0.3, 0.2], [0.55, 0.15, 0.82], [0, 1, 0])],
  spin: K([-0.2, 0.3, 0.2], [0.2, 0.1, 0.98], [0, 1, 0]),
};
const TP_BOW = {
  idle: K([0.36, 0.08, 0.24], [0.12, 0.85, 0.5], [0, 0, -1]),
  aim: K([0.12, 0.62, 0.55], [0.16, 1, 0.02], [0, 0, -1]),
  handIdle: new THREE.Vector3(-0.44, 0.0, 0.08),
  anchor: new THREE.Vector3(-0.1, 0.7, 0.02),
  release: new THREE.Vector3(-0.24, 0.66, -0.14),
};

// ---------- first person, in the camera's frame (x right, y up, looking down -z)
const FP_ONE: Set = {
  idle: K([0.3, -0.3, -0.55], [-0.22, 0.82, -0.52], [0, 0, -1]),
  h: [K([0.62, -0.04, -0.42], [0.85, 0.3, -0.42], [0, 0, -1]), K([0.12, -0.14, -0.7], [0, 0.14, -1], [-1, 0, 0]), K([-0.48, -0.3, -0.52], [-0.88, -0.08, -0.45], [0, 0, 1])],
  v: [K([0.26, 0.3, -0.3], [0.02, 0.95, 0.3], [0, 0, -1]), K([0.2, 0.18, -0.6], [0, 0.65, -0.76], [0, 0, -1]), K([0.1, -0.5, -0.66], [0, -0.62, -0.78], [0, 0, 1])],
  slam: [K([0.22, 0.34, -0.26], [0, 0.9, 0.42], [0, 0, -1]), K([0.18, 0.2, -0.6], [0, 0.7, -0.7], [0, 0, -1]), K([0.08, -0.6, -0.66], [0, -0.8, -0.6], [0, 0, 1])],
  thrust: [K([0.32, -0.32, -0.3], [-0.05, 0.1, -1]), K([0.12, -0.18, -0.92], [0, 0.04, -1])],
  spin: K([0.5, -0.2, -0.5], [0.9, 0.1, -0.4], [0, 0, -1]),
};
const FP_DAGGER: Set = { ...FP_ONE, idle: K([0.28, -0.28, -0.5], [-0.16, 0.32, -0.93], [0, 1, 0]) };
const FP_DUAL: Set = { ...FP_ONE, idle: K([0.3, -0.3, -0.5], [-0.16, 0.36, -0.92], [0, 1, 0]) };
const FP_TWO: Set = {
  idle: K([0.18, -0.42, -0.58], [0.26, 0.8, -0.54], [0, 0, -1]),
  h: [K([0.5, -0.12, -0.5], [0.9, 0.24, -0.36], [0, 0, -1]), K([0.08, -0.22, -0.72], [0, 0.1, -1], [-1, 0, 0]), K([-0.42, -0.34, -0.55], [-0.9, -0.1, -0.42], [0, 0, 1])],
  v: [K([0.16, 0.24, -0.34], [0.02, 0.94, 0.34], [0, 0, -1]), K([0.12, 0.12, -0.62], [0, 0.66, -0.75], [0, 0, -1]), K([0.06, -0.55, -0.66], [0, -0.66, -0.75], [0, 0, 1])],
  slam: [K([0.14, 0.28, -0.3], [0, 0.9, 0.42], [0, 0, -1]), K([0.12, 0.14, -0.62], [0, 0.72, -0.7], [0, 0, -1]), K([0.05, -0.62, -0.66], [0, -0.84, -0.54], [0, 0, 1])],
  thrust: [K([0.24, -0.36, -0.3], [-0.05, 0.08, -1]), K([0.12, -0.24, -0.8], [0, 0.03, -1])],
  spin: K([0.42, -0.28, -0.55], [0.9, 0.1, -0.42], [0, 0, -1]),
};
const FP_HAMMER: Set = {
  ...FP_TWO,
  idle: K([0.2, -0.52, -0.6], [0.2, 0.75, -0.62], [1, 0, 0]),
  v: [K([0.16, 0.0, -0.32], [0, 0.9, 0.42], [1, 0, 0]), K([0.12, -0.08, -0.6], [0, 0.7, -0.72], [1, 0, 0]), K([0.06, -0.62, -0.66], [0, -0.6, -0.8], [1, 0, 0])],
  slam: [K([0.14, 0.02, -0.3], [0, 0.88, 0.46], [1, 0, 0]), K([0.12, -0.06, -0.6], [0, 0.74, -0.68], [1, 0, 0]), K([0.05, -0.7, -0.66], [0, -0.8, -0.6], [1, 0, 0])],
};
const FP_SPEAR: Set = {
  ...FP_TWO,
  idle: K([0.34, -0.36, -0.34], [-0.34, 0.26, -0.9], [0, 1, 0]),
  thrust: [K([0.36, -0.36, -0.12], [-0.28, 0.2, -0.94]), K([0.16, -0.24, -0.72], [-0.1, 0.06, -1])],
  h: [K([0.4, -0.32, -0.3], [0.3, 0.2, -0.93]), K([0.2, -0.3, -0.42], [-0.45, 0.12, -0.88])],
  spin: K([0.34, -0.36, -0.34], [-0.34, 0.22, -0.9]),
};
const FP_BOW = {
  idle: K([-0.14, -0.28, -0.6], [0.3, 0.95, -0.1], [0, 0, 1]),
  aim: K([-0.06, -0.1, -0.56], [0.12, 1, 0], [0, 0, 1]),
  anchor: new THREE.Vector3(0.04, -0.06, -0.14),
  release: new THREE.Vector3(0.12, -0.1, -0.06),
};

const TP: Record<Exclude<Fam, "bow">, Set> = { one: TP_ONE, dagger: TP_DAGGER, dual: TP_DUAL, two: TP_TWO, hammer: TP_HAMMER, spear: TP_SPEAR };
const FP: Record<Exclude<Fam, "bow">, Set> = { one: FP_ONE, dagger: FP_DAGGER, dual: FP_DUAL, two: FP_TWO, hammer: FP_HAMMER, spear: FP_SPEAR };

export type Pose = {
  wR: Key; wL: Key; showR: boolean; showL: boolean;
  /** hand targets (same frame as the keys); null = the hand is free */
  hR: THREE.Vector3 | null; hL: THREE.Vector3 | null;
  /** bow string pulled to the right hand */
  draw: boolean;
  twist: number; lean: number; drop: number;
};
export const newPose = (): Pose => ({ wR: newKey(), wL: newKey(), showR: true, showL: false, hR: new THREE.Vector3(), hL: new THREE.Vector3(), draw: false, twist: 0, lean: 0, drop: 0 });

const kA = newKey(), kB = newKey(), kC = newKey(), tmpV = new THREE.Vector3();
const hRv = new THREE.Vector3(), hLv = new THREE.Vector3();

/**
 * Weapon and hand placement for this frame.
 * spec/t: the swing in progress (null when idle); walk: -1..1 stride; fp: first person.
 */
export function computePose(o: Pose, def: WeaponDef, spec: Swing | null, t: number, walk: number, fp: boolean, bowTipY = 0.24) {
  const fam = FAM[family(def.type)];
  o.twist = 0; o.lean = 0; o.drop = 0; o.draw = false;
  o.showR = fam !== "bow"; o.showL = fam === "dual" || fam === "bow";
  o.hR = hRv; o.hL = hLv;
  const sc = fp ? FP_SCALE[family(def.type)] : 1;

  const type=def.type,hit=spec?Math.min(1,t/Math.max(.01,spec.a0)):0;
  const fade=spec?clamp((spec.dur-t)/Math.max(.01,spec.dur-spec.a0),0,1):0;
  const pulse=hit*fade, recoil=hit===1?Math.sin(fade*Math.PI):0;
  if(def.hand==='launcher'){
    o.showR=true;o.showL=false;
    const cannon=type==='cannon',heavy=type==='heavy',rifle=type==='hunter',fast=type==='repeater';
    const ready=spec?Math.min(1,hit*1.4,fade*2.9):0;
    const elapsed=spec?t-spec.a0:-1;
    const kick=elapsed<0?0:Math.min(1,elapsed/.032)*Math.exp(-elapsed*(fast?21:rifle?10:8))*fade;
    const weight=cannon?1.35:heavy?1.12:rifle?.94:fast?.37:.58;
    const height=cannon?.19:heavy?.34:rifle?.63:fast?.46:.51;
    const twist=fp?0:-(rifle?.51:cannon?.27:.38)*ready;
    const lift=(cannon?.5:rifle?.33:.24)*kick*weight;
    const x=fp?.28-.08*ready:-.19+.12*ready,y=fp?-.25-.1*(1-ready):.18+(height-.18)*ready+.03*walk*(1-ready);
    const z=(fp?.44:.34)+.08*ready-kick*.19*weight;
    const aim=-twist+(1-ready)*(cannon?.12:.48);
    copyKey(o.wR,fp?K([x,y,-z],[-.19,lift-.2*(1-ready)+.1,-1]):K([x,y,z],[Math.sin(aim),lift-(1-ready)*.51,Math.cos(aim)]));
    o.hR.copy(o.wR.p);o.hL.set(.045,cannon?-.21:-.08,(cannon?.47:heavy?.51:.41)*sc).applyQuaternion(o.wR.q).add(o.wR.p);
    o.twist=twist;o.lean=(.1*ready-.19*kick)*weight;o.drop=(cannon?.21:heavy?.15:.06)*ready;
    return o;
  }
  if(fam==='bow'&&type!=='bow'&&type!=='shortbow'){
    const cast=spec?Math.sin(Math.PI*t/spec.dur):0;
    const sweep=spec?Math.sin(Math.PI*2*t/spec.dur):0;
    if(type==='staff'){
      copyKey(o.wL,K([.34,.23+.42*cast,.32+.22*recoil],[.2-.41*cast,1-.92*recoil,.18+recoil]));
      o.hR.set(-.34+.23*cast,.24+.39*cast,.2+.48*recoil);o.twist=-.48*sweep;o.lean=.21*recoil;
    }else if(type==='book'){
      copyKey(o.wL,K([.31,.26+.14*cast,.44],[.07,.26,.89]));
      o.hR.set(-.3+.32*cast,.38+.32*sweep,.36+.36*cast);o.twist=.21*sweep;
    }else{
      copyKey(o.wL,K([.22,.19,.42],[-.28,1,.14]));
      o.hR.set(-.08+.27*sweep,.56-.2*cast,.54);o.twist=.18*cast;o.drop=.07*recoil;
    }
    if(fp){
      o.wL.p.set(-.23,-.33+.09*cast,-.54);o.wL.q.premultiply(kB.q.setFromAxisAngle(tmpV.set(0,1,0),Math.PI));
      o.hR.set(-o.hR.x,o.hR.y-.62,-o.hR.z-.15);
    }o.hL.copy(o.wL.p);return o;
  }
  if (fam === "bow") {
    const B = fp ? FP_BOW : TP_BOW;
    if (spec) {
      const raise = easeOut(clamp(t / Math.max(0.05, spec.a0 * 0.5), 0, 1));
      const back = spec.dur - t < 0.12 ? easeIO(clamp((0.12 - (spec.dur - t)) / 0.12, 0, 1)) : 0;
      mix(o.wL, mix(kA, B.idle, B.aim, raise), B.idle, back);
      const rest = tmpV.set(0, bowTipY * sc, 0).applyQuaternion(o.wL.q).add(o.wL.p);
      if (t < spec.a0) {
        o.hR.lerpVectors(rest, B.anchor, easeIO(clamp(t / spec.a0, 0, 1)));
        o.draw = true;
      } else o.hR.lerpVectors(B.release, fp ? rest : TP_BOW.handIdle, back);
      o.twist = fp ? 0 : -0.55 * raise * (1 - back);
    } else {
      copyKey(o.wL, B.idle);
      o.wL.p.y += walk * 0.02;
      if (fp) o.hR = null;
      else o.hR.copy(TP_BOW.handIdle).setZ(0.08 - walk * 0.16);
    }
    if(type==='shortbow'){
      o.wL.q.multiply(kB.q.setFromAxisAngle(tmpV.set(0,0,1),-.62));o.twist*=.65;o.drop=.14*pulse;o.lean=.17*pulse;
    }else{o.drop=.065*pulse;o.lean=-.11*pulse+.15*recoil}
    o.hL.copy(o.wL.p);
    return o;
  }

  const S = (fp ? FP : TP)[fam];
  const idle = S.idle;
  let rKeys: Key[] | null = null, lKeys: Key[] | null = null, k = 0, back = 0, wind = 1;
  if (spec) {
    const w0 = Math.max(0.04, spec.a0 * 0.75);
    wind = easeOut(clamp(t / w0, 0, 1));
    k = easeOut(clamp((t - w0) / Math.max(0.04, spec.a1 - w0), 0, 1));
    const hold = spec.a1 + (spec.dur - spec.a1) * 0.35;
    back = easeIO(clamp((t - hold) / Math.max(0.05, spec.dur - hold), 0, 1));
    const dir = spec.dir ?? 1;
    switch (spec.style) {
      case "h":
        rKeys = dir === 1 ? S.h : rev(S.h);
        if (fam === "dual") { lKeys = dir === 1 ? null : S.h.map(mirror); rKeys = dir === 1 ? S.h : null; }
        if (!fp) o.twist = (fam === "spear" ? -0.4 : -dir * (0.7 - k * 1.4));
        if (!fp && fam === "dual" && dir === -1) o.twist = 0.7 - k * 1.4;
        o.lean = 0.1;
        break;
      case "v":
      case "slam": {
        const keys = spec.style === "slam" ? S.slam : S.v;
        rKeys = keys;
        if (fam === "dual") lKeys = keys.map(mirror);
        const big = spec.style === "slam" ? 1.25 : 1;
        o.lean = (-0.2 + k * 0.55) * big;
        if (spec.style === "slam") o.drop = 0.18 * k;
        break;
      }
      case "thrust":
        rKeys = S.thrust;
        if (fam === "dual") lKeys = S.thrust.map(mirror);
        if (!fp) o.twist = fam === "spear" ? -0.75 + k * 0.15 : -0.45 + k * 0.55;
        o.lean = 0.3 * k;
        break;
      case "spin":
        rKeys = [S.spin];
        if (fam === "dual") lKeys = [mirror(S.spin)];
        o.lean = 0.15;
        if (fp) {
          // first person: keep slashing across the screen
          const ph = (t * (spec.tick ? 6 : 2.4)) % 1;
          rKeys = S.h;
          k = ph;
          if (fam === "dual") lKeys = S.h.map(mirror);
        }
        break;
      default:
        break;
    }
    o.twist *= 1 - back;
    o.lean *= 1 - back;
  }

  // right hand weapon
  if (rKeys) {
    if (k <= 0) mix(kC, idle, rKeys[0], wind);
    else path(kC, rKeys, k);
    mix(o.wR, kC, idle, back);
  } else {
    copyKey(o.wR, idle);
    if (spec && fam === "dual") mix(o.wR, idle, shift(idle, 0.06, 0.06, -0.06), wind * (1 - back));
  }
  if (!spec) {
    o.wR.p.y += Math.abs(walk) * 0.03;
    o.wR.p.z += walk * (fp ? 0.015 : 0.04);
  }
  if (fam === "spear" && !fp && !spec) o.twist = -0.3;

  // left hand
  if (fam === "dual") {
    if (lKeys) {
      path(kB, lKeys, k);
      if (k <= 0) copyKey(kB, mix(kA, mirror(idle), lKeys[0], wind));
      mix(o.wL, kB, mirror(idle), back);
    } else {
      copyKey(o.wL, mirror(idle));
      if (!spec) { o.wL.p.y += Math.abs(walk) * 0.03; o.wL.p.z -= walk * (fp ? 0.015 : 0.04); }
    }
    o.hL.copy(o.wL.p);
  }
  if(spec?.style==='shot'&&(type==='burst'||type==='glaive'||type==='aegis')){
    const sweep=type==='glaive'?Math.sin(2*Math.PI*t/spec.dur):0;
    copyKey(o.wR,fp?K([.23,-.23,-.46],[-.16,.06+recoil*.2,-1]):K([-.17,.33+.2*pulse,.35+.25*pulse],[.68*sweep,.33*(1-hit)+.22*recoil,1]));
    o.lean=.14*pulse-.19*recoil;o.twist=-sweep*.48;o.drop=.13*pulse;
  }else if(type==='shield'||type==='aegis'||type==='horn'){
    const horn=type==='horn';copyKey(o.wR,K([-.12,horn?.37+.4*pulse:.38,.38+.32*pulse],horn?[.1,.38-.29*pulse,1]:[.14*(1-pulse),.06,1]));o.lean=.26*pulse;o.twist=horn?-.26:.45*(1-pulse);
  }else if(type==='katana'||type==='moon'||type==='scythe'||type==='axe'||type==='glaive'||type==='lance'){
    const side=type==='katana'?-1:1;o.twist+=side*.52*pulse;o.drop+=pulse*(type==='axe'?.21:.1);o.wR.p.y+=type==='glaive'?.27*recoil:type==='lance'?-.13:.08*side;
    if(type==='katana'||type==='scythe')o.wR.q.multiply(kA.q.setFromAxisAngle(tmpV.set(0,0,1),side*1.2));
  }
  o.hR.copy(o.wR.p);
  const grip = GRIP[family(def.type)];
  if (grip) {
    o.hR.copy(tmpV.set(0, 0, grip[0] * sc).applyQuaternion(o.wR.q).add(o.wR.p));
    o.hL.copy(tmpV.set(0, 0, grip[1] * sc).applyQuaternion(o.wR.q).add(o.wR.p));
  } else if (fam !== "dual") {
    if (fp) o.hL = null;
    else if (spec && S.guardL) o.hL.lerpVectors(TP_ONE_HANG.set(0.44, 0.0, 0.06), S.guardL.p, wind * (1 - back));
    else o.hL.set(0.44, 0.0 + Math.abs(walk) * 0.02, 0.06 - walk * 0.18);
  }
  return o;
}
const TP_ONE_HANG = new THREE.Vector3();

// ---------- two-bone arm reach

const L1 = ARM.upper, L2 = ARM.fore, REACH = L1 + L2 - 0.004;
const dv = new THREE.Vector3();

/** turn a shoulder (rotation order YXZ) and elbow so the hand lands on target (torso frame) */
export function reach(shoulder: THREE.Object3D, elbow: THREE.Object3D, target: THREE.Vector3) {
  dv.copy(target).sub(shoulder.position);
  let d = dv.length();
  if (d < 1e-4) dv.set(0, -1, 0), (d = 0.2);
  dv.divideScalar(d);
  d = clamp(d, 0.14, REACH);
  const pitch = -Math.acos(clamp(-dv.y, -1, 1));
  const yaw = Math.abs(Math.sin(pitch)) < 1e-3 ? 0 : Math.atan2(dv.x, dv.z);
  const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const g = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  shoulder.rotation.set(pitch + a, yaw, 0);
  elbow.rotation.set(-(Math.PI - g), 0, 0);
}

/** free swinging arm */
export function hang(shoulder: THREE.Object3D, elbow: THREE.Object3D, swing: number, bend = 0.25) {
  shoulder.rotation.set(swing, 0, 0);
  elbow.rotation.set(-bend, 0, 0);
}
