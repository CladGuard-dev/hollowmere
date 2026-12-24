import { cook, fires, give, kill, make, mine, smelt, talk, tale, type DeedIn } from './deed-kit.js';

/*
 * The medium quests (tales) of the design spec. Where the spec asks for a skill the game does not have, the
 * requirement here uses one it does: Thieving, Agility and Hunter became Ranged, Woodcutting or Crafting,
 * Prayer and Runecraft became Magic or Hitpoints, Sailing became Fishing, Construction became Woodcutting or
 * Crafting, and Survival became Hitpoints.
 */

/* ----- batch 1 ----- */
const first: DeedIn[] = [
  tale({
    id: 'T01', name: 'The Iron Spindle Guild', giver: 'trader@Larkhollow', skills: [['crafting', 30], ['ranged', 25]],
    offer: ['The Iron Spindle cut off a weaver\'s thumbs for selling outside the guild. She is my sister.', 'They want silk they cannot get. Get it first, and they will have to open the door to someone who is not theirs.'],
    steps: [
      kill('weavespider', 8, 'Kill 8 weavespiders for their silk'),
      make('weave_arcanesilk_cloth', 3, 'Weave 3 bolts of arcanesilk cloth at a loom'),
      give('trader@Larkhollow', [['arcanesilk_cloth', 3]], 'Take 3 arcanesilk cloth to the trader in Larkhollow', 'Better than anything off their frames. They will know it, and they will hate it.'),
      talk('seamstress@Larkhollow', 'Speak to Bet, who sews for the guild', 'You did this? Keep your voice down. The master counts our needles at night.', 'Tell the trader the back stair is unbarred after the second bell.'),
      talk('trader@Larkhollow', 'Tell the trader about the back stair', 'Then she goes tonight, with her hands or without them. I will not forget who paid for the door.'),
    ],
    xp: [['crafting', 3500], ['ranged', 1500]], coins: 450,
  }),
  tale({
    id: 'T02', name: 'Brine and Bilge', giver: 'inn@Duskwater', skills: [['fishing', 35], ['woodcutting', 30], ['cooking', 30]],
    offer: ['The big trawler has sat on the mud since its crew walked into the tide, singing.', 'Somebody has to patch her and feed the men stupid enough to take her out. I am offering you the stupid job first.'],
    tools: [['harpoon', 'A harpoon']],
    steps: [
      mine('ironwood_tree', 20, 'Chop 20 ironwood logs to patch the hull'),
      give('trader@Duskwater', [['ironwood_logs', 20]], 'Deliver 20 ironwood logs to the trader in Duskwater', 'Good wood. It will keep the water out longer than it kept the last lot alive.'),
      mine('tunny_run', 15, 'Harpoon 15 tunny to provision the crew'),
      cook('tunny', 8, 'Cook 8 tunny'),
      give('inn@Duskwater', [['tunny', 8]], 'Bring 8 cooked tunny to the innkeeper in Duskwater', 'They sail at dawn. If you hear singing, do not go down to look.'),
    ],
    xp: [['fishing', 3800], ['woodcutting', 1800]], coins: 450,
  }),
  tale({
    id: 'T03', name: 'Cinderlea Core Deepening', giver: 'trader@Cinderlea', skills: [['mining', 40], ['smithing', 35]],
    offer: ['We sank the shaft another sixty feet and the air down there burns the hair off your arms.', 'The deep trucks need new iron or they stay where they are, with whatever is left of the night shift.'],
    tools: [['pickaxe', 'A pickaxe'], ['tongs', 'Forge tongs']],
    steps: [
      mine('coal_rock', 25, 'Mine 25 coal'),
      mine('iron_rock', 15, 'Mine 15 iron ore'),
      smelt('blacksteel_bar', 6, 'Smelt 6 blacksteel bars'),
      give('trader@Cinderlea', [['blacksteel_bar', 6]], 'Take 6 blacksteel bars to the trader in Cinderlea', 'That will hold a truck. It will have to.'),
      talk('villager@Cinderlea', 'Ask a Cinderlea villager what came up in the last truck', 'Boots. Six pairs, laced. No one in them.', 'Say nothing to the trader. He still pays by the man.', '"His pay book has six lines with a wage beside them and no name."'),
    ],
    xp: [['mining', 4200], ['smithing', 2600]], coins: 500,
  }),
  tale({
    id: 'T04', name: 'Wayward Caravan', giver: 'captain@Kestrelgate', skills: [['ranged', 30]], combat: 35,
    offer: ['A caravan of nine wagons left the gate and two came back, one of them on fire.', 'Bears have the meat and something worse has the drivers. Clear the road and find me the manifest.'],
    steps: [
      kill('duskbear', 8, 'Kill 8 duskbears on the caravan road'),
      kill('basilisk', 6, 'Kill 6 basilisks in the broken country'),
      talk('carter@Kestrelgate', 'Question the surviving driver in Kestrelgate', 'We were told to leave the last wagon. Told. By our own master.', 'It was not goods in it. It was knocking.'),
      talk('captain@Kestrelgate', 'Report to the captain', 'A sold wagon and a live cargo. I will have the master in irons and the depot under my own seal.'),
    ],
    xp: [['ranged', 3000], ['defence', 2500], ['hitpoints', 1200]], coins: 600,
  }),
  tale({
    id: 'T05', name: 'Shadows of Fernwick', giver: 'inn@Fernwick', skills: [['crafting', 32], ['ranged', 30]],
    offer: ['Nothing is stolen in Fernwick. Things are moved, and the mover takes a third.', 'The fence wants a face he can trust. Earn one. Wear black.'],
    steps: [
      kill('weavespider', 10, 'Kill 10 weavespiders in the Fernwick thickets'),
      make('craft_wolfpelt_coif', 1, 'Stitch a wolfpelt coif, a hood with no one\'s mark on it'),
      give('nameless@Fernwick', [['wolfpelt_coif', 1]], 'Leave the coif with the Nameless in Fernwick', 'It fits. Shame. Now I have to remember you.'),
      talk('inn@Fernwick', 'Tell the innkeeper the fence has your measure', 'Then you are in. Come in by the yard door, and never ask where a thing was last week.'),
    ],
    xp: [['crafting', 3000], ['ranged', 2800]], coins: 700,
  }),
  tale({
    id: 'T06', name: 'The Brewer\'s Secret', giver: 'inn@Thistlecombe', skills: [['cooking', 38], ['farming', 30]],
    offer: ['My mother brewed an ale that let widows sleep. She took the making of it to her grave, and I have been too polite to dig.', 'Help me try. Grow it, cook it, and taste what I hand you without asking.'],
    steps: [
      give('inn@Thistlecombe', [['sweetcorn', 8]], 'Grow 8 sweetcorn for the mash and bring it to the innkeeper', 'Sweet enough. She always said the corn should be picked angry.'),
      cook('tunny', 6, 'Cook 6 tunny for the salt she swore by'),
      give('inn@Thistlecombe', [['tunny', 6]], 'Bring 6 cooked tunny to the innkeeper', 'Fish in ale. She was a monster.'),
      kill('cave_grub', 8, 'Kill 8 cave grubs for the thing she called "the thickener"'),
      talk('inn@Thistlecombe', 'Taste the first barrel with the innkeeper', 'That is it. That is her. Sit down before your legs go.'),
    ],
    xp: [['cooking', 4200], ['farming', 2000]], coins: 500,
  }),
  tale({
    id: 'T07', name: 'Quarry Collapse', giver: 'reeve@Stonereach', skills: [['mining', 45], ['strength', 35], ['woodcutting', 20]],
    offer: ['The east face came down on the granite gang at noon. We can still hear one of them.', 'Dig. Brace. And kill what the noise is bringing.'],
    tools: [['pickaxe', 'A pickaxe']],
    steps: [
      mine('cobalt_rock', 15, 'Break 15 cobalt ore out of the fallen face'),
      mine('yew_tree', 15, 'Cut 15 yew logs for props'),
      give('reeve@Stonereach', [['yew_logs', 15]], 'Carry 15 yew logs to the Reeve in Stonereach', 'Set them. Slowly. One more slip and we are all under it.'),
      kill('cave_grub', 12, 'Kill 12 cave grubs drawn to the buried men'),
      talk('reeve@Stonereach', 'Go back to the Reeve', 'We got him out. He will not say what was keeping him company. The basin is yours to work, if you can stand it.'),
    ],
    xp: [['mining', 4800], ['strength', 2500]], coins: 600,
  }),
  tale({
    id: 'T09', name: 'The River King', giver: 'trader@Reedholm', skills: [['fishing', 42], ['strength', 38]],
    offer: ['The old sturgeon has taken three boats and the best part of a man called Orrin.', 'Orrin wants it dead. I want it sold. You will have to satisfy us both.'],
    tools: [['harpoon', 'A harpoon']],
    steps: [
      mine('gravecarp_pool', 12, 'Take 12 gravecarp for bait'),
      give('orrin@Reedholm', [['raw_gravecarp', 12]], 'Give the bait to Orrin One-Leg in Reedholm', 'He ate my leg off a belly full of these. Lay them thick.'),
      mine('tunny_run', 20, 'Harpoon 20 tunny to draw him up from the deep'),
      kill('thornwolf', 10, 'Drive off 10 thornwolves that come to the blood on the bank'),
      talk('trader@Reedholm', 'Tell the trader the river is fishable', 'He went past me like a sunk roof. Let him have the middle. The banks are ours.'),
    ],
    xp: [['fishing', 5000], ['strength', 2500]], coins: 650,
  }),
  tale({
    id: 'T10', name: 'The Varnholt Foundry', giver: 'broker@Varnholt', skills: [['smithing', 45], ['firemaking', 40]],
    offer: ['The great hearth has been cold since the night the master smith banked it, said goodnight, and was never seen again.', 'The city wants armour by the thaw. Light it, prove you can feed it, and do not look in the ash pit.'],
    tools: [['tongs', 'Forge tongs'], ['hammer', 'A smithing hammer'], ['tinderbox', 'A tinderbox']],
    steps: [
      fires(15, 'Light 15 fires to draw the damp out of the city\'s forges'),
      smelt('cobalt_bar', 10, 'Smelt 10 cobalt bars'),
      make('forge_cobalt_longsword', 1, 'Forge a cobalt longsword as your proof piece'),
      give('captain@Varnholt', [['cobalt_longsword', 1]], 'Take the proof piece to the captain in Varnholt', 'True along the whole edge. The hearth is yours to use, smith.'),
      talk('broker@Varnholt', 'Tell the broker the foundry is lit', 'Good. Someone will have to clean out that pit, but it will not be me.'),
    ],
    xp: [['smithing', 5500], ['firemaking', 2500]], coins: 700,
  }),
  tale({
    id: 'T12', name: 'Watchtowers of Kestrel', giver: 'captain@Kestrelgate', skills: [['ranged', 42], ['woodcutting', 40], ['fletching', 40]],
    offer: ['Three towers, three watchmen, and not one has answered a horn since the frost.', 'Take wood for the ladders and arrows for whatever climbed them.'],
    tools: [['axe', 'A hatchet'], ['knife', 'A fletching knife']],
    steps: [
      mine('silverbark_tree', 15, 'Cut 15 silverbark logs for new ladders'),
      make('fletch_cobalt_arrows', 4, 'Fletch 4 batches of cobalt arrows'),
      kill('rune_moth', 10, 'Shoot down 10 rune moths nesting in the towers'),
      kill('wyvern', 4, 'Kill 4 wyverns that have been taking the watchmen'),
      give('captain@Kestrelgate', [['silverbark_logs', 15]], 'Bring the ladder wood to the captain', 'We found the watchmen on the roofs. Parts of them. The blind goes to whoever can hold it, and that is you.'),
    ],
    xp: [['ranged', 5200], ['woodcutting', 2500], ['fletching', 1500]], coins: 700,
  }),
];

