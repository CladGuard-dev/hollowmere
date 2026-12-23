import { loadGameData } from './dist/index.js';
const G = loadGameData(); const bad = [];
for (const q of G.deeds) {
  if (q.tier === 'errand') continue;
  const lv = Object.fromEntries(q.requires.skills);
  for (const s of q.steps) {
    const c = s.check; if (c.kind !== 'stat' || c.stat === 'fires') continue;
    const node = G.nodes.find((n) => `gather_${n.key}` === c.stat), npc = G.npcs.find((n) => `kill_${n.key}` === c.stat);
    const r = G.recipes.find((r) => c.stat === `make_${r.key}` || (r.output && (c.stat === `smelt_${r.output.item}` || c.stat === `cook_${r.output.item}`)));
    if (node) { if ((lv[node.skill] ?? 0) < node.level) bad.push(`${q.id} ${c.stat} needs ${node.skill} ${node.level} has ${lv[node.skill] ?? '-'}`); }
    else if (r) { if ((lv[r.skill] ?? 0) < r.level) bad.push(`${q.id} ${c.stat} needs ${r.skill} ${r.level} has ${lv[r.skill] ?? '-'}`); }
    else if (!npc) bad.push(`${q.id} unknown ${c.stat}`);
  }
}
console.log(bad.join('\n'));
