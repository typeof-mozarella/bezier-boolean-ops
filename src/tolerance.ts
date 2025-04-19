/**
 * Absolute tolerances, in the same units as the input coordinates.
 */
export interface Tolerances {
  /** Points closer than this are the same point. */
  point: number;
  /** Subdivision stops when both pieces are smaller than this. */
  intersection: number;
}

export const defaultTolerances: Readonly<Tolerances> = {
  point: 1e-6,
  intersection: 1e-6
};

export function resolveTolerances(t?: Partial<Tolerances>): Tolerances {
  return { ...defaultTolerances, ...t };
}
