// The pure half of world streaming: no three.js and no DOM, so it can be tested under Node.
// Nothing here loops over the whole map; every pass is bounded by a window around a point.

/* ---------- heights ---------- */
/** Corners to a side of one cached height block. */
export const HB = 16;
const MARGIN = 5; // a corner's height depends on flat ground up to 5 steps away

/**
 * Ground height at tile corners: flat along water, paths and buildings, rolling further out.
 * Computed one 16x16 block at a time from the tiles around it, so any two neighbouring blocks agree
 * along their seam and the order they are built in makes no difference.
 */
export function makeHeights({ tileAt, W, H, hash, noise, relief = () => 1, cap = 320, level }) {
  const cache = new Map();
  const G = HB + 2 * MARGIN;
  const dist = new Uint8Array(G * G);
  let lastKey = -1, lastBlock = null;

  function build(bx, by) {
    const x0 = bx * HB, y0 = by * HB, out = new Float32Array(HB * HB);
    const kind = new Uint8Array(G * G); // 1 water, 2 bridge, 4 flat ground
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = x0 + i - MARGIN, y = y0 + j - MARGIN;
      let w = 0, br = 0, fl = 0;
      for (let q = 0; q < 4; q++) {
        const t = tileAt(x - 1 + (q & 1), y - 1 + (q >> 1)); // off the map reads as water
        if (t === 1) w = 1; else if (t === 7) br = 1; else if (t !== 0 && t !== 6) fl = 1;
      }
      kind[j * G + i] = w | (br << 1) | (fl << 2);
      dist[j * G + i] = w || br || fl ? 0 : 99;
    }
    // two sweeps give the exact four-way distance to the nearest flat corner
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const k = j * G + i;
      if (i && dist[k - 1] + 1 < dist[k]) dist[k] = dist[k - 1] + 1;
      if (j && dist[k - G] + 1 < dist[k]) dist[k] = dist[k - G] + 1;
    }
    for (let j = G - 1; j >= 0; j--) for (let i = G - 1; i >= 0; i--) {
      const k = j * G + i;
      if (i < G - 1 && dist[k + 1] + 1 < dist[k]) dist[k] = dist[k + 1] + 1;
      if (j < G - 1 && dist[k + G] + 1 < dist[k]) dist[k] = dist[k + G] + 1;
    }
    for (let j = 0; j < HB; j++) for (let i = 0; i < HB; i++) {
      const x = x0 + i, y = y0 + j, k = (j + MARGIN) * G + i + MARGIN, m = kind[k], d = dist[k];
      let h = 0.06 + (hash(x, y, 11) - 0.5) * 0.1;
      if (m) h = 0.06 + (h - 0.06) * 0.4;
      if (m & 1) h = m & 2 ? 0.12 : -0.6;
      if (d > 0) {
        const s = Math.min(1, d / 5);
        h += (noise(x / 9, y / 9, 61) * 0.65 + noise(x / 4, y / 4, 62) * 0.35) * 1.9 * relief(x, y) * s * s;
      }
      if (level?.(x, y)) h = 0; // built places that must lie dead flat, whatever the ground would do
      out[j * HB + i] = h;
    }
    return out;
  }

  /** Height of one corner, 0..W by 0..H. */
  function corner(x, y) {
    const bx = (x / HB) | 0, by = (y / HB) | 0, key = by * 4096 + bx;
    if (key !== lastKey) {
      let b = cache.get(key);
      if (!b) {
        b = build(bx, by);
        cache.set(key, b);
        if (cache.size > cap) cache.delete(cache.keys().next().value);
      }
      lastKey = key;
      lastBlock = b;
    }
    return lastBlock[(y - by * HB) * HB + x - bx * HB];
  }

  function hW(wx, wz) {
    wx = wx < 0 ? 0 : wx > W - 0.001 ? W - 0.001 : wx;
    wz = wz < 0 ? 0 : wz > H - 0.001 ? H - 0.001 : wz;
    const ix = Math.floor(wx), iz = Math.floor(wz);
    let u = wx - ix, v = wz - iz;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return (corner(ix, iz) * (1 - u) + corner(ix + 1, iz) * u) * (1 - v) + (corner(ix, iz + 1) * (1 - u) + corner(ix + 1, iz + 1) * u) * v;
  }

  return {
    hW,
    corner,
    size: () => cache.size,
    /** Forgets the blocks of a 16-tile chunk that has been let go. */
    drop(bx, by) {
      cache.delete(by * 4096 + bx);
      lastKey = -1;
    },
  };
}

