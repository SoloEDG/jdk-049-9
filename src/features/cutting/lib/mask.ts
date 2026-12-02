import type {
  CutEdge,
  EngravedLine,
  GapId,
  MaskState,
  Mesh,
  PuzzleSpec,
  Triangle,
  Vec3,
} from "./types";
import { buildAllLines } from "./geometry";

const EPS = 1e-6;

export function defaultMask(): MaskState {
  return {
    gap: 0,
    trimLeft: 0,
    trimRight: 0,
    flapSide: "left",
    foldDegrees: 0,
    tabsCut: [false, false, false, false],
  };
}

/** 遮片片心所在深度：位于间隙中部并朝深侧偏置，给折边前探留出余量。 */
export function sheetMidZ(spec: PuzzleSpec, gap: GapId): number {
  const band = spec.gapBands[gap];
  return (band.front + band.back) / 2 + spec.mask.sheetBias;
}

/** 遮片观察口（裁出的窗口）在台面上的矩形范围。 */
export function apertureBounds(spec: PuzzleSpec, mask: MaskState) {
  const { centerX: cx, centerY: cy, height } = spec.mask;
  const slot = 26; // 预切的窄观察缝
  const rail = 20; // 上下保留的横梁（支架所在）
  return {
    left: cx - slot - mask.trimLeft,
    right: cx + slot + mask.trimRight,
    top: cy - height / 2 + rail,
    bottom: cy + height / 2 - rail,
  };
}

function box(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): Triangle[] {
  const p: Vec3[] = [
    { x: x0, y: y0, z: z0 },
    { x: x1, y: y0, z: z0 },
    { x: x1, y: y1, z: z0 },
    { x: x0, y: y1, z: z0 },
    { x: x0, y: y0, z: z1 },
    { x: x1, y: y0, z: z1 },
    { x: x1, y: y1, z: z1 },
    { x: x0, y: y1, z: z1 },
  ];
  const face = (a: number, b: number, c: number, d: number): Triangle[] => [
    { a: p[a], b: p[b], c: p[c] },
    { a: p[a], b: p[c], c: p[d] },
  ];
  return [
    ...face(0, 1, 2, 3), // 前面（朝观察者）
    ...face(5, 4, 7, 6), // 后面
    ...face(4, 0, 3, 7),
    ...face(1, 5, 6, 2),
    ...face(4, 5, 1, 0),
    ...face(3, 2, 6, 7),
  ];
}

const LAYER_NAME: Record<string, string> = {
  near: "近层板框",
  target: "目标层板框",
  far: "远层板框",
};

/** 三层板框：只保留四周边框，中间开口，避免板体本身挡住刻线。 */
export function buildPlateMeshes(spec: PuzzleSpec): Mesh[] {
  const meshes: Mesh[] = [];
  const size = 430;
  const border = 26;
  const plateT = 7;
  for (const layer of ["near", "target", "far"] as const) {
    const z = spec.depths[layer];
    const cx = spec.pivot.x;
    const cy = spec.pivot.y;
    const x0 = cx - size / 2;
    const x1 = cx + size / 2;
    const y0 = cy - size / 2;
    const y1 = cy + size / 2;
    const strips: [number, number, number, number][] = [
      [x0, y0, x1, y0 + border],
      [x0, y1 - border, x1, y1],
      [x0, y0 + border, x0 + border, y1 - border],
      [x1 - border, y0 + border, x1, y1 - border],
    ];
    strips.forEach(([sx0, sy0, sx1, sy1], i) => {
      const zf = z - plateT / 2;
      const zb = z + plateT / 2;
      meshes.push({
        id: `plate-${layer}-${i}`,
        label: LAYER_NAME[layer],
        kind: "plate",
        layer,
        depth: z,
        color: "#5d6b58",
        triangles: box(sx0, sy0, zf, sx1, sy1, zb),
        bounds: {
          min: { x: sx0, y: sy0, z: zf },
          max: { x: sx1, y: sy1, z: zb },
        },
      });
    });
  }
  return meshes;
}

