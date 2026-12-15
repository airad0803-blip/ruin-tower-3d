export type Action = "job" | "attack" | "dodge" | "jump" | "t1" | "t2" | "t3" | "t4" | "t5" | "skill" | "view" | "bag" | "swap" | "zoomIn" | "zoomOut" | "map" | "potion";

export class Input {
  move = { x: 0, y: 0 };
  look = { dx: 0, dy: 0 };
  zoom = 0;
  pressed = new Set<Action>();
  private keys = new Set<string>();
  touchJump = false;
  runToggle=false;
  captureMouse=false;
  duck=false;
  get crouch(){return this.duck||this.keys.has('KeyC')}
  get running(){return this.runToggle || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');}
  get holdingJump() { return this.touchJump || this.keys.has('Space'); }
  private joyId: number | null = null;
  private joyOx = 0;
  private joyOy = 0;
  private joyVec = { x: 0, y: 0 };
  private camId: number | null = null;
  private camX = 0;
  private camY = 0;
  private pinchId: number | null = null;
  private pinchX = 0;
  private pinchY = 0;
  private pinchD = 0;
  private mouseDown = { x: 0, y: 0, moved: 0 };
  private off: (() => void)[] = [];

  constructor(private layer: HTMLElement, private joyBase: HTMLElement, private joyKnob: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, ev: K | string, fn: (e: any) => void, opt?: AddEventListenerOptions) => {
      t.addEventListener(ev, fn, opt);
      this.off.push(() => t.removeEventListener(ev, fn, opt));
    };
    on(layer, "pointerdown", (e: PointerEvent) => this.down(e));
    on(window, "pointermove", (e: PointerEvent) => this.moveEv(e));
    on(window, "pointerup", (e: PointerEvent) => this.up(e));
    on(window, "pointercancel", (e: PointerEvent) => this.up(e));
    on(layer, "contextmenu", (e: Event) => e.preventDefault());
    on(layer, "wheel", (e: WheelEvent) => { this.zoom += e.deltaY * 0.01; e.preventDefault(); }, { passive: false });
    on(window, "keydown", (e: KeyboardEvent) => this.key(e, true));
    on(window, "keyup", (e: KeyboardEvent) => this.key(e, false));
    on(window, "blur", () => { this.duck=false;this.touchJump=false; this.keys.clear(); this.joyRelease(); this.camId = null; this.pinchId = null; });
    on(document, "gesturestart", (e: Event) => e.preventDefault());
    this.joyIdle();
  }

  dispose() { this.off.forEach((f) => f()); }

  press(a: Action) { this.pressed.add(a); }
  take(a: Action) { const h = this.pressed.has(a); this.pressed.delete(a); return h; }

  private locked() { return document.pointerLockElement === this.layer; }

  private down(e: PointerEvent) {
    e.preventDefault();
    if (e.pointerType === "mouse") {
      if (this.locked()) {
        if (e.button === 0) this.press("attack");
        if (e.button === 2) this.press("skill");
        return;
      }
      this.camId = e.pointerId;
      this.camX = e.clientX;
      this.camY = e.clientY;
      this.mouseDown = { x: e.clientX, y: e.clientY, moved: 0 };
      return;
    }
    if (e.clientX < innerWidth * 0.42 && this.joyId === null) {
      this.joyId = e.pointerId;
      this.joyOx = Math.max(80, Math.min(innerWidth * 0.42 - 60, e.clientX));
      this.joyOy = Math.max(innerHeight * 0.35, Math.min(innerHeight - 80, e.clientY));
      this.joyBase.style.opacity = "1";
      this.joyBase.style.transform = `translate(${this.joyOx - 70}px, ${this.joyOy - 70}px)`;
      this.joyStick(e.clientX, e.clientY);
    } else if (this.camId === null) {
      this.camId = e.pointerId;
      this.camX = e.clientX;
      this.camY = e.clientY;
    } else if (this.pinchId === null) {
      this.pinchId = e.pointerId;
      this.pinchX = e.clientX;
      this.pinchY = e.clientY;
      this.pinchD = Math.hypot(this.pinchX - this.camX, this.pinchY - this.camY);
    }
  }

