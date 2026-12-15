import * as THREE from "three";

type P = { m: THREE.Mesh; v: THREE.Vector3; life: number; max: number; grav: number; spin: number };

export class Fx {
  low=false;
  private shard=new THREE.OctahedronGeometry(1);
  impact(at:THREE.Vector3,region:number,color:string){
    const origin=at.clone();origin.y+=.1;
    this.burst(origin,color,region<0?5:14,region===2?9:5,.13,15,.38);
  }
  streak(from:THREE.Vector3,to:THREE.Vector3,color:string,width=.08,life=.22){
    const m=new THREE.Mesh(this.shard,new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false}));
    m.position.lerpVectors(from,to,.5);m.lookAt(to);m.scale.set(width,width,from.distanceTo(to)/2);
    this.scene.add(m);this.beams.push({m,life,max:life});
  }
  flourish(at:THREE.Vector3,color:string,yaw:number,kind:string){
    const x=Math.cos(yaw),z=Math.sin(yaw);
    const pt=(side:number,h:number,d:number)=>new THREE.Vector3(at.x+x*side+z*d,at.y+h,at.z-z*side+x*d);
    if(['staff','ice','book'].includes(kind)){
      for(let i=-2;i<=2;i++){
        const k=kind==='ice'?1.6:.34;
        this.streak(pt(i*k,0,.3),pt(i*k*1.35,kind==='ice'?2.7-Math.abs(i)*.51:1.2,1.2),i%2?color:'#eaffff',kind==='ice'?.32:.09,.36);
      }
    }else if(['harp','song','horn'].includes(kind)){
      for(let j=-2;j<=2;j++){
        const h=.7+Math.abs(j)*.38;
        this.streak(pt(j*.52,h,.45),pt(j*.52,h+.6,.45),color,.055,.48);
        this.streak(pt(j*.52-.32,h-.1,.45),pt(j*.52+.05,h,.45),'#fff2ba',.14,.48);
      }
    }else if(['shield','aegis','guard','bladeguard','charge'].includes(kind)){
      for(let i=-2;i<=2;i++)this.streak(pt(i*.52,.15,.82),pt(i*.55,2.55-.3*Math.abs(i),.98),color,.28,.43);
    }else if(kind==='rain'||kind==='eruption'){
      for(let i=-2;i<=2;i++)this.streak(pt(i*.88+.4,kind==='rain'?6:0,i%2),pt(i*.88,kind==='rain'?.1:3.1-Math.abs(i)*.69,i%2),color,kind==='rain'?.09:.29,.34);
    }else if(['dual','moon','dagger','blink','katana'].includes(kind)){
      for(const d of [-1,1])this.streak(pt(-d*1.5,.26,1),pt(d*1.5,2.22,1.54),color,.11,.16);
    }else{
      for(let j=-1;j<=1;j++)this.streak(pt(j*.44,.7+j*.22,-.9),pt(j*.71,1.13+j*.31,2.8-Math.abs(j)*.9),j===0?'#fff6cb':color,.09,.19);
    }
  }
  private parts: P[] = [];
  private pool: THREE.Mesh[] = [];
  private geo = new THREE.BoxGeometry(1, 1, 1);
  private texts: { el: HTMLDivElement; p: THREE.Vector3; life: number; max: number }[] = [];
  private v = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private overlay: HTMLElement) {}

  burst(at: THREE.Vector3, color: string, n: number, speed: number, size = 0.15, grav = 18, life = 0.6) {
    if(this.low)n=Math.ceil(n*.4);
    for (let i = 0; i < n; i++) {
      const m = this.pool.pop() ?? new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ transparent: true }));
      (m.material as THREE.MeshBasicMaterial).color.set(color);
      (m.material as THREE.MeshBasicMaterial).opacity = 1;
      m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      m.position.copy(at);
      m.visible = true;
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.9 + 0.1;
      const v = new THREE.Vector3(Math.cos(a) * (1 - u * 0.5), u + 0.2, Math.sin(a) * (1 - u * 0.5)).multiplyScalar(speed * (0.5 + Math.random() * 0.7));
      const l = life * (0.7 + Math.random() * 0.6);
      this.parts.push({ m, v, life: l, max: l, grav, spin: (Math.random() - 0.5) * 12 });
    }
  }

  private beams: { m: THREE.Mesh; life: number; max: number }[] = [];

  /** vertical light column (lightning strike) */
  pillar(at: THREE.Vector3, color: string, h: number) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    m.scale.set(0.7, h, 0.7);
    m.position.set(at.x, at.y + h / 2, at.z);
    this.scene.add(m);
    this.beams.push({ m, life: 0.35, max: 0.35 });
  }

  /** short zig line between two points */
  bolt(a: THREE.Vector3, b: THREE.Vector3, color: string) {
    const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8));
    for (const [p, q] of [[a, mid], [mid, b]]) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      const len = p.distanceTo(q);
      m.scale.set(0.09, 0.09, len);
      m.position.copy(p).lerp(q, 0.5);
      m.lookAt(q);
      this.scene.add(m);
      this.beams.push({ m, life: 0.18, max: 0.18 });
    }
  }

  text(at: THREE.Vector3, s: string, cls: string) {
    const el = document.createElement("div");
    el.className = `fx-text ${cls}`;
    el.textContent = s;
    this.overlay.appendChild(el);
    this.texts.push({ el, p: at.clone(), life: 0.9, max: 0.9 });
  }

  update(dt: number, cam: THREE.Camera, w: number, h: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.m.visible = false;
        this.scene.remove(p.m);
        this.pool.push(p.m);
        this.parts.splice(i, 1);
        continue;
      }
      p.v.y -= p.grav * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += p.spin * dt;
      p.m.rotation.y += p.spin * dt;
      (p.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (p.life / p.max) * 2);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const g = this.beams[i];
      g.life -= dt;
      (g.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, g.life / g.max);
      if (g.life <= 0) { this.scene.remove(g.m); (g.m.material as THREE.Material).dispose(); this.beams.splice(i, 1); }
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { t.el.remove(); this.texts.splice(i, 1); continue; }
      const k = 1 - t.life / t.max;
      this.v.copy(t.p).setY(t.p.y + k * 1.2).project(cam);
      if (this.v.z > 1) { t.el.style.opacity = "0"; continue; }
      const x = (this.v.x * 0.5 + 0.5) * w, y = (-this.v.y * 0.5 + 0.5) * h;
      t.el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${k < 0.15 ? 0.6 + k * 4 : 1.2 - k * 0.3})`;
      t.el.style.opacity = String(Math.min(1, t.life * 3));
    }
  }
}
