// The small lights that go with an emote, and its sound. All made in code, like the rest of the game.
const hex = (h) => new THREE.Color(h).convertSRGBToLinear();

/** A handful of glowing motes, reused. */
export function makeMotes(scene, tex) {
  const pool = Array.from({ length: 72 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.visible = false; scene.add(s);
    return { s, age: 1, life: 1, v: [0, 0, 0], g: 0, size: 0.1 };
  });
  let next = 0, seen = 0;
  return {
    /** On the low setting: half as many motes, each larger so it still reads on a small screen. */
    lite: false,
    add(at, colour, { size = 0.1, life = 0.8, v = [0, 0, 0], spread = 0, g = 0, strength = 1, keep = false } = {}) {
      if (this.lite) { if (!keep && seen++ % 2) return; if (!keep) size *= 1.6; }
      const p = pool[next++ % pool.length], r = () => (Math.random() - 0.5) * 2;
      p.age = 0; p.life = life * (0.75 + Math.random() * 0.5); p.g = g; p.size = size; p.strength = strength;
      p.v = v.map((x) => x + r() * spread);
      p.s.position.copy(at); p.s.material.color.copy(hex(colour)).multiplyScalar(1.4); p.s.visible = true;
    },
    update(dt) {
      for (const p of pool) {
        if (!p.s.visible) continue;
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { p.s.visible = false; continue; }
        p.v[1] -= p.g * dt;
        p.s.position.x += p.v[0] * dt; p.s.position.y += p.v[1] * dt; p.s.position.z += p.v[2] * dt;
        p.s.material.opacity = Math.min(1, k * 6) * (1 - k) * p.strength;
        p.s.scale.setScalar(p.size * (1 - 0.4 * k));
      }
    },
  };
}

/** What each effect sheds, given a point in the world by `at(x, y, z)` in the figure's space. */
export const VFX = {
  BRASS_GLINT(m, st, t, at) {
    if (st.id === 'COIN_FLIP') { if (t > 0.22 && t < 0.78 && Math.random() < 0.4) m.add(at(0.22, 1.28 + 3.4 * clamp((t - 0.22) / 0.56) * (1 - clamp((t - 0.22) / 0.56)), 0.4), 0xffd060, { size: 0.09, life: 0.3, strength: 0.8 }); }
    else once(st, 'glint', t > 0.45, () => { m.add(at(0.17, 1.88, 0.18), 0xfff0c0, { size: 0.3, life: 0.5 }); m.add(at(0.17, 1.88, 0.18), 0xffc850, { size: 0.55, life: 0.35, strength: 0.6 }); });
  },
  EMBER_SPARK(m, st, t, at) { if (t > 0.15 && t < 0.8 && Math.random() < 0.3) m.add(at(0.44, 1.86, 0.14), Math.random() < 0.5 ? 0xff8a30 : 0xffc060, { size: 0.07, life: 0.9, v: [0, 0.25, 0], spread: 0.25 }); },
  BLADE_SPARK(m, st, t, at) {
    const k = ((t - 0.18) / 0.66) * 3;
    if (st.spark && t > 0.18 && t < 0.84 && k % 1 > 0.55) for (let i = 0; i < 2; i++) m.add(at(...st.spark), 0xffb040, { size: 0.055, life: 0.35, v: [0.2, 0.7, 0.3], spread: 0.8, g: 3.5 });
  },
  LANTERN_ARC(m, st, t, at) {
    if (!st.lamp || t < 0.1 || t > 0.9) return;
    m.add(at(...st.lamp), 0xffb44a, { size: 0.85, life: 0.09, strength: 0.4, keep: true });
    if (Math.random() < 0.35) m.add(at(...st.lamp), 0xffc870, { size: 0.09, life: 0.7, spread: 0.08, strength: 0.7 });
  },
  ELEMENTAL_MOTES(m, st, t, at) {
    if (t < 0.15 || t > 0.85 || Math.random() > 0.55) return;
    const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.25;
    m.add(at(Math.sin(a) * r, 0.1 + Math.random() * 0.5, Math.cos(a) * r), [0xffc850, 0x9a6cff, 0x58c8ff][(Math.random() * 3) | 0], { size: 0.1, life: 1.2, v: [0, 0.55, 0], spread: 0.06 });
  },
  SIGIL_FLARE(m, st, t, at) {
    if (t > 0.2 && t < 0.7) { const a = t * 18; m.add(at(Math.sin(a) * 0.55, 0.6 + (t - 0.2) * 2, Math.cos(a) * 0.55), 0xf0b84a, { size: 0.13, life: 0.55 }); }
    once(st, 'flare', t > 0.66, () => { for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; m.add(at(Math.sin(a) * 0.3, 1.2, Math.cos(a) * 0.3), 0xffd070, { size: 0.12, life: 0.8, v: [Math.sin(a) * 0.8, 0.5, Math.cos(a) * 0.8] }); } });
  },
  FROST_PUFF(m, st, t, at) { if (t > 0.1 && t < 0.85 && Math.random() < 0.6) m.add(at((Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 0.9, (Math.random() - 0.3) * 0.6), Math.random() < 0.5 ? 0xbfe0ff : 0xffffff, { size: 0.065, life: 1, v: [0, -0.25, 0], spread: 0.1, strength: 0.85 }); },
};
const clamp = (v) => Math.max(0, Math.min(1, v));
function once(st, key, when, fn) { if (when && !st[key]) { st[key] = true; fn(); } }

