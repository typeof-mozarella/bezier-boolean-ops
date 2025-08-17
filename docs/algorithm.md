# How it works

The pipeline has five stages. `booleanTrace()` returns the output of each one, and the
sandbox draws them.

```
input paths ──► 1. split into monotone pieces
            ──► 2. intersect every pair (crossings, overlaps)
            ──► 3. cut at intersections, snap to shared vertices, group coincident edges
            ──► 4. label each edge with winding numbers on both sides, keep or drop
            ──► 5. walk kept edges into contours, re-join pieces
```

Everything works on cubic Bezier segments. Lines are stored as cubics with handles at
1/3 and 2/3 of the chord, quadratics are degree-elevated exactly, so there is one code path.
Each subpath is closed (a straight closing segment is added when needed) because the
input is a filled shape.

## 1. Monotone pieces

Every input segment is split where `x'(t) = 0` or `y'(t) = 0`. A piece that is monotone
in both axes cannot loop back on itself, which buys two things:

- **Self-intersections become ordinary intersections.** A cubic with a loop splits into
  pieces that cross each other; stage 2 finds that crossing like any other.
- **Overlaps always end at an endpoint.** If two monotone pieces share a stretch, each end
  of that stretch is an endpoint of one of them (two polynomial curves cannot coincide on
  a stretch and then part ways in the middle of both). The overlap test relies on this.
  Without the split, a curve that doubles back on itself (a "needle") overlaps other
  curves along a stretch that ends at its turning point, and the overlap is missed.

Each piece remembers which input segment and parameter range it came from, so stage 5 can
put the original curves back.

## 2. Intersections

Pairs of pieces are pruned by bounding boxes first. For the survivors:

**Overlap test first.** The four endpoints are projected onto the other curve. If at least
two of them land on it (within `tolerance.overlap`) and the stretch between them coincides
when sampled, the pair is reported as an overlap with the parameter range on each curve.
Comparing control points is not enough: a line can be written with any parameterisation,
and two different cubics can trace the same stretch.

**Otherwise, subdivision + Newton.** Both curves are subdivided (de Casteljau at 0.5)
while their control-polygon boxes overlap, until each piece is "parametrically flat": its
inner control points are close to where a uniformly paced chord would put them. Then the
closest approach of the two chords gives a starting guess, and Newton's method refines it.

Newton is run on the squared distance `D(s, u) = |A(s) - B(u)|² / 2` rather than on
`A(s) - B(u) = 0`. At a transversal crossing the two are the same thing. At a tangency the
Jacobian of `A - B` is singular, so plain Newton stalls, while the Hessian of `D` is
usually not, so touching curves still converge in a few steps. When the Hessian is not
positive definite the step falls back to Gauss-Newton.

A refined hit is accepted when the curves are within `tolerance.intersection` of each other.
Hits are then merged: duplicates within `tolerance.point`, and runs of hits where the curves
stay together in between (a tangency resolved to slightly different spots). When merging,
a hit at an endpoint wins, since endpoints are exact already.

Parameters whose point is within `tolerance.point` of an endpoint are snapped to exactly 0
or 1, which keeps T-junctions and shared vertices exact.

## 3. Planar graph

Each piece is cut at its hit parameters. Cut points go through a vertex pool that merges
points closer than `tolerance.point` (uniform grid, neighbouring cells checked), and the
piece endpoints are moved onto the vertex positions, with the adjacent handles dragged
along so tangents do not change.

Cuts inside an overlap are copied to the other curve of the overlap. A third curve that
crosses a coincident pair is normally found on both, but near-tangent geometry can make
one of the two searches miss it, and then the pieces would not line up.

Edges with the same pair of end vertices whose midpoints lie on each other are grouped as
**coincident**. A group is treated as one edge with a multiplicity per operand: a shared
edge of A and B running the same way changes the winding of both by one when crossed; a
needle (the same edge twice, opposite directions) changes nothing.

## 4. Classification

For every edge group the winding number of each operand is needed on both sides.

A ray is cast from the edge midpoint along its left normal. Crossings with every edge are
counted, except the crossing at the midpoint itself (the group's own edges pass through
it; a curved edge can still meet its own normal ray further out, and that crossing does
count). That gives the winding just left of the edge. The right side differs only by the
group's own contribution, so it follows without a second ray and without choosing an
offset distance, which is where these algorithms usually get fragile.

Ray/curve crossings are counted exactly in the following sense: the curve is moved into a
frame where the ray is the positive x axis, cut where `y'(t) = 0`, and each monotone piece
counts with a half-open rule (it crosses when one end is `<= 0` and the other `> 0`).
Neighbouring curves compute a shared vertex from identical coordinates, so a ray through a
vertex is counted once and a ray that grazes a vertex is not counted.

With the two winding numbers per side, the fill rules give inside/outside for A and B,
and the operation gives inside/outside of the result:

| op           | result     |
| ------------ | ---------- |
| union        | `a \|\| b` |
| intersection | `a && b`   |
| difference   | `a && !b`  |
| xor          | `a !== b`  |

An edge is kept when the result differs on its two sides, reversed when the result is on
its right, so every output edge has the filled side on its left.

![circle minus rectangle: kept edges solid, dropped edges dashed, A/B winding on both sides](img/trace.svg)

## 5. Rebuilding contours

Kept edges are directed, and every vertex has as many kept edges in as out. Starting from
any unused edge, follow edges until returning to it. At a vertex with several ways out,
take the first one reached turning clockwise from the incoming direction (tangents first;
when two tangents coincide, the direction to a point a little further along the curve
decides). With the filled side on the left this traces the boundary of a single face, so
two regions touching at one point come out as two contours instead of a figure eight.

If a walk dead-ends (a vertex with more kept edges in than out, which means some edge
was classified wrong), the contour is closed with a straight line and `booleanTrace`
reports a warning. The tests treat any warning as a failure.

Finally, runs of consecutive edges that are pieces of the same input segment are replaced
by one sub-curve of that segment (`join: false` turns this off; the walk is rotated first
so a run is not cut in two at the start of a contour), and contours whose area is below
`tolerance.overlap` times their perimeter are dropped as numerical slivers.

Output orientation: outer boundaries have positive signed area (counter-clockwise with y
up, so clockwise on screen in SVG), holes negative. The result renders the same under
`nonzero` and `evenodd`.

## Testing

- unit tests per stage (`test/*.test.ts`);
- property tests against [polygon-clipping](https://github.com/mfogel/polygon-clipping): the
  inputs are flattened to polygons, the same operation runs there, and areas must agree
  within the flattening error; points sampled away from the outlines must agree with the
  winding numbers of the inputs;
- a scribble test with arbitrary self-intersecting input and both fill rules, checked
  point by point, which also checks that the result has winding 0 or 1 everywhere;
- a regression corpus in `test/fixtures/*.json`: every nasty case found so far.
