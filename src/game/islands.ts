import * as T from 'three';
import {task} from './chronicle';
import {beats,center,type Beat} from './voyage';
import {groundH,rng} from './terrain';
import {anatomy,flex,titans} from './titans';
import {box,makeGuardian,makeCrystal,makePedestal,mat,type GuardianRig} from './models';
import {defaultLook,makePlayer,type Look} from './avatar';
import {makeBox,type Physics} from './physics';
import type {SaveData} from './save';
import type {BossSpec} from './guardian';

// Rock, land, light, horizon and sea for each crossing.
export const inks=[
 ['#406959','#87b363','#ffe79d','#cfeaf7','#215462'],
 ['#412831','#894739','#ff9a30','#ef9776','#f45022'],
 ['#407497','#daeef1','#82edff','#c3dcff','#256093'],
 ['#235145','#74ae56','#dcff83','#a2d7ac','#258584'],
 ['#142e51','#276279','#6dffeb','#195473','#092342'],
 ['#796994','#d9cade','#ffdf85','#dbc2fc','#998ec8'],
 ['#472634','#b25c43','#ffbf55','#ffd19a','#882818'],
 ['#344037','#97ac59','#ffed9e','#b3dccb','#305a73'],
 ['#312453','#796298','#8defff','#5d508c','#20193e'],
];
export const seaBosses:BossSpec[]=beats.filter(b=>b.boss).map(b=>{
 const n=b.boss!,c=n===6?['#20213d','#6d395e','#ff97bf']:inks[n];return {name:b.task.replace(' 처치',''),arena:{x:b.x,z:b.z,r:15},hp:640+n*135,dmg:1.15+n*.11,speed:1+n*.055,scale:n===6?.9:1.16,colors:[c[0],c[1],c[2]],glow:c[2],wave:c[2],combo:[0,1,1,2,1,2,3][n],lv:4+n*2,sea:n};
});
function cone(root:T.Object3D,x:number,y:number,z:number,r:number,h:number,color:string,top=0){
 const mesh=new T.Mesh(new T.CylinderGeometry(top,r,h,7),mat(color));mesh.position.set(x,y+h/2,z);root.add(mesh);return mesh;
}
export function dressBoss(r:GuardianRig,n:number){
 const [,land,light]=inks[n];
 for(const d of [-1,1]){
   if(n===1){cone(r.body,d*1.1,1.8,-.6,.75,1.65,'#382332',.45).rotation.z=-d*.3;cone(r.body,d*1.33,3.24,-.6,.36,.9,light);}
   if(n===2)for(let k=0;k<4;k++)cone(r.head,d*k*.2,.5,-.05,.18,.7+k*.22,light).rotation.z=-d*k*.15;
   if(n===3){for(let j=0;j<3;j++)cone(r.body,d*(.5+j*.51),2+j*.55,-.2,.26,1.5,'#775038',.15).rotation.z=-d*.76;cone(r.body,d*1.95,3.6,-.2,1.35,1.6,land,.54);}
   if(n===4){for(let j=0;j<5;j++)cone(r.head,d*(.48+.09*j),0,-j*.25,.19,1.4-j*.1,light).rotation.z=-d*(.8+j*.16);
    if(d===1){r.head.add(box(.88,.46,.85,land,0,.07,.72));for(let k=0;k<9;k++){
      const fin=cone(r.body,Math.sin(k*.55)*1.1,-1+.23*k,-1-k*.54,.78-k*.065,1.2,land,.67-k*.065);fin.rotation.x=-1.2;
      cone(r.body,fin.position.x,fin.position.y+.45,fin.position.z,.22,.71,light).rotation.x=-.65;
    }}
   }
   if(n===5)for(let j=0;j<6;j++){const feather=box(.36,3.6-j*.33,.28,j%2?land:light,d*(1.5+.31*j),2.6-j*.31,-.63);feather.rotation.z=-d*(.58+j*.18);r.body.add(feather);}
   if(n===6&&d===1){r.body.add(box(2.35,3.4,.18,'#792855',0,.38,-.98));}
 }
}
export function mirrorFace(r:GuardianRig,look:Look){
 const face=makePlayer(look,{head:0,body:0,legs:0,feet:0}).head;
 r.head.clear();face.position.set(0,.46,0);face.scale.multiplyScalar(2.75);r.head.add(face);
 r.head.add(box(2.35,.14,1.8,'#241d3c',0,.98,0),box(1.55,.62,1.4,'#352546',0,1.28,0),box(1.61,.1,1.44,'#ffcf75',0,1.16,0));
 for(const d of [-1,1]){const brim=box(.97,.45,.13,'#482847',d*.69,1.12,.86);brim.rotation.z=d*.37;r.head.add(brim)}
}
function actor(female:boolean){const look=defaultLook(female?1:0);look.hair=female?5:2;look.hairColor=female?2:0;return makePlayer(look,{head:0,body:1,legs:1,feet:1},{top:female?'#bd4742':'#317660'}).root;}
function prop(b:Beat,done:boolean,ending:number){
 const g=new T.Group(),gold='#ffcb66',oak='#75432a',cream='#fff1c2';
 const block=(x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>{const m=box(w,h,d,c,x,y,z);g.add(m);return m};
 switch(b.prop){
 case 'person':g.add(actor(true));break;
 case 'pair':for(const side of [-1,1]){const a=actor(side===1);a.position.x=side*.84;a.rotation.y=-side*.5;g.add(a)}break;
 case 'cage':
   for(const d of [-1,1])block(2*d,1.7,0,.5,4,1.5,oak);
   block(0,3.65,0,5,.6,2,oak);for(let k=-2;k<=2;k++)block(k*.65,1.8,.56,.2,3.6,.25,b.island===1?'#594446':'#8cdffb');g.add(actor(b.ch===5));break;
 case 'bell':
   for(const d of [-1,1])block(d*1.3,1.6,0,.26,3.5,.32,oak);
   block(0,3.25,0,3.5,.25,.3,oak);cone(g,0,1.2,0,.95,1.72,gold,.39);cone(g,0,.96,0,.24,.38,'#67402c',.24);break;
 case 'tower':
   cone(g,0,-.5,0,1.7,6.6,'#ccdddb',1);cone(g,0,6,0,1.43,.4,oak,1.43);cone(g,0,6.4,0,.91,1.85,done?gold:'#285973',.91);cone(g,0,8.25,0,1.45,1.65,'#b94737');
   if(done){const beam=new T.Mesh(new T.CylinderGeometry(.12,.42,60,8),new T.MeshBasicMaterial({color:gold,transparent:true,opacity:.55}));beam.position.y=38;g.add(beam)}break;
 case 'ship':
   for(let i=0;i<5;i++)block(0,.38*i,0,6+i*.96,.44,2+i*.5,i%2?oak:'#905437');
   block(0,5,0,.32,10,.3,oak);block(0,8,0,6,.2,.23,oak);block(0,6.1,0,5.6,3.5,.14,cream);block(0,6.1,.1,.5,3.5,.04,'#29526b');break;
 case 'tree':
   for(const d of [-1,1]){cone(g,d*1.4,0,0,.72,5,'#714b39',.4).rotation.z=d*.34;cone(g,d,4.4,0,2.8,2.4,'#739f42',.88);block(d,2,0,.38,3,.38,'#d75b49').rotation.z=d*.34;}break;
 case 'altar':case 'choice':
   g.add(makePedestal());for(let j=0;j<6;j++){const a=j*Math.PI/3;cone(g,Math.cos(a)*2.9,-.5,Math.sin(a)*2.9,.34,2.35,'#eee0ff',.26);cone(g,Math.cos(a)*2.9,1.85,Math.sin(a)*2.9,.31,.9,gold)}
   if(b.ch===11&&b.z<0){block(0,2,-.7,2,3.8,.35,cream);block(0,1,0,2,.36,1.5,gold)}
   else {const ring=new T.Mesh(new T.TorusGeometry(1.6,.12,8,36),mat(gold));ring.position.y=2.55;g.add(ring)}break;
 case 'shell':g.add(makePedestal());cone(g,0,1,0,.44,.88,'#66eed9',.17);cone(g,0,1.88,0,.16,.32,gold,.16);break;
 default:g.add(makePedestal());block(0,1.28,0,1.1,.14,.8,oak);block(0,1.39,0,.95,.1,.72,cream);block(0,1.47,0,.1,.06,.75,'#b0473c');
 }
 if(ending&&b.prop==='pair')block(0,.08,1,1.8,.1,.8,ending===1?cream:oak);
 g.position.set(b.x,groundH(b.x,b.z),b.z);return g;
}
function landscape(i:number,phys:Physics){
 const [rock,land,light,,sea]=inks[i],cx=center(i),rand=rng(41*i),g=new T.Group();g.position.x=cx;
 const floor=new T.PlaneGeometry(138,138,86,86);floor.rotateX(-Math.PI/2);
 const pos=floor.attributes.position,colors=[],c=new T.Color(),a=new T.Color(rock),b=new T.Color(land);
 for(let j=0;j<pos.count;j++){
   const x=pos.getX(j),z=pos.getZ(j),y=groundH(cx+x,z);pos.setY(j,y);
   c.copy(a).lerp(b,.55+.21*Math.sin(x*.2+z*.16)+.15*Math.cos(z*.47)+rand()*.09);
   if(Math.abs(x-4*Math.sin(z*.16))<2.5)c.lerp(new T.Color(light),.2);
   colors.push(c.r,c.g,c.b);
 }
 floor.setAttribute('color',new T.Float32BufferAttribute(colors,3));floor.computeVertexNormals();
 const ground=new T.Mesh(floor,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));ground.receiveShadow=true;g.add(ground);
 if(i<6){
  for(let j=0;j<9;j++){
   const z=16-4*j,x=-43+Math.sin(j*.72)*2,y=groundH(cx+x,z);
   for(const d of [-1,1])cone(g,x+d*4,y-2,z,2,7,rock,1.4);
   if(j%3!==1)g.add(box(11,1.34,4.23,rock,x,y+5,z));
   cone(g,x-3,y+1.4,z,.29,1.21,light);
  }
 }
 const ocean=new T.Mesh(new T.CircleGeometry(380,48),mat(sea));ocean.rotation.x=-Math.PI/2;ocean.position.y=-1.4;g.add(ocean);
 for(let j=0;j<65;j++){
   const angle=j*2.4,r=61+rand()*40,x=Math.cos(angle)*r,z=Math.sin(angle)*r,h=5+rand()*27;
   if(i===5){const m=cone(g,x,h*.55-15,z,1,h*.53,rock,8);m.rotation.z=rand()*.35;cone(g,x,h*1.08-15,z,8,.65,land,8);continue;}
   cone(g,x,-5,z,7+rand()*6,h,rock,i===1?4:.6);
   cone(g,x,h-5,z,i===1?4:1.6,1+rand()*4,i===3?land:light,i===1?2:0);
 }
 for(let k=0;k<100;k++){
   const x=rand()*106-53,z=rand()*100-50,r=Math.hypot(x,z),h=2+rand()*5,y=groundH(cx+x,z);
   if(i>=6&&Math.abs(x)<25||i<6&&x<-34&&Math.abs(z)<22)continue;
   if(r>54||Math.abs(x)<8||beats.some(t=>t.island===i&&Math.hypot(t.x-cx-x,t.z-z)<(t.boss?18:6)))continue;
   if(i!==4)phys.circles.add({x:cx+x,z,r:i===1?1.15:.54,y0:y-.5,y1:y+(i===1?h*.68:h),walk:i===5,on:true});
   if(i===3||i===2){cone(g,x,y-.4,z,.43,h,rock,.29);for(let j=0;j<3;j++)cone(g,x,y+h*.45+j*h*.26,z,h*(.55-.1*j),h*.7,i===2?'#efffff':j%2?'#368465':'#6db550');}
   else if(i===4){for(let j=-1;j<2;j++)cone(g,x+j*.55,y-.32,z,.2,h*.46,rand()<.55?'#ed8d97':light,.09).rotation.z=-j*.45;}
   else if(i===5){cone(g,x,y-.3,z,.6,h,land,.53);cone(g,x,y+h-.3,z,.83,.4,light,.83);}
   else{cone(g,x,y-.56,z,1.4,h*.68,rock,.46);cone(g,x,y+h*.68-.56,z,.45,.65,light);}
 }
 if(i===3)for(let j=0;j<5;j++){const x=-21+j*10,z=-45+Math.abs(j-2)*3,y=groundH(cx+x,z);g.add(box(5,3,4,'#c8ae7c',x,y+1.2,z));cone(g,x,y+2.6,z,4.5,3.4,'#69533b');g.add(box(1.2,2,.24,rock,x,y+1,z+2))}
 if(i===1){
   for(const d of [-1,1]){cone(g,d*32,-4,-55,22,32,'#522f36',8);cone(g,d*32,28,-55,8,2,'#ff7722',7);}
   for(let k=0;k<38;k++){
    const z=44-k*1.6,x=(z-44)*.76,y=groundH(cx+x,z);
    const tie=box(2.9,.12,.32,'#643c2a',x,y+.04,z);tie.rotation.y=.65;g.add(tie);
    for(const d of [-1,1]){const u=x+d*.82,v=z-d*.62;const rail=box(.15,.14,2.2,'#bca282',u,groundH(cx+u,v)+.14,v);rail.rotation.y=.65;g.add(rail)}
    if(k%5===0)for(const d of [-1,1]){const u=x+d*2.3,v=z-d*1.75;cone(g,u,y-.32,v,.17,2.8,oakColor,.14);cone(g,u,y+2.5,v,.3,.88,light)}
   }
   for(let k=0;k<6;k++){
     const u=-17-k*1.2,v=19-k*1.6,y=groundH(cx+u,v);
     for(const d of [-1,1])g.add(box(.46,4.6,.52,oakColor,u+d*2.45,y+1.9,v));
     g.add(box(5.7,.52,.65,oakColor,u,y+4,v));
   }
 }
 if(i===5)for(const d of [-1,1])for(let k=0;k<7;k++){
   const u=d*6,v=38-k*7,y=groundH(cx+u,v);cone(g,u,y-.5,v,.76,7.5,'#e5dbee',.63);
   cone(g,u,y+6.85,v,.98,.5,light,.98);cone(g,u,y+7.35,v,.54,1.4,'#fff6b7');
   const flag=box(.16,3.2,1.36,'#8971c2',u-d*.76,y+5,v);g.add(flag);
   phys.circles.add({x:cx+u,z:v,r:.7,y0:y-.5,y1:y+7.35,on:true,walk:true});
 }
 if(i===4)for(const t of beats.filter(t=>t.prop==='tower')){
   const y=groundH(t.x,t.z);phys.circles.add({x:t.x,z:t.z,r:1.4,y0:y-.5,y1:y+9,on:true,walk:false});
 }
 if(i===3)for(let j=0;j<5;j++){
   const u=cx-21+j*10,v=-45+Math.abs(j-2)*3,y=groundH(u,v);phys.boxes.add(makeBox(u,v,2.5,2,0,y-.5,y+3));
 }
 if(i===6)for(const d of [-1,1])for(let j=0;j<6;j++){
  const x=d*(9+Math.cos(j)*3),z=31-j*9;cone(g,x,groundH(cx+x,z)-.9,z,3,4+j*.46,rock,1.5);
  phys.circles.add({x:cx+x,z,r:2.45,y0:-3,y1:5+j*.45,walk:true,on:true});
 }
 if(i===7)for(const d of [-1,1])for(let j=0;j<9;j++){
  const x=d*(18+Math.sin(j)*3),z=34-j*7;cone(g,x,-3,z,5,7,rock,3.8);cone(g,x,4,z,4,.68,land,4);
  g.add(box(4,5,4,'#b3a87b',x,7,z));cone(g,x,9,z,4,3,'#356052');
 }
 if(i===8){for(let j=0;j<18;j++){const a=j*Math.PI/9;const slab=box(9,1,6,j%2?land:rock,Math.cos(a)*32,3+Math.sin(a*3),Math.sin(a)*32);slab.rotation.y=-a;g.add(slab);cone(g,slab.position.x,slab.position.y,slab.position.z,1,6+j%4,light,.6)}
 const moon=new T.Mesh(new T.TorusGeometry(24,1.4,7,48,5.46),new T.MeshBasicMaterial({color:'#ffe3a9'}));moon.position.set(0,24,-51);moon.rotation.z=.44;g.add(moon)}
 return g;
}
const oakColor='#744332';
export class Islands{
 private lands=new Map<number,T.Group>();private fixtures=new T.Group();private mark=makeCrystal(.4);private memory='';
 private flight?:GuardianRig;private id=0;private pass=new T.Group();
 private drift=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({size:.135,transparent:true,opacity:.84,depthWrite:false}));
 private props=new Map<string,T.Group>();
 constructor(private scene:T.Scene,private sky:T.Group,private physics:Physics){scene.add(this.fixtures,this.mark,this.drift);
   const rand=rng(314);this.drift.geometry.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:1200},(_,j)=>j%3===1?rand()*21:rand()*94-47),3));this.mark.visible=false;}
 sync(s:SaveData,point?:{x:number;z:number}){
   const key=[s.island,s.chapter,s.voyage,s.ending,s.saga,s.route,...s.side,...s.sideStep,s.skins.length].join(':');if(key===this.memory)return;this.memory=key;
   const id=s.island;this.id=id;
   this.scene.background=new T.Color(id?inks[id][3]:'#c4e4ed');
   this.drift.visible=!!id;this.drift.position.x=center(id);
   this.drift.material.color.set(['#fff','#ff9f4a','#ffffff','#efff90','#84eeff','#fff6c1','#ffc470','#d7ed98','#ffe6ff'][id]);
   this.scene.remove(this.pass);this.pass.clear();
   if(id>=6&&task(s)?.kind==='trial'){
     if(this.flight)this.scene.remove(this.flight.root);
     const spec=titans[id-6],rig=makeGuardian(spec.colors,spec.glow);anatomy(rig,spec);this.flight=rig;
     this.scene.add(rig.root,this.pass);rig.root.scale.setScalar(id===7?4:1.88);
     const cx=center(id);
     for(let j=0;j<14;j++){
       const z=30-j*3,x=cx+(id===8?Math.sin((z-29)*.27)*13:0),y=groundH(x,z);
       const slab=box(id===7?24:5,.31,3.1,id===8?'#d7c5fa':id===7?'#92936e':'#9b5946',x,y+.1,z);this.pass.add(slab);
       if(id===7)for(const d of [-1,1])this.pass.add(box(1.27,2.8,1.28,'#5c634f',cx+d*13,y+.8,z));
     }
   }else if(this.flight){this.scene.remove(this.flight.root);this.flight=undefined}

   const sky=this.sky.children[0] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
   sky.material.color.set(['#ffffff','#ffba92','#dcfaff','#deffd6','#4886aa','#ffe4fc','#e79165','#accfb0','#74569d'][id]);
   if(id&&!this.lands.has(id)){const group=landscape(id,this.physics);this.scene.add(group);this.lands.set(id,group)}
   for(const [n,l] of this.lands)l.visible=n===id;
   this.fixtures.clear();this.mark.visible=false;
   if(s.chapter<1)return;
   const extra=task(s);if(extra?.island===id){const key=`event-${id}-${extra.x}-${extra.z}`;
     if(!this.props.has(key))this.props.set(key,prop({...extra,prop:extra.kind==='trial'?'altar':extra.fight?'bell':extra.stage===0?'letter':extra.stage===1?'shell':'person'},false,0));
     this.fixtures.add(this.props.get(key)!);
   }
   beats.forEach((b,j)=>{
     if(b.island!==id||b.npc||b.boss||!j)return;
     if((j!==s.voyage||extra)&&!(b.prop==='tower'||b.prop==='tree'||b.prop==='bell'||(b.prop==='ship'&&j<s.voyage)||(b.prop==='pair'&&s.chapter>13)))return;
     const key=`${j}:${b.prop==='tower'&&j<s.voyage}`;
     if(!this.props.has(key))this.props.set(key,prop(b,j<s.voyage,s.ending));
     this.fixtures.add(this.props.get(key)!);
   });
   if(!id&&s.voyage>26){
     for(let j=-4;j<=4;j++){
       const flag=box(.86,1.03,.09,['#c54f40','#efbc66','#2e8d91'][(j+4)%3],j,6.9+j*j*.049+groundH(0,-36),-36);this.fixtures.add(flag);
     }
     for(const d of [-1,1])this.fixtures.add(box(.2,8.4,.2,'#734833',d*4.55,4.2+groundH(0,-36),-36));
   }
   if(!id&&s.chapter>13){
     for(let j=0;j<7;j++){
       const x=-5+j*1.55,y=groundH(x,-40);
       if(s.ending===1){this.fixtures.add(box(1.6,.2,1.6,'#915935',x,y+.9,-40),box(.2,.9,.3,'#663825',x,y+.45,-40));cone(this.fixtures,x,y+1,-40,.17,.27,'#fff4dc',.37)}
       else{this.fixtures.add(box(.11,4,.11,'#694925',x,y+2,-40),box(1.25,1.5,.08,j%2?'#60b3ce':'#ffd370',x+.6,y+3.2,-40))}
     }
   }
   const b=extra??beats[s.voyage];if(point&&b?.island===id&&!b.boss){this.mark.visible=true;this.mark.position.set(point.x,groundH(point.x,point.z)+(b.prop==='tower'?10:b.prop==='ship'?11:4.1),point.z);}
 }
 animate(t:number){
   if(this.drift.visible){
     const a=this.drift.geometry.attributes.position,dir=[2,3,5,7,8].includes(this.id)?-1:1;
     for(let j=0;j<a.count;j++)a.setY(j,(j*13.618+t*(.78+j%3*.38)*dir%21+21)%21);
     a.needsUpdate=true;this.drift.position.x=center(this.id)+Math.sin(t*.46)*2.8;
   }
   if(this.flight){const r=this.flight,id=this.id;flex(r,id+1,t,false);const angle=t*.62;
     r.root.position.set(center(id)+(id===7?Math.sin(t)*1.6:Math.sin(angle)*23),id===7?3.1:13+3*Math.sin(2*t),id===7?-18:8+24*Math.cos(angle));r.root.rotation.y=id===7?0:angle+1.57;
     for(const [j,slab] of this.pass.children.entries())slab.position.y+=Math.sin(t*2+j)*.002;
   }
   if(this.mark.visible)this.mark.rotation.y=t*2;}
}
