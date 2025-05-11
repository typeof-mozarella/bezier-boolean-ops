import { derivative, evaluate } from "../cubic.js";
import { length, normalize, perp, sub } from "../geom.js";
import type { FillRule } from "../path.js";
import type { Tolerances } from "../tolerance.js";
import { isInside, rayCrossings } from "../winding.js";
import type { Graph } from "./graph.js";

export type BooleanOp = "union" | "intersection" | "difference" | "xor";

export interface GroupWinding {
  /** Winding numbers of operand A and B, left and right of the representative edge. */
  a: [number, number];
  b: [number, number];
}

export interface Classification {
  winding: GroupWinding[];
  /** 1: keep as is, -1: keep reversed, 0: drop. */
  keep: Array<1 | -1 | 0>;
}

const OPS: Record<BooleanOp, (a: boolean, b: boolean) => boolean> = {
  union: (a, b) => a || b,
  intersection: (a, b) => a && b,
  difference: (a, b) => a && !b,
  xor: (a, b) => a !== b,
};

/**
 * Winding of both operands on each side of every edge group.
 *
 * A ray is cast from the edge midpoint along the left normal. Skipping the crossing at
 * the midpoint itself (the group's own edges pass through it) counts everything strictly
 * to the left. The right side differs only by those skipped crossings, so it follows
 * without a second ray and without picking an offset distance.
 */
export function classify(
  graph: Graph,
  op: BooleanOp,
  fillA: FillRule,
  fillB: FillRule,
  tol: Tolerances,
): Classification {
  const { edges, groups } = graph;
  const winding: GroupWinding[] = [];
  const keep: Array<1 | -1 | 0> = [];
  const pick = OPS[op];

  for (let g = 0; g < groups.length; g++) {
    const rep = edges[groups[g][0]].curve;
    const m = evaluate(rep, 0.5);
    let d = derivative(rep, 0.5);
    if (length(d) === 0) d = sub(rep[3], rep[0]);
    const n = normalize(perp(d));

    const left = [0, 0];
    for (const e of edges) {
      // members of the group cross at (or within the overlap tolerance of) m; a curved
      // edge can still meet its own normal ray further out, so only that crossing is skipped
      const skip = e.group === g ? 2 * tol.overlap : 0;
      left[e.operand] += rayCrossings(e.curve, m, n, skip);
    }
    const right = [left[0], left[1]];
    for (const id of groups[g]) {
      const e = edges[id];
      right[e.operand] -= e.dir;
    }

    const inL = pick(isInside(left[0], fillA), isInside(left[1], fillB));
    const inR = pick(isInside(right[0], fillA), isInside(right[1], fillB));
    winding.push({ a: [left[0], right[0]], b: [left[1], right[1]] });
    keep.push(inL === inR ? 0 : inL ? 1 : -1);
  }
  return { winding, keep };
}