/* ---------- shore ---------- */
/**
 * Distance from land, capped at 4, for every tile of a size x size window: what the water shader
 * reads to draw shallows and foam. `rgba` receives distance * 63 in red.
 */
export function shoreWindow(tileAt, x0, y0, size, d, rgba) {
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const t = tileAt(x0 + i, y0 + j);
    d[j * size + i] = t === 1 || t === 7 ? 4 : 0;
  }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i;
    if (i && d[k - 1] + 1 < d[k]) d[k] = d[k - 1] + 1;
    if (j && d[k - size] + 1 < d[k]) d[k] = d[k - size] + 1;
  }
  for (let j = size - 1; j >= 0; j--) for (let i = size - 1; i >= 0; i--) {
    const k = j * size + i;
    if (i < size - 1 && d[k + 1] + 1 < d[k]) d[k] = d[k + 1] + 1;
    if (j < size - 1 && d[k + size] + 1 < d[k]) d[k] = d[k + size] + 1;
    rgba[k * 4] = d[k] * 63;
    rgba[k * 4 + 3] = 255;
  }
}

/* ---------- chunk ring ---------- */
/** Distance from a point to the nearest part of chunk (cx, cz). */
export function chunkDist(cx, cz, size, x, z) {
  const dx = Math.max(cx * size - x, 0, x - (cx + 1) * size);
  const dz = Math.max(cz * size - z, 0, z - (cz + 1) * size);
  return Math.hypot(dx, dz);
}

/**
 * Keeps the chunks around the viewer built, a few milliseconds a frame.
 * `make(cx, cz)` returns { chunk, steps } where steps is an iterator doing a slice of the build each
 * time; `ready(chunk, key)` shows a finished chunk; `drop(chunk)` frees one, finished or not.
 */
