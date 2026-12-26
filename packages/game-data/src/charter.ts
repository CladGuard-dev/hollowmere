/**
 * Which content needs the Charter. Anything above the free level is found from its own level, so new content needs no
 * mark; the lists here are what John's Charter names outright, though its level would otherwise be free.
 */
import { CHARTER, isPatron, levelOpenTo, type Entitlement } from '@hollowmere/shared';

/**
 * What John's Charter names: the Sanctum's prizes (the Relicblades and the god armour), the cape of the last deed,
 * the best crossbow (his "Aether-Vane Arbalest") and the void whips (his "Voidlash", also above the free level).
 */
export const CHARTER_ITEMS: ReadonlySet<string> = new Set([
  'celestial_crossbow', 'riftfang_whip', 'stormrune_whip',
  'sun_relicblade', 'shadow_relicblade', 'storm_relicblade',
  'sun_forged_helm', 'sun_forged_platebody', 'sun_forged_platelegs',
  'dusk_woven_hood', 'dusk_woven_robe_top', 'dusk_woven_robe_bottoms', 'gale_step_boots',
  'chronicle_cape', 'chronicle_cape_trimmed',
]);

type Requires = readonly { skill: string; level: number }[];
interface ItemLike { key: string; members?: boolean | undefined; equip?: { requires?: Requires | undefined } | undefined }

/** Whether this account may train or use something asking these levels. */
export const levelsOpen = (e: Entitlement, requires: Requires, now = Date.now()) => requires.every((r) => r.level <= levelOpenTo(e, r.skill, now));

/** Whether this account may wear, eat or drink this. Holding, banking and selling are always open. */
export const itemOpen = (e: Entitlement, item: ItemLike, now = Date.now()) =>
  isPatron(e, now) || !!e.kept?.items.includes(item.key)
  || (!item.members && !CHARTER_ITEMS.has(item.key) && levelsOpen(e, item.equip?.requires ?? [], now));

/** E00 to E40. Every later errand, the tales and the sagas are the Charter's. */
export const isFreeDeed = (id: string) => /^E\d+$/.test(id) && Number(id.slice(1)) <= CHARTER.freeErrandMax;

export const deedOpen = (e: Entitlement, id: string, now = Date.now()) => isPatron(e, now) || isFreeDeed(id) || !!e.kept?.deeds.includes(id);
