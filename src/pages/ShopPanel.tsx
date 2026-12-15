import { useEffect, useState } from "react";
import type { Game } from "../game/game";
import { SHOP_INFO, type ShopId } from "../game/town";
import {
  GEAR_NAME, HIDE_COLOR, HIDE_NAME, HIDE_PRICE, POTION, SLOTS, SLOT_NAME, TIER_COLOR, TIER_NAME, WEAPON_PRICE, WOOD_PRICE,
  clothingPrice, pieceCut,
} from "../game/gear";
import { tools, orders, salvage } from "../game/growth";
import { itemName, RARITY, VARIANT, WEAPONS, W_ORDER, type WType } from "../game/weapons";
import { WeaponIcon, shade } from "./ui";

type State = ReturnType<Game["shopState"]>;
type Msg = { text: string; ok: boolean } | null;

/** a village shop window: tailor, smith, merchant, or the lord's hall */
export default function ShopPanel({ id, game, onClose,change }: { change:()=>void;id:ShopId; game: Game; onClose: () => void }) {
  const [tab,select]=useState(0);
  const tabs={tailor:SLOTS.map(k=>SLOT_NAME[k]),smith:['도구 주문','무기 분해','무기 주문','보관함','강화'],merchant:['물약 구매','재료 판매','무기 판매'],barber:[],hunter:[],lord:[]}[id];
  const [st, setSt] = useState<State>(() => game.shopState());
  const [msg, setMsg] = useState<Msg>(null);
  const refresh = () => setSt(game.shopState());
  const say = (err: string | null, ok: string) => { setMsg(err ? { text: err, ok: false } : { text: ok, ok: true }); refresh(); };
  const info = SHOP_INFO[id],q=game.request(id);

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
          <span className="hidden text-sm opacity-70 md:inline">{info.hello}</span>
          <div className="ml-auto flex items-center gap-2">

            <button className="mbtn primary" onClick={onClose}>닫기</button>
          </div>
        </div>
        {tabs.length>0&&<nav className="shop-tabs">{tabs.map((name,i)=><button key={name} aria-pressed={i===tab} onClick={()=>{select(i);setMsg(null)}}>{name}</button>)}</nav>}
        {msg && <div key={msg.text} className={`shop-msg ${msg.ok ? "ok" : "no"}`} role="status">{msg.text}</div>}
        <div key={tab} className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          <div className="sell-row mb-3 rounded-xl bg-[#e4eddb] p-3 text-sm">
            <div><b>{q.name} · {q.gold}골드 · 경험치 30</b><p>{q.task}</p></div>
            <button className="mbtn primary ml-auto" disabled={q.state===2} onClick={()=>{
              if(q.state===1&&!q.done){game.guide=null;game.tracking=id;onClose();return;}
              game.takeRequest(id);say(null,q.state?'보상을 받았어요':'의뢰를 받았어요. 모험 일지에서 길을 안내해요.');
            }}>{!q.state?'의뢰 받기':q.state===2?'보상 받음':q.done?'보상 받기':'길 안내'}</button>
          </div>
          {id==='barber'&&<button className="mbtn primary" onClick={change}>외모 변경</button>}
          {id==='hunter'&&<p>{game.save.chapter>13?(game.save.ending===1?'처음부터 천천히 이야기해 줄게. 우린 이 해안에서 만났어.':'누나와 나, 그리고 네가 함께 만들 배야. 이름은 네가 지어 줘.'):'해안에서 북동쪽으로 가 봐. 푸른 갈기의 늑대가 보물 지도를 지키고 있어.'}</p>}
          {id === "tailor" && <Tailor tab={tab} st={st} game={game} say={say} />}
          {id === "smith" && <Smith tab={tab} st={st} game={game} say={say} />}
          {id === "merchant" && <Merchant tab={tab} st={st} game={game} say={say} />}
          {id === "lord" && <Lord game={game} />}
        </div>
      </div>
    </div>
  );
}

type P = { tab:number; st: State; game: Game; say: (err: string | null, ok: string) => void };

