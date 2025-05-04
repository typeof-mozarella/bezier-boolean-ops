import {
  type Cubic,
  derivative,
  evaluate,
  hullBounds,
  isLineLike,
  lineCubic,
  reverse,
  subCurve
} from './cubic.js';
import {
  type Point,
  boxSize,
  boxesOverlap,
  cross,
  distance,
  dot,
  length,
  normalize,
  perp,
  sub
} from './geom.js';
import { intersectCubics } from './intersect.js';
import type { FillRule, Path } from './path.js';
import { type Tolerances, resolveTolerances } from './tolerance.js';
import { isInside, rayCrossings } from './winding.js';

export type BooleanOp = 'union' | 'intersection' | 'difference' | 'xor';

export interface BooleanOptions {
  fillRule?: FillRule;
  tolerance?: Partial<Tolerances>;
}

interface Seg {
  curve: Cubic;
  operand: 0 | 1;
  cuts: Array<{ t: number; p: Point }>;
}

interface Edge {
  curve: Cubic;
  from: number;
  to: number;
  operand: 0 | 1;
}

function collect(path: Path, operand: 0 | 1, tol: Tolerances, out: Seg[]) {
  for (const contour of path) {
    if (contour.length === 0) continue;
    const curves = [...contour];
    const start = curves[0][0];
    const end = curves[curves.length - 1][3];
    if (distance(start, end) > tol.point) curves.push(lineCubic(end, start));
    for (const curve of curves) {
      if (isLineLike(curve, tol.point) && distance(curve[0], curve[3]) <= tol.point) continue;
      out.push({ curve, operand, cuts: [] });
    }
  }
}

function vertexId(vertices: Point[], p: Point, eps: number): number {
  for (let i = 0; i < vertices.length; i++) if (distance(vertices[i], p) <= eps) return i;
  vertices.push(p);
  return vertices.length - 1;
}

const TWO_PI = 2 * Math.PI;

/** Direction of travel leaving the start point (first handle that is not on it). */
function startDir(c: Cubic): Point {
  const eps = boxSize(hullBounds(c)) * 1e-9;
  for (const q of [c[1], c[2], c[3]]) {
    const d = sub(q, c[0]);
    if (length(d) > eps) return d;
  }
  return sub(c[3], c[0]);
}

/** Clockwise angle from u to v in (0, 2pi]. */
function cwAngle(u: Point, v: Point): number {
  const a = -Math.atan2(cross(u, v), dot(u, v));
  return a <= 0 ? a + TWO_PI : a;
}

/**
 * At a vertex with several ways out, take the one reached first when turning clockwise
 * from the edge we came in on. With the filled side on the left this walks the boundary
 * of a single face, so regions that only touch at a point come out as separate contours.
 */
function choose(incoming: Cubic, options: Edge[]): Edge {
  const back = startDir(reverse(incoming));
  let best = options[0];
  let bestKey: [number, number] = [Infinity, Infinity];
  for (const o of options) {
    const chord = sub(evaluate(o.curve, 0.1), o.curve[0]);
    let k1 = cwAngle(back, startDir(o.curve));
    const k2 = cwAngle(back, chord);
    // leaving along the incoming tangent: which side it bends to decides
    if (k1 < 1e-9 || k1 > TWO_PI - 1e-9) k1 = k2;
    if (k1 < bestKey[0] - 1e-9 || (Math.abs(k1 - bestKey[0]) <= 1e-9 && k2 < bestKey[1])) {
      best = o;
      bestKey = [k1, k2];
    }
  }
  return best;
}

const OPS: Record<BooleanOp, (a: boolean, b: boolean) => boolean> = {
  union: (a, b) => a || b,
  intersection: (a, b) => a && b,
  difference: (a, b) => a && !b,
  xor: (a, b) => a !== b
};

