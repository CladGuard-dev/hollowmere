// The skill guide: what a skill is at, how fast it is going, what to do next and everything it opens up.
// game.js hands in the few things only it knows (see `host` below); the facts come from game-data by way
// of skill-guide-data.js, the advice from skill-guide-advice.js, and the on-screen tracker is its own file.
import './skill-guide.css';
import { xpRate, teleportTable, levelForXp, xpForLevel, MAX_LEVEL, TICK_MS, GATHER_TICKS, gatherChance, combatXp, showStat } from '@hollowmere/shared';
import { makeGuideData, nodeSpec, stationSpec, STATION_NAME, GATHER_SKILLS, TOOL_SKILL, nextLevel, rowState } from './skill-guide-data.js';
import { makeAdvisor, makeTitle, an } from './skill-guide-advice.js';
import { makeFinder, whereWords, drawPatch } from './skill-guide-world.js';
import { offlineAdvice } from './skill-guide-offline.js';
import { makeXpRate, timeToGo, formatTime } from './xp-rate.js';
import { makeTracker } from './skill-guide-tracker.js';
import { emblemSVG } from './skill-guide-emblems.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (n) => Math.floor(n).toLocaleString('en-GB');
/** A rough figure reads better than a falsely exact one. */
const round = (n) => (n >= 10_000 ? Math.round(n / 500) * 500 : n >= 1000 ? Math.round(n / 50) * 50 : Math.round(n / 10) * 10);
const pct = (c) => `${Math.round(c * 100)}%`;

const LAUREL = `<svg class="sg-laurel" viewBox="0 0 20 40" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M17 37C6 32 3 18 9 3"/><g fill="currentColor"><path d="M9 3q5 2 3 8-4-2-3-8ZM6 10q5 1 5 7-5-1-5-7ZM5 18q5 0 6 6-5 0-6-6ZM7 26q4-1 7 4-5 1-7-4ZM6 9Q1 8 1 3q5 1 5 6ZM4 17q-4-2-3-7 4 2 3 7ZM5 25q-4-1-5-6 5 1 5 6ZM9 32q-5 1-8-3 5-2 8 3Z"/></g></svg>`;
const TICKMARK = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3" d="M2 9l4 4 8-10"/></svg>';

