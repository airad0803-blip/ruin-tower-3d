/** clothes and armour, hides, prices — the numbers behind the village shops */

export type Slot = "head" | "body" | "legs" | "feet";
export const SLOTS: Slot[] = ["head", "body", "legs", "feet"];
export const SLOT_NAME: Record<Slot, string> = { head: "머리", body: "몸", legs: "다리", feet: "발" };
export type Gear = Record<Slot, number>;

/** tier 0 = rags (or nothing on the head), 1..4 = made from the hide of region tier-1 */
export const TIER_NAME = ["누더기", "가죽", "질긴 가죽", "비늘", "털가죽"];
export const TIER_COLOR = ["#a8977a", "#a8743f", "#6f7a3c", "#c0573a", "#7fa6d9"];
export const GEAR_NAME: Record<Slot, string[]> = {
  head: ["맨머리", "가죽 두건", "질긴 가죽 모자", "비늘 투구", "털가죽 투구"],
  body: ["누더기 셔츠", "가죽 조끼", "질긴 가죽 갑옷", "비늘 갑옷", "털가죽 갑옷"],
  legs: ["해진 바지", "가죽 바지", "질긴 가죽 바지", "비늘 각반", "털가죽 바지"],
  feet: ["맨발", "가죽 신", "질긴 가죽 장화", "비늘 장화", "털가죽 장화"],
};

export const HIDE_NAME = ["가죽", "질긴 가죽", "바위 비늘", "흰 털가죽"];
export const HIDE_COLOR = ["#b07a45", "#6f7a3c", "#c0573a", "#e8eef5"];

/** share of the damage cut that each slot carries */
const SLOT_W: Record<Slot, number> = { head: 0.2, body: 0.4, legs: 0.25, feet: 0.15 };
/** damage cut of a full set at each tier */
const TIER_CUT = [0, 0.12, 0.24, 0.35, 0.45];

export function pieceCut(slot: Slot, tier: number) { return SLOT_W[slot] * TIER_CUT[tier]; }
export function damageCut(g: Gear) { return SLOTS.reduce((s, k) => s + pieceCut(k, g[k]), 0); }

const HIDE_COST: Record<Slot, number> = { head: 3, body: 5, legs: 4, feet: 2 };
const GOLD_BASE = [0, 15, 50, 130, 300];
const GOLD_K: Record<Slot, number> = { head: 1, body: 1.5, legs: 1.2, feet: 0.8 };
export function craftCost(slot: Slot, tier: number) {
  return { hide: tier - 1, hides: HIDE_COST[slot] + (tier - 1), gold: Math.round(GOLD_BASE[tier] * GOLD_K[slot] / 5) * 5 };
}

export const FUSE_GOLD = [30, 120, 400];
export const WEAPON_PRICE = [6, 25, 80, 260];
export const HIDE_PRICE = [3, 6, 10, 16];
export const WOOD_PRICE = 1;
export const POTION = { price: 25, heal: 40, max: 10 };

export const freshGear = (): Gear => ({ head: 0, body: 0, legs: 0, feet: 0 });
export const freshOwned = (): Record<Slot, number[]> => ({ head: [0], body: [0], legs: [0], feet: [0] });
