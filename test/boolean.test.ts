import { describe, expect, it } from 'vitest';
import { difference, intersection, union, xor } from '../src/boolean.js';
import { area } from '../src/path.js';
import { circle, rect } from '../src/shapes.js';
import { toPathData } from '../src/svg.js';

const sqA = [rect(0, 0, 10, 10)];
const sqB = [rect(5, 5, 10, 10)];

describe('overlapping squares', () => {
  it('union', () => {
    const r = union(sqA, sqB);
    expect(r).toHaveLength(1);
    expect(area(r)).toBeCloseTo(175, 9);
    expect(toPathData(r)).toBe('M0 0L10 0L10 5L15 5L15 15L5 15L5 10L0 10Z');
  });
  it('intersection', () => {
    expect(area(intersection(sqA, sqB))).toBeCloseTo(25, 9);
  });
  it('difference', () => {
    expect(area(difference(sqA, sqB))).toBeCloseTo(75, 9);
    expect(area(difference(sqB, sqA))).toBeCloseTo(75, 9);
  });
  it('xor', () => {
    // TODO: comes out as one contour pinched at the two crossings
    expect(area(xor(sqA, sqB))).toBeCloseTo(150, 9);
  });
});

describe('circles', () => {
  const a = [circle(0, 0, 10)];
  const b = [circle(10, 0, 10)];

  it('inclusion-exclusion holds', () => {
    const u = area(union(a, b));
    const i = area(intersection(a, b));
    expect(u + i).toBeCloseTo(area(a) + area(b), 9);
    expect(area(xor(a, b))).toBeCloseTo(u - i, 9);
    expect(area(difference(a, b))).toBeCloseTo(area(a) - i, 9);
  });

  it('touching circles stay two contours', () => {
    const r = union(a, [circle(20, 0, 10)]);
    expect(r).toHaveLength(2);
  });
});
