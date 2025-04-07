import { describe, expect, it } from 'vitest';
import { type Cubic, derivative, evaluate, split } from '../src/cubic.js';
import { distance } from '../src/geom.js';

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

describe('split', () => {
  it('both halves trace the original', () => {
    const [l, r] = split(c, 0.3);
    for (const t of [0, 0.25, 0.5, 1]) {
      expect(close(evaluate(l, t), evaluate(c, 0.3 * t))).toBe(true);
      expect(close(evaluate(r, t), evaluate(c, 0.3 + 0.7 * t))).toBe(true);
    }
  });
});
