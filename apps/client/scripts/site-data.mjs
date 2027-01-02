// Works out every list on the website's World map and New player guide from the game's own data and code:
//   node scripts/site-data.mjs     (after pnpm build) writes src/site/map-data.json, the gen blocks in content/guide.html and the skill count in index.html
// test/site-data.test.js runs the same functions and fails when the committed files have gone stale.
import { readFileSync, writeFileSync } from 'node:fs';
import { loadGameData, METALS, WOODS, HIDES, FABRICS, TIER_LEVELS, COURT_DEED, RENOWN_BY_TIER, WARDEN_BOSSES, standingRule, potionText, BREWS } from '@hollowmere/game-data';
import { teleportTable, INVENTORY_SLOTS, BANK_SLOTS, TICK_MS, RUN_TILES_PER_TICK, TIER_FROM, xpForLevel, levelForXp, teleportXp, combatXp, hitpointsXp, BELT_ALL, showStat, LISTING_SLOTS, EXCHANGE_TAX_TEXT, STANDING, ATTACK_SPELLS, WYRD_SPELLS, SHARDS_PER_AETHER, BALANCE, HONE, INN, WELL } from '@hollowmere/shared';
import { World, spawnMonsters, spawnBeasts, deepwildLevel, DEEPWILD_BAND, loadWorld, hallOf, courtyardOf, GODS, WINGS, sanctumZone } from '@hollowmere/world';

const source = (path) => readFileSync(new URL(`../../server/src/${path}`, import.meta.url), 'utf8');
/** A number (or other text) that only the server's code holds. Throws when the code no longer reads that way. */
function inCode(path, pattern) {
  const m = pattern.exec(source(path));
  if (!m) throw new Error(`site-data: ${pattern} not found in apps/server/src/${path}; check the website still tells the truth`);
  return m[1];
}

