// The one door to the AI. It only ever returns words: nothing it says can give items, coins or XP,
// because no caller does anything with the text but show it. With no ANTHROPIC_API_KEY there is no
// writer at all, and every feature falls back to its pre-written words.
import Anthropic from '@anthropic-ai/sdk';

export interface Writer {
  /** The words, or null when there are none to be had. Never throws. */
  write(system: string, prompt: string, signal?: AbortSignal): Promise<string | null>;
}

export interface WriterConfig {
  apiKey: string;
  model: string;
  /** Calls allowed in a day (UTC) before every feature goes back to pre-written words. */
  dailyCalls: number;
  warn: (detail: object, message: string) => void;
  /** Tests point this at a stand-in. */
  baseURL?: string;
}

export function createWriter(cfg: WriterConfig): Writer {
  const client = new Anthropic({ apiKey: cfg.apiKey, timeout: 30_000, maxRetries: 1, ...(cfg.baseURL ? { baseURL: cfg.baseURL } : {}) });
  // A backstop against a fault that calls in a loop; the real limit on money is set in the Anthropic console.
  let day = '', calls = 0;
  return {
    async write(system, prompt, signal) {
      const today = new Date().toISOString().slice(0, 10);
      if (today !== day) { day = today; calls = 0; }
      if (calls >= cfg.dailyCalls) return null;
      calls++;
      try {
        const res = await client.messages.create({
          model: cfg.model, max_tokens: 2000, output_config: { effort: 'low' }, system, messages: [{ role: 'user', content: prompt }],
        }, signal ? { signal } : {});
        // a refusal or a cut-off page is no page
        if (res.stop_reason !== 'end_turn') { cfg.warn({ stop: res.stop_reason }, 'the AI gave no page'); return null; }
        return res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim() || null;
      } catch (err) {
        cfg.warn({ err }, 'the AI could not be asked');
        return null;
      }
    },
  };
}
