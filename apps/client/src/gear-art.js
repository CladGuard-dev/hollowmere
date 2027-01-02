// Gear art for the 8-tier progression: the item registry from @hollowmere/game-data and the pack icons.
// Shapes and colours follow the design sheets (Tin through Voidalloy, Ash through Celestial Bough,
// Leather through Voidhide, Linen through Voidweave), drawn in Hollowmere's own style.
import { loadGameData, METALS, WOODS, HIDES, FABRICS, ELEMENTS, JEWEL_ART } from '@hollowmere/game-data';
import { dye } from './models/kit.js';

export const GD = loadGameData();
const FAM = { metal: METALS, wood: WOODS, hide: HIDES, fabric: FABRICS };
const ORE_COL = { tin_ore: '#c8ccd0', copper_ore: '#c8743a', iron_ore: '#8a6a5a', coal: '#2a2a2e', cobalt_ore: '#3f6db0', gold_ore: '#e0b030', gloomstone_ore: '#7a5aa8', void_shard: '#3fe0e0', potato: '#b08954', cabbage: '#7ac74f', sweetcorn: '#f2c230', pumpkin: '#e07b28', moonberry: '#8a6fe0' };
const EL = Object.fromEntries(ELEMENTS.map((e) => [e.k, e.colour]));

/* gilt paper and foil in deep colours: [body, gilt] of each Revel crown */
const CROWN_COLOURS = {
  holly: { colour: '#1f4a2c', trim: '#c09a3c' }, antler: { colour: '#6a4a22', trim: '#c8a24a' }, star: { colour: '#1d2a5c', trim: '#d0aa44' },
  ember: { colour: '#7a1e18', trim: '#c8782a' }, frost: { colour: '#24505e', trim: '#8fa6b4' }, raven: { colour: '#241b30', trim: '#b89040' },
};
const MAGIC_COLOURS = { tide: '#3a8ac8', stone: '#5a8a38', ember: '#d85a1c', gale: '#b8ccd8', astral: '#a070e8', water: '#3a8ac8', earth: '#5a8a38', fire: '#d85a1c', air: '#b8ccd8' };
const FAIR_COLOURS = { beard: '#5a1a18', cap: '#5a1a18', wintumber: '#17362a', tartan: '#571c1a', lantern: '#8d6a2c', tube: '#a99c78', snow: '#c8d2da', candy: '#8e1c18', wick: '#9ac8d8', cider: '#a85a18', yule: '#8a1f1a', pie: '#a8742c', halfpie: '#a8742c', ale: '#7a4a1a', flour: '#c8bea4', currants: '#3a1c2a', apple: '#7a2a20', cloak_cinder: '#7a1e10', cloak_crow: '#1c3446', cloak_ashen: '#4c4844', cloak_gloom: '#3a2850', cloak_ember: '#7a2414', lantern_ash: '#7aa888', lantern_gloom: '#6a3aa8', cloak_vigil: '#1c2e40', cloak_grave: '#2a2e22', lantern_dawn: '#c8b070' };
const HERB_COL = { marshwort: '#8a7a4a', yarrow: '#d8d2b4', nettle: '#6a3a6a', bloodroot: '#9a2a20', nightcap: '#5a4a9a', wightsbane: '#8fd0c0', glass: '#9ab4b8', aether: '#7a8ae0', trophy: '#c4b794', tallow: '#d8c690',
  // meats, dishes, late crops, elixirs and rare parts (game-data's expansion.ts)
  raw_boar: '#a8524a', boar_roast: '#8a5228', raw_bear: '#8a3430', bear_steak: '#6e3c1e', raw_drake: '#5a7a5a', drake_steak: '#5c4426', burnt: '#2e2622',
  poachers_stew: '#8a5a2a', hunters_broth: '#a87a30', drowned_pottage: '#4a7a6a', gravediggers_pie: '#a8742c', wake_feast: '#5a4a7a', executioners_supper: '#7a2420',
  gravewheat: '#a89a78', blood_beet: '#7a1c2a', ember_pepper: '#c8481c', corpse_lily: '#b8c4a8', potash: '#9a968c', pitch: '#3a2418',
  corpse_balm: '#8aa878', gravewrought_tonic: '#6a6a8a', ember_philtre: '#c8601c', lily_of_the_grave: '#c4d0b8',
  gallows_logs: '#3a2420', marrowstone: '#bdb29a', raw_lanternjaw: '#4a5a52', lanternjaw: '#9a6a30',
  wyrm_marrow: '#d8c8a0', drake_sinew: '#a85a4a', void_plate: '#4a9a9a' };
