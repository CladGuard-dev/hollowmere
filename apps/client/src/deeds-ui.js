// The quest half of the journal: what each deed needs, ticked against what you hold, a pin for every
// step, and the conversation that starts or finishes one. The server decides everything; this only shows
// it and asks. game.js hands in the few things only it knows (see `host`).
import { CHAPTER_END, COURT_DEED, FINALE_ID, MAX_RENOWN, RENOWN_BY_TIER, UNLOCKS, bulkHandOver, deedNeeds } from '@hollowmere/game-data';
import { PALEHYTHE_NAME } from '@hollowmere/world';
import { TONE, makeNeeds, needRow } from './needs.js';
import './deeds.css';

const TIER = { errand: 'Errand', tale: 'Tale', saga: 'Saga' };
const WHO = { ferrywoman: 'Ketta the Ferrywoman', chandler: 'Jutta the Chandler', bellman: 'the Last Bellman', limner: 'Corin the Limner', orrin: 'Orrin One-Leg', nameless: 'the Nameless', widow: 'Widow Hale', gammer: 'Gammer Sefa', loomwife: 'Ansa the Weaver', seamstress: 'Bet the Seamstress', clerk: 'Perrot the Clerk', keeperwidow: 'Widow Maud', falconheir: 'Jory Hawke', turnedpoacher: 'Rook the Poacher', mourner: 'Nessa Tull', forager: 'Goodman Tibb', engineer: 'Wat the Engineer', powderman: 'Hodge the Powderman', carter: 'Dob the Carter', scout: 'Ilsa the Scout', apothecary: 'the apothecary', herbalist: 'the herbalist', villager: 'a villager', trader: 'the trader', banker: 'the banker', broker: 'the broker', inn: 'the innkeeper', captain: 'the captain', reeve: 'the Reeve', elder: 'Elder Mabry', smith: 'Brannoc the Smith', wren: 'Wren the Guide', miller: 'the miller', courier: 'the courier', tanner: 'the tanner', fletcher: 'the fletcher', spinner: 'the spinner', shepherd: 'the shepherd', mason: 'the mason', bogwife: 'the bogwife', salter: 'the salter', steelman: 'the steelman', rookkeeper: 'the rook keeper', potter: 'the potter', burner: 'the burner', ostler: 'the ostler', weaver: 'the weaver', boatman: 'the boatman', crofter: 'the crofter', watchman: 'the watchman', slagger: 'the slagger', orchardman: 'the orchardman', trapper: 'the trapper', smuggler: 'the smuggler', sawyer: 'the sawyer', chronicler: 'the Chronicler' };
const GROUPS = [['active', 'In progress'], ['ready', 'Ready to start'], ['locked', 'Locked'], ['done', 'Completed']];
/** The first errand waiting past the courtyard: the miller's, in Thistlecombe. */
const FIRST_ERRAND = 'E01';
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function makeDeeds(host) {
  const { GD, esc } = host;
  let mine = new Map(), bank = new Map(), renown = 0, open = null, pinned = null, heard = false, standingNow = null;
  let shut = false;
  /* The requirement lines that can show the way, as last drawn: a button carries its place in this list. */
  let spots = [];
  const needs_ = makeNeeds({ GD, carried: () => host.carried(), belt: () => host.belt(), banked: (k) => bank.get(k) ?? 0, level: (k) => host.level(k),
    bank: () => host.bank(), bench: (s) => host.bench(s), source: (item, qty) => host.source(item, qty) });
  let spotsFor = null;
  const offer = (go) => spots.push({ go, id: spotsFor }) - 1;

  const who = (w) => `${cap(WHO[w.npc] ?? w.npc)} in ${w.home}`;
  const standing = () => ({ level: host.level, combat: host.combat(), renown, done: (id) => !!mine.get(id)?.done });
  const needs = (q) => deedNeeds(q, standing());
  function state(q) {
    const r = mine.get(q.id);
    if (r) return r.done ? 'done' : 'active';
    return needs(q).every((n) => n.met) ? 'ready' : 'locked';
  }

  /* ----- ticks ----- */
  const tick = (kind, text, note = '') => needRow(kind, text, { note });
  /** An unmet line says how to get there, and with `ways` offers to show the way. */
  function needLine(n, ways = true) {
    const row = (text, note, how) => needRow(n.met ? 'yes' : 'no', text, { note, hint: n.met || !ways ? '' : how?.hint ?? '', go: n.met || !ways || !how?.go ? null : offer(how.go) });
    if (n.kind === 'skill' || n.kind === 'combat') {
      const how = n.met || !ways ? null : host.train(n.kind === 'skill' ? n.key : 'combat', n.have);
      return row(n.kind === 'skill' ? `${host.skillName(n.key)} ${n.need}` : `Combat level ${n.need}`, `you: ${n.have}`, how && { hint: how.hint, go: how.at && (() => how) });
    }
    if (n.kind === 'renown') return row(`${n.need} Renown`, `you: ${n.have}`, { hint: `${n.need - n.have} more from finishing quests` });
    const q = GD.deedMap.get(n.key);
    return row(`Finish ${q?.name ?? n.key}`, '', q && { hint: `Starts with ${who(q.giver)}`, go: () => ({ at: host.locate({ npc: q.giver.npc, home: q.giver.home }), label: who(q.giver) }) });
  }
  /** A long list of quests needed (the finale asks for all of them) is one line with a count. */
  function needLines(list, ways = true) {
    const line = (n) => needLine(n, ways);
    const quests = list.filter((n) => n.kind === 'deed');
    if (quests.length <= 6) return list.map(line).join('');
    const done = quests.filter((n) => n.met).length;
    return list.filter((n) => n.kind !== 'deed').map(line).join('') + tick(done === quests.length ? 'yes' : 'no', 'Finish every other quest', `${done} of ${quests.length}`);
  }
  /**
   * The gathering and making levels behind a deed's materials, beyond the ones it asks for. They do not
   * bar the start, since goods can be bought, but someone who means to fetch their own should know.
   */
  function materialLevels(q) {
    const levels = new Map(), seen = new Set();
    const add = (skill, level) => levels.set(skill, Math.max(level, levels.get(skill) ?? 0));
    const sold = new Set(GD.shops.flatMap((s) => s.stock.map((i) => i.item)));
    const lowest = (list) => list.reduce((a, b) => (!a || b.level < a.level ? b : a), null);
    const recipe = (r) => { add(r.skill, r.level); r.inputs.forEach((i) => item(i.item)); };
    function item(key) {
      if (sold.has(key) || seen.has(key)) return;
      seen.add(key);
      const node = lowest(GD.nodes.filter((n) => n.product === key));
      if (node) return add(node.skill, node.level);
      const r = lowest(GD.recipes.filter((x) => x.output?.item === key));
      if (r) recipe(r);
    }
    for (const { check: c } of q.steps) {
      if (c.kind === 'deliver') c.items.forEach((i) => item(i.item));
      if (c.kind !== 'stat') continue;
      const [verb, ...rest] = c.stat.split('_'), key = rest.join('_');
      if (verb === 'gather') { const n = GD.nodes.find((x) => x.key === key); if (n) add(n.skill, n.level); continue; }
      const r = GD.recipes.find((x) => x.key === key || x.key === c.stat);
      if (r) recipe(r);
    }
    const asked = new Map(q.requires.skills);
    return [...levels].filter(([skill, level]) => level > 1 && level > (asked.get(skill) ?? 0));
  }
  const materialLines = (q) => {
    const list = materialLevels(q);
    return list.length ? `<h4>To gather the materials yourself</h4><ul>${list.map(([skill, level]) => needLine({ kind: 'skill', key: skill, need: level, have: host.level(skill), met: host.level(skill) >= level })).join('')}</ul>` : '';
  };

  /** Green: in the pack, worn or (for a tool) on the toolbelt. Amber: in the bank, or can be made from it. Red: neither. */
  function itemLine(i, ways = true) {
    const tool = 'tool' in i;
    const keys = tool ? GD.items.filter((x) => x.tool?.kind === i.tool).map((x) => x.key) : [i.item];
    const qty = tool ? 1 : i.qty;
    const name = tool ? i.label : `${i.qty} × ${GD.itemMap.get(i.item)?.name.toLowerCase()}`;
    const r = needs_.state(keys, qty, { belt: tool });
    const note = r.state === 'have' ? (r.belt ? 'on your toolbelt' : 'carried') : r.state === 'bank' ? (tool ? 'in your bank' : `${r.held} carried, ${r.away} in your bank`)
      : r.state === 'craft' ? 'can be made' : r.held + r.away && !tool ? `you have ${r.held + r.away}` : 'missing';
    if (r.state === 'have' || !ways) return needRow(TONE[r.state], name, { note });
    // a tool is looked for as the plainest of its kind
    const at = needs_.spot(r, keys, qty);
    const hint = r.state === 'bank' ? '' : r.state === 'craft' ? at.hint || (r.recipe.inputs.some((x) => host.carried().reduce((a, [k, n]) => a + (k === x.item ? n : 0), 0) < x.qty * r.recipe.times) ? 'The makings are in your bank' : 'You carry the makings') : at.hint;
    return needRow(TONE[r.state], name, { note, hint, go: at.at ? offer({ keys, qty, tool }) : null });
  }

  /* ----- where each step happens ----- */
  function target(q, step) {
    const c = q.steps[step]?.check;
    if (!c) return { npc: q.giver.npc, home: q.giver.home };
    if (c.kind === 'talk' || c.kind === 'deliver') return { npc: c.npc, home: c.home };
    if (c.kind !== 'stat') return { home: q.giver.home };
    const [verb, ...rest] = c.stat.split('_');
    if (verb === 'gather') return { node: rest.join('_'), home: q.giver.home };
    if (verb === 'kill') return { monster: rest.join('_'), home: q.giver.home };
    return { home: q.giver.home };
  }
  /** Puts the pin on a step of a deed (or on its giver, for step -1), and optionally opens the map there. */
  function pin(q, step, show) {
    const t = step < 0 ? { npc: q.giver.npc, home: q.giver.home } : target(q, step);
    const label = t.npc ? who(t) : t.node ? GD.nodes.find((n) => n.key === t.node)?.name ?? t.home : t.monster ? GD.npcs.find((n) => n.key === t.monster)?.name ?? t.home : t.home;
    const at = host.locate(t);
    if (!at) return host.msg('That place is not on your map.', 'bad');
    pinned = { id: q.id, step, x: at[0], y: at[1], label };
    host.pinned(pinned, show);
  }
  function unpin() { pinned = null; host.pinned(null, false); }
  /** Marks somewhere a requirement line pointed to. `need` keeps it honest as the goods move from bank to bench. */
  function pinSpot(where, show, need = null, id = null) {
    if (!where?.at) return host.msg('That place is not on your map.', 'bad');
    const r = id ? mine.get(id) : null;
    pinned = { id, step: r && !r.done ? r.step : -1, x: where.at[0], y: where.at[1], label: where.label, need };
    host.pinned(pinned, show);
  }
  /** Follows the way to a line of goods: the bank, then the bench, then done with. */
  function follow(go, id, show) {
    if (typeof go === 'function') return pinSpot(go(), show, null, id);
    const r = needs_.state(go.keys, go.qty, { belt: go.tool });
    pinSpot(needs_.spot(r, go.keys, go.qty), show, go, id);
  }
  /** Called now and again: a pin on goods moves on, or goes, once they are in hand. */
  function tick_() {
    const need = pinned?.need;
    if (!need || !heard) return;
    const r = needs_.state(need.keys, need.qty, { belt: need.tool });
    if (r.state === 'have') {
      const run = pinned.id && mine.get(pinned.id);
      if (run && !run.done) pin(GD.deedMap.get(pinned.id), run.step, false);
      else unpin();
      return;
    }
    const where = needs_.spot(r, need.keys, need.qty);
    if (where.at && (where.at[0] !== pinned.x || where.at[1] !== pinned.y)) pinSpot(where, false, need, pinned.id);
  }

  /* ----- the journal ----- */
  const progress = (q, r) => { const c = q.steps[r.step]?.check; return c?.kind === 'stat' ? ` (${r.c}/${c.gte})` : ''; };
  const rewardText = (q) => [`${RENOWN_BY_TIER[q.tier]} Renown`, ...(q.id === FINALE_ID ? ['Wyrdmere Chronicle Cape', 'the Sovereign Hall'] : []), ...q.reward.xp.map(([s, n]) => `${n} ${host.skillName(s)} XP`), q.reward.coins ? `${q.reward.coins} coins` : '', ...q.reward.items.map(([i, n]) => `${n} × ${GD.itemMap.get(i)?.name.toLowerCase()}`)].filter(Boolean).join(' · ');
  const unlockText = (q) => UNLOCKS.filter((x) => x.deed === q.id && x.text).map((x) => `<p class="dd-unlock"><b>${st_done(q) ? 'Opened' : 'Opens'}</b> ${esc(x.text)}</p>`).join('');
  const st_done = (q) => !!mine.get(q.id)?.done;
  /** How far off the giver is from here, and which way. North is up the map. */
  const away = (q) => {
    const at = host.locate({ npc: q.giver.npc, home: q.giver.home }), here = host.where?.();
    if (!at || !here) return null;
    const dx = at[0] - here[0], dy = at[1] - here[1], d = Math.round(Math.hypot(dx, dy));
    const way = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    return { d, text: d < 30 ? 'right here' : `${d}m ${way}` };
  };
  /** What stands between the character and a locked quest, in a few words. */
  const short = (n) => n.kind === 'skill' ? `${host.skillName(n.key)} ${n.need} (you ${n.have})` : n.kind === 'combat' ? `Combat ${n.need} (you ${n.have})`
    : n.kind === 'renown' ? `${n.need} Renown (you ${n.have})` : GD.deedMap.get(n.key)?.name ?? n.key;
  /** Smaller is nearer to being startable: levels still to gain, with a finished quest counting for a lot. */
  const gap = (q) => needs(q).filter((n) => !n.met).reduce((a, n) => a + (n.kind === 'deed' ? 100 : n.kind === 'renown' ? (n.need - n.have) * 3 : n.need - n.have), 0);
  const sorted = (k, list) => {
    if (k === 'locked') return list.map((q) => [gap(q), q]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (k === 'ready') return list.map((q) => [away(q)?.d ?? 1e9, q]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    return list;
  };
  function cardNote(q, st) {
    if (st === 'ready') { const a = away(q); return a ? `<em>${esc(a.text)}</em>` : ''; }
    if (st !== 'locked') return '';
    const left = needs(q).filter((n) => !n.met);
    return `<em class="dd-short">Needs ${esc(left.slice(0, 2).map(short).join(', '))}${left.length > 2 ? ` and ${left.length - 2} more` : ''}</em>`;
  }
  /** What a deed makes you fight, with its level, so that nobody walks into a boss unawares. */
  const fights = (q) => [...new Set(q.steps.flatMap((s) => (s.check.kind === 'stat' && s.check.stat.startsWith('kill_') ? [s.check.stat.slice(5)] : [])))]
    .map((k) => GD.npcs.find((n) => n.key === k)).filter(Boolean);
  const fightLines = (q) => {
    const list = fights(q);
    return list.length ? `<h4>Fights</h4><p>${esc(list.map((n) => `${n.name}, level ${n.combatLevel}`).join(' · '))} <small>(you are level ${host.combat()})</small></p>` : '';
  };
  const pinButton = (q, step) => {
    const on = pinned && pinned.id === q.id && pinned.step === step;
    return `<button class="dd-pin${on ? ' on' : ''}" data-pin="${q.id}:${step}" aria-label="${on ? 'Remove the pin' : 'Pin on the map'}">${on ? 'Unpin' : 'Pin'}</button>`;
  };
  function card(q) {
    spotsFor = q.id;
    const st = state(q), r = mine.get(q.id), isOpen = open === q.id;
    const head = `<button class="dd-head" data-open="${q.id}" aria-expanded="${isOpen}"><span><b>${esc(q.name)}</b><small>${TIER[q.tier]} · ${esc(q.giver.home)} · ${RENOWN_BY_TIER[q.tier]} Renown</small>${st === 'active' ? `<em>${esc(q.steps[r.step].text)}${progress(q, r)}</em>` : cardNote(q, st)}</span><span class="dd-state">${st === 'done' ? '✓' : isOpen ? '▾' : '▸'}</span></button>`;
    if (!isOpen) return `<div class="dd-card dd-is-${st}">${head}</div>`;
    const steps = q.steps.map((s, n) => {
      const mark = st === 'done' || (r && n < r.step) ? 'done' : r && n === r.step ? 'now' : 'later';
      return `<li class="dd-step dd-${mark}"><i aria-hidden="true">${mark === 'done' ? '✓' : mark === 'now' ? '▸' : '○'}</i><span>${esc(s.text)}${mark === 'now' ? progress(q, r) : ''}</span>${mark === 'done' ? '' : pinButton(q, n)}</li>`;
    }).join('');
    const want = st === 'done' ? '' : `${needs(q).length ? `<h4>Needs</h4><ul>${needLines(needs(q))}</ul>` : ''}${fightLines(q)}${materialLines(q)}${q.items.length ? `<h4>Bring</h4><ul>${q.items.map((i) => itemLine(i)).join('')}</ul>` : ''}`;
    const start = st === 'ready' || st === 'locked' ? `<h4>Start</h4><ul><li class="dd-step"><i aria-hidden="true">!</i><span>Speak to ${esc(who(q.giver).replace(/^The/, 'the'))}</span>${pinButton(q, -1)}</li></ul>` : '';
    return `<div class="dd-card dd-is-${st}">${head}<div class="dd-body">${start}${want}<h4>Steps</h4><ul>${steps}</ul><h4>${st === 'done' ? 'Earned' : 'Reward'}</h4><p>${esc(rewardText(q))}</p>${unlockText(q)}</div></div>`;
  }
  /** What a new arrival still has to do, at the head of the journal until it is done. */
  function newArrival() {
    if (!standingNow || standingNow.trusted) return '';
    const gate = host.gate();
    const line = (label, have, need) => tick(have >= need ? 'yes' : 'no', `${label} ${need}`, `you: ${have}`);
    return `<div class="dd-standing"><b>Make your name</b><details><summary>What this unlocks</summary><p>Until you do, sentries turn you back from Mossbank, Stonereach and the Deepwild unless a quest, task or contract takes you there, the richer rocks and trees there are shut to you, and you cannot sell or trade raw goods (bars and cooked fish count) or give coins away. The general store still buys them.</p></details><ul class="dd-ticks">${line('Renown', standingNow.renown, gate.renown)}${gate.total ? line('Total level', standingNow.total, gate.total) : ''}</ul></div>`;
  }
  /** The quests this player may know of: Palehythe's last page stays unnamed until the last quest is done. */
  /* The last page waits for the final quest; and nobody is shown island work while the crossing is closed to them. */
  const listed = () => GD.deeds.filter((q) => (q.id !== CHAPTER_END || mine.get(FINALE_ID)?.done) && !(shut && q.giver.home === PALEHYTHE_NAME));
  function html() {
    if (!host.online()) return '<p class="muted">Quests are played online, where the server judges them.</p>';
    if (!heard) return '<p class="muted">Opening your journal…</p>';
    spots = [];
    const left = GD.deeds.filter((q) => !(shut && q.giver.home === PALEHYTHE_NAME)).reduce((a, q) => a + (mine.get(q.id)?.done ? 0 : RENOWN_BY_TIER[q.tier]), 0);
    return newArrival() + `<div class="dd-renown"><b>${renown}</b><span>Renown<small>${left ? `${left} more to be earned from the quests below` : 'Every quest here is done'} · ${MAX_RENOWN} in all as more arrive</small></span></div>` +
      GROUPS.map(([k, title]) => {
        const list = listed().filter((q) => state(q) === k);
        return list.length ? `<h3 class="dd-group">${title}${k === 'ready' ? ', nearest first' : k === 'locked' ? ', closest to opening first' : ''}</h3>${sorted(k, list).map(card).join('')}` : '';
      }).join('');
  }
  function bind(root) {
    root.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => {
      const s = spots[+b.dataset.go];
      if (!s) return;
      follow(s.go, s.id, true);
      host.rerender();
    });
    root.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => { open = open === b.dataset.open ? null : b.dataset.open; host.rerender(); });
    root.querySelectorAll('[data-pin]').forEach((b) => b.onclick = () => {
      const [id, step] = b.dataset.pin.split(':');
      if (pinned && pinned.id === id && pinned.step === +step) unpin(); else pin(GD.deedMap.get(id), +step, true);
      host.rerender();
    });
  }

  /* ----- speaking to people ----- */
  const sameNpc = (w, o) => w.npc === o.k && w.home === o.home;
  /** What this person has for you: a step to finish with them, else a deed they can offer. */
  function business(o) {
    if (!host.online() || !heard) return null;
    for (const q of listed()) {
      const r = mine.get(q.id), c = r && !r.done ? q.steps[r.step]?.check : null;
      if (c && (c.kind === 'talk' || c.kind === 'deliver') && sameNpc({ npc: c.npc, home: c.home }, o)) return { q, step: q.steps[r.step] };
    }
    const offer = listed().filter((q) => !mine.has(q.id) && sameNpc(q.giver, o));
    const q = offer.find((x) => state(x) === 'ready') ?? offer[0];
    return q ? { q } : null;
  }
  /** Opens the quest conversation if this person has one. `otherwise` is their everyday business. */
  function talk(o, otherwise) {
    const b = business(o);
    if (!b) return false;
    const { q, step } = b, name = esc(host.npcName(o));
    const say = (lines) => lines.map((l) => `<p>${esc(l)}</p>`).join('');
    const other = '<button data-other>Something else</button>';
    let body, act;
    if (step) {
      const c = step.check, bulk = c.kind === 'deliver' && bulkHandOver(c.items, (k) => !!GD.itemMap.get(k)?.stackable), short = c.kind === 'deliver' && !bulk && c.items.some((i) => host.carried().reduce((a, [k, n]) => a + (k === i.item ? n : 0), 0) < i.qty);
      body = `<p class="muted">${esc(q.name)}: ${esc(step.text)}</p>${c.kind === 'deliver' ? `<ul class="dd-ticks">${c.items.map((i) => itemLine(i, false)).join('')}</ul>${bulk ? '<p class="muted">Too much for one pack, so what is in your bank counts too.</p>' : ''}` : ''}`;
      act = `<button data-deed class="sel"${short ? ' disabled' : ''}>${c.kind === 'deliver' ? 'Hand it over' : 'Tell them'}</button>`;
    } else {
      const ok = state(q) === 'ready';
      body = `${say(q.offer)}<p class="muted">${esc(q.name)} · ${TIER[q.tier]} · ${esc(rewardText(q))}</p>${needs(q).length ? `<ul class="dd-ticks">${needLines(needs(q), false)}</ul>` : ''}${unlockText(q)}`;
      act = `<button data-deed class="sel"${ok ? '' : ' disabled'}>${ok ? 'Take it on' : 'Not ready yet'}</button>`;
    }
    host.dialog(`<h2>${name}</h2>${body}<div class="row">${act}${other}</div>`, (box) => {
      box.querySelector('[data-other]').onclick = () => { host.close(); otherwise(); };
      box.querySelector('[data-deed]').onclick = () => {
        host.send(q.id);
        if (step?.lines.length) host.dialog(`<h2>${name}</h2>${say(step.lines)}`); else host.close();
      };
    });
    return true;
  }

  return {
    html, bind, talk,
    done: (id) => !!mine.get(id)?.done,
    has: (o) => !!business(o),
    /** Whether a quest mark belongs over this person's head: '?' to hand something in, '!' to offer. */
    mark(o) {
      const b = business(o);
      if (!b) return '';
      return b.step ? '?' : state(b.q) === 'ready' ? '!' : '';
    },
    /** The one quest line for the tracker: the pinned deed if it is running, else the first one running. */
    tracked() {
      const running = GD.deeds.filter((q) => mine.has(q.id) && !mine.get(q.id).done);
      const q = running.find((x) => x.id === pinned?.id) ?? running[0];
      return q ? { name: q.name, text: q.steps[mine.get(q.id).step].text + progress(q, mine.get(q.id)) } : null;
    },
    standing(p) { standingNow = p; },
    trusted: () => standingNow?.trusted !== false,
    packet(p) {
      const newcomer = heard && mine.get(COURT_DEED) && !mine.get(COURT_DEED).done;
      mine = new Map(p.list.map((r) => [r.id, r]));
      bank = new Map(p.bank);
      renown = p.renown;
      shut = !!p.shut;
      heard = true;
      // Out of the courtyard: the road to Thistlecombe is marked, with its first errand waiting there.
      if (newcomer && mine.get(COURT_DEED)?.done && !mine.has(FIRST_ERRAND)) {
        if (!pinned || pinned.id === COURT_DEED) pin(GD.deedMap.get(FIRST_ERRAND), -1, false);
        host.msg('Thistlecombe is marked. Follow the lit path when you are ready.', 'good');
        return;
      }
      // A pin follows its quest on to the next step, and goes when the quest is finished.
      if (!pinned?.id) return;
      const r = mine.get(pinned.id);
      if (r?.done) unpin();
      else if (r && r.step !== pinned.step) pin(GD.deedMap.get(pinned.id), r.step, false);
    },
    show(id) { open = id; },
    unpin,
    tick: tick_,
    /** For the ledger: the same states and the same way-marking. */
    needs: needs_,
    follow: (go) => follow(go, null, true),
    renown: () => renown,
    reset() { mine = new Map(); bank = new Map(); renown = 0; heard = false; standingNow = null; spots = []; if (pinned) unpin(); },
  };
}