  private moveEv(e: PointerEvent) {
    if (this.locked() && e.pointerType === "mouse") {
      this.look.dx += e.movementX * 0.55;
      this.look.dy += e.movementY * 0.55;
      return;
    }
    if (e.pointerId === this.joyId) this.joyStick(e.clientX, e.clientY);
    else if (e.pointerId === this.pinchId || (this.pinchId !== null && e.pointerId === this.camId)) {
      if (e.pointerId === this.pinchId) { this.pinchX = e.clientX; this.pinchY = e.clientY; }
      else { this.camX = e.clientX; this.camY = e.clientY; }
      const d = Math.hypot(this.pinchX - this.camX, this.pinchY - this.camY);
      this.zoom -= (d - this.pinchD) * 0.035;
      this.pinchD = d;
    } else if (e.pointerId === this.camId) {
      const dx = e.clientX - this.camX, dy = e.clientY - this.camY;
      this.look.dx += dx;
      this.look.dy += dy;
      this.mouseDown.moved += Math.abs(dx) + Math.abs(dy);
      this.camX = e.clientX;
      this.camY = e.clientY;
    }
  }

  private up(e: PointerEvent) {
    if (e.pointerId === this.joyId) this.joyRelease();
    if (e.pointerId === this.pinchId) { this.pinchId = null; return; }
    if (e.pointerId === this.camId && this.pinchId !== null) {
      // the second finger keeps steering the camera
      this.camId = this.pinchId;
      this.camX = this.pinchX;
      this.camY = this.pinchY;
      this.pinchId = null;
      return;
    }
    if (e.pointerId === this.camId) {
      this.camId = null;
      if (e.pointerType === "mouse" && this.mouseDown.moved < 6 && e.target === this.layer) {
        if(e.button===2)this.press('skill');else if(e.button===0)this.press('attack');
        if(this.captureMouse)try { (this.layer.requestPointerLock as any)?.call(this.layer)?.catch?.(() => {}); } catch { /* not allowed here */ }
      }
    }
  }

  private joyStick(x: number, y: number) {
    let dx = x - this.joyOx, dy = y - this.joyOy;
    const d = Math.hypot(dx, dy), R = 60;
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    this.joyVec = { x: dx / R, y: -dy / R };
    this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  private joyRelease() {
    this.joyId = null;
    this.joyVec = { x: 0, y: 0 };
    this.joyIdle();
  }

  private joyIdle() {
    this.joyBase.style.opacity = "0.45";
    this.joyBase.style.transform = `translate(${Math.max(40, innerWidth * 0.1)}px, ${innerHeight - 200}px)`;
    this.joyKnob.style.transform = "translate(0px, 0px)";
  }

  private key(e: KeyboardEvent, down: boolean) {
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    const k = e.code;
    if (down && !e.repeat) {
      const map: Record<string, Action> = {
        Space: "jump", KeyR:'job',
        Digit1: "t1", Digit2: "t2", Digit3: "t3", Digit4: "t4", Digit5: "t5", KeyM: "map", KeyJ: "attack", KeyK: "dodge",
        KeyQ: "skill", KeyL: "skill", KeyV: "view", Tab: "bag", KeyI: "bag", KeyX: "swap", KeyH: "potion",
        Minus: "zoomOut", Equal: "zoomIn", NumpadSubtract: "zoomOut", NumpadAdd: "zoomIn",
      };
      if (map[k]) { this.press(map[k]); e.preventDefault(); }
    }
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  /** combine stick and keys; y = forward */
  update() {
    let x = this.joyVec.x, y = this.joyVec.y;
    const k = this.keys;
    const kx = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const ky = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    if (kx || ky) {
      const l = Math.hypot(kx, ky);
      x = kx / l;
      y = ky / l;
    }
    this.move.x = x;
    this.move.y = y;
  }
}
