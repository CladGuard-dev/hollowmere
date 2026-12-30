// The workplaces that finished quests open (game-data unlocks.ts), built from the same few solids the
// other street furniture uses. game.js hands in its helpers: add(mesh), box, cylinder, material, glow.
export function worksModel(key, { g, addM, Bx, Cy, std, glow, open = null }) {
  if (open !== null) crossing(key, { g, addM, Bx, Cy, std, glow, open });
  const wood = std(0x5a4026, .9), dark = std(0x33261a, .92), stone = std(0x625d56, .95), iron = std(0x2c2e33, .6),
    water = std(0x2a3a36, .25), pale = std(0xb8ab8c, .95), wool = std(0xa9a08c, 1), rust = std(0x6a3a26, .85);
  const add = (geo, mat, x = 0, y = 0, z = 0) => addM(g, geo, mat, x, y, z);
  const vat = (liquid) => {
    add(Cy(.4, .34, .6, 10), wood, 0, .3, 0);
    for (const y of [.12, .48]) add(Cy(.405, .39, .05, 10), iron, 0, y, 0);
    add(Cy(.35, .35, .02, 10), liquid, 0, .61, 0);
  };
  const posts = (w, h, mat) => { for (const x of [-w, w]) add(Bx(.1, h, .1), mat, x, h / 2, 0); };
  // The later quests' places borrow a shape that suits what they are.
  key = { coal_truck: 'truck', steam_hammer: 'anvil', infernal_basin: 'basin', brewery: 'stack', granite_basin: 'truck', keep_net: 'pier_net', strongbox: 'chests',
    reed_jetty: 'pier', spirit_pier: 'pier', mooring_pier: 'pier', alder_mooring: 'pier', mushroom_cave: 'cellar', seam: 'truck', yew_stack: 'logs', sluice: 'pier_net',
    poacher_stash: 'stack', herb_patch: 'bed', fletch_depot: 'bench', silo: 'silo', vial_rack: 'stack', freight_depot: 'chests', munitions: 'stack',
    outpost_vault: 'chests', backroom_vault: 'chests', silk_loom: 'wheel' }[key] ?? key;
  if (key === 'truck') {
    add(Bx(.82, .34, .52), rust, 0, .34, 0); add(Bx(.88, .06, .58), iron, 0, .53, 0);
    for (const x of [-.28, .28]) for (const z of [-.3, .3]) add(Cy(.12, .12, .07, 10), iron, x, .13, z).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) add(Bx(.2, .16, .18), i % 2 ? dark : std(0x141418, .7), -.28 + (i % 4) * .19, .6 + (i > 3 ? .08 : 0), (i > 3 ? -.06 : .08)).rotation.y = i;
  } else if (key === 'anvil') {
    add(Bx(.7, .2, .5), stone, 0, .1, 0); add(Bx(.4, .22, .3), iron, 0, .31, 0); posts(.4, 1.3, dark); add(Bx(.9, .1, .14), dark, 0, 1.3, 0);
    add(Cy(.06, .06, .5, 8), pale, 0, 1.02, 0); add(Bx(.34, .2, .28), iron, 0, .72, 0);
  } else if (key === 'stack') {
    for (const [x, y, z] of [[-.22, .18, 0], [.24, .18, .06], [0, .52, .02]]) { add(Bx(.4, .34, .4), wood, x, y, z); add(Bx(.42, .05, .42), iron, x, y, z); }
  } else if (key === 'chests') {
    add(Bx(.62, .34, .42), dark, -.08, .17, 0); add(Bx(.66, .1, .46), wood, -.08, .39, 0); add(Bx(.08, .14, .04), iron, -.08, .28, .23);
    add(Bx(.3, .26, .3), dark, .34, .13, .12); for (const x of [-.32, .16]) add(Bx(.05, .46, .48), iron, x, .23, 0);
  } else if (key === 'pier' || key === 'pier_net') {
    for (let i = 0; i < 5; i++) add(Bx(.16, .06, .8), i % 2 ? wood : dark, -.36 + i * .18, .26, 0);
    for (const x of [-.4, .4]) for (const z of [-.36, .36]) add(Cy(.05, .06, .6, 6), dark, x, .3, z);
    if (key === 'pier') { add(Cy(.04, .04, .7, 6), dark, .4, .75, -.36); add(Bx(.1, .12, .1), std(0x8a6a30, .5), .4, 1.14, -.36); }
    else { add(Bx(.5, .08, .5), water, -.05, .32, 0); for (let i = 0; i < 4; i++) add(Bx(.54, .012, .012), pale, -.05, .38, -.2 + i * .13); }
  } else if (key === 'logs') {
    for (const [x, y] of [[-.26, .14], [.02, .14], [.3, .14], [-.12, .37], [.16, .37], [.02, .59]]) add(Cy(.13, .13, .8, 8), wood, x, y, 0).rotation.x = Math.PI / 2;
  } else if (key === 'bed') {
    for (const [x, z, w, d] of [[0, -.4, .9, .08], [0, .4, .9, .08], [-.43, 0, .08, .76], [.43, 0, .08, .76]]) add(Bx(w, .24, d), stone, x, .12, z);
    add(Bx(.78, .1, .72), dark, 0, .06, 0); for (let i = 0; i < 9; i++) add(Cy(.001, .06, .24, 5), std(0x3f5230, .9), -.22 + (i % 3) * .22, .22, -.2 + Math.floor(i / 3) * .2);
  } else if (key === 'silo') {
    add(Cy(.36, .4, 1.1, 10), wood, 0, .55, 0); for (const y of [.2, .9]) add(Cy(.405, .405, .05, 10), iron, 0, y, 0); add(Cy(.02, .44, .36, 10), dark, 0, 1.28, 0);
  } else if (key === 'hopper') {
    add(Cy(.34, .42, .42, 8), rust, 0, .21, -.05); add(Bx(.2, .18, .06), dark, 0, .18, .34);
    posts(.34, 1.1, dark);
    add(Cy(.34, .09, .42, 4), wood, 0, .92, -.05).rotation.y = Math.PI / 4; add(Bx(.82, .07, .08), dark, 0, 1.16, -.05);
    add(Bx(.22, .2, .2), pale, .38, .1, .26);
  } else if (key === 'crock') {
    add(Bx(.7, .34, .5), dark, 0, .17, 0); add(Cy(.22, .27, .36, 10), std(0x7a5236, .8), 0, .52, 0);
    add(Cy(.25, .25, .06, 10), pale, 0, .73, 0); add(Bx(.08, .06, .08), wood, 0, .79, 0);
  } else if (key === 'basin_rack') {
    add(Bx(.42, .44, .46), stone, -.24, .22, 0); add(Bx(.34, .03, .38), water, -.24, .45, 0);
    add(Bx(.05, .42, .05), iron, -.24, .66, -.2); add(Bx(.05, .05, .18), iron, -.24, .86, -.12);
    for (const x of [.12, .5]) add(Bx(.05, .86, .08), dark, x, .43, 0);
    const glass = std(0x9ab4b8, .15);
    for (const y of [.34, .7]) { add(Bx(.44, .04, .26), wood, .31, y, 0); for (const x of [.2, .31, .42]) { add(Cy(.042, .048, .12, 6), glass, x, y + .08, .02); add(Cy(.016, .016, .06, 5), glass, x, y + .17, .02); } }
  } else if (key === 'cellar') {
    add(Bx(.94, .2, .82), stone, 0, .1, 0);
    for (const x of [-.21, .21]) { add(Bx(.4, .08, .72), wood, x, .25, 0); for (const z of [-.22, .22]) add(Bx(.41, .02, .07), iron, x, .3, z); add(Bx(.06, .04, .14), iron, x * .25, .31, 0); }
  } else if (key === 'fernwick_gap' || key === 'thistle_gap') {
    for (const [x, h] of [[-.36, .72], [.36, .6]]) { add(Bx(.3, h, .34), stone, x, h / 2, 0); add(Bx(.34, .08, .38), dark, x, h + .03, 0); }
    add(Bx(.22, .14, .2), stone, -.05, .07, .28).rotation.y = .5; add(Bx(.18, .12, .16), stone, .12, .06, -.24).rotation.y = -.7;
  } else if (key === 'larkhollow_stile' || key === 'kestrel_stile') {
    posts(.4, .82, wood);
    for (const y of [.34, .62]) add(Bx(.82, .09, .06), wood, 0, y, 0);
    add(Bx(.42, .07, .26), dark, 0, .2, .2); add(Bx(.42, .07, .26), dark, 0, .2, -.2); add(Bx(.09, .06, .05), wool, .37, .66, .06);
  } else if (key === 'tannery') {
    vat(std(0x55544a, .3)); posts(.46, 1.05, dark); add(Bx(1.0, .07, .07), dark, 0, 1.05, 0);
    add(Bx(.46, .5, .03), std(0x7d5228, .95), 0, .78, 0);
  } else if (key === 'brine_vat') {
    vat(water); add(Cy(.24, .24, .12, 10), stone, 0, .68, 0); add(Cy(.04, .04, .14, 6), dark, 0, .72, 0);
  } else if (key === 'bench') {
    add(Bx(.92, .09, .46), wood, 0, .56, 0);
    for (const x of [-.38, .38]) for (const z of [-.16, .16]) add(Bx(.08, .52, .08), dark, x, .26, z);
    for (let i = 0; i < 6; i++) add(Cy(.012, .012, .5, 4), pale, -.14 + i * .055, .63, 0).rotation.x = Math.PI / 2;
    add(Cy(.07, .08, .14, 8), iron, .32, .68, .05); add(Bx(.18, .08, .14), dark, -.32, .65, -.05);
  } else if (key === 'wheel') {
    add(Bx(.86, .08, .28), wood, 0, .3, 0); for (const x of [-.34, .34]) add(Bx(.08, .3, .2), dark, x, .15, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.33, .028, 5, 20), dark); rim.position.set(-.14, .72, 0); g.add(rim);
    for (let i = 0; i < 4; i++) add(Bx(.64, .022, .022), wood, -.14, .72, 0).rotation.z = i * Math.PI / 4;
    add(Bx(.06, .5, .06), wood, -.14, .5, -.08); add(Bx(.06, .42, .06), wood, .32, .52, 0); add(Cy(.035, .035, .26, 6), wool, .32, .74, 0).rotation.x = Math.PI / 2;
  } else if (key === 'basin') {
    add(Cy(.42, .3, .34, 10), stone, 0, .17, 0); add(Cy(.33, .33, .03, 10), dark, 0, .34, 0);
    add(Cy(.24, .24, .1, 12), std(0x7a756c, .9), 0, .56, 0).rotation.x = Math.PI / 2; add(Bx(.04, .04, .6), iron, 0, .56, .1);
    for (let i = 0; i < 5; i++) add(Bx(.07, .06, .07), iron, Math.cos(i * 1.7) * .2, .38, Math.sin(i * 1.7) * .2).rotation.y = i;
  } else if (key === 'reed_dugout' || key === 'moss_dugout') {
    add(Bx(.36, .2, .96), wood, -.12, .14, 0); add(Bx(.22, .08, .76), dark, -.12, .24, 0);
    add(Cy(.06, .07, .9, 6), dark, .36, .45, -.28); add(Cy(.08, .08, .08, 8), pale, .36, .7, -.28);
    add(Bx(.04, .04, .9), wood, .2, .08, .1).rotation.y = .3;
  } else if (key === 'soil_bed') {
    add(Bx(.92, .2, .7), wood, 0, .1, 0); add(Bx(.8, .06, .58), std(0x231a12, 1), 0, .22, 0);
    for (let i = 0; i < 6; i++) add(Bx(.06, .14, .06), std(0x46603a, .9), (i % 3 - 1) * .24, .32, (i < 3 ? -.14 : .14));
  } else if (key === 'kestrel_ladder' || key === 'bracken_ladder') {
    for (const x of [-.22, .22]) add(Bx(.07, 1.5, .07), dark, x, .72, 0).rotation.x = -.22;
    for (let i = 0; i < 6; i++) add(Bx(.44, .05, .05), wood, 0, .18 + i * .23, .13 - i * .05);
  } else if (key === 'east_anvil') {
    add(Cy(.26, .3, .36, 9), wood, 0, .18, 0); add(Bx(.22, .14, .2), iron, 0, .43, 0); add(Bx(.6, .14, .26), iron, 0, .56, 0);
    add(Bx(.3, .02, .2), std(0x8a8e96, .4), -.08, .64, 0); add(Cy(.01, .11, .26, 6), iron, .42, .57, 0).rotation.z = -Math.PI / 2;
  } else if (key === 'orchard_gate' || key === 'orchard_far') {
    posts(.44, 1.0, wood);
    for (const x of [-.24, -.08, .08, .24]) add(Bx(.11, .72, .05), wood, x, .42, 0);
    for (const y of [.24, .62]) add(Bx(.76, .08, .07), dark, 0, y, .02);
    for (const x of [-.56, .56]) add(Bx(.22, .5, .4), std(0x26321e, 1), x, .25, 0);
  } else if (key === 'depot') {
    add(Bx(.9, .62, .6), wood, 0, .31, 0); add(Bx(.96, .1, .66), dark, 0, .67, 0);
    for (const x of [-.3, 0, .3]) { add(Bx(.06, .64, .63), iron, x, .32, 0); add(Bx(.09, .11, .05), rust, x + .12, .42, .32); }
  } else if (key === 'traps') {
    for (const [x, z] of [[-.26, -.1], [.24, .16]]) { add(Cy(.17, .23, .52, 8), std(0x6e5a36, 1), x, .2, z).rotation.z = Math.PI / 2; for (const dx of [-.16, .08]) add(Cy(.215, .215, .04, 8), dark, x + dx, .2, z).rotation.z = Math.PI / 2; }
    add(Cy(.04, .05, .8, 6), dark, -.4, .4, .26); add(Bx(.7, .02, .02), pale, -.06, .5, .2).rotation.y = .25;
  } else if (key === 'dusk_crevice' || key === 'gorse_crevice') {
    for (const [x, h, r] of [[-.34, .96, .18], [.34, .82, -.22]]) { const m = add(Cy(.16, .36, h, 6), stone, x, h / 2, 0); m.rotation.z = -r * .5; m.rotation.y = r * 3; }
    add(Bx(.2, .7, .1), std(0x0b0a0a, 1), 0, .35, -.05);
  } else if (key === 'planer') {
    posts(.4, .5, dark); add(Bx(1.0, .12, .42), wood, 0, .54, 0); add(Bx(.22, .14, .3), dark, .1, .67, 0);
    add(Bx(.05, .1, .34), std(0x8a8e96, .4), .24, .65, 0); for (const z of [-.12, .06]) add(Bx(.7, .04, .05), pale, -.1, .07, z).rotation.y = z;
  } else if (key === 'kiln') {
    add(Cy(.44, .46, .42, 10), rust, 0, .21, 0); add(Cy(.22, .44, .36, 10), rust, 0, .6, 0); add(Cy(.12, .14, .34, 8), dark, 0, .93, 0);
    add(Bx(.26, .24, .08), dark, 0, .14, .43); add(Bx(.16, .1, .04), std(0xb5521c, .7), 0, .09, .47);
  } else if (key === 'bog_cut') {
    add(Bx(.94, .04, .6), water, 0, .03, 0); for (const z of [-.36, .36]) add(Bx(1.0, .14, .12), std(0x2a2016, 1), 0, .07, z);
    for (const [x, z] of [[-.24, .08], [.12, -.1], [.32, .12]]) add(Bx(.16, .12, .14), rust, x, .1, z).rotation.y = x * 5;
    add(Cy(.03, .03, .9, 6), wood, -.42, .45, -.38).rotation.z = .3;
  } else if (key === 'smokehouse') {
    add(Bx(.8, .8, .66), dark, 0, .4, 0); for (const x of [-.22, .22]) add(Bx(.5, .06, .76), std(0x1c1610, 1), x, .9, 0).rotation.z = x > 0 ? -.45 : .45;
    add(Bx(.3, .5, .04), std(0x0e0b08, 1), 0, .25, .34); for (const x of [-.32, .32]) add(Bx(.08, .24, .04), std(0x8a8f86, .5), x, .5, .36);
    add(Cy(.07, .09, .3, 6), iron, .2, 1.1, 0);
  } else if (key === 'basin_recycle') {
    add(Cy(.44, .28, .32, 10), iron, 0, .32, 0); add(Cy(.38, .38, .03, 10), std(0x9a3a12, .6), 0, .49, 0);
    posts(.34, .18, stone); add(Bx(.05, .5, .05), pale, .18, .7, .05).rotation.z = -.4; add(Bx(.16, .05, .06), iron, .1, .52, .05);
  } else if (key === 'wall_walk' || key === 'owl_stair') {
    for (let i = 0; i < 5; i++) add(Bx(.7, .16 * (i + 1), .18), stone, 0, .08 * (i + 1), .36 - i * .18);
    add(Bx(.12, .03, .1), pale, -.2, .5, 0); add(Bx(.1, .12, .18), std(0x101014, 1), .22, .88, -.36);
  } else if (key === 'clay_pit') {
    add(Cy(.46, .4, .18, 12), wood, 0, .09, 0); add(Cy(.41, .41, .02, 12), std(0x57524c, .5), 0, .19, 0);
    add(Bx(.86, .04, .05), dark, 0, .26, .06); add(Cy(.18, .18, .05, 10), pale, .05, .29, .06); add(Bx(.07, .06, .07), std(0x3a7a6a, .3), -.2, .22, -.16);
  } else if (key === 'charcoal_kiln') {
    add(Cy(.2, .48, .62, 10), std(0x2e2a1c, 1), 0, .31, 0); add(Cy(.08, .14, .14, 8), dark, 0, .68, 0);
    for (const a of [0, 2.1, 4.2]) add(Bx(.1, .09, .05), std(0x9a3a12, .7), Math.sin(a) * .42, .1, Math.cos(a) * .42).rotation.y = a;
  } else if (key === 'strongroom') {
    add(Bx(.9, 1.0, .3), wood, 0, .5, -.1); add(Bx(.56, .8, .05), dark, 0, .4, .08);
    for (const x of [-.18, 0, .18]) add(Bx(.04, .76, .04), iron, x, .4, .12); for (const y of [.2, .62]) add(Bx(.56, .05, .04), iron, 0, y, .13);
    add(Bx(1.0, .08, .44), dark, 0, 1.04, -.08);
  } else if (key === 'sedge_loom') {
    posts(.42, .92, wood); for (const y of [.2, .9]) add(Bx(.94, .07, .09), dark, 0, y, 0);
    for (let i = -5; i <= 5; i++) add(Bx(.012, .66, .012), pale, i * .065, .55, 0); add(Bx(.72, .24, .03), std(0x6a6a3a, 1), 0, .36, .02);
  } else if (key === 'grinder') {
    add(Bx(.8, .3, .6), stone, 0, .15, 0); for (const x of [-.2, .2]) add(Cy(.24, .24, .2, 12), std(0x7a756c, .9), x, .5, 0).rotation.x = Math.PI / 2;
    add(Bx(.56, .05, .05), std(0x8a5a2a, .5), 0, .5, .14); add(Bx(.3, .1, .2), dark, 0, .82, 0);
  } else if (key === 'compost') {
    for (let i = 0; i < 4; i++) for (const z of [-.34, .34]) add(Bx(.84, .09, .05), wood, 0, .08 + i * .15, z);
    posts(.42, .66, dark); add(Bx(.74, .44, .6), std(0x241c10, 1), 0, .26, 0); for (const x of [-.18, .1, .26]) add(Bx(.1, .08, .1), std(0x5a6a2a, 1), x, .52, x);
  } else if (key === 'bellows') {
    add(Cy(.3, .36, .6, 8), stone, -.14, .3, 0); add(Cy(.14, .16, .34, 8), dark, -.14, .76, 0); add(Bx(.2, .18, .04), std(0xb5521c, .7), -.14, .18, .34);
    add(Bx(.36, .2, .4), std(0x5a3a22, 1), .34, .24, 0).rotation.z = .2; add(Bx(.4, .05, .44), wood, .36, .38, 0).rotation.z = .25;
  } else if (key === 'beacon' || key === 'gate_beacon') {
    add(Cy(.34, .42, .2, 8), stone, 0, .1, 0); add(Cy(.13, .22, .96, 6), stone, 0, .66, 0);
    add(Bx(.14, .14, .14), std(0xb5421c, .3), -.09, 1.22, 0).rotation.y = .7; add(Bx(.14, .14, .14), std(0x2a5a7a, .3), .09, 1.22, 0).rotation.y = .7;
  } else add(Bx(.6, .4, .6), wood, 0, .2, 0);
}

