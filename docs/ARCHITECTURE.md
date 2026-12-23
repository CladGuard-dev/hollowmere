# Hollowmere architecture

Hollowmere is an original old-school fantasy RPG. It began as a single-file browser game and became a server-authoritative multiplayer game in six phases. The phase notes below are kept as a record of the design; current operations are in `deploy/DEPLOY.md` and `docs/HANDOFF.md`.

**Content stays Hollowmere's own.** The engineering follows the brief. The game content keeps Hollowmere's own world of Vael, its own skill roster, its own experience curve and its own names for every system. Where the brief describes a feature from another game (a fixed skill list, an XP table, capes, a trading exchange, account modes, a PvP zone), Hollowmere builds its own version with its own rules.

## Directory layout

```
apps/
  server/          Fastify + ws game server, 600 ms tick engine
    src/engine/    tick loop, gameplay, combat, progress, quests, farming, listings
    src/auth/      register, verify, login, refresh rotation, reset
    src/admin/     staff HTTP API and moderation
    src/forum/     forum and highscores
    src/db/        Drizzle schema, client, migration runner
    src/ws/        WebSocket gateway: auth handshake, packet validation, rate limits
    drizzle/       SQL migrations (generated + custom)
    test/          integration tests against real Postgres, Redis and SMTP
  client/          Vite: landing page, and the game (plain JavaScript, three.js r128 from a CDN)
packages/
  shared/          constants, XP curve, Zod packet and auth schemas
  game-data/       Zod-validated registries: skills, items, NPCs, drops, nodes, recipes, shops
  world/           the world generator run by both server and client
docs/              this document and the handoff
deploy/            operations runbook
.github/workflows/ CI, and the server deploy that depends on it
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
| `idempotency_keys` | key PK, account_id, response | created for retry-safe requests; nothing uses it yet |

Later phases add ground items, exchange orders, friends, chat reports, polls and quest progress as new migrations.

### Concurrency and anti-duplication

- Every change to a character's items happens inside one transaction that first takes `SELECT … FROM characters WHERE id = $1 FOR UPDATE`. That serialises all item changes for a character.
- Anything touching two characters (trades) locks both rows in ascending id order, so two trades can never deadlock each other.
- The primary key `(character_id, container, slot)` makes it impossible for two stacks to share a slot. The CHECK constraints stop negative or overflowing quantities at the database level.
- Refresh-token rotation uses `FOR UPDATE` on the token row, so two simultaneous refreshes cannot both succeed.

## WebSocket protocol

JSON messages with a short type tag `t`, validated with Zod on arrival (`packages/shared/src/packets.ts`). Protocol version 1.

Client → server (intents only), starting with `hello` (version + access token), then `ping`, `move`, `interact`, `attack`, `item`, `bank`, `trade`, `shop`, `market`, `chat` and others.

Server → client: `welcome`, `tick` (movement deltas for entities in view), updates for items, skills, monsters, hits, quests and so on, `error` and `kick`. `packets.ts` is the full list.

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
6. **Hardening and launch:** staff tools, dupe tests, load test, legal pages, deployment guide. (No admin web panel or metrics were built; backups are an open item in `deploy/DEPLOY.md`.)

## Phase 2 notes

- `packages/world` holds the world generator. The server and the client both call `generateWorld()`, so the continent is identical on both sides without shipping a map file. Tests check it is deterministic, has 3 cities, 5 towns and 10 villages, and that every settlement, the quarry and Warden's Hollow can be reached on foot from the spawn.
- The server owns movement. `GameEngine` runs a fixed 600 ms tick with drift correction, paths with breadth-first search (8 directions, no corner cutting, 64-tile limit per request), moves 1 tile walking or 2 running, drains and regains run energy, autosaves every 50 ticks and on logout, and logs any tick over 400 ms. `/healthz` reports p50/p95/p99 tick times.
- Interest management uses 16×16 regions. Each tick a player receives their own state plus `add`, `ents` and `gone` lists for other players within 24 tiles.
- `apps/client` is the existing game, moved into Vite as an ES module with the shared world generator and a typed network layer (`src/net.ts`). When logged in, movement intents go to the server and positions come back each tick, with the renderer interpolating between ticks. Playing offline still works, on the browser's own copy of the game.
- **Trade-off:** the brief asked for a React HUD. It was not built: the game's own interface was kept and wired to the server.
- `pnpm --filter @hollowmere/client test:e2e` runs a full browser test: real server, built client, two Chrome windows logging in, seeing each other, watching each other move and chatting.

## Running locally

```
cp .env.example .env
docker compose up -d postgres redis mailpit
pnpm install
pnpm build
set -a; . ./.env; set +a   # the server does not read .env by itself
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
- **New characters** start with 25 coins, a tin axe, tin pickaxe, tin shortsword, small net and tinderbox.
- **Client**: when online, the pack, bank, gear and skills panels show only what the server sends. Item actions, banking and forging are sent to the server; nothing is saved in the browser. Offline play is unchanged and still saves on the device.
- **Not yet on the server** at Phase 3 (done in later phases): combat and monsters (Phase 4); shops, achievements and discovery rewards (Phase 5).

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

