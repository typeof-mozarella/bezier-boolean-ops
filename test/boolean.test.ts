import { describe, expect, it } from 'vitest';
import { union } from '../src/boolean.js';
import { area } from '../src/path.js';
import { rect } from '../src/shapes.js';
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
});
