import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { booleanTrace } from "../src/boolean/index.js";
import type { BooleanOp } from "../src/boolean/index.js";
import { pathBounds } from "../src/path.js";
import type { FillRule, Path } from "../src/path.js";
import { contains, windingNumber } from "../src/winding.js";
import { toPathData } from "../src/svg.js";
import { fillRule, op, scribblePath } from "./arbitraries.js";
import { distanceToOutline } from "./reference.js";

const OPS: Record<BooleanOp, (a: boolean, b: boolean) => boolean> = {
  union: (a, b) => a || b,
  intersection: (a, b) => a && b,
  difference: (a, b) => a && !b,
  xor: (a, b) => a !== b,
};

const RUNS = Number(process.env.PROP_RUNS ?? 200);
const SEED = process.env.PROP_SEED ? Number(process.env.PROP_SEED) : undefined;

function check(o: BooleanOp, a: Path, b: Path, fa: FillRule, fb: FillRule) {
  const trace = booleanTrace(o, a, b, { fillRule: { a: fa, b: fb } });
  const ctx = () =>
    `${o} ${fa}/${fb}\nA: ${toPathData(a, { precision: 17 })}\nB: ${toPathData(b, { precision: 17 })}\n=> ${toPathData(trace.result)}\nwarnings: ${trace.warnings.join("; ")}`;
  expect(trace.warnings, ctx()).toEqual([]);
  const box = pathBounds([...a, ...b]);
  const margin = 1e-3 * Math.max(box.maxX - box.minX, box.maxY - box.minY);
  for (let i = 0; i < 60; i++) {
    const p = {
      x: box.minX + ((i * 0.618034 + 0.05) % 1) * (box.maxX - box.minX),
      y: box.minY + ((i * 0.381966 + 0.1) % 1) * (box.maxY - box.minY),
    };
    if (distanceToOutline(a, p) < margin || distanceToOutline(b, p) < margin) continue;
    const expected = OPS[o](contains(a, p, fa), contains(b, p, fb));
    const w = windingNumber(trace.result, p);
    expect(w === 0 || w === 1, `winding ${w} at ${p.x},${p.y}\n${ctx()}`).toBe(true);
    expect(w === 1, `sample ${p.x},${p.y}\n${ctx()}`).toBe(expected);
  }
}

describe("self-intersecting input, checked point by point", () => {
  it("matches the winding oracle and leaves no overlaps in the result", () => {
    fc.assert(fc.property(op, scribblePath, scribblePath, fillRule, fillRule, check), {
      numRuns: RUNS,
      seed: SEED,
      endOnFailure: !!process.env.NOSHRINK,
    });
  }, 600_000);
});
