import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const target = process.env.HOLLOWMERE_SERVER ?? 'http://localhost:8080';
const proxy = { '/auth': { target, changeOrigin: false }, '/ws': { target, ws: true }, '/healthz': { target }, '/highscores': { target }, '/market': { target }, '/forum/': { target }, '/reports': { target }, '/admin/': { target }, '/client-errors': { target }, '/support': { target }, '/charter/': { target } };

/** Every website page shares its head, header and footer: <!--site:head-->, <!--site:top--> and <!--site:bottom--> pull them in. */
const part = (name: string) => readFileSync(new URL(`./site/${name}.html`, import.meta.url), 'utf8');
const siteParts: Plugin = {
  name: 'site-parts',
  transformIndexHtml: { order: 'pre', handler: (html, ctx) => {
    const page = '/' + ctx.path.replace(/^\/|\.html$/g, '').replace(/^index$/, '');
    return html.replace(/<!--site:(head|top|bottom)-->/g, (_, n: string) => part(n)).replace(`<li><a href="${page}">`, `<li><a href="${page}" aria-current="page">`);
  } },
  // /map is served by map.html, here as on the live site
  configureServer: (s) => { s.middlewares.use(pretty); },
  configurePreviewServer: (s) => { s.middlewares.use(pretty); },
};
function pretty(req: { url?: string }, res: { writeHead(status: number, headers: Record<string, string>): unknown; end(): void }, next: () => void) {
  // the old guide's addresses, as netlify.toml sends them on to the wiki
  if (/^\/guide(\.html)?(\?.*)?$/.test(req.url ?? '')) { res.writeHead(301, { Location: '/wiki' }); res.end(); return; }
  const m = /^\/([a-z-]+)(\?.*)?$/.exec(req.url ?? '');
  if (m && (m[1] === 'verify' || m[1] === 'reset')) req.url = `/play.html${m[2] ?? ''}`; // the emailed links, as netlify.toml serves them
  else if (m && existsSync(new URL(`./${m[1]}.html`, import.meta.url))) req.url = `/${m[1]}.html${m[2] ?? ''}`;
  next();
}
/** The wiki's articles, written from the game's data as the site is built: `import 'virtual:wiki'` (scripts/wiki-data.mjs). */
const wiki: Plugin = {
  name: 'wiki',
  resolveId: (id) => (id === 'virtual:wiki' ? '\0wiki' : undefined),
  async load(id) {
    if (id !== '\0wiki') return undefined;
    const { wikiData } = await import(new URL('./scripts/wiki-data.mjs', import.meta.url).href) as { wikiData: () => { articles: unknown[] } };
    return `export default JSON.parse(${JSON.stringify(JSON.stringify(wikiData().articles))})`;
  },
};
const pages = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.html'));

export default defineConfig({ plugins: [siteParts, wiki], server: { port: 5173, proxy }, preview: { port: 4173, proxy }, build: { target: 'es2022', chunkSizeWarningLimit: 900, minify: process.env.NO_MINIFY ? false : 'esbuild', rollupOptions: { input: Object.fromEntries(pages.map((f) => [f === 'index.html' ? 'main' : f.slice(0, -5), f])) } } });
