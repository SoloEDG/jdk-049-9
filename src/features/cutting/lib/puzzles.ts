import type { PuzzleSpec } from "./types";

// 两道机关的深度排布不同，第二关间隙更紧、折边自挡与窗口错位更苛刻。
export const puzzles: PuzzleSpec[] = [
  {
    id: "triple-groove",
    name: "三重刻槽",
    code: "C-01",
    material: "三层叠板 · 青绿岩",
    targetLayer: "target",
    pivot: { x: 480, y: 300 },
    depths: { near: 220, target: 340, far: 460 },
    lineAngles: { near: 62, target: 48, far: 34 },
    lineHalf: { near: 150, target: 168, far: 158 },
    track: { min: -190, max: 190 },
    gapBands: {
      0: { front: 224, back: 336 },
      1: { front: 344, back: 456 },
    },
    mask: {
      centerX: 480,
      centerY: 300,
      width: 300,
      height: 210,
      maxTrim: 235,
      baseThickness: 8,
      sheetBias: 12,
      tabWidth: 26,
      tabHeight: 24,
    },
    separationThreshold: 12,
    readableTarget: 0.55,
    brief:
      "三段相似刻线在正面压成同一交点。把可折遮片插进层间，沿侧移轨迹找出同时分开两段刻线的窗口，证明中间深度的刻线。",
  },
  {
    id: "deep-shaft",
    name: "深井叠纹",
    code: "C-02",
    material: "四层暗槽 · 灰岩",
    targetLayer: "target",
    pivot: { x: 470, y: 296 },
    depths: { near: 190, target: 330, far: 500 },
    lineAngles: { near: -54, target: -40, far: -22 },
    lineHalf: { near: 146, target: 172, far: 150 },
    track: { min: -210, max: 210 },
    gapBands: {
      0: { front: 194, back: 326 },
      1: { front: 334, back: 496 },
    },
    mask: {
      centerX: 470,
      centerY: 296,
      width: 290,
      height: 200,
      maxTrim: 225,
      baseThickness: 8,
      sheetBias: 4,
      tabWidth: 24,
      tabHeight: 22,
    },
    separationThreshold: 13,
    readableTarget: 0.6,
    brief:
      "深井的近层倾角更陡、间隙更窄。裁得太狠时折边会在斜视时反挡自己；两个深度对的最佳窗口可能错位，不能合算。",
  },
];

export function getPuzzle(id: string): PuzzleSpec {
  return puzzles.find((p) => p.id === id) ?? puzzles[0];
}
