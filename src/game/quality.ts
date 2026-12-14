export type QualityLevel = "high" | "mid" | "low";

export const QUALITY = {
  high: { label: "높음", ratio: 1.5, shadow: 2048, shadows: true, bloom: true, grass: 1, cull: 175, fog: 240, detail: true },
  mid: { label: "보통", ratio: 1.15, shadow: 1024, shadows: true, bloom: true, grass: 0.6, cull: 130, fog: 185, detail: true },
  low: { label: "낮음", ratio: 0.85, shadow: 512, shadows: false, bloom: false, grass: 0.3, cull: 95, fog: 140, detail: false },
} as const;
export type Quality = (typeof QUALITY)[QualityLevel];

const KEY = "ruin-tower-quality";

/** first launch picks by the device: phones and small tablets start lower */
export function autoQuality(): QualityLevel {
  const touch = matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 4;
  const px = screen.width * screen.height * devicePixelRatio * devicePixelRatio;
  if (!touch && cores >= 8) return "high";
  if (touch && (cores <= 4 || px > 5_000_000)) return "low";
  return "mid";
}

export function loadQuality(): QualityLevel {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "high" || v === "mid" || v === "low") return v;
  } catch { /* storage blocked */ }
  return autoQuality();
}

export function storeQuality(q: QualityLevel) {
  try { localStorage.setItem(KEY, q); } catch { /* storage blocked */ }
}
