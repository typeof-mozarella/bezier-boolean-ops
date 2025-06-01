import polygonClipping, { type MultiPolygon, type Pair } from "polygon-clipping";
import { flatten } from "../src/cubic.js";
import type { Point } from "../src/geom.js";
import type { BooleanOp } from "../src/boolean/index.js";
import type { Path } from "../src/path.js";

/** Each contour becomes its own polygon, i.e. contours are unioned (nonzero, same orientation). */
export function toMultiPolygon(path: Path, steps = 64): MultiPolygon {
  return path
    .filter((c) => c.length > 0)
    .map((contour) => {
      const ring: Pair[] = [];
      for (const c of contour) {
        const pts = flatten(c, steps);
        for (let i = 0; i < pts.length - 1; i++) ring.push([pts[i].x, pts[i].y]);
      }
      ring.push(ring[0]);
      return [ring];
    });
}

export function multiPolygonArea(mp: MultiPolygon): number {
  let total = 0;
  for (const poly of mp) {
    poly.forEach((ring, i) => {
      let a = 0;
      for (let k = 0; k + 1 < ring.length; k++) {
        a += ring[k][0] * ring[k + 1][1] - ring[k + 1][0] * ring[k][1];
      }
      // polygon-clipping returns holes after the outer ring
      total += i === 0 ? Math.abs(a / 2) : -Math.abs(a / 2);
    });
  }
  return total;
}

export function referenceOp(op: BooleanOp, a: Path, b: Path): MultiPolygon {
  const pa = toMultiPolygon(a);
  const pb = toMultiPolygon(b);
  return polygonClipping[op](pa, pb);
}

function pointSegmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Approximate distance from p to the outline of the path. */
export function distanceToOutline(path: Path, p: Point): number {
  let best = Infinity;
  for (const contour of path) {
    for (const c of contour) {
      const pts = flatten(c, 32);
      for (let i = 0; i + 1 < pts.length; i++) {
        best = Math.min(best, pointSegmentDistance(p, pts[i], pts[i + 1]));
      }
    }
  }
  return best;
}
