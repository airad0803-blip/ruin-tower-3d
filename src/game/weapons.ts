import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { box } from "./models";

import { jobs, type WType } from './jobs';
export type { WType } from './jobs';
export type Base = 'sword'|'greatsword'|'dagger'|'dual'|'spear'|'hammer'|'bow';
type Extra = Exclude<WType,Base>;
// Name, animation family, power, reach, skill, rhythm, skill pattern.
const profiles:Record<Extra,[string,Base,number,number,string,number,number]> = {
  staff:['원소 지팡이','bow',23,24,'별빛 파동',1.24,5], book:['마법서','bow',14,19,'룬 폭풍',.78,9],
  shield:['대방패','hammer',29,2.5,'방패 밀치기',.86,1], shortbow:['단궁','bow',12,21,'바람 연사',.68,4],
  hunter:['사냥총','bow',39,37,'은빛 유성',1.85,1], moon:['쌍월도','dual',12,2.6,'초승달 춤',1.15,3],
  lance:['기병창','spear',25,4.4,'질풍 찌르기',1.23,1],burst:['포격창','spear',24,3.8,'불꽃 분출',1.13,5],
  aegis:['포격 방패','hammer',32,2.7,'폭렬 반동',1,7], horn:['전투 뿔피리','hammer',31,3.2,'울림 강타',1.04,2],
  harp:['마법 하프','bow',16,22,'화음의 물결',.88,6], axe:['변형 도끼','greatsword',33,3.4,'도끼 회오리',1,3],
  scythe:['변형 대낫','greatsword',28,3.9,'영혼 거두기',.9,2],bladeguard:['검방패','sword',15,2.4,'방패 연격',.82,1],
  charge:['충전 검방패','sword',25,2.9,'전광 해방',1.22,2],glaive:['곤충 장대','spear',16,3.7,'반딧불 떼',.8,8],
  katana:['태도','sword',21,3.1,'섬광 가르기',1,1],light:['경량 보우건','bow',15,29,'다중 섬광',.77,3],
  repeater:['연발 석궁','bow',10,24,'파도 연사',.57,7],heavy:['중량 보우건','bow',34,34,'관통 유성',1.6,2],
  cannon:['휴대포','bow',45,26,'화산 폭발',2,5],
};
function extra(t:WType):t is Extra {return t in profiles;}
export function family(t:WType):Base {return extra(t)?profiles[t][1]:t;}
export type Style = "h" | "v" | "thrust" | "spin" | "shot" | "slam";

export type Swing = {
  dur: number; a0: number; a1: number; dmg: number; range: number; arc: number;
  style: Style; dir?: 1 | -1;
  lunge?: number; // forward speed during the swing (m/s)
  tick?: number; // hit again every tick seconds while active
  arrows?: number; spread?: number; pierce?: boolean;
  special?: "blink" | "leap";
  pull?: boolean; // knock enemies toward the player
  move?: number; // walk speed multiplier while swinging
  kb?: number; // knockback on small enemies
  crit?: number; // extra crit chance
};

export type WeaponDef = {
  type: WType; name: string; desc: string; hand: "one" | "two" | "dual" | "bow" | "launcher";
  combo: Swing[]; skill: Swing; skillName: string; skillDesc: string; skillCd: number;
  weight: number; // hitstop seconds
  dodgeCd: number;
};

const originals: Record<Base, WeaponDef> = {
  sword: {
    type: "sword", name: "장검", desc: "균형 잡힌 3연격", hand: "one", weight: 0.07, dodgeCd: 0.18,
    combo: [
      { dur: 0.36, a0: 0.08, a1: 0.18, dmg: 18, range: 2.6, arc: 1.2, style: "h", dir: 1, lunge: 2 },
      { dur: 0.36, a0: 0.08, a1: 0.18, dmg: 18, range: 2.6, arc: 1.2, style: "h", dir: -1, lunge: 2 },
      { dur: 0.56, a0: 0.22, a1: 0.32, dmg: 34, range: 2.8, arc: 1.0, style: "v", lunge: 3, kb: 6 },
    ],
    skillName: "돌진 베기", skillDesc: "앞으로 돌진하며 길 위의 적을 모두 벤다", skillCd: 5,
    skill: { dur: 0.42, a0: 0.04, a1: 0.32, dmg: 42, range: 2.4, arc: 1.6, style: "thrust", lunge: 21, kb: 8 },
  },
  greatsword: {
    type: "greatsword", name: "대검", desc: "느리지만 한 방이 무거운 베기", hand: "two", weight: 0.14, dodgeCd: 0.3,
    combo: [
      { dur: 0.9, a0: 0.42, a1: 0.55, dmg: 46, range: 3.3, arc: 1.3, style: "v", lunge: 2, move: 0.1, kb: 7 },
      { dur: 0.95, a0: 0.42, a1: 0.56, dmg: 56, range: 3.4, arc: 1.7, style: "h", dir: -1, lunge: 2, move: 0.1, kb: 8 },
      { dur: 1.2, a0: 0.62, a1: 0.74, dmg: 88, range: 3.6, arc: 1.2, style: "slam", lunge: 3, move: 0, kb: 11 },
    ],
    skillName: "회전 베기", skillDesc: "대검을 크게 휘둘러 주변을 모두 벤다", skillCd: 6,
    skill: { dur: 0.85, a0: 0.2, a1: 0.62, dmg: 72, range: 3.9, arc: Math.PI, style: "spin", move: 0.3, kb: 10 },
  },
  dagger: {
    type: "dagger", name: "단검", desc: "아주 빠른 찌르기, 짧은 회피 대기", hand: "one", weight: 0.035, dodgeCd: 0.05,
    combo: [
      { dur: 0.22, a0: 0.05, a1: 0.12, dmg: 9, range: 2.0, arc: 0.9, style: "thrust", lunge: 3.5, crit: 0.1 },
      { dur: 0.22, a0: 0.05, a1: 0.12, dmg: 9, range: 2.0, arc: 1.1, style: "h", dir: 1, lunge: 2, crit: 0.1 },
      { dur: 0.22, a0: 0.05, a1: 0.12, dmg: 10, range: 2.0, arc: 1.1, style: "h", dir: -1, lunge: 2, crit: 0.1 },
      { dur: 0.36, a0: 0.1, a1: 0.18, dmg: 22, range: 2.3, arc: 0.9, style: "thrust", lunge: 7, crit: 0.2 },
    ],
    skillName: "그림자 걸음", skillDesc: "가까운 적 뒤로 순간이동해 급소를 찌른다", skillCd: 4,
    skill: { dur: 0.38, a0: 0.1, a1: 0.18, dmg: 50, range: 2.4, arc: 1.2, style: "thrust", special: "blink", crit: 1 },
  },
  dual: {
    type: "dual", name: "쌍검", desc: "양손으로 몰아치는 난무", hand: "dual", weight: 0.045, dodgeCd: 0.12,
    combo: [
      { dur: 0.2, a0: 0.05, a1: 0.11, dmg: 8, range: 2.3, arc: 1.2, style: "h", dir: 1, lunge: 2.5 },
      { dur: 0.2, a0: 0.05, a1: 0.11, dmg: 8, range: 2.3, arc: 1.2, style: "h", dir: -1, lunge: 2.5 },
      { dur: 0.2, a0: 0.05, a1: 0.11, dmg: 9, range: 2.3, arc: 1.2, style: "h", dir: 1, lunge: 2.5 },
      { dur: 0.2, a0: 0.05, a1: 0.11, dmg: 9, range: 2.3, arc: 1.2, style: "h", dir: -1, lunge: 2.5 },
      { dur: 0.44, a0: 0.1, a1: 0.32, dmg: 19, range: 2.7, arc: Math.PI, style: "spin", kb: 6 },
    ],
    skillName: "칼날 폭풍", skillDesc: "돌면서 움직이며 주변을 계속 벤다", skillCd: 7,
    skill: { dur: 1.5, a0: 0.05, a1: 1.45, dmg: 9, range: 2.9, arc: Math.PI, style: "spin", tick: 0.15, move: 0.65 },
  },
  spear: {
    type: "spear", name: "창", desc: "긴 사거리의 곧은 찌르기", hand: "two", weight: 0.07, dodgeCd: 0.2,
    combo: [
      { dur: 0.4, a0: 0.14, a1: 0.24, dmg: 20, range: 4.0, arc: 0.45, style: "thrust", lunge: 3 },
      { dur: 0.4, a0: 0.14, a1: 0.24, dmg: 20, range: 4.0, arc: 0.45, style: "thrust", lunge: 3 },
      { dur: 0.62, a0: 0.26, a1: 0.38, dmg: 36, range: 4.5, arc: 0.5, style: "thrust", lunge: 9, kb: 9 },
    ],
    skillName: "관통 돌격", skillDesc: "멀리 돌격하며 앞의 적을 꿰뚫는다", skillCd: 5,
    skill: { dur: 0.55, a0: 0.05, a1: 0.45, dmg: 40, range: 2.8, arc: 1.2, style: "thrust", lunge: 20, kb: 10 },
  },
  hammer: {
    type: "hammer", name: "전투망치", desc: "내려찍어 주변까지 흔드는 강타", hand: "two", weight: 0.15, dodgeCd: 0.3,
    combo: [
      { dur: 0.8, a0: 0.38, a1: 0.5, dmg: 40, range: 2.9, arc: 1.1, style: "v", lunge: 1.5, move: 0.1, kb: 9 },
      { dur: 1.1, a0: 0.58, a1: 0.7, dmg: 70, range: 3.6, arc: Math.PI, style: "slam", move: 0, kb: 12 },
    ],
    skillName: "대지 강타", skillDesc: "뛰어올라 내려찍어 넓게 충격파를 낸다", skillCd: 7,
    skill: { dur: 1.0, a0: 0.62, a1: 0.72, dmg: 78, range: 5.6, arc: Math.PI, style: "slam", special: "leap", move: 0.8, kb: 14 },
  },
  bow: {
    type: "bow", name: "활", desc: "멀리서 쏘는 화살, 세 번째는 관통", hand: "bow", weight: 0.03, dodgeCd: 0.15,
    combo: [
      { dur: 0.42, a0: 0.22, a1: 0.24, dmg: 17, range: 32, arc: 0.6, style: "shot", arrows: 1, move: 0.55 },
      { dur: 0.42, a0: 0.22, a1: 0.24, dmg: 17, range: 32, arc: 0.6, style: "shot", arrows: 1, move: 0.55 },
      { dur: 0.6, a0: 0.34, a1: 0.36, dmg: 28, range: 36, arc: 0.6, style: "shot", arrows: 1, pierce: true, move: 0.4 },
    ],
    skillName: "화살비", skillDesc: "부채꼴로 화살 일곱 발을 한 번에 쏜다", skillCd: 5,
    skill: { dur: 0.6, a0: 0.3, a1: 0.32, dmg: 15, range: 28, arc: 0.6, style: "shot", arrows: 7, spread: 0.9, move: 0.3 },
  },
};

