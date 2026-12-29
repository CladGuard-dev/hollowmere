// What each skill unlocks and how it is done, read from @hollowmere/game-data as it stands, so the guide
// can never fall behind the game. Pure: no page, no world. (Advice on what to do now is skill-guide-advice.js.)
import { MASTERS, SPECIES, FINDS, WORK_SETS, WARE_ART } from '@hollowmere/game-data';
import { METALS, WOODS, HIDES, FABRICS, UNLOCKS, unlockMap } from '@hollowmere/game-data';
import { teleportXp, plantXp, combatXp } from '@hollowmere/shared';

export const SHOP_KEY = 'general_store'; // the only stocked shop a player can open: the Trader in each settlement
export const TOOL_SKILL = { axe: 'woodcutting', pickaxe: 'mining', harpoon: 'fishing', rod: 'fishing' };
/** The skill that the tools nobody levels for belong to. */
const PLAIN_TOOL_SKILL = { net: 'fishing', tinderbox: 'firemaking', hammer: 'smithing', knife: 'fletching', needle: 'crafting', chisel: 'crafting', neck_mould: 'crafting', ring_mould: 'crafting', tongs: 'smithing', sickle: 'farming' };
export const SPOT_KIND = { minnow_shoal: 'minnow', pike_pool: 'pike', tunny_run: 'tunny', void_eel_rift: 'voideel', gravecarp_pool: 'gravecarp', sturgeon_run: 'sturgeon', lantern_deep: 'lantern' };
export const COMBAT_SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic'];
export const GATHER_SKILLS = ['woodcutting', 'mining', 'fishing'];
export const STYLE_NAME = { attack: 'Accurate', strength: 'Aggressive', defence: 'Defensive' };

/** The world object a resource node stands as. */
export function nodeSpec(n) {
  if (n.skill === 'woodcutting') return { t: 'tree', k: n.key.replace(/_tree$/, '') };
  if (n.skill === 'mining') return { t: 'rock', k: n.key.replace(/_rock$/, '') };
  if (n.skill === 'fishing') return { t: 'spot', k: SPOT_KIND[n.key] };
  if (n.skill === 'draughtcraft') return { t: 'herb', k: n.key.replace(/_herb$/, '') };
  return { t: 'flax' };
}
/** The world object a recipe needs you to stand at, or null if it can be done anywhere. */
export function stationSpec(r) {
  // quest workplaces have no marker to lead to: the journal says where they are
  if (r.station === 'pack' || r.station === 'ground' || unlockMap.has(r.station)) return null;
  if (r.station === 'range_or_fire' || r.station === 'hearth') return { t: 'range' };
  return r.station === 'shrine' ? { t: 'shrine', k: r.shrine } : { t: r.station };
}
export const STATION_NAME = { furnace: 'a furnace', anvil: 'an anvil', range_or_fire: 'a cooking range or your own fire', hearth: 'a cooking range or a lit fire, from your pack', ground: 'any open ground', pack: 'anywhere, from your pack', altar: 'an arcane altar', loom: 'a loom', shrine: 'an elemental shrine',
  ...Object.fromEntries(UNLOCKS.filter((u) => u.kind === 'station' || u.kind === 'belt').map((u) => [u.key, `${u.label.replace(/^The/, 'the')}, once its quest is done`])) };

const MATERIALS = { metal: METALS, wood: WOODS, hide: HIDES, fabric: FABRICS };
/** What a piece is made of, if its name starts with a tier material ("Tin ...", "Black Steel ..."). */
function materialOf(item) {
  const m = item?.look && MATERIALS[item.look.family]?.find((x) => x.k === item.look.material);
  return m && item.key.startsWith(`${m.k}_`) ? m : null;
}

