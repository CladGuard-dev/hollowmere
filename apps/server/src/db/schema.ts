import { sql } from 'drizzle-orm';
import type { Look, LootFilter, SocialPrivacyMode } from '@hollowmere/shared';
import { WORLD_VERSION } from '@hollowmere/world';
import { doublePrecision, bigint, bigserial, boolean, check, index, integer, jsonb, pgEnum, pgTable, primaryKey, serial, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('account_role', ['player', 'moderator', 'admin']);
export const emailPurposeEnum = pgEnum('email_token_purpose', ['verify', 'reset']);
export const modeEnum = pgEnum('character_mode', ['wayfarer', 'lone_hearth', 'emberbound']);
export const containerEnum = pgEnum('item_container', ['inventory', 'bank', 'equipment', 'mount']);

export const accounts = pgTable('accounts', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  role: roleEnum('role').notNull().default('player'),
  failedLogins: integer('failed_logins').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  bannedUntil: timestamp('banned_until', { withTimezone: true }),
  /** Staff have stopped this account chatting and posting until then. */
  mutedUntil: timestamp('muted_until', { withTimezone: true }),
  /** A word from staff still to be shown: said when they next join, then cleared. */
  staffNotice: text('staff_notice'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('accounts_email_uq').on(sql`lower(${t.email})`),
  uniqueIndex('accounts_display_name_uq').on(sql`lower(${t.displayName})`),
]);

export const refreshTokens = pgTable('refresh_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: integer('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  familyId: uuid('family_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  replacedBy: uuid('replaced_by'),
  userAgent: text('user_agent'),
  ip: text('ip'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('refresh_tokens_hash_uq').on(t.tokenHash), index('refresh_tokens_family_idx').on(t.familyId), index('refresh_tokens_account_idx').on(t.accountId)]);

export const emailTokens = pgTable('email_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: integer('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  purpose: emailPurposeEnum('purpose').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('email_tokens_hash_uq').on(t.tokenHash), index('email_tokens_account_idx').on(t.accountId, t.purpose)]);

/** One character per account. `version` is bumped on every save for optimistic checks. */
export const characters = pgTable('characters', {
  /** Set by staff while an account is looked into: no trading, listing, buying or dropping. */
  frozen: boolean('frozen').notNull().default(false),
  id: serial('id').primaryKey(),
  accountId: integer('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  x: integer('x').notNull(),
  y: integer('y').notNull(),
  plane: integer('plane').notNull().default(0),
  hitpoints: integer('hitpoints').notNull().default(10),
  runEnergy: integer('run_energy').notNull().default(10_000),
  mode: modeEnum('mode').notNull().default('wayfarer'),
  /** The character's chosen appearance (creation screen), or null for the default look. */
  appearance: jsonb('appearance').$type<Look>(),
  /** Which map the saved position belongs to; new characters are always on the current one. */
  worldVersion: integer('world_version').notNull().default(1).$defaultFn(() => WORLD_VERSION),
  /** When an emberbound character's ember went out, if it has. */
  emberOutAt: timestamp('ember_out_at', { withTimezone: true }),
  version: integer('version').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('characters_account_uq').on(t.accountId), uniqueIndex('characters_name_uq').on(sql`lower(${t.name})`)]);

export const characterSkills = pgTable('character_skills', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  skill: text('skill').notNull(),
  xp: bigint('xp', { mode: 'number' }).notNull().default(0),
}, (t) => [primaryKey({ columns: [t.characterId, t.skill] }), index('character_skills_rank_idx').on(t.skill, t.xp.desc(), t.characterId), check('character_skills_xp_ck', sql`${t.xp} >= 0 AND ${t.xp} <= 50000000`)]);

/** Forum threads and posts. The author name is the poster's character name, snapshotted at post time. */
export const forumThreads = pgTable('forum_threads', {
  id: serial('id').primaryKey(),
  board: text('board').notNull(),
  authorId: integer('author_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  authorName: text('author_name').notNull(),
  title: text('title').notNull(),
  locked: boolean('locked').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('forum_threads_board_idx').on(t.board)]);

export const forumPosts = pgTable('forum_posts', {
  id: serial('id').primaryKey(),
  threadId: integer('thread_id').notNull().references(() => forumThreads.id, { onDelete: 'cascade' }),
  authorId: integer('author_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  authorName: text('author_name').notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('forum_posts_thread_idx').on(t.threadId)]);

/** Player reports waiting for staff: a forum post, or a player named with /report. The post and
 *  thread ids are deliberately not foreign keys, so deleting the post keeps the report. */
export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  kind: text('kind').$type<'post' | 'player'>().notNull(),
  reporterId: integer('reporter_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  targetId: integer('target_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  targetName: text('target_name').notNull(),
  postId: integer('post_id'),
  threadId: integer('thread_id'),
  excerpt: text('excerpt'),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** The one-tap reason chosen, or null for a typed one. */
  category: text('category'),
  note: text('note'),
  /** The target's recent public chat, from the server's own record at the moment of the report. */
  evidence: jsonb('evidence').$type<{ at: number; channel: 'local' | 'global' | 'missive'; text: string }[]>(),
  handledAt: timestamp('handled_at', { withTimezone: true }),
  handledBy: integer('handled_by').references(() => accounts.id, { onDelete: 'set null' }),
  handledByName: text('handled_by_name'),
  /** How soon the AI thinks staff should look, and why. Null until sorted; it decides nothing. */
  urgency: text('urgency').$type<'urgent' | 'soon' | 'low'>(),
  urgencyWhy: text('urgency_why'),
}, (t) => [index('reports_reporter_post_idx').on(t.reporterId, t.postId), index('reports_open_idx').on(t.id).where(sql`${t.handledAt} IS NULL`), index('reports_reporter_target_idx').on(t.reporterId, t.targetId)]);

/** Player-to-player listings on the Exchange board: items held in escrow
 *  until they sell or the seller takes the listing down. */
export const exchangeListings = pgTable('exchange_listings', {
  id: serial('id').primaryKey(),
  sellerId: integer('seller_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  sellerName: text('seller_name').notNull(),
  item: text('item').notNull(),
  qty: integer('qty').notNull(),
  price: integer('price').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('exchange_listings_seller_idx').on(t.sellerId), check('exchange_listings_qty_ck', sql`${t.qty} > 0`), check('exchange_listings_price_ck', sql`${t.price} > 0`)]);

/** The brokers' prices over time, for the website's charts: one row per item per hour, holding the
 *  latest quote of that hour and the dearest and cheapest asked in it. Pruned after 90 days. */
export const exchangePriceHistory = pgTable('exchange_price_history', {
  item: text('item').notNull(),
  hour: timestamp('hour', { withTimezone: true }).notNull(),
  ask: integer('ask').notNull(),
  bid: integer('bid').notNull(),
  askHigh: integer('ask_high').notNull(),
  askLow: integer('ask_low').notNull(),
  stock: integer('stock').notNull(),
}, (t) => [primaryKey({ columns: [t.item, t.hour] }), index('exchange_price_history_hour_idx').on(t.hour)]);

/** The last price each item traded at on the Exchange, per unit, and which way it went. */
export const exchangeLastTrade = pgTable('exchange_last_trade', {
  item: text('item').primaryKey(),
  price: integer('price').notNull(),
  via: text('via').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
});

/** Coins a seller has earned from the Exchange, waiting to be collected at the board. */
export const exchangeAccounts = pgTable('exchange_accounts', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  pending: bigint('pending', { mode: 'number' }).notNull().default(0),
}, (t) => [check('exchange_accounts_pending_ck', sql`${t.pending} >= 0`)]);

/** Every stack of items a character owns, in one table. A slot holds at most one stack. */
export const itemSlots = pgTable('item_slots', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  container: containerEnum('container').notNull(),
  slot: integer('slot').notNull(),
  itemKey: text('item_key').notNull(),
  qty: bigint('qty', { mode: 'number' }).notNull(),
}, (t) => [primaryKey({ columns: [t.characterId, t.container, t.slot] }), check('item_slots_qty_ck', sql`${t.qty} > 0 AND ${t.qty} <= 2147483647`), check('item_slots_slot_ck', sql`${t.slot} >= 0 AND ${t.slot} < 1200`)]);

/**
 * Where each character's things came from and went to, for the owner to look into. One line per character, item,
 * reason and other player in each hour; moves between pack, bank and worn are not changes. Kept 90 days.
 */
export const itemHistory = pgTable('item_history', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  itemKey: text('item_key').notNull(),
  delta: bigint('delta', { mode: 'number' }).notNull(),
  gain: boolean('gain').notNull(),
  reason: text('reason').notNull(),
  /** The account on the other side, or 0 when there was none. */
  otherAccountId: integer('other_account_id').notNull().default(0),
  hour: timestamp('hour', { withTimezone: true }).notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('item_history_line_uq').on(t.characterId, t.hour, t.itemKey, t.reason, t.otherAccountId, t.gain),
  index('item_history_character_idx').on(t.characterId, t.at),
  index('item_history_other_idx').on(t.otherAccountId, t.at),
  index('item_history_at_idx').on(t.at),
]);

/** One copy a day of what each character has (`ops/snapshots.ts`), read when staff put something back. */
export const characterSnapshots = pgTable('character_snapshots', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  day: text('day').notNull(),
  items: jsonb('items').$type<{ item: string; qty: number }[]>().notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.characterId, t.day] })]);

