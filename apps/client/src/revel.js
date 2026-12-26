// The Revel Hall as a player meets it: balloons and confetti, the countdown on the winch's board and on
// screen, the chest and lever screens, Barnaby's welcome, cracker pulls and the bards' tune. The server
// decides everything; this only shows what it says and asks for what the player taps.

const COLOURS = [0x96221c, 0x22467e, 0x24623a, 0x582668, 0xa85e14];
const PAPER = [0x9a2a22, 0x2a5a8a, 0x2e6e40, 0xc0902c, 0x6a3478, 0xa85422];
const FALL_MS = 3000, DROP_FROM = 4.2, FLOAT = 1.02;
const MAX_BALLOONS = 64, MAX_BITS = 420;

export function createRevel(env) {
  const { THREE, scene, camera, hall, net, sfx, dlg, box, dialog, closeDlg, msg, esc, icon, item, pack, me, floorY, proj, lowQuality, calm, stop, view, figureAt, walkTo, player, clock = () => performance.now() } = env;
  const lin = (h) => new THREE.Color(h).convertSRGBToLinear();
  const balloons = new Map();
  let state = { phase: 'idle', ms: 0, by: '', at: 0 };
  let chest = { items: [], value: 0, min: 1000 };
  let pick = null, leverGroup = null, pulledAt = -1e9, offering = null;

  /* ---------- balloons, instanced: two draw calls however many there are ---------- */
  function balloonGeo() {
    const pos = [], nor = [], col = [];
    const add = (g, shade, y = 0, sy = 1) => {
      const n = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g;
      n.scale(1, sy, 1); n.translate(0, y, 0); n.computeVertexNormals();
      const p = n.attributes.position, q = n.attributes.normal;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); col.push(shade, shade, shade); }
    };
    add(new THREE.SphereBufferGeometry(0.27, 11, 9), 1, 0, 1.18);
    add(new THREE.ConeBufferGeometry(0.06, 0.09, 6), 0.7, -0.35);
    add(new THREE.BoxBufferGeometry(0.012, 0.62, 0.012), 0.12, -0.7);
    /* a painted gleam */
    add(new THREE.SphereBufferGeometry(0.055, 5, 4).translate(-0.12, 0.12, 0.2), 2.4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  const geo = balloonGeo();
  const instanced = (g, m, n, tinted = false) => {
    const mesh = new THREE.InstancedMesh(g, m, n);
    /* made now, at full length: three would size it by the count at the first setColorAt */
    if (tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    mesh.count = 0; mesh.frustumCulled = false; mesh.visible = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  };
  const plain = instanced(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.05, emissive: lin(0x140c0a) }), MAX_BALLOONS, true);
  const gilt = instanced(geo.clone(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.7, color: lin(0xf0bc44), emissive: lin(0x5a3a08) }), MAX_BALLOONS);
  const sparkle = instanced(new THREE.OctahedronBufferGeometry(0.045), new THREE.MeshBasicMaterial({ color: lin(0xffe08a) }), MAX_BALLOONS * 3);

  /* ---------- confetti and sparks: one more draw call ---------- */
  const bitMesh = instanced(new THREE.PlaneBufferGeometry(0.11, 0.08), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), MAX_BITS, true);
  const bits = [];
  let nextBit = 0;
  function bit(x, y, z, vx, vy, vz, colour, life, floor) {
    const cap = lowQuality() ? 140 : MAX_BITS;
    const b = { x, y, z, vx, vy, vz, life, max: life, floor, spin: Math.random() * 6 };
    let i = bits.length;
    if (i >= cap) i = nextBit = (nextBit + 1) % cap;
    bits[i] = b;
    bitMesh.setColorAt(i, colour);
    bitMesh.instanceColor.needsUpdate = true;
  }
  function burstAt(x, y, z, floor, gold) {
    if (calm()) return;
    const n = lowQuality() ? 12 : 36;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, r = 0.4 + Math.random() * 1.5;
      bit(x, y, z, Math.cos(a) * r, 0.5 + Math.random() * 2.4, Math.sin(a) * r, lin(gold && i % 2 ? 0xe8b838 : PAPER[i % PAPER.length]), 2 + Math.random() * 1.6, floor);
    }
  }

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  const set = (mesh, i, x, y, z, rx, ry, rz, s = 1) => { _q.setFromEuler(_e.set(rx, ry, rz)); mesh.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q, _s.set(s, s, s))); };
  /** Where a balloon's body is now. */
  function bodyAt(b, now, out) {
    const k = Math.min(1, (now - b.born) / FALL_MS), still = calm(), t = now / 1000 + b.id;
    const drop = (still ? 1.2 : DROP_FROM) * (1 - k) * (1 - k);
    out.x = b.x + 0.5 + (still ? 0 : Math.sin(t * 1.1) * (0.05 + 0.2 * (1 - k)));
    out.z = b.y + 0.5 + (still ? 0 : Math.cos(t * 0.9) * 0.05);
    out.y = floorY(b.x, b.y) + 0.12 + FLOAT + drop + (still ? 0 : Math.sin(t * 1.7) * 0.07);
    out.sway = still ? 0 : Math.sin(t * 1.3) * 0.09;
    return out;
  }
  const at = { x: 0, y: 0, z: 0, sway: 0 };

  function frameBalloons(now, dt) {
    let p = 0, g = 0, s = 0;
    for (const b of balloons.values()) {
      bodyAt(b, now, at);
      if (b.gold) {
        set(gilt, g++, at.x, at.y, at.z, at.sway * 0.5, b.id, at.sway, 1.08);
        if (!lowQuality()) for (let k = 0; k < 3; k++) {
          const a = now / 700 + k * 2.1 + b.id, q = calm() ? 1 : Math.max(0, Math.sin(now / 260 + k * 2 + b.id));
          set(sparkle, s++, at.x + Math.cos(a) * 0.38, at.y + Math.sin(a * 1.7) * 0.28, at.z + Math.sin(a) * 0.38, 0, a, 0, q);
        }
      } else {
        plain.setColorAt(p, lin(COLOURS[b.colour % COLOURS.length]));
        set(plain, p++, at.x, at.y, at.z, at.sway * 0.5, 0.3, at.sway);
      }
    }
    for (const [mesh, n] of [[plain, p], [gilt, g], [sparkle, s]]) { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; }
    if (p) plain.instanceColor.needsUpdate = true;

    /* a slow fall of paper while the party lasts */
    if (state.phase === 'party' && !calm() && inside(me(), 6) && Math.random() < dt * (lowQuality() ? 5 : 16)) {
      const x = hall[0] + 1 + Math.random() * (hall[2] - hall[0] - 1), z = hall[1] + 1 + Math.random() * (hall[3] - hall[1] - 1);
      bit(x, 3.2, z, 0, -0.2, 0, lin(PAPER[(Math.random() * PAPER.length) | 0]), 6, floorY(x | 0, z | 0) + 0.15);
    }
    let live = 0;
    for (let i = 0; i < bits.length; i++) {
      const b = bits[i];
      b.life -= dt;
      if (b.life <= 0) { set(bitMesh, i, 0, -50, 0, 0, 0, 0, 0); continue; }
      live++;
      if (b.y > b.floor) {
        b.vy = Math.max(-0.7, b.vy - 4.5 * dt); b.vx *= 1 - 1.8 * dt; b.vz *= 1 - 1.8 * dt;
        b.x += b.vx * dt; b.y = Math.max(b.floor, b.y + b.vy * dt); b.z += b.vz * dt; b.spin += dt * 7;
        set(bitMesh, i, b.x, b.y, b.z, b.spin, b.spin * 0.6, 0, 1);
      } else set(bitMesh, i, b.x, b.y, b.z, -Math.PI / 2, 0, b.spin, Math.min(1, b.life));
    }
    if (!live) bits.length = 0;
    bitMesh.count = bits.length; bitMesh.visible = live > 0; bitMesh.instanceMatrix.needsUpdate = true;
  }

  function inside(p, margin = 0) {
    return p.x >= hall[0] - margin && p.x <= hall[2] + margin && p.y >= hall[1] - margin && p.y <= hall[3] + margin;
  }

  /* ---------- the board and the countdown ---------- */
  const board = document.createElement('canvas');
  board.width = 256; board.height = 120;
  const boardTex = new THREE.CanvasTexture(board);
  boardTex.encoding = THREE.sRGBEncoding;
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, color: lin(0xd8d0c0) });
  const hud = document.createElement('div');
  hud.id = 'revelhud';
  hud.setAttribute('role', 'status');
  hud.style.cssText = "position:absolute;left:50%;top:52px;transform:translateX(-50%);display:none;pointer-events:none;z-index:2;white-space:nowrap;text-align:center;font:700 14px Manrope,system-ui,sans-serif;color:#f4e6c4;background:#2a120cdd;border:2px solid #b88c34;border-radius:10px;padding:5px 14px;box-shadow:0 4px 14px #0009";
  view.appendChild(hud);
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const left = (now) => Math.max(0, state.ms - (now - state.at));
  let drawn = '', shownHud = '';
  function frameBoard(now) {
    const ms = left(now);
    const [head, big] = state.phase === 'countdown' ? ['TIME TO DROP', mmss(ms)] : state.phase === 'party' ? ['BALLOONS AWAY', 'REVEL!'] : ms > 0 ? ['WINDING THE WINCH', mmss(ms)] : ['PULL THE LEVER', 'READY'];
    if (head + big !== drawn) {
      drawn = head + big;
      const c = board.getContext('2d');
      c.fillStyle = '#20140c'; c.fillRect(0, 0, 256, 120);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#d8b466'; c.font = '700 25px Cinzel,Georgia,serif'; c.fillText(head, 128, 30, 240);
      c.fillStyle = state.phase === 'countdown' && ms <= 10_000 ? '#ff6a4a' : '#ffe2a0'; c.font = '700 60px Cinzel,Georgia,serif'; c.fillText(big, 128, 80, 240);
      boardTex.needsUpdate = true;
    }
    const near = inside(me(), 1);
    const text = !near ? '' : state.phase === 'countdown' ? `Balloons fall in ${mmss(ms)}` : state.phase === 'party' && balloons.size ? `Tap a balloon to burst it · ${balloons.size} up` : '';
    if (text !== shownHud) { shownHud = text; hud.textContent = text; hud.style.display = text ? 'block' : 'none'; }
    if (leverGroup) {
      const want = state.phase === 'idle' && now - pulledAt > 1500 ? -0.42 : 0.62;
      leverGroup.rotation.z += (want - leverGroup.rotation.z) * 0.18;
    }
  }

  /* ---------- the bards' tune: a jig in six, written for this hall ---------- */
  const TUNE = [
    [62, 0, 66, 69, 0, 66], [67, 0, 71, 69, 66, 62], [64, 0, 67, 71, 0, 67], [69, 67, 66, 64, 0, 0],
    [62, 0, 66, 69, 0, 74], [72, 0, 71, 69, 0, 67], [66, 69, 67, 64, 0, 61], [62, 0, 0, 57, 0, 0],
  ];
  const BASS = [50, 43, 52, 45, 50, 48, 45, 50], STEP = 0.19;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  let playAt = 0, step = 0, bus = null, out = null, noise = null;
  function note(ac, type, f, when, dur, v, cutoff) {
    const o = ac.createOscillator(), g = ac.createGain(), l = ac.createBiquadFilter();
    o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(v, when + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(l); l.connect(g); g.connect(out); o.start(when); o.stop(when + dur + 0.02);
  }
  function drum(ac, when, v, f) {
    if (!noise) {
      noise = ac.createBuffer(1, (ac.sampleRate * 0.12) | 0, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    }
    const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; l.type = 'lowpass'; l.frequency.value = f; g.gain.value = v;
    s.connect(l); l.connect(g); g.connect(out); s.start(when);
  }
  function music() {
    const p = me(), far = Math.hypot(p.x - (hall[0] + hall[2]) / 2, p.y - (hall[1] + hall[3]) / 2);
    const want = (state.phase !== 'idle' || balloons.size) && far < 26 && !sfx.muted && sfx.musicOn;
    bus = sfx.bus();
    if (!bus) return;
    const { ac } = bus;
    if (!want) { if (out) { out.gain.setTargetAtTime(0, ac.currentTime, 0.2); playAt = 0; } return; }
    if (!out) { out = ac.createGain(); out.gain.value = 0; out.connect(bus.out); }
    out.gain.setTargetAtTime(far < 12 ? 1 : Math.max(0, 1 - (far - 12) / 14), ac.currentTime, 0.3);
    if (playAt < ac.currentTime) { playAt = ac.currentTime + 0.05; step = 0; }
    while (playAt < ac.currentTime + 0.4) {
      const bar = Math.floor(step / 6) % TUNE.length, beat = step % 6, m = TUNE[bar][beat];
      if (m) note(ac, 'triangle', hz(m + 12), playAt, STEP * 1.8, 0.07, 2600); /* pipe */
      if (beat === 0 || beat === 3) { note(ac, 'sawtooth', hz(BASS[bar] + (beat ? 7 : 0)), playAt, STEP * 2.4, 0.045, 900); drum(ac, playAt, beat ? 0.16 : 0.28, beat ? 1100 : 320); } else drum(ac, playAt, 0.04, 3200);
      if (beat === 2 || beat === 5) for (const k of [12, 19]) note(ac, 'triangle', hz(BASS[bar] + k), playAt, STEP, 0.02, 1800); /* lute */
      playAt += STEP; step++;
    }
  }

  /* ---------- the screens ---------- */
  const head = (title) => `<h2 style="margin:0 0 4px">${title}</h2>`;
  const coins = (n) => n.toLocaleString('en-GB');
  const showing = (what) => dlg.classList.contains('open') && !!box.querySelector(`[data-revel="${what}"]`);
  const grid = (cells) => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:5px">${cells}</div>`;
  const cell = (k, n, attrs = '', dim = false) => `<button class="slot" ${attrs} aria-label="${esc(item(k).n)}, ${n}" style="${dim ? 'opacity:.35' : ''}"><img src="${icon(k)}" alt=""><b>${n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : n >= 1e4 ? `${Math.floor(n / 1e3)}K` : n}</b></button>`;
  const inChest = () => `<h3 class="admsec">In the chest · worth ${coins(chest.value)} coins</h3>${chest.items.length ? grid(chest.items.map(([k, n]) => cell(k, n, `data-see="${k}"`)).join('')) : '<p class="muted">Empty. Somebody has to start.</p>'}`;

  function mine() {
    const held = new Map();
    for (const s of pack()) if (s) held.set(s.id, (held.get(s.id) || 0) + s.n);
    return held;
  }
  function openChest() {
    const held = mine();
    if (pick && !held.has(pick.item)) pick = null;
    if (pick) pick.qty = Math.min(pick.qty, held.get(pick.item));
    const name = pick && item(pick.item).n;
    dialog(`<div data-revel="chest">${head('The Revel Chest')}
      <p style="background:#3a140eee;border:1px solid #a8462e;border-radius:8px;padding:7px 10px;color:#ffd8c4"><b>What goes in is given away.</b> It cannot be taken back: it falls to whoever bursts the balloons.</p>
      ${inChest()}
      <h3 class="admsec">Give from your pack</h3>
      ${held.size ? grid([...held].map(([k, n]) => cell(k, n, `data-pick="${k}" ${pick?.item === k ? 'aria-pressed="true"' : ''}`, item(k).gd?.tradeable === false)).join('')) : '<p class="muted">Your pack is empty.</p>'}
      ${pick ? `<div style="margin-top:8px;border-top:1px solid #7a5a24;padding-top:8px">
        <div class="row" style="flex-wrap:wrap;gap:6px"><b style="color:var(--ink2)">${esc(name)}</b>${[1, 10, 100].filter((q) => q < held.get(pick.item)).map((q) => `<button data-q="${q}" class="${pick.qty === q ? 'sel' : ''}" style="min-height:44px;min-width:48px">${q}</button>`).join('')}<button data-q="all" class="${pick.qty === held.get(pick.item) ? 'sel' : ''}" style="min-height:44px">All ${coins(held.get(pick.item))}</button>
        <input id="rv-qty" type="number" inputmode="numeric" min="1" max="${held.get(pick.item)}" value="${pick.qty}" aria-label="How many" style="width:110px;min-height:44px"></div>
        <div class="row" style="margin-top:8px"><button id="rv-give" style="min-height:48px;flex:1;background:linear-gradient(#7a2418,#56160e);border:1px solid #d0744a;color:#ffe8d8">${pick.sure ? 'Tap again to give it away for good' : `Give away ${coins(pick.qty)} × ${esc(name)}`}</button></div></div>` : '<p class="muted">Tap something in your pack to choose how much to give.</p>'}
    </div>`, () => {
      box.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => {
        const k = b.dataset.pick;
        if (item(k).gd?.tradeable === false) return msg(`The ${item(k).n.toLowerCase()} is yours alone.`, 'bad');
        pick = { item: k, qty: held.get(k) > 1 && item(k).st ? Math.min(10, held.get(k)) : 1, sure: false };
        openChest();
      }));
      box.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { pick.qty = b.dataset.q === 'all' ? held.get(pick.item) : +b.dataset.q; pick.sure = false; openChest(); }));
      box.querySelectorAll('[data-see]').forEach((b) => (b.onclick = () => msg(item(b.dataset.see).n)));
      const q = box.querySelector('#rv-qty'), go = box.querySelector('#rv-give');
      if (q) q.onchange = () => { pick.qty = Math.max(1, Math.min(held.get(pick.item), Math.floor(+q.value) || 1)); pick.sure = false; openChest(); };
      if (go) go.onclick = () => {
        if (!pick.sure) { pick.sure = true; openChest(); return; }
        net.revel('give', { item: pick.item, qty: pick.qty });
        sfx.coin();
        pick = null;
      };
    }, true);
  }

  function openLever() {
    const ms = left(clock()), short = chest.value < chest.min;
    const why = state.phase !== 'idle' ? 'A party is under way.' : short ? `The chest needs goods worth ${coins(chest.min)} coins before the winch will lift the balloons.` : ms > 0 ? `The winch is still being wound: ${mmss(ms)} to go.` : '';
    dialog(`<div data-revel="lever">${head('The Winch')}
      <p>Pull the lever and the whole hall is told. A minute later the chest goes up and comes down again, shared among balloons.</p>
      ${inChest()}
      ${why ? `<p class="muted">${why}</p>` : ''}
      <div class="row" style="margin-top:10px"><button id="rv-pull" class="sel" style="min-height:52px;flex:1" ${state.phase !== 'idle' || short ? 'disabled' : ''}>Pull the lever</button></div></div>`, () => {
      box.querySelector('#rv-pull').onclick = () => { net.revel('lever'); pulledAt = clock(); sfx.door(); closeDlg(); };
    });
  }

  function talk(o) {
    if (o.k === 'bard') return msg(`${o.name} ${state.phase === 'idle' && !balloons.size ? 'tunes up and waits for the lever' : 'does not dare miss a beat'}.`);
    dialog(`<div data-revel="host">${head('Master Barnaby')}
      <p>"Welcome, welcome to the Revel Hall! The rules fit on the back of a cracker."</p>
      <p>"<b>Give</b> to the chest on the floor by the stage. Coins, fish, a fine blade, what you please. Given is given."</p>
      <p>"<b>Pull</b> the lever when there is enough inside, and in a minute it all comes down in balloons. Golden ones hold the best. Some hold nothing but confetti, which is the best joke I know."</p>
      <p>"<b>Tap</b> a balloon to burst it. First hand there has it, and it drops at your feet."</p>
      <p>"And a <b>cracker</b> takes two. Stand beside a friend, offer the other end, and one of you wears a crown."</p>
      <div class="row" style="margin-top:10px"><button id="rv-gift" class="sel" style="min-height:48px;flex:1">Ask for your welcome crackers</button></div></div>`, () => {
      box.querySelector('#rv-gift').onclick = () => { net.revel('gift'); closeDlg(); };
    });
  }

  function cracker(p) {
    if (p.state === 'requested') {
      stop();
      dialog(`<div data-revel="ask">${head('A cracker')}<p><b>${badgeHTML(player(p.fromId)?.staff)}${esc(p.from)}</b> holds out the other end of a Revel Cracker.</p>
        <div class="row" style="margin-top:10px"><button id="rv-yes" class="sel" style="min-height:52px;flex:1">Pull!</button><button id="rv-no" style="min-height:52px">No thanks</button></div></div>`, () => {
        box.querySelector('#rv-yes').onclick = () => { net.cracker('accept', p.fromId); closeDlg(); };
        box.querySelector('#rv-no').onclick = () => { net.cracker('decline', p.fromId); closeDlg(); };
      });
    } else if (p.state === 'snap') {
      const a = figureAt(p.fromId), b = figureAt(p.toId);
      if (!a || !b) return;
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = Math.max(a.y, b.y) + 1.05;
      sfx.crack(0);
      sfx.coin();
      for (let i = 0; i < (lowQuality() ? 8 : 26); i++) {
        const r = Math.random() * 6.28, v = 0.6 + Math.random() * 1.6;
        bit(x, y, z, Math.cos(r) * v, Math.random() * 2, Math.sin(r) * v, lin(i % 3 ? 0xffd060 : 0xc83a20), 0.7 + Math.random(), a.y + 0.15);
      }
    }
  }

  const beside = (r) => Math.max(Math.abs(r.x - me().x), Math.abs(r.y - me().y)) <= 1;
  function tryOffer() {
    if (!offering) return;
    const r = player(offering.id);
    if (!r || clock() > offering.until) { offering = null; return; }
    if (!beside(r)) return;
    net.cracker('request', offering.id, offering.key);
    offering = null;
  }

  return {
    boardMat,
    /** A bard's arms: held ready, and moving in time while a party is on. */
    playing(f, kind, now, seed) {
      const on = (state.phase !== 'idle' || balloons.size) && !calm(), beat = on ? Math.sin(now / 95 + seed) : 0;
      const hold = kind === 'pipe' ? [-0.75, -1.75] : kind === 'drum' ? [-0.45, -0.95] : [-0.3, -1.25];
      f.arms.forEach((a, i) => {
        a.sh.rotation.x = hold[0] + (kind === 'drum' ? beat * (i ? -0.16 : 0.16) : 0);
        a.el.rotation.x = hold[1] + (kind === 'lute' && i ? beat * 0.14 : kind === 'pipe' ? beat * 0.03 : 0);
      });
      if (on) f.head.rotation.x = Math.sin(now / 285 + seed) * 0.09;
    },
    /** Offers the other end of a cracker: walks up to them first if need be. */
    offer(id, key) {
      const r = player(id);
      if (!r) return;
      offering = { id, key, until: clock() + 8000 };
      if (!beside(r)) walkTo(r.x, r.y);
      tryOffer();
    },
    tick: tryOffer,
    setLever(g) { leverGroup = g; },
    get state() { return state; },
    get count() { return balloons.size; },
    balloons,
    open: (what) => (what === 'lever' ? openLever() : openChest()),
    talk,
    /** Takes a server packet if it is one of the hall's. */
    packet(p) {
      if (p.t === 'revelChest') {
        chest = { items: p.items, value: p.value, min: p.min };
        p.items.forEach(([k]) => item(k));
        if (p.open) { stop(); this.open(p.open); } else if (showing('chest')) openChest(); else if (showing('lever')) openLever();
      } else if (p.t === 'revelState') {
        const was = state.phase;
        state = { phase: p.phase, ms: p.ms, by: p.by, at: clock() };
        if (was !== 'countdown' && p.phase === 'countdown') { sfx.quest(); pulledAt = clock(); }
      } else if (p.t === 'balloons') {
        const now = clock();
        if (p.reset) balloons.clear();
        for (const [id, x, y, gold, colour, age] of p.add) balloons.set(id, { id, x, y, gold, colour, born: now - age * 600 });
        for (const [id, by] of p.pop) {
          const b = balloons.get(id);
          if (!b) continue;
          bodyAt(b, now, at);
          burstAt(at.x, at.y, at.z, floorY(b.x, b.y) + 0.15, b.gold);
          balloons.delete(id);
          if (Math.hypot(b.x - me().x, b.y - me().y) < 9) { sfx.crack(0); if (b.gold && by) sfx.coin(); }
        }
      } else if (p.t === 'cracker') cracker(p);
      else return false;
      return true;
    },
    /** For the browser tests: what is up, and where each balloon is on screen. */
    debug() {
      const now = clock(), r = [];
      for (const b of balloons.values()) { bodyAt(b, now, at); r.push({ id: b.id, x: b.x, y: b.y, gold: b.gold, screen: proj(at.x, at.y, at.z) }); }
      return { phase: state.phase, chest: chest.items, balloons: r };
    },
    /** A tap near a balloon on screen bursts it: the area is thumb-sized whatever the zoom. */
    tap(lx, ly) {
      const now = clock();
      let best = null, bd = 1e9;
      for (const b of balloons.values()) {
        bodyAt(b, now, at);
        const c = proj(at.x, at.y, at.z);
        if (!c) continue;
        const top = proj(at.x, at.y + 0.36, at.z), r = Math.max(30, top ? Math.abs(top[1] - c[1]) * 1.3 : 0);
        const d = Math.hypot(c[0] - lx, c[1] - ly);
        /* of those under the thumb, the one nearest the eye */
        const score = d + camera.position.distanceTo(_v.set(at.x, at.y, at.z)) * 2;
        if (d <= r && score < bd) { bd = score; best = b; }
      }
      if (!best) return false;
      stop();
      net.revel('burst', { id: best.id });
      return true;
    },
    frame(now, dt) {
      frameBalloons(clock(), dt);
      frameBoard(clock());
      music();
    },
    refresh() { if (showing('chest')) openChest(); },
    reset() { offering = null; balloons.clear(); bits.length = 0; state = { phase: 'idle', ms: 0, by: '', at: clock() }; chest = { items: [], value: 0, min: chest.min }; },
  };
}
