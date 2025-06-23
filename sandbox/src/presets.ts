import { circle, ellipse, rect, reverseContour, toPathData } from "../../src/index.js";
import type { FillRule } from "../../src/index.js";

export interface Preset {
  name: string;
  a: string;
  b: string;
  fillRule?: FillRule;
  note?: string;
}

const d = (...contours: Parameters<typeof toPathData>[0]) => toPathData(contours);

const builtIn: Preset[] = [
  {
    name: "pentagram",
    a: "M50 0L79 90L2 35H98L21 90Z",
    b: "M40 40H60V60H40Z",
    fillRule: "evenodd",
    note: "The middle has winding 2: filled under nonzero, empty under evenodd.",
  },
  { name: "two circles", a: d(circle(0, 0, 40)), b: d(circle(45, 10, 35)) },
  { name: "squares", a: d(rect(0, 0, 60, 60)), b: d(rect(30, 30, 60, 60)) },
  {
    name: "ring and ellipse",
    a: d(circle(0, 0, 50), reverseContour(circle(0, 0, 25))),
    b: d(ellipse(40, 0, 20, 60)),
  },
  {
    name: "wave",
    a: "M0 0C20 -40 40 40 60 0S100 -40 120 0V40H0Z",
    b: "M0 10C30 50 90 -30 120 10V-30H0Z",
  },
];

const fixtureModules = import.meta.glob<{ default: Preset }>("../../test/fixtures/*.json", {
  eager: true,
});

const fixtures: Preset[] = Object.values(fixtureModules).map((m) => ({
  ...m.default,
  name: `fixture: ${m.default.name}`,
}));

export const presets: Preset[] = [...builtIn, ...fixtures];