originals.spear.name='장창';
originals.bow.name='장궁';
originals.bow.skillName='부채꼴 사격';
originals.sword.skillName='바람 베기';
export const W_ORDER:WType[]=jobs.flatMap(j=>[j[1],j[2]]);
export const WEAPONS = {...originals} as Record<WType,WeaponDef>;
for(const type of W_ORDER){
  if(!extra(type)) continue;
  const [name,key,power,range,skillName,tempo,n]=profiles[type],base=originals[key];
  const shot=key==='bow'||['burst','aegis','glaive'].includes(type);
  const combo=base.combo.map(c=>({...c,dur:c.dur*tempo,a0:c.a0*tempo,a1:c.a1*tempo,dmg:Math.round(c.dmg*power/base.combo[0].dmg),range}));
  const skill:Swing=shot?{...originals.bow.skill,arrows:n,spread:(n-1)*.12,range:Math.max(range,17),pierce:true,dmg:Math.ceil(100/Math.sqrt(n))}:
    n===1?{...originals.sword.skill,range,dmg:55,kb:9}:
    {...originals.greatsword.skill,range:range+1.6,arc:Math.PI,dmg:48,pull:n===2, tick:undefined};
  const launcher=['hunter','light','heavy','repeater','cannon'].includes(type);
  if(launcher){
    const timing=type==='hunter'?.38:type==='repeater'?.24:type==='light'?.3:type==='heavy'?.44:.49;
    combo.forEach(c=>{c.a0=c.dur*timing;c.a1=c.a0+.025});
    skill.a0=skill.dur*timing;skill.a1=skill.a0+.025;
  }
  WEAPONS[type]={...base,hand:launcher?'launcher':base.hand,name,type,combo,skill,skillName,skillCd:5+Math.round(tempo),desc:`${key==='bow'?'원거리':'근거리'} · 사거리 ${range} · ${combo.length}연격`,skillDesc:shot?`빛줄기 ${n}개가 적을 관통해요`:n===1?'돌진해 적을 밀어내요':n===2?'회전하며 적을 끌어당겨요':'넓게 회전하며 주변을 공격해요'};
}

export const RARITY = [
  { name: "일반", color: "#d9dee3", mult: 1, glow: 0 },
  { name: "희귀", color: "#4aa3ff", mult: 1.3, glow: 0.35 },
  { name: "영웅", color: "#b46cff", mult: 1.65, glow: 0.5 },
  { name: "전설", color: "#ff9a2e", mult: 2.1, glow: 0.7 },
];

/** every grade of every weapon is its own weapon: own name, own shape */
export const VARIANT = {
  sword: ["무쇠 장검", "푸른 물결검", "흑요 룬검", "여명검 아우로라"],
  greatsword: ["벌목꾼 대검", "강철 처형검", "용뼈 대검", "태양 파쇄검"],
  dagger: ["사냥칼", "독사 송곳니", "밤그림자 단도", "공허의 송곳"],
  dual: ["쌍둥이 소검", "제비꼬리 쌍검", "월광 쌍월도", "폭풍 쌍검 라이엔"],
  spear: ["철촉 창", "기병 장창", "해일 삼지창", "천뢰창 벼락"],
  hammer: ["대장장이 망치", "돌주먹 망치", "가시 철퇴", "지진 망치 대지심장"],
  bow: ["나무 장궁", "숲지기 장궁", "뿔 합성궁", "별빛 활 시리우스"],
} as Record<WType,string[]>;

