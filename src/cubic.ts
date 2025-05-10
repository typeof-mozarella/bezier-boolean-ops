import { type Box, type Point, distance, dot, emptyBox, extendBox, lerp, sub } from "./geom.js";

/** A cubic Bezier segment given by its four control points. */
export type Cubic = readonly [Point, Point, Point, Point];

export function cubic(p0: Point, p1: Point, p2: Point, p3: Point): Cubic {
  return [p0, p1, p2, p3];
}

/** A straight segment as a degenerate cubic (control points at 1/3 and 2/3). */
export function lineCubic(a: Point, b: Point): Cubic {
  return [a, lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b];
}

/** Exact degree elevation of a quadratic. */
export function quadCubic(p0: Point, q: Point, p2: Point): Cubic {
  return [p0, lerp(p0, q, 2 / 3), lerp(p2, q, 2 / 3), p2];
}

export function evaluate(c: Cubic, t: number): Point {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const d = 3 * mt * t * t;
  const e = t * t * t;
  return {
    x: a * c[0].x + b * c[1].x + d * c[2].x + e * c[3].x,
    y: a * c[0].y + b * c[1].y + d * c[2].y + e * c[3].y,
  };
}

export function derivative(c: Cubic, t: number): Point {
  const mt = 1 - t;
  const a = 3 * mt * mt;
  const b = 6 * mt * t;
  const d = 3 * t * t;
  return {
    x: a * (c[1].x - c[0].x) + b * (c[2].x - c[1].x) + d * (c[3].x - c[2].x),
    y: a * (c[1].y - c[0].y) + b * (c[2].y - c[1].y) + d * (c[3].y - c[2].y),
  };
}

export function secondDerivative(c: Cubic, t: number): Point {
  const mt = 1 - t;
  return {
    x: 6 * (mt * (c[2].x - 2 * c[1].x + c[0].x) + t * (c[3].x - 2 * c[2].x + c[1].x)),
    y: 6 * (mt * (c[2].y - 2 * c[1].y + c[0].y) + t * (c[3].y - 2 * c[2].y + c[1].y)),
  };
}

