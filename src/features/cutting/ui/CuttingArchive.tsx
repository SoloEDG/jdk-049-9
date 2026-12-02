import { Bookmark, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { CutFinding } from "../lib/types";
import { getPuzzle } from "../lib/puzzles";

const LAYER_NAME: Record<string, string> = {
  near: "近层",
  target: "目标层",
  far: "远层",
};

export function CuttingArchive({
  findings,
  onReplay,
}: {
  findings: CutFinding[];
  onReplay: (finding: CutFinding) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="archive cutting-archive" aria-label="裁切档案">
      <div className="section-heading">
        <h2>
          <Bookmark size={16} /> 裁切采证档案
        </h2>
        <span>
          {findings.length} / 2 份
        </span>
      </div>
      {findings.length === 0 ? (
        <p>尚未采证。档案可回看交点、裁边与真实被挡部分。</p>
      ) : (
        <ul className="finding-list">
          {findings.map((f) => {
            const spec = getPuzzle(f.puzzleId);
            const isOpen = open === f.puzzleId;
            return (
              <li key={f.puzzleId}>
                <button
                  className="finding-head"
                  onClick={() => setOpen(isOpen ? null : f.puzzleId)}
                  aria-expanded={isOpen}
                >
                  <strong>{f.token}</strong>
                  <small>
                    {spec.name} · ex={Math.round(f.eye.ex)} ·{" "}
                    {new Date(f.capturedAt).toLocaleString("zh-CN", {
                      month: "2-digit",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                </button>
                <button
                  className="replay-button"
                  onClick={() => onReplay(f)}
                  title="回到该证明位置"
                >
                  <RotateCcw size={14} /> 回放
                </button>
                {isOpen && (
                  <div className="finding-detail">
                    <p>
                      证明窗口 [{Math.round(f.window.from)},{" "}
                      {Math.round(f.window.to)}]；分离 近–目标{" "}
                      {f.separation.nearTarget.toFixed(1)} / 目标–远{" "}
                      {f.separation.targetFar.toFixed(1)}。
                    </p>
                    <ul>
                      {f.readability.map((v) => (
                        <li key={v.layer}>
                          {LAYER_NAME[v.layer]} 可读{" "}
                          {Math.round(v.readable * 100)}%（左{" "}
                          {Math.round(v.leftReadable * 100)}% / 右{" "}
                          {Math.round(v.rightReadable * 100)}%）
                          {v.blockedBy.length > 0 &&
                            `｜被挡：${v.blockedBy.join("、")}`}
                          {v.selfBlocked && "｜折边自挡"}
                        </li>
                      ))}
                    </ul>
                    <p className="sight-record">
                      同线命中（由近及远）：
                      {f.sightHits
                        .map((h) => `${h.label}@z${Math.round(h.depth)}`)
                        .join(" → ")}
                    </p>
                    <p className="mask-record">
                      遮片：{f.mask.gap === 0 ? "近–目标层间" : "目标–远层间"}，
                      左裁 {f.mask.trimLeft} / 右裁 {f.mask.trimRight}，
                      {f.mask.flapSide === "left" ? "左" : "右"}折片{" "}
                      {f.mask.foldDegrees}°，未切支架{" "}
                      {f.mask.tabsCut.filter((c) => !c).length} 根。
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
