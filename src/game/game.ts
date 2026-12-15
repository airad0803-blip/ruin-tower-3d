import {branches,quests,task,trials,type Page,type Task} from './chronicle';
import {titans,relics,memories} from './titans';
import {beats,center,locks,seas,reward,titles} from './voyage';
import {Islands,seaBosses,inks,mirrorFace} from './islands';
import * as THREE from "three";
import { BOUNDS, CASTLE, HOME, REGIONS, RUINS, START, SWAMP_Y, TOWER, TOWN, WATER_Y, clamp, colorAt, groundH, inTown, regionAt, smooth, type RegionId } from "./terrain";
import { Physics, STEP_UP } from "./physics";
import type { Rig } from "./models";
import { uniform, armColors, defaultLook, makePlayer, type Look } from "./avatar";
import { Town, names, services, type ShopId } from "./town";
import { GEAR_NAME, HIDE_PRICE, POTION, WEAPON_PRICE, WOOD_PRICE, clothingPrice, damageCut, type Slot } from "./gear";
import { Input } from "./input";
import { attackMul, burden, maxEnergy, maxHealth, xpGoal, tools, orders, salvage } from './growth';
import { Fx } from "./fx";
import { buildWorld, type Tree, type World } from "./world";
import { Guardian, GOLEMS } from "./guardian";
import { clearSave, loadSave, writeSave, type SaveData } from "./save";
import {Arcadia,need,recipes} from './arcadia';
import { jobs, jobFor } from "./jobs";
import { WIND } from './terrain';
import { windstones } from './wind';
import { family, type Base, ELEMENT, RARITY, WEAPONS, W_ORDER, itemEffects, itemName, itemPower, makeWeaponModel, rollEffects, setBowDraw, type Swing, type WeaponDef, type WeaponItem, type WType } from "./weapons";
import { FP_SCALE, computePose, hang, newPose, reach } from "./pose";
import { Trail } from "./trail";
import { Motes, buildNature, wind } from "./nature";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { MobManager, type Mob, type Target as Foe } from "./mobs";
import { QUALITY, loadQuality, storeQuality, type QualityLevel } from "./quality";
import { waterTime } from "./water";
import { Loot, type Drop } from "./loot";
import { Arrows } from "./arrows";

export type Hud = {
  danger?:string;hp: number; objective: string;
  camp:number; reason:string; spot:string; failed:boolean; chapter:string; meters:number; bearing:number;
  maxHp:number; level:number; xp:number; points:number; climbing:boolean;
  job:string; ability:string; jobCd:number; buff:number; sprint:boolean; attackLabel:string;
  boss: number | null;
  dead: boolean; done: boolean; dodgeReady: boolean;
  weapon: { name: string; color: string; power: number; type: WType; rarity: number; off: boolean };
  bossName: string;
  region: { id: number; name: string; diff: string; color: string };
  hotbar: ({ uid: number; name: string; color: string; type: WType; rarity: number; off: boolean } | null)[];
  slot: number;
  main: WType | null;
  quality: QualityLevel;
  attackCd: number;
  skill: { name: string; cd: number; seconds: number };
  view: "1인칭" | "3인칭" | "쿼터뷰";
  bagNew: boolean;
  foe: { name: string; hp: number; elite: boolean } | null;
  stamina: number; tired: boolean; stamWarn: number;
  potions: number; armor: number; town: boolean;
};

export type BagItem = { uid: number; name: string; type: WType; typeName: string; rarity: number; color: string; power: number; desc: string; skill: string; skillDesc: string; equipped: boolean; isNew: boolean; effects: { tag: string; name: string; desc: string; color: string }[]; slot: number; main: boolean; off: boolean };

type Attack = { t: number; sw: Swing; combo: number; hits: Set<Foe>; tick: number; queued: boolean; fired: boolean; chain?: number; trees?: Set<Tree> };

/** how hard each weapon bites into a tree (3 = felled) */
const CHOP_POWER: Record<Base, number> = { sword: 1, greatsword: 1.5, dagger: 0.6, dual: 0.75, spear: 0.75, hammer: 1.5, bow: 0.5 };
/** weapons of a kind other than the main one hit this much */
export const OFF_MAIN = 0.5;
/** explored-map grid */
const EC = 8, EW = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / EC), EH = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / EC);
const MAP_W = BOUNDS.x1 - BOUNDS.x0, MAP_H = BOUNDS.z1 - BOUNDS.z0;
const FOG = { forest: new THREE.Color("#d4eef9"), swamp: new THREE.Color("#c3d6d0"), plateau: new THREE.Color("#f0dcc4"), snow: new THREE.Color("#e4ecf5") };

