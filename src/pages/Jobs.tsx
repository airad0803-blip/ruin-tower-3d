import type {Look} from '../game/avatar';
import Showcase from './Showcase';
import {useState} from 'react';
import {jobFor,jobs,type WType} from '../game/jobs';
import {WEAPONS} from '../game/weapons';
import {WeaponIcon} from './ui';
import {Swords,WandSparkles,Shield,BowArrow,Footprints,Origami,Flag,Flame,Music,Orbit,ShieldCheck,Feather,Wind,Mountain} from 'lucide-react';

const marks=[Swords,WandSparkles,Shield,BowArrow,Footprints,Origami,Flag,Flame,Music,Orbit,ShieldCheck,Feather,Wind,Mountain];

export default function Jobs({previous,choose,look}:{look?:Look|null;previous?:WType;choose:(t:WType)=>void}){
  const [weapon,select]=useState<WType>(previous??'sword');
  const index=jobFor(weapon), job=jobs[index], def=WEAPONS[weapon];
  const Mark=marks[index];
  return <div className="absolute inset-0 grid place-items-center bg-[#142f38]/65 p-3" onPointerDown={e=>e.stopPropagation()}>
    <div className="menu job-picker" role="dialog" aria-label="직업 선택">
      <header className="flex flex-wrap items-center gap-x-4"><h2 className="font-game text-2xl">직업 선택</h2>
        <p className="text-sm">{previous?'보유 장비와 진행 기록은 유지돼요. ':'시작 무기를 하나 골라요. '}다른 직업의 무기는 공격력이 50%로 줄어요.</p>
      </header>
      <div className="job-options overflow-y-auto">
        {jobs.map(([name,a,b],i)=>{const Icon=marks[i];return <button key={name} aria-label={name} aria-pressed={i===index} onClick={()=>select(a)}>
          <Icon size={22} strokeWidth={1.8} aria-hidden/>
          <span><b>{name} {previous&&jobFor(previous)===i?'· 추천':''}</b><small>{WEAPONS[a].name} · {WEAPONS[b].name}</small></span>
        </button>})}
      </div>
      <div className="flex min-h-0 flex-col gap-2">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="job-banner">
            <Mark className="job-emblem" size={102} aria-hidden/>
            <h3 className="font-game text-2xl" style={{color:job[6]}}>{job[0]}</h3>
            <b>직업 기술 R · {job[3]}　{job[5]}초</b>
            <p>{job[4]}</p>
          </div>
          <h4 className="my-2 font-bold">전용 무기</h4>
          <div className="grid grid-cols-2 gap-2">
            {[job[1],job[2]].map(t=><button key={t} aria-pressed={weapon===t} className="job-item" onClick={()=>select(t)}>
              <WeaponIcon type={t} rarity={0} color="#d9dee3" big/>{WEAPONS[t].name}
            </button>)}
          </div>
          <Showcase type={weapon} look={look}/><p className="my-2 text-xs">{def.desc}</p>
          <b className="text-[#69459a]">무기 기술 Q · {def.skillName}　{def.skillCd}초</b>
          <p className="mt-1 text-sm">{def.skillDesc}</p>
        </div>
        <button className="mbtn primary" onClick={()=>choose(weapon)}>{previous?`${job[0]} 선택하기`:`${job[0]} · ${def.name} 선택하고 시작하기`}</button>
      </div>
    </div>
  </div>;
}
