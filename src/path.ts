import { type Cubic, lineCubic } from './cubic.js';
import type { Point } from './geom.js';

/** A closed contour: segment i ends where segment i + 1 starts, the last one ends at the first. */
export type Contour = Cubic[];

/** Any number of contours, filled together under a fill rule. */
export type Path = Contour[];

export type FillRule = 'nonzero' | 'evenodd';

/** Closed polygon from a list of points (the closing edge is implied). */
export function polygon(points: Point[]): Contour {
  const out: Contour = [];
  for (let i = 0; i < points.length; i++) {
    out.push(lineCubic(points[i], points[(i + 1) % points.length]));
  }
  return out;
}
