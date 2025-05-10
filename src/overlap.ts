import { type Cubic, evaluate, project } from "./cubic.js";
import { type Point, distance } from "./geom.js";
import type { Tolerances } from "./tolerance.js";

/** a(t) for t in [a0, a1] traces the same points as b(t) for t in [b0, b1]. */
export interface Overlap {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  /** Curve points at the two ends of the shared stretch. */
  p0: Point;
  p1: Point;
}

const SAMPLES = 8;

/**
 * Detects a coincident stretch between two curves. Each end of a shared stretch is an
 * endpoint of one of the curves, so the candidates come from projecting the four
 * endpoints onto the other curve; the stretch in between is then verified by sampling.
 * Comparing control points is not enough: lines written as cubics can carry any
 * parameterisation.
 */
export function findOverlap(a: Cubic, b: Cubic, tol: Tolerances): Overlap | null {
  const ends: Array<{ s: number; u: number; p: Point }> = [];
  for (const s of [0, 1]) {
    const p = s === 0 ? a[0] : a[3];
    const pr = project(b, p);
    if (pr.dist <= tol.overlap) ends.push({ s, u: pr.t, p });
  }
  for (const u of [0, 1]) {
    const p = u === 0 ? b[0] : b[3];
    const pr = project(a, p);
    if (pr.dist <= tol.overlap) ends.push({ s: pr.t, u, p });
  }
  if (ends.length < 2) return null;
  ends.sort((e, f) => e.s - f.s);
  const first = ends[0];
  const last = ends[ends.length - 1];
  if (distance(first.p, last.p) <= tol.point) return null;

  for (let k = 1; k < SAMPLES; k++) {
    const pa = evaluate(a, first.s + ((last.s - first.s) * k) / SAMPLES);
    if (project(b, pa).dist > tol.overlap) return null;
    const pb = evaluate(b, first.u + ((last.u - first.u) * k) / SAMPLES);
    if (project(a, pb).dist > tol.overlap) return null;
  }
  return { a0: first.s, a1: last.s, b0: first.u, b1: last.u, p0: first.p, p1: last.p };
}
