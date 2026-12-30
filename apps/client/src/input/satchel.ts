/** What the pad finds in the pack: headings for the satchel, and the quick picks. Pure, so that it can be tested. */
export interface Def {
  value?: number; heal?: number; potion?: unknown; ammo?: unknown; feed?: unknown; treat?: unknown;
  equip?: { slot: string; style?: string; weaponType?: string; requires: { skill: string; level: number }[] };
}
export type Pack = readonly ({ id: string; n: number } | null)[];
type Look = (id: string) => Def | undefined;
type Level = (skill: string) => number;
export type Category = 'gear' | 'use' | 'ammo' | 'keys' | 'rest';
export type Reach = 'melee' | 'ranged' | 'magic' | 'shield';

export const isLantern = (id: string) => /lantern/.test(id) && !/torc/.test(id);
export const isWick = (id: string) => /_wick$/.test(id);

export function categoryOf(id: string, d: Def | undefined): Category {
  if (id.startsWith('spoil_key')) return 'keys';
  if (d?.ammo) return 'ammo';
  if (d?.equip) return 'gear';
  return d?.heal || d?.potion || d?.feed || d?.treat || isWick(id) || /_vial$/.test(id) && id !== 'glass_vial' ? 'use' : 'rest';
}

/** The pack slot of the food to eat: the smallest that fills you, or failing that the biggest there is. */
export function bestFood(inv: Pack, def: Look, missing: number) {
  let best = -1, heal = 0;
  inv.forEach((s, i) => {
    const h = (s && def(s.id)?.heal) || 0;
    if (!h) return;
    const better = best < 0 || (heal >= missing ? h >= missing && h < heal : h > heal);
    if (better) { best = i; heal = h; }
  });
  return best;
}

const can = (d: Def, level: Level) => d.equip!.requires.every((r) => level(r.skill) >= r.level);
const need = (d: Def) => Math.max(0, ...d.equip!.requires.map((r) => r.level));

/** The pack slot of the best weapon of a kind (a whip first, for melee) or the best shield, that you can use. */
export function bestOf(kind: Reach, inv: Pack, def: Look, level: Level) {
  let best = -1, score = -1;
  inv.forEach((s, i) => {
    if (!s) return;
    const d = def(s.id), e = d?.equip;
    if (!e || !can(d, level)) return;
    if (kind === 'shield' ? e.slot !== 'offhand' || isLantern(s.id) || e.style !== 'melee' : e.slot !== 'weapon' || (e.style ?? 'melee') !== kind) return;
    if (/^(axe|pickaxe)$/.test(e.weaponType ?? '')) return;
    const v = need(d) + (e.weaponType === 'whip' ? 1000 : 0);
    if (v > score) { best = i; score = v; }
  });
  return best;
}

/** The next weapon along from slot `from` that you can wield. What was in hand goes into the slot it came from, so stepping goes round them all. */
export function nextWeapon(inv: Pack, def: Look, level: Level, dir: 1 | -1, from = dir > 0 ? -1 : inv.length) {
  for (let k = 1; k <= inv.length; k++) {
    const i = (((from + dir * k) % inv.length) + inv.length) % inv.length, s = inv[i], d = s && def(s.id);
    if (d?.equip?.slot === 'weapon' && can(d, level)) return i;
  }
  return -1;
}

export const DEAR = 5000;
/** Whether letting go of this has to be held for: it is worth a lot, or you are marked and would not get it back. */
export const isRisky = (value: number, n: number, skull: string, oath: boolean) => value * n >= DEAR || skull !== 'NONE' || oath;
