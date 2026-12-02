import { BadgeCheck, Camera, XCircle } from "lucide-react";
import type { PuzzleSpec } from "../lib/types";

interface Props {
  spec: PuzzleSpec;
  provable: boolean;
  collected: boolean;
  reasons: string[];
  targetReadable: number;
  onCapture: () => void;
}

export function CapturePanel({
  spec,
  provable,
  collected,
  reasons,
  targetReadable,
  onCapture,
}: Props) {
  return (
    <section className="control-section capture">
      <div className="section-heading">
        <h2>
          <Camera size={17} /> 目标深度采证
        </h2>
        <span>需可读 ≥ {Math.round(spec.readableTarget * 100)}%</span>
      </div>
      <div className="meter">
        <meter
          min={0}
          max={1}
          value={targetReadable}
          low={spec.readableTarget}
          aria-label="目标层可读比例"
        />
        <output>{Math.round(targetReadable * 100)}%</output>
      </div>
      <button
        className="scan-button"
        disabled={collected || !provable}
        onClick={onCapture}
      >
        {collected ? (
          <>
            <BadgeCheck size={16} /> 已采集目标深度线索
          </>
        ) : (
          <>
            <Camera size={16} /> 移动到证明位置并采证
          </>
        )}
      </button>
      {!collected && !provable && (
        <div className="proof-reasons" role="status">
          <XCircle size={14} />
          <ul>
            {reasons.length ? (
              reasons.map((r) => <li key={r}>{r}</li>)
            ) : (
              <li>当前视点尚不能证明目标深度。</li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