/** Lifetime counters the server keeps per character (kills, logs chopped, fires lit, renown, settlements seen…). */
export const characterCounters = pgTable('character_counters', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  value: bigint('value', { mode: 'number' }).notNull().default(0),
}, (t) => [primaryKey({ columns: [t.characterId, t.key] }), check('character_counters_value_ck', sql`${t.value} >= 0 AND ${t.value} <= 2000000000`)]);

/** Achievements the server has judged and unlocked for a character. */
export const characterAchievements = pgTable('character_achievements', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.characterId, t.key] })]);

/** Story quest position: current step, and the counter baseline the step started from. */
export const characterQuests = pgTable('character_quests', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  quest: text('quest').notNull(),
  step: integer('step').notNull().default(0),
  base: bigint('base', { mode: 'number' }).notNull().default(0),
  done: boolean('done').notNull().default(false),
});

/** One deed a character has taken on: the step they are on and the counter baseline it started from. Renown is the sum of the finished ones. */
export const characterDeeds = pgTable('character_deeds', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  deed: text('deed').notNull(),
  step: integer('step').notNull().default(0),
  base: bigint('base', { mode: 'number' }).notNull().default(0),
  done: boolean('done').notNull().default(false),
  completedAt: timestamp('completed_at', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.characterId, t.deed] })]);

