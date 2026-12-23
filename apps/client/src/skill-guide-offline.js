// Offline practice keeps the game's older, smaller rules (game.js: TREE, ROCK, SPOT and the belt tools),
// so its tips come from those tables, handed in as `legacy`. Fighting is the same creatures, so it shares
// the online working. Anything else has no tip offline, rather than one that might not be true.
import { nodeSpec } from './skill-guide-data.js';

export function offlineAdvice(skill, st, legacy, advisor) {
  const lv = st.level(skill);
  const have = (k) => st.inv.get(k) ?? 0;
  const trader = { t: 'npc', k: 'trader' };
  const buy = (key, price, what, then) => (have('coins') >= price
    ? { do: 'shop', item: key, price, text: `Buy ${what} from the Trader for ${price} coins`, spec: trader, then }
    : { do: 'fight', npc: 'mudling', text: `Earn ${price - have('coins')} more coins from mudlings, then buy ${what}`, spec: { mon: 'mudling' }, then });
  const gather = (d, spec, verb, missing) => {
    const work = { do: 'gather', text: `${verb} ${d.n.toLowerCase()}`, spec };
    const step = missing ?? work;
    return { title: d.n, xp: `${d.xp} XP each`, step, then: missing ? work.text : null, spec: step.spec, notes: ['Offline practice. Log in for the full world.'] };
  };
  if (skill === 'woodcutting') {
    const d = lv >= legacy.TREE.ash.req ? legacy.TREE.ash : legacy.TREE.pine;
    return gather(d, nodeSpec({ skill, key: d === legacy.TREE.ash ? 'yew_tree' : 'ash_tree' }), 'Chop', legacy.tools().hatchet < 0 && buy('worn_hatchet', 20, 'a worn hatchet'));
  }
  if (skill === 'mining') {
    const [d, key] = lv >= legacy.ROCK.dusk.req ? [legacy.ROCK.dusk, 'cobalt_rock'] : lv >= legacy.ROCK.grey.req ? [legacy.ROCK.grey, 'iron_rock'] : [legacy.ROCK.rust, 'tin_rock'];
    return gather(d, nodeSpec({ skill, key }), 'Mine', legacy.tools().pick < 0 && buy('worn_pick', 20, 'a worn pickaxe'));
  }
  if (skill === 'fishing') {
    const pike = lv >= legacy.SPOT.pike.req && have('rod');
    const d = pike ? legacy.SPOT.pike : legacy.SPOT.minnow;
    return gather(d, { t: 'spot', k: pike ? 'pike' : 'minnow' }, 'Fish at', !pike && !have('net') && buy('net', 10, 'a small net'));
  }
  if (['attack', 'strength', 'defence', 'hitpoints'].includes(skill)) {
    const a = advisor.advise(skill, { ...st, inv: new Map(), bank: null, worn: Array(8).fill(null) });
    return a && { ...a, chance: undefined, perHour: undefined, notes: ['Offline practice. Log in for the full world.'] };
  }
  return null;
}
