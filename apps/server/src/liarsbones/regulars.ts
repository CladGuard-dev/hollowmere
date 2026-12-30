// How a tavern regular plays. It is given only what a player at the table would know: its own dice, how many
// dice are in play and the last claim. It never sees another cup.
import { BONES_FACES, bonesCount, bonesRaises, type BonesBid, type BonesRegular } from '@hollowmere/shared';

/** The chance that at least `need` of `n` unseen dice count, each counting one time in three (the face or a skull). */
export function chance(need: number, n: number): number {
  if (need <= 0) return 1;
  if (need > n) return 0;
  let p = 0, term = (2 / 3) ** n;
  for (let k = 0; k <= n; k++) {
    if (k >= need) p += term;
    term *= ((n - k) / (k + 1)) * 0.5;
  }
  return Math.min(1, p);
}

export function regularMove(who: BonesRegular, own: readonly number[], total: number, bid: BonesBid | null, rand: () => number): BonesBid | 'call' {
  const unseen = total - own.length;
  const odds = (b: BonesBid) => chance(b.q - bonesCount(own, b.f), unseen);
  // the cheapest raise on each face
  const raises = BONES_FACES.map((f) => ({ f: f as number, q: !bid ? 1 : f > bid.f ? bid.q : bid.q + 1 })).filter((b) => b.q <= total && bonesRaises(b, bid));
  if (!bid) {
    // open near what is likely, on a face it holds, or now and then on one it does not
    const face = rand() < who.bluff ? BONES_FACES[Math.floor(rand() * BONES_FACES.length)]! : [...BONES_FACES].sort((a, b) => bonesCount(own, b) - bonesCount(own, a) || b - a)[0]!;
    return { q: Math.max(1, Math.floor(bonesCount(own, face) + unseen / 3 - 0.5 - rand())), f: face };
  }
  const standing = odds(bid);
  const best = raises.map((b) => ({ ...b, p: odds(b) })).sort((a, b) => b.p - a.p || bonesCount(own, b.f) - bonesCount(own, a.f));
  if (!best.length) return 'call';
  // a claim that looks false is called; so is one that leaves nothing safer to say
  if (standing < who.doubt + (rand() - 0.5) * 0.15 || (best[0]!.p < standing && best[0]!.p < who.doubt)) return 'call';
  if (rand() < who.bluff) {
    const wild = best[Math.floor(rand() * Math.min(3, best.length))]!;
    if (wild.p > 0.2) return { q: wild.q, f: wild.f };
  }
  return { q: best[0]!.q, f: best[0]!.f };
}
