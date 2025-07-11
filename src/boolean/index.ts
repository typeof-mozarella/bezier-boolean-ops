import type { Cubic } from "../cubic.js";
import { type Point, distance } from "../geom.js";
import { type FillRule, type Path, contourArea } from "../path.js";
import { type Tolerances, resolveTolerances } from "../tolerance.js";
import { type BooleanOp, type GroupWinding, classify } from "./classify.js";
import { type Intersection, buildGraph } from "./graph.js";
import { rebuild } from "./rebuild.js";

export type { BooleanOp } from "./classify.js";

export interface BooleanOptions {
  /** Fill rule of both operands, or of A and B separately. Default "nonzero". */
  fillRule?: FillRule | { a: FillRule; b: FillRule };
  tolerance?: Partial<Tolerances>;
  /**
   * Put consecutive pieces of the same input segment back into one curve. Default true;
   * turn off to see every split in the output.
   */
  join?: boolean;
}

export interface TraceEdge {
  curve: Cubic;
  /** Which operand(s) the edge belongs to; "AB" for coincident edges of both. */
  owner: "A" | "B" | "AB";
  winding: GroupWinding;
  kept: boolean;
  /** Kept with the opposite direction (the result is on its right side). */
  reversed: boolean;
}

export interface BooleanTrace {
  intersections: Intersection[];
  vertices: Point[];
  edges: TraceEdge[];
  result: Path;
  /** Things that should not happen; non-empty means the result is suspect. */
  warnings: string[];
}

function fillRules(o: BooleanOptions): [FillRule, FillRule] {
  const f = o.fillRule ?? "nonzero";
  return typeof f === "string" ? [f, f] : [f.a, f.b];
}

function perimeter(contour: Cubic[]): number {
  let p = 0;
  for (const c of contour) p += distance(c[0], c[1]) + distance(c[1], c[2]) + distance(c[2], c[3]);
  return p;
}

function run(op: BooleanOp, a: Path, b: Path, options: BooleanOptions) {
  const tol = resolveTolerances(options.tolerance);
  const [fillA, fillB] = fillRules(options);
  const warnings: string[] = [];
  const graph = buildGraph(a, b, tol);
  const { winding, keep } = classify(graph, op, fillA, fillB, tol);
  const traced = rebuild(graph, keep, warnings, options.join ?? true);
  // slivers thinner than the overlap tolerance are numerical leftovers
  const result = traced.filter((c) => Math.abs(contourArea(c)) > tol.overlap * perimeter(c));
  return { tol, graph, winding, keep, result, warnings };
}

/**
 * Boolean operation on two paths. Output contours have the filled side on their left
 * (positive area for outer boundaries, negative for holes), so the result renders the
 * same under either fill rule.
 */
export function booleanOp(op: BooleanOp, a: Path, b: Path, options: BooleanOptions = {}): Path {
  return run(op, a, b, options).result;
}

/** Same as booleanOp, plus the intermediate steps for debugging and visualisation. */
export function booleanTrace(
  op: BooleanOp,
  a: Path,
  b: Path,
  options: BooleanOptions = {},
): BooleanTrace {
  const { graph, winding, keep, result, warnings } = run(op, a, b, options);
  const edges: TraceEdge[] = graph.groups.map((members, g) => {
    const owners = new Set(members.map((id) => graph.edges[id].operand));
    return {
      curve: graph.edges[members[0]].curve,
      owner: owners.size === 2 ? "AB" : owners.has(0) ? "A" : "B",
      winding: winding[g],
      kept: keep[g] !== 0,
      reversed: keep[g] === -1,
    };
  });
  return {
    intersections: graph.intersections,
    vertices: graph.vertices.map((v) => v.p),
    edges,
    result,
    warnings,
  };
}

export const union = (a: Path, b: Path, options?: BooleanOptions) =>
  booleanOp("union", a, b, options);
export const intersection = (a: Path, b: Path, options?: BooleanOptions) =>
  booleanOp("intersection", a, b, options);
export const difference = (a: Path, b: Path, options?: BooleanOptions) =>
  booleanOp("difference", a, b, options);
export const xor = (a: Path, b: Path, options?: BooleanOptions) => booleanOp("xor", a, b, options);

/** Resolves self-intersections and overlaps of one path under its fill rule. */
export function simplify(
  path: Path,
  fillRule: FillRule = "nonzero",
  tolerance?: Partial<Tolerances>,
): Path {
  return booleanOp("union", path, [], { fillRule, tolerance });
}
