import { weaponThumb, family, type Base, type WType } from "../game/weapons";

export function shade(hex: string) {
  // darker text version of a rarity colour, readable on the cream panels
  const n = parseInt(hex.slice(1), 16), k = 0.62;
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return hex === "#d9dee3" ? "#3b4750" : `rgb(${r} ${g} ${b})`;
}

const ICON: Record<Base, string> = {
  sword: "M6 26 L22 10 L26 6 L24 12 L10 28 Z M5 23 L11 29 M4 30 L7 27",
  greatsword: "M5 27 L21 8 L28 4 L25 12 L9 29 Z M3 22 L12 31 M2 31 L5 28",
  dagger: "M10 22 L21 11 L24 9 L22 13 L13 24 Z M8 20 L15 27 M7 27 L10 24",
  dual: "M4 24 L17 9 L20 7 L18 11 L7 26 Z M28 24 L15 9 L12 7 L14 11 L25 26 Z",
  spear: "M4 28 L24 8 M24 8 L30 2 L27 10 Z",
  hammer: "M6 28 L19 13 M14 8 L22 4 L28 10 L24 18 Z",
  bow: "M9 3 Q27 16 9 29 M9 3 L9 29 M4 16 L26 16 L22 13 M26 16 L22 19",
};

export function WeaponIcon({ type, rarity, color, big }: { type: WType; rarity: number; color: string; big?: boolean }) {
  const s = big ? 64 : 34;
  const url = weaponThumb(type, rarity); // cached per type and grade
  if (url) return <img src={url} width={s} height={s} alt="" aria-hidden className="shrink-0" style={{ filter: "drop-shadow(0 1px 1px rgb(0 0 0 / .25))" }} />;
  return (
    <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <circle cx="16" cy="16" r="15" fill={color} opacity=".22" />
      <path d={ICON[family(type)]} fill="none" stroke="#2a3540" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
      <path d={ICON[family(type)]} fill="none" stroke={color === "#d9dee3" ? "#fff" : color} strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

