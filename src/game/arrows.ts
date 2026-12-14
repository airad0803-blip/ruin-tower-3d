import * as THREE from "three";
import { groundH } from "./terrain";
import type { Physics } from "./physics";
import type { Target } from "./mobs";
import { makeArrow } from "./weapons";

type Arrow = { g: THREE.Group; vel: THREE.Vector3; life: number; dmg: number; pierce: boolean; hit: Set<Target>; stuck: number };

export class Arrows {
  private list: Arrow[] = [];
  private fwd = new THREE.Vector3(0, 0, 1);
  constructor(private scene: THREE.Scene, private phys: Physics) {}

  fire(from: THREE.Vector3, dir: THREE.Vector3, speed: number, range: number, dmg: number, pierce: boolean, color: string) {
    const g = makeArrow(color);
    g.position.copy(from);
    g.quaternion.setFromUnitVectors(this.fwd, dir);
    if (pierce) g.scale.setScalar(1.35);
    this.scene.add(g);
    this.list.push({ g, vel: dir.clone().multiplyScalar(speed), life: range / speed, dmg, pierce, hit: new Set(), stuck: 0 });
  }

  update(dt: number, targets: Target[], onHit: (t: Target, dmg: number, at: THREE.Vector3) => void, onStick?: (at: THREE.Vector3) => void) {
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
            onHit(t, a.dmg, p.clone());
            if (!a.pierce) { done = true; break; }
          }
        }
        if (!done && (p.y < groundH(p.x, p.z) || this.phys.inside(p.x, p.y, p.z, 0.05))) { a.stuck = 2; onStick?.(p); break; }
      }
      if (done) { this.scene.remove(a.g); this.list.splice(i, 1); continue; }
      if (a.stuck > 0) continue;
      a.g.quaternion.setFromUnitVectors(this.fwd, a.vel.clone().normalize());
      if (a.life <= 0) { this.scene.remove(a.g); this.list.splice(i, 1); }
    }
  }
}
