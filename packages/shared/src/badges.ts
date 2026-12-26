/**
 * The mark staff carry in front of their name. The role always comes from the server; this is only how
 * it looks. Red "Admin" behind a gold shield and key, blue "Mod" behind a silver shield and chevron,
 * so the two differ in shape as well as colour. Those two colours belong to staff: use them for nothing else.
 */
export type StaffRole = 'moderator' | 'admin';

export interface Badge { word: string; colour: string; metal: string; rim: string; emblem: string }

export const BADGES: Readonly<Record<StaffRole, Badge>> = {
  admin: { word: 'Admin', colour: '#ff5347', metal: '#d9a834', rim: '#6b4a0c', emblem: 'M8 3.6a2.3 2.3 0 0 1 1 4.37V9h1.3v1.3H9v.8h1.3v1.3H7V7.97A2.3 2.3 0 0 1 8 3.6Zm0 1.5a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z' },
  moderator: { word: 'Mod', colour: '#69a5ff', metal: '#c3cbd4', rim: '#4a525c', emblem: 'M4.4 5.2 8 7.4l3.6-2.2v2.4L8 9.8 4.4 7.6ZM4.4 8.6 8 10.8l3.6-2.2v1.3L8 12.4 4.4 9.9Z' },
};

/** A heater shield in a 16 by 16 box, and the dark field inside its rim that the emblem is cut against. */
export const SHIELD = 'M2 1.5h12V8c0 3.4-2.4 5.6-6 7-3.6-1.4-6-3.6-6-7Z';

export const staffRole = (role: unknown): StaffRole | null => (role === 'admin' || role === 'moderator' ? role : null);

/** The badge as markup: symbol then word. Nothing a player typed goes into it. Empty for anyone else. */
export function badgeHTML(role: unknown): string {
  const r = staffRole(role);
  if (!r) return '';
  const b = BADGES[r];
  return `<span class="sbadge" style="color:${b.colour};font-weight:800;white-space:nowrap"><svg viewBox="0 0 16 16" width="1.1em" height="1.1em" aria-hidden="true" style="vertical-align:-.2em;margin-right:2px"><path d="${SHIELD}" fill="${b.metal}" stroke="${b.rim}" stroke-width="1.2"/><path d="${b.emblem}" fill="#1a1008" fill-rule="evenodd"/></svg>${b.word}</span> `;
}
