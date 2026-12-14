import * as THREE from "three";
import { groundH } from "./terrain";
import { RARITY, makeWeaponModel, type WeaponItem } from "./weapons";
import { HIDE_COLOR } from "./gear";

export type Drop = {
  kind: "orb" | "weapon" | "wood" | "hide" | "gold";
  item?: WeaponItem;
  /** hide: region it came from; gold: how much */
  reg?: number;
  amount?: number;
  g: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  t: number;
  life: number;
  landed: boolean;
  spin: THREE.Object3D;
};

const orbGeo = new THREE.IcosahedronGeometry(0.24, 0);
const orbMat = new THREE.MeshBasicMaterial({ color: "#ff3b3b" });
const orbGlowMat = new THREE.MeshBasicMaterial({ color: "#ff8a7a", transparent: true, opacity: 0.35, depthWrite: false });
const beamGeo = new THREE.CylinderGeometry(0.14, 0.22, 7, 8, 1, true);
const ringGeo = new THREE.RingGeometry(0.55, 0.75, 28);
const hideGeo = new THREE.BoxGeometry(0.5, 0.06, 0.38, 2, 1, 2);
const coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14);
const coinMat = new THREE.MeshBasicMaterial({ color: "#ffd04a" });

export class Loot {
  drops: Drop[] = [];
  constructor(private scene: THREE.Scene) {}

  private add(kind: Drop["kind"], at: THREE.Vector3, g: THREE.Group, spin: THREE.Object3D, life: number, item?: WeaponItem) {
    const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2;
    const d: Drop = { kind, item, g, spin, pos: at.clone(), vel: new THREE.Vector3(Math.cos(a) * s, 6 + Math.random() * 2, Math.sin(a) * s), t: 0, life, landed: false };
    g.position.copy(at);
    this.scene.add(g);
    this.drops.push(d);
    return d;
  }

  orb(at: THREE.Vector3) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(orbGeo, orbMat);
    const glow = new THREE.Mesh(orbGeo, orbGlowMat);
    glow.scale.setScalar(1.8);
    m.add(glow);
    g.add(m);
    this.add("orb", at, g, m, 40);
  }

  wood(at: THREE.Vector3) {
    const g = new THREE.Group();
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 6), new THREE.MeshLambertMaterial({ color: "#a8703f", flatShading: true }));
    log.rotation.z = Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(log);
    g.add(holder);
    this.add("wood", at, g, holder, 40);
  }

  hide(at: THREE.Vector3, reg: number) {
    const g = new THREE.Group(), holder = new THREE.Group();
    const pelt = new THREE.Mesh(hideGeo, new THREE.MeshLambertMaterial({ color: HIDE_COLOR[reg] ?? HIDE_COLOR[0], flatShading: true }));
    pelt.rotation.set(0.5, 0, 0.3);
    holder.add(pelt);
    g.add(holder);
    this.add("hide", at, g, holder, 60).reg = reg;
  }

  gold(at: THREE.Vector3, amount: number) {
    const g = new THREE.Group(), holder = new THREE.Group();
    for (let i = 0; i < Math.min(3, 1 + Math.floor(amount / 10)); i++) {
      const c = new THREE.Mesh(coinGeo, coinMat);
      c.rotation.x = Math.PI / 2;
      c.position.set((i - 1) * 0.12, i * 0.08, 0);
      holder.add(c);
    }
    g.add(holder);
    this.add("gold", at, g, holder, 60).amount = amount;
  }

  weapon(at: THREE.Vector3, item: WeaponItem) {
    const g = new THREE.Group();
    const col = RARITY[item.rarity].color;
    const holder = new THREE.Group();
    const model = makeWeaponModel(item.type, item.rarity);
    model.rotation.x = -Math.PI / 2;
    model.position.y = -0.3;
    holder.add(model);
    holder.scale.setScalar(item.type === "spear" || item.type === "greatsword" ? 0.7 : 0.9);
    g.add(holder);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: item.rarity === 0 ? 0.22 : 0.42, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 3.5;
    beam.name = "beam";
    beam.visible = false;
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    ring.name = "ring";
    ring.visible = false;
    g.add(beam, ring);
    const d = this.add("weapon", at, g, holder, 240, item);
    d.vel.multiplyScalar(0.7);
  }

  remove(d: Drop) {
    this.scene.remove(d.g);
    this.drops.splice(this.drops.indexOf(d), 1);
  }

  /** onPick returns true when the drop was taken */
  update(dt: number, player: THREE.Vector3, onPick: (d: Drop) => boolean) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      if (d.t > d.life) { this.remove(d); continue; }
      const floor = groundH(d.pos.x, d.pos.z);
      if (!d.landed) {
        d.vel.y -= 22 * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y <= floor && d.vel.y < 0) {
          d.pos.y = floor;
          d.landed = true;
          d.g.traverse((o) => { if (o.name === "beam" || o.name === "ring") o.visible = true; });
        }
      } else {
        d.pos.y = floor;
        const dx = player.x - d.pos.x, dz = player.z - d.pos.z, dist = Math.hypot(dx, dz);
        const near = Math.abs(player.y - d.pos.y) < 2.2;
        if (d.kind !== "weapon" && near && dist < 3.5 && d.t > 0.5) {
          const k = Math.min(1, dt * 9);
          d.pos.x += dx * k;
          d.pos.z += dz * k;
        }
        if (near && dist < (d.kind === "weapon" ? 1.7 : 0.9) && d.t > 0.6 && onPick(d)) { this.remove(d); continue; }
      }
      d.g.position.copy(d.pos);
      const bob = d.landed ? 0.45 + Math.sin(d.t * 3) * 0.12 : 0.3;
      d.spin.position.y = bob;
      d.spin.rotation.y += dt * 2.2;
      if (d.life - d.t < 3) d.g.visible = Math.floor(d.t * 8) % 2 === 0;
    }
  }
}
