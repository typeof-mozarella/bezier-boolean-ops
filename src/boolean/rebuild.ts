import { type Cubic, evaluate, hullBounds, lineCubic, reverse } from "../cubic.js";
import { type Point, boxSize, cross, dot, length, sub } from "../geom.js";
import type { Path } from "../path.js";
import type { Graph } from "./graph.js";

interface Directed {
  curve: Cubic;
  from: number;
  to: number;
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

export function traceContours(kept: Directed[], warnings: string[]): Path {
  const out = new Map<number, number[]>();
  kept.forEach((e, i) => {
    const list = out.get(e.from);
    if (list) list.push(i);
    else out.set(e.from, [i]);
  });
  const used = new Array<boolean>(kept.length).fill(false);
  const contours: Path = [];

  for (let start = 0; start < kept.length; start++) {
    if (used[start]) continue;
    const curves: Cubic[] = [];
    let cur = start;
    for (;;) {
      used[cur] = true;
      curves.push(kept[cur].curve);
      const options = (out.get(kept[cur].to) ?? [])
        .filter((i) => !used[i] || i === start)
        .map((i) => kept[i]);
      if (options.length === 0) {
        console.log("open chain", kept[cur].to, kept[cur].curve);
        warnings.push(`open chain at vertex ${kept[cur].to}, closed with a line`);
        curves.push(lineCubic(kept[cur].curve[3], kept[start].curve[0]));
        break;
      }
      const next = options.length === 1 ? options[0] : choose(kept[cur].curve, options);
      const idx = kept.indexOf(next);
      if (idx === start) break;
      cur = idx;
    }
    contours.push(curves);
  }
  return contours;
}

/** Coincident edges are kept once, as their group representative. */
export function rebuild(graph: Graph, keep: Array<1 | -1 | 0>, warnings: string[]): Path {
  const kept: Directed[] = [];
  graph.groups.forEach((members, g) => {
    const e = graph.edges[members[0]];
    if (keep[g] === 1) kept.push({ curve: e.curve, from: e.from, to: e.to });
    else if (keep[g] === -1) kept.push({ curve: reverse(e.curve), from: e.to, to: e.from });
  });
  return traceContours(kept, warnings);
}
