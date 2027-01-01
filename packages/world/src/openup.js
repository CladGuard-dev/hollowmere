// Opening out every other settlement, in the manner of Hollowmere (replan.js): buildings are drawn apart and
// staggered, streets bend, the crossing is rounded into a square, clutter is thinned and sheds and wings break
// up the box outlines. A house moves with everything inside it. Laid after everything else and without the
// dice, so nothing outside a settlement moves; every tile changed is noted in `beforeCourt`.

/* what may be shoved aside to make room; anything else stands where it stands */
const LOOSE = new Set(['tree', 'deadtree', 'crates', 'barrels', 'bench', 'flax']);
const loose = (o) => LOOSE.has(o.t) || (o.t === 'npc' && o.k === 'villager');
/* plain houses a walled city keeps: thinning them is what makes yards and a market square */
const CITY_HOMES = 3;
/* a city's market square: how far it runs from the middle, and how far its corners are cut off */
const SQUARES = { Aldermere: [8, 12], Kestrelgate: [8, 12], Varnholt: [10, 15] };

const noise = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function openSettlements({ W, H, tiles, obj, settlements, houses, annexes, beforeCourt, flood, reach, keep = [] }) {
  const id = (x, y) => y * W + x;
  const down = new Set(); // places in the list of the houses that came down
  /* spots something is placed on later, which must stay open ground */
  const kept = new Set(keep.map(([x, y]) => id(x, y)));
  const tilesWere = tiles.slice(), objWere = obj.slice(), reachWere = reach.slice();

  /* a workplace (works) is used from any side: the ground round it stays as it is */
  obj.forEach((o, k) => { if (o?.t === 'works') for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) kept.add(k + j * W + i); });

  for (const s of settlements) {
    const { x: cx, y: cy, r, type } = s, big = type !== 'village', st = big ? 10 : 2, pv = big ? 11 : 2, walled = type === 'city';
    const seed = cx * 31 + cy;
    /* how far out a building may now stand: inside the walls of a city, a little past the old edge elsewhere */
    const lim = walled ? r : r + 7;
    const inLim = (x, y) => x >= cx - lim && x <= cx + lim && y >= cy - lim && y <= cy + lim;
    const mine = houses.map((h, n) => ({ h, n })).filter(({ h }) => h[5] !== 'hall' && Math.max(Math.abs((h[0] + h[2]) / 2 - cx), Math.abs((h[1] + h[3]) / 2 - cy)) <= r + 3);
    const inRect = (h, x, y, m = 0) => x >= h[0] - m && x <= h[2] + m && y >= h[1] - m && y <= h[3] + m;

    /* lift each house with its floor, its furniture and the people in it */
    const lifted = mine.map(({ h }) => {
      const [x0, y0, x1, y1] = h, body = [];
      let door = null;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || y === y0 || y === y1;
        body.push([x - x0, y - y0, tiles[id(x, y)], obj[id(x, y)]]);
        if (!door && edge && tiles[id(x, y)] === 4 && h[5] !== 'smithy') door = [x, y];
      }
      const mx = (x0 + x1) / 2 - cx, my = (y0 + y1) / 2 - cy;
      const out = Math.abs(mx) > Math.abs(my) ? [mx > 0 ? -1 : 1, 0] : [0, my > 0 ? -1 : 1];
      if (!door) door = [out[0] ? (out[0] > 0 ? x1 : x0) : Math.round((x0 + x1) / 2), out[1] ? (out[1] > 0 ? y1 : y0) : Math.round((y0 + y1) / 2)];
      const face = door[0] === x0 && out[0] ? [-1, 0] : door[0] === x1 && out[0] ? [1, 0] : door[1] === y0 ? [0, -1] : [0, 1];
      return { h, body, w: x1 - x0 + 1, d: y1 - y0 + 1, door: [door[0] - x0, door[1] - y0], face, mx, my, kind: h[5] };
    });
    /* take up the old floors, and the straight paths that ran from their doors */
    for (const b of lifted) {
      const [x0, y0, x1, y1] = b.h;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { tiles[id(x, y)] = 0; obj[id(x, y)] = null; }
      let x = x0 + b.door[0] + b.face[0], y = y0 + b.door[1] + b.face[1];
      for (let k = 0; k < r + 4 && tiles[id(x, y)] === pv && Math.max(Math.abs(x - cx), Math.abs(y - cy)) > 3 && Math.abs(x - cx) > 1 && Math.abs(y - cy) > 1; k++) { tiles[id(x, y)] = 0; x += b.face[0]; y += b.face[1]; }
    }

    /* the cross streets bend: nothing moves at the gates or at the middle, so every road still meets them */
    const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const first = (s.capital ? 11 : 4);
    if (!walled && r > first + 3) arms.forEach(([ax, ay], n) => {
      const amp = (noise(seed, n, 3) < 0.5 ? -1 : 1) * (big ? 2.4 : 1.2), wide = big ? [0, 1] : [0];
      const put = (i, off, w, t) => { const x = cx + ax * i + (ay ? off + w : 0), y = cy + ay * i + (ax ? off + w : 0); if (!obj[id(x, y)] && (tiles[id(x, y)] === 0 || tiles[id(x, y)] === st || tiles[id(x, y)] === 8)) tiles[id(x, y)] = t; };
      const bend = (i) => Math.round(amp * Math.sin(Math.PI * Math.max(0, Math.min(1, (i - first) / (r - first)))));
      for (let i = first; i < r; i++) if (bend(i)) for (const w of wide) put(i, 0, w, 0);
      for (let i = first; i <= r; i++) {
        const a = bend(i - 1), b = bend(i);
        for (let o = Math.min(a, b); o <= Math.max(a, b); o++) for (const w of wide) put(i, o, w, st);
      }
    });

    /* a city has a proper market square, all of it paved, and main streets twice as wide */
    const [sq, cut] = SQUARES[s.name] || [0, 0];
    const inSquare = (x, y, m = 0) => sq > 0 && Math.abs(x - cx) <= sq + m && Math.abs(y - cy) <= sq + m && Math.abs(x - cx) + Math.abs(y - cy) <= cut + m;
    const bare = (x, y) => [0, 2, 3, 6, 8, 10, 11].includes(tiles[id(x, y)]);
    if (walled) {
      for (let y = cy - r - 1; y <= cy + r + 2; y++) for (let x = cx - r - 1; x <= cx + r + 2; x++) {
        if (inSquare(x, y)) { if (bare(x, y)) tiles[id(x, y)] = 11; } else if (tiles[id(x, y)] === 11) tiles[id(x, y)] = 0;
      }
      for (let i = -r - 1; i <= r + 2; i++) for (let w = -1; w <= 2; w++) for (const [x, y] of [[cx + i, cy + w], [cx + w, cy + i]]) if (!inSquare(x, y) && bare(x, y)) tiles[id(x, y)] = 10;
    }

    /* where each building goes: drawn out from the middle and knocked a little off line */
    const placed = [];
    const clear = (x0, y0, x1, y1, gap) => {
      if (!inLim(x0, y0) || !inLim(x1, y1)) return false;
      if (placed.some((p) => x0 <= p[2] + gap && x1 >= p[0] - gap && y0 <= p[3] + gap && y1 >= p[1] - gap)) return false;
      for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
        const t = tiles[id(x, y)], o = obj[id(x, y)], inside = x >= x0 && x <= x1 && y >= y0 && y <= y1;
        if ((o && !loose(o)) || kept.has(id(x, y)) || (inside && inSquare(x, y, 1))) return false;
        if (inside ? t !== 0 && t !== 8 && t !== 6 && t !== 3 : t === 1 || t === 9 || t === 12 || t === 4 || t === 5) return false;
      }
      return true;
    };
    const rank = { bank: 0, shop: 1, smithy: 2, inn: 3 };
    const order = [...lifted].sort((a, b) => (rank[a.kind] ?? 4) - (rank[b.kind] ?? 4));
    let homes = 0;
    const evicted = [];
    for (const b of order) {
      const spread = walled ? 1.12 : big ? 1.4 : 1.75;
      const tx = Math.round(cx + b.mx * spread - (b.w - 1) / 2 + (noise(seed, b.h[0], 5) - 0.5) * (big ? 5 : 3)), ty = Math.round(cy + b.my * spread - (b.d - 1) / 2 + (noise(seed, b.h[1], 7) - 0.5) * (big ? 5 : 3));
      let spot = null;
      if (!(walled && b.kind === 'house' && homes >= CITY_HOMES)) for (const gap of [3, 2]) {
        for (let rad = 0; rad <= (b.kind === 'house' ? 9 : 24) && !spot; rad++) for (let dy = -rad; dy <= rad && !spot; dy++) for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const x0 = tx + dx, y0 = ty + dy;
          /* the door must still look towards the middle */
          const mx = x0 + (b.w - 1) / 2 - cx, my = y0 + (b.d - 1) / 2 - cy;
          if (rad < 16 && mx * b.face[0] + my * b.face[1] > 0) continue;
          if (clear(x0, y0, x0 + b.w - 1, y0 + b.d - 1, gap)) { spot = [x0, y0]; break; }
        }
        if (spot) break;
      }
      if (!spot) {
        if (b.kind !== 'house') throw new Error(s.name + ': nowhere to stand the ' + b.kind);
        for (const [, , , o] of b.body) if (o) evicted.push([b.h[0] + b.door[0], b.h[1] + b.door[1], o]);
        b.gone = true;
        down.add(mine[lifted.indexOf(b)].n);
        continue;
      }
      if (b.kind === 'house') homes++;
      b.at = spot;
      placed.push([spot[0], spot[1], spot[0] + b.w - 1, spot[1] + b.d - 1]);
    }

    /* set the buildings down, shoving aside whatever was loose */
    const aside = [...evicted];
    const lift = (x, y) => { const o = obj[id(x, y)]; if (o) { obj[id(x, y)] = null; aside.push([x, y, o]); } };
    for (const b of lifted) {
      if (b.gone) continue;
      const [x0, y0] = b.at;
      for (const [i, j, t, o] of b.body) { lift(x0 + i, y0 + j); tiles[id(x0 + i, y0 + j)] = t; obj[id(x0 + i, y0 + j)] = o; }
      b.h = houses[mine[lifted.indexOf(b)].n] = [x0, y0, x0 + b.w - 1, y0 + b.d - 1, b.h[4], b.kind];
    }

    /* the crossing becomes a square with no corners */
    const pr = walled ? 0 : type === 'town' ? 4.4 : 3.2;
    for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
      const d = pr ? (i * i) / (pr * pr) + (j * j) / (pr * pr * 0.72) : 9, k = id(cx + i, cy + j), q = Math.floor(noise(seed, i + 40, j + 40) * 11);
      if (d > 1.2 || (tiles[k] !== 0 && tiles[k] !== st && tiles[k] !== pv && tiles[k] !== 8)) continue;
      if (d <= 0.5 && q > 2) tiles[k] = big ? 11 : 10;
      else if (d <= 1) tiles[k] = q === 4 && d > 0.55 ? 8 : big ? (q < 5 ? 10 : 11) : q < 6 ? 10 : 2;
      else if (q < 4) tiles[k] = 8;
    }

    /* a trodden path from each door to the nearest street */
    for (const b of lifted) {
      if (b.gone) continue;
      const dx = b.at[0] + b.door[0] + b.face[0], dy = b.at[1] + b.door[1] + b.face[1];
      const from = new Map([[id(dx, dy), -1]]), queue = [id(dx, dy)];
      let end = -1;
      for (let head = 0; head < queue.length && end < 0; head++) {
        const k = queue[head], x = k % W, y = (k / W) | 0;
        if ((tiles[k] === st || tiles[k] === pv || tiles[k] === 10) && k !== queue[0]) { end = k; break; }
        for (const [ax, ay] of arms) {
          const n = id(x + ax, y + ay);
          if (from.has(n) || !inLim(x + ax, y + ay) || obj[n] || ![0, 2, 6, 8, st, pv, 10].includes(tiles[n])) continue;
          from.set(n, k); queue.push(n);
        }
      }
      for (let k = end < 0 ? id(dx, dy) : end; k >= 0; k = from.get(k)) if (!obj[k] && (tiles[k] === 0 || tiles[k] === 8 || tiles[k] === 6)) tiles[k] = walled ? 10 : 2;
    }

    /* sheds, lean-tos and wings against the sides away from the door */
    const open = (x, y) => tiles[id(x, y)] === 0 && !obj[id(x, y)] && !kept.has(id(x, y));
    lifted.forEach((b, n) => {
      if (b.gone || noise(seed, n, 11) > 0.8) return;
      const [x0, y0, x1, y1] = b.h;
      const sides = arms.filter(([ax, ay]) => !(ax === b.face[0] && ay === b.face[1]));
      const start = Math.floor(noise(seed, n, 13) * sides.length);
      for (let t = 0; t < sides.length; t++) {
        const [ax, ay] = sides[(start + t) % sides.length];
        const len = Math.min(ax ? y1 - y0 + 1 : x1 - x0 + 1, 3 + Math.floor(noise(seed, n, 17) * 2)), slide = noise(seed, n, 19) < 0.5 ? 0 : (ax ? y1 - y0 + 1 : x1 - x0 + 1) - len;
        const rect = ax ? [ax > 0 ? x1 + 1 : x0 - 2, y0 + slide, ax > 0 ? x1 + 2 : x0 - 1, y0 + slide + len - 1]
          : [x0 + slide, ay > 0 ? y1 + 1 : y0 - 2, x0 + slide + len - 1, ay > 0 ? y1 + 2 : y0 - 1];
        let ok = inLim(rect[0], rect[1]) && inLim(rect[2], rect[3]);
        /* a clear tile all round it, so it never seals a way through */
        for (let y = rect[1] - 1; y <= rect[3] + 1 && ok; y++) for (let x = rect[0] - 1; x <= rect[2] + 1 && ok; x++) {
          const within = x >= rect[0] && x <= rect[2] && y >= rect[1] && y <= rect[3];
          if (within ? !open(x, y) : !inRect(b.h, x, y) && (obj[id(x, y)] && !loose(obj[id(x, y)]) || [1, 4, 5, 9, 12].includes(tiles[id(x, y)]))) ok = false;
        }
        if (!ok) continue;
        for (let y = rect[1]; y <= rect[3]; y++) for (let x = rect[0]; x <= rect[2]; x++) tiles[id(x, y)] = 5;
        annexes.push([...rect, b.h[0], b.h[1], ['shed', 'lean', 'wing'][Math.floor(noise(seed, n, 23) * 3)]]);
        break;
      }
    });

    /* half the crates, barrels and benches were only clutter */
    let spare = 0, seat = 0;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const o = obj[id(x, y)];
      if (o && (o.t === 'crates' || o.t === 'barrels') && spare++ % 2) obj[id(x, y)] = null;
      if (o?.t === 'bench' && seat++ % 2) obj[id(x, y)] = null;
    }

    if (walled) layOut();
    function layOut() {
      const indoors = (x, y) => houses.some((h) => inRect(h, x, y));
      const take = (want) => {
        const got = [];
        for (let y = cy - r; y <= cy + r + 1; y++) for (let x = cx - r; x <= cx + r + 1; x++) {
          const o = obj[id(x, y)];
          if (o && want(o, x, y) && !indoors(x, y)) { got.push([x, y, o]); obj[id(x, y)] = null; }
        }
        return got;
      };
      /* ground a thing may be set on, with a clear tile all round it */
      const free = (x, y) => [10, 11].includes(tiles[id(x, y)]) && !kept.has(id(x, y)) && [-1, 0, 1].every((j) => [-1, 0, 1].every((i) => !obj[id(x + i, y + j)] && ![4, 5, 12].includes(tiles[id(x + i, y + j)])));
      const near = (x, y, ok) => {
        for (let rad = 0; rad < 20; rad++) for (let b = -rad; b <= rad; b++) for (let a = -rad; a <= rad; a++) if (Math.max(Math.abs(a), Math.abs(b)) === rad && ok(x + a, y + b)) return [x + a, y + b];
        return null;
      };
      if (!s.capital) {
        /* stalls in two rows down the sides of the square, benches above and below, a fire basket at each corner */
        const a = sq - 1, b = sq - 4;
        const stalls = take((o) => o.t === 'stall'), benches = take((o) => o.t === 'bench');
        const beside = [[-a, -b + 1], [a, -b + 1], [-a, b], [a, b], [-a, 3], [a, 3]];
        stalls.forEach(([x, y, o], n) => {
          const [i, j] = beside[n % beside.length], spot = near(cx + i, cy + j, free);
          if (spot) obj[id(...spot)] = { ...o, face: Math.atan2(-i, -j) };
        });
        benches.forEach(([, , o], n) => { const [i, j] = [[-4, -a], [5, a], [5, -a], [-4, a]][n % 4], spot = near(cx + i, cy + j, free); if (spot) obj[id(...spot)] = o; });
        for (const [i, j] of [[-b, -b], [b + 1, -b], [-b, b + 1], [b + 1, b + 1]]) { const spot = near(cx + i, cy + j, free); if (spot) obj[id(...spot)] = { t: 'brazier', home: s.name }; }
        /* looms and altars do not belong on a market square */
        for (const [x, y, o] of take((q, i, j) => ['loom', 'altar'].includes(q.t) && inSquare(i, j))) aside.push([x, y, o]);
      }
      /* townsfolk spread out over the streets and the square, well apart */
      const folk = take((o) => o.t === 'npc' && o.k === 'villager');
      const others = [];
      for (let y = cy - r; y <= cy + r + 1; y++) for (let x = cx - r; x <= cx + r + 1; x++) if (obj[id(x, y)]?.t === 'npc') others.push([x, y]);
      folk.forEach(([x, y, o], n) => {
        const turn = (n / folk.length) * Math.PI * 2 + noise(seed, n, 29), far = n % 2 ? sq - 2 : Math.min(r - 2, sq + 5);
        const tx = Math.round(cx + Math.cos(turn) * far), ty = Math.round(cy + Math.sin(turn) * far);
        let spot = null;
        for (const apart of [6, 4, 2]) if (!spot) spot = near(tx, ty, (i, j) => inLim(i, j) && free(i, j) && others.every(([a, b]) => Math.max(Math.abs(a - i), Math.abs(b - j)) >= apart));
        spot = spot || [x, y];
        obj[id(...spot)] = o; others.push(spot);
      });
    }

    /* nothing is left standing in a new street, and goods are stacked against a wall */
    const STANDS = new Set(['crates', 'barrels', 'bench', 'stall', 'signpost', 'patch', 'loom', 'altar']);
    const way = (x, y) => [2, 7, 10].includes(tiles[id(x, y)]);
    const walled5 = (x, y) => arms.some(([ax, ay]) => tiles[id(x + ax, y + ay)] === 5);
    for (let y = cy - lim; y <= cy + lim; y++) for (let x = cx - lim; x <= cx + lim; x++) {
      const o = obj[id(x, y)];
      if (!o || !STANDS.has(o.t) || houses.some((h) => inRect(h, x, y))) continue;
      const goods = o.t === 'crates' || o.t === 'barrels';
      if (goods ? walled5(x, y) && !way(x, y) : !way(x, y)) continue;
      obj[id(x, y)] = null;
      if (goods) {
        let done = false;
        for (let rad = 1; rad < 12 && !done; rad++) for (let b = -rad; b <= rad && !done; b++) for (let a = -rad; a <= rad; a++) {
          const i = x + a, j = y + b;
          if (Math.max(Math.abs(a), Math.abs(b)) !== rad || !open(i, j) || !walled5(i, j) || arms.some(([ax, ay]) => tiles[id(i + ax, j + ay)] === 4 || obj[id(i + ax, j + ay)])) continue;
          obj[id(i, j)] = o; done = true; break;
        }
      } else aside.push([x, y, o]);
    }

    /* the farming patches lie together as one garden, off the streets, rather than here and there */
    {
      const beds = [];
      for (let y = cy - lim; y <= cy + lim; y++) for (let x = cx - lim; x <= cx + lim; x++) if (obj[id(x, y)]?.t === 'patch') { beds.push(obj[id(x, y)]); obj[id(x, y)] = null; }
      for (let n = aside.length - 1; n >= 0; n--) if (aside[n][2].t === 'patch') beds.push(...aside.splice(n, 1).map((q) => q[2]));
      const grass = (x, y) => { for (let j = -1; j <= 3; j++) for (let i = -1; i <= 3; i++) if (!inLim(x + i, y + j) || !open(x + i, y + j) && !(i < 0 || j < 0 || i > 2 || j > 2) || obj[id(x + i, y + j)] && !loose(obj[id(x + i, y + j)])) return false; return true; };
      const side = noise(seed, 1, 31) < 0.5 ? -1 : 1, fx = cx + side * Math.round(r * 0.7), fy = cy + Math.round(r * 0.7);
      let at = null;
      for (let rad = 0; rad < 24 && !at && beds.length; rad++) for (let b = -rad; b <= rad && !at; b++) for (let a = -rad; a <= rad; a++) if (Math.max(Math.abs(a), Math.abs(b)) === rad && grass(fx + a, fy + b)) { at = [fx + a, fy + b]; break; }
      beds.forEach((o, n) => { if (at) obj[id(at[0] + (n % 2) * 2, at[1] + Math.floor(n / 2) * 2)] = o; else aside.push([cx, cy + 6, o]); });
    }

    /* what was shoved aside goes to the nearest open grass with room round it */
    const roomy = (x, y) => { if (!open(x, y)) return false; for (const [ax, ay] of arms) { const t = tiles[id(x + ax, y + ay)]; if (obj[id(x + ax, y + ay)] || t === 4 || t === 5 || t === 1 || t === 12) return false; } return true; };
    for (const [x, y, o] of aside) {
      if (o.t === 'crates' || o.t === 'barrels' || o.t === 'tree' || o.t === 'deadtree') continue;
      let done = false;
      for (let rad = 0; rad < 24 && !done; rad++) for (let b = -rad; b <= rad && !done; b++) for (let a = -rad; a <= rad; a++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== rad || !inLim(x + a, y + b) || !roomy(x + a, y + b)) continue;
        obj[id(x + a, y + b)] = o; done = true; break;
      }
      if (!done) throw new Error(s.name + ': nowhere to put a ' + o.t);
    }
  }

  const now = flood();
  const noted = new Set(beforeCourt.map((b) => b[0]));
  for (let i = 0; i < tiles.length; i++)
    if (!noted.has(i) && (tiles[i] !== tilesWere[i] || obj[i] !== objWere[i] || now[i] !== reachWere[i])) beforeCourt.push([i, tilesWere[i], objWere[i] || null, reachWere[i]]);
  /* houses that came down leave the list */
  for (let n = houses.length - 1; n >= 0; n--) if (down.has(n)) houses.splice(n, 1);
  return now;
}
