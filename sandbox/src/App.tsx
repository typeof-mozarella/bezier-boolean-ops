import { useMemo, useState } from "react";
import {
  type BooleanOp,
  type BooleanTrace,
  type FillRule,
  type Path,
  area,
  booleanTrace,
  parsePath,
  pathBounds,
  toPathData,
} from "../../src/index.js";
import { presets } from "./presets";
import { type Layers, Scene } from "./Scene";

const OPS: BooleanOp[] = ["union", "intersection", "difference", "xor"];

function parse(d: string): { path: Path; error: string | null } {
  try {
    return { path: parsePath(d), error: null };
  } catch (e) {
    return { path: [], error: (e as Error).message };
  }
}

export function App() {
  const [presetIndex, setPresetIndex] = useState(0);
  const [srcA, setSrcA] = useState(presets[0].a);
  const [srcB, setSrcB] = useState(presets[0].b);
  const [op, setOp] = useState<BooleanOp>("union");
  const [fillA, setFillA] = useState<FillRule>("nonzero");
  const [fillB, setFillB] = useState<FillRule>("nonzero");
  const [join, setJoin] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);
  const [layers, setLayers] = useState<Layers>({
    inputs: true,
    result: true,
    edges: true,
    winding: false,
    intersections: true,
    vertices: false,
  });

  const a = useMemo(() => parse(srcA), [srcA]);
  const b = useMemo(() => parse(srcB), [srcB]);

  const { trace, ms, error } = useMemo(() => {
    const t0 = performance.now();
    try {
      const trace: BooleanTrace = booleanTrace(op, a.path, b.path, {
        fillRule: { a: fillA, b: fillB },
        join,
      });
      return { trace, ms: performance.now() - t0, error: null };
    } catch (e) {
      return { trace: null, ms: 0, error: (e as Error).message };
    }
  }, [a.path, b.path, op, fillA, fillB, join]);

  const bounds = useMemo(() => {
    const all = [...a.path, ...b.path];
    return all.length ? pathBounds(all) : { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  }, [a.path, b.path]);

  const choosePreset = (i: number) => {
    const p = presets[i];
    setPresetIndex(i);
    setSrcA(p.a);
    setSrcB(p.b);
    setFillA(p.fillRule ?? "nonzero");
    setFillB(p.fillRule ?? "nonzero");
    setHovered(null);
  };

  const edge = hovered !== null && trace ? trace.edges[hovered] : null;
  const kept = trace ? trace.edges.filter((e) => e.kept).length : 0;

  return (
    <div className="app">
      <aside>
        <h1>bezier-boolean-ops</h1>

        <label className="preset">
          preset
          <select value={presetIndex} onChange={(e) => choosePreset(Number(e.target.value))}>
            {presets.map((p, i) => (
              <option key={i} value={i}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {presets[presetIndex].note && <p className="note">{presets[presetIndex].note}</p>}

        <div className="ops">
          {OPS.map((o) => (
            <button key={o} className={o === op ? "active" : ""} onClick={() => setOp(o)}>
              {o}
            </button>
          ))}
        </div>

        <label className="a">
          A
          <select value={fillA} onChange={(e) => setFillA(e.target.value as FillRule)}>
            <option>nonzero</option>
            <option>evenodd</option>
          </select>
          <textarea value={srcA} onChange={(e) => setSrcA(e.target.value)} spellCheck={false} />
          {a.error && <span className="error">{a.error}</span>}
        </label>

        <label className="b">
          B
          <select value={fillB} onChange={(e) => setFillB(e.target.value as FillRule)}>
            <option>nonzero</option>
            <option>evenodd</option>
          </select>
          <textarea value={srcB} onChange={(e) => setSrcB(e.target.value)} spellCheck={false} />
          {b.error && <span className="error">{b.error}</span>}
        </label>

        <fieldset>
          <legend>layers</legend>
          {(Object.keys(layers) as Array<keyof Layers>).map((k) => (
            <label key={k} className="check">
              <input
                type="checkbox"
                checked={layers[k]}
                onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })}
              />
              {k}
            </label>
          ))}
          <label className="check">
            <input type="checkbox" checked={join} onChange={(e) => setJoin(e.target.checked)} />
            join split pieces
          </label>
        </fieldset>

        {trace && (
          <dl className="stats">
            <dt>time</dt>
            <dd>{ms.toFixed(1)} ms</dd>
            <dt>intersections</dt>
            <dd>{trace.intersections.length}</dd>
            <dt>edges kept</dt>
            <dd>
              {kept} / {trace.edges.length}
            </dd>
            <dt>result</dt>
            <dd>
              {trace.result.length} contours, area {area(trace.result).toFixed(3)}
            </dd>
          </dl>
        )}
        {trace && (
          <button
            className="copy"
            onClick={() => {
              const d = toPathData(trace.result);
              // navigator.clipboard only exists in secure contexts (not on a LAN ip)
              if (navigator.clipboard) navigator.clipboard.writeText(d);
              else window.prompt("result path", d);
            }}
          >
            copy result path
          </button>
        )}

        {edge && (
          <div className="edge">
            <strong>edge {hovered}</strong> ({edge.owner}){" "}
            {edge.kept ? (edge.reversed ? "kept, reversed" : "kept") : "dropped"}
            <br />
            winding left: A {edge.winding.a[0]}, B {edge.winding.b[0]}
            <br />
            winding right: A {edge.winding.a[1]}, B {edge.winding.b[1]}
          </div>
        )}

        {error && <p className="error">{error}</p>}
        {trace?.warnings.map((w, i) => (
          <p key={i} className="warning">
            {w}
          </p>
        ))}
      </aside>

      <main>
        <Scene
          a={a.path}
          b={b.path}
          trace={trace}
          bounds={bounds}
          layers={layers}
          hovered={hovered}
          onHover={setHovered}
        />
        <p className="hint">
          wheel to zoom, drag to pan, double click to fit. Labels show winding A/B on each side.
        </p>
      </main>
    </div>
  );
}
