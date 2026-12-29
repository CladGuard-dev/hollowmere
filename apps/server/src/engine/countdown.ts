/* The warning before a restart: staff start it, everyone playing is told as the time runs down. It restarts nothing. */
const MARKS = [900, 600, 300, 120, 60, 30, 10];
const span = (s: number) => (s >= 60 ? `${s / 60} minute${s === 60 ? '' : 's'}` : `${s} seconds`);

export function createCountdown(say: (text: string) => unknown) {
  let timers: NodeJS.Timeout[] = [], ends: number | null = null;
  const stop = () => { for (const t of timers) clearTimeout(t); timers = []; ends = null; };
  return {
    start(minutes: number) {
      stop();
      const total = minutes * 60;
      ends = Date.now() + total * 1000;
      say(`The game restarts for an update in ${span(total)}. Finish what you are doing and get somewhere safe.`);
      for (const left of MARKS) if (left < total) timers.push(setTimeout(() => say(`Restart in ${span(left)}.`), (total - left) * 1000).unref());
      timers.push(setTimeout(() => { ends = null; say('The game is restarting. Come back in a minute or two.'); }, total * 1000).unref());
    },
    cancel() {
      if (ends === null) return false;
      stop();
      say('The restart has been called off.');
      return true;
    },
    /** When it runs out, or null if none is running. */
    ends: () => ends,
    stop,
  };
}
