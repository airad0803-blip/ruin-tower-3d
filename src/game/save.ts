import type { WeaponItem, WType } from "./weapons";
import { SLOTS, freshGear, freshOwned, type Gear, type Slot } from "./gear";
import { validLook, type Look } from "./avatar";

export type PieceType = "floor" | "wall" | "plank";
export type PieceSave = { t: PieceType; ci: number; cj: number; d: number; y: number };

export type SaveData = {
  v: 2;
  wood: number;
  crystal: boolean;
  placed: boolean;
  guardian: boolean;
  chest: boolean;
  pieces: PieceSave[];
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
  /** weapon kind the player is trained in; others hit 30% softer */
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

/** version 2 (village, clothes) starts everyone over: the old save is removed */
const KEY = "ruin-tower-save-v2";
const OLD_KEYS = ["ruin-tower-save-v1"];

export function freshSave(): SaveData {
  return { v: 2, wood: 0, crystal: false, placed: false, guardian: false, chest: false, pieces: [], trees: {}, player: null, started: Date.now(),
    weapons: [{ uid: 1, type: "sword", rarity: 0 }], equipped: 1, nextUid: 2, kills: 0, sinceDrop: 0, zoom: 7.5, picked: false,
    main: null, hotbar: [1, null, null, null, null], explored: "", frost: false,
    look: null, gold: 0, hides: [0, 0, 0, 0], potions: 0, gear: freshGear(), owned: freshOwned(),
  };
}

export function loadSave(): SaveData {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k);
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshSave();
    const d = JSON.parse(raw);
    if (d?.v !== 2) return freshSave();
    const s: SaveData = { ...freshSave(), ...d, pieces: Array.isArray(d.pieces) ? d.pieces : [], trees: d.trees ?? {}, weapons: Array.isArray(d.weapons) && d.weapons.length ? d.weapons : freshSave().weapons };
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
