// News, newest first. The home page shows the first six that are still current. Only things that are
// really in the game go in NEWS: see docs/WEBSITE.md for how to add a post.
export interface Post { title: string; kind: string; date: string; image: string; alt: string; text: string; /** Last day it is shown, for events that end. */ until?: string }

export const NEWS: Post[] = [
  { title: 'A proper welcome', kind: 'New players', date: '2026-12-23', image: '/site/news-courtyard.webp', alt: 'Wren the Guide in a walled yard with a fire pit and a rat pen', text: 'New adventurers now wake in Wayfarer’s Reach, a walled yard where Wren teaches the trade before the gate opens. Older characters can walk in and take it up too.' },
  { title: 'The Stolen Hearthflame', kind: 'Seasonal event', date: '2026-12-23', until: '2027-01-05', image: '/site/news-fair.webp', alt: 'A snowbound square with a great pine and market stalls', text: 'The Solstice Fair is open in Thistlecombe until 5 January. Take the sleigh by Hollowmere well, help Elder Yule relight the Great Pine and spend Hearth Tokens at the stall.' },
  { title: 'Quests and Renown', kind: 'Quest update', date: '2026-12-23', image: '/site/news-quests.webp', alt: 'The quest journal open beside a village inn', text: 'Your Journal now lists quests with what each one needs, and can pin every step on your map. Finishing them earns Renown.' },
  { title: 'Tax and new arrivals', kind: 'Economy update', date: '2026-12-23', image: '/site/news-exchange.webp', alt: 'A price chart for iron bars at the Exchange', text: 'The Exchange now keeps 1.5% of every sale and shows how prices have moved. New accounts must make their name before they can sell raw goods to other players.' },
  { title: 'Surer footing, marked ground', kind: 'World update', date: '2026-12-23', image: '/site/news-markers.webp', alt: 'Trees and rocks ringed with level markers', text: 'Walking is smoother and tapping more forgiving. Turn on ground markers to see safe spots, fishing spots, what you can gather and how far a boss can reach.' },
  { title: 'Better rods, bigger fish', kind: 'Skills update', date: '2026-12-23', image: '/site/news-rods.webp', alt: 'An angler fishing from a wooden bridge', text: 'Fletch a rod from better logs to fish faster. Gravecarp and barrow sturgeon now swim in Vael, and every tier of gear is a clear step up.' },
];

/** Written ahead for releases that are not live yet. Nothing here is shown: a release moves its posts to the top of NEWS. */
export const UPCOMING: Post[] = [
  // Release 1: the first ten short quests, Renown rewards, Herblore and magic
  { title: 'Sigils, vials and new errands', kind: 'Magic update', date: '2026-12-23', image: '/site/news-magic.webp', alt: 'Casting a spell with a staff', text: 'A fuller spellbook powered by elemental shards, the Herblore skill, ten more quests across Vael, and the first rewards for earning Renown.' },
  // Release 2: the other short quests, Wardenry contracts and the Shattered Sanctum
  { title: 'The Shattered Sanctum', kind: 'Dungeon update', date: '2026-12-23', image: '/site/news-sanctum.webp', alt: 'A boss in the broken halls of the Sanctum', text: 'A broken sanctum of bosses and relic blades opens to seasoned fighters, Warden Masters hand out monster contracts, and many more quests are waiting.' },
];
