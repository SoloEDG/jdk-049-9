import type {
  EyePose,
  MaskState,
  Mesh,
  PuzzleSpec,
  RayHit,
  Triangle,
} from "./types";
import { project } from "./geometry";
import { apertureBounds, TAB_LABELS } from "./mask";

export const VIEW = { width: 960, height: 600 };

interface DrawOpts {
  spec: PuzzleSpec;
  eye: EyePose;
  mask: MaskState;
  meshes: Mesh[];
  sightHits: RayHit[];
  probe: { sx: number; sy: number };
  proofWindows: { from: number; to: number }[];
  commonWindows: { from: number; to: number }[];
  provable: boolean;
}

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function dim(hex: string, factor: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${Math.round(r * factor)},${Math.round(g * factor)},${Math.round(
    b * factor,
  )})`;
}

export function drawCutting(
  ctx: CanvasRenderingContext2D,
  opts: DrawOpts,
): void {
  const { spec, eye, meshes, sightHits, probe } = opts;
  const z0 = spec.depths[spec.targetLayer];
  const zMin = spec.depths.near - 30;
  const zMax = spec.depths.far + 40;
  const depthFactor = (z: number) =>
    0.5 + 0.5 * (1 - (z - zMin) / (zMax - zMin));

  ctx.fillStyle = "#20281f";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.strokeStyle = "#313c2f";
  ctx.lineWidth = 1;
  for (let x = 0; x <= VIEW.width; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, VIEW.height - 70);
    ctx.stroke();
  }
  for (let y = 0; y <= VIEW.height - 70; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW.width, y);
    ctx.stroke();
  }

  // 三角形按质心深度从远到近排序（画家算法）。
  type Frag = {
    tri: Triangle;
    color: string;
    z: number;
    kind: Mesh["kind"];
  };
  const frags: Frag[] = [];
  for (const mesh of meshes) {
    for (const tri of mesh.triangles) {
      const cz = (tri.a.z + tri.b.z + tri.c.z) / 3;
      frags.push({ tri, color: mesh.color, z: cz, kind: mesh.kind });
    }
  }
  frags.sort((a, b) => b.z - a.z);

  for (const f of frags) {
    const pa = project(f.tri.a, eye, z0);
    const pb = project(f.tri.b, eye, z0);
    const pc = project(f.tri.c, eye, z0);
    ctx.beginPath();
    ctx.moveTo(pa.sx, pa.sy);
    ctx.lineTo(pb.sx, pb.sy);
    ctx.lineTo(pc.sx, pc.sy);
    ctx.closePath();
    ctx.fillStyle = dim(f.color, depthFactor(f.z));
    ctx.fill();
    if (f.kind === "line") {
      ctx.strokeStyle = dim(f.color, Math.min(1, depthFactor(f.z) + 0.25));
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // 正面交点（目标层不移动）。
  ctx.strokeStyle = "#eef3d8";
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(spec.pivot.x, spec.pivot.y, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  drawCutAnnotations(ctx, opts, z0);
  drawTrack(ctx, opts);
  drawProbe(ctx, sightHits, probe);
  drawDepthLegend(ctx, spec);
}

/** 观察口、可下刀边、折边铰接与支架连接的标注。 */
function drawCutAnnotations(
  ctx: CanvasRenderingContext2D,
  opts: DrawOpts,
  z0: number,
) {
  const { spec, eye, mask } = opts;
  const ap = apertureBounds(spec, mask);
  const midZ = (spec.gapBands[mask.gap].front + spec.gapBands[mask.gap].back) / 2;
  const lift = (x: number, y: number) =>
    project({ x, y, z: midZ }, eye, z0);

  // 观察口轮廓（绿色实线）。
  const corners = [
    lift(ap.left, ap.top),
    lift(ap.right, ap.top),
    lift(ap.right, ap.bottom),
    lift(ap.left, ap.bottom),
  ];
  ctx.strokeStyle = "#cfe88f";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  corners.forEach((c, i) => (i ? ctx.lineTo(c.sx, c.sy) : ctx.moveTo(c.sx, c.sy)));
  ctx.closePath();
  ctx.stroke();

  // 可下刀边（观察口两条竖边）用双向刀口记号。
  ctx.strokeStyle = "#ffcf6b";
  ctx.lineWidth = 1;
  for (const edgeX of [ap.left, ap.right]) {
    const top = lift(edgeX, ap.top);
    const bottom = lift(edgeX, ap.bottom);
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(top.sx, top.sy);
    ctx.lineTo(bottom.sx, bottom.sy);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 折片铰接折边：必须保住，红色点线。
  const trim = mask.flapSide === "left" ? mask.trimLeft : mask.trimRight;
  if (trim > 0 && mask.foldDegrees > 0) {
    const hingeX = mask.flapSide === "left" ? ap.left : ap.right;
    const a = lift(hingeX, ap.top);
    const b = lift(hingeX, ap.bottom);
    ctx.strokeStyle = "#ff7d6b";
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ff9c8e";
    ctx.font = "10px sans-serif";
    ctx.fillText("铰接折边·必保", a.sx - 4, a.sy - 6);
  }

  // 支架连接：未切的画实心锚点，已切的画叉。
  const tabW = spec.mask.tabWidth;
  const tabH = spec.mask.tabHeight;
  const cx = spec.mask.centerX;
  const cy = spec.mask.centerY;
  const w = spec.mask.width;
  const h = spec.mask.height;
  const tabX = [cx - w / 2 + 30, cx + w / 2 - 30 - tabW];
  const tabY = [cy + h / 2 - tabH / 2, cy - h / 2 - tabH / 2];
  let idx = 0;
  ctx.font = "9px sans-serif";
  for (const ty of tabY) {
    for (const tx of tabX) {
      const c = lift(tx + tabW / 2, ty + tabH / 2);
      if (mask.tabsCut[idx]) {
        ctx.strokeStyle = "#ff7d6b";
        ctx.beginPath();
        ctx.moveTo(c.sx - 5, c.sy - 5);
        ctx.lineTo(c.sx + 5, c.sy + 5);
        ctx.moveTo(c.sx + 5, c.sy - 5);
        ctx.lineTo(c.sx - 5, c.sy + 5);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#9fe0a0";
        ctx.beginPath();
        ctx.arc(c.sx, c.sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#bfe6bd";
        ctx.fillText(TAB_LABELS[idx], c.sx + 7, c.sy + 3);
      }
      idx += 1;
    }
  }
}

function drawTrack(ctx: CanvasRenderingContext2D, opts: DrawOpts) {
  const { spec, eye, proofWindows, commonWindows, provable } = opts;
  const y = VIEW.height - 38;
  const x0 = 120;
  const x1 = VIEW.width - 120;
  const toX = (ex: number) =>
    x0 +
    ((ex - spec.track.min) / (spec.track.max - spec.track.min)) * (x1 - x0);

  ctx.fillStyle = "#161d15";
  ctx.fillRect(x0 - 10, y - 16, x1 - x0 + 20, 34);

  for (const w of commonWindows) {
    ctx.fillStyle = "rgba(126,158,214,0.28)";
    ctx.fillRect(toX(w.from), y - 12, toX(w.to) - toX(w.from), 10);
  }
  for (const w of proofWindows) {
    ctx.fillStyle = "rgba(217,238,152,0.55)";
    ctx.fillRect(toX(w.from), y - 12, toX(w.to) - toX(w.from), 10);
  }
  ctx.strokeStyle = "#8b9a7d";
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  for (let ex = spec.track.min; ex <= spec.track.max; ex += 38) {
    const x = toX(ex);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 5);
    ctx.stroke();
  }
  const cx = toX(eye.ex);
  ctx.fillStyle = provable ? "#e7ff96" : "#d8dcc6";
  ctx.beginPath();
  ctx.moveTo(cx, y - 6);
  ctx.lineTo(cx - 7, y - 16);
  ctx.lineTo(cx + 7, y - 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#cdd8b6";
  ctx.font = "11px monospace";
  ctx.fillText(`视点 ex=${Math.round(eye.ex)}`, cx - 34, y + 18);
  ctx.fillText(String(spec.track.min), x0 - 8, y + 18);
  ctx.fillText(String(spec.track.max), x1 - 14, y + 18);
}

function drawProbe(
  ctx: CanvasRenderingContext2D,
  hits: RayHit[],
  probe: { sx: number; sy: number },
) {
  ctx.strokeStyle = "rgba(238,243,216,0.45)";
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  ctx.moveTo(probe.sx, 0);
  ctx.lineTo(probe.sx, VIEW.height - 70);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#f2f6df";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(probe.sx, probe.sy, 6, 0, Math.PI * 2);
  ctx.moveTo(probe.sx - 10, probe.sy);
  ctx.lineTo(probe.sx + 10, probe.sy);
  ctx.moveTo(probe.sx, probe.sy - 10);
  ctx.lineTo(probe.sx, probe.sy + 10);
  ctx.stroke();
  for (const hit of hits) {
    ctx.strokeStyle = hit.kind === "line" ? "#ffd76a" : "#9fd0c6";
    ctx.beginPath();
    ctx.arc(probe.sx, probe.sy, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDepthLegend(ctx: CanvasRenderingContext2D, spec: PuzzleSpec) {
  const rows = [
    { name: "近层", z: spec.depths.near, color: "#8fd0c2" },
    { name: "目标层", z: spec.depths.target, color: "#f3d27a" },
    { name: "远层", z: spec.depths.far, color: "#b39bd9" },
  ];
  ctx.font = "11px sans-serif";
  rows.forEach((r, i) => {
    const y = 24 + i * 20;
    ctx.fillStyle = r.color;
    ctx.fillRect(14, y - 9, 12, 12);
    ctx.fillStyle = "#d7e0c4";
    ctx.fillText(`${r.name}  z=${r.z}`, 32, y + 1);
  });
}