/* ----- batch 2 ----- */
const second: DeedIn[] = [
  tale({
    id: 'T13', name: 'Embervale Magma Tube', giver: 'reeve@Embervale', skills: [['mining', 48], ['firemaking', 42], ['smithing', 40]],
    offer: ['The ground split behind the tannery and it glows all night. Something down there is breathing.', 'There is black glass along the walls, worth more than this town. Go and see whether we can live next to it.'],
    tools: [['pickaxe', 'A pickaxe'], ['tinderbox', 'A tinderbox']],
    steps: [
      fires(12, 'Light 12 fires to mark a way down into the tube'),
      mine('coal_rock', 30, 'Mine 30 coal from the burnt seam'),
      mine('cobalt_rock', 15, 'Mine 15 cobalt ore at the breach'),
      kill('basilisk', 10, 'Kill 10 basilisks basking in the heat'),
      smelt('cobalt_bar', 5, 'Smelt 5 cobalt bars for a grate'),
      give('reeve@Embervale', [['cobalt_bar', 5]], 'Deliver 5 cobalt bars to the Reeve in Embervale', 'Grate it, bar it, charge for the key. Embervale will eat this winter.'),
    ],
    xp: [['mining', 5500], ['firemaking', 3000]], coins: 750,
  }),
  tale({
    id: 'T14', name: 'The Pebblecross Crypt', giver: 'widow@Pebblecross', skills: [['magic', 35]], combat: 45,
    offer: ['We bury deep in Pebblecross. Not deep enough, it turns out.', 'My husband knocked twice last night. I buried him in spring.'],
    steps: [
      kill('shadow_stalker', 6, 'Kill 6 shadow stalkers prowling the burial ground'),
      kill('duskbear', 8, 'Kill 8 duskbears that have been digging up the graves'),
      make('charge_earth_orb', 3, 'Charge 3 earth orbs to seal the vault'),
      give('widow@Pebblecross', [['earth_orb', 3]], 'Set 3 earth orbs with the widow in Pebblecross', 'Quiet. Listen. Nothing.', '"I had to go and read his stone to remember what to call him. There was not much there to read."'),
      talk('inn@Pebblecross', 'Tell the innkeeper the crypt is sealed', 'Sealed from which side? Never mind. Drink.'),
    ],
    xp: [['magic', 4200], ['attack', 2000], ['defence', 2000]], coins: 700,
  }),
  tale({
    id: 'T15', name: 'Gorsefield Cooperage', giver: 'trader@Gorsefield', skills: [['woodcutting', 40], ['crafting', 38], ['smithing', 40]],
    offer: ['The cooper drank from his own bad barrel. Now there is no cooper and three hundred casks of rot.', 'Wood that holds, iron that binds, and hide for the seals. Get me all three.'],
    steps: [
      mine('silverbark_tree', 16, 'Cut 16 silverbark logs for staves'),
      smelt('iron_bar', 8, 'Smelt 8 iron bars for hoops'),
      kill('duskbear', 6, 'Kill 6 duskbears for the grease to seal them'),
      give('trader@Gorsefield', [['silverbark_logs', 16], ['iron_bar', 8]], 'Deliver the staves and hoops to the trader in Gorsefield', 'This one holds water. God help me, I could kiss it.'),
    ],
    xp: [['woodcutting', 4500], ['crafting', 3000]], coins: 650,
  }),
  tale({
    id: 'T16', name: 'The Deepwild Outpost', giver: 'captain@Kestrelgate', skills: [['hitpoints', 40], ['woodcutting', 30], ['cooking', 30]], combat: 50,
    offer: ['We had a camp north of the line. Twelve men. The supply runner found the fire still warm.', 'I want it standing again. Build it, feed it, and hold it. Other people will try to take it from you.'],
    steps: [
      mine('ironwood_tree', 24, 'Cut 24 ironwood logs for the palisade'),
      give('captain@Kestrelgate', [['ironwood_logs', 24]], 'Bring the palisade timber to the captain', 'The carters will take it up. They are paid not to look round.'),
      cook('tunny', 12, 'Cook 12 tunny as camp rations'),
      kill('shadow_stalker', 10, 'Clear 10 shadow stalkers from the camp ground'),
      give('captain@Kestrelgate', [['tunny', 12]], 'Hand the rations to the captain', 'Then it stands. Name it after nobody. They will only die and make it awkward.'),
    ],
    xp: [['hitpoints', 4500], ['defence', 3000], ['cooking', 2000]], coins: 800,
  }),
  tale({
    id: 'T17', name: 'Ghost Ship of the Mere', giver: 'mourner@Duskwater', skills: [['magic', 45], ['hitpoints', 40]],
    offer: ['There is a ship on the mere with no water under it and lamps at every port.', 'It comes closer each night. My brother waves from the rail. Send it away.'],
    steps: [
      make('charge_water_orb', 3, 'Charge 3 water orbs at the water shrine'),
      make('charge_air_orb', 3, 'Charge 3 air orbs at the air shrine'),
      kill('wraith', 10, 'Lay 10 wraiths to rest before they can board'),
      give('mourner@Duskwater', [['water_orb', 3], ['air_orb', 3]], 'Give the orbs to Nessa Tull on the Duskwater shore', 'I will row them out myself. Do not ask to come.', '"I called to my brother just now. I could not think what to call."'),
      talk('inn@Duskwater', 'Ask the innkeeper whether the ship has gone', 'Gone. The boat came back on its own, dry and empty.'),
    ],
    xp: [['magic', 6000], ['hitpoints', 2500]], coins: 750,
  }),
  tale({
    id: 'T18', name: 'The Gilded Thread', giver: 'loomwife@Larkhollow', skills: [['crafting', 48], ['magic', 40]],
    offer: ['My grandmother wove a robe that turned a blade. The guild says she never existed.', 'I have her pattern. I need thread nobody sane would gather.'],
    steps: [
      kill('rune_moth', 12, 'Kill 12 rune moths for runed velvet thread'),
      kill('aether_wisp', 8, 'Unravel 8 aether wisps for aethercloth thread'),
      make('weave_runedvelvet_cloth', 3, 'Weave 3 runed velvet cloth'),
      make('weave_aethercloth_cloth', 3, 'Weave 3 aethercloth'),
      give('loomwife@Larkhollow', [['runedvelvet_cloth', 3], ['aethercloth_cloth', 3]], 'Bring both cloths to the weaver in Larkhollow', 'There. Her stitch. Let the guild say it now, to my face.'),
    ],
    xp: [['crafting', 6500], ['magic', 3000]], coins: 800,
  }),
  tale({
    id: 'T20', name: 'Spire of Thistlecombe', giver: 'reeve@Thistlecombe', skills: [['magic', 45], ['crafting', 40]],
    offer: ['The old spire hummed for three hundred years. It stopped on the night the children woke screaming.', 'It wants its four stones back. Charge them, carry them, and do not hum along.'],
    steps: [
      make('charge_fire_orb', 2, 'Charge 2 fire orbs'),
      make('charge_water_orb', 2, 'Charge 2 water orbs'),
      make('charge_air_orb', 2, 'Charge 2 air orbs'),
      make('charge_earth_orb', 2, 'Charge 2 earth orbs'),
      give('reeve@Thistlecombe', [['fire_orb', 2], ['water_orb', 2], ['air_orb', 2], ['earth_orb', 2]], 'Bring all eight orbs to the Reeve in Thistlecombe', 'It is humming again. Lower than before. I suppose that is better.'),
    ],
    xp: [['magic', 7000], ['crafting', 2500]], coins: 800,
  }),
  tale({
    id: 'T21', name: 'The Stonereach Crane', giver: 'trader@Stonereach', skills: [['woodcutting', 48], ['crafting', 45], ['smithing', 50], ['mining', 50]],
    offer: ['The upper plateau has the best stone in Wyrdmere and the only way up is a goat track that has killed four carters.', 'I have a drawing of a crane. I have no crane.'],
    tools: [['axe', 'A hatchet'], ['hammer', 'A smithing hammer']],
    steps: [
      mine('silverbark_tree', 18, 'Cut 18 silverbark logs for the jib'),
      mine('gold_rock', 12, 'Mine 12 gold ore to pay the riggers'),
      smelt('goldplate_bar', 6, 'Smelt 6 goldplate bars for the pins'),
      kill('wyvern', 8, 'Kill 8 wyverns that nest where the crane must stand'),
      give('trader@Stonereach', [['silverbark_logs', 18], ['goldplate_bar', 6]], 'Deliver the timber and bars to the trader in Stonereach', 'Up she goes. The first load is stone. The second is me.'),
    ],
    xp: [['woodcutting', 5000], ['crafting', 3500], ['smithing', 3500]], coins: 900,
  }),
  tale({
    id: 'T23', name: 'Varnholt Timberworks', giver: 'reeve@Brackenford', skills: [['woodcutting', 50], ['firemaking', 45]],
    offer: ['The city buys its timber from men who cut their own neighbours\' orchards.', 'I hold a charter for the old grove. The things living in it have not read it.'],
    tools: [['axe', 'A hatchet'], ['tinderbox', 'A tinderbox']],
    steps: [
      fires(20, 'Light 20 fires along the grove boundary'),
      kill('weavespider', 15, 'Burn out 15 weavespiders from the canopy'),
      mine('ghostwood_tree', 20, 'Fell 20 ghostwood trees\' worth of logs for the first load'),
      give('reeve@Brackenford', [['ghostwood_logs', 20]], 'Take 20 ghostwood logs to the Reeve in Brackenford', 'The charter holds. Cut there when you please, and count your fingers after.'),
    ],
    xp: [['woodcutting', 7000], ['firemaking', 3500]], coins: 850,
  }),
  tale({
    id: 'T24', name: 'The Raptor\'s Eyrie', giver: 'falconheir@Aldermere', skills: [['ranged', 50], ['fletching', 48], ['woodcutting', 50]],
    offer: ['The last falconer flew his birds at the things on the crags and did not get them back.', 'He taught me one thing. You do not ask the eyrie for its birds. You clear what is eating them.'],
    steps: [
      mine('ghostwood_tree', 10, 'Cut 10 ghostwood logs for perches'),
      make('fletch_cobalt_arrows', 6, 'Fletch 6 batches of cobalt arrows'),
      kill('wyvern', 12, 'Kill 12 wyverns around the eyrie'),
      give('falconheir@Aldermere', [['ghostwood_logs', 10]], 'Bring the perch wood to the falconer\'s heir in Aldermere', 'One came down to me an hour ago. She had his ring in her claws.'),
    ],
    xp: [['ranged', 8000], ['fletching', 2500]], coins: 850,
  }),
];

