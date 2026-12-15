import type { Game } from '../game/game';
import { HIDE_NAME } from '../game/gear';
import { burden, stats, statText, tools, xpGoal } from '../game/growth';
import { itemName, itemEffects, RARITY, type WeaponItem } from '../game/weapons';
import { WeaponIcon } from './ui';

export function Progress({game,tab,refresh}:{game:Game;tab:'growth'|'items';refresh:()=>void}){
  const s=game.save, pack=burden(s), growth=tab==='growth';
  const amounts=[s.gold,s.wood,s.stone,s.shards,s.potions,s.herbs,...s.hides];
  const colors=['#edb435','#ac683a','#808fa7','#8264ab','#cc4b48','#479d70','#c79064','#75784b','#b85238','#b3cce7'];
  return <div className="mt-3 min-h-0 overflow-y-auto text-sm">
    <div className="rounded-2xl bg-[#214a43] px-4 py-3 text-white">
      <div className="flex items-center justify-between gap-3">
        <b className="font-game text-lg">{growth?`레벨 ${s.level} · ${s.look?.name}`:`무게 ${pack.weight} / ${pack.limit}`}</b>
        <span>{growth?`경험치 ${s.xp} / ${xpGoal(s.level)}`:`이동 속도 −${(pack.loss*100).toFixed(1)}%`}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/25"><div className="h-full rounded-full bg-[#ffce62]" style={{width:`${100*Math.min(1,growth?s.xp/xpGoal(s.level):pack.weight/pack.limit)}%`}}/></div>
    </div>
    {growth?<>
      <p className="mt-2"><b>{game.job[0]} · {game.job[3]}</b>　{game.job[4]}</p>
      <div className="my-3 flex justify-between font-bold"><span>남은 능력치 <strong className="text-[#13774f]">{s.points}점</strong></span><span>레벨마다 5점 획득</span></div>
      {stats.map((name,i)=>{const n=s.stats[i];return <div key={i} className="flex items-center gap-2 border-t border-[#dfd6c7] py-2">
        <strong className="w-24">{name} {n}/50</strong>
        <div className="flex flex-1 flex-wrap gap-x-3 tabular-nums"><span>{statText[i](n)}</span><span className="font-bold text-[#15734c]">{n===50?'최대':`→ ${statText[i](n+1)}`}</span></div>
        <button className="mbtn primary sm" disabled={!s.points||n>=50} aria-label={`${name} 1점 올리기`} onClick={()=>{game.invest(i);refresh()}}>+1</button>
      </div>})}
    </>:<>
      <div className="my-3 grid grid-cols-3 gap-2">{['골드','목재','돌','무기 조각','물약','별꽃 약초',...HIDE_NAME].map((name,i)=><div key={name} className="flex items-center gap-2 rounded-xl bg-[#f2ead9] px-3 py-2"><i className="size-3 rotate-45 rounded-xs" style={{background:colors[i]}}/>{name}<b className="ml-auto">{amounts[i].toLocaleString()}</b></div>)}</div>
      <p>골드는 무게가 없어요. 짐이 늘면 최대 40%까지 느려져요.</p>
    </>}
    <h3 className="font-game mt-4 text-lg">대장장이 도구</h3>
    {tools.map((t,i)=><div key={i} className="flex items-center gap-3 py-1"><b>Lv.{t.level} {t.name}</b>{t.effect}<span className="ml-auto font-bold">{s.tools.includes(i)?'사용 중':s.level>=t.level?'주문 가능':'잠김'}</span></div>)}
  </div>;
}

export function Compare({game,item,finish}:{game:Game;item:WeaponItem;finish:(id?:number)=>void}){
  const row=(w:WeaponItem)=><><WeaponIcon type={w.type} rarity={w.rarity} color={RARITY[w.rarity].color}/><b>{itemName(w)}</b><span>{game.trained(w.type)?'전용':'비전용 50%'} · 공격 {game.power(w)}</span><span className="text-xs">{itemEffects(w).map(e=>e.name).join(' · ')}</span></>;
  return <div className="absolute inset-0 grid place-items-center bg-[#16303a]/55 p-3" onPointerDown={e=>e.stopPropagation()}>
    <div role="dialog" aria-label="무기 교체" className="menu max-h-full w-[min(620px,96vw)] overflow-y-auto p-4 text-sm">
      <h2 className="font-game text-xl">무기 5칸이 가득 찼어요</h2>
      <div className="my-2 flex items-center gap-3 rounded-xl bg-[#d9efdd] p-2">발견 {row(item)}</div>
      <p>교체한 무기는 바닥에 남아요.</p>
      {game.save.weapons.map(w=><div className="flex items-center gap-2 border-b border-black/10 py-1" key={w.uid}>{row(w)}{w.uid===game.save.equipped?'장착 중':''}<button className="mbtn sm ml-auto" onClick={()=>finish(w.uid)}>교체</button></div>)}
      <button className="mbtn primary mt-3 w-full" onClick={()=>finish()}>새 무기 두고 가기</button>
    </div>
  </div>;
}
