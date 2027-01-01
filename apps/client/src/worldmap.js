// The World map tab: the painted map (built with the world) with names and markers drawn over it at
// screen size, so they stay readable at any zoom. Drag to pan, pinch or wheel to zoom.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const MAX_ZOOM = 7;

export function makeWorldMap({ url, world, where, target, hidden = () => false }) {
  const img = new Image();
  let canvas = null, g = null, cw = 1, ch = 1;
  let pin = null; // somewhere the skill guide asked to be shown
  let zoom = 1, cx = world.W / 2, cy = world.H / 2; // zoom 1 fits the whole map; cx, cy in tiles
  img.onload = () => draw();

  const fit = () => Math.min(cw / world.W, ch / world.H);
  const scale = () => fit() * zoom;
  const toScreen = (x, y) => [(x - cx) * scale() + cw / 2, (y - cy) * scale() + ch / 2];
  function hold() {
    const s = scale(), hw = cw / 2 / s, hh = ch / 2 / s;
    cx = hw * 2 >= world.W ? world.W / 2 : clamp(cx, hw, world.W - hw);
    cy = hh * 2 >= world.H ? world.H / 2 : clamp(cy, hh, world.H - hh);
  }
  function zoomBy(f, sx = cw / 2, sy = ch / 2) {
    const s = scale(), wx = cx + (sx - cw / 2) / s, wy = cy + (sy - ch / 2) / s;
    zoom = clamp(zoom * f, 1, MAX_ZOOM);
    const t = scale();
    cx = wx - (sx - cw / 2) / t;
    cy = wy - (sy - ch / 2) / t;
    draw();
  }
  function centre() {
    const [x, y] = where();
    zoom = Math.max(zoom, 2.6);
    cx = x;
    cy = y;
    draw();
  }

  /* a name is skipped when it would sit on one already written: bigger places are written first */
  let taken = [];
  // where each minigame is joined
  const minigames = [['cael', 'Ashen Crucible'], ['sexton', 'The Long Night'], ['vey', 'Drowned Vault'], ['crane', 'Gallows Run'], ['hesk', 'Black Convoy'], ['ulla', 'The Forge War'], ['brannoc', 'The Bastion'], ['bones', 'Liar’s Bones']].map(([k, name]) => [world.obj.findIndex((o) => (o?.t === 'npc' && o.k === k) || o?.t === k), name]).filter(([at]) => at >= 0);
  function label(text, x, y, { size, colour, italic = false, spacing = 0, weight = 700, force = false }) {
    g.font = `${italic ? 'italic ' : ''}${weight} ${size}px Cinzel, Georgia, serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
    const w = g.measureText(text).width + 4, h = size + 2;
    x = clamp(x, w / 2 + 2, cw - w / 2 - 2);
    const box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    if (box[3] < 0 || box[1] > ch) return false;
    if (!force && taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return false;
    taken.push(box);
    g.lineJoin = 'round';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(12,8,4,.85)';
    g.strokeText(text, x, y);
    g.fillStyle = colour;
    g.fillText(text, x, y);
    return true;
  }

  function draw() {
    if (!canvas || !canvas.isConnected) return;
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    if (hidden()) {
      // a streamer in the Deepwild must not show where they stand
      const c = canvas.getContext('2d');
      c.fillStyle = '#14100e';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = '#c8b890';
      c.font = `700 ${Math.max(12, canvas.width / 24)}px Manrope, system-ui, sans-serif`;
      c.textAlign = 'center';
      c.fillText('Map hidden while streaming', canvas.width / 2, canvas.height / 2);
      return;
    }
    if (!img.src) img.src = url; // a big picture, so only fetched once someone opens the map
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = r.width;
    ch = r.height;
    if (canvas.width !== Math.round(cw * dpr)) canvas.width = Math.round(cw * dpr);
    if (canvas.height !== Math.round(ch * dpr)) canvas.height = Math.round(ch * dpr);
    hold();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#100b07';
    g.fillRect(0, 0, cw, ch);
    const s = scale(), [ox, oy] = toScreen(0, 0);
    g.imageSmoothingEnabled = true;
    if (img.complete && img.naturalWidth) g.drawImage(img, ox, oy, world.W * s, world.H * s);
    taken = [];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const small = cw < 340 ? 0.9 : 1;

    const line = toScreen(0, world.deepwildY)[1];
    label('THE DEEPWILD', cw / 2, Math.min(line - 14, toScreen(0, world.deepwildY * 0.55)[1]), { size: 15 * small, colour: '#e0705c', spacing: 3, force: true });

    const rank = { city: 0, town: 1, village: 2 };
    const places = [...world.settlements].sort((a, b) => rank[a.type] - rank[b.type]);
    for (const p of places) {
      const [x, y] = toScreen(p.x, p.y);
      const rad = p.type === 'city' ? 4.5 : p.type === 'town' ? 3.5 : 2.5;
      g.beginPath();
      g.arc(x, y, rad, 0, 7);
      g.fillStyle = p.type === 'village' ? '#d8c8a0' : '#e8b04a';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#1a1008';
      g.stroke();
      taken.push([x - rad, y - rad, x + rad, y + rad]);
    }
    for (const p of places) {
      if (pin && pin[2] === p.name) continue; // the pin carries the name already
      const [x, y] = toScreen(p.x, p.y);
      const size = (p.type === 'city' ? 12.5 : p.type === 'town' ? 11 : 10) * small;
      const colour = p.type === 'city' ? '#ffe3a0' : p.type === 'town' ? '#f2dcae' : '#ded0b0';
      if (!label(p.name, x, y - 11, { size, colour })) label(p.name, x, y + 12, { size, colour });
    }
    if (world.warden) {
      const [x, y] = toScreen(world.warden[0], world.warden[1]);
      g.fillStyle = '#ff8a3a';
      g.beginPath();
      g.moveTo(x, y - 7);
      g.quadraticCurveTo(x + 6, y, x, y + 4);
      g.quadraticCurveTo(x - 6, y, x, y - 7);
      g.fill();
      label("Warden's Hollow", x, y + 13, { size: 9.5 * small, colour: '#ffb27a' });
    }
    for (const [at, name] of minigames) {
      const [x, y] = toScreen(at % world.W, Math.floor(at / world.W));
      g.beginPath();
      g.moveTo(x, y - 7);
      g.lineTo(x + 6, y);
      g.lineTo(x, y + 7);
      g.lineTo(x - 6, y);
      g.closePath();
      g.fillStyle = '#ff6a3a';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#1a1008';
      g.stroke();
      label(name, x, y - 23, { size: 10 * small, colour: '#ffb27a', force: true });
      label('Minigame', x, y - 12, { size: 8.5 * small, colour: '#e8d8b8', force: true });
    }
    for (const p of world.regions) {
      const [x, y] = toScreen(p.x, p.y);
      label(p.name, x, y, { size: 10 * small, colour: p.y < world.deepwildY ? '#d8a294' : '#c4c6a0', italic: true, weight: 600, spacing: 1 });
    }

    if (pin) {
      const [x, y] = toScreen(pin[0], pin[1]);
      g.fillStyle = '#ffd24a';
      g.strokeStyle = '#2a1a08';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y - 13, 7, Math.PI * 0.8, Math.PI * 2.2);
      g.closePath();
      g.fill();
      g.stroke();
      label(pin[2], x, y - 29, { size: 11 * small, colour: '#ffe08a', force: true });
    }
    const t = target();
    if (t) {
      const [x, y] = toScreen(t[0], t[1]);
      g.strokeStyle = '#ffd24a';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(x, y, 7, 0, 7);
      g.stroke();
    }
    const [px, py] = where(), [x, y] = toScreen(px, py);
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.beginPath();
    g.arc(x, y, 9, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.strokeStyle = '#141018';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, 4.5, 0, 7);
    g.fill();
    g.stroke();
  }

  /** Zooms in until the map fills the canvas, round the pin or else round you; returns how to undo it. */
  function fill() {
    const was = [zoom, cx, cy];
    const cover = Math.max(cw / world.W, ch / world.H) / fit();
    zoom = clamp(Math.max(zoom, cover), 1, MAX_ZOOM);
    [cx, cy] = pin ?? where();
    draw();
    return () => { [zoom, cx, cy] = was; };
  }

  /** Takes over a fresh canvas and its three buttons; the view stays where it was left. */
  function mount(el, buttons) {
    canvas = el;
    g = el.getContext('2d');
    const ptrs = new Map();
    let gap = 0;
    el.style.touchAction = 'none';
    el.onpointerdown = (e) => {
      try { el.setPointerCapture(e.pointerId); } catch {}
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      gap = 0;
    };
    el.onpointermove = (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      p[0] = e.clientX;
      p[1] = e.clientY;
      if (ptrs.size === 1) {
        cx -= dx / scale();
        cy -= dy / scale();
        draw();
      } else {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const r = el.getBoundingClientRect();
        if (gap) zoomBy(d / gap, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
        gap = d;
      }
    };
    el.onpointerup = el.onpointercancel = (e) => {
      ptrs.delete(e.pointerId);
      gap = 0;
    };
    el.onwheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    buttons.in.onclick = () => zoomBy(1.6);
    buttons.out.onclick = () => zoomBy(1 / 1.6);
    buttons.me.onclick = centre;
    draw();
  }

  /** Marks a spot and brings it to the middle. */
  function show(x, y, name) {
    pin = [x + 0.5, y + 0.5, name];
    zoom = Math.max(zoom, 3.5);
    cx = pin[0];
    cy = pin[1];
    draw();
  }

  /** Moves the pin without moving the view. */
  function mark(x, y, name) {
    pin = [x + 0.5, y + 0.5, name];
    draw();
  }
  function clear() {
    pin = null;
    draw();
  }

  return { mount, draw, fill, centre, zoomBy, show, mark, clear };
}
