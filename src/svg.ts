import { lineCubic } from './cubic.js';
import type { Point } from './geom.js';
import type { Contour, Path } from './path.js';

const TOKEN = /([MLCZmlcz])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;

/**
 * Parses SVG path data into closed cubic contours. Lines become degenerate cubics.
 * Every subpath is treated as closed, as it would be when filled.
 * TODO relative commands, H/V, Q
 */
export function parsePath(d: string): Path {
  const tokens: Array<string | number> = [];
  for (const m of d.matchAll(TOKEN)) tokens.push(m[1] ?? Number(m[2]));

  const path: Path = [];
  let contour: Contour = [];
  let start: Point = { x: 0, y: 0 };
  let cur: Point = { x: 0, y: 0 };
  let cmd = '';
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
    if (typeof t !== 'number') throw new Error(`expected a number after ${cmd}`);
    return t;
  };
  const pt = (): Point => ({ x: num(), y: num() });

  while (i < tokens.length) {
    const t = tokens[i];
    if (typeof t === 'string') {
      cmd = t;
      i++;
    }
    switch (cmd) {
      case 'M':
        finish();
        cur = start = pt();
        cmd = 'L';
        break;
      case 'L': {
        const p = pt();
        contour.push(lineCubic(cur, p));
        cur = p;
        break;
      }
      case 'C': {
        const p1 = pt();
        const p2 = pt();
        const p3 = pt();
        contour.push([cur, p1, p2, p3]);
        cur = p3;
        break;
      }
      case 'Z':
      case 'z':
        finish();
        cur = start;
        break;
      default:
        throw new Error(`unsupported command ${cmd}`);
    }
  }
  finish();
  return path;
}
