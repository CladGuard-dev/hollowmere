/* The living world on screen: wagons and ferries, the noticeboard, the dark and the weather, and what the
   guards say as you pass. The server decides all of it that matters; this only shows it. */
import { DEPART_MS, LIGHTS, untilDeparture } from '@hollowmere/world';
import { barkFor } from './barks.js';
import { makeTransit } from './models/transit.js';

const CSS = `
#exposure{position:absolute;left:10px;bottom:120px;max-width:calc(100% - 20px);box-sizing:border-box;padding:5px 12px;border-radius:12px;background:rgba(10,12,18,.78);border:1px solid #4a4032;color:#d8cfbd;font:600 12px Manrope,sans-serif;text-align:center;pointer-events:none;z-index:4;display:none}
#exposure.on{display:block}#exposure.bad{border-color:#8a3a2a;color:#f0c0a8}
#dim{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 1.2s}
#dim.dark{opacity:1;background:radial-gradient(circle at 50% 52%,transparent 14%,rgba(2,3,8,.93) 62%)}
#dim.cold{opacity:1;background:radial-gradient(circle at 50% 52%,transparent 45%,rgba(150,185,215,.34) 100%)}
#dim.mire{opacity:1;background:radial-gradient(circle at 50% 52%,transparent 45%,rgba(60,80,40,.45) 100%)}
.bark{position:absolute;transform:translate(-50%,-100%);max-width:200px;padding:4px 9px;border-radius:8px;background:rgba(10,12,18,.8);color:#e8dcc0;font:600 12px Manrope,sans-serif;text-align:center;pointer-events:none;z-index:3}
.ride{display:flex;justify-content:space-between;gap:10px;align-items:center;margin:6px 0}.ride small{display:block;opacity:.7}
`;
const WORDS = {
  dark: ['Too dark to fight well: wear a lantern', 'Your lantern holds the dark off'],
  cold: ['The cold bites: a draught, a Leyline vial or a fire would help', 'Warm enough for the cold'],
  mire: ['The damp is in your bones: a draught, a Leyline vial or a fire would help', 'Proof against the damp'],
};
const mins = (ms) => `${Math.max(1, Math.ceil(ms / 60000))} min`;

