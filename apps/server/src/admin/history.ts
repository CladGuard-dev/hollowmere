/* What staff did, read back out of the audit log in words. */
import { skillKey } from '@hollowmere/shared';
import type { GameData } from '@hollowmere/game-data';

/** Actions on a person, logged against their account. Items given by /admin/grant are logged against the character. */
export const PERSON_ACTIONS = ['admin.ban', 'admin.unban', 'admin.role', 'staff.kick', 'staff.give', 'staff.take', 'staff.setlevel', 'staff.mute', 'staff.unmute', 'staff.warn', 'staff.rename', 'staff.move', 'staff.quest', 'staff.renown', 'staff.restore', 'staff.undo', 'staff.freeze', 'staff.unfreeze'];
export const STAFF_ACTIONS = [...PERSON_ACTIONS, 'admin.grant', 'staff.announce', 'staff.countdown', 'staff.event', 'staff.login_message', 'staff.chat_rules', 'staff.thread_lock', 'admin.forum.delete_post', 'admin.forum.delete_thread', 'admin.report.handle'];

export interface LogData { name?: string; item?: string; qty?: number; skill?: string; level?: number; hours?: number; reason?: string | null; role?: string; text?: string; from?: string | number; to?: string | number; place?: string; before?: number; after?: number; quest?: string; locked?: boolean; title?: string; body?: string; day?: string; slowSeconds?: number; words?: string[] }

const span = (hours: number) => (hours % 24 ? `${hours} hour${hours === 1 ? '' : 's'}` : `${hours / 24} day${hours === 24 ? '' : 's'}`);
const short = (s = '') => (s.length > 80 ? `${s.slice(0, 79)}…` : s);

export function describe(game: GameData, action: string, d: LogData): string {
  const item = () => game.itemMap.get(d.item ?? '')?.name ?? d.item ?? '';
  switch (action) {
    case 'staff.give': case 'admin.grant': return `Given ${d.qty} × ${item()}`;
    case 'staff.take': return `Took ${d.qty} × ${item()}${d.place ? ` from ${d.place} (had ${d.before}, now ${d.after})` : ''}`;
    case 'staff.restore': return `Put back ${d.qty} × ${item()} from the ${d.day} copy`;
    case 'staff.undo': return `Gave back ${d.qty} × ${item()} that had been taken`;
    case 'staff.freeze': return 'Account frozen';
    case 'staff.unfreeze': return 'Account unfrozen';
    case 'staff.countdown': return d.text ?? 'Restart warning';
    case 'staff.quest': return `${d.quest}: ${d.from} → ${d.to}`;
    case 'staff.renown': return `Renown ${d.from} → ${d.to}`;
    case 'staff.setlevel': return `${game.skills.find((s) => s.id === skillKey(String(d.skill)))?.name ?? d.skill} set to ${d.level}`;
    case 'admin.ban': return `Banned for ${span(d.hours!)}${d.reason ? `: ${d.reason}` : ''}`;
    case 'admin.unban': return 'Unbanned';
    case 'admin.role': return `Role changed to ${d.role}`;
    case 'staff.kick': return 'Kicked';
    case 'staff.mute': return `Muted for ${span(d.hours!)}`;
    case 'staff.unmute': return 'Unmuted';
    case 'staff.warn': return `Warned: ${short(d.text)}`;
    case 'staff.rename': return `Renamed from ${d.from} to ${d.to}`;
    case 'staff.move': return d.to === 'home' ? 'Sent home' : d.to === 'me' ? 'Brought to staff' : 'Staff went to them';
    case 'staff.announce': return `Announced: ${short(d.text)}`;
    case 'staff.event': return `Event: ${short(d.text)}`;
    case 'staff.login_message': return d.text ? `Login message: ${short(d.text)}` : 'Login message removed';
    case 'staff.chat_rules': return `Chat rules: slow mode ${d.slowSeconds ? `${d.slowSeconds}s` : 'off'}, ${d.words?.length ?? 0} blocked words`;
    case 'staff.thread_lock': return `${d.locked ? 'Locked' : 'Unlocked'} thread: ${short(d.title)}`;
    case 'admin.forum.delete_post': return `Deleted a post: ${short(d.body)}`;
    case 'admin.forum.delete_thread': return `Deleted thread: ${short(d.title)}`;
    case 'admin.report.handle': return `Handled a report: ${short(d.reason ?? '')}`;
    default: return action;
  }
}
