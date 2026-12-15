import * as T from 'three';
import {box,ball,mat,type GuardianRig} from './models';
import type {BossSpec} from './guardian';
export const legends=['고룡 아르카온','산맥거인 모루가','월식룡 베스페라'];
export const relics=['잿불 비늘','이끼 왕관','달그림자'];
export const memories=['아르카온의 알 안에 귀향호의 종이 있었다. 선장은 폭풍 이전부터 용의 새끼들을 나르고 있었다.','거인의 등에 남은 문장. 이 섬은 도망치지 않았다. 마지막 아이를 태우러 돌아왔다.','달에 비친 투표함에는 반대표가 가득했다. 선장은 처음부터 그들의 대답을 알고 있었다.'];
export const titans:BossSpec[]=legends.map((name,i)=>{
 const colors=[['#702f33','#e37539','#ffda67'],['#414757','#798c68','#abfa92'],['#342854','#8979be','#a8faff']][i];return {name,colors,arena:{x:(6+i)*900,z:-28,r:23},hp:2700+i*1350,dmg:1.6+.26*i,speed:1.34,scale:1.53,glow:colors[2],wave:colors[2],combo:i+2,lv:10+i*6,sea:7+i}
});
function spike(parent:T.Object3D,x:number,y:number,z:number,r:number,h:number,c:string,rx=0,rz=0){const m=new T.Mesh(new T.ConeGeometry(r,h,6),mat(c));m.position.set(x,y,z);m.rotation.set(rx,0,rz);parent.add(m);return m}
export function anatomy(r:GuardianRig,s:BossSpec){
 const n=s.sea||0,[dark,mid,shine]=s.colors,b=r.body,h=r.head;
 if([2,5,6].includes(n)){
   if(n===2){for(let i=0;i<12;i++){const a=i*Math.PI/6;spike(b,Math.cos(a),-.21,Math.sin(a),.48,2.9,mid,Math.PI,.12*Math.sin(a))}b.scale.y=1.26}
   if(n===5){b.scale.x=.72;const halo=new T.Mesh(new T.TorusGeometry(1.48,.09,6,30),mat(shine));halo.position.set(0,2.7,-1);b.add(halo)}
   if(n===6){b.scale.set(.69,1,.65);r.armR.add(box(.15,2.8,.18,shine,0,-1.6,.93))}return;
 }
 r.root.clear();r.root.add(b);b.clear();b.add(h,r.armL,r.armR);h.clear();r.armL.clear();r.armR.clear();
 const tree=n===3,giant=n===8,dragon=n===4||n===7||n===9,wing=n===7||n===9;
 const orb=(p:T.Object3D,c:string,x:number,y:number,z:number,w:number,v:number,d:number)=>{const a=ball(1,c,x,y,z,w,v,d);p.add(a);return a};
 if(tree||giant){
   h.position.set(0,giant?3.55:2.42,.47);
   b.add(box(giant?4.6:2,giant?4.8:3.7,2.2,dark,0,giant?1.33:.86,0));
   for(let j=0;j<10;j++){const a=j*.628;const root=box(.53,.62,3,mid,Math.sin(a)*1.53,-.84,Math.cos(a)*1.53);root.rotation.set(.36,a,0,'YXZ');b.add(root);if(tree){orb(b,j%2?'#58783d':'#a3be51',Math.cos(a)*1.9,3.85+Math.sin(j*3),Math.sin(a)*1.65,1.6,1.25,1.46)}}
   for(const d of [-1,1]){const arm=d===1?r.armL:r.armR;arm.position.set(d*(giant?2.79:1.63),giant?2.8:1.75,0);arm.add(box(1.3,4,1.22,mid,0,-1.32,0),box(1.6,1.45,1.62,dark,0,-3.13,0));if(giant){arm.add(box(2,.55,2,'#80a654',0,.93,0),box(1,1.66,1,'#cdc5a3',0,1.95,0));spike(arm,0,3.2,0,1,1.3,'#557e71')}}
 }else{
   orb(b,dark,0,.26,-.47,1.42,1.14,dragon?2.29:1.95);
   h.position.set(0,dragon?1.42:.65,1.32);
   for(const d of [-1,1]){const leg=d===1?r.armL:r.armR;leg.position.set(d*.91,.55,.75,);leg.add(box(.74,1.71,.87,mid,0,-.65,0),box(.91,.47,1.28,dark,0,-1.67,.2));b.add(box(.87,1.64,1,mid,d*.95,-.51,-1.55));
     if(!dragon){for(let k=0;k<4;k++)spike(h,d*(.75+k*.32),.64+k*k*.126,0,.46-k*.09,1.15,n?'#fa9448':'#ffe4a0',-.25,-d*(1.32-k*.38))}
     else spike(h,d*.61,.73,-.52,.25,1.97,shine,-.91,-d*.35);
     if(wing){const group=new T.Group();group.name='wing'+d;group.position.set(d*.93,1,-.48);b.add(group);
       const coords=[0,0,0,d*4,3,0,d*11,2,-.5,d*8,-.3,-2,d*6,-.14,-2,d*5,-1,-3,d*3,.1,-2,0,-.66,-1];
       const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setIndex([0,1,6,1,2,3,1,3,4,1,4,5,1,5,6,0,6,7]);geo.computeVertexNormals();group.add(new T.Mesh(geo,new T.MeshLambertMaterial({color:mid,side:T.DoubleSide,flatShading:true})));
       for(const [a,q] of [[0,1],[1,2],[1,3],[1,5],[1,6]]){const u=new T.Vector3().fromArray(coords,3*a),v=new T.Vector3().fromArray(coords,3*q),bone=box(.2,.2,u.distanceTo(v),q===2?shine:dark,0,0,0);bone.position.lerpVectors(u,v,.5);bone.lookAt(v);group.add(bone)}
     }
   }
   for(let j=0;j<(dragon?18:6);j++){
     const a=j*.235,u=dragon?Math.sin(a)*j*.48:0,z=dragon?-2-j*.56:-1-j*.4;
     const segment=orb(b,j%2?dark:mid,u,dragon?.58+Math.cos(a*2)*.96:.95,z,1-j*.041,1-j*.042,1.29);segment.name='tail'+j;
     spike(segment,0,1.22,0,.34,n===1?2.6:1.19,shine,-.41);
   }
 }
 orb(h,mid,0,.06,.36,.92,.79,.92);h.add(box(1.28,.44,.97,dark,0,-.26,1));
 for(const d of [-1,1]){const eye=box(.38,.145,.19,shine,d*.44,.22,1.117);(eye as T.Mesh).material=r.eye;eye.rotation.z=d*.31;h.add(eye);spike(h,d*.47,-.52,1.36,.12,.43,'#fff1ce',Math.PI)}
}
export function flex(r:GuardianRig,n:number,t:number,ready:boolean){
 if(n!==4&&n!==7&&n!==9)return;
 for(const child of r.body.children){if(child.name.startsWith('wing'))child.rotation.z=Number(child.name.slice(4))*(ready?.76:Math.sin(t*3.4)*.31);if(child.name.startsWith('tail')){const j=Number(child.name.slice(4));child.position.x=Math.sin(j*.235+t*1.2)*j*.39}}
}
