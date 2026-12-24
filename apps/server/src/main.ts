import { loadConfig } from './config.js';
import { buildApp } from './app.js';
import { watchdog } from './ops/watchdog.js';

const cfg = loadConfig();
const { app, engine, history } = await buildApp(cfg);
// Last resort. Every known background promise is handled where it starts; one that slips through
// is a bug to fix, but not a reason to drop everyone who is online.
process.on('unhandledRejection', (err) => app.log.error({ err }, 'unhandled rejection'));
let closing = false;
/** A code other than 0 makes the platform start a fresh server. */
async function stop(why: string, code: number) {
  if (closing) return;
  closing = true;
  app.log.info({ why }, 'shutting down');
  // Give up before Fly's kill_timeout (30s) would cut us off without a word in the log.
  setTimeout(() => {
    app.log.error('shutdown took too long');
    process.exit(1);
  }, 25_000).unref();
  await app.close();
  process.exit(code);
}
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => void stop(sig, 0));
await app.listen({ port: cfg.PORT, host: cfg.HOST });
engine.start();
history.start();
watchdog(() => engine.tick, () => {
  app.log.error('the game has stopped ticking: restarting');
  void stop('stalled', 1);
});
