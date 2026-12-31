/** Everything the controller draws: prompts, the hold ring, wheels, the satchel, the target's plate and ring. It decides nothing. */
import './pad.css';

const ICON = {
  VIEW: '<svg viewBox="0 0 24 24"><path d="M4 4h10v9H4zM10 13v7h10v-9h-6"/></svg>', MENU: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  DPAD: '<svg viewBox="0 0 24 24"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>',
};
const WIDE = new Set(['LB', 'RB', 'LT', 'RT', 'LS', 'RS']);
export const glyph = (b) => `<i class="pg ${WIDE.has(b) ? 'wide' : b.toLowerCase()}" style="font-style:normal" aria-label="${b}">${ICON[b] ?? b}</i>`;

/** Line drawings for wheel slices that are not a thing in the pack. */
export const DRAW = {
  reply: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H11l-5 4v-4H4zM8 10h8"/></svg>',
  neck: '<svg viewBox="0 0 24 24"><path d="M4 4c0 7 4 11 8 11s8-4 8-11M12 15l-3 3 3 4 3-4z"/></svg>',
  ring: '<svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="6.5"/><path d="M9 8 7 4l5-2 5 2-2 4"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M8 3h8l3 18-7-3-7 3zM8 3l4 4 4-4"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M15 9 5 19M4 17l3 3M13 4c4-3 9 2 6 6s-6 3-8 1-1-4 2-7z"/></svg>',
  drink: '<svg viewBox="0 0 24 24"><path d="M10 3h4v6l5 9c1 2 0 3-2 3H7c-2 0-3-1-2-3l5-9zM8 14h8"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="4.5"/><path d="m11 11 9 9M16 16l3-3M19 19l2-2"/></svg>',
  wick: '<svg viewBox="0 0 24 24"><path d="M8 21h8V12H8zM12 12V9M12 9c-3-2 0-4 0-7 3 3 3 5 0 7z"/></svg>',
  mount: '<svg viewBox="0 0 24 24"><path d="M5 21c0-7 2-10 5-12L9 4l4 3c5 1 7 5 8 8l-3 3-4-2c0 3-1 4-1 5M14 11h.1"/></svg>',
  companion: '<svg viewBox="0 0 24 24"><path d="M4 4l4 3h8l4-3v9l-8 8-8-8zM9 12h.1M15 12h.1M12 16v1"/></svg>',
  tether: '<svg viewBox="0 0 24 24"><path d="M3 21c3-6 6 0 9-6s-3-8 1-11 9 2 6 6-7 1-5-2"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 12 12 4l9 8M6 10v10h12V10M12 20c-3-2 0-3 0-6 3 3 3 4 0 6z"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/></svg>',
  beacon: '<svg viewBox="0 0 24 24"><path d="M12 21V10M8 21h8M12 10 7 5l5-3 5 3zM3 9h2M19 9h2"/></svg>',
  run: '<svg viewBox="0 0 24 24"><circle cx="15" cy="4" r="2"/><path d="m8 21 3-6-3-3 3-5 4 3h4M14 21l1-5-3-3M7 10l4-3"/></svg>',
  heavy: '<svg viewBox="0 0 24 24"><path d="m4 20 9-9M10 6l8 8 3-3-8-8zM3 18l3 3"/></svg>',
  break: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v6c0 5 3 7 7 9 4-2 7-4 7-9V6zM13 5l-3 6 4 2-3 6"/></svg>',
  special: '<svg viewBox="0 0 24 24"><path d="M13 2 5 14h6l-1 8 9-13h-6z"/></svg>',
};
const CAPS = '<i class="pad-cap"></i>'.repeat(4);
const el = (parent, id, cls = '', tag = 'div') => { const e = document.createElement(tag); e.id = id; e.className = cls; e.hidden = true; parent.append(e); return e; };
/** Writes HTML only when it differs, so that a frame with nothing new costs nothing. */
const set = (e, html) => { if (e.__h !== html) { e.__h = html; e.innerHTML = html; } };

