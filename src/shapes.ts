import type { Cubic } from "./cubic.js";
import type { Contour } from "./path.js";
import { polygon } from "./path.js";

// Handle length for a quarter circle; radial error about 0.027%.
const KAPPA = 0.5522847498307936;

export function rect(x: number, y: number, w: number, h: number): Contour {
  return polygon([
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ]);
}

export function ellipse(cx: number, cy: number, rx: number, ry: number): Contour {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  const q: Cubic[] = [
    [
      { x: cx + rx, y: cy },
      { x: cx + rx, y: cy + ky },
      { x: cx + kx, y: cy + ry },
      { x: cx, y: cy + ry },
    ],
    [
      { x: cx, y: cy + ry },
      { x: cx - kx, y: cy + ry },
      { x: cx - rx, y: cy + ky },
      { x: cx - rx, y: cy },
    ],
    [
      { x: cx - rx, y: cy },
      { x: cx - rx, y: cy - ky },
      { x: cx - kx, y: cy - ry },
      { x: cx, y: cy - ry },
    ],
    [
      { x: cx, y: cy - ry },
      { x: cx + kx, y: cy - ry },
      { x: cx + rx, y: cy - ky },
      { x: cx + rx, y: cy },
    ],
  ];
  return q;
}

export function circle(cx: number, cy: number, r: number): Contour {
  return ellipse(cx, cy, r, r);
}
