// Live XP per hour, measured from the gains actually received this session.
//
// Time only counts between one gain and the next while you keep at it: a gap longer than PAUSE ends the
// stretch, so standing at the bank does not drag the figure down. The first gain of a stretch has no
// time behind it, so its XP is left out of the rate (it still counts for the session total). The rate is
// taken over the last WINDOW of working time, which smooths the luck of single rolls.
export const PAUSE_MS = 60_000;
export const WINDOW_MS = 10 * 60_000;
export const MIN_GAINS = 4;
export const MIN_MS = 20_000;
const HOUR = 3_600_000;

export function makeXpRate(now = () => Date.now()) {
  let who = null;
  const skills = new Map();

  return {
    /** A different character starts a session of their own. */
    session(key) {
      if (key === who) return;
      who = key;
      skills.clear();
    },
    gain(skill, amount) {
      if (!(amount > 0)) return;
      const t = now();
      let s = skills.get(skill);
      if (!s) skills.set(skill, (s = { total: 0, last: null, steps: [], ms: 0, xp: 0 }));
      s.total += amount;
      const gap = s.last === null ? null : t - s.last;
      s.last = t;
      if (gap === null || gap > PAUSE_MS) return;
      s.steps.push([gap, amount]);
      s.ms += gap;
      s.xp += amount;
      while (s.steps.length > 1 && s.ms - s.steps[0][0] >= WINDOW_MS) {
        const [ms, xp] = s.steps.shift();
        s.ms -= ms;
        s.xp -= xp;
      }
    },
    /** { gained, perHour (null until there is enough to say), paused }. */
    read(skill) {
      const s = skills.get(skill);
      if (!s) return { gained: 0, perHour: null, paused: false };
      const enough = s.steps.length + 1 >= MIN_GAINS && s.ms >= MIN_MS;
      return { gained: s.total, perHour: enough ? (s.xp / s.ms) * HOUR : null, paused: now() - s.last > PAUSE_MS };
    },
  };
}

/** Milliseconds to earn `left` XP at this rate, or null when there is no saying. */
export const timeToGo = (left, perHour) => (perHour > 0 && left > 0 ? (left / perHour) * HOUR : null);

export function formatTime(ms) {
  if (ms === null) return '—';
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `~${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `~${h} h ${String(min % 60).padStart(2, '0')} min`;
  return `~${Math.round(h / 24).toLocaleString()} days`;
}
