// Which module smiths each family of gear: every worn item is drawn by one of these. To add a family, write
// gear/<family>.js with the same exports and add a line to the tables below.
//   ARMOUR[fam]: under(w, part), handTone(g), head(P, w, x), body(P, w, x), hips(T, w, side, x),
//                arm(U, F, w, side, armX, x, gloved), hands(F, g, side, armX, x), legs(T, S, w, side, x, k),
//                feet(S, w, side, x, k), shield(P, w, armX, x), cape(P, w, x)
//     where P/U/F/T/S are the bone geometries being written and x is figure.js's figure context.
//   WEAPONS[fam](piece, tier, material): the held geometry, or null to leave it to the game's own weapon table.
// Posing: grip.js sets a hand on any point (solveArm) and lays a held thing along a direction (holdAlong); a
// weapon's origin is HAND in the leading forearm. twohand.js carries and swings the two-handed melee weapons on
// top of it. Bows and crossbows are posed by bowpose.js, staves by castpose.js, whips (handle and
// moving lash) by whip.js.
import { pack, modelMat } from '../kit.js';
import * as metal from './metal.js';
import { meleeGeo, thrownGeo, scraperKnifeGeo } from './melee.js';
import { toolGeo } from './tools.js';
import * as hide from './hide.js';
import * as fabric from './fabric.js';
import * as work from './work.js';
import * as crown from './crowns.js';
import * as fair from './fair.js';
import * as chronicle from './chronicle.js';
import { rangedGeo } from './ranged.js';
import { staffGeo } from './staves.js';
import { whipGeo } from './whip.js';
import { relicGeo } from './relic.js';
import { scytheGeo } from './scythe.js';
import * as relicArmour from './relic-armour.js';

export const ARMOUR = { metal, hide, fabric, work, crown, fair, chronicle, relic: relicArmour }; /* crowns have only a head */
/* wood makes staves, bows and crossbows: each module answers only for its own pieces */
export const WEAPONS = { metal: (piece, tier, material, dye) => (dye && piece === 'dagger' ? scraperKnifeGeo() : thrownGeo(piece, tier) || meleeGeo(piece, tier) || toolGeo(piece, tier)) /* a dyed blade is the Scraper's */, wood: (piece, tier, material, dye, great) => staffGeo(piece, tier) || rangedGeo(piece, tier, great), whip: (piece, tier, material) => whipGeo(material), fair: (piece) => fair.weapon(piece), reaper: () => scytheGeo(), relic: (piece, tier, god) => relicGeo(piece, god) };
export const weaponGeo = (look) => (look && WEAPONS[look.family]?.(look.piece, look.tier, look.material, look.dye, look.great)) || null;

/** A shield on its own, centred on its grip and facing -x: for the screenshot studio. */
export function shieldPreview(fam, tier, heavy) {
  const x = { SHOULDER_Y: 0, ELBOW: 0 }, P = pack([-0.095, -0.14, 0.03]);
  ARMOUR[fam].shield(P, { tier, heavy }, 0, x);
  return new THREE.Mesh(P.build(), modelMat());
}