/** Accounts that played before the 10-Renown gate existed: it never holds them back. */
/** One row, written when the 10-Renown gate first opens: everyone who had played by then has a pass. */
export const renownGate = pgTable('renown_gate', {
  id: integer('id').primaryKey(),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
});

export const renownGatePasses = pgTable('renown_gate_passes', {
  accountId: integer('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
});

/** One task-board slot: a rolled target against a lifetime counter, with its baseline and rewards. */
export const characterTasks = pgTable('character_tasks', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  slot: integer('slot').notNull(),
  stat: text('stat').notNull(),
  n: integer('n').notNull(),
  base: bigint('base', { mode: 'number' }).notNull().default(0),
  text: text('text').notNull(),
  coins: integer('coins').notNull(),
  xp: integer('xp').notNull(),
  skill: text('skill').notNull(),
  renown: integer('renown').notNull(),
}, (t) => [primaryKey({ columns: [t.characterId, t.slot] })]);

/** What a character has growing in each farming patch (patch = world tile index). Patches are per-player. */
export const characterPatches = pgTable('character_patches', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  patch: integer('patch').notNull(),
  crop: text('crop').notNull(),
  plantedAt: timestamp('planted_at', { withTimezone: true }).notNull(),
  readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.characterId, t.patch] })]);

