import {Face,useLine} from './Speech';
import {memories} from '../game/titans';
import {useEffect,useRef,useState} from 'react';
import {Anchor,BookOpen,Compass,LockKeyhole,MapPin,Volume2} from 'lucide-react';
import type {Game} from '../game/game';
import {beats,consequences,lines,locks,outcomes,reward,seas,titles} from '../game/voyage';
import {WIND} from '../game/terrain';

type Props={game:Game;close:()=>void};
const coords=[[245,170],[402,197],[180,54],[74,147],[126,285],[328,60],[428,290],[260,279],[450,80]];
const landColors=['#75bd83','#ea8859','#b6efff','#86ce58','#53cbd4','#d1adee','#ff9954','#9cb976','#c3b0ff'];
const paths=['M-46 8L-33-15 -9-33 24-24 47 0 21 27 -12 32Z','M-53 9L-18-15 -8-38 10-37 22-12 51 13 8 24Z','M-47 10L-32-19 -16-10 4-36 25-6 35-17 46 22 0 28Z','M-38 6L-28-28 -1-21 13-35 32-16 41 17 10 27 -13 19Z','M-52 10L-34-23 13-31 35-15 6-15 -17 0 -5 18 24 23 -19 33Z','M-43-15L-18-9 0-38 17-7 46-19 26 9 0 29 -23 15Z'];
export function Atlas({game,close}:Props){
 const s=game.save,target=game.tracking||game.guide?0:game.beat?.island??s.island;
 const [world,show]=useState(s.chapter>=2),[selected,pick]=useState(target),[wind,choose]=useState(0),[error,tell]=useState('');
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
   const draw=()=>{if(canvas.current)game.drawMap(canvas.current)};draw();
   const key=(e:KeyboardEvent)=>{if(e.code==='Escape'||e.code==='KeyM'){e.preventDefault();close()}};
   const timer=setInterval(draw,1000);window.addEventListener('resize',draw);window.addEventListener('keydown',key);
   return ()=>{clearInterval(timer);window.removeEventListener('resize',draw);window.removeEventListener('keydown',key)};
 },[game,world,close]);
 const locked=s.chapter<locks[selected],barrier=game.travelBlock(),mission=game.guide||game.tracking?'아르카디아 길 안내':game.beat?.task;
 const finish=(reason:string)=>reason?tell(reason):close();
 const select=(i:number)=>{pick(i);tell('')};
 return <div className="atlas" role="dialog" aria-label="전체 지도" onPointerDown={e=>e.stopPropagation()}>
  <section><header><Compass size={26} color="#ffda89"/><button aria-pressed={world} onClick={()=>{show(true);tell('')}}>세계 지도</button><button aria-pressed={!world} onClick={()=>{show(false);tell('')}}>{seas[s.island]} 지도</button><button className="mbtn primary ml-auto" onClick={close}>닫기</button></header>
  <div className="charts">
   {world?<div className="ocean"><svg viewBox="0 0 520 350" width="100%" height="100%" aria-label="아홉 지역의 항로">
     <g stroke="#b7e1da" strokeOpacity=".13" fill="none">{[52,102,152,202].map(r=><circle key={r} cx="247" cy="167" r={r}/>)}<path d="M0 167H520M247 0V350M0 0L520 350M0 350L520 0"/></g>
     <g transform="translate(42 43)" fill="#f0d79a"><path d="M0-19L5-4 17 0 4 4 0 17 -4 4 -17 0 -4-4Z"/><text x="-5" y="-23" fontSize="12">북</text></g>
     {coords.slice(1).map(([x,y],i)=><path key={i} d={`M${coords[[0,0,0,0,0,1,3,5][i]].join(' ')}Q${x-35} ${185+(y-185)/3} ${x} ${y}`} stroke={s.chapter>=locks[i+1]?'#ffdf97':'#65888e'} strokeWidth="2" strokeDasharray="4 6" fill="none"/>)}
     {coords.map(([x,y],i)=>{const blocked=s.chapter<locks[i];return <g key={i} transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={seas[i]} onClick={()=>select(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')select(i)}}>
      <path d={paths[i%6]} fill="#0c2431" transform="translate(0 6)" stroke="#8bbeb4" strokeOpacity=".5" strokeWidth="3"/>
      <path d={paths[i%6]} fill={blocked?'#46606e':landColors[i]} stroke={selected===i?'#ffdf94':'#d9fff077'} strokeWidth={selected===i?4:1}/>
      <path d={paths[i%6]} fill="#0d374850" transform="scale(.72)"/>
      {blocked?<LockKeyhole x={-10} y={-12} size={20} color="#fff"/>:s.island===i?<Anchor x={-11} y={-14} size={23} color="#fff"/>:i===target?<MapPin x={-11} y={-13} size={22} color="#fff"/>:null}
      <text y="46" textAnchor="middle" fill={selected===i?'#ffdf94':'#fff'} fontSize={i>=6?14:16} fontWeight="800" stroke="#102d40" strokeWidth="5" paintOrder="stroke">{seas[i]}</text></g>})}
   </svg></div>:<canvas ref={canvas} className="map-canvas min-w-0 min-h-0 h-full w-full" aria-label="지역 지도" onClick={e=>{if(s.island)return;const n=game.stoneAt(e.currentTarget,e.clientX,e.clientY);if(n>=0)choose(n)}}/>}
   <aside className="chart-note"><div className="min-h-0 flex-1 overflow-y-auto touch-pan-y">
   {world?<><small><Anchor size={15}/> 현재 위치 · {seas[s.island]}</small><h2 className="font-game">{seas[selected]}</h2>
    <p>{['표류 해안과 푸른샘 마을, 모험이 시작된 곳이에요.','불길 속에 묻힌 갱도에서 조난 종이 울려요.','영원한 겨울 아래 백 년의 기록이 잠들어 있어요.','숲이 기억을 삼키고 나무뿌리가 마을을 감쌌어요.','바다 밑 세 등대가 귀향호의 항로를 밝혀요.','구름 위의 마지막 두 수호자가 기다려요.','바위 뒤로 숨고 상승기류를 타고 고룡 아르카온을 만나세요.','움직이는 폐허를 건너 산맥거인 모루가의 봉인을 풀어요.','세 개의 별을 잇고 월식룡 베스페라의 고리를 깨워요.'][selected]}</p>
    <p className="chart-goal">{locked?`${titles[locks[selected]-1]} 완료 후 열려요.`:selected===target&&mission?`목표 · ${mission}`:selected===s.island?'현재 머무는 섬이에요.':'항로가 열려 있어요.'}</p></>:<><h2 className="font-game">바람석 이동</h2><p>{s.island?'금빛 표시는 현재 목표예요. 아래 바람석으로 아르카디아에 돌아갈 수 있어요.':'현장에서 바람석을 활성화하면 무료로 이동해요.'}</p>
    {WIND.map((w,i)=><button key={i} aria-pressed={i===wind} onClick={()=>{choose(i);tell('')}}>{w.name} · {s.stones.includes(i)?'활성':'잠김'}</button>)}</>}
   </div><div role="status">{error||barrier}</div>
   {s.paths.includes(s.island)&&!world&&<button className="mbtn primary" disabled={!!barrier} onClick={()=>{if(game.shortcut())close()}}>지름길 이용</button>}
   {world?<button className="mbtn primary" disabled={locked||!!barrier} onClick={()=>finish(game.sail(selected))}>{locked?'항로 잠김':selected===s.island?'도착 지점으로 이동':`${seas[selected]} 항해`}</button>:<button className="mbtn primary" disabled={!!barrier||!s.stones.includes(wind)} onClick={()=>finish(game.travel(wind))}>{WIND[wind].name} 이동</button>}
   </aside>
  </div></section>
 </div>;
}

export function Story({game,index,close}:Props&{index:number}){
 const s=game.save,b=beats[index],pages=lines(s,b),[page,set]=useState(0),[pick,choose]=useState<1|2|null>(null),[failed,fail]=useState(false);
 const [who,text]=pages[page],last=page===pages.length-1,decision=b.prop==='choice'&&!s.ending&&last;
 const dialogue=text+(b.prop==='choice'&&last&&s.skins.length?' '+s.skins.map(i=>memories[i-7]).join(' '):'')+(index===30&&last&&s.answers[8]!=null?(s.answers[8]===1?' 소라가 먼저 보낸 흰 깃발을 기억하나? 그게 하늘길의 첫 신호였네.':' 자네가 맨 먼저 구한 이든이 귀향호의 항로를 그려 왔네.'):''),{line,skip}=useLine(dialogue);
 const complete=beats[index+1]?.ch!==b.ch&&!decision&&s.voyage>index;
 useEffect(()=>{const exit=(e:KeyboardEvent)=>{if(e.code==='Escape')close()};window.addEventListener('keydown',exit);return()=>window.removeEventListener('keydown',exit)},[close]);
 useEffect(()=>()=>window.speechSynthesis?.cancel(),[page]);
 const listen=()=>{const synth=window.speechSynthesis;if(!synth){fail(true);return} synth.cancel();const msg=new SpeechSynthesisUtterance(text);msg.lang='ko-KR';msg.rate=.93;msg.onerror=()=>fail(true);synth.speak(msg)};
 return <div className="tale" onPointerDown={e=>e.stopPropagation()}><article role="dialog" aria-label={titles[b.ch]}>
  <header><BookOpen size={18}/>{titles[b.ch]}<span className="ml-auto">{page+1} / {pages.length}</span></header>
  <div className="overflow-y-auto min-h-0 touch-pan-y" aria-live="polite" key={`${page}-${pick}`}>
   {!pick&&<Face name={who||'항해일지'} mood={text}/>}
   <h2 className="font-game">{pick?'마지막 선택':who||b.task}</h2>
   <p onClick={()=>{if(!skip()&&!last)set(page+1)}}>{pick?consequences[pick]:line}</p>
   {who.startsWith('항해 기록')&&!failed&&<button onClick={listen} className="inline-flex items-center gap-2 py-2 text-amber-200"><Volume2 size={16}/>기록 듣기</button>}
   {failed&&<small>이 기기에서는 음성을 재생할 수 없어요.</small>}
   {decision&&!pick&&<div className="fates">{([1,2] as const).map(n=><button key={n} onClick={()=>choose(n)}><b>{outcomes[n]}</b><small>{consequences[n]}</small></button>)}</div>}
   {pick&&<strong className="block pt-2 text-amber-200">{outcomes[pick]} · 확정하면 바꿀 수 없어요.</strong>}
   {last&&b.prop==='choice'&&s.ending!==0&&<p>당신의 선택 · {outcomes[s.ending]}</p>}
   {complete&&last&&<small className="block pt-3 text-amber-200">완료 · 경험치 {reward(b.ch).xp} · {reward(b.ch).gold}골드{b.prop==='pair'?'　✦　에테르: 잊혀진 대지':''}</small>}
  </div>
  <footer>{pick?<><button onClick={()=>choose(null)}>다시 고르기</button><button className="next" onClick={()=>{game.chooseEnding(pick);close()}}>선택 확정</button></>:<>{page>0&&<button onClick={()=>set(page-1)}>이전</button>}{decision?<button key="later" onClick={close}>나중에 결정하기</button>:<button className="next" autoFocus onClick={()=>{if(!skip())last?close():set(page+1)}}>{last?(b.prop==='pair'?'자유 탐험하기':'닫기'):'다음'}</button>}</>}</footer>
 </article></div>;
}

export function Logbook({game,close}:Props){
 const s=game.save,b=game.beat;
 return <section className="logbook">
  {b?<div className="quest current"><b>{titles[b.ch]}</b><p>{seas[b.island]} · {b.task}</p><small>{b.island===s.island?(b.boss?'수호자의 자세를 보고 회피와 기술을 사용하세요.':'목표에 가까이 가서 공격 버튼 또는 J를 눌러요.'):`지도 → 세계 지도 → ${seas[b.island]} 항해`}</small></div>:<div className="quest current"><b>에필로그 완료 · {outcomes[s.ending]}</b><p>모든 섬을 자유롭게 오갈 수 있어요.</p></div>}
  <h3 className="mt-3 font-bold">항해 기록 · 다시 읽기</h3>
  {!s.voyage&&<p>수첩을 찾으면 첫 기록이 남아요.</p>}
  {titles.map((title,ch)=>({title,ch})).reverse().filter(({ch})=>ch>=2&&beats.some((a,i)=>a.ch===ch&&i<s.voyage)).map(({title,ch})=><details key={ch} open={ch===Math.min(13,s.chapter)}>
   <summary>{title}</summary>{beats.map((a,i)=>a.ch===ch&&i<s.voyage?<button key={i} onClick={()=>{close();game.onStory(i)}}><BookOpen size={16}/>{a.task}</button>:null)}
  </details>)}
 </section>;
}
