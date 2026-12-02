import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointer } from "react";
import { Minus, Plus, ScanLine } from "lucide-react";
import type { EyePose, MaskState, PuzzleSpec, RayHit } from "../lib/types";
import { drawCutting, VIEW } from "../lib/draw";

interface Props {
  spec: PuzzleSpec;
  eye: EyePose;
  mask: MaskState;
  meshes: import("../lib/types").Mesh[];
  sightHits: RayHit[];
  probe: { sx: number; sy: number };
  proofWindows: { from: number; to: number }[];
  commonWindows: { from: number; to: number }[];
  provable: boolean;
  onEye: (eye: EyePose) => void;
  onProbe: (sx: number, sy: number) => void;
}

export function CuttingStage({
  spec,
  eye,
  mask,
  meshes,
  sightHits,
  probe,
  proofWindows,
  commonWindows,
  provable,
  onEye,
  onProbe,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 960, height: 600 });
  const [zoom, setZoom] = useState(1);
  const drag = useRef<
    | { mode: "probe"; id: number }
    | { mode: "eye"; id: number; startX: number; startEx: number }
    | null
  >(null);

  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scale =
    Math.min(size.width / VIEW.width, size.height / VIEW.height) * zoom;
  const offsetX = (size.width - VIEW.width * scale) / 2;
  const offsetY = (size.height - VIEW.height * scale) / 2;

  useEffect(() => {
    const node = canvasRef.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    node.width = Math.max(1, Math.round(size.width * dpr));
    node.height = Math.max(1, Math.round(size.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#20281f";
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    drawCutting(ctx, {
      spec,
      eye,
      mask,
      meshes,
      sightHits,
      probe,
      proofWindows,
      commonWindows,
      provable,
    });
  }, [
    size,
    scale,
    offsetX,
    offsetY,
    spec,
    eye,
    mask,
    meshes,
    sightHits,
    probe,
    proofWindows,
    commonWindows,
    provable,
  ]);

  function toWorld(event: ReactPointer<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale,
    };
  }

  return (
    <section className="stage cutting-stage" aria-label="分层裁切观察台">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="可移动视点与视线探针的裁切台画布"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          const w = toWorld(event);
          event.currentTarget.setPointerCapture(event.pointerId);
          // 落在轨迹条上拖动视点，其余区域拖动视线探针。
          if (w.y > VIEW.height - 64) {
            drag.current = {
              mode: "eye",
              id: event.pointerId,
              startX: w.x,
              startEx: eye.ex,
            };
          } else {
            drag.current = { mode: "probe", id: event.pointerId };
            onProbe(
              clampWorld(w.x, 40, VIEW.width - 40),
              clampWorld(w.y, 20, VIEW.height - 80),
            );
          }
        }}
        onPointerMove={(event) => {
          const d = drag.current;
          if (!d || d.id !== event.pointerId) return;
          const w = toWorld(event);
          if (d.mode === "probe") {
            onProbe(
              clampWorld(w.x, 40, VIEW.width - 40),
              clampWorld(w.y, 20, VIEW.height - 80),
            );
          } else {
            const trackPx = VIEW.width - 240;
            const deltaEx =
              ((w.x - d.startX) / trackPx) *
              (spec.track.max - spec.track.min);
            onEye({
              ex: clampWorld(
                d.startEx + deltaEx,
                spec.track.min,
                spec.track.max,
              ),
            });
          }
        }}
        onPointerUp={(event) => {
          if (drag.current?.id === event.pointerId) drag.current = null;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      />
      <div className="stage-label">
        <ScanLine size={16} />
        <span>分层裁切台 / {spec.code}</span>
      </div>
      <div className="zoom-control" aria-label="画面缩放">
        <button
          onClick={() => setZoom((z) => Math.max(1, z - 0.25))}
          disabled={zoom <= 1}
          aria-label="缩小"
        >
          <Minus size={17} />
        </button>
        <output>{Math.round(zoom * 100)}%</output>
        <button
          onClick={() => setZoom((z) => Math.min(2, z + 0.25))}
          disabled={zoom >= 2}
          aria-label="放大"
        >
          <Plus size={17} />
        </button>
      </div>
    </section>
  );
}

function clampWorld(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