const MAX_HP = 100;
const josa = (w: string, withBatchim: string, without: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 ? withBatchim : without;
};
const CHOP: Swing = { dur: 0.36, a0: 0.08, a1: 0.18, dmg: 0, range: 0, arc: 1, style: "h", dir: 1 };
const FP_Z = 2.2;
const MAX_ST = 100, DODGE_ST = 25, SKILL_ST = 30;
const ZMAX = 26;

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1400);
  input: Input;
  phys = new Physics();
  world: World;
  guardian: Guardian;

  fx: Fx;
  save: SaveData;
  rig: Rig;
  sun: THREE.DirectionalLight;

  pos = new THREE.Vector3();
  vy = 0;
  grounded = true;
  facing = Math.PI;
  hp = MAX_HP;
  shakeOn=localStorage.getItem('shake')!=='off';
  crouch=0;
  get energy(){return maxEnergy(this.save.stats[4])}
  get maxHp(){return maxHealth(this.save.stats[0]);}
  private climbing=false;
  private rock=-1;
  private gain(amount:number){
    const s=this.save;
    s.xp+=amount;
    while(s.xp>=xpGoal(s.level)){
      s.xp-=xpGoal(s.level++);
      s.points+=5;
      const unlock=tools.find(t=>t.level===s.level);
      this.onToast(`레벨 ${s.level} · 능력치 +5점${unlock?' · '+unlock.name+' 해금':''}`, 'good');
    }
    this.markDirty();
  }
  invest(i:number){
    const s=this.save;
    if(!s.points || !Number.isInteger(i) || i<0 || i>=5||s.stats[i]>=50) return;
    s.stats[i]++; s.points--;
    if(i===0) this.hp+=5;if(i===4)this.stamina+=3;
    this.persist(); this.pushHud();
  }
  camYaw = 0;
  camPitch = 0.28;
  camDist = 7.5;
  private camDistNow = 7.5;
  private camArm = 1;
  private walkPhase = 0;
  private speedNow = 0;
  private attack: Attack | null = null;
  mobs: MobManager;
  loot: Loot;
  arrows: Arrows;
  paused = false;
  onBagKey: () => void = () => {};
  onMapKey: () => void = () => {};
  quality: QualityLevel = loadQuality();
  private region: RegionId = 0;
  private regionT = 0;
  private explored = new Uint8Array(EW * EH);
  private exploreT = 0;
  private mapBase: HTMLCanvasElement | null = null;
  private fogCanvas: HTMLCanvasElement | null = null;
  private fogDirty = true;
  private minimap: HTMLCanvasElement | null = null;
  private miniT = 0;
  private cullT = 0;
  private fogCol = FOG.forest.clone();
  private hemi!: THREE.HemisphereLight;
  private wdef: WeaponDef = WEAPONS.sword;
  private item: WeaponItem = { uid: 1, type: "sword", rarity: 0 };
  private skillCd = 0;
  private jobCd=0;
  private buff=0;
  private landing=false;
  private trap?:THREE.Mesh;
  private combatUntil=0;
  private sprint=false;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private motes!: Motes;
  private vm = new THREE.Group();
  private vmR = new THREE.Group();
  private vmL = new THREE.Group();
  private fpArmR = makeFpArm();
  private fpArmL = makeFpArm();
  private pose = newPose();
  private fpPose = newPose();
  private trail!: Trail;
  private bladeLen = 1;
  private bowTipY = 0.24;
  golems: Guardian[];
  private bossTargets: Foe[];

  private lastFoe: Mob | null = null;
  private lastFoeT = 0;
  stamina = MAX_ST;
  private stamDelay = 0;
  private tired = false;
  private stamWarn = 0;
  private warnT = 0;
  private events: { t: number; fn: () => void }[] = [];
  private waves: { g: THREE.Group; mat: THREE.MeshBasicMaterial; dir: THREE.Vector3; life: number; hits: Set<Foe>; dmg: number }[] = [];
  private burns = new Map<Foe, { t: number; tick: number; dps: number }>();
  private lastAtkEnd = -9;
  private dodge: { t: number; dx: number; dz: number } | null = null;
  private dodgeCd = 0;
  private chop: { t: number; tree: Tree; done: boolean } | null = null;
  private stun = 0;
  private knock = new THREE.Vector2();
  private invuln = 0;
  private lastHurt = -99;
  private dead = 0;
  private hitstop = 0;
  private slowmo = 0;
  private shakeAmt = 0;
  private cine = 0;
  private mistFade = -1;
  private arcGeos = new Map<number, THREE.ShapeGeometry>();
  private time = 0;
  private raf = 0;
  private last = 0;
  private hudT = 0;
  private hudJson = "";
  private saveT = 0;
  private dirty = false;
  private treeCheck = 0;
  private interactKind: "story" | "spot" | "tree" | "stone" | "chest" | "shop" | "wind" | null = null;
  private wind:ReturnType<typeof windstones>;
  private windIndex=-1;
  private interactShop: ShopId | null = null;
  arc:Arcadia;spot=-1;
  town: Town;
  /** a shopkeeper (or the lord) was talked to */
  onShop: (id: ShopId) => void = () => {};
  private interactTree: Tree | null = null;
  private v3 = new THREE.Vector3();
  private v3b = new THREE.Vector3();
  private v3c = new THREE.Vector3();

  constructor(
    private host: HTMLElement,
    layer: HTMLElement,
    joyBase: HTMLElement,
    joyKnob: HTMLElement,
    overlay: HTMLElement,
    private hurtEl: HTMLElement,
    private onHud: (h: Hud) => void,
    private onToast: (s: string, kind: string) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    const q = QUALITY[this.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.ratio));
    this.renderer.shadowMap.enabled = q.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);
    // soft studio reflections so metal weapons shine instead of looking black
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.7;
    pm.dispose();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.35, 1.05);
    this.bloom.enabled = q.bloom;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.input = new Input(layer, joyBase, joyKnob);

    const s = this.scene;
    s.fog = new THREE.Fog("#d4eef9", 70, q.fog);
    this.hemi = new THREE.HemisphereLight("#e6f6ff", "#7f9d58", 1.25);
    s.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff1d2", 2.4);
    this.sun.castShadow = q.shadows;
    this.sun.shadow.mapSize.set(q.shadow, q.shadow);
    this.sun.shadow.radius = 3;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -28;
    sc.right = sc.top = 28;
    sc.near = 1;
    sc.far = 120;
    this.sun.shadow.bias = -0.0008;
    s.add(this.sun, this.sun.target);

    this.save = loadSave();this.stamina=this.energy;
    this.hp=this.save.health??this.maxHp;
    this.world = buildWorld(s, this.phys, q);
    for(const [key,until] of Object.entries(this.save.mined)){
      if(until>Date.now())this.world.showRock(Number(key),false);
      else delete this.save.mined[key];
    }
    this.wind=windstones(s,this.save.stones);
    this.town = new Town(s, this.phys);
    this.arc=new Arcadia(s,this.phys,this.save);
    this.islands=new Islands(s,this.world.sky,this.phys);
    buildNature(s, q.grass);
    this.loadExplored();
    this.motes = new Motes(s);
    const now = Date.now();
    for (const t of this.world.trees) {
      const at = this.save.trees[t.id];
      if (at && now - at < 180000) this.fellNow(t);
    }
    this.fx = new Fx(s, overlay);this.fx.low=this.quality==='low';
    this.golems = [GOLEMS[0],...seaBosses,...titans].map((spec,i) => new Guardian(
      {
        scene: s,
        playerPos: this.pos,
        playerAirborne: () => this.pos.y - groundH(this.pos.x, this.pos.z) > 0.55,
        impact:(at,r,col)=>this.fx.impact(at,r,col),
        hurtPlayer: (d, f, k) => this.hurt(d, f, k),
        shake: (a) => (this.shakeAmt = Math.max(this.shakeAmt, a)),
        burst: (a, c, n, sp, sz) => this.fx.burst(a, c, n, sp, sz),
        toast: (t, k) => this.onToast(t, k ?? ""),
        onGuardianDefeated: () => this.guardianDefeated(i),
      },
      i>0||this.save.returns[i] > Date.now(), spec,
    ));
    this.guardian = this.golems[0];
    this.bossTargets = this.golems.map((g): Foe => ({
      get pos() { return g.pos; },
      get radius() { return g.radius; },
      height: 4.2*g.spec.scale,
      get alive() { return g.alive && g.rig.root.visible; },
      get open() { return g.state === "recover" || g.state === "stagger"; },
      boss: true,
      hit: (dmg, from) => { g.takeHit(dmg, from); },
    }));
    this.mobs = new MobManager({
      scene: s,
      phys: this.phys,
      playerPos: this.pos,
      playerDown: () => this.dead > 0,
      impact:(at,r,col)=>this.fx.impact(at,r,col),
        hurtPlayer: (d, f, k) => this.hurt(d, f, k),
      burst: (a, c, n, sp, sz) => this.fx.burst(a, c, n, sp, sz),
      onKill: (m) => this.mobKilled(m),
    });
    this.mobs.cull = q.cull * 0.7;
    this.loot = new Loot(s);
    this.arrows = new Arrows(s, this.phys);
    if (this.save.guardian) this.openSeal(true);
    if (this.save.chest) { this.openChestVisual(); this.world.mist.mesh.visible = false; }
    if (this.save.placed) this.world.homeCrystal.visible = true;

    this.rig = makePlayer(this.save.look ?? defaultLook(), this.save.gear);
    s.add(this.rig.root);
    this.paintFpArms();
    this.trail = new Trail(s);
    s.add(this.camera);
    this.camera.add(this.vm);
    this.vm.add(this.vmR, this.vmL, this.fpArmR.g, this.fpArmL.g);
    this.vm.visible = false;
    const vmLight = new THREE.PointLight("#fff6e0", 1.2, 3, 0);
    vmLight.position.set(0.3, 0.4, 0.2);
    this.vm.add(vmLight);
    this.camDist = this.camDistNow = clamp(this.save.zoom ?? 7.5, 0, ZMAX);
    if (this.camDist < FP_Z) this.camDist = this.camDistNow = 0;
    this.save.weapons.forEach(rollEffects);
    this.equip(this.save.equipped, true);

    const p = this.save.player;
    if (p && Number.isFinite(p.x) && p.y > -20) { this.pos.set(p.x, p.y, p.z); this.camYaw = p.yaw; }
    else this.pos.set(START.x, groundH(START.x, START.z), START.z);
    if(!this.save.island&&inTown(this.pos.x,this.pos.z)&&this.phys.inside(this.pos.x,this.pos.y+1,this.pos.z,.32))this.pos.set(0,groundH(0,-35),-35);
    if(this.save.island&&!p)this.land(this.save.island);
    this.syncVoyage();
    this.facing = this.camYaw + Math.PI;
    this.region = regionAt(this.pos.x, this.pos.z);

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(host);
    this.resize();
    this.onUnload = () => this.persist();
    addEventListener("pagehide", this.onUnload);
    document.addEventListener("visibilitychange", this.onUnload);
    this.disposeFns.push(() => ro.disconnect());
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private onUnload: () => void;
  private disposeFns: (() => void)[] = [];

  dispose() {
    this.persist();
    cancelAnimationFrame(this.raf);
    void this.sound?.close();this.input.dispose();
    removeEventListener("pagehide", this.onUnload);
    document.removeEventListener("visibilitychange", this.onUnload);
    this.disposeFns.forEach((f) => f());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  failedSave=false;
  private wiped = false;

  /** first launch: the player picks a common weapon to start with */
  get needsPick() { return !this.save.picked; }
  pickStart(type: WType) {
    const it: WeaponItem = { uid: 1, type, rarity: 0 };
    this.save.weapons = [it];
    this.save.nextUid = Math.max(this.save.nextUid, 2);
    this.save.picked = true;
    this.save.job = jobFor(type);
    this.save.main = type;uniform(this.rig,this.save.job,['','#cf5635','#668547','#9165cc'][this.save.tint]);
    this.save.hotbar = [1, null, null, null, null];
    this.equip(1, true);
    this.persist();
    this.pushHud();
  }

  /** first launch: the character maker comes before the weapon */
  get needsLook() { return !this.save.look; }
  get look(): Look { return this.save.look ?? defaultLook(); }
  setLook(l: Look) {
    this.save.look = { ...l, name: l.name.trim().slice(0, 10) || "모험가" };
    this.rebuildRig();
    if(this.beat?.boss===6&&this.golems[6].alive)mirrorFace(this.golems[6].rig,this.look);
    this.persist();
    this.pushHud();
  }

  /** swap the player model after the look or the clothes change */
  private rebuildRig() {
    const old = this.rig;
    this.scene.remove(old.root);
    old.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.rig = makePlayer(this.look, this.save.gear);
    this.rig.root.position.copy(old.root.position);
    this.rig.root.rotation.copy(old.root.rotation);
    this.scene.add(this.rig.root);
    this.equip(this.item.uid, true);
    this.paintFpArms();
  }

  private paintFpArms() {
    const c = armColors(this.look, this.save.gear);
    for (const a of [this.fpArmR, this.fpArmL]) {
      (a.fore.material as THREE.MeshLambertMaterial).color.set(c.fore);
      (a.hand.material as THREE.MeshLambertMaterial).color.set(c.skin);
      (a.sleeve.material as THREE.MeshLambertMaterial).color.set(c.sleeve);
      (a.bracer.material as THREE.MeshLambertMaterial).color.set(c.bracer);
    }
  }

  /** an older save picks its main weapon kind once */
  get needsMain() { return this.save.picked && this.save.job===null; }
  pickMain(type: WType) {
    this.save.job = jobFor(type);
    this.save.main = type;uniform(this.rig,this.save.job,['','#cf5635','#668547','#9165cc'][this.save.tint]);
    this.persist();
    this.pushHud();
  }
  ownedTypes() { return new Set(this.save.weapons.map((w) => w.type)); }

  setQuality(l: QualityLevel) {
    this.quality = l;this.fx.low=l==='low';
    storeQuality(l);
    const q = QUALITY[l];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.ratio));
    if (this.renderer.shadowMap.enabled !== q.shadows) {
      this.renderer.shadowMap.enabled = q.shadows;
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true));
      });
    }
    this.sun.castShadow = q.shadows;
    if (this.sun.shadow.mapSize.x !== q.shadow) {
      this.sun.shadow.mapSize.set(q.shadow, q.shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.bloom.enabled = q.bloom;
    this.mobs.cull = q.cull * 0.7;
    this.cullT = 0;
    this.resize();
    this.pushHud();
  }

  restart() {
    this.wiped = true;
    cancelAnimationFrame(this.raf);
    clearSave();
    removeEventListener("pagehide", this.onUnload);
    document.removeEventListener("visibilitychange", this.onUnload);
    location.reload();
  }


  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    // bloom at reduced resolution keeps it cheap on tablets
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private persist() {
    if (this.wiped) return;
    this.save.zoom = this.camDist;
    this.save.player = this.dead ? null : { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.camYaw };
    this.save.explored = this.encodeExplored();
    this.save.health=this.dead?this.maxHp:this.hp;
    const ok=writeSave(this.save);
    if(!ok&&!this.failedSave)this.onToast('저장하지 못했어요. 브라우저의 저장 공간과 권한을 확인해 주세요.','warn');
    this.failedSave=!ok;this.dirty=!ok;
  }

  private frozen=false;
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const real = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    this.hitstop -= real;
    this.slowmo -= real;
    const dt = real * (this.hitstop > 0 ? 0.04 : this.slowmo > 0 ? 0.35 : 1);
    if (this.paused) { this.input.pressed.clear(); this.input.look.dx = this.input.look.dy = 0; }
    else {
      this.time += dt;if(!document.hidden)this.save.played+=real;
      this.step(dt, real);
    }
    if(this.needsLook||this.needsPick)return;
    if(!this.paused||!this.frozen)this.composer.render();
    this.frozen=this.paused;
  };

  private step(dt: number, real: number) {
    const inp = this.input;
    inp.captureMouse=this.fp;
    if(!this.fp&&document.pointerLockElement)document.exitPointerLock();
    inp.update();
    // camera control
    if (this.cine > 0) {
      this.cine -= real;
      this.camYaw += Math.atan2(Math.sin(0 - this.camYaw), Math.cos(0 - this.camYaw)) * Math.min(1, real * 2.5);
      this.camPitch += (0.02 - this.camPitch) * Math.min(1, real * 2.5);
      inp.look.dx = inp.look.dy = 0;
    }
    const fp = this.fp;
    this.camYaw -= inp.look.dx * (fp ? 0.0042 : 0.0058);
    this.camPitch = clamp(this.camPitch + inp.look.dy * (fp ? 0.0036 : 0.0045), fp ? -1.35 : -0.4, fp ? 1.35 : 1.25);
    inp.look.dx = inp.look.dy = 0;
    if (inp.take("zoomIn")) inp.zoom -= this.camDist > 12 ? 3 : 1.5;
    if (inp.take("zoomOut")) inp.zoom += this.camDist >= 12 ? 3 : this.fp ? 3 : 1.5;
    if (inp.zoom) this.zoomBy(inp.zoom);
    inp.zoom = 0;
    if (inp.take("view")) this.cycleView();
    if (inp.take("bag")) this.onBagKey();
    if (inp.take("swap")) this.swapWeapon();
    if (inp.take("map")) this.onMapKey();

    this.fieldEvent(dt);this.actions();
    this.movePlayer(dt);
    this.golems.forEach((g,i) => {
      if(i&&g.state==='gone')return;
      if (!i&&!g.alive && this.save.returns[i] <= Date.now()) g.revive();
      g.update(dt, this.time);
    });

    const alarm=this.mobs.campAlarm;
    if(alarm?.parent&&alarm.position.distanceTo(this.pos)<2.6&&this.mobs.disarm()){this.save.flags.push(this.save.island);this.commit();this.onToast('경보 해제 · 이 섬의 지원 병력이 멈췄어요','good')}
    this.mobs.update(dt, this.camera);
    this.town.update(dt, this.pos, (who, line) => this.onToast(`${who} · ${line}`, "say"));
    this.arrows.update(dt, this.targets(), (t, dmg, at,item) => this.dealDamage(t, dmg, at, 0, 0.03,undefined,true,item), (at) => this.arrowTree(at));
    for(const drop of this.loot.drops) if(this.skipped.has(drop) && drop.pos.distanceTo(this.pos)>3) this.skipped.delete(drop);
    this.loot.update(dt, this.pos, (d) => this.pickUp(d));
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.jobCd=Math.max(0,this.jobCd-dt);
    this.buff=Math.max(0,this.buff-dt);
    if(this.landing && this.grounded){this.landing=false;this.pulse(this.pos,6,84);}
    if(this.trap){
      if(this.targets().some(t=>t.pos.distanceTo(this.trap!.position)<2+t.radius)){
        this.pulse(this.trap.position,4,65,6);this.buff=0;
      }
      if(!this.buff) this.clearTrap();
    }
    this.updateStamina(dt);
    this.updateEffects(dt);
    this.lastFoeT -= dt;
    this.updateTrees(dt);
    this.updateInteract();
    this.animatePlayer(dt);
    this.updateWorldFx(dt, real);
    if(this.arc.mode>=0)this.arc.aim(this.pos,this.camYaw);
    this.updateCamera(real);
    this.islands.animate(this.time);
    this.placeLabels();
    this.updateRegion(real);
    this.fx.update(real, this.camera, this.host.clientWidth, this.host.clientHeight);

    this.hurtEl.style.opacity = String(Math.max(0, parseFloat(this.hurtEl.style.opacity || "0") - real * 2.2));
    this.hudT -= real;
    if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); }
    this.saveT -= real;
    if ((this.dirty && this.saveT < 4.5) || this.saveT <= 0) { this.saveT = 5; this.persist(); }
  }

  private markDirty() {
    if (!this.dirty) { this.dirty = true; this.saveT = Math.min(this.saveT, 5); }
  }

  // ---------- actions ----------
  private actions() {
    const inp = this.input;
    if (this.dead > 0) { this.arc.select(-1);inp.pressed.clear(); return; }
    if(this.arc.mode>=0){
      if(inp.take('attack')){this.buildHere();inp.pressed.clear();return;}
      if(inp.pressed.size)this.arc.select(-1);
    }
      (["t1", "t2", "t3", "t4", "t5"] as const).forEach((k, i) => { if (inp.take(k)) this.selectSlot(i); });
      if (inp.take("attack")) {
        this.updateInteract();
        if(this.canUseAttack())this.doInteract();else this.startAttack();
      }
      if (inp.take("skill")) this.startSkill();
      if (inp.take('job')) this.useJob();
    if (inp.take("dodge")) this.startDodge();
    if (inp.take("jump") && this.grounded && this.stun <= 0 && !this.dodge && !this.steep()) { this.vy = 8.6; this.grounded = false; }
    if (inp.take("potion")) this.drinkPotion();
  }

  get fp() { return this.camDist < FP_Z && this.cine <= 0; }

  private zoomBy(d: number) {
    if (this.camDist < FP_Z) {
      if (d > 0.2) { this.camDist = 3.4; this.camPitch = clamp(this.camPitch, -0.4, 1.25); }
      return;
    }
    const n = this.camDist + d;
    if (n < FP_Z + 0.8) this.enterFp();
    else this.camDist = clamp(n, 3, ZMAX);
    this.markDirty();
  }

  private enterFp() {
    this.camDist = this.camDistNow = 0;
    this.camPitch = 0.05;
    this.markDirty();
  }

  cycleView() {
    if (this.fp) { this.camDist = 7.5; this.camPitch = 0.28; }
    else if (this.camDist < 12) { this.camDist = 18; this.camPitch = 0.95; }
    else this.enterFp();
    this.markDirty();
    this.pushHud();
  }

  zoom(dir: 1 | -1) { this.input.press(dir > 0 ? "zoomOut" : "zoomIn"); }

  private viewName(): Hud["view"] {
    return this.camDist < FP_Z ? "1인칭" : this.camDist >= 12 ? "쿼터뷰" : "3인칭";
  }

  private tlist: Foe[] = [];
  targets() {
    this.tlist.length = 0;
    for (const boss of this.bossTargets) if (boss.alive) this.tlist.push(boss);

    for (const m of this.mobs.list) if (m.alive) this.tlist.push(m);
    return this.tlist;
  }

  /** turn toward the best enemy in reach; prefers the stick direction */
  private faceTarget(range: number) {
    const d = this.moveDir();
    const want = d ? Math.atan2(d.x, d.z) : this.facing;
    let best: Foe | null = null, bestScore = 1e9;
    for (const t of this.targets()) {
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      if (dist > range + t.radius || Math.abs(t.pos.y - this.pos.y) > 4) continue;
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - want), Math.cos(Math.atan2(dx, dz) - want)));
      if (d && diff > 1.4) continue;
      const score = dist + diff * (range > 10 ? 8 : 2.5);
      if (score < bestScore) { bestScore = score; best = t; }
    }
    if (this.fp) return best && Math.abs(Math.atan2(Math.sin(Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z) - this.facing), Math.cos(Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z) - this.facing))) < 0.25 ? best : null;
    if (best) this.facing = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
    else if (d) this.facing = want;
    return best;
  }

  private canUseAttack(){
    if(this.arc.mode>=0||!this.interactKind||this.interactKind==='story'&&this.mission?.fight&&this.pending) return false;
    if(inTown(this.pos.x,this.pos.z)||this.interactKind==='story'&&this.mission)return true;
    const reach=this.wdef.combo[0].range;
    return !this.targets().some(t=>{
      const dx=t.pos.x-this.pos.x,dz=t.pos.z-this.pos.z,d=Math.hypot(dx,dz);
      if(Math.abs(t.pos.y-this.pos.y)>4||d>reach+t.radius)return false;
      if(d<6 || (!t.boss && (t as Mob).state!=='idle'))return true;
      return -(dx*Math.sin(this.camYaw)+dz*Math.cos(this.camYaw))>d*.988;
    });
  }

  private clearTrap(){
    if(!this.trap)return;
    this.scene.remove(this.trap);this.trap.geometry.dispose();
    (this.trap.material as THREE.Material).dispose(); this.trap=undefined;
  }

  private pulse(at:THREE.Vector3,radius:number,base:number,slow=0,kb=5,seen?:Set<Foe>){
    const color=this.job[6];
    this.fx.burst(at.clone().setY(at.y+.8),color,18,7,.18);
    for(const t of this.targets()){
      if(seen?.has(t)||t.pos.distanceTo(at)>radius+t.radius)continue;
      seen?.add(t);
      const damage=Math.round(base*attackMul(this.save.stats[1])*(1+.04*(this.save.level-1)));
      this.combatUntil=this.time+5;
      this.shakeAmt=Math.max(this.shakeAmt,.23);
      t.hit(damage,at,kb); if(slow)t.slow?.(slow);
      const head=t.pos.clone().setY(t.pos.y+t.height);
      if(this.save.job===3)this.fx.streak(head.clone().setY(head.y+5),t.pos,color,.12,.26);
      else if(this.save.job===13)this.fx.impact(t.pos,2,color);
      else if(slow)this.fx.streak(t.pos,head,color,.33,.52);
      else this.fx.burst(head,color,6,4,.12);
      this.fx.text(head,String(damage),'skill');
    }
  }

  private useJob(){
    if(this.jobCd>0||this.stun>0||this.dodge||this.chop||this.climbing||this.dead>0)return;
    const id=this.save.job;
    if(id===null || (id===11&&!this.grounded))return;
    this.fx.flourish(this.pos,this.job[6],this.facing,['dash','ice','guard','rain','blink','blink','dash','guard','song','eruption','guard','blink','dash','eruption'][id]);
    this.jobCd=this.job[5];
    this.fx.text(this.pos.clone().setY(this.pos.y+2.8),this.job[3],'skill');
    this.fx.burst(this.pos.clone().setY(this.pos.y+1),this.job[6],22,5,.16);
    switch(id){
      case 0: case 5: case 6:{
        const seen=new Set<Foe>();
        if(id===5)this.invuln=2;else this.faceTarget(10);
        const yaw=this.facing;
        for(let i=0;i<16;i++)this.later(.02*i,()=>{
          if(this.dead>0)return;
          this.moveH(Math.sin(yaw)*.45,Math.cos(yaw)*.45);
          if(i%3===0)this.pulse(this.pos,id===6?1.7:2.6,id===5?24:64,0,id===6?14:4,seen);
        });break;
      }
      case 1:this.pulse(this.pos,9,55,5);break;
      case 2:this.buff=6;break;
      case 3: case 13:{
        const at=(this.nearestFoe(32)?.pos??this.pos).clone();
        for(let i=0;i<(id===3?3:1);i++)this.later(.1+i*.32,()=>this.pulse(at,id===3?4:6,id===3?29:105));
        break;
      }
      case 4:{
        this.clearTrap();this.buff=8;
        this.trap=new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-1.5,-1.3],[0,-.24],[1.5,-1.3],[.24,0],[1.5,1.3],[0,.24],[-1.5,1.3],[-.24,0]].map(([x,y])=>new THREE.Vector2(x,y)))),new THREE.MeshBasicMaterial({color:this.job[6],side:THREE.DoubleSide}));
        this.trap.position.copy(this.pos);this.trap.position.y+=.12;this.trap.rotation.x=-Math.PI/2;
        this.scene.add(this.trap);break;
      }
      case 7:this.buff=3;this.pulse(this.pos,5,50,0,14);break;
      case 8:this.hp=Math.min(this.maxHp,this.hp+this.maxHp*.35);this.stamina=Math.min(this.energy,this.stamina+40);break;
      case 9:this.buff=8;break;
      case 10:this.buff=5;break;
      case 11:this.landing=true;this.grounded=false;this.vy=11;break;
      case 12:this.buff=7;break;
    }
  }

  private startAttack() {
    if (this.dodge || this.stun > 0 || this.chop) return;
    const a = this.attack, combo = this.wdef.combo;
    if (a) { if (a.combo >= 0 && a.t > a.sw.dur * 0.35) a.queued = true; return; }
    const next = this.time - this.lastAtkEnd < 0.35 && this.lastCombo < combo.length - 1 ? this.lastCombo + 1 : 0;
    this.beginSwing(combo[next], next);
  }
  private lastCombo = -1;

  private beginSwing(sw: Swing, combo: number) {
    this.attack = { t: 0, sw, combo, hits: new Set(), tick: 0, queued: false, fired: false };
    this.faceTarget(sw.style === "shot" ? sw.range : 7);
  }

  private nearestFoe(range: number, skip?: Set<Foe>) {
    let best: Foe | null = null, bd = range;
    for (const t of this.targets()) {
      if (skip?.has(t)) continue;
      const dd = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      if (dd < bd && Math.abs(t.pos.y - this.pos.y) < 3) { bd = dd; best = t; }
    }
    return best;
  }

  private blinkTo(best: Foe) {
    const dx = best.pos.x - this.pos.x, dz = best.pos.z - this.pos.z, dd = Math.hypot(dx, dz) || 1;
    const off = best.radius + 0.9;
    const nx = best.pos.x + (dx / dd) * off, nz = best.pos.z + (dz / dd) * off;
    this.fx.burst(this.pos.clone().setY(this.pos.y + 1), "#3a2a50", 14, 4, 0.2);
    if (Math.abs(groundH(nx, nz) - best.pos.y) < 1.5) this.pos.set(nx, Math.max(groundH(nx, nz), best.pos.y), nz);
    this.facing = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
    if (this.fp) this.camYaw = this.facing + Math.PI;
    this.fx.burst(this.pos.clone().setY(this.pos.y + 1), "#7a5ab8", 14, 4, 0.2);
  }

  private startSkill() {
    if (this.dodge || this.stun > 0 || this.chop || this.dead > 0) return;
    if (this.skillCd > 0) return;
    if (!this.spend(this.skillCost())) return;
    const w = this.wdef, L = this.legend;
    let sw = L && family(w.type)!==w.type ? {...w.skill,dmg:w.skill.dmg*1.4}:w.skill;
    if (sw.special === "blink") {
      const best = this.nearestFoe(11);
      if (best) this.blinkTo(best);
      else sw = { ...sw, lunge: 16, crit: 0.3 };
    }
    if (L && w.type === "greatsword") sw = { ...sw, range: sw.range * 1.45, pull: true };
    if (L && w.type === "dual") sw = { ...sw, move: 1.0 };

    this.skillCd = w.skillCd * (this.item.affix === "focus" ? 0.7 : 1);
    this.attack = { t: 0, sw, combo: -1, hits: new Set(), tick: 0, queued: false, fired: false, chain: 0 };
    if (sw.special !== "blink") this.faceTarget(sw.style === "shot" ? sw.range : sw.lunge ? 12 : 6);
    if(sw.style!=='shot')this.fx.flourish(this.pos,this.item.element?ELEMENT[this.item.element].color:this.job[6],this.facing,w.type);
    if (sw.special === "leap") { this.vy = 9.5; this.grounded = false; }
    this.fx.text(this.pos.clone().setY(this.pos.y + 2.6), L ? `${w.skillName} · 전설` : w.skillName, L ? "skill legend" : "skill");
    this.fx.burst(this.pos.clone().setY(this.pos.y + 1.2), RARITY[this.item.rarity].color, 12, 4, 0.12);
    if (L) this.legendStart(sw);
  }

  /** legendary powers that trigger later in the skill */
  private legendStart(sw: Swing) {
    const t = this.item.type;
    if (t === "sword") this.later(sw.a1 + 0.02, () => this.swordWave());
    if (t === "spear") this.later(sw.a1 + 0.06, () => this.lightning());
    if (t === "bow") { this.later(0.55, () => this.fireArrows(sw)); this.later(0.85, () => this.fireArrows(sw)); }
  }

  private later(t: number, fn: () => void) { this.events.push({ t, fn }); }

  private swordWave() {
    if (this.dead > 0) return;
    const col = RARITY[3].color;
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(this.arcGeo(1.0), mat);
    m.rotation.x = Math.PI / 2;
    m.scale.setScalar(2.2);
    const g = new THREE.Group();
    g.add(m);
    g.position.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
    g.rotation.y = this.facing;
    this.scene.add(g);
    this.waves.push({ g, mat, dir: new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)), life: 0.8, hits: new Set(), dmg: 46 });
  }

  private lightning() {
    if (this.dead > 0) return;
    const at = this.pos.clone().add(this.v3c.set(Math.sin(this.facing) * 1.5, 0, Math.cos(this.facing) * 1.5));
    at.y = groundH(at.x, at.z);
    this.fx.pillar(at, ELEMENT.shock.color, 14);
    this.fx.burst(at.clone().setY(at.y + 0.5), "#fff6a8", 20, 8, 0.16);
    this.shakeAmt = Math.max(this.shakeAmt, 0.6);
    this.areaHit(at, 4.5, 62, 7);
  }

  private aftershock(at: THREE.Vector3, r: number) {
    if (this.dead > 0) return;
    this.fx.burst(at.clone().setY(at.y + 0.3), "#e8dcc0", 14, 7, 0.2);
    this.shakeAmt = Math.max(this.shakeAmt, 0.45);
    this.areaHit(at, r, 40, 7);
  }

  private areaHit(at: THREE.Vector3, r: number, dmg: number, kb: number) {
    for (const t of this.targets()) {
      if (Math.hypot(t.pos.x - at.x, t.pos.z - at.z) > r + t.radius || Math.abs(t.pos.y - at.y) > 3) continue;
      this.dealDamage(t, dmg, t.pos.clone().setY(t.pos.y + Math.min(t.height * 0.6, 2.2)), kb, 0, at);
    }
  }

  private updateEffects(dt: number) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      e.t -= dt;
      if (e.t <= 0) { this.events.splice(i, 1); e.fn(); }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      w.g.position.addScaledVector(w.dir, 24 * dt);
      w.mat.opacity = Math.min(0.95, w.life * 2.5);
      const p = w.g.position;
      for (const t of this.targets()) {
        if (w.hits.has(t) || Math.hypot(t.pos.x - p.x, t.pos.z - p.z) > t.radius + 1.9 || p.y < t.pos.y - 1 || p.y > t.pos.y + t.height + 1) continue;
        w.hits.add(t);
        this.dealDamage(t, w.dmg, t.pos.clone().setY(t.pos.y + Math.min(t.height * 0.6, 2.2)), 6, 0, p);
      }
      if (w.life <= 0 || this.phys.inside(p.x, p.y, p.z, 0.05)) { this.scene.remove(w.g); w.mat.dispose(); this.waves.splice(i, 1); }
    }
    for (const [t, b] of this.burns) {
      b.t -= dt;
      b.tick -= dt;
      if (!t.alive || b.t <= 0) { this.burns.delete(t); continue; }
      if (b.tick <= 0) {
        b.tick = 0.5;
        t.hit(b.dps, t.pos, 0, true);
        const at = t.pos.clone().setY(t.pos.y + Math.min(t.height * 0.7, 2.4));
        this.fx.burst(at, ELEMENT.fire.color, 5, 2.5, 0.12);
        this.fx.text(at.setY(at.y + 0.6), String(b.dps), "burn");
      }
    }
  }


  private get legend() { return this.item.rarity >= 3; }

  /** pay stamina; false (with a warning) when there is not enough */
  private spend(cost: number) {
    if (this.tired || this.stamina < cost * 0.6) {
      this.stamWarn++;
      if (this.time - this.warnT > 0.8) { this.warnT = this.time; this.fx.text(this.pos.clone().setY(this.pos.y + 2.3), "기력 부족", "tired"); }
      this.pushHud();
      return false;
    }
    this.stamina = Math.max(0, this.stamina - cost);
    this.stamDelay = 1.0;
    if (this.stamina < 1) { this.tired = true; this.fx.text(this.pos.clone().setY(this.pos.y + 2.3), "기력 고갈!", "tired"); }
    return true;
  }

  private dodgeCost() { return DODGE_ST * (this.item.affix === "vigor" ? 0.75 : 1); }
  private skillCost() { return SKILL_ST * (this.item.affix === "focus" ? 0.7 : 1); }

  private updateStamina(dt: number) {
    this.stamDelay -= dt;
    if (this.stamDelay <= 0 && !this.dodge && !this.climbing) {
      const rate = 32 * (this.item.affix === "vigor" ? 1.4 : 1) * (this.tired ? 0.75 : 1) * (this.attack ? 0.5 : 1);
      this.stamina = Math.min(this.energy, this.stamina + rate * dt);
    }
    if (this.tired && this.stamina >= this.energy * 0.4) this.tired = false;
  }

  private startDodge() {
    if (this.dodge || this.dodgeCd > 0 || this.stun > 0 || this.chop) return;
    if (!this.spend(this.dodgeCost())) return;
    const d = this.moveDir();
    const ang = d ? Math.atan2(d.x, d.z) : this.fp ? this.facing + Math.PI : this.facing;
    if (!this.fp) this.facing = ang;
    this.dodge = { t: 0, dx: Math.sin(ang), dz: Math.cos(ang) };
    this.attack = null;
    this.fx.burst(this.pos.clone().setY(this.pos.y + 0.1), "#e8dcc0", 6, 3, 0.16);
  }

  private moveDir() {
    const m = this.input.move, mag = Math.hypot(m.x, m.y);
    if (mag < 0.15) return null;
    const s = Math.sin(this.camYaw), c = Math.cos(this.camYaw);
    // forward = (-s, -c), right = (c, -s)
    const x = m.x * c - m.y * s, z = -m.x * s - m.y * c;
    return { x, z, mag: Math.min(1, mag) };
  }

  private steep() {
    const x = this.pos.x, z = this.pos.z;
    if (this.pos.y - groundH(x, z) > 0.15) return null;
    const gx = (groundH(x + 0.35, z) - groundH(x - 0.35, z)) / 0.7, gz = (groundH(x, z + 0.35) - groundH(x, z - 0.35)) / 0.7;
    const g = Math.hypot(gx, gz);
    return g > 1.25 ? { x: -gx / g, z: -gz / g } : null;
  }

  // ---------- movement ----------
  private movePlayer(dt: number) {
    if (this.dead > 0) {
      this.dead -= dt;
      if (this.dead <= 0) this.respawn();
      return;
    }
    this.dodgeCd -= dt;
    this.invuln -= dt;
    this.stun -= dt;
    let vx = 0, vz = 0;
    const inWater = this.pos.y < WATER_Y - 0.15 || (this.region === 1 && this.pos.y < SWAMP_Y - 0.25);
    const d = this.moveDir();
    this.climbing=false; this.sprint=false;
    if(d && this.input.holdingJump && !this.dodge && !this.attack && !this.chop && this.stun<=0 && !this.tired){
      const x=this.pos.x+d.x*.55,z=this.pos.z+d.z*.55;
      const top=this.phys.climbTop(x,z,this.pos.y);
      if(Number.isFinite(top)){
        this.climbing=true;
        this.facing=Math.atan2(d.x,d.z);
        this.stamina=Math.max(0,this.stamina-dt*(this.save.tools.includes(2)?9:18));
        this.stamDelay=1;
        if(!this.stamina) this.tired=true;
        this.vy=0; this.grounded=false; this.speedNow=3;
        this.pos.y+=dt*3.7;
        if(this.pos.y>=top-.1){
          this.pos.y=top; this.moveH(d.x*.56,d.z*.56); this.grounded=true;
        }
        return;
      }
    }
    if (this.dodge) {
      const k = this.dodge.t / 0.42;
      const sp = 14 * (1 - k * 0.6);
      vx = this.dodge.dx * sp;
      vz = this.dodge.dz * sp;
      this.dodge.t += dt;
      if (this.dodge.t >= 0.42) { this.dodge = null; this.dodgeCd = this.wdef.dodgeCd; }
    } else if (this.stun > 0) {
      vx = this.knock.x;
      vz = this.knock.y;
      this.knock.multiplyScalar(Math.pow(0.02, dt));
    } else if (this.attack) {
      const a = this.attack, sw = a.sw;
      if (d) {
        const sp = 7 * d.mag * (sw.move ?? 0.25) * (inWater ? 0.55 : 1);
        vx = d.x * sp;
        vz = d.z * sp;
        if ((sw.move ?? 0) >= 0.5 && !this.fp && sw.style !== "shot") {
          const target = Math.atan2(d.x, d.z);
          this.facing += Math.atan2(Math.sin(target - this.facing), Math.cos(target - this.facing)) * Math.min(1, dt * 8);
        }
      }
      if (sw.lunge && a.t < sw.a1) {
        const dash = sw.lunge >= 12;
        let k = dash ? 1 : 1 - a.t / sw.a1;
        if (!dash) for (const t of this.targets()) {
          const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
          if (Math.hypot(dx, dz) < t.radius + 1.3 && Math.cos(Math.atan2(dx, dz) - this.facing) > 0.5) { k = 0; break; }
        }
        vx += Math.sin(this.facing) * sw.lunge * k;
        vz += Math.cos(this.facing) * sw.lunge * k;
      }
      if (sw.special === "leap" && !this.grounded) { vx += Math.sin(this.facing) * 4; vz += Math.cos(this.facing) * 4; }
    } else if (d) {
      let sp = 7 * d.mag * (inWater ? 0.55 : 1);
      if(this.input.running && this.grounded && !this.chop){
        this.sprint=true;sp*=1.6;
      }
      if(this.buff>0&&this.save.job===12)sp*=1.6;
      if (this.chop) sp = 0;
      vx = d.x * sp;
      vz = d.z * sp;
      if (!this.chop && !this.fp) {
        const target = Math.atan2(d.x, d.z);
        const diff = Math.atan2(Math.sin(target - this.facing), Math.cos(target - this.facing));
        this.facing += diff * Math.min(1, dt * 14);
      }
    }
    if (this.fp && !this.dodge && !(this.attack?.sw.special === "blink")) this.facing = this.camYaw + Math.PI;
    const st = this.steep();
    if (st && !this.dodge) { vx = vx * 0.3 + st.x * 7; vz = vz * 0.3 + st.z * 7; }
    if(!this.dodge){const factor=burden(this.save).speed; vx*=factor; vz*=factor;}
    this.speedNow = Math.hypot(vx, vz);

    const n = 3;
    for (let i = 0; i < n; i++) this.moveH((vx * dt) / n, (vz * dt) / n);

    // vertical
    this.vy -= 26 * dt;
    const feetNew = this.pos.y + this.vy * dt;
    const reach = this.vy <= 0 ? STEP_UP : 0.05;
    const sup = Math.max(groundH(this.pos.x, this.pos.z), this.phys.support(this.pos.x, this.pos.z, this.pos.y, reach));
    if (feetNew <= sup) {
      if (!this.grounded && this.vy < -14) { this.shakeAmt = Math.max(this.shakeAmt, 0.25); this.fx.burst(this.pos.clone(), "#e8dcc0", 8, 4, 0.18); }
      this.pos.y = sup;
      this.vy = 0;
      this.grounded = true;
    } else if (this.grounded && this.vy <= 0 && this.pos.y - sup < 0.4) {
      this.pos.y = sup;
      this.vy = 0;
    } else {
      this.pos.y = feetNew;
      this.grounded = false;
    }
    if (this.pos.y < -30) { this.onToast("길을 잃어서 모닥불로 돌아왔어요", ""); this.respawn(true); }
  }

  private moveH(dx: number, dz: number) {
    const p = this.pos;
    const ok = (nx: number, nz: number) => {
      const t = groundH(nx, nz), rise = t - p.y;
      if (rise > STEP_UP) return false;
      const onTerrain = p.y - groundH(p.x, p.z) < 0.15;
      if (this.grounded && onTerrain && rise > Math.hypot(nx - p.x, nz - p.z) * 1.15 + 0.03) return false;
      return true;
    };
    if (ok(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; }
    else if (ok(p.x + dx, p.z)) p.x += dx;
    else if (ok(p.x, p.z + dz)) p.z += dz;
    const q = { x: p.x, z: p.z };
    this.phys.pushOut(q, p.y, 1.8, 0.4);
    const dashing = !!this.dodge || (this.attack?.sw.lunge ?? 0) >= 12;
    if (!dashing) for (const t of this.targets()) {
      const ex = q.x - t.pos.x, ez = q.z - t.pos.z, ed = Math.hypot(ex, ez), m = t.radius + 0.4;
      if (ed < m && ed > 1e-4 && Math.abs(t.pos.y - p.y) < 2) { q.x = t.pos.x + (ex / ed) * m; q.z = t.pos.z + (ez / ed) * m; }
    }
    if (groundH(q.x, q.z) - p.y <= STEP_UP) { p.x = q.x; p.z = q.z; }
    if(this.save.island){
      const cx=center(this.save.island),r=Math.hypot(p.x-cx,p.z);
      if(r>54){p.x=cx+(p.x-cx)*54/r;p.z*=54/r;}return;
    }
    p.x = clamp(p.x, BOUNDS.x0, BOUNDS.x1);
    p.z = clamp(p.z, BOUNDS.z0, BOUNDS.z1);
  }

  private respawn(silent = false) {
    this.clearTrap();this.buff=0;this.landing=false;this.input.runToggle=false;
    if(this.save.island)this.land(this.save.island);else this.pos.set(HOME.x + 1.5, groundH(HOME.x + 1.5, HOME.z - 2.5), HOME.z - 2.5);
    const id=this.save.island;
    if(id>=6&&this.save.side[id-6]&&!this.save.skins.includes(id+1)){
      const j=this.save.side[id-6]-1,[dx,z]=[[[-7,31],[0,14],[0,1]],[[0,30],[-9,13],[9,3],[0,1]],[[0,29],[-14,11],[14,-4]]][id-6][j];
      const x=center(id)+dx;this.pos.set(x,groundH(x,z)+.1,z);
    }
    this.vy = 0;
    this.hp = this.maxHp;
    this.stamina = this.energy;
    this.tired = false;
    this.burns.clear();
    this.dead = 0;
    this.stun = 0;
    this.attack = this.dodge = this.chop = null;
    this.invuln = 1.5;
    this.camYaw = 0;
    this.golems.forEach(g=>g.reset());

    this.mobs.calm();
    if (!silent) this.onToast("안전한 곳에서 다시 일어났어요. 재료는 그대로예요", "");
    this.markDirty();
  }

  hurt(dmg: number, from: THREE.Vector3, _kind: string) {
    if (this.dead > 0||inTown(this.pos.x,this.pos.z)||Math.hypot(this.pos.x-center(this.save.island),this.pos.z-44)<10) return;
    const head = this.pos.clone().setY(this.pos.y + 2);
    if (this.dodge && this.dodge.t > 0.03 && this.dodge.t < 0.36) {
      this.fx.text(head, "회피!", "dodge");
      this.slowmo = 0.35;
      this.fx.burst(this.pos.clone().setY(this.pos.y + 1), "#8ff3ff", 12, 5, 0.12);
      return;
    }
    if (this.invuln > 0) return;
    if (this.legend && this.item.type === "dual" && this.attack?.combo === -1) {
      this.fx.burst(this.pos.clone().setY(this.pos.y + 1.2), RARITY[3].color, 8, 4, 0.12);
      return;
    }
    if(this.buff>0){
      if(this.save.job===2||this.save.job===7)dmg*=.25;
      if(this.save.job===10){this.pulse(this.pos,6,dmg);dmg*=.5;}
    }
    dmg = Math.max(1, Math.round(dmg * (1 - damageCut(this.save.gear))));
    this.hp = Math.max(0, this.hp - dmg);
    this.lastHurt = this.time;
    const light = _kind === "light";
    this.invuln = light ? 0.6 : 0.9;
    this.stun = light ? 0.22 : 0.35;
    this.attack = null;
    this.chop = null;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, dd = Math.hypot(dx, dz) || 1, kn = light ? 5 : 9;
    this.knock.set((dx / dd) * kn, (dz / dd) * kn);
    this.vy = light ? 3.5 : 5.5;
    this.grounded = false;
    this.shakeAmt = Math.max(this.shakeAmt, light ? 0.35 : 0.7);
    this.hitstop = light ? 0.04 : 0.08;
    this.hurtEl.style.opacity = "1";
    this.fx.text(head, `-${dmg}`, "hurt");
    this.fx.burst(this.pos.clone().setY(this.pos.y + 1.1), "#ff5a4d", 12, 6, 0.14);
    if (this.hp <= 0) {
      this.dead = 2.6;
      this.onToast("쓰러졌어요… 안전한 곳에서 다시 일어나요", "warn");
    }
  }

  // ---------- combat / interact ----------
  private updateAttack(dt: number) {
    const a = this.attack;
    if (!a) return;
    const sw = a.sw;
    a.t += dt * this.attackSpeed;
    if (sw.style === "shot") {
      if (!a.fired && a.t >= sw.a0) { a.fired = true; this.fireArrows(sw); }
    } else if (sw.special === "leap") {
      if (!a.fired && a.t >= sw.a0 * 0.5 && (this.grounded || a.t > sw.a1 + 0.3)) {
        a.fired = true;
        a.t = Math.max(a.t, sw.a0);
        this.meleeHits(sw, a);
        this.slamFx();
        if (this.legend && a.combo < 0) {
          const at = this.pos.clone();
          this.later(0.35, () => this.aftershock(at, 7.5));
          this.later(0.7, () => this.aftershock(at, 9.5));
        }
      }
    } else if (a.t >= sw.a0 && a.t <= sw.a1 + 0.02) {
      if (sw.tick) {
        a.tick -= dt;
        if (a.tick <= 0) { a.tick = sw.tick; a.hits.clear(); this.meleeHits(sw, a); }
      } else this.meleeHits(sw, a);
      if (sw.style === "slam" && !a.fired) { a.fired = true; this.slamFx(); }
    }
    if (a.t >= sw.dur) {
      if (a.combo >= 0) { this.lastAtkEnd = this.time; this.lastCombo = a.combo; }
      if (a.combo < 0 && sw.special === "blink" && this.legend && (a.chain ?? 0) < 2) {
        const next = this.nearestFoe(12, a.hits);
        if (next) {
          this.blinkTo(next);
          this.attack = { t: 0, sw, combo: -1, hits: new Set(a.hits), tick: 0, queued: false, fired: false, chain: (a.chain ?? 0) + 1 };
          this.fx.text(this.pos.clone().setY(this.pos.y + 2.6), "연쇄!", "skill legend");
          return;
        }
      }
      const combo = this.wdef.combo;
      if (a.queued && a.combo >= 0 && a.combo < combo.length - 1) this.beginSwing(combo[a.combo + 1], a.combo + 1);
      else this.attack = null;
    }
  }

  private slamFx() {
    const at = this.pos.clone().add(this.v3c.set(Math.sin(this.facing) * 1.4, 0.1, Math.cos(this.facing) * 1.4));
    this.fx.burst(at, "#e8dcc0", 18, 7, 0.22);
    this.fx.burst(at, RARITY[this.item.rarity].color, 10, 5, 0.14);
    this.shakeAmt = Math.max(this.shakeAmt, 0.55);
  }

  private meleeHits(sw: Swing, a: Attack) {
    let any = false;
    for (const t of this.targets()) {
      if (a.hits.has(t)) continue;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      if (dist > sw.range + t.radius) continue;
      const dy = t.pos.y - this.pos.y;
      if (dy > 2.5 || dy < -(t.height + 0.5)) continue;
      if (sw.arc < 3) {
        const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - this.facing), Math.cos(Math.atan2(dx, dz) - this.facing)));
        // close enemies count even a bit outside the arc
        if (diff > sw.arc + (dist < t.radius + 0.8 ? 0.6 : 0)) continue;
      }
      a.hits.add(t);
      any = true;
      const at = t.pos.clone().setY(t.pos.y + Math.min(t.height * 0.6, 2.2)).lerp(this.v3b.set(this.pos.x, t.pos.y + 1, this.pos.z), 0.3);
      const from = sw.pull ? this.v3c.set(t.pos.x * 2 - this.pos.x, t.pos.y, t.pos.z * 2 - this.pos.z) : undefined;
      this.dealDamage(t, sw.dmg , at, sw.pull ? 5 : sw.kb ?? 2.5, sw.crit ?? 0, from);
    }
    // attacks fell trees too
    const felled = (a.trees ??= new Set());
    for (const tr of this.world.trees) {
      if (tr.down || felled.has(tr)) continue;
      const dx = tr.x - this.pos.x, dz = tr.z - this.pos.z, dist = Math.hypot(dx, dz);
      if (dist > sw.range + tr.col.r * 0.6 || Math.abs(tr.mesh.position.y - this.pos.y) > 2.5) continue;
      if (sw.arc < 3 && Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - this.facing), Math.cos(Math.atan2(dx, dz) - this.facing))) > sw.arc + (dist < 1.4 ? 0.6 : 0)) continue;
      felled.add(tr);
      this.chopHit(tr, CHOP_POWER[family(this.item.type)] * (a.combo < 0 ? 1.5 : 1));
    }
    if (any) {
      const heavy = a.combo === this.wdef.combo.length - 1 || a.combo < 0;
      this.hitstop = Math.max(this.hitstop, this.wdef.weight * (heavy ? 1.5 : 1) * (sw.tick ? 0.5 : 1));
      this.tone(158,.1,.052);this.shakeAmt = Math.max(this.shakeAmt, Math.min(0.7, this.wdef.weight * (heavy ? 4.5 : 3)));
    }
  }

  private dealDamage(t: Foe, base: number, at: THREE.Vector3, kb: number, critBonus: number, from?: THREE.Vector3, proc = true,it=this.item) {
    this.combatUntil=this.time+5;
    if(this.buff>0&&this.save.job===9&&proc)base*=1.5;
    const crit = t.open || Math.random() < 0.12 + critBonus + (it.affix === "crit" ? 0.15 : 0);
    const mul=this.trained(it.type)?1:OFF_MAIN;
    const dmg = Math.max(1, Math.round(base * attackMul(this.save.stats[1]) * RARITY[it.rarity].mult * mul * (crit ? 1.6 : 1) * (0.92 + Math.random() * 0.16)));
    t.hit(dmg, from ?? this.pos, kb);
    this.fx.burst(at, crit ? "#ffd23f" : "#fff6d8", crit ? 10 : 6, crit ? 8 : 6, 0.12);
    this.fx.text(at.clone().setY(at.y + 0.8 + Math.random() * 0.5), crit ? `${dmg}!` : String(dmg), crit ? "crit" : "dmg");
    if (!t.boss) { this.lastFoe = t as Mob; this.lastFoeT = 4; }
    if (it.affix === "vamp" && this.dead <= 0 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dmg * 0.05);
    if (!proc || !it.element) return;
    if (it.element === "fire") {
      const b = this.burns.get(t);
      const dps = Math.max(2, Math.round(4 * RARITY[it.rarity].mult * mul));
      if (b) b.t = 3; else this.burns.set(t, { t: 3, tick: 0.5, dps });
    } else if (it.element === "frost") {
      t.slow?.(2.5);
      this.fx.burst(at, ELEMENT.frost.color, 5, 3, 0.1);
    } else if (it.element === "shock" && Math.random() < 0.3) {
      let n = 0;
      const near = this.targets().filter((o) => o !== t && Math.hypot(o.pos.x - t.pos.x, o.pos.z - t.pos.z) < 7).sort((a, b) => a.pos.distanceToSquared(t.pos) - b.pos.distanceToSquared(t.pos));
      for (const o of near) {
        if (n++ >= 2) break;
        const to = o.pos.clone().setY(o.pos.y + Math.min(o.height * 0.6, 2.2));
        this.fx.bolt(at, to, ELEMENT.shock.color);
        this.dealDamage(o, base * 0.5, to, 1, 0, t.pos, false,it);
      }
    }
  }


  private fireArrows(sw: Swing) {
    const n = sw.arrows ?? 1, spread = sw.spread ?? 0;
    const from = this.v3b.set(this.pos.x + Math.sin(this.facing) * 0.6, this.pos.y + 1.45, this.pos.z + Math.cos(this.facing) * 0.6);
    const dir = new THREE.Vector3();
    if (this.fp) {
      this.camera.getWorldDirection(dir);
      from.copy(this.camera.position).addScaledVector(dir, 0.6).setY(this.camera.position.y - 0.15);
    } else {
      const t = this.faceTarget(sw.range);
      if (t) dir.set(t.pos.x, t.pos.y + Math.min(t.height * 0.55, 2), t.pos.z).sub(from).normalize();
      else dir.set(Math.sin(this.facing), 0.03, Math.cos(this.facing)).normalize();
    }
    const col = RARITY[this.item.rarity].color;
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const d = dir.clone();
      if (n > 1) d.applyAxisAngle(up, (i / (n - 1) - 0.5) * spread);
      this.arrows.fire(from, d, 46, sw.range, sw.dmg , !!sw.pierce, col,this.item);
    }
    const type=this.item.type;
    if(this.wdef.hand==='launcher'){
      const holder=this.fp?this.vmR:this.rig.wR;
      const tip=holder.localToWorld(new THREE.Vector3(0,0,1.03));
      this.fx.streak(tip,tip.clone().addScaledVector(dir,type==='cannon'?1.3:.78),'#fff2a3',type==='cannon'?.34:.14,.105);
      this.fx.burst(tip,'#ffb450',type==='cannon'?16:8,4,.072,4,.16);
    }else if(type==='book'||type==='staff'||type==='harp')this.fx.flourish(from,this.job[6],this.facing,type);
    else this.fx.streak(from,from.clone().addScaledVector(dir,1.7),'#d7fff1',.044,.11);
  }

  commit(){this.pushHud();this.persist();}
  buildHere(){
    if(this.arc.mode<0)return;
    const err=this.travelBlock()||this.arc.place(this.pos,this.camYaw);
    if(err)this.onToast(err,'warn');else{this.onToast('야영지를 정리했어요','good');this.commit();}
  }
  craft(i:number){
    const s=this.save,r=recipes[i];if(!r||need(s,i))return;
    s.herbs-=r.herbs;s.stone-=r.stone;s.wood-=r.wood;s.hides[0]-=r.hide;
    if(i===0)s.potions++;else s.tools.push(i-1);
    this.commit();
  }
  enhance(uid:number){
    const s=this.save,it=s.weapons.find(w=>w.uid===uid);
    if(!it||!this.atShop('smith')||it.rarity>=3)return '강화할 수 없어요';
    const n=it.rarity+1;
    if(s.gold<n*20||s.stone<n*3||s.hides[0]<n)return '골드와 돌, 가죽을 확인해 주세요';
    s.gold-=n*20;s.stone-=n*3;s.hides[0]-=n;it.rarity=n;rollEffects(it);
    if(uid===s.equipped)this.equip(uid,true);this.commit();return null;
  }
  private islands:Islands;
  onStory:(index:number)=>void=()=>{};
  onPage:(data:Page)=>void=()=>{};
  private wave:Mob[]=[];private waveId=-1;
  private echoTimer=0; private foot=0;private sound?:AudioContext;
  private tone(freq:number,duration:number,volume:number){
    if(!window.AudioContext||!navigator.userActivation?.hasBeenActive)return;
    const ctx=this.sound??=new AudioContext();if(ctx.state!=='running')return;
    const source=ctx.createOscillator(),gain=ctx.createGain();source.type='triangle';source.frequency.setValueAtTime(freq,ctx.currentTime);source.frequency.exponentialRampToValueAtTime(freq*.31,ctx.currentTime+duration);gain.gain.value=volume;gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+duration);source.connect(gain).connect(ctx.destination);source.start();source.stop(ctx.currentTime+duration);
  }
  get mission(){return task(this.save)}
  get beat():import('./voyage').Beat|undefined{
    const s=this.save,b=this.mission;if(b)return b;
    if(s.island>=6&&!s.skins.includes(s.island+1)){
      const spec=titans[s.island-6];return {island:s.island,task:spec.name+' 처치',boss:s.island+1,prop:'boss',ch:s.chapter,text:'',x:spec.arena.x,z:spec.arena.z};
    }
    return s.chapter>=2?beats[s.voyage]:undefined;
  }
  trackSide(i:number){this.save.route=i+1;this.guide=null;this.tracking=null;this.syncVoyage();this.commit()}
  get pending(){return this.waveId===this.save.saga?this.wave.filter(m=>m.alive).length:0}
  private fieldEvent(dt:number){
    const s=this.save,b=this.mission,p=this.pos;
    if(this.dead>0)return;
    if(b?.fight&&b.island===s.island&&this.waveId!==s.saga&&Math.hypot(b.x-p.x,b.z-p.z)<10){
      this.waveId=s.saga;this.wave=this.mobs.challenge(b.x,b.z,Math.max(1,b.ch),3+Math.floor(b.ch/4));this.onToast('포위망을 뚫으세요 · '+this.wave.length+'마리','warn');
    }
    if(s.island>=6&&!s.skins.includes(s.island+1)){
      if(this.echoTimer<=0&&(s.island===7||s.island===8&&p.z<26&&p.z>-9||s.island===6&&p.z<36&&p.z>-17)){this.tone(114,1.23,.12);if(s.island===7)this.echoTimer=7}
      this.echoTimer-=dt;
      const u=p.x-center(s.island);
      if(s.island===6&&this.echoTimer<=0&&p.z<36&&p.z>-17){
        this.echoTimer=6;this.onToast('고룡의 숨결 · 바위 곁으로 피하세요','warn');
      }
      if(s.island===6&&p.z<36&&p.z>-17&&this.echoTimer<=3.5&&this.echoTimer>3.5-dt){
        for(let j=-6;j<=6;j++)this.fx.burst(new THREE.Vector3(center(6)+j,p.y,p.z),'#ff7a39',14,6,.38);
        if(Math.abs(u)<7&&this.grounded)this.hurt(18,p.clone().setZ(p.z-2),'heavy');
      }
      if(b&&s.island===7&&b.stage>0&&p.z<30&&p.z>-12&&Math.abs(u)>14){const last=[0,0,-9,9][b.stage],z=[44,31,13,3][b.stage];p.set(center(7)+last,groundH(center(7)+last,z)+.15,z);this.onToast('거인의 등에서 떨어졌어요 · 마지막 봉인으로 복귀','')}
      if(s.island===8&&p.z<26&&p.z>-9&&this.echoTimer<=0){this.echoTimer=5;this.fx.impact(p.clone(),3,'#b494ff');if(this.grounded&&Math.abs(u)<6)this.hurt(17,p.clone().setX(p.x-1),'heavy')}
    }
  }
  private dispatch(b:Task){
    const s=this.save,i=Math.floor(s.saga/3),q=quests[i],j=b.stage;
    if(b.fight&&this.pending){this.onToast(`남은 적 ${this.pending}마리`,'warn');return}
    if(j===1&&(b.kind==='side'||b.kind==='quest'&&i%4===3)){
      const side=b.kind==='side',seed=side?50+2*b.island:i,total=side?3:2;
      const passage=(depth:number)=>{
        const flag=1000+seed*4+depth;
        if(depth===total){this.dispatch(b);return}
        if(s.flags.includes(flag)){passage(depth+1);return}
        this.onPage({title:b.title,who:'',body:'',passage:{seed,depth,advance:()=>{
          if(s.flags.includes(flag))return;
          s.flags.push(flag);this.commit();passage(depth+1);
        }}});
      };
      if(!s.flags.includes(1000+seed*4+total-1)){passage(0);return}
    }
    if(b.kind==='trial'){
      const k=s.island-6;s.side[k]=j+1;if(j+1===trials[k].length&&!s.paths.includes(s.island))s.paths.push(s.island);
      if(k===0&&j===1){this.vy=16;this.grounded=false;this.pos.z-=6}
      if(k===1&&j===0){this.pos.z=28;this.pos.y=groundH(this.pos.x,28)+.2}
      this.syncVoyage();this.commit();this.onPage({title:b.title,who:'유나',body:[['날개가 해를 가리면 바위 뒤로 숨어요. 협곡 가운데는 숨결이 지나가요.','절벽 틈으로 뜨거운 바람이 솟아요. 북쪽으로 몸을 기울여요!','능선이 갈라져요! 날개를 펼치면 옆으로 뛰어요.'],['거인이 무릎을 꿇었어요. 등이 움직여요. 양쪽 봉인을 풀어야 해요.','왼쪽 팔이 멎었어요. 오른쪽 어깨로 건너가요.','바위가 아니라 심장 소리였어. 정수리에 손을 얹어 봐요.','저 돌 틈에 집이 보여요. 거인이 품고 온 마을이에요.'],['빛이 닿은 발판을 따라가요. 꼬리가 지나갈 때는 뛰어요.','달의 그림자가 움직여요. 가운데 길은 피해요.','별 셋이 이어졌어요. 고리가 열려요!']][k][j]});return;
    }
    if(b.kind==='side'){
      const a=branches[b.island];
      if(j===1&&!s.flags.includes(100+b.island)){
        this.onPage({title:b.title,puzzle:50+2*b.island,who:a[1],body:a[5],options:['단서 복원'],submit:()=>{s.flags.push(100+b.island);s.sideStep[b.island]=2;this.syncVoyage();this.commit();return ''}});return;
      }
      s.sideStep[b.island]=j+1;
      if(j===2){s.route=0;s.gold+=170;this.gain(180);s.paths.push(b.island)}
      this.syncVoyage();this.commit();this.onPage({title:b.title,who:a[1],body:j===0?a[2]:j===1?'한쪽에 익숙한 갈매기 표식이 있어요. '+a[5]+'까지 부탁해요.':a[6]+' · 지름길 개방 · 170골드'});return;
    }
    const cursor=s.saga,reverse=i%4===2||i%3===0;
    const finish=(choice=0)=>{
      if(cursor!==s.saga)return '';
      if(j===1){if(i!==8&&!b.fight&&choice!==Number(reverse))return '단서를 다시 살펴보세요. '+q.hint;
        s.answers[i]=i===8?choice:1;for(const m of this.wave)m.respawnT=Infinity;this.wave=[];}
      s.saga++;this.interactKind=null;
      if(j===2){s.gold+=30+q.ch*4;s.potions=Math.min(POTION.max,s.potions+1);this.gain(35+q.ch*4)}
      this.syncVoyage();this.commit();return '';
    };
    if(j===1&&!b.fight){this.onPage({puzzle:i===8?undefined:i,title:b.title,who:q.who,body:q.hint,options:reverse?[q.other,q.correct]:[q.correct,q.other],submit:finish});return}
    finish();const result=i===8?(s.answers[8]===1?'소라를 먼저 꺼냈다. 유나가 북쪽에서 보낸 흰 깃발을 건네받았다.':'이든을 먼저 꺼냈다. 귀향호가 북쪽으로 향하는 것을 보았다고 한다.'):q.end;
    this.onPage({title:b.title,who:q.who,body:j===0?q.opening+'\n'+q.hint:j===1?'길이 열렸어요. '+q.tasks[2]+'까지 같이 가요.':result+`\n완료 · ${30+q.ch*4}골드 · 경험치 ${35+q.ch*4} · 회복약 1개`});
  }
  shortcut(){const id=this.save.island;if(!this.save.paths.includes(id)||this.travelBlock())return false;
    const x=center(id)+(id>=6?0:id?-25:-22),z=id>=6?0:id?-16:19;this.pos.set(x,groundH(x,z)+.2,z);this.invuln=2;this.commit();return true}

  get storyPoint(){const b=this.beat;return b?.npc?this.resident(b.npc):b;}
  private syncVoyage(){
    this.mobs.enter(this.save.island);if(this.save.flags.includes(this.save.island))this.mobs.disarm();this.islands.sync(this.save,this.storyPoint);
    const n=this.beat?.boss;
    if(n&&this.beat?.island===this.save.island&&this.golems[n].state==='gone'){
      if(n===6)mirrorFace(this.golems[n].rig,this.look);
      this.golems[n].revive();
    }
  }
  private advance(n:number,choice?:1|2){
    const s=this.save,b=this.beat;
    if(!b||s.voyage!==n||b.island!==s.island||b.prop==='choice'&&!choice)return;
    if(choice)s.ending=choice;
    if(!n)s.clue=true;
    s.voyage++;this.guide=null;this.tracking=null;this.interactKind=null;
    const next=beats[s.voyage];
    if(next?.ch!==b.ch){
      s.chapter=b.ch+1;
      const {gold,xp}=reward(b.ch);s.gold+=gold;this.gain(xp);
      this.onToast(`${titles[b.ch]} 완료 · ${gold}골드 · 경험치 +${xp}`,'good');
    }
    this.arc.sync();this.syncVoyage();this.commit();
  }
  chooseEnding(choice:1|2){
    if(this.beat?.prop!=='choice'||this.save.ending)return;
    this.advance(this.save.voyage,choice);
    this.land(0);this.commit();
  }
  private playBeat(){
    const n=this.save.voyage;
    if(!this.beat||this.beat.boss&&this.golems[this.beat.boss].alive)return;
    if(this.beat.prop!=='choice')this.advance(n);
    this.onStory(n);
  }
  private land(id:number){
    this.arc.select(-1);this.clearTrap();this.save.island=id;this.echoTimer=0;
    const x=center(id),z=id?44:49;this.mobs.calm();
    this.pos.set(x,groundH(x,z),z);this.camYaw=0;this.facing=Math.PI;this.vy=0;this.grounded=true;
    this.invuln=2;this.input.runToggle=false;this.chop=null;this.interactKind=null;this.spot=-1;
    this.region=regionAt(x,z);this.regionT=0;this.lastFoeT=0;this.syncVoyage();
  }
  sail(id:number){
    if(!Number.isInteger(id)||!seas[id]||this.save.chapter<locks[id])return '먼저 항로의 단서를 찾으세요';
    const error=this.travelBlock();if(error)return error;
    this.land(id);this.commit();return '';
  }
  travelBlock(){
    if(this.dead>0)return '쓰러진 동안에는 이동할 수 없어요';
    if(this.climbing||!this.grounded)return '땅에 내려선 뒤 이동해 주세요';
    if(this.attack||this.dodge||this.time<this.combatUntil||this.time-this.lastHurt<5||this.golems.some(g=>g.awake)||this.mobs.list.some(m=>m.alive&&m.state!=='idle'&&m.pos.distanceTo(this.pos)<28))return '전투에서 벗어난 뒤 이동해 주세요';
    return '';
  }
  travel(i:number){
    this.arc.select(-1);
    const w=WIND[i];
    if(!w||!this.save.stones.includes(i))return '바람석에 다가가 활성화해 주세요';
    const blocked=this.travelBlock();if(blocked)return blocked;
    for(let k=0;k<12;k++){
      const x=w.x+Math.sin(k*Math.PI/6)*2,z=w.z+Math.cos(k*Math.PI/6)*2,y=groundH(x,z);
      if(this.phys.inside(x,y+1,z,.5))continue;
      if(this.save.island)this.land(0);
      this.pos.set(x,y,z);this.vy=0;this.camYaw=0;this.facing=Math.PI;
      this.input.runToggle=false;this.chop=null;this.interactKind=null;this.invuln=1.5;
      this.fx.burst(this.pos.clone(),'#6cfff0',30,6,.18);
      this.onToast(`${w.name}에 도착했어요`,'good');this.persist();this.pushHud();return '';
    }
    return '도착 지점이 막혀 있어요';
  }

  private updateInteract() {
    this.interactKind = null;
    this.interactTree = null;
    if (this.dead > 0) return;
    this.interactShop = null;
    const p = this.pos, top = TOWER.base + TOWER.h;
    const b=this.beat,point=this.storyPoint;
    if(b&&point&&b.island===this.save.island&&!b.boss&&Math.hypot(point.x-p.x,point.z-p.z)<(b.npc?6:4.5)&&Math.abs(p.y-groundH(point.x,point.z))<4){
      this.interactKind='story';this.spot=-1;return;
    }
    if(this.save.island)return;
    this.spot=this.arc.nearby(p);
    if(this.spot>=0){this.interactKind='spot';return;}
    const shop = this.town.nearShop(p);
    if (shop?.shop) { this.interactKind = "shop"; this.interactShop = shop.shop; return; }
    this.windIndex=WIND.findIndex((w,i)=>!this.save.stones.includes(i)&&Math.hypot(p.x-w.x,p.z-w.z)<3.4&&Math.abs(p.y-groundH(w.x,w.z))<2.5);
    if(this.windIndex!==-1){this.interactKind='wind';return;}
    if (this.save.guardian && !this.save.chest) {
      const c = this.world.chest.g.position;
      if (Math.hypot(p.x - c.x, p.z - c.z) < 2.4 && Math.abs(p.y - top) < 1.2) { this.interactKind = "chest"; return; }
    }
    let best = 2.6;
    for (const t of this.world.trees) {
      if (t.down) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < best && Math.abs(t.mesh.position.y - p.y) < 2) { best = d; this.interactTree = t; }
    }
    if (this.interactTree) this.interactKind = "tree";
    const now=Date.now();
    this.rock=-1;
    this.world.rocks.forEach((r,i)=>{
      if(Math.abs(r.x-p.x)>best || Math.abs(r.y-p.y)>2.4 || this.save.mined[i]>now) return;
      const dist=Math.hypot(r.x-p.x,r.z-p.z);
      if(dist<best){best=dist; this.rock=i; this.interactKind='stone';}
    });
  }

  private doInteract() {
    if (this.stun > 0 || this.dodge || this.chop || this.attack) return;
    const k = this.interactKind;
    if(k==='story'){this.interactKind=null;const m=this.mission;if(m)this.dispatch(m);else this.playBeat();return;}
    if(k==='spot'&&this.spot>=0){
      const s=this.save,i=this.spot;
      if(i===0){s.wreck=true;s.wood+=4;s.stone+=2;s.potions=Math.min(POTION.max,s.potions+1);this.onToast('파도에 떠밀려 온 낯선 땅… 잔해에서 야영 재료와 물약을 찾았어요. 북쪽 마을로 가세요.','good');}
      else if(i===1){s.relic=true;s.chart=true;this.onToast('석문에 새겨진 뿔 문양이 빛나요. 보물 지도를 모험 일지에 옮겼어요.','good');}
      else if(i===2){s.treasure=true;s.gold+=120;s.shards+=5;this.onToast('묻힌 보물 · 골드 +120 · 조각 +5','good');}
      else if(i===3){s.clue=true;this.onToast('2장 · 사라진 사냥꾼 — 수첩 마지막 장에 화산으로 가는 길이 그려져 있어요.','good');}
      else{s.herbs+=2;s.pickedHerbs[i]=Date.now()+45000;this.onToast('별꽃 약초 +2 · 가방에서 회복약을 만들 수 있어요','good');}
      this.fx.burst(this.arc.spots[i].at,'#ffda75',14,4);this.interactKind=null;this.arc.sync();this.gain(10);this.commit();return;
    }
    if(k==='wind' && this.windIndex>=0){
      const i=this.windIndex;
      if(!this.save.stones.includes(i))this.save.stones.push(i);
      this.wind[i].sync();this.interactKind=null;
      this.onToast(`${WIND[i].name} 바람석 활성화! 지도에서 이동할 수 있어요`,'good');
      this.persist();return;
    }
    if(k==='stone' && this.rock>=0 && !(this.save.mined[this.rock]>Date.now())){
      const at=this.world.rocks[this.rock], count=this.save.tools.includes(1)?8:4;
      this.save.quarried=true;this.save.stone+=count;
      this.save.mined[this.rock]=Date.now()+30000;
      this.world.showRock(this.rock,false);this.rock=-1;
      this.gain(12);
      this.fx.burst(at.clone(),'#a9b1bb',15,5,.18);
      this.fx.text(at.clone().setY(at.y+2),`돌 +${count} · 경험치 +12`,'wood');
      this.persist();
      this.interactKind=null;
      return;
    }
    if (k === "tree" && this.interactTree) {
      const t = this.interactTree;
      this.facing = Math.atan2(t.x - this.pos.x, t.z - this.pos.z);
      this.chop = { t: 0, tree: t, done: false };
    } else if (k === "chest") this.openChest();
    else if (k === "shop" && this.interactShop) {
      if(this.interactShop==='lord'){this.save.met=true;this.commit();}
      if (this.interactShop === "lord" && this.save.crystal && !this.save.placed) {
        this.save.placed = true;
        this.save.crystal = false;
        this.save.gold += 100;
        this.world.homeCrystal.visible = true;
        this.fx.burst(this.world.homeCrystal.position, "#7af0ff", 24, 6, 0.16);
        this.onToast("레온에게 바람의 결정을 전했어요. 골드 100", "good");
        this.persist();
      }
      if(this.guide===this.interactShop)this.guide=null;
      this.pushHud();this.onShop(this.interactShop);
    }
  }

  private updateChop(dt: number) {
    const c = this.chop;
    if (!c) return;
    c.t += dt;
    if (!c.done && c.t > 0.2) {
      c.done = true;
      if (!c.tree.down) this.chopHit(c.tree, 1);
    }
    if (c.t > 0.42) this.chop = null;
  }

  /** one blow on a tree: wood now, felled after three full blows */
  private chopHit(t: Tree, power: number) {
    t.hits += power;
    t.shake = 1;
    const wood = Math.max(1, Math.round(2 * power))*(this.save.tools.includes(0)?2:1);
    this.save.logged=true;
    this.gain(6);
    this.save.wood += wood;
    const at = new THREE.Vector3(t.x, t.mesh.position.y + 1.2, t.z);
    const leaf = t.kind === 4 ? "#eef4fa" : t.kind === 3 ? "#a6ad55" : t.kind === 2 ? "#6f9256" : "#5aa85a";
    this.fx.burst(at, "#c98d52", 9, 5, 0.14);
    this.fx.burst(at.clone().setY(at.y + 2.5), leaf, 6, 3, 0.18);
    this.fx.text(at.clone().setY(at.y + 1), `+${wood} 목재`, "wood");
    this.shakeAmt = Math.max(this.shakeAmt, 0.12);
    if (t.hits >= 2.95) {
      t.down = true;
      t.col.on = false;
      t.fall = 0.001;
      t.fallDir = Math.atan2(t.x - this.pos.x, t.z - this.pos.z);
      this.save.trees[t.id] = Date.now();
    }
    this.markDirty();
  }

  /** an arrow that sticks in a trunk chips it */
  private arrowTree(at: THREE.Vector3) {
    for (const t of this.world.trees) {
      if (t.down || Math.hypot(t.x - at.x, t.z - at.z) > t.col.r + 0.5) continue;
      if (at.y < t.mesh.position.y - 0.5 || at.y > t.mesh.position.y + 7) continue;
      this.chopHit(t, CHOP_POWER.bow);
      return;
    }
  }

  get job(){return jobs[this.save.job??0];}
  trained(type:WType){return jobFor(type)===(this.save.job??0);}
  power(w:WeaponItem){return Math.round(itemPower(w)*attackMul(this.save.stats[1])*(this.trained(w.type)?1:OFF_MAIN));}
  private mainMul(){return this.trained(this.item.type)?1:OFF_MAIN;}

  private fellNow(t: Tree) {
    t.down = true;
    t.col.on = false;
    t.mesh.visible = false;
    t.stump.visible = true;
  }

  private rockCheck=0;
  private updateTrees(dt: number) {
    if((this.rockCheck-=dt)<=0){
      this.rockCheck=.15;
      const now=Date.now();
      for(const key in this.save.mined)if(this.save.mined[key]<=now){
        this.world.showRock(Number(key),true);delete this.save.mined[key];
      }
    }
    for (const t of this.world.trees) {
      if (t.shake > 0) {
        t.shake = Math.max(0, t.shake - dt * 3);
        t.mesh.rotation.z = Math.sin(t.shake * 30) * 0.06 * t.shake;
      }
      if (t.fall > 0) {
        t.fall += dt;
        t.mesh.rotation.order = "YXZ";
        t.mesh.rotation.y = t.fallDir;
        const k = Math.min(1, t.fall / 0.9);
        t.mesh.rotation.x = k * k * 1.45;
        t.stump.visible = true;
        if (t.fall > 1.5) {
          t.mesh.scale.multiplyScalar(0.86);
          if (t.fall > 2) { t.fall = 0; t.mesh.visible = false; }
        }
      }
    }
    this.treeCheck -= dt;
    if (this.treeCheck > 0) return;
    this.treeCheck = 2;
    const now = Date.now();
    for (const t of this.world.trees) {
      const at = this.save.trees[t.id];
      if (!t.down || t.fall > 0 || !at || now - at < 180000) continue;
      if (Math.hypot(t.x - this.pos.x, t.z - this.pos.z) < 2) continue;
      t.down = false;
      t.hits = 0;
      t.col.on = true;
      t.mesh.visible = true;
      t.stump.visible = false;
      t.mesh.rotation.set(0, t.id * 2.3, 0);
      t.mesh.scale.setScalar(t.col.r / 0.5);
      delete this.save.trees[t.id];
    }
  }

  /** hide far trees (quality setting) */
  private cullTrees() {
    const far = QUALITY[this.quality].cull, p = this.pos;
    for (const t of this.world.trees) {
      const d = Math.hypot(t.x - p.x, t.z - p.z) < far;
      if (!t.down) t.mesh.visible = d;
      else if (t.fall === 0) t.stump.visible = d;
    }
  }

  // ---------- loot & weapons ----------
  private mobKilled(m: Mob) {
    this.gain((12+3*m.lv)*(m.elite?2:1));
    this.save.kills++;
    if(m.rare){this.save.rare++;this.save.shards+=3;this.save.chart=true;this.onToast('별빛 갈기 사냥 · 조각 3개와 보물 지도를 얻었어요','good');}
    this.save.sinceDrop++;
    const at = m.pos.clone().setY(m.pos.y + 1);
    if (Math.random() < (m.elite ? 0.8 : 0.3)) this.loot.orb(at);
    if (Math.random() < 0.35) this.save.wood+=2;
    const reg = regionAt(m.camp.x, m.camp.z);
    const hides = m.elite ? 2 : Math.random() < 0.6 ? 1 : 0;
    this.save.hides[reg]+=hides;
    this.save.gold+=Math.round((2 + m.lv + Math.random() * m.lv) * (m.elite ? 3 : 1));
    const chance = m.elite ? 0.35 : 0.1;
    if (Math.random() < chance) this.dropWeapon(at, m.elite ? 1 : 0, regionAt(m.camp.x, m.camp.z));
    if (m.elite) this.onToast(`${m.name}${josa(m.name, "을", "를")} 쓰러뜨렸어요!`, "good");
    this.markDirty();
  }

  private dropWeapon(at: THREE.Vector3, tier: 0 | 1 | 2, reg = 0) {
    const rarity = tier === 2 ? 3 : rollRarity(tier, reg, Math.random());
    const owned = new Set(this.save.weapons.map((w) => w.type));
    const fresh = W_ORDER.filter((t) => !owned.has(t));
    const type = fresh.length && Math.random() < 0.7 ? fresh[Math.floor(Math.random() * fresh.length)] : W_ORDER[Math.floor(Math.random() * W_ORDER.length)];
    this.loot.weapon(at, rollEffects({ uid: this.save.nextUid++, type, rarity, isNew: true }));
    this.save.sinceDrop = 0;
  }

  private pendingDrop: Drop|null=null;
  private skipped=new WeakSet<Drop>();
  onCompare: (item:WeaponItem)=>void=()=>{};
  resolveDrop(uid?:number){
    const d=this.pendingDrop, s=this.save;
    if(!d?.item) return;
    this.pendingDrop=null;
    const i=s.weapons.findIndex(w=>w.uid===uid);
    if(i<0){this.skipped.add(d); return;}
    const old=s.weapons[i];
    s.weapons[i]=d.item;
    s.hotbar=s.hotbar.map(id=>id===uid?d.item!.uid:id);
    if(this.item.uid===uid) this.equip(d.item.uid,true);
    this.loot.remove(d);
    this.loot.weapon(d.pos.clone(),old);
    this.loot.drops[this.loot.drops.length-1].vel.set(0,1,0);
    this.skipped.add(this.loot.drops[this.loot.drops.length-1]);
    this.persist(); this.pushHud();
  }

  private pickUp(d: Drop) {
    const head = this.pos.clone().setY(this.pos.y + 2.2);
    if (d.kind === "orb") {
      const before = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + 22);
      this.fx.text(head, `+${Math.round(this.hp - before)}`, "heal");
      this.fx.burst(this.pos.clone().setY(this.pos.y + 1), "#ff6b5b", 8, 3, 0.12);
      return true;
    }
    const it = d.item!;
    if(this.save.weapons.length>=5){
      if(!this.pendingDrop && !this.skipped.has(d)){
        this.pendingDrop=d;
        this.onCompare(it);
      }
      return false;
    }
    this.fx.burst(this.pos.clone().setY(this.pos.y + 1.2), RARITY[it.rarity].color, 18, 5, 0.14);
    this.save.weapons.push({ ...it, isNew: true });
    this.fx.text(head, itemName(it), `loot r${it.rarity}`);
    const free = this.save.hotbar.indexOf(null);
    if (free >= 0) this.save.hotbar[free] = it.uid;
    this.onToast(free >= 0 ? `${itemName(it)} 획득! ${free + 1}번 칸에 넣었어요` : `${itemName(it)} 획득! 무기 칸이 차서 가방에 넣었어요`, "good");
    this.markDirty();
    return true;
  }

  equip(uid: number, silent = false) {
    const it = this.save.weapons.find((w) => w.uid === uid) ?? this.save.weapons[0];
    this.item = it;
    this.wdef = WEAPONS[it.type];
    this.save.equipped = it.uid;
    it.isNew = false;
    this.attack = null;
    this.lastCombo = -1;
    const r = this.rig;
    uniform(r,this.save.job??0,['','#cf5635','#668547','#9165cc'][this.save.tint]);
    for (const g of [r.wR, r.wL, this.vmR, this.vmL]) g.clear();
    const mk = (fp: boolean) => {
      const m = makeWeaponModel(it.type, it.rarity);
      if (fp) m.traverse((o) => { o.castShadow = false; });
      return m;
    };
    if (this.wdef.hand === "bow") {
      r.wL.add(mk(false));
      this.vmL.add(mk(true));
      this.bowTipY = r.wL.children[0].userData.bow?.tipY ?? 0.24;
    } else {
      r.wR.add(mk(false));
      this.vmR.add(mk(true));
      if (this.wdef.hand === "dual") { r.wL.add(mk(false)); this.vmL.add(mk(true)); }
    }
    this.vmR.scale.setScalar(FP_SCALE[family(it.type)]);
    this.vmL.scale.setScalar(FP_SCALE[family(it.type)]);
    this.bladeLen = BLADE[family(it.type)];
    this.trail.setColor(it.rarity ? RARITY[it.rarity].color : "#e8f4ff", it.rarity ? 1.5 : 0.9);
    if (!silent) {
      const fx = itemEffects(it).map((e) => e.name).join(" · ");
      this.onToast(`${itemName(it)} 장착 · 기술: ${this.wdef.skillName}${fx ? ` · ${fx}` : ""}`, "");
      this.fx.burst(this.pos.clone().setY(this.pos.y + 1.2), RARITY[it.rarity].color, 14, 4, 0.12);
      this.skillCd = Math.max(this.skillCd, 0.5);
      this.pushHud();
    }
    this.markDirty();
  }

  /** quick slot: switch at once, no toast */
  selectSlot(i: number) {
    if (this.dead > 0) return;
    const uid = this.save.hotbar[i];
    if (uid == null) { this.fx.text(this.pos.clone().setY(this.pos.y + 2.3), `${i + 1}번 칸이 비어 있어요`, "tired"); return; }
    if (uid === this.item.uid) return;
    this.equip(uid, true);
    const it = this.item;
    this.fx.text(this.pos.clone().setY(this.pos.y + 2.4), itemName(it), `loot r${it.rarity}`);
    this.fx.burst(this.pos.clone().setY(this.pos.y + 1.2), RARITY[it.rarity].color, 10, 4, 0.12);
    this.pushHud();
  }

  /** equip from the bag; a weapon outside the slots takes the held weapon's slot */
  equipFromBag(uid: number) {
    const hb = this.save.hotbar;
    if (!hb.includes(uid)) {
      let i = hb.indexOf(this.item.uid);
      if (i < 0) i = hb.indexOf(null);
      if (i < 0) i = 0;
      hb[i] = uid;
    }
    this.equip(uid);
  }

  /** put a weapon in quick slot i (swaps if it already sits in another slot) */
  assignSlot(uid: number, i: number) {
    const hb = this.save.hotbar, j = hb.indexOf(uid);
    if (j === i) return;
    if (j >= 0) hb[j] = hb[i];
    hb[i] = uid;
    this.markDirty();
    this.pushHud();
  }

  private sortedWeapons() {
    return [...this.save.weapons].sort((a, b) => W_ORDER.indexOf(a.type) - W_ORDER.indexOf(b.type) || b.rarity - a.rarity);
  }

  swapWeapon() {
    const hb = this.save.hotbar, cur = hb.indexOf(this.item.uid);
    for (let k = 1; k <= 5; k++) {
      const i = (Math.max(cur, 0) + k) % 5;
      if (hb[i] != null && hb[i] !== this.item.uid) { this.selectSlot(i); return; }
    }
  }

  bagList(): BagItem[] {
    return this.sortedWeapons().map((w) => {
      const d = WEAPONS[w.type];
      return {
        uid: w.uid, name: itemName(w), type: w.type, typeName: d.name, rarity: w.rarity, color: RARITY[w.rarity].color, power: this.power(w),
        desc: d.desc, skill: d.skillName, skillDesc: d.skillDesc, equipped: w.uid === this.item.uid, isNew: !!w.isNew, effects: itemEffects(w),
        slot: this.save.hotbar.indexOf(w.uid), main: this.trained(w.type), off: !this.trained(w.type),
      };
    });
  }

  markBagSeen() {
    for (const w of this.save.weapons) w.isNew = false;
    this.markDirty();
    this.pushHud();
  }

  // ---------- village shops ----------
  /** everything a shop screen shows */
  shopState() {
    const s = this.save;
    return { gold: s.gold, hides: [...s.hides], wood: s.wood, potions: s.potions, gear: { ...s.gear }, owned: { head: [...s.owned.head], body: [...s.owned.body], legs: [...s.owned.legs], feet: [...s.owned.feet] }, armor: Math.round(damageCut(s.gear) * 100), weapons: this.bagList() };
  }

  buyClothes(slot: Slot, tier: number): string | null {
    const s = this.save;
    if (tier < 1 || tier > 4) return "판매하지 않는 옷이에요";
    if (s.owned[slot].includes(tier)) return "이미 가지고 있어요";
    const c = clothingPrice(slot, tier);
    if (s.gold < c.gold) return `골드가 ${c.gold - s.gold} 모자라요`;
    s.gold -= c.gold;
    s.owned[slot] = [...s.owned[slot], tier].sort((a, b) => a - b);
    if (tier > s.gear[slot]) s.gear[slot] = tier;
    this.rebuildRig();
    this.onToast(`${GEAR_NAME[slot][tier]}${josa(GEAR_NAME[slot][tier], "을", "를")} 구매했어요`, "good");
    this.persist();
    this.pushHud();
    return null;
  }

  wear(slot: Slot, tier: number) {
    if (!this.save.owned[slot].includes(tier) || this.save.gear[slot] === tier) return;
    this.save.gear[slot] = tier;
    this.rebuildRig();
    this.markDirty();
    this.pushHud();
  }

  private atShop(id:ShopId){return this.town.nearShop(this.pos)?.shop===id;}

  orderTool(i:number){
    const t=tools[i], s=this.save;
    if(!this.atShop('smith') || !t || s.level<t.level || s.tools.includes(i)) return '주문할 수 없어요';
    if(s.wood<t.wood || s.stone<t.stone || s.gold<t.gold) return '목재, 돌, 골드를 확인해 주세요';
    s.wood-=t.wood; s.stone-=t.stone; s.gold-=t.gold; s.tools.push(i);
    this.persist(); this.pushHud(); return null;
  }

  orderWeapon(type:WType, tier:number){
    const o=orders[tier-1],s=this.save;
    if(!this.atShop('smith') || !o || s.level<o.level) return '아직 주문할 수 없어요';
    if(s.weapons.length>=5) return '무기 칸을 먼저 비워 주세요';
    if(s.shards<o.shards || s.gold<o.gold) return '무기 조각이나 골드가 부족해요';
    s.shards-=o.shards; s.gold-=o.gold;
    return this.receive(rollEffects({type,rarity:tier,uid:s.nextUid++,isNew:true}));
  }

  withdraw(uid:number){
    const s=this.save,i=s.storage.findIndex(w=>w.uid===uid);
    if(i<0 || !this.atShop('smith')) return '마을 보관함에서 꺼내 주세요';
    if(s.weapons.length>=5) return '무기 칸을 먼저 비워 주세요';
    return this.receive(s.storage.splice(i,1)[0]);
  }

  private receive(w:WeaponItem){
    this.save.weapons.push(w);
    this.save.hotbar[this.save.hotbar.indexOf(null)]=w.uid;
    this.persist(); this.pushHud(); return null;
  }

  sellWeapon(uid: number, dismantle=false): string | null {
    if(!this.atShop(dismantle?'smith':'merchant')) return '마을 가게에서만 가능해요';
    const s = this.save, w = s.weapons.find((v) => v.uid === uid);
    if (!w) return "없는 무기예요";
    if (s.weapons.length===1 || w.uid === this.item.uid) return "다른 무기를 먼저 장착해 주세요";
    s.weapons = s.weapons.filter((v) => v.uid !== uid);
    s.hotbar = s.hotbar.map((u) => (u === uid ? null : u));
    if(dismantle) s.shards+=salvage[w.rarity];
    else s.gold += WEAPON_PRICE[w.rarity];
    this.persist();
    this.pushHud();
    return null;
  }

  sellHide(i: number, n: number) {
    if(!this.atShop('merchant')) return;
    const k = Math.min(n, this.save.hides[i] ?? 0);
    if (k <= 0) return;
    this.save.hides[i] -= k;
    this.save.gold += k * HIDE_PRICE[i];
    this.markDirty();
    this.pushHud();
  }

  sellWood(n: number) {
    if(!this.atShop('merchant')) return;
    const k = Math.min(n, this.save.wood);
    if (k <= 0) return;
    this.save.wood -= k;
    this.save.gold += k * WOOD_PRICE;
    this.markDirty();
    this.pushHud();
  }

  sellStone(n:number){
    if(!this.atShop('merchant')) return;
    const count=Math.min(this.save.stone,n);
    if(count<=0) return;
    this.save.stone-=count;
    this.save.gold+=count;
    this.persist(); this.pushHud();
  }

  buyPotion(): string | null {
    const s = this.save;
    if (s.potions >= POTION.max) return `물약은 ${POTION.max}개까지 들 수 있어요`;
    if (s.gold < POTION.price) return `골드가 ${POTION.price - s.gold} 모자라요`;
    s.gold -= POTION.price;
    s.potions++;
    this.markDirty();
    this.pushHud();
    return null;
  }

  drinkPotion() {
    const head = this.pos.clone().setY(this.pos.y + 2.2);
    if (this.dead > 0) return;
    if (this.save.potions <= 0) { this.fx.text(head, "물약이 없어요", "tired"); return; }
    if (this.hp >= this.maxHp) { this.fx.text(head, "체력이 가득해요", "tired"); return; }
    this.save.potions--;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + POTION.heal);
    this.fx.text(head, `+${Math.round(this.hp - before)}`, "heal");
    this.fx.burst(this.pos.clone().setY(this.pos.y + 1), "#ff6b8a", 14, 4, 0.12);
    this.markDirty();
    this.pushHud();
  }

  private guardianDefeated(i:number) {
    const g = this.golems[i], at = g.pos.clone().setY(g.pos.y+2);
    if(i>=7){
      const s=this.save;if(s.skins.includes(i))return;
      s.skins.push(i);s.tint=i-6;s.gold+=350;s.shards+=16;this.gain(400);this.equip(s.equipped,true);this.commit();
      this.onPage({title:g.spec.name+' · '+relics[i-7]+' 획득',body:memories[i-7],who:'선장의 기억'});return;
    }
    if(i){
      if(this.beat?.boss!==i)return;
      this.save.shards+=4+i;this.save.hides[0]+=3;this.save.potions=Math.min(POTION.max,this.save.potions+2);
      this.gain(60+i*15);this.playBeat();return;
    }
    this.save.returns[i] = Date.now()+300000;
    this.gain(80+30*i);
    this.dropWeapon(at, 2,i);
    this.save.hides[i]+=6;
    this.save.gold+=80+40*i;
    const first = i===0 && !this.save.guardian;
    if(first){this.save.guardian=true; this.openSeal(false);}
    this.onToast(`${g.spec.name} 처치! ${first?'탑의 봉인이 풀렸어요. ':''}5분 뒤 다시 나타나요`, 'good');
    this.persist();
  }

  private openSeal(instant: boolean) {
    this.world.sealCol.on = false;
    if (instant) this.world.seal.visible = false;
    else this.sealFade = 1;
    (this.world.beacon.material as THREE.MeshBasicMaterial).color.set("#ffd36b");
  }
  private sealFade = 0;

  private openChestVisual() { this.world.chest.lid.rotation.x = -1.9; }

  private openChest() {
    this.save.chest = true;
    this.save.crystal = true;
    this.save.wood += 10;
    this.openChestVisual();
    const c = this.world.chest.g.position;
    this.fx.burst(c.clone().setY(c.y + 1), "#ffd36b", 30, 7, 0.16);
    this.fx.burst(c.clone().setY(c.y + 1), "#7af0ff", 16, 5, 0.14);
    this.fx.text(c.clone().setY(c.y + 2), "바람의 결정 · 목재 +10", "reward");
    this.onToast("탐험 보상! 북쪽의 안개가 걷히고 있어요…", "good");
    this.cine = 4.5;
    this.mistFade = 1;
    this.markDirty();
  }

  // ---------- visuals ----------
  private arcGeo(arc: number) {
    const key = Math.round(arc * 20);
    let g = this.arcGeos.get(key);
    if (!g) {
      const blade=new THREE.Shape();
      if(arc<.4){blade.moveTo(-.025,.12);blade.lineTo(-.05,.64);blade.lineTo(0,1.16);blade.lineTo(.05,.64);blade.lineTo(.025,.12)}
      else{
        const w=Math.min(1.08,.5+arc*.33),h=arc>2?.12:.42;
        blade.moveTo(-w,h);blade.quadraticCurveTo(.06,1.93-h,w,.26);
        blade.quadraticCurveTo(.19,1.57-h,-w,h);
      }
      g = new THREE.ShapeGeometry(blade,18);
      this.arcGeos.set(key, g);
    }
    return g;
  }

  private animatePlayer(dt: number) {
    this.updateAttack(dt);
    this.updateChop(dt);
    const r = this.rig;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.facing;
    r.root.visible = !this.fp && (this.dead > 0 || this.invuln <= 0 || Math.floor(this.time * 20) % 2 === 0);
    const mv = this.speedNow;
    if (this.grounded) this.walkPhase += dt * (4 + mv * 1.4);
    const stride=Math.floor(this.walkPhase/Math.PI);
    if(this.foot!==stride&&mv>2&&this.grounded){this.foot=stride;this.fx.burst(this.pos.clone(),this.pos.y<WATER_Y+.15?'#beecff':'#c6b493',3,1,.046)}
    const sw = Math.sin(this.walkPhase) * Math.min(1, mv / 5);
    let legL = sw * 0.9, legR = -sw * 0.9, lean = Math.min(1, mv / 7) * 0.12;
    let bodyX = 0, bodyY = Math.abs(sw) * 0.06, bodyZ = 0, bodyRY = 0;
    if (!this.grounded) { legL = -0.6; legR = 0.3; }
    const a = this.attack, c = this.chop;
    const spec: Swing | null = a ? a.sw : c ? CHOP : null, t = a ? a.t : c ? c.t * 0.9 : 0;
    const P = computePose(this.pose, this.wdef, spec, t, sw, false, this.bowTipY);
    let torsoY = P.twist;
    if (spec) { lean = P.lean; bodyY -= P.drop; }
    if (spec?.style === "spin") bodyRY = -(t / spec.dur) * Math.PI * 2 * (spec.tick ? 4 : 1);
    if (this.dodge) {
      const k = this.dodge.t / 0.42, ph = k * Math.PI * 2;
      bodyX = ph;
      bodyY = 0.55 - 0.9 * Math.cos(ph) + 0.35 * Math.sin(k * Math.PI);
      bodyZ = -0.9 * Math.sin(ph);
      legL = legR = -1.2;
      bodyRY = 0;
    }
    const duck=this.input.crouch&&!spec&&!this.dodge&&this.grounded&&!this.dead&&!this.climbing;
    this.crouch=clamp(this.crouch+(duck?1:-1)*dt*11,0,1);
    if(spec||this.dodge||!this.grounded)this.crouch=0;
    if(this.crouch){bodyY-=.49*this.crouch;legL=legR=-1.12*this.crouch;lean+=.53*this.crouch;bodyZ-=.14*this.crouch}
    if(a&&spec&&this.wdef.hand==='launcher'){
      const brace=Math.min(1,t/Math.max(.01,spec.a0),(spec.dur-t)*7);
      legL-=.29*brace;legR+=.32*brace;bodyZ-=.1*brace;
    }else if(a&&spec){const step=Math.sin(Math.PI*clamp(t/spec.dur,0,1));legL-=step*.53;legR+=step*.33;bodyZ+=step*.18}
    if (this.stun > 0) lean = -0.4;
    if (this.dead > 0) { bodyX = -Math.PI / 2 * Math.min(1, (2.6 - this.dead) * 3); bodyY = 0.25; }
    r.body.rotation.set(bodyX, bodyRY, 0);
    r.body.position.set(0, bodyY, bodyZ);
    r.torso.rotation.set(lean, torsoY, 0);
    r.legL.rotation.x = legL;
    r.legR.rotation.x = legR;
    r.kneeL.rotation.x = clamp(legL * 1.1, 0, 1.3) + (this.grounded ? 0.06 : 0.9);
    r.kneeR.rotation.x = clamp(legR * 1.1, 0, 1.3) + (this.grounded ? 0.06 : 0.3);
    if(this.crouch)r.kneeL.rotation.x=r.kneeR.rotation.x=2.18*this.crouch;
    // weapons sit where the pose puts them; the arms reach for them
    r.wR.position.copy(P.wR.p);
    r.wR.quaternion.copy(P.wR.q);
    r.wR.visible = P.showR;
    r.wL.position.copy(P.wL.p);
    r.wL.quaternion.copy(P.wL.q);
    r.wL.visible = P.showL;
    if (P.hR) reach(r.armR, r.elbowR, P.hR); else hang(r.armR, r.elbowR, -sw * 0.7);
    if (P.hL) reach(r.armL, r.elbowL, P.hL); else hang(r.armL, r.elbowL, sw * 0.7);
    if (this.wdef.hand === "bow") this.bendString(r.wL, P.draw ? P.hR : null);
    // cape trails behind with speed and flutters
    const air = this.grounded ? 0 : 0.5, fl = Math.min(1, mv / 6);
    r.cape.rotation.x = 0.08 + fl * 0.5 + air + Math.sin(this.time * 9) * 0.05 * fl - lean * 0.6;
    r.capeTip.rotation.x = 0.06 + fl * 0.35 + Math.sin(this.time * 9 + 1.2) * 0.1 * fl + air * 0.4;
    this.animateViewModel(sw, spec, t);
    this.updateTrail(dt, spec, t);
  }

  private bendString(holder: THREE.Object3D, hand: THREE.Vector3 | null) {
    const bow = holder.children[0];
    if (!bow) return;
    if (!hand) { setBowDraw(bow, null); return; }
    holder.updateMatrix();
    const local = this.v3c.copy(hand).applyMatrix4(this.m4.copy(holder.matrix).invert());
    setBowDraw(bow, local);
  }
  private m4 = new THREE.Matrix4();

  private updateTrail(dt: number, spec: Swing | null, t: number) {
    const on = !!spec && spec.style!=="shot" && this.wdef.hand !== "bow" && this.dead <= 0 && t >= spec.a0 * 0.75 - 0.02 && t <= spec.a1 + 0.05;
    if (!on) { this.trail.update(dt, null, null); return; }
    const leftSwing = this.wdef.hand === "dual" && spec!.style === "h" && spec!.dir === -1;
    const holder = this.fp ? (leftSwing ? this.vmL : this.vmR) : leftSwing ? this.rig.wL : this.rig.wR;
    holder.updateWorldMatrix(true, false);
    const base = holder.localToWorld(this.v3.set(0, 0, this.bladeLen * 0.3));
    const tip = holder.localToWorld(this.v3b.set(0, 0, this.bladeLen));
    this.trail.update(dt, base, tip);
  }

  /** first-person weapon and forearms in front of the camera */
  private animateViewModel(walk: number, spec: Swing | null, t: number) {
    const vm = this.vm;
    vm.visible = this.fp && this.dead <= 0;
    if (!vm.visible) return;
    const P = computePose(this.fpPose, this.wdef, spec, t, walk, true, this.bowTipY);
    vm.position.set(-0.03, 0.07 - Math.abs(walk) * 0.025, -0.24);
    this.vmR.position.copy(P.wR.p);
    this.vmR.quaternion.copy(P.wR.q);
    this.vmR.visible = P.showR;
    this.vmL.position.copy(P.wL.p);
    this.vmL.quaternion.copy(P.wL.q);
    this.vmL.visible = P.showL;
    placeFpArm(this.fpArmR, FP_ANCHOR_R, P.hR);
    placeFpArm(this.fpArmL, FP_ANCHOR_L, P.hL);
    if (this.wdef.hand === "bow") this.bendString(this.vmL, P.draw ? P.hR : null);
  }

  private updateWorldFx(dt: number, real: number) {
    const w = this.world, t = this.time;
    wind.value = t;
    const fl = 1 + Math.sin(t * 17) * 0.08 + Math.sin(t * 7.3) * 0.06;
    w.fire.flame.scale.set(fl, 1 + (fl - 1) * 2, fl);
    w.fireLight.intensity = 5.5 * fl;
    w.beacon.rotation.y += dt * 0.8;
    w.beacon.position.y = TOWER.base + TOWER.h + 11 + Math.sin(t * 1.3) * 0.4;
    w.homeCrystal.rotation.y += dt;
    w.homeCrystal.position.y = w.pedestal.position.y + 1.8 + Math.sin(t * 2) * 0.12;
    waterTime.value = t;
    for(const w of this.wind)w.update(t);
    w.sky.position.copy(this.pos);
    w.clouds.position.set(this.pos.x, 0, this.pos.z);
    w.clouds.rotation.y += dt * 0.004;
    // haze colour follows the region: misty swamp, warm plateau, pale snow
    const x = this.pos.x, z = this.pos.z, fog = this.scene.fog as THREE.Fog, Q = QUALITY[this.quality];
    const ws = smooth(-72, -86, x), wp = smooth(72, 86, x), wn = smooth(-114, -130, z);
    const want = this.tmpCol.copy(FOG.forest).lerp(FOG.swamp, ws).lerp(FOG.plateau, wp).lerp(FOG.snow, wn);
    if(this.save.island)want.set(inks[this.save.island][3]);
    this.fogCol.lerp(want, Math.min(1, real * 1.5));
    fog.color.copy(this.fogCol);
    fog.near += (lerpN(70, 18, ws) - fog.near) * Math.min(1, real * 1.5);
    fog.far += (Q.fog * (1 - ws * 0.45 - wn * 0.15) - fog.far) * Math.min(1, real * 1.5);
    this.hemi.groundColor.setRGB(0.5, 0.62, 0.35).lerp(this.tmpCol2.set("#9a7a5a"), wp).lerp(this.tmpCol2.set("#c9d4e0"), wn);
    if(this.save.island){fog.color.copy(want);fog.near=22;fog.far=130;this.hemi.groundColor.set(inks[this.save.island][1]);}
    this.motes.update(t, this.pos, this.save.island===2?1:wn, real);
    w.next.tip.rotation.y += dt * 0.5;
    if (w.seal.visible) {
      if (this.sealFade > 0) {
        this.sealFade -= real * 0.7;
        w.sealMat.opacity = Math.max(0, this.sealFade) * 0.3;
        w.seal.scale.y = 1 + (1 - this.sealFade) * 0.5;
        if (this.sealFade <= 0) w.seal.visible = false;
      } else w.sealMat.opacity = 0.18 + Math.sin(t * 2) * 0.06;
    }
    if (this.mistFade > 0) {
      this.mistFade -= real * 0.35;
      w.mist.m.opacity = Math.max(0, this.mistFade);
      if (this.mistFade <= 0) {
        w.mist.mesh.visible = false;
        this.onToast("구름 사이로 고대 유적이 모습을 드러냈어요.", "good");
      }
    }
    // healing by the campfire and slowly out of combat
    if (this.dead <= 0 && this.hp < this.maxHp) {
      const nearFire = this.save.structures.some(a=>!a.type&&Math.hypot(this.pos.x-a.x,this.pos.z-a.z)<5)||Math.hypot(this.pos.x - HOME.x, this.pos.z - HOME.z) < 6;
      if (nearFire) this.hp = Math.min(this.maxHp, this.hp + 30 * dt);
      else if (this.time - this.lastHurt > 6) this.hp = Math.min(this.maxHp, this.hp + 2.5 * dt);
    }
  }

  private updateCamera(real: number) {
    if (this.fp) {
      const cam = this.camera.position, bob = this.grounded ? Math.abs(Math.sin(this.walkPhase)) * Math.min(1, this.speedNow / 5) * 0.06 : 0;
      cam.set(this.pos.x, this.pos.y + 1.6 + bob, this.pos.z);
      if (this.dodge) cam.y -= Math.sin((this.dodge.t / 0.42) * Math.PI) * 0.5;
      this.shakeAmt = Math.max(0, this.shakeAmt - real * 2.2);
      const s = Number(this.shakeOn)*this.shakeAmt * this.shakeAmt * 0.25;
      cam.x += (Math.random() - 0.5) * s;
      cam.y += (Math.random() - 0.5) * s;
      // look along -camYaw direction (camera sits "behind" at yaw, so forward is yaw + PI)
      const cp = Math.cos(this.camPitch);
      this.camera.lookAt(this.v3c.set(cam.x - Math.sin(this.camYaw) * cp, cam.y - Math.sin(this.camPitch), cam.z - Math.cos(this.camYaw) * cp));
      this.camDistNow = 0;
      this.camArm = 1;
      this.sun.position.set(this.pos.x + 30, this.pos.y + 55, this.pos.z + 18);
      this.sun.target.position.set(this.pos.x, this.pos.y, this.pos.z);
      return;
    }
    const target = this.v3.set(this.pos.x, this.pos.y + 1.55, this.pos.z);
    if (this.camDistNow < 1) this.camDistNow = 3;
    const large=this.save.island>=6&&this.golems[this.save.island+1].alive;
    if(large)target.y+=1.65;
    this.camDistNow += ((large?Math.max(this.camDist,12):this.camDist) - this.camDistNow) * Math.min(1, real * 8);
    const cp = Math.cos(this.camPitch), d = this.camDistNow;
    const cam = this.camera.position;
    cam.set(target.x + Math.sin(this.camYaw) * cp * d, target.y + Math.sin(this.camPitch) * d, target.z + Math.cos(this.camYaw) * cp * d);
    // keep the camera above the ground along its arm
    for (let i = 1; i <= 4; i++) {
      const k = i / 4;
      const x = target.x + (cam.x - target.x) * k, z = target.z + (cam.z - target.z) * k;
      const floor = groundH(x, z) + 0.45;
      const y = target.y + (cam.y - target.y) * k;
      if (y < floor) cam.y += (floor - y) / k;
    }
    // pull the camera in front of walls, stairs and the tower
    let free = 1;
    for (let i = 1; i <= 12; i++) {
      const k = i / 12;
      if (this.phys.inside(target.x + (cam.x - target.x) * k, target.y + (cam.y - target.y) * k, target.z + (cam.z - target.z) * k)) {
        free = Math.max(0.12, (i - 1) / 12);
        break;
      }
    }
    this.camArm = free < this.camArm ? free : this.camArm + (free - this.camArm) * Math.min(1, real * 3);
    cam.set(target.x + (cam.x - target.x) * this.camArm, target.y + (cam.y - target.y) * this.camArm, target.z + (cam.z - target.z) * this.camArm);
    this.shakeAmt = Math.max(0, this.shakeAmt - real * 2.2);
    const s = Number(this.shakeOn)*this.shakeAmt * this.shakeAmt * 0.6;
    cam.x += (Math.random() - 0.5) * s;
    cam.y += (Math.random() - 0.5) * s;
    if (this.cine > 0) {
      // over-the-shoulder look to the north while the mist clears
      const k = Math.min(1, (4.5 - this.cine) / 0.8, this.cine / 0.6);
      const e = k * k * (3 - 2 * k);
      cam.lerp(this.v3b.set(this.pos.x - 3, this.pos.y + 2.8, this.pos.z + 2.6), e);
      this.camera.lookAt(this.v3c.copy(target).lerp(this.v3b.set(this.pos.x, this.pos.y + 9, this.pos.z - 40), e));
    } else this.camera.lookAt(target);
    if (cam.distanceTo(target) < 1.3) this.rig.root.visible = false;
    this.sun.position.set(this.pos.x + 30, this.pos.y + 55, this.pos.z + 18);
    this.sun.target.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  private tmpCol = new THREE.Color();
  private tmpCol2 = new THREE.Color();

  // ---------- regions & map ----------
  private updateRegion(real: number) {
    this.regionT -= real;
    if (this.regionT > 0) return;
    this.regionT = 0.25;
    this.region = regionAt(this.pos.x, this.pos.z);
    this.cullT -= 0.25;
    if (this.cullT <= 0) { this.cullT = 0.75; this.cullTrees(); }
    this.exploreT -= 0.25;
    if (this.exploreT <= 0) { this.exploreT = 0.5; this.reveal(); }
    this.miniT -= 0.25;
    if (this.minimap) this.drawMini(this.minimap);
  }

  private reveal() {
    const R = 26, x0 = this.pos.x - BOUNDS.x0, z0 = this.pos.z - BOUNDS.z0;
    let changed = false;
    for (let j = Math.floor((z0 - R) / EC); j <= Math.floor((z0 + R) / EC); j++)
      for (let i = Math.floor((x0 - R) / EC); i <= Math.floor((x0 + R) / EC); i++) {
        if (i < 0 || j < 0 || i >= EW || j >= EH) continue;
        if (Math.hypot((i + 0.5) * EC - x0, (j + 0.5) * EC - z0) > R) continue;
        const k = j * EW + i;
        if (!this.explored[k]) { this.explored[k] = 1; changed = true; }
      }
    if (changed) { this.fogDirty = true; this.markDirty(); }
  }

  private encodeExplored() {
    const bytes = new Uint8Array(Math.ceil(this.explored.length / 8));
    this.explored.forEach((v, i) => { if (v) bytes[i >> 3] |= 1 << (i & 7); });
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin);
  }

  private loadExplored() {
    try {
      const bin = atob(this.save.explored || "");
      const legacy=this.save.mapVersion===1;
      for(let i=0;i<(legacy?33*35:this.explored.length);i++){
        const dst=legacy?(Math.floor(i/33)+1)*EW+i%33+2:i;
        this.explored[dst]=(bin.charCodeAt(i>>3)>>(i&7))&1;
      }
      this.save.mapVersion=2;
    } catch { /* fresh map */ }
  }

  exploredShare() {
    const n = [0, 0, 0, 0], seen = [0, 0, 0, 0];
    for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) {
      const r = regionAt(BOUNDS.x0 + (i + 0.5) * EC, BOUNDS.z0 + (j + 0.5) * EC);
      n[r]++;
      if (this.explored[j * EW + i]) seen[r]++;
    }
    return n.map((v, i) => (v ? seen[i] / v : 0));
  }

  /** the whole world painted once, 1 px per metre, with hill shading */
  private base() {
    if (this.mapBase) return this.mapBase;
    const c = document.createElement("canvas");
    c.width = MAP_W;
    c.height = MAP_H;
    const x = c.getContext("2d")!, img = x.createImageData(MAP_W, MAP_H), col = new THREE.Color();
    for (let j = 0; j < MAP_H; j++)
      for (let i = 0; i < MAP_W; i++) {
        const wx = BOUNDS.x0 + i + 0.5, wz = BOUNDS.z0 + j + 0.5, h = groundH(wx, wz);
        const gx = (groundH(wx + 1, wz) - groundH(wx - 1, wz)) / 2, gz = (groundH(wx, wz + 1) - groundH(wx, wz - 1)) / 2;
        colorAt(wx, wz, h, Math.hypot(gx, gz), col);
        if (h < WATER_Y + 0.4) col.set("#4ea6d4");
        else if (regionAt(wx, wz) === 1 && h < SWAMP_Y) col.set("#4f7f74");
        const sh = clamp(1 - (gx + gz) * 0.35, 0.6, 1.3);
        const o = (j * MAP_W + i) * 4;
        img.data[o] = clamp(col.r * sh, 0, 1) ** (1 / 2.2) * 255;
        img.data[o + 1] = clamp(col.g * sh, 0, 1) ** (1 / 2.2) * 255;
        img.data[o + 2] = clamp(col.b * sh, 0, 1) ** (1 / 2.2) * 255;
        img.data[o + 3] = 255;
      }
    x.putImageData(img, 0, 0);
    // paths a touch brighter so the way is readable
    this.mapBase = c;
    return c;
  }

  private fog() {
    if (!this.fogCanvas) { this.fogCanvas = document.createElement("canvas"); this.fogCanvas.width = EW; this.fogCanvas.height = EH; }
    if (this.fogDirty) {
      const x = this.fogCanvas.getContext("2d")!, img = x.createImageData(EW, EH);
      for (let k = 0; k < EW * EH; k++) img.data.set([22, 30, 40, this.explored[k] ? 0 : 235], k * 4);
      x.putImageData(img, 0, 0);
      this.fogDirty = false;
    }
    return this.fogCanvas;
  }

  attachMinimap(c: HTMLCanvasElement | null) {
    this.minimap = c;
    if (c) this.drawMini(c);
  }

  private bosses() {
    return [
      ...GOLEMS.slice(0,1).map(({name,arena},i)=>{
        const sec=Math.max(0,Math.ceil((this.save.returns[i]-Date.now())/1000));
        return {...arena, name:sec?`${name} ${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`:name, done:sec>0};
      }),

    ];
  }

  private drawMini(c: HTMLCanvasElement) {
    const dpr = Math.min(2, devicePixelRatio || 1), S = c.clientWidth || 140;
    if (c.width !== Math.round(S * dpr)) { c.width = c.height = Math.round(S * dpr); }
    const x = c.getContext("2d")!, W = c.width, R = 46, k = W / (R * 2);
    if(this.save.island){this.isleMap(c,true);return;}
    const px = this.pos.x, pz = this.pos.z;
    x.save();
    x.clearRect(0, 0, W, W);
    x.beginPath();
    x.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2);
    x.clip();
    x.fillStyle = "#16202b";
    x.fillRect(0, 0, W, W);
    x.imageSmoothingEnabled = true;
    const sx = px - R - BOUNDS.x0, sz = pz - R - BOUNDS.z0;
    x.drawImage(this.base(), sx, sz, R * 2, R * 2, 0, 0, W, W);
    x.drawImage(this.fog(), sx / EC, sz / EC, (R * 2) / EC, (R * 2) / EC, 0, 0, W, W);
    const at = (wx: number, wz: number) => [(wx - px + R) * k, (wz - pz + R) * k] as const;
    // camera view cone
    const cy = this.camYaw + Math.PI;
    x.fillStyle = "rgba(255,255,255,0.16)";
    x.beginPath();
    x.moveTo(W / 2, W / 2);
    x.arc(W / 2, W / 2, W * 0.42, Math.PI / 2 - cy - 0.55, Math.PI / 2 - cy + 0.55);
    x.closePath();
    x.fill();
    for (const m of this.mobs.list) {
      if (!m.alive || Math.abs(m.pos.x - px) > R || Math.abs(m.pos.z - pz) > R) continue;
      const [mx, my] = at(m.pos.x, m.pos.z);
      dot(x, mx, my, (m.elite ? 3.4 : 2.6) * dpr, m.elite ? "#ffd36b" : "#ff5a4d");
    }
    for (const b of this.bosses()) if (!b.done) { const [bx, by] = at(b.x, b.z); skull(x, bx, by, 6 * dpr); }
    const [hx, hy] = at(HOME.x, HOME.z);
    this.drawStones(x,at,4*dpr);
    house(x, hx, hy, 6 * dpr);
    const [tx, ty] = at(TOWER.x, TOWER.z);
    tower(x, tx, ty, 5 * dpr);
    const [cx, cy2] = at(CASTLE.x, CASTLE.z);
    castle(x, cx, cy2, 6 * dpr);
    x.restore();
    arrow(x, W / 2, W / 2, 7 * dpr, this.facing);
    x.strokeStyle = "rgba(255,255,255,0.75)";
    x.lineWidth = 2 * dpr;
    x.beginPath();
    x.arc(W / 2, W / 2, W / 2 - dpr, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = "#fff";
    x.font = `700 ${10 * dpr}px Pretendard, sans-serif`;
    x.textAlign = "center";
    x.fillText("N", W / 2, 12 * dpr);
  }

  private drawStones(ctx:CanvasRenderingContext2D,at:(x:number,z:number)=>readonly number[],size:number){
    WIND.forEach((w,i)=>{
      const [x,y]=at(w.x,w.z);
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
      ctx.fillStyle=this.save.stones.includes(i)?'#49ffdd':'#b9a4ec';ctx.strokeStyle='#173646';
      ctx.lineWidth=2;ctx.fillRect(-size,-size,2*size,2*size);ctx.strokeRect(-size,-size,2*size,2*size);ctx.restore();
    });
  }
  stoneAt(c:HTMLCanvasElement,x:number,y:number){
    const r=c.getBoundingClientRect(),k=Math.min(r.width/MAP_W,r.height/MAP_H);
    return WIND.findIndex(w=>Math.hypot(x-r.left-r.width/2-w.x*k,y-r.top-r.height/2-(w.z-(BOUNDS.z0+BOUNDS.z1)/2)*k)<17);
  }

  private isleMap(c:HTMLCanvasElement,mini=false){
    const id=this.save.island,ctx=c.getContext('2d')!,w=c.width,h=c.height,k=Math.min(w,h)/(mini?95:135);
    const ox=mini?this.pos.x:center(id),oz=mini?this.pos.z:0;
    const x=(u:number)=>w/2+(u-ox)*k,y=(v:number)=>h/2+(v-oz)*k;
    ctx.clearRect(0,0,w,h);ctx.fillStyle='#163449';ctx.fillRect(0,0,w,h);
    ctx.beginPath();for(let j=0;j<=90;j++){
      const a=j*Math.PI/45,r=(57+Math.sin(a*7)*1.6+Math.cos(a*14)*1.3);ctx.lineTo(x(center(id)+r*Math.cos(a)),y(r*Math.sin(a)));
    }
    ctx.fillStyle=inks[id][0];ctx.fill();ctx.strokeStyle=inks[id][1];ctx.lineWidth=3;ctx.stroke();
    for(const [i,b] of beats.entries())if(b.island===id&&i<=this.save.voyage){
      const active=i===this.save.voyage&&!this.mission;
      dot(ctx,x(b.x),y(b.z),active?7:3,active?'#ffcf62':'#9bc2ca');
      if(active&&!mini)label(ctx,b.task,x(b.x),y(b.z)-14,Math.min(devicePixelRatio,2));
    }
    const alarm=this.mobs.campAlarm;
    if(alarm?.parent){const a=alarm.position;dot(ctx,x(a.x),y(a.z),6,'#ffb24b');if(!mini)label(ctx,'경보석 · 접근해 해제',x(a.x),y(a.z)+20,1)}
    const goal=this.destination();if(goal){dot(ctx,x(goal.x),y(goal.z),7,'#ffda71');if(!mini)label(ctx,this.beat?.task||'',x(goal.x),y(goal.z)-16,1)}
    for(const m of this.mobs.list)if(m.alive&&Math.abs(m.pos.x-center(id))<70)dot(ctx,x(m.pos.x),y(m.pos.z),4,'#fe7866');
    arrow(ctx,x(this.pos.x),y(this.pos.z),10,this.facing);
  }
  /** the big map: whole world, explored parts lit, region names, landmarks */
  drawMap(c: HTMLCanvasElement) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth, ch = c.clientHeight;
    c.width = Math.round(cw * dpr);
    c.height = Math.round(ch * dpr);
    if(this.save.island){this.isleMap(c);return;}
    const x = c.getContext("2d")!, k = Math.min(c.width / MAP_W, c.height / MAP_H);
    const ox = (c.width - MAP_W * k) / 2, oy = (c.height - MAP_H * k) / 2;
    const at = (wx: number, wz: number) => [ox + (wx - BOUNDS.x0) * k, oy + (wz - BOUNDS.z0) * k] as const;
    x.clearRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = true;
    x.drawImage(this.base(), ox, oy, MAP_W * k, MAP_H * k);
    x.drawImage(this.fog(), ox, oy, MAP_W * k, MAP_H * k);
    // region names
    const share = this.exploredShare();
    const labels: [number, number, RegionId][] = [[0, 4, 0]];
    const compact = k/dpr < 1.9;
    x.textAlign = "center";
    for (const [lx, lz, id] of labels) {
      const [tx, ty] = at(lx, lz), r = REGIONS[id];
      x.font = `800 ${(compact?12:15) * dpr}px Pretendard, sans-serif`;
      x.lineWidth = 4 * dpr;
      x.strokeStyle = "rgba(15,20,28,0.85)";
      x.strokeText(r.name, tx, ty);
      x.fillStyle = "#fff";
      x.fillText(r.name, tx, ty);
      if(compact) continue;
      x.font = `700 ${12 * dpr}px Pretendard, sans-serif`;
      const sub = `${r.diff} · Lv.${r.lv[0]}~${r.lv[1]} · ${Math.round(share[id] * 100)}% 탐험`;
      x.strokeText(sub, tx, ty + 16 * dpr);
      x.fillStyle = r.color;
      x.fillText(sub, tx, ty + 16 * dpr);
    }
    const [hx, hy] = at(HOME.x, HOME.z);
    house(x, hx, hy, 8 * dpr);
    label(x, "표류 해안", hx, hy + 18 * dpr, dpr);
    const [tx, ty] = at(TOWER.x, TOWER.z);
    tower(x, tx, ty, 7 * dpr);
    label(x, "고대 첨탑", tx + 10 * dpr, ty + 4 * dpr, dpr, "left");
    const [cx, cy2] = at(CASTLE.x, CASTLE.z);
    castle(x, cx, cy2, 8 * dpr);
    label(x, "기록관", cx + 12 * dpr, cy2 + 4 * dpr, dpr, "left");
    const [vx, vy] = at(TOWN.x, TOWN.z);
    label(x, "푸른샘 마을", vx + 14 * dpr, vy + 4 * dpr, dpr, "left");
    for (const b of this.bosses()) {
      const [bx, by] = at(b.x, b.z);
      if (b.done) dot(x, bx, by, 5 * dpr, "#7d8a96");
      else skull(x, bx, by, 9 * dpr);
      const above=b.z<=-150;
      if(b.x===this.guardian.spec.arena.x){label(x,b.name,bx-14*dpr,by+4*dpr,dpr,'right');continue;}
      label(x, b.done && b.x===RUINS.x ? `${b.name} (처치)` : b.name, bx, by+(above?-14:20)*dpr, dpr);
    }
    const goal=this.destination();if(goal&&Math.abs(goal.x)<80){const [gx,gy]=at(goal.x,goal.z);dot(x,gx,gy,5*dpr,'#ffdf74');}
    if(this.save.chart&&!this.save.treasure){const [a,b]=at(23,28);dot(x,a,b,5*dpr,'#ffd160');label(x,'묻힌 보물',a+8*dpr,b,dpr,'left');}
    for(const a of this.save.structures)if(!a.type){const [u,v]=at(a.x,a.z);dot(x,u,v,4*dpr,'#ff9057');}
    this.drawStones(x,at,5*dpr);
    const [px, py] = at(this.pos.x, this.pos.z);
    arrow(x, px, py, 9 * dpr, this.facing);
  }


  labels:HTMLElement|null=null;
  private marker=new THREE.Vector3();
  private placeLabels(){
    if(!this.labels)return;
    this.camera.updateMatrixWorld();
    const selected=this.canUseAttack()?this.interactKind:null;
    const used:{x:number; y:number}[]=[];
    const width=this.host.clientWidth,height=this.host.clientHeight;
    for(const el of this.labels.children as HTMLCollectionOf<HTMLElement>){
      const id=el.dataset.shop as ShopId|undefined;
      const at=id?this.resident(id):selected==='story'?this.storyPoint:selected==='spot'?this.arc.spots[this.spot]?.at:selected==='tree'?this.interactTree?.mesh.position:selected==='stone'?this.world.rocks[this.rock]:selected==='chest'?this.world.chest.g.position:selected==='wind'?WIND[this.windIndex]:null;
      const active=id?selected==='shop'&&this.interactShop===id:!!at;
      if(id&&selected==='story'&&this.beat?.npc===id){el.hidden=true;continue;}
      if(!at||Math.hypot(at.x-this.pos.x,at.z-this.pos.z)>27){el.hidden=true;continue;}
      const ground='y' in at?Number(at.y):groundH(at.x,at.z);
      const v=this.marker.set(at.x,ground+(id?3.3:selected==='stone'?1.3:2.1),at.z).project(this.camera);
      el.hidden=v.z>1||v.z<0||Math.abs(v.x)>.97||Math.abs(v.y)>.97;
      if(el.hidden)continue;
      el.classList.toggle('selected',active);
      const x=(1+v.x)*width/2;
      let y=(1-v.y)*height/2;
      while(used.some(p=>Math.abs(p.x-x)<148&&Math.abs(p.y-y)<39))y-=40;
      if(y<36&&!active){el.hidden=true;continue;}
      used.push({x,y});el.style.left=`${x}px`;el.style.top=`${Math.max(36,y)}px`;
    }
  }
  guide:ShopId|null=null;
  resident(id:ShopId){return this.town.npcs.find(n=>n.shop===id)!.pos;}
  tracking:ShopId|'treasure'|null=null;
  request(id:ShopId){
    const s=this.save;
    const tasks={
      lord:['불씨를 지켜라','마을 밖 평지에 모닥불 설치',s.camped,40,{x:9,z:51}],
      hunter:['별빛을 좇아서','동쪽 초원에서 별빛 갈기 사냥',s.rare>0,100,{x:38,z:19}],
      tailor:['첫 사냥','몬스터 한 마리 사냥',s.kills>0,35,{x:-30,z:16}],
      merchant:['잊힌 길','숲의 갈림길 바람석 활성화',s.stones.includes(2),40,WIND[2]],
      smith:['돌의 결','바위 한 번 채광',s.quarried,45,this.world.rocks.find((_,i)=>!(s.mined[i]>Date.now())&&Math.abs(_.x)<70&&_.z>-112&&_.z<50)],
      barber:['별꽃 한 다발','분홍색 별꽃 약초 채집',Object.keys(s.pickedHerbs).length>0,30,this.arc.spots[4].at],
    } as const;
    const [name,task,done,gold,to]=tasks[id];
    return {name,task,done,gold,to,state:s.requests[id]||0};
  }
  takeRequest(id:ShopId){
    const q=this.request(id);if(!this.atShop(id)||q.state===2)return;
    if(!q.state){this.save.requests[id]=1;this.tracking=id;}
    else if(q.done){this.save.requests[id]=2;this.save.gold+=q.gold;this.gain(30);if(this.tracking===id)this.tracking=null;}
    this.commit();
  }
  chapters(){
    const s=this.save;
    return [
      {title:'프롤로그 · 표류자',tasks:['난파선 조사','북쪽 기록관에서 레온 만나기'],done:[s.wreck,s.met],gold:50,xp:60},
      {title:'1장 · 새로운 땅의 생존자',tasks:['마을 밖에서 가방 → 건축 → 모닥불 설치','몬스터 한 마리 사냥','고대 석문 조사','가이아 혼 처치'],done:[s.camped,s.kills>0,s.relic,s.guardian],gold:180,xp:200},
    ];
  }
  private destination(){
    const s=this.save;
    if(this.guide)return this.resident(this.guide);
    if(this.tracking==='treasure')return this.arc.spots[2].at;
    if(this.tracking){const q=this.request(this.tracking);return q.done?this.resident(this.tracking):q.to;}
    if(this.mission||s.chapter>=2)return this.beat?.island===s.island?this.storyPoint:undefined;
    if(!s.wreck)return this.arc.spots[0].at;
    if(!s.met)return this.resident('lord');
    if(!s.camped)return {x:9,z:51};
    if(!s.kills){
      let best=Infinity,target;
      for(const m of this.mobs.list)if(m.alive&&!m.rare){const score=m.lv*500+m.pos.distanceTo(this.pos);if(score<best){best=score;target=m.pos;}}
      return target;
    }
    if(!s.relic)return this.arc.spots[1].at;
    if(!s.guardian)return GOLEMS[0].arena;
  }
  private progress(){
    const s=this.save,list=this.chapters();
    while(list[s.chapter]?.done.every(Boolean)&&(s.chapter!==1||s.saga>=12)){
      const c=list[s.chapter++];s.gold+=c.gold;this.gain(c.xp);
      this.onToast(`${c.title} 완료 · 경험치 +${c.xp} · 골드 +${c.gold}`,'good');
      this.persist();
    }
    if(this.tracking==='treasure'&&s.treasure)this.tracking=null;
    const c=list[s.chapter], to=this.destination();
    if(s.chapter>=1)this.syncVoyage();
    const id=this.tracking,quest=id&&id!=='treasure'?this.request(id):null;
    let waypoint=to;
    if(to&&!s.island&&inTown(to.x,to.z)&&this.pos.z>-24)waypoint={x:0,z:-26};
    else if(to&&!s.island&&inTown(to.x,to.z)&&this.pos.z>-34&&to.z<-37)waypoint={x:0,z:-36};
    else if(to&&!s.island&&inTown(to.x,to.z)){
      const p=this.pos,side=p.x<0?-1:1;
      if(p.z>-43&&to.z<-48&&Math.abs(p.x)<6)waypoint={x:side*4,z:-45};
      else if(p.z<=-43&&p.z>-50&&to.z<-49)waypoint={x:side*4,z:-52};
      else if(p.z<-49&&to.z>-43&&Math.abs(p.x)<6)waypoint={x:side*4,z:-48};
      else if(p.z>=-49&&p.z<-43&&to.z>-43)waypoint={x:side*4,z:-41};
      else if(to.z<-70&&Math.abs(to.x)<12&&p.z>-68)waypoint={x:0,z:-69};
    }
    const dx=waypoint?waypoint.x-this.pos.x:0,dz=waypoint?waypoint.z-this.pos.z:0;
    const mapped=(this.guide||id)?0:this.beat?.island;
    const crossing=mapped!==undefined&&s.island!==mapped;
    return {meters:!crossing&&to?Math.round(Math.hypot(dx,dz)):-1,
      bearing:Math.round((Math.atan2(dx,-dz)+this.camYaw)*180/Math.PI),
      chapter:this.guide?'마을 안내':id?quest?.name??'보물 지도':this.mission?`${this.mission.kind==='trial'?'거대 보스':this.mission.kind==='side'?'동료 의뢰':s.chapter+'장'} · ${this.mission.title}`:c?.title??titles[s.chapter]??'에테르 · 자유 탐험',
      objective:crossing?`지도 → ${seas[mapped]} 항해`:this.guide?`${names[this.guide]} · ${services[this.guide]}`:id?id==='treasure'?'해안 북동쪽 땅을 조사하기':quest?.done?`${names[id]}에게 보고하기`:quest!.task:this.mission?`${this.mission.task} ${this.pending?`· ${this.pending}마리`:`${this.mission.stage+1}/${this.mission.kind==='trial'?trials[s.island-6].length:3}`}`:c?c.tasks[c.done.indexOf(false)]:this.beat?.task??'여정 완료 · 모험 일지에서 다시 읽기'};
  }

  private get attackSpeed() { return this.item.affix === 'swift' ? 1.15 : 1; }
  private pushHud() {
    const attack = this.attack;
    const fb = this.golems.find(g=>g.awake && Math.abs(g.pos.x-this.pos.x)<100);
    const label = { story:this.beat?.boss?'전투':this.beat?.npc||['person','pair'].includes(this.beat?.prop??'')?'대화':this.beat?.prop==='tower'?'점등':'조사',spot:this.spot>=4?'약초 채집':this.spot===2?'발굴':'조사',tree: "벌목", stone:'채광', chest: "열기", shop: this.interactShop?`${names[this.interactShop]} · 대화`:'대화', wind:'활성화' } as const;
    let danger='',near=18;
    for(const m of this.mobs.list){
      if(!m.aggro)continue;
      const x=m.pos.x-this.pos.x,z=m.pos.z-this.pos.z,d=Math.hypot(x,z);
      const a=Math.atan2(x,-z)+this.camYaw;
      if(d<near&&Math.cos(a)<.5){near=d;danger=Math.cos(a)<-.7?'↓ 뒤쪽':Math.sin(a)>0?'오른쪽 →':'← 왼쪽'}
    }
    const h: Hud = {danger,
      camp:this.arc.mode,reason:this.arc.mode>=0?this.travelBlock()||this.arc.reason:'',spot:this.interactKind==='story'?this.beat?.task??'':this.arc.spots[this.spot]?.name??'',failed:this.failedSave,
      hp: Math.ceil(this.hp),
      job:this.job[0],ability:this.job[3],jobCd:Math.ceil(this.jobCd),buff:Math.ceil(this.buff),sprint:this.sprint||this.input.runToggle,
      attackLabel:this.arc.mode>=0?(this.arc.mode===4?'철거':'설치'):this.canUseAttack()&&this.interactKind?label[this.interactKind]:'공격',
      maxHp:this.maxHp, level:this.save.level, xp:this.save.xp, points:this.save.points, climbing:this.climbing,
      ...this.progress(),
      boss: fb ? Math.max(0, fb.hp / fb.max) : null,
      bossName: fb?.spec.name ?? "",
      region: this.save.island?{id:10+this.save.island,name:seas[this.save.island],color:inks[this.save.island][2],diff:['','보통','보통','어려움','어려움','매우 어려움','거대 보스','거대 보스','거대 보스'][this.save.island]}:{ id: this.region, name: REGIONS[this.region].name, diff: REGIONS[this.region].diff, color: REGIONS[this.region].color },
      hotbar: this.save.hotbar.map((uid) => {
        const w = uid == null ? null : this.save.weapons.find((v) => v.uid === uid);
        return w ? { uid: w.uid, name: itemName(w), color: RARITY[w.rarity].color, type: w.type, rarity: w.rarity, off: !this.trained(w.type) } : null;
      }),
      slot: this.save.hotbar.indexOf(this.item.uid),
      main: this.save.main,
      quality: this.quality,
      dead: this.dead > 0,
      done: this.save.chapter>=2,
      dodgeReady: !this.dodge && this.dodgeCd <= 0 && !this.tired && this.stamina >= this.dodgeCost() * 0.6,
      weapon: { name: itemName(this.item), color: RARITY[this.item.rarity].color, power: this.power(this.item), type: this.item.type, rarity: this.item.rarity, off: this.mainMul() < 1 },
      attackCd: attack ? Math.ceil(Math.max(0,attack.sw.dur-attack.t)*10/this.attackSpeed)/10 : 0,
      skill: { name: this.wdef.skillName, cd: Math.min(1,Math.ceil(this.skillCd*10)/10/(this.wdef.skillCd*(this.item.affix==='focus'?.7:1))), seconds: Math.ceil(this.skillCd*10)/10 },
      view: this.viewName(),
      stamina: Math.round(this.stamina) / this.energy,
      tired: this.tired,
      stamWarn: this.stamWarn,
      bagNew: this.save.weapons.some((w) => w.isNew),
      potions: this.save.potions,
      armor: Math.round(damageCut(this.save.gear) * 100),
      town: inTown(this.pos.x, this.pos.z),
      foe: this.lastFoe && this.lastFoeT > 0 && this.lastFoe.alive ? { name: this.lastFoe.name, hp: Math.round((this.lastFoe.hp / this.lastFoe.maxHp) * 100) / 100, elite: this.lastFoe.elite } : null,
    };
    const j = JSON.stringify(h);
    if (j !== this.hudJson) { this.hudJson = j; this.onHud(h); }
  }
}


