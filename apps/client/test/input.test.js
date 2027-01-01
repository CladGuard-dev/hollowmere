import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PROFILE, EXTRA, HoldConfirm, InputActionBus, PadReader, TriggerLatch, chooseContext, cleanProfile,
  cycleTarget, frontPick, radialDeadzone, steer, steerGoal, wheelSlice, WarbandChord,
} from '../src/input/core.ts';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const pad = (over = {}) => ({ axes: over.axes ?? [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => over[i] ?? 0) });

test('a stick inside the inner ring reads as nothing at all', () => {
  assert.deepEqual(radialDeadzone(0.11, 0.11, 0.16, 0.96), { x: 0, y: 0, magnitude: 0 });
});
test('the dead zone is a circle, so a small sideways lean survives when the stick is pushed far', () => {
  const s = radialDeadzone(0.1, 0.9, 0.16, 0.96);
  assert.ok(s.x > 0.05);
  near(Math.atan2(s.y, s.x), Math.atan2(0.9, 0.1));
});
test('travel is rescaled evenly between the two rings and stops at one', () => {
  near(radialDeadzone(0.56, 0, 0.16, 0.96).magnitude, 0.5);
  const full = radialDeadzone(1, 1, 0.16, 0.96);
  near(full.magnitude, 1);
  near(Math.hypot(full.x, full.y), 1);
});
test('a stick that reports rubbish reads as nothing', () => {
  assert.equal(radialDeadzone(NaN, 0.5, 0.16, 0.96).magnitude, 0);
});

test('a trigger presses at 0.35 and does not let go until it is under 0.25', () => {
  const t = new TriggerLatch(0.35, 0.25);
  assert.deepEqual([0.34, 0.35, 0.3, 0.26, 0.24, 0.3].map((v) => t.update(v)), [false, true, true, true, false, false]);
});

test('a held button is pressed once and released once', () => {
  const r = new PadReader(DEFAULT_PROFILE);
  assert.deepEqual(r.read(pad({ 0: 1 })).pressed, ['A']);
  assert.deepEqual(r.read(pad({ 0: 1 })).pressed, []);
  assert.deepEqual(r.read(pad()).released, ['A']);
});
test('letting everything go releases what was held, triggers too', () => {
  const r = new PadReader(DEFAULT_PROFILE);
  r.read(pad({ 0: 1, 6: 1 }));
  assert.deepEqual(r.clear().sort(), ['A', 'LT']);
  assert.deepEqual(r.clear(), []);
});

test('a hold confirms once, at its full time', () => {
  let yes = 0, no = 0;
  const h = new HoldConfirm();
  h.start('DROP_ITEM_RISK', 1000, 750, () => yes++, () => no++);
  h.update(1700);
  assert.equal(yes, 0);
  near(h.state.progress, 700 / 750);
  h.update(1750); h.update(1900);
  h.release();
  assert.deepEqual([yes, no], [1, 0]);
});
test('letting go early cancels and nothing happens, even later', () => {
  let yes = 0, no = 0;
  const h = new HoldConfirm();
  const s = h.start('FORFEIT_CRUCIBLE', 0, 750, () => yes++, () => no++);
  h.update(740);
  h.release();
  h.update(5000);
  assert.deepEqual([yes, no, s.cancelled, h.state], [0, 1, true, null]);
});

test('the same press twice within a game tick is sent once', () => {
  const bus = new InputActionBus(600), got = [];
  bus.on('SPECIAL_ATTACK_1', (e) => got.push(e.timestampMs));
  for (const t of [0, 100, 599, 600]) bus.press('SPECIAL_ATTACK_1', 'GAMEPAD', t);
  assert.deepEqual(got, [0, 600]);
});
test('every way of playing reaches the same handler, and the last one used is remembered', () => {
  const bus = new InputActionBus(600), got = [], modes = [];
  bus.on('TOGGLE_MOUNT', (e) => got.push([e.source, e.context, e.phase]));
  bus.onMode((m) => modes.push(m));
  bus.context = 'CRUCIBLE';
  bus.press('TOGGLE_MOUNT', 'TOUCH', 0);
  bus.press('TOGGLE_MOUNT', 'GAMEPAD', 700);
  assert.deepEqual(got, [['TOUCH', 'CRUCIBLE', 'PRESSED'], ['GAMEPAD', 'CRUCIBLE', 'PRESSED']]);
  assert.deepEqual(modes, ['TOUCH', 'GAMEPAD']);
  assert.equal(bus.lastActiveInputMode, 'GAMEPAD');
});

