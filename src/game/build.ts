import * as THREE from "three";
import { Physics, makeBox, type Box } from "./physics";
import { makePiece, PIECE_SIZE } from "./models";
import { ARENA, TOWER, HOME, inTown } from "./terrain";
import type { PieceSave, PieceType } from "./save";

export const COST: Record<PieceType, number> = { floor: 2, wall: 2, plank: 1 };
export const PIECE_NAME: Record<PieceType, string> = { floor: "바닥", wall: "벽", plank: "발판" };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

type Piece = PieceSave & { obj: THREE.Object3D; box: Box };

export type Tool = PieceType | "remove";
export type Target = { t: PieceType; ci: number; cj: number; d: number; y: number; existing: Piece | null; block: string | null };

export class Builder {
  pieces: Piece[] = [];
  private ghosts: Record<PieceType, THREE.Object3D>;
  private ghostMat = new THREE.MeshBasicMaterial({ color: "#7dff9a", transparent: true, opacity: 0.45, depthWrite: false });

  constructor(private scene: THREE.Scene, private phys: Physics, private trees: { x: number; z: number; down: boolean }[]) {
    this.ghosts = { floor: makePiece("floor"), wall: makePiece("wall"), plank: makePiece("plank") };
    for (const g of Object.values(this.ghosts)) {
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).material = this.ghostMat; o.castShadow = false; } });
      g.visible = false;
      g.renderOrder = 5;
      scene.add(g);
    }
  }

  static place(p: { t: PieceType; ci: number; cj: number; d: number; y: number }) {
    const cx = p.ci * 2 + 1, cz = p.cj * 2 + 1;
    const [dx, dz] = DIRS[p.d];
    const s = PIECE_SIZE[p.t];
    const alongZ = dz !== 0;
    if (p.t === "wall") {
      const x = cx + dx, z = cz + dz;
      // wall spans across the facing direction
      const yaw = alongZ ? 0 : Math.PI / 2;
      return { x, z, yaw, hx: s.w / 2, hz: s.d / 2, y0: p.y - 0.3, y1: p.y + s.h, objY: p.y - 0.3 };
    }
    const yaw = p.t === "plank" && alongZ ? Math.PI / 2 : 0;
    return { x: cx, z: cz, yaw, hx: s.w / 2, hz: s.d / 2, y0: p.y - s.h, y1: p.y, objY: p.y };
  }

  add(p: PieceSave) {
    const g = Builder.place(p);
    const obj = makePiece(p.t);
    obj.position.set(g.x, g.objY, g.z);
    obj.rotation.y = g.yaw;
    obj.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    this.scene.add(obj);
    const box = makeBox(g.x, g.z, g.hx, g.hz, g.yaw, g.y0, g.y1);
    this.phys.boxes.add(box);
    const piece: Piece = { ...p, obj, box };
    this.pieces.push(piece);
    return piece;
  }

  remove(p: Piece) {
    this.scene.remove(p.obj);
    this.phys.boxes.delete(p.box);
    this.pieces.splice(this.pieces.indexOf(p), 1);
  }

  saveList(): PieceSave[] {
    return this.pieces.map(({ t, ci, cj, d, y }) => ({ t, ci, cj, d, y }));
  }

  /** target slot in front of the player: next cell for floors and planks, own cell's edge for walls */
  private findAt(t: PieceType, ci: number, cj: number, d: number, y: number) {
    return (
      this.pieces.find((p) => {
        if (p.t !== t && !(t !== "wall" && p.t !== "wall")) return false;
        if (Math.abs(p.y - y) > (t === "wall" ? 2 : 1.2)) return false;
        if (t === "wall") {
          const a = Builder.place(p), b = Builder.place({ t, ci, cj, d, y });
          return Math.abs(a.x - b.x) < 0.1 && Math.abs(a.z - b.z) < 0.1;
        }
        return p.ci === ci && p.cj === cj;
      }) ?? null
    );
  }

  /**
   * Target slot in front of the player. Floors and planks go to the first free cell ahead
   * (one or two cells), walls to the edge of the player's own cell. Tool "remove" picks the
   * nearest piece in that direction.
   */
  target(tool: PieceType | "remove", px: number, pz: number, feet: number, camYaw: number, wood: number): Target | null {
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const d = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 0 : 2) : fz > 0 ? 1 : 3;
    const pci = Math.floor(px / 2), pcj = Math.floor(pz / 2);
    const [sx, sz] = DIRS[d];
    const y = Math.round(feet * 20) / 20;
    if (tool === "remove") {
      const hit = this.findAt("wall", pci, pcj, d, y) ?? this.findAt("floor", pci + sx, pcj + sz, d, y) ?? this.findAt("floor", pci, pcj, d, y);
      if (!hit) return null;
      return { t: hit.t, ci: hit.ci, cj: hit.cj, d: hit.d, y: hit.y, existing: hit, block: null };
    }
    const t = tool;
    let ci = pci, cj = pcj, block: string | null = null;
    if (t === "wall") {
      if (this.findAt("wall", ci, cj, d, y)) block = "이 자리에는 이미 벽이 있어요";
    } else {
      ci += sx; cj += sz;
      if (this.findAt(t, ci, cj, d, y)) {
        ci += sx; cj += sz;
        if (this.findAt(t, ci, cj, d, y)) block = "앞으로 조금 더 걸어가서 지으세요";
      }
    }
    const existing = null;
    const g = Builder.place({ t, ci, cj, d, y });
    if (!block) {
      if (Math.hypot(g.x - ARENA.x, g.z - ARENA.z) < ARENA.r + 4 || Math.hypot(g.x - TOWER.x, g.z - TOWER.z) < 11) block = "수호자의 영역에는 지을 수 없어요";
      else if (Math.hypot(g.x - HOME.x, g.z - HOME.z) < 1.8) block = "모닥불 위에는 지을 수 없어요";
      else if (inTown(g.x, g.z)) block = "마을과 성 안에는 지을 수 없어요";
      else if (this.trees.some((tr) => !tr.down && Math.abs(tr.x - g.x) < g.hx + 0.3 && Math.abs(tr.z - g.z) < Math.max(g.hx, g.hz) + 0.3 && (t !== "wall" || Math.hypot(tr.x - g.x, tr.z - g.z) < 1.3))) block = "나무가 있어서 지을 수 없어요";
      else if (wood < COST[t]) block = `목재가 ${COST[t] - wood}개 더 필요해요`;
      else if (this.pieces.length >= 400) block = "더 지을 수 없어요 (최대 400개)";
    }
    return { t, ci, cj, d, y, existing, block };
  }

  showGhost(tg: Target | null) {
    for (const [k, g] of Object.entries(this.ghosts)) g.visible = !!tg && k === tg.t;
    if (!tg) return;
    const g = Builder.place(tg), obj = this.ghosts[tg.t];
    obj.position.set(g.x, g.objY + 0.01, g.z);
    obj.rotation.y = g.yaw;
    obj.scale.setScalar(tg.existing ? 1.06 : 1);
    this.ghostMat.color.set(tg.existing ? "#ff8a3d" : tg.block ? "#ff5a4d" : "#7dff9a");
  }
}
