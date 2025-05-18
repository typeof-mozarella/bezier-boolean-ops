import { useMemo, useState } from "react";
import { type BooleanOp, type Path, booleanTrace, parsePath, pathBounds } from "../../src/index.js";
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
  const [srcA, setSrcA] = useState("M0 0H60V60H0Z");
  const [srcB, setSrcB] = useState("M30 30C60 0 100 40 90 90C60 120 20 60 30 30Z");
  const [op, setOp] = useState<BooleanOp>("union");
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
  const trace = useMemo(() => booleanTrace(op, a.path, b.path), [a.path, b.path, op]);

  const bounds = useMemo(() => {
    const all = [...a.path, ...b.path];
    return all.length ? pathBounds(all) : { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  }, [a.path, b.path]);

  return (
    <div className="app">
      <aside>
        <div className="ops">
          {OPS.map((o) => (
            <button key={o} className={o === op ? "active" : ""} onClick={() => setOp(o)}>
              {o}
            </button>
          ))}
        </div>
        <label>
          A
          <textarea value={srcA} onChange={(e) => setSrcA(e.target.value)} spellCheck={false} />
          {a.error && <span className="error">{a.error}</span>}
        </label>
        <label>
          B
          <textarea value={srcB} onChange={(e) => setSrcB(e.target.value)} spellCheck={false} />
          {b.error && <span className="error">{b.error}</span>}
        </label>
        <fieldset>
          <legend>layers</legend>
          {(Object.keys(layers) as Array<keyof Layers>).map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={layers[k]}
                onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })}
              />
              {k}
            </label>
          ))}
        </fieldset>
        <p>
          {trace.intersections.length} intersections, {trace.edges.filter((e) => e.kept).length} of{" "}
          {trace.edges.length} edges kept
        </p>
      </aside>
      <main>
        <Scene a={a.path} b={b.path} trace={trace} bounds={bounds} layers={layers} />
        <p className="hint">wheel to zoom, drag to pan, double click to fit</p>
      </main>
    </div>
  );
}
