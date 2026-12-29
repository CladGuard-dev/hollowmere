import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rig } from './work-rig.js';

// just enough scene graph for the controller to hang things on
class Node {
  constructor() { this.children = []; this.parent = null; this.visible = true; this.position = new THREE.Vector3(); this.scale = { x: 1, setScalar(v) { this.x = v; } }; this.userData = {}; this.quaternion = new THREE.Quaternion(); this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; }
  add(c) { c.parent?.remove(c); c.parent = this; this.children.push(c); return this; }
  remove(c) { this.children = this.children.filter((o) => o !== c); c.parent = null; return this; }
}
THREE.Group = Node;
THREE.Mesh = class extends Node { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; } };
THREE.MeshStandardMaterial = class { constructor(o) { Object.assign(this, o); } };

const { makeWork } = await import('../src/work.js');

/** A figure with a sword in its hand (or `weapon`) and, if asked, a shield on its arm. */
function figure({ weapon = 'iron_shortsword', shield = false } = {}) {
  const f = rig();
  for (const a of f.arms) a.el = Object.assign(new Node(), { rotation: { x: 0 } });
  Object.assign(f.g, { children: [], add: Node.prototype.add, remove: Node.prototype.remove });
  f.weapon = new THREE.Mesh({ userData: { tool: 'axe', tip: [0.2, 0.48] } });
  f.weaponKey = weapon;
  f.arms[1].el.add(f.weapon);
  f.wearing = shield ? { offhand: { fam: 'metal', tier: 3 } } : {};
  f.dressed = [];
  f.dress = (w) => f.dressed.push(w);
  return f;
}
const LOOKS = { iron_axe: { family: 'metal', tier: 3, piece: 'axe' } };
const CHOP = { skill: 'woodcutting', tool: 'iron_axe', x: 5, y: 4 };
function work() {
  const blows = [];
  const works = makeWork({
    aim: (info, tile) => ({ x: tile.x + 0.5, z: tile.y + 0.5, rot: 0, at: { x: -0.2, y: 1, z: 0.74 } }),
    lookOf: (k) => LOOKS[k], shield: () => ({}), strike: () => blows.push(1),
  });
  let now = 1000;
  const step = (f, over = {}, id = 'me') => {
    now += 50;
    return works.update(id, f, { now, dt: 0.05, tile: { x: 5, y: 5, rot: 0 }, still: true, busy: false, calm: false, ...over });
  };
  return { works, step, blows, now: () => now };
}
const toolsIn = (f) => f.arms[1].el.children.filter((c) => c !== f.weapon);
/** Everything as it was before the work began. */
function atRest(f, why) {
  assert.equal(toolsIn(f).length, 0, `${why}: the tool is still in hand`);
  assert.equal(f.weapon.parent, f.arms[1].el, `${why}: the weapon is not back in the hand`);
  assert.equal(f.weapon.visible, true, why);
  assert.ok(!f.slung && !f.gripped, `${why}: still posed`);
  assert.equal(f.g.children.length, 0, `${why}: something is left on the back`);
  assert.equal(f.head.rotation.x, 0, why);
}

test('work starts on the word, takes the tool in hand and puts the worn weapon on the back', () => {
  const { works, step, blows } = work(), f = figure();
  assert.equal(step(f), false, 'nothing said yet');
  works.tell('me', CHOP);
  assert.equal(step(f), true);
  assert.equal(toolsIn(f).length, 1);
  assert.equal(f.weapon.parent, f.g);
  assert.ok(works.working('me'));
  for (let i = 0; i < 48; i++) step(f);
  assert.equal(blows.length, 2, 'two swings to a 2.4 s attempt');
});

test('every way work ends leaves the figure as it was', () => {
  const ways = {
    'told to stop': ({ works, step, f }) => { works.tell('me', null); step(f); },
    'walking off': ({ step, f }) => step(f, { still: false }),
    'attacked or dying': ({ step, f }) => step(f, { busy: true }),
    teleported: ({ step, f }) => step(f, { tile: { x: 40, y: 40, rot: 0 } }),
    'dressed afresh': ({ works, f }) => works.reset(f),
    'gone from view': ({ works }) => works.drop('me'),
    'logging out or reconnecting': ({ works }) => works.clear(),
  };
  for (const [why, end] of Object.entries(ways)) {
    const { works, step } = work(), f = figure();
    works.tell('me', CHOP);
    step(f);
    end({ works, step, f });
    atRest(f, why);
    assert.ok(!works.working('me'), why);
  }
});

test('an axe that is already wielded stays in the hand, and is left there when the work stops', () => {
  const { works, step } = work(), f = figure({ weapon: 'iron_axe' });
  works.tell('me', CHOP);
  step(f);
  assert.deepEqual(f.arms[1].el.children, [f.weapon]);
  works.tell('me', null);
  step(f);
  atRest(f, 'own axe');
});

test('a shield goes on the back for two-handed work and comes back after', () => {
  const { works, step } = work(), f = figure({ shield: true });
  works.tell('me', CHOP);
  step(f);
  assert.ok(!('offhand' in f.dressed.at(-1)), 'the slot is left out, not left empty');
  works.tell('me', null);
  step(f);
  assert.equal(f.dressed.at(-1), f.wearing);
  atRest(f, 'shield');
});

test('when the thing is used up the worker is held until the blow lands, then let go', () => {
  const { works, step, now } = work(), f = figure();
  works.tell(7, CHOP);
  for (let i = 0; i < 4; i++) step(f, {}, 7);
  const wait = works.spent(5, 4, now());
  works.tell(7, null);
  assert.ok(wait > 0 && wait <= 0.8, `wait ${wait}`);
  assert.equal(step(f, {}, 7), true, 'the swing is finished first');
  for (let i = 0; i < 24; i++) step(f, {}, 7);
  assert.ok(!works.working(7));
  atRest(f, 'used up');
  assert.equal(works.spent(5, 4, now()), null, 'nobody is at it now');
});

test('back from a hidden tab the swing starts again and nothing is held over', () => {
  const { works, step, now, blows } = work(), f = figure();
  works.tell('me', CHOP);
  for (let i = 0; i < 30; i++) step(f);
  const before = blows.length;
  works.restart();
  assert.equal(works.state('me').ph, 0);
  step(f);
  assert.equal(blows.length, before, 'no blow is caught up with');
  works.restart();
  assert.equal(works.spent(5, 4, now() + 60_000), null);
});
