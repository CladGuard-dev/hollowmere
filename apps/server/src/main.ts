import { loadConfig } from './config.js';
import { buildApp } from './app.js';

const cfg = loadConfig();
const { app, engine } = await buildApp(cfg);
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
