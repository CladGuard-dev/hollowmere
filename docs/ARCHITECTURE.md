# Hollowmere architecture

Hollowmere is an original old-school fantasy RPG. This document covers the move from the single-file browser game (`apps/legacy`) to a server-authoritative multiplayer game, delivered in six phases with a sign-off after each one.

**Content stays Hollowmere's own.** The engineering follows the brief. The game content keeps Hollowmere's own world of Vael, its own skill roster, its own experience curve and its own names for every system. Where the brief describes a feature from another game (a fixed skill list, an XP table, capes, a trading exchange, account modes, a PvP zone), Hollowmere builds its own version with its own rules.

## Directory layout

```
apps/
  legacy/          current single-file game and landing page (served by Netlify)
  server/          Fastify + ws game server, 600 ms tick engine (Phase 2+)
    src/auth/      register, verify, login, refresh rotation, reset
    src/db/        Drizzle schema, client, migration runner
    src/ws/        WebSocket gateway: auth handshake, packet validation, rate limits
    drizzle/       SQL migrations (generated + custom)
    test/          integration tests against real Postgres, Redis and SMTP
  client/          Vite + React HUD + Three.js renderer (Phase 2)
  admin/           staff moderation and economy panel (Phase 6)
packages/
  shared/          constants, XP curve, Zod packet and auth schemas
  game-data/       Zod-validated registries: skills, items, NPCs, drops, nodes, recipes, shops
docs/              this document
.github/workflows/ CI: install, build, typecheck, test with Postgres + Redis services
docker-compose.yml local Postgres, Redis, Mailpit and server
```

## Database (Phase 1 tables)

| Table | Key columns | Notes |
|---|---|---|
| `accounts` | id, email, password_hash (Argon2id), display_name, role, failed_logins, locked_until, banned_until, email_verified_at | unique on `lower(email)` and `lower(display_name)` |
| `refresh_tokens` | id (uuid), account_id, family_id, token_hash, expires_at, revoked_at, replaced_by | only SHA-256 of the token stored; rotation per use, whole family revoked on reuse |
| `email_tokens` | account_id, purpose (verify/reset), token_hash, expires_at, used_at | single use, consumed with one conditional UPDATE |
| `characters` | id, account_id (unique), name, x, y, plane, hitpoints, run_energy, version | one character per account |
| `character_skills` | (character_id, skill) PK, xp | CHECK 0 ≤ xp ≤ 50,000,000 |
| `item_slots` | (character_id, container, slot) PK, item_key, qty | one table for inventory, bank and equipment; CHECK qty > 0 |
| `audit_log` | id, at, actor_account_id, action, target, data | append-only: triggers block UPDATE, DELETE and TRUNCATE |
| `idempotency_keys` | key PK, account_id, response | makes economic requests safe to retry |

Later phases add ground items, exchange orders, friends, chat reports, polls and quest progress as new migrations.

### Concurrency and anti-duplication

- Every change to a character's items happens inside one transaction that first takes `SELECT … FROM characters WHERE id = $1 FOR UPDATE`. That serialises all item changes for a character.
- Anything touching two characters (trades) locks both rows in ascending id order, so two trades can never deadlock each other.
- The primary key `(character_id, container, slot)` makes it impossible for two stacks to share a slot. The CHECK constraints stop negative or overflowing quantities at the database level.
- Client-initiated economic actions carry an idempotency key. The first request stores its result; a retry returns the stored result instead of acting twice.
- Refresh-token rotation uses `FOR UPDATE` on the token row, so two simultaneous refreshes cannot both succeed.

## WebSocket protocol

JSON messages with a short type tag `t`, validated with Zod on arrival (`packages/shared/src/packets.ts`). Protocol version 1.

Client → server (intents only): `hello` (version + access token), `ping`, `move` (target tile, run flag), `interact` (object id, option), `attack` (NPC id), `equip` and `item` (slot, option), `chat` (channel, text).

Server → client: `welcome` (player id, tick length), `pong` (server tick), `tick` (tick number plus movement deltas for entities in view), `error`, `kick`.

Rules enforced by the gateway now:
- First packet must be `hello` within 5 s, with a valid, email-verified access token.
- Messages over 2 KB, binary frames, bad JSON or schema failures are rejected; three strikes disconnect.
- A token bucket (20 burst, 10/s) per socket; exceeding it disconnects.
- A second login for the same account closes the older socket.

