import {quests} from './chronicle';
import type { WeaponItem, WType } from "./weapons";
import { SLOTS, freshGear, freshOwned, type Gear, type Slot } from "./gear";
import { validLook, type Look } from "./avatar";


export type Structure={type:number;x:number;y:number;z:number;turn:number};
export type SaveData = {
  played:number; revised:boolean; side:number[]; sideStep:number[]; skins:number[]; tint:number; paths:number[]; saga:number; route:number; answers:number[]; flags:number[];
  voyage:number; ending:0|1|2; island:number;
  structures:Structure[]; herbs:number; pickedHerbs:Record<number,number>; camped:boolean;
  wreck:boolean; met:boolean; relic:boolean; clue:boolean; chart:boolean; treasure:boolean;
  requests:Record<string,number>; rare:number; health?:number;
  job:number|null; stones:number[]; mapVersion:number;
  returns: number[];
  stone: number; shards: number; storage: WeaponItem[];
  level: number; xp: number; points: number; stats: number[]; tools: number[];
  mined: Record<string, number>;
  v: 2;
  wood: number;
  crystal: boolean;
  placed: boolean;
  guardian: boolean;
  chest: boolean;
  logged:boolean; quarried:boolean; chapter:number;
  trees: Record<string, number>;
  player: { x: number; y: number; z: number; yaw: number } | null;
  started: number;
  weapons: WeaponItem[];
  equipped: number;
  nextUid: number;
  kills: number;
  sinceDrop: number;
  zoom: number;
  /** the starting weapon has been chosen */
  picked: boolean;
  /** original weapon, used to suggest a job */
  main: WType | null;
  /** five quick slots holding weapon uids */
  hotbar: (number | null)[];
  /** explored map cells, base64 bitset */
  explored: string;
  /** second boss (old castle) defeated */
  frost: boolean;
  /** how the character looks; null until the character maker is done */
  look: Look | null;
  gold: number;
  /** hides by region: forest, swamp, plateau, snow */
  hides: number[];
  potions: number;
  /** worn tier per slot, and every tier made so far */
  gear: Gear;
  owned: Record<Slot, number[]>;
};

const KEY='aether-arcadia-v1';

export function freshSave(): SaveData {
  return { played:0,revised:true,side:[],sideStep:[],skins:[],tint:0,paths:[],saga:0,route:0,answers:[],flags:[],v: 2, voyage:0,ending:0,island:0, structures:[],herbs:0,pickedHerbs:{},camped:false,wreck:false,met:false,relic:false,clue:false,chart:false,treasure:false,requests:{},rare:0, wood: 0, crystal: false, placed: false, guardian: false, chest: false, logged:false,quarried:false,chapter:0, trees: {}, player: null, started: Date.now(),
    job:null,stones:[0],mapVersion:2,returns: [0,0,0,0], stone: 0, shards: 0, storage: [], level: 1, xp: 0, points: 0, stats: [0,0,0,0,0], tools: [], mined: {},
    weapons: [{ uid: 1, type: "sword", rarity: 0 }], equipped: 1, nextUid: 2, kills: 0, sinceDrop: 0, zoom: 7.5, picked: false,
    main: null, hotbar: [1, null, null, null, null], explored: "", frost: false,
    look: null, gold: 0, hides: [0, 0, 0, 0], potions: 0, gear: freshGear(), owned: freshOwned(),
  };
}

export function loadSave(): SaveData {
  try {

    const raw = localStorage.getItem(KEY);
    if (!raw) return freshSave();
    const d = JSON.parse(raw);
    if (d?.v !== 2) return freshSave();

    const s: SaveData = { ...freshSave(), ...d, trees: d.trees ?? {}, weapons: Array.isArray(d.weapons) && d.weapons.length ? d.weapons : freshSave().weapons };
    s.stats=s.stats.map((n,i)=>{const next=i===4&&!d.revised?0:Math.min(50,n);s.points+=n-next;return next});
    if(d.clue&&s.chapter>=2&&!s.voyage)s.voyage=1;
    if(!d.revised){s.saga=3*quests.filter(q=>q.ch<s.chapter||q.ch===s.chapter&&q.gate<s.voyage).length;}
    if(!d.mapVersion) s.mapVersion=1;
    if (!validLook(s.look)) s.look = null;
    s.hides = Array.from({ length: 4 }, (_, i) => Math.max(0, Math.floor(Number(d.hides?.[i]) || 0)));
    s.gold = Math.max(0, Math.floor(Number(s.gold) || 0));
    s.potions = Math.max(0, Math.floor(Number(s.potions) || 0));
    const og = freshOwned(), g = freshGear();
    for (const k of SLOTS) {
      const list = Array.isArray(d.owned?.[k]) ? d.owned[k].filter((t: unknown) => Number.isInteger(t) && (t as number) >= 0 && (t as number) <= 4) : [];
      og[k] = [...new Set([0, ...list])].sort();
      g[k] = og[k].includes(d.gear?.[k]) ? d.gear[k] : 0;
    }
    s.owned = og;
    s.gear = g;
    // older saves: fill the quick slots with the held weapon first, then the strongest others
    const uids = new Set(s.weapons.map((w) => w.uid));
    if (!Array.isArray(d.hotbar)) {
      const rest = s.weapons.filter((w) => w.uid !== s.equipped).sort((a, b) => b.rarity - a.rarity).map((w) => w.uid);
      s.hotbar = [s.equipped, ...rest].slice(0, 5);
    }
    s.hotbar = Array.from({ length: 5 }, (_, i) => (s.hotbar[i] != null && uids.has(s.hotbar[i]!) ? s.hotbar[i] : null));
    if (s.weapons.length > 5) {
      const priority = [s.equipped, ...s.hotbar];
      const rank = (id:number) => priority.includes(id) ? priority.indexOf(id) : 10;
      s.weapons.sort((a,b) => rank(a.uid)-rank(b.uid) || b.rarity-a.rarity);
      s.storage.push(...s.weapons.splice(5));
      s.hotbar = s.weapons.map(w => w.uid);
    }
    return s;
  } catch {
    return freshSave();
  }
}

export function writeSave(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
}
