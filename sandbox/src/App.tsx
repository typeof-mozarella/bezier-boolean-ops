import { useMemo, useState } from "react";
import { type BooleanOp, booleanOp, parsePath, pathBounds, toPathData } from "../../src/index.js";

const OPS: BooleanOp[] = ["union", "intersection", "difference", "xor"];

export function App() {
  const [srcA, setSrcA] = useState("M0 0H60V60H0Z");
  const [srcB, setSrcB] = useState("M30 30C60 0 100 40 90 90C60 120 20 60 30 30Z");
  const [op, setOp] = useState<BooleanOp>("union");

  const { a, b, result, error } = useMemo(() => {
    try {
      const a = parsePath(srcA);
      const b = parsePath(srcB);
      return { a, b, result: booleanOp(op, a, b), error: null };
    } catch (e) {
      return { a: [], b: [], result: [], error: (e as Error).message };
    }
  }, [srcA, srcB, op]);

  const box =
    a.length + b.length ? pathBounds([...a, ...b]) : { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const pad = Math.max(box.maxX - box.minX, box.maxY - box.minY) * 0.08;
  const viewBox = `${box.minX - pad} ${box.minY - pad} ${box.maxX - box.minX + 2 * pad} ${box.maxY - box.minY + 2 * pad}`;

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
        <textarea value={srcA} onChange={(e) => setSrcA(e.target.value)} />
        <textarea value={srcB} onChange={(e) => setSrcB(e.target.value)} />
        {error && <p className="error">{error}</p>}
      </aside>
      <main>
        <svg viewBox={viewBox} className="scene">
          <path d={toPathData(result)} fill="#16a34a" fillOpacity={0.3} />
          <path d={toPathData(a)} fill="none" stroke="#2563eb" vectorEffect="non-scaling-stroke" />
          <path d={toPathData(b)} fill="none" stroke="#ea580c" vectorEffect="non-scaling-stroke" />
        </svg>
      </main>
    </div>
  );
}
