# Changelog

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
