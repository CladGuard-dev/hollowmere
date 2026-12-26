// Who may stand on Palehythe. One setting (PALEHYTHE_ACCESS) decides, and the server holds it on every way in:
// the boat, anything that moves a player (GameEngine.teleport) and logging in there.
import { inPalehythe } from '@hollowmere/world';

export type IslandAccess = 'staff' | 'members' | 'open';

/** What the ferrywoman says to those she will not take. No date is promised. */
export const ISLAND_CLOSED: Record<Exclude<IslandAccess, 'open'>, string> = {
  staff: 'The ferrywoman does not lift her oars. "Nobody crosses to Palehythe. The water has not said it will carry you."',
  members: 'The ferrywoman does not lift her oars. "I row for those who carry the Charter, and you carry none."',
};

export const mayLand = (access: IslandAccess, role: string, member: boolean) =>
  access === 'open' || role === 'admin' || role === 'moderator' || (access === 'members' && member);

export const onIsland = inPalehythe;