/** Colours for a look: { colour, trim, glow }. */
function matOf(look) {
  if (!look) return { colour: '#9a8a70' };
  if (look.dye) return { colour: look.dye, trim: '#b09a5a' };
  const jewel = JEWEL_ART[look.material];
  if (jewel) return { colour: `#${jewel[1].toString(16).padStart(6, '0')}`, trim: `#${jewel[2].toString(16).padStart(6, '0')}` };
  if (look.family === 'relic') { const c = { sun: '#c8962c', shadow: '#5a3a86', storm: '#8ac8e0', key: '#b89a58' }[look.material]; return { colour: c, trim: '#d8c8a0', glow: c }; }
  if (look.family === 'reaper') return { colour: '#aab4bc', trim: '#d8d0bc', glow: '#7dffb0' };
  if (look.family === 'fair') return { colour: FAIR_COLOURS[look.material] || '#6a1c1a' };
  if (look.family === 'magic') return { colour: MAGIC_COLOURS[look.material] || '#8a8a8a', glow: ['shard', 'aether'].includes(look.piece) ? MAGIC_COLOURS[look.material] : null };
  if (look.family === 'chronicle') return { colour: '#1c181a', trim: look.material === 'gilded' ? '#c09a3c' : '#6a6a72' };
  if (look.family === 'crown') return CROWN_COLOURS[look.material] || CROWN_COLOURS.holly;
  if (look.family === 'orb') return { colour: look.material === 'blank' ? '#cfe6ee' : EL[look.material], glow: look.material === 'blank' ? null : EL[look.material] };
  if (look.family === 'misc') return { colour: HERB_COL[look.material] ?? ORE_COL[look.material] ?? '#8a8a8a', glow: look.material === 'void_shard' ? '#3fe0e0' : null };
  const m = FAM[look.family]?.find((x) => x.k === look.material);
  return m ? { colour: m.colour, trim: m.trim, glow: m.glow } : { colour: '#9a8a70' };
}
export const hex = (s) => parseInt(String(s).slice(1), 16);
/** The dyed colours a worn item is modelled in (see figureParts): on the body and in its pack icon. */
export function wornColours(look, slot, fallback) {
  const m = fallback ? { colour: fallback } : matOf(look), c = hex(m.colour), t = hex(m.trim || m.colour), metal = look.family === 'metal';
  return { fam: look.family, ...(['crown', 'fair', 'relic', 'chronicle', 'work'].includes(look.family) ? { kind: look.material } : {}), heavy: !!look.heavy, tier: look.tier || 1, ...(look.dye ? { dye: hex(look.dye) } : {}), quiver: slot === 'back' && look.family === 'hide' && !look.heavy,
    c: dye(c, metal ? 0.74 : 0.76, metal ? 0.66 : 0.72), t: m.trim ? dye(t, 0.8, 0.7) : dye(c, metal ? 1.08 : 1.15, 0.5), glow: m.glow ? hex(m.glow) : 0 };
}

/** A legacy-shaped item definition (what the original game's UI expects), built from game data. */
export function itemDef(key) {
  const it = GD.itemMap.get(key);
  if (!it) return null;
  const m = matOf(it.look);
  const slot = it.equip ? { weapon: 'w', head: 'h', body: 'a', offhand: 's' }[it.equip.slot] ?? it.equip.slot : undefined;
  return { n: it.name, v: it.value, st: it.stackable ? 1 : 0, heal: it.heal, c: m.colour, ic: it.look ? 'gear' : it.tool ? 'tool' : it.heal ? 'fish' : 'gem', gd: it, look: it.look, slot };
}

