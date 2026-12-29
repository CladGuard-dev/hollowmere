// The skill guide must say what the game really does: every unlock once, in the right place, and advice
// that can be acted on by the player it is given to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, spawnMonsters, spawnBeasts, World } from '@hollowmere/world';
import { MASTERS, SPECIES, loadGameData } from '@hollowmere/game-data';
import { teleportTable, gatherChance, xpForLevel } from '@hollowmere/shared';
import { makeGuideData, nextLevel, rowState } from '../src/skill-guide-data.js';
import { makeAdvisor } from '../src/skill-guide-advice.js';
import { makeFinder, whereWords } from '../src/skill-guide-world.js';
import { makeXpRate, timeToGo, formatTime, PAUSE_MS, WINDOW_MS } from '../src/xp-rate.js';

const GD = loadGameData();
const world = new World(loadWorld());
const teleports = teleportTable(world.data.settlements);
const data = makeGuideData(GD, teleports);
const finder = makeFinder(world.data, [...spawnMonsters(world), ...spawnBeasts(world, new Set())]);
const found = new Map();
const FROM = [world.spawn.x, world.spawn.y];
const find = (spec) => { const k = JSON.stringify(spec); if (!found.has(k)) found.set(k, finder.find(spec, FROM)); return found.get(k); };
const advisor = makeAdvisor(data, find);
const SKILLS = GD.skills.map((s) => s.id);
const state = ({ levels = {}, inv = {}, worn = [], bank = null, belt = [], style = 'attack' } = {}) => ({
  belt,
  level: (s) => levels[s] ?? (s === 'hitpoints' ? 10 : 1), inv: new Map(Object.entries(inv)), worn: Array.from({ length: 11 }, (_, i) => worn[i] ?? null), bank: bank && new Map(Object.entries(bank)), style,
});

test('every unlock in the game appears once, in the right skill, at the right level', () => {
  const want = [];
  for (const n of GD.nodes) want.push(`${n.skill}|node:${n.key}|${n.level}`);
  for (const r of GD.recipes) want.push(`${r.skill}|recipe:${r.key}|${r.level}`);
  const toolSkill = { axe: 'woodcutting', pickaxe: 'mining', harpoon: 'fishing', net: 'fishing', rod: 'fishing', tinderbox: 'firemaking', hammer: 'smithing', knife: 'fletching', needle: 'crafting', chisel: 'crafting', neck_mould: 'crafting', ring_mould: 'crafting', tongs: 'smithing', sickle: 'farming' };
  for (const i of GD.items) {
    const at = new Map();
    for (const r of i.equip?.requires ?? []) at.set(r.skill, r.level);
    if (i.tool) at.set(toolSkill[i.tool.kind], ['axe', 'pickaxe', 'harpoon', 'rod'].includes(i.tool.kind) ? i.tool.level : 1);
    if (i.ammo) at.set('ranged', i.ammo.level);
    for (const [skill, level] of at) want.push(`${skill}|item:${i.key}|${level}`);
  }
  for (const c of GD.crops) want.push(`farming|crop:${c.key}|${c.level}`);
  for (const m of MASTERS) for (const t of m.targets) want.push(`wardenry|contract:${t.kinds[0]}|${t.level}`);
  for (const s of SPECIES.filter((x) => x.npcKey)) {
    want.push(`taming|beast:${s.speciesId}|${s.tamingLevelReq}`);
    if (s.ridingLevelReq) want.push(`riding|beast:${s.speciesId}|${s.ridingLevelReq}`);
    if (s.companionRole) want.push(`companion|beast:${s.speciesId}|${s.companionLevelReq ?? 1}`);
  }
  for (const t of teleports) want.push(`magic|teleport:${t.name}|${t.level}`);
  const got = SKILLS.flatMap((s) => data.rows(s).flatMap((r) => r.members.map((m) => `${s}|${m.id.replace(/@.*/, '')}|${m.level}`)));
  assert.equal(got.length, new Set(got).size, 'nothing twice');
  assert.deepEqual([...got].sort(), [...want].sort());
});

