import {useMemo,useState} from 'react';
import {rng} from '../game/terrain';
const icons=['☀','☾','✦','✿','♢','⚓','♜','♬','☁','❖','♛','⌘','◈','♟','▲','◐'];
const turn=(mask:number)=>(mask<<1&15)|(mask>>3);
function toggle(board:number[],n:number,i:number){return board.map((v,j)=>Math.abs(i%n-j%n)+Math.abs(Math.floor(i/n)-Math.floor(j/n))<=1?1-v:v)}
function generate(seed:number){
 const kind=Math.floor(seed/2)%4,n=kind===1?4:seed>31?5:4,random=rng(42+seed),total=n*n,order=Array.from({length:total},(_,i)=>i);
 const shuffle=(a:number[])=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 let cells=order.map(()=>0),answer:number[]=[];
 if(kind===0){for(const i of shuffle(order).slice(0,seed<10?4:seed<21?6:8)){cells=toggle(cells,n,i);answer.push(i)}}
 if(kind===1)cells=shuffle(order.map(i=>i%8));
 if(kind===2){for(let j=0;j<total;j++){
  const row=Math.floor(j/n),col=j%n,first=col===(row%2?n-1:0),last=col===(row%2?0:n-1);
  let tile=first?(row%2?9:3):last?(row%2?6:12):10;
  if(j===0||row===n-1&&last)tile=10;answer.push(tile);
  for(let k=0;k<(seed+j*5+Math.floor(random()*3))%4;k++)tile=turn(tile);cells[j]=tile;
 }}
 if(kind===3){cells=shuffle(order.slice());answer=cells.slice(0,seed>=32?9:6)}
 return {kind,n,cells,answer};
}
export default function RelicPuzzle({seed,title,solve,close}:{seed:number;title:string;solve:()=>void;close:()=>void}){
 const start=useMemo(()=>generate(seed),[seed]),{n,kind,answer}=start;
 const [moves,set]=useState<number[]>([]),[hint,give]=useState(false);
 let cells=start.cells,chosen=-1,mistake=-1;const paired=new Set<number>();
 if(kind===0)for(const i of moves)cells=toggle(cells,n,i);
 if(kind===1)for(const i of moves){if(mistake!==-1){mistake=-1;chosen=-1}if(chosen<0)chosen=i;else if(cells[i]===cells[chosen]){paired.add(chosen);paired.add(i);chosen=-1}else mistake=i}
 if(kind===2){cells=cells.slice();for(const i of moves)cells[i]=turn(cells[i])}
 const next=kind===0?answer.find(i=>!moves.includes(i)):kind===3?answer[moves.length]:kind===2?cells.findIndex((a,i)=>a!==answer[i]):undefined;
 const done=kind===0?cells.every(v=>!v):kind===1?paired.size===16:kind===2?next===-1:moves.length===answer.length;
 const press=(i:number)=>{if(done||paired.has(i)||kind===1&&chosen===i&&mistake===-1)return;
 if(kind===3&&i!==next){set([]);return}set([...moves,i]);give(false)};
 const solution=kind===0?Array.from(new Set([...start.answer,...moves])).filter(i=>(start.answer.includes(i)?1:0)+moves.filter(j=>j===i).length&1):[];
 return <div className="atlas puzzle" role="dialog" aria-label={title} onPointerDown={e=>e.stopPropagation()}><div className="puzzle-box">
 <div className="puzzle-grid" style={{gridTemplateColumns:`repeat(${n},1fr)`}}>{cells.map((v,i)=>{
 const lit=kind===0?v:kind===1?paired.has(i):kind===2?v===answer[i]:moves.includes(i);
 return <button key={i} aria-label={`${Math.floor(i/n)+1}행 ${i%n+1}열`} aria-pressed={!!lit} data-hint={hint&&(kind===0?solution.includes(i):i===next)} onClick={()=>press(i)}>{kind===0?v?'✦':'·':kind===1?i===chosen||i===mistake||paired.has(i)||hint?icons[v]:'?':kind===2?<svg viewBox="0 0 40 40" aria-hidden="true">{[1,2,4,8].map((bit,j)=>v&bit?<path key={bit} d="M20 21V0" stroke="currentColor" strokeWidth="6" transform={`rotate(${90*j} 20 20)`}/>:null)}<circle cx="20" cy="20" r="5" fill="currentColor"/></svg>:v+1}</button>})}</div>
 <div className="puzzle-notes"><small>{title}</small><h2 className="font-game">{['별빛 봉인','기억의 조각','끊어진 물길','신호 복원'][kind]}</h2><p>{done?'단서가 이어졌어요. 다음 단계로 넘어가세요.':[
 '한 칸을 누르면 그 칸과 상하좌우의 빛이 바뀌어요. 모든 별빛을 꺼 주세요.',
 '두 칸을 열어 같은 문양을 찾아요. 여덟 쌍을 모두 맞추세요.',
 '왼쪽 위에서 시작해 한 줄씩 지그재그로 이어요. 누르면 오른쪽으로 돌아가고 알맞은 칸은 금빛으로 보여요.',
 '아래 순서대로 숫자를 짚어 신호를 보내세요. 틀리면 처음부터 다시 시작해요.'
 ][kind]}</p>{kind===3&&<div>{answer.map((i,j)=><b key={i} style={{color:j<moves.length?'#82dbad':'#ffda87'}}>{cells[i]+1} </b>)}</div>}
 {!done&&<div className="flex gap-4"><button onClick={()=>{set([]);give(false)}}>처음부터</button><button onClick={()=>give(!hint)}>{hint?'힌트 닫기':'힌트'}</button></div>}
 {hint&&kind===0&&<small>테두리가 빛나는 칸을 한 번씩 눌러요.</small>}
 <button className="mbtn primary" onClick={done?solve:close}>{done?'단서 확인':'나중에 풀기'}</button></div></div></div>
}