export function makeSkillGuide(host) {
  const { GD, world, spawns, icon, sigil, state } = host;
  const teleports = teleportTable(world.settlements);
  const data = makeGuideData(GD, teleports);
  const finder = makeFinder(world, spawns);
  const rate = makeXpRate();
  const skillName = Object.fromEntries(GD.skills.map((s) => [s.id, s.name]));

  /** What the player has, in the shape the advice is worked out from. */
  function player() {
    const s = state();
    const counts = (list) => { const m = new Map(); for (const x of list ?? []) if (x) m.set(x.id, (m.get(x.id) ?? 0) + x.n); return m; };
    const xp = (k) => Math.max(0, s.xp[k] ?? 0);
    return { ...s, xpOf: xp, level: (k) => levelForXp(xp(k)), inv: counts(s.inv), bank: counts(s.bank), worn: s.eq };
  }
  const session = () => rate.session(state().who);
  const stats = (skill) => {
    session();
    const st = player(), xp = st.xpOf(skill), level = st.level(skill), max = level >= MAX_LEVEL;
    const from = xpForLevel(level), to = max ? from : xpForLevel(level + 1);
    const r = rate.read(skill);
    return { xp, level, max, to, left: max ? 0 : to - Math.floor(xp), part: max ? 1 : (xp - from) / (to - from), ...r, time: max ? null : timeToGo(to - xp, r.perHour) };
  };

  const tracker = makeTracker({ view: host.view, stats, name: (k) => skillName[k], open: (k) => open(k), hidden: () => !state().ready });

  /* ---------- the window ---------- */
  let dlg = null, skill = null, tab = 'all', openRows = new Set(), showEarlier = false, timer = 0, seen = '', opener = null, adviceNow = null, finds = new Map();
  const $ = (sel) => dlg.querySelector(sel);

  function build() {
    dlg = document.createElement('dialog');
    dlg.id = 'sg';
    dlg.setAttribute('aria-labelledby', 'sg-title');
    dlg.innerHTML = `<div class="sg-stone"><i class="sg-corner tl"></i><i class="sg-corner tr"></i><i class="sg-corner bl"></i><i class="sg-corner br"></i><div class="sg-in">
      <header class="sg-head"><span class="sg-halo"><span class="sg-emblem"></span></span><h2 id="sg-title" tabindex="-1"></h2><p class="sg-level"></p><button type="button" class="sg-x" aria-label="Close guide">✕</button></header>
      <div class="sg-tabs" role="tablist" aria-label="Filter unlocks"></div>
      <div class="sg-body" role="tabpanel">
        <div class="sg-left">
          <h3 class="sg-h">Current progress</h3>
          <div class="sg-col">
            <section class="sg-card sg-stats" aria-label="Statistics and tracking"><h4>Statistics &amp; tracking</h4><div class="sg-statbody"></div><div class="sg-toolbody"></div></section>
            <section class="sg-card sg-rec" aria-label="Recommended training"><h4>Recommended training</h4><div class="sg-recbody"></div></section>
            <label class="sg-track"><input type="checkbox"> <span>Track on screen</span></label>
          </div>
        </div>
        <div class="sg-right"><h3 class="sg-h sg-listh"></h3><ol class="sg-list" tabindex="-1"></ol></div>
      </div>
      <footer class="sg-foot"><button type="button" class="sg-close">Close guide</button><p></p></footer>
    </div></div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', onClick);
    dlg.addEventListener('keydown', onKey);
    dlg.addEventListener('close', onClose);
    $('.sg-track input').addEventListener('change', (e) => { tracker.set(skill, e.target.checked); });
  }

  function onClick(e) {
    if (e.target === dlg || e.target.closest('.sg-x, .sg-close')) return dlg.close();
    const t = e.target.closest('[data-tab]');
    if (t) return setTab(t.dataset.tab, true);
    const map = e.target.closest('[data-map]');
    if (map) {
      const [x, y, label] = JSON.parse(map.dataset.map);
      dlg.close();
      return host.showOnMap(x, y, label);
    }
    if (e.target.closest('.sg-earlier')) {
      showEarlier = true;
      paintList(false);
      return $('.sg-list .sg-row').focus({ preventScroll: true });
    }
    const row = e.target.closest('button.sg-row');
    if (row) {
      const id = row.dataset.row, now = !openRows.has(id);
      now ? openRows.add(id) : openRows.delete(id);
      row.setAttribute('aria-expanded', now);
      const det = row.nextElementSibling;
      det.hidden = !now;
      if (now) { det.innerHTML = detail(id); det.scrollIntoView({ block: 'nearest' }); }
    }
  }
  function onKey(e) {
    if (e.key !== 'Escape') e.stopPropagation(); // the game's own keys stay quiet while the guide is up
    const t = e.target.closest?.('[data-tab]');
    if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const all = [...dlg.querySelectorAll('[data-tab]')], i = all.indexOf(t);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    setTab(all[next].dataset.tab, false);
    all[next].focus();
  }
  function onClose() {
    clearInterval(timer);
    // the Skills panel is redrawn as XP arrives, so the button that opened this may be a new one
    const back = opener?.isConnected ? opener : document.querySelector(`#panel [data-g="${skill}"]`);
    back?.focus({ preventScroll: true });
  }

  function open(k) {
    if (!dlg) build();
    opener = document.activeElement;
    skill = k;
    tab = 'all';
    openRows = new Set();
    showEarlier = false;
    finds = new Map();
    adviceNow = null;
    dlg.dataset.skill = k;
    $('.sg-emblem').innerHTML = emblemSVG(k, 52);
    $('#sg-title').textContent = `${skillName[k]} guide`;
    $('.sg-tabs').innerHTML = data.tabs(k).map(([id, label]) => `<button type="button" role="tab" data-tab="${id}">${esc(label)}</button>`).join('');
    $('.sg-recbody').innerHTML = '<p class="sg-dim">Looking around…</p>';
    $('.sg-toolbody').innerHTML = '';
    $('.sg-track input').checked = tracker.has(k);
    paintTabs();
    paintHead();
    paintStats();
    if (!dlg.open) dlg.showModal();
    $('#sg-title').focus({ preventScroll: true });
    $('.sg-body').scrollTop = 0;
    paintList(true);
    seen = signature();
    clearInterval(timer);
    timer = setInterval(refresh, 1000);
    // finding the nearest of things means reading the map: after the window is already on screen
    requestAnimationFrame(() => setTimeout(() => { if (dlg.open && skill === k) paintAdvice(); }, 0));
  }

  const signature = () => { const s = player(); return `${s.online}|${s.level(skill)}|${[...s.inv.keys()].join()}|${(s.inv.get('coins') ?? 0) >= 100}|${s.worn.join()}|${s.style}`; };
  function refresh() {
    if (!dlg.open) return;
    paintStats();
    const now = signature();
    if (now === seen) return;
    seen = now;
    const at = $('.sg-list').scrollTop;
    paintHead();
    paintAdvice();
    paintList(false);
    $('.sg-list').scrollTop = at;
  }

  function setTab(id, show) {
    tab = id;
    showEarlier = false;
    paintTabs();
    paintList(true);
    // on a phone the list sits below the progress: bring it up
    if (show && id !== 'all' && phone()) $('.sg-right').scrollIntoView({ block: 'start' });
  }
  function paintTabs() {
    for (const b of dlg.querySelectorAll('[data-tab]')) {
      const on = b.dataset.tab === tab;
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    }
  }
  function paintHead() {
    const level = player().level(skill);
    $('.sg-level').innerHTML = `${LAUREL}<span>Level <b>${level}</b> / ${MAX_LEVEL}</span>${LAUREL}`;
    $('.sg-foot p').textContent = `Tap a milestone to see where it is. Top level: ${MAX_LEVEL}.`;
  }

  function paintStats() {
    const s = stats(skill);
    const rateText = s.perHour === null ? '—' : `${num(round(s.perHour))} XP/hr`;
    const bar = s.max ? `${num(s.xp)} XP · top level reached` : `${num(s.left)} XP to level ${s.level + 1} (${Math.floor(s.part * 100)}%)`;
    const el = $('.sg-statbody');
    if (!el.firstChild) el.innerHTML = `<dl class="sg-pair"><div><dt>Current level:</dt> <dd data-v="level"></dd></div><div><dt>XP:</dt> <dd data-v="xp"></dd></div></dl>
      <div class="sg-bar" role="progressbar" aria-label="Progress to the next level" aria-valuemin="0" aria-valuemax="100"><i></i><span></span></div>
      <dl class="sg-pair"><div><dt>Live XP rate:</dt> <dd data-v="rate"></dd></div><div><dt>Time to level:</dt> <dd data-v="time"></dd></div></dl>
      <dl class="sg-pair"><div><dt>This session:</dt> <dd data-v="gained"></dd></div></dl>`;
    const set = (k, v) => { const d = el.querySelector(`[data-v="${k}"]`); if (d.textContent !== v) d.textContent = v; };
    set('level', String(s.level));
    set('xp', s.max ? num(s.xp) : `${num(s.xp)} / ${num(s.to)}`);
    set('rate', s.paused && s.perHour !== null ? `${rateText} (paused)` : rateText);
    set('time', formatTime(s.time));
    set('gained', `${num(s.gained)} XP`);
    const b = el.querySelector('.sg-bar');
    b.setAttribute('aria-valuenow', Math.floor(s.part * 100));
    b.setAttribute('aria-valuetext', bar);
    b.firstChild.style.width = `${Math.max(0, Math.min(1, s.part)) * 100}%`;
    b.lastChild.textContent = bar;
  }

  /* ---------- where things are ---------- */
  const find = (spec) => {
    const k = JSON.stringify(spec);
    if (!finds.has(k)) finds.set(k, finder.find(spec, player().pos));
    return finds.get(k);
  };
  const nearest = (spec) => { const f = find(spec); return f.safe ? { ...f.safe, deep: false } : f.wild ? { ...f.wild, deep: true } : null; };
  const mapButton = (spec, label) => {
    const at = spec && nearest(spec);
    if (!at) return '';
    return `<span class="sg-where">${esc(whereWords(world, player().pos, at))}${at.deep ? ' <em>in the Deepwild</em>' : ''}</span> <button type="button" class="sg-mapbtn" data-map='${esc(JSON.stringify([at.x, at.y, label]))}'>Show on map</button>`;
  };

  /* ---------- tool and advice ---------- */
  function paintTool(advisor, st, advice) {
    const el = $('.sg-toolbody');
    if (!st.online) { el.innerHTML = GATHER_SKILLS.includes(skill) ? `<p class="sg-dim">Offline practice uses the tool on your belt and simpler odds.</p>` : ''; return; }
    if (!GATHER_SKILLS.includes(skill)) {
      el.innerHTML = advice?.chance !== undefined ? `<dl><div><dt>${esc(advice.chanceLabel ?? 'Chance per try')}:</dt> <dd>${pct(advice.chance)}</dd></div></dl>` : '';
      return;
    }
    // the odds are for what the advice says to work on
    const node = GD.nodes.find((n) => n.key === (advice?.step.node ?? advice?.nodeKey)) ?? GD.nodes.find((n) => n.skill === skill && n.tool === advisorKind(advice));
    const lv = st.level(skill);
    const kind = node?.tool ?? GD.nodes.find((n) => n.skill === skill).tool;
    const tool = advisor.toolInUse(st, kind);
    let html = `<div><dt>Tool in use:</dt> <dd>${tool ? `${esc(tool.name)} <small>(${tool.tool.tier ? `tier ${tool.tool.tier}` : 'basic'}, level ${TOOL_SKILL[kind] ? tool.tool.level : 1})</small>` : `none: you need ${kind === 'rod' ? 'a fishing rod' : kind === 'net' ? 'a small net' : an(kind)}`}</dd></div>`;
    if (node) {
      const every = (GATHER_TICKS[skill] * TICK_MS) / 1000;
      const now = tool ? gatherChance(lv, node.level, tool.tool.tier) : null;
      if (now !== null) html += `<div><dt>Chance per try:</dt> <dd data-chance="${now}">${pct(now)} <small>on ${esc(node.name.toLowerCase())}, a try every ${every} s</small></dd></div>`;
      const next = advisor.toolsOfKind(kind).find((t) => t.tool.tier > (tool?.tool.tier ?? -1));
      if (next && tool) {
        const then = gatherChance(lv, node.level, next.tool.tier);
        html += `<div><dt>Next tool:</dt> <dd>${esc(next.name)} <small>(level ${next.tool.level})</small> ${then > now + 0.004 ? `would give ${pct(then)}` : now >= 0.95 ? 'adds nothing: you are at the 95% limit' : `gives the same ${pct(then)}`}</dd></div>`;
      }
      html += `<div class="sg-dim"><dd>Chance grows each level, ×1.1 per tool tier after the first, 95% at most.</dd></div>`;
    }
    el.innerHTML = `<dl>${html}</dl>`;
  }
  const advisorKind = (a) => GD.nodes.find((n) => n.key === a?.nodeKey)?.tool;

  function paintAdvice() {
    finds = new Map();
    const st = player();
    const advisor = makeAdvisor(data, find);
    let a = st.online ? advisor.advise(skill, st) : offlineAdvice(skill, st, host.legacy, advisor);
    if (a && GATHER_SKILLS.includes(skill)) a.nodeKey = a.step.node ?? GD.nodes.find((n) => n.skill === skill && n.name === a.title)?.key;
    if (a?.nodeKey && a.step.do !== 'gather') a.step = { ...a.step, node: undefined };
    adviceNow = a;
    paintTool(advisor, st, a);
    const el = $('.sg-recbody');
    if (!a) { el.innerHTML = `<p class="sg-dim">${st.online ? 'Nothing to suggest just now.' : 'Training tips for this skill come from the online world. Log in to see them.'}</p>`; return; }
    const at = a.spec ? nearest(a.spec) : a.place;
    const lines = [['Target', a.title], ['Yield', [a.xp, a.perHour ? `up to ~${num(round(a.perHour))} XP/hr` : null, a.grow ? `ready in ${a.grow} min` : null].filter(Boolean).join(' · ')]];
    if (a.step.do !== 'gather' || st.online === false) lines.push(['Do this', a.step.text]);
    if (a.then) lines.push(['Then', a.then]);
    if (a.have) lines.push(['Stock', a.have]);
    if (at) lines.push(['Location', whereWords(world, st.pos, at)]);
    el.innerHTML = `<div class="sg-recgrid"><dl>${lines.map(([k, v]) => `<div><dt>${k}:</dt> <dd>${esc(v)}</dd></div>`).join('')}</dl>${at ? `<button type="button" class="sg-map" data-map='${esc(JSON.stringify([at.x, at.y, a.title]))}' aria-label="Show ${esc(a.title)} on the world map"><canvas width="264" height="216"></canvas><span>Map</span></button>` : ''}</div>
      ${at?.deep ? '<p class="sg-warn">⚠ This is in the Deepwild, where other players can attack you and a fall can cost you your pack, and your worn gear if a player beats you.</p>' : ''}
      ${(a.notes ?? []).map((n) => `<p class="sg-dim">${esc(n)}</p>`).join('')}`;
    if (at) drawPatch(el.querySelector('canvas'), world, at, st.pos, 4);
  }

  /* ---------- milestones ---------- */
  const stateWords = (st, next, level, members) => {
    if (st === 'unlocked') return `<span class="sg-state">Unlocked ${TICKMARK}</span>`;
    if (st === 'next') return `<span class="sg-state"><b>Next</b> ${next - level} level${next - level === 1 ? '' : 's'} to go</span>`;
    if (st === 'part') return `<span class="sg-state">${members.filter((m) => m.level <= level).length} of ${members.length} ${TICKMARK}</span>`;
    return '<span class="sg-state">Locked</span>';
  };
  const picture = (u) => (u.icon ? `<img src="${icon(u.icon)}" alt="" loading="lazy">` : u.sig ? sigil(u.sig, 30) : emblemSVG(skill, 30));
  const paid = (n) => Math.round(n * xpRate(skill, player().level(skill)) * 10) / 10;
  /** One line under a row's name. */
  function summary(row) {
    if (row.members.length > 1) {
      const lv = row.level === row.top ? '' : `, up to level ${row.top}`;
      return `${row.members.length} ${row.cat === 'orbs' ? 'staves' : 'pieces'}${lv}`;
    }
    const u = row.members[0];
    if (u.kind === 'node') return `${paid(u.xp)} XP`;
    if (u.kind === 'recipe') return `${paid(u.xp)} XP · ${u.recipe.inputs.map((i) => `${i.qty} × ${data.low(i.item)}`).join(', ')}`;
    if (u.kind === 'teleport') return `${paid(u.xp)} XP, once a minute · free to cast`;
    if (u.kind === 'contract') return `${u.master.name}, ${u.master.home}`;
    if (u.kind === 'beast') return u.species.homeRegion;
    if (u.kind === 'crop') return `${u.xp} XP · grows in ${Math.round(u.crop.growMs / 60_000)} min`;
    if (u.kind === 'tool') return u.item.tool.tier ? `Tier ${u.item.tool.tier} ${u.item.tool.kind}` : 'Tool';
    if (u.kind === 'ammo') return `+${showStat(u.item.ammo.rangedStrength)} ranged strength`;
    return bonuses(u.item);
  }
  const BONUS = [['accuracy', 'accuracy'], ['strength', 'strength'], ['rangedAccuracy', 'ranged accuracy'], ['rangedStrength', 'ranged strength'], ['magicAccuracy', 'magic accuracy'], ['magicDamage', 'magic damage'], ['defence', 'defence'], ['magicDefence', 'magic defence']];
  const bonuses = (item) => BONUS.filter(([k]) => item.equip[k]).map(([k, label]) => `+${showStat(item.equip[k])} ${label}`).slice(0, 3).join(', ');

  function memberFacts(u) {
    const facts = [];
    if (u.kind === 'node') {
      facts.push(`${paid(u.xp)} XP each time. Gives ${data.low(u.node.product)}.`, u.node.tool === 'hands' ? 'Picked by hand.' : `Needs ${u.node.tool === 'net' ? 'a small net' : u.node.tool === 'rod' ? 'a fishing rod' : an(u.node.tool)}.`);
    } else if (u.kind === 'recipe') {
      const r = u.recipe;
      facts.push(`${paid(r.xp)} XP. Needs ${[...r.inputs.map((i) => `${i.qty} × ${data.low(i.item)}`), r.tool ? (r.tool === 'needle' ? 'a needle and thread' : an(r.tool === 'knife' ? 'fletching knife' : r.tool)) : null].filter(Boolean).join(', ')}.`);
      facts.push(r.station === 'pack' ? 'Made from your pack, anywhere.' : `Made at ${r.station === 'shrine' ? `the ${r.shrine} shrine` : STATION_NAME[r.station]}.`);
      if (r.output && r.output.qty > 1) facts.push(`Makes ${r.output.qty}.`);
      if (r.failItem) facts.push(`Can burn below level ${r.stopFailLevel}.`);
    } else if (u.kind === 'equip') {
      facts.push(`Needs ${u.item.equip.requires.map((q) => `${skillName[q.skill]} ${q.level}`).join(', ')}.`);
      const b = bonuses(u.item);
      if (b) facts.push(`${b}.`);
    } else if (u.kind === 'tool') {
      facts.push(u.item.tool.tier > 1 ? `Tier ${u.item.tool.tier}: ${(1.1 ** (u.item.tool.tier - 1)).toFixed(2)} times the chance of the first tier.` : 'Works from your pack or your hand.');
    } else if (u.kind === 'contract') {
      facts.push(`${u.master.name} may name them from Wardenry ${u.level}${u.master.combat ? `, to those of combat level ${u.master.combat}` : ''}. Each kill pays Wardenry XP equal to the creature's hitpoints.`, u.target.tip);
    } else if (u.kind === 'beast') {
      facts.push(u.species.does, u.species.where, `Favourite bait: ${data.low(u.species.preferredBaitItemId)}.`);
    } else if (u.kind === 'crop') {
      facts.push(`${data.plantXp(u.crop.xp)} XP to plant and ${u.crop.xp} XP to harvest ${u.crop.minYield} to ${u.crop.maxYield}. Ready in ${Math.round(u.crop.growMs / 60_000)} minutes.`);
    } else if (u.kind === 'ammo') facts.push(`Needs Ranged ${u.level}. +${showStat(u.item.ammo.rangedStrength)} ranged strength.`);
    else facts.push(`${paid(u.xp)} XP, paid at most once a minute. Free to cast from the Spells tab. Fails deep in the Deepwild.`);
    return facts.join(' ');
  }
  /** Where to go for it: [sentence, spec, label]. */
  function memberWhere(u) {
    if (u.kind === 'node') return [['', nodeSpec(u.node), u.name]];
    if (u.kind === 'recipe') { const spec = stationSpec(u.recipe); return [...(spec ? [['', spec, u.name]] : []), ...dropsNeeded(u.recipe)]; }
    if (u.kind === 'contract') return [['', { mon: u.target.kinds[0] }, u.name]];
    if (u.kind === 'beast') return [['', { mon: u.species.npcKey }, u.name]];
    if (u.kind === 'teleport') return [['', { settlement: u.teleport.name }, u.teleport.name]];
    const key = u.kind === 'crop' ? u.crop.seed : u.item.key;
    const made = data.madeBy.get(key)?.[0];
    return [...data.sources(key).slice(0, 2).map((s) => [s.text, s.spec, u.name]), ...(made ? dropsNeeded(made) : [])];
  }
  /** A part that only creatures give (a whip's, say): who drops it is the thing to know. */
  const dropsNeeded = (r) => r.inputs.filter((i) => !data.madeBy.has(i.item) && !data.nodeFor.has(i.item) && data.price(i.item) === null && data.droppedBy.has(i.item))
    .slice(0, 2).map((i) => { const s = data.sources(i.item)[0]; return [`${data.name(i.item)}: ${s.text.replace(/^D/, 'd')}`, s.spec, data.name(i.item)]; });
  function whereHtml([text, spec, label]) {
    let go = '';
    if (spec?.settlement) {
      const s = world.settlements.find((x) => x.name === spec.settlement);
      go = `<button type="button" class="sg-mapbtn" data-map='${esc(JSON.stringify([s.x, s.y, s.name]))}'>Show on map</button>`;
    } else if (spec) go = mapButton(spec, label);
    return `<p>${text ? `${esc(text)}. ` : ''}${go}</p>`;
  }
  function detail(id) {
    const row = data.rows(skill).find((r) => r.id === id);
    if (!row) return foodDetail(id);
    const level = player().level(skill);
    if (row.members.length === 1) { const u = row.members[0]; return `<p>${esc(memberFacts(u))}</p>${memberWhere(u).map(whereHtml).join('')}`; }
    // a tier's pieces: each with what it takes, then where the first of them is made or found
    return `<ul>${row.members.map((u) => `<li class="${u.level <= level ? 'have' : 'not'}">${picture(u)}<div><b>${esc(u.name)}</b> <span>Level ${u.level}${u.level <= level ? ' · unlocked' : ''}</span><small>${esc(memberFacts(u))}</small></div></li>`).join('')}</ul>${memberWhere(row.members[0]).map(whereHtml).join('')}`;
  }
  function foodDetail(id) {
    const item = GD.itemMap.get(id.replace('food:', ''));
    return item ? data.sources(item.key).slice(0, 2).map((s) => whereHtml([s.text, s.spec, item.name])).join('') : '';
  }

  const rowHtml = (id, cls, pic, lvl, name, sub, status, expanded) =>
    `<li class="${cls}"><button type="button" class="sg-row" data-row="${esc(id)}" aria-expanded="${expanded}"><span class="sg-pic">${pic}</span><span class="sg-lvl">${lvl}</span><span class="sg-name"><b>${esc(name)}</b><small>${esc(sub)}</small></span>${status}</button><div class="sg-det" ${expanded ? '' : 'hidden'}>${expanded ? detail(id) : ''}</div></li>`;

  const phone = () => matchMedia('(max-width: 760px), (max-height: 520px)').matches;

  function paintList(scroll) {
    const list = $('.sg-list'), st = player(), level = st.level(skill);
    const label = data.tabs(skill).find(([id]) => id === tab)?.[1] ?? '';
    $('.sg-listh').textContent = tab === 'training' ? 'Training methods' : tab === 'all' ? (data.by[skill].length ? `Unlock milestones, level 1–${MAX_LEVEL}` : 'Health and healing') : `${label}, level 1–${MAX_LEVEL}`;
    if (tab === 'training') list.innerHTML = methods(st);
    else if (!data.by[skill].length) list.innerHTML = healing(level);
    else {
      const rows = data.rows(skill).filter((r) => tab === 'all' || r.cat === tab), next = nextLevel(rows, level);
      // a phone has one scroll, so all but the last thing gained folds behind a button
      const at = rows.findIndex((r) => rowState(r, level, next) !== 'unlocked');
      const from = phone() && !showEarlier ? Math.max(0, (at < 0 ? rows.length - 3 : at) - 1) : 0;
      list.innerHTML = (st.online ? '' : '<li class="sg-note">These are the unlocks of the online world. Offline practice has a smaller set.</li>')
        + (from > 1 ? `<li><button type="button" class="sg-earlier">Show ${from} earlier unlocks</button></li>` : '')
        + rows.slice(from > 1 ? from : 0).map((r) => {
          const s = rowState(r, level, next);
          return rowHtml(r.id, `is-${s}`, picture(r), `Lvl ${r.level}`, r.name, summary(r), stateWords(s, next, level, r.members), openRows.has(r.id));
        }).join('');
    }
    if (!scroll || phone()) return;
    // open at what comes next, with the last thing gained just above it
    const target = list.querySelector('.is-next') ?? (tab === 'training' ? null : [...list.querySelectorAll('.is-unlocked')].at(-1));
    list.scrollTop = target ? Math.max(0, target.offsetTop - list.offsetTop - (target.offsetHeight + 8)) : 0;
  }

  /** Hitpoints unlocks nothing by level: what matters is how much health you have and what restores it. */
  function healing(level) {
    const foods = GD.items.filter((i) => i.heal).sort((a, b) => a.heal - b.heal);
    return `<li class="sg-note">Your health is your Hitpoints level: <b>${level}</b> now, ${MAX_LEVEL} at most. It rises as you fight, and food restores it.</li>`
      + foods.map((i) => rowHtml(`food:${i.key}`, 'is-unlocked', `<img src="${icon(i.key)}" alt="" loading="lazy">`, `+${i.heal}`, i.name, `Restores ${i.heal} health`, '<span class="sg-state">Food</span>', openRows.has(`food:${i.key}`))).join('');
  }

  /** Every way of earning XP in this skill that is worth weighing up, best first. */
  function methods(st) {
    const lv = st.level(skill);
    const advisor = makeAdvisor(data, find);
    const line = (pic, name, sub, status, cls) => `<li class="${cls}"><div class="sg-row sg-static"><span class="sg-pic">${pic}</span><span class="sg-name"><b>${esc(name)}</b><small>${esc(sub)}</small></span><span class="sg-state">${esc(status)}</span></div></li>`;
    const img = (k) => `<img src="${icon(k)}" alt="" loading="lazy">`;
    const out = [];
    if (!st.online) return '<li class="sg-note">Training figures are worked out for the online world. Log in to see them.</li>';
    if (GATHER_SKILLS.includes(skill) || skill === 'crafting' || skill === 'draughtcraft') {
      for (const n of GD.nodes.filter((x) => x.skill === skill)) {
        const tool = n.tool === 'hands' ? { tool: { tier: 1 } } : advisor.toolInUse(st, n.tool);
        const open = n.level <= lv, chance = open && tool ? gatherChance(lv, n.level, tool.tool.tier) : null;
        const perHour = chance ? (paid(n.xp) * chance * 3_600_000) / (GATHER_TICKS[n.skill] * TICK_MS) : 0;
        out.push([open ? 1e9 + perHour : -n.level, line(img(n.product), n.name, `${paid(n.xp)} XP${chance ? ` · ${pct(chance)} a try · up to ~${num(round(perHour))} XP/hr` : ''}`, !open ? `Level ${n.level}` : tool ? 'Ready' : `Needs ${an(n.tool)}`, open ? 'is-unlocked' : 'is-locked')]);
      }
    }
    if (skill === 'wardenry') for (const u of data.by.wardenry) out.push([u.level <= lv ? 1e9 - u.level : -u.level, `<li class="${u.level <= lv ? 'is-unlocked' : 'is-locked'}"><div class="sg-row sg-static"><span class="sg-pic">${emblemSVG(skill, 30)}</span><span class="sg-name"><b>${esc(u.name)}</b><small>${esc(u.master.name)} · ${GD.npcs.find((n) => n.key === u.target.kinds[0]).hitpoints} XP a kill</small></span><span class="sg-state">${u.level <= lv ? 'Open' : `Level ${u.level}`}</span></div></li>`]);
    if (['taming', 'riding', 'companion'].includes(skill)) for (const u of data.by[skill]) out.push([u.level <= lv ? 1e9 - u.level : -u.level, `<li class="${u.level <= lv ? 'is-unlocked' : 'is-locked'}"><div class="sg-row sg-static"><span class="sg-pic">${emblemSVG(skill, 30)}</span><span class="sg-name"><b>${esc(u.name)}</b><small>${esc(u.species.where)}</small></span><span class="sg-state">${u.level <= lv ? 'Ready' : `Level ${u.level}`}</span></div></li>`]);
    if (skill === 'farming') for (const c of GD.crops) out.push([c.level <= lv ? 1e9 + c.level : -c.level, line(img(c.produce), `${c.name} crop`, `${data.plantXp(c.crop?.xp ?? c.xp) + c.xp} XP a harvest · ${Math.round(c.growMs / 60_000)} min`, c.level > lv ? `Level ${c.level}` : advisor.carried(st, c.seed) ? 'Seed in pack' : 'Needs seed', c.level <= lv ? 'is-unlocked' : 'is-locked')]);
    if (['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic'].includes(skill)) {
      const held = st.worn[0], style = held ? GD.itemMap.get(held)?.equip?.style : 'melee';
      const fits = skill === 'hitpoints' || style === (skill === 'ranged' || skill === 'magic' ? skill : 'melee') || (!held && !['ranged', 'magic'].includes(skill));
      if (fits) {
        const p = advisor.profile(st, held, null);
        for (const n of GD.npcs.filter((x) => x.respawnTicks < 100)) {
          const b = advisor.bout(st, p, n);
          if (b.cost > 0.6 || !nearest({ mon: n.key })) continue;
          const perHour = skill === 'hitpoints' ? b.perHour * 0.35 : b.perHour;
          out.push([perHour, `<li class="is-unlocked"><div class="sg-row sg-static"><span class="sg-pic">${emblemSVG(skill, 30)}</span><span class="sg-name"><b>${esc(n.name)}</b><small>Level ${n.combatLevel} · ${skill === 'hitpoints' ? Math.ceil(n.hitpoints * 1.4) : combatXp(n.hitpoints)} XP a kill · ~${num(round(perHour))} XP/hr</small><small>${esc(whereWords(world, st.pos, nearest({ mon: n.key })))}${nearest({ mon: n.key }).deep ? ' · Deepwild' : ''}</small></span><button type="button" class="sg-mapbtn" data-map='${esc(JSON.stringify([nearest({ mon: n.key }).x, nearest({ mon: n.key }).y, n.name]))}'>Map</button></div></li>`]);
        }
      } else out.push([0, `<li class="sg-note">${skill === 'ranged' ? 'Wield a bow with arrows or bolts to see what to hunt.' : skill === 'magic' ? 'Wield a staff to see what to hunt.' : 'Put your bow or staff away to train this.'}</li>`]);
      if (skill === 'magic') for (const t of data.teleports.filter((x) => x.level <= lv).sort((a, b) => b.level - a.level).slice(0, 3)) out.push([(12 + t.level) * 60, line(sigil(t.name, 30), `${t.name} teleport`, `${12 + t.level} XP, once a minute · ~${num((12 + t.level) * 60)} XP/hr`, 'Ready', 'is-unlocked')]);
    }
    if (['cooking', 'firemaking', 'smithing', 'fletching', 'crafting', 'magic', 'draughtcraft'].includes(skill)) {
      const known = GD.recipes.filter((r) => r.skill === skill && r.level <= lv);
      const ready = known.filter((r) => r.inputs.every((i) => advisor.carried(st, i.item) >= i.qty) && (!r.tool || advisor.toolInUse(st, r.tool)));
      const others = known.filter((r) => !ready.includes(r)).sort((a, b) => b.xp - a.xp).slice(0, 12);
      for (const [r, isReady] of [...ready.map((r) => [r, true]), ...others.map((r) => [r, false])])
        out.push([(isReady ? 1e9 : 1e6) + r.xp, line(img(r.output?.item ?? r.inputs[0].item), makeTitle(r), `${r.xp} XP · ${r.inputs.map((i) => `${i.qty} × ${data.low(i.item)}`).join(', ')}`, isReady ? 'Ready' : 'Need materials', 'is-unlocked')]);
    }
    return out.sort((a, b) => b[0] - a[0]).map((x) => x[1]).join('') || '<li class="sg-note">Nothing to train on yet.</li>';
  }

  return {
    open,
    /** Every XP gain the game hears of. */
    gain(k, amount) { session(); rate.gain(k, amount); tracker.paint(); if (dlg?.open && k === skill) paintStats(); },
    close() { dlg?.close(); },
    get isOpen() { return !!dlg?.open; },
    get advice() { return adviceNow; },
    tracker,
  };
}