/* ---------- icons ---------- */
const OL = '#1a1218';
function shade(c, k) {
  const n = hex(c), r = Math.min(255, Math.max(0, ((n >> 16) & 255) * k)), g = Math.min(255, Math.max(0, ((n >> 8) & 255) * k)), b = Math.min(255, Math.max(0, (n & 255) * k));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function glowRing(g, colour, x, y, r) {
  const gr = g.createRadialGradient(x, y, 1, x, y, r);
  gr.addColorStop(0, colour + 'cc');
  gr.addColorStop(1, colour + '00');
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
const P = (g, pts, fill, stroke = OL) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = stroke;
  g.stroke();
};
/** Draws the icon for a gear item into a 32×32 context. */
export function drawGearIcon(g, it) {
  // An item without a gear look has no gear icon to draw. Without this guard the code
  // below dereferences look.piece / look.family on undefined and throws — the crash the
  // daily report records in the icons script (TypeError reading 'fam').
  const look = it?.look;
  if (!look) return;
  const m = matOf(look), C = m.colour, T = m.trim ?? shade(C, 1.35), D = shade(C, 0.7);
  g.lineJoin = 'round';
  g.lineWidth = 1.6;
  const piece = look.piece, heavy = look.heavy;
  if (m.glow) glowRing(g, m.glow, 16, 16, 15);
  if (look.family === 'magic') {
    /* the flat stand-in until the model's picture is made */
    g.fillStyle = C;
    g.strokeStyle = OL;
    g.beginPath();
    if (piece === 'tallow') g.arc(16, 16, 10, 0, Math.PI * 2);
    else { g.moveTo(16, 4); g.lineTo(23, 18); g.lineTo(16, 28); g.lineTo(9, 18); g.closePath(); }
    g.fill(); g.stroke();
    return;
  }
  const blade = (len, w, guard, grip, pommel) => {
    g.save();
    g.translate(16, 17);
    g.rotate(-Math.PI / 4);
    P(g, [[-w, 4], [-w, -len + 3], [0, -len], [w, -len + 3], [w, 4]], C);
    g.fillStyle = '#fff5';
    g.fillRect(-0.6, -len + 4, 1.2, len - 6);
    P(g, [[-guard, 4], [guard, 4], [guard, 7], [-guard, 7]], m.trim ?? '#6a4a2a');
    P(g, [[-1.8, 7], [1.8, 7], [1.8, 7 + grip], [-1.8, 7 + grip]], '#4a3020');
    g.fillStyle = m.trim ?? D;
    g.beginPath();
    g.arc(0, 8 + grip, pommel, 0, 7);
    g.fill();
    g.stroke();
    g.restore();
  };
  const hafted = (len, draw) => {
    g.save();
    g.translate(16, 16);
    g.rotate(-0.7);
    P(g, [[-1.6, -len / 2], [1.6, -len / 2], [1.6, len / 2], [-1.6, len / 2]], look.family === 'metal' && look.tier >= 7 ? D : '#6a4a2c');
    draw();
    g.restore();
  };
  switch (piece) {
    case 'dagger': return blade(11, 2.2, 5, 5, 1.6);
    case 'shortsword': return blade(15, 2.6, 6, 5, 1.8);
    case 'relicblade': return blade(19, 3.2, 8, 6, 2.4);
    case 'hilt': return blade(5, 3, 8, 7, 2.4);
    case 'key': g.strokeStyle = C; g.lineWidth = 3; g.beginPath(); g.arc(11, 11, 5, 0, 7); g.moveTo(14.5, 14.5); g.lineTo(25, 25); g.moveTo(21, 21); g.lineTo(25, 17); g.stroke(); return;
    case 'spoilkey': g.strokeStyle = '#8d8a86'; g.lineWidth = 3; g.beginPath(); g.arc(11, 11, 6, 0, 7); g.moveTo(15, 15); g.lineTo(26, 26); g.moveTo(20, 20); g.lineTo(24, 16); g.moveTo(24, 24); g.lineTo(28, 20); g.stroke(); g.fillStyle = '#c0261a'; g.beginPath(); g.arc(11, 11, 3, 0, 7); g.fill(); return;
    case 'core': g.fillStyle = C; g.beginPath(); g.arc(16, 16, 9, 0, 7); g.fill(); g.stroke(); return;
    case 'longsword': return blade(18, 2.8, 7, 6, 2);
    case 'twohander': return blade(19, 3.6, 8, 7, 2.4);
    case 'scythe': { // a long crooked snath with the great blade swept across the top, a green light at its root
      g.lineCap = 'round'; g.strokeStyle = '#3a2a22'; g.lineWidth = 3; g.beginPath(); g.moveTo(5, 30); g.quadraticCurveTo(17, 19, 24, 5); g.stroke();
      g.fillStyle = C; g.beginPath(); g.moveTo(26, 3); g.bezierCurveTo(16, -1, 5, 5, 2, 19); g.bezierCurveTo(9, 10, 17, 9, 23, 10); g.closePath(); g.fill(); g.lineWidth = 1; g.strokeStyle = '#0a0a0c'; g.stroke();
      g.fillStyle = '#7dffb0'; g.beginPath(); g.arc(23, 7, 2.4, 0, 7); g.fill(); return;
    }
    case 'mace': return hafted(24, () => {
      g.fillStyle = C;
      for (let k = 0; k < 8; k++) {
        g.save();
        g.translate(0, -11);
        g.rotate((k * Math.PI) / 4);
        P(g, [[-1.8, -4], [0, -8.5], [1.8, -4]], C);
        g.restore();
      }
      g.beginPath();
      g.arc(0, -11, 5, 0, 7);
      g.fill();
      g.stroke();
      if (m.glow) (g.fillStyle = m.glow), g.fillRect(-1.2, -12.2, 2.4, 2.4);
    });
    case 'battleaxe': return hafted(27, () => {
      P(g, [[1, -12], [12, -16], [14, -6], [12, 2], [1, -3]], C);
      P(g, [[-1, -12], [-12, -16], [-14, -6], [-12, 2], [-1, -3]], C);
      if (m.glow) (g.strokeStyle = m.glow), g.beginPath(), g.moveTo(5, -10), g.lineTo(10, -5), g.moveTo(-5, -10), g.lineTo(-10, -5), g.stroke();
    });
    case 'axe': return hafted(26, () => P(g, [[1, -13], [9, -15], [12, -7], [9, -2], [1, -5]], C));
    case 'pickaxe': return hafted(26, () => P(g, [[-13, -9], [-6, -14], [0, -13], [6, -14], [13, -9], [0, -11]], C));
    case 'rod': {
      g.strokeStyle = C;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(5, 28);
      g.lineTo(27, 4);
      g.stroke();
      g.strokeStyle = '#8f897a';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(27, 4);
      g.lineTo(27, 22);
      g.stroke();
      return;
    }
    case 'harpoon': {
      g.save();
      g.translate(16, 16);
      g.rotate(-Math.PI / 4);
      P(g, [[-1.2, -8], [1.2, -8], [1.2, 15], [-1.2, 15]], '#6a4a2c');
      P(g, [[-3.5, -8], [0, -16], [3.5, -8], [1.5, -9], [0, -6], [-1.5, -9]], C);
      g.restore();
      return;
    }
    case 'knife': case 'dart': {
      g.save();
      g.translate(16, 16);
      g.rotate(-Math.PI / 4);
      for (const dx of [-7, 0, 7]) {
        if (piece === 'knife') {
          P(g, [[dx - 2.4, 1], [dx - 1.6, -8], [dx, -13], [dx + 1.6, -8], [dx + 2.4, 1]], C);
          P(g, [[dx - 1.2, 1], [dx + 1.2, 1], [dx + 1.2, 10], [dx - 1.2, 10]], '#4a3220');
        } else {
          P(g, [[dx - 1.6, -5], [dx, -14], [dx + 1.6, -5]], C);
          P(g, [[dx - 0.7, -5], [dx + 0.7, -5], [dx + 0.7, 7], [dx - 0.7, 7]], '#8a6a44');
          P(g, [[dx - 3, 12], [dx, 5], [dx + 3, 12], [dx, 9]], '#7a2a24');
        }
      }
      g.restore();
      return;
    }
    case 'arrows': case 'bolts': {
      g.save();
      g.translate(16, 16);
      g.rotate(-Math.PI / 4);
      for (const dx of [-5.5, 0, 5.5]) {
        P(g, [[dx - 0.8, -5], [dx + 0.8, -5], [dx + 0.8, 11], [dx - 0.8, 11]], '#8a6a44');
        P(g, [[dx - 2.4, -5], [dx, -12], [dx + 2.4, -5]], C);
        if (piece === 'arrows') P(g, [[dx - 2.6, 11], [dx, 6], [dx + 2.6, 11]], '#ddd6c4');
      }
      g.restore();
      return;
    }
    case 'shafts': {
      g.save();
      g.translate(16, 16);
      g.rotate(-Math.PI / 4);
      for (const dx of [-5.5, 0, 5.5]) P(g, [[dx - 0.9, -11], [dx + 0.9, -11], [dx + 0.9, 11], [dx - 0.9, 11]], '#a8845c');
      g.restore();
      return;
    }
    case 'arrowheads': {
      g.save();
      g.translate(16, 16);
      for (const [dx, dy] of [[-7, -4], [0, -8], [7, -4], [-3.5, 5], [3.5, 5]]) P(g, [[dx - 3.4, dy + 3], [dx, dy - 4.5], [dx + 3.4, dy + 3]], C);
      g.restore();
      return;
    }
    case 'shortbow': case 'longbow': {
      const r = piece === 'longbow' ? 14 : 11;
      g.strokeStyle = OL;
      g.lineWidth = 4.2;
      g.beginPath();
      g.arc(10, 22, r, -1.45, 0.15);
      g.stroke();
      g.strokeStyle = C;
      g.lineWidth = 2.6;
      g.stroke();
      g.strokeStyle = '#e8e2d0';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(10 + r * Math.cos(-1.45), 22 + r * Math.sin(-1.45));
      g.lineTo(10 + r * Math.cos(0.15), 22 + r * Math.sin(0.15));
      g.stroke();
      if (m.trim) (g.fillStyle = m.trim), g.fillRect(19, 13, 3, 3);
      return;
    }
    case 'crossbow': {
      g.save();
      g.translate(16, 16);
      g.rotate(-0.6);
      P(g, [[-2, -4], [2, -4], [2, 14], [-2, 14]], C);
      g.strokeStyle = OL;
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(0, 2, 12, -2.7, -0.44);
      g.stroke();
      g.strokeStyle = shade(METALS[look.tier - 1].colour, 1);
      g.lineWidth = 2;
      g.stroke();
      g.strokeStyle = '#e8e2d0';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-10.8, -3);
      g.lineTo(0, 5);
      g.lineTo(10.8, -3);
      g.stroke();
      g.restore();
      return;
    }
  }
  if (piece === 'whip') { // coiled, the handle at the lower right
    g.lineCap = 'round';
    for (const [width, colour] of [[4.4, OL], [2.4, C]]) {
      g.lineWidth = width;
      g.strokeStyle = colour;
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const a = Math.PI / 2 + i * 0.19, r = 11 - i * 0.14;
        g[i ? 'lineTo' : 'moveTo'](15 + Math.cos(a) * r, 15 + Math.sin(a) * r);
      }
      g.stroke();
    }
    g.lineWidth = 1.6;
    P(g, [[14, 24], [27, 26], [26.4, 30], [13.6, 28]], look.material === 'blightthorn' ? '#5a3e26' : '#2e2226');
    g.fillStyle = T;
    g.fillRect(14, 23, 3, 6.4);
    return;
  }
  if (piece === 'component') { // a ring of the whip's colour about a bright heart
    g.lineWidth = 5;
    g.strokeStyle = OL;
    g.beginPath();
    g.arc(16, 16, 9, 0, 7);
    g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = C;
    g.stroke();
    P(g, [[16, 11], [20, 16], [16, 21], [12, 16]], T);
    return;
  }
  if (piece.startsWith('staff')) {
    const el = piece.split('_')[1];
    g.save();
    g.translate(16, 16);
    g.rotate(-Math.PI / 4);
    P(g, [[-1.8, -11], [1.8, -11], [2.2, 15], [-2.2, 15]], C);
    P(g, [[-1.8, -11], [-5, -14], [-3, -11], [0, -15], [3, -11], [5, -14], [1.8, -11]], C);
    if (el) {
      glowRing(g, EL[el], 0, -14, 7);
      g.fillStyle = EL[el];
      g.beginPath();
      g.arc(0, -14, 3.4, 0, 7);
      g.fill();
      g.stroke();
    }
    if (m.trim) (g.fillStyle = m.trim), g.fillRect(-2.2, 0, 4.4, 2);
    g.restore();
    return;
  }
  switch (piece) {
    case 'meat': // a joint with the bone showing
      g.strokeStyle = OL; g.lineWidth = 5; g.beginPath(); g.moveTo(18, 14); g.lineTo(26, 6); g.stroke();
      g.strokeStyle = '#d8d0ba'; g.lineWidth = 3; g.stroke(); g.lineWidth = 1.6;
      P(g, [[5, 20], [8, 13], [15, 9], [22, 12], [23, 19], [17, 26], [9, 27]], C);
      return;
    case 'dish': // a bowl heaped with it
      P(g, [[7, 15], [11, 10], [17, 8], [23, 11], [25, 15]], C);
      P(g, [[4, 15], [28, 15], [24, 24], [19, 27], [13, 27], [8, 24]], '#5a3e2a');
      return;
    case 'fish':
      P(g, [[4, 16], [11, 10], [20, 11], [24, 16], [20, 21], [11, 22]], C);
      P(g, [[24, 16], [29, 10], [29, 22]], C);
      return;
    case 'powder':
      P(g, [[4, 26], [10, 18], [16, 11], [22, 17], [28, 26]], C);
      return;
    case 'bar': P(g, [[4, 22], [9, 11], [28, 11], [26, 22]], C); g.fillStyle = '#fff6'; g.fillRect(10, 13, 15, 2); return;
    case 'logs':
      g.save(); g.translate(16, 16); g.rotate(-0.5);
      for (const o of [-5, 5]) { g.fillStyle = C; g.strokeStyle = OL; g.beginPath(); g.roundRect(-12, o - 4, 24, 8, 4); g.fill(); g.stroke(); g.fillStyle = shade(C, 1.4); g.beginPath(); g.ellipse(11, o, 2.5, 3.6, 0, 0, 7); g.fill(); g.stroke(); }
      g.restore(); return;
    case 'ore': P(g, [[6, 20], [10, 9], [20, 6], [27, 13], [26, 24], [14, 27]], '#55505a'); g.fillStyle = C; for (const [x, y] of [[12, 13], [19, 11], [16, 20], [22, 18], [10, 21]]) g.fillRect(x, y, 3, 3); return;
    case 'herb': g.strokeStyle = '#3f5a34'; g.lineWidth = 2; for (const x of [9, 16, 23]) { g.beginPath(); g.moveTo(16, 28); g.quadraticCurveTo(x, 20, x, 9); g.stroke(); g.fillStyle = C; g.beginPath(); g.arc(x, 8, 4, 0, 7); g.fill(); } return;
    case 'vial': case 'potion': g.strokeStyle = OL; g.lineWidth = 1.5; g.fillStyle = '#c4d4d6'; g.fillRect(13, 4, 6, 8); g.fillStyle = '#7a5228'; g.fillRect(13, 3, 6, 4); g.fillStyle = look.piece === 'potion' ? C : 'rgba(196,212,214,.45)'; g.beginPath(); g.arc(16, 20, 9, 0, 7); g.fill(); g.stroke(); return;
    case 'tallow': g.fillStyle = C; g.strokeStyle = OL; g.lineWidth = 1.5; g.fillRect(8, 14, 16, 12); g.strokeRect(8, 14, 16, 12); g.fillRect(12, 9, 9, 5); g.strokeRect(12, 9, 9, 5); return;
    case 'aether': case 'trophy': P(g, [[16, 3], [25, 13], [21, 27], [11, 27], [7, 13]], C); return;
    case 'seed': P(g, [[9, 26], [7, 12], [13, 5], [23, 6], [25, 20], [19, 27]], '#7a5c38'); g.fillStyle = C; for (const [x, y] of [[13, 13], [19, 12], [16, 19], [12, 20], [20, 20]]) { g.beginPath(); g.ellipse(x, y, 2.2, 3.2, 0.6, 0, 7); g.fill(); } return;
    case 'produce': g.fillStyle = C; g.strokeStyle = OL; g.beginPath(); g.arc(16, 18, 9.5, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#4a7a34'; g.fillRect(15, 5, 2.4, 5); P(g, [[16, 6], [21, 2], [24, 6], [19, 8]], '#5a8a3a'); g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(12.5, 14, 3, 0, 7); g.fill(); return;
    case 'orb': g.fillStyle = C; g.strokeStyle = OL; g.beginPath(); g.arc(16, 16, 9, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ffffff88'; g.beginPath(); g.arc(13, 12, 3, 0, 7); g.fill(); return;
    case 'thread': g.fillStyle = '#8a6a44'; g.fillRect(9, 6, 14, 3); g.fillRect(9, 23, 14, 3); g.fillStyle = C; g.fillRect(10, 9, 12, 14); g.strokeRect(10, 9, 12, 14); g.strokeStyle = shade(C, 0.7); for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(10, 11 + k * 3.5); g.lineTo(22, 12 + k * 3.5); g.stroke(); } return;
    case 'material':
      if (look.family === 'fabric') { P(g, [[5, 9], [24, 6], [27, 22], [8, 26]], C); g.strokeStyle = T; g.beginPath(); g.moveTo(7, 12); g.lineTo(25, 9); g.stroke(); return; }
      P(g, [[8, 6], [16, 3], [24, 6], [27, 14], [24, 26], [16, 29], [8, 26], [5, 14]], C);
      g.strokeStyle = shade(C, 0.65); for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(10 + k * 4, 9); g.lineTo(9 + k * 4, 23); g.stroke(); }
      if (look.material === 'studded') { g.fillStyle = '#c8ccd0'; for (const [x, y] of [[11, 10], [21, 10], [11, 21], [21, 21], [16, 15]]) g.fillRect(x - 1, y - 1, 2.4, 2.4); }
      return;
  }
  // Armour pieces: silhouettes per slot, varied for light/heavy and family.
  const fam = look.family;
  switch (piece) {
    case 'head':
      if (fam === 'fabric' && !heavy) { P(g, [[4, 24], [28, 24], [20, 20], [18, 4], [15, 9], [12, 20]], C); g.fillStyle = T; g.fillRect(9, 19, 14, 2.5); return; }
      if (fam === 'hide' && !heavy) { P(g, [[7, 26], [6, 13], [11, 6], [21, 6], [26, 13], [25, 26], [21, 26], [21, 16], [11, 16], [11, 26]], C); return; }
      P(g, [[6, 23], [6, 12], [10, 6], [22, 6], [26, 12], [26, 23]], C);
      if (heavy) { g.fillStyle = '#0a0808'; g.fillRect(9, 13, 14, 2.4); for (const x of [12, 16, 20]) g.fillRect(x - 0.7, 17, 1.4, 1.4); }
      else { g.fillStyle = '#e0b090'; g.fillRect(10, 13, 12, 10); g.fillStyle = C; g.fillRect(15, 10, 2, 9); }
      if (m.trim) { g.fillStyle = m.trim; g.fillRect(15.2, 5, 1.6, 6); }
      return;
    case 'body':
      P(g, [[8, 7], [13, 5], [16, 8], [19, 5], [24, 7], [28, 13], [24, 15], [23, 27], [9, 27], [8, 15], [4, 13]], C);
      if (fam === 'metal' && !heavy) { g.fillStyle = shade(C, 0.75); for (let y = 10; y < 26; y += 3) for (let x = 10; x < 23; x += 3) g.fillRect(x + ((y / 3) % 2), y, 1.5, 1.5); }
      else if (heavy && fam === 'metal') { g.strokeStyle = '#0004'; g.beginPath(); g.moveTo(16, 10); g.lineTo(16, 26); g.moveTo(9, 17); g.lineTo(23, 17); g.stroke(); }
      if (fam === 'fabric') { g.fillStyle = T; g.fillRect(15, 8, 2, 19); }
      if (m.trim && fam !== 'fabric') { g.fillStyle = m.trim; g.fillRect(9, 25, 14, 2); }
      if (m.glow) { g.fillStyle = m.glow; g.fillRect(14.5, 14, 3, 3); }
      return;
    case 'legs':
      if (fam === 'fabric' && !heavy) { P(g, [[10, 5], [22, 5], [26, 27], [6, 27]], C); g.fillStyle = T; g.fillRect(6.5, 24, 19, 2.5); return; }
      P(g, [[9, 5], [23, 5], [24, 27], [18, 27], [16, 13], [14, 27], [8, 27]], C);
      if (heavy) { g.fillStyle = m.trim ?? shade(C, 1.3); g.fillRect(9, 16, 4, 3); g.fillRect(19, 16, 4, 3); }
      return;
    case 'hands':
      for (const [x, s] of [[10, 1], [22, -1]]) { P(g, [[x - 5, 26], [x - 5, 14], [x - 3, 8], [x + 3, 8], [x + 5, 14], [x + 5, 26]], C); g.fillStyle = m.trim ?? D; g.fillRect(x - 5, 22, 10, 3); void s; }
      return;
    case 'feet':
      for (const x of [7, 18]) { P(g, [[x, 6], [x + 7, 6], [x + 7, 22], [x + 10, 25], [x + 10, 28], [x, 28]], C); g.fillStyle = m.trim ?? D; g.fillRect(x, 8, 7, 3); }
      return;
    case 'offhand':
      if (fam === 'fabric') {
        if (!heavy) { P(g, [[7, 6], [25, 6], [25, 27], [7, 27]], C); g.fillStyle = '#e8e0c8'; g.fillRect(9, 7, 2, 19); g.fillStyle = T; g.beginPath(); g.arc(17, 16, 3.5, 0, 7); g.fill(); return; }
        g.fillStyle = C; g.strokeStyle = OL; g.beginPath(); g.arc(16, 16, 11, 0, 7); g.fill(); g.stroke(); g.strokeStyle = T; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 8); g.lineTo(22, 16); g.lineTo(16, 24); g.lineTo(10, 16); g.closePath(); g.stroke(); return;
      }
      if (!heavy) { g.fillStyle = C; g.strokeStyle = OL; g.beginPath(); g.arc(16, 16, 11, 0, 7); g.fill(); g.stroke(); g.fillStyle = m.trim ?? shade(C, 1.4); g.beginPath(); g.arc(16, 16, 3.5, 0, 7); g.fill(); g.stroke(); return; }
      P(g, [[16, 3], [27, 7], [26, 17], [16, 29], [6, 17], [5, 7]], C); g.strokeStyle = m.trim ?? shade(C, 1.4); g.lineWidth = 2; g.beginPath(); g.moveTo(16, 6); g.lineTo(16, 25); g.moveTo(8, 12); g.lineTo(24, 12); g.stroke();
      return;
    case 'back':
      if (fam === 'hide' && !heavy) { g.save(); g.translate(16, 16); g.rotate(0.5); P(g, [[-4, -10], [4, -10], [4, 13], [-4, 13]], C); g.strokeStyle = '#e8e2d0'; for (const x of [-2, 0, 2]) { g.beginPath(); g.moveTo(x, -10); g.lineTo(x, -15); g.stroke(); } g.restore(); return; }
      P(g, [[10, 4], [22, 4], heavy ? [27, 28] : [25, 26], [16, heavy ? 25 : 23], heavy ? [5, 28] : [7, 26]], C); if (m.trim) { g.fillStyle = m.trim; g.fillRect(10, 4, 12, 2.5); }
      return;
  }
}
