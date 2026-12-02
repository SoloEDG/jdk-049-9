import { Scissors, TriangleAlert, CheckCircle2 } from "lucide-react";
import type { MaskState, PuzzleSpec } from "../lib/types";
import { cutEdges, TAB_LABELS } from "../lib/mask";
import type { InsertionReport } from "../lib/mask";

interface Props {
  spec: PuzzleSpec;
  mask: MaskState;
  insertion: InsertionReport;
  onChange: (patch: Partial<MaskState>) => void;
  onTab: (index: number, cut: boolean) => void;
  onReset: () => void;
}

export function MaskControls({
  spec,
  mask,
  insertion,
  onChange,
  onTab,
  onReset,
}: Props) {
  const edges = cutEdges(mask);
  return (
    <section className="control-section">
      <div className="section-heading">
        <h2>
          <Scissors size={17} /> 可折遮片
        </h2>
        <button className="icon-button" onClick={onReset} title="复位遮片">
          复位
        </button>
      </div>

      <label className="range-row">
        <span>插入层间</span>
        <select
          value={mask.gap}
          onChange={(e) => onChange({ gap: Number(e.target.value) as 0 | 1 })}
          aria-label="插入层间"
        >
          <option value={0}>近层–目标层 之间</option>
          <option value={1}>目标层–远层 之间</option>
        </select>
      </label>

      <label className="range-row">
        <span>左裁窄</span>
        <input
          type="range"
          min={0}
          max={spec.mask.maxTrim}
          value={mask.trimLeft}
          onChange={(e) => onChange({ trimLeft: Number(e.target.value) })}
          aria-label="左侧裁窄量"
        />
        <output>{mask.trimLeft}</output>
      </label>
      <label className="range-row">
        <span>右裁窄</span>
        <input
          type="range"
          min={0}
          max={spec.mask.maxTrim}
          value={mask.trimRight}
          onChange={(e) => onChange({ trimRight: Number(e.target.value) })}
          aria-label="右侧裁窄量"
        />
        <output>{mask.trimRight}</output>
      </label>

      <div className="range-row">
        <span>折片侧</span>
        <div className="segmented two">
          <button
            aria-pressed={mask.flapSide === "left"}
            onClick={() => onChange({ flapSide: "left" })}
          >
            左折片
          </button>
          <button
            aria-pressed={mask.flapSide === "right"}
            onClick={() => onChange({ flapSide: "right" })}
          >
            右折片
          </button>
        </div>
      </div>
      <label className="range-row">
        <span>折起角</span>
        <input
          type="range"
          min={0}
          max={80}
          value={mask.foldDegrees}
          onChange={(e) => onChange({ foldDegrees: Number(e.target.value) })}
          aria-label="折边折起角度"
        />
        <output>{mask.foldDegrees}°</output>
      </label>

      <div className="tab-grid">
        {TAB_LABELS.map((label, i) => (
          <button
            key={label}
            className={mask.tabsCut[i] ? "tab cut" : "tab"}
            onClick={() => onTab(i, !mask.tabsCut[i])}
            aria-pressed={mask.tabsCut[i]}
          >
            {mask.tabsCut[i] ? "✕" : "●"} {label}
          </button>
        ))}
      </div>

      <div
        className={insertion.insertable ? "insert-ok" : "insert-bad"}
        role="status"
      >
        {insertion.insertable ? (
          <>
            <CheckCircle2 size={15} /> 可实际插入（保住 {insertion.intactTabs}{" "}
            根支架，间隙通过）
          </>
        ) : (
          <>
            <TriangleAlert size={15} />
            <ul>
              {insertion.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </>
        )}
      </div>

      <ul className="edge-list">
        {edges.map((edge) => (
          <li key={edge.id} className={edge.cuttable ? "cuttable" : "locked"}>
            <span>{edge.cuttable ? "刀口" : "必保"}</span>
            <div>
              <strong>{edge.label}</strong>
              <small>{edge.reason}</small>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