## Gear progression

Built from the "Combat Gear & Material Progression System" spec plus its art sheets. Everything is generated in `packages/game-data/src/gear.ts`:
- **Tiers:** 8, on the level curve 1, 10, 20, 30, 40, 50, 60, 75. Every combat stat is `S0 × 1.10^(tier − 1)`, kept to two decimals; coin values and ranges stay whole.
- **Hands-on gathering (hooks only):** `activities` in `data.ts` holds the faster-chance, XP and extra-yield figures for mid-level resources. The server applies them to a gather action marked `focused`; nothing marks one yet.
- **Level 1 constants** (the spec left these open) live in `BASELINE`. Change them there and every tier follows.
- **Melee:**
  - Metals: Tin, Bronze, Iron, Black Steel, Cobalt, Gold-Plate, Gloomstone, Voidalloy.
  - Six weapons: dagger, shortsword, longsword, mace, battleaxe, two-hander.
  - Light and heavy 7-piece armour sets.
  - Tiered axes, pickaxes and harpoons, and eight fletched fishing rods (`fishing.ts`, with the level 40 and 50 fish).
  - Players see stats at one decimal (`showStat`); combat uses the exact figure.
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
- **Ammo (added later):** bows shoot arrows and crossbows shoot bolts, made by players — shafts fletched from logs, arrowheads smithed from bars, arrows assembled from both, bolts smithed straight from bars (15 per batch, tiered like the weapons). Each shot consumes one piece of the best usable ammo in the pack (its tier needs the matching Ranged level) and the ammo's ranged strength feeds the shot. Running out stops the fight with a message. Creatures never need ammo; offline play is unchanged.

## Phase 5: shops, achievements, trading and audio

- **Shops** are server-run from the `shops` registry in game-data (fixed stock, fixed prices, a buy rate per shop). The general store opens at a trader NPC (walk-to, like the bank); the arcane emporium opens from the altar dialog and sells blank and elemental orbs. Buying and selling are pure item rules (`buyFromShop`/`sellToShop` in `items/logic.ts`) applied transactionally; every trade action re-checks the player is still beside the shop's anchor. Untradeable keepsakes and coins cannot be sold.
- **Progress** lives in two Phase 5 tables: `character_counters` (lifetime counters: kills per kind, logs, gems, fires, cooked pike, settlements seen, renown) and `character_achievements` (unlocks, recorded once so rewards pay once). `apps/server/src/engine/progress.ts` is the service; an in-memory version serves tests.
- **Achievements** are defined in game-data (`achievements`: a check — stat counter, any-skill level, total level, combat level or coins held — plus a coin reward). The server judges them when XP is gained, a counter bumps, items are picked up, a shop sale lands or a settlement is discovered, and pays coins through the item service (+2 renown each). Settlement discovery itself is server-paid on entering a new settlement (120/300/700 coins by village/town/city, +1 renown), never at spawn. Client-only feats (pets, collection log) still unlock locally online but pay nothing there; offline play is unchanged. The story and task board moved to the server later (see below).
- **Trading** is escrow-based: offered items leave the pack into the session (`takeQty`), changing an offer clears both confirmations, and both-confirm delivers each escrow to the other player. Cancelling, moving, walking out of range or logging off returns all escrow (to the ground if a pack is full). Lone Hearth accounts cannot trade on either side.
- **Audio** is synthesised WebAudio sound effects in the client (hits, misses, eating, coins, crafting, level-ups, achievements, death) with a mute toggle in the chat bar; there are no audio files and no music.

