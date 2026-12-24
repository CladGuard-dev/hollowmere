/*
 * For the owner, when a player writes in. On the server:
 *   node dist/tools/account.js export player@example.com > player.json
 *   node dist/tools/account.js delete player@example.com --yes
 */
import { createDb } from '../db/client.js';
import { deleteAccount, exportAccount } from '../ops/account-data.js';
import { safeError } from '../ops/safe-log.js';

const [command, email, yes] = process.argv.slice(2);
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
if (!email || !['export', 'delete'].includes(command ?? '')) {
  console.error('usage: account.js export <email>  |  account.js delete <email> --yes');
  process.exit(2);
}
const { db, close } = createDb(url);
try {
  if (command === 'export') console.log(JSON.stringify(await exportAccount(db, email), null, 2));
  else if (yes !== '--yes') {
    console.error('This cannot be undone (short of restoring a backup). Kick the player if they are online, then add --yes.');
    process.exitCode = 2;
  } else console.log(`deleted account ${(await deleteAccount(db, email)).id}`);
} catch (err) {
  console.error(safeError(err).message);
  process.exitCode = 1;
} finally {
  await close();
}
