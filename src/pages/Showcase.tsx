import {useEffect,useRef,useState} from 'react';
import * as T from 'three';
import {defaultLook,makePlayer,uniform,type Look} from '../game/avatar';
import {jobFor,type WType} from '../game/jobs';
import {makeWeaponModel,weaponThumb,WEAPONS,setBowDraw} from '../game/weapons';
import {computePose,newPose,reach} from '../game/pose';
export default function Showcase({type,rarity=0,look}:{type:WType;rarity?:number;look?:Look|null}){
 const [mode,set]=useState(0),ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current;if(!canvas||!mode)return;
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(38,2,.1,20);
  const rig=makePlayer(look||defaultLook(),{body:0,head:0,legs:0,feet:0}),w=WEAPONS[type];uniform(rig,jobFor(type));
  const light=new T.DirectionalLight('#ffdfa0',3);light.position.set(2,4,3);scene.add(light,new T.HemisphereLight('#f6fcff','#b1adc4',2),rig.root);
  (w.hand==='bow'?rig.wL:rig.wR).add(makeWeaponModel(type,rarity));if(w.hand==='dual')rig.wL.add(makeWeaponModel(type,rarity));
  const start=performance.now(),pose=newPose(),moves=mode===2?[w.skill]:w.combo;
  let frame=0;
  function draw(now:number){const width=canvas!.clientWidth,height=canvas!.clientHeight;
   if(width&&height){if(canvas!.width!==width||canvas!.height!==height)renderer.setSize(width,height,false);
   camera.aspect=width/height;camera.position.set(0,1.86,Math.max(5.2,6/camera.aspect));camera.lookAt(0,1.22,0);camera.updateProjectionMatrix();
   let t=((now-start)*.00063)%(moves.reduce((s,m)=>s+m.dur,0)+.53);let i=0;while(i<moves.length&&t>moves[i].dur)t-=moves[i++].dur;
   const m=moves[i],p=computePose(pose,w,m||null,t,0,false);rig.root.rotation.y=1+(m?.style==='spin'?t/m.dur*6.28:0);rig.torso.rotation.set(p.lean,p.twist,0);rig.body.position.y=-p.drop;rig.legL.rotation.x=m?-.36:0;
   for(const [obj,key] of [[rig.wL,p.wL],[rig.wR,p.wR]] as const){obj.position.copy(key.p);obj.quaternion.copy(key.q)}
   if(type==='bow'||type==='shortbow'){
     rig.wL.updateMatrix();setBowDraw(rig.wL.children[0],p.draw&&p.hR?p.hR.clone().applyMatrix4(rig.wL.matrix.clone().invert()):null);
   }
   if(p.hL)reach(rig.armL,rig.elbowL,p.hL);if(p.hR)reach(rig.armR,rig.elbowR,p.hR);renderer.render(scene,camera)}frame=requestAnimationFrame(draw)}
  draw(start);return()=>{cancelAnimationFrame(frame);scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});renderer.dispose()};
 },[mode,type,rarity,look]);
 return <div className="showcase"><div>{mode?<canvas ref={ref} aria-label="공격 동작 미리보기"/>:<img width="192" height="192" src={weaponThumb(type,rarity)} alt={WEAPONS[type].name}/>}</div><nav>{['확대','연속 공격','무기 기술'].map((v,i)=><button key={i} aria-pressed={mode===i} onClick={()=>set(i)}>{v}</button>)}</nav></div>
}
