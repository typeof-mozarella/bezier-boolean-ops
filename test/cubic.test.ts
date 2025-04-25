import { describe, expect, it } from 'vitest';
import {
  type Cubic,
  bounds,
  derivative,
  evaluate,
  extrema,
  lineCubic,
  quadCubic,
  quadraticRoots,
  segmentArea,
  split,
  subCurve
} from '../src/cubic.js';
import { distance } from '../src/geom.js';
import { area } from '../src/path.js';
import { parsePath } from '../src/svg.js';

const c: Cubic = [
  { x: 0, y: 0 },
  { x: 10, y: 20 },
  { x: 30, y: -10 },
  { x: 40, y: 10 }
];

const close = (p: { x: number; y: number }, q: { x: number; y: number }, eps = 1e-12) =>
  distance(p, q) <= eps;

describe('evaluate / derivative', () => {
  it('hits the endpoints exactly', () => {
    expect(evaluate(c, 0)).toEqual(c[0]);
    expect(evaluate(c, 1)).toEqual(c[3]);
  });

  it('derivative matches a finite difference', () => {
    const h = 1e-6;
    for (const t of [0.1, 0.5, 0.9]) {
      const a = evaluate(c, t - h);
      const b = evaluate(c, t + h);
      const d = derivative(c, t);
      expect(d.x).toBeCloseTo((b.x - a.x) / (2 * h), 4);
      expect(d.y).toBeCloseTo((b.y - a.y) / (2 * h), 4);
    }
  });
});

describe('split / subCurve', () => {
  it('both halves trace the original', () => {
    const [l, r] = split(c, 0.3);
    for (const t of [0, 0.25, 0.5, 1]) {
      expect(close(evaluate(l, t), evaluate(c, 0.3 * t))).toBe(true);
      expect(close(evaluate(r, t), evaluate(c, 0.3 + 0.7 * t))).toBe(true);
    }
  });

  it('subCurve maps its parameter linearly and can reverse', () => {
    const s = subCurve(c, 0.2, 0.7);
    expect(close(evaluate(s, 0.5), evaluate(c, 0.45))).toBe(true);
    const r = subCurve(c, 0.7, 0.2);
    expect(close(evaluate(r, 0), evaluate(c, 0.7))).toBe(true);
    expect(close(evaluate(r, 1), evaluate(c, 0.2))).toBe(true);
  });
});

describe('quadraticRoots', () => {
  it('finds both roots', () => {
    expect(quadraticRoots(1, -1, 0.21)).toEqual([expect.closeTo(0.3, 12), expect.closeTo(0.7, 12)]);
  });

  it('does not lose a tiny root to cancellation', () => {
    const r = quadraticRoots(1, -1, 1e-12);
    expect(r[0]).toBeCloseTo(1e-12, 20);
  });

  it('falls back to linear', () => {
    expect(quadraticRoots(0, 2, -1)).toEqual([0.5]);
  });
});

describe('bounds', () => {
  it('is tight, not the control polygon box', () => {
    const b = bounds(c);
    expect(b.minX).toBe(0);
    expect(b.maxX).toBe(40);
    expect(b.maxY).toBeLessThan(20);
    expect(b.maxY).toBeGreaterThan(5);
    for (const t of extrema(c)) {
      const p = evaluate(c, t);
      expect(p.y <= b.maxY + 1e-12 && p.y >= b.minY - 1e-12).toBe(true);
    }
  });
});

describe('conversions', () => {
  it('lineCubic is a straight, evenly paced segment', () => {
    const l = lineCubic({ x: 0, y: 0 }, { x: 3, y: 6 });
    expect(close(evaluate(l, 0.5), { x: 1.5, y: 3 })).toBe(true);
  });

  it('quadCubic reproduces the quadratic', () => {
    const p0 = { x: 0, y: 0 };
    const q = { x: 5, y: 10 };
    const p2 = { x: 10, y: 0 };
    const k = quadCubic(p0, q, p2);
    for (const t of [0.2, 0.5, 0.8]) {
      const mt = 1 - t;
      const expected = {
        x: mt * mt * p0.x + 2 * mt * t * q.x + t * t * p2.x,
        y: mt * mt * p0.y + 2 * mt * t * q.y + t * t * p2.y
      };
      expect(close(evaluate(k, t), expected)).toBe(true);
    }
  });
});

describe('area', () => {
  it('square drawn clockwise on screen', () => {
    expect(area(parsePath('M0 0H10V10H0Z'))).toBeCloseTo(-100, 12);
  });

  it('curved segment matches a fine polyline', () => {
    const closing = lineCubic(c[3], c[0]);
    const exact = segmentArea(c) + segmentArea(closing);
    const pts = [0, 1, 2, 3].flatMap(() => []) as { x: number; y: number }[];
    for (let i = 0; i <= 2000; i++) pts.push(evaluate(c, i / 2000));
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      a += (q.x * p.y - p.x * q.y) / 2;
    }
    expect(exact).toBeCloseTo(a, 3);
  });
});
