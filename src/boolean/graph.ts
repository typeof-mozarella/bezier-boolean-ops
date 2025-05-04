import { type Cubic, hullBounds, isLineLike, lineCubic, subCurve } from '../cubic.js';
import { type Point, boxesOverlap, distance } from '../geom.js';
import { intersectCubics } from '../intersect.js';
import type { Path } from '../path.js';
import type { Tolerances } from '../tolerance.js';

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
}

export interface Graph {
  vertices: Vertex[];
  edges: Edge[];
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
  /** Split points along this curve, in its own parameter. */
  cuts: Array<{ t: number; p: Point }>;
}

function collect(path: Path, operand: Operand, tol: Tolerances, out: Seg[]) {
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

/** Cuts both paths at all their intersections into edges between shared vertices. */
export function buildGraph(a: Path, b: Path, tol: Tolerances): Graph {
  const segs: Seg[] = [];
  collect(a, 0, tol, segs);
  collect(b, 1, tol, segs);

  const boxes = segs.map((s) => hullBounds(s.curve));
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      if (!boxesOverlap(boxes[i], boxes[j], tol.point)) continue;
      for (const h of intersectCubics(segs[i].curve, segs[j].curve, tol)) {
        segs[i].cuts.push({ t: h.t1, p: h.point });
        segs[j].cuts.push({ t: h.t2, p: h.point });
      }
    }
  }

  const pool = new VertexPool(tol.point);
  const edges: Edge[] = [];
  for (const seg of segs) {
    const stops = [
      { t: 0, v: pool.get(seg.curve[0]) },
      ...seg.cuts.filter((c) => c.t > 0 && c.t < 1).map((c) => ({ t: c.t, v: pool.get(c.p) })),
      { t: 1, v: pool.get(seg.curve[3]) }
    ];
    stops.sort((x, y) => x.t - y.t);
    for (let k = 1; k < stops.length; k++) {
      if (stops[k].v === stops[k - 1].v) continue;
      edges.push({
        id: edges.length,
        curve: subCurve(seg.curve, stops[k - 1].t, stops[k].t),
        from: stops[k - 1].v.id,
        to: stops[k].v.id,
        operand: seg.operand
      });
    }
  }
  return { vertices: pool.vertices, edges };
}
