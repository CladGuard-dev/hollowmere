import { loadConfig } from './config.js';
import { buildApp } from './app.js';

const cfg = loadConfig();
const { app, engine } = await buildApp(cfg);
// Last resort. Every known background promise is handled where it starts; one that slips through
// is a bug to fix, but not a reason to drop everyone who is online.
process.on('unhandledRejection', (err) => app.log.error({ err }, 'unhandled rejection'));
let closing = false;
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => {
    if (closing) return;
    closing = true;
    app.log.info({ sig }, 'shutting down');
    await app.close();
    process.exit(0);
  });
}
await app.listen({ port: cfg.PORT, host: cfg.HOST });
engine.start();
