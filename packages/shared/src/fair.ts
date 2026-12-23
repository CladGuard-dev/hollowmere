/** The Thistlecombe Solstice Fair: what the server and the client both need to know about it. */

/** 15 December to 5 January inclusive, every year, by the server's clock (UTC). */
export function fairOpen(at: number) {
  const d = new Date(at), m = d.getUTCMonth(), day = d.getUTCDate();
  return (m === 11 && day >= 15) || (m === 0 && day <= 5);
}
/** The December a fair began in: January still belongs to last year's. */
export const fairYear = (at: number) => new Date(at).getUTCFullYear() - (new Date(at).getUTCMonth() === 0 ? 1 : 0);

export const FAIR_SKILLS = ['cooking', 'firemaking', 'magic'] as const;
export const FAIR_LAMP_XP = 500;
export const FAIR_DISCOUNT = 0.1;
export const FAIR_INGREDIENT_PRICE = 10;
/** What the Quartermaster sells for Hearth Tokens. `gives` is put in the pack. */
export const FAIR_STALL: readonly { key: string; name: string; cost: number; gives: readonly string[] }[] = [
  { key: 'cracker', name: 'Yuletide Cracker', cost: 20, gives: ['yule_cracker'] },
  { key: 'wick', name: 'Glacial Soul Wick', cost: 15, gives: ['soul_wick'] },
  { key: 'vial', name: 'Spiced Cider Vial', cost: 15, gives: ['cider_vial'] },
  { key: 'lantern', name: 'Festival Lantern', cost: 40, gives: ['festival_lantern'] },
  { key: 'tube', name: 'Holly Wrapping Paper Tube', cost: 50, gives: ['holly_tube'] },
  { key: 'pyjamas', name: 'Hearthside Pyjamas', cost: 75, gives: ['pyjama_top', 'pyjama_legs'] },
  { key: 'candy', name: 'Candy-Cane Staff Wrap', cost: 120, gives: ['candy_wrap'] },
];
export const fairPrice = (cost: number, discount: boolean) => (discount ? Math.round(cost * (1 - FAIR_DISCOUNT)) : cost);
/** Marks a worn staff's key so that everyone draws it as a candy cane. Looks only. */
export const CANDY_MARK = '~candy';

/** The quest "The Stolen Hearthflame", as a line for the journal at each step. */
export const FAIR_STEPS = [
  'Speak to Elder Yule beside the unlit Great Pine in Thistlecombe.',
  'Ask Master Baker Bram about the Brass Bell, then thaw his iced cellar.',
  'Follow the frosted footprints south. Take a Snowball Sack from the drift and hit the thieving imp three times.',
  'West: cut a frost-pine sprig, dip it in the tallow pot, and light the shed lantern.',
  'Carry all three Ember-Bells back to Elder Yule and hang them on the Great Pine.',
  'The Great Pine burns again. The quest is complete.',
] as const;
