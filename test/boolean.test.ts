import { describe, expect, it } from "vitest";
import {
  area,
  booleanTrace,
  circle,
  contourArea,
  difference,
  intersection,
  parsePath,
  rect,
  reversePath,
  simplify,
  toPathData,
  union,
  xor,
} from "../src/index.js";

const sqA = [rect(0, 0, 10, 10)];
const sqB = [rect(5, 5, 10, 10)];

describe("overlapping squares", () => {
  it("union", () => {
    const r = union(sqA, sqB);
    expect(r).toHaveLength(1);
    expect(area(r)).toBeCloseTo(175, 9);
    expect(toPathData(r)).toBe("M0 0L10 0L10 5L15 5L15 15L5 15L5 10L0 10Z");
  });
  it("intersection", () => {
    expect(area(intersection(sqA, sqB))).toBeCloseTo(25, 9);
  });
  it("difference", () => {
    expect(area(difference(sqA, sqB))).toBeCloseTo(75, 9);
    expect(area(difference(sqB, sqA))).toBeCloseTo(75, 9);
  });
  it("xor", () => {
    const r = xor(sqA, sqB);
    expect(r).toHaveLength(2);
    expect(area(r)).toBeCloseTo(150, 9);
  });
});

describe("orientation", () => {
  it("does not depend on the input orientation", () => {
    const r1 = union(sqA, sqB);
    const r2 = union(reversePath(sqA), reversePath(sqB));
    expect(area(r2)).toBeCloseTo(area(r1), 12);
  });

  it("gives holes negative area", () => {
    const ring = difference([circle(0, 0, 10)], [circle(0, 0, 5)]);
    const areas = ring.map(contourArea).sort((x, y) => x - y);
    expect(areas[0]).toBeLessThan(0);
    expect(areas[1]).toBeGreaterThan(0);
  });
});

describe("circles", () => {
  const a = [circle(0, 0, 10)];
  const b = [circle(10, 0, 10)];

  it("inclusion-exclusion holds", () => {
    const u = area(union(a, b));
    const i = area(intersection(a, b));
    expect(u + i).toBeCloseTo(area(a) + area(b), 9);
    expect(area(xor(a, b))).toBeCloseTo(u - i, 9);
    expect(area(difference(a, b))).toBeCloseTo(area(a) - i, 9);
  });

  it("touching circles stay two contours", () => {
    const r = union(a, [circle(20, 0, 10)]);
    expect(r).toHaveLength(2);
  });

  it("splits only the arcs that cross", () => {
    const u = union(a, b);
    expect(u).toHaveLength(1);
    // per circle: two whole quarter arcs and the outer pieces of the two that are cut
    expect(u[0]).toHaveLength(8);
  });
});

describe("join", () => {
  const blob = parsePath("M0 0C10 -10 30 -10 40 0C50 10 30 30 20 20C10 10 -10 10 0 0Z");
  const far = [rect(100, 0, 10, 10)];

  it("gives back untouched input curves unchanged", () => {
    const u = union(blob, far);
    expect(toPathData([u[0]])).toBe(toPathData(blob));
  });

  it("joins across the start of a contour", () => {
    // the hole is the blob reversed; its trace starts in the middle of a split segment
    const r = difference([rect(-20, -20, 80, 60)], blob);
    const hole = r.find((c) => contourArea(c) < 0)!;
    expect(hole).toHaveLength(blob[0].length);
  });

  it("join: false shows the internal splits", () => {
    const u = booleanTrace("union", blob, far, { join: false }).result;
    expect(u[0].length).toBeGreaterThan(blob[0].length);
  });
});

describe("disjoint and nested", () => {
  const big = [rect(0, 0, 100, 100)];
  const small = [rect(10, 10, 10, 10)];
  const far = [rect(200, 0, 10, 10)];

  it("union of disjoint shapes keeps both", () => {
    expect(union(big, far)).toHaveLength(2);
  });
  it("intersection of disjoint shapes is empty", () => {
    expect(intersection(big, far)).toEqual([]);
  });
  it("difference punches a hole", () => {
    const r = difference(big, small);
    expect(r).toHaveLength(2);
    expect(area(r)).toBeCloseTo(9900, 9);
  });
  it("empty operands", () => {
    expect(area(union(big, []))).toBeCloseTo(10000, 9);
    expect(intersection(big, [])).toEqual([]);
    expect(union([], [])).toEqual([]);
  });
});

