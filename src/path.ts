import { type Cubic, bounds, lineCubic, reverse, segmentArea } from "./cubic.js";
import { type Box, type Point, emptyBox, unionBox } from "./geom.js";

/** A closed contour: segment i ends where segment i + 1 starts, the last one ends at the first. */
export type Contour = Cubic[];

/** Any number of contours, filled together under a fill rule. */
export type Path = Contour[];

export type FillRule = "nonzero" | "evenodd";

/**
 * Signed area. Positive when the contour turns counter-clockwise with the y axis up,
 * which is clockwise on screen in SVG's y-down coordinates. Same sign as the winding
 * number inside it.
 */
export function contourArea(contour: Contour): number {
  if (contour.length === 0) return 0;
  const o = contour[0][0];
  let a = 0;
  for (const c of contour) a += segmentArea(c, o);
  return a;
}

export function area(path: Path): number {
  let a = 0;
  for (const c of path) a += contourArea(c);
  return a;
}

export function reverseContour(contour: Contour): Contour {
  return contour.map(reverse).reverse();
}

export function reversePath(path: Path): Path {
  return path.map(reverseContour);
}

export function pathBounds(path: Path): Box {
  let b = emptyBox();
  for (const contour of path) for (const c of contour) b = unionBox(b, bounds(c));
  return b;
}

/** Closed polygon from a list of points (the closing edge is implied). */
export function polygon(points: Point[]): Contour {
  const out: Contour = [];
  for (let i = 0; i < points.length; i++) {
    out.push(lineCubic(points[i], points[(i + 1) % points.length]));
  }
  return out;
}

export function mapPath(path: Path, f: (p: Point) => Point): Path {
  return path.map((contour) => contour.map((c) => [f(c[0]), f(c[1]), f(c[2]), f(c[3])] as Cubic));
}

export function translate(path: Path, dx: number, dy: number): Path {
  return mapPath(path, (p) => ({ x: p.x + dx, y: p.y + dy }));
}
