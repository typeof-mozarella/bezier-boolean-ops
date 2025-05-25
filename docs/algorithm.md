# How it works

The pipeline has five stages. `booleanTrace()` returns the output of each one, and the
sandbox draws them.

```
input paths ──► 1. split loops
            ──► 2. intersect every pair (crossings, overlaps)
            ──► 3. cut at intersections, snap to shared vertices, group coincident edges
            ──► 4. label each edge with winding numbers on both sides, keep or drop
            ──► 5. walk kept edges into contours
```

Everything works on cubic Bezier segments. Lines are stored as cubics with handles at
1/3 and 2/3 of the chord, quadratics are degree-elevated exactly, so there is one code path.
Each subpath is closed (a straight closing segment is added when needed) because the
input is a filled shape.

## 1. Loops

A cubic can cross itself once. `selfIntersection` cuts the curve where `x'(t) = 0` or
`y'(t) = 0`; the pieces are monotone in both axes and cannot cross themselves, so any
crossing between them is the loop. The curve is then split at both parameters and the
loop becomes an edge that starts and ends on the same vertex.

## 2. Intersections

Pairs of curves are pruned by bounding boxes first. For the survivors:

**Overlap test first.** The four endpoints are projected onto the other curve. If at least
two of them land on it (within `tolerance.overlap`) and the stretch between them coincides
when sampled, the pair is reported as an overlap with the parameter range on each curve.
Comparing control points is not enough: a line can be written with any parameterisation.

**Otherwise, subdivision + Newton.** Both curves are subdivided (de Casteljau at 0.5)
while their control-polygon boxes overlap, until each piece is flat. The closest approach
of the two chords gives a starting guess, and Newton's method refines it.

Newton is run on the squared distance `D(s, u) = |A(s) - B(u)|² / 2` rather than on
`A(s) - B(u) = 0`. At a transversal crossing the two are the same thing. At a tangency the
Jacobian of `A - B` is singular, so plain Newton stalls, while the Hessian of `D` is
usually not, so touching curves still converge in a few steps.

A refined hit is accepted when the curves are within `tolerance.intersection`. Hits closer
than `tolerance.point`, or with the curves staying together in between, are merged.
Parameters whose point is within `tolerance.point` of an endpoint are snapped to exactly 0
or 1.

## 3. Planar graph

Each curve is cut at its hit parameters. Cut points go through a vertex pool that merges
points closer than `tolerance.point`, and the piece endpoints are moved onto the vertex
positions (adjacent handles move along, so tangents do not change).

Edges with the same pair of end vertices whose midpoints lie on each other are grouped as
**coincident**. A group is treated as one edge with a multiplicity per operand.

## 4. Classification

For every edge group the winding number of each operand is needed on both sides.

A ray is cast from the edge midpoint along its left normal and crossings with every edge
are counted, except the crossing at the midpoint itself. That gives the winding just left
of the edge. The right side differs only by the group's own contribution, so it follows
without a second ray and without choosing an offset distance.

Ray/curve crossings: the curve is moved into a frame where the ray is the positive x
axis, cut where `y'(t) = 0`, and each monotone piece counts with a half-open rule (it
crosses when one end is `<= 0` and the other `> 0`). Neighbouring curves compute a shared
vertex from identical coordinates, so a ray through a vertex is counted once.

| op           | result     |
| ------------ | ---------- |
| union        | `a \|\| b` |
| intersection | `a && b`   |
| difference   | `a && !b`  |
| xor          | `a !== b`  |

An edge is kept when the result differs on its two sides, reversed when the result is on
its right, so every output edge has the filled side on its left.

## 5. Rebuilding contours

Kept edges are directed, and every vertex has as many kept edges in as out. Starting from
any unused edge, follow edges until returning to it. At a vertex with several ways out,
take the first one reached turning clockwise from the incoming direction. With the
filled side on the left this traces the boundary of a single face, so two regions
touching at one point come out as two contours instead of a figure eight.
