import { MoveHorizontal } from "lucide-react";
import type { EyePose, PuzzleSpec, SweepResult } from "../lib/types";

interface Props {
  spec: PuzzleSpec;
  eye: EyePose;
  sweep: SweepResult;
  onEye: (eye: EyePose) => void;
  onSeek: (ex: number) => void;
}

export function SweepPanel({ spec, eye, sweep, onEye, onSeek }: Props) {
  const W = 240;
  const H = 96;
  const pad = 8;
  const xs = sweep.samples;
  const maxVal = Math.max(
    spec.separationThreshold * 2,
    ...xs.map((s) => Math.max(s.nearTarget, s.targetFar)),
  );
  const xPx = (ex: number) =>
    pad +
    ((ex - spec.track.min) / (spec.track.max - spec.track.min)) *
      (W - pad * 2);
  const yPx = (v: number) =>
    H - pad - (Math.max(0, v) / maxVal) * (H - pad * 2);
  const line = (key: "nearTarget" | "targetFar", color: string) => {
    const d = xs
      .map((s, i) => `${i ? "L" : "M"}${xPx(s.ex).toFixed(1)},${yPx(s[key]).toFixed(1)}`)
      .join(" ");
    return <path d={d} fill="none" stroke={color} strokeWidth={1.6} />;
  };
  const thY = yPx(spec.separationThreshold);

  return (
    <section className="control-section">
      <div className="section-heading">
        <h2>
          <MoveHorizontal size={17} /> 侧移轨迹窗口
        </h2>
        <span>阈值 {spec.separationThreshold} 格</span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="sweep-svg" role="img"
        aria-label="沿侧移轨迹的刻线分离曲线">
        {sweep.commonWindows.map((w, i) => (
          <rect
            key={`c${i}`}
            x={xPx(w.from)}
            y={pad}
            width={Math.max(1, xPx(w.to) - xPx(w.from))}
            height={H - pad * 2}
            fill="rgba(126,158,214,0.22)"
          />
        ))}
        {sweep.proofWindows.map((w, i) => (
          <rect
            key={`p${i}`}
            x={xPx(w.from)}
            y={pad}
            width={Math.max(1, xPx(w.to) - xPx(w.from))}
            height={H - pad * 2}
            fill="rgba(217,238,152,0.4)"
          />
        ))}
        <line x1={pad} x2={W - pad} y1={thY} y2={thY}
          stroke="#ffcf6b" strokeDasharray="4 3" strokeWidth={1} />
        {line("nearTarget", "#8fd0c2")}
        {line("targetFar", "#b39bd9")}
        <line
          x1={xPx(eye.ex)}
          x2={xPx(eye.ex)}
          y1={pad}
          y2={H - pad}
          stroke="#f2f6df"
          strokeWidth={1.4}
        />
      </svg>

      <div className="sweep-legend">
        <i className="dot nt" /> 近–目标
        <i className="dot tf" /> 目标–远
        <i className="band common" /> 几何公共
        <i className="band proof" /> 可证明
      </div>

      <label className="range-row">
        <span>视点</span>
        <input
          type="range"
          min={spec.track.min}
          max={spec.track.max}
          value={eye.ex}
          onChange={(e) => onEye({ ex: Number(e.target.value) })}
          aria-label="观察点侧移"
        />
        <output>{Math.round(eye.ex)}</output>
      </label>

      <div className="window-rows">
        <WindowRow
          label="近–目标最佳窗口"
          w={sweep.bestNearTarget}
          onSeek={onSeek}
        />
        <WindowRow
          label="目标–远最佳窗口"
          w={sweep.bestTargetFar}
          onSeek={onSeek}
        />
        <WindowRow
          label="几何公共窗口"
          w={sweep.bestCommon}
          tone="common"
          onSeek={onSeek}
        />
        <WindowRow
          label="可证明窗口（合取）"
          w={sweep.bestProof}
          tone="proof"
          onSeek={onSeek}
        />
      </div>
      {sweep.disjoint && (
        <p className="warn-note">
          两个深度对的最佳窗口错位，没有公共窗口——各自最优不能合算成已完成。
        </p>
      )}
      {sweep.bestCommon && !sweep.bestProof && (
        <p className="warn-note">
          几何上能分开，但当前遮片下无可证明窗口：检查可读性、插入性或折边自挡。
        </p>
      )}
    </section>
  );
}

function WindowRow({
  label,
  w,
  tone,
  onSeek,
}: {
  label: string;
  w: { from: number; to: number; width: number } | null;
  tone?: "common" | "proof";
  onSeek: (ex: number) => void;
}) {
  return (
    <button
      className={`window-row ${tone ?? ""}`}
      disabled={!w}
      onClick={() => w && onSeek((w.from + w.to) / 2)}
      title={w ? "移到该窗口中心" : "当前不存在"}
    >
      <span>{label}</span>
      <strong>
        {w ? `[${Math.round(w.from)}, ${Math.round(w.to)}] 宽${Math.round(w.width)}` : "无"}
      </strong>
    </button>
  );
}
