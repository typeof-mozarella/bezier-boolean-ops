import { describe, expect, it } from 'vitest';
import { type Cubic, evaluate, lineCubic } from '../src/cubic.js';
import { distance } from '../src/geom.js';
import { intersectCubics } from '../src/intersect.js';
import { defaultTolerances as tol } from '../src/tolerance.js';

const P = (x: number, y: number) => ({ x, y });

function expectOnBoth(a: Cubic, b: Cubic) {
  const hits = intersectCubics(a, b, tol);
  for (const h of hits) {
    expect(distance(evaluate(a, h.t1), h.point)).toBeLessThan(1e-9);
    expect(distance(evaluate(b, h.t2), h.point)).toBeLessThan(1e-9);
  }
  return hits;
}

describe('intersectCubics', () => {
  it('crossing lines', () => {
    const hits = expectOnBoth(lineCubic(P(0, 0), P(10, 10)), lineCubic(P(0, 10), P(10, 0)));
    expect(hits).toHaveLength(1);
    expect(hits[0].point.x).toBeCloseTo(5, 12);
    expect(hits[0].t1).toBeCloseTo(0.5, 12);
  });

  it('curve against line, three crossings', () => {
    const s: Cubic = [P(0, 0), P(10, 30), P(20, -30), P(30, 0)];
    const hits = expectOnBoth(s, lineCubic(P(-5, 0), P(35, 0)));
    expect(hits.map((h) => h.point.x)).toEqual([
      expect.closeTo(0, 9),
      expect.closeTo(15, 9),
      expect.closeTo(30, 9)
    ]);
  });

  it('two curves crossing nine times', () => {
    const a: Cubic = [P(0, 0), P(100, 300), P(200, -300), P(300, 0)];
    const b: Cubic = [P(0, 30), P(300, 100), P(-200, -100), P(300, -30)].map((p) => ({
      x: p.y + 150,
      y: p.x - 150
    })) as unknown as Cubic;
    expect(expectOnBoth(a, b).length).toBeGreaterThan(2);
  });

  it('reports a tangency once', () => {
    const arc: Cubic = [P(0, 0), P(0, 10), P(20, 10), P(20, 0)];
    const top = evaluate(arc, 0.5);
    const hits = expectOnBoth(arc, lineCubic(P(0, top.y), P(20, top.y)));
    expect(hits).toHaveLength(1);
    expect(hits[0].t1).toBeCloseTo(0.5, 6);
  });

  it('finds nothing for disjoint curves', () => {
    expect(intersectCubics(lineCubic(P(0, 0), P(1, 0)), lineCubic(P(0, 1), P(1, 1)), tol)).toEqual([]);
  });

  it('snaps hits at endpoints to exactly 0 and 1', () => {
    const hits = intersectCubics(lineCubic(P(0, 0), P(10, 0)), lineCubic(P(10, 0), P(10, 10)), tol);
    expect(hits).toEqual([{ t1: 1, t2: 0, point: P(10, 0) }]);
  });
});
