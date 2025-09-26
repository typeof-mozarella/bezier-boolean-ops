# Changelog

## Unreleased

### Fixed

- `parsePath` looped forever on a number directly after `Z`; it now throws
  `PathSyntaxError`

### Changed

- dependencies: vite 6.3.6, eslint 9.35, typescript-eslint 8.43, fast-check 4.3

## 0.3.0 - 2025-08-28

### Added

- pictures in the readme and docs, rendered by the library (`npm run render`)
- `mapPath`, `translate`; `selfIntersection` and `findOverlap` are exported
- tolerances are validated (`RangeError` for non-positive values, or `point` smaller
  than `intersection`)
- sandbox: copy the result path
- limitations section in the readme

### Changed

- TypeScript 5.9, stricter compiler options

## 0.2.1 - 2025-07-27

### Added

- `join` option (default on): consecutive pieces of one input segment are put back
  together, so curves that were not crossed come out unchanged
- sandbox: join toggle, warnings panel
- CI workflow

### Changed

- vertex pool uses a grid instead of a linear scan

### Fixed

- contours thinner than about twice the overlap tolerance are dropped instead of being
  returned as near-zero slivers
- pieces of one segment split across the start of a contour were not joined

## 0.2.0 - 2025-06-28

Mostly robustness, driven by property tests.

### Added

- property tests against polygon-clipping, and a scribble test (arbitrary
  self-intersecting contours, both fill rules) checked against the input windings
- regression corpus in `test/fixtures/`, also listed as sandbox presets
- `warnings` in `booleanTrace` (open chains are closed with a line and reported)
- `docs/algorithm.md`, `docs/tolerances.md`
- coverage report (`npm run coverage`)

### Changed

- input curves are split at their x/y extrema, not only at self-intersections
- subdivision stops when pieces follow their chord evenly (chord deviation), not when
  they are merely flat
- closest-point search uses a golden-section search instead of Newton

### Fixed

- curves that double back on themselves (needles) overlapping other curves
- missed crossings on lines written with retracted handles, and on very flat curves
  crossing several times
- coincident curves crossed by a third curve could be cut at different points
- tangency at a shared vertex could leave a second vertex 1e-7 away and an open chain

## 0.1.0 - 2025-05-31

First version that is useful for something.

### Added

- `union`, `intersection`, `difference`, `xor` and `booleanOp` on closed paths of cubic
  Bezier segments
- `simplify(path, fillRule)` to resolve self-intersections of a single path
- `booleanTrace` with intersections, edges, winding numbers and kept/dropped flags
- nonzero and evenodd fill rules, also per operand
- SVG path data in (`M L H V C S Q T Z`, absolute and relative) and out
- curve/curve intersection: subdivision to flat pieces, Newton on the squared distance
- curves crossing themselves are split at the loop
- shared and partly coincident edges
- `rect`, `circle`, `ellipse`, `polygon` helpers
- debug sandbox (`npm run sandbox`)
