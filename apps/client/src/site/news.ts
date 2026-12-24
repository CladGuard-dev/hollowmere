// News, newest first. The home page shows the first six that are still current. Only things that are
// really in the game go in NEWS: see docs/WEBSITE.md for how to add a post.
export interface Post { title: string; kind: string; date: string; image: string; alt: string; text: string; /** Last day it is shown, for events that end. */ until?: string }

export const NEWS: Post[] = [
  { title: 'A longer road, a fairer trade', kind: 'Balance update', date: '2026-12-24', image: '/site/news-balance.webp', alt: 'A smith at work beside a furnace', text: 'Levels and coins now come more slowly, and making things takes time. Slow two-handed weapons hit far harder, named folk hand out more of the quests, there are new places to spend coins, and the world has new sound and music.' },
  { title: 'Long roads and hard sagas', kind: 'Quest update', date: '2026-12-24', image: '/site/news-sagas.webp', alt: 'A furnace-hearted boss standing in a marsh', text: 'Dozens of longer quests arrive, with sagas that end at bosses in their own lairs. Watch for the warning before a heavy blow and step aside.' },
  { title: 'The Shattered Sanctum', kind: 'Dungeon update', date: '2026-12-24', image: '/site/news-sanctum.webp', alt: 'A winged guardian in the storm hall of the Sanctum', text: 'A broken dungeon of guardians and relic blades opens to seasoned fighters, Warden Masters hand out monster contracts, and many more quests are waiting.' },
  { title: 'Sigils, vials and new errands', kind: 'Magic update', date: '2026-12-23', image: '/site/news-magic.webp', alt: 'A mage with a fire staff among the trees', text: 'A fuller spellbook powered by elemental shards, the Herblore skill, ten more quests across Wyrdmere, and the first rewards for earning Renown.' },
  { title: 'A proper welcome', kind: 'New players', date: '2026-12-23', image: '/site/news-courtyard.webp', alt: 'A walled yard with a rat pen, a fire pit and a spring', text: 'New adventurers now wake in Wayfarer’s Reach, a walled yard where Wren teaches the trade before the gate opens. Older characters can walk in and take it up too.' },
  { title: 'The Stolen Hearthflame', kind: 'Seasonal event', date: '2026-12-23', until: '2027-01-05', image: '/site/news-fair.webp', alt: 'A snowbound square with a great pine and market stalls', text: 'The Solstice Fair is open in Thistlecombe until 5 January. Take the sleigh by Hollowmere well, help Elder Yule relight the Great Pine and spend Hearth Tokens at the stall.' },
  { title: 'Quests and Renown', kind: 'Quest update', date: '2026-12-23', image: '/site/news-quests.webp', alt: 'A village street with an inn and a smithy', text: 'Your Journal now lists quests with what each one needs, and can pin every step on your map. Finishing them earns Renown.' },
  { title: 'Tax and new arrivals', kind: 'Economy update', date: '2026-12-23', image: '/site/news-exchange.webp', alt: 'A price chart for iron bars at the Exchange', text: 'The Exchange now keeps 1.5% of every sale and shows how prices have moved. New accounts must make their name before they can sell raw goods to other players.' },
  { title: 'Surer footing, marked ground', kind: 'World update', date: '2026-12-23', image: '/site/news-markers.webp', alt: 'Rocks outlined by ground markers', text: 'Walking is smoother and tapping more forgiving. Turn on ground markers to see safe spots, fishing spots, what you can gather and how far a boss can reach.' },
  { title: 'Better rods, bigger fish', kind: 'Skills update', date: '2026-12-23', image: '/site/news-rods.webp', alt: 'An angler fishing a clear pool', text: 'Fletch a rod from better logs to fish faster. Gravecarp and barrow sturgeon now swim in Wyrdmere, and every tier of gear is a clear step up.' },
];

/** Written ahead for releases that are not live yet. Nothing here is shown: a release moves its posts to the top of NEWS. */
export const UPCOMING: Post[] = [
];