/** Append-only record of staff actions and large wealth movements. Updates and deletes are blocked by a trigger. */
export const auditLog = pgTable('audit_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  actorAccountId: integer('actor_account_id'),
  action: text('action').notNull(),
  target: text('target'),
  data: jsonb('data'),
}, (t) => [index('audit_log_at_idx').on(t.at), index('audit_log_action_idx').on(t.action)]);

/** Client-supplied keys that make economic requests safe to retry. */
export const idempotencyKeys = pgTable('idempotency_keys', {
  key: text('key').primaryKey(),
  accountId: integer('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  response: jsonb('response'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Settings kept with a character. A missing row, or a NULL belt, means the full starter belt and default settings. */
export const characterPrefs = pgTable('character_prefs', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  belt: jsonb('belt').$type<string[]>(),
  quickbar: boolean('quickbar'),
  filter: jsonb('filter').$type<LootFilter>(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
/** Saved bank loadouts, up to five a character. They name items; they hold none. */
export const characterPresets = pgTable('character_presets', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  slot: smallint('slot').notNull(),
  name: text('name').notNull(),
  worn: jsonb('worn').$type<(string | null)[]>().notNull(),
  pack: jsonb('pack').$type<[number, string, number][]>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.characterId, t.slot] })]);
/** The Revel Hall's chest: what has been given away and not yet shared out. One row per kind of thing. */
export const revelChest = pgTable('revel_chest', {
  item: text('item_key').primaryKey(),
  qty: bigint('qty', { mode: 'number' }).notNull(),
}, (t) => [check('revel_chest_qty_ck', sql`${t.qty} > 0`)]);

/** Balloons in the air or on the floor: their contents, until somebody bursts them. */
export const revelBalloons = pgTable('revel_balloons', {
  id: serial('id').primaryKey(),
  contents: jsonb('contents').notNull(),
});

/** One row, locked by every change to the chest; also when the last party began. */
export const revelState = pgTable('revel_state', {
  id: integer('id').primaryKey(),
  lastPartyAt: timestamp('last_party_at', { withTimezone: true }),
});

/** The Solstice Fair: one row a character, for its quest, its Hearth Tokens and what it has switched on. */
export const fairPlayers = pgTable('fair_players', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  year: integer('year').notNull(),
  step: smallint('step').notNull().default(0),
  flags: integer('flags').notNull().default(0),
  hits: smallint('hits').notNull().default(0),
  tokens: integer('tokens').notNull().default(0),
  lampDue: boolean('lamp_due').notNull().default(false),
  doneYear: integer('done_year'),
  candy: boolean('candy').notNull().default(false),
}, (t) => [check('fair_players_tokens_ck', sql`${t.tokens} >= 0`)]);

/** A character's standing with the Warden Masters. */
export const characterWardenry = pgTable('character_wardenry', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  contract: jsonb('contract').$type<{ master: string; key: string; total: number; left: number }>(),
  marks: integer('marks').notNull().default(0),
  streak: integer('streak').notNull().default(0),
  done: integer('done').notNull().default(0),
  blocked: jsonb('blocked').$type<string[]>().notNull().default([]),
  perks: jsonb('perks').$type<string[]>().notNull().default([]),
  satchel: jsonb('satchel').$type<Record<string, number>>().notNull().default({}),
}, (t) => [check('character_wardenry_marks_ck', sql`${t.marks} >= 0`)]);

