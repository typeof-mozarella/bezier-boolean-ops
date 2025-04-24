import { type Cubic, quadraticRoots } from './cubic.js';
import type { Point } from './geom.js';
import type { FillRule, Path } from './path.js';

function bernstein(v: readonly number[], t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * v[0] + 3 * mt * mt * t * v[1] + 3 * mt * t * t * v[2] + t * t * t * v[3];
}

/**
 * Signed number of crossings between the curve and the ray going right from p.
 * Upward crossings (counter-clockwise around p with y up) count +1.
 *
 * The curve is cut where y'(t) = 0, so each piece is monotone in y, and each piece is
 * counted with a half-open rule (one end <= p.y, the other > p.y). Adjacent curves share
 * the endpoint coordinates exactly, so a ray through a vertex counts once and a ray that
 * only touches a vertex does not count.
 */
export function rayCrossings(c: Cubic, p: Point): number {
  const xs = [c[0].x - p.x, c[1].x - p.x, c[2].x - p.x, c[3].x - p.x];
  const ys = [c[0].y - p.y, c[1].y - p.y, c[2].y - p.y, c[3].y - p.y];
  if (Math.max(...xs) <= 0) return 0;
  if (Math.min(...ys) > 0 || Math.max(...ys) <= 0) return 0;

  const a = ys[1] - ys[0];
  const b = ys[2] - ys[1];
  const d = ys[3] - ys[2];
  const ts = [0, ...quadraticRoots(a - 2 * b + d, 2 * (b - a), a).filter((t) => t > 0 && t < 1), 1];
  const vals = ts.map((t, i) => (i === 0 ? ys[0] : i === ts.length - 1 ? ys[3] : bernstein(ys, t)));

  let w = 0;
  for (let i = 0; i + 1 < ts.length; i++) {
    const y0 = vals[i];
    const y1 = vals[i + 1];
    let sign = 0;
    if (y0 <= 0 && y1 > 0) sign = 1;
    else if (y0 > 0 && y1 <= 0) sign = -1;
    else continue;
    // bisection: the piece is monotone, so this always converges
    let lo = ts[i];
    let hi = ts[i + 1];
    for (let k = 0; k < 64 && hi - lo > 1e-15; k++) {
      const mid = (lo + hi) / 2;
      if (bernstein(ys, mid) <= 0 === y0 <= 0) lo = mid;
      else hi = mid;
    }
    const t = lo === ts[i] ? lo : hi === ts[i + 1] ? hi : (lo + hi) / 2;
    if (bernstein(xs, t) > 0) w += sign;
  }
  return w;
}

export function windingNumber(path: Path, p: Point): number {
  let w = 0;
  for (const contour of path) for (const c of contour) w += rayCrossings(c, p);
  return w;
}

export function isInside(winding: number, rule: FillRule): boolean {
  return rule === 'nonzero' ? winding !== 0 : Math.abs(winding) % 2 === 1;
}

export function contains(path: Path, p: Point, rule: FillRule = 'nonzero'): boolean {
  return isInside(windingNumber(path, p), rule);
}