export type Affix = "vamp" | "crit" | "swift" | "vigor" | "focus";
export type Element = "fire" | "frost" | "shock";

export const AFFIX: Record<Affix, { name: string; desc: string }> = {
  vamp: { name: "흡혈", desc: "준 피해의 5%만큼 체력 회복" },
  crit: { name: "예리함", desc: "치명타 확률 +15%" },
  swift: { name: "신속", desc: "공격 속도 +15%" },
  vigor: { name: "활력", desc: "기력 회복 +40%, 회피 기력 소모 -25%" },
  focus: { name: "집중", desc: "기술 대기 시간 -30%, 기술 기력 소모 -30%" },
};

export const ELEMENT: Record<Element, { name: string; desc: string; color: string }> = {
  fire: { name: "화염", desc: "맞은 적이 3초 동안 불타며 피해를 입음", color: "#ff7a2e" },
  frost: { name: "냉기", desc: "맞은 적이 2.5초 동안 느려짐", color: "#7fd8ff" },
  shock: { name: "번개", desc: "30% 확률로 근처 적 둘에게 번개가 튐", color: "#ffe34a" },
};

/** legendary power: changes the weapon's skill */
export const LEGEND = {
  sword: { name: "검기 해방", desc: "돌진 베기 끝에 멀리 날아가는 검기를 날림" },
  greatsword: { name: "소용돌이", desc: "회전 베기가 더 넓어지고 적을 끌어당김" },
  dagger: { name: "그림자 연쇄", desc: "그림자 걸음이 다른 적에게 두 번 더 이어짐" },
  dual: { name: "무적 난무", desc: "칼날 폭풍 동안 피해를 받지 않고 더 빨리 움직임" },
  spear: { name: "낙뢰", desc: "관통 돌격이 끝난 자리에 번개가 내리꽂힘" },
  hammer: { name: "여진", desc: "대지 강타 뒤 충격파가 두 번 더 퍼짐" },
  bow: { name: "연속 사격", desc: "부채꼴 사격을 세 번 연달아 사용" },
} as Record<WType,{name:string;desc:string}>;
for(const t of W_ORDER) if(extra(t)) {
  VARIANT[t]=['여행자의','푸른 달의','황혼의','별을 품은'].map(prefix=>`${prefix} ${WEAPONS[t].name}`);
  LEGEND[t]={name:`${WEAPONS[t].skillName} 증폭`,desc:'무기 기술 피해가 40% 증가해요'};
}

export type WeaponItem = { uid: number; type: WType; rarity: number; isNew?: boolean; affix?: Affix; element?: Element };

const pickOne = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
export const AFFIXES = Object.keys(AFFIX) as Affix[];
export const ELEMENTS = Object.keys(ELEMENT) as Element[];

/** fill in the grade effects an item should have (also upgrades old saves) */
export function rollEffects(it: WeaponItem) {
  if (it.rarity >= 1 && !it.affix) it.affix = pickOne(AFFIXES);
  if (it.rarity >= 2 && !it.element) it.element = pickOne(ELEMENTS);
  if (it.rarity < 1) delete it.affix;
  if (it.rarity < 2) delete it.element;
  return it;
}

export function itemEffects(it: WeaponItem) {
  const out: { tag: string; name: string; desc: string; color: string }[] = [];
  if (it.affix) out.push({ tag: "부가 효과", name: AFFIX[it.affix].name, desc: AFFIX[it.affix].desc, color: "#4aa3ff" });
  if (it.element) out.push({ tag: "속성", name: ELEMENT[it.element].name, desc: ELEMENT[it.element].desc, color: ELEMENT[it.element].color });
  if (it.rarity >= 3) out.push({ tag: "전설 능력", name: LEGEND[it.type].name, desc: LEGEND[it.type].desc, color: "#ff9a2e" });
  return out;
}

export const itemName = (it: WeaponItem) => VARIANT[it.type][it.rarity] ?? WEAPONS[it.type].name;
/** headline attack number shown on cards: the first swing's damage */
export const itemPower = (it: WeaponItem) => Math.round(WEAPONS[it.type].combo[0].dmg * RARITY[it.rarity].mult);

// ---------------------------------------------------------------- models

const matCache = new Map<string, THREE.Material>();
function std(hex: string, metal: number, rough: number, emissive = "#000000", ei = 0) {
  const k = `s${hex}${metal}${rough}${emissive}${ei}`;
  let m = matCache.get(k);
  if (!m) matCache.set(k, (m = new THREE.MeshStandardMaterial({ color: hex, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei, flatShading: true })));
  return m;
}
/** unlit colour brighter than white: picked up by the bloom */
function glow(hex: string, k = 2.2) {
  const key = `g${hex}${k}`;
  let m = matCache.get(key);
  if (!m) matCache.set(key, (m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1 + (k - 1) * 0.4) })));
  return m;
}
const STEEL = () => std("#d4dbe1", 0.85, 0.28);
const DARK = () => std("#3d4250", 0.7, 0.35);
const GOLD = () => std("#f0bf55", 0.95, 0.25);
const SILVER = () => std("#eef3f7", 0.9, 0.2);
const LEATHER = () => std("#5a3a24", 0, 0.85);
const WOOD = () => std("#8a5a34", 0, 0.8);

/** maps an extruded 2D outline (x = width, y = length) to the weapon frame (y = width, z = length) */
const TO_WEAPON = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);

function outline(pts: [number, number][], thick: number, holes: [number, number, number][] = []) {
  const s = new THREE.Shape(pts.map(([w, l]) => new THREE.Vector2(w, l)));
  for (const [hx, hy, r] of holes) {
    const h = new THREE.Path();
    h.absarc(hx, hy, r, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const bevel = Math.min(thick * 0.45, 0.02);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -thick / 2);
  g.applyMatrix4(TO_WEAPON);
  g.computeVertexNormals();
  return g;
}
/** symmetric blade from a half profile [half width, length] running base to tip */
function sym(half: [number, number][]) {
  const right = half.map(([w, l]) => [w, l] as [number, number]);
  const left = [...half].reverse().filter(([w]) => w !== 0).map(([w, l]) => [-w, l] as [number, number]);
  return [...right, ...left];
}

/** weapon builder: grip at the origin, blade along +z, blade width along y */
class W {
  g = new THREE.Group();
  add(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    this.g.add(mesh);
    return mesh;
  }
  blade(pts: [number, number][], m: THREE.Material, z0: number, thick = 0.035, holes: [number, number, number][] = []) {
    return this.add(outline(pts, thick, holes), m, 0, 0, z0);
  }
  /** cylinder along z */
  rod(r: number, len: number, m: THREE.Material, z: number, seg = 6, r2 = r) {
    return this.add(new THREE.CylinderGeometry(r2, r, len, seg), m, 0, 0, z, Math.PI / 2);
  }
  box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  }
  gem(r: number, m: THREE.Material, x = 0, y = 0, z = 0) {
    return this.add(new THREE.OctahedronGeometry(r), m, x, y, z);
  }
  /** wrapped leather grip with ridges */
  grip(len: number, r = 0.028, m = LEATHER()) {
    this.rod(r, len, m, -len / 2 + 0.02, 6);
    for (let i = 1; i < 4; i++) this.rod(r * 1.15, 0.018, m, -len * (i / 4) + 0.02, 6);
  }
}

