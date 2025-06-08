import {
  type Cubic,
  derivative,
  evaluate,
  extrema,
  hullBounds,
  isPointLike,
  lineCubic,
  project,
  subCurve,
} from "../cubic.js";
import { type Point, add, boxesOverlap, distance, dot, sub } from "../geom.js";
import { intersectCubics } from "../intersect.js";
import { findOverlap } from "../overlap.js";
import type { Path } from "../path.js";
import type { Tolerances } from "../tolerance.js";

export type Operand = 0 | 1;

export interface Vertex {
  id: number;
  p: Point;
}

export interface Edge {
  id: number;
  curve: Cubic;
  from: number;
  to: number;
  operand: Operand;
  /** Coincident edges share a group; the group's first edge represents it. */
  group: number;
  /** +1 when running the same way as the group representative, -1 otherwise. */
  dir: 1 | -1;
}

export interface Intersection {
  point: Point;
  kind: "crossing" | "overlap" | "self";
}

export interface Graph {
  vertices: Vertex[];
  edges: Edge[];
  /** group id -> member edge ids; the first member is the representative. */
  groups: number[][];
  intersections: Intersection[];
}

/** Merges points closer than eps into one vertex. */
class VertexPool {
  readonly vertices: Vertex[] = [];

  constructor(private readonly eps: number) {}

  get(p: Point): Vertex {
    for (const v of this.vertices) if (distance(v.p, p) <= this.eps) return v;
    const v = { id: this.vertices.length, p };
    this.vertices.push(v);
    return v;
  }
}

interface Seg {
  curve: Cubic;
  operand: Operand;
  /** Which input segment this piece was cut from ("operand:contour:segment"). */
  origin: string;
  /** Split points along this curve, in its own parameter. */
  cuts: Array<{ t: number; p: Point }>;
}

/**
 * Splits every input curve at its x and y extrema. A piece that is monotone in both axes
 * cannot loop back on itself, so (1) a self-intersecting curve becomes pieces that cross
 * each other, found like any other intersection, and (2) a coincident stretch between two
 * pieces always ends at an endpoint of one of them, which is what findOverlap relies on.
 * Without this, a curve that doubles back over itself (a needle) overlaps other curves
 * along a stretch whose end is the turning point, and the overlap goes unnoticed.
 */
function collect(path: Path, operand: Operand, tol: Tolerances, out: Seg[]) {
  path.forEach((contour, ci) => {
    if (contour.length === 0) return;
    const curves = [...contour];
    const start = curves[0][0];
    const end = curves[curves.length - 1][3];
    if (distance(start, end) > tol.point) curves.push(lineCubic(end, start));
    curves.forEach((curve, si) => {
      if (isPointLike(curve, tol.point)) return;
      const origin = `${operand}:${ci}:${si}`;
      const ts = [0, ...extrema(curve), 1];
      for (let k = 0; k + 1 < ts.length; k++) {
        const piece = subCurve(curve, ts[k], ts[k + 1]);
        if (isPointLike(piece, tol.point)) continue;
        out.push({ curve: piece, operand, origin, cuts: [] });
      }
    });
  });
}

/** Moves the endpoints onto the vertices, dragging the adjacent handles along. */
function pin(c: Cubic, p0: Point, p3: Point): Cubic {
  const d0 = sub(p0, c[0]);
  const d3 = sub(p3, c[3]);
  return [p0, add(c[1], d0), add(c[2], d3), p3];
}

