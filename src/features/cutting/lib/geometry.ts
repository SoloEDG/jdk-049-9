import type {
  DepthLayer,
  EngravedLine,
  EyePose,
  Mesh,
  PuzzleSpec,
  RayHit,
  Screen,
  Triangle,
  Vec3,
} from "./types";

export const EYE_Y = 0;
export const EYE_Z = 0;
export const RIBBON = 4.4; // 刻线在台面上的可视半宽（格）

export const LAYER_META: DepthLayer[] = [
  { id: "near", name: "近层", depth: 0, color: "#8fd0c2" },
  { id: "target", name: "目标层", depth: 0, color: "#f3d27a" },
  { id: "far", name: "远层", depth: 0, color: "#b39bd9" },
];

export function vec(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function scale(a: Vec3, k: number): Vec3 {
  return { x: a.x * k, y: a.y * k, z: a.z * k };
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

/**
 * 平行轴视差投影：以目标层深度 z0 为像平面。
 * 正面（ex=0）时 sx 恒等于世界 x，各深度严格对齐成同一交点；
 * 侧移 ex 时按 (1 - z/z0) 线性散开，近、远层朝相反方向剥离。
 */
export function project(p: Vec3, eye: EyePose, z0: number): Screen {
  return {
    sx: p.x + eye.ex * (1 - p.z / z0),
    sy: p.y,
  };
}

export function eyePosition(eye: EyePose): Vec3 {
  return vec(eye.ex, EYE_Y, EYE_Z);
}

/** 投影逆运算：给定屏幕位置与深度，求该平行视线上该深度的世界点。 */
export function pointAtDepth(
  s: Screen,
  depth: number,
  eye: EyePose,
  z0: number,
): Vec3 {
  return {
    x: s.sx - eye.ex * (1 - depth / z0),
    y: s.sy,
    z: depth,
  };
}

/** 由正面投影线段（穿过交点、给定倾角与半长）反构深度 z 上的三维端点。 */
export function buildLine(
  spec: PuzzleSpec,
  layer: EngravedLine["layer"],
): EngravedLine {
  const depth = spec.depths[layer];
  const z0 = spec.depths[spec.targetLayer];
  const angle = (spec.lineAngles[layer] * Math.PI) / 180;
  const half = spec.lineHalf[layer];
  const dx = Math.cos(angle) * half;
  const dy = Math.sin(angle) * half;
  const sA: Screen = { sx: spec.pivot.x - dx, sy: spec.pivot.y - dy };
  const sB: Screen = { sx: spec.pivot.x + dx, sy: spec.pivot.y + dy };
  const a = pointAtDepth(sA, depth, { ex: 0 }, z0);
  const b = pointAtDepth(sB, depth, { ex: 0 }, z0);
  return { layer, depth, frontAngle: spec.lineAngles[layer], halfLength: half, a, b };
}

export function buildAllLines(spec: PuzzleSpec): EngravedLine[] {
  return (["near", "target", "far"] as const).map((layer) =>
    buildLine(spec, layer),
  );
}

/** Möller–Trumbore：返回射线与三角形的距离参数 t，未命中返回 null。 */
export function rayTriangle(
  origin: Vec3,
  dir: Vec3,
  tri: Triangle,
): number | null {
  const edge1 = sub(tri.b, tri.a);
  const edge2 = sub(tri.c, tri.a);
  const h = cross(dir, edge2);
  const det = dot(edge1, h);
  if (Math.abs(det) < 1e-9) return null;
  const invDet = 1 / det;
  const s = sub(origin, tri.a);
  const u = invDet * dot(s, h);
  if (u < -1e-6 || u > 1 + 1e-6) return null;
  const q = cross(s, edge1);
  const v = invDet * dot(dir, q);
  if (v < -1e-6 || u + v > 1 + 1e-6) return null;
  const t = invDet * dot(edge2, q);
  return t > 1e-6 ? t : null;
}

export interface CastResult {
  hits: RayHit[];
}

/** 射线与轴对齐盒体的板法求交，返回距离 t（未命中 null）。 */
export function rayBox(
  origin: Vec3,
  dir: Vec3,
  min: Vec3,
  max: Vec3,
): number | null {
  let tmin = 0;
  let tmax = Infinity;
  for (const axis of ["x", "y", "z"] as const) {
    const o = origin[axis];
    const d = dir[axis];
    if (Math.abs(d) < 1e-12) {
      if (o < min[axis] || o > max[axis]) return null;
      continue;
    }
    let t1 = (min[axis] - o) / d;
    let t2 = (max[axis] - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin > 1e-6 ? tmin : null;
}

/**
 * 对一条视线做实体投射。平行视线下所有视线方向相同（斜率 ex/z0），
 * 起点取近平面 z=0 上的对应点，命中按 t（深度行程）排序。
 */
export function castRay(
  screen: Screen,
  eye: EyePose,
  meshes: Mesh[],
  z0: number,
): CastResult {
  const origin: Vec3 = { x: screen.sx - eye.ex, y: screen.sy, z: 0 };
  const raw: Vec3 = { x: eye.ex / z0, y: 0, z: 1 };
  const norm = Math.hypot(raw.x, raw.z);
  const dir: Vec3 = { x: raw.x / norm, y: 0, z: raw.z / norm };
  const hits: RayHit[] = [];
  for (const mesh of meshes) {
    let best: number | null = null;
    if (mesh.bounds) {
      best = rayBox(origin, dir, mesh.bounds.min, mesh.bounds.max);
    } else {
      for (const tri of mesh.triangles) {
        const t = rayTriangle(origin, dir, tri);
        if (t !== null && (best === null || t < best)) best = t;
      }
    }
    if (best !== null) {
      hits.push({
        meshId: mesh.id,
        label: mesh.label,
        kind: mesh.kind,
        layer: mesh.layer,
        depth: mesh.depth,
        t: best,
        point: add(origin, scale(dir, best)),
      });
    }
  }
  hits.sort((a, b) => a.t - b.t);
  return { hits };
}

export function layerMeta(layer: EngravedLine["layer"]): DepthLayer {
  return LAYER_META.find((l) => l.id === layer)!;
}