/* ----- batch 3 ----- */
const third: DeedIn[] = [
  tale({
    id: 'T25', name: 'Deepwild Poachers', giver: 'captain@Aldermere', skills: [['ranged', 45], ['crafting', 34]], combat: 52,
    offer: ['Poachers over the line are skinning whatever they find, and two of the skins had tattoos.', 'Go dressed as one of theirs. Come back dressed as yourself.'],
    steps: [
      kill('wyvern', 6, 'Kill 6 wyverns, the poachers\' own quarry'),
      make('craft_basilisk_coif', 1, 'Stitch a basilisk coif to pass among them'),
      make('craft_basilisk_ranger_body', 1, 'Stitch a basilisk body'),
      kill('shadow_stalker', 8, 'Follow the poachers\' trail past 8 shadow stalkers'),
      talk('turnedpoacher@Aldermere', 'Meet the turned poacher in Aldermere', 'The stash is under the split oak. Three of them sleep. One does not.', 'I want the names of the tattooed ones. For their mothers.'),
      talk('captain@Aldermere', 'Give the captain the place of the stash', 'We take it tonight. What is in it after my men are done is yours to argue over.'),
    ],
    xp: [['ranged', 8000], ['crafting', 3000]], coins: 1000,
  }),
  tale({
    id: 'T26', name: 'Cinderlea Foundry Engine', giver: 'engineer@Cinderlea', skills: [['smithing', 52], ['crafting', 48], ['mining', 50]],
    offer: ['There is a steam hammer under the slag heap. It crushed its maker and they buried both.', 'I have dug it out. I want it beating again, and I want to stand well back.'],
    tools: [['hammer', 'A smithing hammer'], ['tongs', 'Forge tongs']],
    steps: [
      mine('coal_rock', 40, 'Mine 40 coal to raise steam'),
      smelt('goldplate_bar', 8, 'Smelt 8 goldplate bars for the valves'),
      make('forge_goldplate_longsword', 1, 'Forge a goldplate longsword to test the anvil bed'),
      give('engineer@Cinderlea', [['goldplate_bar', 6], ['goldplate_longsword', 1]], 'Bring the bars and the test blade to the engineer in Cinderlea', 'Hear that? Once a breath. It remembers.'),
    ],
    xp: [['smithing', 9000], ['crafting', 3000]], coins: 1000,
  }),
  tale({
    id: 'T27', name: 'The Sunken Cart', giver: 'inn@Reedholm', skills: [['woodcutting', 48], ['ranged', 45], ['fishing', 40]],
    offer: ['A tax cart went through the ice with the strongbox and the taxman. Nobody mourned either until spring.', 'I know where it lies. Build me something to stand on and we split what comes up.'],
    steps: [
      mine('silverbark_tree', 24, 'Cut 24 silverbark logs for a platform'),
      mine('gravecarp_pool', 20, 'Take 20 gravecarp that have been nosing the box'),
      kill('thornwolf', 15, 'Keep 15 thornwolves off the bank while the ropes go down'),
      give('inn@Reedholm', [['silverbark_logs', 24]], 'Deliver the platform timber to the innkeeper in Reedholm', 'It is up. The box, and his hand still on it. We will say we never found him.'),
    ],
    xp: [['woodcutting', 5000], ['fishing', 5000], ['ranged', 2500]], coins: 1400,
  }),
  tale({
    id: 'T28', name: 'Gorsefield Silo', giver: 'villager@Gorsefield', skills: [['farming', 50], ['woodcutting', 48], ['smithing', 30]],
    offer: ['Rats took the harvest, then they took the baby. We are done keeping grain in sacks.', 'A silo. Stone foot, timber sides, and enough in it that nobody has to choose who eats.'],
    steps: [
      mine('silverbark_tree', 16, 'Cut 16 silverbark logs for the silo walls'),
      smelt('blacksteel_bar', 8, 'Smelt 8 blacksteel bars for the bands'),
      give('villager@Gorsefield', [['silverbark_logs', 16], ['blacksteel_bar', 8]], 'Deliver timber and bands to the villager in Gorsefield', 'It is up. It smells of nothing yet. Fill it.'),
      give('villager@Gorsefield', [['pumpkin', 6], ['sweetcorn', 10]], 'Grow and bring 6 pumpkins and 10 sweetcorn as the first store', 'There. First winter in years I will sleep through.'),
    ],
    xp: [['farming', 8000], ['woodcutting', 3000]], coins: 1000,
  }),
  tale({
    id: 'T29', name: 'The Aldermere Press', giver: 'inn@Aldermere', skills: [['crafting', 50], ['farming', 45], ['woodcutting', 50]],
    offer: ['The abbey press made a wine that was drunk at every hanging. There is no abbey now, and more hangings.', 'Build me the press again. I will find the customers.'],
    steps: [
      mine('ghostwood_tree', 14, 'Cut 14 ghostwood logs for the screw and frame'),
      kill('rune_moth', 15, 'Kill 15 rune moths for thread to strain through'),
      make('weave_runedvelvet_cloth', 4, 'Weave 4 runed velvet cloth for the press bags'),
      give('inn@Aldermere', [['ghostwood_logs', 14], ['runedvelvet_cloth', 4], ['pumpkin', 6]], 'Bring the timber, cloth and 6 pumpkins to the innkeeper in Aldermere', 'It runs dark as a cut throat. Perfect.'),
    ],
    xp: [['crafting', 7500], ['farming', 4000]], coins: 1100,
  }),
  tale({
    id: 'T30', name: 'The Pebblecross Bell', giver: 'inn@Pebblecross', skills: [['woodcutting', 50], ['smithing', 52], ['magic', 50], ['mining', 50]],
    offer: ['The bell fell the winter the dead first knocked. It cracked, and the belfry with it.', 'Cast it again. I want them to hear it under the ground and know whose town this is.'],
    steps: [
      mine('ghostwood_tree', 14, 'Cut 14 ghostwood logs for the belfry frame'),
      mine('gold_rock', 10, 'Mine 10 gold ore for the bell metal'),
      smelt('goldplate_bar', 8, 'Smelt 8 goldplate bars'),
      kill('wraith', 12, 'Put down 12 wraiths that come to stop the casting'),
      give('inn@Pebblecross', [['goldplate_bar', 8], ['ghostwood_logs', 14]], 'Deliver the metal and timber to the innkeeper in Pebblecross', 'Ring it. There. The whole hill just went quiet.', '"I had the old ringers\' names painted inside that frame. Paint does not go that fast."'),
    ],
    xp: [['smithing', 7000], ['woodcutting', 4000], ['magic', 3000]], coins: 1100,
  }),
  tale({
    id: 'T31', name: 'Duskwater Breakwater', giver: 'reeve@Duskwater', skills: [['fishing', 55], ['crafting', 50], ['woodcutting', 50], ['mining', 40]],
    offer: ['Every winter the sea takes a house. This winter it took the one with the children in.', 'We need a wall in the water and somewhere a real ship can tie up.'],
    steps: [
      mine('cobalt_rock', 10, 'Mine 10 cobalt ore for ballast and pins'),
      mine('ghostwood_tree', 14, 'Cut 14 ghostwood logs for piles'),
      give('reeve@Duskwater', [['cobalt_ore', 10], ['ghostwood_logs', 14]], 'Deliver ballast and piles to the Reeve in Duskwater', 'Driven by sundown. The tide can break its teeth on that.'),
      mine('tunny_run', 30, 'Harpoon 30 tunny off the new pier'),
      talk('reeve@Duskwater', 'Tell the Reeve the mooring holds', 'Then the pier is open. Tie up there and the harbour will not charge you. This year.'),
    ],
    xp: [['fishing', 8000], ['crafting', 3000], ['woodcutting', 4000]], coins: 1100,
  }),
  tale({
    id: 'T32', name: 'Embers of Creation', giver: 'trader@Embervale', skills: [['crafting', 55], ['magic', 50], ['mining', 40]],
    offer: ['A jeweller here cut stones on a wheel that turned by itself. He went blind, then he went missing.', 'The wheel still turns. Feed it what he fed it and see whether it will work for you.'],
    steps: [
      mine('cobalt_rock', 20, 'Mine 20 cobalt ore near the old workshop'),
      make('charge_fire_orb', 4, 'Charge 4 fire orbs to drive the wheel'),
      kill('aether_wisp', 12, 'Snuff 12 aether wisps drawn to the light'),
      give('trader@Embervale', [['rough_gem', 3], ['fire_orb', 4]], 'Bring 3 rough gems and 4 fire orbs to the trader in Embervale', 'Look at that edge. He was not mad. Well. Not about this.'),
    ],
    xp: [['crafting', 9000], ['magic', 4000]], coins: 1200,
  }),
  tale({
    id: 'T35', name: 'The Varnholt Sluice', giver: 'banker@Varnholt', skills: [['mining', 55], ['smithing', 52], ['woodcutting', 30]],
    offer: ['There is gold in the city drain. There is also everything else that goes into a city drain.', 'My bank will back a sluice. My name goes nowhere near it.'],
    steps: [
      mine('ironwood_tree', 16, 'Cut 16 ironwood logs for the channel'),
      mine('gold_rock', 20, 'Mine 20 gold ore to prove the seam'),
      smelt('goldplate_bar', 8, 'Smelt 8 goldplate bars for the gate'),
      kill('cave_grub', 20, 'Clear 20 cave grubs out of the drain'),
      give('banker@Varnholt', [['goldplate_bar', 8], ['ironwood_logs', 16]], 'Deliver the gate and channel to the banker in Varnholt', 'It washes. Do not tell me what else it turned up.'),
    ],
    xp: [['mining', 9000], ['smithing', 5000]], coins: 1500,
  }),
  tale({
    id: 'T36', name: 'Larkhollow Wool Barons', giver: 'inn@Larkhollow', skills: [['crafting', 55], ['ranged', 50]], after: ['T01'],
    offer: ['The guild was only ever the hand. The council is the arm, and it meets behind the wool store.', 'Three families, and every sheep of theirs wears a red mark. They set the price of every coat on every back. Ruin them.'],
    steps: [
      kill('sheep', 30, 'Cull 30 of the council\'s marked sheep'),
      make('weave_woolweave_cloth', 12, 'Weave 12 woolweave cloth to flood their market'),
      give('trader@Larkhollow', [['woolweave_cloth', 12]], 'Give the cloth to the trader in Larkhollow to sell cheap', 'By noon they will be bleeding money. By night they will be bleeding me, unless we move.'),
      kill('shadow_stalker', 10, 'Kill 10 shadow stalkers on the back road to the store'),
      talk('clerk@Larkhollow', 'Get the vault word from the council\'s clerk', 'The word is my daughter\'s name. They chose it so I would not forget who holds her.', 'Say it at the door and then get her out first.'),
      talk('inn@Larkhollow', 'Bring the clerk\'s news to the innkeeper', 'The girl is upstairs eating. The ledgers are in my fire. Sit in their chair if you want.'),
    ],
    xp: [['crafting', 9000], ['ranged', 5000]], coins: 1600,
  }),
  tale({
    id: 'T37', name: 'Stonereach Powder Mill', giver: 'powderman@Stonereach', skills: [['mining', 55], ['firemaking', 52], ['smithing', 40]],
    offer: ['I know a black powder that splits granite. I learned it from a man with one eye and no eyebrows.', 'I need stuff that burns, somewhere to grind it, and a friend who does not smoke.'],
    steps: [
      mine('coal_rock', 50, 'Mine 50 coal for the charge'),
      fires(20, 'Light 20 fires and keep the ash'),
      smelt('cobalt_bar', 8, 'Smelt 8 cobalt bars for a mortar that will not spark'),
      kill('basilisk', 15, 'Kill 15 basilisks for the salts in their bellies'),
      give('powderman@Stonereach', [['coal', 16], ['cobalt_bar', 8]], 'Deliver the coal and bars to Hodge in Stonereach', 'Stand there. No, further. Further. There goes the old privy.'),
    ],
    xp: [['mining', 9000], ['firemaking', 6000]], coins: 1400,
  }),
  tale({
    id: 'T39', name: 'Kestrelgate Border Siege', giver: 'captain@Kestrelgate', skills: [['defence', 55], ['fletching', 40], ['smithing', 40]], combat: 60, after: ['T04'],
    offer: ['They are massing north of the line. Not men. Or not only.', 'The ballista deck has no crew and no bolts. By tonight it will have one of each, and the one is you.'],
    steps: [
      make('forge_cobalt_bolts', 6, 'Forge 6 batches of cobalt bolts'),
      kill('shadow_stalker', 15, 'Hold the wall against 15 shadow stalkers'),
      kill('wraith', 10, 'Break 10 wraiths at the gate'),
      kill('gloomdrake', 3, 'Bring down 3 gloomdrakes'),
      give('captain@Kestrelgate', [['cobalt_bolts', 60]], 'Restock the deck with 60 cobalt bolts', 'Still standing. Both of us. I had money against it.'),
    ],
    xp: [['defence', 10000], ['attack', 4000], ['ranged', 4000]], coins: 1800,
  }),
];

