import type {
  EngravedLine,
  EyePose,
  LineVisibility,
  MaskState,
  Mesh,
  PuzzleSpec,
  SeparationAt,
  SweepResult,
  WindowRange,
} from "./types";
import {
  buildAllLines,
  castRay,
  project,
  RIBBON,
} from "./geometry";
import { allMeshes, evaluateInsertion } from "./mask";

const SAMPLES_PER_LINE = 64;

/**
 * 对每条刻线沿长度采样，逐点做视线投射。
 * 一点可见当且仅当沿该视线命中的第一个实体就是该刻线本身；
 * 否则记录真正挡在前面的实体（含遮片折边造成的自挡）。
 */
export function analyzeVisibility(
  spec: PuzzleSpec,
  eye: EyePose,
  meshes: Mesh[],
): LineVisibility[] {
  const z0 = spec.depths[spec.targetLayer];
  const lines = buildAllLines(spec);
  return lines.map((line) => {
    const samples: { visible: boolean; blocker: string | null; sx: number }[] =
      [];
    for (let i = 0; i <= SAMPLES_PER_LINE; i++) {
      const f = i / SAMPLES_PER_LINE;
      const p = {
        x: line.a.x + (line.b.x - line.a.x) * f,
        y: line.a.y + (line.b.y - line.a.y) * f,
        z: line.depth,
      };
      const screen = project(p, eye, z0);
      const { hits } = castRay(screen, eye, meshes, z0);
      const ownId = `line-${line.layer}`;
      const first = hits[0];
      if (first && first.meshId === ownId) {
        samples.push({ visible: true, blocker: null, sx: screen.sx });
      } else {
        samples.push({
          visible: false,
          blocker: first ? first.label : null,
          sx: screen.sx,
        });
      }
    }
    const visibleCount = samples.filter((s) => s.visible).length;
    const blockers = [
      ...new Set(
        samples
          .filter((s) => !s.visible && s.blocker)
          .map((s) => s.blocker!),
      ),
    ];
    const selfBlocked = blockers.some((b) => b.includes("折边"));
    const pivotSx = project(
      { x: spec.pivot.x, y: spec.pivot.y, z: line.depth },
      eye,
      z0,
    ).sx;
    const left = samples.filter((s) => s.sx < pivotSx);
    const right = samples.filter((s) => s.sx >= pivotSx);
    const ratio = (arr: typeof samples) =>
      arr.length ? arr.filter((s) => s.visible).length / arr.length : 0;
    const total = line.halfLength * 2;
    return {
      layer: line.layer,
      depth: line.depth,
      readable: visibleCount / samples.length,
      visibleLength: (visibleCount / samples.length) * total,
      totalLength: total,
      leftReadable: ratio(left),
      rightReadable: ratio(right),
      blockedBy: blockers,
      selfBlocked,
    };
  });
}

/** 在线段深度平面上，求屏幕列 sx 处与线段的交点 y（无交点返回 null）。 */
function lineYAtScreenX(
  line: EngravedLine,
  sx: number,
  eye: EyePose,
  z0: number,
): number | null {
  const pa = project(line.a, eye, z0);
  const pb = project(line.b, eye, z0);
  const minX = Math.min(pa.sx, pb.sx);
  const maxX = Math.max(pa.sx, pb.sx);
  if (sx < minX - 1e-6 || sx > maxX + 1e-6) return null;
  const span = pb.sx - pa.sx;
  if (Math.abs(span) < 1e-9) return (pa.sy + pb.sy) / 2;
  const f = (sx - pa.sx) / span;
  return pa.sy + (pb.sy - pa.sy) * f;
}

/**
 * 两条刻线在「交点所在屏幕列」上的垂直净间距：
 * 减去各自丝带半宽，正值表示在该列完全分开，负值表示仍重叠。
 * 这是斜视下交点是否散开的直接度量。
 */
export function columnGap(
  a: EngravedLine,
  b: EngravedLine,
  eye: EyePose,
  z0: number,
  pivotX: number,
): number {
  const ya = lineYAtScreenX(a, pivotX, eye, z0);
  const yb = lineYAtScreenX(b, pivotX, eye, z0);
  if (ya === null || yb === null) return -Infinity;
  return Math.abs(ya - yb) - RIBBON * 2;
}

function rangesFromFlags(xs: number[], flags: boolean[]): WindowRange[] {
  const ranges: WindowRange[] = [];
  let start: number | null = null;
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] && start === null) start = xs[i];
    if ((!flags[i] || i === flags.length - 1) && start !== null) {
      const end = xs[i - 1] ?? xs[i];
      ranges.push({ from: start, to: end, width: end - start });
      start = null;
    }
  }
  return ranges;
}

function intersectRanges(a: WindowRange[], b: WindowRange[]): WindowRange[] {
  const out: WindowRange[] = [];
  for (const r of a) {
    for (const s of b) {
      const from = Math.max(r.from, s.from);
      const to = Math.min(r.to, s.to);
      if (to - from > 0.5) out.push({ from, to, width: to - from });
    }
  }
  return out;
}

