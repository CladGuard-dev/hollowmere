import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// generate.js is plain JavaScript, so when the tests run it from source its './sanctum.js' has to be
// pointed at the TypeScript file by hand. (The build compiles one next to the other.)
export default defineConfig({
  resolve: { alias: [{ find: /^\.\/sanctum\.js$/, replacement: fileURLToPath(new URL('./src/sanctum.ts', import.meta.url)) }] },
});
