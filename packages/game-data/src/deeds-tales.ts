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
      talk('villager@Larkhollow', 'Speak to a Larkhollow villager who sews for the guild', 'You did this? Keep your voice down. The master counts our needles at night.', 'Tell the trader the back stair is unbarred after the second bell.'),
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
      talk('villager@Cinderlea', 'Ask a Cinderlea villager what came up in the last truck', 'Boots. Six pairs, laced. No one in them.', 'Say nothing to the trader. He still pays by the man.'),
    ],
    xp: [['mining', 4200], ['smithing', 2600]], coins: 500,
  }),
  tale({
    id: 'T04', name: 'Wayward Caravan', giver: 'captain@Kestrelgate', skills: [['ranged', 30]], combat: 35,
    offer: ['A caravan of nine wagons left the gate and two came back, one of them on fire.', 'Bears have the meat and something worse has the drivers. Clear the road and find me the manifest.'],
    steps: [
      kill('duskbear', 8, 'Kill 8 duskbears on the caravan road'),
      kill('basilisk', 6, 'Kill 6 basilisks in the broken country'),
      talk('villager@Kestrelgate', 'Question the surviving driver in Kestrelgate', 'We were told to leave the last wagon. Told. By our own master.', 'It was not goods in it. It was knocking.'),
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
      give('villager@Fernwick', [['wolfpelt_coif', 1]], 'Leave the coif with the villager in Fernwick who does not give a name', 'It fits. Shame. Now I have to remember you.'),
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
      give('villager@Reedholm', [['raw_gravecarp', 12]], 'Give the bait to Orrin, among the villagers in Reedholm', 'He ate my leg off a belly full of these. Lay them thick.'),
      mine('tunny_run', 20, 'Harpoon 20 tunny to draw him up from the deep'),
      kill('thornwolf', 10, 'Drive off 10 thornwolves that come to the blood on the bank'),
      talk('trader@Reedholm', 'Tell the trader the river is fishable', 'He went past me like a sunk roof. Let him have the middle. The banks are ours.'),
    ],
    xp: [['fishing', 5000], ['strength', 2500]], coins: 650,
  }),
  tale({
    id: 'T10', name: 'The Varnholt Foundry', giver: 'broker@Varnholt', skills: [['smithing', 45], ['firemaking', 40]],
    offer: ['The great hearth has been cold since the master smith was found inside it.', 'The city wants armour by the thaw. Light it, prove you can feed it, and do not look in the ash pit.'],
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

export const tales: DeedIn[] = [...first];
