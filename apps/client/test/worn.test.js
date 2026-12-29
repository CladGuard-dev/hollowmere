import './three-stub.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData } from '@hollowmere/game-data';
import { figureParts } from '../src/models/figure.js';
import { itemDef, wornColours } from '../src/gear-art.js';

// A worn item whose look has no model stops the whole figure being built, for everyone who can see them.
test('every armour, shield and back item can be put on a figure', () => {
  const broken = [];
  for (const i of loadGameData().items) {
    const slot = i.equip?.slot;
    if (!['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'].includes(slot)) continue;
    try { figureParts({ tunic: 0x554433, hair: 0x221100, skin: 0xc98d6c }, { [slot]: wornColours(itemDef(i.key).look, slot) }); } catch (e) { broken.push(`${i.key}: ${e.message}`); }
  }
  assert.deepEqual(broken, []);
});

// An off hand emptied for work or an emote must not stop the figure being built: it throws in the middle of a
// frame, and the screen stays still until the page is refreshed.
test('a slot with nothing in it is passed over', () => {
  assert.doesNotThrow(() => figureParts({ tunic: 0x554433, hair: 0x221100, skin: 0xc98d6c }, { offhand: undefined }));
});
