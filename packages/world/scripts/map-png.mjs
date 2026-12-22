// Renders the generated world to a PNG (dependency-free) for judging the map by eye.
//   pnpm --filter @hollowmere/world build && node scripts/map-png.mjs [out.png] [downsample]
//   node scripts/map-png.mjs out.png 1 x0 y0 w h [zoom]   (a full-detail crop)
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { loadWorld } from '../dist/node.js';

const [out = 'map.png', stepArg = '2', ...crop] = process.argv.slice(2);
const w = loadWorld();
const step = Number(stepArg), zoom = Number(crop[4] ?? 1);
const [x0, y0, cw, ch] = crop.length >= 4 ? crop.map(Number) : [0, 0, w.W, w.H];
const TILE = [[82, 108, 56], [40, 70, 102], [160, 134, 92], [186, 168, 122], [128, 100, 72], [70, 62, 56], [118, 114, 106], [176, 128, 74], [94, 76, 52], [52, 50, 48], [214, 188, 136], [160, 156, 146], [60, 56, 60]];
const OBJ = { tree: [30, 60, 30], deadtree: [44, 32, 26], rock: [222, 220, 214], spot: [150, 220, 255], ruin: [190, 176, 188], standingstone: [210, 210, 230], cairn: [230, 230, 190], campfire: [255, 150, 30], wildsign: [255, 40, 30], signpost: [255, 230, 80], npc: [240, 200, 90], shrine: [255, 90, 255] };
const outW = Math.floor(cw / step) * zoom, outH = Math.floor(ch / step) * zoom;
const px = new Uint8Array(outW * outH * 3);
const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < outW && y < outH) px.set(c, (y * outW + x) * 3); };
for (let y = 0; y < Math.floor(ch / step); y++) for (let x = 0; x < Math.floor(cw / step); x++) {
  const sum = [0, 0, 0];
  let way = null, n = 0, obj = null;
  for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) {
    const wx = x0 + x * step + i, wy = y0 + y * step + j, k = wy * w.W + wx;
    let c = TILE[w.tiles[k]];
    const o = w.obj[k];
    if (w.tiles[k] === 1 && w.land[Math.floor(wy / w.landStep) * Math.ceil(w.W / w.landStep) + Math.floor(wx / w.landStep)] < 0.12) c = [24, 40, 66];
    if (wy < w.deepwildY && w.tiles[k] !== 1) c = [c[0] * 0.8 + 10, c[1] * 0.68, c[2] * 0.74 + 6];
    if (w.tiles[k] === 10 || w.tiles[k] === 11 || (w.tiles[k] === 2 && step < 3)) way = c;
    if (o) { if (zoom > 1 || (o.t !== 'tree' && o.t !== 'deadtree' && o.t !== 'rock')) obj = OBJ[o.t] ?? [255, 255, 255]; else c = OBJ[o.t]; }
    sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]; n++;
  }
  const col = way ?? sum.map((v) => v / n);
  for (let j = 0; j < zoom; j++) for (let i = 0; i < zoom; i++) set(x * zoom + i, y * zoom + j, col);
  if (obj) for (let j = 0; j < Math.max(1, zoom - 1); j++) for (let i = 0; i < Math.max(1, zoom - 1); i++) set(x * zoom + i, y * zoom + j, obj);
}
const toPx = (x, y) => [Math.round(((x - x0) / step) * zoom), Math.round(((y - y0) / step) * zoom)];
for (let x = 0; x < outW; x++) if ((x >> 3) % 2 === 0) for (let t = 0; t < 2; t++) set(x, toPx(0, w.deepwildY)[1] + t, [255, 60, 40]);
// 3x5 capitals for names
const F = { A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '75557', P: '75744', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', Y: '55222', Z: '71247', "'": '22000' };
const text = (s, cx, cy, col, K) => {
  const width = s.length * 4 * K;
  let X = Math.round(Math.max(1, Math.min(outW - width, cx - width / 2)));
  for (const c of s.toUpperCase()) {
    const g = F[c];
    if (g) for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (Number(g[r]) & (4 >> b)) for (let j = 0; j < K; j++) for (let k = 0; k < K; k++) { set(X + b * K + k + 1, cy + r * K + j + 1, [0, 0, 0]); set(X + b * K + k, cy + r * K + j, col); }
    X += 4 * K;
  }
};
if (crop.length < 4) for (const r of w.regions) { const [a, b] = toPx(r.x, r.y); text(r.name, a, b + 14, [210, 230, 190], 1); }
for (const s of w.settlements) {
  const col = s.type === 'city' ? [255, 90, 70] : s.type === 'town' ? [255, 190, 60] : [255, 255, 255];
  const [a, b] = toPx(s.x, s.y);
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) set(a + i, b + j, Math.max(Math.abs(i), Math.abs(j)) === 3 ? [0, 0, 0] : col);
  text(s.name, a, b - 16, col, 2);
}
{ const [a, b] = toPx(...w.warden); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) set(a + i, b + j, [255, 80, 255]); text('Warden', a, b - 16, [255, 80, 255], 2); }
const chunk = (type, data) => {
  const b = Buffer.alloc(data.length + 12);
  b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, data.length + 8)), data.length + 8);
  return b;
};
const raw = Buffer.alloc(outH * (outW * 3 + 1));
for (let y = 0; y < outH; y++) raw.set(px.subarray(y * outW * 3, (y + 1) * outW * 3), y * (outW * 3 + 1) + 1);
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(outW, 0); ihdr.writeUInt32BE(outH, 4); ihdr[8] = 8; ihdr[9] = 2;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('wrote', out, `${outW}x${outH}`);
