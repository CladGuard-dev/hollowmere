/* The living world on screen: wagons and ferries, the noticeboard, the dark and the weather, and what the
   guards say as you pass. The server decides all of it that matters; this only shows it. */
import { DEPART_MS, LIGHTS, untilDeparture } from '@hollowmere/world';
import { barkFor } from './barks.js';

const CSS = `
#exposure{position:absolute;left:50%;top:max(58px,env(safe-area-inset-top));transform:translateX(-50%);max-width:min(92%,420px);padding:5px 12px;border-radius:999px;background:rgba(10,12,18,.78);border:1px solid #4a4032;color:#d8cfbd;font:600 12px Manrope,sans-serif;text-align:center;pointer-events:none;z-index:4;display:none}
#exposure.on{display:block}#exposure.bad{border-color:#8a3a2a;color:#f0c0a8}
#dim{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 1.2s;z-index:1}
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

export function makeLiving({ THREE, scene, view, camera, ground, std, addM, Bx, Cy, glow, dialog, closeDlg, msg, esc, send, names, now = () => Date.now() }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const chip = document.createElement('div'); chip.id = 'exposure'; chip.setAttribute('role', 'status');
  const dim = document.createElement('div'); dim.id = 'dim';
  view.append(dim, chip);
  let exposure = null, shielded = false, booked = null;

  function exposed(p) {
    exposure = p.kind; shielded = p.shielded;
    const bad = !!exposure && !shielded;
    dim.className = bad ? exposure : '';
    chip.className = exposure ? (bad ? 'on bad' : 'on') : '';
    chip.textContent = exposure ? WORDS[exposure][shielded ? 1 : 0] : '';
  }
  /** How much of the usual sight is left: less than all of it only in the dark without a light. */
  const sight = () => (exposure === 'dark' && !shielded ? 0.5 : 1);

  /* ----- wagons and ferries ----- */
  const wood = std(0x5a4026, 0.9), dark = std(0x2e2016, 0.95), canvas = std(0x8a7a60, 1), sail = std(0xa89878, 1),
    iron = std(0x2c2e33, 0.6), hide = std(0x6e665c, 0.9), red = std(0x4a1612, 0.95), lamp = glow(0xffa850, 2.2);
  // an open-ended canvas tilt over the bed, seen from both sides
  const tilt = canvas.clone(); tilt.side = THREE.DoubleSide;
  function wagon(body) {
    const add = (geo, mat, x, y, z) => addM(body, geo, mat, x, y, z);
    add(Bx(1.0, 0.12, 1.7), wood, 0, 0.66, -0.25);
    for (const x of [-0.52, 0.52]) { add(Bx(0.07, 0.34, 1.7), wood, x, 0.88, -0.25); add(Bx(0.09, 0.06, 1.74), dark, x, 1.07, -0.25); }
    add(Bx(1.0, 0.34, 0.07), wood, 0, 0.88, -1.07);
    // spoked wheels, the hind pair the larger
    for (const x of [-0.62, 0.62]) for (const [z, r] of [[-0.8, 0.46], [0.4, 0.36]]) {
      add(new THREE.TorusGeometry(r, 0.05, 5, 16), dark, x, r + 0.04, z).rotation.y = Math.PI / 2;
      for (let k = 0; k < 4; k++) add(Bx(0.04, r * 2, 0.045), wood, x, r + 0.04, z).rotation.x = k * Math.PI / 4;
      add(Cy(0.08, 0.08, 0.14, 8), iron, x, r + 0.04, z).rotation.z = Math.PI / 2;
    }
    // the tilt covers the back of the bed, leaving the load and the driver's board to be seen
    add(new THREE.CylinderGeometry(0.54, 0.54, 1.05, 12, 1, true, Math.PI / 2, Math.PI), tilt, 0, 1.08, -0.55).rotation.x = Math.PI / 2;
    for (const z of [-1.07, -0.55, -0.03]) add(new THREE.TorusGeometry(0.55, 0.028, 4, 14, Math.PI), dark, 0, 1.08, z);
    add(Bx(0.34, 0.3, 0.34), dark, -0.2, 0.87, 0.12); add(Cy(0.17, 0.17, 0.36, 8), wood, 0.24, 0.9, 0.14);
    add(Bx(0.95, 0.07, 0.24), dark, 0, 1.02, 0.46);
    for (const x of [-0.24, 0.24]) add(Bx(0.05, 0.05, 1.2), dark, x, 0.72, 1.15);
    // the horse between the shafts
    add(Bx(0.42, 0.48, 0.95), hide, 0, 0.92, 1.6);
    for (const x of [-0.15, 0.15]) for (const z of [1.22, 1.98]) { add(Bx(0.11, 0.7, 0.12), hide, x, 0.36, z); add(Bx(0.12, 0.1, 0.15), dark, x, 0.05, z); }
    add(Bx(0.22, 0.65, 0.28), hide, 0, 1.38, 2.08).rotation.x = 0.55;
    add(Bx(0.23, 0.24, 0.5), hide, 0, 1.66, 2.36).rotation.x = 0.25;
    for (const x of [-0.07, 0.07]) add(Bx(0.05, 0.14, 0.05), hide, x, 1.86, 2.22);
    add(Bx(0.07, 0.5, 0.34), dark, 0, 1.46, 1.96).rotation.x = 0.55;
    add(Bx(0.1, 0.55, 0.1), dark, 0, 0.82, 1.08).rotation.x = -0.25;
    add(Bx(0.46, 0.09, 0.34), red, 0, 1.19, 1.55);
    add(Bx(0.12, 0.16, 0.12), lamp, 0.56, 1.34, 0.45);
  }
  function ship(body) {
    const add = (geo, mat, x, y, z) => addM(body, geo, mat, x, y, z);
    // broadside to the jetty, a deck length out
    add(Bx(3, 0.5, 1.1), wood, 0, 0.15, 0.55);
    add(Bx(2.6, 0.2, 0.8), dark, 0, -0.1, 0.55);
    for (const s of [-1, 1]) { add(Cy(0.02, 0.55, 0.9, 4), wood, s * 1.85, 0.2, 0.55).rotation.z = -s * Math.PI / 2; add(Bx(0.5, 0.35, 1), dark, s * 1.25, 0.55, 0.55); }
    for (const z of [0.02, 1.08]) add(Bx(2.6, 0.07, 0.07), dark, 0, 0.55, z);
    add(Cy(0.06, 0.08, 2.7, 8), dark, 0, 1.6, 0.55);
    add(Bx(1.7, 0.06, 0.06), dark, 0, 2.75, 0.55);
    add(Bx(1.55, 1.35, 0.04), sail, 0, 2.02, 0.62);
    add(Bx(0.5, 0.22, 0.03), red, 0.3, 3.05, 0.55);
    add(Bx(0.12, 0.16, 0.12), lamp, -1.3, 0.85, 0.55);
  }
  /** The model for a stop: `body` is what leaves; the post, bench and lamp stay. */
  function stop(o, g, u) {
    const body = new THREE.Group(), rest = new THREE.Group();
    const add = (geo, mat, x, y, z) => addM(rest, geo, mat, x, y, z);
    g.rotation.y = o.face || 0;
    if (o.k === 'ferry') {
      ship(body);
      // the landing: a lamp post and waiting crates at the end of the boards
      add(Cy(0.05, 0.06, 1.7, 6), dark, -0.4, 0.95, -0.75); add(Bx(0.16, 0.2, 0.16), lamp, -0.4, 1.9, -0.75);
      add(Bx(0.34, 0.3, 0.34), wood, 0.35, 0.4, -1.4);
    } else {
      wagon(body);
      add(Cy(0.05, 0.06, 1.8, 6), dark, -0.85, 0.9, 0.3); add(Bx(0.6, 0.28, 0.05), wood, -0.85, 1.65, 0.3);
      add(Bx(0.16, 0.2, 0.16), lamp, -0.85, 1.98, 0.3);
      add(Bx(0.9, 0.08, 0.28), wood, -1.1, 0.34, -0.55);
      for (const x of [-1.45, -0.75]) add(Bx(0.08, 0.34, 0.24), dark, x, 0.17, -0.55);
    }
    g.add(body, rest);
    u.ride = { body, kind: o.k };
    u.anim = true;
  }
  /** Every departure the wagon or ship pulls away, is gone a moment, and the next one draws in. */
  function animate(u, t) {
    const { body, kind } = u.ride, since = DEPART_MS - untilDeparture(kind, now());
    const away = since < 5000 ? (since / 5000) ** 2 : since < 9000 ? 1 : since < 13000 ? (1 - (since - 9000) / 4000) ** 2 : 0;
    body.visible = since < 4600 || since > 9300;
    if (kind === 'ferry') { body.position.x = away * 9; body.position.y = Math.sin(t / 900) * 0.035; body.rotation.z = Math.sin(t / 1300) * 0.012; }
    else body.position.z = away * 7;
  }

  function openStop(p) {
    const what = p.kind === 'ferry' ? 'Ferry' : 'Wagon';
    const rows = p.dests.map((d) => `<div class="ride"><span>${esc(d.to)}<small>${d.why ? esc(d.why) : `${d.fare} coins, paid as you leave`}</small></span><button data-to="${esc(d.to)}" ${d.why ? 'disabled' : ''}>${p.booked === d.to ? 'Booked' : 'Take a seat'}</button></div>`).join('');
    const left = () => Math.ceil(untilDeparture(p.kind, now()) / 1000);
    dialog(`<h3>${what} stop, ${esc(p.home)}</h3><p class="muted">${esc(p.line)}. Leaves every minute: next in <b id="ridein">${left()}</b> seconds. Stay by the stop until it goes.</p>${rows}${p.booked ? '<button data-off>Give up my seat</button>' : ''}`, (box) => {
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
    const towns = p.towns.map((t) => `<p><b>${esc(t.name)}</b>: ${[t.rush ? `${esc(t.rush)} (${mins(t.rushMs)} left): traders sell a tenth cheaper` : '', t.alertMs ? `Ward alert (${mins(t.alertMs)} left): contracts pay a quarter more marks` : ''].filter(Boolean).join('. ')}</p>`).join('');
    const o = p.order;
    const order = o ? `<h4>Wanted here</h4><p>${o.qty} ${esc(names(o.item))} for ${o.coins.toLocaleString('en-GB')} coins. ${o.done ? 'You have filled it.' : `You carry ${o.have}.`}</p><button data-give ${o.done || o.have < o.qty ? 'disabled' : ''}>Deliver</button>` : '';
    dialog(`<h3>Notices${p.here ? `, ${esc(p.here)}` : ''}</h3>${towns || '<p>The towns are quiet. Much gathering brings a rush somewhere, and much killing puts a watch on alert.</p>'}${order}`, (box) => {
      const give = box.querySelector('[data-give]'); if (give) give.onclick = () => send('deliver');
    });
  }

  /* ----- guard remarks ----- */
  const bubble = document.createElement('div'); bubble.className = 'bark'; bubble.hidden = true; view.appendChild(bubble);
  const at = new THREE.Vector3();
  let speaking = null, quietUntil = 0, told = new Map();
  /** `guards` are those within a few paces: {key, x, y}. `facts` is what there is to remark on. */
  function barks(guards, facts, t) {
    if (speaking && t > speaking.until) { speaking = null; bubble.hidden = true; }
    if (speaking) {
      at.set(speaking.x + 0.5, ground(speaking.x, speaking.y) + 2.3, speaking.y + 0.5).project(camera);
      bubble.hidden = at.z > 1;
      bubble.style.left = `${((at.x + 1) / 2) * view.clientWidth}px`;
      bubble.style.top = `${((1 - at.y) / 2) * view.clientHeight}px`;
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

  return { exposed, sight, stop, animate, openStop, rode, openNotices, barks, booked: () => booked, lights: LIGHTS };
}
