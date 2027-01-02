// The Grim Reaper's Scythe, which only an admin carries. It stands along +y with the leading hand at the origin, like
// every other weapon, and it is far bigger than any of them: taller than its bearer, with a blade as long as a man.
import { STEEL, EDGE, WRAP, loft, bevel, faceZ } from './forge.js';
import { pack, GLOW } from '../kit.js';

const WOOD = 0x241a16, BONE = 0xc9bd9c, IRON = 0x2a2c30, STEEL_DARK = 0x2a2f38, STEEL_PALE = 0xaeb9c2, SOUL = 0x7dffb0;

export function scytheGeo() {
  const P = pack([0, 0, 0], 0.07);
  // the snath: a crooked black haft
  P.tube([[0.02, -0.78, 0, 0.03], [-0.035, -0.3, 0, 0.036], [0.01, 0.2, 0, 0.038], [0.055, 0.75, 0, 0.038], [0.02, 1.25, 0, 0.042], [-0.01, 1.55, 0, 0.044]], 8, WOOD, WRAP);
  // grip wraps for both hands, and iron bands up its length
  for (let i = 0; i < 12; i++) loft(P, [[-0.3 + i * 0.032, 0.046], [-0.283 + i * 0.032, 0.044]], 0x4a1c18, WRAP, 6);
  for (const [y, x] of [[-0.72, 0.014], [0.35, 0.025], [0.75, 0.055], [1.16, 0.03]]) P.tube([[x, y - 0.025, 0, 0.056], [x, y + 0.025, 0, 0.056]], 8, IRON, STEEL);
  // a spike at the foot
  P.tube([[0.018, -0.78, 0, 0.04], [0.035, -0.98, 0, 0.004]], 6, STEEL_DARK, EDGE);
  // the socket, and a skull bound to it with a light behind its eyes
  P.tube([[-0.005, 1.42, 0, 0.068], [-0.01, 1.62, 0, 0.06]], 8, IRON, STEEL, { capA: true, capB: true });
  P.lump([0, 1.5, 0.062], 0.085, 0.095, 0.07, BONE, [0.8, 0, 0.1], 0.08, 3);
  P.box(0.07, 0.04, 0.05, [0, 1.405, 0.085], BONE, [0.8, 0, 0.1]);
  for (const s of [-1, 1]) P.lump([s * 0.033, 1.505, 0.128], 0.022, 0.024, 0.014, SOUL, GLOW(2.6), 0, 1);
  // the blade: swept out and down from the socket, edge underneath
  bevel(P, [[-0.02, 1.68], [0.34, 1.76], [0.72, 1.68], [1.05, 1.46], [1.24, 1.14], [1.3, 0.8],
    [1.14, 1.06], [0.94, 1.26], [0.66, 1.4], [0.36, 1.45], [0.14, 1.41], [0.0, 1.46]], faceZ(0, 0, 0), 0.036, { face: STEEL_DARK, edge: STEEL_PALE, rim: 0.003, inset: 0.28, centre: [0.5, 1.56] });
  // a ridge along the spine, and hooks standing off it
  P.tube([[0.0, 1.66, 0, 0.026], [0.34, 1.74, 0, 0.022], [0.72, 1.66, 0, 0.018], [1.04, 1.45, 0, 0.012], [1.22, 1.14, 0, 0.006]], 5, IRON, STEEL);
  for (const [x, y, dx, dy] of [[0.24, 1.75, -0.1, 0.17], [0.52, 1.72, -0.07, 0.14], [0.8, 1.61, -0.04, 0.11]]) P.tube([[x, y, 0, 0.026], [x + dx, y + dy, 0, 0.003]], 4, STEEL_DARK, EDGE);
  // the counter-spike behind
  P.tube([[-0.03, 1.56, 0, 0.045], [-0.22, 1.6, 0, 0.026], [-0.36, 1.46, 0, 0.003]], 6, STEEL_DARK, EDGE);
  // a thread of soul-light down both faces of the blade
  for (const z of [-1, 1]) P.tube([[0.1, 1.54, z * 0.026, 0.009], [0.42, 1.58, z * 0.026, 0.008], [0.74, 1.51, z * 0.024, 0.007], [1.02, 1.33, z * 0.02, 0.005], [1.18, 1.08, z * 0.016, 0.002]], 4, SOUL, GLOW(2.4), { capA: false, capB: false });
  const g = P.build();
  g.scale(1.15, 1.15, 1.15); // bigger again than a man can rightly carry
  g.computeBoundingSphere();
  return g;
}
