/** What a wanderer says when a player speaks to them, offers a trade or picks a fight. Always in character. */
export type Approach = 'talk' | 'trade' | 'duel';

export const LINES: Readonly<Record<Approach, readonly string[]>> = {
  talk: [
    "Just a wanderer, passing through. Watch the road after dark.",
    "I walk, I rest by a fire, I walk again. Not much of a tale.",
    'Keep north of nothing you cannot run back from. The Deepwild takes the slow.',
    "Warm yourself while there's a fire going. Nights are long in Vael.",
    "Don't mind me. I'm part of the scenery, same as the crows.",
  ],
  trade: [
    "I've nothing to trade, friend. Wanderers carry only what they stand in.",
    'No trade from me. Try the Exchange at Varnholt.',
    'My pack stays shut. Old habit of the road.',
  ],
  duel: [
    'Not with you, and not today. A wanderer fights no one.',
    "Put it away. I've buried enough quarrels.",
  ],
};
