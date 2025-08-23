import {
  type Cubic,
  derivative,
  evaluate,
  extrema,
  hullBounds,
  project,
  secondDerivative,
  split,
  subCurve,
} from "./cubic.js";
import { type Point, boxSize, boxesOverlap, cross, distance, dot, lerp, sub } from "./geom.js";
import type { Tolerances } from "./tolerance.js";

export interface Hit {
  /** Parameter on the first curve. */
  t1: number;
  /** Parameter on the second curve. */
  t2: number;
  point: Point;
}

interface Piece {
  c: Cubic;
  t0: number;
  t1: number;
}

// A piece counts as flat once its control points are within this fraction of its size
// from the chord. Only used to seed Newton, so it does not need to be tight.
const REL_FLATNESS = 1e-3;
const MAX_DEPTH = 64;
// Near-coincident curves (not caught by the overlap test) make the number of overlapping
// piece pairs grow with depth; cap the work instead of hanging.
const MAX_STEPS = 20000;

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/**
 * Distance of the inner control points from where a uniformly parameterised chord would
 * put them. Small means the piece is straight *and* t runs evenly along it, so chord
 * parameters can be used for the curve. Plain flatness is not enough: a line written as
 * "C p0 p0 p0 p3" is perfectly straight but t^3-paced.
 */
