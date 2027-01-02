import { PING_KINDS } from './commander.js';
import { z } from 'zod';
import { PROTOCOL_VERSION } from './constants.js';
import { PRESET_SLOTS_MAX, lootFilterSchema } from './prefs.js';
import { MISSIVE_MAX, SOCIAL_PRIVACY_MODES, type SocialStateConfig, type MissiveMessage } from './social.js';
import { WARBAND_KINDS, WARBAND_STANCES } from './warband.js';

/**
 * WebSocket protocol. Messages are JSON objects with a short type tag `t`.
 * Clients only send intents; the server decides every outcome.
 */
const tile = z.object({ x: z.number().int().min(0).max(4095), y: z.number().int().min(0).max(4095) });
const id = z.number().int().nonnegative().max(2 ** 31 - 1);
const seq = z.number().int().nonnegative().max(2 ** 31 - 1);
/** Weather the owner can bring on, and whether the sun is left to itself. */
export const WEATHERS = ['clear', 'rain', 'fog', 'storm', 'snow', 'bloodmoon'] as const;
export const SKIES = ['auto', 'day', 'night'] as const;
export type Weather = (typeof WEATHERS)[number];
export type Sky = (typeof SKIES)[number];
const colour = z.number().int().min(0).max(0xff_ff_ff);
/** A character's chosen appearance: body, skin, hair and tunic, from the creation screen. */
export const lookSchema = z.object({ female: z.boolean(), skin: colour, hair: colour, tunic: colour, hairStyle: z.number().int().min(0).max(3), beard: z.boolean() });
export type Look = z.infer<typeof lookSchema>;