## Key trade-offs

- **JSON first, binary later.** JSON keeps the protocol debuggable while the engine takes shape. The Zod schemas are the single contract, so a compact binary encoding can replace JSON later without touching game logic.
- **`ws` instead of uWebSockets.js.** `ws` installs from npm everywhere and is fast enough for hundreds of players per process. The gateway is isolated, so swapping later is contained.
- **Procedural low-poly art, no glTF pipeline yet.** The current game builds every model from code (Three.js primitives merged and instanced). That keeps downloads tiny and lets the server and client share map generation. A glTF pipeline can be added for hero models later.
- **The world map stays procedural with a fixed seed.** Server and client can generate the identical map from shared code, so the map never needs to be shipped or kept in sync by hand.
- **One character per account** keeps economy auditing simple.

## Phases

1. **Foundation (this phase):** monorepo, schema and migrations, Redis, packet contracts, Argon2id auth with email verification and refresh rotation, Docker stack, CI.
2. **Core engine and 3D world:** 600 ms tick loop, tile collision and pathfinding on the server, region-based interest management, port of the current Three.js renderer into `apps/client` with interpolation and the existing mobile controls.
3. **Items and skills:** server-side inventory, bank, equipment and ground items backed by `item_slots`; Hollowmere's skills driven by `game-data`.
4. **Combat and the Sunken Warden:** tick-based combat with weapon types, NPC AI, the Warden encounter, death rules, and Hollowmere's own account challenge modes and danger zone.
5. **Economy, social and quests:** trade window, Hollowmere's own market, chat, friends, hiscores, the story engine, sound.
6. **Hardening and launch:** admin panel, dupe tests, load test, metrics, backups, legal pages, deployment guide.

## Phase 2 notes

- `packages/world` holds the world generator. The server and the client both call `generateWorld()`, so the continent is identical on both sides without shipping a map file. Tests check it is deterministic, has 3 cities, 5 towns and 10 villages, and that every settlement, the quarry and Warden's Hollow can be reached on foot from the spawn.
- The server owns movement. `GameEngine` runs a fixed 600 ms tick with drift correction, paths with breadth-first search (8 directions, no corner cutting, 64-tile limit per request), moves 1 tile walking or 2 running, drains and regains run energy, autosaves every 50 ticks and on logout, and logs any tick over 400 ms. `/healthz` reports p50/p95/p99 tick times.
- Interest management uses 16×16 regions. Each tick a player receives their own state plus `add`, `ents` and `gone` lists for other players within 24 tiles.
- `apps/client` is the existing game, moved into Vite as an ES module with the shared world generator and a typed network layer (`src/net.ts`). When logged in, movement intents go to the server and positions come back each tick, with the renderer interpolating between ticks. Skills, items and story still run in the browser until Phase 3 moves them to the server. Playing offline still works.
- **Trade-off:** the brief asks for a React HUD. The current interface is kept as-is in this phase so nothing the player already has is lost; the HUD panels move to React in Phase 3, when inventory, bank and equipment become server-backed and need rebuilding anyway.
- `pnpm --filter @hollowmere/client test:e2e` runs a full browser test: real server, built client, two Chrome windows logging in, seeing each other, watching each other move and chatting.

## Running locally

```
cp .env.example .env
docker compose up -d postgres redis mailpit
pnpm install
pnpm build
pnpm db:migrate
pnpm dev:server
pnpm --filter @hollowmere/client dev   # http://localhost:5173, proxies /auth and /ws to the server
```

Tests need Postgres and Redis on localhost (`docker compose up -d postgres redis`), then `pnpm test`.

## Phase 3: items, banking and skills on the server