export function booleanOp(op: BooleanOp, a: Path, b: Path, options: BooleanOptions = {}): Path {
  const tol = resolveTolerances(options.tolerance);
  const rule = options.fillRule ?? 'nonzero';

  // 1. segments of both paths
  const segs: Seg[] = [];
  collect(a, 0, tol, segs);
  collect(b, 1, tol, segs);

  // 2. intersections between all pairs
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      if (!boxesOverlap(hullBounds(segs[i].curve), hullBounds(segs[j].curve), tol.point)) continue;
      for (const h of intersectCubics(segs[i].curve, segs[j].curve, tol)) {
        segs[i].cuts.push({ t: h.t1, p: h.point });
        segs[j].cuts.push({ t: h.t2, p: h.point });
      }
    }
  }

  // 3. cut into edges between shared vertices
  const vertices: Point[] = [];
  const edges: Edge[] = [];
  for (const seg of segs) {
    const stops = [
      { t: 0, v: vertexId(vertices, seg.curve[0], tol.point) },
      ...seg.cuts
        .filter((c) => c.t > 0 && c.t < 1)
        .map((c) => ({ t: c.t, v: vertexId(vertices, c.p, tol.point) })),
      { t: 1, v: vertexId(vertices, seg.curve[3], tol.point) }
    ];
    stops.sort((x, y) => x.t - y.t);
    for (let k = 1; k < stops.length; k++) {
      if (stops[k].v === stops[k - 1].v) continue;
      edges.push({
        curve: subCurve(seg.curve, stops[k - 1].t, stops[k].t),
        from: stops[k - 1].v,
        to: stops[k].v,
        operand: seg.operand
      });
    }
  }

  // 4. keep edges where the result changes from one side to the other.
  // Winding left of an edge: cast a ray from its midpoint along the left normal and count
  // every other edge. Right of it: the same minus the edge itself. No probe distance.
  const pick = OPS[op];
  const kept: Edge[] = [];
  for (const e of edges) {
    const m = evaluate(e.curve, 0.5);
    const n = normalize(perp(derivative(e.curve, 0.5)));
    const left = [0, 0];
    for (const f of edges) if (f !== e) left[f.operand] += rayCrossings(f.curve, m, n);
    const right = [left[0], left[1]];
    right[e.operand] -= 1;
    const inL = pick(isInside(left[0], rule), isInside(left[1], rule));
    const inR = pick(isInside(right[0], rule), isInside(right[1], rule));
    if (inL && !inR) kept.push(e);
    else if (inR && !inL) kept.push({ curve: reverse(e.curve), from: e.to, to: e.from, operand: e.operand });
  }

  // 5. chain kept edges into contours
  const out = new Map<number, number[]>();
  kept.forEach((e, i) => out.set(e.from, [...(out.get(e.from) ?? []), i]));
  const used = new Array<boolean>(kept.length).fill(false);
  const result: Path = [];
  for (let start = 0; start < kept.length; start++) {
    if (used[start]) continue;
    const contour: Cubic[] = [];
    let cur = start;
    for (;;) {
      used[cur] = true;
      contour.push(kept[cur].curve);
      const options = (out.get(kept[cur].to) ?? [])
        .filter((i) => !used[i] || i === start)
        .map((i) => kept[i]);
      if (options.length === 0) break;
      const next = options.length === 1 ? options[0] : choose(kept[cur].curve, options);
      const idx = kept.indexOf(next);
      if (idx === start) break;
      cur = idx;
    }
    result.push(contour);
  }
  return result;
}

export const union = (a: Path, b: Path, o?: BooleanOptions) => booleanOp('union', a, b, o);
export const intersection = (a: Path, b: Path, o?: BooleanOptions) => booleanOp('intersection', a, b, o);
export const difference = (a: Path, b: Path, o?: BooleanOptions) => booleanOp('difference', a, b, o);
export const xor = (a: Path, b: Path, o?: BooleanOptions) => booleanOp('xor', a, b, o);
