import * as THREE from "three";
import { ARENA, RUINS, groundH, clamp } from "./terrain";
import { makeGuardian, type GuardianRig } from "./models";
import { Telegraph, Wave } from "./fx";

export interface Ctx {
  scene: THREE.Scene;
  playerPos: THREE.Vector3;
  playerAirborne(): boolean;
  hurtPlayer(dmg: number, from: THREE.Vector3, kind: string): void;
  shake(a: number): void;
  burst(at: THREE.Vector3, color: string, n: number, speed: number, size?: number): void;
  toast(s: string, kind?: string): void;
  onGuardianDefeated(): void;
}

type State = "dormant" | "wake" | "chase" | "windup" | "recover" | "stagger" | "return" | "dying" | "gone";
export type BossSpec = {
  name: string; arena: { x: number; z: number; r: number }; hp: number; dmg: number; speed: number; scale: number;
  colors: string[]; glow: string; wave: string; combo: number; lv: number;
};
export const BOSSES: Record<"guardian" | "frost", BossSpec> = {
  guardian: { name: "탑의 수호자", arena: ARENA, hp: 320, dmg: 1, speed: 1, scale: 1, colors: ["#a29b8e", "#857d71", "#6f9e4a"], glow: "#5ff0ff", wave: "#ffd36b", combo: 0, lv: 5 },
  frost: { name: "얼어붙은 성주", arena: RUINS, hp: 1100, dmg: 1.75, speed: 1.25, scale: 1.3, colors: ["#d5e0ee", "#8f9db4", "#4f6a9e"], glow: "#8fd8ff", wave: "#bfe8ff", combo: 2, lv: 16 },
};
export const G_MAX = BOSSES.guardian.hp;

export class Guardian {
  rig: GuardianRig;
  pos = new THREE.Vector3();
  yaw = 0;
  hp: number;
  max: number;
  private home: { x: number; z: number };
  private comboLeft = 0;
  state: State = "dormant";
  attack: "slam" | "wave" = "slam";
  t = 0;
  cd = 1;
  poise = 0;
  flash = 0;
  punch = 0;
  radius = 1.4;
  private target = new THREE.Vector3();
  private slamTele: Telegraph;
  private waveTele: Telegraph;
  private waveFx: Wave;
  private dust: Wave;

  constructor(private c: Ctx, defeated: boolean, public spec: BossSpec = BOSSES.guardian) {
    this.home = { x: spec.arena.x, z: spec.arena.z - 2 };
    this.pos.set(this.home.x, 0, this.home.z);
    this.hp = this.max = spec.hp;
    this.radius = 1.4 * spec.scale;
    this.rig = makeGuardian(spec.colors, spec.glow);
    c.scene.add(this.rig.root);
    this.slamTele = new Telegraph(c.scene);
    this.waveTele = new Telegraph(c.scene, true);
    this.waveFx = new Wave(c.scene, spec.wave, 0.82);
    this.dust = new Wave(c.scene, "#f3e6c8", 0.6);
    this.waveFx.m.rotation.x = this.dust.m.rotation.x = -Math.PI / 2;
    this.pos.y = groundH(this.pos.x, this.pos.z);
    if (defeated) { this.state = "gone"; this.hp = 0; this.rig.root.visible = false; }
    this.pose(0);
  }

  get awake() { return this.state !== "dormant" && this.state !== "gone" && this.state !== "dying" && this.state !== "return"; }
  get alive() { return this.state !== "gone" && this.state !== "dying"; }
  get phase2() { return this.hp < this.max * 0.5; }

  reset() {
    if (!this.alive) return;
    this.hp = this.max;
    this.state = "dormant";
    this.pos.set(this.home.x, groundH(this.home.x, this.home.z), this.home.z);
    this.yaw = 0;
    this.slamTele.hide();
    this.waveTele.hide();
  }

  /** returns true if the hit landed */
  takeHit(dmg: number, from: THREE.Vector3) {
    if (!this.alive) return false;
    if (this.state === "dormant") { this.state = "wake"; this.t = 0; }
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 1;
    this.punch = 1;
    this.poise += dmg;
    const at = this.pos.clone().setY(this.pos.y + 2.2).lerp(from.clone().setY(this.pos.y + 2.2), 0.35);
    this.c.burst(at, "#fff6c8", 10, 7, 0.18);
    this.c.burst(at, "#ffb347", 6, 5, 0.14);
    if (this.hp <= 0) {
      this.state = "dying";
      this.t = 0;
      this.slamTele.hide();
      this.waveTele.hide();
      this.c.shake(0.8);
      return true;
    }
    if (this.poise >= 70 * this.spec.scale * this.spec.scale && this.state !== "windup") {
      this.poise = 0;
      this.state = "stagger";
      this.t = 0;
      this.c.toast(`${this.spec.name}가 비틀거려요!`, "good");
    }
    return true;
  }

