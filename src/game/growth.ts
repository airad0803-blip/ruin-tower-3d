import type { SaveData } from './save';

export const tools = [
  {name:'벌목 도끼', effect:'목재 획득 2배', level:2, wood:8, stone:4, gold:10},
  {name:'채광 곡괭이', effect:'돌 획득 2배', level:3, wood:10, stone:8, gold:20},
  {name:'등반 장갑', effect:'등반 기력 소모 절반', level:4, wood:12, stone:12, gold:30},
];
export const orders = [ {level:2, shards:3, gold:25}, {level:5, shards:9, gold:80}, {level:9, shards:25, gold:240} ];
export const salvage = [1,2,5,12];
export const xpGoal = (level:number) => 40 + 20*level;
export const stats = ['체력','공격','속도','무게','기력'];
export const maxHealth = (n:number) => 100+n*5;
export const attackMul = (n:number) => 1+n*.03;
export const speedMul = (n:number) => 1+n*.015;
export const capacity = (n:number) => 60+n*5;
export const maxEnergy=(n:number)=>100+n*3;
export const statText = [
  (n:number)=>`최대 ${maxHealth(n)}`, (n:number)=>`피해 +${n*3}%`,
  (n:number)=>`이동 +${n*1.5}%`, (n:number)=>`한도 ${capacity(n)}`,
  (n:number)=>`최대 ${maxEnergy(n)}`,
];
export function burden(s: SaveData) {
  const weight = (s.herbs*2+s.wood*5+s.stone*10+s.shards*2+s.potions*5+s.hides.reduce((a,b)=>a+b,0)*3+s.weapons.length*30+s.tools.length*10)/10;
  const limit = capacity(s.stats[3]);
  const loss = Math.min(.4,weight/limit*.4);
  return {weight,limit,loss, speed:speedMul(s.stats[2])*(1-loss)};
}
