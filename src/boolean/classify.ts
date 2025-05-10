import { derivative, evaluate } from "../cubic.js";
import { length, normalize, perp, sub } from "../geom.js";
import type { FillRule } from "../path.js";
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
 * A ray is cast from the edge midpoint along the left normal, skipping the edges of the
 * group itself: that counts everything strictly to the left. The right side differs only
 * by the group's own crossings, so it follows without a second ray and without picking
 * an offset distance.
 */
export function classify(
  graph: Graph,
  op: BooleanOp,
  fillA: FillRule,
  fillB: FillRule,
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
      if (e.group === g) continue;
      left[e.operand] += rayCrossings(e.curve, m, n);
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