/** Cuts both paths at all their intersections into edges between shared vertices. */
export function buildGraph(a: Path, b: Path, tol: Tolerances): Graph {
  const segs: Seg[] = [];
  const intersections: Intersection[] = [];
  collect(a, 0, tol, segs);
  collect(b, 1, tol, segs);

  const boxes = segs.map((s) => hullBounds(s.curve));
  const overlaps: Array<[Seg, Seg]> = [];
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      if (!boxesOverlap(boxes[i], boxes[j], tol.overlap)) continue;
      const si = segs[i];
      const sj = segs[j];
      const ov = findOverlap(si.curve, sj.curve, tol);
      if (ov) {
        si.cuts.push({ t: ov.a0, p: ov.p0 }, { t: ov.a1, p: ov.p1 });
        sj.cuts.push({ t: ov.b0, p: ov.p0 }, { t: ov.b1, p: ov.p1 });
        intersections.push({ point: ov.p0, kind: "overlap" }, { point: ov.p1, kind: "overlap" });
        overlaps.push([si, sj]);
        continue;
      }
      for (const h of intersectCubics(si.curve, sj.curve, tol)) {
        si.cuts.push({ t: h.t1, p: h.point });
        sj.cuts.push({ t: h.t2, p: h.point });
        const atEnds = (h.t1 === 0 || h.t1 === 1) && (h.t2 === 0 || h.t2 === 1);
        if (atEnds) continue;
        intersections.push({ point: h.point, kind: si.origin === sj.origin ? "self" : "crossing" });
      }
    }
  }

  shareCuts(overlaps, tol);

  const pool = new VertexPool(tol.point);
  const edges: Edge[] = [];
  for (const seg of segs) {
    const stops = [
      { t: 0, v: pool.get(seg.curve[0]) },
      ...seg.cuts.filter((c) => c.t > 0 && c.t < 1).map((c) => ({ t: c.t, v: pool.get(c.p) })),
      { t: 1, v: pool.get(seg.curve[3]) },
    ];
    stops.sort((x, y) => x.t - y.t);
    let prev = stops[0];
    for (let k = 1; k < stops.length; k++) {
      const next = stops[k];
      if (next.t === prev.t) continue;
      const piece = subCurve(seg.curve, prev.t, next.t);
      if (next.v === prev.v && isPointLike(piece, 2 * tol.point)) continue;
      edges.push({
        id: edges.length,
        curve: pin(piece, prev.v.p, next.v.p),
        from: prev.v.id,
        to: next.v.id,
        operand: seg.operand,
        group: -1,
        dir: 1,
      });
      prev = next;
    }
  }
  const groups = groupCoincident(edges, tol);
  return { vertices: pool.vertices, edges, groups, intersections };
}

/**
 * Coincident curves must be cut at the same points, or their pieces will not line up as
 * shared edges. A third curve crossing a coincident pair is usually found on both, but
 * near-tangent or nearly coincident geometry can make one of the two searches miss it.
 * Copy every cut that falls inside an overlap to the other curve, until nothing changes.
 */
function shareCuts(overlaps: Array<[Seg, Seg]>, tol: Tolerances) {
  const has = (s: Seg, p: Point) => s.cuts.some((c) => distance(c.p, p) <= tol.point);
  for (let changed = true, rounds = 0; changed && rounds < 8; rounds++) {
    changed = false;
    for (const [x, y] of overlaps) {
      for (const [from, to] of [
        [x, y],
        [y, x],
      ]) {
        for (const cut of [...from.cuts]) {
          if (has(to, cut.p)) continue;
          const pr = project(to.curve, cut.p);
          if (pr.dist > tol.overlap) continue;
          to.cuts.push({ t: pr.t, p: cut.p });
          changed = true;
        }
      }
    }
  }
}

/**
 * Groups edges that trace the same curve between the same two vertices. After splitting
 * at overlap ends, coincident stretches always start and end on shared vertices.
 */
function groupCoincident(edges: Edge[], tol: Tolerances): number[][] {
  const groups: number[][] = [];
  const byEnds = new Map<string, number[]>();
  for (const e of edges) {
    const key = e.from < e.to ? `${e.from}:${e.to}` : `${e.to}:${e.from}`;
    const candidates = byEnds.get(key) ?? [];
    let joined = false;
    for (const g of candidates) {
      const rep = edges[groups[g][0]];
      const mid = evaluate(e.curve, 0.5);
      if (project(rep.curve, mid).dist > tol.overlap) continue;
      if (project(e.curve, evaluate(rep.curve, 0.5)).dist > tol.overlap) continue;
      let dir: 1 | -1;
      if (e.from !== e.to) dir = e.from === rep.from ? 1 : -1;
      else {
        const t = project(rep.curve, mid).t;
        dir = dot(derivative(e.curve, 0.5), derivative(rep.curve, t)) >= 0 ? 1 : -1;
      }
      e.group = g;
      e.dir = dir;
      groups[g].push(e.id);
      joined = true;
      break;
    }
    if (!joined) {
      e.group = groups.length;
      e.dir = 1;
      groups.push([e.id]);
      candidates.push(e.group);
      byEnds.set(key, candidates);
    }
  }
  return groups;
}
