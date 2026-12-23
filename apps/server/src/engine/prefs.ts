import { and, eq } from 'drizzle-orm';
import { LOOT_RULES_MAX, PRESET_SLOTS_MAX, lootFilterSchema, type LootFilter } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { characterPrefs, characterPresets } from '../db/schema.js';
import type { Preset } from '../items/presets.js';

/** What a character keeps besides items: their belt, quick bar, loot filter and loadouts. */
export interface Prefs { belt: string[] | null; quickbar: boolean | null; filter: LootFilter | null }
export interface PrefsService {
  load(characterId: number): Promise<Prefs>;
  save(characterId: number, change: { quickbar?: boolean; filter?: LootFilter }): Promise<void>;
  presets(characterId: number): Promise<Preset[]>;
  savePreset(characterId: number, preset: Preset): Promise<void>;
  renamePreset(characterId: number, slot: number, name: string): Promise<boolean>;
  deletePreset(characterId: number, slot: number): Promise<boolean>;
}

/** A filter read back from storage is checked like one from a client: an unreadable one is simply forgotten. */
const readFilter = (v: unknown) => {
  const r = lootFilterSchema.safeParse(v);
  return r.success ? r.data : null;
};
export const checkedFilter = (f: LootFilter): LootFilter => ({ ...f, hide: [...new Set(f.hide)].slice(0, LOOT_RULES_MAX), show: [...new Set(f.show)].slice(0, LOOT_RULES_MAX) });

export function createPrefsService(db: Db): PrefsService {
  return {
    async load(characterId) {
      const [r] = await db.select().from(characterPrefs).where(eq(characterPrefs.characterId, characterId));
      return { belt: Array.isArray(r?.belt) ? r.belt : null, quickbar: r?.quickbar ?? null, filter: r?.filter ? readFilter(r.filter) : null };
    },
    async save(characterId, change) {
      const set = { ...(change.quickbar === undefined ? {} : { quickbar: change.quickbar }), ...(change.filter === undefined ? {} : { filter: change.filter }), updatedAt: new Date() };
      await db.insert(characterPrefs).values({ characterId, ...set }).onConflictDoUpdate({ target: characterPrefs.characterId, set });
    },
    async presets(characterId) {
      const rows = await db.select().from(characterPresets).where(eq(characterPresets.characterId, characterId)).orderBy(characterPresets.slot);
      return rows.filter((r) => r.slot < PRESET_SLOTS_MAX && Array.isArray(r.worn) && Array.isArray(r.pack)).map((r) => ({ slot: r.slot, name: r.name, worn: r.worn, pack: r.pack }));
    },
    async savePreset(characterId, p) {
      const set = { name: p.name, worn: p.worn, pack: p.pack, updatedAt: new Date() };
      await db.insert(characterPresets).values({ characterId, slot: p.slot, ...set }).onConflictDoUpdate({ target: [characterPresets.characterId, characterPresets.slot], set });
    },
    async renamePreset(characterId, slot, name) {
      const r = await db.update(characterPresets).set({ name, updatedAt: new Date() }).where(and(eq(characterPresets.characterId, characterId), eq(characterPresets.slot, slot))).returning({ slot: characterPresets.slot });
      return r.length > 0;
    },
    async deletePreset(characterId, slot) {
      const r = await db.delete(characterPresets).where(and(eq(characterPresets.characterId, characterId), eq(characterPresets.slot, slot))).returning({ slot: characterPresets.slot });
      return r.length > 0;
    },
  };
}

export function createMemoryPrefs(): PrefsService {
  const prefs = new Map<number, Prefs>();
  const presets = new Map<number, Map<number, Preset>>();
  const of = (id: number) => presets.get(id) ?? presets.set(id, new Map()).get(id)!;
  return {
    async load(id) { return prefs.get(id) ?? { belt: null, quickbar: null, filter: null }; },
    async save(id, change) { prefs.set(id, { ...(prefs.get(id) ?? { belt: null, quickbar: null, filter: null }), ...change }); },
    async presets(id) { return [...of(id).values()].sort((a, b) => a.slot - b.slot).map((p) => structuredClone(p)); },
    async savePreset(id, p) { of(id).set(p.slot, structuredClone(p)); },
    async renamePreset(id, slot, name) { const p = of(id).get(slot); if (p) p.name = name; return !!p; },
    async deletePreset(id, slot) { return of(id).delete(slot); },
  };
}
