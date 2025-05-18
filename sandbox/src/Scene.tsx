import { useEffect, useRef, useState } from "react";
import type { BooleanTrace, Box, Path, TraceEdge } from "../../src/index.js";
import { derivative, evaluate, toPathData } from "../../src/index.js";

export interface Layers {
  inputs: boolean;
  result: boolean;
  edges: boolean;
  winding: boolean;
  intersections: boolean;
  vertices: boolean;
}

interface Props {
  a: Path;
  b: Path;
  trace: BooleanTrace | null;
  bounds: Box;
  layers: Layers;
  hovered: number | null;
  onHover: (i: number | null) => void;
}

const OWNER_COLOR: Record<TraceEdge["owner"], string> = {
  A: "#2563eb",
  B: "#ea580c",
  AB: "#7c3aed",
};

const MARK_COLOR = { crossing: "#dc2626", overlap: "#7c3aed", self: "#0d9488" };

function edgeD(e: TraceEdge): string {
  const [p0, p1, p2, p3] = e.curve;
  return `M${p0.x} ${p0.y}C${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`;
}

export function Scene({ a, b, trace, bounds, layers, hovered, onHover }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const size = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, 1e-9);
  const pad = size * 0.08;
  const fit = {
    x: bounds.minX - pad,
    y: bounds.minY - pad,
    w: bounds.maxX - bounds.minX + 2 * pad,
    h: bounds.maxY - bounds.minY + 2 * pad,
  };
  const [view, setView] = useState(fit);
  const fitKey = `${fit.x},${fit.y},${fit.w},${fit.h}`;
  // refit when the inputs change, keep the zoom otherwise
  const lastFit = useRef(fitKey);
  useEffect(() => {
    if (lastFit.current === fitKey) return;
    lastFit.current = fitKey;
    setView(fit);
  });

  const unit = Math.max(view.w, view.h) / 600;
  const drag = useRef<{ x: number; y: number } | null>(null);

  const onWheel = (ev: React.WheelEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const fx = (ev.clientX - r.left) / r.width;
    const fy = (ev.clientY - r.top) / r.height;
    const k = Math.exp(ev.deltaY * 0.0015);
    setView((v) => ({
      x: v.x + fx * v.w * (1 - k),
      y: v.y + fy * v.h * (1 - k),
      w: v.w * k,
      h: v.h * k,
    }));
  };

  const onMove = (ev: React.PointerEvent) => {
    if (!drag.current || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const dx = ((ev.clientX - drag.current.x) / r.width) * view.w;
    const dy = ((ev.clientY - drag.current.y) / r.height) * view.h;
    drag.current = { x: ev.clientX, y: ev.clientY };
    setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }));
  };

  return (
    <svg
      ref={svgRef}
      className="scene"
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      onWheel={onWheel}
      onPointerDown={(ev) => (drag.current = { x: ev.clientX, y: ev.clientY })}
      onPointerMove={onMove}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
      onDoubleClick={() => setView(fit)}
    >
      <defs>
        <marker
          id="arrow"
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="4"
          markerHeight="4"
          orient="auto"
        >
          <path d="M0 0L10 5L0 10z" fill="context-stroke" />
        </marker>
      </defs>

      {layers.inputs && (
        <g strokeWidth={unit} strokeDasharray={`${4 * unit} ${3 * unit}`}>
          <path d={toPathData(a)} fill={OWNER_COLOR.A} fillOpacity={0.08} stroke={OWNER_COLOR.A} />
          <path d={toPathData(b)} fill={OWNER_COLOR.B} fillOpacity={0.08} stroke={OWNER_COLOR.B} />
        </g>
      )}

      {layers.result && trace && (
        <path d={toPathData(trace.result)} fill="#16a34a" fillOpacity={0.3} stroke="none" />
      )}

      {layers.edges &&
        trace?.edges.map((e, i) => {
          const mid = evaluate(e.curve, 0.5);
          const t = derivative(e.curve, 0.5);
          const dir = e.reversed ? -1 : 1;
          const tip = { x: mid.x + dir * t.x * 1e-3, y: mid.y + dir * t.y * 1e-3 };
          return (
            <g
              key={i}
              onPointerEnter={() => onHover(i)}
              onPointerLeave={() => onHover(null)}
              opacity={hovered === null || hovered === i ? 1 : 0.35}
            >
              <path
                d={edgeD(e)}
                fill="none"
                stroke={OWNER_COLOR[e.owner]}
                strokeWidth={(e.kept ? 2.2 : 1) * unit * (hovered === i ? 2 : 1)}
                strokeDasharray={e.kept ? undefined : `${2 * unit} ${2 * unit}`}
              />
              {/* wide invisible stroke so thin edges are easy to hover */}
              <path d={edgeD(e)} fill="none" stroke="transparent" strokeWidth={10 * unit} />
              {e.kept && (
                <path
                  d={`M${mid.x} ${mid.y}L${tip.x} ${tip.y}`}
                  stroke={OWNER_COLOR[e.owner]}
                  strokeWidth={2 * unit}
                  markerEnd="url(#arrow)"
                />
              )}
            </g>
          );
        })}

      {layers.winding &&
        trace?.edges.map((e, i) => {
          const mid = evaluate(e.curve, 0.5);
          const t = derivative(e.curve, 0.5);
          const l = Math.hypot(t.x, t.y) || 1;
          const n = { x: -t.y / l, y: t.x / l };
          const off = 9 * unit;
          const label = (side: 0 | 1) => `${e.winding.a[side]}/${e.winding.b[side]}`;
          return (
            <g
              key={i}
              fontSize={8 * unit}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#334155"
            >
              <text x={mid.x + n.x * off} y={mid.y + n.y * off}>
                {label(0)}
              </text>
              <text x={mid.x - n.x * off} y={mid.y - n.y * off}>
                {label(1)}
              </text>
            </g>
          );
        })}

      {layers.vertices &&
        trace?.vertices.map((v, i) => (
          <circle key={i} cx={v.x} cy={v.y} r={1.5 * unit} fill="#0f172a" />
        ))}

      {layers.intersections &&
        trace?.intersections.map((x, i) => (
          <circle
            key={i}
            cx={x.point.x}
            cy={x.point.y}
            r={4 * unit}
            fill="none"
            stroke={MARK_COLOR[x.kind]}
            strokeWidth={1.5 * unit}
          />
        ))}
    </svg>
  );
}
