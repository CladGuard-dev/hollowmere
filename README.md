# Hollowmere

An original 3D fantasy MMORPG that runs in the browser, built phone-first. One shared world of 3 walled cities, 5 towns and 10 villages; 15 skills, tiered melee, ranged and magic gear, monsters, quests, trading, a player market, a forum and highscores. In the far reaches, the Deepwild, players can fight each other.

**Play:** https://hollowmere-game-ohuz.netlify.app

The server decides everything; the browser only sends intentions and draws the result.

| Folder | What |
|---|---|
| `apps/client` | Landing page and game (Vite, three.js) |
| `apps/server` | Game server (Fastify, WebSockets, Postgres, Redis) |
| `packages/` | Code shared by both: protocol, game data, world generator |

## Run it locally

Needs Node 22+, pnpm 9 and Docker.

```
cp .env.example .env
docker compose up -d postgres redis mailpit
pnpm install && pnpm build
set -a; . ./.env; set +a          # the server does not read .env by itself
pnpm db:migrate
pnpm dev:server
pnpm --filter @hollowmere/client dev   # second terminal: http://localhost:5173
```

Confirmation emails arrive in Mailpit at http://localhost:8025. Run the tests with `pnpm test`.

## More

- [Handoff: current state and rules](docs/HANDOFF.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Operations runbook](deploy/DEPLOY.md)