function ribbon3D(line: EngravedLine, halfWidth: number): Triangle[] {
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = (-dy / len) * halfWidth;
  const py = (dx / len) * halfWidth;
  const a1: Vec3 = { x: line.a.x + px, y: line.a.y + py, z: line.depth };
  const a2: Vec3 = { x: line.a.x - px, y: line.a.y - py, z: line.depth };
  const b1: Vec3 = { x: line.b.x + px, y: line.b.y + py, z: line.depth };
  const b2: Vec3 = { x: line.b.x - px, y: line.b.y - py, z: line.depth };
  return [
    { a: a1, b: b1, c: b2 },
    { a: a1, b: b2, c: a2 },
  ];
}

export function buildLineMeshes(spec: PuzzleSpec): Mesh[] {
  const colors: Record<string, string> = {
    near: "#8fd0c2",
    target: "#f3d27a",
    far: "#b39bd9",
  };
  const names: Record<string, string> = {
    near: "近层刻线",
    target: "目标层刻线",
    far: "远层刻线",
  };
  return buildAllLines(spec).map((line) => ({
    id: `line-${line.layer}`,
    label: names[line.layer],
    kind: "line" as const,
    layer: line.layer,
    depth: line.depth,
    color: colors[line.layer],
    triangles: ribbon3D(line, 4.4),
  }));
}

export interface InsertionReport {
  insertable: boolean;
  reasons: string[];
  intactTabs: number;
  flapFrontZ: number | null;
  clearanceFront: number | null;
  clearanceBack: number | null;
}

/** 四条支架连接：上横梁两根、下横梁两根。 */
export const TAB_LABELS = ["左上支架", "右上支架", "左下支架", "右下支架"];

export function evaluateInsertion(
  spec: PuzzleSpec,
  mask: MaskState,
): InsertionReport {
  const band = spec.gapBands[mask.gap];
  const mid = sheetMidZ(spec, mask.gap);
  const tz = spec.mask.baseThickness;
  const reasons: string[] = [];
  const intactTabs = mask.tabsCut.filter((cut) => !cut).length;

  if (intactTabs < 2)
    reasons.push("支架连接不足 2 根，遮片无法固定，禁止入层。");
  if (!mask.tabsCut.slice(0, 2).some((cut) => !cut))
    reasons.push("上横梁支架被全部切断，整片会向观察者翻落。");

  const sheetFront = mid - tz / 2;
  const sheetBack = mid + tz / 2;
  const clearanceFront = sheetFront - band.front;
  const clearanceBack = band.back - sheetBack;
  if (clearanceFront < -EPS) reasons.push("遮片前缘穿出了更近一层板。");
  if (clearanceBack < -EPS) reasons.push("遮片后缘顶到了更深一层板。");

  const trim = mask.flapSide === "left" ? mask.trimLeft : mask.trimRight;
  let flapFrontZ: number | null = null;
  if (trim > 0 && mask.foldDegrees > 0) {
    const reach =
      Math.sin((mask.foldDegrees * Math.PI) / 180) * trim + tz / 2;
    flapFrontZ = mid - reach;
    const allowance = flapFrontZ - band.front;
    if (allowance < -EPS)
      reasons.push(
        `折边折起后前探到 z=${flapFrontZ.toFixed(0)}，穿过间隙前壁（极限 ${band.front}），插不进去。`,
      );
  }

  return {
    insertable: reasons.length === 0,
    reasons,
    intactTabs,
    flapFrontZ,
    clearanceFront,
    clearanceBack,
  };
}

/** 可下刀边与必须保住的连接。 */
export function cutEdges(mask: MaskState): CutEdge[] {
  const edges: CutEdge[] = [
    {
      id: "trim-left",
      label: "左观察口裁边",
      cuttable: true,
      reason: "可沿此边继续裁窄左侧，扩大观察口。",
    },
    {
      id: "trim-right",
      label: "右观察口裁边",
      cuttable: true,
      reason: "可沿此边继续裁窄右侧，扩大观察口。",
    },
    {
      id: "hinge",
      label: "折片铰接折边",
      cuttable: false,
      reason: "折边是折片的铰接处，切断后折片脱落，必须保住。",
    },
  ];
  TAB_LABELS.forEach((label, i) => {
    edges.push({
      id: `tab-${i}`,
      label,
      cuttable: !mask.tabsCut[i],
      reason: mask.tabsCut[i]
        ? "该支架已切断。"
        : "支架连接可切，但至少要保住 2 根且上横梁留 1 根。",
    });
  });
  return edges;
}