/* ----- the Herblore tales ----- */
const herbal: DeedIn[] = [
  tale({
    id: 'T08', name: 'Aldermere Apiary', giver: 'keeperwidow@Aldermere', skills: [['farming', 35], ['herblore', 34], ['woodcutting', 20]],
    offer: ['The hives went quiet, then they went savage. My husband is still lying among them and I cannot get near him.', 'Smoke them, dose them, and bring me back his ring.'],
    steps: [
      mine('yew_tree', 12, 'Cut 12 yew logs for new hive boxes'),
      mine('bloodroot_herb', 6, 'Pick 6 bloodroot to sweeten the smoke'),
      make('brew_bloodroot_draught', 2, 'Brew 2 bloodroot draughts against the stings'),
      give('keeperwidow@Aldermere', [['yew_logs', 12], ['bloodroot_draught', 2], ['sweetcorn', 6]], 'Bring the widow the timber, the draughts and 6 sweetcorn to feed the swarm', 'They are feeding. There. The ring. He kept it on his little finger so it would not snag.'),
    ],
    xp: [['farming', 3500], ['herblore', 3000]], coins: 500,
  }),
  tale({
    id: 'T11', name: 'Mossbank Fungiculture', giver: 'forager@Mossbank', skills: [['herblore', 40], ['farming', 35], ['cooking', 20]],
    offer: ['There is a cave under Mossbank that grows food in the dark. It also grew my uncle.', 'We burn out what is wrong and keep what is good. You will know which by the smell.'],
    steps: [
      kill('cave_grub', 15, 'Kill 15 cave grubs in the mushroom beds'),
      mine('bloodroot_herb', 6, 'Pick 6 bloodroot for the poultice'),
      make('brew_bloodroot_draught', 3, 'Brew 3 bloodroot draughts to treat the sick spores'),
      give('forager@Mossbank', [['bloodroot_draught', 3], ['potato', 10]], 'Bring Goodman Tibb the draughts and 10 potatoes to seed the beds', 'White and firm, by tomorrow. Do not eat the first ones. Or the grey ones.'),
    ],
    xp: [['herblore', 4500], ['farming', 2500]], coins: 550,
  }),
  tale({
    id: 'T19', name: 'Fernwick Distilleries', giver: 'inn@Fernwick', skills: [['herblore', 48], ['farming', 42]],
    offer: ['Half of what we sell in Fernwick is coloured water. The other half kills.', 'I want something in between, bottled, and the same twice running.'],
    steps: [
      mine('nightcap_herb', 8, 'Pick 8 nightcap'),
      make('brew_nightcap_tincture', 6, 'Brew 6 nightcap tinctures, all alike'),
      give('inn@Fernwick', [['nightcap_tincture', 6], ['pumpkin', 4]], 'Deliver the tinctures and 4 pumpkins to the innkeeper', 'Six the same. Nobody will believe it. We charge double.'),
      talk('nameless@Fernwick', 'Ask the Nameless to move the first crate', 'It is moved. A third is mine. It was always going to be.'),
    ],
    xp: [['herblore', 7000], ['farming', 3000]], coins: 800,
  }),
  tale({
    id: 'T34', name: 'Mossbank Leech Beds', giver: 'inn@Mossbank', skills: [['fishing', 52], ['herblore', 54]], combat: 40,
    offer: ['The surgeon is out of leeches and the fever is not out of anything.', 'The beds are fouled. Something big and wet is eating them before we can.'],
    tools: [['harpoon', 'A harpoon']],
    steps: [
      mine('sturgeon_run', 10, 'Haul 10 sturgeon that have been grazing the leech beds'),
      kill('basilisk', 12, 'Kill 12 basilisks wallowing in the shallows'),
      make('brew_bloodroot_salve', 6, 'Make 6 bloodroot salves for the fevered'),
      give('inn@Mossbank', [['bloodroot_salve', 6]], 'Take the salves to the innkeeper in Mossbank', 'The surgeon can bleed them now. I do not say it helps. It is what there is.'),
    ],
    xp: [['fishing', 7500], ['herblore', 7500]], coins: 1100,
  }),
  tale({
    id: 'T40', name: 'The Aldermere Conservatory', giver: 'banker@Aldermere', skills: [['farming', 58], ['herblore', 60], ['woodcutting', 50]], after: ['T08'],
    offer: ['My late wife kept a glasshouse where nothing ever sickened. I broke every pane the week she died.', 'I would like it back. I will pay. I will not go in.'],
    steps: [
      mine('ghostwood_tree', 14, 'Cut 14 ghostwood logs for the frame'),
      mine('wightsbane_herb', 6, 'Pick 6 wight\'s bane, the last thing she planted'),
      give('banker@Aldermere', [['ghostwood_logs', 14], ['herb_wightsbane', 6], ['moonberry', 4]], 'Bring the frame timber, the herbs and 4 moonberry harvests', 'You planted them where she did? How did you know? No. Do not tell me.'),
    ],
    xp: [['farming', 9000], ['herblore', 8000]], coins: 1300,
  }),
];

