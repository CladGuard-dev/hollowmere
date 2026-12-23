import { beltSlots } from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';

/**
 * The belt as the tool checks see it: tool kind -> the item standing for it. Belt tools are not in any
 * container, so nothing can drop, sell, trade or bank them.
 */
export function beltTools(data: GameData, stored: readonly string[] | null): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (const s of beltSlots(stored)) if (data.itemMap.get(s.item)?.tool?.kind === s.kind) out.set(s.kind, s.item);
  return out;
}