/** Magic a character carries between visits: the armed spell, Focus, sockets, and what is still burning or coated. */
export const characterMagic = pgTable('character_magic', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  spell: smallint('spell').notNull().default(0),
  focus: smallint('focus'),
  sigils: jsonb('sigils').$type<string[]>().notNull().default([]),
  wick: text('wick'),
  wickTicks: integer('wick_ticks').notNull().default(0),
  vial: text('vial'),
  vialTicks: integer('vial_ticks').notNull().default(0),
  homeReadyAt: timestamp('home_ready_at', { withTimezone: true }),
});

/** Things that were lying on the ground when the server stopped (see engine/worldStore.ts). Times are ticks left. */
export const savedGround = pgTable('saved_ground', {
  id: serial('id').primaryKey(),
  item: text('item').notNull(),
  qty: bigint('qty', { mode: 'number' }).notNull(),
  x: integer('x').notNull(),
  y: integer('y').notNull(),
  owner: integer('owner').notNull(),
  kept: integer('kept'),
  publicIn: integer('public_in'),
  goneIn: integer('gone_in').notNull(),
});

/** The brokers' shelves and price drift, and under '*fund' the tax not yet spent. */
export const brokerState = pgTable('broker_state', {
  item: text('item').primaryKey(),
  stock: bigint('stock', { mode: 'number' }).notNull(),
  drift: doublePrecision('drift').notNull(),
});

/** Goods offered in a trade that has not finished. They are in no pack, so this is what gets them home if the server dies. */
export const tradeHeld = pgTable('trade_held', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  itemKey: text('item_key').notNull(),
  qty: bigint('qty', { mode: 'number' }).notNull(),
}, (t) => [primaryKey({ name: 'trade_held_pk', columns: [t.characterId, t.itemKey] })]);

/** Settings staff change while the game runs, such as blocked words. */
export const staffSettings = pgTable('staff_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
});

/** Your Tale: the pages written for a character. `ai` says whether the words came from the AI. */
export const characterTales = pgTable('character_tales', {
  id: serial('id').primaryKey(),
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  ai: boolean('ai').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('character_tales_character_idx').on(t.characterId, t.id)]);

/** Things that happened to a character and are not yet on a page. Emptied as pages are written. */
export const characterTaleFacts = pgTable('character_tale_facts', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  subject: text('subject').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.characterId, t.kind, t.subject] })]);

/** Tamed beasts: who a character owns, which is ridden and which follows, and the mount's stamina (engine/beastStore.ts). */
export const characterBeasts = pgTable('character_beasts', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
});

/** What the town crier has cried. `key` makes each thing news once; the name is looked up when told. */
export const worldNews = pgTable('world_news', {
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(),
  key: text('key').notNull().unique(),
  subject: text('subject').notNull(),
  characterId: integer('character_id').references(() => characters.id, { onDelete: 'set null' }),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('world_news_at_idx').on(t.at)]);

/** Each day's errands and the reason told for each, the same for everyone. */
export const dailyErrands = pgTable('daily_errands', {
  day: text('day').notNull(),
  slot: integer('slot').notNull(),
  item: text('item').notNull(),
  home: text('home').notNull(),
  story: text('story').notNull(),
  ai: boolean('ai').notNull().default(false),
}, (t) => [primaryKey({ columns: [t.day, t.slot] })]);

