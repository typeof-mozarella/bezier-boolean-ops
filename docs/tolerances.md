# Tolerances

Three absolute distances, in the units of the input coordinates:

| name           | default | used for                                                          |
| -------------- | ------- | ----------------------------------------------------------------- |
| `point`        | `1e-7`  | points closer than this become one vertex; snapping hits to ends  |
| `intersection` | `1e-9`  | a refined intersection is accepted when the curves are this close |
| `overlap`      | `1e-7`  | two curves closer than this along a stretch are coincident        |

```ts
union(a, b, { tolerance: { point: 5e-4, overlap: 5e-4 } });
```

## Why these numbers

Coordinates are float64, about 16 significant digits. At 1000 one ulp is about 1e-13.
Newton converges to within a few ulps at a transversal crossing, so `intersection = 1e-9`
leaves some four orders of magnitude of room for coordinates up to 10^4, which covers
most SVG and icon work.

`point` has to be larger than the error of a refined hit, so that the two curve points of
one crossing (A(s) and B(u)) and hits of the same crossing found from neighbouring pieces
land on the same vertex. It also has to be small enough that two genuinely different
vertices are never merged. 1e-7 sits in between.

`overlap` decides when two curves are the same curve. Coincident edges written with the
same numbers agree to 1e-13 or so; 1e-7 only matters for input that went through some
arithmetic (transformed, offset, re-parsed).

## Tangencies are the soft spot

At a transversal crossing the location is pinned down to about the same precision as the
distance. At a tangency it is not: if the curvatures differ by `k`, the gap between the
curves grows like `k s^2 / 2` with the distance `s` from the contact, so every point with
`s < sqrt(2 * 1e-9 / k)` looks like a hit. For two circles of radius 3 and 4 touching
from inside that is about 1.5e-4 along the curve, three orders of magnitude more than
`point`.

Two things keep this harmless:

- hits of one curve pair where the curves stay within `overlap` of each other in between
  are merged into one, so a tangency produces one vertex, not a cluster;
- endpoints touching the other curve are added as exact hits, and win the merge. Contacts
  at a shared vertex (very common: circles drawn from their extreme points) then land
  exactly on that vertex instead of 1.004e-7 next to it, which once left a dangling
  sliver edge.

## When to change them

- **Very large or very small coordinates.** The defaults are absolute. For coordinates
  around 10^6, multiply all three by 1000 (or scale the input down and the result back
  up).
- **Input rounded to a few decimals that is supposed to share edges.** Two paths written
  with 3 decimals may disagree by 5e-4 on what should be one edge. Raise `overlap` and
  `point` to about half the rounding step, otherwise the "shared" edge becomes two edges
  a hair apart with a sliver between them.
- **Never** make `point` smaller than `intersection`; this throws a `RangeError`, as do
  zero, negative and non-finite values.

Two squares meant to touch but 4e-4 apart:

```ts
const a = [rect(0, 0, 10, 10)];
const b = [rect(10.0004, 0, 10, 10)];
union(a, b); // two contours with a 4e-4 gap
union(a, b, { tolerance: { point: 5e-4, overlap: 5e-4 } }); // one contour
```

## Numeric edge cases met so far

Each of these is in `test/fixtures/` or in the unit tests:

- **Lines with retracted handles** (`C p0 p0 p0 p3`): straight but paced as `t^3`.
  Subdivision now checks that the inner control points sit near 1/3 and 2/3 of the chord,
  not just that they are on it.
- **Very flat curves crossing several times** (y within 0.003 over a length of 100): flat
  enough to look like single chords, which only cross once. Same fix.
- **Needles**, curves that go out and come straight back: their overlap with whatever they
  lie on ends at the turning point. Splitting all input at x/y extrema makes every overlap
  end at an endpoint.
- **Handles sitting on an endpoint** made `B'(t)` vanish at the end and stalled the
  Newton-based closest point search; it is a golden-section search now.
