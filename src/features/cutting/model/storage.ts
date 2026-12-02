import type { CutFinding, MaskState, PuzzleRunState } from "../lib/types";
import { getPuzzle, puzzles } from "../lib/puzzles";
import { defaultMask } from "../lib/mask";

const runKey = "jdk-049-cutting-runs-v1";
const findingKey = "jdk-049-cutting-findings-v1";

export function defaultRun(puzzleId: string): PuzzleRunState {
  const spec = getPuzzle(puzzleId);
  return {
    eye: { ex: 0 },
    mask: defaultMask(),
    inspectSx: spec.pivot.x,
    inspectSy: spec.pivot.y,
  };
}

type RunMap = Record<string, PuzzleRunState>;

function validMask(m: unknown): m is MaskState {
  if (!m || typeof m !== "object") return false;
  const mask = m as MaskState;
  return (
    (mask.gap === 0 || mask.gap === 1) &&
    typeof mask.trimLeft === "number" &&
    typeof mask.trimRight === "number" &&
    (mask.flapSide === "left" || mask.flapSide === "right") &&
    typeof mask.foldDegrees === "number" &&
    Array.isArray(mask.tabsCut) &&
    mask.tabsCut.length === 4 &&
    mask.tabsCut.every((v) => typeof v === "boolean")
  );
}

export function loadRuns(): RunMap {
  try {
    const raw = localStorage.getItem(runKey);
    if (!raw) return {};
    const data = JSON.parse(raw) as RunMap;
    const out: RunMap = {};
    for (const spec of puzzles) {
      const run = data[spec.id];
      if (
        run &&
        run.eye &&
        Number.isFinite(run.eye.ex) &&
        validMask(run.mask)
      ) {
        out[spec.id] = {
          eye: { ex: run.eye.ex },
          mask: run.mask,
          inspectSx: Number.isFinite(run.inspectSx)
            ? run.inspectSx
            : spec.pivot.x,
          inspectSy: Number.isFinite(run.inspectSy)
            ? run.inspectSy
            : spec.pivot.y,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveRuns(runs: RunMap): boolean {
  try {
    localStorage.setItem(runKey, JSON.stringify(runs));
    return true;
  } catch {
    return false;
  }
}

export function loadFindings(): CutFinding[] {
  try {
    const raw = localStorage.getItem(findingKey);
    if (!raw) return [];
    const data = JSON.parse(raw) as CutFinding[];
    if (!Array.isArray(data)) return [];
    return data.filter(
      (f) =>
        f &&
        typeof f.puzzleId === "string" &&
        puzzles.some((p) => p.id === f.puzzleId) &&
        typeof f.token === "string" &&
        f.eye &&
        Number.isFinite(f.eye.ex) &&
        validMask(f.mask) &&
        Array.isArray(f.sightHits),
    );
  } catch {
    return [];
  }
}

export function saveFindings(findings: CutFinding[]): boolean {
  try {
    localStorage.setItem(findingKey, JSON.stringify(findings));
    return true;
  } catch {
    return false;
  }
}