export function makeLiving({ THREE, scene, view, camera, ground, std, glow, halo, beast, dialog, closeDlg, msg, esc, send, names, now = () => Date.now() }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const chip = document.createElement('div'); chip.id = 'exposure'; chip.setAttribute('role', 'status');
  const dim = document.createElement('div'); dim.id = 'dim';
  // the dark lies on the world only: over its canvas, under the names, the maps and every button
  view.insertBefore(dim, view.querySelector('#ov'));
  view.append(chip);
  /** A box on screen, measured from the corner of the view; nothing if it is not showing. */
  const boxOf = (sel) => {
    const el = view.querySelector(sel) ?? document.querySelector(sel);
    const r = el?.getBoundingClientRect(), v = view.getBoundingClientRect();
    return r && r.width && r.height ? { left: r.left - v.left, right: r.right - v.left, top: r.top - v.top, bottom: r.bottom - v.top } : null;
  };
  /** The warning sits just above the chat, and stops short of the quick buttons. */
  function placeChip() {
    if (!exposure) return;
    const chat = boxOf('#chat'), quick = boxOf('#quickbar'), bottom = chat ? view.clientHeight - chat.top + 6 : 10;
    chip.style.bottom = `${bottom}px`;
    const clash = quick && quick.bottom > view.clientHeight - bottom - chip.offsetHeight;
    chip.style.maxWidth = `${(clash ? quick.left - 8 : view.clientWidth - 10) - 10}px`;
  }
  let exposure = null, shielded = false, booked = null;

  function exposed(p) {
    exposure = p.kind; shielded = p.shielded;
    const bad = !!exposure && !shielded;
    dim.className = bad ? exposure : '';
    chip.className = exposure ? (bad ? 'on bad' : 'on') : '';
    chip.textContent = exposure ? WORDS[exposure][shielded ? 1 : 0] : '';
    placeChip();
  }
  /** How much of the usual sight is left: less than all of it only in the dark without a light. */
  const sight = () => (exposure === 'dark' && !shielded ? 0.5 : 1);

  /* ----- wagons and ferries ----- */
  const transit = makeTransit({ THREE, std, glow, halo, beast });
  /** The model for a stop: `body` is what leaves; the post, bench and lamp stay. */
  function stop(o, g, u) {
    const body = new THREE.Group(), rest = new THREE.Group(), ferry = o.k === 'ferry';
    g.rotation.y = o.face || 0;
    // the mule of a stop drawn again gives back what it held
    o.mule?.release?.();
    o.mule = ferry ? (transit.ship(body), null) : transit.wagon(body);
    transit.landing(rest, ferry);
    g.add(body, rest);
    u.ride = { body, kind: o.k, mule: o.mule, t: 0 };
    u.anim = true;
  }
  /** Every departure the wagon or ship pulls away, is gone a moment, and the next one draws in. */
  function animate(u, t) {
    const { body, kind, mule } = u.ride, since = DEPART_MS - untilDeparture(kind, now());
    const away = since < 5000 ? (since / 5000) ** 2 : since < 9000 ? 1 : since < 13000 ? (1 - (since - 9000) / 4000) ** 2 : 0;
    body.visible = since < 4600 || since > 9300;
    if (kind === 'ferry') { body.position.x = away * 9; body.position.y = Math.sin(t / 900) * 0.035; body.rotation.z = Math.sin(t / 1300) * 0.012; }
    else body.position.z = away * 7;
    // the mule shifts where it stands, and walks when the wagon moves
    mule?.rig?.update(Math.min(0.1, Math.max(0, (t - u.ride.t) / 1000)), { dead: false, moving: away > 0 && away < 1 });
    u.ride.t = t;
  }

  function openStop(p) {
    const what = p.kind === 'ferry' ? 'Ferry' : 'Wagon';
    const rows = p.dests.map((d) => `<div class="ride"><span>${esc(d.to)}<small>${d.why ? esc(d.why) : `${d.fare} coins, paid as you leave`}</small></span><button data-to="${esc(d.to)}" ${d.why ? 'disabled' : ''}>${p.booked === d.to ? 'Booked' : 'Take a seat'}</button></div>`).join('');
    const left = () => Math.ceil(untilDeparture(p.kind, now()) / 1000);
    dialog(`<h3>${what} stop, ${esc(p.home)}</h3><p class="muted">${esc(p.line)}. Departures every minute, the next in <b id="ridein">${left()}</b> seconds. Stay by the stop until it goes.</p>${rows}${p.booked ? '<button data-off>Give up my seat</button>' : ''}`, (box) => {
      box.querySelectorAll('[data-to]').forEach((b) => { b.onclick = () => { send('ride', b.dataset.to); closeDlg(); }; });
      const off = box.querySelector('[data-off]'); if (off) off.onclick = () => { send('ride'); closeDlg(); };
      const t = setInterval(() => { const at = box.querySelector('#ridein'); if (!at || !at.isConnected) return clearInterval(t); at.textContent = left(); }, 500);
    });
  }
  function rode(p) {
    booked = p.to ? { to: p.to, kind: p.kind, at: now() + p.leavesMs } : null;
    if (p.arrived) msg(`You arrive at ${p.arrived}.`, 'good');
  }

  /* ----- the noticeboard ----- */
  function openNotices(p) {
    const towns = p.towns.map((t) => `<p><b>${esc(t.name)}</b>: ${[t.rush ? `${esc(t.rush)} (${mins(t.rushMs)} left): traders sell a tenth cheaper` : '', t.alertMs ? `Ward alert (${mins(t.alertMs)} left): armoured raiders are loose and contracts pay a quarter more marks` : ''].filter(Boolean).join('. ')}</p>`).join('');
    const o = p.order;
    const order = o ? `<h4>Wanted here</h4><p>${o.qty} ${esc(names(o.item))} for ${o.coins.toLocaleString('en-GB')} coins. ${o.done ? 'You have filled it.' : `You carry ${o.have}.`}</p><button data-give ${o.done || o.have < o.qty ? 'disabled' : ''}>Deliver</button>` : '';
    dialog(`<h3>Notices${p.here ? `, ${esc(p.here)}` : ''}</h3>${towns || '<p>The towns are quiet. Much gathering brings a rush somewhere, and much killing puts a watch on alert.</p>'}${order}`, (box) => {
      const give = box.querySelector('[data-give]'); if (give) give.onclick = () => send('deliver');
    });
  }

  /* ----- guard remarks ----- */
  const bubble = document.createElement('div'); bubble.className = 'bark'; bubble.hidden = true; view.appendChild(bubble);
  const at = new THREE.Vector3();
  let speaking = null, quietUntil = 0, placed = 0, told = new Map();
  const IN_THE_WAY = ['#track', '#mini', '#compass', '#orbs', '#mko', '#quickbar', '#exposure', '#chat'];
  /** A remark hangs over its guard, moved aside so that it never lies on a button or a panel. */
  function hang(x, y, me) {
    const w = bubble.offsetWidth, h = bubble.offsetHeight, blocks = IN_THE_WAY.map(boxOf).filter(Boolean);
    // your own name and level are drawn over your head: they are not to be covered either
    if (me) {
      at.set(me.x + 0.5, ground(me.x, me.y) + 2.1, me.y + 0.5).project(camera);
      const mx = ((at.x + 1) / 2) * view.clientWidth, my = ((1 - at.y) / 2) * view.clientHeight;
      blocks.push({ left: mx - 50, right: mx + 50, top: my - 26, bottom: my + 14 });
    }
    const cx = Math.max(w / 2 + 6, Math.min(view.clientWidth - w / 2 - 6, x));
    const clear = (top) => !blocks.some((b) => cx + w / 2 > b.left && cx - w / 2 < b.right && top + h > b.top && top < b.bottom);
    // the nearest free height to where it wants to be
    let top = y - h;
    for (let d = 0; d < view.clientHeight; d += 8) {
      if (clear(y - h - d) && y - h - d >= 4) { top = y - h - d; break; }
      if (clear(y - h + d)) { top = y - h + d; break; }
    }
    bubble.style.left = `${cx}px`;
    bubble.style.top = `${top + h}px`;
  }
  /** `guards` are those within a few paces: {key, x, y}. `facts` is what there is to remark on. */
  function barks(guards, facts, t, me) {
    if (t > placed) { placed = t + 500; placeChip(); }
    if (speaking && t > speaking.until) { speaking = null; bubble.hidden = true; }
    if (speaking) {
      at.set(speaking.x + 0.5, ground(speaking.x, speaking.y) + 2.3, speaking.y + 0.5).project(camera);
      bubble.hidden = at.z > 1;
      hang(((at.x + 1) / 2) * view.clientWidth, ((1 - at.y) / 2) * view.clientHeight, me);
      return;
    }
    if (t < quietUntil) return;
    for (const g of guards()) {
      if ((told.get(g.key) ?? 0) > t) continue;
      const line = barkFor(facts(), Math.floor(t / 1000) + g.x);
      told.set(g.key, t + 120000);
      quietUntil = t + 15000;
      speaking = { x: g.x, y: g.y, until: t + 4500 };
      bubble.textContent = line;
      return;
    }
  }

  return { exposed, lit: () => exposure === 'dark' && shielded, sight, stop, animate, openStop, rode, openNotices, barks, booked: () => booked, lights: LIGHTS };
}