function chordDeviation(c: Cubic): number {
  return Math.max(distance(c[1], lerp(c[0], c[3], 1 / 3)), distance(c[2], lerp(c[0], c[3], 2 / 3)));
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Closest approach between segments p0-p1 and q0-q1. */
export function segmentApproach(
  p0: Point,
  p1: Point,
  q0: Point,
  q1: Point,
): { s: number; u: number; dist: number } {
  const d1 = sub(p1, p0);
  const d2 = sub(q1, q0);
  const w = sub(q0, p0);
  const den = cross(d1, d2);
  const l1 = dot(d1, d1);
  const l2 = dot(d2, d2);
  if (den * den > 1e-24 * l1 * l2) {
    const s = cross(w, d2) / den;
    const u = cross(w, d1) / den;
    if (s >= 0 && s <= 1 && u >= 0 && u <= 1) return { s, u, dist: 0 };
  }
  let best = { s: 0, u: 0, dist: Infinity };
  const tryPair = (s: number, u: number) => {
    const d = distance(lerp(p0, p1, s), lerp(q0, q1, u));
    if (d < best.dist) best = { s, u, dist: d };
  };
  const onQ = (p: Point) => (l2 === 0 ? 0 : clamp01(dot(sub(p, q0), d2) / l2));
  const onP = (q: Point) => (l1 === 0 ? 0 : clamp01(dot(sub(q, p0), d1) / l1));
  tryPair(0, onQ(p0));
  tryPair(1, onQ(p1));
  tryPair(onP(q0), 0);
  tryPair(onP(q1), 1);
  return best;
}

/**
 * Newton iteration on D(s, u) = |A(s) - B(u)|^2 / 2. At a transversal crossing this is
 * plain Newton on A(s) = B(u); at a tangency the Jacobian of A - B is singular but the
 * Hessian of D usually is not, so touching curves still converge quickly.
 */
export function refine(
  a: Cubic,
  b: Cubic,
  s: number,
  u: number,
): { s: number; u: number; dist: number } {
  let best = { s, u, dist: distance(evaluate(a, s), evaluate(b, u)) };
  for (let iter = 0; iter < 32 && best.dist > 0; iter++) {
    const f = sub(evaluate(a, s), evaluate(b, u));
    const da = derivative(a, s);
    const db = derivative(b, u);
    const gs = dot(f, da);
    const gu = -dot(f, db);
    let hss = dot(da, da) + dot(f, secondDerivative(a, s));
    let huu = dot(db, db) - dot(f, secondDerivative(b, u));
    let hsu = -dot(da, db);
    let det = hss * huu - hsu * hsu;
    if (!(det > 0 && hss > 0)) {
      // Not convex here: drop the curvature terms (Gauss-Newton).
      hss = dot(da, da);
      huu = dot(db, db);
      hsu = -dot(da, db);
      det = hss * huu - hsu * hsu;
      if (!(det > 1e-30 * (hss * huu + 1e-300))) break;
    }
    const ds = -(huu * gs - hsu * gu) / det;
    const du = -(hss * gu - hsu * gs) / det;
    const ns = clamp01(s + ds);
    const nu = clamp01(u + du);
    if (ns === s && nu === u) break;
    s = ns;
    u = nu;
    const d = distance(evaluate(a, s), evaluate(b, u));
    if (d < best.dist) best = { s, u, dist: d };
    else if (d > best.dist * 4) break;
  }
  return best;
}

/** Candidate parameter pairs from recursive subdivision with bounding box pruning. */
function subdivide(a: Cubic, b: Cubic, tol: Tolerances): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const stack: Array<[Piece, Piece, number]> = [
    [{ c: a, t0: 0, t1: 1 }, { c: b, t0: 0, t1: 1 }, 0],
  ];
  let steps = 0;
  while (stack.length > 0) {
    if (++steps > MAX_STEPS) break;
    const [pa, pb, depth] = stack.pop()!;
    const ba = hullBounds(pa.c);
    const bb = hullBounds(pb.c);
    if (!boxesOverlap(ba, bb, tol.intersection)) continue;
    const sa = boxSize(ba);
    const sb = boxSize(bb);
    const fa = chordDeviation(pa.c);
    const fb = chordDeviation(pb.c);
    const flatA = fa <= REL_FLATNESS * sa || sa <= tol.intersection;
    const flatB = fb <= REL_FLATNESS * sb || sb <= tol.intersection;
    if ((flatA && flatB) || depth >= MAX_DEPTH) {
      const ap = segmentApproach(pa.c[0], pa.c[3], pb.c[0], pb.c[3]);
      if (ap.dist <= fa + fb + tol.intersection) {
        out.push([mix(pa.t0, pa.t1, ap.s), mix(pb.t0, pb.t1, ap.u)]);
      }
      continue;
    }
    if (!flatA && (flatB || sa >= sb)) {
      const [l, r] = split(pa.c, 0.5);
      const tm = (pa.t0 + pa.t1) / 2;
      stack.push([{ c: l, t0: pa.t0, t1: tm }, pb, depth + 1]);
      stack.push([{ c: r, t0: tm, t1: pa.t1 }, pb, depth + 1]);
    } else {
      const [l, r] = split(pb.c, 0.5);
      const tm = (pb.t0 + pb.t1) / 2;
      stack.push([pa, { c: l, t0: pb.t0, t1: tm }, depth + 1]);
      stack.push([pa, { c: r, t0: tm, t1: pb.t1 }, depth + 1]);
    }
  }
  return out;
}

/** Moves t onto an endpoint when the curve point is within eps of it. */
function snapParam(c: Cubic, t: number, eps: number): number {
  if (t !== 0 && distance(evaluate(c, t), c[0]) <= eps) return 0;
  if (t !== 1 && distance(evaluate(c, t), c[3]) <= eps) return 1;
  return t;
}

/**
 * Endpoints that touch the other curve, found directly. Near a tangency Newton converges
 * slowly and can settle a hair outside the vertex snap distance; having the exact
 * endpoint hit in the list lets the cluster merge below pick it instead.
 */