test('rows are in level order, a tier of gear is one row, and empty tabs are left out', () => {
  for (const s of SKILLS) {
    const rows = data.rows(s), levels = rows.map((r) => r.level);
    assert.deepEqual(levels, [...levels].sort((a, b) => a - b), s);
    for (const [id] of data.tabs(s)) if (id !== 'all' && id !== 'training') assert.ok(rows.some((r) => r.cat === id), `${s} ${id}`);
  }
  assert.equal(data.rows('attack').find((r) => r.name === 'Tin weapons').members.length, 6);
  assert.equal(data.rows('ranged').find((r) => r.name === 'Ash bows').members.length, 3);
  assert.deepEqual(data.tabs('woodcutting').map((t) => t[1]), ['All unlocks', 'Trees & logs', 'Axes', 'Gear', 'Training']);
  assert.ok(data.rows('smithing').length <= 131, 'three hundred recipes read as a short list'); // about forty hearthwares, a few rings, a great crossbow and a lantern are forged, each its own row
});

test('unlocked, next and locked', () => {
  const rows = data.rows('woodcutting'), next = nextLevel(rows, 42);
  assert.equal(next, 44);
  const by = Object.fromEntries(rows.map((r) => [r.name, rowState(r, 42, next)]));
  assert.equal(by['Silverbark tree'], 'unlocked');
  assert.equal(by['Ghostwood tree'], 'locked');
  assert.equal(by['Starwood tree'], 'locked');
  assert.equal(nextLevel(rows, 99), Infinity);
});

/** Judged without the advisor's help: could this player do that, right now? */
function canDo(st, step) {
  const have = (k) => (st.inv.get(k) ?? 0) + st.worn.filter((w) => w === k).length;
  const holdsTool = (kind, skill) => [st.worn[0], ...st.inv.keys()].some((k) => { const t = k && GD.itemMap.get(k)?.tool; return t?.kind === kind && (!skill || st.level(skill) >= t.level); });
  const meets = (k) => GD.itemMap.get(k).equip.requires.every((r) => st.level(r.skill) >= r.level);
  switch (step.do) {
    case 'gather': { const n = GD.nodes.find((x) => x.key === step.node); return st.level(n.skill) >= n.level && (n.tool === 'hands' || holdsTool(n.tool, { axe: 'woodcutting', pickaxe: 'mining', harpoon: 'fishing', rod: 'fishing' }[n.tool])); }
    case 'make': { const r = GD.recipes.find((x) => x.key === step.recipe); return st.level(r.skill) >= r.level && r.inputs.every((i) => have(i.item) >= i.qty) && (!r.tool || holdsTool(r.tool)); }
    case 'fight': return GD.npcs.some((n) => n.key === step.npc);
    case 'shop': return GD.shops.find((s) => s.key === 'general_store').stock.some((e) => e.item === step.item && e.price === step.price) && have('coins') >= step.price;
    case 'bank': return (st.bank?.get(step.item) ?? 0) > 0;
    case 'cast': return st.level('magic') >= teleports.find((t) => t.name === step.teleport).level;
    case 'plant': { const c = GD.crops.find((x) => x.key === step.crop); return st.level('farming') >= c.level && have(c.seed) > 0; }
    case 'equip': return have(step.item) > 0 && meets(step.item);
    case 'unequip': return st.worn.includes(step.item);
    default: return false;
  }
}

test('a brand new player with nothing is still told something they can do, for all fifteen skills', () => {
  const st = state();
  for (const s of SKILLS) {
    const a = advisor.advise(s, st);
    assert.ok(a, s);
    assert.ok(canDo(st, a.step), `${s}: ${JSON.stringify(a.step)}`);
    if (a.step.spec) assert.ok(a.place, `${s}: the place is known`);
  }
});

