/**
 * The toolbelt: basic tools every character carries without using pack space. A slot is a use of a tool,
 * not an item of its own: `item` is the pack item it stands for and `kind` is what the server's tool checks
 * ask for. The awl and the shears are both the old needle and thread, so hide and cloth work need nothing new.
 * Axes, pickaxes, harpoons and better rods are tiered gear and stay items.
 */
export interface BeltSlot { id: string; name: string; item: string; kind: string; made: string; skill: string; use: string }

/** The eight slots of the panel and the quick bar, in number-key order. */
export const BELT_SLOTS: readonly BeltSlot[] = [
  { id: 'hammer', name: 'Smithing hammer', item: 'hammer', kind: 'hammer', made: 'Tin & Ash', skill: 'Smithing', use: 'Forges bars into gear at an anvil.' },
  { id: 'tongs', name: 'Forge tongs', item: 'tongs', kind: 'tongs', made: 'Iron & Leather', skill: 'Smithing', use: 'Holds the ore while you smelt at a furnace.' },
  { id: 'knife', name: 'Fletching knife', item: 'fletching_knife', kind: 'knife', made: 'Tin & Ash', skill: 'Fletching', use: 'Carves logs into shafts, bows and staves.' },
  { id: 'awl', name: 'Hide awl', item: 'needle', kind: 'needle', made: 'Iron & Leather', skill: 'Crafting', use: 'Stitches hide into armour.' },
  { id: 'shears', name: 'Tailoring shears', item: 'needle', kind: 'needle', made: 'Iron', skill: 'Crafting', use: 'Cuts and sews cloth.' },
  { id: 'chisel', name: 'Carving chisel', item: 'chisel', kind: 'chisel', made: 'Iron & Oak', skill: 'Crafting', use: 'Cuts blank orbs from rough gems.' },
  { id: 'tinderbox', name: 'Tinderbox', item: 'tinderbox', kind: 'tinderbox', made: 'Oak & Leather', skill: 'Firemaking', use: 'Lights logs from your pack.' },
  { id: 'sickle', name: 'Farming sickle', item: 'sickle', kind: 'sickle', made: 'Iron & Ash', skill: 'Farming', use: 'Reaps a ripe farming patch.' },
];
/** Carried on the belt too, but used by themselves when you fish: they have no key of their own. */
export const BELT_FISHING: readonly BeltSlot[] = [
  { id: 'net', name: 'Small net', item: 'small_net', kind: 'net', made: 'Starter kit', skill: 'Fishing', use: 'Catches minnows.' },
  { id: 'rod', name: 'Fishing rod', item: 'fishing_rod', kind: 'rod', made: 'Starter kit', skill: 'Fishing', use: 'Catches pike, gravecarp and sturgeon. A rod fletched from better logs catches faster.' },
];
export const BELT_ALL: readonly BeltSlot[] = [...BELT_SLOTS, ...BELT_FISHING];

/** The belt a character carries: `null` (never changed) is the full kit, as every character starts with. */
export const beltSlots = (stored: readonly string[] | null | undefined) => (stored ? BELT_ALL.filter((s) => stored.includes(s.id)) : [...BELT_ALL]);
