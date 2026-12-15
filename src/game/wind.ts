import * as THREE from 'three';
import {groundH,WIND} from './terrain';

export function windstones(scene:THREE.Scene,active:number[]){
  return WIND.map(({x,z},i)=>{
    const root=new THREE.Group();root.position.set(x,groundH(x,z),z);
    const base=new THREE.MeshStandardMaterial({color:'#45596c',flatShading:true});
    const gold=new THREE.MeshStandardMaterial({color:'#edbf60',metalness:.4});
    const light=new THREE.MeshBasicMaterial();
    const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.52),light);
    gem.scale.y=1.65;root.add(gem);
    for(let j=0;j<3;j++){
      const plinth=new THREE.Mesh(new THREE.CylinderGeometry(1.15-j*.22,1.25-j*.22,.28,8),j===1?gold:base);
      plinth.position.y=j*.26;root.add(plinth);
    }
    const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.06,6,16),gold);
    ring.position.y=1.9;root.add(ring);
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(.08,.22,10,6),new THREE.MeshBasicMaterial({transparent:true,opacity:.23,depthWrite:false,color:'#83fffb'}));
    beam.position.y=6;root.add(beam);scene.add(root);
    function sync(){const on=active.includes(i);light.color.set(on?'#44fbed':'#b3a2dd');beam.visible=on;}
    sync();
    return {sync,update(time:number){gem.position.y=1.9+.12*Math.sin(time*2);gem.rotation.y=time;ring.rotation.y=time*.5;}};
  });
}
