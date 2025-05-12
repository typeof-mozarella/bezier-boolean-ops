# bezier-boolean-ops

Boolean operations (union, intersection, difference, xor) on closed paths made of cubic
Bezier curves. Work in progress.

```ts
import { parsePath, toPathData, union } from "bezier-boolean-ops";

const a = parsePath("M0 0 C 40 -20 80 20 100 0 V 60 H 0 Z");
const b = parsePath("M50 30 C 80 0 120 40 90 90 C 60 120 20 60 50 30 Z");
console.log(toPathData(union(a, b)));
```

What works so far:

- SVG path data in and out (`M L H V C S Q T Z`, absolute and relative; no arcs)
- curve/curve intersections (subdivision, then Newton)
- nonzero and evenodd fill rules, self-intersecting input
- shared and partly coincident edges
