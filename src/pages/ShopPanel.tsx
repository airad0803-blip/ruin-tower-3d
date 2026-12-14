import { useEffect, useState } from "react";
import type { Game, BagItem } from "../game/game";
import { SHOP_INFO, type ShopId } from "../game/town";
import {
  FUSE_GOLD, GEAR_NAME, HIDE_COLOR, HIDE_NAME, HIDE_PRICE, POTION, SLOTS, SLOT_NAME, TIER_COLOR, TIER_NAME, WEAPON_PRICE, WOOD_PRICE,
  craftCost, pieceCut,
} from "../game/gear";
import { RARITY, VARIANT, WEAPONS, W_ORDER, type WType } from "../game/weapons";
import { WeaponIcon, shade } from "./ui";

type State = ReturnType<Game["shopState"]>;
type Msg = { text: string; ok: boolean } | null;

/** a village shop window: tailor, smith, merchant, or the lord's hall */
export default function ShopPanel({ id, game, onClose }: { id: Exclude<ShopId, "barber">; game: Game; onClose: () => void }) {
  const [st, setSt] = useState<State>(() => game.shopState());
  const [msg, setMsg] = useState<Msg>(null);
  const refresh = () => setSt(game.shopState());
  const say = (err: string | null, ok: string) => { setMsg(err ? { text: err, ok: false } : { text: ok, ok: true }); refresh(); };
  const info = SHOP_INFO[id];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="absolute inset-0 grid place-items-center bg-[#16303a]/55 p-3" onPointerDown={(e) => e.stopPropagation()}>
      <div className="menu shop flex w-[min(880px,97vw)] flex-col p-4" role="dialog" aria-label={info.title}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="font-game text-2xl">{info.who}</h2>
          <span className="text-sm opacity-70">{info.hello}</span>
          <div className="ml-auto flex items-center gap-2">
            <span className="purse"><i className="coin" aria-hidden />{st.gold.toLocaleString()} 골드</span>
            <button className="mbtn primary" onClick={onClose}>닫기</button>
          </div>
        </div>
        {msg && <div key={msg.text + Math.random()} className={`shop-msg ${msg.ok ? "ok" : "no"}`} role="status">{msg.text}</div>}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {id === "tailor" && <Tailor st={st} game={game} say={say} />}
          {id === "smith" && <Smith st={st} game={game} say={say} />}
          {id === "merchant" && <Merchant st={st} game={game} say={say} />}
          {id === "lord" && <Lord game={game} />}
        </div>
      </div>
    </div>
  );
}

type P = { st: State; game: Game; say: (err: string | null, ok: string) => void };

