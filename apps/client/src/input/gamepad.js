/**
 * Where a controller's state comes from. The browser's Gamepad API is one source; a desktop shell can put
 * its own at globalThis.wyrdmerePadSource, with the same two methods, and nothing else has to change:
 *   read()                      -> { axes, buttons, id } in the "standard" Xbox order, or null
 *   rumble({ ms, weak, strong }) (optional)
 */
export function browserPads(nav = navigator) {
  let actuator = null;
  return {
    read() {
      let list = [];
      try { list = nav.getGamepads?.() ?? []; } catch { return null; } // a page policy can forbid it
      const p = [...list].find((g) => g?.connected && (g.mapping === 'standard' || g.buttons.length >= 16));
      actuator = p?.vibrationActuator ?? null;
      return p ? { id: p.id, axes: p.axes, buttons: p.buttons.map((b) => Math.max(b.value, b.pressed ? 1 : 0)) } : null;
    },
    rumble({ ms, weak, strong }) {
      try { actuator?.playEffect?.('dual-rumble', { duration: ms, startDelay: 0, weakMagnitude: weak, strongMagnitude: strong })?.catch?.(() => {}); } catch { /* a pad with no motors */ }
    },
  };
}

/** Reads the pad on every screen refresh, apart from the game's own clock, and only while there is one to read. */
export function watchPad({ source, onFrame, onGone, onFound }) {
  let running = false, there = false, last = 0;
  const lost = () => { if (there) { there = false; onGone(); } };
  function step(now) {
    const raw = source.read();
    if (!raw) { lost(); running = false; return; }
    requestAnimationFrame(step);
    if (!there) { there = true; onFound?.(raw.id); }
    /* a pad goes on talking to a page that is not in front: another game may be */
    if (document.hidden || !document.hasFocus()) onGone(true);
    else onFrame(raw, now, Math.min(0.05, (now - last) / 1000));
    last = now;
  }
  const go = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); } };
  addEventListener('gamepadconnected', go);
  addEventListener('gamepaddisconnected', () => { if (!source.read()) lost(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) onGone(true); });
  /* a desktop shell sends no such event, and a page reloaded with the pad in hand may have missed it */
  setInterval(() => { if (!running && source.read()) go(); }, 1500);
}
