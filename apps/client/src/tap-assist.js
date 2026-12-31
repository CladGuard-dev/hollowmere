/*
 * Forgiving aim. Small creatures, townsfolk, fishing spots, doors and tree trunks are hard to hit with a
 * thumb, so a tap that lands on nothing of use goes to the nearest of them on screen, if one is close.
 */

/** How far off a tap may be, in screen pixels, for a finger and for a mouse. */
export const REACH = { touch: 28, mouse: 10 };

/** Object types a tap is worth snapping to, with the heights (in tiles) a player aims at. */
export const AIM = {
  tree: [0.4, 1.2, 2], rock: [0.35], spot: [0.1], flax: [0.4], patch: [0.1],
  npc: [0.3, 0.8, 1.3], fire: [0.3], range: [0.5], furnace: [0.6], anvil: [0.4], loom: [0.7], altar: [0.6], shrine: [0.8],
  vigil: [0.4, 0.9], cru: [0.3, 0.8], vault: [0.5, 1.2], cvy: [0.4, 1.1], bones: [0.4, 0.7], fw: [0.3, 0.9, 1.6], chest: [0.35], booth: [0.8], board: [1], hearth: [0.4], gate: [0.5, 1.2], dummy: [0.8],
};
export const DOOR_AIM = [0.5, 1.2];

/** The reach at a camera distance: zoomed out, everything is closer together on screen. */
export const reachAt = (finger, dist) => (finger ? REACH.touch : REACH.mouse) * Math.min(1, 10.5 / dist);

/** The candidate with a point nearest (x, y) on screen, within `reach`; each is {points: [[x, y] | null]}. */
export function nearestOnScreen(x, y, candidates, reach) {
  let best = null, far = reach;
  for (const c of candidates)
    for (const p of c.points) {
      if (!p) continue;
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d <= far) (far = d), (best = c);
    }
  return best;
}
