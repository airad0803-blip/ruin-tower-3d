import * as T from 'three';
import {box,makeCampfire,makeChest,makeCrystal,makePedestal} from './models';
import {ARENA,BOUNDS,groundH,inTown,TOWER,WIND} from './terrain';
import {makeBox,Physics,type Box} from './physics';
import type {SaveData,Structure} from './save';
import {tools} from './growth';
import {POTION} from './gear';

export const plans=[['모닥불',4,2],['바닥',3,0],['벽',3,0],['지붕',4,0],['철거',0,0]] as const;
export const recipes=[{name:'회복약',wood:0,stone:0,herbs:2,hide:0,effect:'체력 40 회복'},...tools.map((t,i)=>({...t,herbs:0,hide:i+1}))];
export function need(s:SaveData,i:number){
  const r=recipes[i];
  if(!i&&s.potions>=POTION.max)return '물약이 가득 찼어요';
  if(i&&s.tools.includes(i-1))return '사용 중';
  const missing=[r.wood-s.wood,r.stone-s.stone,r.herbs-s.herbs,r.hide-s.hides[0]].map((n,k)=>n>0?['목재','돌','약초','가죽'][k]+' '+n:'').filter(Boolean);
  return missing.length?missing.join(' · ')+' 부족':'';
}
function model(type:number){
  const group=new T.Group();
  if(type===0)group.add(makeCampfire().g);
  if(type===1)for(let j=-2;j<=2;j++)group.add(box(2.98,.34,.58,j%2?'#92603d':'#ab754d',0,.03,j*.6));
  if(type===2){
    for(let j=0;j<6;j++)group.add(box(2.96,.43,.19,j%2?'#855134':'#ac7547',0,.2+j*.43,1.35));
    for(const d of [-1,1])group.add(box(.22,2.7,.27,'#603828',d*1.34,1.25,1.35));
  }
  if(type===3)for(const d of [-1,1]){
    const roof=box(1.98,.18,3.34,'#98452d',d*.84,3.05,0);roof.rotation.z=-d*.48;group.add(roof);
    group.add(box(.16,2.9,.16,'#693f27',d*1.33,1.32,-1.33),box(.16,2.9,.16,'#693f27',d*1.33,1.32,1.33));
  }
  if(type===4)group.add(box(3,.12,3,'#fff',0,.35,0));
  return group;
}
export class Arcadia {
  spots:{name:string;at:T.Vector3;root:T.Group}[]=[];
  private objects=new Map<Structure,{root:T.Group;solid?:Box}>();
  mode=-1;turn=0;reason='';private ghost?:T.Group;
  private tint=new T.MeshBasicMaterial({transparent:true,opacity:.55,depthWrite:false});
  private templates=plans.map((_,i)=>model(i));
  constructor(private scene:T.Scene,private physics:Physics,private s:SaveData){
    const add=(name:string,x:number,z:number,root:T.Group)=>{
      root.position.set(x,groundH(x,z),z);scene.add(root);this.spots.push({name,at:root.position,root});
    };
    const wreck=new T.Group();
    for(let i=0;i<5;i++)wreck.add(box(3.7-i*.38,.22,1.6-i*.09,'#8b5839',0,.95-i*.22,0));
    wreck.add(box(.15,3,.16,'#6b3c20',0,1.95,0),box(1.4,.83,.07,'#f1b858',.66,2.96,0),box(.75,.7,.8,'#af784d',1.8,.3,1));wreck.rotation.z=.21;
    add('난파선',0,45,wreck);
    const altar=new T.Group();altar.add(makePedestal());const core=makeCrystal(.55);core.position.y=2;altar.add(core);
    for(const d of [-1,1])altar.add(box(.75,3.8,.75,'#698781',d*2,1.9,0),box(.88,.24,.88,'#e0bc6b',d*2,3.5,0));
    altar.add(box(5.5,.62,1,'#465e62',0,4,0));add('고대 석문',-32,-66,altar);
    add('숨겨진 보물',23,28,makeChest().g);
    const trace=new T.Group();trace.add(box(.92,.16,.62,'#fac05d',0,.3,0),box(.15,2,.15,'#66382d',0,1,0),box(.9,.6,.08,'#883043',.4,1.65,0));add('카일의 수첩',-38,-59,trace);
    for(const [x,z] of [[3,44],[-3,42],[6,34],[-5,29],[8,23],[-13,21],[12,9],[5,-18],[-8,-23],[17,-22],[-19,-63],[-23,-65],[34,21],[25,29],[-41,30],[-36,-47],[38,-66],[23,-74]]){
      const herb=new T.Group();for(let i=-1;i<=1;i++){
        const leaf=box(.17,.76,.17,'#24865c',i*.23,.33,0);leaf.rotation.z=-i*.6;herb.add(leaf,box(.26,.26,.26,'#ff8fbb',i*.4,.74-Math.abs(i)*.16,0));
      }add('별꽃 약초',x,z,herb);
    }
    for(const a of s.structures){
      if(inTown(a.x,a.z)&&physics.inside(a.x,a.y+1,a.z,1.4)){
        this.blocked.push(a);continue;
      }
      this.spawn(a);
    }
    this.sync();
  }
  blocked:Structure[]=[];
  reclaim(){
    const s=this.s;
    for(const a of this.blocked){s.wood+=plans[a.type][1];s.stone+=plans[a.type][2]}
    s.structures=s.structures.filter(a=>!this.blocked.includes(a));this.blocked=[];
  }
  sync(){const s=this.s,now=Date.now();this.spots.forEach(({root},i)=>{root.visible=i<2||(i===2?s.chart&&!s.treasure:i===3?s.chapter>=2&&!s.clue:!(s.pickedHerbs[i]>now));});}
  nearby(p:T.Vector3){this.sync();return this.spots.findIndex(({at,root},i)=>root.visible&&!(i===0&&this.s.wreck||i===1&&this.s.relic)&&p.distanceTo(at)<3.3);}
  private spawn(a:Structure){
    const root=this.templates[a.type].clone();root.position.set(a.x,a.y,a.z);root.rotation.y=a.turn*Math.PI/2;this.scene.add(root);
    const wall=a.type===2,angle=root.rotation.y;
    const solid=a.type===0?undefined:makeBox(a.x+(wall?Math.sin(angle)*1.35:0),a.z+(wall?Math.cos(angle)*1.35:0),1.5,wall?.12:1.5,angle,a.y+(a.type===3?2.6:-.2),a.y+[0,.2,2.6,3.5][a.type]);
    if(solid)this.physics.boxes.add(solid);this.objects.set(a,{root,solid});
  }
  select(i:number){
    if(this.ghost)this.scene.remove(this.ghost);this.mode=i;this.turn=0;this.reason='';
    if(i<0)return;
    this.ghost=this.templates[i].clone();this.ghost.traverse(m=>{if(m instanceof T.Mesh)m.material=this.tint});this.scene.add(this.ghost);
  }
  aim(p:T.Vector3,yaw:number){
    const type=this.mode,turn=this.turn,x=Math.round((p.x-3.6*Math.sin(yaw))/3)*3,z=Math.round((p.z-3.6*Math.cos(yaw))/3)*3,y=groundH(x,z);
    const here=this.s.structures.filter(a=>a.x===x&&a.z===z&&!this.blocked.includes(a)),last=here.at(-1);
    const [,wood,stone]=plans[type];
    const blocked=inTown(x,z)||Math.hypot(x,z-40)<3||Math.hypot(x,z-49)<2||Math.hypot(x-ARENA.x,z-ARENA.z)<20||Math.hypot(x-TOWER.x,z-TOWER.z)<10||WIND.some(w=>Math.hypot(x-w.x,z-w.z)<5)||this.spots.some(({at})=>Math.hypot(x-at.x,z-at.z)<3)||Math.abs(x)>BOUNDS.x1-2||z<BOUNDS.z0+2||z>52||Math.abs(z+12)<11;
    const uneven=[-1,1].some(a=>[-1,1].some(b=>Math.abs(groundH(x+a*1.45,z+b*1.45)-y)>.45));
    this.reason=type===4?(last?'':'철거할 건물이 없어요'):blocked?'마을·유적·해안 출발점과 길목은 비워 두세요':
      Math.abs(p.y-y)>2||uneven?'평평한 땅에 지어 주세요':Math.abs(p.x-x)<1.92&&Math.abs(p.z-z)<1.92?'한 걸음 물러나세요':
      this.s.structures.length>=100?'건축 한도 100개에 도달했어요':here.some(a=>a.type===0||type===0||a.type===type&&(type!==2||a.turn===turn))?'이미 사용 중인 자리예요':
      !here.length&&(this.physics.inside(x,y+1,z,1.45)||[...this.physics.circles].some(c=>c.on&&Math.hypot(x-c.x,z-c.z)<c.r+1.7))?'장애물이 있어요':
      this.s.wood<wood||this.s.stone<stone?`목재 ${wood} · 돌 ${stone} 필요`:'';
    this.ghost!.position.set(x,y,z);this.ghost!.rotation.y=turn*Math.PI/2;this.tint.color.set(this.reason?'#eb6259':type===4?'#ffa251':'#66ffd4');
    return {a:{type,turn,x,y,z},last};
  }
  place(p:T.Vector3,yaw:number){
    const {a,last}=this.aim(p,yaw);if(this.reason)return this.reason;
    const s=this.s;
    if(this.mode===4&&last){const obj=this.objects.get(last)!;this.scene.remove(obj.root);if(obj.solid)this.physics.boxes.delete(obj.solid);this.objects.delete(last);s.structures.splice(s.structures.indexOf(last),1);s.wood+=plans[last.type][1];s.stone+=plans[last.type][2];}
    else {s.wood-=plans[a.type][1];s.stone-=plans[a.type][2];s.structures.push(a);this.spawn(a);if(!a.type)s.camped=true;}
    this.select(-1);return '';
  }
}
