import { type Cubic, isLineLike, lineCubic, quadCubic } from "./cubic.js";
import type { Point } from "./geom.js";
import type { Contour, Path } from "./path.js";

const TOKEN = /([MmLlHhVvCcSsQqTtZzAa])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;

export class PathSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PathSyntaxError";
  }
}

/**
 * Parses SVG path data into closed cubic contours. Lines become degenerate cubics and
 * quadratics are elevated exactly. Every subpath is treated as closed, as it would be
 * when filled. Arcs are not supported.
 */
export function parsePath(d: string): Path {
  const tokens: Array<string | number> = [];
  for (const m of d.matchAll(TOKEN)) tokens.push(m[1] ?? Number(m[2]));

  const path: Path = [];
  let contour: Contour = [];
  let start: Point = { x: 0, y: 0 };
  let cur: Point = { x: 0, y: 0 };
  let lastCubicCtrl: Point | null = null;
  let lastQuadCtrl: Point | null = null;
  let cmd = "";
  let i = 0;

  const finish = () => {
    if (contour.length > 0) {
      if (cur.x !== start.x || cur.y !== start.y) contour.push(lineCubic(cur, start));
      path.push(contour);
    }
    contour = [];
  };
  const num = (): number => {
    const t = tokens[i++];
    if (typeof t !== "number") throw new PathSyntaxError(`expected a number after "${cmd}"`);
    return t;
  };
  const pt = (rel: boolean): Point => {
    const x = num();
    const y = num();
    return rel ? { x: cur.x + x, y: cur.y + y } : { x, y };
  };
  const push = (c: Cubic) => {
    contour.push(c);
    cur = c[3];
  };

  while (i < tokens.length) {
    const t = tokens[i];
    if (typeof t === "string") {
      cmd = t;
      i++;
    } else if (cmd === "" || cmd === "Z" || cmd === "z") {
      throw new PathSyntaxError(`unexpected number ${t}`);
    }
    const rel = cmd === cmd.toLowerCase();
    let cubicCtrl: Point | null = null;
    let quadCtrl: Point | null = null;
    switch (cmd.toUpperCase()) {
      case "M": {
        finish();
        cur = start = pt(rel);
        // further coordinate pairs are implicit linetos
        cmd = rel ? "l" : "L";
        break;
      }
      case "L":
        push(lineCubic(cur, pt(rel)));
        break;
      case "H": {
        const x = num();
        push(lineCubic(cur, { x: rel ? cur.x + x : x, y: cur.y }));
        break;
      }
      case "V": {
        const y = num();
        push(lineCubic(cur, { x: cur.x, y: rel ? cur.y + y : y }));
        break;
      }
      case "C": {
        const p1 = pt(rel);
        const p2 = pt(rel);
        const p3 = pt(rel);
        push([cur, p1, p2, p3]);
        cubicCtrl = p2;
        break;
      }
      case "S": {
        const p1: Point = lastCubicCtrl
          ? { x: 2 * cur.x - lastCubicCtrl.x, y: 2 * cur.y - lastCubicCtrl.y }
          : cur;
        const p2 = pt(rel);
        const p3 = pt(rel);
        push([cur, p1, p2, p3]);
        cubicCtrl = p2;
        break;
      }
      case "Q": {
        const q = pt(rel);
        const p = pt(rel);
        push(quadCubic(cur, q, p));
        quadCtrl = q;
        break;
      }
      case "T": {
        const q: Point = lastQuadCtrl
          ? { x: 2 * cur.x - lastQuadCtrl.x, y: 2 * cur.y - lastQuadCtrl.y }
          : cur;
        push(quadCubic(cur, q, pt(rel)));
        quadCtrl = q;
        break;
      }
      case "Z":
        finish();
        cur = start;
        break;
      case "A":
        throw new PathSyntaxError("arc commands are not supported, convert them to curves first");
      default:
        throw new PathSyntaxError(`unknown command "${cmd}"`);
    }
    lastCubicCtrl = cubicCtrl;
    lastQuadCtrl = quadCtrl;
  }
  finish();
  return path;
}

export interface FormatOptions {
  /** Decimal places. Default 6. */
  precision?: number;
}

function fmt(v: number, precision: number): string {
  const s = Number(v.toFixed(precision)).toString();
  return s === "-0" ? "0" : s;
}

/** Serialises a path as SVG path data. Straight segments are written as L. */
export function toPathData(path: Path, options: FormatOptions = {}): string {
  const p = options.precision ?? 6;
  const xy = (q: Point) => `${fmt(q.x, p)} ${fmt(q.y, p)}`;
  const parts: string[] = [];
  for (const contour of path) {
    if (contour.length === 0) continue;
    parts.push(`M${xy(contour[0][0])}`);
    contour.forEach((c, i) => {
      const line = isLineLike(c, 1e-9);
      // the closing line is implied by Z
      if (line && i === contour.length - 1) return;
      parts.push(line ? `L${xy(c[3])}` : `C${xy(c[1])} ${xy(c[2])} ${xy(c[3])}`);
    });
    parts.push("Z");
  }
  return parts.join("");
}
