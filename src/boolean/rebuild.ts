import { type Cubic, evaluate, hullBounds, lineCubic, reverse, subCurve } from "../cubic.js";
import { type Point, boxSize, cross, dot, length, sub } from "../geom.js";
import type { Contour, Path } from "../path.js";
import type { Edge, Graph, Source } from "./graph.js";

interface Directed {
  curve: Cubic;
  from: number;
  to: number;
  src: Source;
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
function choose(incoming: Cubic, options: Directed[]): Directed {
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

export function traceContours(
  kept: Directed[],
  warnings: string[],
): Array<{ curves: Cubic[]; srcs: Source[] }> {
  const out = new Map<number, number[]>();
  kept.forEach((e, i) => {
    const list = out.get(e.from);
    if (list) list.push(i);
    else out.set(e.from, [i]);
  });
  const used = new Array<boolean>(kept.length).fill(false);
  const contours: Array<{ curves: Cubic[]; srcs: Source[] }> = [];

  for (let start = 0; start < kept.length; start++) {
    if (used[start]) continue;
    const curves: Cubic[] = [];
    const srcs: Source[] = [];
    let cur = start;
    for (;;) {
      used[cur] = true;
      curves.push(kept[cur].curve);
      srcs.push(kept[cur].src);
      const options = (out.get(kept[cur].to) ?? [])
        .filter((i) => !used[i] || i === start)
        .map((i) => kept[i]);
      if (options.length === 0) {
        warnings.push(`open chain at vertex ${kept[cur].to}, closed with a line`);
        const end = kept[cur].curve[3];
        const first = kept[start].curve[0];
        curves.push(lineCubic(end, first));
        srcs.push({ ...kept[cur].src, segment: -1 });
        break;
      }
      const next = options.length === 1 ? options[0] : choose(kept[cur].curve, options);
      const idx = kept.indexOf(next);
      if (idx === start) break;
      cur = idx;
    }
    contours.push({ curves, srcs });
  }
  return contours;
}

function continues(a: Source, b: Source): boolean {
  return (
    a.segment >= 0 &&
    a.operand === b.operand &&
    a.contour === b.contour &&
    a.segment === b.segment &&
    a.t1 === b.t0
  );
}

/**
 * Splitting at intersections leaves runs of edges that are consecutive pieces of one
 * input segment. Put those back together so untouched curves come out unchanged.
 */
export function joinPieces(curves: Cubic[], srcs: Source[], originals: Cubic[][][]): Contour {
  const n = curves.length;
  let start = 0;
  while (start < n && continues(srcs[(start - 1 + n) % n], srcs[start])) start++;
  if (start === n) return curves;
  const out: Contour = [];
  let i = 0;
  while (i < n) {
    const k = (start + i) % n;
    let j = i + 1;
    let last = k;
    while (j < n && continues(srcs[last], srcs[(start + j) % n])) {
      last = (start + j) % n;
      j++;
    }
    if (last === k) out.push(curves[k]);
    else {
      const s = srcs[k];
      const orig = originals[s.operand][s.contour][s.segment];
      const c = subCurve(orig, s.t0, srcs[last].t1);
      const p0 = curves[k][0];
      const p3 = curves[last][3];
      out.push([
        p0,
        { x: c[1].x + p0.x - c[0].x, y: c[1].y + p0.y - c[0].y },
        { x: c[2].x + p3.x - c[3].x, y: c[2].y + p3.y - c[3].y },
        p3,
      ]);
    }
    i = j;
  }
  return out;
}

export function keptEdges(graph: Graph, keep: Array<1 | -1 | 0>): Directed[] {
  const kept: Directed[] = [];
  graph.groups.forEach((members, g) => {
    if (keep[g] === 0) return;
    const rep: Edge = graph.edges[members[0]];
    if (keep[g] === 1) kept.push({ curve: rep.curve, from: rep.from, to: rep.to, src: rep.src });
    else
      kept.push({
        curve: reverse(rep.curve),
        from: rep.to,
        to: rep.from,
        src: { ...rep.src, t0: rep.src.t1, t1: rep.src.t0 },
      });
  });
  return kept;
}

export function rebuild(
  graph: Graph,
  keep: Array<1 | -1 | 0>,
  warnings: string[],
  join = true,
): Path {
  const kept = keptEdges(graph, keep);
  const result: Path = [];
  for (const { curves, srcs } of traceContours(kept, warnings)) {
    result.push(join ? joinPieces(curves, srcs, graph.originals) : curves);
  }
  return result;
}