function sword(r: number) {
  const w = new W();
  switch (r) {
    case 0:
      w.grip(0.2);
      w.gem(0.04, STEEL(), 0, 0, -0.21);
      w.box(0.06, 0.3, 0.05, std("#7c8590", 0.8, 0.4), 0, 0, 0.03);
      w.blade(sym([[0.042, 0], [0.04, 0.82], [0, 0.98]]), STEEL(), 0.05);
      break;
    case 1:
      w.grip(0.22, 0.028, std("#1f3d6b", 0, 0.7));
      w.gem(0.05, glow("#4aa3ff", 2), 0, 0, -0.24);
      w.blade(sym([[0.05, 0], [0.046, 0.25], [0.068, 0.7], [0.03, 0.96], [0, 1.06]]), std("#dceaf6", 0.85, 0.22), 0.05);
      w.blade(sym([[0.012, 0], [0.012, 0.86], [0, 0.94]]), glow("#6cc0ff", 1.6), 0.07, 0.04);
      for (const s of [-1, 1]) w.add(new THREE.BoxGeometry(0.05, 0.2, 0.05), SILVER(), 0, s * 0.1, 0.06, s * 0.5);
      w.gem(0.045, glow("#4aa3ff", 2), 0, 0, 0.04);
      break;
    case 2: {
      w.grip(0.24, 0.028, std("#26222e", 0, 0.6));
      w.add(new THREE.ConeGeometry(0.04, 0.1, 4), DARK(), 0, 0, -0.27, -Math.PI / 2);
      w.blade(sym([[0.05, 0], [0.05, 0.22], [0.032, 0.28], [0.058, 0.34], [0.058, 0.6], [0.032, 0.66], [0.062, 0.72], [0.045, 0.98], [0, 1.12]]), std("#2c2836", 0.8, 0.3), 0.05, 0.04);
      for (let i = 0; i < 4; i++) w.box(0.05, 0.018, 0.12, glow("#c38bff", 2), 0, 0, 0.18 + i * 0.22);
      for (const s of [-1, 1]) {
        w.add(new THREE.ConeGeometry(0.035, 0.22, 4), DARK(), 0, s * 0.14, 0.08, 0, 0, -s * 1.2);
        w.box(0.07, 0.1, 0.07, DARK(), 0, s * 0.05, 0.04);
      }
      break;
    }
    default: {
      w.grip(0.24, 0.03, std("#f4efe2", 0.1, 0.5));
      w.gem(0.06, glow("#ffb347", 2.4), 0, 0, -0.26);
      w.blade(sym([[0.07, 0], [0.05, 0.16], [0.08, 0.32], [0.055, 0.48], [0.082, 0.64], [0.055, 0.82], [0.06, 0.96], [0, 1.22]]), std("#eadbb8", 0.85, 0.3), 0.06, 0.04);
      w.blade(sym([[0.02, 0], [0.02, 1.0], [0, 1.08]]), glow("#ffb347", 2.2), 0.08, 0.046);
      for (const s of [-1, 1]) {
        const wing = w.blade([[0, 0], [0.24, 0.12], [0.3, 0.26], [0.2, 0.16], [0.08, 0.1]].map(([a, b]) => [a * s, b] as [number, number]), GOLD(), -0.04, 0.05);
        wing.rotation.x = 0;
      }
      w.gem(0.06, glow("#ff7a2e", 2.6), 0, 0, 0.04);
      const ring = w.add(new THREE.TorusGeometry(0.13, 0.012, 4, 18), glow("#ffd36b", 2.2), 0, 0, 0.42);
      ring.rotation.set(0, Math.PI / 2, 0);
    }
  }
  return w;
}

function greatsword(r: number) {
  const w = new W();
  switch (r) {
    case 0:
      w.grip(0.44, 0.032, std("#6b4a2f", 0, 0.8));
      w.gem(0.05, std("#7c8590", 0.7, 0.4), 0, 0, -0.46);
      w.box(0.08, 0.44, 0.08, std("#6e6a62", 0.6, 0.5), 0, 0, 0.04);
      w.blade(sym([[0.12, 0], [0.12, 1.45], [0, 1.72]]), std("#c9ced2", 0.75, 0.38), 0.08, 0.05);
      break;
    case 1:
      w.grip(0.46, 0.032, std("#2a2a30", 0, 0.7));
      w.box(0.07, 0.07, 0.1, SILVER(), 0, 0, -0.48);
      w.box(0.1, 0.5, 0.09, SILVER(), 0, 0, 0.04);
      for (const s of [-1, 1]) w.gem(0.05, glow("#4aa3ff", 2), 0, s * 0.27, 0.04);
      w.blade([[-0.14, 0], [0.14, 0], [0.15, 1.62], [0.05, 1.62], [0.05, 1.7], [-0.15, 1.7]], std("#dfe7ee", 0.85, 0.25), 0.08, 0.05, [[0, 1.35, 0.06]]);
      w.blade(sym([[0.018, 0], [0.018, 1.2], [0, 1.24]]), glow("#6cc0ff", 1.5), 0.12, 0.056);
      break;
    case 2: {
      w.grip(0.46, 0.034, std("#5a2a24", 0, 0.7));
      w.add(new THREE.ConeGeometry(0.06, 0.16, 5), std("#eee6d2", 0.1, 0.6), 0, 0, -0.52, -Math.PI / 2);
      const pts: [number, number][] = [[-0.11, 0], [0.13, 0]];
      for (let i = 0; i < 7; i++) pts.push([0.13 + 0.07, 0.15 + i * 0.2], [0.13, 0.25 + i * 0.2]);
      pts.push([0.08, 1.62], [0, 1.82], [-0.11, 1.5]);
      w.blade(pts, std("#ece2c8", 0.15, 0.55), 0.1, 0.06);
      w.blade(sym([[0.03, 0], [0.03, 1.1], [0, 1.2]]), glow("#ff4a3a", 1.8), 0.2, 0.066);
      const jaw = w.add(new THREE.ConeGeometry(0.15, 0.3, 5), std("#ece2c8", 0.1, 0.6), 0, 0, 0.08, Math.PI / 2);
      jaw.scale.set(1, 1, 0.5);
      w.gem(0.05, glow("#ff4a3a", 2.4), 0.05, 0, 0.1);
      break;
    }
    default: {
      w.grip(0.48, 0.036, std("#3b2a20", 0, 0.6));
      w.gem(0.08, glow("#ffb347", 2.4), 0, 0, -0.52);
      w.box(0.12, 0.62, 0.12, GOLD(), 0, 0, 0.04);
      w.gem(0.09, glow("#ff7a2e", 2.6), 0, 0, 0.06);
      const segs: [number, number][] = [[0.12, 0.5], [0.66, 0.5], [1.2, 0.68]];
      segs.forEach(([z, len], i) => {
        const last = i === segs.length - 1;
        w.blade(last ? sym([[0.16, 0], [0.15, len * 0.6], [0, len]]) : sym([[0.16, 0], [0.16, len - 0.06]]), std("#e8cf98", 0.85, 0.32), z, 0.06);
      });
      w.blade(sym([[0.035, 0], [0.035, 1.6], [0, 1.72]]), glow("#ffa53a", 1.6), 0.12, 0.05);
      for (const s of [-1, 1]) w.add(new THREE.OctahedronGeometry(0.07), glow("#ffd36b", 2.2), 0, s * 0.3, 0.9 + s * 0.3);
    }
  }
  return w;
}