/** The Charter, by the account: paid until when, and what the account had when the Charter opened. */
export const accountCharter = pgTable('account_charter', {
  accountId: integer('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  until: timestamp('until', { withTimezone: true }),
  kept: jsonb('kept').$type<Record<string, unknown>>(),
});

/** Every grant of Charter days, once each: `ref` names the payment, Writ or staff act that paid for it. */
export const charterGrants = pgTable('charter_grants', {
  ref: text('ref').primaryKey(),
  accountId: integer('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  days: integer('days').notNull(),
  source: text('source').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('charter_grants_account_idx').on(t.accountId)]);

/** One row, written when the Charter first opens and what each account keeps is noted. */
export const charterLaunch = pgTable('charter_launch', {
  id: integer('id').primaryKey(),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Money taken for the Charter. Kept after an account is deleted: it is the record of a sale. */
export const charterPurchases = pgTable('charter_purchases', {
  ref: text('ref').primaryKey(),
  accountId: integer('account_id').notNull(),
  product: text('product').notNull(),
  days: integer('days').notNull(),
  paymentIntent: text('payment_intent'),
  status: text('status').notNull().default('paid'),
  /** The money went back and what it bought could not be taken: no Writ dealing or buying until staff lift it. */
  short: boolean('short').notNull().default(false),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('charter_purchases_account_idx').on(t.accountId), index('charter_purchases_intent_idx').on(t.paymentIntent)]);

export const charterSubscriptions = pgTable('charter_subscriptions', {
  subscription: text('subscription').primaryKey(),
  accountId: integer('account_id').notNull(),
  customer: text('customer').notNull(),
  active: boolean('active').notNull().default(true),
}, (t) => [index('charter_subscriptions_account_idx').on(t.accountId)]);

/** What each Spoil Key holds (engine/lootKeyStore.ts). The key itself is an ordinary item, `spoil_key~<id>`. */
export const lootKeys = pgTable('loot_keys', {
  id: integer('id').primaryKey(),
  ownerId: integer('owner_character_id').notNull(),
  victimId: integer('victim_character_id').notNull(),
  items: jsonb('items').notNull(),
  value: bigint('value', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

/** The Phantom Vault (crucible/): one row for each character who is over the water in the Ashen Crucible. Their
 *  items never leave item_slots; the row records what they held and where to bring them back to. */
export const phantomVault = pgTable('phantom_vault', {
  characterId: integer('character_id').primaryKey().references(() => characters.id, { onDelete: 'cascade' }),
  snapshot: jsonb('snapshot').notNull().$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export const crucibleSettings = pgTable('crucible_settings', { key: text('key').primaryKey(), value: integer('value').notNull() });

/** Who holds each Deepwild site and what is in its vault (control/control.ts). */
export const controlSiteRows = pgTable('control_sites', { site: text('site').primaryKey(), holderId: integer('holder_id').references(() => accounts.id, { onDelete: 'set null' }), holderName: text('holder_name'), vault: integer('vault').notNull().default(0) });

/** A new arrival's first steps, with the time of each (engine/firstSteps.ts). Deleted after ninety days. */
export const firstSteps = pgTable('first_steps', {
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  mark: text('mark').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ name: 'first_steps_pk', columns: [t.characterId, t.mark] })]);

/** Gallows Run (gallows/): each rider's best time in each week, with the reins that rode it. */
export const gallowsRuns = pgTable('gallows_runs', {
  week: text('week').notNull(),
  version: integer('version').notNull(),
  characterId: integer('character_id').notNull().references(() => characters.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  ms: integer('ms').notNull(),
  mount: text('mount').notNull(),
  trail: text('trail').notNull(),
  reins: jsonb('reins').notNull().$type<[number, number, 0 | 1][]>(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.week, t.version, t.characterId] }), index('gallows_runs_board').on(t.week, t.version, t.ms)]);

/** Kinship Ledger settings (engine/social.ts). No row means the defaults. */
export const socialSettings = pgTable('social_settings', {
  accountId: integer('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  privacy: text('privacy').$type<SocialPrivacyMode>().notNull().default('ON'),
  splitChat: boolean('split_chat').notNull().default(true),
  shareLocation: boolean('share_location').notNull().default(false),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
});
/** Who is on whose Kinship Ledger ('kin') or Ward List ('ward'). One or the other, never both. Missives are not stored. */
export const socialLinks = pgTable('social_links', {
  accountId: integer('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  targetId: integer('target_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'kin' | 'ward'>().notNull(),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.accountId, t.targetId] }), index('social_links_target_idx').on(t.targetId)]);