function widest(ranges: WindowRange[]): WindowRange | null {
  return ranges.reduce<WindowRange | null>(
    (best, r) => (best === null || r.width > best.width ? r : best),
    null,
  );
}

/**
 * 沿有限侧移轨迹逐点扫描。严格区分：
 * - 单个深度对的几何分离窗口；
 * - 两个深度对共同达标的公共窗口（不把各自最佳窗口合算）；
 * - 再叠加可读/可插入/非自挡后的可证明窗口。
 */
export function sweepTrack(spec: PuzzleSpec, mask: MaskState): SweepResult {
  const z0 = spec.depths[spec.targetLayer];
  const lines = buildAllLines(spec);
  const byLayer = Object.fromEntries(
    lines.map((l) => [l.layer, l]),
  ) as Record<EngravedLine["layer"], EngravedLine>;
  const insertion = evaluateInsertion(spec, mask);
  const meshes = allMeshes(spec, mask);
  const STEP = 4;
  const xs: number[] = [];
  for (let x = spec.track.min; x <= spec.track.max + 1e-6; x += STEP)
    xs.push(Math.round(x * 10) / 10);

  const samples: SeparationAt[] = xs.map((ex) => {
    const eye: EyePose = { ex };
    // 目标层不移动，其投影列恒为 pivot.x；用它作为交点散开的观察列。
    const pivotSx = spec.pivot.x;
    const nearTarget = columnGap(
      byLayer.near,
      byLayer.target,
      eye,
      z0,
      pivotSx,
    );
    const targetFar = columnGap(
      byLayer.target,
      byLayer.far,
      eye,
      z0,
      pivotSx,
    );
    const vis = analyzeVisibility(spec, eye, meshes);
    const target = vis.find((v) => v.layer === spec.targetLayer)!;
    const pairClear =
      nearTarget >= spec.separationThreshold &&
      targetFar >= spec.separationThreshold;
    const provable =
      pairClear &&
      target.readable >= spec.readableTarget &&
      insertion.insertable &&
      !target.selfBlocked;
    return {
      ex,
      nearTarget,
      targetFar,
      targetReadable: target.readable,
      inserted: insertion.insertable,
      selfBlocked: target.selfBlocked,
      pairClear,
      provable,
    };
  });

  const ntWindows = rangesFromFlags(
    xs,
    samples.map((s) => s.nearTarget >= spec.separationThreshold),
  );
  const tfWindows = rangesFromFlags(
    xs,
    samples.map((s) => s.targetFar >= spec.separationThreshold),
  );
  const commonWindows = intersectRanges(ntWindows, tfWindows);
  const proofWindows = rangesFromFlags(
    xs,
    samples.map((s) => s.provable),
  );
  const bestNT = widest(ntWindows);
  const bestTF = widest(tfWindows);
  const disjoint =
    commonWindows.length === 0 && bestNT !== null && bestTF !== null;

  return {
    samples,
    nearTargetWindows: ntWindows,
    targetFarWindows: tfWindows,
    commonWindows,
    proofWindows,
    bestProof: widest(proofWindows),
    bestCommon: widest(commonWindows),
    bestNearTarget: bestNT,
    bestTargetFar: bestTF,
    disjoint,
    threshold: spec.separationThreshold,
  };
}

/** 当前视点的综合判定，供观察台与采证使用。 */
export function evaluateAt(spec: PuzzleSpec, eye: EyePose, mask: MaskState) {
  const meshes = allMeshes(spec, mask);
  const visibility = analyzeVisibility(spec, eye, meshes);
  const sweep = sweepTrackMemo(spec, mask);
  const insertion = evaluateInsertion(spec, mask);
  const here = sweep.samples.reduce(
    (best, s) =>
      Math.abs(s.ex - eye.ex) < Math.abs(best.ex - eye.ex) ? s : best,
  );
  const target = visibility.find((v) => v.layer === spec.targetLayer)!;
  const inProofWindow = sweep.proofWindows.some(
    (w) => eye.ex >= w.from && eye.ex <= w.to,
  );
  const provable =
    here.provable &&
    inProofWindow &&
    target.readable >= spec.readableTarget;
  return { meshes, visibility, sweep, insertion, here, target, provable };
}

// 遮片状态变化才需要重算整条轨迹；仅移动视点时命中缓存。
let memoKey = "";
let memoSpec = "";
let memoValue: SweepResult | null = null;
export function sweepTrackMemo(spec: PuzzleSpec, mask: MaskState): SweepResult {
  const key = `${spec.id}:${JSON.stringify(mask)}`;
  if (key !== memoKey || memoSpec !== spec.id || !memoValue) {
    memoKey = key;
    memoSpec = spec.id;
    memoValue = sweepTrack(spec, mask);
  }
  return memoValue;
}