## Phase 6: hardening, admin tools, load test, legal pages, deploy prep

- **Hardening.** The auth stack was already strong (Argon2id with OWASP parameters, hashed single-use email tokens, refresh rotation with family revocation on reuse, login lockout, timing equalisation, pinned HS256 JWT, helmet, locked CORS). Added: the strict rate limit now also covers `/auth/verify-email`, and the gateway has a chat cooldown (700ms between messages, 2.5s for world chat) on top of its packet token bucket.
- **Admin tools** (`apps/server/src/admin/`). A staff HTTP API guarded by the access token's role claim: account search, ban/unban (a ban revokes all sessions and kicks the player from the world immediately; login refuses banned accounts), role changes (admin only) and item grants (admin only) — everything audit-logged. In game, moderators and admins get `/kick <name>`, `/announce <text>` and `/give <name> <item> [qty]`; kicks go through a new engine disconnect hook wired to the socket by the gateway. Promote the first admin by setting `accounts.role` in the database (see `deploy/DEPLOY.md`).
- **Load test** (`apps/server/loadtest/loadtest.mjs`). Seeds throwaway accounts, logs them in, connects them over websockets and wanders/pings/chats, then reports. It found a real issue: the global HTTP rate limit (120/min per IP) also counted websocket upgrades, capping joins from one IP — the `/ws` route now opts out of the HTTP limiter and relies on its own socket defences. After the fix, on a 1.5-vCPU sandbox: 150/150 bots welcomed (p95 9ms), tick p95 12ms against the 600ms budget, no slow ticks.
- **Legal pages.** Plain-English Terms of Use and Privacy Policy as static client pages (`/terms.html`, `/privacy.html`), linked from the login screens and written to match what the server actually stores. Drafts — they want a solicitor's review before a public launch.
- **Deployment** (live since 21 December 2026). The server runs from its Dockerfile on Fly.io in `lhr` (migrations run at container start); Netlify builds the client with `VITE_SERVER_URL` pointing at the server. `deploy/DEPLOY.md` is the runbook. One trap it documents: on unrelated domains the refresh cookie needs `COOKIE_SAMESITE=none` (new config, default `strict`), or sessions end at the access token's 15 minutes.

## Farming

- **Farming is the 15th skill.** Existing characters pick it up automatically — the XP store upserts, so the first farming XP creates their row. New accounts start with it like every other skill.
- **Crops** live in game-data (`crops`): potato (1), cabbage (10), sweetcorn (20), pumpkin (35) and moonberry (50), each with a seed and produce item, a real-time grow duration (10–90 minutes), harvest XP and a yield range. Seeds are sold at the general store; produce is food.
- **Patches** are world objects (four by every settlement) but their contents are **per-player**: `character_patches` (migration `0005_farming`) holds what each character has growing where. The server sends each player only their own crops (`patches` packet); the client draws growth from the clock, so crops keep growing while you're logged out.
- **Flow:** tap a patch → walk there → empty patches open the planting menu (`patch` packet), planting consumes a seed from the pack (`plant` packet, level-checked), growing patches report the time left, and tapping a ready patch harvests it (produce to the pack, or the ground if full, plus Farming XP).

## Story quests and the task board

Both are server-judged now, closing the Phase 5 caveat. The old client story was written for the legacy game's items (pine, rustite) and could never complete against the real game data, so the server story — "The Cold Hearth", 18 steps in four chapters — is written against what actually exists: ash logs, tin, minnows and pike, thornwolf pelts, and the Stone Warden.

- **Data:** quests and task templates live in game-data. A step completes by a lifetime counter reaching a mark (`stat`), by holding items (`have`), by talking to an NPC (`talk`), or by handing items over (`deliver`). New generic counters feed them: `gather_<node>`, `cook_<item>`, `smelt_<item>`, `make_<recipe>` join the existing per-kind kill counters.
- **State:** `character_quests` (step + the counter baseline it started from) and `character_tasks` (three rolled slots with baselines and rewards), migration `0006_quests`. Story and tasks are judged inside the same `evaluate()` pass as achievements, with a re-entrancy guard because rewards award XP.
- **Talks** are a client packet (`talk`) the server only honours when that NPC is genuinely within a few tiles; deliveries consume the items. **Task swaps** cost 1 renown. The client renders the tracker, journal story tab and task board from the `quests` packet online; the local story/tasks stay for offline play only.