test('whatever the player carries, the first step is one they can take', () => {
  let seed = 5;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const some = (n) => Array.from({ length: n }, () => GD.items[Math.floor(rand() * GD.items.length)].key);
  for (let run = 0; run < 60; run++) {
    const levels = Object.fromEntries(SKILLS.map((s) => [s, 1 + Math.floor(rand() * 99)]));
    const inv = Object.fromEntries(some(Math.floor(rand() * 14)).map((k) => [k, 1 + Math.floor(rand() * 40)]));
    if (rand() < 0.6) inv.coins = Math.floor(rand() * 2000);
    const probe = state({ levels });
    const weapons = GD.items.filter((i) => i.equip?.slot === 'weapon' && i.equip.requires.every((r) => probe.level(r.skill) >= r.level));
    const st = state({ levels, inv, worn: rand() < 0.7 ? [weapons[Math.floor(rand() * weapons.length)]?.key] : [], bank: rand() < 0.3 ? Object.fromEntries(some(5).map((k) => [k, 3])) : null });
    for (const s of SKILLS) {
      const a = advisor.advise(s, st);
      assert.ok(a, `${run} ${s} ${JSON.stringify(levels)}`);
      assert.ok(canDo(st, a.step), `${run} ${s} at ${levels[s]}: ${JSON.stringify(a.step)} inv=${JSON.stringify(inv)}`);
    }
  }
});

test('gathering advice stays out of the Deepwild while there is anything else, and says so when there is not', () => {
  const st = state({ levels: { woodcutting: 75 }, inv: { voidalloy_axe: 1 } });
  const a = advisor.advise('woodcutting', st);
  assert.equal(a.place.deep, false);
  assert.ok(a.place.y >= world.data.deepwildY);
  const onlyWild = makeAdvisor(data, (spec) => ({ safe: null, wild: find(spec).wild ?? find(spec).safe }));
  assert.equal(onlyWild.advise('woodcutting', st).place.deep, true);
});

test('the chance shown is the chance the server rolls', () => {
  for (const [level, axe] of [[1, 'tin_axe'], [42, 'cobalt_axe'], [99, 'voidalloy_axe']]) {
    const a = advisor.advise('woodcutting', state({ levels: { woodcutting: level }, inv: { [axe]: 1 } }));
    const node = GD.nodes.find((n) => n.key === a.step.node);
    assert.equal(a.chance, gatherChance(level, node.level, GD.itemMap.get(axe).tool.tier));
  }
});

test('XP per hour: a dash until there is enough, pauses when you stop, and time to level follows', () => {
  let t = 1_000_000;
  const rate = makeXpRate(() => t);
  rate.session('a');
  assert.deepEqual(rate.read('mining'), { gained: 0, perHour: null, paused: false });
  for (let i = 0; i < 3; i++) (rate.gain('mining', 35), (t += 6000));
  assert.equal(rate.read('mining').perHour, null, 'three gains are not enough');
  for (let i = 0; i < 7; i++) (rate.gain('mining', 35), (t += 6000));
  assert.equal(Math.round(rate.read('mining').perHour), 21_000, '35 XP every 6 seconds');
  assert.equal(rate.read('mining').gained, 350);
  t += 10 * 60_000;
  assert.equal(rate.read('mining').paused, true);
  assert.equal(Math.round(rate.read('mining').perHour), 21_000, 'standing still does not drag it down');
  for (let i = 0; i < 6; i++) (rate.gain('mining', 35), (t += 6000));
  assert.equal(Math.round(rate.read('mining').perHour), 21_000, 'nor does the gap itself');
  assert.equal(rate.read('mining').paused, false);
  // old stretches fall out of the window
  for (let i = 0; i < WINDOW_MS / 3000 + 5; i++) (rate.gain('mining', 35), (t += 3000));
  assert.equal(Math.round(rate.read('mining').perHour), 42_000);
  assert.ok(PAUSE_MS >= 30_000);
  rate.session('b');
  assert.equal(rate.read('mining').gained, 0, 'another character starts afresh');

  assert.equal(timeToGo(21_000, 21_000), 3_600_000);
  assert.equal(timeToGo(0, 21_000), null, 'nothing left at level 99');
  assert.equal(timeToGo(100, null), null);
  assert.equal(formatTime(null), '—');
  assert.equal(formatTime(18 * 60_000), '~18 min');
  assert.equal(formatTime(3_600_000 * 3 + 60_000), '~3 h 01 min');
  assert.ok(xpForLevel(99) > xpForLevel(98));
});

