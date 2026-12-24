/**
 * Where the current story step leads, and the one thing a player might not know about it: who drops an
 * item, the level or tool it takes. The server judges the story; this only points the way.
 */
export function makeStoryGoal(host) {
  const { GD } = host;
  const name = (k) => GD.itemMap.get(k)?.name.toLowerCase() ?? k;
  const lowest = (list) => list.reduce((a, b) => (!a || b.level < a.level ? b : a), null);
  const short = (skill, level) => host.level(skill) < level;
  const needs = (skill, level) => `Needs ${host.skillName(skill)} ${level} (you ${host.level(skill)})`;
  const cooks = { range_or_fire: ['fire', 'range'], furnace: ['furnace'], anvil: ['anvil'] };

  function monster(key) {
    const n = GD.npcs.find((x) => x.key === key);
    const wild = host.deepwild(key) ? ', in the Deepwild: players can attack you on the way, not on its ground' : '';
    return { at: host.spawn(key), hint: n ? `${n.name}, level ${n.combatLevel}${wild}` : '' };
  }

  /** A gathering spot: and if it is out of reach, what to do about that. */
  function node(n) {
    if (short(n.skill, n.level)) {
      const easier = lowest(GD.nodes.filter((x) => x.skill === n.skill && x.level <= host.level(n.skill)));
      return { at: easier ? host.node(easier.key) : null, hint: `${needs(n.skill, n.level)}${easier ? `: train at the ${easier.name.toLowerCase()}` : ''}` };
    }
    if (n.tool !== 'hands' && !host.hasTool(n.tool)) return { at: host.npc('trader'), hint: `Needs a ${n.tool === 'rod' ? 'fishing rod' : n.tool === 'net' ? 'small net' : n.tool}: the trader sells one` };
    return { at: host.node(n.key), hint: '' };
  }

  /** Where `qty` of an item come from, given what is already carried or banked. */
  function source(item, qty, depth = 0) {
    if (host.banked(item) >= qty - host.carried(item)) return { at: host.thing('chest'), hint: `Your ${name(item)} is in the bank` };
    const made = lowest(GD.recipes.filter((r) => r.output?.item === item && cooks[r.station]));
    if (made && depth < 3) {
      const want = qty - host.carried(item);
      const lacking = made.inputs.find((i) => host.carried(i.item) < i.qty * want);
      if (!lacking) return { at: host.thing(...cooks[made.station]), hint: short(made.skill, made.level) ? needs(made.skill, made.level) : '' };
      const from = source(lacking.item, lacking.qty * want, depth + 1);
      const later = short(made.skill, made.level) ? `${host.skillName(made.skill)} ${made.level} too` : '';
      return { at: from.at, hint: [from.hint || `${made.station === 'range_or_fire' ? 'Catch and cook them' : `Made from ${name(lacking.item)}`}`, later && later].filter(Boolean).join('; ') };
    }
    const spot = lowest(GD.nodes.filter((n) => n.product === item));
    if (spot) return node(spot);
    const droppers = GD.npcs.filter((n) => n.drops.some((d) => d.item === item)).sort((a, b) => a.combatLevel - b.combatLevel);
    if (droppers.length) return { at: host.spawn(droppers[0].key), hint: `Dropped by the ${droppers[0].name.toLowerCase()} (level ${droppers[0].combatLevel})` };
    return { at: null, hint: '' };
  }

  function talk(check) {
    const at = host.npc(check.npc);
    return { at, hint: at && host.placeName(at) ? `In ${host.placeName(at)}` : '' };
  }

  /** The goal of `step` (a quest step from the game data), or nothing to add. */
  return function goal(step) {
    const c = step?.check;
    if (!c) return { at: null, hint: '' };
    if (c.kind === 'talk') return talk(c);
    if (c.kind === 'have') return host.carried(c.item) >= c.qty ? { at: null, hint: '' } : source(c.item, c.qty);
    if (c.kind === 'deliver') {
      const missing = c.items.find((i) => host.carried(i.item) < i.qty);
      return missing ? source(missing.item, missing.qty) : talk(c);
    }
    if (c.kind !== 'stat') return { at: null, hint: '' };
    const [verb, ...rest] = c.stat.split('_'), key = rest.join('_');
    if (verb === 'gather') { const n = GD.nodes.find((x) => x.key === key); return n ? node(n) : { at: null, hint: '' }; }
    if (verb === 'kill') return monster(key);
    if (verb === 'cook') return { at: host.thing('fire', 'range'), hint: '' };
    if (verb === 'smelt') return { at: host.thing('furnace'), hint: '' };
    if (verb === 'make' && key.startsWith('forge_')) return { at: host.thing('anvil'), hint: '' };
    return { at: null, hint: '' };
  };
}
