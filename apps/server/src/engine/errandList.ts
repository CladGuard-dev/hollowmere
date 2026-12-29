/*
 * The only things a daily errand can ask for, and the written reason for each. All of it is low-level
 * work from safe ground. `n` of `item` are handed to the innkeeper of one of HOMES. None of these can
 * be bought in a shop for less than the errand pays (test/errands.test.ts).
 */
export interface Goods { item: string; n: number; title: string; skill: string; xp: number; why: string[] }

/** Villages whose innkeeper takes the goods. */
export const HOMES = ['Thistlecombe', 'Fernwick', 'Cinderlea', 'Duskwater', 'Gorsefield'];

/** One errand a day from each row: easy gathering, a step up, then a little craft. */
export const POOL: Goods[][] = [
  [
    { item: 'ash_logs', n: 10, title: 'Wood for the night', skill: 'woodcutting', xp: 40, why: [
      'The woodpile at {home} is down to bark and spiders, and the nights have turned long. The innkeeper will not say why the fire must not go out, only that it must not.',
      'Somebody burned the last of the winter wood at {home} in a single night and could not give a reason. The innkeeper asks for more, and asks that you do not ask them about it.',
    ] },
    { item: 'tin_ore', n: 10, title: 'Metal for the pots', skill: 'mining', xp: 40, why: [
      'Half the pots at {home} have split, and the tinker will not come without ore waiting. The innkeeper has been cooking in a helmet, and would rather not say whose.',
      'The roof gutters at {home} are rotted through and the damp is in the beds. Bring tin, and the innkeeper will have them patched before another guest wakes coughing.',
    ] },
    { item: 'copper_ore', n: 8, title: 'Copper for the dead', skill: 'mining', xp: 40, why: [
      'There are folk at {home} who still lay copper on the eyes of their dead, and the box is empty. The innkeeper keeps it, and keeps it quietly.',
      'The still at {home} has sprung a leak, and a sober village is a quarrelsome one. The innkeeper needs copper before somebody draws a knife.',
    ] },
    { item: 'linen_thread', n: 8, title: 'Flax for mending', skill: 'crafting', xp: 40, why: [
      'Three sheets at {home} came back from the last lodger in ribbons, and the lodger did not come back at all. The innkeeper needs flax, and a long evening.',
      'The children of {home} are going into the cold with their elbows out. Bring flax, and the innkeeper will see it spun and stitched.',
    ] },
    { item: 'raw_minnow', n: 12, title: 'Small fish, thin soup', skill: 'fishing', xp: 40, why: [
      'The larder at {home} holds one onion and a smell. The innkeeper can make a soup go a long way, but not from nothing.',
      'Something has been at the salt barrel in {home} and spoiled what was in it. The innkeeper wants fresh minnows before the guests begin to look at the cat.',
    ] },
  ],
  [
    { item: 'minnow', n: 8, title: 'Suppers for the watch', skill: 'cooking', xp: 60, why: [
      'Men have been set to watch the road out of {home} all night, and they will not do it hungry. The innkeeper has no time to stand over a fire.',
      'There are mourners at {home}, more than the house was built for, and grief is hungry work. Bring cooked minnows and spare the innkeeper the shame of an empty board.',
    ] },
    { item: 'raw_pike', n: 6, title: 'Pike for a debt', skill: 'fishing', xp: 70, why: [
      'The innkeeper at {home} owes a man who takes payment in pike and will not take it late. They did not say what he takes instead.',
      'A wedding is to be held at {home}, hurried, with no time to fish for it. The innkeeper has promised pike and has none.',
    ] },
    { item: 'oak_logs', n: 8, title: 'Oak for the door', skill: 'woodcutting', xp: 70, why: [
      'The door of the inn at {home} has deep marks on the outside, at about the height of a man. The innkeeper wants oak for a new one, and soon.',
      'The bridge planks by {home} are soft as old bread, and a carter has already gone through. The innkeeper is paying for oak, since nobody else will.',
    ] },
    { item: 'herb_marshwort', n: 6, title: 'Bitter leaves', skill: 'draughtcraft', xp: 60, why: [
      'A lodger at {home} has lain sweating for three days and talks to people who are not there. The innkeeper has heard that marshwort quiets it.',
      'The well water at {home} has turned sour in the mouth. The innkeeper steeps marshwort in it and calls it ale, but the marshwort has run out.',
    ] },
  ],
  [
    { item: 'tin_bar', n: 5, title: 'Bars for the grating', skill: 'smithing', xp: 90, why: [
      'The innkeeper at {home} wants a grating across the cellar mouth and will not say what has been coming up. Smelt the bars and be quick about it.',
      'The hinges of the inn at {home} have rusted to lace. A house that cannot shut its door at night is no house, so the innkeeper wants bars.',
    ] },
    { item: 'pike', n: 5, title: 'A feast for strangers', skill: 'cooking', xp: 90, why: [
      'Riders are coming through {home} who pay well and remember a poor table for years. The innkeeper wants cooked pike waiting.',
      'It is the night {home} eats for those who did not come home. The innkeeper lays the places, and asks you to fill them with pike.',
    ] },
    { item: 'tin_dagger', n: 2, title: 'Something under the pillow', skill: 'smithing', xp: 90, why: [
      'Two women who run the upper floor at {home} no longer sleep soundly. The innkeeper asks for two daggers, plain ones, and no talk in the taproom.',
      'The kitchen knives at {home} went missing one by one, and nobody has owned to it. The innkeeper wants daggers to hand before the last is gone.',
    ] },
    { item: 'bronze_bar', n: 4, title: 'Bronze for the bell', skill: 'smithing', xp: 120, why: [
      'The bell at {home} cracked while ringing for something nobody saw clearly. The innkeeper is gathering bronze to have it cast again.',
      'The bar that holds the great door at {home} has bent, from the outside. The innkeeper would have it remade in bronze.',
    ] },
  ],
];