test('directions read like directions', () => {
  const s = world.data.settlements[0];
  assert.match(whereWords(world.data, [s.x, s.y], { x: s.x + 1, y: s.y }), new RegExp(`Right beside you, in ${s.name}`));
  assert.match(whereWords(world.data, [s.x, s.y + 200], { x: s.x, y: s.y }), /^200 paces north, in /);
});

test('a craft that would mean going into the Deepwild is passed over while there is a safe one', () => {
  const st = state({ levels: Object.fromEntries(SKILLS.map((s) => [s, 99])), inv: { coins: 100000, voidalloy_longsword: 1 }, worn: ['voidalloy_longsword'] });
  for (const s of ['cooking', 'firemaking', 'smithing', 'fletching', 'crafting', 'magic']) {
    const a = advisor.advise(s, st);
    assert.ok(!a.place?.deep, `${s}: ${a.title} ${a.step.text}`);
  }
});

test('a bow and arrows that can be bought are bought, not made the long way', () => {
  const a = advisor.advise('ranged', state({ inv: { coins: 100 } }));
  assert.equal(a.step.do, 'shop');
  assert.equal(a.step.item, 'tin_arrows');
  assert.match(a.then, /^Buy an ash shortbow .*, then wield your ash shortbow/);
});

test('whips: each is made from its dropped part, listed where it is made and where it is wielded', () => {
  const whips = GD.items.filter((i) => i.key.endsWith('_whip'));
  assert.equal(whips.length, 4);
  for (const w of whips) {
    const r = data.madeBy.get(w.key)[0];
    const made = data.rows(r.skill).find((x) => x.members.some((m) => m.id === `recipe:${r.key}`));
    assert.equal(made.cat, 'weapons', w.name);
    for (const s of ['attack', 'strength']) assert.ok(data.rows(s).some((x) => x.members.some((m) => m.id === `item:${w.key}@${s}`)), `${s} ${w.name}`);
    const part = r.inputs.find((i) => /_(coil|vine|shard|core)$/.test(i.item)).item;
    assert.match(data.sources(part)[0].text, /^Dropped by /, part);
  }
});

test('a sword in the pack is taken over an axe in the hand, and the axe is used if it is all there is', () => {
  const armed = advisor.advise('attack', state({ inv: { tin_shortsword: 1 }, worn: ['tin_axe'] }));
  assert.equal(armed.step.do, 'equip');
  assert.equal(armed.step.item, 'tin_shortsword');
  assert.equal(advisor.advise('attack', state({ worn: ['tin_axe'] })).step.do, 'fight');
});

test('a tool on the belt is never something to buy or go and fetch', () => {
  const said = (st, skill) => JSON.stringify(advisor.advise(skill, st));
  const levels = { fletching: 42, firemaking: 42 }, inv = { coins: 500, ironwood_logs: 20 };
  for (const [skill, tool, name] of [['fletching', 'fletching_knife', 'fletching knife'], ['firemaking', 'tinderbox', 'tinderbox']]) {
    assert.match(said(state({ levels, inv }), skill), new RegExp(`Buy an? ${name}`));
    assert.doesNotMatch(said(state({ levels, inv, belt: [tool] }), skill), new RegExp(`Buy an? ${name}`));
  }
  assert.equal(advisor.toolInUse(state({ belt: ['small_net'] }), 'net')?.key, 'small_net');
});
