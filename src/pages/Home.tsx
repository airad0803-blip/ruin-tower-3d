import {plans,recipes,need} from '../game/arcadia';
import { useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { QUALITY, type QualityLevel } from "../game/quality";
import { Game, type BagItem, type Hud } from "../game/game";
import type { Action } from "../game/input";
import type {WType} from '../game/jobs';
import {Atlas,Story} from './Voyage';
import Jobs from './Jobs';
import {Compass,Journal,Markers,type Panel} from './Journal';
import type { ShopId } from "../game/town";
import { GEAR_NAME, HIDE_COLOR, HIDE_NAME, SLOTS, SLOT_NAME, TIER_COLOR, pieceCut } from "../game/gear";
import {Speech} from './Speech';
import type {Page} from '../game/chronicle';
import Showcase from './Showcase';
import { WeaponIcon, shade } from "./ui";
import CharMaker from "./CharMaker";
import { Progress, Compare } from './Progress';
import type { WeaponItem } from '../game/weapons';
import { xpGoal } from '../game/growth';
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
  const [panel,setPanel]=useState<Panel|null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [menu, setMenu] = useState<"closed" | "open" | "confirm">("closed");
  const [tip, setTip] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bag, setBag] = useState<BagItem[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [page,openPage]=useState<Page|null>(null);
  const [story,setStory]=useState<number|null>(null);
  const [picking, setPicking] = useState<false | "start" | "main">(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [maker, setMaker] = useState<null | "start" | "barber">(null);
  const [shop, setShop] = useState<ShopId | null>(null);
  const [compare,setCompare]=useState<WeaponItem|null>(null);
  const [bagTab, setBagTab] = useState<"weapons" | "gear" | "growth" | "items" | "craft" | "build">("weapons");
  const [banner, setBanner] = useState<{ key: number; name: string; diff: string; color: string } | null>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);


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
    g.onCompare=setCompare;
    g.onBagKey = () => setBag((b) => (b ? null : g.bagList()));
    g.onMapKey = () => setMapOpen((m) => !m);
    g.onShop = setShop;g.onStory=setStory;g.onPage=openPage;
    if (g.needsLook) setMaker("start");
    else if (g.needsPick) { setPicking("start"); }
    else if (g.needsMain) { setPicking("main"); }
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
    g.paused = !!page||story!==null||!!panel || !!compare || !!bag || menu !== "closed" || !!picking || mapOpen || !!maker || !!shop;
    if(g.paused&&document.pointerLockElement)document.exitPointerLock();
    if (bag) setSel((v) => v ?? bag.find((b) => b.equipped)?.uid ?? null);
    else { setSel(null); g.markBagSeen(); }
  }, [bag, menu, picking, mapOpen, maker, shop, compare,panel,story,page]);

  // the minimap canvas is drawn by the game itself
  useEffect(() => {
    gameRef.current?.attachMinimap(miniRef.current);
  }, [hud !== null]);

  const regionId = hud?.region.id;
  useEffect(() => {
    if (regionId === undefined || !hud) return;
    const b = { key: Date.now(), ...hud.region };
    setToasts([]);setBanner(b);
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
    if (first && g.needsPick) { setPicking("start"); } else if(first&&g.needsMain)setPicking("main");
  };
  const wear = (slot: (typeof SLOTS)[number], tier: number) => { gameRef.current?.wear(slot, tier); setBag((b) => (b ? [...b] : b)); };
  const game=gameRef.current;
  const setQ = (q: QualityLevel) => gameRef.current?.setQuality(q);
  const chosen = bag?.find((b) => b.uid === sel) ?? null;


  return (
    <div className="game-root fixed inset-0 overflow-hidden bg-[#bfe6f7]">
      <div ref={hostRef} className="absolute inset-0" />
      <div ref={layerRef} className="absolute inset-0" style={{ touchAction: "none" }} />
      <div ref={hurtRef} className="hurt pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={fxRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      {hud&&game&&<Markers game={game} hud={hud}/>}

      <div ref={joyRef} className="joy pointer-events-none absolute left-0 top-0">
        <div ref={knobRef} className="joy-knob" />
      </div>

      {hud && (
        <div hidden={!!maker||!!picking}>
          <div className="player-status pointer-events-none absolute left-[max(14px,env(safe-area-inset-left))] top-3 flex max-w-[44vw] flex-col gap-2">
            <div className="chip flex items-center gap-3 px-3 py-2">
              <span className="font-game text-[15px] text-[#c2413a]">체력</span>
              <div className="h-3 w-36 overflow-hidden rounded-full bg-[#2a3a42]/20">
                <div className="h-full rounded-full bg-[#ef5a4b] transition-[width] duration-200" style={{ width: `${hud.hp/hud.maxHp*100}%` }} />
              </div>
              <span className="tabular-nums text-sm font-bold">{hud.hp}/{hud.maxHp}</span>
              {hud.armor > 0 && <span className="armor-tag" title="받는 피해 감소">방어 {hud.armor}%</span>}
            </div>
            <div key={hud.stamWarn} className={`chip stam-chip flex items-center gap-3 px-3 py-1.5 ${hud.stamWarn ? "warn" : ""}`}>
              <span className={`font-game text-[14px] ${hud.tired ? "text-[#b2382f]" : "text-[#2f8a4e]"}`}>기력</span>
              <div className="h-2.5 w-36 overflow-hidden rounded-full bg-[#2a3a42]/20">
                <div className={`h-full rounded-full ${hud.tired ? "bg-[#e59a2c]" : "bg-[#5cc46e]"}`} style={{ width: `${hud.stamina * 100}%` }} />
              </div>
              <span className="w-[42px] text-[11px] font-bold text-[#b2382f]">{hud.tired ? "고갈" : ""}</span>
            </div>
            <button className="chip pointer-events-auto flex items-center gap-2 self-start px-3 py-1 text-xs font-bold" onPointerDown={e=>e.stopPropagation()} onClick={()=>{setBagTab('growth');openBag()}}>
              <b className="text-[#176b49]">Lv.{hud.level}</b><span className="h-1.5 w-16 overflow-hidden rounded-full bg-black/15"><span className="block h-full bg-[#318666]" style={{width:`${100*hud.xp/xpGoal(hud.level)}%`}}/></span>{hud.xp}/{xpGoal(hud.level)} {hud.points>0?`· 성장 +${hud.points}`:'· 성장'}
            </button>
            <Compass hud={hud} open={setPanel}/>
          </div>

          {hud.danger&&<div className="pointer-events-none absolute bottom-[26%] left-1/2 -translate-x-1/2 rounded-md bg-[#501726db] px-3 py-1 text-xs font-bold text-amber-100">적 접근 · {hud.danger}</div>}
          {hud.boss !== null && (
            <div className="pointer-events-none absolute left-1/2 top-3 w-[min(420px,32vw)] -translate-x-1/2 text-center">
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
            {story===null&&toasts.slice(-1).map((t) => (
              <div role="status" key={t.id} className={`toast ${t.kind}`}>{t.text}</div>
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

          {banner && !toasts.length && !hud.boss && story===null && (
            <div key={banner.key} className="region-banner pointer-events-none absolute left-1/2 text-center" style={{ ["--rc" as string]: banner.color }}>
              <div className="font-game region-name">{banner.name}</div>
              <div className="region-diff">난이도 {banner.diff}</div>
            </div>
          )}

            <div className="hotbar absolute bottom-[max(10px,env(safe-area-inset-bottom))] flex flex-col items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
              <div className="hotbar-name chip">{hud.job} ·{' '}
                <span className="font-extrabold" style={{ color: shade(hud.weapon.color) }}>{hud.weapon.name}</span>
                <span className="opacity-70"> · 공격력 {hud.weapon.power}</span>
                {hud.weapon.off && <span className="off-tag">-50%</span>}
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
                  {w?.off && <span className="slot-off">-50%</span>}
                </button>
              ))}
              <button className="slot bag-slot relative" onClick={openBag} aria-label="무기 가방 열기">
                <span className="font-game text-[13px]">가방</span>
                {hud.bagNew && <span className="new-dot" aria-label="새 무기" />}
              </button>
              </div>
            </div>

          {hud.failed&&<div role="alert" className="absolute top-1 left-1/2 -translate-x-1/2 rounded bg-red-900 p-2 text-white">저장 실패 · 브라우저 저장 권한과 공간을 확인해 주세요</div>}
          {hud.camp>=0&&game&&<div className="build-tools chip" onPointerDown={e=>e.stopPropagation()}>
            <b>{plans[hud.camp][0]} · {hud.reason||'공격 버튼 또는 J'}</b>
            <div><button onClick={()=>game.arc.turn=(game.arc.turn+1)%4}>회전</button><button onClick={()=>game.buildHere()}>{hud.camp===4?'철거':'설치'}</button><button onClick={()=>game.arc.select(-1)}>취소</button></div>
          </div>}
          {tip && !hud.town && hud.objective==='난파선 조사'&&hud.camp<0 && (
            <div className="pointer-events-none absolute bottom-[112px] left-1/2 -translate-x-1/2 chip move-tip px-4 py-2 text-center text-sm">
              난파선에 다가가 조사 버튼이나 J를 눌러요.
            </div>
          )}

          <div className="pad absolute bottom-[max(16px,env(safe-area-inset-bottom))] right-[max(16px,env(safe-area-inset-right))]">
          <button className="btn run-action duck" onPointerDown={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);if(game)game.input.duck=true}} onLostPointerCapture={()=>{if(game)game.input.duck=false}}>앉기</button>
          <button className={'btn run-action '+(hud.sprint?'on':'')} aria-pressed={hud.sprint} onPointerDown={tap(()=>{if(game)game.input.runToggle=!game.input.runToggle})}>달리기</button>
              <button className={'btn big '+(hud.attackLabel==='공격'?'coral':'use')} style={{ right: 0, bottom: 0 }} onPointerDown={press("attack")} onClick={e=>{if(!e.detail)game?.input.press('attack')}}>
                {hud.attackLabel}
                {hud.attackLabel==='공격' && hud.attackCd>0 && <span className="attack-clock">{hud.attackCd.toFixed(1)}초</span>}
              </button>
            <button className={`btn sky ${hud.dodgeReady ? "" : "dim"}`} style={{ right: 128, bottom: 4 }} onPointerDown={press("dodge")}>회피</button>
              <button
                className={`btn skill ${hud.skill.cd > 0 ? "cool" : ""}`}
                style={{ right: 118, bottom: 100, ["--cd" as string]: `${hud.skill.cd * 360}deg` }}
                onPointerDown={press("skill")}
                aria-label={`무기 기술 ${hud.skill.name}${hud.skill.seconds ? ` ${hud.skill.seconds}초 남음` : ''}`}
              >
                <small>{hud.skill.seconds>0?`${hud.skill.seconds.toFixed(1)}초`:'무기 Q'}</small><span className="skill-name">{hud.skill.name}</span>
              </button>
            <button className={'btn job-action '+(hud.jobCd?'cool':'')} onPointerDown={press('job')} aria-label={`직업 기술 ${hud.ability}`}>
              <small>직업 R</small><span className="skill-name">{hud.ability}</span>{hud.jobCd>0&&<small>{hud.buff?`효과 ${hud.buff}초`:`${hud.jobCd}초`}</small>}
            </button>
            <button className="btn plain" style={{ right: 10, bottom: 128 }} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId); if(gameRef.current)gameRef.current.input.touchJump=true;press('jump')(e)}} onLostPointerCapture={()=>{if(gameRef.current)gameRef.current.input.touchJump=false}}>{hud.climbing?'등반':'점프'}</button>
              <button className={`btn potion ${hud.potions ? "" : "dim"}`} style={{ right: 12, bottom: 214 }} onPointerDown={press("potion")} aria-label={`물약 ${hud.potions}개`}>
                <span className="potion-ico" aria-hidden />
              </button>
          </div>

          {hud.dead && <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#3a1d1a]/35 font-game text-3xl text-white">쓰러졌어요</div>}
        </div>
      )}

      {compare && gameRef.current && <Compare game={gameRef.current} item={compare} finish={id=>{gameRef.current?.resolveDrop(id);setCompare(null)}}/>}
      {bag && (
        <div className="absolute inset-0 grid place-items-center bg-[#16303a]/55 p-3" onPointerDown={(e) => e.stopPropagation()}>
          <div className="menu bag flex w-[min(820px,96vw)] flex-col p-5" role="dialog" aria-label="가방">
            <div className="flex flex-wrap items-center gap-3">
              <div className="seg" role="tablist" aria-label="가방 탭">
                <button role="tab" aria-selected={bagTab === "weapons"} className={bagTab === "weapons" ? "on" : ""} onClick={() => setBagTab("weapons")}>무기</button>
                <button role="tab" aria-selected={bagTab === "gear"} className={bagTab === "gear" ? "on" : ""} onClick={() => setBagTab("gear")}>장비</button>
                <button role="tab" aria-selected={bagTab==='items'} className={bagTab==='items'?'on':''} onClick={()=>setBagTab('items')}>재화</button>
                <button role="tab" aria-selected={bagTab==='growth'} className={bagTab==='growth'?'on':''} onClick={()=>setBagTab('growth')}>성장 {hud?.points?`+${hud.points}`:''}</button>
                {(['craft','build'] as const).map(t=><button key={t} role="tab" aria-selected={bagTab===t} className={bagTab===t?'on':''} onClick={()=>setBagTab(t)}>{t==='craft'?'제작':'건축'}</button>)}
              </div>
              <span className="text-sm opacity-60">{bagTab === "weapons" ? `무기 ${bag.length}/5` : bagTab==="gear"?`받는 피해 ${hud?.armor ?? 0}% 감소`:""}</span>
              <button className="mbtn primary ml-auto" onClick={() => setBag(null)}>닫기</button>
            </div>
            {(bagTab==='craft'||bagTab==='build')&&game?<Workshop game={game} build={bagTab==='build'} refresh={openBag} close={()=>setBag(null)}/>:(bagTab==='items'||bagTab==='growth') && gameRef.current ? <Progress game={gameRef.current} tab={bagTab} refresh={openBag}/> : bagTab === "gear" && gameRef.current ? (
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
                      {b.main ? <span className="tag mn">전용</span> : b.off ? <span className="tag of">-50%</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
              {chosen && (
                <div className="bag-detail rounded-2xl" style={{ ["--rc" as string]: chosen.color }}>
                  <div className="text-xs font-bold opacity-60">{chosen.typeName}</div>
                  <div className="font-game text-xl" style={{ color: shade(chosen.color) }}>{chosen.name}</div><Showcase type={chosen.type} rarity={chosen.rarity} look={game?.save.look}/>
                  <p className="mt-1 text-sm">{chosen.desc}</p>
                  <div className="mt-3 text-sm">
                    <b>공격력</b> {chosen.power} {chosen.off&&<span className="off-tag">비전용 · 50% 적용</span>}
                    {chosen.main && <span className="main-tag">전용</span>}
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
            <p className="bag-note mt-3 text-xs opacity-60">희귀부터 부가 효과, 영웅부터 속성(화염·냉기·번개), 전설은 기술이 바뀌는 전설 능력이 붙어요. 다른 직업 무기는 공격력 50%가 적용돼요. 마을 상인은 무기를 사고 대장장이는 무기를 조각으로 분해해 줘요.</p>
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

      {panel&&game&&<Journal game={game} panel={panel} close={()=>setPanel(null)}/>}
      {shop && gameRef.current && <ShopPanel change={()=>{setShop(null);setMaker("barber")}} id={shop} game={gameRef.current} onClose={() => setShop(null)} />}

      {picking && game && <Jobs look={game.save.look} previous={picking==='main'?(game.save.main??game.save.weapons.find(w=>w.uid===game.save.equipped)?.type??'sword'):undefined} choose={startWith}/>}

      {mapOpen&&game&&<Atlas game={game} close={()=>setMapOpen(false)}/>}
      {page&&<Speech data={page} close={()=>openPage(null)}/>}
      {story!==null&&game&&<Story game={game} index={story} close={()=>setStory(null)}/>}

      {menu !== "closed" && (
        <div className="absolute inset-0 grid place-items-center bg-[#16303a]/45 p-4" onPointerDown={(e) => e.stopPropagation()}>
          <div className="menu w-[min(440px,92vw)] p-6">
            {menu === "open" ? (
              <>
                <h2 className="font-game text-2xl">에테르: 잊혀진 대지</h2>
                <p className="mt-1 text-sm opacity-75">진행 상황과 야영지는 이 브라우저에 자동으로 저장돼요.</p>
                <dl className="keys mt-4">
                  <dt>터치</dt><dd>왼쪽 끌기 이동 · 오른쪽 끌기 시점 · 오른쪽 버튼으로 행동</dd>
                  <dt>키보드</dt><dd>WASD 이동 · 마우스 끌기 시점 · 클릭/J 공격·대화·채집 · 오른쪽 클릭/Q 무기 기술 · C 앉기 · Shift 달리기 · K 회피 · R 직업 기술 · Space 점프(벽을 향해 길게 눌러 등반) · M 지도</dd>
                  <dt>기력</dt><dd>회피와 기술에 기력이 들어요. 다 쓰면 40%까지 찰 때까지 회피·기술을 못 써요</dd>
                  <dt>무기</dt><dd>1~5 무기 칸 바로 바꾸기 · X 다음 칸 · I/Tab 가방. 비전용 무기는 공격력 50%. 나무를 공격해도 목재가 나와요</dd>
                  <dt>시점</dt><dd>휠·＋/－ 키 확대·축소 · V 시점 바꾸기(3인칭 → 쿼터뷰 → 1인칭) · 끝까지 확대하면 1인칭</dd>
                </dl>
                {hud && (
                  <div className="mt-4">
                    <label className="block py-2"><input type="checkbox" defaultChecked={game?.shakeOn} onChange={e=>{if(game)game.shakeOn=e.target.checked;localStorage.setItem('shake',e.target.checked?'on':'off')}}/> 화면 흔들기</label>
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
                <p className="mt-2 text-sm">에테르의 캐릭터와 장비, 야영지, 의뢰를 포함한 모든 진행 기록을 지우고 표류 해안에서 다시 시작해요. 되돌릴 수 없어요.</p>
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
      <p className="mt-3 text-xs opacity-60">마을 재단사에게 구매한 옷은 여기서 언제든 갈아입을 수 있어요.</p>
    </div>
  );
}

function Workshop({game,build,refresh,close}:{game:Game;build:boolean;refresh:()=>void;close:()=>void}){
  const s=game.save;
  return <section className="mt-3 min-h-0 overflow-y-auto touch-pan-y text-sm">
    <b>목재 {s.wood}　돌 {s.stone}　약초 {s.herbs}　가죽 {s.hides[0]}　{build?`건축 ${s.structures.length}/100`:`회복약 ${s.potions}/10`}</b>
    {build&&game.arc.blocked.length>0&&<p className="py-3">새 마을과 겹친 건축물 {game.arc.blocked.length}개를 보관 중이에요. <button className="mbtn" onClick={()=>{game.arc.reclaim();game.commit();refresh()}}>재료 전부 돌려받기</button></p>}
    {build&&s.island?<p className="py-4">야영지는 아르카디아에 지을 수 있어요. 지도에서 해안으로 돌아가세요.</p>:build?plans.map(([name,w,r],i)=><div className="sell-row mt-2" key={name}><b>{name}</b><span>{i===4?'마지막에 놓은 것부터 철거 · 재료 전부 반환':`목재 ${w} · 돌 ${r}`}{i===0?' · 주변 체력 회복':''}</span>
    <button className="mbtn primary ml-auto" onClick={()=>{game.arc.select(i);close()}}>위치 선택</button></div>):recipes.map((r,i)=>{const reason=need(s,i);return <div className="sell-row mt-2" key={r.name}><b>{r.name}</b><span>{r.effect}<br/>{i?`목재 ${r.wood} · 돌 ${r.stone} · 가죽 ${r.hide}`:'별꽃 약초 2'}</span><strong className="ml-auto text-[#963f28]">{reason}</strong><button className="mbtn primary" disabled={!!reason} onClick={()=>{game.craft(i);refresh()}}>제작</button></div>})}
  </section>;
}
