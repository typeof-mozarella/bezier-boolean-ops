// Renders the pictures in README.md and docs/ with the library itself.
// Run `npm run build` first (or use `npm run render`).
import { mkdirSync, writeFileSync } from "node:fs";
import {
  booleanTrace,
  circle,
  ellipse,
  mapPath,
  parsePath,
  pathBounds,
  rect,
  simplify,
  toPathData,
} from "../dist/index.js";

const out = new URL("../docs/img/", import.meta.url);
mkdirSync(out, { recursive: true });

const COLORS = { A: "#2563eb", B: "#ea580c", AB: "#7c3aed", result: "#16a34a" };
const FONT = 'font-family="system-ui, sans-serif"';

const rotate = (deg) => {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return (p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
};

const d = (path) => toPathData(path, { precision: 3 });

function frame(paths, pad) {
  const b = pathBounds(paths.flat());
  return {
    x: b.minX - pad,
    y: b.minY - pad,
    w: b.maxX - b.minX + 2 * pad,
    h: b.maxY - b.minY + 2 * pad,
  };
}

function svg(width, height, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n<rect width="100%" height="100%" fill="#fff"/>\n${body}\n</svg>\n`;
}

/** One panel: inputs dashed, result filled, title underneath. */
function panel(a, b, result, title, x, size, view) {
  const k = size / Math.max(view.w, view.h);
  const t = `translate(${x} 0) scale(${k}) translate(${-view.x} ${-view.y})`;
  const sw = 1.5 / k;
  return `<g transform="${t}">
  <path d="${d(result)}" fill="${COLORS.result}" fill-opacity="0.35" stroke="${COLORS.result}" stroke-width="${sw}"/>
  <path d="${d(a)}" fill="none" stroke="${COLORS.A}" stroke-width="${sw}" stroke-dasharray="${4 / k} ${3 / k}"/>
  <path d="${d(b)}" fill="none" stroke="${COLORS.B}" stroke-width="${sw}" stroke-dasharray="${4 / k} ${3 / k}"/>
</g>
<text x="${x + size / 2}" y="${view.h * k + 18}" text-anchor="middle" font-size="14" ${FONT}>${title}</text>`;
}

function opsPicture(name, a, b, options = {}) {
  const size = 180;
  const gap = 20;
  const view = frame([a, b], 8);
  const height = (view.h * size) / Math.max(view.w, view.h);
  const ops = ["union", "intersection", "difference", "xor"];
  const body = ops
    .map((op, i) =>
      panel(a, b, booleanTrace(op, a, b, options).result, op, i * (size + gap), size, view),
    )
    .join("\n");
  writeFileSync(new URL(name, out), svg(4 * size + 3 * gap, Math.ceil(height + 28), body));
}

// hero: a circle and a tilted ellipse
const A = [circle(0, 0, 45)];
const B = mapPath([ellipse(0, 0, 75, 26)], (p) => {
  const q = rotate(-30)(p);
  return { x: q.x + 40, y: q.y + 20 };
});
opsPicture("ops.svg", A, B);

// curves with coincident edges and a tangency
const wave = parsePath("M0 0C20 -40 40 40 60 0S100 -40 120 0V40H0Z");
const lid = parsePath("M0 0C20 -40 40 40 60 0S100 -40 120 0V-30H0Z");
opsPicture("shared-edges.svg", wave, [...lid, rect(40, 10, 40, 40)]);

// what the sandbox shows: edges kept/dropped, intersections, winding labels
{
  const a = [circle(0, 0, 40)];
  const b = [rect(10, -25, 60, 50)];
  const t = booleanTrace("difference", a, b, { join: false });
  const view = frame([a, b], 14);
  const size = 420;
  const k = size / Math.max(view.w, view.h);
  const P = (p) => ({ x: (p.x - view.x) * k, y: (p.y - view.y) * k });
  const parts = [];
  parts.push(`<path d="${d(mapPath(t.result, P))}" fill="${COLORS.result}" fill-opacity="0.25"/>`);
  for (const e of t.edges) {
    const c = e.curve.map(P);
    const color = COLORS[e.owner];
    const dash = e.kept ? "" : ` stroke-dasharray="5 4"`;
    parts.push(
      `<path d="M${c[0].x.toFixed(2)} ${c[0].y.toFixed(2)}C${c
        .slice(1)
        .map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
        .join(" ")}" fill="none" stroke="${color}" stroke-width="${e.kept ? 2.5 : 1.2}"${dash}/>`,
    );
    // winding labels on both sides of the edge midpoint
    const m = {
      x: 0.125 * (c[0].x + 3 * c[1].x + 3 * c[2].x + c[3].x),
      y: 0.125 * (c[0].y + 3 * c[1].y + 3 * c[2].y + c[3].y),
    };
    const tx = c[3].x + c[2].x - c[1].x - c[0].x;
    const ty = c[3].y + c[2].y - c[1].y - c[0].y;
    const l = Math.hypot(tx, ty) || 1;
    const n = { x: -ty / l, y: tx / l };
    for (const [side, sgn] of [
      [0, 1],
      [1, -1],
    ]) {
      parts.push(
        `<text x="${(m.x + sgn * n.x * 14).toFixed(1)}" y="${(m.y + sgn * n.y * 14 + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="#334155" ${FONT}>${e.winding.a[side]}/${e.winding.b[side]}</text>`,
      );
    }
  }
  for (const x of t.intersections) {
    const p = P(x.point);
    parts.push(
      `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="5" fill="none" stroke="#dc2626" stroke-width="1.5"/>`,
    );
  }
  writeFileSync(new URL("trace.svg", out), svg(size, Math.ceil(view.h * k), parts.join("\n")));
}

// fill rules on a self-intersecting star
{
  const star = parsePath("M50 0L79 90L2 35H98L21 90Z");
  const size = 180;
  const view = frame([star], 6);
  const k = size / Math.max(view.w, view.h);
  const body = ["nonzero", "evenodd"]
    .map((rule, i) => {
      const x = i * (size + 20);
      const r = simplify(star, rule);
      return `<g transform="translate(${x} 0) scale(${k}) translate(${-view.x} ${-view.y})">
  <path d="${d(r)}" fill="${COLORS.result}" fill-opacity="0.35" stroke="${COLORS.result}" stroke-width="${1.5 / k}"/>
  <path d="${d(star)}" fill="none" stroke="${COLORS.A}" stroke-width="${1 / k}" stroke-dasharray="${4 / k} ${3 / k}"/>
</g>
<text x="${x + size / 2}" y="${size + 18}" text-anchor="middle" font-size="14" ${FONT}>simplify(star, "${rule}")</text>`;
    })
    .join("\n");
  writeFileSync(new URL("fill-rules.svg", out), svg(2 * size + 20, size + 28, body));
}

console.log("wrote docs/img/*.svg");