export const ClientPacket = z.discriminatedUnion('t', [
  z.object({ t: z.literal('hello'), v: z.literal(PROTOCOL_VERSION), token: z.string().min(20).max(2048) }),
  z.object({ t: z.literal('ping'), seq }),
  z.object({ t: z.literal('move'), seq, to: tile, run: z.boolean() }),
  z.object({ t: z.literal('interact'), seq, objectId: id, option: z.number().int().min(0).max(9) }),
  /** Attack a monster, or (in the Deepwild) another player, by id. */
  z.object({ t: z.literal('attack'), seq, npcId: id }),
  /** Hold or ease Death Grip; swear or lift the Red Oath. */
  /** Empty a held site's vault. */
  z.object({ t: z.literal('ctl'), seq, a: z.literal('claim'), site: z.string().max(16) }),
  /** Commander Mode: the camp, a commander's orders on the war map, and leaving. */
  z.object({ t: z.literal('cmd'), seq, a: z.enum(['open', 'join', 'leave', 'forfeit', 'ping', 'ward', 'wall', 'shrine', 'barrage', 'beacon']), role: z.enum(['commander', 'fighter']).optional(), ping: z.enum(PING_KINDS).optional(), x: id.optional(), y: id.optional() }),
  z.object({ t: z.literal('dwset'), seq, grip: z.boolean().optional(), oath: z.boolean().optional() }),
  /** Which skill melee hits train: attack (accuracy), strength (damage) or defence. */
  /** Arm (or lower) the special attack of the Relicblade in your hands. */
  z.object({ t: z.literal('special'), seq }),
  /**
   * The Ashen Crucible. join/leave the skiff; forfeit; loot the container or pile on tile `n`; use a consumable;
   * swap to weapon `n`; heavy blow, interrupt, or arm the special; buy from the camp stall or mend worn gear.
   */
  z.object({ t: z.literal('cru'), seq, a: z.enum(['open', 'join', 'leave', 'forfeit', 'loot', 'use', 'swap', 'heavy', 'interrupt', 'special', 'buy', 'mend']), arg: z.string().max(40).optional(), n: z.number().int().min(0).max(10_000_000).optional() }),
  /**
   * The Long Night. join/leave the company at the Sexton; alone or begin to start; quit the chapel; take timber,
   * feed the fire or bar the door numbered `n`, raise the fallen player `n`; swap arms, special, bandage; buy `arg`.
   */
  z.object({ t: z.literal('vigil'), seq, a: z.enum(['open', 'join', 'leave', 'alone', 'begin', 'quit', 'take', 'feed', 'bar', 'raise', 'swap', 'special', 'bandage', 'buy']), arg: z.string().max(40).optional(), n: z.number().int().min(0).max(2_000_000_000).optional() }),
  /**
   * The Drowned Vault. join/leave the party forming; go down now; buy from the Reeve; below: search find `n`,
   * turn the sluice wheel, cut loose the heaviest thing, climb out, or give up.
   */
  z.object({ t: z.literal('vlt'), seq, a: z.enum(['open', 'join', 'leave', 'go', 'buy', 'loot', 'wheel', 'drop', 'climb', 'flee']), arg: z.string().max(40).optional(), n: z.number().int().min(0).max(10_000).optional() }),
  /** The Black Convoy: the camp, the crew's jobs, and what is done on the road. */
  z.object({ t: z.literal('cvy'), seq, a: z.enum(['open', 'join', 'leave', 'start', 'role', 'forfeit', 'mend', 'special', 'bandage', 'buy']), arg: z.string().max(40).optional() }),
  /**
   * Liar's Bones. open the table; sit; leave; deal (with `n` regulars); claim `n` dice showing face `f`; call
   * the last claim a lie; wear the prize `arg`.
   */
  z.object({ t: z.literal('bones'), seq, a: z.enum(['open', 'sit', 'leave', 'deal', 'bid', 'call', 'wear']), n: z.number().int().min(0).max(30).optional(), f: z.number().int().min(2).max(6).optional(), arg: z.string().max(20).optional() }),
  /** The Forge War: the muster (join a war, race the computer's yard, leave, buy), and on the island the station or load at tile `n`, a weapon swap or giving up. */
  /** Bastion defence: build the barricade, sound the war horn, or leave. */
  z.object({ t: z.literal('bst'), seq, a: z.enum(['open', 'enter', 'join', 'begin', 'mode', 'give', 'build', 'scavenge', 'horn', 'leave']), what: z.string().max(12).optional() }),
  /** Orders to your warband. `n` is the foe to attack; without it the server picks the nearest. */
  z.object({ t: z.literal('wb'), seq, a: z.enum(['attack', 'hold', 'follow', 'stance', 'flank', 'scatter', 'allin', 'call', 'dismiss', 'open', 'pick']), n: id.optional(), kinds: z.array(z.enum(WARBAND_KINDS)).max(5).optional() }),
  z.object({ t: z.literal('fw'), seq, a: z.enum(['open', 'join', 'rival', 'leave', 'forfeit', 'use', 'swap', 'buy']), arg: z.string().max(40).optional(), n: z.number().int().min(0).max(10_000_000).optional() }),
  z.object({ t: z.literal('style'), seq, style: z.enum(['attack', 'strength', 'defence']) }),
  z.object({ t: z.literal('item'), seq, slot: z.number().int().min(0).max(27), action: z.enum(['eat', 'equip', 'drop', 'light']) }),
  /** A Royal Writ in this pack slot: redeem it or send it to someone by name. With shards, make one. */
  z.object({ t: z.literal('writ'), seq, action: z.enum(['redeem', 'gift', 'craft']), slot: z.number().int().min(0).max(27), to: z.string().min(1).max(20).optional() }),
  z.object({ t: z.literal('teleport'), seq, to: z.string().min(1).max(40) }),
  z.object({ t: z.literal('unequip'), seq, slot: z.number().int().min(0).max(10) }),
  z.object({ t: z.literal('swap'), seq, from: z.number().int().min(0).max(27), to: z.number().int().min(0).max(27) }),
  z.object({ t: z.literal('bank'), seq, action: z.enum(['open', 'deposit', 'withdraw', 'deposit_all']), slot: z.number().int().min(0).max(1199).optional(), qty: z.union([z.number().int().min(1).max(2_147_483_647), z.literal('all')]).optional() }),
  z.object({ t: z.literal('pickup'), seq, groundId: id }),
  z.object({ t: z.literal('make'), seq, recipe: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40) }),
  /** Player-to-player trading: request/accept/decline, offer a pack slot, remove an offered stack, confirm or cancel. */
  z.object({ t: z.literal('trade'), seq, action: z.enum(['request', 'accept', 'decline', 'offer', 'remove', 'confirm', 'cancel']), target: id.optional(), slot: z.number().int().min(0).max(27).optional(), qty: z.number().int().min(1).max(2_147_483_647).optional(), index: z.number().int().min(0).max(27).optional(), rev: z.number().int().min(0).optional() }),
  /** Open a shop (at its anchor), or buy stock / sell a pack slot while one is open. */
  z.object({ t: z.literal('shop'), seq, action: z.enum(['open', 'buy', 'sell', 'give', 'hone']), coins: z.number().int().min(1).max(1_000_000_000).optional(), shop: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40).optional(), item: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40).optional(), slot: z.number().int().min(0).max(27).optional(), qty: z.number().int().min(1).max(10_000).optional() }),
  /** Player listings on the Exchange board: list a pack slot for sale, buy a listing, take a listing down, or collect sale coins. */
  z.object({ t: z.literal('market'), seq, action: z.enum(['list', 'buy', 'cancel', 'collect']), id: z.number().int().min(1).optional(), slot: z.number().int().min(0).max(27).optional(), qty: z.number().int().min(1).max(10_000).optional(), price: z.number().int().min(1).max(10_000_000).optional() }),
  z.object({ t: z.literal('plant'), seq, objectId: id, seed: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40) }),
  z.object({ t: z.literal('talk'), seq, npc: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40), home: z.string().max(60).optional() }),
  /** Speak to someone about a deed: take it on, or finish a step that is a conversation or a hand-over. With no id, only asks for the journal again. */
  /** Open Your Tale: asks for the pages, and for today's to be written if something has earned it. */
  z.object({ t: z.literal('tale'), seq }),
  /** Today's errands; with `hand`, that one is handed in. `day` is the list the player is looking at. */
  z.object({ t: z.literal('errands'), seq, hand: z.number().int().min(0).max(2).optional(), day: z.number().int().optional() }),
  /** Whether the town crier may say this character's name. */
  z.object({ t: z.literal('crier'), seq, quiet: z.boolean() }),
  z.object({ t: z.literal('deed'), seq, id: z.string().regex(/^[ETS]\d\d$/).optional() }),
  /** Renown rewards (renown.ts): name this spot home, or take the Elderspire shrine's lamp. */
  z.object({ t: z.literal('renown'), seq, action: z.enum(['home', 'lamp']) }),
  /** At an innkeeper's: a rest, a meal, a hearthstone or a tome (inn.ts). */
  /** Wear and repair, and putting a log on a fire. */
  z.object({ t: z.literal('care'), seq, a: z.enum(['repair', 'tend']), item: z.string().regex(/^[a-z][a-z0-9_]*~w[1-9]\d{0,2}$/).max(46).optional(), tile: z.number().int().nonnegative().optional() }),
  z.object({ t: z.literal('living'), seq, a: z.enum(['board', 'deliver', 'ride']), to: z.string().regex(/^[A-Za-z]+$/).max(20).optional() }),
  z.object({ t: z.literal('inn'), seq, action: z.enum(['rest', 'minnow', 'pike', 'hearthstone', 'tome']) }),
  z.object({ t: z.literal('taskswap'), seq, slot: z.number().int().min(0).max(2) }),
  /** The Revel Hall: give to the chest, pull the lever, burst a balloon, or take Barnaby's welcome. */
  z.object({ t: z.literal('revel'), seq, action: z.enum(['give', 'lever', 'burst', 'gift']), item: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40).optional(), qty: z.union([z.number().int().min(1).max(2_147_483_647), z.literal('all')]).optional(), id: id.optional() }),
  /** The Solstice Fair: tap something at the fair, buy at its stall, use a festive item, throw a snowball. */
  z.object({ t: z.literal('fair'), seq, action: z.enum(['tap', 'buy', 'use', 'throw', 'lamp']), key: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40).optional(), target: id.optional() }),
  /** Gallows Run (server/src/gallows/). `n` is the ride's step, `r` the reins (-4 hard left to 4 hard right), `j` a leap. */
  z.object({ t: z.literal('gal'), seq, a: z.enum(['open', 'start', 'rein', 'quit']), n: z.number().int().min(0).max(10_000).optional(), r: z.number().int().min(-4).max(4).optional(), j: z.boolean().optional(), trail: z.enum(['none', 'iron', 'silver', 'gold']).optional(), chase: z.enum(['best', 'mine', 'none']).optional() }),
  /** The beasts (engine/beasts.ts). `id` is an owned beast, `target` a wild one, `slot` a pack or saddlebag slot. */
  z.object({ t: z.literal('beast'), seq, act: z.enum(['open', 'throw', 'mount', 'dismount', 'summon', 'dismiss', 'ride', 'box', 'unbox', 'release', 'saddle', 'unsaddle', 'stow', 'take', 'fetch']), id: z.number().int().min(1).max(1_000_000).optional(), target: id.optional(), slot: z.number().int().min(0).max(27).optional() }),
  /** A Warden Master or the Bounty Ledger. */
  z.object({ t: z.literal('warden'), seq, act: z.enum(['open', 'take', 'cancel', 'skip', 'block', 'unblock', 'buy', 'stow', 'unstow', 'coat', 'claim', 'travel']), master: z.string().regex(/^[a-z_]+$/).max(20).optional(), key: z.string().regex(/^[a-z][a-z0-9_]*$/).max(40).optional() }),
  /** Ask a player beside you to pull a Revel Cracker, or answer such a request. */
  z.object({ t: z.literal('cracker'), seq, action: z.enum(['request', 'accept', 'decline']), target: id, key: z.enum(['revel_cracker', 'yule_cracker']).optional() }),
  /** Magic: arm an attack spell (`key` '0' is the free strike), cast a utility spell, use a sigil, wick or vial, or pry a sigil out. */
  z.object({ t: z.literal('magic'), seq, action: z.enum(['spell', 'cast', 'use', 'unsocket']), key: z.string().regex(/^[a-z0-9_]+$/).max(40).optional(), slot: z.number().int().min(0).max(27).optional(), target: id.optional() }),
  /** Perform an emote, or with no id ask which ones are open. Only sent once the server has said it knows emotes. */
  z.object({ t: z.literal('emote'), seq, id: z.string().regex(/^[A-Z_]+$/).max(40).optional() }),
  /** A word with a wanderer (wanderers.ts). */
  z.object({ t: z.literal('wanderer'), seq, target: id }),
  z.object({ t: z.literal('chat'), seq, channel: z.enum(['local', 'global']), text: z.string().min(1).max(120) }),
  /**
   * The Kinship Ledger, the Ward List and Missives (social.ts). `add` and `ward` take a name or an id; `send` takes
   * one of them and `text`; `read` marks what `id` sent as read; `set` changes the settings given.
   */
  z.object({ t: z.literal('social'), seq, a: z.enum(['open', 'add', 'remove', 'ward', 'unward', 'send', 'read', 'set']), id: id.optional(), name: z.string().min(1).max(20).optional(), text: z.string().min(1).max(MISSIVE_MAX).optional(), privacy: z.enum(SOCIAL_PRIVACY_MODES).optional(), splitChat: z.boolean().optional(), shareLocation: z.boolean().optional() }),
  /** Set the character's appearance (creation screen, or changing it later). Saved on the account. */
  z.object({ t: z.literal('appearance'), seq, look: lookSchema }),
  /** Loadouts, at a bank only: save what you wear and carry, swap to one, rename it or delete it. */
  z.object({ t: z.literal('preset'), seq, action: z.enum(['save', 'swap', 'rename', 'delete']), slot: z.number().int().min(0).max(PRESET_SLOTS_MAX - 1), name: z.string().max(60).optional() }),
  /** Settings kept with the character: the quick bar (on or off) and the ground loot filter. */
  z.object({ t: z.literal('prefs'), seq, quickbar: z.boolean().optional(), filter: lootFilterSchema.optional() }),
]);
export type ClientPacket = z.infer<typeof ClientPacket>;