function dagger(r: number) {
  const w = new W();
  switch (r) {
    case 0:
      w.grip(0.14, 0.024, std("#4a3020", 0, 0.8));
      w.box(0.05, 0.16, 0.04, std("#7c8590", 0.8, 0.4), 0, 0, 0.02);
      w.blade([[-0.032, 0], [0.034, 0], [0.034, 0.26], [0.01, 0.4], [-0.02, 0.32]], STEEL(), 0.04, 0.03);
      break;
    case 1: {
      w.grip(0.15, 0.024, std("#2f5a2a", 0, 0.7));
      const pts: [number, number][] = [[-0.03, 0], [0.04, 0], [0.05, 0.16], [0.03, 0.32], [-0.04, 0.46], [-0.01, 0.3], [-0.02, 0.15]];
      w.blade(pts, std("#e3efe0", 0.8, 0.25), 0.04, 0.03);
      w.blade([[0, 0], [0.01, 0], [0.012, 0.2], [-0.025, 0.4], [0, 0.2]], glow("#7dff6a", 1.8), 0.06, 0.036);
      w.add(new THREE.ConeGeometry(0.035, 0.08, 4), std("#d9e6c8", 0.2, 0.5), 0, 0.05, 0.02, 0, 0, -1.2);
      w.gem(0.03, glow("#7dff6a", 2), 0, 0, -0.17);
      break;
    }
    case 2: {
      w.grip(0.16, 0.024, std("#1d1a24", 0, 0.6));
      const half: [number, number][] = [[0.04, 0]];
      for (let i = 1; i <= 5; i++) half.push([i % 2 ? 0.026 : 0.045, i * 0.08]);
      half.push([0, 0.52]);
      w.blade(sym(half), std("#2c2836", 0.8, 0.3), 0.04, 0.032);
      w.blade(sym([[0.01, 0], [0.01, 0.4], [0, 0.44]]), glow("#c38bff", 2), 0.06, 0.038);
      for (const s of [-1, 1]) w.add(new THREE.ConeGeometry(0.02, 0.14, 4), DARK(), 0, s * 0.07, 0.0, 0, 0, s * 2.2);
      break;
    }
    default: {
      w.grip(0.16, 0.026, std("#1d1730", 0, 0.5));
      w.gem(0.05, glow("#b46cff", 2.4), 0, 0, -0.19);
      const c = w.add(new THREE.OctahedronGeometry(0.07, 0), std("#d9c4ff", 0.3, 0.1, "#7a3cff", 0.8), 0, 0, 0.3);
      c.scale.set(0.45, 0.9, 4.2);
      w.add(new THREE.OctahedronGeometry(0.035, 0), glow("#e2c8ff", 2.6), 0, 0, 0.3).scale.set(0.5, 0.8, 7);
      for (const s of [-1, 1]) w.add(new THREE.OctahedronGeometry(0.03, 0), glow("#b46cff", 2.2), 0, s * 0.09, 0.22).scale.set(0.6, 0.6, 2.4);
      w.add(new THREE.TorusGeometry(0.06, 0.01, 4, 12), GOLD(), 0, 0, 0.02, 0, Math.PI / 2);
    }
  }
  return w;
}

function dual(r: number) {
  const w = new W();
  switch (r) {
    case 0:
      w.grip(0.16, 0.024);
      w.box(0.05, 0.2, 0.04, std("#7c8590", 0.8, 0.4), 0, 0, 0.02);
      w.blade(sym([[0.035, 0], [0.033, 0.56], [0, 0.68]]), STEEL(), 0.04, 0.03);
      break;
    case 1:
      w.grip(0.17, 0.024, std("#1f3d6b", 0, 0.7));
      w.blade([[-0.04, 0], [0.04, 0], [0.045, 0.6], [0.06, 0.78], [0.0, 0.66], [-0.06, 0.78], [-0.045, 0.6]], std("#dceaf6", 0.85, 0.22), 0.04, 0.03);
      w.blade(sym([[0.008, 0], [0.008, 0.55], [0, 0.6]]), glow("#6cc0ff", 1.6), 0.05, 0.036);
      for (const s of [-1, 1]) w.add(new THREE.BoxGeometry(0.04, 0.14, 0.04), SILVER(), 0, s * 0.07, 0.03, s * 0.6);
      break;
    case 2: {
      w.grip(0.17, 0.025, std("#26222e", 0, 0.6));
      const pts: [number, number][] = [];
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * 1.4; pts.push([-0.04 + Math.sin(a) * 0.32 - 0.0, Math.sin(a * 1.1) * 0.62]); }
      for (let i = 8; i >= 0; i--) { const a = (i / 8) * 1.4; pts.push([0.04 + Math.sin(a) * 0.24, Math.sin(a * 1.1) * 0.55 + 0.0]); }
      w.blade(pts.map(([a, b]) => [a - 0.0, b] as [number, number]), std("#e6e2f6", 0.8, 0.22), 0.04, 0.03);
      w.blade(pts.slice(0, 9).map(([a, b]) => [a + 0.02, b * 0.98] as [number, number]).concat(pts.slice(0, 9).reverse().map(([a, b]) => [a + 0.045, b * 0.94] as [number, number])), glow("#b8a4ff", 2), 0.04, 0.036);
      w.gem(0.035, glow("#b8a4ff", 2.2), 0, 0, -0.18);
      break;
    }
    default: {
      w.grip(0.18, 0.026, std("#2a2a30", 0, 0.5));
      w.gem(0.04, glow("#ffe34a", 2.4), 0, 0, -0.2);
      const pts: [number, number][] = [[-0.035, 0], [0.04, 0], [0.07, 0.18], [0.01, 0.26], [0.07, 0.46], [0.0, 0.54], [0.03, 0.82], [-0.05, 0.5], [0.0, 0.42], [-0.06, 0.24], [-0.01, 0.16]];
      w.blade(pts, std("#e8dc9e", 0.8, 0.3, "#ffb000", 0.12), 0.04, 0.032);
      w.blade(pts.map(([a, b]) => [a * 0.35, b * 0.94] as [number, number]), glow("#ffe34a", 2.4), 0.05, 0.04);
      w.box(0.06, 0.18, 0.05, GOLD(), 0, 0, 0.02);
    }
  }
  return w;
}

