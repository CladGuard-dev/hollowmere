/**
 * When to warn about the Deepwild line, and where to stop a walk that would cross it unasked.
 * This gates only the player's own taps: the server does not care, and nothing here may trap
 * someone who is running or fighting for their life. No DOM, so that it can be tested.
 */
export const WARN_DISTANCE = 5;

/**
 * @param deepwildY the line: rows with y < deepwildY are in the Deepwild
 * @param store     { get(): boolean, set() } remembering "don't warn me again"
 */
export function makeGate({ deepwildY, store }) {
  let entered = false, askedNear = false;
  const quiet = () => entered || store.get();
  return {
    /** Whether crossing still needs a yes. */
    armed: () => !quiet(),
    /**
     * A walk about to be taken, as tile indexes. Null to let it be, or how much of it stays south
     * of the line (`keep` tiles of the path) when it has to be asked about first.
     */
    clip(path, W, y, inFight) {
      if (quiet() || inFight || y < deepwildY) return null;
      const n = path.findIndex((k) => Math.floor(k / W) < deepwildY);
      return n < 0 ? null : { keep: n };
    },
    /** True once a session, as the player comes within a few tiles of the line heading north. */
    near(prevY, y, inFight) {
      if (quiet() || askedNear || inFight || !(y < prevY) || y < deepwildY || y - deepwildY >= WARN_DISTANCE) return false;
      askedNear = true;
      return true;
    },
    /** The panel is up (however it came to be), so walking up to the line need not raise it again. */
    asked() { askedNear = true; },
    answer(enter, never) {
      if (enter) entered = true;
      if (never) store.set();
    },
    /** Already inside (logged in there, or chased over): no point asking any more this session. */
    crossed() { entered = true; },
  };
}
