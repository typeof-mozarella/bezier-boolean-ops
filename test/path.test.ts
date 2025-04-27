import { describe, expect, it } from 'vitest';
import { area, contourArea, reverseContour } from '../src/path.js';
import { circle, ellipse, rect } from '../src/shapes.js';
import { parsePath } from '../src/svg.js';
import { windingNumber } from '../src/winding.js';

describe('area', () => {
  it('is positive for the shape helpers', () => {
    expect(contourArea(rect(0, 0, 4, 5))).toBeCloseTo(20, 12);
    expect(contourArea(ellipse(0, 0, 4, 2))).toBeGreaterThan(0);
  });

  it('flips sign when reversed', () => {
    const c = circle(3, 4, 10);
    expect(contourArea(reverseContour(c))).toBeCloseTo(-contourArea(c), 12);
  });

  it('is close to pi r^2 for the cubic circle', () => {
    // the four-arc approximation bulges out by up to 0.027%
    expect(contourArea(circle(0, 0, 10)) / (Math.PI * 100)).toBeCloseTo(1, 3);
  });

  it('matches the winding number sign', () => {
    const p = parsePath('M0 0H10V10H0Z');
    expect(area(p)).toBeCloseTo(100, 12);
    expect(windingNumber(p, { x: 5, y: 5 })).toBe(1);
  });
});