/* The three that needed Wardenry. Whips are never locked away: these hand over the rare part instead. */
const warded: DeedIn[] = [
  tale({
    id: 'T22', name: 'Blight in the Bog', giver: 'forager@Mossbank', skills: [['herblore', 48], ['wardenry', 40]],
    offer: ['The bog has started giving its dead back, and they are coming up green.', 'Whatever is in them is in the water. I want it named and I want something in a bottle against it.'],
    steps: [
      kill('crypt_shambler', 15, 'Put down 15 crypt shamblers carrying the blight'),
      mine('nightcap_herb', 12, 'Pick 12 nightcap from the fouled ground'),
      make('brew_nightcap_tincture', 6, 'Brew 6 nightcap tinctures against the rot'),
      give('forager@Mossbank', [['nightcap_tincture', 6]], 'Take the tinctures to Goodman Tibb in Mossbank', 'Six bottles and nineteen mouths. I will choose. Do not ask me how.'),
      talk('inn@Mossbank', 'Tell the innkeeper the wells are safe to open', 'Safe. You would swear to it? Drink first, then.'),
    ],
    xp: [['herblore', 6000], ['wardenry', 5000]], coins: 1000, loot: [['nightcap_tincture', 2]],
  }),
  tale({
    id: 'T33', name: 'The Spine of the Abyss', giver: 'captain@Kestrelgate', skills: [['wardenry', 55], ['attack', 50], ['crafting', 40]],
    offer: ['A patrol came back one short and dragging something like a backbone. It was still curling.', 'Find where it came from. If it can be made into a weapon I would rather you had it than the things up there.'],
    steps: [
      kill('wraith', 12, 'Kill 12 wraiths where the patrol was lost'),
      kill('deepwild_poacher', 15, 'Take the trail notes off 15 Deepwild poachers'),
      talk('scout@Kestrelgate', 'Ask the surviving scout what they saw', 'It was lying in a ring. Coil on coil. I walked round it once before I knew.'),
      kill('void_beast', 3, 'Kill the 3 void beasts nesting on the remains'),
      talk('captain@Kestrelgate', 'Return to the captain', 'One coil, and it is yours. Keep it in a locked box until you have it braided.'),
    ],
    xp: [['wardenry', 9000], ['attack', 7000]], coins: 1500, loot: [['bonespine_coil', 1]],
  }),
  tale({
    id: 'T38', name: 'The Thorned Bastion', giver: 'captain@Kestrelgate', skills: [['wardenry', 62], ['attack', 60], ['woodcutting', 45], ['mining', 40]], after: ['T33'],
    offer: ['The old bastion over the line has grown a hedge. The hedge has teeth, and archers behind it.', 'Cut a way in and bring me whatever is feeding it.'],
    tools: [['axe', 'A hatchet']],
    steps: [
      mine('ironwood_tree', 20, 'Cut 20 ironwood logs for a covered ram'),
      kill('deepwild_poacher', 25, 'Clear 25 poachers off the bastion walls'),
      kill('gloomdrake', 8, 'Bring down the 8 gloomdrakes roosting in the yard'),
      talk('captain@Kestrelgate', 'Report that the bastion is open', 'The root was in the chapel. You have a length of it. I have burned the rest.'),
    ],
    xp: [['wardenry', 12000], ['attack', 9000]], coins: 2000, loot: [['blightthorn_vine', 1]],
  }),
];

export const tales: DeedIn[] = [...first, ...second, ...third, ...herbal, ...warded];
