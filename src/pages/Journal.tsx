import {Logbook} from './Voyage';
import {branches,quests} from '../game/chronicle';
import {locks,seas,titles} from '../game/voyage';
import {memories,relics} from '../game/titans';
import {useState,useEffect} from 'react';
import {ArrowUp,BookOpen,Check,Crown,Diamond,Hammer,Scissors,Shirt,ShoppingBag,Signpost} from 'lucide-react';
import type {Game,Hud} from '../game/game';
import {names,services,SHOP_INFO,type ShopId} from '../game/town';

const icons={tailor:Shirt,merchant:ShoppingBag,smith:Hammer,barber:Scissors,lord:Crown,hunter:Signpost};
const ids=Object.keys(icons) as ShopId[];
export function Markers({game,hud}:{game:Game;hud:Hud}){
  const target:Record<string,string>={'벌목':'나무','채광':'바위','열기':'탑의 상자','활성화':'바람석'};
  return <div ref={node=>{game.labels=node}} className="markers pointer-events-none absolute inset-0 overflow-hidden">
    {ids.map(id=>{const Icon=icons[id];return <div key={id} data-shop={id} hidden><Icon aria-hidden="true" size={18}/><span>{names[id]} · {services[id]}</span></div>})}
    <div hidden>{target[hud.attackLabel]??hud.spot}</div>
  </div>;
}
export type Panel='마을 안내'|'모험 일지';
export function Compass({hud,open}:{hud:Hud;open:(p:Panel)=>void}){
  return <>
    <button className="objective pointer-events-auto" onClick={()=>open('모험 일지')} aria-label={`모험 일지 · ${hud.objective}`}>
      <span><b><BookOpen aria-hidden="true" size={15}/>{hud.chapter}</b>{hud.objective}</span>
      {hud.meters>=0&&<strong><ArrowUp aria-hidden="true" size={20} style={{transform:`rotate(${hud.bearing}deg)`}}/>{hud.meters}m</strong>}
    </button>
    {hud.town&&<button className="town-guide pointer-events-auto" onClick={()=>open('마을 안내')}><Signpost aria-hidden="true" size={18}/>마을 안내</button>}
  </>;
}
export function Journal({game,panel,close}:{game:Game;panel:Panel;close:()=>void}){
  useEffect(()=>{
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};
    window.addEventListener('keydown',esc);return ()=>window.removeEventListener('keydown',esc);
  },[close]);
  const s=game.save,chapter=s.chapter,[tab,switchTab]=useState(0),m=game.mission,index=Math.floor(s.saga/3);
  const main=()=>{game.trackSide(-1);close()};
  const select=(id:ShopId|null)=>{game.guide=id;game.tracking=null;close()};
  return <div className="absolute inset-0 grid place-items-center bg-[#102738]/65 p-3">
    <div role="dialog" aria-label={panel} className="menu journal">
      <header><h2 className="font-game text-2xl">{panel}</h2><small>탐험 {Math.floor(s.played/3600)}시간 {Math.floor(s.played/60)%60}분</small><button className="mbtn primary" onClick={close}>닫기</button></header>
      {panel==='모험 일지'&&<nav className="seg">{['메인 이야기','마을 의뢰','완료 기록'].map((name,i)=><button key={i} className={tab===i?'on':''} onClick={()=>switchTab(i)}>{name}</button>)}</nav>}
      <div key={tab} className="min-h-0 overflow-y-auto">
        {panel==='모험 일지'&&tab===2&&<>
        {s.skins.map(i=><div key={i} className="quest"><b>{relics[i-7]}</b><p>{memories[i-7]}</p><button className="mbtn" onClick={()=>{s.tint=i-6;game.equip(s.equipped,true);game.commit();close()}}>외형 적용</button></div>)}
        {branches.map((a,i)=>s.sideStep[i]===3&&<details key={i}><summary>{a[0]}</summary><p>{a[6]}</p></details>)}
        {Array.from({length:12},(_,k)=>12-k).map(ch=>{const done=quests.slice(0,index).filter(q=>q.ch===ch);return !!done.length&&<details key={ch} className="quest"><summary>{titles[ch]} · {done.length}/4</summary>{done.map(q=><button className="service" key={q.title} onClick={()=>{close();game.onPage({title:q.title,who:q.who,body:[q.opening,q.hint,q.end,q===quests[8]?(s.answers[8]===1?'동쪽 먼저 구출':'서쪽 먼저 구출'):''].join('\n')})}}>{q.title}</button>)}</details>})}
        {!index&&<p>퀘스트를 마치면 여기에 기록돼요.</p>}
        {chapter>=2&&<Logbook game={game} close={close}/>}</>}
        {panel==='모험 일지'&&tab===0&&<>{index>0&&<p className="px-3 py-2">지난 이야기 · {quests[index-1]?.end}</p>}
          {m?<div className="quest current"><b>{seas[m.island]} · {m.title}</b><p>{m.task}</p>{m.kind==='quest'&&<><p>{quests[index].opening}</p>{quests[index].tasks.map((t,i)=><span key={t}>{i<m.stage?'✓':i===m.stage?'▶':'◇'} {t}</span>)}<small>완료 보상 · {30+chapter*4}골드 · 경험치 {35+chapter*4} · 회복약 1개</small></>}{m.island!==s.island&&<p>세계 지도에서 {seas[m.island]} 항해</p>}</div>:chapter>=2&&<div className="quest current"><b>{titles[chapter]??'자유 탐험'}</b><p>{game.beat?seas[game.beat.island]+' · '+game.beat.task:'모든 장을 마쳤어요.'}</p></div>}
        {chapter>=1&&chapter<=12&&quests.map((q,i)=>q.ch===chapter&&<div className="quest" key={i}>{i<index?'✓ ':i===index&&m?'▶ ':'◇ '}{q.title}</div>)}</>}

        {panel==='마을 안내'?ids.map(id=>{
          const Icon=icons[id];return <button key={id} className="service" onClick={()=>select(id)}><Icon aria-hidden="true"/>
            <b>{services[id]}</b><span>{SHOP_INFO[id].who}</span><strong>{Math.round(game.resident(id).distanceTo(game.pos))}m　안내 →</strong></button>
        }):tab===0&&<details open={chapter<2&&!m}><summary className="py-2 cursor-pointer font-bold">아르카디아 · 프롤로그와 1장</summary>{game.chapters().map((c,i)=><div key={c.title} className={'quest '+(i===chapter?'current':'')}>
          <div><b>{c.title}</b><small>{i<chapter?'완료':i===chapter?'진행 중':'예정'}　·　경험치 {c.xp}　골드 {c.gold}</small></div>
          {i===chapter&&<p className="my-2">{i?'북서쪽 유적에 잠든 가이아 혼이 깨어났어요. 마을에서 장비를 갖추고 석문에 새겨진 뿔 문양을 찾아보세요.':'폭풍이 걷히자 낯선 모래사장에서 눈을 떴어요. 부서진 배 너머로 마을의 불빛이 보여요.'}</p>}
          <div>{c.tasks.map((task,j)=>{const done=i<chapter||c.done[j];return <span key={task} className={done?'done':''}>{done?<Check aria-hidden="true" size={16}/>:<Diamond aria-hidden="true" size={12}/>}{task}</span>})}</div>
        </div>)}</details>}
        {panel==='모험 일지'&&tab===1&&<>
          <h3 className="font-bold">동료 이야기 · 완료 시 170골드와 지름길</h3>
          {branches.map((a,i)=>{const k=s.sideStep[i]||0,lock=chapter<Math.max(1,locks[i]);return <button key={i} className="service" disabled={lock||k===3} onClick={()=>{game.trackSide(i);close()}}><b>{a[0]}</b><span>{seas[i]} · {a[1]}<br/>{k===3?'완료':a[k+3]}</span><strong>{lock?Math.max(1,locks[i])+'장 개방':k+'/3'}</strong></button>})}
          {game.save.chart&&<button className="service" disabled={game.save.treasure} onClick={()=>{game.guide=null;game.tracking='treasure';close()}}><b>보물 지도</b><span>난파선 북동쪽, 분홍 별꽃 옆</span><strong>{game.save.treasure?'발굴 완료':'안내 →'}</strong></button>}
          <h3 className="mt-3 font-bold">푸른샘 마을 의뢰</h3>
          {ids.map(id=>{const q=game.request(id);return <button className="service" key={id} disabled={q.state===2} onClick={()=>{if(!q.state||q.done)select(id);else{game.guide=null;game.tracking=id;close()}}}><b>{names[id]} · {q.name}</b><span>{q.task}<br/>{q.gold}골드 · 경험치 30</span><strong>{!q.state?'주민 찾기 →':q.state===2?'완료':q.done?'보고 →':'안내 →'}</strong></button>})}
        </>}
      </div>
      {panel==='모험 일지'?<button className="mbtn primary" onClick={main}>{chapter>13?'자유 탐험하기':'다음 목표로 길 안내'}</button>:<p>주민에게 가까이 가면 공격 버튼이 대화로 바뀌어요.</p>}
    </div>
  </div>;
}
