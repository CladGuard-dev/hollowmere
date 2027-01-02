// Writes every article of the Wyrdmere Wiki from the game's own data, so the wiki cannot fall behind the game:
// vite.config.ts runs this each time the site is built (and in `vite dev`), and nothing it makes is committed.
// The only words written by hand here are the sentences that join the facts up, and the chapters borrowed
// from guide.html. The final quest is a secret until a player finds it: nothing about it is written here
// (test/wiki-data.test.js holds that).
import { readFileSync } from 'node:fs';
import {
  JEWEL_USES, loadGameData, BREWS, CAPE, CAPE_TRIMMED, REAPER_SCYTHE, COURT_DEED, RENOWN_BY_TIER, MASTERS, CONTRACT_DROPS, MASTER_DROPS, SIGNATURE,
  WARDEN_BOSSES, UNLOCKS, unlockMap, bulkHandOver, SPECIES, RELIC_DROPS, crateKey, FINDS, WORK_SETS, EFFECT_TEXT, perkText, potionText } from '@hollowmere/game-data';
import {
  writOf, BALANCE, CONVOY_SHOP, CRUCIBLE_SHOP, LONGNIGHT_SHOP, VAULT_SHOP, FORGE_SHOP, FAIR_STALL, FAIR_STEPS, MILESTONES, RENOWN_AT, teleportTable, showStat, TICK_MS, TIER_FROM,
} from '@hollowmere/shared';
import { loadWorld, deepwildLevel, World, courtyardOf } from '@hollowmere/world';
import { mapData, guideHtml, esc, GUIDE, SECRET } from './site-data.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
function inCode(path, pattern) {
  const m = pattern.exec(read(path));
  if (!m) throw new Error(`wiki-data: ${pattern} not found in ${path}; check the wiki still tells the truth`);
  return m[1];
}

const HIDDEN_ITEMS = new Set([CAPE, CAPE_TRIMMED, REAPER_SCYTHE]); // and the scythe, which is the realm keeper's own
const slug = (s) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');
const num = (n) => Number(n).toLocaleString('en-GB');
const chance = (c) => (c >= 1 ? 'Always' : c >= 0.1 ? `${+(c * 100).toFixed(0)}%` : `1 in ${Math.round(1 / c)}`);
const qty = (min, max) => (min === max ? num(min) : `${num(min)} to ${num(max)}`);
const secs = (ticks) => `${+(ticks * TICK_MS / 1000).toFixed(1)} s`;