  update(dt: number, time: number) {
    const c = this.c, p = c.playerPos, r = this.rig;
    this.waveFx.update(dt, 1, 7.5 * this.spec.scale);
    this.dust.update(dt, 0.5, 3.6);
    this.flash = Math.max(0, this.flash - dt * 6);
    this.punch = Math.max(0, this.punch - dt * 8);
    for (const m of r.stone) m.emissive.setScalar(this.flash * 0.9);
    if (this.state === "gone") return;
    this.t += dt;
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dist = Math.hypot(dx, dz);
    const toYaw = Math.atan2(dx, dz);
    const turn = (rate: number) => {
      let d = toYaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += clamp(d, -rate * dt, rate * dt);
    };
    const H = this.home, A = this.spec.arena, S = this.spec.scale;
    const playerHomeDist = Math.hypot(p.x - H.x, p.z - H.z);
    let anim = 0;

    switch (this.state) {
      case "dormant":
        if (dist < 15) { this.state = "wake"; this.t = 0; }
        break;
      case "wake":
        if (this.t < 0.05) { c.toast(`${this.spec.name}가 깨어났어요`, "warn"); c.shake(0.4); }
        turn(2);
        if (this.t > 1.5) { this.state = "chase"; this.t = 0; this.cd = 0.6; }
        break;
      case "chase": {
        turn(this.phase2 ? 3.4 : 2.6);
        this.cd -= dt;
        if (playerHomeDist > A.r + 19) { this.state = "return"; this.t = 0; c.toast(`${this.spec.name}가 자리로 돌아가요`, ""); break; }
        if (dist > 2.9 * S) {
          const sp = (this.phase2 ? 3.9 : 3.1) * this.spec.speed;
          this.pos.x += Math.sin(this.yaw) * sp * dt;
          this.pos.z += Math.cos(this.yaw) * sp * dt;
          anim = 1;
        }
        if (this.cd <= 0) {
          if (dist < 3.8 * S) this.begin(dist < 2.2 * S && Math.random() < 0.5 ? "wave" : "slam");
          else if (dist < 6.5 && Math.random() < 0.012) this.begin("wave");
        }
        break;
      }
      case "windup": {
        const dur = this.windupDur();
        const k = Math.min(1, this.t / dur);
        if (this.attack === "slam") {
          if (k < 0.45) {
            turn(4);
            this.target.set(this.pos.x + Math.sin(this.yaw) * 2.9 * S, 0, this.pos.z + Math.cos(this.yaw) * 2.9 * S);
            this.target.y = groundH(this.target.x, this.target.z);
          }
          this.slamTele.show(this.target.x, this.target.y, this.target.z, 2.5 * S);
          this.slamTele.progress(k, time);
        } else {
          this.waveTele.show(this.pos.x, this.pos.y, this.pos.z, 6.8 * S);
          this.waveTele.progress(k, time);
        }
        if (k >= 1) this.strike();
        break;
      }
      case "recover":
        if (this.attack === "slam" && this.comboLeft > 0 && this.t > 0.45) { this.comboLeft--; this.begin("slam", true); break; }
        if (this.t > (this.attack === "slam" ? 1.15 : 0.85)) { this.state = "chase"; this.t = 0; this.cd = 0.5 + Math.random() * 0.7; }
        break;
      case "stagger":
        if (this.t > 1.0) { this.state = "chase"; this.t = 0; this.cd = 0.3; }
        break;
      case "return": {
        const hx = H.x - this.pos.x, hz = H.z - this.pos.z, hd = Math.hypot(hx, hz);
        this.hp = Math.min(this.max, this.hp + this.max * 0.12 * dt);
        if (hd > 0.5) {
          this.yaw = Math.atan2(hx, hz);
          this.pos.x += (hx / hd) * 4 * dt;
          this.pos.z += (hz / hd) * 4 * dt;
          anim = 1;
        } else { this.hp = this.max; this.state = "dormant"; this.yaw = 0; }
        if (dist < 12 && playerHomeDist < A.r + 13) { this.state = "chase"; this.t = 0; }
        break;
      }
      case "dying":
        if (this.t > 2.2) {
          this.state = "gone";
          r.root.visible = false;
          c.burst(this.pos.clone().setY(this.pos.y + 2), "#9b958a", 30, 9, 0.4);
          c.burst(this.pos.clone().setY(this.pos.y + 2), this.spec.glow, 20, 6, 0.2);
          c.onGuardianDefeated();
        }
        break;
    }
    // keep inside the arena
    const ax = this.pos.x - A.x, az = this.pos.z - A.z, ad = Math.hypot(ax, az);
    if (ad > A.r + 3) { this.pos.x = A.x + (ax / ad) * (A.r + 3); this.pos.z = A.z + (az / ad) * (A.r + 3); }
    this.pos.y = groundH(this.pos.x, this.pos.z);
    this.pose(anim, time);
  }

