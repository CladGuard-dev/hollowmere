// Where a new arrival has business beyond a border sentry. A sentry turns back anyone without a trade pass
// (10 Renown, or one from before the gate) unless something they are doing, or could take on, leads there.
// What leads where is worked out from the map and the game data, so a quest written later is let through too.
import type { GameData } from '@hollowmere/game-data';
import { resourceNodeKey, wardName, type WardName, type World } from '@hollowmere/world';

export type Check = GameData['deeds'][number]['steps'][number]['check'] | GameData['quests'][number]['steps'][number]['check'];

export function makeSentry(game: GameData, world: World, spawns: () => Iterable<{ key: string; x: number; y: number }>) {
  const zoneOf = (x: number, y: number) => wardName(world.data, x, y);
  const homeZone = (home: string | undefined) => {
    const s = home ? world.data.settlements.find((x) => x.name === home) : undefined;
    return s ? zoneOf(s.x, s.y) : null;
  };

  /* Where each creature and each gathering node is found: the warded places, and whether it is found outside them. */
  interface Found { zones: Set<WardName>; open: boolean }
  let found: { creatures: Map<string, Found>; nodes: Map<string, Found> } | null = null;
  const note = (map: Map<string, Found>, key: string, x: number, y: number) => {
    let f = map.get(key);
    if (!f) map.set(key, (f = { zones: new Set(), open: false }));
    const z = zoneOf(x, y);
    if (z) f.zones.add(z);
    else f.open = true;
  };
  function survey() {
    if (found) return found;
    const creatures = new Map<string, Found>(), nodes = new Map<string, Found>();
    for (const m of spawns()) note(creatures, m.key, m.x, m.y);
    for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
      const o = world.object(x, y);
      const key = o && resourceNodeKey(o);
      if (key) note(nodes, key, x, y);
    }
    return (found = { creatures, nodes });
  }
  /** Only the places it cannot be had without going into: nothing, if it is also found in open country. */
  const only = (f: Found | undefined): WardName[] => (f && !f.open ? [...f.zones] : []);

  const sold = new Set(game.shops.flatMap((s) => s.stock.map((i) => i.item)));
  const itemMemo = new Map<string, Found>();
  /** Where an item can be come by: bought, gathered, dropped or made. */
  function itemFound(key: string, seen: Set<string> = new Set()): Found {
    const done = itemMemo.get(key);
    if (done) return done;
    const all: Found = { zones: new Set(), open: sold.has(key) };
    if (seen.has(key)) return all;
    seen.add(key);
    const take = (f: Found) => {
      if (f.open) all.open = true;
      for (const z of f.zones) all.zones.add(z);
    };
    for (const n of game.nodes) if (n.product === key) take(survey().nodes.get(n.key) ?? { zones: new Set(), open: false });
    for (const n of game.npcs) if (n.drops.some((d) => d.item === key)) take(survey().creatures.get(n.key) ?? { zones: new Set(), open: false });
    for (const r of game.recipes) {
      if (r.output?.item !== key) continue;
      const parts = r.inputs.map((i) => itemFound(i.item, seen));
      if (parts.every((p) => p.open)) all.open = true;
      else for (const p of parts) if (!p.open) for (const z of p.zones) all.zones.add(z);
    }
    seen.delete(key);
    if (!seen.size) itemMemo.set(key, all);
    return all;
  }

  /** The warded places one step of a quest, story or task takes someone into. */
  function stepZones(c: Check): WardName[] {
    if (c.kind === 'talk') return [homeZone(c.home)].filter((z) => z !== null);
    if (c.kind === 'deliver') return [...[homeZone(c.home)].filter((z) => z !== null), ...c.items.flatMap((i) => only(itemFound(i.item)))];
    if (c.kind === 'have' || c.kind === 'wear') return only(itemFound(c.item));
    if (c.kind === 'stat') return statZones(c.stat);
    return [];
  }
  function statZones(stat: string): WardName[] {
    const [verb, ...rest] = stat.split('_'), key = rest.join('_');
    if (verb === 'kill') return only(survey().creatures.get(key));
    if (verb === 'gather') return only(survey().nodes.get(key));
    const recipe = game.recipes.find((r) => r.key === key || r.key === stat);
    return recipe ? recipe.inputs.flatMap((i) => only(itemFound(i.item))) : [];
  }

  const deedMemo = new Map<string, Set<WardName>>();
  /** Everywhere warded that a quest takes someone, from its giver to its last step. */
  function deedZones(q: GameData['deeds'][number]) {
    let z = deedMemo.get(q.id);
    if (!z) deedMemo.set(q.id, (z = new Set([homeZone(q.giver.home), ...q.steps.flatMap((s) => stepZones(s.check))].filter((v) => v !== null))));
    return z;
  }

  return { zoneOf, homeZone, stepZones, statZones, deedZones, creatureZones: (key: string) => only(survey().creatures.get(key)) };
}