export function wikiData() {
  const game = loadGameData();
  const data = loadWorld();
  const world = new World(data);
  const map = mapData();
  const deeds = game.deeds.filter((q) => !SECRET.has(q.id));
  const items = game.items.filter((i) => !HIDDEN_ITEMS.has(i.key) && !writOf(i.key)); // Writs stay off public pages until the Charter opens
  const unlocks = unlockMap ? UNLOCKS : [];
  const itemOf = (k) => game.itemMap.get(k);
  const skillName = (id) => game.skills.find((s) => s.id === id)?.name ?? cap(id);

  /* ------------------------------------------------ articles and links ------------------------------------------------ */
  const articles = new Map();
  /** An article's address. Two things of one name (the Potato item and the potato crop) keep apart by kind. */
  const id = (kind, key) => `${kind}-${slug(key)}`;
  const add = (a) => {
    if (articles.has(a.id)) throw new Error(`wiki-data: two articles called ${a.id}`);
    articles.set(a.id, { box: [], body: '', group: '', ...a });
  };
  const link = (to, text) => `<a href="#${to}">${esc(text)}</a>`;
  const itemLink = (k) => (HIDDEN_ITEMS.has(k) || !itemOf(k) ? esc(k) : link(id('item', k), itemOf(k).name));
  const stack = (k, n) => (n > 1 ? `${num(n)} × ${itemLink(k)}` : itemLink(k));
  const skillLink = (s) => link(id('skill', s), skillName(s));
  const monsterLink = (k) => link(id('monster', k), game.npcs.find((n) => n.key === k).name);
  const questLink = (d) => { const q = game.deedMap.get(d); return q && !SECRET.has(d) ? link(id('quest', d), q.name) : ''; };
  const placeLink = (name) => link(id('place', name), name);
  const table = (head, rows) => (rows.length ? `<div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '');
  const ul = (a) => (a.length ? `<ul>${a.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
  const section = (title, html) => (html ? `<h2>${title}</h2>${html}` : '');

  /* ------------------------------------------------ people ------------------------------------------------ */
  const gameJs = read('../src/game.js');
  const whoMatch = /const WHO = (\{.*\});/.exec(read('../src/deeds-ui.js'));
  if (!whoMatch) throw new Error('wiki-data: WHO not found in src/deeds-ui.js');
  const WHO = Object.fromEntries([...whoMatch[1].matchAll(/(\w+): '([^']*)'/g)].map(([, k, v]) => [k, v]));
  const nearest = (x, y) => data.settlements.reduce((b, s) => (Math.hypot(s.x - x, s.y - y) < Math.hypot(b.x - x, b.y - y) ? s : b));
  const standing = []; // every person standing in the world
  data.obj.forEach((o, i) => { if (o?.t === 'npc') standing.push({ ...o, x: i % data.W, y: Math.floor(i / data.W) }); });
  const npcName = (kind, home) => {
    const o = standing.find((p) => p.k === kind && (p.home ?? nearest(p.x, p.y).name) === home);
    if (o?.name) return o.name;
    const fixed = new RegExp(`[{,]${kind}:\\{n:'((?:[^'\\\\]|\\\\.)*)'`).exec(gameJs);
    return fixed ? fixed[1].replace(/\\'/g, "'") : cap(WHO[kind] ?? kind);
  };
  const people = new Map();
  const person = (kind, home) => {
    const key = `${kind}@${home}`;
    if (!people.has(key)) {
      const name = npcName(kind, home);
      // "The innkeeper" stands in many towns: the article says which.
      const title = /^The /.test(name) ? `${name} of ${home}` : name;
      people.set(key, { key, kind, home, name: title, id: id('person', `${title} ${home}`), gives: [], helps: [] });
    }
    return people.get(key);
  };
  const personLink = (p) => link(p.id, p.name);
  const isPlace = (n) => map.places.some((p) => p.name === n);
  const homeLink = (h) => (isPlace(h) ? placeLink(h) : h === map.court.name ? link('place-wayfarers-reach', h) : esc(h));

  for (const q of deeds) {
    const giver = person(q.giver.npc, q.giver.home);
    giver.gives.push(q.id);
    for (const s of q.steps) if (s.check.npc) {
      const p = person(s.check.npc, s.check.home ?? q.giver.home);
      if (p !== giver && !p.helps.includes(q.id)) p.helps.push(q.id);
    }
  }
  for (const m of MASTERS) person('warden', m.home).master = m;

  /* ------------------------------------------------ where items come from and go to ------------------------------------------------ */
  const from = new Map(), used = new Map();
  const note = (m, k, group, line) => {
    const g = m.get(k) ?? m.set(k, new Map()).get(k);
    (g.get(group) ?? g.set(group, new Set()).get(group)).add(line);
  };
  const source = (k, group, line) => note(from, k, group, line);
  const use = (k, group, line) => note(used, k, group, line);

  const gemOdds = +inCode('../../server/src/engine/gameplay.ts', /GEM_CHANCE = 1 \/ (\d+)/);
  source('rough_gem', 'Mining', `Now and then while ${skillLink('mining')} (about 1 in ${gemOdds})`);
  for (const f of FINDS) source(f.item, 'Gathering', `A lucky find while working at ${skillLink(f.skill)} level ${f.level} or higher (about 1 in ${Math.round(1 / f.chance)})`);
  for (const n of game.nodes) source(n.product, 'Gathering', `${link(id('resource', n.key), n.name)}, ${skillLink(n.skill)} level ${n.level}`);
  for (const c of game.crops) {
    source(c.produce, 'Farming', `Grown from ${itemLink(c.seed)}, ${skillLink('farming')} level ${c.level}`);
    use(c.seed, 'Planting', `Grows ${itemLink(c.produce)} at ${skillLink('farming')} level ${c.level}`);
  }
  const RELIC_BOSS = Object.fromEntries(Object.entries(RELIC_DROPS).map(([boss, id]) => [id, boss]));
  for (const s of SPECIES) {
    if (RELIC_BOSS[s.speciesId]) source(crateKey(s.speciesId), 'Dropped by', `${monsterLink(RELIC_BOSS[s.speciesId])} (very rarely)`);
    else source(crateKey(s.speciesId), 'Taming', `A tamed ${esc(s.name)}, crated at ${skillLink('taming')} level ${s.tamingLevelReq}`);
  }
  const STATION = {
    furnace: 'a furnace', anvil: 'an anvil', range_or_fire: 'a range or fire', ground: 'the open ground', pack: 'your pack', altar: 'an arcane altar', loom: 'a loom', shrine: 'an elemental shrine', hearth: 'a range or a lit fire', relicforge: 'a Relicforge in the Sanctum', pestle: 'your pestle and mortar',
  };
  const stationName = (s) => {
    const u = unlocks.find((x) => x.key === s);
    if (u) return `${esc(u.label.replace(/^The /, 'the '))} (opened by ${questLink(u.deed)})`;
    if (!STATION[s]) throw new Error(`wiki-data: no name for station ${s}`);
    return STATION[s];
  };
  for (const r of game.recipes) {
    const inputs = list(r.inputs.map((i) => stack(i.item, i.qty)));
    const how = `${skillLink(r.skill)} level ${r.level}${r.shrine ? `, ${r.shrine} shrine` : `, at ${stationName(r.station)}`}${r.deed ? `, after ${questLink(r.deed)}${r.also ? ` and ${questLink(r.also)}` : ''}` : ''}`;
    // a recharge gives back the piece it is given: it belongs under the materials, not as a way to get one
    if (r.key.startsWith('recharge_')) {
      for (const i of r.inputs.slice(1)) use(i.item, 'Recharging', `${stack(r.output.item)}: ${how}`);
      continue;
    }
    if (r.output) source(r.output.item, 'Making', `${inputs} → ${stack(r.output.item, r.output.qty)}: ${how}`);
    if (r.failItem) source(r.failItem, 'Making', `A dish burnt while cooking`);
    for (const i of r.inputs) use(i.item, 'Making', `${r.output ? stack(r.output.item, r.output.qty) : esc(r.key.startsWith('light_') ? 'A fire' : r.key)}: ${how}`);
  }
  for (const n of game.npcs) for (const d of n.drops) source(d.item, 'Dropped by', `${monsterLink(n.key)} (${chance(d.chance).toLowerCase()})`);
  for (const [k, drops] of Object.entries(CONTRACT_DROPS)) for (const d of drops) source(d.item, 'Warden contracts', `${monsterLink(k)}, while it is your contract (${chance(d.chance).toLowerCase()})`);
  for (const [master, drops] of Object.entries(MASTER_DROPS)) for (const d of drops) source(d.item, 'Warden contracts', `Any creature named by ${esc(MASTERS.find((m) => m.id === master).name)} (${chance(d.chance).toLowerCase()})`);
  source('monster_trophy', 'Warden contracts', `A rare find from a contract kill, and always from an Elder`);
  for (const s of game.shops) {
    const sn = s.key === 'arcane_emporium' ? 'The Arcane emporium' : 'Traders (general store)';
    for (const e of s.stock) source(e.item, 'Shops', `${sn}: ${num(e.price)} coins`);
  }
  const kit = JSON.parse(inCode('../../server/src/auth/service.ts', /STARTER_KIT: \[string, number\]\[\] = (\[.*\]);/).replaceAll("'", '"'));
  for (const [k] of kit) source(k, 'Starting out', 'Every new character has one in their pack');
  for (const q of deeds) {
    for (const [k, n] of q.reward.items) source(k, 'Quest rewards', `${questLink(q.id)}${n > 1 ? ` (${n})` : ''}`);
    for (const s of q.steps) if (s.check.kind === 'deliver') for (const i of s.check.items) use(i.item, 'Quests', `${questLink(q.id)}: hand over ${num(i.qty)}`);
  }
  for (const u of unlocks) if (u.kind === 'claim') source(u.item, 'Daily supplies', `${num(u.qty)} a day from ${esc(u.label.toLowerCase())}, opened by ${questLink(u.deed)}`);
  for (const s of LONGNIGHT_SHOP) source(s.id, 'The Long Night', `The Sexton's chest: ${s.marks} Vigil Marks`);
  for (const s of CRUCIBLE_SHOP) if (s.kind === 'cloak' || s.kind === 'lantern') source(s.id, 'Ashen Crucible', `Marshal Cael's stall: ${s.marks} Crucible Marks`);
  for (const s of VAULT_SHOP) source(s.id, 'Drowned Vault', `Tide-Reeve Vey's stall: ${s.marks} Salt Marks`);
  for (const s of CONVOY_SHOP) source(s.id, 'Black Convoy', `Wagonmaster Hesk's yard: ${s.seals} Road Seals`);
  for (const s of FORGE_SHOP) source(s.id, 'The Forge War', `Forgemaster Ulla's muster: ${s.marks} Forge Marks`);
  for (const f of FAIR_STALL) for (const k of f.gives) source(k, 'Solstice Fair', `The Quartermaster's stall: ${f.cost} Hearth Tokens (15 December to 5 January)`);
  for (const i of items) if (i.look?.family === 'crown') source(i.key, 'Revel Hall', `${itemLink('revel_cracker')} from the ${link('guide-revel', 'Revel Hall')}`);
  source('revel_cracker', 'Revel Hall', `A lucky find in the ${link('guide-revel', 'Revel Hall')} balloons`);
  // the fair's own prizes, oven and drift, and the two things only a master or a story hands over
  const rewards = [...inCode('../../server/src/engine/fair.ts', /const REWARDS: \[string, number\]\[\] = \[(.*)\];/).matchAll(/'(\w+)'/g)].map((m) => m[1]);
  const FAIR = `${link('guide-fair', 'Solstice Fair')}`;
  for (const k of rewards) source(k, 'Solstice Fair', `A prize for finishing ${link('quest-fair', 'The Stolen Hearthflame')}`);
  source('frostbeard_cap', 'Solstice Fair', `Unhook the beard from the ${itemLink('frostbeard_hood')}`);
  source('snowball_sack', 'Solstice Fair', `From the snow drift at the ${FAIR}`);
  source('mince_pie', 'Solstice Fair', `Baked in the oven at the ${FAIR} from the three ingredients`);
  source('half_mince_pie', 'Solstice Fair', `What is left after one bite of a ${itemLink('mince_pie')}`);
  for (const k of ['festive_flour', 'dried_currants', 'winter_apple']) source(k, 'Solstice Fair', `From the stores at the ${FAIR}`);
  source('trophy_mantle', 'Warden Masters', `Claimed from any master at ${skillLink('wardenry')} 99`);
  for (const s of game.quests) for (const step of s.steps) for (const [k] of step.reward?.items ?? []) source(k, 'Quest rewards', link('quest-story', s.name));
  source('sanctum_key', 'Shattered Sanctum', `Sometimes left by the creatures of the ${link('guide-sanctum', 'Sanctum')}`);
  source('spoil_key', 'The Deepwild', `Given to the victor when a player falls in the deeper ${link('guide-deepwild', 'Deepwild')}, holding what they dropped`);
  source('hearthstone', 'Inns', 'Bought with Favour from an innkeeper');

  const STAT = { accuracy: 'Accuracy', strength: 'Strength', defence: 'Defence', magicDefence: 'Magic defence', rangedAccuracy: 'Ranged accuracy', rangedStrength: 'Ranged strength', magicAccuracy: 'Magic accuracy', magicDamage: 'Magic damage' };
  const SLOT = { weapon: 'Weapon', head: 'Head', body: 'Body', legs: 'Legs', hands: 'Hands', feet: 'Feet', offhand: 'Shield hand', back: 'Back', neck: 'Necklace', ring: 'Ring' };
  const groupOf = (i) => (i.equip?.slot === 'weapon' ? 'Weapons' : i.equip ? 'Armour and clothing' : i.ammo ? 'Ammunition' : i.tool ? 'Tools' : i.potion || /_(draught|salve)$/.test(i.key) ? 'Draughts' : i.heal ? 'Food' : 'Materials and other');
  const kindText = { Weapons: 'a weapon', 'Armour and clothing': 'a piece of equipment', Ammunition: 'ammunition', Tools: 'a tool', Draughts: 'a draught', Food: 'food', 'Materials and other': 'an item' };

  for (const i of items) {
    const e = i.equip, group = groupOf(i);
    const requires = e ? list(e.requires.map((r) => `${skillLink(r.skill)} ${r.level}`)) : i.ammo ? `${skillLink('ranged')} ${i.ammo.level}` : i.tool && i.tool.level > 1 ? `Level ${i.tool.level}` : '';
    const box = [
      ...(e ? [['Worn on', SLOT[e.slot] + (e.twoHanded ? ' (uses both hands)' : '')]] : []),
      ...(requires && (!e || e.requires.some((r) => r.level > 1)) ? [['Needs', requires]] : []),
      ...(e?.speedTicks ? [['Attack speed', secs(e.speedTicks)]] : []),
      ...(e && e.range > 1 ? [['Range', `${e.range} tiles`]] : []),
      ...(e ? Object.entries(STAT).filter(([k]) => e[k]).map(([k, label]) => [label, `${e[k] > 0 ? '+' : ''}${showStat(e[k])}`]) : []),
      ...(i.ammo ? [['Ranged strength', `+${showStat(i.ammo.rangedStrength)}`]] : []),
      ...(i.heal ? [['Heals', `${i.heal} Hitpoints`]] : []),
      ['Value', `${num(i.value)} coins`],
      ['Can be traded', i.tradeable ? 'Yes' : 'No'],
      ['Stacks', i.stackable ? 'Yes' : 'No'],
    ];
    const potion = BREWS.find((b) => b.key === i.key);
    const set = i.set && WORK_SETS.find((w) => w.id === i.set);
    const does = [
      ...(i.note ? [esc(i.note)] : []),
      ...(i.perk ? [`${perkText(i.perk)}.`] : []),
      ...(i.effect ? [`Worn: ${EFFECT_TEXT[i.effect]}.`] : []),
      ...(JEWEL_USES[i.key]?.recharge ? [`Recharged at a furnace, with a chisel, at Crafting ${JEWEL_USES[i.key].recharge.level}: ${list(JEWEL_USES[i.key].recharge.from.map(([k, n]) => stack(k, n)))}. The dull piece must be in your pack.`] : []),
      ...(set ? [`Part of the ${esc(set.name)}. All four worn: ${EFFECT_TEXT[set.effect]}.`] : []),
      ...(!potion && i.potion ? [`${potionText(i.potion)}.`] : []),
      ...(i.feed ? [`Gives your mount ${i.feed} stamina.`] : []),
      ...(i.calm ? [`Used up with a tether throw: +${Math.round(i.calm * 100)}% to tame.`] : []),
      ...(i.treat ? [`Fed to your companion: ${i.treat} Companion XP.`] : []),
    ];
    const summary = `<b>${esc(i.name)}</b> is ${kindText[group]} in Wyrdmere.${i.heal ? ` Eating or drinking it heals ${i.heal} Hitpoints.` : ''}${potion?.effect ? ` It gives +${potion.amount} ${potion.effect === 'arcane' ? 'Ranged and Magic' : potion.effect === 'accuracy' ? 'to hit' : potion.effect === 'gathering' ? 'per cent to gathering' : cap(potion.effect)} for ten minutes.` : ''}${requires && e ? ` Wearing it needs ${requires}.` : ''}`;
    const groups = (m) => [...(m.get(i.key) ?? [])].map(([g, lines]) => `<h3>${g}</h3>${ul([...lines])}`).join('');
    add({ id: id('item', i.key), title: i.name, cat: 'items', group, icon: i.key, box, summary,
      body: (does.length ? section('What it does', ul(does)) : '') + section('Where to get it', groups(from)) + section('Used for', groups(used)) });
  }

  /* ------------------------------------------------ resources ------------------------------------------------ */
  const gathered = new Map(map.gather.flatMap((g) => g.nodes.map((n) => [n.key, n])));
  for (const n of game.nodes) {
    const where = gathered.get(n.key);
    const lines = (where?.spots ?? []).map((s) => ('level' in s ? `Deepwild level ${s.level}, near ${placeLink(s.near)}. Other players can attack you there.` : `Near ${placeLink(s.near)}`));
    add({ id: id('resource', n.key), title: n.name, cat: 'resources', group: skillName(n.skill),
      summary: `<b>${esc(n.name)}</b> is gathered with ${skillLink(n.skill)} at level ${n.level} and gives ${itemLink(n.product)}.`,
      box: [['Skill', skillLink(n.skill)], ['Level', n.level], ['Experience', n.xp], ['Gives', itemLink(n.product)], ['Tool', n.tool === 'hands' ? 'Your hands' : cap(n.tool)]],
      spot: where?.spots[0] ? [where.spots[0].x, where.spots[0].y] : null,
      body: section('Where to find it', ul(lines) + (lines.length ? '<p>The <a href="/map">world map</a> marks it.</p>' : '')) });
  }

  /* ------------------------------------------------ skills ------------------------------------------------ */
  const useOf = Object.fromEntries([...read('./site-data.mjs').matchAll(/^ {2}(\w+): \['\w+', '((?:[^'\\]|\\.)*)'\],$/gm)].map(([, k, v]) => [k, v.replace(/\\'/g, "'")]));
  const xpNote = `<p>Experience figures are what an action is worth. All of it is paid up to level ${BALANCE.xpEaseFrom}; after that the share paid changes, moving to the skill's own share by level ${BALANCE.xpEaseTo}, set so that level 99 takes about 100 hours in each.</p>`;
  for (const s of game.skills) {
    if (!useOf[s.id]) throw new Error(`wiki-data: no description for skill ${s.id}`);
    const nodes = game.nodes.filter((n) => n.skill === s.id).sort((a, b) => a.level - b.level);
    const recipes = game.recipes.filter((r) => r.skill === s.id && r.output && !r.key.startsWith('recharge_')).sort((a, b) => a.level - b.level);
    const fires = s.id === 'firemaking' ? game.recipes.filter((r) => r.key.startsWith('light_')) : [];
    const gear = items.filter((i) => i.equip?.requires.some((r) => r.skill === s.id && r.level > 1)).sort((a, b) => a.equip.requires[0].level - b.equip.requires[0].level);
    const needing = deeds.filter((q) => q.requires.skills.some(([k]) => k === s.id));
    add({ id: id('skill', s.id), title: s.name, cat: 'skills', group: s.combat ? 'Combat skills' : 'Other skills',
      summary: `<b>${esc(s.name)}</b> is one of the ${game.skills.length} skills in Wyrdmere. ${useOf[s.id]}`,
      box: [['Type', s.combat ? 'Combat' : 'Skilling'], ['Highest level', 99]],
      body: section('Gathering', table(['Level', 'Resource', 'Gives', 'Experience'], nodes.map((n) => [n.level, link(id('resource', n.key), n.name), itemLink(n.product), n.xp])))
        + section('Planting', s.id === 'farming' ? table(['Level', 'Crop', 'Grows in', 'Experience'], game.crops.map((c) => [c.level, itemLink(c.produce), `${c.growMs / 60_000} minutes`, c.xp])) : '')
        + section('Logs you can light', table(['Level', 'Logs', 'Experience'], fires.map((r) => [r.level, itemLink(r.inputs[0].item), r.xp])))
        + section('What it makes', table(['Level', 'Makes', 'From', 'Experience'], recipes.map((r) => [r.level, stack(r.output.item, r.output.qty), list(r.inputs.map((i) => stack(i.item, i.qty))), r.xp])))
        + section('Gear it unlocks', table(['Level', 'Item'], gear.map((i) => [i.equip.requires.find((r) => r.skill === s.id).level, itemLink(i.key)])))
        + section('Quests that ask for it', table(['Quest', 'Level'], needing.map((q) => [questLink(q.id), q.requires.skills.find(([k]) => k === s.id)[1]])))
        + (nodes.length || recipes.length || s.id === 'farming' ? xpNote : '') });
  }

  /* ------------------------------------------------ monsters ------------------------------------------------ */
  const mapped = new Map(map.monsters.map((m) => [m.key, m]));
  for (const n of game.npcs) {
    const m = mapped.get(n.key);
    const boss = WARDEN_BOSSES.includes(n.key) || n.key === 'stone_warden' || !!n.quest || !!m?.boss;
    const inQuests = deeds.filter((q) => q.steps.some((s) => s.check.stat === `kill_${n.key}`));
    const contracts = MASTERS.flatMap((w) => w.targets.filter((t) => t.kinds.includes(n.key)).map((t) => `${esc(w.name)} in ${placeLink(w.home)}, at ${skillLink('wardenry')} ${t.level}. ${esc(t.tip)}`));
    let where = [];
    if (n.quest) where = [`Fought only by those on the quest ${questLink(n.quest)}.`];
    else if (n.key === 'courtyard_rat') where = [`The rat pen in ${link('place-wayfarers-reach', map.court.name)}`];
    else if (m?.under) where = [`In the ${link('guide-sanctum', 'Shattered Sanctum')}, down the breach outside ${placeLink(m.safe[0])}`];
    else if (m) where = [...m.safe.map((p) => `Around ${placeLink(p)}`), ...(m.deep ? [`In the ${link('guide-deepwild', 'Deepwild')}, level ${m.deep[0] === m.deep[1] ? m.deep[0] : `${m.deep[0]} to ${m.deep[1]}`}`] : [])];
    add({ id: id('monster', n.key), title: n.name, cat: 'monsters', group: boss ? 'Bosses' : 'Creatures',
      summary: `<b>${esc(n.name)}</b> is a level ${n.combatLevel} ${boss ? 'boss' : 'creature'} of Wyrdmere. It ${n.aggressive ? 'attacks on sight' : 'leaves you alone until you attack it'}.`,
      box: [['Combat level', n.combatLevel], ['Hitpoints', n.hitpoints], ['Highest hit', n.maxHit], ['Attacks with', cap(n.attackStyle)], ['Attack speed', secs(n.attackSpeedTicks)], ...(n.weakness ? [['Weak to', `${cap(n.weakness)} magic`]] : []), ...(n.resist ? [['Resists', `${cap(n.resist)} magic`]] : []), ['Comes back after', secs(n.respawnTicks)]],
      spot: m && !m.under && m.spots[0] ? [m.spots[0].x, m.spots[0].y] : null,
      body: section('Where to find it', ul(where))
        + (n.slam ? '<p>It marks the ground before its heaviest blows: get off the marks and they miss. Some cover one tile, some nine. It learns a style you keep to, so change your attack when it says so. Near the end it turns faster and harder.</p>' : '')
        + section('What it drops', table(['Item', 'How many', 'How often'], n.drops.map((d) => [itemLink(d.item), qty(d.min, d.max), chance(d.chance)])))
        + section('Extra spoils on a contract', table(['Item', 'How many', 'How often'], (CONTRACT_DROPS[n.key] ?? []).map((d) => [itemLink(d.item), qty(d.min, d.max), chance(d.chance)])))
        + section('Quests', ul(inQuests.map((q) => questLink(q.id))))
        + section('Warden contracts', ul(contracts)) });
  }

  /* ------------------------------------------------ quests ------------------------------------------------ */
  const TIER = { errand: 'Errands', tale: 'Tales', saga: 'Sagas' };
  for (const q of deeds) {
    const giver = person(q.giver.npc, q.giver.home);
    const r = q.requires;
    const needs = [...r.skills.map(([k, l]) => `${skillLink(k)} ${l}`), ...(r.combat ? [`Combat level ${r.combat}`] : []), ...r.deeds.map(questLink), ...(r.renown ? [`${r.renown} ${link('guide-quests', 'Renown')}`] : [])];
    const bring = q.items.map((i) => ('tool' in i ? esc(i.label) : stack(i.item, i.qty)));
    const rewards = [`${RENOWN_BY_TIER[q.tier]} ${link('guide-quests', 'Renown')}`, ...(q.reward.coins ? [`${num(q.reward.coins)} ${itemLink('coins')}`] : []), ...q.reward.xp.map(([s, x]) => `${num(x)} ${skillLink(s)} experience`), ...q.reward.items.map(([k, n]) => stack(k, n))];
    const opens = [...new Set(unlocks.filter((u) => u.deed === q.id && u.text).map((u) => esc(u.text)))];
    const next = deeds.filter((x) => x.requires.deeds.includes(q.id));
    const bulk = q.steps.some((s) => s.check.kind === 'deliver' && bulkHandOver(s.check.items, (k) => !!itemOf(k)?.stackable));
    add({ id: id('quest', q.id), title: q.name, cat: 'quests', group: TIER[q.tier],
      summary: `<b>${esc(q.name)}</b> is ${q.tier === 'errand' ? 'an errand' : `a ${q.tier}`}, a quest given by ${personLink(giver)} in ${homeLink(q.giver.home)}.`,
      box: [['Kind', cap(q.tier)], ['Speak to', personLink(giver)], ['Where', homeLink(q.giver.home)], ['Renown', RENOWN_BY_TIER[q.tier]]],
      body: section('In their words', `<blockquote>${q.offer.map((l) => `<p>${esc(l)}</p>`).join('')}</blockquote>`)
        + section('What you need', needs.length ? ul(needs) : '<p>Nothing. Anyone can start it.</p>')
        + section('What to bring', ul(bring) + (bulk ? '<p>This hand-over is too big for your pack, so what you have in the bank counts too.</p>' : ''))
        + section('Steps', `<ol>${q.steps.map((s) => `<li>${esc(s.text)}</li>`).join('')}</ol>`)
        + section('Rewards', ul(rewards))
        + section('What it opens', ul(opens))
        + section('Leads on to', ul(next.map((x) => questLink(x.id)))) });
  }
  for (const s of game.quests) {
    let body = '', open = false;
    for (const step of s.steps) {
      if (step.chapter) { body += `${open ? '</ol>' : ''}<h2>${esc(step.chapter)}</h2><ol>`; open = true; }
      const r = step.reward, got = r ? [...(r.coins ? [`${num(r.coins)} coins`] : []), ...(r.xp ? [`${skillName(r.skill)} experience`] : []), ...r.items.map(([k, n]) => stack(k, n))] : [];
      body += `<li>${esc(step.text)}${got.length ? ` <span class="dim">(reward: ${list(got)})</span>` : ''}</li>`;
    }
    add({ id: 'quest-story', title: s.name, cat: 'quests', group: 'The story',
      summary: `<b>${esc(s.name)}</b> is the story of Wyrdmere. The Ember Hearths are failing, and Hollowmere's has gone cold.`,
      box: [['Kind', 'Main story'], ['Starts with', 'Wren the Guide'], ['Where', placeLink('Hollowmere')]], body: body + (open ? '</ol>' : '') });
  }
  add({ id: 'quest-fair', title: 'The Stolen Hearthflame', cat: 'quests', group: 'Seasonal',
    summary: `<b>The Stolen Hearthflame</b> is the quest of the ${link('guide-fair', 'Solstice Fair')}, held in ${placeLink('Thistlecombe')} from 15 December to 5 January.`,
    box: [['Kind', 'Seasonal'], ['Where', placeLink('Thistlecombe')]], body: section('Steps', `<ol>${FAIR_STEPS.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>`) });

  /* ------------------------------------------------ people articles ------------------------------------------------ */
  for (const p of people.values()) {
    const at = standing.find((o) => o.k === p.kind && (o.home ?? nearest(o.x, o.y).name) === p.home);
    add({ id: p.id, title: p.name, cat: 'people', group: p.master ? 'Warden Masters' : 'Quest people',
      summary: `<b>${esc(p.name)}</b> ${p.master ? `is a Warden Master who hands out ${skillLink('wardenry')} contracts` : 'can be found'} in ${homeLink(p.home)}.`,
      box: [['Home', homeLink(p.home)], ...(p.master ? [['Needs', list([...(p.master.combat ? [`Combat level ${p.master.combat}`] : []), ...(p.master.renown ? [`${p.master.renown} Renown`] : [])]) || 'Nothing'], ['Bounty Marks a contract', p.master.marks]] : [])],
      spot: at ? [at.x, at.y] : null,
      body: (p.master ? `<blockquote><p>${esc(p.master.greet)}</p></blockquote>${section('Contracts', table(['Wardenry', 'Target', 'How many', 'Advice'], p.master.targets.map((t) => [t.level, list(t.kinds.map(monsterLink)), qty(...t.count), esc(t.tip)])))}` : '')
        + section('Quests they give', ul(p.gives.map(questLink))) + section('Quests they take part in', ul(p.helps.map(questLink))) });
  }

  /* ------------------------------------------------ places ------------------------------------------------ */
  const HAS = { bank: 'Bank', exchange: 'The Exchange', trader: 'Trader', furnace: 'Furnace', anvil: 'Anvil', range: 'Cooking range', inn: 'Inn', loom: 'Loom', altar: 'Arcane altar', patch: 'Farm patches' };
  const tp = teleportTable(data.settlements);
  for (const s of map.places) {
    const here = [...people.values()].filter((p) => p.home === s.name);
    const creatures = map.monsters.filter((m) => !m.under && m.safe.includes(s.name));
    const res = map.gather.flatMap((g) => g.nodes.filter((n) => n.spots.some((x) => x.near === s.name && !('level' in x))));
    const opened = unlocks.filter((u) => {
      if (!u.text) return false;
      const i = data.obj.findIndex((o) => o?.k === u.key);
      return i >= 0 && data.obj[i].home === s.name;
    });
    const type = s.capital ? 'capital city' : s.type;
    add({ id: id('place', s.name), title: s.name, cat: 'places', group: s.type === 'city' ? 'Cities' : s.type === 'town' ? 'Towns' : 'Villages',
      summary: `<b>${esc(s.name)}</b> is ${s.capital ? 'the' : 'a'} ${type} of Wyrdmere.${s.start ? ' New players arrive here once they leave the starter yard.' : ''}`,
      box: [['Kind', cap(type)], ['Teleport', `${skillLink('magic')} ${tp.find((t) => t.name === s.name).level}`], ['Has', s.has.map((h) => HAS[h] ?? h).join(', ') || 'No services']],
      spot: [s.x, s.y],
      body: section('People', ul(here.map((p) => personLink(p) + (p.gives.length ? `: ${list(p.gives.map(questLink))}` : ''))))
        + section('Creatures nearby', ul(creatures.map((m) => `${monsterLink(m.key)} (level ${m.level})`)))
        + section('Resources nearby', ul(res.map((n) => `${link(id('resource', n.key), n.name)} (level ${n.level})`)))
        + section('Opened by quests', ul(opened.map((u) => `${esc(u.text)} (${questLink(u.deed)})`)))
        + '<p>The <a href="/map">world map</a> shows where it lies.</p>' });
  }
  const yard = courtyardOf(data);
  add({ id: 'place-wayfarers-reach', title: map.court.name, cat: 'places', group: 'Other places',
    summary: `<b>${esc(map.court.name)}</b> is the walled yard south of ${placeLink(map.court.near)} where every new character wakes.`,
    box: [['Kind', 'Starter yard'], ['Guide', 'Wren the Guide']], spot: [yard.gate.x, yard.gate.y],
    body: section('First steps', questLink(COURT_DEED) ? `<p>Wren takes you through ${questLink(COURT_DEED)}.</p>` : '') });
  for (const sh of map.shrines) add({ id: id('place', `${sh.element} shrine`), title: `${cap(sh.element)} shrine`, cat: 'places', group: 'Other places',
    summary: `The <b>${esc(cap(sh.element))} shrine</b> stands near ${placeLink(sh.near)}. Bring a blank orb to charge it, or raw aether to split into shards.`,
    box: [['Element', cap(sh.element)], ['Near', placeLink(sh.near)]], spot: [sh.x, sh.y], body: '' });

  /* ------------------------------------------------ the guide's chapters, as they stand ------------------------------------------------ */
  const GROUPS = { ember: 'The world', first: 'Getting started', controls: 'Getting started', tools: 'Getting started', ways: 'Getting started', deepwild: 'The world', crucible: 'Minigames', longnight: 'Minigames', vault: 'Minigames', gallows: 'Minigames', convoy: 'Minigames', liarsbones: 'Minigames', forge: 'Minigames', bastion: 'Minigames', living: 'The world', sanctum: 'The world', palehythe: 'The world', revel: 'The world', fair: 'The world', teleports: 'The world' };
  const guide = guideHtml(read(GUIDE));
  for (const [, chapter, inner] of guide.matchAll(/<section class="panel" id="(\w+)"[^>]*>([\s\S]*?)<\/section>/g)) {
    const h = /<h2 id="h-\w+">([\s\S]*?)<\/h2>/.exec(inner);
    if (!h) throw new Error(`wiki-data: guide chapter ${chapter} has no heading`);
    const body = inner.replace(h[0], '').replace(/<\/?details[^>]*>|<summary>[\s\S]*?<\/summary>/g, '').replace(/href="#(\w+)"/g, 'href="#guide-$1"');
    add({ id: `guide-${chapter}`, title: h[1].replace(/^Minigames: the /, 'The '), cat: 'guide', group: GROUPS[chapter] ?? 'How it works', summary: '', body });
  }
  add({ id: 'guide-renown-rewards', title: 'Renown rewards', cat: 'guide', group: 'How it works',
    summary: `<b>Renown</b> is the total of the quests you have finished. These rewards open as it grows, and stay open.`,
    body: table(['Renown', 'Reward', 'What it does'], MILESTONES.filter((m) => m.at !== RENOWN_AT.cape).map((m) => [m.at, esc(m.name), esc(m.text)])) });
  add({ id: 'guide-warden-gear', title: 'Warden gear', cat: 'guide', group: 'How it works',
    summary: `The signature things of ${skillLink('wardenry')}, and how each is come by.`,
    body: table(['Thing', 'Marks', 'How', 'What it does'], SIGNATURE.map((x) => [esc(x.name), x.cost ?? '', esc(x.how), esc(x.what)])) });
  add({ id: 'wyrdmere', title: 'Wyrdmere', cat: 'guide', group: 'Getting started',
    summary: `<b>Wyrdmere</b> is a free fantasy MMORPG played in the browser, on a phone or a computer. The Ember Hearths are failing and the wild is creeping south.`,
    box: [['Skills', game.skills.length], ['Quests', game.deeds.length], ['Cities, towns and villages', map.places.length], ['Teleports end at', `Deepwild level ${TIER_FROM[4] - 1}`]],
    body: section('The story', `<p>The story begins with ${link('quest-story', game.quests[0].name)}.</p>`)
      + section('Places', ul(map.places.filter((p) => p.type === 'city').map((p) => placeLink(p.name))))
      + section('Learn to play', ul([link('guide-first', 'First steps'), link('guide-controls', 'Controls'), link('guide-combat', 'Fighting'), link('guide-trade', 'Banks and trading')])) });

  // an article with nothing to say about where a thing comes from should not pretend: say so in the build log
  const unsourced = items.filter((i) => !from.has(i.key)).map((i) => i.key);
  return { articles: [...articles.values()], unsourced };
}
