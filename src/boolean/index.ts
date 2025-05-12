import type { FillRule, Path } from "../path.js";
import { type Tolerances, resolveTolerances } from "../tolerance.js";
import { type BooleanOp, classify } from "./classify.js";
import { buildGraph } from "./graph.js";
import { rebuild } from "./rebuild.js";

export type { BooleanOp } from "./classify.js";

export interface BooleanOptions {
  /** Fill rule of both operands. Default 'nonzero'. */
  fillRule?: FillRule;
  tolerance?: Partial<Tolerances>;
}

/**
 * Boolean operation on two paths. Output contours have the filled side on their left
 * (positive area for outer boundaries, negative for holes), so the result renders the
 * same under either fill rule.
 */
export function booleanOp(op: BooleanOp, a: Path, b: Path, options: BooleanOptions = {}): Path {
  const tol = resolveTolerances(options.tolerance);
  const rule = options.fillRule ?? "nonzero";
  const graph = buildGraph(a, b, tol);
  return rebuild(graph, classify(graph, op, rule, rule, tol).keep);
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
