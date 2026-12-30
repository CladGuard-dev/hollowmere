import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFocus } from '../src/input/pad-nav.js';

globalThis.getComputedStyle ??= () => ({ visibility: 'visible' });
const button = (textContent) => ({ textContent, isConnected: true, classList: { add() {}, remove() {} }, scrollIntoView() {}, getBoundingClientRect: () => ({ width: 50, height: 20 }) });
const panel = (...buttons) => ({ buttons, querySelectorAll() { return this.buttons; }, querySelector: () => null, contains(b) { return this.buttons.includes(b); } });

test('a panel that opens before its contents arrive still starts on what it is for, not on Close', () => {
  const focus = makeFocus(), camp = panel();
  focus.keep(camp);
  camp.buttons = [button('Close'), button('Join the crossing')];
  focus.keep(camp);
  assert.equal(focus.el.textContent, 'Join the crossing');
});

test('a panel that redraws itself keeps the place that was chosen', () => {
  const focus = makeFocus(), camp = panel(button('Close'), button('Join'), button('Buy'));
  focus.keep(camp);
  const old = camp.buttons;
  old.forEach((b) => { b.isConnected = false; });
  camp.buttons = [button('Close'), button('Leave the queue'), button('Buy')];
  focus.keep(camp);
  assert.equal(focus.el.textContent, 'Leave the queue');
});