export function makeStreamer({ size, ncx, ncz, hysteresis, make, ready, drop, now }) {
  const live = new Map();
  const stats = { built: 0, dropped: 0, maxStepMs: 0, totalMs: 0, maxChunkMs: 0 };
  let queue = [], job = null, at = { x: 0, z: 0 };
  const stale = new Set(); // live chunks waiting to be rebuilt; a new plan must not forget them

  const key = (cx, cz) => cz * ncx + cx;
  function step(j) {
    const t0 = now();
    const r = j.steps.next();
    const ms = now() - t0;
    stats.totalMs += ms;
    j.ms += ms;
    if (ms > stats.maxStepMs) stats.maxStepMs = ms;
    if (!r.done) return false;
    if (j.ms > stats.maxChunkMs) stats.maxChunkMs = j.ms;
    stats.built++;
    stale.delete(j.key);
    const old = live.get(j.key);
    if (old) drop(old);
    live.set(j.key, j.chunk);
    ready(j.chunk, j.key);
    return true;
  }
  const start = (q) => ({ ...q, ...make(q.cx, q.cz), ms: 0 });

  return {
    live,
    stats,
    key,
    /**
     * Plans the ring: queues what is missing within `radius`, nearest first and ahead of behind, and
     * drops what has fallen `hysteresis` beyond it. (fx, fz) is the unit view direction.
     */
    plan(x, z, radius, fx = 0, fz = 0) {
      at = { x, z };
      for (const [k, ch] of live) {
        if (chunkDist(ch.cx, ch.cz, size, x, z) > radius + hysteresis) {
          live.delete(k);
          stale.delete(k);
          drop(ch);
          stats.dropped++;
        }
      }
      if (job && chunkDist(job.cx, job.cz, size, x, z) > radius + hysteresis) {
        drop(job.chunk);
        job = null;
      }
      queue = [];
      for (const k of stale) if (job?.key !== k) queue.push({ cx: k % ncx, cz: (k / ncx) | 0, key: k, d: 0, score: -1e9 });
      const x0 = Math.max(0, Math.floor((x - radius) / size)), x1 = Math.min(ncx - 1, Math.floor((x + radius) / size));
      const z0 = Math.max(0, Math.floor((z - radius) / size)), z1 = Math.min(ncz - 1, Math.floor((z + radius) / size));
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
        const d = chunkDist(cx, cz, size, x, z), k = key(cx, cz);
        if (d >= radius || live.has(k) || job?.key === k) continue;
        const dx = (cx + 0.5) * size - x, dz = (cz + 0.5) * size - z;
        queue.push({ cx, cz, key: k, d, score: d ? d - (size * (dx * fx + dz * fz)) / (Math.hypot(dx, dz) || 1) : -1e6 }); // underfoot comes first
      }
      queue.sort((a, b) => b.score - a.score); // popped from the end
    },
    /** Builds for up to `budget` ms (always at least one slice). */
    work(budget) {
      const t0 = now();
      do {
        if (!job) {
          const q = queue.pop();
          if (!q) return;
          job = start(q);
        }
        if (step(job)) job = null;
      } while (now() - t0 < budget);
    },
    /** Distance to the nearest chunk still waiting to be built; Infinity when the ring is complete. */
    nearestMissing() {
      let d = job && !live.has(job.key) ? chunkDist(job.cx, job.cz, size, at.x, at.z) : Infinity;
      for (const q of queue) if (q.d < d && !live.has(q.key)) d = q.d;
      return d;
    },
    pending: () => queue.length + (job ? 1 : 0),
    building: (k) => job?.key === k,
    /** Lets every chunk go; the next plan builds them afresh. */
    clear() {
      if (job) drop(job.chunk);
      job = null;
      queue = [];
      stale.clear();
      for (const ch of live.values()) drop(ch);
      live.clear();
    },
    /** Rebuilds a chunk that is already showing; the old one stays up until the new one is ready. */
    rebuild(k) {
      const ch = live.get(k);
      if (job?.key === k) {
        drop(job.chunk);
        job = null;
      } else if (!ch) return;
      if (ch) stale.add(k);
      if (!queue.some((q) => q.key === k)) queue.push({ cx: k % ncx, cz: (k / ncx) | 0, key: k, d: 0, score: -1e9 });
    },
  };
}

/* ---------- monsters kept by place ---------- */
/** Buckets things with x and y into square cells, to fetch the ones near a point. */
export function makeGrid(items, cell) {
  const cells = new Map();
  for (const it of items) {
    const k = ((it.y / cell) | 0) * 4096 + ((it.x / cell) | 0);
    let list = cells.get(k);
    if (!list) cells.set(k, (list = []));
    list.push(it);
  }
  return {
    /** Everything within `r` (square distance) of (x, y). */
    near(x, y, r, out = []) {
      for (let cy = Math.max(0, ((y - r) / cell) | 0); cy <= (((y + r) / cell) | 0); cy++)
        for (let cx = Math.max(0, ((x - r) / cell) | 0); cx <= (((x + r) / cell) | 0); cx++)
          for (const it of cells.get(cy * 4096 + cx) ?? []) if (Math.abs(it.x - x) <= r && Math.abs(it.y - y) <= r) out.push(it);
      return out;
    },
  };
}

/* ---------- world version guard ---------- */
/**
 * What to do with a server's welcome: 'ok' to play; 'reload' once when the server has a world we do
 * not (the page is probably stale); 'wait' when reloading cannot help, because the server is the
 * older side (the site is published before the server) or we already reloaded for this world.
 */
export function versionVerdict(client, welcome, reloadedFor) {
  if (welcome.worldHash === client.hash) return 'ok';
  if (!welcome.worldHash || (welcome.worldVersion ?? 0) < client.version) return 'wait';
  return reloadedFor === welcome.worldHash ? 'wait' : 'reload';
}

/** Seconds before the n-th retry (0-based): 2, 4, 8, 16, then every 30. */
export const retryDelay = (n) => Math.min(30, 2 ** (n + 1));
