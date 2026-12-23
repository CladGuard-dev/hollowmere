/** A small, short-lived cache for public reads. Callers asking for the same thing at once share one
 *  query, the oldest entries go first, and a failed query is not remembered. */
export function createCache(ttlMs: number, max = 300) {
  const held = new Map<string, { at: number; value: Promise<unknown> }>();
  return <T>(key: string, make: () => Promise<T>): Promise<T> => {
    const hit = held.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
    held.delete(key);
    const entry = { at: Date.now(), value: make() };
    held.set(key, entry);
    entry.value.catch(() => { if (held.get(key) === entry) held.delete(key); });
    while (held.size > max) held.delete(held.keys().next().value!);
    return entry.value as Promise<T>;
  };
}