function Tailor({ tab, st, game, say }: P) {
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <b className="text-sm">구매하면 더 튼튼한 옷으로 바로 갈아입어요.</b>
        <span className="ml-auto text-sm font-bold">받는 피해 {st.armor}% 감소</span>
      </div>
      <div className="gear-table" role="table" aria-label="옷과 방어구">
        <div role="row" className="contents">
          <span />
          {TIER_NAME.map((t, i) => <span key={t} className="gear-head" style={{ color: shade(TIER_COLOR[i]) }}>{t}</span>)}
        </div>
        {[SLOTS[tab]].map((slot) => (
          <div role="row" className="contents" key={slot}>
            <span className="gear-slot font-game">{SLOT_NAME[slot]}</span>
            {TIER_NAME.map((_, tier) => {
              const owned = st.owned[slot].includes(tier), worn = st.gear[slot] === tier;
              const c = tier ? clothingPrice(slot, tier) : null;
              const short = c && (st.gold < c.gold);
              return (
                <div key={tier} className={`gear-cell ${worn ? "worn" : ""}`} style={{ ["--rc" as string]: TIER_COLOR[tier] }}>
                  <span className="text-[12px] font-extrabold leading-tight">{GEAR_NAME[slot][tier]}</span>
                  <span className="text-[11px] opacity-70">{tier ? `피해 -${Math.round(pieceCut(slot, tier) * 100)}%` : "방어 없음"}</span>
                  {!owned && c && (
                    <span className={`text-[11px] font-bold ${short ? "text-[#b2382f]" : ""}`}>{c.gold}골드{short?` · ${c.gold-st.gold} 부족`:''}</span>
                  )}
                  {worn ? (
                    <span className="gear-btn on">입는 중</span>
                  ) : owned ? (
                    <button className="gear-btn" onClick={() => { game.wear(slot, tier); say(null, `${GEAR_NAME[slot][tier]}${josa(GEAR_NAME[slot][tier])} 입었어요`); }}>입기</button>
                  ) : (
                    <button className={`gear-btn make ${short ? "short" : ""}`} onClick={() => say(game.buyClothes(slot, tier), `${GEAR_NAME[slot][tier]}${josa(GEAR_NAME[slot][tier])} 구매했어요`)}>구매</button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] opacity-65">골드가 모자라면 마을 안내에서 상인 에르단을 찾아 재료를 팔 수 있어요.</p>
    </>
  );
}

function shortage(items:[string,number][]) {
  const missing=items.filter(([,n])=>n>0).map(([k,n])=>`${k} ${n}`).join(' · ');
  return missing?<small className="block text-[#9c3623]">{missing} 부족</small>:null;
}
function Smith({ tab, st, game, say }: P) {
  const [type,setType]=useState<WType>(game.save.main??'sword');
  const s=game.save;
  return <div className="grid gap-3 text-sm">
    <b>레벨 {s.level}　무기 {s.weapons.length}/5</b>
    <section hidden={tab!==0} className="shop-sec active-shop">
      <h3 className="font-game text-lg">도구 주문</h3>
      {tools.map((t,i)=><div className="sell-row py-1" key={i}>
        <b>Lv.{t.level} {t.name}</b><span>{t.effect}</span>
        <span className="ml-auto">목재 {t.wood} · 돌 {t.stone} · {t.gold}골드{!s.tools.includes(i)&&shortage([['목재',t.wood-s.wood],['돌',t.stone-s.stone],['골드',t.gold-s.gold]])}</span>
        <button className="mbtn sm primary" disabled={s.tools.includes(i)||s.level<t.level} onClick={()=>say(game.orderTool(i),`${t.name} 효과가 적용됐어요`)}>{s.tools.includes(i)?'보유 중':s.level<t.level?'잠김':'주문'}</button>
      </div>)}
    </section>
    <section hidden={tab!==1} className="shop-sec active-shop">
      <h3 className="font-game text-lg">무기 분해</h3>
      <p>장착 중인 무기는 보호돼요. 분해하면 되돌릴 수 없어요.</p>
      {st.weapons.map(w=><div key={w.uid} className="sell-row py-1"><b style={{color:shade(w.color)}}>{w.name}</b> 공격 {w.power}<button className="mbtn sm ml-auto" disabled={w.equipped} onClick={()=>say(game.sellWeapon(w.uid,true),`무기 조각 ${salvage[w.rarity]}개를 받았어요`)}>{w.equipped?'장착 중':`분해 · 조각 +${salvage[w.rarity]}`}</button></div>)}
    </section>
    <section hidden={tab!==2} className="shop-sec active-shop">
      <label className="flex flex-wrap items-center gap-3 font-bold">주문할 무기
        <select value={type} className="rounded-lg border border-[#81a494] bg-white p-2" onChange={e=>setType(e.target.value as WType)}>
          {[true,false].map(own=><optgroup key={String(own)} label={own?`${game.job[0]} 전용`:'다른 직업'}>{W_ORDER.filter(t=>game.trained(t)===own).map(t=><option value={t} key={t}>{WEAPONS[t].name}</option>)}</optgroup>)}
        </select>{game.trained(type)?'전용 100%':'비전용 50%'} · {WEAPONS[type].skillName}
      </label>
      {orders.map((o,i)=><div className="sell-row py-1" key={i}><b>Lv.{o.level} {RARITY[i+1].name} {VARIANT[type][i+1]}</b><span className="ml-auto">조각 {o.shards} · {o.gold}골드{shortage([['조각',o.shards-s.shards],['골드',o.gold-s.gold]])}</span><button className="mbtn primary sm" disabled={s.level<o.level} onClick={()=>say(game.orderWeapon(type,i+1),'무기를 가방에 넣었어요')}>{s.level<o.level?'잠김':'주문'}</button></div>)}
    </section>
    <section hidden={tab!==4} className="shop-sec active-shop">
      {s.weapons.map(w=>{const n=w.rarity+1;return <div key={w.uid} className="sell-row py-2"><b>{itemName(w)}</b>{n>3?'최고 등급':<><span>{RARITY[n].name} · 공격 {game.power(w)} → {game.power({...w,rarity:n})} · {['','무작위 부가 효과','무작위 속성','전설 능력'][n]} 추가<br/>골드 {20*n} · 돌 {3*n} · 가죽 {n}{shortage([['골드',20*n-s.gold],['돌',3*n-s.stone],['가죽',n-s.hides[0]]])}</span><button className="mbtn primary ml-auto" onClick={()=>say(game.enhance(w.uid),`${itemName(w)} 강화 완료`)}>강화하기</button></>}</div>})}
    </section>
    <section hidden={tab!==3} className="shop-sec active-shop"><h3 className="font-game text-lg">마을 보관함</h3>
      {!s.storage.length && <p>보관 중인 무기가 없어요.</p>}
      {s.storage.map(w=><div key={w.uid} className="sell-row py-1">{itemName(w)}<button className="mbtn sm ml-auto" onClick={()=>say(game.withdraw(w.uid),'가방에 넣었어요')}>꺼내기</button></div>)}
    </section>
  </div>;
}

function Merchant({ tab, st, game, say }: P) {
  const [sel, setSel] = useState<number | null>(null);
  const w = st.weapons.find((x) => x.uid === sel) ?? null;
  return (
    <div className="grid gap-3">
      <section hidden={tab!==0} className="shop-sec active-shop">
        <h3 className="font-game text-lg">체력 물약</h3>
        <div className="flex flex-wrap items-center gap-3">
          <span className="potion-ico" aria-hidden />
          <span className="text-sm">체력 {POTION.heal} 회복 · {POTION.price}골드 · 가진 것 {st.potions}/{POTION.max}{shortage([['골드',POTION.price-st.gold]])}</span>
          <button className="mbtn primary ml-auto" onClick={() => say(game.buyPotion(), "물약을 샀어요. 물약 버튼(H)으로 마셔요")}>사기</button>
        </div>
      </section>
      <section hidden={tab!==1} className="shop-sec active-shop">
        <h3 className="font-game text-lg">채집물 팔기</h3>
        <ul className="grid gap-1.5">
          <li className="sell-row">
            <b>돌 {game.save.stone}</b><span className="text-xs">개당 1골드</span>
            {[Math.min(10,game.save.stone),game.save.stone].map((count,i)=><button key={i} className={'mbtn sm '+(!i?'ml-auto':'')} disabled={!count} onClick={()=>{game.sellStone(count);say(null,`돌 ${count}개를 ${count}골드에 팔았어요`)}}>{i?`모두 · ${count}골드`:`${count}개`}</button>)}
          </li>
          {HIDE_NAME.map((n, i) => (
            <li key={n} className="sell-row">
              <span className="hide-chip"><i style={{ background: HIDE_COLOR[i] }} aria-hidden />{n} {st.hides[i]}</span>
              <span className="text-[12px] opacity-70">개당 {HIDE_PRICE[i]}골드</span>
              <button className="mbtn sm ml-auto" disabled={!st.hides[i]} onClick={() => { game.sellHide(i, 1); say(null, `${n} 1개를 ${HIDE_PRICE[i]}골드에 팔았어요`); }}>1개</button>
              <button className="mbtn sm" disabled={!st.hides[i]} onClick={() => { const k = st.hides[i]; game.sellHide(i, k); say(null, `${n} ${k}개를 ${k * HIDE_PRICE[i]}골드에 팔았어요`); }}>{`모두 · ${st.hides[i]*HIDE_PRICE[i]}골드`}</button>
            </li>
          ))}
          <li className="sell-row">
            <span className="hide-chip"><i style={{ background: "#c08a52" }} aria-hidden />목재 {st.wood}</span>
            <span className="text-[12px] opacity-70">개당 {WOOD_PRICE}골드 · 도구 주문에 써요</span>
            <button className="mbtn sm ml-auto" disabled={st.wood < 1} onClick={() => { const k = Math.min(10, st.wood); game.sellWood(k); say(null, `목재 ${k}개를 ${k * WOOD_PRICE}골드에 팔았어요`); }}>{Math.min(10,st.wood)}개</button>
            <button className="mbtn sm" disabled={!st.wood} onClick={() => { const k = st.wood; game.sellWood(k); say(null, `목재 ${k}개를 ${k * WOOD_PRICE}골드에 팔았어요`); }}>{`모두 · ${st.wood*WOOD_PRICE}골드`}</button>
          </li>
        </ul>
      </section>
      <section hidden={tab!==2} className="shop-sec active-shop">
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
  const lines = s.chapter>13?(s.ending===1?['처음 뵙겠습니다, 선장님. 우물 곁에 저녁상을 차려 두었습니다. 좋아하는 음식부터 알려 주시겠어요?']:['오늘은 섬이 서쪽으로 두 뼘이나 움직였다네. 우물 곁에서 새 돛을 보고 가게. 이번 항해엔 나도 함께 가고 싶군.']):s.chapter>=10?['이번에는 혼자 짊어지지 말게. 우리 모두의 내일이니 함께 정하세.']:s.chapter>=3?['저 멀리 종소리가 들리는군. 마을의 바람석은 언제든 돌아올 자네를 위해 열어 두겠네.']:s.chapter>=2?['가이아 혼이 쓰러지자 석문 뒤에서 붉은 연기가 피어올랐네. 카일의 수첩에 단서가 있을 거야.', s.placed?'바람의 결정을 되찾아 줘서 고맙네.':'첨탑 꼭대기의 바람의 결정을 가져오면 100골드를 주겠네.']:
    [`${name}, 파도에 떠밀려 여기까지 왔군. 이곳은 아르카디아의 푸른샘 마을일세.`,s.wreck?'난파선에서 건진 목재와 돌로 마을 밖에 모닥불을 피우게.':'남쪽 해안에 난파선이 있네. 먼저 잔해를 살펴보게.', '숲 북서쪽 석문의 뿔 문양을 조사하면 가이아 혼의 터를 찾을 수 있네.'];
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
