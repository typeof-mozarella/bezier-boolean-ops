import { describe, expect, it } from "vitest";
import { evaluate } from "../src/cubic.js";
import { PathSyntaxError, parsePath, toPathData } from "../src/svg.js";

describe("parsePath", () => {
  it("parses absolute commands", () => {
    const p = parsePath("M0 0 L10 0 L10 10 L0 10 Z");
    expect(p).toHaveLength(1);
    expect(p[0]).toHaveLength(4);
    expect(p[0][2][3]).toEqual({ x: 0, y: 10 });
  });

  it("parses relative and shorthand commands", () => {
    const abs = parsePath("M0 0 H10 V10 H0 Z");
    const rel = parsePath("m0 0 h10 v10 h-10 z");
    expect(rel).toEqual(abs);
  });

  it("handles packed numbers", () => {
    const p = parsePath("M0,0L10-5l.5.5-1e1,0z");
    expect(p[0][1][3]).toEqual({ x: 10.5, y: -4.5 });
    expect(p[0][2][3]).toEqual({ x: 0.5, y: -4.5 });
  });

  it("treats extra pairs after M as lines", () => {
    const p = parsePath("M0 0 10 0 10 10z");
    expect(p[0]).toHaveLength(3);
  });

  it("elevates quadratics", () => {
    const [[c]] = parsePath("M0 0 Q5 10 10 0 Z");
    expect(evaluate(c, 0.5)).toEqual({ x: 5, y: 5 });
  });

  it("reflects control points for S and T", () => {
    const [[, s]] = parsePath("M0 0 C0 10 10 10 10 0 S20 -10 20 0 Z");
    expect(s[1]).toEqual({ x: 10, y: -10 });
    const [[, t]] = parsePath("M0 0 Q5 10 10 0 T20 0 Z");
    expect(evaluate(t, 0.5)).toEqual({ x: 15, y: -5 });
  });

  it("closes open subpaths and splits on M", () => {
    const p = parsePath("M0 0 L10 0 L10 10 M20 20 L30 20 L30 30");
    expect(p).toHaveLength(2);
    expect(p[0][2][3]).toEqual({ x: 0, y: 0 });
  });

  it("rejects arcs and junk", () => {
    expect(() => parsePath("M0 0 A5 5 0 0 1 10 0")).toThrow(PathSyntaxError);
    expect(() => parsePath("10 10")).toThrow(PathSyntaxError);
    expect(() => parsePath("M0 0 L10")).toThrow(PathSyntaxError);
  });

  it("rejects numbers after Z instead of looping forever", () => {
    expect(() => parsePath("M0 0 L10 0 L10 10 Z 5 5")).toThrow(PathSyntaxError);
  });
});

describe("toPathData", () => {
  it("writes lines as L and drops the closing one", () => {
    expect(toPathData(parsePath("M0 0 L10 0 L10 10 Z"))).toBe("M0 0L10 0L10 10Z");
  });

  it("round-trips curves", () => {
    const d = "M0 0C5 10 15 10 20 0L10 -5Z";
    expect(toPathData(parsePath(d))).toBe(d);
  });

  it("rounds to the requested precision", () => {
    const d = toPathData(parsePath("M0.123456 0 L1 0 L1 1 Z"), { precision: 2 });
    expect(d).toBe("M0.12 0L1 0L1 1Z");
  });
});