/* A shortcut shows whether it is yours: behind the place itself, a bridge drawn up on its chains until the
   deed is done, and laid down with its lamp lit after. Boats get a sluice gate instead. */
function crossing(key, { g, addM, Bx, Cy, std, glow, open }) {
  const wood = std(0x5a4026, .9), dark = std(0x2e2016, .95), iron = std(0x2c2e33, .6), rope = std(0x8a7a58, 1);
  const add = (geo, mat, x, y, z) => addM(g, geo, mat, x, y, z);
  const boat = /dugout|pier|jetty|mooring/.test(key);
  for (const x of [-.56, .56]) { add(Cy(.06, .08, 1.5, 6), dark, x, .75, -.42); add(Cy(.09, .09, .08, 6), iron, x, 1.52, -.42); }
  if (boat) {
    add(Bx(1.2, .1, .12), dark, 0, 1.46, -.42);
    const y = open ? 1.12 : .34;
    add(Bx(.98, .6, .08), wood, 0, y, -.42);
    for (const dy of [-.2, .2]) add(Bx(1, .06, .1), iron, 0, y + dy, -.42);
    add(Cy(.012, .012, Math.max(.05, 1.4 - y), 4), rope, 0, (1.46 + y + .3) / 2, -.42);
  } else if (open) {
    for (let i = 0; i < 6; i++) add(Bx(.94, .05, .17), i % 2 ? wood : dark, 0, .05, -.5 - i * .18);
    for (const x of [-.52, .52]) { const r = add(Cy(.012, .012, 1.9, 4), rope, x, .72, -.98); r.rotation.x = .86; }
  } else {
    for (let i = 0; i < 6; i++) add(Bx(.94, .17, .06), i % 2 ? wood : dark, 0, .18 + i * .18, -.5);
    for (const y of [.3, .98]) add(Bx(.98, .05, .09), iron, 0, y, -.5);
    for (const x of [-.52, .52]) add(Cy(.02, .02, .5, 5), iron, x, 1.3, -.46).rotation.x = -.5;
  }
  if (open && glow) add(Bx(.11, .14, .11), glow(0xffa850, 2.2), .56, 1.66, -.42);
}