- **Item rules** live in `apps/server/src/items/logic.ts` as pure functions. `items/service.ts` applies them inside one transaction with the character row locked (`SELECT … FOR UPDATE`), writes only the slots that changed, bumps the character version and audits large changes. Concurrent bank operations cannot duplicate or lose items (tested with 40 at once).
- **Gameplay** (`apps/server/src/engine/gameplay.ts`) hooks into the 600ms tick. Woodcutting, mining, fishing, cooking, smelting, firemaking and forging run on the server. A tool must be in the pack (or wielded). Rocks and trees deplete and grow back for everyone. Fires are shared world objects.
- **Banking** only works beside a bank chest or banker; tapping one from afar walks there and opens it on arrival.
- **Ground items** are private to the dropper for 60 seconds, public for 60 seconds, then gone. Pickup is first come, first served.
- **New characters** start with 25 coins, a worn hatchet, a worn pickaxe, a small net and a tinderbox.
- **Client**: when online, the pack, bank, gear and skills panels show only what the server sends. Item actions, banking and forging are sent to the server; nothing is saved in the browser. Offline play is unchanged and still saves on the device.
- **Not yet on the server** (later phases): combat and monsters (Phase 4); shops, quests, achievements and discovery rewards (Phase 5). Online, those still run on the device, and any coins or items they hand out are replaced by the server's copy on the next update.

## Phase 4 (part 1): combat on the server

- **Monsters** are placed by `spawnMonsters()` in `packages/world`, so the server and offline play put them in the same places. 190 monsters plus the Stone Warden at its lair. Their stats and drops come from `packages/game-data`.
- **Combat** (`apps/server/src/engine/combat.ts`) runs on the 600ms tick:
  - Hit chance is `(accuracy + 10) / (accuracy + defence + 20)`. Max hit is `1 + floor((Strength + weapon strength) / 4)`.
  - Weapon speed comes from the weapon (bare fists: 4 ticks). Daggers have a 15% double-damage critical; maces ignore 35% of defence.
  - Hits train the chosen style (Attack, Strength or Defence) at 4 XP per damage, plus Hitpoints.
  - Aggressive monsters attack players within 3 tiles whose combat level is under twice theirs. They give up beyond 9 tiles from home or 12 from you, and heal when they do. Players fight back automatically when idle.
  - Loot drops on the ground for whoever did the most damage, using the Phase 3 ground-item rules.
  - Hitpoints come back at 1 per minute.
- **Death in Hollowmere:** you wake at the village well with full health. Half your coins fall where you died; they're yours alone for a minute, then anyone's for a minute.
- **Client:** online, monsters, damage splats and your hitpoints all come from the server. Going offline puts the device's own monsters back.

## Phase 4 (part 2): account modes and the Deepwild

- **Account modes** are chosen at sign-up and stored on the character (`characters.mode`, migration 0002):
  - *Wayfarer*: the standard way to play.
  - *Lone Hearth*: self-reliant. They never see or pick up items other players dropped or earned, only their own.
  - *Emberbound*: one life. The first death puts the ember out for good: the character carries on as a Wayfarer, `ember_out_at` is recorded, and the world is told.
- **The Deepwild** (`inDeepwild()` in `packages/world`) is everything 100+ tiles from Hollowmere outside settlement walls, including the Stone Warden's lair. Players are told when they enter and leave.
  - Players can fight each other there if their combat levels are within 10. Fights stop if either leaves.
  - Dying there drops your whole pack (keepsakes aside); what you wear stays with you. If a player killed you, your pack is theirs first.
- Monster ids now start at 1,000,000,000 so `attack` can target either a monster or a player by id.

## Gear progression (in progress, branch `gear-progression`)

Built from the "Combat Gear & Material Progression System" spec plus its art sheets. Everything is generated in `packages/game-data/src/gear.ts`:
- **Tiers:** 8, on the level curve 1, 10, 20, 30, 40, 50, 60, 75. Every stat is `S0 × 1.10^(tier − 1)`.
- **Level 1 constants** (the spec left these open) live in `BASELINE`. Change them there and every tier follows.
- **Melee:**
  - Metals: Tin, Bronze, Iron, Black Steel, Cobalt, Gold-Plate, Gloomstone, Voidalloy.
  - Six weapons: dagger, shortsword, longsword, mace, battleaxe, two-hander.
  - Light and heavy 7-piece armour sets.
  - Tiered axes, pickaxes and harpoons.
  - Smelted at a furnace from ores (coal from Black Steel up), then forged at an anvil.
- **Ranged:**
  - Woods: Ash, Oak, Yew, Ironwood, Silverbark, Ghostwood, Starwood, Celestial Bough.
  - Shortbow, longbow and crossbow, fletched with a knife.
  - Hides: Leather, Studded, Wolfpelt, Basilisk, Wyvern, Shadowpelt, Gloomscale, Voidhide. Light and heavy sets, stitched with a needle.