export function makeGuideData(GD, teleports = []) {
  const item = (k) => GD.itemMap.get(k);
  const name = (k) => item(k)?.name ?? k;
  const low = (k) => name(k).toLowerCase();
  const by = Object.fromEntries(GD.skills.map((s) => [s.id, []]));
  const add = (skill, u) => by[skill].push(u);

  for (const n of GD.nodes) add(n.skill, { id: `node:${n.key}`, kind: 'node', level: n.level, cat: { woodcutting: 'trees', mining: 'rocks', fishing: 'fish', crafting: 'materials', draughtcraft: 'herbs' }[n.skill], name: n.name, icon: n.product, xp: n.xp, node: n });

  const recipeName = (r) => {
    const out = r.output?.item;
    if (r.key.startsWith('recharge_')) return `Recharge ${low(out)}`;
    if (r.station === 'ground') return `Light ${low(r.inputs[0].item)}`;
    if (r.station === 'hearth') return `${r.skill === 'cooking' ? 'Cook' : r.key.startsWith('render') ? 'Render' : r.key.startsWith('boil') ? 'Boil' : r.key.startsWith('blow') ? 'Blow' : 'Burn'} ${low(r.key.startsWith('render') ? r.inputs[0].item : out)}`;
    const verb = r.tool?.endsWith('_mould') ? 'Cast' : { furnace: 'Smelt', anvil: 'Forge', range_or_fire: 'Cook', loom: 'Weave', shrine: 'Charge', altar: 'Socket' }[r.station]
      ?? (r.skill === 'cooking' ? 'Mix' : r.skill === 'fletching' ? 'Fletch' : r.tool === 'chisel' ? 'Cut' : 'Stitch');
    return `${verb} ${low(out)}`;
  };
  const thrownKind = (eq) => eq?.weaponType === 'knife' || eq?.weaponType === 'dart';
  const recipeCat = (r) => {
    const out = r.output && item(r.output.item), eq = out?.equip;
    switch (r.skill) {
      case 'smithing': if (thrownKind(eq)) return 'toolsammo'; return r.station === 'furnace' ? 'bars' : eq && !out.tool ? (eq.slot === 'weapon' ? 'weapons' : 'armour') : 'toolsammo';
      case 'cooking': return 'food';
      case 'firemaking': return 'fires';
      case 'fletching': return !eq || thrownKind(eq) ? 'arrows' : eq.weaponType === 'staff' ? 'staves' : 'bows';
      case 'crafting': return !eq ? 'materials' : eq.slot === 'weapon' ? 'weapons' : 'armour';
      case 'draughtcraft': return 'draughts';
      default: return 'orbs';
    }
  };
  for (const r of GD.recipes) add(r.skill, { id: `recipe:${r.key}`, kind: 'recipe', level: r.level, cat: recipeCat(r), name: recipeName(r), icon: r.output?.item ?? r.inputs[0].item, xp: r.xp, recipe: r });

  for (const i of GD.items) {
    const had = new Set();
    if (i.tool) {
      const skill = TOOL_SKILL[i.tool.kind] ?? PLAIN_TOOL_SKILL[i.tool.kind];
      if (skill) { had.add(skill); add(skill, { id: `item:${i.key}@${skill}`, kind: 'tool', level: TOOL_SKILL[i.tool.kind] ? i.tool.level : 1, cat: skill === 'smithing' ? 'toolsammo' : 'tools', name: i.name, icon: i.key, item: i }); }
    }
    for (const req of i.equip?.requires ?? []) {
      if (had.has(req.skill)) continue;
      const e = i.equip, weapon = e.slot === 'weapon';
      const cat = thrownKind(e) ? 'ammo' : req.skill === 'defence' ? `armour-${e.style}` : req.skill === 'ranged' ? (weapon ? 'bows' : 'armour') : req.skill === 'magic' ? (weapon ? 'staves' : 'armour')
        : req.skill === 'attack' || req.skill === 'strength' ? (weapon ? 'weapons' : 'armour') : WARE_ART[i.key] ? 'gear' : 'tools';
      add(req.skill, { id: `item:${i.key}@${req.skill}`, kind: 'equip', level: req.level, cat, name: i.name, icon: i.key, item: i });
    }
    if (i.ammo) add('ranged', { id: `item:${i.key}@ranged`, kind: 'ammo', level: i.ammo.level, cat: 'ammo', name: i.name, icon: i.key, item: i });
  }
  for (const c of GD.crops) add('farming', { id: `crop:${c.key}`, kind: 'crop', level: c.level, cat: 'crops', name: `${c.name} crop`, icon: c.produce, xp: c.xp, crop: c });
  for (const master of MASTERS) for (const t of master.targets) add('wardenry', { id: `contract:${t.kinds[0]}`, kind: 'contract', level: t.level, cat: 'contracts', name: t.title, icon: null, sig: t.title, target: t, master });
  for (const s of SPECIES) {
    if (!s.npcKey) continue; // relic motes are dropped, not learnt
    const beast = (skill, level) => add(skill, { id: `beast:${s.speciesId}@${skill}`, kind: 'beast', level, cat: 'beasts', name: s.name, icon: null, species: s });
    beast('taming', s.tamingLevelReq);
    if (s.ridingLevelReq) beast('riding', s.ridingLevelReq);
    if (s.companionRole) beast('companion', s.companionLevelReq ?? 1);
  }
  for (const t of teleports) add('magic', { id: `teleport:${t.name}`, kind: 'teleport', level: t.level, cat: 'teleports', name: `${t.name} teleport`, icon: null, sig: t.name, xp: teleportXp(t.level), teleport: t });

  const CAT_ORDER = ['trees', 'rocks', 'fish', 'bars', 'materials', 'herbs', 'draughts', 'food', 'fires', 'crops', 'arrows', 'bows', 'staves', 'weapons', 'armour', 'armour-melee', 'armour-ranged', 'armour-magic', 'ammo', 'toolsammo', 'tools', 'gear', 'orbs', 'contracts', 'beasts', 'teleports'];
  const GROUPED = { weapons: 'weapons', armour: 'armour', 'armour-melee': 'armour', 'armour-ranged': 'armour', 'armour-magic': 'armour', bows: 'bows', staves: 'staves', ammo: 'arrows and bolts', toolsammo: 'tools and ammunition', orbs: 'elemental staves' };

  /** Unlocks as rows: a tier's worth of like pieces is one row that opens. */
  const rowCache = new Map();
  function rows(skill) {
    if (rowCache.has(skill)) return rowCache.get(skill);
    const groups = new Map();
    for (const u of by[skill]) {
      let key = u.id, mat = null;
      // the four pieces of a work outfit are one row, under the outfit's name
      const worn = u.recipe ? item(u.recipe.output?.item) : u.item, outfit = worn?.set && WORK_SETS.find((w) => w.id === worn.set);
      if (outfit) key = `${u.cat}|set|${outfit.id}`;
      else if (GROUPED[u.cat] && !WARE_ART[worn?.key]) {
        const made = u.recipe ? item(u.recipe.output.item) : u.item;
        // smithed tools and ammunition group under their bar; an elemental staff under its wood
        mat = u.cat === 'orbs' ? (u.recipe.station === 'altar' ? materialOf(item(u.recipe.inputs[0].item)) : null) : materialOf(made);
        if (mat) key = `${u.cat}|${mat.k}`;
      }
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { id: key, cat: u.cat, material: mat, outfit: outfit || null, members: [] }));
      g.members.push(u);
    }
    const out = [...groups.values()].map((g) => {
      g.members.sort((a, b) => a.level - b.level || (a.xp ?? 0) - (b.xp ?? 0) || a.name.localeCompare(b.name));
      const first = g.members[0], many = g.members.length > 1;
      return { ...g, level: first.level, top: g.members.at(-1).level, name: many ? (g.outfit ? g.outfit.name : `${g.material.name} ${GROUPED[g.cat]}`) : first.name, icon: first.icon, sig: first.sig };
    }).sort((a, b) => a.level - b.level || CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat) || (a.material?.k ?? '').localeCompare(b.material?.k ?? '') || a.top - b.top);
    rowCache.set(skill, out);
    return out;
  }

  const TAB_NAME = {
    trees: 'Trees & logs', rocks: 'Rocks & ores', fish: 'Fish', bars: 'Bars', materials: 'Materials', herbs: 'Herbs', draughts: 'Draughts', food: 'Food', fires: 'Fires', crops: 'Crops', arrows: 'Arrows',
    bows: 'Bows', staves: 'Staves', weapons: 'Weapons', armour: 'Armour', 'armour-melee': 'Melee armour', 'armour-ranged': 'Ranged armour', 'armour-magic': 'Mage armour', ammo: 'Ammunition',
    toolsammo: 'Tools & ammo', tools: 'Tools', gear: 'Gear', orbs: 'Orbs', contracts: 'Contracts', beasts: 'Beasts', teleports: 'Teleports',
  };
  const TOOL_TAB = { woodcutting: 'Axes', mining: 'Pickaxes', fishing: 'Tackle' };
  /** [id, label] pairs; only tabs with something in them. */
  function tabs(skill) {
    const have = new Set(by[skill].map((u) => u.cat));
    const cats = CAT_ORDER.filter((c) => have.has(c)).map((c) => [c, c === 'tools' ? TOOL_TAB[skill] ?? 'Tools' : TAB_NAME[c]]);
    return [['all', by[skill].length ? 'All unlocks' : 'Healing'], ...(cats.length > 1 ? cats : []), ['training', 'Training']];
  }

  /* ---- where things come from ---- */
  const shop = GD.shops.find((s) => s.key === SHOP_KEY);
  const price = (k) => shop?.stock.find((e) => e.item === k)?.price ?? null;
  const madeBy = new Map(), droppedBy = new Map(), nodeFor = new Map();
  for (const r of GD.recipes) if (r.output && !r.key.startsWith('recharge_')) (madeBy.get(r.output.item) ?? madeBy.set(r.output.item, []).get(r.output.item)).push(r);
  for (const n of GD.npcs.filter((x) => !x.quest)) for (const d of n.drops) (droppedBy.get(d.item) ?? droppedBy.set(d.item, []).get(d.item)).push({ npc: n, ...d });
  for (const n of GD.nodes) nodeFor.set(n.product, n);
  nodeFor.set('rough_gem', null);

  /** Plain sentences on where an item comes from, each with the thing to look for on the map. */
  function sources(k) {
    const out = [];
    const n = nodeFor.get(k);
    if (n) out.push({ text: `Gathered from ${n.name.toLowerCase()} (${n.skill[0].toUpperCase()}${n.skill.slice(1)} ${n.level})`, spec: nodeSpec(n) });
    for (const f of FINDS) if (f.item === k) out.push({ text: `A lucky find while working at ${f.skill[0].toUpperCase()}${f.skill.slice(1)} ${f.level} (${odds(f.chance).replace(' of kills', ' of the time')})`, spec: null });
    if (k === 'rough_gem') out.push({ text: 'Turns up now and then while mining', spec: null });
    const r = madeBy.get(k)?.[0];
    if (r) out.push({ text: `Made with ${r.skill[0].toUpperCase()}${r.skill.slice(1)} ${r.level} ${r.station === 'pack' ? 'from your pack' : `at ${STATION_NAME[r.station]}`}`, spec: stationSpec(r) });
    if (price(k) !== null) out.push({ text: `Sold by the Trader for ${price(k).toLocaleString('en-GB')} coins`, spec: { t: 'npc', k: 'trader' } });
    const d = [...(droppedBy.get(k) ?? [])].sort((a, b) => b.chance - a.chance).slice(0, 2);
    for (const e of d) out.push({ text: `Dropped by ${e.npc.name} (level ${e.npc.combatLevel}), ${odds(e.chance)}`, spec: { mon: e.npc.key } });
    return out;
  }

  return { GD, by, rows, tabs, item, name, low, price, madeBy, droppedBy, nodeFor, sources, teleports, plantXp, combatXp };
}

export const odds = (c) => (c >= 1 ? 'every time' : c >= 0.095 ? `${Math.round(c * 100)}% of kills` : `about 1 in ${Math.round(1 / c).toLocaleString('en-GB')}`);

/**
 * How a row stands at a level: 'unlocked' (all of it), 'next' (holds the next unlock), 'part' (some of it)
 * or 'locked'. `next` is the level of the next unlock in the list shown.
 */
export const nextLevel = (rows, level) => Math.min(...rows.flatMap((r) => r.members.map((m) => m.level)).filter((l) => l > level), Infinity);
export function rowState(row, level, next) {
  if (row.top <= level) return 'unlocked';
  if (row.members.some((m) => m.level === next)) return 'next';
  return row.level <= level ? 'part' : 'locked';
}
