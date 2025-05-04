import { derivative, evaluate } from '../cubic.js';
import { normalize, perp } from '../geom.js';
import type { FillRule } from '../path.js';
import { isInside, rayCrossings } from '../winding.js';
import type { Graph } from './graph.js';

export type BooleanOp = 'union' | 'intersection' | 'difference' | 'xor';

const OPS: Record<BooleanOp, (a: boolean, b: boolean) => boolean> = {
  union: (a, b) => a || b,
  intersection: (a, b) => a && b,
  difference: (a, b) => a && !b,
  xor: (a, b) => a !== b
};

/**
 * For every edge: 1 keep as is, -1 keep reversed, 0 drop.
 *
 * Winding left of an edge: cast a ray from its midpoint along the left normal and count
 * every other edge. Right of it: the same minus the edge itself. No probe distance.
 */
export function classify(graph: Graph, op: BooleanOp, fillA: FillRule, fillB: FillRule): Array<1 | -1 | 0> {
  const pick = OPS[op];
  return graph.edges.map((e) => {
    const m = evaluate(e.curve, 0.5);
    const n = normalize(perp(derivative(e.curve, 0.5)));
    const left = [0, 0];
    for (const f of graph.edges) if (f !== e) left[f.operand] += rayCrossings(f.curve, m, n);
    const right = [left[0], left[1]];
    right[e.operand] -= 1;
    const inL = pick(isInside(left[0], fillA), isInside(left[1], fillB));
    const inR = pick(isInside(right[0], fillA), isInside(right[1], fillB));
    return inL === inR ? 0 : inL ? 1 : -1;
  });
}
