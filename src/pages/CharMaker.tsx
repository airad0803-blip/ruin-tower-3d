import {Dices,Compass} from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import * as THREE from "three";
import {
  BEARD_NAME, BROW_NAME, BUILD_NAME, EYE_COLOR, EYE_NAME, HAIR_COLOR, HAIR_NAME, HEIGHT_NAME, SKIN,
  defaultLook, makePlayer, randomLook, type Look,
} from "../game/avatar";
import { hang } from "../game/pose";
import type { Gear } from "../game/gear";

type Tab = "base" | "hair" | "face" | "body";
const TABS: [Tab, string][] = [["base", "기본"], ["hair", "머리카락"], ["face", "얼굴"], ["body", "몸"]];

/** the character maker: at the very start, and later in the village mirror */
export default function CharMaker({ initial, gear, mode, onDone, onCancel }: {
  initial: Look | null; gear: Gear; mode: "start" | "barber";
  onDone: (l: Look) => void; onCancel?: () => void;
}) {
  const [look, setLook] = useState<Look>(() => initial ?? {...defaultLook(),name:'하준',hair:1,hairColor:1,eyes:2,eyeColor:2});
  const [tab, setTab] = useState<Tab>("base");
  const canRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<{ set: (l: Look) => void; drag: (dx: number) => void } | null>(null);

  useEffect(() => {
    const c = canRef.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true }); }
    catch { return; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight("#fff8ec", "#8fa58a", 1.9));
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.12 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    let root: THREE.Group | null = null, yaw = .24, spin = false, t = 0, raf = 0, last = performance.now();
    const set = (l: Look) => {
      if (root) { scene.remove(root); root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
      const rig = makePlayer(l, gear,{top:'#267072',bottom:'#36495c'});
      hang(rig.armR, rig.elbowR, 0.05, 0.3);
      hang(rig.armL, rig.elbowL, 0.05, 0.3);
      rig.armR.rotation.z = -0.12;
      rig.armL.rotation.z = 0.12;
      root = rig.root;
      scene.add(root);
    };
    let width=0,height=0;
    const resize = () => {
      const w = c.clientWidth, h = c.clientHeight;
      if (!w || !h || (width===w&&height===h)) return;
      width=w;height=h;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      // fit the whole body in tall and wide boxes alike
      const fit = Math.max(5.85, 5.85 / cam.aspect * 0.7);
      cam.position.set(0, 1.3, fit);
      cam.lookAt(0, 1.12, 0);
      cam.updateProjectionMatrix();
    };
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      if (spin) yaw += dt * 0.6;
      if (root) {
        root.rotation.y = yaw;
        root.children[0].position.y = Math.sin(t * 2) * 0.012;
      }
      resize();
      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    viewRef.current = { set, drag: (dx) => { spin = false; yaw += dx * 0.012; } };
    set(look);
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); viewRef.current = null; renderer.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { viewRef.current?.set(look); }, [look]);

  const up = <K extends keyof Look>(k: K, v: Look[K]) => setLook((l) => ({ ...l, [k]: v }));
  const setSex = (sex: 0 | 1) => setLook((l) => (l.sex === sex ? l : { ...l, sex, hair: defaultLook(sex).hair, blush: !!sex, brow: sex ? 0 : 1 }));
  const shuffle = () => setLook((l) => randomLook(Math.random, mode === "barber" ? l.name : undefined));
  const name = look.name.trim();

  const dragAt = useRef<number | null>(null);
  const onDown = (e: RPE) => { dragAt.current = e.clientX; (e.target as Element).setPointerCapture?.(e.pointerId); };
  const onMove = (e: RPE) => {
    if (dragAt.current === null) return;
    viewRef.current?.drag(e.clientX - dragAt.current);
    dragAt.current = e.clientX;
  };

  return (
    <div className="absolute inset-0 grid place-items-center bg-[#16303a]/60 p-3" onPointerDown={(e) => e.stopPropagation()}>
      <div className="menu maker flex w-[min(900px,97vw)] flex-col p-4" role="dialog" aria-label="캐릭터 꾸미기">
        <div className="maker-heading flex items-center justify-between gap-3">
          <h2 className="font-game text-2xl">{mode === "start" ? <><strong><Compass size={28}/>에테르: 잊혀진 대지</strong>모험가 만들기</> : "미용실 거울"}</h2>
          <button className="mbtn" onClick={shuffle}><Dices size={18}/> 무작위</button>
        </div>
        <div className="maker-body mt-3 grid min-h-0 flex-1 gap-4">
          <div className="maker-view relative min-h-0 overflow-hidden rounded-2xl">
            <canvas
              aria-label="모험가 외형 · 좌우 방향키로 돌려 보기" tabIndex={0}
              onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();viewRef.current?.drag(e.key==='ArrowLeft'?-24:24)}}}
              ref={canRef}
              className="h-full w-full touch-none"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={() => (dragAt.current = null)}
              onPointerCancel={() => (dragAt.current = null)}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[12px] font-bold text-white"><span className="rounded-full bg-[#153c38]/85 px-3 py-1">끌어서 돌려 보기</span></div>
            {mode === "start" && <div className="pointer-events-none absolute left-2 top-2 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold">아르카디아 · 표류자</div>}
          </div>
          <div className="flex min-h-0 flex-col">
            <div className="seg" role="tablist" aria-label="꾸미기 항목">
              {TABS.map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>
              ))}
            </div>
            <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
              {tab === "base" && (
                <>
                  <Row label="이름">
                    <input
                      className="name-input"
                      name="adventurer" autoComplete="off" spellCheck={false}
                      value={look.name}
                      maxLength={10}
                      placeholder="예시: 하준…"
                      onChange={(e) => up("name", e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-label="이름"
                    />
                  </Row>
                  <Row label="성별">
                    <Seg items={["남자", "여자"]} value={look.sex} onPick={(i) => setSex(i as 0 | 1)} />
                  </Row>
                  <Row label="피부색">
                    <Swatches colors={SKIN} value={look.skin} onPick={(i) => up("skin", i)} label="피부색" />
                  </Row>
                  <p className="mt-2 text-[13px] opacity-70">성별을 바꾸면 얼굴, 어깨와 허리, 기본 머리가 바뀌어요.</p>
                </>
              )}
              {tab === "hair" && (
                <>
                  <Row label="머리 모양">
                    <Seg items={HAIR_NAME} value={look.hair} onPick={(i) => up("hair", i)} wrap />
                  </Row>
                  <Row label="머리색">
                    <Swatches colors={HAIR_COLOR} value={look.hairColor} onPick={(i) => up("hairColor", i)} label="머리색" />
                  </Row>
                </>
              )}
              {tab === "face" && (
                <>
                  <Row label="눈 모양"><Seg items={EYE_NAME} value={look.eyes} onPick={(i) => up("eyes", i)} /></Row>
                  <Row label="눈 색"><Swatches colors={EYE_COLOR} value={look.eyeColor} onPick={(i) => up("eyeColor", i)} label="눈 색" /></Row>
                  <Row label="눈썹"><Seg items={BROW_NAME} value={look.brow} onPick={(i) => up("brow", i)} /></Row>
                  <Row label="볼 홍조"><Seg items={["없음", "있음"]} value={look.blush ? 1 : 0} onPick={(i) => up("blush", i === 1)} /></Row>
                  <Row label="수염"><Seg items={BEARD_NAME} value={look.beard} onPick={(i) => up("beard", i)} /></Row>
                </>
              )}
              {tab === "body" && (
                <>
                  <Row label="키"><Seg items={HEIGHT_NAME} value={look.height} onPick={(i) => up("height", i)} /></Row>
                  <Row label="체형"><Seg items={BUILD_NAME} value={look.build} onPick={(i) => up("build", i)} /></Row>
                  <Row label="피부색"><Swatches colors={SKIN} value={look.skin} onPick={(i) => up("skin", i)} label="피부색" /></Row>
                </>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              {!name && <span className="mr-auto text-[13px] font-bold text-[#ffc19f]">이름을 지어 주세요</span>}
              {onCancel && <button className="mbtn" onClick={onCancel}>취소</button>}
              <button className="mbtn primary" disabled={!name} onClick={() => onDone({ ...look, name })}>
                {mode === "start" ? "직업 선택으로 →" : "이대로 바꾸기 (무료)"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-1.5 text-sm font-bold">{label}</div>
      {children}
    </div>
  );
}

function Seg({ items, value, onPick, wrap }: { items: string[]; value: number; onPick: (i: number) => void; wrap?: boolean }) {
  return (
    <div className={`opt-row ${wrap ? "wrap" : ""}`} role="radiogroup">
      {items.map((t, i) => (
        <button key={t} role="radio" aria-checked={value === i} className={`opt ${value === i ? "on" : ""}`} onClick={() => onPick(i)}>{t}</button>
      ))}
    </div>
  );
}

function Swatches({ colors, value, onPick, label }: { colors: string[]; value: number; onPick: (i: number) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {colors.map((c, i) => (
        <button key={c} role="radio" aria-checked={value === i} aria-label={`${label} ${i + 1}`} className={`swatch ${value === i ? "on" : ""}`} style={{ background: c }} onClick={() => onPick(i)} />
      ))}
    </div>
  );
}
