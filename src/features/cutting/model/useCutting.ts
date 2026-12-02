import { useEffect, useMemo, useState } from "react";
import type {
  CutFinding,
  EyePose,
  MaskState,
  PuzzleRunState,
} from "../lib/types";
import { getPuzzle, puzzles } from "../lib/puzzles";
import { evaluateAt } from "../lib/analysis";
import { castRay } from "../lib/geometry";
import {
  defaultRun,
  loadFindings,
  loadRuns,
  saveFindings,
  saveRuns,
} from "./storage";

const TOKEN: Record<string, string> = {
  "triple-groove": "三重刻槽·中层刻线证物",
  "deep-shaft": "深井叠纹·中层刻线证物",
};

export function useCutting() {
  const [puzzleId, setPuzzleId] = useState(puzzles[0].id);
  const [runs, setRuns] = useState<Record<string, PuzzleRunState>>(loadRuns);
  const [findings, setFindings] = useState<CutFinding[]>(loadFindings);
  const [runsSaved, setRunsSaved] = useState(true);
  const [findingsSaved, setFindingsSaved] = useState(true);

  const spec = getPuzzle(puzzleId);
  const run = runs[puzzleId] ?? defaultRun(puzzleId);

  useEffect(() => setRunsSaved(saveRuns(runs)), [runs]);
  useEffect(() => setFindingsSaved(saveFindings(findings)), [findings]);

  const evaluation = useMemo(
    () => evaluateAt(spec, run.eye, run.mask),
    [spec, run.eye, run.mask],
  );

  const patchRun = (patch: Partial<PuzzleRunState>) =>
    setRuns((prev) => ({
      ...prev,
      [puzzleId]: { ...(prev[puzzleId] ?? defaultRun(puzzleId)), ...patch },
    }));

  const setEye = (eye: EyePose) => patchRun({ eye });
  const setMask = (patch: Partial<MaskState>) =>
    patchRun({ mask: { ...run.mask, ...patch } });
  const setTab = (index: number, cut: boolean) => {
    const tabsCut = run.mask.tabsCut.slice();
    tabsCut[index] = cut;
    setMask({ tabsCut });
  };
  const setProbe = (sx: number, sy: number) =>
    patchRun({ inspectSx: sx, inspectSy: sy });
  const resetMask = () =>
    patchRun({ mask: defaultRun(puzzleId).mask, eye: { ex: 0 } });

  const collected = findings.some((f) => f.puzzleId === puzzleId);

  // 视线探针：同一条视线上依次命中的全部实体（含被遮挡者）。
  const sight = useMemo(() => {
    const z0 = spec.depths[spec.targetLayer];
    const sx = run.inspectSx ?? spec.pivot.x;
    const sy = run.inspectSy ?? spec.pivot.y;
    return {
      sx,
      sy,
      hits: castRay({ sx, sy }, run.eye, evaluation.meshes, z0).hits,
    };
  }, [run.inspectSx, run.inspectSy, run.eye, evaluation.meshes, spec]);

  const capture = (): CutFinding | null => {
    if (!evaluation.provable || collected) return null;
    const z0 = spec.depths[spec.targetLayer];
    const sx = run.inspectSx ?? spec.pivot.x;
    const sy = run.inspectSy ?? spec.pivot.y;
    const here = evaluation.here;
    const window =
      evaluation.sweep.proofWindows.find(
        (w) => run.eye.ex >= w.from && run.eye.ex <= w.to,
      ) ?? evaluation.sweep.bestProof;
    if (!window) return null;
    const finding: CutFinding = {
      puzzleId,
      token: TOKEN[puzzleId] ?? `${spec.name}证物`,
      eye: { ...run.eye },
      mask: structuredClone(run.mask),
      window: { ...window },
      capturedAt: new Date().toISOString(),
      separation: { ...here },
      readability: evaluation.visibility.map((v) => ({ ...v })),
      sightHits: castRay(
        { sx, sy },
        run.eye,
        evaluation.meshes,
        z0,
      ).hits.map((h) => ({ ...h, point: { ...h.point } })),
    };
    setFindings((prev) =>
      prev.some((f) => f.puzzleId === puzzleId) ? prev : [...prev, finding],
    );
    return finding;
  };

  return {
    puzzles,
    puzzleId,
    setPuzzleId,
    spec,
    run,
    evaluation,
    sight,
    findings,
    collected,
    runsSaved,
    findingsSaved,
    setEye,
    setMask,
    setTab,
    setProbe,
    resetMask,
    capture,
  };
}
