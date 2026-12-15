import {useEffect,useState} from 'react';
import Passage from './Passage';
import RelicPuzzle from './RelicPuzzle';
import type {Page} from '../game/chronicle';
export function Face({name,mood}:{name:string;mood:string}){
 const seed=Array.from(name).reduce((n,c)=>n+c.charCodeAt(0),0),girl=/유나|리아|이솔|세린|소라|린/.test(name),elder=/레온|이장|브롬/.test(name);
 const hair=elder?'#a9bcc6':girl?['#873e45','#24344a','#a65335'][seed%3]:['#754336','#34364d','#995632'][seed%3],coat=['#bd5143','#345e91','#5a8e75','#914c7c'][seed%4],sad=/잊|잃|무서|죽|미안|눈물/.test(mood),angry=/!|격퇴|막기/.test(mood);
 return <svg viewBox="0 0 80 86" className="face" shapeRendering="crispEdges" aria-hidden="true">
 <path d="M8 86V72H14V66H23V55H16V49H10V22H15V13H20V8H30V4H56V10H65V18H70V26H73V44H67V54H61V65H68V72H74V86" fill="#0a192a"/>
 <path d={`M14 46V21H19V15H25V10H35V7H53V13H62V20H67V28H70V38H63V${girl?74:51}H19V46Z`} fill={hair}/>
 <path d="M26 32H31V26H45V30H54V25H59V35H63V49H59V55H54V60H46V67H33V57H26V50H21V47H17V38H24V45H26" fill="#ffcca2"/>
 <path d="M24 25H31V20H41V16H53V20H45V24H37V27H24Z" fill="#ffe4ac" opacity=".44"/>
 {girl&&<path d="M12 31H22V69H15V74H10V55H12ZM58 12H64V9H70V16H66V22H60Z" fill={hair}/>}
 {[34,53].map((x,i)=><g key={i} transform={`translate(${x} 42)`}><path d="M-4-6H4" stroke="#362430" strokeWidth={2.6} transform={`rotate(${(i?-1:1)*(angry?22:sad?-24:0)})`}/><rect x="-2" y="-1" width="6" height={sad?3:8} fill="#231f30"/><rect x="1" y="-1" width="2" height="3" fill="white"/><rect x="-5" y="7" width="7" height="2" fill="#ed937d"/></g>)}
 {elder&&<path fill={hair} d="M24 46H29V53H34V49H54V53H60V59H56V65H48V69H35V62H29Z"/>}
 <path d={angry?'M40 53H49V57H40Z':sad?'M40 56V54H48V56':'M40 53V55H48V53'} stroke="#8f4743" strokeWidth="2" fill="none"/>
 <path fill={coat} d="M12 86V74H20V68H30L41 75L54 66H64V74H70V86"/><path fill="#efb957" d="M23 63H30V67H48V63H59V69H51V73H32V70H23Z"/>
 </svg>
}
export function useLine(text:string){const [n,set]=useState(0);useEffect(()=>{set(0);if(matchMedia('(prefers-reduced-motion:reduce)').matches){set(text.length);return}const start=performance.now(),timer=setInterval(()=>{const k=Math.ceil((performance.now()-start)/27);set(old=>Math.max(old,k));if(k>=text.length)clearInterval(timer)},30);return()=>clearInterval(timer)},[text]);return {line:text.slice(0,n),skip:()=>{if(n>=text.length)return false;set(text.length);return true},done:n>=text.length}}
export function Speech({data,close}:{data:Page;close:()=>void}){
 const [solved,solve]=useState(false);
 const [error,set]=useState(''),{line,skip,done}=useLine(data.body);
 if(data.passage)return <Passage key={data.passage.depth} title={data.title} {...data.passage} close={close}/>;
 if(data.puzzle!==undefined&&!solved)return <RelicPuzzle seed={data.puzzle} title={data.title} close={close} solve={()=>solve(true)}/>;
 const next=()=>{if(!skip()&&!data.options)close()};
 return <div className="tale" onPointerDown={e=>e.stopPropagation()}><article role="dialog" aria-label={data.title}><header>{data.title}</header><div className="overflow-y-auto min-h-0 touch-pan-y" onClick={next}><Face name={data.who} mood={data.body}/><h2>{data.who}</h2><p className="whitespace-pre-line">{line}</p>{error&&<small role="alert">{error}</small>}</div><footer>{data.options&&done?<>{data.options.map((o,i)=><button key={i} onClick={()=>{const err=data.submit?.(i);if(err)set(err);else close()}}>{o}</button>)}<button onClick={close}>나중에</button></>:<button autoFocus className="next" onClick={next}>{done?'계속':'전체 보기'}</button>}</footer></article></div>
}