function Hides({ hides }: { hides: number[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {HIDE_NAME.map((n, i) => (
        <span key={n} className="hide-chip"><i style={{ background: HIDE_COLOR[i] }} aria-hidden />{n} {hides[i]}</span>
      ))}
    </div>
  );
}

function Tailor({ st, game, say }: P) {
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Hides hides={st.hides} />
        <span className="ml-auto text-sm font-bold">받는 피해 {st.armor}% 감소</span>
      </div>
      <div className="gear-table" role="table" aria-label="옷과 방어구">
        <div role="row" className="contents">
          <span />
          {TIER_NAME.map((t, i) => <span key={t} className="gear-head" style={{ color: shade(TIER_COLOR[i]) }}>{t}</span>)}
        </div>
        {SLOTS.map((slot) => (
          <div role="row" className="contents" key={slot}>
            <span className="gear-slot font-game">{SLOT_NAME[slot]}</span>
            {TIER_NAME.map((_, tier) => {
              const owned = st.owned[slot].includes(tier), worn = st.gear[slot] === tier;
              const c = tier ? craftCost(slot, tier) : null;
              const short = c && (st.hides[c.hide] < c.hides || st.gold < c.gold);
              return (
                <div key={tier} className={`gear-cell ${worn ? "worn" : ""}`} style={{ ["--rc" as string]: TIER_COLOR[tier] }}>
                  <span className="text-[12px] font-extrabold leading-tight">{GEAR_NAME[slot][tier]}</span>
                  <span className="text-[11px] opacity-70">{tier ? `피해 -${Math.round(pieceCut(slot, tier) * 100)}%` : "방어 없음"}</span>
                  {!owned && c && (
                    <span className={`text-[11px] font-bold ${short ? "text-[#b2382f]" : ""}`}>{HIDE_NAME[c.hide]} {c.hides} · {c.gold}골드</span>
                  )}
                  {worn ? (
                    <span className="gear-btn on">입는 중</span>
                  ) : owned ? (
                    <button className="gear-btn" onClick={() => { game.wear(slot, tier); say(null, `${GEAR_NAME[slot][tier]}${josa(GEAR_NAME[slot][tier])} 입었어요`); }}>입기</button>
                  ) : (
                    <button className={`gear-btn make ${short ? "short" : ""}`} onClick={() => say(game.craft(slot, tier), `${GEAR_NAME[slot][tier]}${josa(GEAR_NAME[slot][tier])} 만들어 입었어요`)}>만들기</button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] opacity-65">숲 가죽은 숲, 질긴 가죽은 습지, 바위 비늘은 고원, 흰 털가죽은 설원 몬스터가 떨어뜨려요.</p>
    </>
  );
}

function Smith({ st, game, say }: P) {
  const [picked, setPicked] = useState<number[]>([]);
  const [type, setType] = useState<WType>(game.save.main ?? "sword");
  const [ask, setAsk] = useState(false);
  const items = picked.map((u) => st.weapons.find((w) => w.uid === u)).filter(Boolean) as BagItem[];
  const r = items[0]?.rarity ?? -1;
  const toggle = (w: BagItem) => {
    setAsk(false);
    setPicked((p) => (p.includes(w.uid) ? p.filter((u) => u !== w.uid) : p.length >= 3 || (r >= 0 && w.rarity !== r) ? p : [...p, w.uid]));
  };
  const risky = items.some((w) => w.equipped || w.slot >= 0);
  const go = () => {
    const out = game.fuse(picked, type);
    if (typeof out === "string") say(out, "");
    else { setPicked([]); setAsk(false); say(null, `${RARITY[out.rarity].name} ${VARIANT[out.type][out.rarity]} 완성!`); }
  };
  const sorted = [...st.weapons].sort((a, b) => a.rarity - b.rarity || W_ORDER.indexOf(a.type) - W_ORDER.indexOf(b.type));
  return (
    <div className="smith grid gap-4">
      <div className="min-h-0">
        <p className="mb-2 text-sm">같은 등급 무기 3개를 고르세요. <b>{picked.length}/3</b></p>
        <ul className="bag-grid">
          {sorted.map((w) => {
            const on = picked.includes(w.uid), off = !on && (picked.length >= 3 || (r >= 0 && w.rarity !== r) || w.rarity >= 3);
            return (
              <li key={w.uid}>
                <button className={`bag-cell ${on ? "sel" : ""} ${off ? "opacity-40" : ""}`} style={{ ["--rc" as string]: w.color }} onClick={() => toggle(w)} aria-pressed={on} disabled={off && !on}>
                  <WeaponIcon type={w.type} rarity={w.rarity} color={w.color} />
                  <span className="mt-1 block text-[12px] font-extrabold leading-tight" style={{ color: shade(w.color) }}>{w.name}</span>
                  {w.equipped && <span className="tag eq">장착 중</span>}
                  {w.slot >= 0 && <span className="tag sl">{w.slot + 1}번 칸</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="fuse-side self-start rounded-2xl bg-[#f3ead8] p-3">
        <div className="text-sm font-bold">만들 무기 종류</div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {W_ORDER.map((t) => (
            <button key={t} className={`opt ${type === t ? "on" : ""}`} onClick={() => setType(t)} aria-pressed={type === t}>
              {WEAPONS[t].name}{game.save.main === t ? " ★" : ""}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] opacity-70">★ 주무기예요. 다른 종류는 공격력 -30%.</p>
        <div className="mt-3 text-sm">
          {r >= 0 && r < 3 ? (
            <>결과: <b style={{ color: shade(RARITY[r + 1].color) }}>{RARITY[r + 1].name} {VARIANT[type][r + 1]}</b><br />비용: {FUSE_GOLD[r]} 골드</>
          ) : (
            <span className="opacity-70">일반 → 희귀 30골드, 희귀 → 영웅 120골드, 영웅 → 전설 400골드</span>
          )}
        </div>
        {ask ? (
          <div className="mt-3 rounded-xl bg-[#fff6e4] p-2.5 text-[13px]">
            무기 칸에 있거나 지금 든 무기가 재료로 들어가요. 합성할까요?
            <div className="mt-2 flex gap-2">
              <button className="mbtn danger" onClick={go}>합성하기</button>
              <button className="mbtn" onClick={() => setAsk(false)}>취소</button>
            </div>
          </div>
        ) : (
          <button className="mbtn primary mt-3 w-full" disabled={picked.length !== 3} onClick={() => (risky ? setAsk(true) : go())}>합성하기</button>
        )}
      </div>
    </div>
  );
}

function Merchant({ st, game, say }: P) {
  const [sel, setSel] = useState<number | null>(null);
  const w = st.weapons.find((x) => x.uid === sel) ?? null;
  return (
    <div className="grid gap-3">
      <section className="shop-sec">
        <h3 className="font-game text-lg">체력 물약</h3>
        <div className="flex flex-wrap items-center gap-3">
          <span className="potion-ico" aria-hidden />
          <span className="text-sm">체력 {POTION.heal} 회복 · {POTION.price}골드 · 가진 것 {st.potions}/{POTION.max}</span>
          <button className="mbtn primary ml-auto" onClick={() => say(game.buyPotion(), "물약을 샀어요. 물약 버튼(H)으로 마셔요")}>사기</button>
        </div>
      </section>
      <section className="shop-sec">
        <h3 className="font-game text-lg">가죽과 목재 팔기</h3>
        <ul className="grid gap-1.5">
          {HIDE_NAME.map((n, i) => (
            <li key={n} className="sell-row">
              <span className="hide-chip"><i style={{ background: HIDE_COLOR[i] }} aria-hidden />{n} {st.hides[i]}</span>
              <span className="text-[12px] opacity-70">개당 {HIDE_PRICE[i]}골드</span>
              <button className="mbtn sm ml-auto" disabled={!st.hides[i]} onClick={() => { game.sellHide(i, 1); say(null, `${n} 1개를 ${HIDE_PRICE[i]}골드에 팔았어요`); }}>1개</button>
              <button className="mbtn sm" disabled={!st.hides[i]} onClick={() => { const k = st.hides[i]; game.sellHide(i, k); say(null, `${n} ${k}개를 ${k * HIDE_PRICE[i]}골드에 팔았어요`); }}>모두</button>
            </li>
          ))}
          <li className="sell-row">
            <span className="hide-chip"><i style={{ background: "#c08a52" }} aria-hidden />목재 {st.wood}</span>
            <span className="text-[12px] opacity-70">개당 {WOOD_PRICE}골드 · 건축에 써요</span>
            <button className="mbtn sm ml-auto" disabled={st.wood < 1} onClick={() => { const k = Math.min(10, st.wood); game.sellWood(k); say(null, `목재 ${k}개를 ${k * WOOD_PRICE}골드에 팔았어요`); }}>10개</button>
            <button className="mbtn sm" disabled={!st.wood} onClick={() => { const k = st.wood; game.sellWood(k); say(null, `목재 ${k}개를 ${k * WOOD_PRICE}골드에 팔았어요`); }}>모두</button>
          </li>
        </ul>
      </section>
      <section className="shop-sec">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-game text-lg">무기 팔기</h3>
          <span className="text-[12px] opacity-70">일반 {WEAPON_PRICE[0]} · 희귀 {WEAPON_PRICE[1]} · 영웅 {WEAPON_PRICE[2]} · 전설 {WEAPON_PRICE[3]}골드</span>
          {w && (
            <button className="mbtn danger ml-auto" disabled={w.equipped} onClick={() => { const err = game.sellWeapon(w.uid); setSel(null); say(err, `${w.name}${josa(w.name)} ${WEAPON_PRICE[w.rarity]}골드에 팔았어요`); }}>
              {w.equipped ? "들고 있는 무기예요" : `${w.name} 팔기 (${WEAPON_PRICE[w.rarity]}골드)`}
            </button>
          )}
        </div>
        <ul className="bag-grid mt-2">
          {st.weapons.map((x) => (
            <li key={x.uid}>
              <button className={`bag-cell ${sel === x.uid ? "sel" : ""} ${x.equipped ? "opacity-50" : ""}`} style={{ ["--rc" as string]: x.color }} onClick={() => setSel(x.uid)} aria-pressed={sel === x.uid}>
                <WeaponIcon type={x.type} rarity={x.rarity} color={x.color} />
                <span className="mt-1 block text-[12px] font-extrabold leading-tight" style={{ color: shade(x.color) }}>{x.name}</span>
                <span className="block text-[11px] opacity-70">{WEAPON_PRICE[x.rarity]}골드</span>
                {x.equipped && <span className="tag eq">장착 중</span>}
                {x.slot >= 0 && <span className="tag sl">{x.slot + 1}번 칸</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Lord({ game }: { game: Game }) {
  const s = game.save, name = game.look.name;
  const lines = s.frost
    ? [`${name}, 얼어붙은 성주를 쓰러뜨렸다니! 북쪽 성터에 다시 봄이 오겠군.`, "자네는 이제 이 나라 최고의 모험가일세. 마을 사람들 모두 자네 이야기를 하고 있다네."]
    : s.placed
      ? ["바람의 결정 덕분에 성에 다시 바람이 돌기 시작했네. 고맙네.", "이제 남은 건 북쪽 설원의 옛 성터일세. 얼어붙은 성주가 그곳을 지키고 있지.", "설원은 몹시 춥고 위험하네. 고원의 바위 비늘이나 흰 털가죽으로 옷을 맞춰 가게."]
      : s.guardian
        ? ["탑의 수호자를 쓰러뜨렸다고? 대단하군!", "탑 꼭대기에 바람의 결정이 있을 걸세. 그걸 내게 가져다주게."]
        : [`어서 오게, ${name}. 나는 이 성의 영주 레온일세.`, "오래전 숲 북서쪽의 탑이 무너지면서 바람의 결정이 사라졌네. 그 뒤로 몬스터가 늘어났지.", "탑에는 수호자가 깨어나 있다네. 누더기 차림으로는 위험하니 재단사에게 옷부터 맞추게.", "수호자를 쓰러뜨리고 탑 꼭대기의 결정을 가져다주면 후하게 사례하겠네."];
  return (
    <div className="lord grid gap-2">
      {lines.map((l) => <p key={l} className="lord-line">{l}</p>)}
    </div>
  );
}

function josa(w: string) {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 ? "을" : "를";
}