function spear(r: number) {
  const w = new W();
  const shaft = (m: THREE.Material, len = 2.1) => w.rod(0.03, len, m, 0.35 + (len - 2.1) / 2, 6);
  switch (r) {
    case 0:
      shaft(WOOD());
      w.rod(0.04, 0.1, std("#7c8590", 0.8, 0.4), 1.38);
      w.blade(sym([[0.03, 0], [0.065, 0.12], [0.04, 0.3], [0, 0.42]]), STEEL(), 1.42, 0.03);
      w.rod(0.035, 0.08, std("#7c8590", 0.8, 0.4), -0.68);
      break;
    case 1: {
      shaft(std("#5a3a24", 0, 0.7), 2.3);
      w.rod(0.045, 0.12, SILVER(), 1.48);
      w.blade(sym([[0.035, 0], [0.06, 0.1], [0.05, 0.4], [0, 0.6]]), std("#dceaf6", 0.85, 0.22), 1.54, 0.035);
      const flag = w.add(new THREE.PlaneGeometry(0.34, 0.22), std("#2f6fd0", 0, 0.8), 0, 0.15, 1.3);
      flag.rotation.y = Math.PI / 2;
      (flag.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      w.gem(0.04, glow("#4aa3ff", 2), 0, 0, 1.48);
      w.rod(0.04, 0.1, SILVER(), -0.78);
      break;
    }
    case 2:
      shaft(std("#2b5a6b", 0.3, 0.5));
      w.box(0.06, 0.34, 0.06, std("#3fb7c9", 0.8, 0.3), 0, 0, 1.42);
      w.blade(sym([[0.03, 0], [0.05, 0.1], [0, 0.48]]), std("#c9f2f6", 0.85, 0.2), 1.42, 0.035);
      for (const s of [-1, 1]) w.blade([[s * 0.13, 0], [s * 0.17, 0], [s * 0.16, 0.26], [s * 0.15, 0.34], [s * 0.12, 0.22]], std("#c9f2f6", 0.85, 0.2), 1.38, 0.035);
      w.gem(0.05, glow("#5ff0ff", 2.2), 0, 0, 1.36);
      w.rod(0.035, 0.12, std("#3fb7c9", 0.8, 0.3), -0.68);
      break;
    default: {
      shaft(std("#f4efe2", 0.2, 0.4));
      for (let i = 0; i < 5; i++) w.rod(0.04, 0.03, GOLD(), -0.4 + i * 0.4);
      w.blade([[-0.03, 0], [0.05, 0], [0.09, 0.14], [0.02, 0.2], [0.07, 0.36], [0.0, 0.42], [0.02, 0.7], [-0.06, 0.38], [-0.01, 0.3], [-0.07, 0.15]], std("#e8dc9e", 0.8, 0.3, "#ffb000", 0.12), 1.44, 0.04);
      w.blade([[-0.01, 0.05], [0.02, 0.05], [0.04, 0.16], [0.0, 0.22], [0.025, 0.36], [0.0, 0.62], [-0.02, 0.36], [-0.03, 0.17]], glow("#ffe34a", 2.4), 1.44, 0.046);
      w.add(new THREE.TorusGeometry(0.1, 0.012, 4, 16), glow("#ffe34a", 2), 0, 0, 1.4, 0, Math.PI / 2);
      w.gem(0.06, glow("#ffe34a", 2.6), 0, 0, 1.38);
    }
  }
  return w;
}

function hammer(r: number) {
  const w = new W();
  switch (r) {
    case 0:
      w.rod(0.032, 1.25, WOOD(), 0.35);
      w.box(0.24, 0.24, 0.24, std("#7d838a", 0.7, 0.45), 0, 0, 1.02).scale.set(1, 1, 1);
      w.box(0.3, 0.2, 0.2, std("#7d838a", 0.7, 0.45), 0, 0, 1.02).scale.set(1.6, 1, 1);
      w.rod(0.04, 0.12, std("#5a3a24", 0, 0.8), -0.22);
      break;
    case 1:
      w.rod(0.035, 1.25, std("#4a3020", 0, 0.8), 0.35);
      w.add(new THREE.DodecahedronGeometry(0.26, 0), std("#8f8a80", 0.05, 0.85), 0, 0, 1.05).scale.set(1.6, 1, 1);
      for (const x of [-0.18, 0.18]) w.add(new THREE.TorusGeometry(0.2, 0.025, 4, 10), SILVER(), x, 0, 1.05, 0, Math.PI / 2);
      w.gem(0.06, glow("#4aa3ff", 2), 0, 0.24, 1.05);
      w.rod(0.045, 0.1, SILVER(), -0.24);
      break;
    case 2: {
      w.rod(0.035, 1.3, std("#26222e", 0.3, 0.5), 0.38);
      w.add(new THREE.IcosahedronGeometry(0.24, 0), DARK(), 0, 0, 1.08);
      const dirs = new THREE.IcosahedronGeometry(1, 0).attributes.position;
      const seen = new Set<string>();
      for (let i = 0; i < dirs.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(dirs, i).normalize();
        const k = v.toArray().map((n) => n.toFixed(2)).join();
        if (seen.has(k) || v.z < -0.7) continue;
        seen.add(k);
        const sp = w.add(new THREE.ConeGeometry(0.05, 0.18, 4), std("#b9b4c8", 0.8, 0.3), v.x * 0.28, v.y * 0.28, 1.08 + v.z * 0.28);
        sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
      }
      w.gem(0.05, glow("#c38bff", 2.2), 0, 0, 1.36);
      w.rod(0.05, 0.1, DARK(), -0.24);
      break;
    }
    default: {
      w.rod(0.04, 1.35, std("#3b2a20", 0.1, 0.6), 0.36);
      for (let i = 0; i < 3; i++) w.rod(0.05, 0.04, GOLD(), 0.0 + i * 0.3);
      w.box(0.36, 0.34, 0.34, std("#3a3030", 0.4, 0.6), 0, 0, 1.08);
      for (const x of [-1, 1]) {
        w.box(0.12, 0.44, 0.44, GOLD(), x * 0.24, 0, 1.08);
        w.add(new THREE.CylinderGeometry(0.2, 0.24, 0.16, 6), std("#3a3030", 0.4, 0.6), x * 0.38, 0, 1.08, 0, 0, Math.PI / 2);
      }
      w.box(0.38, 0.06, 0.36, glow("#ff6a2a", 2.4), 0, 0.12, 1.08);
      w.box(0.38, 0.36, 0.06, glow("#ff6a2a", 2.4), 0, 0, 1.08);
      w.gem(0.09, glow("#ffb347", 2.6), 0, 0, 1.3);
      w.gem(0.06, glow("#ff7a2e", 2.4), 0, 0, -0.26);
    }
  }
  return w;
}

/** bow for the left hand: limbs along ±z, curving toward the archer (+y), string at the tips */
function bow(r: number) {
  const w = new W();
  const len = [0.82, 1.0, 0.82, 0.9][r], back = [0.24, 0.22, 0.2, 0.22][r], recurve = r >= 2;
  const limbMat = [WOOD(), std("#5a3a24", 0, 0.7), std("#2d2a30", 0.3, 0.45), std("#cfe6ff", 0.4, 0.1, "#4a7cff", 0.6)][r];
  for (const s of [-1, 1]) {
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, back * 0.25, s * len * 0.45), new THREE.Vector3(0, back * 0.75, s * len * 0.82), new THREE.Vector3(0, back, s * len)];
    if (recurve) pts.push(new THREE.Vector3(0, back * 0.75, s * (len + 0.12)));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, r === 3 ? 0.034 : 0.03, 5);
    w.add(tube, limbMat);
    const tipY = recurve ? back * 0.75 : back, tipZ = s * (recurve ? len + 0.12 : len);
    w.gem(0.035, r === 0 ? std("#e0d2b0", 0.1, 0.6) : r === 3 ? glow("#bfe4ff", 2.4) : SILVER(), 0, tipY, tipZ);
  }
  w.rod(0.045, 0.22, r === 3 ? std("#f4efe2", 0.2, 0.4) : LEATHER(), 0, 6);
  if (r === 1) for (const s of [-1, 1]) w.add(new THREE.ConeGeometry(0.06, 0.18, 3), std("#4f9a48", 0, 0.8), 0, 0.05, s * 0.32, 0, 0, Math.PI / 2);
  if (r === 2) for (const s of [-1, 1]) w.add(new THREE.ConeGeometry(0.04, 0.22, 4), std("#ece2c8", 0.1, 0.6), 0, -0.06, s * 0.2, s * 2.4);
  if (r === 3) {
    w.add(new THREE.OctahedronGeometry(0.08), glow("#bfe4ff", 2.6), 0, -0.04, 0);
    w.add(new THREE.TorusGeometry(0.16, 0.012, 4, 20), glow("#7fb4ff", 2), 0, 0, 0, 0, Math.PI / 2);
  }
  const tipY = recurve ? back * 0.75 : back, tipZ = recurve ? len + 0.12 : len;
  const strMat = new THREE.MeshBasicMaterial({ color: r === 3 ? new THREE.Color("#cfe8ff").multiplyScalar(1.6) : new THREE.Color("#f5efe0") });
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 3), strMat);
  const strB = str.clone();
  w.g.add(str, strB);
  w.g.userData.bow = { tipY, tipZ, str, strB };
  setBowDraw(w.g, null);
  return w;
}

