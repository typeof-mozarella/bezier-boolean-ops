import fc from "fast-check";
import type { Cubic } from "../src/cubic.js";
import type { Point } from "../src/geom.js";
import type { Contour, Path } from "../src/path.js";
import { circle, rect } from "../src/shapes.js";

const polar = (cx: number, cy: number, r: number, a: number): Point => ({
  x: cx + r * Math.cos(a),
  y: cy + r * Math.sin(a),
});

/**
 * A curved blob that winds once around its centre: vertices and handles are placed at
 * increasing angles with random radii, so it is star-shaped in practice and always
 * positively oriented.
 */
export const blob: fc.Arbitrary<Contour> = fc
  .record({
    cx: fc.double({ min: -20, max: 20, noNaN: true }),
    cy: fc.double({ min: -20, max: 20, noNaN: true }),
    phase: fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
    n: fc.integer({ min: 2, max: 6 }),
    radii: fc.array(fc.double({ min: 8, max: 30, noNaN: true }), { minLength: 18, maxLength: 18 }),
  })
  .map(({ cx, cy, phase, n, radii }) => {
    const step = (2 * Math.PI) / n;
    const vertex = (k: number) => polar(cx, cy, radii[(3 * k) % (3 * n)], phase + k * step);
    const out: Cubic[] = [];
    for (let k = 0; k < n; k++) {
      const a = phase + k * step;
      out.push([
        vertex(k),
        polar(cx, cy, radii[3 * k + 1], a + step / 3),
        polar(cx, cy, radii[3 * k + 2], a + (2 * step) / 3),
        vertex(k + 1),
      ]);
    }
    return out;
  });

/** Axis-aligned rectangles on a small integer grid: lots of shared and collinear edges. */
export const gridRect: fc.Arbitrary<Contour> = fc
  .record({
    x: fc.integer({ min: 0, max: 6 }),
    y: fc.integer({ min: 0, max: 6 }),
    w: fc.integer({ min: 1, max: 5 }),
    h: fc.integer({ min: 1, max: 5 }),
  })
  .map(({ x, y, w, h }) => rect(x, y, w, h));

export const blobPath: fc.Arbitrary<Path> = fc.array(blob, { minLength: 1, maxLength: 2 });
export const gridPath: fc.Arbitrary<Path> = fc.array(gridRect, { minLength: 1, maxLength: 3 });
export const op = fc.constantFrom("union", "intersection", "difference", "xor" as const);

/** Circles on an integer grid: they touch, nest and share extreme points a lot. */
export const gridCircle: fc.Arbitrary<Contour> = fc
  .record({
    x: fc.integer({ min: 0, max: 6 }),
    y: fc.integer({ min: 0, max: 6 }),
    r: fc.integer({ min: 1, max: 4 }),
  })
  .map(({ x, y, r }) => circle(x, y, r));

export const gridMixed: fc.Arbitrary<Path> = fc.array(fc.oneof(gridRect, gridCircle), {
  minLength: 1,
  maxLength: 3,
});

// quarter-unit grid, like hand-made icons: plenty of collinear, coincident and
// retracted-handle cases without denormal noise
const grid = fc.integer({ min: -120, max: 120 }).map((v) => v / 4);
const pt = fc.record({ x: grid, y: grid });

/** Arbitrary closed contour: loops, cusps and self-intersections included. */
export const scribble: fc.Arbitrary<Contour> = fc
  .array(fc.tuple(pt, pt, pt), { minLength: 1, maxLength: 4 })
  .map((segs) => {
    const out: Cubic[] = [];
    for (let i = 0; i < segs.length; i++) {
      const next = segs[(i + 1) % segs.length][0];
      out.push([segs[i][0], segs[i][1], segs[i][2], next]);
    }
    return out;
  })
  // features far below the tolerances are out of scope
  .filter((c) => {
    const xs = c.flatMap((s) => s.map((p) => p.x));
    const ys = c.flatMap((s) => s.map((p) => p.y));
    return Math.max(...xs) - Math.min(...xs) > 1 && Math.max(...ys) - Math.min(...ys) > 1;
  });

export const scribblePath: fc.Arbitrary<Path> = fc.array(scribble, { minLength: 1, maxLength: 2 });
export const fillRule = fc.constantFrom("nonzero" as const, "evenodd" as const);
