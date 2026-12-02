import { Crosshair, Eye, Lock } from "lucide-react";
import type { LineVisibility, PuzzleSpec, RayHit } from "../lib/types";

interface Props {
  spec: PuzzleSpec;
  sightHits: RayHit[];
  visibility: LineVisibility[];
  probe: { sx: number; sy: number };
}

const LAYER_NAME: Record<string, string> = {
  near: "近层",
  target: "目标层",
  far: "远层",
};

export function SightPanel({ spec, sightHits, visibility, probe }: Props) {
  return (
    <section className="control-section">
      <div className="section-heading">
        <h2>
          <Crosshair size={17} /> 同一条视线
        </h2>
        <span>
          探针 ({Math.round(probe.sx)}, {Math.round(probe.sy)})
        </span>
      </div>

      <ol className="sight-list">
        {sightHits.length === 0 && <li className="muted">该视线未命中任何实体。</li>}
        {sightHits.map((hit, i) => (
          <li key={`${hit.meshId}-${i}`} className={i === 0 ? "first" : ""}>
            <span className="order">{i + 1}</span>
            <div>
              <strong>{hit.label}</strong>
              <small>
                {hit.kind === "line" ? "刻线" : "实体"} · 深度 z=
                {Math.round(hit.depth)}
                {i === 0 ? " · 直接可见" : " · 被前方实体遮挡"}
              </small>
            </div>
            {i === 0 ? <Eye size={15} /> : <Lock size={15} />}
          </li>
        ))}
      </ol>

      <h3 className="subhead">切口两侧可读范围</h3>
      <div className="read-bars">
        {visibility.map((v) => (
          <div className="read-row" key={v.layer}>
            <span className="read-name">
              <i className={`layer-dot ${v.layer}`} />
              {LAYER_NAME[v.layer]}
              {v.layer === spec.targetLayer && "（目标）"}
            </span>
            <div className="read-pair">
              <ReadBar label="左" value={v.leftReadable} danger={v.selfBlocked} />
              <ReadBar label="右" value={v.rightReadable} danger={v.selfBlocked} />
            </div>
            <small className="read-total">{Math.round(v.readable * 100)}%</small>
          </div>
        ))}
      </div>

      {visibility.some((v) => v.blockedBy.length > 0) && (
        <ul className="blocker-list">
          {visibility
            .filter((v) => v.blockedBy.length > 0)
            .map((v) => (
              <li key={v.layer}>
                {LAYER_NAME[v.layer]}真实被挡：
                {v.blockedBy.join("、")}
                {v.selfBlocked && <b className="self">（含自己的折边）</b>}
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

function ReadBar({
  label,
  value,
  danger,
}: {
  label: string;
  value: number;
  danger: boolean;
}) {
  return (
    <div className="read-bar" title={`${label}侧可读 ${Math.round(value * 100)}%`}>
      <span>{label}</span>
      <div className="bar-track">
        <div
          className={danger ? "bar-fill danger" : "bar-fill"}
          style={{ width: `${Math.round(value * 100)}%` }}
        />
      </div>
    </div>
  );
}
