/* A busy mine or a crowd with whips must not turn into a racket: only so many work sounds at a time, the nearest
   ones. A strike is over in a tenth of a second, so each holds its place for a whole beat; without that the
   limit would hardly ever be met. Your own (`near` 1) is never refused. */
export const MOST = 6, BEAT = 0.6;

export function makeVoices(most = MOST) {
  let held = [];
  const live = (t) => held.filter((h) => h.from <= t && t < h.to);
  return {
    /** May a sound start at `from` seconds? `near` is 0 to 1; `stop` silences it if a nearer one needs its place. */
    claim(near, length, from, stop) {
      held = held.filter((h) => h.to > from - 2); // long enough behind that nothing can still overlap them
      const now = live(from);
      if (now.length >= most) {
        const farthest = now.reduce((a, b) => (b.near < a.near ? b : a));
        if (farthest.near >= near) return near >= 1;
        farthest.stop?.();
        held.splice(held.indexOf(farthest), 1);
      }
      held.push({ near, from, to: from + Math.max(length, BEAT), stop });
      return true;
    },
    count: (t) => live(t).length,
  };
}
