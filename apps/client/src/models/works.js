// The workplaces that finished quests open (game-data unlocks.ts), built from the same few solids the
// other street furniture uses. game.js hands in its helpers: add(mesh), box, cylinder, material, glow.
export function worksModel(key, { g, addM, Bx, Cy, std }) {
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
  } else add(Bx(.6, .4, .6), wood, 0, .2, 0);
}