const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;

/** weapon rarity roll; farther regions shift the odds up a little, legends stay rare */
export function rollRarity(tier: 0 | 1, reg: number, r: number) {
  if (tier === 1) {
    const hero = 0.25 + 0.04 * reg, leg = 0.03 + 0.01 * reg;
    return r < 1 - hero - leg ? 1 : r < 1 - leg ? 2 : 3;
  }
  const rare = 0.17 + 0.04 * reg, hero = 0.027 + 0.013 * reg, leg = 0.003 + 0.0025 * reg;
  return r < 1 - rare - hero - leg ? 0 : r < 1 - hero - leg ? 1 : r < 1 - leg ? 2 : 3;
}

function dot(x: CanvasRenderingContext2D, px: number, py: number, r: number, c: string) {
  x.fillStyle = c;
  x.strokeStyle = "rgba(20,24,30,0.8)";
  x.lineWidth = r * 0.45;
  x.beginPath();
  x.arc(px, py, r, 0, Math.PI * 2);
  x.fill();
  x.stroke();
}
function arrow(x: CanvasRenderingContext2D, px: number, py: number, s: number, facing: number) {
  x.save();
  x.translate(px, py);
  x.rotate(-facing + Math.PI);
  x.fillStyle = "#ffffff";
  x.strokeStyle = "#1d6fd8";
  x.lineWidth = s * 0.3;
  x.beginPath();
  x.moveTo(0, -s * 1.2);
  x.lineTo(s * 0.85, s * 0.9);
  x.lineTo(0, s * 0.45);
  x.lineTo(-s * 0.85, s * 0.9);
  x.closePath();
  x.stroke();
  x.fill();
  x.restore();
}
function house(x: CanvasRenderingContext2D, px: number, py: number, s: number) {
  x.fillStyle = "#ffb347";
  x.strokeStyle = "rgba(20,24,30,0.85)";
  x.lineWidth = s * 0.3;
  x.beginPath();
  x.moveTo(px, py - s);
  x.lineTo(px + s, py);
  x.lineTo(px + s * 0.7, py);
  x.lineTo(px + s * 0.7, py + s * 0.8);
  x.lineTo(px - s * 0.7, py + s * 0.8);
  x.lineTo(px - s * 0.7, py);
  x.lineTo(px - s, py);
  x.closePath();
  x.stroke();
  x.fill();
}
function tower(x: CanvasRenderingContext2D, px: number, py: number, s: number) {
  x.fillStyle = "#cfc6b5";
  x.strokeStyle = "rgba(20,24,30,0.85)";
  x.lineWidth = s * 0.3;
  x.beginPath();
  x.rect(px - s * 0.6, py - s, s * 1.2, s * 2);
  x.stroke();
  x.fill();
  x.fillStyle = "#ffd36b";
  x.fillRect(px - s * 0.25, py - s * 0.6, s * 0.5, s * 0.5);
}
function castle(x: CanvasRenderingContext2D, px: number, py: number, s: number) {
  x.fillStyle = "#e9e4da";
  x.strokeStyle = "rgba(20,24,30,0.85)";
  x.lineWidth = s * 0.28;
  x.beginPath();
  x.moveTo(px - s, py + s * 0.8);
  x.lineTo(px - s, py - s * 0.9);
  x.lineTo(px - s * 0.6, py - s * 0.9);
  x.lineTo(px - s * 0.6, py - s * 0.5);
  x.lineTo(px - s * 0.2, py - s * 0.5);
  x.lineTo(px - s * 0.2, py - s * 0.9);
  x.lineTo(px + s * 0.2, py - s * 0.9);
  x.lineTo(px + s * 0.2, py - s * 0.5);
  x.lineTo(px + s * 0.6, py - s * 0.5);
  x.lineTo(px + s * 0.6, py - s * 0.9);
  x.lineTo(px + s, py - s * 0.9);
  x.lineTo(px + s, py + s * 0.8);
  x.closePath();
  x.stroke();
  x.fill();
  x.fillStyle = "#3f66c8";
  x.fillRect(px - s * 0.25, py + s * 0.1, s * 0.5, s * 0.7);
}
function skull(x: CanvasRenderingContext2D, px: number, py: number, s: number) {
  x.fillStyle = "#ff4d5e";
  x.strokeStyle = "rgba(20,24,30,0.9)";
  x.lineWidth = s * 0.25;
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? s * 0.5 : s;
    x.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
  }
  x.closePath();
  x.stroke();
  x.fill();
}
function label(x: CanvasRenderingContext2D, t: string, px: number, py: number, dpr: number, align: CanvasTextAlign = "center") {
  x.font = `700 ${12 * dpr}px Pretendard, sans-serif`;
  x.textAlign = align;
  x.lineWidth = 3.5 * dpr;
  x.strokeStyle = "rgba(15,20,28,0.85)";
  x.strokeText(t, px, py);
  x.fillStyle = "#fff";
  x.fillText(t, px, py);
}

