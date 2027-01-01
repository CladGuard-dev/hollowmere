// The opened-out first village: what breaks up the box outlines of its houses. Both the generator (which makes
// the ground under an extension solid) and the client (which draws it) read this.

/** Extensions built against a house: [x0, y0, x1, y1] as offsets from the village centre, the house's place in
    the village's own order, and what it is. */
export const HOLLOWMERE_ANNEXES: readonly (readonly [number, number, number, number, number, 'wing' | 'shed' | 'lean'])[] = [
  [-4, -12, -3, -10, 0, 'shed'],   // bank's store
  [14, -11, 14, -8, 1, 'lean'],    // shop
  [-14, 8, -14, 11, 2, 'lean'],    // smithy's fuel
  [11, 12, 13, 13, 3, 'wing'],     // elder
  [-22, -3, -20, -2, 4, 'wing'],   // inn
  [-11, 16, -11, 19, 5, 'lean'],   // house, south
  [23, -6, 23, -3, 7, 'shed'],     // house, east
];

/** How high each house's walls stand, in the same order, so that the roofs do not all line up. */
export const HOLLOWMERE_HEIGHTS: readonly number[] = [2.5, 2.15, 1.9, 2.0, 2.75, 1.72, 1.85, 2.3];
