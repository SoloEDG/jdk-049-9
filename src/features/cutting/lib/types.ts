// 分层裁切台的几何与状态类型。坐标约定：
// x/y 为正面台面上的格，z 为深度（数值越大越深、越靠后），
// 观察点始终在 z = 0 的近侧，只能沿有限的 x 轨迹侧移。

export type Vec3 = { x: number; y: number; z: number };
export type Screen = { sx: number; sy: number };

export type GapId = 0 | 1;
export type FlapSide = "left" | "right";

/** 一段刻线所在的实体层。 */
export type LayerId = "near" | "target" | "far";

export interface DepthLayer {
  id: LayerId;
  name: string;
  depth: number;
  color: string;
}

/** 正面看压成同一点的一条刻线（三维线段）。 */
export interface EngravedLine {
  layer: LayerId;
  depth: number;
  frontAngle: number; // 正面投影视角下的倾角（度）
  halfLength: number; // 半长
  a: Vec3;
  b: Vec3;
}

export interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
}

export interface Mesh {
  id: string;
  label: string;
  kind: "plate" | "line" | "mask" | "flap" | "tab";
  layer: LayerId | "gap0" | "gap1";
  depth: number;
  triangles: Triangle[];
  /** 轴对齐包围盒：存在时射线用板法快速求交（刻线丝带等留空走三角形）。 */
  bounds?: { min: Vec3; max: Vec3 };
  color: string;
}

/** 可折遮片的可操作状态。 */
export interface MaskState {
  gap: GapId;
  trimLeft: number; // 左侧裁窄量（格）
  trimRight: number; // 右侧裁窄量（格）
  flapSide: FlapSide;
  foldDegrees: number; // 折边向观察者折起的角度，0 = 不折
  tabsCut: boolean[]; // 四根支架连接，true 表示已切断
}

export interface CutEdge {
  id: string;
  label: string;
  cuttable: boolean; // false = 必须保住的支架连接 / 折边
  reason: string;
}

export interface EyePose {
  ex: number; // 侧移轨迹上的位置（y 固定、z 固定）
}

export interface RayHit {
  meshId: string;
  label: string;
  kind: Mesh["kind"];
  layer: Mesh["layer"];
  depth: number;
  t: number; // 沿视线的距离
  point: Vec3;
}

export interface LineVisibility {
  layer: LayerId;
  depth: number;
  readable: number; // 可见比例 0..1
  visibleLength: number;
  totalLength: number;
  leftReadable: number; // 切口左侧（屏幕坐标）可见比例
  rightReadable: number; // 切口右侧可见比例
  blockedBy: string[]; // 真正挡住它的实体标签（去重）
  selfBlocked: boolean; // 是否被自己的折边挡住
}

export interface SeparationAt {
  ex: number;
  nearTarget: number; // 近层与目标层的屏幕分离量（格）
  targetFar: number; // 目标层与远层的屏幕分离量
  targetReadable: number; // 当前遮片下目标层在该视点的可读比例
  inserted: boolean; // 遮片当前是否可实际插入
  selfBlocked: boolean;
  pairClear: boolean; // 两个深度对都达到分离阈值
  provable: boolean; // pairClear 且目标可读且可插入且非自挡
}

export interface WindowRange {
  from: number;
  to: number;
  width: number;
}

export interface SweepResult {
  samples: SeparationAt[];
  nearTargetWindows: WindowRange[];
  targetFarWindows: WindowRange[];
  /** 两个深度对几何上都分开的真实公共窗口（不合并各自最佳窗口）。 */
  commonWindows: WindowRange[];
  /** 几何公共窗口 ∩ 目标可读 ∩ 遮片可插入 ∩ 无自挡——唯一能采证的窗口。 */
  proofWindows: WindowRange[];
  bestProof: WindowRange | null;
  bestCommon: WindowRange | null;
  // 每个深度对各自的最佳窗口，仅作对照——不允许合算成已完成。
  bestNearTarget: WindowRange | null;
  bestTargetFar: WindowRange | null;
  /** 各深度对的最佳窗口是否错位（没有公共窗口）。 */
  disjoint: boolean;
  threshold: number;
}

export interface PuzzleSpec {
  id: string;
  name: string;
  code: string;
  material: string;
  targetLayer: LayerId;
  pivot: { x: number; y: number };
  depths: Record<LayerId, number>;
  lineAngles: Record<LayerId, number>;
  lineHalf: Record<LayerId, number>;
  track: { min: number; max: number };
  gapBands: Record<GapId, { front: number; back: number }>;
  mask: {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    maxTrim: number;
    baseThickness: number;
    sheetBias: number; // 遮片在间隙中朝深侧的偏置，给折边前探留出余量
    tabWidth: number;
    tabHeight: number;
  };
  separationThreshold: number;
  readableTarget: number; // 目标层被证明所需的最低可读比例
  brief: string;
}

export interface CutFinding {
  puzzleId: string;
  token: string;
  eye: EyePose;
  mask: MaskState;
  window: WindowRange;
  capturedAt: string;
  separation: SeparationAt;
  readability: LineVisibility[];
  sightHits: RayHit[];
}

export interface PuzzleRunState {
  eye: EyePose;
  mask: MaskState;
  inspectSx: number | null; // 视线探针在屏幕上的 x
  inspectSy: number | null; // 视线探针在屏幕上的 y（缺省取交点高度）
}
