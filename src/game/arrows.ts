import * as THREE from "three";
import { groundH } from "./terrain";
import type { Physics } from "./physics";
import type { Target } from "./mobs";
import { makeArrow,type WeaponItem } from "./weapons";

type Arrow = { item:WeaponItem; g: THREE.Group; vel: THREE.Vector3; life: number; dmg: number; pierce: boolean; hit: Set<Target>; stuck: number };

export class Arrows {
  private list: Arrow[] = [];
  private orbShape=new THREE.OctahedronGeometry(1);
  private orbColors=new Map<string,THREE.MeshBasicMaterial>();
  private fwd = new THREE.Vector3(0, 0, 1);
  constructor(private scene: THREE.Scene, private phys: Physics) {}

  fire(from: THREE.Vector3, dir: THREE.Vector3, speed: number, range: number, dmg: number, pierce: boolean, color: string,item:WeaponItem) {
    const arrow=item.type==='bow'||item.type==='shortbow';
    const g = arrow?makeArrow(color):new THREE.Group();
    if(!arrow){
      const hue=item.rarity?color:['staff','book','harp'].includes(item.type)?'#68fff7':'#ffcd6e';
      if(!this.orbColors.has(hue))this.orbColors.set(hue,new THREE.MeshBasicMaterial({color:hue}));
      const orb=new THREE.Mesh(this.orbShape,this.orbColors.get(hue));
      const magic=['staff','book','harp'].includes(item.type),cannon=item.type==='cannon';
      const r=cannon?.24:magic?.15:item.type==='heavy'?.094:.052;
      orb.scale.set(r,r,magic?.34:cannon?.46:.81);g.add(orb);
      if(magic||cannon)for(const side of [-1,1]){
        const spark=orb.clone();spark.scale.multiplyScalar(.39);spark.position.set(side*.16,side*.08,-.29);g.add(spark);
      }
    }
    g.position.copy(from);
    g.quaternion.setFromUnitVectors(this.fwd, dir);
    if (pierce) g.scale.setScalar(1.35);
    this.scene.add(g);
    this.list.push({ item,g, vel: dir.clone().multiplyScalar(speed), life: range / speed, dmg, pierce, hit: new Set(), stuck: 0 });
  }

  update(dt: number, targets: Target[], onHit: (t: Target, dmg: number, at: THREE.Vector3,item:WeaponItem) => void, onStick?: (at: THREE.Vector3) => void) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i];
      if (a.stuck > 0) {
        a.stuck -= dt;
        if (a.stuck <= 0) { this.scene.remove(a.g); this.list.splice(i, 1); }
        continue;
      }
      a.life -= dt;
      a.vel.y -= 3 * dt;
      const p = a.g.position;
      const steps = 3;
      let done = false;
      for (let s = 0; s < steps && !done; s++) {
        p.addScaledVector(a.vel, dt / steps);
        for (const t of targets) {
          if (!t.alive || a.hit.has(t)) continue;
          const dx = p.x - t.pos.x, dz = p.z - t.pos.z;
          if (Math.hypot(dx, dz) < t.radius + 0.35 && p.y > t.pos.y - 0.2 && p.y < t.pos.y + t.height + 0.3) {
            a.hit.add(t);
            onHit(t, a.dmg, p.clone(),a.item);
            if (!a.pierce) { done = true; break; }
          }
        }
        if (!done && (p.y < groundH(p.x, p.z) || this.phys.inside(p.x, p.y, p.z, 0.05))) { a.stuck = a.item.type==='bow'||a.item.type==='shortbow'?2:.035; onStick?.(p); break; }
      }
      if (done) { this.scene.remove(a.g); this.list.splice(i, 1); continue; }
      if (a.stuck > 0) continue;
      a.g.quaternion.setFromUnitVectors(this.fwd, a.vel.clone().normalize());
      if (a.life <= 0) { this.scene.remove(a.g); this.list.splice(i, 1); }
    }
  }
}