- **Magic:**
  - A basic staff per wood. An orb (fire, water, air, earth) socketed at an arcane altar makes an elemental staff, at the same Magic level as the base staff.
  - The element is data on the staff, so new elements are one line in `ELEMENTS`.
  - Fabrics: Linen, Woolweave, Arcane Silk, Runed Velvet, Aethercloth, Wraithsilk, Gloomweave, Voidweave. Caster (light) and Battlemage (heavy) sets.
- **Requirements:**
  - Melee weapons: Attack & Strength.
  - Melee armour: Attack, Strength & Defence.
  - Bows: Ranged.
  - Ranged armour: Ranged & Defence.
  - Staves: Magic.
  - Mage armour: Magic & Defence.
  - Tools need their own skill at the tier level.
- **Equipment** has 8 slots: weapon, head, body, legs, hands, feet, offhand, back. Migration 0003 moves the old shield slot to offhand.
- **New skills:** Ranged, Magic, Fletching, Crafting. XP writes upsert, so older characters pick them up.
- Each item has a `look` (material family, material, tier, piece, light or heavy) so the client can draw it.

### Material sources (every tier can be found)
- **The world** (`generate.js`) places every tier by distance from Hollowmere. The higher tiers are rarer and sit further out, with the top ones in the Deepwild.
  - Trees: all 8 woods.
  - Rocks: tin, copper, iron, coal, cobalt, gold, gloomstone, void.
  - Fishing: minnow (net), pike (rod), tunny and void eel (harpoon).
  - Minimums are guaranteed in each band: Celestial Bough is the rarest at 12 trees.
- **Hides and threads** drop from 11 new creatures, each in its own band:
  - sheep: wool
  - woodland boar: leather
  - thornwolf: wolfpelt
  - weavespider: arcane silk
  - basilisk: basilisk scale
  - rune moth: runed velvet
  - wyvern: wyvern hide
  - aether wisp: aether thread
  - shadow stalker: shadowpelt
  - wraith: wraithsilk
  - gloomdrake: gloomscale and gloomweave
  - void beast: voidhide, voidweave and void shards
- **Linen** comes from flax patches by every settlement, picked by hand.
- **Cloth** is woven two threads to one at looms in towns and cities.
- **Studded leather** is leather plus a tin bar.
- **Orbs:** rough gems come from mining (1 in 60) and from creatures. Cut a gem into a blank orb with a chisel (Crafting 5), then charge it at the matching shrine. There are four shrines out in the wild, one per direction: fire Magic 1, water 5, air 9, earth 13.
- **Arcane altars** in each city and in Hollowmere socket orbs into staves.

## Ranged and magic combat (part 2)
- **One attack path** in `combat.ts` covers melee, bows and staves, for players, creatures and Deepwild fights.
- **Attack profile** comes from the weapon's style plus the sum of every worn item's bonuses:
  - Melee: Attack and Strength. XP goes to the chosen style.
  - Ranged: Ranged plus ranged accuracy and strength. XP goes to Ranged.
  - Magic: Magic plus magic accuracy and damage. XP goes to Magic.
  - Max hit is `1 + floor((level + bonus) / 4)`.
- **Reach:** melee needs to be adjacent. Bows and staves fire from their range in tiles (7–10) and need a clear line. Walls, boulders and trees block a shot; water doesn't. Out of reach or out of sight, the attacker walks to the nearest spot it can shoot from.
- **Defence:** against magic, players defend with 30% Defence, 70% Magic and magical armour. Creatures defend 20% worse against magic.
- **Elements:** an elemental staff does ×1.3 against a creature's weakness and ×0.7 against its resistance (minimum 1). Every creature has a weakness, and many have a resistance.
- **Weapon traits:** daggers crit, maces pierce 35%, crossbows pierce 20%.
- **Creatures that attack from range:** rune moths, aether wisps, wraiths, void beasts and the Stone Warden cast magic; wyverns and gloomdrakes attack from range.
- **New `shots` packet** tells clients which projectile to draw (arrow, bolt, magic, or an element).
- **No ammo yet:** bows don't use arrows. Arrows and bolts can be added later as fletching products.