  private windupDur() {
    if (this.chained) return 0.55;
    return this.attack === "slam" ? (this.phase2 ? 0.75 : 0.95) : this.phase2 ? 1.0 : 1.25;
  }
  private chained = false;

  private begin(a: "slam" | "wave", chained = false) {
    this.chained = chained;
    if (!chained) this.comboLeft = a === "slam" && this.phase2 ? this.spec.combo : 0;
    this.attack = a;
    this.state = "windup";
    this.t = 0;
  }

  private strike() {
    const c = this.c, p = c.playerPos;
    this.slamTele.hide();
    this.waveTele.hide();
    this.state = "recover";
    this.t = 0;
    if (this.attack === "slam") {
      this.dust.m.position.set(this.target.x, this.target.y + 0.1, this.target.z);
      this.dust.fire(0.35);
      c.burst(this.target.clone().setY(this.target.y + 0.3), "#d9c9a3", 18, 7, 0.3);
      c.shake(0.5);
      const S = this.spec.scale, D = this.spec.dmg;
      if (Math.hypot(p.x - this.target.x, p.z - this.target.z) < 2.6 * S + 0.35 && p.y - this.target.y < 1.6) c.hurtPlayer(Math.round((this.phase2 ? 32 : 26) * D), this.target, "slam");
    } else {
      this.waveFx.m.position.set(this.pos.x, this.pos.y + 0.2, this.pos.z);
      this.waveFx.fire(0.45);
      c.shake(0.6);
      c.burst(this.pos.clone().setY(this.pos.y + 0.3), this.spec.wave, 24, 10, 0.22);
      if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 7 * this.spec.scale && !c.playerAirborne()) c.hurtPlayer(Math.round((this.phase2 ? 24 : 20) * this.spec.dmg), this.pos, "wave");
    }
  }

  private pose(walk: number, time = 0) {
    const r = this.rig, s = this.state;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    const sc = (1 + this.punch * 0.06) * this.spec.scale;
    r.root.scale.set(sc, (1 - this.punch * 0.04) * this.spec.scale, sc);
    let bodyY = 1.5, lean = 0, aL = 0, aR = 0, crouch = 0;
    const glow = new THREE.Color(this.spec.glow);
    const sw = Math.sin(time * 6) * walk;
    aL = sw * 0.5;
    aR = -sw * 0.5;
    bodyY += Math.abs(sw) * 0.08;
    if (s === "dormant") { crouch = 0.6; lean = 0.35; aL = aR = 0.3; glow.set("#1e5560"); }
    else if (s === "wake") { const k = Math.min(1, this.t / 1.2); crouch = 0.6 * (1 - k); lean = 0.35 * (1 - k) - Math.sin(k * Math.PI) * 0.3; aL = aR = -Math.sin(k * Math.PI) * 2; }
    else if (s === "windup") {
      const k = Math.min(1, this.t / this.windupDur());
      glow.set(this.spec.glow).lerp(new THREE.Color("#ff3b2f"), k);
      if (this.attack === "slam") { aL = aR = -2.9 * Math.min(1, k * 1.6); lean = -0.35 * k; }
      else { crouch = 0.5 * k; aL = aR = 0.8 * k; lean = 0.2 * k; r.body.rotation.y = Math.sin(time * 40) * 0.04 * k; }
    } else if (s === "recover") {
      const k = Math.min(1, this.t / 0.15);
      if (this.attack === "slam") { aL = aR = -2.9 + 2.0 * k + 0.5; lean = 0.55 * k; crouch = 0.3; }
      else { crouch = 0.2; aL = aR = -0.6; }
      glow.set("#6b6f72");
    } else if (s === "stagger") { lean = -0.3 + Math.sin(this.t * 14) * 0.08; aL = 0.8; aR = -0.4; glow.set("#ffe36b"); }
    else if (s === "dying") { const k = Math.min(1, this.t / 2); lean = k * 1.4; crouch = k * 1.2; glow.set("#333333"); aL = aR = 1; }
    if (s !== "windup") r.body.rotation.y = 0;
    r.body.position.y = bodyY - crouch;
    r.body.rotation.x = lean;
    r.armL.rotation.x = aL;
    r.armR.rotation.x = aR;
    r.eye.color.copy(glow);
    r.core.color.copy(glow);
  }
}