/** bend the string toward a point in the bow's frame (null = straight) */
export function setBowDraw(g: THREE.Object3D, pull: THREE.Vector3 | null) {
  const b = g.userData.bow as { tipY: number; tipZ: number; str: THREE.Mesh; strB: THREE.Mesh } | undefined;
  if (!b) return;
  const top = new THREE.Vector3(0, b.tipY, b.tipZ), bot = new THREE.Vector3(0, b.tipY, -b.tipZ);
  const mid = pull ?? new THREE.Vector3(0, b.tipY, 0);
  const place = (m: THREE.Mesh, a: THREE.Vector3, c: THREE.Vector3) => {
    m.position.copy(a).add(c).multiplyScalar(0.5);
    m.scale.set(1, a.distanceTo(c), 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
  };
  place(b.str, top, mid);
  place(b.strB, bot, mid);
}

const BUILD: Record<Base, (r: number) => W> = { sword, greatsword, dagger, dual, spear, hammer, bow };

function relic(t:Extra,r:number){
  const w=new W(),accent=glow(r?RARITY[r].color:jobs.find(j=>j[1]===t||j[2]===t)![6]),trim=r>1?GOLD():STEEL();
  const plate=(size:number,z:number)=>{
    w.rod(size,.14,DARK(),z,8);w.rod(size*.88,.08,trim,z+.08,8);w.gem(size*.45,accent,0,0,z+.15);
  };
  if(t==='shortbow'){const b=bow(r);b.g.scale.setScalar(.73);return b;}
  if(t==='staff'||t==='glaive'||t==='lance'||t==='burst'){
    w.rod(.05,2,WOOD(),.55);w.rod(.09,.18,trim,1.4);
    if(t==='staff'){w.add(new THREE.TorusGeometry(.24,.035,5,12),trim,0,0,1.72,0,Math.PI/2);w.gem(.17,accent,0,0,1.72);}
    if(t==='burst'){w.rod(.19,.6,DARK(),1.57);plate(.23,1.85);}
    if(t==='lance') {w.rod(.24,1.55,SILVER(),1.19,7,.01);plate(.33,.4);}
    if(t==='glaive') for(const side of [1,-1])w.blade([[0,0],[side*.29,.27],[side*.12,.58],[0,.4]],trim,1.38);
  } else if(t==='book'){
    w.box(.62,.13,.8,SILVER(),0,0,.31);for(const s of [-1,1]){w.box(.66,.04,.86,DARK(),0,s*.085,.31);w.gem(.17,accent,0,s*.09,.31)}w.box(.07,.22,.86,trim,-.29,0,.31);
  } else if(t==='harp'){
    w.blade([[-.42,0],[.42,0],[0,1.05]],trim,0,.05,[[0,.31,.21]]);for(let i=-2;i<=2;i++)w.box(.025,.5,.016,accent,0,0,.31+i*.075);
  } else if(t==='shield'||t==='aegis'){
    plate(.67,.12);if(t==='aegis')for(const s of [-1,1])w.gem(.22,accent,0,.44*s,.31);
    else w.box(.15,1.6,.07,trim,0,0,.24);
  } else if(t==='horn'){
    w.rod(.085,1.15,GOLD(),.5,9,.4);w.rod(.44,.08,trim,1.1,10);w.rod(.35,.03,DARK(),1.15,10);w.gem(.16,accent,0,0,1.2);
  } else if(t==='moon'||t==='katana'){
    const len=t==='moon'?.8:1.5;
    w.grip(.25);w.blade([[-.04,0],[.06,0],[.12,len*.6],[.32,len],[.02,len*.7]],SILVER(),0);w.rod(.15,.05,trim,.06);
  } else if(t==='axe'||t==='scythe'){
    w.rod(.05,1.85,WOOD(),.55);
    const far=t==='axe'?.59:1.12;
    w.blade([[0,.83],[.26,1],[far,.54],[.64,1.3],[0,1.56],[-.3,1.23]],trim,0,.1);w.gem(.19,accent,0,0,1.22);
  } else if(t==='bladeguard'||t==='charge'){
    w.g.add(sword(r).g);plate(t==='charge'?.42:.31,.18);
  } else {
    const size=t==='cannon'?.32:t==='heavy'?.23:t==='hunter'?.13:.095;
    w.rod(size,1.05,DARK(),.33,8);plate(size*1.25,.87);
    if(t!=='hunter'&&t!=='cannon')for(const side of [1,-1]){
      w.box(.96,.07,.09,trim,0,0,.45+side*(t==='repeater'?.15:.02)).rotation.y=side*.25;
    }
    if(t==='hunter')w.box(.13,.24,.48,WOOD(),0,-.1,-.18);
    if(t==='cannon')w.rod(.39,.14,trim,.33,8);
  }
  for(let i=0;i<=r;i++)w.gem(.065,accent,0,.08,.1+i*.13);
  return w;
}

/** model of one weapon: grip at the origin, blade along +z */
export function makeWeaponModel(type: WType, rarity: number) {
  const w = extra(type)?relic(type,rarity):BUILD[type](Math.max(0, Math.min(3, rarity)));
  const index=W_ORDER.indexOf(type),ink=glow(jobs[Math.floor(index/2)][6]),edge=GOLD();
  const fin=(s:number,z:number,l:number,h:number)=>w.blade([[0,0],[s*h*.8,l*.24],[s*h,l],[s*h*.35,l*.63],[0,l*.53]],edge,z,.055);
  switch(type){
    case 'book':w.g.clear();for(const s of [-1,1]){const leaf=w.box(.43,.08,.59,SILVER(),s*.21,.08,.32);leaf.rotation.z=s*.23;w.box(.47,.06,.65,DARK(),s*.23,.015,.32).rotation.z=s*.23;for(let i=0;i<5;i++)w.box(.26,.013,.022,ink,s*.21,.136,.14+i*.082).rotation.z=s*.23}w.add(new THREE.TorusGeometry(.19,.018,6,20),edge,0,.38,.32);w.gem(.125,ink,0,.38,.32);break;
    case 'harp':w.g.clear();for(const s of [-1,1]){w.blade([[0,0],[s*.28,.12],[s*.45,.9],[s*.29,1.04],[s*.18,.38]],edge,0,.12)}w.box(.13,.81,.08,WOOD(),0,0,.91);for(let i=-3;i<=3;i++)w.box(.026,.018,.76-Math.abs(i)*.08,ink,0,i*.081,.53+Math.abs(i)*.04);break;
    case 'scythe':w.g.clear();w.rod(.055,2.34,DARK(),.57);w.blade([[-.28,1.45],[-.1,1.91],[.5,1.72],[1,1.25],[1.24,.55],[.83,1.06],[.35,1.29]],SILVER(),0,.085);w.blade([[0,1.5],[.5,1.53],[1,1.13],[.53,1.65]],ink,0);break;
    case 'axe':for(const s of [-1,1])w.blade([[0,1.09],[s*.57,.74],[s*.72,1.11],[s*.65,1.65],[0,1.39]],STEEL(),0,.16);break;
    case 'shield':w.g.clear();for(const s of [-1,1]){w.blade([[0,-.92],[s*.52,-.52],[s*.58,.63],[0,.85]],DARK(),0,.13).rotation.set(0,Math.PI/2,Math.PI/2,'ZYX')}w.box(.16,1.58,.14,edge,0,0,.15);w.box(1.03,.13,.16,edge,0,.25,.15);w.gem(.23,ink,0,.25,.24);break;
    case 'aegis':for(let i=0;i<8;i++)w.gem(.155,edge,.63*Math.cos(i*.785),.63*Math.sin(i*.785),.17);break;
    case 'horn':for(let j=0;j<4;j++)w.rod(.14+j*.065,.047,DARK(),.14+.22*j);w.add(new THREE.TorusGeometry(.25,.04,6,16),edge,0,-.23,.4,0,1.57);break;
    case 'staff':for(const s of [-1,1])fin(s,1.28,.82,.35);w.add(new THREE.TorusGeometry(.32,.025,6,24),edge,0,0,1.74,0,1.57);break;
    case 'glaive':for(const s of [-1,1])for(let i=0;i<2;i++)fin(s,1.12+.2*i,.45,.46-i*.1);break;
    case 'moon':w.blade([[0,0],[-.18,.4],[.02,.88],[.46,1],[.07,.59]],ink,0);break;
    case 'katana':w.grip(.52);w.rod(.18,.035,edge,.09);w.g.scale.z=1.19;break;
    case 'light':case 'repeater':case 'heavy':for(const s of [-1,1]){w.box(.54,.093,.11,edge,.5*s,0,.42).rotation.y=s*.63;w.box(.78,.018,.018,ink,.37*s,0,.15).rotation.y=-s*.3}if(type==='heavy')w.box(.65,.37,.41,DARK(),0,0,.19);if(type==='repeater')for(let i=0;i<4;i++)w.box(.19,.05,.5,edge,0,.14+i*.07,.23);break;
    case 'cannon':w.rod(.46,.27,edge,.83,12);w.rod(.35,.03,DARK(),.98,12);w.gem(.19,ink,0,0,1);break;
    case 'hunter':w.box(.12,.15,1,WOOD(),0,-.14,.3);w.rod(.07,.46,edge,.13).position.y=.23;break;
    case 'burst':for(let i=0;i<3;i++)w.rod(.23,.055,ink,1.34+i*.19);break;
    case 'bow':case 'shortbow':for(const s of [-1,1])w.gem(.108,ink,0,.07,s*.5).scale.z=2;break;
    case 'hammer':for(const s of [-1,1])fin(s,1,.51,.48);break;
    case 'dagger':case 'dual':w.add(new THREE.TorusGeometry(.125,.034,6,16),edge,0,0,-.28,0,1.57);w.g.scale.y=1.4;break;
    default:for(const s of [-1,1])fin(s,type==='spear'?1.28:.03,type==='greatsword'?.67:.34,type==='lance'?.45:.24);w.gem(.096,ink,0,0,.13);break;
  }
  w.g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
  return w.g;
}

/** where the off hand sits on a two-handed weapon, in the weapon's frame */
export const OFF_GRIP: Partial<Record<WType, number>> = { greatsword: -0.3, hammer: 0.42, spear: 0.62 };

/** arrow, pointing along +z */
export function makeArrow(color = "#f5efe0") {
  const g = new THREE.Group();
  g.add(box(0.04, 0.04, 0.9, "#a87a4e", 0, 0, 0));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), new THREE.MeshBasicMaterial({ color }));
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.52;
  g.add(tip);
  g.add(box(0.14, 0.02, 0.16, "#ffffff", 0, 0, -0.4));
  return g;
}

