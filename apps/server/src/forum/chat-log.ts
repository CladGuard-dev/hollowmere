/** The last few public chat lines of each player, held in memory only, so that a report can carry
 *  what was actually said. Only lines the server itself delivered go in; nothing from a client. */
export interface ChatLine { at: number; channel: 'local' | 'global' | 'missive'; text: string }

export const CHAT_LOG_LINES = 10;
export const CHAT_LOG_MS = 15 * 60_000;

export function createChatLog(now: () => number = Date.now) {
  const lines = new Map<number, ChatLine[]>();
  let swept = now();
  const fresh = (list: ChatLine[], t: number) => list.filter((l) => t - l.at < CHAT_LOG_MS);
  /** Once a minute, forgets everyone who has said nothing lately. */
  const sweep = (t: number) => {
    if (t - swept < 60_000) return;
    swept = t;
    for (const [id, list] of lines) {
      const keep = fresh(list, t);
      if (keep.length) lines.set(id, keep);
      else lines.delete(id);
    }
  };
  return {
    record(accountId: number, channel: ChatLine['channel'], text: string) {
      const t = now();
      sweep(t);
      lines.set(accountId, [...fresh(lines.get(accountId) ?? [], t), { at: t, channel, text }].slice(-CHAT_LOG_LINES));
    },
    recent(accountId: number): ChatLine[] {
      const t = now();
      sweep(t);
      return fresh(lines.get(accountId) ?? [], t);
    },
    /** How many players are held (for tests). */
    size: () => lines.size,
  };
}
export type ChatLog = ReturnType<typeof createChatLog>;