/** de Casteljau split at t. */
export function split(c: Cubic, t: number): [Cubic, Cubic] {
  const p01 = lerp(c[0], c[1], t);
  const p12 = lerp(c[1], c[2], t);
  const p23 = lerp(c[2], c[3], t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  const mid = lerp(p012, p123, t);
  return [
    [c[0], p01, p012, mid],
    [mid, p123, p23, c[3]],
  ];
}

export function reverse(c: Cubic): Cubic {
  return [c[3], c[2], c[1], c[0]];
}

/** The part of c between t0 and t1 (reversed when t0 > t1). */
export function subCurve(c: Cubic, t0: number, t1: number): Cubic {
  if (t0 > t1) return reverse(subCurve(c, t1, t0));
  if (t0 <= 0 && t1 >= 1) return c;
  let part = c;
  if (t1 < 1) part = split(part, t1)[0];
  if (t0 > 0) part = t1 === 0 ? [part[0], part[0], part[0], part[0]] : split(part, t0 / t1)[1];
  return part;
}

/**
 * Real roots of a*t^2 + b*t + c in [lo, hi]. Uses the cancellation-free form of the
 * quadratic formula; falls back to the linear case when a is negligible.
 */
export function quadraticRoots(a: number, b: number, c: number, lo = 0, hi = 1): number[] {
  const out: number[] = [];
  const push = (t: number) => {
    if (t >= lo && t <= hi) out.push(t);
  };
  const s = Math.abs(a) + Math.abs(b) + Math.abs(c);
  if (s === 0) return out;
  if (Math.abs(a) <= 1e-12 * s) {
    if (b !== 0) push(-c / b);
    return out;
  }
  const disc = b * b - 4 * a * c;
  if (disc < 0) return out;
  if (disc === 0) {
    push(-b / (2 * a));
    return out;
  }
  const q = -0.5 * (b + Math.sign(b || 1) * Math.sqrt(disc));
  push(q / a);
  if (q !== 0) push(c / q);
  out.sort((x, y) => x - y);
  return out;
}

/** Parameters in (0, 1) where one coordinate's derivative vanishes. */
function axisExtrema(v0: number, v1: number, v2: number, v3: number): number[] {
  const a = v1 - v0;
  const b = v2 - v1;
  const c = v3 - v2;
  return quadraticRoots(a - 2 * b + c, 2 * (b - a), a).filter((t) => t > 0 && t < 1);
}

/** Parameters in (0, 1) where x'(t) = 0 or y'(t) = 0, sorted. */
export function extrema(c: Cubic): number[] {
  const ts = [
    ...axisExtrema(c[0].x, c[1].x, c[2].x, c[3].x),
    ...axisExtrema(c[0].y, c[1].y, c[2].y, c[3].y),
  ];
  ts.sort((a, b) => a - b);
  return ts.filter((t, i) => i === 0 || t - ts[i - 1] > 1e-12);
}

/** Tight bounding box. */
export function bounds(c: Cubic): Box {
  let b = extendBox(extendBox(emptyBox(), c[0]), c[3]);
  for (const t of extrema(c)) b = extendBox(b, evaluate(c, t));
  return b;
}

/** Bounding box of the control polygon; contains the curve. */
export function hullBounds(c: Cubic): Box {
  return {
    minX: Math.min(c[0].x, c[1].x, c[2].x, c[3].x),
    minY: Math.min(c[0].y, c[1].y, c[2].y, c[3].y),
    maxX: Math.max(c[0].x, c[1].x, c[2].x, c[3].x),
    maxY: Math.max(c[0].y, c[1].y, c[2].y, c[3].y),
  };
}

function pointSegmentDistance(p: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 === 0) return distance(p, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return distance(p, lerp(a, b, t));
}

/** Max distance of the inner control points from the chord p0-p3. */
export function flatness(c: Cubic): number {
  return Math.max(pointSegmentDistance(c[1], c[0], c[3]), pointSegmentDistance(c[2], c[0], c[3]));
}

/** True when the curve is (within eps) a straight segment from p0 to p3. */
export function isLineLike(c: Cubic, eps: number): boolean {
  return flatness(c) <= eps;
}

/** True when all control points collapse into one point. */
export function isPointLike(c: Cubic, eps: number): boolean {
  return distance(c[0], c[1]) <= eps && distance(c[0], c[2]) <= eps && distance(c[0], c[3]) <= eps;
}

// Integrals of B_i^3(t) * b_k^2(t) over [0, 1], times 3/2 (see segmentArea).
const AREA_WEIGHTS = (() => {
  const binom = (n: number, k: number) => {
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
  };
  const w: number[][] = [];
  for (let i = 0; i < 4; i++) {
    w.push([]);
    for (let k = 0; k < 3; k++) {
      w[i].push(((binom(3, i) * binom(2, k)) / (6 * binom(5, i + k))) * 3 * 0.5);
    }
  }
  return w;
})();

/**
 * Contribution of the segment to the signed area 1/2 * integral(x dy - y dx), computed
 * relative to origin o. Summed over a closed contour the origin cancels out; passing a
 * nearby origin keeps the products small.
 */
export function segmentArea(c: Cubic, o: Point = { x: 0, y: 0 }): number {
  const xs = [c[0].x - o.x, c[1].x - o.x, c[2].x - o.x, c[3].x - o.x];
  const ys = [c[0].y - o.y, c[1].y - o.y, c[2].y - o.y, c[3].y - o.y];
  let s = 0;
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 3; k++) {
      const w = AREA_WEIGHTS[i][k];
      s += w * (xs[i] * (ys[k + 1] - ys[k]) - ys[i] * (xs[k + 1] - xs[k]));
    }
  }
  return s;
}

/** Polyline through n + 1 evenly spaced parameters (includes both endpoints). */
export function flatten(c: Cubic, n = 16): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= n; i++) pts.push(evaluate(c, i / n));
  return pts;
}

/**
 * Closest point on the curve: coarse sampling followed by Newton iterations on
 * (B(t) - p) . B'(t) = 0.
 */
export function project(c: Cubic, p: Point, samples = 24): { t: number; dist: number } {
  let bestT = 0;
  let best = Infinity;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const d = distance(evaluate(c, t), p);
    if (d < best) {
      best = d;
      bestT = t;
    }
  }
  let t = bestT;
  for (let iter = 0; iter < 12; iter++) {
    const q = sub(evaluate(c, t), p);
    const d1 = derivative(c, t);
    const d2 = secondDerivative(c, t);
    const f = dot(q, d1);
    const df = dot(d1, d1) + dot(q, d2);
    if (df <= 0) break;
    const next = Math.max(0, Math.min(1, t - f / df));
    if (Math.abs(next - t) < 1e-15) {
      t = next;
      break;
    }
    t = next;
  }
  const d = distance(evaluate(c, t), p);
  return d < best ? { t, dist: d } : { t: bestT, dist: best };
}
