/**
 * Absolute tolerances, in the same units as the input coordinates. The defaults assume
 * coordinates roughly in the 1..10^4 range (typical SVG/icon artwork).
 */
export interface Tolerances {
  /** Points closer than this become the same vertex of the planar graph. */
  point: number;
  /** Max distance between two curves for a refined intersection to be accepted. */
  intersection: number;
  /** Max distance between two curves along a stretch to treat them as coincident. */
  overlap: number;
}

export const defaultTolerances: Readonly<Tolerances> = {
  point: 1e-7,
  intersection: 1e-9,
  overlap: 1e-7,
};

export function resolveTolerances(t?: Partial<Tolerances>): Tolerances {
  return { ...defaultTolerances, ...t };
}
