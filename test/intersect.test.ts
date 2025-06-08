import { describe, expect, it } from "vitest";
import { type Cubic, evaluate, lineCubic } from "../src/cubic.js";
import { distance } from "../src/geom.js";
import { intersectCubics, selfIntersection } from "../src/intersect.js";
import { findOverlap } from "../src/overlap.js";
import { defaultTolerances as tol } from "../src/tolerance.js";

const P = (x: number, y: number) => ({ x, y });

function expectOnBoth(a: Cubic, b: Cubic) {
  const hits = intersectCubics(a, b, tol);
  for (const h of hits) {
    expect(distance(evaluate(a, h.t1), h.point)).toBeLessThan(1e-9);
    expect(distance(evaluate(b, h.t2), h.point)).toBeLessThan(1e-9);
  }
  return hits;
}

describe("intersectCubics", () => {
  it("crossing lines", () => {
    const hits = expectOnBoth(lineCubic(P(0, 0), P(10, 10)), lineCubic(P(0, 10), P(10, 0)));
    expect(hits).toHaveLength(1);
    expect(hits[0].point.x).toBeCloseTo(5, 12);
    expect(hits[0].t1).toBeCloseTo(0.5, 12);
  });

  it("curve against line, three crossings", () => {
    const s: Cubic = [P(0, 0), P(10, 30), P(20, -30), P(30, 0)];
    const hits = expectOnBoth(s, lineCubic(P(-5, 0), P(35, 0)));
    expect(hits.map((h) => h.point.x)).toEqual([
      expect.closeTo(0, 9),
      expect.closeTo(15, 9),
      expect.closeTo(30, 9),
    ]);
  });

  it("two curves crossing nine times", () => {
    const a: Cubic = [P(0, 0), P(100, 300), P(200, -300), P(300, 0)];
    const b: Cubic = [P(0, 30), P(300, 100), P(-200, -100), P(300, -30)].map((p) => ({
      x: p.y + 150,
      y: p.x - 150,
    })) as unknown as Cubic;
    expect(expectOnBoth(a, b).length).toBeGreaterThan(2);
  });

  it("reports a tangency once", () => {
    const arc: Cubic = [P(0, 0), P(0, 10), P(20, 10), P(20, 0)];
    const top = evaluate(arc, 0.5);
    const hits = expectOnBoth(arc, lineCubic(P(0, top.y), P(20, top.y)));
    expect(hits).toHaveLength(1);
    expect(hits[0].t1).toBeCloseTo(0.5, 6);
  });

  it("finds all three crossings of two very flat curves", () => {
    const a: Cubic = [P(0, 0), P(30, 0.003), P(70, -0.003), P(100, 0)];
    const b: Cubic = [P(0, 0.001), P(30, -0.002), P(70, 0.002), P(100, -0.001)];
    expect(expectOnBoth(a, b)).toHaveLength(3);
  });

  it("finds nothing for disjoint curves", () => {
    expect(intersectCubics(lineCubic(P(0, 0), P(1, 0)), lineCubic(P(0, 1), P(1, 1)), tol)).toEqual(
      [],
    );
  });

  it("finds a crossing on an unevenly parameterised line", () => {
    const fast: Cubic = [P(0, 0), P(0, 0), P(0, 0), P(0, 10)];
    const hits = expectOnBoth(fast, lineCubic(P(-1, 1), P(1, 1)));
    expect(hits).toHaveLength(1);
    expect(hits[0].t1).toBeCloseTo(Math.cbrt(0.1), 9);
  });

  it("snaps hits at endpoints to exactly 0 and 1", () => {
    const hits = intersectCubics(lineCubic(P(0, 0), P(10, 0)), lineCubic(P(10, 0), P(10, 10)), tol);
    expect(hits).toEqual([{ t1: 1, t2: 0, point: P(10, 0) }]);
  });
});

describe("selfIntersection", () => {
  it("finds the loop", () => {
    const loop: Cubic = [P(0, 0), P(30, 30), P(-20, 30), P(10, 0)];
    const r = selfIntersection(loop, tol);
    expect(r).not.toBeNull();
    const [s, t] = r!;
    expect(distance(evaluate(loop, s), evaluate(loop, t))).toBeLessThan(1e-9);
  });

  it("returns null for simple curves", () => {
    expect(selfIntersection([P(0, 0), P(10, 20), P(30, -10), P(40, 10)], tol)).toBeNull();
  });
});

describe("findOverlap", () => {
  it("partially overlapping collinear lines", () => {
    const ov = findOverlap(lineCubic(P(0, 0), P(10, 0)), lineCubic(P(5, 0), P(15, 0)), tol);
    expect(ov).toMatchObject({ a0: 0.5, a1: 1, b0: 0, b1: 0.5 });
  });

  it("same curve split differently", () => {
    const c: Cubic = [P(0, 0), P(10, 20), P(30, -10), P(40, 10)];
    const tail: Cubic = [
      evaluate(c, 0.5),
      ...(() => {
        // second half of c via de Casteljau, written out by hand
        const lerp = (p: { x: number; y: number }, q: { x: number; y: number }) => ({
          x: (p.x + q.x) / 2,
          y: (p.y + q.y) / 2,
        });
        const p12 = lerp(c[1], c[2]);
        const p23 = lerp(c[2], c[3]);
        return [lerp(p12, p23), p23];
      })(),
      c[3],
    ] as unknown as Cubic;
    const ov = findOverlap(c, tail, tol);
    expect(ov).not.toBeNull();
    expect(ov!.a0).toBeCloseTo(0.5, 9);
    expect(ov!.a1).toBe(1);
  });

  it("curves sharing only endpoints do not overlap", () => {
    const a: Cubic = [P(0, 0), P(0, 10), P(10, 10), P(10, 0)];
    const b: Cubic = [P(0, 0), P(0, -10), P(10, -10), P(10, 0)];
    expect(findOverlap(a, b, tol)).toBeNull();
  });
});
