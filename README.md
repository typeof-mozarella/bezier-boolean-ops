# bezier-boolean-ops

Boolean operations (union, intersection, difference, xor) on closed paths made of cubic
Bezier curves, with a small sandbox that shows every intermediate step.

![union, intersection, difference and xor of a circle and an ellipse](docs/img/ops.svg)

The result is exact in the sense that it is made of pieces of the input curves: nothing
is flattened to polygons along the way. Curves that are not crossed come out unchanged.
All pictures here are drawn by the library itself (`npm run render`).

## Usage

```ts
import { parsePath, toPathData, union, difference } from "bezier-boolean-ops";

const a = parsePath("M0 0 C 40 -20 80 20 100 0 V 60 H 0 Z");
const b = parsePath("M50 30 C 80 0 120 40 90 90 C 60 120 20 60 50 30 Z");

toPathData(union(a, b));
toPathData(difference(a, b, { fillRule: "evenodd" }));
```

A `Path` is an array of closed contours, each an array of cubic segments
(`[p0, p1, p2, p3]`). `parsePath` accepts `M L H V C S Q T Z` in absolute and relative
form; lines become cubics with handles at 1/3 and 2/3, quadratics are elevated exactly.
Arcs are not supported.

### API

| function                                                          | what it does                                        |
| ----------------------------------------------------------------- | --------------------------------------------------- |
| `union`, `intersection`, `difference`, `xor`                      | `(a, b, options?) => Path`                          |
| `booleanOp(op, a, b, options?)`                                   | same, with the operation as a string                |
| `booleanTrace(op, a, b, options?)`                                | result plus intersections, edges and their windings |
| `simplify(path, fillRule?)`                                       | resolves self-intersections and overlaps            |
| `parsePath(d)`, `toPathData(path, options?)`                      | SVG path data in and out                            |
| `area(path)`, `windingNumber(path, p)`, `contains(path, p, rule)` | measurements                                        |
| `rect`, `circle`, `ellipse`, `polygon`                            | shape helpers                                       |
| `mapPath(path, f)`, `translate(path, dx, dy)`                     | transforms                                          |
| `intersectCubics(a, b, tol)`, `findOverlap(a, b, tol)`            | the curve-level building blocks                     |
| `selfIntersection(c, tol)`                                        | the loop of a single cubic, if it has one           |

Options: `fillRule` (`"nonzero"` or `"evenodd"`, or `{ a, b }` per operand),
`tolerance` (see below) and `join` (default `true`: pieces of one input curve are put
back together; `false` keeps every split, handy for debugging).

Output contours have the filled side on their left: outer boundaries have positive
signed area, holes negative. That renders the same under both fill rules.

Shared and partly coincident edges are handled as such, not as a pair of nearly equal
curves:

![operations on two shapes sharing a wavy edge](docs/img/shared-edges.svg)

Self-intersecting input follows its fill rule, `simplify` resolves it:

![a pentagram under nonzero and evenodd](docs/img/fill-rules.svg)

## Sandbox

```sh
npm install
npm run sandbox
```

Paste two paths, pick an operation, and turn on the layers you need: input outlines,
intersections (red: crossing, purple: ends of a shared stretch, teal: a curve crossing
itself), edges (solid: kept, dashed: dropped, arrow: output direction), and the winding
numbers of A and B on both sides of every edge. Hovering an edge shows its numbers.
The regression fixtures are in the preset list. "join split pieces" off shows every cut
in the result, warnings (if any) are listed under the stats, and the result path can
be copied out.

This is the same information `booleanTrace` returns, here for a circle minus a
rectangle (labels are `A/B` winding on each side of an edge):

![edges of circle minus rectangle with winding labels](docs/img/trace.svg)

## How it works (short version)

Longer write-up in [docs/algorithm.md](docs/algorithm.md).

1. Input curves are split at their x/y extrema, so no piece can loop back on itself.
2. Every pair of curves is intersected: subdivision until the pieces are flat, then
   Newton's method on the squared distance (which also converges at tangencies).
   Coincident stretches are detected separately.
3. Curves are cut at the intersections; nearby cut points are merged into shared vertices.
4. Each edge gets the winding number of A and B on its left and right, from a ray cast
   along its normal. The edge is kept when the operation gives a different answer on the
   two sides.
5. Kept edges are chained into contours, taking the leftmost turn at shared vertices.

## Tolerances

All tolerances are absolute, in input units, tuned for coordinates between roughly 1 and
10^4 (details and when to change them: [docs/tolerances.md](docs/tolerances.md)):

- `point` (1e-7): points closer than this are the same vertex
- `intersection` (1e-9): accepted distance between two curves at an intersection
- `overlap` (1e-7): curves closer than this along a stretch are coincident

## Limitations

- No arcs (`A`/`a`) in path data; convert them to cubics first.
- Tolerances are absolute. Very large or very small coordinates need scaled tolerances.
- Quadratic in the number of segments: every pair of segments is tested, and every
  edge casts a ray against every other edge. Fine for icons and shapes with a few
  hundred segments (two 300-segment gears take about 0.1 s), slow for thousands.
- Curves that are almost but not quite coincident (further apart than
  `tolerance.overlap`, but close enough that their crossings are ill-conditioned) can
  still produce odd tiny pieces.
- The output is only joined back per input segment. Collinear lines that came from
  different inputs stay separate segments.
- Not published to npm; build from source (`npm run build`).

## Testing

- unit tests for every stage
- property tests (fast-check) against [polygon-clipping](https://github.com/mfogel/polygon-clipping):
  inputs are flattened, the same operation runs there, areas must agree within the
  flattening error and sampled points must agree with the input winding numbers
- arbitrary self-intersecting contours under both fill rules, checked point by point
- a regression corpus of nasty cases in `test/fixtures/` (tangencies, shared vertices,
  coincident curves, needles, ...), also available as presets in the sandbox

`PROP_RUNS=5000 npm test` runs the property tests longer; `PROP_SEED` repeats a run.

## License

MIT

## Development

```sh
npm test
npm run lint
npm run typecheck
```