function endpointHits(a: Cubic, b: Cubic, tol: Tolerances): Array<Hit & { dist: number }> {
  const out: Array<Hit & { dist: number }> = [];
  const ends = [0, 1] as const;
  for (const s of ends) {
    const pa = s === 0 ? a[0] : a[3];
    for (const u of ends) {
      const pb = u === 0 ? b[0] : b[3];
      const d = distance(pa, pb);
      if (d <= tol.point) out.push({ t1: s, t2: u, point: pa, dist: d });
    }
  }
  const ba = hullBounds(a);
  const bb = hullBounds(b);
  for (const s of ends) {
    const p = s === 0 ? a[0] : a[3];
    if (!boxesOverlap({ minX: p.x, minY: p.y, maxX: p.x, maxY: p.y }, bb, tol.intersection))
      continue;
    const pr = project(b, p);
    if (pr.dist > tol.intersection) continue;
    const u = snapParam(b, pr.t, tol.point);
    if (u === 0 || u === 1) continue;
    out.push({ t1: s, t2: u, point: p, dist: pr.dist });
  }
  for (const u of ends) {
    const p = u === 0 ? b[0] : b[3];
    if (!boxesOverlap({ minX: p.x, minY: p.y, maxX: p.x, maxY: p.y }, ba, tol.intersection))
      continue;
    const pr = project(a, p);
    if (pr.dist > tol.intersection) continue;
    const s = snapParam(a, pr.t, tol.point);
    if (s === 0 || s === 1) continue;
    out.push({ t1: s, t2: u, point: p, dist: pr.dist });
  }
  return out;
}

/**
 * All intersections of two cubics, sorted by the parameter on `a`. Coincident stretches
 * are not reported here (see findOverlap); a tangential touch is reported once.
 */
export function intersectCubics(a: Cubic, b: Cubic, tol: Tolerances): Hit[] {
  const hits: Array<Hit & { dist: number }> = [];
  for (const [s0, u0] of subdivide(a, b, tol)) {
    const r = refine(a, b, s0, u0);
    if (r.dist > tol.intersection) continue;
    const t1 = snapParam(a, r.s, tol.point);
    const t2 = snapParam(b, r.u, tol.point);
    let point: Point;
    if (t1 === 0 || t1 === 1) point = t1 === 0 ? a[0] : a[3];
    else if (t2 === 0 || t2 === 1) point = t2 === 0 ? b[0] : b[3];
    else point = lerp(evaluate(a, t1), evaluate(b, t2), 0.5);
    hits.push({ t1, t2, point, dist: r.dist });
  }
  hits.push(...endpointHits(a, b, tol));
  hits.sort((h, k) => h.t1 - k.t1);

  // Merge duplicates, and clusters where the curves stay together between two hits
  // (a tangency that Newton resolved to slightly different spots).
  const out: Array<Hit & { dist: number }> = [];
  for (const h of hits) {
    const prev = out[out.length - 1];
    if (prev) {
      const same = distance(prev.point, h.point) <= tol.point;
      const between =
        distance(evaluate(a, (prev.t1 + h.t1) / 2), evaluate(b, (prev.t2 + h.t2) / 2)) <=
        tol.overlap;
      if (same || between) {
        // endpoints are exact vertices already; otherwise keep the closer one
        const rank = (x: Hit & { dist: number }) =>
          (x.t1 === 0 || x.t1 === 1 ? 2 : 0) + (x.t2 === 0 || x.t2 === 1 ? 2 : 0);
        if (rank(h) > rank(prev) || (rank(h) === rank(prev) && h.dist < prev.dist)) {
          out[out.length - 1] = h;
        }
        continue;
      }
    }
    out.push(h);
  }
  return out.map(({ t1, t2, point }) => ({ t1, t2, point }));
}

/**
 * The self-intersection of a cubic, as two parameters s < t with B(s) = B(t), or null.
 * A cubic has at most one. Pieces between x/y extrema are monotone and cannot cross
 * themselves, so it is enough to intersect those pieces with each other.
 */
export function selfIntersection(c: Cubic, tol: Tolerances): [number, number] | null {
  const ts = [0, ...extrema(c), 1];
  if (ts.length < 4) return null;
  const pieces = ts.slice(0, -1).map((t, i) => subCurve(c, t, ts[i + 1]));
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      for (const h of intersectCubics(pieces[i], pieces[j], tol)) {
        if (j === i + 1 && h.t1 === 1 && h.t2 === 0) continue;
        const s = mix(ts[i], ts[i + 1], h.t1);
        const t = mix(ts[j], ts[j + 1], h.t2);
        if (distance(evaluate(c, s), evaluate(c, (s + t) / 2)) <= tol.point) continue;
        return [s, t];
      }
    }
  }
  return null;
}
