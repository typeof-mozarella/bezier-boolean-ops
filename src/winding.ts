import { type Cubic, quadraticRoots } from "./cubic.js";
import type { Point } from "./geom.js";
import type { FillRule, Path } from "./path.js";

function bernstein(v: readonly number[], t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * v[0] + 3 * mt * mt * t * v[1] + 3 * mt * t * t * v[2] + t * t * t * v[3];
}

/**
 * Signed number of crossings between the curve and the open ray p + s * dir, s > minS.
 * Crossings in the counter-clockwise sense around p count +1. `dir` must be a unit vector
 * when minS is not zero.
 *
 * The curve is cut into pieces that are monotone across the ray, and each piece is
 * counted with a half-open rule (it crosses when one end is <= 0 and the other > 0).
 * Adjacent curves compute the shared endpoint from identical coordinates, so a ray
 * through a vertex is counted exactly once and a ray that only grazes a vertex is not
 * counted at all.
 */
export function rayCrossings(c: Cubic, p: Point, dir: Point, minS = 0): number {
  const xs = [0, 0, 0, 0];
  const ys = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const dx = c[i].x - p.x;
    const dy = c[i].y - p.y;
    xs[i] = dx * dir.x + dy * dir.y;
    ys[i] = dir.x * dy - dir.y * dx;
  }
  if (Math.max(xs[0], xs[1], xs[2], xs[3]) <= minS) return 0;
  if (Math.min(ys[0], ys[1], ys[2], ys[3]) > 0) return 0;
  if (Math.max(ys[0], ys[1], ys[2], ys[3]) <= 0) return 0;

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
    let lo = ts[i];
    let hi = ts[i + 1];
    for (let k = 0; k < 64 && hi - lo > 1e-15; k++) {
      const mid = (lo + hi) / 2;
      if (bernstein(ys, mid) <= 0 === y0 <= 0) lo = mid;
      else hi = mid;
    }
    const t = lo === ts[i] ? lo : hi === ts[i + 1] ? hi : (lo + hi) / 2;
    if (bernstein(xs, t) > minS) w += sign;
  }
  return w;
}

const RIGHT: Point = { x: 1, y: 0 };

export function windingNumber(path: Path, p: Point): number {
  let w = 0;
  for (const contour of path) for (const c of contour) w += rayCrossings(c, p, RIGHT);
  return w;
}

export function isInside(winding: number, rule: FillRule): boolean {
  return rule === "nonzero" ? winding !== 0 : Math.abs(winding) % 2 === 1;
}

export function contains(path: Path, p: Point, rule: FillRule = "nonzero"): boolean {
  return isInside(windingNumber(path, p), rule);
}