// ---------------------------------------------------------------- picture of a weapon for menus

let thumbR: THREE.WebGLRenderer | null = null;
let thumbScene: THREE.Scene | null = null;
const thumbs = new Map<string, string>();

export function weaponThumb(type: WType, rarity: number) {
  const key = `${type}${rarity}`;
  const hit = thumbs.get(key);
  if (hit) return hit;
  try {
    if (!thumbR) {
      thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      thumbR.setSize(176, 176, false);
      thumbR.setClearColor(0x000000, 0);
      thumbScene = new THREE.Scene();
      const pm = new THREE.PMREMGenerator(thumbR);
      thumbScene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      thumbScene.add(new THREE.HemisphereLight("#ffffff", "#8a9aa8", 1.6));
      const sun = new THREE.DirectionalLight("#ffffff", 2.2);
      sun.position.set(2, 3, 4);
      thumbScene.add(sun);
    }
    const m = makeWeaponModel(type, rarity);
    // lay it diagonally: blade toward the top right
    const holder = new THREE.Group();
    holder.add(m);
    if(['shield','aegis','book','charge','bladeguard'].includes(type))holder.rotation.set(.54,-.46,.2);
    else if(type==='dual'||type==='moon'){const other=m.clone();holder.add(other);other.rotation.x=m.rotation.x=-1.57;other.position.x=.26;m.position.x=-.26;holder.rotation.set(.18,1.12,-.53)}
    else if (type === "bow"||type==='shortbow') m.rotation.set(0, Math.PI / 2, 0), (m.rotation.order = "YXZ"), holder.rotation.set(0, 0, -Math.PI / 4);
    else m.rotation.set(-Math.PI / 2, 0, 0), holder.rotation.set(0.18, 1.18, -Math.PI / 4);
    holder.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(holder);
    const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const half = Math.max(sz.x, sz.y) * 0.56;
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 20);
    cam.position.set(c.x, c.y, c.z + 6);
    cam.lookAt(c);
    thumbScene!.add(holder);
    thumbR.render(thumbScene!, cam);
    const url = thumbR.domElement.toDataURL("image/png");
    thumbScene!.remove(holder);
    thumbs.set(key, url);
    return url;
  } catch {
    return "";
  }
}
