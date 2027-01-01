import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// generate.js is plain JavaScript, so when the tests run it from source its imports of the other plan files
// have to be pointed at the TypeScript files by hand. (The build compiles one next to the other.)
export default defineConfig({
  resolve: { alias: ['sanctum', 'palehythe', 'crucible', 'longnight', 'drowned', 'gallows', 'convoy', 'forgewar', 'bastion', 'hollowmere'].map((n) => ({ find: new RegExp(`^\\./${n}\\.js$`), replacement: fileURLToPath(new URL(`./src/${n}.ts`, import.meta.url)) })) },
});
