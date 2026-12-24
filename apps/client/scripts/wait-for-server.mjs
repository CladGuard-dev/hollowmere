/*
 * Run by the Netlify build before the site is published. When the push also changes the game server,
 * wait until the server that is answering was built from it. The server is deployed only after every
 * test passes, so a failed test or deploy fails this build too and the old website stays up.
 * Set SKIP_SERVER_WAIT=1 in Netlify to publish anyway (for example after rolling the server back).
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const SERVER_PATHS = ['apps/server', 'packages', '.github/workflows/deploy-server.yml'];

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
/** True when the commit the server runs already holds the last change the server needs. */
function holds(have, need) {
  try {
    git('merge-base', '--is-ancestor', need, have);
    return true;
  } catch {
    return false;
  }
}

export async function waitForServer({ need, url, has = holds, fetchJson = (u) => fetch(u, { signal: AbortSignal.timeout(10_000) }).then((r) => r.json()), every = 15_000, limit = 12 * 60_000, log = console.log }) {
  const until = Date.now() + limit;
  for (;;) {
    let version = null;
    try {
      version = (await fetchJson(`${url}/healthz`)).version ?? null;
    } catch {
      // restarting: ask again
    }
    if (version && has(version, need)) return true;
    if (Date.now() >= until) return false;
    log(`waiting for the game server (it runs ${version?.slice(0, 7) ?? 'an unknown version'}, needs ${need.slice(0, 7)})`);
    await new Promise((r) => setTimeout(r, every));
  }
}

async function main() {
  const { CONTEXT, VITE_SERVER_URL: url, SKIP_SERVER_WAIT } = process.env;
  if (CONTEXT !== 'production' || !url || SKIP_SERVER_WAIT) return;
  // a shallow clone would answer "which commit last touched this" wrongly
  if (git('rev-parse', '--is-shallow-repository') === 'true') git('fetch', '--unshallow', '--quiet');
  const need = git('log', '-1', '--format=%H', '--', ...SERVER_PATHS.map((p) => `:(top)${p}`));
  if (!(await waitForServer({ need, url }))) {
    console.error('The game server has not been updated to match, so the website is not being published. See the deploy run in GitHub Actions.');
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