const game = loadGameData();
const rule = standingRule(game);
const data = loadWorld();
const MINIGAMES = { // by the key of the person who runs each one
  cael: { key: 'crucible', name: 'Ashen Crucible', short: 'a last-one-standing fight', about: 'Marshal Cael rows fighters to an island where one walks out, and runs Commander Mode there too. Your own things are never at risk.' },
  sexton: { key: 'longnight', name: 'The Long Night', short: 'hold a chapel until dawn', about: 'Sexton Morrow needs a ruined chapel held until dawn, alone or with friends. Your own things are never at risk.' },
  vey: { key: 'vault', name: 'Drowned Vault', short: 'loot a flooding tomb', about: 'Tide-Reeve Vey lets you into a tomb that is filling with water. Take what you can and get out. Your own things are never at risk.' },
  crane: { key: 'gallows', name: 'Gallows Run', short: 'a timed mount race', about: 'Hob Crane starts riders on a timed race over a black moor, with a weekly board. Your own things are never at risk.' },
  hesk: { key: 'convoy', name: 'Black Convoy', short: 'see a wagon through the night', about: 'Wagonmaster Hesk needs a crew to bring a wagon through the night road. Your own things are never at risk.' },
  ulla: { key: 'forge', name: 'The Forge War', short: 'a race to build a siege engine', about: 'Forgemaster Ulla musters two yards to build a siege engine and break the other gate. Your own things are never at risk.' },
  brannoc: { key: 'bastion', name: 'The Bastion', short: 'hold the Wyrdstone Core', about: 'Castellan Brannoc lends arms and three beasts to hold the Wyrdstone Core. Alone or with up to three others, for five waves or ten. Your own things are never at risk.' },
  bones: { key: 'liarsbones', name: 'Liar’s Bones', short: 'a bluffing dice game', about: 'A dice game of bluff at the table in the inn run by Hesta. Your own things are never at risk.' },
};
const world = new World(data);
const item = (k) => { const i = game.itemMap.get(k); if (!i) throw new Error(`site-data: no item ${k}`); return i; };
const nodeByKey = new Map(game.nodes.map((n) => [n.key, n]));
const SPOTS = { minnow: 'minnow_shoal', pike: 'pike_pool', tunny: 'tunny_run', voideel: 'void_eel_rift', gravecarp: 'gravecarp_pool', sturgeon: 'sturgeon_run', lantern: 'lantern_deep', pallid: 'pallid_spot' };
const dist = (a, x, y) => Math.hypot(a.x - x, a.y - y);
const nearest = (x, y) => data.settlements.reduce((b, s) => (dist(s, x, y) < dist(b, x, y) ? s : b));
/** The member of a cluster closest to its middle, so a marker always sits on a real tree, rock or creature. */
function middle(pts) {
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return pts.reduce((b, p) => (Math.hypot(p[0] - cx, p[1] - cy) < Math.hypot(b[0] - cx, b[1] - cy) ? p : b));
}
/** The fullest 64-tile square of a set of points. */
function densest(pts) {
  const cells = new Map();
  for (const p of pts) { const k = `${p[0] >> 6},${p[1] >> 6}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(p); }
  return [...cells.values()].sort((a, b) => b.length - a.length)[0];
}
const levels = (pts) => { const l = pts.map(([x, y]) => deepwildLevel(world, x, y)); return [Math.min(...l), Math.max(...l)]; };

function survey() {
  const objects = new Map(), fitted = new Map(data.settlements.map((s) => [s.name, new Set()]));
  for (let i = 0; i < data.obj.length; i++) {
    const o = data.obj[i];
    if (!o) continue;
    const x = i % data.W, y = (i - x) / data.W;
    const node = o.t === 'tree' ? `${o.k}_tree` : o.t === 'rock' ? `${o.k}_rock` : o.t === 'spot' ? SPOTS[o.k] : o.t === 'flax' ? 'flax_patch' : o.t === 'herb' ? `${o.k}_herb` : null;
    if (node && nodeByKey.has(node)) (objects.get(node) ?? objects.set(node, []).get(node)).push([x, y]);
    const what = o.t === 'npc' ? { banker: 'bank', trader: 'trader', inn: 'inn', broker: 'exchange' }[o.k] : { furnace: 'furnace', anvil: 'anvil', loom: 'loom', altar: 'altar', range: 'range', patch: 'patch' }[o.t];
    if (what) { const s = nearest(x, y); if (dist(s, x, y) <= s.r + 12) fitted.get(s.name).add(what); }
  }
  return { objects, fitted };
}

/** The starter courtyard, for the map. */
function courtMark() {
  const c = courtyardOf(data);
  return { x: c.gate.x, y: c.gate.y, name: c.name, near: data.start.name };
}

/** Quests the website must not mention: the final one is a secret until a player finds it. */
export const SECRET = new Set(['S20', 'S24']);
/** Who hands a quest out, in the words the game's own journal uses. */
function giverNames() {
  const m = /const WHO = (\{.*\});/.exec(readFileSync(new URL('../src/deeds-ui.js', import.meta.url), 'utf8'));
  if (!m) throw new Error('site-data: WHO not found in src/deeds-ui.js; check the guide still tells the truth');
  return Object.fromEntries([...m[1].matchAll(/(\w+): '([^']*)'/g)].map(([, k, v]) => [k, v]));
}

/** Creatures that are a fight of their own: the old Warden, the contract bosses and the Sanctum's three guardians. */
const BOSSES = new Set(['stone_warden', ...WARDEN_BOSSES, ...GODS.map((g) => WINGS[g].boss.kind)]);
/** The town whose breach leads down to where these creatures stand, or null for anything above ground. */
function breachTown(spot) {
  const god = sanctumZone(spot[0], spot[1]);
  return god === null ? null : god === 'hall' ? GODS.map((g) => WINGS[g].town)[0] : WINGS[god].town;
}
/** Where each breach into the Sanctum opens, by town. */
function breaches() {
  const out = new Map();
  data.obj.forEach((o, i) => { if (o?.t === 'sanct' && o.k === 'breach') out.set(WINGS[o.home].town, { x: i % data.W, y: Math.floor(i / data.W), near: WINGS[o.home].town }); });
  return out;
}

/** The Revel Hall's door, for the map. */
function hallMark() {
  const h = hallOf(data);
  return { x: h.door.x, y: h.door.y, near: data.start.name };
}


export function mapData() {
  const home = (b) => +(b.s.name === data.start.name && b.pts.length >= 10);
  const { objects, fitted } = survey();
  const tp = teleportTable(data.settlements);
  const ORDER = ['bank', 'exchange', 'trader', 'furnace', 'anvil', 'range', 'inn', 'loom', 'altar', 'patch'];
  const places = data.settlements.map((s) => ({ name: s.name, type: s.type, x: s.x, y: s.y, capital: !!s.capital, start: s === data.start || s.name === data.start.name, has: ORDER.filter((w) => fitted.get(s.name).has(w)), tp: tp.find((t) => t.name === s.name).level }));

  const gather = ['woodcutting', 'mining', 'fishing', 'crafting', 'draughtcraft'].map((skill) => ({
    skill,
    nodes: game.nodes.filter((n) => n.skill === skill).map((n) => {
      const all = objects.get(n.key) ?? [];
      const safe = all.filter((p) => !deepwildLevel(world, p[0], p[1]));
      const base = { key: n.key, name: n.name, level: n.level, product: item(n.product).name, tool: n.tool };
      const deep = all.filter((p) => deepwildLevel(world, p[0], p[1]));
      if (safe.length >= 20 || (safe.length && !deep.length)) {
        // Hollowmere first where it has a fair few (every new player starts there), then the fullest countryside
        const best = data.settlements.map((s) => ({ s, pts: safe.filter((p) => dist(s, p[0], p[1]) <= s.r + 60) })).filter((b) => b.pts.length).sort((a, b) => home(b) - home(a) || b.pts.length - a.pts.length || a.s.name.localeCompare(b.s.name)).slice(0, 2);
        return { ...base, deep: null, spots: best.map(({ s, pts }) => { const [x, y] = middle(pts); return { x, y, near: s.name, count: pts.length }; }) };
      }
      const pts = densest(deep), [x, y] = middle(pts);
      return { ...base, deep: levels(deep), spots: [{ x, y, near: nearest(x, y).name, count: pts.length, level: deepwildLevel(world, x, y) }] };
    }),
  }));

  const wild = spawnMonsters(world), spawns = [...wild, ...spawnBeasts(world, new Set(wild.map((s) => s.y * world.W + s.x)))];
  // Quest bosses are left off the public map and guide: you meet them through their quest.
  const ways = breaches();
  const monsters = game.npcs.filter((n) => !n.quest).map((n) => {
    const all = spawns.filter((m) => m.kind === n.key).map((m) => [m.x, m.y]);
    if (!all.length) return null;
    const card = { key: n.key, name: n.name, level: n.combatLevel, hp: n.hitpoints, aggressive: n.aggressive, weakness: n.weakness ?? null, boss: BOSSES.has(n.key) };
    // The Sanctum is underground: the map marks the way down to it, not a place on the surface.
    const town = breachTown(all[0]);
    if (town) return { ...card, safe: [town], deep: null, under: true, spots: [ways.get(town)] };
    const safe = all.filter((p) => !deepwildLevel(world, p[0], p[1])), deep = all.filter((p) => deepwildLevel(world, p[0], p[1]));
    const byPlace = new Map();
    for (const p of safe) { const s = nearest(p[0], p[1]).name; (byPlace.get(s) ?? byPlace.set(s, []).get(s)).push(p); }
    const top = [...byPlace].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, 3);
    const spots = top.slice(0, 2).map(([near, pts]) => { const [x, y] = middle(densest(pts)); return { x, y, near }; });
    if (deep.length && (deep.length >= safe.length || !spots.length)) { const [x, y] = middle(densest(deep)); spots.unshift({ x, y, near: nearest(x, y).name, level: deepwildLevel(world, x, y) }); }
    return { ...card, safe: top.map(([s]) => s), deep: deep.length >= 20 || (deep.length && !safe.length) ? levels(deep) : null, spots };
  }).filter(Boolean).sort((a, b) => a.level - b.level);

  return {
    W: data.W, H: data.H, deepwildY: data.deepwildY, band: DEEPWILD_BAND, teleportMax: TIER_FROM[4] - 1,
    deepest: 1 + Math.floor((data.deepwildY - 1) / DEEPWILD_BAND),
    places, gather, monsters,
    hall: hallMark(),
    court: courtMark(),
    minigames: data.obj.flatMap((o, i) => (MINIGAMES[o?.t === 'npc' ? o.k : o?.t] ? [{ ...MINIGAMES[o.t === 'npc' ? o.k : o.t], x: i % data.W, y: Math.floor(i / data.W), near: o.home }] : [])),
    shrines: data.shrines.map(([x, y, element]) => ({ x, y, element, near: nearest(x, y).name })),
  };
}

/* ---------------------------------------------------------------- the guide ---------------------------------------------------------------- */
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');
const secs = (ticks) => `${+(ticks * TICK_MS / 1000).toFixed(1)}`;

/** Every picture the guide shows; e2e/site-icons.mjs draws exactly these. */
const icons = new Set();
function pic(key, size = 48) {
  icons.add(key);
  return `<img src="/site/items/${key}.webp" width="${size}" height="${size}" alt="" loading="lazy" decoding="async">`;
}
const named = (key) => `<span class="it">${pic(key)}<span>${esc(item(key).name)}</span></span>`;

/** What each skill is for, in plain words; the picture and every number beside it come from the data. */
const SKILL_USE = {
  attack: ['tin_shortsword', 'Helps your melee blows land. You need it to use metal weapons and armour.'],
  strength: ['tin_mace', 'Makes your melee blows hit harder. You need it to use metal weapons and armour.'],
  defence: ['tin_kite_shield', 'Makes you harder to hit. You need it to wear any armour.'],
  hitpoints: ['pike', 'Your health. It grows whenever you deal damage. Food heals it.'],
  ranged: ['ash_longbow', 'Fighting from a distance with bows and crossbows, and wearing hide armour.'],
  magic: ['ash_staff_fire', 'Fighting with staves, charging orbs, casting teleports and wearing cloth armour.'],
  woodcutting: ['ash_logs', 'Chopping trees for logs.'],
  mining: ['iron_ore', 'Digging ore out of rocks. Now and then a rough gem turns up too.'],
  fishing: ['raw_pike', 'Catching fish with a net, rod or harpoon.'],
  cooking: ['pike', 'Cooking fish on a fire or a kitchen range so it heals you.'],
  firemaking: ['tinderbox', 'Lighting logs to make fires you can cook on.'],
  smithing: ['tin_bar', 'Smelting ore into bars at a furnace, then forging weapons, armour and tools at an anvil.'],
  fletching: ['ash_shortbow', 'Carving arrow shafts, arrows, bows and staves with a fletching knife.'],
  crafting: ['linen_cloth', 'Stitching hide armour, weaving cloth at a loom, picking flax and cutting orbs.'],
  farming: ['pumpkin', 'Sowing seeds in farm patches and coming back to harvest them.'],
  draughtcraft: ['marshwort_draught', 'Picking wild herbs and brewing them into draughts and tonics.'],
  wardenry: ['tallow', 'Taking contracts from the Warden Masters and hunting what they name.'],
  taming: ['snare_net', 'Wearing a wild beast down and catching it with a tether, then keeping it or crating it for the Exchange.'],
  riding: ['saddle_tin', 'Riding a tamed mount over open ground, saddled with smithed metal and leather.'],
  companion: ['hearth_pie', 'Walking with a tamed companion that fetches, lights the way or backs you up.'],
};
const TIER_PIECES = [
  ['Melee: metal', (i) => [`${METALS[i].k}_longsword`, `${METALS[i].k}_platebody`], (i) => METALS[i].name],
  ['Bows and staves: wood', (i) => [`${WOODS[i].k}_shortbow`, `${WOODS[i].k}_staff`], (i) => WOODS[i].name],
  ['Ranged armour: hide', (i) => [`${HIDES[i].k}_ranger_body`], (i) => HIDES[i].name],
  ['Magic armour: cloth', (i) => [`${FABRICS[i].k}_robe_top`], (i) => FABRICS[i].name],
];

export function guideBlocks() {
  icons.clear();
  const map = mapData();
  const kit = JSON.parse(inCode('auth/service.ts', /STARTER_KIT: \[string, number\]\[\] = (\[.*\]);/).replaceAll("'", '"'));
  const store = game.shops.find((s) => s.key === 'general_store');
  const price = (k) => store.stock.find((e) => e.item === k)?.price;
  const where = (w) => map.places.filter((p) => p.has.includes(w)).map((p) => p.name);
  const priv = +inCode('engine/gameplay.ts', /GROUND_PRIVATE_TICKS = (\d+)/), pub = +inCode('engine/gameplay.ts', /GROUND_PUBLIC_TICKS = (\d+)/);
  const fight = +inCode('engine/gameplay.ts', /TELEPORT_COMBAT_TICKS = (\d+)/);
  const gem = +inCode('engine/gameplay.ts', /GEM_CHANCE = 1 \/ (\d+)/);
  const found = inCode('engine/gameplay.ts', /const bonus = s\.type === 'city' \? (\d+ : s\.type === 'town' \? \d+ : \d+)/).match(/\d+/g).map(Number);
  const tradeReach = +inCode('engine/gameplay.ts', /> (\d+)\) return this\.say\(p, 'They are too far away/);
  inCode('engine/gameplay.ts', /(mine\.length >= slots)\) return/);
  const listings = LISTING_SLOTS.trusted;
  const tpXp = teleportXp(0); // a teleport pays this plus the level it needs
  inCode('engine/combat.ts', /(const lost = Math\.floor\(coins \/ 2\))/);
  inCode('engine/combat.ts', /(this\.combatLevel\(d\.xp\) < m\.def\.combatLevel \* 2)/);
  const styleXp = combatXp(1), hpXp = hitpointsXp(10) / 10; // XP for each point of damage
  const crit = +inCode('engine/combat.ts', /CRIT = \{ dagger: ([\d.]+) \}/), pierceMace = +inCode('engine/combat.ts', /PIERCE = \{ mace: ([\d.]+)/), pierceBolt = +inCode('engine/combat.ts', /PIERCE = \{ mace: [\d.]+, crossbow: ([\d.]+)/);
  const weak = +inCode('engine/combat.ts', /ELEMENT_WEAK = ([\d.]+)/), resist = +inCode('engine/combat.ts', /ELEMENT_RESIST = ([\d.]+)/);
  const hpStart = levelForXp(xpForLevel(+inCode('auth/service.ts', /skill === 'hitpoints' \? xpForLevel\((\d+)\)/)));
  const patches = map.places.filter((p) => p.has.includes('patch'));
  const quest = game.quests[0];
  const tp = teleportTable(data.settlements);
  const revel = (name, re) => +inCode('engine/revelRules.ts', re).replaceAll('_', '');

  const court = game.deedMap.get(COURT_DEED);
  const reward = list([`${court.reward.coins} coins`, ...court.reward.items.map(([k, n]) => `${n > 1 ? `${n} × ` : 'a '}${esc(item(k).name.toLowerCase())}`)]);
  const courtBlock = `<ol>${court.steps.map((s) => `<li>${esc(s.text)}</li>`).join('')}</ol><p>Wren sends you off with ${reward}. Characters made before the yard existed can walk in through its gate and do the same, whenever they like.</p>`;

  const who = giverNames();
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const skillName = (id) => game.skills.find((k) => k.id === id).name;
  const needsOf = ({ requires: r }) => list([...r.skills.map(([k, l]) => `${skillName(k)} ${l}`), ...(r.combat ? [`combat level ${r.combat}`] : []), ...r.deeds.map((id) => game.deedMap.get(id).name), ...(r.renown ? [`${r.renown} Renown`] : [])]);
  const listed = game.deeds.filter((q) => q.id !== COURT_DEED && !SECRET.has(q.id));
  const questBlock = `<details class="all-quests"><summary>The quest list</summary><div class="scroll"><table class="quests"><thead><tr><th scope="col">Quest</th><th scope="col">Speak to</th><th scope="col">You need</th><th scope="col">Renown</th></tr></thead><tbody>${listed.map((q) => `<tr><th scope="row">${esc(q.name)}</th><td data-h="Speak to">${esc(cap(who[q.giver.npc] ?? q.giver.npc))} in ${esc(q.giver.home)}</td><td data-h="You need">${esc(cap(needsOf(q) || 'nothing'))}</td><td data-h="Renown">${RENOWN_BY_TIER[q.tier]}</td></tr>`).join('')}</tbody></table></div></details>`;

  const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${esc(first)}</th>${rest.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const spells = table(['Spell', 'Magic level', 'Shards a cast'], ATTACK_SPELLS.map((s) => [s.name, s.level, s.shards]));
  const wyrdNeeds = (s) => (s.deed && game.deedMap.has(s.deed) ? `The quest ${game.deedMap.get(s.deed).name}` : s.renown ? `${s.renown} Renown` : 'Nothing');
  const wyrd = table(['Utility spell', 'Magic level', 'Also needs'], WYRD_SPELLS.map((s) => [s.name, s.level, wyrdNeeds(s)]));
  const brews = table(['Draught', 'Draughtcraft level', 'What it does'], BREWS.map((b) => [b.name, b.level, b.heal ? `Heals ${b.heal}` : potionText(b)]));

  const facts = {
    shardsPerAether: SHARDS_PER_AETHER,
    makeSecs: secs(BALANCE.makeTicks), easeFrom: BALANCE.xpEaseFrom, easeTo: BALANCE.xpEaseTo,
    questShare: BALANCE.questXpRate === 0.5 ? 'half' : `${Math.round(BALANCE.questXpRate * 100)}%`,
    brokerShare: `${Math.round(BALANCE.brokerBidRate * 100)}%`, storeShare: `${Math.round(BALANCE.storeBuyRate * 100)}%`,
    purse: BALANCE.purseFull.toLocaleString('en-GB'), purseFrom: BALANCE.purseFrom,
    innRest: INN.restCoins, innStone: INN.hearthstoneFavour, innTome: INN.tomeFavour, wellHeal: WELL.heal, wellSecs: WELL.everyMs / 1000,
    honeLevel: HONE.minLevel, honeBonus: `${Math.round(HONE.bonus * 100)}%`, honeLow: HONE.cost(HONE.minLevel).toLocaleString('en-GB'), honeHigh: HONE.cost(99).toLocaleString('en-GB'), honeMinutes: HONE.minutes,
    errandRenown: RENOWN_BY_TIER.errand, forgeFee: game.recipes.find((r) => r.station === 'relicforge').inputs.find((i) => i.item === 'coins').qty.toLocaleString('en-GB'),
    revelMin: revel('min', /MIN_PARTY_VALUE: ([\d_]+)/).toLocaleString('en-GB'),
    revelCount: Math.round(revel('count', /COUNTDOWN_TICKS: ([\d_]+)/) * TICK_MS / 1000),
    revelWait: Math.round(+inCode('engine/revelRules.ts', /COOLDOWN_MS: (\d+) \* 60_000/)),
    hpStart, inv: INVENTORY_SLOTS, bank: BANK_SLOTS.toLocaleString('en-GB'), skills: game.skills.length,
    coins: kit.find((k) => k[0] === 'coins')[1], settlements: map.places.length, quest: quest.name,
    run: RUN_TILES_PER_TICK === 2 ? 'twice' : `${RUN_TILES_PER_TICK} times`,
    gem, private: secs(priv), public: secs(pub), fight: Math.round(fight * TICK_MS / 1000), tpMax: TIER_FROM[4] - 1,
    band: DEEPWILD_BAND, deepest: map.deepest, tradeReach, listings, newListings: LISTING_SLOTS.fresh, tax: EXCHANGE_TAX_TEXT, standingNeed: rule.totalLevel ? `${rule.renown} Renown and a total level of ${rule.totalLevel}` : `${rule.renown} Renown`, tpXp, styleXp, hpXp,
    crit: Math.round(crit * 100), pierceMace: Math.round(pierceMace * 100), pierceBolt: Math.round(pierceBolt * 100),
    weak: Math.round((weak - 1) * 100), resist: Math.round((1 - resist) * 100),
    foundCity: found[0], foundTown: found[1], foundVillage: found[2],
    exchange: list(where('exchange')), banks: list(where('bank')), forges: list(where('anvil')), looms: list(where('loom')), altars: list(where('altar')),
    shrines: list(map.shrines.map((s) => `${s.element} near ${s.near}`)),
    patchPlaces: patches.length === map.places.length ? `all ${map.places.length} cities, towns and villages` : list(patches.map((p) => p.name)),
  };

  // The axe, pickaxe, harpoon and better rods are tiered gear you carry; the rest come from the toolbelt.
  const TOOL_USE = [
    ['tin_axe', 'Chop trees'], ['tin_pickaxe', 'Mine rocks'], ['tin_harpoon', 'Catch tunny and void eels'], ['oak_rod', 'Catches pike, gravecarp and sturgeon faster than the belt rod'],
  ];
  const card = (k, name, use, note) => `<li class="sub">${pic(k, 64)}<b>${esc(name)}</b><span>${use}</span><small>${note}</small></li>`;
  const tools = `<ul class="cards tools">${[
    ...BELT_ALL.filter((b) => b.id !== 'shears').map((b) => (b.id === 'awl' ? card(b.item, 'Needle and thread', 'Your awl and shears: stitches hide and sews cloth', 'On your toolbelt') : card(b.item, b.name, b.use.replace(/\.$/, ''), 'On your toolbelt'))),
    ...TOOL_USE.map(([k, use]) => card(k, item(k).name, use, kit.some((s) => s[0] === k) ? 'You start with one' : price(k) ? `Traders: ${price(k)} coins` : 'Fletched from logs')),
  ].join('')}</ul>`;

  const starter = `<ul class="kit">${kit.map(([k, n]) => `<li>${named(k)}${n > 1 ? ` <b>×${n}</b>` : ''}</li>`).join('')}</ul>`;

  const skills = `<ul class="cards skills">${game.skills.map((s) => {
    const [key, use] = SKILL_USE[s.id];
    return `<li class="sub">${pic(key, 56)}<b>${esc(s.name)}</b><span>${use}</span></li>`;
  }).join('')}</ul>`;

  const strip = `<ol class="strip">${TIER_LEVELS.map((lv, i) => `<li class="sub">${pic(`${METALS[i].k}_longsword`, 64)}<b>${esc(METALS[i].name)}</b><span>Level ${lv}</span></li>`).join('')}</ol>`;
  const tiers = `<table class="tiers"><thead><tr><th scope="col">Level</th>${TIER_PIECES.map(([h]) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${TIER_LEVELS.map((lv, i) => `<tr><th scope="row">Level ${lv}</th>${TIER_PIECES.map(([h, keys, name]) => `<td data-h="${h}"><span class="pics">${keys(i).map((k) => { item(k); return pic(k); }).join('')}</span>${esc(name(i))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

  const req = (k) => list(item(k).equip.requires.map((r) => game.skills.find((s) => s.id === r.skill).name));
  const needs = `<ul><li><b>Metal weapons</b> need ${req('tin_longsword')}.</li><li><b>Metal armour</b> needs ${req('tin_platebody')}.</li><li><b>Bows and crossbows</b> need ${req('ash_shortbow')}. <b>Hide armour</b> needs ${req('leather_ranger_body')}.</li><li><b>Staves</b> need ${req('ash_staff')}. <b>Cloth armour</b> needs ${req('linen_robe_top')}.</li></ul>`;

  const STAT = { defence: 'Defence', magicDefence: 'Magic defence', accuracy: 'Accuracy', strength: 'Strength', rangedAccuracy: 'Ranged accuracy', rangedStrength: 'Ranged strength', magicAccuracy: 'Magic accuracy', magicDamage: 'Magic damage' };
  const stats = (k) => Object.entries(STAT).filter(([s]) => item(k).equip[s]).map(([s, n]) => `${n} +${showStat(item(k).equip[s])}`).join(', ');
  const weights = `<div class="cards pairs">${[
    ['Metal', `${METALS[4].k}_chainbody`, `${METALS[4].k}_platebody`], ['Hide', `${HIDES[4].k}_ranger_body`, `${HIDES[4].k}_reinforced_body`], ['Cloth', `${FABRICS[4].k}_robe_top`, `${FABRICS[4].k}_battlemage_robe`],
  ].map(([n, light, heavy]) => `<div class="sub"><h3>${n}</h3>${[['Light', light], ['Heavy', heavy]].map(([w, k]) => `<p class="it">${pic(k, 56)}<span><b>${w}: ${esc(item(k).name)}</b><br><small>${stats(k)}</small></span></p>`).join('')}</div>`).join('')}</div>`;

  const speed = (k) => secs(item(k).equip.speedTicks);
  const weapon = (k, note) => `<tr><th scope="row">${named(k)}</th><td>${speed(k)} s</td><td>${note}</td></tr>`;
  const two = (k) => (item(k).equip.twoHanded ? 'Both hands. ' : '');
  const weapons = `<table class="weapons"><thead><tr><th scope="col">Weapon (${METALS[0].name} or ${WOODS[0].name})</th><th scope="col">One swing or shot</th><th scope="col">What is different</th></tr></thead><tbody>${[
    weapon('tin_dagger', `Quick. ${facts.crit}% chance of double damage.`),
    weapon('tin_shortsword', 'The steady all-rounder.'),
    weapon('tin_longsword', 'Slower, hits harder.'),
    weapon('tin_mace', `Ignores ${facts.pierceMace}% of the enemy's defence.`),
    weapon('tin_battleaxe', `${two('tin_battleaxe')}Heavy blows, less accurate.`),
    weapon('tin_twohander', `${two('tin_twohander')}The hardest hitter.`),
    weapon('ash_shortbow', `${two('ash_shortbow')}Shoots arrows ${item('ash_shortbow').equip.range} tiles.`),
    weapon('ash_longbow', `${two('ash_longbow')}Shoots arrows ${item('ash_longbow').equip.range} tiles.`),
    weapon('ash_crossbow', `${two('ash_crossbow')}Shoots bolts ${item('ash_crossbow').equip.range} tiles and ignores ${facts.pierceBolt}% of defence.`),
    weapon('ash_staff', `One hand. Casts ${item('ash_staff').equip.range} tiles with no ammunition.`),
  ].join('')}</tbody></table>`;

  // whips are made from a component a creature drops: levels, speed, droppers and recipes all come from the data
  const whips = game.items.filter((i) => i.equip?.weaponType === 'whip').sort((a, b) => a.equip.requires[0].level - b.equip.requires[0].level);
  const made = (w) => {
    const r = game.recipes.find((x) => x.output?.item === w.key);
    const part = r?.inputs.find((i) => item(i.item).look?.piece === 'component');
    const from = part && game.npcs.filter((n) => n.drops.some((d) => d.item === part.item));
    if (!from?.length) throw new Error(`site-data: ${w.key} has no recipe with a dropped component; check the guide still tells the truth`);
    return { r, part, from: from.map((n) => n.name.toLowerCase()) };
  };
  const whipRows = `<h4>Whips</h4><p>One hand, ${speed(whips[0].key)} s a strike, quick and accurate, with room for a shield. No creature drops a whole whip. Each is made by a player from a rare component, taken in the Deepwild, and goods that gatherers and crafters supply.</p><ul class="whips">${whips.map((w) => {
    const { r, part, from } = made(w);
    const goods = list(r.inputs.filter((i) => i !== part).map((i) => `${i.qty} × ${esc(item(i.item).name)}`));
    return `<li>${named(w.key)} <small>Attack and Strength ${w.equip.requires[0].level}</small><br><small>${esc(game.skills.find((s) => s.id === r.skill).name)} ${r.level}: ${named(part.item)} from the ${list(from)}, with ${goods}.</small></li>`;
  }).join('')}</ul>`;

  const boss = map.monsters.find((m) => m.key === 'stone_warden');
  const first = map.monsters.filter((m) => !m.aggressive);
  const beasts = `<p>${list(first.map((m) => `${m.name.toLowerCase()} (level ${m.level})`)).replace(/^./, (c) => c.toUpperCase())} never attack first, so they are good to practise on. The bosses are ${list(map.monsters.filter((m) => m.boss).map((m) => `${m.name.includes(',') ? '' : 'the '}<b>${esc(m.name)}</b> (level ${m.level})`))}. Some sagas have bosses of their own. The <a href="/map">world map</a> shows where everything else lives.</p>`;

  const crops = `<table><thead><tr><th scope="col">Crop</th><th scope="col">Farming level</th><th scope="col">Grows in</th></tr></thead><tbody>${game.crops.map((c) => `<tr><th scope="row">${esc(c.name)}</th><td>${c.level}</td><td>${c.growMs / 60_000} minutes</td></tr>`).join('')}</tbody></table>`;

  const teleports = `<table class="tp"><thead><tr><th scope="col">Teleport to</th><th scope="col">Kind</th><th scope="col">Magic level</th></tr></thead><tbody>${tp.map((t) => `<tr><th scope="row">${esc(t.name)}</th><td>${t.type[0].toUpperCase() + t.type.slice(1)}</td><td>${t.level}</td></tr>`).join('')}</tbody></table>`;

  return { facts, blocks: { court: courtBlock, quests: questBlock, starter, tools, skills, strip, tiers, needs, weights, weapons: weapons + whipRows, beasts, crops, teleports, spells, wyrd, brews }, icons: [...icons].sort() };
}

/** guide.html with every <!--gen:x--> block and data-f="x" number brought up to date. */
export function guideHtml(html) {
  const { facts, blocks } = guideBlocks();
  const used = new Set();
  let out = html.replace(/<!--gen:(\w+)-->[\s\S]*?<!--\/gen-->/g, (_, k) => {
    if (!(k in blocks)) throw new Error(`site-data: no block ${k}`);
    used.add(k);
    return `<!--gen:${k}-->${blocks[k]}<!--/gen-->`;
  });
  for (const k of Object.keys(blocks)) if (!used.has(k)) throw new Error(`site-data: guide.html has no place for ${k}`);
  out = out.replace(/(<span data-f="(\w+)">)[^<]*(<\/span>)/g, (_, a, k, z) => {
    if (!(k in facts)) throw new Error(`site-data: no fact ${k}`);
    return a + esc(facts[k]) + z;
  });
  return out;
}

/** index.html with its count of skills brought up to date. It sits in a meta description too, where a data-f span cannot go. */
export const indexHtml = (html) => html.replace(/\d+ skills/g, `${game.skills.length} skills`).replace(/\d+ quests/g, `${game.deeds.length} quests`);

export const mapJson = () => JSON.stringify(mapData()) + '\n';
export const GUIDE = new URL('../content/guide.html', import.meta.url);
export const INDEX = new URL('../index.html', import.meta.url);
export const MAP_JSON = new URL('../src/site/map-data.json', import.meta.url);

if (process.argv[1] === new URL(import.meta.url).pathname) {
  writeFileSync(MAP_JSON, mapJson());
  writeFileSync(GUIDE, guideHtml(readFileSync(GUIDE, 'utf8')));
  writeFileSync(INDEX, indexHtml(readFileSync(INDEX, 'utf8')));
  console.log('site-data: written');
}
