// The weather the owner brings on, and the small marker that says double XP or drops is running.
// Rain and snow are a box of drops carried along with the camera; fog, storm and the blood moon are done
// with the sky's own colours. The server says what the weather is; this only draws it.

const BOX = 18, TALL = 11, DROPS = 1800, FLAKES = 1500;
// far: how much of the usual distance is seen; near: where the haze starts, from the camera's distance to you;
// dim: how much of the sun gets through.
const LOOK = {
  clear: { rain: 0, snow: 0, far: 1, near: 6, dim: 1, tint: null },
  rain: { rain: 1100, snow: 0, far: 0.62, near: -1, dim: 0.55, tint: [0x333e48, 0.65] },
  storm: { rain: DROPS, snow: 0, far: 0.46, near: -5, dim: 0.2, tint: [0x070a12, 0.85] },
  fog: { rain: 0, snow: 0, far: 0.3, near: -6, dim: 0.8, tint: [0x8a918d, 0.85] },
  snow: { rain: 0, snow: FLAKES, far: 0.5, near: -2, dim: 0.85, tint: [0x98a0a8, 0.6] },
  bloodmoon: { rain: 0, snow: 0, far: 0.8, near: 2, dim: 1, tint: [0x4a0704, 0.7] },
};

export function makeWeather(THREE, { view }) {
  const group = new THREE.Group();
  const seeds = Array.from({ length: DROPS }, () => [Math.random() * BOX - BOX / 2, Math.random() * TALL, Math.random() * BOX - BOX / 2, 0.8 + Math.random() * 0.4]);
  const rainGeo = new THREE.BufferGeometry(), snowGeo = new THREE.BufferGeometry();
  // a drop is a thin strip and not a line: a line is one pixel wide, which a phone all but loses
  rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 18), 3));
  snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLAKES * 3), 3));
  const rain = new THREE.Mesh(rainGeo, new THREE.MeshBasicMaterial({ color: 0xb4c6da, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  // round, soft-edged flakes rather than squares
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const ctx = dot.getContext('2d'), fade = ctx.createRadialGradient(16, 16, 9, 16, 16, 16);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xf4f7fc, size: 0.3, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false }));
  for (const m of [rain, snow]) { m.frustumCulled = false; m.visible = false; group.add(m); }

  let kind = 'clear', sky = 'auto', flashAt = 0, flashFrom = -1e9, boost = { xp: 0, drops: 0 }, shown = '';
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const tintColour = new THREE.Color();

  const chip = document.createElement('div');
  chip.id = 'boostchip';
  chip.setAttribute('role', 'status');
  chip.style.cssText = 'position:absolute;left:50%;top:6px;transform:translateX(-50%);z-index:4;pointer-events:none;font:700 12px Manrope,system-ui,sans-serif;color:#f3e8cc;background:rgba(58,42,16,.88);border:1px solid #d9a441;border-radius:9px;padding:3px 10px;white-space:nowrap';
  chip.hidden = true;
  view.appendChild(chip);
  function label() {
    const now = Date.now(), left = (t) => `${Math.ceil((t - now) / 60_000)}m`;
    const text = [boost.xp > now ? `Double XP ${left(boost.xp)}` : '', boost.drops > now ? `Double drops ${left(boost.drops)}` : ''].filter(Boolean).join(' · ');
    if (text === shown) return;
    shown = text;
    chip.textContent = text;
    chip.hidden = !text;
  }
  setInterval(label, 5000);

  return {
    group,
    packet(p) {
      kind = LOOK[p.weather] ? p.weather : 'clear';
      sky = p.sky;
      const now = Date.now();
      boost = { xp: p.xpMs ? now + p.xpMs : 0, drops: p.dropsMs ? now + p.dropsMs : 0 };
      label();
    },
    get kind() { return kind; },
    /** The hour the sky should show, given the hour it is. A blood moon brings the night with it. */
    hour: (h) => (sky === 'day' ? 12.5 : sky === 'night' || kind === 'bloodmoon' ? 0 : h),
    /** Colours a sky colour towards the weather's own. */
    tint(colour, k = 1) {
      const t = LOOK[kind].tint;
      if (t) colour.lerp(tintColour.setHex(t[0]).convertSRGBToLinear(), t[1] * k);
      return colour;
    },
    /** How much of the usual distance can be seen. */
    far: () => LOOK[kind].far,
    near: () => LOOK[kind].near,
    dim: () => LOOK[kind].dim,
    /** Called every frame. Returns how bright a flash of lightning is just now, 0 to 1. */
    update(at, py, now, indoors, low, camera) {
      const look = LOOK[kind], t = now / 1000;
      rain.visible = !indoors && look.rain > 0;
      snow.visible = !indoors && look.snow > 0;
      const wrap = (v) => ((v % TALL) + TALL) % TALL;
      if (rain.visible) {
        const n = low ? look.rain >> 2 : look.rain >> 1, a = rainGeo.attributes.position.array;
        // the strip's width lies across the screen whichever way the camera has turned
        const e = camera.matrixWorld.elements, half = low ? 0.016 : 0.009, wx = e[0] * half, wz = e[2] * half, lean = kind === 'storm' ? 0.35 : 0.08;
        for (let i = 0; i < n; i++) {
          const [x, y, z, s] = seeds[i], h = wrap(y - t * 17 * s), top = h + 0.95, tx = x + lean, o = i * 18;
          a.set([x - wx, h, z - wz, x + wx, h, z + wz, tx + wx, top, z + wz, x - wx, h, z - wz, tx + wx, top, z + wz, tx - wx, top, z - wz], o);
        }
        rainGeo.setDrawRange(0, n * 6);
        rain.material.opacity = low ? 0.5 : 0.28;
        rainGeo.attributes.position.needsUpdate = true;
      }
      if (snow.visible) {
        const n = look.snow >> 2, a = snowGeo.attributes.position.array;
        // a larger screen with glow on top: fewer, smaller and dimmer flakes, or the whole view goes white
        snow.material.size = low ? 0.3 : 0.13;
        snow.material.color.setHex(low ? 0xf4f7fc : 0x9aa2ae);
        for (let i = 0; i < n; i++) {
          const [x, y, z, s] = seeds[i], o = i * 3;
          // a lower, tighter box than the rain's: more of it on screen, and none right against the lens
          a[o] = x * 0.7 + Math.sin(t * s + i) * 0.5; a[o + 1] = (((y - t * 1.3 * s) % (low ? 7 : 4.5)) + (low ? 7 : 4.5)) % (low ? 7 : 4.5); a[o + 2] = z * 0.7 + Math.cos(t * 0.7 * s + i) * 0.5;
        }
        snowGeo.setDrawRange(0, n);
        snowGeo.attributes.position.needsUpdate = true;
      }
      group.position.set(at.x, py - 0.5, at.z);
      // soft and far apart, and none for anyone who has asked for less motion
      if (kind !== 'storm' || calm?.matches) return 0;
      if (now > flashAt) { if (flashAt) flashFrom = now; flashAt = now + 5000 + Math.random() * 7000; }
      // one stroke and a fainter second, then dark again
      const since = now - flashFrom;
      return indoors ? 0 : Math.max(0, 1 - since / 260, since > 300 ? 0.6 * (1 - (since - 300) / 400) : 0);
    },
  };
}