export function makePadUI({ THREE, scene, view, esc, height }) {
  const root = el(view, 'pad'); root.hidden = false;
  const four = el(root, 'pad-four'), wheel = el(root, 'pad-wheel'), card = el(root, 'pad-card', 'pad-wood');
  const plate = el(root, 'pad-plate'), prompt = el(root, 'pad-prompt'), bar = el(root, 'pad-bar', 'pad-wood'), toast = el(root, 'pad-toast');
  const hold = el(document.body, 'pad-hold'), satchel = el(document.body, 'pad-satchel');
  toast.setAttribute('role', 'status');
  const place = (e, x, y, below) => { e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,${below ? '0' : '-100%'})`; };

  /* ----- the ring under the one you have locked ----- */
  const N = 72, BANDS = [[0.52, 0.545, 0.75], [0.6, 0.645, 1], [0.645, 0.86, 0.4]];
  const pts = [], tint = [], idx = [];
  for (const [r0, r1, a] of BANDS) for (let i = 0; i < N; i++) {
    const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2, k = pts.length;
    pts.push([Math.cos(t0) * r0, Math.sin(t0) * r0], [Math.cos(t0) * r1, Math.sin(t0) * r1], [Math.cos(t1) * r0, Math.sin(t1) * r0], [Math.cos(t1) * r1, Math.sin(t1) * r1]);
    const out = r1 > 0.9 ? 0 : a;
    tint.push(a, out, a, out);
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  for (let q = 0; q < 4; q++) { // four points facing in
    const t = q * Math.PI / 2 + Math.PI / 4, k = pts.length, at = (r, o) => [Math.cos(t + o) * r, Math.sin(t + o) * r];
    pts.push(at(0.46, 0), at(0.7, 0.1), at(0.7, -0.1));
    tint.push(1, 1, 1);
    idx.push(k, k + 2, k + 1);
  }
  const geo = new THREE.BufferGeometry(), xyz = new Float32Array(pts.length * 3), rgba = new Float32Array(pts.length * 4);
  const ember = new THREE.Color(0xe39b38).convertSRGBToLinear();
  tint.forEach((a, i) => rgba.set([ember.r * 1.2, ember.g * 1.2, ember.b * 1.2, a], i * 4));
  geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  geo.setIndex(idx);
  const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, fog: false }));
  ring.frustumCulled = false; ring.visible = false; ring.renderOrder = 3;
  scene.add(ring);

  let toastT = 0;
  return {
    root, satchelEl: satchel,
    small() { const s = root.clientWidth < 620; root.classList.toggle('small', s); return s; },
    /** At a world point, on ground that may slope; `size` is the creature's girth. */
    ring(at, size = 1, now = 0) {
      ring.visible = !!at;
      if (!at) return;
      const spin = now / 2600, c = Math.cos(spin), s = Math.sin(spin), k = size * (1 + Math.sin(now / 260) * 0.025);
      pts.forEach(([x, z], i) => {
        const wx = at.x + (x * c - z * s) * k, wz = at.z + (x * s + z * c) * k;
        xyz[i * 3] = wx; xyz[i * 3 + 1] = height(wx, wz) + 0.05; xyz[i * 3 + 2] = wz;
      });
      geo.attributes.position.needsUpdate = true;
    },
    plate(p, t) {
      plate.hidden = !p;
      if (!p) return;
      set(plate, `<small>${t.head}</small><b>${esc(t.name)}${t.level ? ` <em>level ${t.level}</em>` : ''}</b>${t.hp == null ? '' : `<div class="pad-meter"><i style="width:${Math.round(t.hp * 100)}%"></i></div>`}${t.stagger == null ? '' : `<span class="st-t">${t.broken ? 'STAGGERED' : `STAGGER ${Math.round(t.stagger * 100)}%`}</span><div class="pad-meter st"><i style="width:${Math.round(t.stagger * 100)}%"></i></div>`}`);
      plate.classList.toggle('broken', !!t.broken);
      // on a small screen the round buttons and the map take the right-hand corner
      const orbs = root.classList.contains('small') && document.getElementById('orbs'), o = orbs && orbs.offsetWidth ? orbs.getBoundingClientRect() : null, v = o && root.getBoundingClientRect();
      const y = Math.max(88, p[1]), right = o && y - plate.offsetHeight < o.bottom - v.top ? o.left - v.left : root.clientWidth, w = plate.offsetWidth / 2 + 4;
      place(plate, Math.max(w, Math.min(right - w, p[0])), y);
    },
    prompt(p, b, text) {
      prompt.hidden = !p;
      if (!p) return;
      set(prompt, `${glyph(b)}<span>${esc(text)}</span>`);
      place(prompt, Math.min(root.clientWidth - 80, Math.max(80, p[0])), Math.min(root.clientHeight - 60, Math.max(40, p[1])));
    },
    bar(list) {
      bar.hidden = !list;
      if (!list) return;
      set(bar, list.map(([b, t]) => `<span>${[].concat(b).map(glyph).join('')}${esc(t)}</span>`).join(''));
      document.body.style.setProperty('--padbar', `${bar.offsetHeight + 12}px`);
    },
    /** The brass ring that fills while a button is held. x, y are on the page. */
    hold(p, progress = 0, ms = 750, what = '') {
      hold.hidden = !p;
      if (!p) return;
      const T = 60, lit = Math.round(progress * T);
      let ticks = '';
      for (let i = 0; i < T; i++) { const a = (i / T) * Math.PI * 2; ticks += `<path d="M${(66 + Math.sin(a) * 50).toFixed(1)} ${(66 - Math.cos(a) * 50).toFixed(1)}L${(66 + Math.sin(a) * 60).toFixed(1)} ${(66 - Math.cos(a) * 60).toFixed(1)}" stroke="${i < lit ? '#ffb648' : '#4a3318'}" stroke-width="3.6"/>`; }
      set(hold, `<svg viewBox="0 0 132 132"><circle cx="66" cy="66" r="55" fill="none" stroke="#130b06" stroke-width="17"/><circle cx="66" cy="66" r="64" fill="none" stroke="#a87f3c" stroke-width="2"/>${ticks}</svg><div class="in">${glyph('A')}<b>HOLD</b><span class="pad-say">${esc(what)}</span></div>`);
      hold.style.left = `${Math.max(70, Math.min(innerWidth - 70, p[0]))}px`;
      hold.style.top = `${Math.max(70, Math.min(innerHeight - 70, p[1]))}px`;
    },
    /** slices: [{ head, name, img | draw, off }]; `on` is the one chosen, -1 for none. */
    wheel(w, on = -1) {
      wheel.hidden = !w;
      document.body.classList.toggle('pad-wheeling', !!w);
      if (!w) return;
      const n = w.slices.length, half = Math.PI / n, at = (r, a) => `${(200 + Math.sin(a) * r).toFixed(1)} ${(200 - Math.cos(a) * r).toFixed(1)}`;
      const order = w.slices.map((_, i) => i).sort((a, b) => (a === on) - (b === on)); // the lit one last, over its neighbours
      const shapes = order.map((i) => { const m = i * half * 2, a = m - half + 0.018, b = m + half - 0.018, big = half > Math.PI / 2 ? 1 : 0; return `<path class="sl${w.slices[i].off ? ' off' : ''}${i === on ? ' on' : ''}" d="M${at(98, a)}L${at(188, a)}A188 188 0 ${big} 1 ${at(188, b)}L${at(98, b)}A98 98 0 ${big} 0 ${at(98, a)}Z"/>`; }).join('');
      const pics = w.slices.map((s, i) => { const a = i * half * 2; return `<span class="ic${s.off ? ' off' : ''}" style="left:${50 + Math.sin(a) * 35.6}%;top:${50 - Math.cos(a) * 35.6}%">${s.img ? `<img src="${s.img}" alt="">` : DRAW[s.draw] ?? ''}</span>`; }).join('');
      const names = w.slices.map((s, i) => { const a = i * half * 2, x = Math.sin(a), y = -Math.cos(a), sx = Math.abs(x) < 0.2 ? '-50%' : x > 0 ? '0' : '-100%', sy = Math.abs(y) < 0.2 ? '-50%' : y > 0 ? '-20%' : '-80%'; return `<span class="lb${s.off ? ' off' : ''}" style="left:${50 + x * 51.5}%;top:${50 + y * 51.5}%;transform:translate(${sx},${sy});text-align:${sx === '0' ? 'left' : sx === '-50%' ? 'center' : 'right'}"><b>${esc(s.head)}</b>${esc(s.name ?? '')}</span>`; }).join('');
      const s = w.slices[on];
      set(wheel, `<svg viewBox="0 0 400 400">${shapes}<circle class="rim" cx="200" cy="200" r="196"/><circle class="hub" cx="200" cy="200" r="88"/>${w.slices.map((_, i) => { const a = (i * 2 + 1) * half; return `<circle class="stud" cx="${(200 + Math.sin(a) * 194).toFixed(1)}" cy="${(200 - Math.cos(a) * 194).toFixed(1)}" r="5.5"/>`; }).join('')}</svg>${pics}${names}<div class="hubt">${s ? `${esc(s.head)}<small>${esc(s.name ?? '')}</small>` : `${glyph(w.trigger)}(HOLD)<br>${esc(w.title)}`}</div>`);
    },
    /** The four things on A, B, X and Y while a trigger is held in a fight. */
    four(f) {
      four.hidden = !f;
      document.body.classList.toggle('pad-fours', !!f);
      if (!f) return;
      set(four, `<h4>${esc(f.title)}</h4>${['A', 'B', 'X', 'Y'].map((b) => { const s = f[b]; return s ? `<div class="${b.toLowerCase()}${s.off ? ' off' : ''}">${glyph(b)}${s.img ? `<img src="${s.img}" alt="">` : ''}${esc(s.name)}</div>` : ''; }).join('')}`);
    },
    toast(text) { toast.hidden = false; toast.style.opacity = 1; toast.textContent = text; clearTimeout(toastT); toastT = setTimeout(() => { toast.style.opacity = 0; }, 1700); },
    get cardOpen() { return !card.hidden; },
    card(html) { card.hidden = !html; if (html) set(card, CAPS + html); return card; },
    satchel(s) {
      satchel.hidden = !s;
      if (!s) return;
      set(satchel, `<div class="bx pad-wood" role="dialog" aria-label="Satchel">${CAPS}<h2>Satchel</h2><nav>${glyph('LB')}${s.tabs.map((t) => `<span class="${t === s.tab ? 'on' : ''}">${esc(t)}</span>`).join('')}${glyph('RB')}</nav>
        <div class="grid">${s.items.map((i, n) => `<button data-n="${n}" class="${i.none ? 'none' : ''}" aria-label="${esc(i.name)}">${i.img ? `<img src="${i.img}" alt="">` : DRAW[i.draw] ?? ''}${i.count ? `<b>${esc(i.count)}</b>` : ''}${i.mark ? `<u>${esc(i.mark)}</u>` : ''}${esc(i.label ?? i.name)}</button>`).join('') || `<p class="pad-say" style="grid-column:1/-1;text-align:center;margin-top:60px">${esc(s.empty)}</p>`}</div>
        <div class="say" role="status"></div><div class="keys">${s.keys.map(([b, t]) => `<span>${glyph(b)}${esc(t)}</span>`).join('')}</div></div>`);
      set(satchel.querySelector('.say'), s.say);
    },
  };
}
