import {useMemo,useState} from 'react';
import {ArrowUp,Footprints,DoorOpen,LockKeyhole,Flame,KeyRound,Flag,Undo2} from 'lucide-react';
import {rng} from '../game/terrain';

// Carve a connected passage, then introduce loops so choosing a route matters.
function cave(seed:number,depth:number){
 const random=rng(1759+seed*103+depth*37),n=depth===0?7:9,last=n*n-1;
 const floor=new Set([0]),stack=[0];
 const around=(i:number,step=1)=>[i-step*n,i+step*n,...(i%n>=step?[i-step]:[]),...(i%n+step<n?[i+step]:[])].filter(v=>v>=0&&v<=last);
 while(stack.length){const p=stack.at(-1)!,options=around(p,2).filter(q=>!floor.has(q));
   if(!options.length){stack.pop();continue}
   const q=options[Math.floor(random()*options.length)];floor.add((p+q)/2);floor.add(q);stack.push(q);
 }
 for(let i=1;i<last;i++)if(!floor.has(i)&&around(i).filter(v=>floor.has(v)).length>=2&&random()<.26)floor.add(i);
 const paths=(i:number)=>around(i).filter(j=>floor.has(j));
 const points=Array.from(floor).filter(i=>i!==0&&i!==last&&paths(i).length===1);
 const keys=new Set<number>();
 while(keys.size<2+depth){const list=points.length?points:Array.from(floor).filter(i=>i!==0&&i!==last&&!keys.has(i));keys.add(list.splice(Math.floor(random()*list.length),1)[0])}
 const vents=new Set(Array.from(floor).filter(p=>p!==0&&p!==last&&!keys.has(p)&&random()<.19));
 return {keys,vents,n,last,paths,floor};
}
const locations=['해안 암굴','폐광 환기실','눈 아래 피난로','뿌리 회랑','침수된 수로','하늘 회랑'];
export default function Passage({seed,title,depth,advance,close}:{seed:number;title:string;depth:number;advance:()=>void;close:()=>void}){
 const {keys,vents,n,last,paths,floor}=useMemo(()=>cave(seed,depth),[seed,depth]);
 const [history,move]=useState([0]),[hint,guide]=useState(false);
 const here=history.at(-1)!,seen=new Set(history),missing=Array.from(keys).filter(i=>!seen.has(i)),done=!missing.length&&here===last;
 const hot=(i:number)=>vents.has(i)&&(history.length+i)%2===0;
 const choices=paths(here),queue=[here],previous=new Map<number,number>([[here,here]]);
 let next=here;
 for(const p of queue){if(missing.length?missing.includes(p):p===last){next=p;break}
   for(const q of paths(p))if(!previous.has(q)){queue.push(q);previous.set(q,p)}
 }
 while(previous.get(next)!==here)next=previous.get(next)!;
 const wait=hot(next);
 return <div className="atlas puzzle" role="dialog" aria-label={title} onPointerDown={e=>e.stopPropagation()}>
 <div className="puzzle-box"><div className="puzzle-grid passage" style={{gridTemplateColumns:`repeat(${n},1fr)`}}>
 {Array.from({length:n*n},(_,i)=>{
   if(!floor.has(i))return <div className="wall" key={i}/>;
   const Icon=i===here?Footprints:missing.includes(i)?KeyRound:i===last?missing.length?LockKeyhole:DoorOpen:vents.has(i)?Flame:choices.includes(i)?ArrowUp:seen.has(i)?Flag:null;
   const label=i===here?'내 위치':missing.includes(i)?'열쇠':i===last?'출구':hot(i)?'불길':'통로';
   return <button key={i} aria-label={`${Math.floor(i/n)+1}행 ${i%n+1}열 ${label}`} disabled={done||!choices.includes(i)||hot(i)} className={i===here?'here':hot(i)?'lit':missing.includes(i)||i===last?'gold':seen.has(i)?'visited':''} data-hint={hint&&next===i&&!wait} onClick={()=>move([...history,i])}>
   {Icon&&<Icon aria-hidden size="68%" style={Icon===ArrowUp?{transform:`rotate(${i===here-1?-90:i===here+1?90:i>here?180:0}deg)`}:undefined}/>}</button>
 })}</div>
 <div className="puzzle-notes"><small>{title} · {depth+1}/{seed>=50?3:2}</small><h2 className="font-game">{locations[seed>=50?(seed-50)/2:[0,0,1,2,2,3,3,4,4,0,5,5][Math.floor(seed/4)]]}</h2>
 <b aria-live="polite">열쇠 {keys.size-missing.length}/{keys.size} · {done?'출구 도착':missing.length?'통로 탐색 중':'오른쪽 아래 출구로'}</b>
 {!done&&<><p>발자국 옆 칸을 눌러 열쇠를 모두 모으세요. 붉은 불길은 한 턴마다 켜지고 꺼져요.</p>
 <div className="flex gap-3"><button disabled={history.length===1} onClick={()=>move(history.slice(0,-1))}><Undo2 aria-hidden size={16}/>한 수 전</button><button onClick={()=>move([...history,here])}>한 턴 쉬기</button><button onClick={()=>guide(!hint)}>{hint?'안내 끄기':'길 안내'}</button></div>
 {hint&&<small>{wait?'한 턴 쉬고 불길이 꺼지면 건너세요.':'초록 테두리를 따라가세요.'}</small>}</>}
 <button className="mbtn primary" onClick={done?advance:close}>{done?'통로 열기':'나중에 탐색'}</button></div></div></div>
}
