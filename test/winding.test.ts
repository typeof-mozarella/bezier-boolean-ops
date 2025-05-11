import { describe, expect, it } from "vitest";
import { parsePath } from "../src/svg.js";
import { contains, rayCrossings, windingNumber } from "../src/winding.js";
import { lineCubic } from "../src/cubic.js";

describe("windingNumber", () => {
  it("is +1 inside a positively oriented square, 0 outside", () => {
    const sq = parsePath("M0 0H10V10H0Z");
    expect(windingNumber(sq, { x: 5, y: 5 })).toBe(1);
    expect(windingNumber(sq, { x: 15, y: 5 })).toBe(0);
    expect(windingNumber(sq, { x: -5, y: 5 })).toBe(0);
  });

  it("counts a ray through a vertex once", () => {
    const diamond = parsePath("M0 -10 L10 0 L0 10 L-10 0 Z");
    expect(Math.abs(windingNumber(diamond, { x: 0, y: 0 }))).toBe(1);
    // ray from (-20, 0) passes through both side vertices
    expect(windingNumber(diamond, { x: -20, y: 0 })).toBe(0);
  });

  it("ignores a ray that only grazes a vertex", () => {
    const tri = parsePath("M0 0 L10 10 L20 0 Z");
    expect(windingNumber(tri, { x: -5, y: 10 })).toBe(0);
  });

  it("adds up overlapping contours", () => {
    const p = parsePath("M0 0H10V10H0ZM5 0H15V10H5Z");
    expect(windingNumber(p, { x: 7, y: 5 })).toBe(2);
  });
});

describe("fill rules", () => {
  const star = parsePath("M50 0 L79 90 L2 35 L98 35 L21 90 Z");
  it("nonzero fills the middle of a pentagram", () => {
    expect(contains(star, { x: 50, y: 50 }, "nonzero")).toBe(true);
  });
  it("evenodd leaves it empty", () => {
    expect(contains(star, { x: 50, y: 50 }, "evenodd")).toBe(false);
    expect(contains(star, { x: 50, y: 10 }, "evenodd")).toBe(true);
  });
});

describe("rayCrossings", () => {
  it("skips crossings closer than minS", () => {
    const l = lineCubic({ x: 1, y: -1 }, { x: 1, y: 1 });
    expect(rayCrossings(l, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(1);
    expect(rayCrossings(l, { x: 0, y: 0 }, { x: 1, y: 0 }, 2)).toBe(0);
  });
});