const BLADE: Record<Base, number> = { sword: 1.1, greatsword: 1.85, dagger: 0.48, dual: 0.74, spear: 1.95, hammer: 1.2, bow: 0.5 };
const FP_ANCHOR_R = new THREE.Vector3(0.46, -0.66, 0.06);
const FP_ANCHOR_L = new THREE.Vector3(-0.46, -0.66, 0.06);
type FpArm = { g: THREE.Group; fore: THREE.Mesh; bracer: THREE.Mesh; hand: THREE.Mesh; sleeve: THREE.Mesh };

function makeFpArm(): FpArm {
  const g = new THREE.Group();
  const foreGeo = new THREE.BoxGeometry(0.085, 0.085, 1);
  foreGeo.translate(0, 0, 0.5);
  const lm = (c: string) => new THREE.MeshLambertMaterial({ color: c });
  const fore = new THREE.Mesh(foreGeo, lm("#f1c7a0"));
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.2), lm("#2f6fd0"));
  sleeve.position.z = 0.06;
  const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.12), lm("#7a5234"));
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.095, 0.11), lm("#f1c7a0"));
  g.add(fore, sleeve, bracer, hand);
  return { g, fore, bracer, hand, sleeve };
}
const zAxis = new THREE.Vector3(0, 0, 1), armDir = new THREE.Vector3();
function placeFpArm(a: FpArm, from: THREE.Vector3, to: THREE.Vector3 | null) {
  a.g.visible = !!to;
  if (!to) return;
  armDir.copy(to).sub(from);
  const len = armDir.length();
  a.g.position.copy(from);
  a.g.quaternion.setFromUnitVectors(zAxis, armDir.divideScalar(len));
  a.fore.scale.z = len;
  a.bracer.position.z = len - 0.13;
  a.hand.position.z = len - 0.01;
}
