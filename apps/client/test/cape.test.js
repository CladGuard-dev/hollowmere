// Capes: finite, inside their triangle budget, hanging true, and behind the legs all through a walk and a run.
import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figureParts, HIP_Y, KNEE, CAPE_Y } from '../src/models/figure.js';
import { sway, step, bend } from '../src/models/gear/cape.js';
import { gait } from '../src/models/gear/stance.js';

const LOOK = { skin: 0xc98d6c, hair: 0x3a2416, tunic: 0x7a5a32, legs: 0x3b3328 };
const FAMS = ['metal', 'hide', 'fabric'];
const worn = (fam, heavy, tier) => ({ fam, heavy, tier, c: 0x555555, t: 0x888888, glow: tier === 8 ? 0x2fbdbd : 0 });
const outfit = (fam, heavy, tier, female, extra = {}) => figureParts({ ...LOOK, female }, { body: worn(fam, heavy, tier), legs: worn(fam, heavy, tier), feet: worn(fam, heavy, tier), back: worn(fam, heavy, tier), ...extra });
// the legs exactly as the game strides them, walking (run 0) and running (run 1)
const legsAt = (ph, amt, run = 0) => {
  const f = { base: null, legs: [-1, 1].map((n) => {
    const rotation = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
    return { hip: { position: { x: n * 0.095 }, rotation }, knee: { rotation: { x: 0 } } };
  }) };
  gait(f, ph, amt, run);
  return f.legs;
};

test('every cape is finite and within its triangle budget', () => {
  for (const fam of FAMS) for (const heavy of [false, true]) for (let tier = 1; tier <= 8; tier++) {
    const g = outfit(fam, heavy, tier, false).cape, tris = g.attributes.position.count / 3;
    assert.ok(['position', 'color', 'surf'].every((k) => g.attributes[k].array.every(Number.isFinite)), `${fam} ${tier}`);
    assert.ok(tris <= 600, `${fam} ${heavy} ${tier}: ${tris} triangles`);
    assert.ok(g.attributes.surf.array.some((v, i) => i % 3 === 0 && v > 1.5), 'the two faces of the cloth are one-sided');
    assert.ok(g.userData.fit.rest.every(Number.isFinite) && g.userData.fit.len > 0.6);
  }
});

/* Rearmost z of the posed legs, and foremost z of the bent cape, in cells of the figure seen from behind. */
function cells(tri, a, out, keep) {
  for (let i = 0; i + 8 < a.length; i += 9) {
    const p = [tri(i), tri(i + 3), tri(i + 6)];
    for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6 - u; v++) {
      const q = [0, 1, 2].map((k) => p[0][k] + (p[1][k] - p[0][k]) * u / 6 + (p[2][k] - p[0][k]) * v / 6);
      const key = `${Math.round(q[0] / 0.03)},${Math.round(q[1] / 0.03)}`;
      if (!out.has(key) || keep(q[2], out.get(key))) out.set(key, q[2]);
    }
  }
  return out;
}
function deepest(parts, legs, u) {
  const rear = new Map();
  [['hipL', 'knL'], ['hipR', 'knR']].forEach(([hip, knee], n) => {
    const h = legs[n].hip.rotation.x, s = h + legs[n].knee.rotation.x, x = legs[n].hip.position.x;
    for (const [name, angle, y0, z0] of [[hip, h, HIP_Y, 0], [knee, s, HIP_Y - KNEE * Math.cos(h), -KNEE * Math.sin(h)]]) {
      const a = parts[name].attributes.position.array, c = Math.cos(angle), sn = Math.sin(angle);
      cells((i) => [a[i] + x, y0 + c * a[i + 1] - sn * a[i + 2], z0 + sn * a[i + 1] + c * a[i + 2]], a, rear, (z, had) => z < had);
    }
  });
  const a = parts.cape.attributes.position.array, out = [0, 0, 0];
  const front = cells((i) => { bend(a[i], a[i + 1], a[i + 2], u, out); return [out[0], out[1] + CAPE_Y, out[2] - 0.14]; }, a, new Map(), (z, had) => z > had);
  let worst = -1;
  for (const [key, z] of front) if (rear.has(key)) worst = Math.max(worst, z - rear.get(key));
  return worst;
}

test('a cape stays behind the legs standing, walking, running and stopping', () => {
  for (const fam of FAMS) for (const heavy of [false, true]) for (const female of [false, true]) {
    const parts = outfit(fam, heavy, 4, female), state = sway();
    let t = 0, ph = 0, amt = 0, worst = -1, peak = 0;
    for (const [speed, secs] of [[0, 0.6], [1.67, 1.5], [3.3, 1.5], [0, 1.5]]) for (let left = secs; left > 0; left -= 1 / 30) {
      t += 1 / 30; ph += speed / 30 * Math.PI; amt += ((speed ? 1 : 0) - amt) * 0.33;
      const legs = legsAt(ph, amt, speed > 2 ? 1 : 0);
      step(state, 1 / 30, speed, parts.cape.userData.fit, legs, -0.14, 0, t);
      assert.ok([state.u.x, state.u.y, state.u.z, state.u.w].every(Number.isFinite));
      peak = Math.max(peak, state.u.x);
      worst = Math.max(worst, deepest(parts, legs, state.u));
    }
    assert.ok(worst < 0.012, `${fam} ${heavy} ${female}: ${worst.toFixed(3)} into the legs`);
    assert.ok(peak > 0.35 && peak < 1.2, `swing ${peak}`);
    assert.ok(state.u.x < 0.08 && state.u.y < 0.08, `settles: ${state.u.x} ${state.u.y}`);
  }
});

test('a hip quiver is draped over, not cut through', () => {
  const extra = { ranged: { piece: 'longbow', tier: 3 } };
  const plain = outfit('hide', true, 3, false).cape, draped = outfit('hide', true, 3, false, extra).cape;
  const back = (g) => { const a = g.attributes.position.array; let z = 0; for (let i = 0; i < a.length; i += 3) if (a[i] < -0.1 && a[i] > -0.28 && a[i + 1] + CAPE_Y > 0.65 && a[i + 1] + CAPE_Y < 1.1) z = Math.min(z, a[i + 2]); return z; };
  assert.ok(back(draped) < back(plain) - 0.08);
});