/** 构建遮片（含折边、支架）的全部实体网格。 */
export function buildMaskMeshes(
  spec: PuzzleSpec,
  mask: MaskState,
): Mesh[] {
  const meshes: Mesh[] = [];
  const { centerX: cx, centerY: cy, width, height, baseThickness: tz } =
    spec.mask;
  const mid = sheetMidZ(spec, mask.gap);
  const ap = apertureBounds(spec, mask);
  const gapLayer = mask.gap === 0 ? "gap0" : "gap1";

  const solid = (
    id: string,
    label: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    kind: Mesh["kind"],
    color: string,
    zFront = mid - tz / 2,
    zBack = mid + tz / 2,
  ) => {
    if (x1 - x0 < EPS || y1 - y0 < EPS) return;
    meshes.push({
      id,
      label,
      kind,
      layer: gapLayer,
      depth: (zFront + zBack) / 2,
      color,
      triangles: box(x0, y0, zFront, x1, y1, zBack),
      bounds: {
        min: { x: x0, y: y0, z: zFront },
        max: { x: x1, y: y1, z: zBack },
      },
    });
  };

  // 左、右实体 + 上下横梁（观察口之外的部分）。
  solid("mask-left", "遮片左片", cx - width / 2, cy - height / 2, ap.left, cy + height / 2, "mask", "#c9c3a6");
  solid("mask-right", "遮片右片", ap.right, cy - height / 2, cx + width / 2, cy + height / 2, "mask", "#c9c3a6");
  solid("mask-top", "遮片上横梁", ap.left, ap.bottom, ap.right, cy + height / 2, "mask", "#c9c3a6");
  solid("mask-bottom", "遮片下横梁", ap.left, cy - height / 2, ap.right, ap.top, "mask", "#c9c3a6");

  // 折片：裁下的窄条绕观察口竖边向观察者折起。
  const trim = mask.flapSide === "left" ? mask.trimLeft : mask.trimRight;
  if (trim > 0) {
    const hingeX = mask.flapSide === "left" ? ap.left : ap.right;
    const dir = mask.flapSide === "left" ? -1 : 1;
    const fold = (mask.foldDegrees * Math.PI) / 180;
    // 折片在其自身平面内沿 -z 方向摊开，宽度沿 x 的投影为 cos(fold)，前探为 sin(fold)。
    const wX = Math.cos(fold) * trim;
    const reachZ = Math.sin(fold) * trim;
    const x0 = Math.min(hingeX, hingeX + dir * wX);
    const x1 = Math.max(hingeX, hingeX + dir * wX);
    const zFront = mid - tz / 2 - reachZ;
    solid(
      "mask-flap",
      mask.flapSide === "left" ? "左折边" : "右折边",
      x0,
      ap.top,
      x1,
      ap.bottom,
      "flap",
      "#e0d6a0",
      zFront,
      zFront + tz,
    );
  }

  // 四根支架连接：把遮片横梁与板框外缘连起来。
  const tabW = spec.mask.tabWidth;
  const tabH = spec.mask.tabHeight;
  const tabX = [cx - width / 2 + 30, cx + width / 2 - 30 - tabW];
  const tabY = [
    cy + height / 2 - tabH / 2,
    cy - height / 2 - tabH / 2,
  ];
  let tabIndex = 0;
  for (const ty of tabY) {
    for (const tx of tabX) {
      if (!mask.tabsCut[tabIndex]) {
        solid(
          `mask-tab-${tabIndex}`,
          TAB_LABELS[tabIndex],
          tx,
          ty,
          tx + tabW,
          ty + tabH,
          "tab",
          "#9aa17c",
        );
      }
      tabIndex += 1;
    }
  }
  return meshes;
}

export function allMeshes(spec: PuzzleSpec, mask: MaskState): Mesh[] {
  return [...buildPlateMeshes(spec), ...buildLineMeshes(spec), ...buildMaskMeshes(spec, mask)];
}
