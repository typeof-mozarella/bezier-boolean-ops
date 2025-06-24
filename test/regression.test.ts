import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type BooleanOp, booleanTrace } from "../src/boolean/index.js";
import { type FillRule, area, pathBounds } from "../src/path.js";
import { parsePath } from "../src/svg.js";
import { contains, windingNumber } from "../src/winding.js";
import { distanceToOutline } from "./reference.js";

interface Fixture {
  name: string;
  note?: string;
  a: string;
  b: string;
  fillRule?: FillRule;
  expect: Partial<Record<BooleanOp, { area: number; contours: number }>>;
}

const dir = new URL("./fixtures/", import.meta.url);
const fixtures = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), "utf8")) as Fixture] as const);

const OPS: Record<BooleanOp, (a: boolean, b: boolean) => boolean> = {
  union: (a, b) => a || b,
  intersection: (a, b) => a && b,
  difference: (a, b) => a && !b,
  xor: (a, b) => a !== b,
};

describe.each(fixtures)("%s", (_file, fx) => {
  const a = parsePath(fx.a);
  const b = parsePath(fx.b);
  const rule = fx.fillRule ?? "nonzero";

  it.each(Object.entries(fx.expect) as Array<[BooleanOp, { area: number; contours: number }]>)(
    "%s",
    (op, want) => {
      const t = booleanTrace(op, a, b, { fillRule: rule });
      expect(t.warnings).toEqual([]);
      expect(area(t.result)).toBeCloseTo(want.area, 6);
      expect(t.result).toHaveLength(want.contours);

      const box = pathBounds([...a, ...b]);
      const w = box.maxX - box.minX;
      const h = box.maxY - box.minY;
      for (let i = 0; i < 200; i++) {
        const p = {
          x: box.minX + ((i * 0.7548776) % 1) * w,
          y: box.minY + ((i * 0.5698403) % 1) * h,
        };
        if (Math.min(distanceToOutline(a, p), distanceToOutline(b, p)) < 1e-3 * Math.max(w, h))
          continue;
        const inside = OPS[op](contains(a, p, rule), contains(b, p, rule));
        expect(windingNumber(t.result, p)).toBe(inside ? 1 : 0);
      }
    },
  );
});
