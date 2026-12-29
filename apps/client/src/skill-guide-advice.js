// "What should I do now?" Worked out from the game's own numbers and what the player is carrying, so that
// whatever it says can be done at once: the first step is always one the player is able to take.
//
// `st` is { level(skill), inv: Map(item -> qty), worn: [8 item keys or null], bank: Map | null, belt: [item keys], style }.
// `find(spec)` says where the nearest of something is: { safe: {x,y} | null, wild: {x,y} | null }.
import { TICK_MS, GATHER_TICKS, STATION_TICKS, gatherChance, lightChance, burnChance, hitChance, maxHit, defenceRoll, combatXp, teleportXp, TELEPORT_XP_MS, plantXp, round2, swingScale, xpRate } from '@hollowmere/shared';
import { unlockMap, SPECIES } from '@hollowmere/game-data';
import { TOOL_SKILL, STYLE_NAME, GATHER_SKILLS, nodeSpec, stationSpec, STATION_NAME } from './skill-guide-data.js';

const HOUR = 3_600_000;
/** Seconds allowed for reaching the next creature, so that small fry do not look better than they are. */
const BETWEEN_KILLS = 4;
/** Share of your health a fight may be expected to cost and still be called comfortable. */
const COMFORT = 0.6;

export function makeAdvisor(data, find) {
  const { GD, item, low } = data;
  /** What the belt holds counts as carried: the server looks there too. */
  const carried = (st, k) => (st.inv.get(k) ?? 0) + st.worn.filter((w) => w === k).length + (st.belt?.includes(k) ? 1 : 0);
  const coins = (st) => st.inv.get('coins') ?? 0;

  /** The tool of a kind the server would use: the best carried or held that you are skilled enough for. */
  function toolInUse(st, kind) {
    let best = null;
    const skill = TOOL_SKILL[kind];
    for (const k of [st.worn[0], ...st.inv.keys(), ...(st.belt ?? [])]) {
      const t = k && item(k)?.tool;
      if (t && t.kind === kind && (!skill || st.level(skill) >= t.level) && (!best || t.tier > best.tool.tier)) best = item(k);
    }
    return best;
  }
  const toolsOfKind = (kind) => GD.items.filter((i) => i.tool?.kind === kind).sort((a, b) => a.tool.tier - b.tool.tier);
  const placed = (spec) => { const f = find(spec); return f.safe ? { ...f.safe, deep: false } : f.wild ? { ...f.wild, deep: true } : null; };

  /* ---- fighting ---- */
  const worn = (st, stat) => round2(st.worn.reduce((n, k) => n + (k ? item(k)?.equip?.[stat] ?? 0 : 0), 0));
  /** The attack you would make with `weapon` (null: bare hands), as the server works it out. */
  function profile(st, weapon, ammo) {
    const e = weapon && item(weapon)?.equip, style = e?.style ?? 'melee', type = e?.weaponType ?? '';
    const held = { ...st, worn: [weapon, ...st.worn.slice(1)] };
    const lv = (s) => st.level(s);
    const base = { style, speed: e?.speedTicks ?? 4, pierce: type === 'mace' ? 0.15 : type === 'crossbow' ? 0.2 : 0 };
    const scale = !type || type === 'axe' || type === 'pickaxe' ? 1 : swingScale(base.speed);
    const blow = (n) => Math.round(n * scale);
    if (style === 'ranged') return { ...base, accuracy: lv('ranged') + worn(held, 'rangedAccuracy'), max: blow(maxHit(lv('ranged'), round2(worn(held, 'rangedStrength') + (ammo ? item(ammo).ammo.rangedStrength : 0)))) };
    if (style === 'magic') return { ...base, accuracy: lv('magic') + worn(held, 'magicAccuracy'), max: maxHit(lv('magic'), worn(held, 'magicDamage')) };
    return { ...base, accuracy: lv('attack') + worn(held, 'accuracy'), max: blow(maxHit(lv('strength'), worn(held, 'strength'))) };
  }
  /** One creature against that attack: what it pays and what it costs. */
  function bout(st, p, npc) {
    const hit = hitChance(p.accuracy, (p.style === 'magic' ? npc.defence * 0.8 : npc.defence) * (1 - p.pierce));
    let sum = 0;
    for (let d = 1; d <= p.max; d++) sum += Math.min(d, npc.hitpoints);
    const perSwing = (hit * sum) / p.max, seconds = (npc.hitpoints / perSwing) * p.speed * (TICK_MS / 1000);
    const style = npc.attackStyle ?? 'melee';
    const def = defenceRoll(st.level('defence'), st.level('magic'), worn(st, 'defence'), worn(st, 'magicDefence'), style);
    const taken = (seconds / (npc.attackSpeedTicks * (TICK_MS / 1000))) * hitChance(npc.attack, def) * ((npc.maxHit + 1) / 2);
    return { npc, hit, seconds, cost: taken / st.level('hitpoints'), perHour: (combatXp(npc.hitpoints) / (seconds + BETWEEN_KILLS)) * 3600 };
  }
  /** The creature that pays best without costing too much health; bosses are left out. */
  function quarry(st, p, only = () => true) {
    const all = GD.npcs.filter((n) => n.respawnTicks < 100 && only(n)).map((n) => bout(st, p, n));
    const comfy = all.filter((b) => b.cost <= COMFORT).sort((a, b) => b.perHour - a.perHour);
    for (const deep of [false, true]) for (const b of comfy) {
      const f = find({ mon: b.npc.key });
      const at = deep ? f.wild : f.safe;
      if (at) return { ...b, place: { ...at, deep }, risky: false };
    }
    for (const b of all.sort((a, b) => a.cost - b.cost)) {
      const place = placed({ mon: b.npc.key });
      if (place) return { ...b, place, risky: true };
    }
    return null;
  }
  const bestMelee = (st) => (st.worn[0] && item(st.worn[0])?.equip?.style === 'melee' ? st.worn[0] : null);

  /* ---- getting hold of things ---- */
  /**
   * The cheapest way to come by `key`, as { effort, step } where step is the first thing to do (null: you have
   * it). Null if there is no way open to you yet. Effort is a rough count of actions, only used to compare.
   */
  function obtain(st, key, seen = new Set(), depth = 0) {
    if (carried(st, key) > 0) return { effort: 0, step: null };
    if (st.bank?.get(key)) return { effort: 1, step: { do: 'bank', item: key, text: `Take your ${low(key)} out of the bank`, spec: { t: 'chest' } } };
    if (depth > 5 || seen.has(key)) return null;
    seen.add(key);
    const ways = [];
    const price = data.price(key);
    if (price !== null && coins(st) >= price) ways.push({ effort: 1.5, step: { do: 'shop', item: key, price, text: `Buy ${an(low(key))} from the Trader for ${price} coins`, spec: { t: 'npc', k: 'trader' } } });
    const node = data.nodeFor.get(key);
    if (node && st.level(node.skill) >= node.level) {
      const tool = node.tool === 'hands' ? { effort: 0, step: null } : toolInUse(st, node.tool) ? { effort: 0, step: null } : getTool(st, node.tool, seen, depth + 1);
      const place = tool && placed(nodeSpec(node));
      if (place) {
        const tier = node.tool === 'hands' ? 1 : toolInUse(st, node.tool)?.tool.tier ?? 1;
        const gather = { do: 'gather', node: node.key, text: `${gatherVerb(node)} ${node.name.toLowerCase()}`, spec: nodeSpec(node) };
        const deep = place.deep || !!tool.deep;
        ways.push({ deep, effort: 1 / gatherChance(st.level(node.skill), node.level, tier) + tool.effort, step: tool.step ?? gather });
      }
    }
    for (const r of data.madeBy.get(key) ?? []) {
      const plan = planRecipe(st, r, seen, depth + 1);
      if (plan) ways.push({ deep: plan.deep, effort: plan.effort / r.output.qty, step: plan.step ?? makeStep(r) });
    }
    for (const d of data.droppedBy.get(key) ?? []) {
      if (d.npc.respawnTicks >= 100 || d.chance < 0.1) continue;
      const lair = placed({ mon: d.npc.key });
      if (!lair || bout(st, profile(st, bestMelee(st)), d.npc).cost > COMFORT) continue;
      ways.push({ deep: lair.deep, effort: 4 / d.chance, step: { do: 'fight', npc: d.npc.key, text: `Defeat ${d.npc.name.toLowerCase()} for ${low(key)}`, spec: { mon: d.npc.key } } });
    }
    // short of coins: earning them is always a way, though rarely the quickest
    if (price !== null && coins(st) < price) {
      const prey = quarry(st, profile(st, bestMelee(st)), (n) => n.drops.some((d) => d.item === 'coins'));
      if (prey) ways.push({ effort: price / 2 + 3, step: { do: 'fight', npc: prey.npc.key, text: `Earn ${price - coins(st)} more coins (try ${prey.npc.name.toLowerCase()}), then buy ${an(low(key))} from the Trader`, spec: { mon: prey.npc.key } } });
    }
    seen.delete(key);
    return ways.sort((a, b) => !!a.deep - !!b.deep || a.effort - b.effort)[0] ?? null;
  }
  /** The easiest tool of a kind that you are skilled enough to use. */
  function getTool(st, kind, seen = new Set(), depth = 0) {
    if (toolInUse(st, kind)) return { effort: 0, step: null, key: toolInUse(st, kind).key };
    let best = null;
    for (const t of toolsOfKind(kind)) {
      if (TOOL_SKILL[kind] && st.level(TOOL_SKILL[kind]) < t.tool.level) continue;
      const got = obtain(st, t.key, seen, depth + 1);
      if (got && (!best || got.effort < best.effort)) best = { ...got, key: t.key };
    }
    return best;
  }
  /** What stands between you and one go at a recipe: { effort, step (null: ready now) }, or null. */
  function planRecipe(st, r, seen = new Set(), depth = 0) {
    if (st.level(r.skill) < r.level) return null;
    let effort = 1, step = null, deep = false;
    if (r.tool) {
      const tool = getTool(st, r.tool, seen, depth);
      if (!tool) return null;
      effort += tool.effort / 10; // a tool is got once
      step = tool.step;
      deep = !!tool.deep;
    }
    for (const i of r.inputs) {
      const have = carried(st, i.item);
      if (have >= i.qty) continue;
      // already holding a few does not mean the rest are to hand: ask how to get more
      const got = have ? obtain({ ...st, inv: new Map([...st.inv].filter(([k]) => k !== i.item)) }, i.item, seen, depth) : obtain(st, i.item, seen, depth);
      if (!got) return null;
      effort += got.effort * (i.qty - have);
      step ??= got.step;
      deep ||= !!got.deep;
    }
    return { effort, step, deep };
  }
  const success = (st, r) => (r.failItem && r.stopFailLevel ? 1 - burnChance(st.level(r.skill), r.level, r.stopFailLevel, false) : 1);
  const makeStep = (r) => {
    const out = r.output ? low(r.output.item) : null;
    const spec = stationSpec(r);
    const verb = r.station === 'ground' ? `Light your ${low(r.inputs[0].item)}` : { furnace: `Smelt ${out}`, anvil: `Forge ${an(out)}`, range_or_fire: `Cook your ${low(r.inputs[0].item)}`, loom: `Weave ${out}`, shrine: `Charge ${an(out)}`, altar: `Socket ${an(out)}` }[r.station]
      ?? (r.skill === 'fletching' ? `Fletch ${out}` : r.tool === 'chisel' ? `Cut ${an(out)}` : `Stitch ${an(out)}`);
    const where = spec ? ` at ${r.station === 'shrine' ? `the ${r.shrine} shrine` : STATION_NAME[r.station]}` : r.station === 'pack' ? ': tap the material in your pack' : ': tap them in your pack';
    return { do: 'make', recipe: r.key, text: verb + where, spec };
  };

  /* ---- the advice itself ---- */
  function gathering(st, skill) {
    const lv = st.level(skill);
    const nodes = GD.nodes.filter((n) => n.skill === skill && n.level <= lv);
    const made = nodes.map((n) => {
      const have = n.tool === 'hands' ? null : toolInUse(st, n.tool);
      const got = have || n.tool === 'hands' ? null : getTool(st, n.tool);
      if (!have && n.tool !== 'hands' && !got) return null;
      const tool = have ?? (got && item(got.key));
      const chance = gatherChance(lv, n.level, tool?.tool.tier ?? 1);
      return { n, tool, got, chance, perHour: (n.xp * chance * HOUR) / (GATHER_TICKS[skill] * TICK_MS) };
    }).filter(Boolean);
    // what you can do with what you carry comes before anything you must go and get
    made.sort((a, b) => !!a.got - !!b.got || b.perHour - a.perHour);
    for (const deep of [false, true]) for (const m of made) {
      const f = find(nodeSpec(m.n)), at = deep ? f.wild : f.safe;
      if (!at) continue;
      const gather = { do: 'gather', node: m.n.key, text: `${gatherVerb(m.n)} ${m.n.name.toLowerCase()}`, spec: nodeSpec(m.n) };
      const better = !m.got && made.filter((o) => o.got && o.perHour > m.perHour * 1.25).sort((a, b) => b.perHour - a.perHour)[0];
      const notes = better ? [`With ${an(low(better.got.key))} you could ${gatherVerb(better.n).toLowerCase()} ${better.n.name.toLowerCase()} for about ${(Math.round(better.perHour / 100) * 100).toLocaleString('en-GB')} XP an hour.`] : [];
      return { notes, title: m.n.name, icon: m.n.product, xp: `${m.n.xp} XP each`, chance: m.chance, perHour: m.perHour, step: m.got?.step ?? gather, then: m.got?.step ? gather.text : null, tool: m.tool?.key ?? null, place: { ...at, deep }, spec: nodeSpec(m.n) };
    }
    return null;
  }

  function processing(st, skill) {
    const lv = st.level(skill);
    const recipes = GD.recipes.filter((r) => r.skill === skill && r.level <= lv && !unlockMap.has(r.station));
    const ready = [], far = [];
    for (const r of recipes) {
      const plan = planRecipe(st, r);
      if (!plan) continue;
      const ok = success(st, r);
      if (!plan.step) {
        const goes = Math.min(...r.inputs.map((i) => Math.floor(carried(st, i.item) / i.qty)));
        ready.push({ r, ok, score: r.xp * ok * goes, goes });
      } else far.push({ r, ok, plan, score: (r.xp * ok) / plan.effort });
    }
    // flax is picked by hand, and is Crafting's way in
    if (skill === 'crafting' || skill === 'draughtcraft') for (const n of GD.nodes.filter((x) => x.skill === skill && x.level <= lv)) {
      const chance = gatherChance(lv, n.level, 1);
      far.push({ node: n, score: n.xp * chance, chance });
    }
    ready.sort((a, b) => b.score - a.score || b.r.xp - a.r.xp);
    far.sort((a, b) => !!a.plan?.deep - !!b.plan?.deep || b.score - a.score);
    const best = ready[0] ?? far[0];
    if (!best) return null;
    if (best.node) {
      const n = best.node, place = placed(nodeSpec(n));
      return { title: n.name, icon: n.product, xp: `${n.xp} XP each`, chance: best.chance, perHour: (n.xp * best.chance * HOUR) / (GATHER_TICKS[skill] * TICK_MS), step: { do: 'gather', node: n.key, text: `Pick ${n.name.toLowerCase()} by hand`, spec: nodeSpec(n) }, then: null, place, spec: nodeSpec(n) };
    }
    const r = best.r, make = makeStep(r), step = best.plan?.step ?? make;
    const spec = step.spec ?? null;
    const out = { notes: best.plan?.deep ? ['Getting what this needs takes you into the Deepwild.'] : [], title: makeTitle(r), icon: r.output?.item ?? r.inputs[0].item, xp: `${r.xp} XP each`, step, then: best.plan?.step ? make.text : null, spec, place: spec ? placed(spec) : null, have: best.goes ? `You have enough for ${best.goes.toLocaleString('en-GB')}` : null };
    if (r.station === 'ground') { out.chance = lightChance(lv, r.level); out.chanceLabel = 'Chance to light each try'; }
    if (r.failItem) { out.chance = best.ok; out.chanceLabel = 'Chance not to burn, on a range'; }
    if (!best.plan && (r.station === 'furnace' || r.station === 'range_or_fire')) out.perHour = (r.xp * best.ok * HOUR) / (STATION_TICKS * TICK_MS);
    return out;
  }

  function farming(st) {
    const lv = st.level('farming');
    const crops = GD.crops.filter((c) => c.level <= lv).sort((a, b) => b.level - a.level);
    const held = crops.find((c) => carried(st, c.seed) > 0);
    let crop = held, got = null;
    if (!crop) for (const c of crops) { const g = obtain(st, c.seed); if (g && g.step?.do !== 'fight') { crop = c; got = g; break; } }
    if (!crop) { crop = crops.at(-1); got = crop && obtain(st, crop.seed); }
    if (!crop || (!held && !got)) return null;
    const plant = { do: 'plant', crop: crop.key, text: `Plant ${an(low(crop.seed))} in a farming patch`, spec: { t: 'patch' } };
    return { title: `${crop.name} crop`, icon: crop.produce, xp: `${plantXp(crop.xp)} XP to plant, ${crop.xp} XP to harvest`, grow: Math.round(crop.growMs / 60_000), step: got?.step ?? plant, then: got?.step ? plant.text : null, spec: got?.step?.spec ?? plant.spec, place: placed(got?.step?.spec ?? plant.spec) };
  }

  function fight(st, skill, weapon, ammo, before = []) {
    const p = profile(st, weapon, ammo);
    const b = quarry(st, p);
    if (!b) return null;
    const action = { do: 'fight', npc: b.npc.key, text: `Fight ${b.npc.name.toLowerCase()} (level ${b.npc.combatLevel})`, spec: { mon: b.npc.key } };
    const notes = [];
    if (STYLE_NAME[skill] && p.style === 'melee' && st.style !== skill) notes.push(`Choose ${STYLE_NAME[skill]} in the Combat tab, or the XP goes elsewhere.`);
    if (b.risky) notes.push('This fight could go badly: carry food and watch your health.');
    const [first, ...rest] = [...before, action].filter((s, i, all) => all.findIndex((o) => o.text === s.text) === i);
    return { title: b.npc.name, icon: weapon, xp: skill === 'hitpoints' ? `${Math.ceil(b.npc.hitpoints * 1.4)} XP a kill` : `${combatXp(b.npc.hitpoints)} XP a kill`, chance: b.hit, chanceLabel: `Chance to hit ${b.npc.name.toLowerCase()}`, perHour: skill === 'hitpoints' ? b.perHour * 0.35 : b.perHour, step: first, then: rest.length ? rest.map((s, i) => (i ? s.text[0].toLowerCase() + s.text.slice(1) : s.text)).join(', then ') : null, spec: first.spec ?? action.spec, place: first.spec ? placed(first.spec) : b.place, notes, monster: b.npc.key };
  }
  const equipStep = (k) => ({ do: 'equip', item: k, text: `Wield your ${low(k)} (tap it in your pack)`, spec: null });
  /** Weapons of a style you could hold now: in hand or in your pack. */
  const ownWeapons = (st, style) => [st.worn[0], ...st.inv.keys()].filter((k) => { const e = k && item(k)?.equip; return e?.slot === 'weapon' && e.style === style && !item(k).tool && e.requires.every((r) => st.level(r.skill) >= r.level); });
  const strongest = (list, stat) => [...list].sort((a, b) => item(b).equip[stat] - item(a).equip[stat])[0];
  /* for something you need one lot of now, buying it outright comes before making it */
  const buyNow = (st, k) => (!carried(st, k) && !st.bank?.get(k) && data.price(k) !== null && coins(st) >= data.price(k)
    ? { effort: 1.5, step: { do: 'shop', item: k, price: data.price(k), text: `Buy ${an(low(k))} from the Trader for ${data.price(k)} coins`, spec: { t: 'npc', k: 'trader' } } } : null);
  const gettable = (st, keys) => keys.map((k) => ({ k, got: buyNow(st, k) ?? obtain(st, k) })).filter((x) => x.got).sort((a, b) => rank(a) - rank(b) || a.got.effort - b.got.effort || (data.price(a.k) ?? 1e9) - (data.price(b.k) ?? 1e9))[0];
  const rank = ({ k, got }) => (got.step?.do === 'bank' ? 0 : got.step?.do === 'shop' ? (got.step.item === k ? 1 : 2) : 3) + (got.deep ? 10 : 0);

  function combat(st, skill) {
    const held = st.worn[0], heldStyle = held ? item(held)?.equip?.style : null;
    if (skill === 'ranged') {
      const before = [];
      let bow = heldStyle === 'ranged' ? held : strongest(ownWeapons(st, 'ranged'), 'rangedStrength');
      if (!bow) {
        const want = gettable(st, GD.items.filter((i) => i.equip?.style === 'ranged' && i.equip.slot === 'weapon' && i.equip.requires.every((r) => st.level(r.skill) >= r.level)).map((i) => i.key));
        if (!want) return null;
        bow = want.k;
        before.push(want.got.step);
        // the first step may only be towards it (a knife, some logs): say that the bow comes of it
        if (want.got.step && want.got.step.item !== bow) before.push({ do: 'make', text: `Make ${an(low(bow))}`, spec: null });
      }
      if (bow !== held) before.push(equipStep(bow));
      const kind = item(bow).equip.weaponType === 'crossbow' ? 'bolt' : 'arrow';
      const usable = GD.items.filter((i) => i.ammo?.kind === kind && i.ammo.level <= st.level('ranged'));
      let ammo = strongest0(usable.filter((i) => carried(st, i.key) > 0));
      if (!ammo) {
        const want = gettable(st, usable.map((i) => i.key));
        if (!want) return null;
        ammo = want.k;
        before.unshift(want.got.step);
      }
      return fight(st, skill, bow, ammo, before);
    }
    if (skill === 'magic') {
      const staff = heldStyle === 'magic' && ownWeapons(st, 'magic').includes(held) ? held : strongest(ownWeapons(st, 'magic'), 'magicDamage');
      if (staff) return fight(st, skill, staff, null, staff === held ? [] : [equipStep(staff)]);
      const spell = data.teleports.filter((t) => t.level <= st.level('magic')).sort((a, b) => b.level - a.level)[0];
      if (!spell) return null;
      const cast = { do: 'cast', teleport: spell.name, text: `Cast the ${spell.name} teleport from the Spells tab`, spec: null };
      return { title: `${spell.name} teleport`, icon: null, sig: spell.name, xp: `${teleportXp(spell.level)} XP, once a minute`, perHour: (teleportXp(spell.level) * HOUR) / TELEPORT_XP_MS, step: cast, then: null, spec: null, place: null, notes: ['Casting is free. A staff from the Trader lets you train far faster by fighting.'] };
    }
    if (skill === 'hitpoints') {
      let ammo = null;
      if (heldStyle === 'ranged') {
        const kind = item(held).equip.weaponType === 'crossbow' ? 'bolt' : 'arrow';
        ammo = strongest0(GD.items.filter((i) => i.ammo?.kind === kind && i.ammo.level <= st.level('ranged') && carried(st, i.key) > 0));
        if (!ammo) return fight(st, skill, null, null, [{ do: 'unequip', item: held, text: `Put your ${low(held)} away (no ammunition)`, spec: null }]);
      }
      return fight(st, skill, held, ammo);
    }
    // melee: a bow or staff in hand would train something else
    const inHand = bestMelee(st), toolInHand = !!(inHand && item(inHand).tool);
    const blade = (toolInHand ? null : inHand) ?? strongest(ownWeapons(st, 'melee'), 'strength') ?? inHand;
    const before = [];
    if (blade && blade !== held) before.push(equipStep(blade));
    else if (!blade && heldStyle && heldStyle !== 'melee') before.push({ do: 'unequip', item: held, text: `Put your ${low(held)} away (Equipment tab)`, spec: null });
    return fight(st, skill, blade, null, before);
  }
  const strongest0 = (list) => [...list].sort((a, b) => b.ammo.rangedStrength - a.ammo.rangedStrength)[0]?.key ?? null;

  function wardenry() {
    return { title: 'Contracts from the Warden Masters', xp: 'each kill pays its hitpoints', place: placed({ mon: 'field_rat' }),
      step: { do: 'fight', npc: 'field_rat', text: 'Speak to Warden Garrick in Thistlecombe, take a contract and hunt what he names' } };
  }

  function beasts(st, skill) {
    const at = st.level('taming');
    const s = [...SPECIES].reverse().find((x) => x.npcKey && x.tamingLevelReq <= at && x.tier === 1 && (skill !== 'companion' || x.companionRole)) ?? SPECIES[0];
    const title = { taming: `Tame a ${s.name}`, riding: 'Ride a tamed mount', companion: 'Walk with a companion' }[skill];
    const text = {
      taming: `Carry a tether, wear a ${s.name} below 35% of its health, then throw while its amber bar shows`,
      riding: 'Tame a Pack Mule, saddle it, then mount it and travel',
      companion: 'Tame a beast that can be a companion, summon it, then fight or gather beside it',
    }[skill];
    const npc = skill === 'riding' ? 'moor_mule' : s.npcKey;
    return { title, xp: { taming: 'XP for every beast caught', riding: 'XP by the distance ridden', companion: 'XP from what you do together' }[skill], place: placed({ mon: npc }), step: { do: 'fight', npc, text } };
  }

  /** What is really paid at your level: the data gives the full figure and the server scales it (balance.ts). */
  function advise(skill, st) {
    const a = advice(skill, st), rate = xpRate(skill, st.level(skill));
    if (!a || rate === 1) return a;
    return { ...a, xp: a.xp?.replace(/\d+(?= XP)/g, (n) => Math.round(n * rate * 10) / 10), perHour: a.perHour && a.perHour * rate, notes: a.notes?.map((t) => t.replace(/[\d,]+(?= XP an hour)/g, (n) => (Math.round((n.replace(/,/g, '') * rate) / 10) * 10).toLocaleString('en-GB'))) };
  }
  function advice(skill, st) {
    if (GATHER_SKILLS.includes(skill)) return gathering(st, skill);
    if (skill === 'farming') return farming(st);
    if (skill === 'wardenry') return wardenry();
    if (['taming', 'riding', 'companion'].includes(skill)) return beasts(st, skill);
    if (['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic'].includes(skill)) return combat(st, skill);
    return processing(st, skill);
  }

  return { advise, toolInUse, toolsOfKind, getTool, obtain, planRecipe, quarry, profile, bout, success, carried };
}

export function makeTitle(r) {
  const out = r.output?.item;
  const words = (k) => k.replace(/_/g, ' ');
  if (r.station === 'ground') return `Light ${words(r.inputs[0].item)}`;
  const s = words(out);
  return s[0].toUpperCase() + s.slice(1);
}
export const an = (s) => (/s$/.test(s) ? s : /^[aeiou]/.test(s) ? `an ${s}` : `a ${s}`);
export const gatherVerb = (n) => ({ woodcutting: 'Chop', mining: 'Mine', fishing: 'Fish at', crafting: 'Pick', draughtcraft: 'Pick' })[n.skill];