describe("shared edges", () => {
  it("squares side by side", () => {
    const a = [rect(0, 0, 10, 10)];
    const b = [rect(10, 0, 10, 10)];
    expect(area(union(a, b))).toBeCloseTo(200, 9);
    expect(union(a, b)).toHaveLength(1);
    expect(intersection(a, b)).toEqual([]);
    expect(area(xor(a, b))).toBeCloseTo(200, 9);
  });

  it("the same path twice", () => {
    const a = [circle(0, 0, 10)];
    expect(area(union(a, a))).toBeCloseTo(area(a), 9);
    expect(area(intersection(a, a))).toBeCloseTo(area(a), 9);
    expect(difference(a, a)).toEqual([]);
    expect(xor(a, a)).toEqual([]);
  });

  it("half overlapping sides", () => {
    const a = [rect(0, 0, 10, 10)];
    const b = [rect(5, 0, 10, 10)];
    expect(area(union(a, b))).toBeCloseTo(150, 9);
    expect(area(intersection(a, b))).toBeCloseTo(50, 9);
  });
});

describe("self-intersecting input", () => {
  it("a looping cubic keeps both lobes under nonzero", () => {
    const p = parsePath("M0 0 C 30 30 -20 30 10 0 Z");
    const r = simplify(p);
    expect(r).toHaveLength(2);
    // the lobes wind in opposite directions, so the input area is their difference
    expect(area(r)).toBeGreaterThan(Math.abs(area(p)));
    for (const c of r) expect(contourArea(c)).toBeGreaterThan(0);
  });

  it("pentagram under both fill rules", () => {
    const star = parsePath("M50 0 L79 90 L2 35 L98 35 L21 90 Z");
    const nz = simplify(star, "nonzero");
    const eo = simplify(star, "evenodd");
    expect(nz).toHaveLength(1);
    expect(eo).toHaveLength(5);
    expect(area(nz)).toBeGreaterThan(area(eo));
  });

  it("fill rule can differ per operand", () => {
    const star = parsePath("M50 0 L79 90 L2 35 L98 35 L21 90 Z");
    const sq = [rect(40, 40, 20, 20)];
    const both = area(union(star, sq, { fillRule: "nonzero" }));
    const mixed = area(union(star, sq, { fillRule: { a: "evenodd", b: "nonzero" } }));
    expect(mixed).toBeLessThan(both);
  });
});

describe("trace", () => {
  it("reports intersections, edges and windings", () => {
    const t = booleanTrace("union", sqA, sqB);
    expect(t.intersections.filter((x) => x.kind === "crossing")).toHaveLength(2);
    expect(t.edges.length).toBe(12);
    expect(t.edges.filter((e) => e.kept)).toHaveLength(8);
    for (const e of t.edges) {
      const inA = e.winding.a.map((w) => w !== 0);
      const inB = e.winding.b.map((w) => w !== 0);
      const res = [inA[0] || inB[0], inA[1] || inB[1]];
      expect(e.kept).toBe(res[0] !== res[1]);
    }
  });

  it("labels coincident edges of both operands", () => {
    const t = booleanTrace("union", [rect(0, 0, 10, 10)], [rect(10, 0, 10, 10)]);
    expect(t.edges.filter((e) => e.owner === "AB")).toHaveLength(1);
  });
});

describe("slivers", () => {
  it("a sliver below the overlap tolerance is dropped", () => {
    // squares overlapping by 1.5e-7: more than the overlap tolerance, so the edges are
    // not merged, but the strip between them is noise
    const a = [rect(0, 0, 10, 10)];
    const b = [rect(10 - 1.5e-7, 0, 10, 10)];
    const r = intersection(a, b);
    expect(r).toEqual([]);
  });
});

describe("tolerances", () => {
  it("rejects nonsense", () => {
    expect(() => union(sqA, sqB, { tolerance: { point: 0 } })).toThrow(RangeError);
    expect(() => union(sqA, sqB, { tolerance: { overlap: NaN } })).toThrow(RangeError);
    expect(() => union(sqA, sqB, { tolerance: { point: 1e-10 } })).toThrow(/point/);
  });

  it("a looser overlap merges edges that are almost shared", () => {
    const a = [rect(0, 0, 10, 10)];
    const b = [rect(10.0004, 0, 10, 10)];
    expect(union(a, b)).toHaveLength(2);
    expect(union(a, b, { tolerance: { point: 5e-4, overlap: 5e-4 } })).toHaveLength(1);
  });
});
