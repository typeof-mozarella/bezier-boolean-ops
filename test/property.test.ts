import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { booleanTrace } from "../src/boolean/index.js";
import type { BooleanOp } from "../src/boolean/index.js";
import { pathBounds, area } from "../src/path.js";
import type { Path } from "../src/path.js";
import { contains } from "../src/winding.js";
import { toPathData } from "../src/svg.js";
import { blobPath, gridMixed, gridPath, op } from "./arbitraries.js";
import { distanceToOutline, multiPolygonArea, referenceOp } from "./reference.js";

const OPS: Record<BooleanOp, (a: boolean, b: boolean) => boolean> = {
  union: (a, b) => a || b,
  intersection: (a, b) => a && b,
  difference: (a, b) => a && !b,
  xor: (a, b) => a !== b,
};

function check(o: BooleanOp, a: Path, b: Path, relTol: number) {
  const trace = booleanTrace(o, a, b);
  const got = area(trace.result);
  let reference;
  try {
    reference = referenceOp(o, a, b);
  } catch {
    // polygon-clipping occasionally gives up on nearly coincident vertices; not our bug
    fc.pre(false);
    return;
  }
  const want = multiPolygonArea(reference);
  const scale = Math.abs(area(a)) + Math.abs(area(b));
  const ctx = () =>
    `${o}\nA: ${toPathData(a)}\nB: ${toPathData(b)}\n=> ${toPathData(trace.result)}\nwarnings: ${trace.warnings.join("; ")}`;
  expect(trace.warnings, ctx()).toEqual([]);
  expect(Math.abs(got - want), `area ${got} vs ${want}\n${ctx()}`).toBeLessThanOrEqual(
    relTol * scale + 1e-9,
  );

  const box = pathBounds([...a, ...b]);
  const margin = 1e-3 * Math.max(box.maxX - box.minX, box.maxY - box.minY);
  for (let i = 0; i < 40; i++) {
    const p = {
      x: box.minX + ((i * 0.618034) % 1) * (box.maxX - box.minX),
      y: box.minY + ((i * 0.381966 + 0.1) % 1) * (box.maxY - box.minY),
    };
    if (distanceToOutline(a, p) < margin || distanceToOutline(b, p) < margin) continue;
    const expected = OPS[o](contains(a, p), contains(b, p));
    expect(contains(trace.result, p), `sample ${p.x},${p.y}\n${ctx()}`).toBe(expected);
  }
}

const RUNS = Number(process.env.PROP_RUNS ?? 300);
const SEED = process.env.PROP_SEED ? Number(process.env.PROP_SEED) : undefined;

describe("against polygon-clipping", () => {
  it("curved blobs", () => {
    fc.assert(
      fc.property(op, blobPath, blobPath, (o, a, b) => check(o, a, b, 2e-3)),
      { numRuns: RUNS, seed: SEED },
    );
  }, 600_000);

  it("grid rectangles (shared and collinear edges)", () => {
    fc.assert(
      fc.property(op, gridPath, gridPath, (o, a, b) => check(o, a, b, 1e-9)),
      { numRuns: RUNS, seed: SEED },
    );
  }, 600_000);

  it("grid circles and rectangles (tangencies)", () => {
    fc.assert(
      fc.property(op, gridMixed, gridMixed, (o, a, b) => check(o, a, b, 2e-3)),
      { numRuns: RUNS, seed: SEED },
    );
  }, 600_000);
});
