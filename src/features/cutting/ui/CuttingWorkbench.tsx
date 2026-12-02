import { AudioLines, CircleCheck, CircleX } from "lucide-react";
import { useCutting } from "../model/useCutting";
import { CuttingStage } from "./CuttingStage";
import { MaskControls } from "./MaskControls";
import { SweepPanel } from "./SweepPanel";
import { SightPanel } from "./SightPanel";
import { CapturePanel } from "./CapturePanel";
import { CuttingArchive } from "./CuttingArchive";
import type { CutFinding } from "../lib/types";

export function CuttingWorkbench({ onExit }: { onExit: () => void }) {
  const c = useCutting();
  const { spec, evaluation, run, sight } = c;

  const reasons: string[] = [];
  if (!evaluation.insertion.insertable)
    reasons.push(...evaluation.insertion.reasons);
  if (!evaluation.here.pairClear)
    reasons.push("当前视点两个深度对没有同时越过分离阈值。");
  if (evaluation.target.readable < spec.readableTarget)
    reasons.push(
      `目标层可读仅 ${Math.round(
        evaluation.target.readable * 100,
      )}%，低于 ${Math.round(spec.readableTarget * 100)}%。`,
    );
  if (evaluation.target.selfBlocked)
    reasons.push("目标层被自己的折边在斜视下反挡。");
  if (
    evaluation.here.pairClear &&
    !evaluation.sweep.proofWindows.some(
      (w) => run.eye.ex >= w.from && run.eye.ex <= w.to,
    ) &&
    evaluation.insertion.insertable
  )
    reasons.push("该视点不在任何可证明窗口内。");

  const replay = (finding: CutFinding) => {
    c.setPuzzleId(finding.puzzleId);
    c.setEye({ ...finding.eye });
    c.setMask({ ...finding.mask });
  };

  return (
    <>
      <header className="topbar">
        <div className="identity">
          <span className="mark">
            <AudioLines size={25} />
          </span>
          <div>
            <h1>分层裁切台</h1>
            <p>DEPTH SEPARATION BENCH</p>
          </div>
        </div>
        <div className="topbar-right">
          <span className="save-state">
            {c.runsSaved && c.findingsSaved ? (
              <>
                <CircleCheck size={15} /> 本地进度已保存
              </>
            ) : (
              <>
                <CircleX size={15} /> 保存失败
              </>
            )}
          </span>
          <button className="back-button" onClick={onExit}>
            返回莫尔纹机关
          </button>
        </div>
      </header>

      <main className="layout cutting-layout">
        <aside className="left-rail">
          <nav className="room-map" aria-label="裁切关卡">
            <div className="section-heading">
              <h2>机关台</h2>
              <span>{spec.code}</span>
            </div>
            {c.puzzles.map((p) => {
              const done = c.findings.some((f) => f.puzzleId === p.id);
              return (
                <button
                  key={p.id}
                  className="room-row"
                  aria-current={p.id === c.puzzleId ? "step" : undefined}
                  onClick={() => c.setPuzzleId(p.id)}
                >
                  <span className="room-no">{p.code}</span>
                  <span className="room-text">
                    <strong>{p.name}</strong>
                    <small>{p.material}</small>
                  </span>
                  {done && <CircleCheck size={16} />}
                </button>
              );
            })}
          </nav>
          <CuttingArchive findings={c.findings} onReplay={replay} />
        </aside>

        <section className="work">
          <header className="room-title">
            <div>
              <p>裁切台 {spec.code}</p>
              <h2>{spec.name}</h2>
            </div>
            <span className="material">{spec.material}</span>
          </header>
          <p className="brief">{spec.brief}</p>
          <CuttingStage
            spec={spec}
            eye={run.eye}
            mask={run.mask}
            meshes={evaluation.meshes}
            sightHits={sight.hits}
            probe={{ sx: sight.sx, sy: sight.sy }}
            proofWindows={evaluation.sweep.proofWindows}
            commonWindows={evaluation.sweep.commonWindows}
            provable={evaluation.provable}
            onEye={c.setEye}
            onProbe={c.setProbe}
          />
          <footer className="stage-footer">
            <span>
              <i className={evaluation.provable ? "ready-dot" : ""} />
              {evaluation.provable
                ? "已处于可证明位置，可采集目标深度"
                : c.collected
                  ? "该机关已采证"
                  : "尚未形成可证明窗口"}
            </span>
          </footer>
        </section>

        <aside className="instrument" aria-label="裁切操作面板">
          <MaskControls
            spec={spec}
            mask={run.mask}
            insertion={evaluation.insertion}
            onChange={c.setMask}
            onTab={c.setTab}
            onReset={c.resetMask}
          />
          <SweepPanel
            spec={spec}
            eye={run.eye}
            sweep={evaluation.sweep}
            onEye={c.setEye}
            onSeek={(ex) => c.setEye({ ex })}
          />
          <SightPanel
            spec={spec}
            sightHits={sight.hits}
            visibility={evaluation.visibility}
            probe={{ sx: sight.sx, sy: sight.sy }}
          />
          <CapturePanel
            spec={spec}
            provable={evaluation.provable}
            collected={c.collected}
            reasons={reasons}
            targetReadable={evaluation.target.readable}
            onCapture={() => c.capture()}
          />
        </aside>
      </main>
    </>
  );
}