const lastTrades = z.record(z.tuple([z.number().int(), z.enum(['bought', 'sold', 'board']), z.number().int()])).optional();

const coord = z.number().int();
/** A ride as the server has it (world/gallows.ts). */
const galRide = z.object({ n: z.number(), br: z.number(), s: z.number(), u: z.number(), v: z.number(), air: z.number(), rest: z.number(), trip: z.number(), boost: z.number(), leaps: z.number(), falls: z.number(), ms: z.number() });

export const ServerPacket = z.discriminatedUnion('t', [
  /** Your ledger and settings (social.ts). `ward` carries the names beside the ids; `added` is who has listed you and waits to be listed back. `history` only on joining. */
  z.object({ t: z.literal('social'), state: z.custom<Omit<SocialStateConfig, 'recentMissives'>>(), ward: z.array(z.tuple([id, z.string()])), added: z.array(z.tuple([id, z.string()])), realm: z.string(), history: z.custom<MissiveMessage[]>().optional() }),
  /** A Missive sent to you, or your own as delivered. */
  z.object({ t: z.literal('missive'), m: z.custom<MissiveMessage>() }),
  /** The wagonmaster's camp panel. */
  z.object({ t: z.literal('cvycamp'), open: z.boolean().optional(), queued: z.boolean(), count: z.number().int(), max: z.number().int(), countdown: z.number().int(), running: z.boolean(), role: z.enum(['warden', 'bowman', 'wright']), seals: z.number().int(), owned: z.array(z.string()) }),
  /** A run as one of its crew sees it. `on: false` sends them home. */
  z.object({ t: z.literal('cvy'), on: z.literal(false) }),
  z.object({
    t: z.literal('cvyrun'), role: z.enum(['warden', 'bowman', 'wright']), gear: z.array(z.string().nullable()),
    wagon: z.tuple([z.number(), z.number(), z.number()]), moving: z.boolean(), halt: z.string().nullable(),
    cargo: z.number().int(), wheels: z.array(z.number().int()), progress: z.number(), wave: z.number().int(), waves: z.number().int(), call: z.string().nullable(),
    hp: z.number().int(), maxHp: z.number().int(), downS: z.number().int(), bandages: z.number().int(), bandageS: z.number().int(), specialS: z.number().int(), braceS: z.number().int(),
    mending: z.boolean(), nearWagon: z.boolean(), crew: z.number().int(), secs: z.number().int(), fighting: z.array(z.number().int()),
  }),
  z.object({ t: z.literal('cvyend'), how: z.enum(['delivered', 'lost', 'forfeit', 'timeout']), cargo: z.number().int(), waves: z.number().int(), kills: z.number().int(), damage: z.number().int(), mended: z.number().int(), seconds: z.number().int(), seals: z.number().int() }),
  z.object({ t: z.literal('welcome'), v: z.number().int(), tickMs: z.number().int(), playerId: id, name: z.string(), x: coord, y: coord, energy: z.number().int(), worldSeed: z.number().int(), mode: z.enum(['wayfarer', 'lone_hearth', 'emberbound']).default('wayfarer'), role: z.enum(['player', 'moderator', 'admin']).default('player'), look: lookSchema.nullable().default(null), /** Which map the server holds: a client with another one must not play on it. */ worldHash: z.string().max(128).optional(), worldVersion: z.number().int().optional() }),
  z.object({ t: z.literal('pong'), seq, serverTick: z.number().int() }),
  z.object({ t: z.literal('error'), code: z.string(), message: z.string() }),
  /**
   * Sent every tick to every player. `you` is the player's own authoritative state.
   * `add` lists players entering view ([id, name, x, y]), `ents` moves of visible players ([id, x, y]), `gone` players leaving view.
   */
  z.object({
    t: z.literal('tick'),
    n: z.number().int(),
    you: z.tuple([coord, coord, z.number().int(), z.boolean()]),
    add: z.array(z.tuple([id, z.string(), coord, coord, lookSchema.nullable(), z.number().int().min(3).max(999)])),
    ents: z.array(z.tuple([id, coord, coord])),
    gone: z.array(id),
  }),
  /**
   * Wanderers in view (wanderers.ts), shaped as the player lists of `tick` are. A packet of its own, so that
   * the list of real players stays only that, and a tab from before them ignores it.
   */
  z.object({
    t: z.literal('wander'),
    add: z.array(z.tuple([id, z.string(), coord, coord, lookSchema.nullable(), z.number().int().min(3).max(999)])),
    ents: z.array(z.tuple([id, coord, coord])),
    gone: z.array(id),
  }),
  /** A player changed their appearance; rebuild their figure with this look. */
  z.object({ t: z.literal('look'), id, look: lookSchema }),
  /** A player's own beasts and what is on the mount. */
  z.object({ t: z.literal('beasts'), list: z.array(z.tuple([z.number().int(), z.string()])), mount: z.number().int().nullable(), companion: z.number().int().nullable(), mounted: z.boolean(), stamina: z.number().int(), saddle: z.string().nullable(), cargo: z.array(z.tuple([z.number().int(), z.string(), z.number().int()])), kennel: z.number().int(), fetch: z.boolean() }),
  /** What a player in view is riding and what follows them, by species id. */
  z.object({ t: z.literal('steed'), id, mount: z.string().nullable(), pet: z.string().nullable() }),
  /** A wild beast's Tame Window: open for `ticks` more, or shut at 0. */
  z.object({ t: z.literal('tamewindow'), npc: id, ticks: z.number().int(), caught: z.boolean().default(false) }),
  z.object({ t: z.literal('clevel'), id, lvl: z.number().int().min(3).max(999) }),
  /**
   * What a player in view is wearing: item keys by equipment slot. Sent when they come into view (if they
   * wear anything) and whenever it changes. A packet of its own, so that a client tab from before it
   * existed simply ignores it; widening the `add` tuple would have broken such a tab's tick.
   */
  z.object({ t: z.literal('gear'), id, eq: z.array(z.string().max(64).nullable()).length(11) }),
  /**
   * What a player is busy with, sent to them and to everyone who can see them when they get to work, change what
   * they are at, or stop (`skill` null). `tool` is the item doing the work, for the figure's hands; x, y is the
   * tree, rock, pool or fire. Its own packet for the same reason as `gear`.
   */
  z.object({ t: z.literal('work'), id, skill: z.string().max(20).nullable(), tool: z.string().max(64).nullable(), x: coord, y: coord }),
  /** One attempt at the work has just paid off, so the client can land the blow: the tree shakes, the rock chips. */
  z.object({ t: z.literal('worked'), id }),
  /** The emotes open to this character. */
  z.object({ t: z.literal('emotes'), open: z.array(z.string().max(40)).max(64) }),
  /** A player in view (or yourself) performs an emote. */
  z.object({ t: z.literal('emote'), id, emote: z.string().max(40) }),
  z.object({ t: z.literal('chat'), from: z.string(), channel: z.enum(['local', 'global', 'system']), text: z.string(), /** Set when the speaker is staff, from their account. */ staff: z.enum(['moderator', 'admin']).optional() }),
  /** A player in view (or you) is staff, or has stopped being: the badge in front of their name. */
  z.object({ t: z.literal('staff'), id, role: z.enum(['moderator', 'admin']).nullable() }),
  /** Full snapshot of the pack and worn items, sent after every change. */
  z.object({ t: z.literal('items'), inv: z.array(z.tuple([z.number().int(), z.string(), z.number().int()])), equip: z.array(z.tuple([z.number().int(), z.string()])) }),
  z.object({ t: z.literal('bank'), open: z.boolean().optional(), slots: z.array(z.tuple([z.number().int(), z.string(), z.number().int()])) }),
  /** Sent only while the Charter is on. `until` is when it runs out (0: never held). */
  z.object({ t: z.literal('charter'), free: z.boolean().optional(), until: z.number(), listingSlots: z.number().int(), bankSlots: z.number().int(),
    /** Whether anything is for sale (test mode), and whether this account pays monthly. */
    pay: z.boolean(), subscribed: z.boolean() }),
  /** A shop the player has opened: its stock as [item, price] pairs and the rate it buys pack items at. */
  z.object({ t: z.literal('notices'), here: z.string().nullable(), towns: z.array(z.object({ name: z.string(), rush: z.string().optional(), rushMs: z.number().int().optional(), alertMs: z.number().int().optional() })), order: z.object({ item: z.string(), qty: z.number().int(), coins: z.number().int(), done: z.boolean(), have: z.number().int() }).optional() }),
  z.object({ t: z.literal('exposure'), kind: z.enum(['dark', 'cold', 'mire']).nullable(), shielded: z.boolean() }),
  z.object({ t: z.literal('stop'), tile: z.number().int(), kind: z.enum(['wagon', 'ferry']), home: z.string(), line: z.string(), leavesMs: z.number().int(), dests: z.array(z.object({ to: z.string(), fare: z.number().int(), why: z.string().nullable() })), booked: z.string().optional() }),
  z.object({ t: z.literal('ride'), to: z.string().nullable(), kind: z.enum(['wagon', 'ferry']).optional(), leavesMs: z.number().int().optional(), fare: z.number().int().optional(), arrived: z.string().optional() }),
  /** Worn gear they have worked with, and what each would cost to put right now. */
  z.object({ t: z.literal('blaze'), list: z.array(z.tuple([z.number().int(), z.number().int()])) }),
  /** How many are at work round their hearth, themselves included; 0 when they are not. */
  z.object({ t: z.literal('hearth'), n: z.number().int() }),
  z.object({ t: z.literal('shop'), shop: z.string(), name: z.string(), stock: z.array(z.tuple([z.string(), z.number().int()])), buyRate: z.number(),
    /** Exchange only, where prices move with each unit: the cost of ten of each stocked item, and what each pack
     *  stack (keyed `item:qty`) would fetch for [one, the whole stack]. */
    quote: z.object({ buy10: z.record(z.number().int()), sell: z.record(z.tuple([z.number().int(), z.number().int()])) }).optional(),
    /** Exchange only: what things last traded at, as item -> [coins each, how, seconds ago]. */
    last: lastTrades,
    /** How much more, in goods' worth, merchants will pay in full today, and what share they pay now. */
    purse: z.object({ left: z.number().int(), share: z.number() }).optional(),
    /** Exchange only: coins given to the realm so far and the rank they have earned. */
    patron: z.object({ given: z.number().int(), rank: z.string().nullable(), next: z.number().int() }).optional(),
    /** Exchange only, with a great weapon in hand: what honing it costs and the minutes of edge left. */
    hone: z.object({ cost: z.number().int(), minutes: z.number().int() }).optional() }),
  /** The Exchange board: every open player listing and the viewer's own, as [id, item, qty, priceEach, sellerName], plus coins waiting to collect. */
  z.object({ t: z.literal('listings'), listings: z.array(z.tuple([z.number().int(), z.string(), z.number().int(), z.number().int(), z.string()])), mine: z.array(z.tuple([z.number().int(), z.string(), z.number().int(), z.number().int(), z.string()])), pending: z.number().int(), last: lastTrades }),
  z.object({ t: z.literal('skills'), xp: z.record(z.number().int()), hp: z.number().int() }),
  z.object({ t: z.literal('xp'), skill: z.string(), gained: z.number(), total: z.number().int() }),
  z.object({ t: z.literal('msg'), text: z.string(), kind: z.enum(['game', 'good', 'bad', 'level']) }),
  /** A border sentry has just turned this player back from that square. */
  z.object({ t: z.literal('sentry'), x: z.number().int(), y: z.number().int() }),
  /** Ground items entering ([id, item, qty, x, y]) and leaving this player's view. */
  z.object({ t: z.literal('ground'), add: z.array(z.tuple([id, z.string(), z.number().int(), coord, coord])), gone: z.array(id) }),
  /** World objects that changed: [tile index, state] where state is 'depleted', 'ready', 'fire' or 'none'. */
  z.object({ t: z.literal('objects'), changes: z.array(z.tuple([z.number().int(), z.enum(['depleted', 'ready', 'fire', 'none'])])) }),
  /** Monsters entering view ([id, kind, x, y, hp, maxHp]), moving ([id, x, y]) and leaving view or dying. */
  /** Your warband as it stands: [id, kind, x, y, hp, whole, state, the foe it is on (0 = none)]. Empty when it is gone. */
  z.object({
    t: z.literal('warband'), rest: z.number().int().optional(), world: z.boolean().optional(), stance: z.enum(WARBAND_STANCES), units: z.array(z.tuple([z.number().int(), z.string(), coord, coord, z.number().int(), z.number().int(), z.string(), z.number().int()])),
    /** The foe you have set them on (0 = none), and this tick's bolts and blows as [beast, foe]. */
    target: z.number().int(), blows: z.array(z.tuple([z.number().int(), z.number().int()])),
  }),
  z.object({ t: z.literal('bst'), on: z.boolean(), wave: z.number().int().optional(), waves: z.number().int().optional(), wait: z.number().int().optional(), left: z.number().int().optional(),
    hp: z.number().int().optional(), down: z.boolean().optional(), core: z.number().int().optional(), timber: z.number().int().optional(), iron: z.number().int().optional(), ash: z.number().int().optional(), wall: z.number().int().optional(), origin: z.tuple([z.number().int(), z.number().int()]).optional(),
    heroic: z.boolean().optional(), early: z.number().int().optional(),
    /** The three gates: [standing, most it can take, 1 = iron]. */
    walls: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).optional(),
    /** What stands on each pad, '' for nothing. */
    pads: z.array(z.string()).optional(),
    /** Mercenaries: [id, x, y, hp]. */
    guards: z.array(z.tuple([z.number().int(), coord, coord, z.number().int()])).optional(),
    /** The others of the company: [name, hp]. */
    mates: z.array(z.tuple([z.string(), z.number().int()])).optional(),
    /** Tower shots this tick: [pad, monster]. */
    zaps: z.array(z.tuple([z.number().int(), id])).optional(),
    /** What can be done where you stand: [what, name, note, 1 = can]. */
    near: z.array(z.tuple([z.string(), z.string(), z.string(), z.number().int()])).optional() }),
  /** Castellan Brannoc's panel: how many yards stand empty. */
  /** Someone else's warband near you: [id, kind, x, y, standing (0 = down)]. Empty when it has gone from view. */
  z.object({ t: z.literal('wbsee'), id: z.number().int(), units: z.array(z.tuple([z.number().int(), z.string(), coord, coord, z.number().int()])) }),
  /** Who may follow you: how many, who is chosen, your Companion level, and whether they are out. */
  z.object({ t: z.literal('wbroster'), open: z.boolean().optional(), cap: z.number().int(), level: z.number().int(), trial: z.boolean(), picked: z.array(z.string()), out: z.boolean() }),
  z.object({ t: z.literal('bstcamp'), open: z.boolean().optional(), free: z.number().int(), yards: z.number().int(), joined: z.boolean().optional(), company: z.array(z.string()).optional(), countdown: z.number().int().optional(), heroic: z.boolean().optional(), paid: z.number().int().optional() }),
  z.object({ t: z.literal('bstend'), how: z.enum(['held', 'core', 'quit']), waves: z.number().int(), kills: z.number().int(), core: z.number().int(), coins: z.number().int().optional(), xp: z.number().int().optional(), early: z.number().int().optional() }),
  z.object({ t: z.literal('npcs'), add: z.array(z.tuple([id, z.string(), coord, coord, z.number().int(), z.number().int()])), move: z.array(z.tuple([id, coord, coord])), gone: z.array(id) }),
  /** The weather and sky the owner has set, and any double XP or drops with the time left. */
  z.object({ t: z.literal('world'), weather: z.enum(WEATHERS), sky: z.enum(SKIES), xpMs: z.number().int().nonnegative(), dropsMs: z.number().int().nonnegative() }),
  /** The Ember Hour: whether the owner has it on, whether it is running, seconds to its start or end, and any call to hub. */
  z.object({ t: z.literal('ember'), on: z.boolean(), active: z.boolean(), startsIn: z.number().int().nonnegative(), endsIn: z.number().int().nonnegative(), newcomer: z.boolean(), label: z.string().optional(), call: z.string().optional() }),
  /** Damage seen this tick: [0 = monster | 1 = player, id, damage (0 = miss), hp left]. */
  z.object({ t: z.literal('hits'), list: z.array(z.tuple([z.union([z.literal(0), z.literal(1)]), id, z.number().int(), z.number().int()])) }),
  /** Stagger bars that moved this tick: [monster id, poise left, poise whole, ticks it reels for (0 = still standing)]. */
  z.object({ t: z.literal('poise'), list: z.array(z.tuple([id, z.number().int().nonnegative(), z.number().int().positive(), z.number().int().nonnegative()])) }),
  z.object({ t: z.literal('swings'), list: z.array(z.tuple([z.union([z.literal(0), z.literal(1)]), id, z.union([z.literal(0), z.literal(1)]), id])) }),
  /**
   * Projectiles fired this tick, for the client to draw: [from kind, from id, to kind, to id, look],
   * where kind is 0 = monster, 1 = player, and look is arrow, bolt, magic, fire, water, air or earth.
   */
  z.object({ t: z.literal('shots'), list: z.array(z.tuple([z.union([z.literal(0), z.literal(1)]), id, z.union([z.literal(0), z.literal(1)]), id, z.enum(['arrow', 'bolt', 'magic', 'fire', 'water', 'air', 'earth'])])) }),
  /** A trade with another player: both offers as [item, qty] lists and who has confirmed. */
  z.object({ t: z.literal('trade'), state: z.enum(['requested', 'open', 'done', 'cancelled', 'declined']), partner: z.string(), partnerId: id, you: z.array(z.tuple([z.string(), z.number().int()])), them: z.array(z.tuple([z.string(), z.number().int()])), youOk: z.boolean(), themOk: z.boolean(), rev: z.number().int().optional(), hold: z.number().int().optional() }),
  /** Server-judged achievements: every unlocked key and the player's Favour. Sent on join and on each unlock. */
  z.object({ t: z.literal('achievements'), unlocked: z.array(z.string()), favour: z.number().int() }),
  /** The deeds this character has taken on or finished, the Renown they add up to, and what the bank holds that a deed might ask for. */
  z.object({ t: z.literal('deeds'), /** Palehythe is closed to this player, so its quests are not listed. */ shut: z.boolean().optional(), renown: z.number().int(), bank: z.array(z.tuple([z.string(), z.number().int()])), list: z.array(z.object({ id: z.string(), step: z.number().int(), c: z.number().int(), done: z.boolean() })) }),
  /** Whether this account is past the new-account limits, and how far along it is (economy.ts). */
  /** What Renown has given this character: where home is, whether the week's lamp is waiting, and how the new-account gate reads today. */
  z.object({ t: z.literal('perks'), trusted: z.boolean(), home: z.string().nullable(), lampReady: z.boolean(), gate: z.object({ renown: z.number().int(), total: z.number().int() }) }),
  z.object({ t: z.literal('standing'), trusted: z.boolean(), renown: z.number().int(), total: z.number().int() }),
  z.object({ t: z.literal('patch'), objectId: id }),
  z.object({ t: z.literal('patches'), list: z.array(z.tuple([id, z.string(), z.number(), z.number()])) }),
  z.object({ t: z.literal('quests'), story: z.object({ name: z.string(), chapter: z.string(), text: z.string(), c: z.number().int(), n: z.number().int(), done: z.boolean(), talk: z.string().nullable(), lines: z.array(z.string()), need: z.array(z.object({ item: z.string(), qty: z.number().int() })).optional(), past: z.array(z.string()), court: z.object({ at: z.tuple([z.number().int(), z.number().int()]).nullable() }).optional() }).nullable(), tasks: z.array(z.object({ text: z.string(), c: z.number().int(), n: z.number().int(), coins: z.number().int(), xp: z.number().int(), skill: z.string(), favour: z.number().int() })), tasksDone: z.number().int(), favour: z.number().int() }),
  /** The player's own hitpoints after any change. */
  z.object({ t: z.literal('hp'), hp: z.number().int(), max: z.number().int() }),
  /** The Sanctum wards this player has lit, as tile indexes. */
  z.object({ t: z.literal('sanctum'), lit: z.array(z.number().int()) }),
  /** A guardian winds up: these tiles are struck when `ticks` have passed. */
  z.object({ t: z.literal('warn'), name: z.string().optional(), calm: z.boolean().optional(), npc: id, tiles: z.array(z.tuple([coord, coord])), ticks: z.number().int() }),
  /** The special attack of the weapon in hand (blade null: none), the energy for it, and whether it is armed. */
  z.object({ t: z.literal('spec'), blade: z.enum(['sun', 'shadow', 'storm', 'bonespine', 'blightthorn', 'riftfang', 'stormrune', 'pinning', 'sunder', 'lance']).nullable(), energy: z.number().int(), armed: z.boolean() }),
  /** A whip's special attack was let loose by player `by` on creature `npc`; `also` are the others it caught. */
  z.object({ t: z.literal('specfx'), kind: z.enum(['bonespine', 'blightthorn', 'riftfang', 'stormrune']), by: id, npc: id, also: z.array(id), player: z.boolean().optional() }),
  /** The player died and woke at (x, y). */
  z.object({ t: z.literal('died'), x: coord, y: coord, dropped: z.number().int() }),
  /** Sent when the player enters or leaves the Deepwild, and whenever their Deepwild level changes (0 outside). */
  z.object({ t: z.literal('zone'), danger: z.boolean(), name: z.string(), level: z.number().int().min(0).max(999) }),
  /** The places this character has set foot in, open to travel without the Magic level, and how long until it may again. */
  z.object({ t: z.literal('travel'), seen: z.array(z.string()), ms: z.number().int().min(0) }),
  /** The player's account mode changed (an emberbound ember went out). */
  z.object({ t: z.literal('mode'), mode: z.enum(['wayfarer', 'lone_hearth', 'emberbound']) }),
  /* The Revel Hall. Packets of their own, so a tab from before them ignores them. */
  /** What is in the chest as [item, qty]; `open` brings up the chest's or the lever's screen. */
  /** The Chronicle is finished: who finished it, and every quest they have done, for the closing scene. */
  z.object({ t: z.literal('tale'), title: z.string(), writing: z.boolean(), pages: z.array(z.object({ id: z.number().int(), body: z.string(), ai: z.boolean(), at: z.number() })) }),
  z.object({ t: z.literal('crier'), quiet: z.boolean() }),
  z.object({ t: z.literal('errands'), day: z.number(), list: z.array(z.object({ slot: z.number(), title: z.string(), story: z.string(), ai: z.boolean(), home: z.string(), item: z.string(), n: z.number(), have: z.number(), coins: z.number(), xp: z.number(), skill: z.string(), done: z.boolean() })) }),
  z.object({ t: z.literal('finale'), name: z.string(), deeds: z.array(z.string()) }),
  z.object({ t: z.literal('revelChest'), open: z.enum(['chest', 'lever']).optional(), items: z.array(z.tuple([z.string(), z.number().int()])), value: z.number(), min: z.number().int() }),
  /** How the party stands. `ms` is what is left of a countdown, or of the wait before the next party may start. */
  z.object({ t: z.literal('revelState'), phase: z.enum(['idle', 'countdown', 'party']), ms: z.number().int().min(0), by: z.string() }),
  /**
   * Balloons appearing as [id, x, y, golden, colour, ticks since it appeared] and gone as [id, who burst it, or
   * '' if it went by itself]. `reset` means forget any held before.
   */
  z.object({ t: z.literal('balloons'), reset: z.boolean().optional(), add: z.array(z.tuple([id, coord, coord, z.boolean(), z.number().int(), z.number().int()])), pop: z.array(z.tuple([id, z.string()])) }),
  /** The fair as this player has it. `open` false means take it all down. */
  z.object({ t: z.literal('fair'), open: z.boolean(), step: z.number().int(), tokens: z.number().int(), lamp: z.boolean(), done: z.boolean(), candy: z.boolean(), hits: z.number().int(), warm: z.number().int(), cider: z.number().int(), wick: z.number().int(), imps: z.array(z.tuple([z.number().int(), coord, coord])) }),
  /** Somebody at the fair speaks, and perhaps opens a screen. */
  z.object({ t: z.literal('fairTalk'), who: z.string(), lines: z.array(z.string()), show: z.enum(['stall', 'lamp', 'finale']).optional() }),
  /** A snowball thrown within sight. */
  z.object({ t: z.literal('snowball'), from: id, x: coord, y: coord, hit: z.boolean() }),
  /** A cracker: a request to pull one, a refusal, or the snap, seen by everyone near. */
  z.object({ t: z.literal('cracker'), state: z.enum(['requested', 'declined', 'snap']), from: z.string(), fromId: id, toId: id, winnerId: id.optional(), crown: z.string().optional() }),
  z.object({ t: z.literal('kick'), reason: z.string() }),
  /** Magic as this player has it. Times are milliseconds left; `spell` is the armed tier, 0 for none. */
  z.object({ t: z.literal('magic'), spell: z.number().int(), focus: z.number().int(), max: z.number().int(), sigils: z.array(z.string()), wick: z.string().nullable(), wickMs: z.number().int(), vial: z.string().nullable(), vialMs: z.number().int(), ward: z.number().int(), linkMs: z.number().int(), homeMs: z.number().int(), recall: z.boolean(), /** What still stands between this player and each utility spell's Renown or deed lock. */ gates: z.record(z.string()) }),
  /*
   * Everything below is additive: a tab from before it existed cannot parse these and drops them.
   * `belt` also tells a new client that this server understands `preset` and `prefs`.
   */
  /** The belt slot ids this character carries (see BELT_ALL). */
  z.object({ t: z.literal('belt'), slots: z.array(z.string().max(20)).max(20) }),
  z.object({ t: z.literal('prefs'), quickbar: z.boolean().nullable(), filter: lootFilterSchema.nullable() }),
  /** Every saved loadout. After a swap, `swapped` is its slot and `missing` lists [item, how many, why] left out. */
  z.object({
    t: z.literal('presets'),
    list: z.array(z.object({ slot: z.number().int(), name: z.string(), worn: z.array(z.string().nullable()), pack: z.array(z.tuple([z.number().int(), z.string(), z.number().int()])) })),
    swapped: z.number().int().optional(),
    missing: z.array(z.tuple([z.string(), z.number().int(), z.string()])).optional(),
  }),
  /** Ground items (ids in the `ground` packet that follows) that are your own: dropped, fallen or overflowed. Never filtered. */
  z.object({ t: z.literal('kept'), ids: z.array(id) }),
  /** Draughts at work, as [effect, amount, seconds left]. The whole list each time. */
  /** How the character stands with the Warden Masters. `open` asks the client to show that master. */
  z.object({ t: z.literal('warden'), open: z.string().optional(), marks: z.number().int(), streak: z.number().int(), done: z.number().int(), renown: z.number().int(), blocked: z.array(z.string()), perks: z.array(z.string()), contract: z.object({ master: z.string(), key: z.string(), left: z.number().int(), total: z.number().int(), at: z.tuple([coord, coord]).nullable() }).nullable(), refusals: z.array(z.tuple([z.string(), z.string()])), satchel: z.array(z.tuple([z.string(), z.number().int()])) }),
  /** How the Deepwild has this player. Seconds are what is left; `tier` 0 is outside. */
  z.object({ t: z.literal('dw'), tier: z.number().int().min(0).max(5), multi: z.boolean(), min: z.number().int(), max: z.number().int(), skull: z.enum(['NONE', 'SKULLED', 'RED_SKULLED']), skullS: z.number().int(), wardS: z.number().int(), fight: z.boolean(), grip: z.boolean(), grit: z.number().int(), oath: z.boolean(), channelS: z.number().int(), hot: z.string() , vein: z.tuple([z.number().int(), z.number().int()]).optional(), safe: z.boolean().optional()}),
  /** The mark another player in view wears. */
  z.object({ t: z.literal('skull'), id, state: z.enum(['NONE', 'SKULLED', 'RED_SKULLED']), safe: z.boolean().optional() }),
  /** A root, slow or heavy blow taken from another player, for everyone who can see them; 'free' ends it. */
  z.object({ t: z.literal('snare'), id, kind: z.enum(['root', 'slow', 'stagger', 'free']), ms: z.number().int().min(0) }),
  /** A Deepwild call. `bounty` ones and the `value` estimate are what streamer mode hides. */
  /** The Deepwild's sites: [key, x, y, holder, capture 0-100, who is taking it, contested, vault, yours]; and the wagon [x, y, health 0-100]. */
  z.object({ t: z.literal('cmdcamp'), open: z.boolean().optional(), queued: z.enum(['commander', 'fighter']).nullable(), commanders: z.number().int(), fighters: z.number().int(), countdown: z.number().int(), busy: z.boolean() }),
  /** A squad member's whole view of a match, a tick at a time. Only what their squad can see is in it. */
  z.object({
    t: z.literal('cmd'), on: z.boolean(), role: z.enum(['commander', 'fighter']).optional(), team: z.number().int().optional(), secs: z.number().int().optional(), essence: z.number().int().optional(), hp: z.number().int().optional(), cool: z.number().int().optional(),
    /** [x, y, hp, 1 if yours, 0 player | 1 sworn | 2 hound, name] */
    units: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int(), z.number().int(), z.number().int(), z.string()])).optional(),
    /** [id, ability, x, y, hp in hundredths, 1 if yours] */
    things: z.array(z.tuple([z.number().int(), z.string(), z.number().int(), z.number().int(), z.number().int(), z.number().int()])).optional(),
    pings: z.array(z.tuple([z.enum(PING_KINDS), z.number().int(), z.number().int()])).optional(),
    /** [x, y, ticks until it lands] */
    barrages: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).optional(),
    /** [x, y, how far] for each thing of yours that sees. */
    sight: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).optional(),
    caches: z.array(z.tuple([z.number().int(), z.number().int()])).optional(),
    /** Enemy figures you may strike, by their ids as creatures or players. */
    foes: z.array(z.number().int()).optional(),
    down: z.number().int().optional(), foeDown: z.number().int().optional(),
  }),
  z.object({ t: z.literal('cmdend'), won: z.boolean(), draw: z.boolean(), kills: z.number().int(), seconds: z.number().int(), marks: z.number().int(), sworn: z.boolean() }),
  z.object({ t: z.literal('ctl'), sites: z.array(z.tuple([z.string(), coord, coord, z.string(), z.number(), z.string(), z.number(), z.number().int(), z.number()])), wagon: z.tuple([coord, coord, z.number()]).optional() }),
  z.object({ t: z.literal('dwcall'), text: z.string(), value: z.number().optional(), bounty: z.boolean().optional() }),
  /** The staging camp panel. `open` asks the client to show it; `match` says whether a crossing is under way. */
  z.object({ t: z.literal('crucamp'), open: z.boolean().optional(), queued: z.boolean(), count: z.number().int(), min: z.number().int(), early: z.number().int(), max: z.number().int(), countdown: z.number().int(), match: z.boolean(), marks: z.number().int(), owned: z.array(z.string()), tokens: z.number().int() }),
  /** A player in the Crucible, as they are now; `on` false when they are back. Seconds are what is left. */
  z.object({ t: z.literal('cru'), on: z.boolean(), state: z.enum(['STAGING', 'DROPPING', 'ACTIVE', 'SHRINKING', 'FINISHED']).optional(), phase: z.number().int().min(1).max(5).optional(), secs: z.number().int().optional(),
    ring: z.tuple([z.number(), z.number(), z.number()]).optional(), next: z.tuple([z.number(), z.number(), z.number()]).nullable().optional(),
    alive: z.number().int().optional(), total: z.number().int().optional(), kills: z.number().int().optional(), hp: z.number().int().optional(), energy: z.number().int().optional(), armed: z.boolean().optional(),
    weapons: z.array(z.tuple([z.string(), z.number().int().nullable()])).optional(), held: z.number().int().optional(), worn: z.array(z.string()).optional(), cons: z.record(z.number().int()).optional(), dips: z.number().int().optional(),
    outside: z.boolean().optional(), wardS: z.number().int().optional(), heavyS: z.number().int().optional(), breakS: z.number().int().optional(), casting: z.number().int().optional(), warn: z.string().nullable().optional() }),
  /** What lies in the arena: containers already emptied (by tile) and the packs of the fallen. */
  z.object({ t: z.literal('crumap'), opened: z.array(z.number().int()), piles: z.array(z.number().int()) }),
  /** The Chronicle Moment: how a match went for this player. */
  z.object({ t: z.literal('cruend'), rank: z.number().int(), total: z.number().int(), kills: z.number().int(), damage: z.number().int(), seconds: z.number().int(), weapon: z.string(), marks: z.number().int(), how: z.enum(['victory', 'eliminated', 'forfeit', 'timeout']), by: z.string().nullable() }),
  /** Sexton Morrow's panel. `open` asks the client to show it. */
  z.object({ t: z.literal('vigilcamp'), open: z.boolean().optional(), joined: z.boolean(), company: z.array(z.string()), countdown: z.number().int(), full: z.boolean(), marks: z.number().int(), best: z.number().int(), dawns: z.number().int(), owned: z.array(z.string()) }),
  /** A player in the chapel, as things stand; `on` false when they are back. Seconds are what is left. */
  z.object({ t: z.literal('vigil'), on: z.boolean(), dawn: z.boolean().optional(), wave: z.number().int().optional(), lull: z.number().int().optional(), left: z.number().int().optional(),
    hp: z.number().int().optional(), timber: z.number().int().optional(), bow: z.boolean().optional(), specialS: z.number().int().optional(), bandages: z.number().int().optional(), down: z.boolean().optional(), kills: z.number().int().optional(),
    fires: z.array(z.number().int()).optional(), doors: z.array(z.number().int()).optional(), dark: z.number().int().optional(),
    fallen: z.array(z.tuple([z.number().int(), z.string()])).optional(), origin: z.tuple([z.number().int(), z.number().int()]).optional() }),
  /** How the night went for this player. */
  z.object({ t: z.literal('vigilend'), how: z.enum(['dawn', 'fallen', 'dark', 'quit']), waves: z.number().int(), kills: z.number().int(), fed: z.number().int(), barred: z.number().int(), raised: z.number().int(), fires: z.number().int(), marks: z.number().int() }),
  /** The Reeve's panel. `open` asks the client to show it; `party` is who is waiting; `free` is how many tombs are empty. */
  z.object({ t: z.literal('vltcamp'), open: z.boolean().optional(), queued: z.boolean(), party: z.array(z.string()), countdown: z.number().int(), free: z.number().int(), marks: z.number().int(), owned: z.array(z.string()) }),
  /** A player below, as they are now; `on` false when they are up. */
  z.object({ t: z.literal('vlt'), on: z.boolean(), secs: z.number().int().optional(), level: z.number().optional(), breath: z.number().optional(), haul: z.array(z.string()).optional(), marks: z.number().int().optional(), load: z.number().int().optional(), held: z.number().int().optional() }),
  /** The tomb as it lies: which it is, the fallen doorways (tiles), what is left as [number, tile, kind], and the wheel. */
  z.object({ t: z.literal('vltmap'), tomb: z.number().int(), shut: z.array(z.number().int()), finds: z.array(z.tuple([z.number().int(), z.number().int(), z.string()])), wheel: z.number().int(), wheelTurned: z.boolean() }),
  /** How a descent ended. */
  z.object({ t: z.literal('vltend'), how: z.enum(['escaped', 'drowned', 'fled']), marks: z.number().int(), found: z.array(z.string()), deepest: z.number().int(), seconds: z.number().int() }),
  /**
   * The Liar's Bones table as this player may see it. Only their own dice are ever in `mine`; other cups'
   * dice travel in `reveal`, once a claim has been called.
   */
  z.object({
    t: z.literal('bones'), open: z.boolean().optional(), points: z.number().int(), wins: z.number().int(), dice: z.string(), title: z.string(),
    /** 'idle': not seated; `seats` then lists whoever is waiting to be dealt in. */
    phase: z.enum(['idle', 'gather', 'turn', 'reveal', 'over']),
    seats: z.array(z.object({ name: z.string(), regular: z.boolean(), count: z.number().int(), title: z.string(), dice: z.string(), gone: z.boolean() })),
    me: z.number().int(), mine: z.array(z.number().int()), turn: z.number().int(), secs: z.number().int(),
    bid: z.object({ q: z.number().int(), f: z.number().int(), seat: z.number().int() }).nullable(),
    log: z.array(z.string()),
    reveal: z.object({ cups: z.array(z.array(z.number().int())), q: z.number().int(), f: z.number().int(), count: z.number().int(), bidder: z.number().int(), caller: z.number().int(), loser: z.number().int() }).nullable(),
    result: z.object({ won: z.boolean(), place: z.number().int(), total: z.number().int(), caught: z.number().int(), points: z.number().int() }).nullable(),
    /** A game is being dealt elsewhere in the room, or a table is waiting: how many sit at it. */
    waiting: z.number().int(),
  }),
  /** The muster panel at Forgemaster Ulla. */
  z.object({ t: z.literal('fwcamp'), open: z.boolean().optional(), queued: z.enum(['war', 'rival']).nullable(), war: z.number().int(), rival: z.number().int(), min: z.number().int(), countdown: z.number().int(), busy: z.boolean(), marks: z.number().int(), owned: z.array(z.string()) }),
  /** A player on the island, as they and both yards stand now; `on` false when they are home. */
  z.object({ t: z.literal('fw'), on: z.boolean(), side: z.union([z.literal(0), z.literal(1)]).optional(), rival: z.boolean().optional(), horn: z.number().int().optional(), secs: z.number().int().optional(),
    hp: z.number().int().optional(), down: z.number().int().optional(), weapon: z.enum(['blade', 'crossbow']).optional(), carry: z.record(z.number().int()).optional(), job: z.tuple([z.string(), z.number().int(), z.number().int()]).nullable().optional(),
    yards: z.array(z.object({ timber: z.number().int(), fittings: z.number().int(), needT: z.number().int(), needF: z.number().int(), shotBars: z.number().int(), loaded: z.boolean(), struck: z.number().int(), wind: z.number().int() })).optional(),
    crews: z.array(z.tuple([id, z.union([z.literal(0), z.literal(1)])])).optional(),
    /** Who is at work: id, what at (a station, or 'wind' or 'wreck'), and the tile of the thing. */
    jobs: z.array(z.tuple([id, z.string().max(12), z.number().int()])).optional() }),
  /** Something to be seen and heard on the island: a shot loosed or landing, a gate falling, an engine raised or wrecked, a seam spent. */
  z.object({ t: z.literal('fwfx'), k: z.enum(['shot', 'strike', 'fall', 'built', 'wreck', 'spent']), side: z.union([z.literal(0), z.literal(1)]).optional(), ticks: z.number().int().optional(), n: z.number().int().optional(), tile: z.number().int().optional() }),
  z.object({ t: z.literal('fwpiles'), tiles: z.array(z.number().int()) }),
  /** How a race went for this player. */
  z.object({ t: z.literal('fwend'), result: z.enum(['won', 'lost', 'drawn', 'left']), how: z.enum(['gate', 'time', 'forfeit']), rival: z.boolean(), side: z.union([z.literal(0), z.literal(1)]), seconds: z.number().int(), struck: z.tuple([z.number().int(), z.number().int()]), rows: z.array(z.tuple([z.string(), z.number().int()])), marks: z.number().int() }),
  z.object({ t: z.literal('boosts'), list: z.array(z.tuple([z.string(), z.number().int(), z.number().int()])) }),
  /** Gallows Run: the Steward's board, the start of a ride, where the server has it, and how it ended. */
  z.object({ t: z.literal('galcamp'), open: z.boolean().optional(), week: z.string(), medal: z.number().int(), mount: z.string(), own: z.boolean(), riding: z.number().int(),
    board: z.array(z.object({ name: z.string(), ms: z.number().int(), medal: z.number().int(), you: z.boolean() })), mine: z.object({ ms: z.number().int(), rank: z.number().int() }).nullable() }),
  z.object({ t: z.literal('galgo'), countdown: z.number().int(), mount: z.string(), trail: z.enum(['none', 'iron', 'silver', 'gold']),
    ghost: z.object({ name: z.string(), ms: z.number().int(), mount: z.string(), trail: z.enum(['none', 'iron', 'silver', 'gold']), reins: z.array(z.tuple([z.number(), z.number(), z.union([z.literal(0), z.literal(1)])])) }).nullable() }),
  z.object({ t: z.literal('galsync'), ride: galRide }),
  z.object({ t: z.literal('galoff') }),
  z.object({ t: z.literal('galend'), how: z.enum(['finish', 'quit', 'timeout']), ms: z.number().int(), best: z.number().int(), rank: z.number().int(), medal: z.number().int(), newBest: z.boolean(), newMedal: z.boolean(), falls: z.number().int(), leaps: z.number().int(), ride: galRide }),
]);
export type ServerPacket = z.infer<typeof ServerPacket>;

/** Parses raw text from a socket. Returns null for anything malformed. */
export function parseClientPacket(raw: string): ClientPacket | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = ClientPacket.safeParse(json);
  return r.success ? r.data : null;
}
