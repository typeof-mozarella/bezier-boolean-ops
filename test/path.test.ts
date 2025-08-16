import { describe, expect, it } from "vitest";
import {
  area,
  contourArea,
  mapPath,
  pathBounds,
  polygon,
  reverseContour,
  translate,
} from "../src/path.js";
import { circle, ellipse, rect } from "../src/shapes.js";
import { parsePath } from "../src/svg.js";
import { windingNumber } from "../src/winding.js";

describe("area", () => {
  it("is positive for the shape helpers", () => {
    expect(contourArea(rect(0, 0, 4, 5))).toBeCloseTo(20, 12);
    expect(contourArea(ellipse(0, 0, 4, 2))).toBeGreaterThan(0);
  });

  it("flips sign when reversed", () => {
    const c = circle(3, 4, 10);
    expect(contourArea(reverseContour(c))).toBeCloseTo(-contourArea(c), 12);
  });

  it("is close to pi r^2 for the cubic circle", () => {
    // the four-arc approximation bulges out by up to 0.027%
    expect(contourArea(circle(0, 0, 10)) / (Math.PI * 100)).toBeCloseTo(1, 3);
  });

  it("matches the winding number sign", () => {
    const p = parsePath("M0 0H10V10H0Z");
    expect(area(p)).toBeCloseTo(100, 12);
    expect(windingNumber(p, { x: 5, y: 5 })).toBe(1);
  });

  it("does not depend on where the shape is", () => {
    const p = [
      polygon([
        { x: 0, y: 0 },
        { x: 3, y: 0 },
        { x: 0, y: 4 },
      ]),
    ];
    expect(area(translate(p, 1e6, -1e6))).toBeCloseTo(area(p), 6);
  });
});

describe("transforms and bounds", () => {
  it("mapPath applies to every control point", () => {
    const p = mapPath([rect(0, 0, 1, 1)], (q) => ({ x: q.x * 2, y: q.y * 3 }));
    expect(pathBounds(p)).toEqual({ minX: 0, minY: 0, maxX: 2, maxY: 3 });
  });

  it("bounds are tight for curves", () => {
    const b = pathBounds([circle(0, 0, 10)]);
    expect(b.maxX).toBeCloseTo(10, 12);
    expect(b.minY).toBeCloseTo(-10, 12);
  });
});
