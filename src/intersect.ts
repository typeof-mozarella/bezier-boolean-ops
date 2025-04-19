import { type Cubic, evaluate, hullBounds, split } from './cubic.js';
import { type Point, boxSize, boxesOverlap, distance, lerp } from './geom.js';
import type { Tolerances } from './tolerance.js';

export interface Hit {
  /** Parameter on the first curve. */
  t1: number;
  /** Parameter on the second curve. */
  t2: number;
  point: Point;
}

const MAX_DEPTH = 60;

/**
 * Intersections by recursive subdivision: split both curves while their control boxes
 * overlap, until both pieces are smaller than the tolerance. Simple, but slow near
 * tangencies where lots of tiny pieces keep overlapping.
 */
export function intersectCubics(a: Cubic, b: Cubic, tol: Tolerances): Hit[] {
  const raw: Hit[] = [];
  const rec = (ca: Cubic, a0: number, a1: number, cb: Cubic, b0: number, b1: number, depth: number) => {
    const ba = hullBounds(ca);
    const bb = hullBounds(cb);
    if (!boxesOverlap(ba, bb, tol.intersection)) return;
    if (depth >= MAX_DEPTH || (boxSize(ba) <= tol.intersection && boxSize(bb) <= tol.intersection)) {
      const t1 = (a0 + a1) / 2;
      const t2 = (b0 + b1) / 2;
      raw.push({ t1, t2, point: lerp(evaluate(a, t1), evaluate(b, t2), 0.5) });
      return;
    }
    const [al, ar] = split(ca, 0.5);
    const [bl, br] = split(cb, 0.5);
    const am = (a0 + a1) / 2;
    const bm = (b0 + b1) / 2;
    rec(al, a0, am, bl, b0, bm, depth + 1);
    rec(al, a0, am, br, bm, b1, depth + 1);
    rec(ar, am, a1, bl, b0, bm, depth + 1);
    rec(ar, am, a1, br, bm, b1, depth + 1);
  };
  rec(a, 0, 1, b, 0, 1, 0);

  // neighbouring pieces report the same crossing
  raw.sort((h, k) => h.t1 - k.t1);
  const out: Hit[] = [];
  for (const h of raw) {
    if (!out.some((o) => distance(o.point, h.point) <= 10 * tol.point)) out.push(h);
  }
  return out;
}
