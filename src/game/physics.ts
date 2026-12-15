export const STEP_UP = 0.5;

/** oriented box, yaw like three.js rotation.y; walkable top at y1 */
export type Box = { x: number; z: number; hx: number; hz: number; yaw: number; y0: number; y1: number; c: number; s: number; walk: boolean };
export type Circle = { x: number; z: number; r: number; y0: number; y1: number; walk: boolean; on: boolean; noCam?: boolean };

export function makeBox(x: number, z: number, hx: number, hz: number, yaw: number, y0: number, y1: number, walk = true): Box {
  return { x, z, hx, hz, yaw, y0, y1, c: Math.cos(yaw), s: Math.sin(yaw), walk };
}

export class Physics {
  boxes = new Set<Box>();
  climbTop(x:number,z:number,y:number) {
    let top=Infinity;
    for(const b of this.boxes){
      if(b.y0>y+1.5 || b.y1<=y+.05 || b.y1>=top) continue;
      const [u,v]=this.local(b,x,z);
      if(Math.abs(u)<=b.hx+.08 && Math.abs(v)<=b.hz+.08) top=b.y1;
    }
    for(const c of this.circles){
      if(c.on && c.walk && c.y0<=y+1.5 && c.y1>y+.05 && Math.hypot(x-c.x,z-c.z)<=c.r+.08) top=Math.min(top,c.y1);
    }
    return top;
  }
  circles = new Set<Circle>();

  local(b: Box, x: number, z: number) {
    const dx = x - b.x, dz = z - b.z;
    return [b.c * dx - b.s * dz, b.s * dx + b.c * dz];
  }

  /** highest walkable surface under (x,z) that is not above feet + reach */
  support(x: number, z: number, feet: number, reach: number) {
    let best = -1e9;
    const lim = feet + reach;
    for (const b of this.boxes) {
      if (!b.walk || b.y1 > lim || b.y1 <= best) continue;
      const [lx, lz] = this.local(b, x, z);
      if (Math.abs(lx) <= b.hx + 0.2 && Math.abs(lz) <= b.hz + 0.2) best = b.y1;
    }
    for (const c of this.circles) {
      if (!c.on || !c.walk || c.y1 > lim || c.y1 <= best) continue;
      if (Math.hypot(x - c.x, z - c.z) <= c.r + 0.1) best = c.y1;
    }
    return best;
  }

  /** is this point inside a solid (used to keep the camera out of walls) */
  inside(x: number, y: number, z: number, pad = 0.25) {
    for (const b of this.boxes) {
      if (y < b.y0 - pad || y > b.y1 + pad) continue;
      const [lx, lz] = this.local(b, x, z);
      if (Math.abs(lx) < b.hx + pad && Math.abs(lz) < b.hz + pad) return true;
    }
    for (const c of this.circles) {
      if (!c.on || c.noCam || c.r < 0.8 || y < c.y0 || y > c.y1 + pad) continue;
      if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;
    }
    return false;
  }

  /** push a vertical capsule (as circle) out of solids overlapping its height */
  pushOut(p: { x: number; z: number }, feet: number, height: number, r: number) {
    for (let iter = 0; iter < 2; iter++) {
      for (const b of this.boxes) {
        if (b.y1 <= feet + STEP_UP || b.y0 >= feet + height) continue;
        const [lx, lz] = this.local(b, p.x, p.z);
        if (Math.abs(lx) > b.hx + r || Math.abs(lz) > b.hz + r) continue;
        const qx = Math.max(-b.hx, Math.min(b.hx, lx)), qz = Math.max(-b.hz, Math.min(b.hz, lz));
        let ddx = lx - qx, ddz = lz - qz;
        const d = Math.hypot(ddx, ddz);
        let px = 0, pz = 0;
        if (d > 1e-5) {
          if (d >= r) continue;
          px = (ddx / d) * (r - d);
          pz = (ddz / d) * (r - d);
        } else {
          const ox = b.hx - Math.abs(lx), oz = b.hz - Math.abs(lz);
          if (ox < oz) px = Math.sign(lx || 1) * (ox + r);
          else pz = Math.sign(lz || 1) * (oz + r);
        }
        ddx = b.c * px + b.s * pz;
        ddz = -b.s * px + b.c * pz;
        p.x += ddx;
        p.z += ddz;
      }
      for (const c of this.circles) {
        if (!c.on || c.y1 <= feet + STEP_UP || c.y0 >= feet + height) continue;
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d >= m) continue;
        if (d < 1e-5) { p.x += m; continue; }
        p.x = c.x + (dx / d) * m;
        p.z = c.z + (dz / d) * m;
      }
    }
  }
}
