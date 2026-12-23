import { defineConfig } from 'vite';

const target = process.env.HOLLOWMERE_SERVER ?? 'http://localhost:8080';
const proxy = { '/auth': { target, changeOrigin: false }, '/ws': { target, ws: true }, '/healthz': { target }, '/highscores': { target }, '/forum': { target }, '/reports': { target }, '/admin': { target } };
export default defineConfig({ server: { port: 5173, proxy }, preview: { port: 4173, proxy }, build: { target: 'es2022', chunkSizeWarningLimit: 900, minify: process.env.NO_MINIFY ? false : 'esbuild', rollupOptions: { input: { main: 'index.html', play: 'play.html' } } } });