/* ---------- sound ---------- */
let noiseBuf = null;
/** `bus` is the game's own effects bus, so the sound switch and slider rule these too. */
export function playCue(bus, cue, v = 1) {
  if (!bus || v <= 0 || bus.ac.state !== 'running' || document.hidden) return;
  const { ac, out } = bus, t0 = ac.currentTime;
  const tone = (f, d, delay = 0, vol = 0.1, type = 'sine', slide = 0) => {
    const o = ac.createOscillator(), g = ac.createGain(), at = t0 + delay;
    o.type = type; o.frequency.setValueAtTime(f, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), at + d);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol * v, at + 0.008); g.gain.exponentialRampToValueAtTime(0.001, at + d);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + d + 0.02);
  };
  const hiss = (d, delay, vol, from, to = from, type = 'bandpass', q = 1.2) => {
    if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const c = noiseBuf.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), at = t0 + delay;
    src.buffer = noiseBuf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + d);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol * v, at + d * 0.25); g.gain.exponentialRampToValueAtTime(0.001, at + d);
    src.connect(f); f.connect(g); g.connect(out); src.start(at, Math.random() * 0.4); src.stop(at + d + 0.02);
  };
  CUES[cue]?.(tone, hiss);
}
const CUES = {
  sfx_emote_tip_hat: (tone, hiss) => { hiss(0.18, 0.3, 0.08, 900, 2200); tone(1760, 0.25, 0.62, 0.05); tone(2640, 0.2, 0.68, 0.03); },
  sfx_emote_hearth_wave: (tone, hiss) => { for (const d of [0.25, 0.65, 1.05, 1.45]) hiss(0.22, d, 0.06, 500, 1100); tone(440, 0.3, 0.2, 0.04, 'triangle'); tone(554, 0.4, 0.38, 0.04, 'triangle'); },
  sfx_emote_bog_shrug: (tone, hiss) => { tone(190, 0.22, 0.3, 0.09, 'triangle', -60); tone(150, 0.4, 0.6, 0.09, 'triangle', -55); hiss(0.25, 0.3, 0.05, 420, 200, 'lowpass'); },
  sfx_emote_coin_flip: (tone) => { tone(2350, 0.3, 0.5, 0.07, 'triangle'); tone(3520, 0.45, 0.5, 0.03); for (let i = 0; i < 6; i++) tone(2800 + i * 60, 0.05, 0.65 + i * 0.16, 0.022); tone(1400, 0.08, 1.85, 0.07, 'square', -300); },
  sfx_emote_ledger_rustle: (tone, hiss) => { for (const [d, len] of [[0.2, 0.2], [0.5, 0.12], [1.3, 0.16], [2.1, 0.22]]) hiss(len, d, 0.11, 3200, 1800, 'highpass', 0.6); },
  sfx_emote_whet_blade: (tone, hiss) => { for (const d of [0.55, 1.12, 1.7]) { hiss(0.42, d, 0.14, 2200, 5200, 'bandpass', 4); tone(3100, 0.25, d + 0.32, 0.025, 'sine', 500); } },
  sfx_emote_mug_clink: (tone, hiss) => { tone(880, 0.12, 0.75, 0.09, 'triangle', -120); tone(1320, 0.18, 0.77, 0.05); tone(150, 0.14, 0.76, 0.1, 'sine', -60); hiss(0.5, 0.85, 0.035, 2600, 900, 'lowpass'); },
  sfx_emote_lantern_arc: (tone, hiss) => { hiss(1.8, 0.45, 0.06, 260, 900); for (const d of [0.5, 1.3, 2]) tone(620, 0.09, d, 0.03, 'square', -90); },
  sfx_emote_chalk_scrape: (tone, hiss) => { for (const d of [0.62, 0.9, 1.18, 1.46]) hiss(0.2, d, 0.11, 3600, 2400, 'bandpass', 5); hiss(0.3, 1.76, 0.13, 2600, 4200, 'bandpass', 5); },
  sfx_emote_gauntlet_thud: (tone, hiss) => { tone(96, 0.3, 0.55, 0.24, 'sine', -46); hiss(0.14, 0.55, 0.14, 600, 200, 'lowpass'); tone(1240, 0.18, 0.56, 0.03, 'triangle', -200); },
  sfx_emote_relic_hum: (tone) => { for (const [f, vol] of [[110, 0.09], [165, 0.06], [220.8, 0.04], [330, 0.025]]) { tone(f, 1.6, 0.4, vol); tone(f * 1.006, 1.6, 1.1, vol * 0.7); } },
  sfx_emote_cloak_sigil: (tone, hiss) => { hiss(1.3, 0.4, 0.13, 240, 1600); [392, 523, 659, 784].forEach((f, i) => tone(f, 0.9, 1.85 + i * 0.07, 0.05, 'triangle')); tone(98, 0.9, 1.85, 0.12, 'sine', -20); },
  sfx_emote_solstice_bells: (tone) => { for (let i = 0; i < 9; i++) { const d = 0.3 + i * 0.21, f = i % 2 ? 1568 : 2093; tone(f, 0.3, d, 0.05, 'triangle'); tone(f * 2.76, 0.14, d, 0.014); } },
};