test('the arena wins over the wilds, and a fight keeps its layout for a few seconds after', () => {
  assert.equal(chooseContext({ crucible: true, deepwild: true, fighting: true }, 0, -1e9), 'CRUCIBLE');
  assert.equal(chooseContext({ deepwild: true }, 0, -1e9), 'COMBAT_DEEPWILD');
  assert.equal(chooseContext({}, 5000, 0), 'COMBAT_DEEPWILD');
  assert.equal(chooseContext({}, 7000, 0), 'WORLD');
});

const foe = (o) => ({ id: 1, kind: 'monster', x: 0, y: 0, threat: false, stagger: 1, ...o });
test('targets go: whoever is on you, then nearest, then the lower Stagger bar', () => {
  const list = [foe({ id: 1, x: 2 }), foe({ id: 2, x: 6, threat: true }), foe({ id: 3, x: 2, stagger: 0.4 })];
  let t = null; const seen = [];
  for (let i = 0; i < 4; i++) { t = cycleTarget(list, t, 0, 0); seen.push(t); }
  assert.deepEqual(seen, [2, 3, 1, 2]);
});
test('a wanderer can never be locked, and a player who has done nothing comes last', () => {
  const list = [foe({ id: 1, kind: 'wanderer', x: 1 }), foe({ id: 2, kind: 'player', x: 1 }), foe({ id: 3, x: 9 })];
  assert.equal(cycleTarget(list, null, 0, 0), 3);
  assert.equal(cycleTarget(list, 3, 0, 0), 2);
  assert.equal(cycleTarget([list[0]], null, 0, 0), null);
});

test('A reaches for what is ahead, not what is behind', () => {
  const things = [{ x: 0, y: 2, weight: 0 }, { x: 0, y: -1, weight: 0 }];
  assert.equal(frontPick(things, 0, 0, 0, 1, 6), things[0]);
  assert.equal(frontPick([{ x: 0, y: -4, weight: 0 }], 0, 0, 0, 1, 6), null);
});
test('something at your feet counts whichever way you face', () => {
  const t = { x: 0, y: -1, weight: 0 };
  assert.equal(frontPick([t], 0, 0, 0, 1, 6), t);
});

test('pushing the stick up walks away from the camera', () => {
  // the camera stands at +y of the player when yaw is 0
  const v = steer(0, -1, 0);
  near(v.x, 0); near(v.y, -1);
  const w = steer(0, -1, Math.PI / 2);
  near(w.x, -1); near(w.y, 0);
});
test('steering goes as far as the ground is clear, and slides along a wall', () => {
  const open = () => true;
  assert.deepEqual(steerGoal(10, 10, 1, 0, 4, open), [14, 10]);
  const wall = (x0, y0, x1) => x1 < 12;
  assert.deepEqual(steerGoal(10, 10, 1, 0, 4, wall), [11, 10]);
  const shut = (x0, y0, x1) => x1 < 11;
  assert.deepEqual(steerGoal(10, 10, Math.SQRT1_2, Math.SQRT1_2, 3, shut), [10, 13]);
  assert.equal(steerGoal(10, 10, 1, 0, 4, () => false), null);
});

test('a wheel of eight starts at the top and goes clockwise; a resting stick picks nothing', () => {
  const at = (x, y, magnitude = 1) => wheelSlice({ x, y, magnitude }, 8);
  assert.deepEqual([at(0, -1), at(1, 0), at(0, 1), at(-1, 0), at(0, 0, 0.2)], [0, 2, 4, 6, -1]);
});

test('every layout has every button, and only menus and slots sit outside the action list', () => {
  for (const c of ['WORLD', 'COMBAT_DEEPWILD', 'CRUCIBLE'])
    for (const b of ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT'])
      assert.ok(DEFAULT_PROFILE.bindings[c][b] || EXTRA[c][b], `${c} ${b}`);
});
test('saved settings are kept within safe limits', () => {
  const p = cleanProfile({ deadzoneInner: 5, holdConfirmMs: 1, vibrationEnabled: false, triggerRelease: 0.9, bindings: 'x' });
  assert.ok(p.deadzoneInner <= 0.4 && p.holdConfirmMs >= 400 && p.triggerRelease < p.triggerThreshold);
  assert.equal(p.vibrationEnabled, false);
  assert.deepEqual(p.bindings, DEFAULT_PROFILE.bindings);
  assert.deepEqual(cleanProfile(null), DEFAULT_PROFILE);
});

test('LB held with a warband out commands it with the D-pad; LB alone still acts, on release', () => {
  const c = new WarbandChord();
  assert.equal(c.press('LB', false), null);
  assert.equal(c.press('UP', true), null);
  assert.equal(c.press('LB', true), 'KEEP');
  assert.equal(c.release('LB'), true);
  c.press('LB', true);
  assert.equal(c.press('UP', true), 'WARBAND_ATTACK');
  assert.equal(c.press('RIGHT', true), 'WARBAND_WHEEL');
  assert.equal(c.press('A', true), null);
  assert.equal(c.release('LB'), false);
});
