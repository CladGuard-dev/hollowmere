import { JEWEL_USES, baseKey, usesLeft, wornPct } from '@hollowmere/game-data';
import { BANK_SLOTS, INVENTORY_SLOTS, PRESET_NAME_MAX, levelForXp, RENOWN_AT } from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';
import { EQUIP_SLOTS, UTILITY_RING, utilityRing, ItemError, MAX_STACK, type Containers, type Stack } from './logic.js';

/** A saved loadout: what is worn, by equipment slot, and the pack, by pack slot. */
export interface Preset {
  slot: number;
  name: string;
  worn: (string | null)[];
  pack: [index: number, item: string, qty: number][];
}
export type Missing = [item: string, qty: number, why: string];

/** A name as typed, made safe to keep: no control or direction-override characters, bounded, never empty. */
export function presetName(raw: string | undefined, slot: number) {
  const clean = (raw ?? '').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...clean].slice(0, PRESET_NAME_MAX).join('').trim() || `Loadout ${slot + 1}`;
}

export function snapshot(c: Containers, slot: number, name: string): Preset {
  return { slot, name, worn: EQUIP_SLOTS.map((_, i) => c.equipment[i]?.item ?? null), pack: c.inventory.flatMap((s, i) => (s ? [[i, s.item, s.qty] as [number, string, number]] : [])) };
}

/**
 * Swaps to a loadout, in place: everything carried and worn goes to the bank, then what the loadout asks
 * for is taken back out. What cannot be had or worn is left in the bank and listed. It only ever moves
 * items between the three containers, and throws (before anything is written) rather than half-apply.
 */
export function applyPreset(data: GameData, c: Containers, xp: Record<string, number>, preset: Preset, renown = 0, open?: (item: string) => boolean): Missing[] {
  const def = (key: string) => data.itemMap.get(key);
  const missing = new Map<string, Missing>();
  const miss = (item: string, qty: number, why: string) => {
    const k = `${item}|${why}`, m = missing.get(k);
    if (m) m[1] += qty;
    else missing.set(k, [item, qty, why]);
  };

  // whatever it already holds stays where it is, even if the account has since lost places
  const room = Math.max(c.bankCap ?? BANK_SLOTS, c.bank.length);
  // The bank may be briefly over its size in here; it is checked once everything has settled.
  const bank = c.bank;
  const put = (s: Stack) => {
    if (!def(s.item)) throw new ItemError('unknown_item', 'Something you carry cannot be banked, so nothing was changed.');
    if (!Number.isInteger(s.qty) || s.qty <= 0) throw new ItemError('bad_quantity', 'Your pack holds something odd, so nothing was changed.');
    const b = bank.find((x) => x?.item === s.item);
    if (b) {
      if (b.qty + s.qty > MAX_STACK) throw new ItemError('stack_full', 'Your bank cannot hold any more of that. Nothing was changed.');
      b.qty += s.qty;
      return;
    }
    const gap = bank.indexOf(null);
    if (gap >= 0) bank[gap] = { item: s.item, qty: s.qty };
    else bank.push({ item: s.item, qty: s.qty });
  };
  /** Takes up to `qty` of an item out of the bank and says how many came. */
  const take = (key: string, qty: number) => {
    let got = 0;
    for (let i = 0; i < bank.length && got < qty; i++) {
      const b = bank[i];
      if (b?.item !== key) continue;
      const n = Math.min(b.qty, qty - got);
      b.qty -= n;
      got += n;
      if (b.qty === 0) bank[i] = null;
    }
    return got;
  };

  /** A loadout names a piece, not its count of uses or its wear: failing the very one, the best of the same. */
  const takeAlike = (key: string) => {
    const alike = bank.flatMap((b) => (b && baseKey(b.item) === baseKey(key) ? [b.item] : [])).sort((a, b) => (usesLeft(b) ?? 0) - (usesLeft(a) ?? 0) || wornPct(a) - wornPct(b))[0];
    return alike && take(alike, 1) ? alike : null;
  };

  for (const container of [c.equipment, c.inventory]) for (let i = 0; i < container.length; i++) {
    const s = container[i];
    if (!s) continue;
    put(s);
    container[i] = null;
  }

  let twoHanded = false;
  EQUIP_SLOTS.forEach((slot, i) => {
    const key = preset.worn[i];
    if (!key) return;
    const e = def(key)?.equip;
    if (!e || e.slot !== slot) return miss(key, 1, 'cannot be worn there');
    if (slot === 'offhand' && twoHanded) return miss(key, 1, 'your weapon needs both hands');
    const short = e.requires.find((r) => levelForXp(xp[r.skill] ?? 0) < r.level);
    if (short) return miss(key, 1, `needs ${short.skill[0]!.toUpperCase()}${short.skill.slice(1)} ${short.level}`);
    if (open && !open(key)) return miss(key, 1, 'needs the Charter');
    if (e.renown && renown < e.renown) return miss(key, 1, `needs ${e.renown} Renown`);
    if (i === UTILITY_RING && renown < RENOWN_AT.seasoned) return miss(key, 1, `the second ring takes ${RENOWN_AT.seasoned} Renown`);
    if (i === UTILITY_RING && baseKey(c.equipment[UTILITY_RING - 1]?.item ?? '') === baseKey(key)) return miss(key, 1, 'you cannot wear two the same');
    if (i === UTILITY_RING && !utilityRing(e)) return miss(key, 1, 'the utility hand takes no fighting ring');
    const got = take(key, 1) ? key : takeAlike(key);
    if (!got) return miss(key, 1, 'not in your bank');
    c.equipment[i] = { item: got, qty: 1 };
    if (slot === 'weapon' && e.twoHanded) twoHanded = true;
  });

  for (const [i, key, qty] of preset.pack) {
    if (!Number.isInteger(i) || i < 0 || i >= INVENTORY_SLOTS || c.inventory[i]) continue;
    const d = def(key);
    if (!d || !Number.isInteger(qty) || qty <= 0) { miss(key, 1, 'no longer exists'); continue; }
    // One stack per stackable item, as the pack always keeps them.
    if (d.stackable && c.inventory.some((s) => s?.item === key)) continue;
    const want = d.stackable ? Math.min(qty, MAX_STACK) : 1;
    let got = take(key, want), came = key;
    if (!got) {
      const alike = takeAlike(key);
      if (alike) (got = 1), (came = alike);
    }
    if (got) c.inventory[i] = { item: came, qty: got };
    if (got < want) miss(key, want - got, 'not in your bank');
  }

  // Anything left past the end of the bank moves into a gap; if there is none, the bank is full.
  for (let i = room; i < bank.length; i++) {
    const s = bank[i];
    if (!s) continue;
    const gap = bank.indexOf(null);
    if (gap < 0 || gap >= room) throw new ItemError('bank_full', 'Your bank is too full to swap. Nothing was changed.');
    bank[gap] = s;
    bank[i] = null;
  }
  bank.length = Math.min(bank.length, room);
  return [...missing.values()];
}
