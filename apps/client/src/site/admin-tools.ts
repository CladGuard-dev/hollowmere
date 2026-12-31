/*
 * Every staff tool, in one list. The game shows the admin page itself, so a tool put on the page is in both.
 * test/admin-tools.test.js fails if a tool here has no screen or way in, or if the server can do something for
 * staff that no screen asks it to. Add a new tool here as well as its screen.
 */
export interface Tool {
  /** The address of its screen: #id, or #id-<account> for one that is about a player. */
  id: string;
  label: string;
  /** The lowest rank that sees it. The server checks this again on every call. */
  role: 'moderator' | 'admin';
  /** A tab along the bottom, a card under More, or a button on a player. */
  at: 'tab' | 'more' | 'player';
}

export const TOOLS: readonly Tool[] = [
  { id: 'today', label: 'Today', role: 'moderator', at: 'tab' },
  { id: 'players', label: 'Players', role: 'moderator', at: 'tab' },
  { id: 'chat', label: 'Chat', role: 'moderator', at: 'tab' },
  { id: 'world', label: 'World', role: 'admin', at: 'tab' },
  { id: 'reports', label: 'Reports', role: 'moderator', at: 'tab' },
  { id: 'errands', label: "Today's day work", role: 'moderator', at: 'more' },
  { id: 'newplayers', label: 'New players', role: 'admin', at: 'more' },
  { id: 'threads', label: 'Forum threads', role: 'moderator', at: 'more' },
  { id: 'log', label: 'Staff log', role: 'admin', at: 'more' },
  { id: 'things', label: 'Bag and bank', role: 'admin', at: 'player' },
  { id: 'quests', label: 'Quests and Renown', role: 'admin', at: 'player' },
  { id: 'history', label: 'Item and trade history', role: 'admin', at: 'player' },
  { id: 'restore', label: 'Put things back', role: 'admin', at: 'player' },
];

export const toolsFor = (role: string, at: Tool['at']) => TOOLS.filter((t) => t.at === at && (role === 'admin' || (role === 'moderator' && t.role === 'moderator')));
