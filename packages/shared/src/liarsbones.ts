// Liar's Bones: the tavern dice game of bluffing. What the server and the client must agree on. Every die is
// rolled and held on the server (apps/server/src/liarsbones/). Nothing is ever staked: no coins and no items
// pass hands, and the points won only unlock looks that cannot be traded or bought.

export const BONES_SEATS = 6;
export const BONES_DICE = 5;
/** The one face is a skull, and counts as whatever number was claimed. */
export const BONES_SKULL = 1;
/** The faces that can be claimed. */
export const BONES_FACES = [2, 3, 4, 5, 6] as const;
export const BONES_TURN_S = 30;
/** How long the lifted cups are shown, and how long the finished game stays on the table. */
export const BONES_REVEAL_S = 8;
/** Once two players are seated, how long before the bones are dealt on their own. */
export const BONES_GATHER_S = 30;
/** How far from the table, in tiles, a player may sit. */
export const BONES_REACH = 5;
/** The table a lone player is dealt: this many seats, the rest of them filled by regulars. */
export const BONES_USUAL_SEATS = 4;

export interface BonesBid { q: number; f: number }

/** Whether `next` is a proper raise over `prev`: more dice, or the same number of a higher face. */
export function bonesRaises(next: BonesBid, prev: BonesBid | null): boolean {
  if (!Number.isInteger(next.q) || next.q < 1 || !(BONES_FACES as readonly number[]).includes(next.f)) return false;
  return !prev || next.q > prev.q || (next.q === prev.q && next.f > prev.f);
}

/** How many of the dice count towards a claim on face `f`. */
export function bonesCount(dice: readonly number[], f: number): number {
  return dice.reduce((n, d) => n + (d === f || d === BONES_SKULL ? 1 : 0), 0);
}

export interface BonesPrize { id: string; kind: 'dice' | 'title'; name: string; points: number; line: string }
/** Unlocked by the points won, never spent. The first of each kind is had from the start. */
export const BONES_PRIZES: readonly BonesPrize[] = [
  { id: 'bone', kind: 'dice', name: 'Yellowed bone', points: 0, line: 'The house set. Older than the house.' },
  { id: 'charred', kind: 'dice', name: 'Charred bone', points: 15, line: 'Pulled out of a hearth that was not meant to hold them.' },
  { id: 'bog', kind: 'dice', name: 'Bog-black bone', points: 50, line: 'A long sleep in peat. Pale pips.' },
  { id: 'blood', kind: 'dice', name: 'Blooded bone', points: 120, line: 'Stained deep red, and nobody will say with what.' },
  { id: 'grave', kind: 'dice', name: 'Gravelight bone', points: 250, line: 'The pips shine a sick green.' },
  { id: 'none', kind: 'title', name: 'No title', points: 0, line: 'Just your name.' },
  { id: 'cupshaker', kind: 'title', name: 'the Cup-shaker', points: 10, line: 'You have sat down more than once.' },
  { id: 'straightface', kind: 'title', name: 'Straight-face', points: 40, line: 'They cannot read you.' },
  { id: 'liecatcher', kind: 'title', name: 'the Lie-catcher', points: 90, line: 'You smell them coming.' },
  { id: 'bonelord', kind: 'title', name: 'Master of Bones', points: 200, line: 'The regulars stand when you come in.' },
];

export interface BonesRegular { key: string; name: string; line: string; /** calls "Liar!" below this likelihood */ doubt: number; /** how often it claims what it has not got */ bluff: number }
/** The tavern regulars the game plays itself, shown as such at the table. */
export const BONES_REGULARS: readonly BonesRegular[] = [
  { key: 'crannock', name: 'Old Crannock', line: 'Slow to call, slower to pay his tab.', doubt: 0.3, bluff: 0.1 },
  { key: 'mags', name: 'Mags Thorne', line: 'Lies with a straight face.', doubt: 0.38, bluff: 0.4 },
  { key: 'pell', name: 'Pell One-Eye', line: 'Trusts nobody.', doubt: 0.52, bluff: 0.2 },
  { key: 'vetch', name: 'Sister Vetch', line: 'Left her order. Kept the hood.', doubt: 0.4, bluff: 0.15 },
  { key: 'dunn', name: 'Dunn the Gravedigger', line: 'Says the bones are old friends.', doubt: 0.34, bluff: 0.3 },
];

/** Points for winning a game: each rival beaten, by kind. A rival who walked out early counts for nothing. */
export const BONES_POINTS_REGULAR = 2;
export const BONES_POINTS_PLAYER = 4;
/** Points for each challenge won, whether by calling a lie or by having your claim stand. */
export const BONES_POINTS_CHALLENGE = 1;
