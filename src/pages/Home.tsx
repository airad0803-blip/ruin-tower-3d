import { useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { QUALITY, type QualityLevel } from "../game/quality";
import { Game, COST, PIECE_NAME, type BagItem, type Hud } from "../game/game";
import type { Action } from "../game/input";
import type { Tool } from "../game/build";
import { VARIANT, W_ORDER, WEAPONS, type WType } from "../game/weapons";
import type { ShopId } from "../game/town";
import { GEAR_NAME, HIDE_COLOR, HIDE_NAME, SLOTS, SLOT_NAME, TIER_COLOR, pieceCut } from "../game/gear";
import { WeaponIcon, shade } from "./ui";
import CharMaker from "./CharMaker";
import ShopPanel from "./ShopPanel";

type Toast = { id: number; text: string; kind: string };

export default function Home() {
  const hostRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const joyRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const hurtRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [menu, setMenu] = useState<"closed" | "open" | "confirm">("closed");
  const [tip, setTip] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bag, setBag] = useState<BagItem[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [startSel, setStartSel] = useState<WType | null>(null);
  const [picking, setPicking] = useState<false | "start" | "main">(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [maker, setMaker] = useState<null | "start" | "barber">(null);
  const [shop, setShop] = useState<Exclude<ShopId, "barber"> | null>(null);
  const [bagTab, setBagTab] = useState<"weapons" | "gear">("weapons");
  const [banner, setBanner] = useState<{ key: number; name: string; diff: string; color: string } | null>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let g: Game;
    try {
      g = new Game(
        hostRef.current!, layerRef.current!, joyRef.current!, knobRef.current!, fxRef.current!, hurtRef.current!,
        setHud,
        (text, kind) => {
          const id = Math.random();
          setToasts((t) => [...t.slice(-2), { id, text, kind }]);
          setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
        },
      );
    } catch (e) {
      setError("이 브라우저에서 3D 화면을 열 수 없어요. Safari나 Chrome 최신 버전에서 다시 열어 주세요.");
      console.error(e);
      return;
    }
    gameRef.current = g;
    (window as any).__game = g;
    g.onBagKey = () => setBag((b) => (b ? null : g.bagList()));
    g.onMapKey = () => setMapOpen((m) => !m);
    g.onShop = (id) => (id === "barber" ? setMaker("barber") : setShop(id));
    if (g.needsLook) setMaker("start");
    else if (g.needsPick) { setPicking("start"); setStartSel("sword"); }
    else if (g.needsMain) { setPicking("main"); setStartSel(g.save.weapons.find((w) => w.uid === g.save.equipped)?.type ?? "sword"); }
    const t = setTimeout(() => setTip(false), 9000);
    return () => { clearTimeout(t); g.dispose(); gameRef.current = null; };
  }, []);

  const press = (a: Action) => (e: RPE) => {
    e.preventDefault();
    e.stopPropagation();
    gameRef.current?.input.press(a);
    setTip(false);
  };
  useEffect(() => {
    const g = gameRef.current;
    if (!g) return;
    g.paused = !!bag || menu !== "closed" || !!picking || mapOpen || !!maker || !!shop;
    if (bag) setSel((v) => v ?? bag.find((b) => b.equipped)?.uid ?? null);
    else { setSel(null); g.markBagSeen(); }
  }, [bag, menu, picking, mapOpen, maker, shop]);

  // the minimap canvas is drawn by the game itself
  useEffect(() => {
    gameRef.current?.attachMinimap(miniRef.current);
  }, [hud !== null]);

  useEffect(() => {
    if (!mapOpen) return;
    const g = gameRef.current, c = mapRef.current;
    if (!g || !c) return;
    g.drawMap(c);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape" || e.code === "KeyM") { e.preventDefault(); setMapOpen(false); }
    };
    const onResize = () => g.drawMap(c);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("resize", onResize); };
  }, [mapOpen]);

  const regionId = hud?.region.id;
  useEffect(() => {
    if (regionId === undefined || !hud) return;
    const b = { key: Date.now(), ...hud.region };
    setBanner(b);
    const t = setTimeout(() => setBanner((x) => (x?.key === b.key ? null : x)), 3600);
    return () => clearTimeout(t);
  }, [regionId]);

  useEffect(() => {
    if (!bag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape" || e.code === "Tab" || e.code === "KeyI") { e.preventDefault(); setBag(null); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bag]);

  const tap = (fn: () => void) => (e: RPE) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
    setTip(false);
  };
  const openBag = () => { const g = gameRef.current; if (g) setBag(g.bagList()); };
  const equip = (uid: number) => { const g = gameRef.current; if (!g) return; g.equipFromBag(uid); setBag(g.bagList()); };
  const toSlot = (uid: number, i: number) => { const g = gameRef.current; if (!g) return; g.assignSlot(uid, i); setBag(g.bagList()); };
  const startWith = (t: WType) => {
    const g = gameRef.current;
    if (picking === "main") g?.pickMain(t);
    else { g?.pickStart(t); setTip(true); }
    setPicking(false);
  };
  const lookDone = (l: Parameters<Game["setLook"]>[0]) => {
    const g = gameRef.current;
    if (!g) return;
    const first = maker === "start";
    g.setLook(l);
    setMaker(null);
    if (first && g.needsPick) { setPicking("start"); setStartSel("sword"); }
  };
  const wear = (slot: (typeof SLOTS)[number], tier: number) => { gameRef.current?.wear(slot, tier); setBag((b) => (b ? [...b] : b)); };
  const owned = picking === "main" ? gameRef.current?.ownedTypes() : null;
  const setQ = (q: QualityLevel) => gameRef.current?.setQuality(q);
  const chosen = bag?.find((b) => b.uid === sel) ?? null;

  const pick = (t: Tool) => (e: RPE) => {
    e.preventDefault();
    e.stopPropagation();
    gameRef.current?.setBuildType(t);
  };

  return (
    <div className="game-root fixed inset-0 overflow-hidden bg-[#bfe6f7]">
      <div ref={hostRef} className="absolute inset-0" />
      <div ref={layerRef} className="absolute inset-0" style={{ touchAction: "none" }} />
      <div ref={hurtRef} className="hurt pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={fxRef} className="pointer-events-none absolute inset-0 overflow-hidden" />

      <div ref={joyRef} className="joy pointer-events-none absolute left-0 top-0">
        <div ref={knobRef} className="joy-knob" />
      </div>

      {hud && (
        <>
          <div className="pointer-events-none absolute left-[max(14px,env(safe-area-inset-left))] top-3 flex max-w-[44vw] flex-col gap-2">
            <div className="chip flex items-center gap-3 px-3 py-2">
              <span className="font-game text-[15px] text-[#c2413a]">체력</span>
              <div className="h-3 w-36 overflow-hidden rounded-full bg-[#2a3a42]/20">
                <div className="h-full rounded-full bg-[#ef5a4b] transition-[width] duration-200" style={{ width: `${hud.hp}%` }} />
              </div>
              <span className="tabular-nums text-sm font-bold">{hud.hp}</span>
              {hud.armor > 0 && <span className="armor-tag" title="받는 피해 감소">방어 {hud.armor}%</span>}
            </div>
            <div key={hud.stamWarn} className={`chip stam-chip flex items-center gap-3 px-3 py-1.5 ${hud.stamWarn ? "warn" : ""}`}>
              <span className={`font-game text-[14px] ${hud.tired ? "text-[#b2382f]" : "text-[#2f8a4e]"}`}>기력</span>
              <div className="h-2.5 w-36 overflow-hidden rounded-full bg-[#2a3a42]/20">
                <div className={`h-full rounded-full ${hud.tired ? "bg-[#e59a2c]" : "bg-[#5cc46e]"}`} style={{ width: `${hud.stamina * 100}%` }} />
              </div>
              <span className="w-[42px] text-[11px] font-bold text-[#b2382f]">{hud.tired ? "고갈" : ""}</span>
            </div>
            <div className="flex gap-2">
              <div className="chip flex items-center gap-2 px-3 py-1.5">
                <span className="log-icon" aria-hidden />
                <span className="text-sm font-bold">목재 {hud.wood}</span>
              </div>
              <div className="chip flex items-center gap-1.5 px-3 py-1.5">
                <i className="coin" aria-hidden />
                <span className="text-sm font-bold tabular-nums">{hud.gold.toLocaleString()}</span>
              </div>
              {hud.crystal && <div className="chip px-3 py-1.5 text-sm font-bold text-[#1b7f93]">바람의 결정</div>}
            </div>
            {hud.hides.some((n) => n > 0) && (
              <div className="chip flex flex-wrap items-center gap-x-2.5 gap-y-0.5 self-start px-3 py-1" aria-label="가죽">
                {hud.hides.map((n, i) => n > 0 && (
                  <span key={i} className="flex items-center gap-1 text-[12px] font-bold"><i className="hide-dot" style={{ background: HIDE_COLOR[i] }} aria-hidden />{HIDE_NAME[i]} {n}</span>
                ))}
              </div>
            )}
            <p className="objective">{hud.objective}</p>
          </div>

          {hud.boss !== null && (
            <div className="pointer-events-none absolute left-1/2 top-3 w-[min(420px,40vw)] -translate-x-1/2 text-center">
              <div className="font-game text-lg text-white drop-shadow-[0_2px_0_rgba(40,30,20,.45)]">{hud.bossName}</div>
              <div className="mt-1 h-3.5 overflow-hidden rounded-full border-2 border-white/90 bg-[#2a3a42]/40">
                <div className="h-full bg-[#ffb347] transition-[width] duration-150" style={{ width: `${hud.boss * 100}%` }} />
              </div>
            </div>
          )}

          {hud.boss === null && hud.foe && (
            <div className="pointer-events-none absolute left-1/2 top-3 w-[min(300px,30vw)] -translate-x-1/2 text-center">
              <div className={`font-game text-base drop-shadow-[0_2px_0_rgba(40,30,20,.45)] ${hud.foe.elite ? "text-[#ffd36b]" : "text-white"}`}>{hud.foe.name}</div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full border-2 border-white/80 bg-[#2a3a42]/40">
                <div className={`h-full transition-[width] duration-150 ${hud.foe.elite ? "bg-[#ff8a2e]" : "bg-[#e5483d]"}`} style={{ width: `${hud.foe.hp * 100}%` }} />
              </div>
            </div>
          )}

          {hud.view === "1인칭" && !hud.dead && <div className="crosshair pointer-events-none absolute left-1/2 top-1/2" aria-hidden />}

          <div className="pointer-events-none absolute left-1/2 top-[74px] flex -translate-x-1/2 flex-col items-center gap-2">
            {toasts.map((t) => (
              <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>
            ))}
          </div>

          <div className="top-right absolute right-[max(14px,env(safe-area-inset-right))] top-3 flex items-start gap-2">
            <div className="flex flex-col items-end gap-1.5">
              <button className="chip px-4 py-2 font-game text-base" onPointerDown={(e) => e.stopPropagation()} onClick={() => setMenu("open")}>
                메뉴
              </button>
              <button className="chip view-btn font-game" onPointerDown={tap(() => gameRef.current?.cycleView())} aria-label="시점 바꾸기">
                {hud.view}
              </button>
              <div className="flex gap-1.5">
                <button className="chip zoom-btn font-game" onPointerDown={tap(() => gameRef.current?.zoom(-1))} aria-label="확대">＋</button>
                <button className="chip zoom-btn font-game" onPointerDown={tap(() => gameRef.current?.zoom(1))} aria-label="축소">－</button>
              </div>
            </div>
            <button className="minimap" onPointerDown={(e) => e.stopPropagation()} onClick={() => setMapOpen(true)} aria-label="큰 지도 열기">
              <canvas ref={miniRef} className="minimap-canvas" aria-hidden />
              <span className="minimap-label">지도 · M</span>
            </button>
          </div>

          {banner && (
            <div key={banner.key} className="region-banner pointer-events-none absolute left-1/2 text-center" style={{ ["--rc" as string]: banner.color }}>
              <div className="font-game region-name">{banner.name}</div>
              <div className="region-diff">난이도 {banner.diff}</div>
            </div>
          )}

          {!hud.build && (
            <div className="hotbar absolute bottom-[max(10px,env(safe-area-inset-bottom))] flex flex-col items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
              <div className="hotbar-name chip">
                <span className="font-extrabold" style={{ color: shade(hud.weapon.color) }}>{hud.weapon.name}</span>
                <span className="opacity-70"> · 공격력 {hud.weapon.power}</span>
                {hud.weapon.off && <span className="off-tag">-30%</span>}
              </div>
              <div className="flex items-end gap-1.5">
              {hud.hotbar.map((w, i) => (
                <button
                  key={i}
                  className={`slot ${hud.slot === i ? "on" : ""} ${w ? "" : "empty"}`}
                  style={w ? { ["--rc" as string]: w.color } : undefined}
                  onClick={() => gameRef.current?.selectSlot(i)}
                  aria-label={w ? `${i + 1}번 칸 ${w.name}` : `${i + 1}번 칸 비어 있음`}
                  aria-pressed={hud.slot === i}
                >
                  <span className="slot-num">{i + 1}</span>
                  {w && <WeaponIcon type={w.type} rarity={w.rarity} color={w.color} />}
                  {w?.off && <span className="slot-off">-30%</span>}
                </button>
              ))}
              <button className="slot bag-slot relative" onClick={openBag} aria-label="무기 가방 열기">
                <span className="font-game text-[13px]">가방</span>
                {hud.bagNew && <span className="new-dot" aria-label="새 무기" />}
              </button>
              </div>
            </div>
          )}

          {tip && !hud.build && (
            <div className="pointer-events-none absolute bottom-[112px] left-1/2 -translate-x-1/2 chip move-tip px-4 py-2 text-center text-sm">
              왼쪽을 끌어 이동, 오른쪽을 끌어 둘러보기, 두 손가락으로 확대·축소. 몬스터를 쓰러뜨리면 무기·가죽·골드가 나와요
            </div>
          )}

          {hud.build && (
            <div className="absolute bottom-[236px] right-[max(18px,env(safe-area-inset-right))] flex flex-col items-end gap-2">
              <div className="flex gap-2">
                {(["floor", "wall", "plank"] as const).map((t, i) => (
                  <button key={t} className={`piece ${hud.buildType === t ? "on" : ""}`} onPointerDown={pick(t)}>
                    <span className="font-game text-base">{PIECE_NAME[t]}</span>
                    <span className="text-[11px] opacity-80">목재 {COST[t]} · {i + 1}</span>
                  </button>
                ))}
                <button className={`piece remove ${hud.buildType === "remove" ? "on" : ""}`} onPointerDown={pick("remove")}>
                  <span className="font-game text-base">부수기</span>
                  <span className="text-[11px] opacity-80">목재 돌려받기 · 4</span>
                </button>
              </div>
              {hud.buildBlock && <div className="chip px-3 py-1 text-xs text-[#b2382f]">{hud.buildBlock}</div>}
            </div>
          )}

          <div className="pad absolute bottom-[max(16px,env(safe-area-inset-bottom))] right-[max(16px,env(safe-area-inset-right))]">
            {hud.build ? (
              <button className={`btn big ${hud.buildAction === "remove" ? "amber" : "green"}`} style={{ right: 0, bottom: 0 }} onPointerDown={press("place")}>
                {hud.buildAction === "remove" ? "부수기" : "설치"}
              </button>
            ) : (
              <button className="btn big coral" style={{ right: 0, bottom: 0 }} onPointerDown={press("attack")}>공격</button>
            )}
            <button className={`btn sky ${hud.dodgeReady ? "" : "dim"}`} style={{ right: 128, bottom: 4 }} onPointerDown={press("dodge")}>회피</button>
            {!hud.build && (
              <button
                className={`btn skill ${hud.skill.cd > 0 ? "cool" : ""}`}
                style={{ right: 112, bottom: 100, ["--cd" as string]: `${hud.skill.cd * 360}deg` }}
                onPointerDown={press("skill")}
                aria-label={`기술 ${hud.skill.name}`}
              >
                <span className="skill-name">{hud.skill.name}</span>
              </button>
            )}
            <button className="btn plain" style={{ right: 10, bottom: 128 }} onPointerDown={press("jump")}>점프</button>
            <button className={`btn leaf small ${hud.interact ? "ready" : "dim"}`} style={{ right: 226, bottom: 8 }} onPointerDown={press("interact")}>
              {hud.interact ?? "채집"}
            </button>
            {!hud.build && (
              <button className={`btn potion ${hud.potions ? "" : "dim"}`} style={{ right: 12, bottom: 214 }} onPointerDown={press("potion")} aria-label={`물약 ${hud.potions}개`}>
                <span className="potion-ico" aria-hidden />
                <span className="potion-n">{hud.potions}</span>
              </button>
            )}
            <button className={`btn amber small ${hud.build ? "on" : ""}`} style={{ right: 214, bottom: 96 }} onPointerDown={press("build")}>
              {hud.build ? "닫기" : "건축"}
            </button>
          </div>

          {hud.dead && <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#3a1d1a]/35 font-game text-3xl text-white">쓰러졌어요</div>}
        </>
      )}

      {bag && (
        <div className="absolute inset-0 grid place-items-center bg-[#16303a]/55 p-3" onPointerDown={(e) => e.stopPropagation()}>
          <div className="menu bag flex w-[min(820px,96vw)] flex-col p-5" role="dialog" aria-label="가방">
            <div className="flex flex-wrap items-center gap-3">
              <div className="seg" role="tablist" aria-label="가방 탭">
                <button role="tab" aria-selected={bagTab === "weapons"} className={bagTab === "weapons" ? "on" : ""} onClick={() => setBagTab("weapons")}>무기</button>
                <button role="tab" aria-selected={bagTab === "gear"} className={bagTab === "gear" ? "on" : ""} onClick={() => setBagTab("gear")}>장비</button>
              </div>
              <span className="text-sm opacity-60">{bagTab === "weapons" ? `${bag.length}개 · ${new Set(bag.map((b) => b.type)).size}/7종` : `받는 피해 ${hud?.armor ?? 0}% 감소`}</span>
              <button className="mbtn primary ml-auto" onClick={() => setBag(null)}>닫기</button>
            </div>
            {bagTab === "gear" && gameRef.current ? (
              <GearTab game={gameRef.current} onWear={wear} />
            ) : (
            <>
            <div className="bag-body mt-3 grid min-h-0 flex-1 gap-4">
              <ul className="bag-grid min-h-0 overflow-y-auto pr-1">
                {bag.map((b) => (
                  <li key={b.uid}>
                    <button
                      className={`bag-cell ${sel === b.uid ? "sel" : ""}`}
                      style={{ ["--rc" as string]: b.color }}
                      onClick={() => setSel(b.uid)}
                      onDoubleClick={() => equip(b.uid)}
                      aria-pressed={sel === b.uid}
                    >
                      <WeaponIcon type={b.type} rarity={b.rarity} color={b.color} big />
                      <span className="mt-1 block text-[12px] font-extrabold leading-tight" style={{ color: shade(b.color) }}>{b.name}</span>
                      <span className="block text-[11px] opacity-70">공격력 {b.power}</span>
                      {b.effects.length > 0 && (
                        <span className="mt-1 flex gap-1" aria-hidden>
                          {b.effects.map((e) => <i key={e.tag} className="fx-dot" style={{ background: e.color }} />)}
                        </span>
                      )}
                      {b.equipped && <span className="tag eq">장착 중</span>}
                      {!b.equipped && b.isNew && <span className="tag nw">새것</span>}
                      {b.slot >= 0 && <span className="tag sl">{b.slot + 1}번 칸</span>}
                      {b.main ? <span className="tag mn">주무기</span> : b.off ? <span className="tag of">-30%</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
              {chosen && (
                <div className="bag-detail rounded-2xl" style={{ ["--rc" as string]: chosen.color }}>
                  <div className="text-xs font-bold opacity-60">{chosen.typeName}</div>
                  <div className="font-game text-xl" style={{ color: shade(chosen.color) }}>{chosen.name}</div>
                  <p className="mt-1 text-sm">{chosen.desc}</p>
                  <div className="mt-3 text-sm">
                    <b>공격력</b> {chosen.off ? <><s className="opacity-50">{chosen.power}</s> {Math.round(chosen.power * 0.7)} <span className="off-tag">주무기가 아니라 -30%</span></> : chosen.power}
                    {chosen.main && <span className="main-tag">주무기</span>}
                  </div>
                  {chosen.effects.length > 0 ? (
                    <ul className="mt-2 space-y-1.5">
                      {chosen.effects.map((e) => (
                        <li key={e.tag} className="fx-row" style={{ ["--ec" as string]: e.color }}>
                          <span className="text-[11px] font-bold opacity-70">{e.tag}</span>
                          <b className="ml-1.5 text-[13px]">{e.name}</b>
                          <span className="block text-[12px] leading-snug opacity-80">{e.desc}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-[12px] opacity-60">일반 등급은 부가 효과가 없어요</p>
                  )}
                  <div className="mt-3 rounded-xl bg-white/70 p-3">
                    <div className="text-xs font-bold text-[#7a4fc0]">기술</div>
                    <div className="font-bold">{chosen.skill}</div>
                    <p className="text-[13px] leading-relaxed opacity-80">{chosen.skillDesc}</p>
                  </div>
                  <div className="mt-3">
                    <div className="text-xs font-bold opacity-60">무기 칸에 넣기</div>
                    <div className="mt-1 flex gap-1.5">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <button key={i} className={`slotpick ${chosen.slot === i ? "on" : ""}`} onClick={() => toSlot(chosen.uid, i)} aria-pressed={chosen.slot === i} aria-label={`${i + 1}번 칸에 넣기`}>{i + 1}</button>
                      ))}
                    </div>
                  </div>
                  <button className="mbtn primary mt-4 w-full" disabled={chosen.equipped} onClick={() => equip(chosen.uid)}>
                    {chosen.equipped ? "장착 중" : "장착하기"}
                  </button>
                </div>
              )}
            </div>
            <p className="bag-note mt-3 text-xs opacity-60">희귀부터 부가 효과, 영웅부터 속성(화염·냉기·번개), 전설은 기술이 바뀌는 전설 능력이 붙어요. 주무기가 아닌 종류는 공격력이 30% 줄어요. 같은 등급 3개는 마을 대장장이가 한 단계 높은 무기로 합성해 줘요.</p>
            </>
            )}
          </div>
        </div>
      )}

      {maker && gameRef.current && (
        <CharMaker
          initial={maker === "barber" ? gameRef.current.look : null}
          gear={maker === "barber" ? gameRef.current.save.gear : { head: 0, body: 0, legs: 0, feet: 0 }}
          mode={maker}
          onDone={lookDone}
          onCancel={maker === "barber" ? () => setMaker(null) : undefined}
        />
      )}

      {shop && gameRef.current && <ShopPanel id={shop} game={gameRef.current} onClose={() => setShop(null)} />}

      {picking && (
        <div className="absolute inset-0 grid place-items-center bg-[#16303a]/60 p-3" onPointerDown={(e) => e.stopPropagation()}>
          <div className="menu pick flex w-[min(880px,96vw)] flex-col p-5" role="dialog" aria-label={picking === "main" ? "주무기 고르기" : "시작 무기 고르기"}>
            {picking === "main" ? (
              <>
                <h2 className="font-game text-2xl">주무기를 골라 주세요</h2>
                <p className="mt-1 text-sm opacity-75">고른 종류는 공격력 그대로, 다른 종류 무기는 공격력이 30% 줄어요. 한 번 고르면 바꿀 수 없어요. 가진 무기는 모두 그대로 남아요.</p>
              </>
            ) : (
              <>
                <h2 className="font-game text-2xl">어떤 무기로 시작할까요?</h2>
                <p className="mt-1 text-sm opacity-75">고른 무기 종류가 주무기가 돼요. 다른 종류 무기도 주울 수 있지만 공격력이 30% 줄어요.</p>
              </>
            )}
            <div className="pick-body mt-3 grid min-h-0 flex-1 gap-4">
              <ul className="pick-grid min-h-0 overflow-y-auto pr-1">
                {W_ORDER.map((t) => (
                  <li key={t}>
                    <button className={`bag-cell ${startSel === t ? "sel" : ""}`} style={{ ["--rc" as string]: "#d9dee3" }} onClick={() => setStartSel(t)} onDoubleClick={() => startWith(t)} aria-pressed={startSel === t}>
                      <WeaponIcon type={t} rarity={0} color="#d9dee3" big />
                      <span className="mt-1 block text-[13px] font-extrabold leading-tight">{WEAPONS[t].name}</span>
                      <span className="block text-[11px] opacity-70">{owned ? (owned.has(t) ? "가지고 있어요" : "아직 없어요") : VARIANT[t][0]}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {startSel && (
                <div className="bag-detail rounded-2xl" style={{ ["--rc" as string]: "#9fb2c0" }}>
                  <div className="font-game text-xl">{WEAPONS[startSel].name}</div>
                  <p className="mt-1 text-sm">{WEAPONS[startSel].desc}</p>
                  <div className="mt-2 text-[13px]"><b>연속 공격</b> {WEAPONS[startSel].combo.length}타</div>
                  <div className="mt-3 rounded-xl bg-white/70 p-3">
                    <div className="text-xs font-bold text-[#7a4fc0]">기술</div>
                    <div className="font-bold">{WEAPONS[startSel].skillName}</div>
                    <p className="text-[13px] leading-relaxed opacity-80">{WEAPONS[startSel].skillDesc}</p>
                  </div>
                  <button className="mbtn primary mt-4 w-full" onClick={() => startWith(startSel)}>
                    {picking === "main" ? `${WEAPONS[startSel].name}${josaRo(WEAPONS[startSel].name)} 주무기 정하기` : `${WEAPONS[startSel].name}${josaRo(WEAPONS[startSel].name)} 시작하기`}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {mapOpen && (
        <div className="absolute inset-0 grid place-items-center bg-[#0f1a22]/95 p-3" onPointerDown={(e) => e.stopPropagation()}>
          <div className="map-panel flex h-full w-full max-w-[1100px] flex-col" role="dialog" aria-label="전체 지도">
            <div className="flex items-center justify-between gap-3 px-1 pb-2">
              <h2 className="font-game text-2xl text-white">지도</h2>
              <div className="map-legend text-[12px] text-white/85">
                <span><i className="lg home" />집</span><span><i className="lg tower" />탑</span><span><i className="lg boss" />우두머리</span><span><i className="lg me" />나</span>
                <span className="opacity-70">어두운 곳은 아직 안 가 본 곳</span>
              </div>
              <button className="mbtn primary" onClick={() => setMapOpen(false)}>닫기</button>
            </div>
            <canvas ref={mapRef} className="map-canvas min-h-0 flex-1" aria-label="세계 지도" />
          </div>
        </div>
      )}

      {menu !== "closed" && (
        <div className="absolute inset-0 grid place-items-center bg-[#16303a]/45 p-4" onPointerDown={(e) => e.stopPropagation()}>
          <div className="menu w-[min(440px,92vw)] p-6">
            {menu === "open" ? (
              <>
                <h2 className="font-game text-2xl">무너진 탑</h2>
                <p className="mt-1 text-sm opacity-75">지은 건축물, 재료, 모은 무기는 이 브라우저에 자동으로 저장돼요.</p>
                <dl className="keys mt-4">
                  <dt>터치</dt><dd>왼쪽 끌기 이동 · 오른쪽 끌기 시점 · 오른쪽 버튼으로 행동</dd>
                  <dt>키보드</dt><dd>WASD 이동 · 마우스 끌기 시점 · 클릭/J 공격 · 오른쪽 클릭/Q 기술 · Shift/K 회피 · Space 점프 · E 채집 · B 건축(1/2/3 조각 선택) · M 지도</dd>
                  <dt>기력</dt><dd>회피와 기술에 기력이 들어요. 다 쓰면 40%까지 찰 때까지 회피·기술을 못 써요</dd>
                  <dt>무기</dt><dd>1~5 무기 칸 바로 바꾸기 · X 다음 칸 · I/Tab 가방. 주무기가 아닌 종류는 공격력 -30%. 나무를 공격해도 목재가 나와요</dd>
                  <dt>시점</dt><dd>휠·＋/－ 키 확대·축소 · V 시점 바꾸기(3인칭 → 쿼터뷰 → 1인칭) · 끝까지 확대하면 1인칭</dd>
                  <dt>건축</dt><dd>바라보는 방향 앞칸에 지어져요. 발판 위에서 계속 앞으로 이어 붙이면 다리가 돼요</dd>
                </dl>
                {hud && (
                  <div className="mt-4">
                    <div className="text-sm font-bold">화질</div>
                    <div className="seg mt-1.5" role="radiogroup" aria-label="화질">
                      {(["high", "mid", "low"] as const).map((q) => (
                        <button key={q} role="radio" aria-checked={hud.quality === q} className={hud.quality === q ? "on" : ""} onClick={() => setQ(q)}>{QUALITY[q].label}</button>
                      ))}
                    </div>
                    <p className="mt-1 text-[12px] opacity-60">끊기면 낮춰 보세요. 풀·꽃 양은 다음에 열 때 바뀌어요.</p>
                  </div>
                )}
                <div className="mt-6 flex flex-wrap gap-2">
                  <button className="mbtn primary" onClick={() => setMenu("closed")}>계속하기</button>
                  <button className="mbtn" onClick={() => setMenu("confirm")}>처음부터 다시 시작</button>
                </div>
              </>
            ) : (
              <>
                <h2 className="font-game text-2xl">처음부터 다시 시작할까요?</h2>
                <p className="mt-2 text-sm">지은 집과 다리, 모은 목재·무기·가죽·골드, 만든 옷, 꾸민 모습, 우두머리 기록과 지도가 모두 지워지고 숲속 빈터에서 다시 시작해요. 되돌릴 수 없어요.</p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <button className="mbtn danger" onClick={() => gameRef.current?.restart()}>모두 지우고 다시 시작</button>
                  <button className="mbtn" onClick={() => setMenu("open")}>취소</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <div className="rotate-hint absolute inset-0 place-items-center bg-[#2f6f86] p-8 text-center text-white">
        <div>
          <div className="font-game text-3xl">가로로 돌려 주세요</div>
          <p className="mt-2 opacity-85">이 게임은 가로 화면에서 플레이해요.</p>
        </div>
      </div>

      {error && <div className="absolute inset-0 grid place-items-center bg-[#2f6f86] p-8 text-center text-white">{error}</div>}
    </div>
  );
}

function GearTab({ game, onWear }: { game: Game; onWear: (slot: (typeof SLOTS)[number], tier: number) => void }) {
  const { gear, owned, hides, gold, potions } = game.shopState();
  return (
    <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
      <ul className="grid gap-2">
        {SLOTS.map((slot) => (
          <li key={slot} className="gear-row">
            <span className="gear-slot font-game">{SLOT_NAME[slot]}</span>
            <div className="flex flex-wrap gap-1.5">
              {owned[slot].map((t) => (
                <button key={t} className={`opt tier ${gear[slot] === t ? "on" : ""}`} style={{ ["--rc" as string]: TIER_COLOR[t] }} onClick={() => onWear(slot, t)} aria-pressed={gear[slot] === t}>
                  {GEAR_NAME[slot][t]}
                  {t > 0 && <span className="ml-1 text-[11px] opacity-70">-{Math.round(pieceCut(slot, t) * 100)}%</span>}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="purse"><i className="coin" aria-hidden />{gold.toLocaleString()} 골드</span>
        <span className="hide-chip"><span className="potion-ico sm" aria-hidden />물약 {potions}</span>
        {HIDE_NAME.map((n, i) => <span key={n} className="hide-chip"><i style={{ background: HIDE_COLOR[i] }} aria-hidden />{n} {hides[i]}</span>)}
      </div>
      <p className="mt-3 text-xs opacity-60">옷과 방어구는 마을 재단사가 가죽과 골드로 만들어 줘요. 만든 것은 여기서 언제든 갈아입을 수 있어요.</p>
    </div>
  );
}

/** 으로/로 after a noun */
function josaRo(w: string) {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return "로";
  const jong = c % 28;
  return jong === 0 || jong === 8 ? "로" : "으로";
}
