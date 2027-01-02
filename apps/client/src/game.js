// Wyrdmere game client. Ported from the single-file game; networking hooks call into net.ts.
import { staggerBars } from './stagger.js';
import './crash-report.js'; // first, so that it also hears the others fail
import{makeFollower,routeOn}from'./motion.js';
import{makeController}from'./input/controller.js';import{route}from'./guide-path.js';import{SPECIES_BY_ID}from'@hollowmere/game-data';
import{AIM,DOOR_AIM,nearestOnScreen,reachAt}from'./tap-assist.js';
import{GRACE,TRAIL_MS,outline,figureAt}from'./body-aim.js';
import { LIGHTS, courtyardOf, inCourtyard, World, deepwildLevel, WORLD_W, WORLD_H, WORLD_VERSION, fairLayout, pvpSites, HOLLOWMERE_HEIGHTS } from '@hollowmere/world';
import { raiseSovereign, SOVEREIGN_NAME, PALEHYTHE, PALEHYTHE_NAME, inPalehythe } from '@hollowmere/world';
import { sovereignModels } from './models/sovereign.js';
import { showFinale } from './finale-ui.js';
import worldUrl from '@hollowmere/world/world.bin?url';
import spawnsUrl from '@hollowmere/world/spawns.json?url';
import mapUrl from '@hollowmere/world/map.png?url';
import worldMeta from '@hollowmere/world/world.json';
import { loadWorldFile } from './load.js';
import { makeHeights, shoreWindow, chunkDist, makeStreamer, makeGrid, versionVerdict, retryDelay } from './stream.js';
import { makeWorldMap } from './worldmap.js';
import { makeBigMap } from './bigmap.js';
import { makeSkillGuide } from './skill-guide.js';
import { makeDeeds } from './deeds-ui.js';
import { topicsFor } from './topics.js';
import { makeStoryGoal } from './story-goal.js';
import { chevron } from './guide-path.js';
import { makeGuideLine } from './guide-line.js';
import { makeSentries } from './sentries.js';
import { makeLiving } from './living-ui.js';
import { makeWardenry } from './wardenry-ui.js';
import { makeBeasts } from './beasts.js';
import { worksModel } from './models/works.js';
import { unlockMap } from '@hollowmere/game-data';
import { makeRenown } from './renown-ui.js';
import { makeTale } from './tale-ui.js';
import { isWandererId, isWandererName, WANDERER_TITLE } from '@hollowmere/shared';
import { skillKey } from '@hollowmere/shared/skill-aliases';
import {swingScale, teleportTable, TRAVEL_HOME, deepwildCanFight, depthTier, round2, xpForLevel, XP_SCALE, showStat, assemblyFee, CANDY_MARK, LISTING_SLOTS, WAYSTONES, RENOWN_AT, presetSlots, exchangeTaxBp, INN } from '@hollowmere/shared';
import { makeGate, WARN_DISTANCE } from './deepwild-gate.js';
import { makeMarkers, MARKER_KINDS } from './markers.js';
import { makePricePanel } from './price-panel.js';
import { makeDeepwildUI } from './deepwild-ui.js';
import { createCrucibleUI } from './crucible-ui.js';
import { createLongNightUI } from './longnight-ui.js';
import { createBastionUI } from './bastion-ui.js';
import { createControlUI } from './control-ui.js';
import { createCommanderUI } from './commander-ui.js';
import { createWarbandUI } from './warband-ui.js';
import { createVaultUI } from './vault-ui.js';
import { DROWNED } from '@hollowmere/world';
import { createGallowsUI } from './gallows-ui.js';
import { createConvoyUI, CONVOY_MONSTERS } from './convoy-ui.js';
import { createLiarsBonesUI } from './liarsbones-ui.js';
import { createForgeUI } from './forge-ui.js';
import { borderGeo, scorch } from './border.js';
import { NET } from './net.ts';
import { openReport, closeReport } from './report-ui.js';
import { createSocialUI } from './social-ui.js';
import { badgeHTML } from '@hollowmere/shared/badges';
import { drawName, nameWidth } from './nametag.js';
import { makeAdminFrame } from './admin-frame.js';
import { potionText, perkText, EFFECT_TEXT, WORK_SETS, WARE_ART, JEWEL_ART, usesLeft, baseKey, wornPct, unworn, repairCost } from '@hollowmere/game-data';
import { GD, itemDef, drawGearIcon, hex, wornColours } from './gear-art.js';
import { makeIconArt } from './icons.js';
import { makeCharter } from './charter-ui.js';
import { dropModel, clearDrop, markRare } from './drops.js';
import { makeBeltUI } from './belt-ui.js';
import { makeLootFilter, classify } from './loot-filter.js';
import { modelMat, figureMat, ghostMat, moonlight, rimlight, dye, bake, bladeGeo } from './models/kit.js';
import { creature } from './models/creatures.js';
import { isRigged, riggedCreature, load as loadRigged, sample as riggedSample } from './models/rigged.js';
import { BOSS_LOOK } from './models/bosses.js';
import { palehytheModels } from './models/palehythe.js';
import { architecture, LANDMARK } from './models/buildings.js';
import { interiors } from './models/interiors.js';
import { hallModels } from './models/hall.js';
import { createRevel } from './revel.js';
import { sanctumZone, inGallows } from '@hollowmere/world';
import { makeSFX } from './sfx.js';
import { warmShaders } from './warm.js';
import { makeSanctumArt, makeSanctumAir, makeWarnings, makeSpecialButton, specialName } from './sanctum.js';
import './sanctum.css';
import { emblemSVG } from './skill-guide-emblems.js';
import theme from './theme.css?inline';
// last in the page, so that it has the final say over the sheets in play.html and the ones the panels add to the head
document.body.appendChild(Object.assign(document.createElement('style'),{id:'theme',textContent:theme}));
import { createFair } from './fair.js';
import { makeMagicUI } from './magic-ui.js';
import { townProps } from './models/townprops.js';
import { paints, painter, mute } from './models/paint.js';
import { weaponGeo, shieldPreview } from './models/gear/index.js';
import { thrownGeo } from './models/gear/melee.js';
import { shotGeo } from './models/gear/ranged.js';
import { rangedEquip, carryRanged, poseShot, muzzle } from './models/gear/bowpose.js';
import { Whip, poseWhip, CRACK } from './models/gear/whippose.js';
import { fitStaff } from './models/gear/staves.js';
import { poseStaff, RELEASE } from './models/gear/castpose.js';
import { makeEmotes } from './emotes/index.js';
import { makeSpells, spellPreview, strikePreview } from './models/spells.js';
import { makeWhipFx } from './models/whipfx.js';
import { poseCarry, poseSwing, twist, letGo } from './models/gear/twohand.js';
import { wearCape, doffCape, stillCape } from './models/gear/cape.js';
import { makeCrowd } from './crowd.js';
import { gait, step, sling } from './models/gear/stance.js';
import { TOOL_PIECES } from './models/gear/tools.js';
import { makeWorkScene } from './workscene.js';
import { figureParts, shoulderX, HEAD_Y, HIP_Y, KNEE, ELBOW, SHOULDER_Y, CAPE_Y } from './models/figure.js';
import { builder, PACK } from './models/natkit.js';
import { makeGround, tuftGeometry, tufts } from './models/ground.js';
import { makeTrees, shapeKey } from './models/trees.js';
import { makeOres } from './models/rocks.js';
import { makeWilds } from './models/wilds.js';
import { makeAmbient, makeHorizon } from './models/sky.js';
import { makeWeather } from './weather.js';
import { makeEmberUI } from './ember-ui.js';
import { installFog, setMist, groundDetail, footShade, setFootShade, lamplit, lampU, drawLamps, translucent, surfaceMaps, waterDetail, waterU, makeReflector, makeContacts, makeHalos } from './gfx.js';
{
/* the loading screen says plainly why there will be no game, instead of hanging */
function noGame(title,text){const l=document.getElementById('load');if(l)l.innerHTML=`<div class="ldin" role="alert"><img class="llogo" src="/site/logo.webp" alt="Wyrdmere"><div class="lframe"><h1>${title}</h1><p>${text}</p><button type="button" onclick="location.reload()">Try again</button> <a href="/">Back to the website</a></div></div>`}
if(!window.THREE){noGame('The 3D engine could not load','Check your connection and try again.');const h=document.getElementById('hint');if(h)h.textContent='The 3D engine could not load. Check your connection and reload.';throw new Error('three.js failed to load')}
const TICK=600,W=WORLD_W,H=WORLD_H,MAXL=99;
const $=i=>document.getElementById(i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash=(x,y,s=0)=>{let h=(x*374761393+y*668265263+s*2246822519)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295};
const R=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const cheb=(ax,ay,bx,by)=>Math.max(Math.abs(ax-bx),Math.abs(ay-by));

/* ---------- data ---------- */
const SK=GD.skills.map(s=>[s.id,s.name,s.colour]);
const SKN=Object.fromEntries(SK.map(s=>[s[0],s[1]]));
const xpFor=L=>L<=1?0:xpForLevel(L);
const lvlOf=xp=>{let l=1;while(l<MAXL&&xp>=xpFor(l+1))l++;return l};
const I={
coins:{n:'Coins',v:1,st:1,ic:'coin',c:'#f2c94c'},
pine:{n:'Pine logs',v:4,ic:'log',c:'#9a6a3a'},
ash:{n:'Ashwood logs',v:14,ic:'log',c:'#cdb48c'},
rust_ore:{n:'Rustite ore',v:5,ic:'ore',c:'#d0703e'},
grey_ore:{n:'Greystone ore',v:16,ic:'ore',c:'#a8c0d2'},
rust_bar:{n:'Rustite bar',v:14,ic:'bar',c:'#c8683c'},
grey_bar:{n:'Greystone bar',v:40,ic:'bar',c:'#a9bccb'},
raw_minnow:{n:'Raw minnow',v:2,ic:'fish',c:'#8fa6b0'},
minnow:{n:'Minnow',v:5,ic:'fish',c:'#c99b5e',heal:3},
raw_pike:{n:'Raw pike',v:9,ic:'fish',c:'#7f9a6e',big:1},
pike:{n:'Pike',v:22,ic:'fish',c:'#c0874a',heal:8,big:1},
burnt:{n:'Burnt fish',v:0,ic:'fish',c:'#2e2624'},
pelt:{n:'Thornwolf pelt',v:12,ic:'pelt',c:'#7d8a8f'},
letter:{n:"Mabry's letter",v:0,ic:'letter',c:'#e8dcb8'},
hearthstone:{n:'Hearthstone',v:0,ic:'gem',c:'#ff9a4a'},
ember_shield:{n:'Wardenfire shield',v:1400,ic:'shield',c:'#ff8a3a',slot:'s',def:42,req:['defence',35]},
worn_hatchet:{n:'Worn hatchet',v:10,ic:'tool',c:'#8a8076',tool:'hatchet',tier:0},
worn_pick:{n:'Worn pickaxe',v:10,ic:'tool',c:'#8a8076',tool:'pick',tier:0,pk:1},
tinderbox:{n:'Tinderbox',v:3,ic:'box',c:'#8a6a3a'},
net:{n:'Small net',v:5,ic:'net',c:'#c8b890'},
rod:{n:'Fishing rod',v:25,ic:'rod',c:'#8a6a40'},
hammer:{n:'Smithing hammer',v:8,ic:'hammer',c:'#9aa0a8'},
ember_blade:{n:'Wardenfire blade',v:1500,ic:'blade',c:'#ff8a3a',slot:'w',wt:'sword',acc:32,str:28,spd:4,req:['attack',35]},
dusk_ore:{n:'Duskiron ore',v:40,ic:'ore',c:'#6a78a8'},
dusk_bar:{n:'Duskiron bar',v:110,ic:'bar',c:'#5a6078'},
ember:{n:"Warden's ember",v:0,ic:'ember',c:'#ff8a3a'},
rust_hatchet:{n:'Rustite hatchet',v:35,ic:'tool',c:'#c8683c',tool:'hatchet',tier:1},
grey_hatchet:{n:'Greystone hatchet',v:120,ic:'tool',c:'#a9bccb',tool:'hatchet',tier:2},
rust_pick:{n:'Rustite pickaxe',v:35,ic:'tool',c:'#c8683c',tool:'pick',tier:1,pk:1},
grey_pick:{n:'Greystone pickaxe',v:120,ic:'tool',c:'#a9bccb',tool:'pick',tier:2,pk:1},
gem:{n:'Rough gem',v:75,ic:'gem',c:'#4fd0b8'}
};
const COOK={raw_minnow:{to:'minnow',req:1,xp:15},raw_pike:{to:'pike',req:7,xp:35}};
const TREE={pine:{n:'Pine tree',req:1,xp:15,log:'pine',dep:.2,resp:20},ash:{n:'Ashwood tree',req:15,xp:40,log:'ash',dep:.12,resp:35}};
const ROCK={rust:{n:'Rustite rock',req:1,xp:17,ore:'rust_ore',dep:.5,resp:8,c:'#d0703e'},grey:{n:'Greystone rock',req:15,xp:38,ore:'grey_ore',dep:.6,resp:25,c:'#a8c0d2'},dusk:{n:'Duskiron rock',req:30,xp:65,ore:'dusk_ore',dep:.7,resp:40,c:'#6a78a8'}};
const SPOT={minnow:{n:'Minnow shoal',req:1,xp:12,fish:'raw_minnow'},pike:{n:'Pike pool',req:7,xp:30,fish:'raw_pike'}};
const FIRE={pine:{req:1,xp:20},ash:{req:15,xp:45}};
const TIERS=[['rust','Rustite','#c8683c',1,1],['grey','Greystone','#a9bccb',15,2.8],['dusk','Duskiron','#5a6078',30,5]];
const WT={sword:{n:'sword',ic:'blade',spd:4,acc:1,str:1,bars:2,off:0,info:'Balanced. 4-tick swings.'},dagger:{n:'dagger',ic:'dagger',spd:3,acc:1.1,str:.6,bars:1,off:-1,crit:.05,info:'Fast 3-tick stabs. 5% chance of a double-damage critical.'},
  axe:{n:'battleaxe',ic:'axe',spd:5,acc:.8,str:1.5,bars:3,off:3,two:1,info:'Slow 5-tick chops that hit very hard. Two-handed.'},mace:{n:'mace',ic:'mace',spd:5,acc:.95,str:1.25,bars:2,off:2,pierce:.15,info:'Crushing blows ignore 15% of enemy defence. 5-tick swings.'},
  spear:{n:'spear',ic:'spear',spd:4,acc:1.4,str:.9,bars:2,off:1,two:1,info:'Very accurate 4-tick thrusts. Two-handed.'}};
const AT={helm:{n:'helm',slot:'h',ic:'helm',def:.45,bars:1,off:1},plate:{n:'platebody',slot:'a',ic:'plate',def:1,bars:3,off:4},shield:{n:'shield',slot:'s',ic:'shield',def:.6,bars:2,off:2}};
const SMITH=[];
for(const[t,tn,c,lv,pw]of TIERS){
  for(const k in WT){const w=WT[k],idk=k==='sword'?t+'_blade':t+'_'+k,rq=Math.max(1,lv+w.off);I[idk]={n:`${tn} ${w.n}`,v:Math.round(14*pw*w.bars),ic:w.ic,c,slot:'w',wt:k,acc:Math.round(4*pw*w.acc),str:Math.round(3*pw*w.str),spd:w.spd,req:['attack',rq]};SMITH.push([idk,t+'_bar',w.bars,Math.max(1,lv+w.off+1),Math.round(12*pw*w.bars)])}
  for(const k in AT){const a=AT[k],idk=t+'_'+k,rq=Math.max(1,lv+a.off-1);I[idk]={n:`${tn} ${a.n}`,v:Math.round(16*pw*a.bars),ic:a.ic,c,slot:a.slot,def:Math.round(8*pw*a.def),req:['defence',Math.max(1,lv)]};SMITH.push([idk,t+'_bar',a.bars,Math.max(1,lv+a.off),Math.round(12*pw*a.bars)])}
  SMITH.push([t+'_hatchet',t+'_bar',2,lv+2,Math.round(12*pw*2)],[t+'_pick',t+'_bar',2,lv+3,Math.round(12*pw*2)])}
I.dusk_hatchet={n:'Duskiron hatchet',v:300,ic:'tool',c:'#5a6078',tool:'hatchet',tier:3};I.dusk_pick={n:'Duskiron pickaxe',v:300,ic:'tool',c:'#5a6078',tool:'pick',tier:3,pk:1};
SMITH.sort((a,b)=>a[3]-b[3]);
/* Server items use their game-data keys everywhere online. Legacy offline items keep
   their old icons and colours when a server item has no gear look of its own. */
const LEGACY_ICON={ash_logs:'ash',burnt_fish:'burnt',rough_gem:'gem',small_net:'net',fishing_rod:'rod'};
function ensureItem(key){
  if(!key)return null;
  if(!I[key]&&key.endsWith(CANDY_MARK)){const b=ensureItem(key.slice(0,-CANDY_MARK.length));if(b.gd)return I[key]={...b,look:{family:'fair',material:'candy',tier:1,piece:'staff_candy'}}}
  const gd=itemDef(key);
  if(!gd){if(!I[key])I[key]={n:String(key).replace(/_/g,' ').replace(/^./,x=>x.toUpperCase()),v:1,ic:'gem',c:'#9a8a70'};return I[key]}
  if(I[key]&&!I[key].gd&&!gd.look){Object.assign(I[key],{gd:gd.gd,heal:gd.heal??I[key].heal});return I[key]}
  if(!I[key]){
    I[key]=gd;
    const alias=LEGACY_ICON[key]&&I[LEGACY_ICON[key]];
    if(alias&&!gd.look){I[key].ic=alias.ic;I[key].c=alias.c;if(alias.big)I[key].big=alias.big}
    if(!gd.look&&gd.gd.tool){I[key].toolKind=gd.gd.tool.kind;I[key].c={knife:'#b8bcc0',needle:'#d8d8d8',chisel:'#9aa0a8',hammer:'#9aa0a8',tinderbox:'#8a6a3a'}[gd.gd.tool.kind]||I[key].c}
    if(/tunny|void_eel|gravecarp|sturgeon/.test(key)){I[key].ic='fish';I[key].big=1;I[key].c=key.includes('void')?'#2a4a5a':'#7a9ab0'}
  }
  return I[key];
}
GD.items.forEach(it=>ensureItem(it.key));
const EQ8=['weapon','head','body','legs','hands','feet','offhand','back','neck','ring','ring'];
const EQ8N={weapon:'Weapon',head:'Head',body:'Body',legs:'Legs',hands:'Hands',feet:'Feet',offhand:'Offhand',back:'Back',neck:'Necklace',ring:'Ring'};
const eqName=i=>i===10?'Utility ring':EQ8N[EQ8[i]];
function syncEqMirror(){S.eq.w=S.eq8[0]||null;S.eq.h=S.eq8[1]||null;S.eq.a=S.eq8[2]||null;S.eq.s=S.eq8[6]||null}
function gearTotals(){const t={accuracy:0,strength:0,rangedAccuracy:0,rangedStrength:0,magicAccuracy:0,magicDamage:0,defence:0,magicDefence:0};
  for(const k of S.eq8){if(!k)continue;const d=ensureItem(k),e=d.gd?.equip;if(e)for(const f in t)t[f]+=e[f]||0;else if(d.def)t.defence+=d.def}
  for(const f in t)t[f]=round2(t[f]);
  return t}

const NPC={crane:{n:'Hob Crane'},hesk:{n:'Wagonmaster Hesk'},cael:{n:'Marshal Cael'},sexton:{n:'Sexton Morrow'},vey:{n:'Tide-Reeve Vey'},ulla:{n:'Forgemaster Ulla'},brannoc:{n:'Castellan Brannoc'},orrin:{n:'Orrin One-Leg'},nameless:{n:'The Nameless'},widow:{n:'Widow Hale'},gammer:{n:'Gammer Sefa'},loomwife:{n:'Ansa the Weaver'},seamstress:{n:'Bet the Seamstress'},clerk:{n:'Perrot the Clerk'},keeperwidow:{n:'Widow Maud'},falconheir:{n:'Jory Hawke'},turnedpoacher:{n:'Rook the Poacher'},mourner:{n:'Nessa Tull'},forager:{n:'Goodman Tibb'},engineer:{n:'Wat the Engineer'},powderman:{n:'Hodge the Powderman'},carter:{n:'Dob the Carter'},scout:{n:'Ilsa the Scout'},apothecary:{n:'The apothecary'},herbalist:{n:'The herbalist'},bogwife:{n:'The bogwife'},salter:{n:'The salter'},steelman:{n:'The steelman'},rookkeeper:{n:'The rookkeeper'},potter:{n:'The potter'},burner:{n:'The burner'},ostler:{n:'The ostler'},weaver:{n:'The weaver'},boatman:{n:'The boatman'},crofter:{n:'The crofter'},watchman:{n:'The watchman'},slagger:{n:'The slagger'},orchardman:{n:'The orchardman'},trapper:{n:'The trapper'},smuggler:{n:'The smuggler'},sawyer:{n:'The sawyer'},miller:{n:'The miller'},courier:{n:'The courier'},tanner:{n:'The tanner'},fletcher:{n:'The fletcher'},spinner:{n:'The spinner'},shepherd:{n:'The shepherd'},mason:{n:'The mason'},banker:{n:'Banker Ilse',c:'#4a6fb0',h:'#e8d2a0'},trader:{n:'Oska the Trader',c:'#b07a3a',h:'#5a3a22'},elder:{n:'Elder Mabry',c:'#7a5ab0',h:'#ddd'},wren:{n:'Wren the Guide',c:'#3aa58a',h:'#c0602a'}};
const MD={
...Object.fromEntries([['aurelia','Aurelia, Dawn-Warden',140,420,82,70,10,5,'#c89a2a',100],['vaelen','Vaelen, Eclipse-Keeper',140,420,82,70,10,5,'#6a3ab0',100],['caelor','Caelor, Storm-Caller',140,420,82,70,10,5,'#8ab8d8',100],['solari_zealot','Solari Zealot',80,70,55,45,7,4,'#b0702a',60],['umbral_zealot','Umbral Zealot',80,70,55,45,7,4,'#4a3a6a',60],['tempest_zealot','Tempest Zealot',80,70,55,45,7,4,'#4a6a8a',60]].map(([k,n,lvl,hp,atk,def,max,spd,col,resp])=>[k,{n,lvl,hp,atk,def,max,spd,ag:1,col,drop:[[1,'coins',40,120]],resp}])),
mudling:{n:'Mudling',lvl:3,hp:6,atk:2,def:1,max:1,spd:5,ag:0,col:'#7a5a3a',drop:[[1,'coins',3,9],[.15,'raw_minnow',1,1]],resp:18},
moor_mule:{n:'Moor mule',lvl:5,hp:18,atk:4,def:4,max:1,spd:5,ag:0,col:'#4a3d33',drop:[[1,'coins',3,12]],resp:30},
ashen_fox:{n:'Ashen fox',lvl:7,hp:21,atk:5,def:5,max:1,spd:4,ag:0,col:'#5a504a',drop:[[1,'coins',4,14]],resp:30},
glow_moth:{n:'Corpse-light moth',lvl:9,hp:24,atk:6,def:6,max:1,spd:5,ag:0,col:'#b8e8a0',drop:[[1,'coins',5,18]],resp:30},
fernwick_stag:{n:'Fernwick stag',lvl:30,hp:58,atk:21,def:21,max:4,spd:4,ag:0,col:'#54392a',drop:[[1,'coins',30,70]],resp:45},
bog_strider:{n:'Bog-strider',lvl:48,hp:87,atk:34,def:34,max:5,spd:5,ag:0,col:'#2f3a2e',drop:[[1,'coins',60,130]],resp:60},
cinder_hound:{n:'Cinder-hound',lvl:62,hp:109,atk:43,def:43,max:7,spd:4,ag:0,col:'#1c1715',drop:[[1,'coins',80,170]],resp:60},
thornwolf:{n:'Thornwolf',lvl:12,hp:16,atk:12,def:9,max:3,spd:4,ag:1,col:'#7d8a8f',drop:[[1,'coins',8,25],[.15,'rust_ore',1,1],[.1,'pine',1,1],[.4,'pelt',1,1]],resp:28},
duskbear:{n:'Duskbear',lvl:32,hp:48,atk:30,def:27,max:7,spd:5,ag:1,col:'#3a3430',drop:[[1,'coins',40,95],[.3,'dusk_ore',1,2],[.12,'pike',1,2]],resp:40},
grub:{n:'Cave grub',lvl:21,hp:28,atk:20,def:18,max:5,spd:5,ag:1,col:'#d8cfa6',drop:[[1,'coins',15,40],[.2,'grey_ore',1,1],[.1,'raw_pike',1,1]],resp:28},
warden:{n:'Stone Warden',lvl:38,hp:90,atk:34,def:32,max:9,spd:5,ag:1,col:'#6b6676',drop:[[1,'coins',150,300]],resp:120},
cellar_rat:{n:'Cellar rat',lvl:8,hp:14,atk:7,def:6,max:2,spd:5,ag:0,col:'#2e2624',drop:[[1,'coins',8,20]],resp:16},
courtyard_rat:{n:'Courtyard rat',lvl:1,hp:4,atk:1,def:1,max:1,spd:6,ag:0,col:'#3a2e28',drop:[[1,'coins',2,5]],resp:8},
sporeling:{n:'Sporeling',lvl:31,hp:56,atk:29,def:26,max:4,spd:4,ag:1,col:'#7a2a32',drop:[[1,'coins',55,117]],resp:36},
bog_leech:{n:'Bog leech',lvl:34,hp:60,atk:32,def:29,max:5,spd:4,ag:1,col:'#3a4a28',drop:[[1,'coins',60,128]],resp:37},
bog_horror:{n:'Bog horror',lvl:46,hp:80,atk:44,def:39,max:6,spd:4,ag:1,col:'#4a4a28',drop:[[1,'coins',91,183]],resp:43},
bog_wyrm:{n:'Bog wyrm',lvl:58,hp:99,atk:55,def:49,max:8,spd:4,ag:1,col:'#3a5a34',drop:[[1,'coins',127,243]],resp:49},
gloomdrake_hatchling:{n:'Gloomdrake hatchling',lvl:62,hp:105,atk:59,def:53,max:8,spd:4,ag:1,col:'#4a3a78',drop:[[1,'coins',138,262],[0.3,'gloomscale_hide',1,1]],resp:51},
pebblecross_wraith:{n:'The Grey Cantor',lvl:78,hp:320,atk:74,def:66,max:10,spd:5,ag:1,col:'#8ab8d8',drop:[[1,'coins',717,873],[1,'wraithsilk_thread',3,6]],resp:200},
deepwild_gloomdrake:{n:'Eldest Daughter of the Drakes',lvl:88,hp:420,atk:84,def:75,max:12,spd:5,ag:1,col:'#6a4aa8',drop:[[1,'coins',1032,1208],[1,'gloomscale_hide',3,6]],resp:200},
void_ravager:{n:'Void Ravager',lvl:96,hp:520,atk:91,def:82,max:13,spd:5,ag:1,col:'#2fb0a8',drop:[[1,'coins',1344,1536],[1,'voidhide_hide',3,6]],resp:200},
sheep:{n:'Sheep',lvl:2,hp:9,atk:2,def:2,max:1,spd:5,ag:0,col:'#e8e2d4',drop:[[1,'woolweave_thread',1,2]],resp:21},
boar:{n:'Woodland boar',lvl:6,hp:16,atk:6,def:5,max:1,spd:5,ag:0,col:'#6a4a34',drop:[[1,'coins',9,21],[.8,'leather_hide',1,1]],resp:23},
field_rat:{n:'Field rat',lvl:2,hp:9,atk:2,def:2,max:1,spd:4,ag:0,col:'#4a3a2e',drop:[[1,'coins',3,7]],resp:21},
moss_sprite:{n:'Moss sprite',lvl:4,hp:12,atk:4,def:3,max:1,spd:4,ag:0,col:'#5a7a2e',drop:[[1,'coins',6,14]],resp:22},
crypt_shambler:{n:'Crypt shambler',lvl:14,hp:28,atk:13,def:12,max:2,spd:4,ag:1,col:'#6a705a',drop:[[1,'coins',25,53]],resp:27},
quarry_golem:{n:'Quarry golem',lvl:24,hp:44,atk:23,def:20,max:4,spd:6,ag:1,col:'#6e675d',drop:[[1,'coins',44,92]],resp:32},
crag_falcon:{n:'Crag falcon',lvl:30,hp:54,atk:29,def:26,max:4,spd:4,ag:1,col:'#77694f',drop:[[1,'coins',51,111]],resp:35},
deepwild_poacher:{n:'Deepwild poacher',lvl:44,hp:76,atk:42,def:37,max:6,spd:4,ag:1,col:'#3a2a1a',drop:[[1,'coins',86,174]],resp:42},
weavespider:{n:'Weavespider',lvl:26,hp:48,atk:25,def:22,max:4,spd:4,ag:1,col:'#3a2f4a',drop:[[1,'coins',39,91],[.7,'arcanesilk_thread',1,2]],resp:33},
basilisk:{n:'Basilisk',lvl:33,hp:59,atk:31,def:28,max:5,spd:5,ag:1,col:'#2f6e68',drop:[[1,'coins',50,116],[.6,'basilisk_hide',1,1]],resp:37},
rune_moth:{n:'Rune moth',lvl:38,hp:67,atk:36,def:32,max:5,spd:4,ag:1,col:'#7a6ab0',drop:[[1,'coins',57,133],[.7,'runedvelvet_thread',1,2]],resp:39},
wyvern:{n:'Wyvern',lvl:45,hp:78,atk:43,def:38,max:6,spd:5,ag:1,col:'#8e2e2e',drop:[[1,'coins',68,158],[.6,'wyvern_hide',1,1]],resp:43},
aether_wisp:{n:'Aether wisp',lvl:48,hp:83,atk:46,def:41,max:7,spd:4,ag:1,col:'#9fd8ff',drop:[[1,'coins',72,168],[.7,'aethercloth_thread',1,2]],resp:44},
shadow_stalker:{n:'Shadow stalker',lvl:53,hp:91,atk:50,def:45,max:7,spd:4,ag:1,col:'#2a2438',drop:[[1,'coins',80,186],[.6,'shadowpelt_hide',1,1]],resp:47},
wraith:{n:'Wraith',lvl:57,hp:97,atk:54,def:48,max:8,spd:5,ag:1,col:'#b8c4d8',drop:[[1,'coins',86,200],[.7,'wraithsilk_thread',1,2]],resp:49},
gloomdrake:{n:'Gloomdrake',lvl:65,hp:110,atk:62,def:55,max:9,spd:5,ag:1,col:'#4e3a78',drop:[[1,'coins',98,228],[.6,'gloomscale_hide',1,1],[.5,'gloomweave_thread',1,2]],resp:53},
void_beast:{n:'Void beast',lvl:80,hp:134,atk:76,def:68,max:11,spd:5,ag:1,col:'#22283a',drop:[[1,'coins',120,280],[.6,'voidhide_hide',1,1],[.5,'voidweave_thread',1,2],[.25,'void_shard',1,1]],resp:60}
};
/* quest bosses, and anything else the table above does not list (Palehythe's creatures), come from the game data, so their numbers
   are the server's own. A kind missing here is never drawn. */
for(const n of GD.npcs.filter(n=>n.quest||(n.hitpoints&&!MD[n.key])))MD[n.key]={n:n.name,lvl:n.combatLevel,hp:n.hitpoints,atk:n.attack,def:n.defence,max:n.maxHit,spd:n.attackSpeedTicks,ag:!n.quest&&n.aggressive?1:0,col:'#8a2a1c',drop:[],resp:n.respawnTicks};
const SHOP=[['tinderbox',5],['net',10],['rod',40],['hammer',15],['worn_hatchet',20],['worn_pick',20],['minnow',8],['pike',28],['rust_hatchet',60],['rust_pick',60],['rust_blade',70],['rust_dagger',45],['rust_helm',50],['rust_shield',80],['rust_plate',100]];
const SHOP_CITY=[['grey_blade',260],['grey_spear',280],['grey_mace',290],['grey_helm',180],['grey_shield',300],['grey_plate',420],['grey_hatchet',220],['grey_pick',220]];
const toolName=k=>S.tools[k]<0?(k==='pick'?'No pickaxe':'No hatchet'):TOOLN[k][S.tools[k]];
const TOOLN={hatchet:['Worn hatchet','Rustite hatchet','Greystone hatchet','Duskiron hatchet'],pick:['Worn pickaxe','Rustite pickaxe','Greystone pickaxe','Duskiron pickaxe']};

/* ---------- world: built from the shared generator, the same file the server loads ---------- */
const loadSay=(text,f)=>{const l=$('load');if(!l)return;const p=l.querySelector('p');if(p)p.textContent=text;
  let bar=l.querySelector('.ldbar');if(!bar&&p){bar=document.createElement('div');bar.className='ldbar';bar.style.cssText='width:220px;height:6px;margin:12px auto 0;border:1px solid #7a5a24;border-radius:4px;overflow:hidden';bar.innerHTML='<i style="display:block;height:100%;width:0;background:#e8b04a"></i>';p.after(bar)}
  if(bar&&f!==null)bar.firstChild.style.width=Math.round(f*100)+'%'};
/* where the monsters live comes ready-made with the world: working it out means reading every tile */
const spawnsP=fetch(spawnsUrl).then(r=>r.json()).catch(()=>({kinds:[],at:[]}));
const WG=await loadWorldFile(worldUrl,worldMeta,loadSay).catch(e=>{noGame('The world could not load','Check your connection and try again.');throw e});
const SPAWNS=await spawnsP;
const tiles=WG.tiles,obj=WG.obj,SETT=WG.settlements,START=WG.start,HOUSES=WG.houses,QUARRY=WG.quarry,WARDEN=WG.warden,dirName=WG.dirName;
const CAPITAL=SETT.find(s=>s.capital)||null;
const COURTYARD=courtyardOf(WG);
const id=(x,y)=>y*W+x,inb=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const tl=(x,y)=>inb(x,y)?tiles[id(x,y)]:1;
/* Every change to an object goes through here, so only the chunk it stands in is redrawn. */
const objDirty=new Set();
const setObj=(i,o)=>{if(obj[i]===o)return;obj[i]=o;objDirty.add(i)};
const put=(x,y,o)=>{if(inb(x,y))setObj(id(x,y),o)};
let rs=777;const rng=()=>{rs=rs+0x6D2B79F5|0;let t=Math.imul(rs^rs>>>15,1|rs);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const RI=(a,b)=>a+Math.floor(rng()*(b-a+1));
const KINDN={city:'City',town:'Town',village:'Village'};
const DIRS8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
let SPAWN;
const passable=(x,y)=>{const t=tl(x,y);if(t===1||t===5||t===9||t===12||t>=14)return false;return !obj[id(x,y)]&&!fairRef?.blocks(id(x,y))};
let cruRef=null; /* the Ashen Crucible's screen, once made */
let vigRef=null; /* the Long Night's, likewise */
let bstRef=null; /* the Bastion's, likewise */
let warbandRef=null; /* and the warband's */
let vaultRef=null; /* and the Drowned Vault's */
let galRef=null; /* Gallows Run's, likewise */
let galView=null; /* the camera as it was before the ride */
let ctlRef=null,cmdRef=null,cvyRef=null; /* the Black Convoy's */
let bonesRef=null; /* and the dice table's */
let fwRef=null; /* the Forge War's screen, once made */
let fairRef=null; /* the Solstice Fair, once made: its props shut a few tiles while it stands */
let markers=null,markTick=0; /* ground markers, made once there is a server view to mark */
const DIRS=DIRS8;
/* paths are searched in a window round the walker (the same code the server runs) */
const world=new World(WG);
/* the finale's hall, raised on both sides once every other quest is in the game */
const sovereign=GD.finale?raiseSovereign(world):null;
/* the ground markers judge shots and paths on the map as the server holds it, where a felled tree still stands in the way */
const markWorld=new World({...WG,obj:WG.obj.slice()});markWorld.overlay={has:i=>!!fairRef?.blocks(i)};
const bfs=(sx,sy,goal,limit=20000)=>world.findPath(sx,sy,goal,limit,true);
function findSpot(x0,y0,x1,y1,ok){for(let i=0;i<400;i++){const x=R(x0,x1),y=R(y0,y1);if(passable(x,y)&&(!ok||ok(x,y)))return[x,y]}return[x0,y0]}
SPAWN=[world.spawn.x,world.spawn.y];

/* ---------- state ---------- */
/* running is on unless this device has been told otherwise */
const RUNKEY='hm_run',readRun=()=>{try{return localStorage.getItem(RUNKEY)!=='0'}catch(e){return true}};
const S={sk:{},inv:Array(28).fill(null),bank:[],eq:{w:null,a:null,h:null,s:null},eq8:Array(EQ8.length).fill(null),tools:{hatchet:-1,pick:-1},q:{supper:0,ember:0},style:'attack',x:0,y:0,hp:10,run:readRun(),energy:100,look:null};
SK.forEach(s=>S.sk[s[0]]=0);S.sk.hitpoints=xpFor(10);
S.inv[0]={id:'coins',n:25};
const L=k=>lvlOf(S.sk[k]);
const P={x:SPAWN[0],y:SPAWN[1],px:SPAWN[0],py:SPAWN[1],path:[],act:null,atk:0,dir:0,eat:0,hitT:0};
const mons=[];
/* monster kinds as the server names them, where ours differ */
const SRVK={cave_grub:'grub',stone_warden:'warden'};
const spawned=[];
for(let n=0;n<SPAWNS.at.length;n+=3){const k=SPAWNS.kinds[SPAWNS.at[n]],x=SPAWNS.at[n+1],y=SPAWNS.at[n+2],kk=SRVK[k]||k;
  if(MD[kk])spawned.push({k:kk,x,y,px:x,py:y,sx:x,sy:y,hp:MD[kk].hp,dead:0,resp:0,t:0,ag:0,hitT:0,rot:0})}
const monGrid=makeGrid(spawned,32);
let zone=null;function banner(n,k,quiet){const b=$('zone');b.innerHTML=`<small>${esc(k)}</small>${esc(n)}`;b.classList.remove('show');void b.offsetWidth;b.classList.add('show');if(!quiet)msg(`You enter ${n}.`,'lv')}
let tickN=0,lastTick=performance.now(),dirty=true;
const res=[],fires=[],splats=[],marks=[];

/* ---------- inventory ---------- */
const count=k=>S.inv.reduce((a,s)=>a+(s&&s.id===k?s.n:0),0);
const free=()=>S.inv.filter(s=>!s).length;
const canAdd=k=>I[k].st&&S.inv.some(s=>s&&s.id===k)||free()>0;
function add(k,n=1){dirty=true;if(I[k].st){const s=S.inv.find(s=>s&&s.id===k);if(s){s.n+=n;return true}const i=S.inv.indexOf(null);if(i<0)return false;S.inv[i]={id:k,n};return true}
  for(let j=0;j<n;j++){const i=S.inv.indexOf(null);if(i<0)return false;S.inv[i]={id:k,n:1}}return true}
function remove(k,n=1){dirty=true;for(let i=0;i<S.inv.length&&n>0;i++){const s=S.inv[i];if(s&&s.id===k){const t=Math.min(n,s.n);s.n-=t;n-=t;if(s.n<=0)S.inv[i]=null}}}

/* ---------- messages / xp ---------- */
let chatF='all';const msgs=[],chatEl=$('chatlog');
let skillGuide=null;
/* m[3] is a staff speaker: {role, at}, where the badge goes into the line. */
function renderChat(){const f=chatF==='game'?m=>m[1]!=='good':chatF==='loot'?m=>m[1]==='good':()=>true;chatEl.innerHTML=msgs.filter(m=>f(m)&&!(streamer&&m[1]==='mis')).slice(-40).map(m=>{const s=m[3],line=s?esc(m[0].slice(0,s.at))+badgeHTML(s.role)+esc(m[0].slice(s.at)):esc(m[0]),said=s?`${s.role==='admin'?'Admin':'Mod'} ${m[0]}`:m[0];return m[2]?`<button type="button" class="${m[1]} who" data-who="${esc(m[2])}" aria-label="${esc(said)}. Options for ${esc(m[2])}">${line}</button>`:`<div class="${m[1]}">${line}</div>`}).join('');chatEl.scrollTop=chatEl.scrollHeight}
function msg(t,c='',who='',staff=null){msgs.push([t,c,who,staff]);if(msgs.length>120)msgs.shift();renderChat()}
/* On a phone the chat starts small, or it covers the lower half of the world; the arrow opens it. */
function chatSize(small){$('chat').classList.toggle('min',small);const b=document.querySelector('#chat [data-f=min]');b.textContent=small?'▴':'▾';b.setAttribute('aria-label',small?'Open chat':'Shrink chat')}
if(matchMedia('(max-width:820px),(max-height:520px)').matches)chatSize(true);
document.querySelectorAll('#chat [data-f]').forEach(b=>b.onclick=()=>{if(b.dataset.f==='min'){chatSize(!$('chat').classList.contains('min'));return}chatF=b.dataset.f;document.querySelectorAll('#chat [data-f]').forEach(x=>x.classList.toggle('on',x===b));renderChat()});
function xp(k,a){const b=L(k);skillGuide?.gain(k,a);S.sk[k]=Math.min(xpFor(MAXL)*1.2,S.sk[k]+a);const d=document.createElement('div');d.textContent=`+${Math.round(a)} ${SKN[k]}`;$('xpd').appendChild(d);setTimeout(()=>d.remove(),1600);
  const n=L(k);if(n>b){msg(`Level up! ${SKN[k]} is now level ${n}.`,'lv');banner(`${SKN[k]} ${n}`,'Level up!',1);if(typeof checkAch==='function')setTimeout(checkAch);if(k==='hitpoints')S.hp+=n-b}dirty=true}
const maxHp=()=>L('hitpoints');
const cmb=()=>Math.max(3,Math.floor((L('attack')+L('strength')+L('defence')+L('hitpoints'))/4*1.15));
const wb=()=>{const lent=cvyRef?.gear?.[0],w=lent?ensureItem(lent):S.eq.w&&ensureItem(S.eq.w),e=w?.gd?.equip,t=w&&WT[w.wt]||{},tot=gearTotals();
  if(e){const style=e.style||'melee',wt=e.weaponType||w.look?.piece||'sword';
    return{style,acc:style==='ranged'?tot.rangedAccuracy:style==='magic'?tot.magicAccuracy:tot.accuracy,
      str:style==='ranged'?tot.rangedStrength:style==='magic'?tot.magicDamage:tot.strength,
      spd:e.speedTicks||4,wt,range:e.range||1,element:e.element,crit:wt==='dagger'?.05:0,
      scale:style==='magic'||wt==='axe'||wt==='pickaxe'?1:swingScale(e.speedTicks||4),
      pierce:wt==='mace'?.15:wt==='crossbow'?.2:0,two:!!e.twoHanded,tot}}
  return{style:'melee',acc:w?w.acc||0:0,str:w?w.str||0:0,spd:w?w.spd||4:4,wt:w?w.wt:'fist',range:1,crit:t.crit||0,pierce:t.pierce||0,two:!!t.two,tot}};
const ab=()=>S.eq8.some(Boolean)?gearTotals().defence:['a','h','s'].reduce((n,k)=>n+(S.eq[k]?I[S.eq[k]].def||0:0),0);

/* ---------- actions ---------- */
function stop(){P.act=null}
/* ---------- the Deepwild line: asked about before a tap takes you over it, never in the way of a fight ---------- */
const NOWARN='hm_deepwild_nowarn';
let padRef=null; /* the controller, once made (input/controller.js) */
const gate=makeGate({deepwildY:WG.deepwildY,strict:()=>!!padRef?.inHand(),store:{get:()=>{try{return localStorage.getItem(NOWARN)==='1'}catch(e){return false}},set:()=>{try{localStorage.setItem(NOWARN,'1')}catch(e){}}}});
const dwui=makeDeepwildUI(document.getElementById('view'),{grip:on=>NET.deepwild({grip:on})});
/* what the server says of this player in the Deepwild, and the marks worn by those in view */
let dwState=null;const skulls=new Map(),guarded=new Set(),snares=new Map(),STREAMER='hm_streamer';
let streamer=false;try{streamer=localStorage.getItem(STREAMER)==='1'}catch(e){}
let socialUI=null;
function setStreamer(on){streamer=on;try{localStorage.setItem(STREAMER,on?'1':'0')}catch(e){}socialUI?.redraw();renderChat();render()}
function drawSkull(x,y,state){const red=state==='RED_SKULLED',c=red?'#ff4a34':'#ffb24a';og.save();og.translate(x,y);og.shadowColor=red?'#ff2010':'#ff8a10';og.shadowBlur=12;og.fillStyle=c;og.beginPath();og.arc(0,-2,8,Math.PI*.8,Math.PI*2.2);og.lineTo(4,7);og.lineTo(-4,7);og.closePath();og.fill();og.shadowBlur=0;og.fillStyle='#160a04';for(const s of[-3.2,3.2]){og.beginPath();og.arc(s,-1,2.2,0,7);og.fill()}og.fillRect(-.7,2,1.4,2.5);og.fillRect(-2.6,5,1,2);og.fillRect(1.6,5,1,2);og.restore()}
/* a root, slow or heavy blow taken from another player: a ring at the feet and a word over the head */
const SNARE={root:['ROOTED','#7ee06a'],slow:['SLOWED','#7ec8ff'],stagger:['REELING','#ffb24a']};
function drawSnare(id,x,y,head){const s=snares.get(id);if(!s)return;const left=s.until-performance.now();if(left<=0){snares.delete(id);return}const[word,c]=SNARE[s.kind],f=proj(x+.5,gh(x,y)+.08,y+.5);og.save();og.strokeStyle=c;og.shadowColor=c;og.shadowBlur=10;og.lineWidth=2.5;
  if(f){og.beginPath();og.ellipse(f[0],f[1],24,10,0,0,7);og.stroke();for(let k=0;k<8;k++){const a=k*Math.PI/4,cx=f[0]+Math.cos(a)*24,cy=f[1]+Math.sin(a)*10;og.beginPath();og.moveTo(cx,cy);og.lineTo(cx+Math.cos(a)*3,cy-(s.kind==='root'?13:7));og.stroke()}}
  og.shadowBlur=0;og.font='800 12px Manrope,system-ui';og.textAlign='center';og.lineWidth=3.5;og.strokeStyle='#120804';const t=`${word} ${Math.ceil(left/1000)}s`;og.strokeText(t,head[0],head[1]-34);og.fillStyle=c;og.fillText(t,head[0],head[1]-34);og.restore()}
/* what has moved into the Deepwild: the rich vein's rocks glint, and a cache of sigils is named where it lies */
function drawRisks(now){if(!S.danger)return;const pulse=stillness.matches?1:.75+.25*Math.sin(now/260);
  const spark=(p,r,c)=>{og.save();og.globalAlpha=pulse;og.fillStyle=c;og.shadowColor=c;og.shadowBlur=10;og.beginPath();og.moveTo(p[0],p[1]-r);og.lineTo(p[0]+r*.35,p[1]-r*.35);og.lineTo(p[0]+r,p[1]);og.lineTo(p[0]+r*.35,p[1]+r*.35);og.lineTo(p[0],p[1]+r);og.lineTo(p[0]-r*.35,p[1]+r*.35);og.lineTo(p[0]-r,p[1]);og.lineTo(p[0]-r*.35,p[1]-r*.35);og.closePath();og.fill();og.restore()};
  const tag=(p,t,c)=>{og.save();og.font='800 11px Manrope,system-ui';og.textAlign='center';og.lineWidth=3.5;og.strokeStyle='#120804';og.strokeText(t,p[0],p[1]);og.fillStyle=c;og.fillText(t,p[0],p[1]);og.restore()};
  const v=dwState?.vein;
  if(v&&v[0]){let near=null,best=1e9;for(let y=P.y-12;y<=P.y+12;y++)for(let x=P.x-12;x<=P.x+12;x++){if(!inb(x,y)||Math.max(Math.abs(x-v[0]),Math.abs(y-v[1]))>14)continue;const o=obj[id(x,y)];if(!o||o.t!=='rock'||o.k!=='gloomstone')continue;const p=proj(x+.5,gh(x,y)+1,y+.5),foot=proj(x+.5,gh(x,y),y+.5);if(!p||!foot)continue;spark(p,7,'#d79bff');const d=cheb(P.x,P.y,x,y);if(d<best){best=d;near=foot}}
    /* named at its foot, clear of the names over people's heads */if(near)tag([near[0],near[1]+14],'RICH VEIN','#e2b4ff')}
  for(const g of grounds.values())if(g.k==='sigil_blank'&&g.q>=4&&!g.hidden){const p=proj(g.x+.5,g.y0+.7,g.y+.5);if(!p)continue;spark(p,9,'#8fe8ff');tag([p[0],p[1]-16],'SIGIL CACHE','#b8f0ff')}}
let crossing=null,lineY0=null; /* what to carry on with on Enter; the row last looked at */
const recently=(t,ms)=>t!==undefined&&performance.now()-t<ms;
const threatened=()=>recently(P.threatT,8000)||recently(P.hitT||undefined,8000)||(P.act?.type==='fight'&&!P.act.m.dead)||mons.some(m=>m.ag&&!m.dead&&!m.srv);
function halt(){P.act=null;P.path=[];pendingPick=null;pendingTend=null;if(NET.online)NET.move(P.x,P.y,false)}
function askToEnter(){if(dwui.open)return;gate.asked();dwui.ask((enter,never)=>{gate.answer(enter,never);const go=crossing;crossing=null;if(enter)go?.();else halt()})}
/* Given the path a tap would take: true if it has been stopped short of the line to ask first. */
function holdAtLine(path,resume){
  crossing=null;
  const cut=gate.clip(path,W,P.y,threatened());
  if(!cut)return false;
  crossing=resume;P.act=null;P.path=path.slice(0,cut.keep);
  if(NET.online){const k=P.path.length?P.path[P.path.length-1]:id(P.x,P.y);NET.move(k%W,(k/W)|0,S.run)}
  if(P.y-WG.deepwildY<WARN_DISTANCE)askToEnter();
  return true}
function watchLine(){
  if(dwui.open&&threatened()){crossing=null;dwui.dismiss()}
  if(P.y===lineY0)return;
  const was=lineY0??P.y;lineY0=P.y;
  if(gate.near(was,P.y,threatened())||(crossing&&P.y>=WG.deepwildY&&P.y-WG.deepwildY<WARN_DISTANCE&&gate.armed()&&!threatened()))askToEnter()}
/* every change of Deepwild level, from the server or (offline) from where you stand */
function setZone(danger,level){
  const was=S.danger;S.danger=danger;S.deepLevel=level;document.body.classList.toggle('deepwild',danger);
  document.body.style.setProperty('--dw',(.16+Math.min(level,45)/45*.42).toFixed(2));
  if(!!was===!!danger)return;
  dwui.notice(danger?level:0);if(danger)SFX.wildIn();else{SFX.wildOut();gate.left()}}
/* a controller's stick: a few tiles at a time, with no mark on the ground. True if the Deepwild line stopped it. */
function steerTo(x,y,run){P.act=null;P.work=null;pendingPick=null;const p=world.pathTo(P.x,P.y,x,y,400,true);if(!p)return;if(holdAtLine(p,()=>steerTo(x,y,run)))return true;P.path=p;if(NET.online)NET.move(x,y,run)}
function walkTo(x,y){P.act=null;const p=world.pathTo(P.x,P.y,x,y,20000,true);if(p&&holdAtLine(p,()=>walkTo(x,y))){marks.push({x,y,t:performance.now(),c:'#ffe066'});return}P.path=p||[];if(NET.online)NET.move(x,y,S.run);marks.push({x,y,t:performance.now(),c:'#ffe066'})}
/* the Exchange hall covers several tiles and a tap may land on one in its middle, which nobody can stand beside */
function hallEdge(x,y){let best=[x,y],bd=1e9;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const a=x+i,b=y+j;
  if(obj[id(a,b)]?.t!=='pavilion'||![-1,0,1].some(u=>[-1,0,1].some(v=>(u||v)&&passable(a+u,b+v))))continue;const d=Math.hypot(a-P.x,b-P.y);if(d<bd){bd=d;best=[a,b]}}return best}
function interact(x,y,o){if(o.t==='vigil'&&vigRef?.on){vig.tap(o);marks.push({x,y,t:performance.now(),c:'#ffb24a'});return}if(o.t==='vault'&&vault.on){vault.use(o);marks.push({x,y,t:performance.now(),c:'#8ff0cc'});return}if(o.t==='cvy'&&cvyRef.on)return walkTo(x,y);if(o.t==='fw'&&fwRef?.on){fwRef.tap(o,id(x,y));marks.push({x,y,t:performance.now(),c:'#ffb24a'});return}if(o.t==='cru'&&cru.on){cru.tap(o,id(x,y));marks.push({x,y,t:performance.now(),c:'#ffb24a'});return}if(o.t==='pavilion')[x,y]=hallEdge(x,y);P.work=WORK_AT.has(o.t)?{o,x,y,at:null,t:performance.now()}:null;const p=bfs(P.x,P.y,(a,b)=>cheb(a,b,x,y)===1&&!(o.t==='spot'&&a!==x&&b!==y));if(!p){msg("You can't reach that.",'bad');return}if(holdAtLine(p,()=>interact(x,y,o)))return;P.path=p;if(NET.online&&ON_SRV(o)&&!(o.t==='npc'&&deedsUI.mark(o))&&!(o.t==='furnace'&&hasMould())){NET.interact(id(x,y));P.act=null;marks.push({x,y,t:performance.now(),c:'#ff5c5c'});return}if(NET.online&&p.length){const k=p[p.length-1];NET.move(k%W,(k/W)|0,S.run)}P.act={type:'obj',x,y,o,t:0};marks.push({x,y,t:performance.now(),c:'#ff5c5c'})}
function netFollow(p){if(NET.online&&p.length){const k=p[p.length-1];NET.move(k%W,(k/W)|0,S.run)}return p}
function fight(m){P.act={type:'fight',m};P.path=[];marks.push({x:m.x,y:m.y,t:performance.now(),c:'#ff5c5c'})}
function deplete(x,y,o,to,r){workScene.usedUp(id(x,y),o.t,()=>setObj(id(x,y),{t:to,k:o.k}));res.push({i:id(x,y),o,r:tickN+r})}

/* Offline play keeps the old local skill tables; new world kinds fold onto them. */
const TREE_KINDS=['drown','ash','oak','yew','ironwood','silverbark','ghostwood','starwood','celestial','gallows'];
const ROCK_KINDS=['chalk','tin','copper','iron','coal','cobalt','gold','gloomstone','void','aether','marrow'];
const TREE_N={ash:'Ash tree',oak:'Oak tree',yew:'Yew tree',ironwood:'Ironwood tree',silverbark:'Silverbark tree',ghostwood:'Ghostwood tree',starwood:'Starwood tree',celestial:'Celestial Bough tree',gallows:'Gallows oak',drown:'Drownwood',pine:'Pine tree'};
const ROCK_N={chalk:'Bone chalk bed',aether:'Aether vein',marrow:'Marrowstone seam',tin:'Tin rock',copper:'Copper rock',iron:'Iron rock',coal:'Coal rock',cobalt:'Cobalt rock',gold:'Gold rock',gloomstone:'Gloomstone rock',void:'Void-touched rock',rust:'Rustite rock',grey:'Greystone rock',dusk:'Duskiron rock'};
const SPOT_N={minnow:'Minnow shoal',pike:'Pike pool',tunny:'Tunny run',voideel:'Void eel rift',gravecarp:'Gravecarp pool',sturgeon:'Sturgeon run',lantern:'Lantern deep',pallid:'Pallid shallows'};
const legacyTreeKind=k=>k==='ash'||k==='oak'||k==='pine'?'pine':'ash';
const legacyRockKind=k=>k==='tin'||k==='copper'||k==='rust'?'rust':k==='iron'||k==='coal'||k==='grey'?'grey':'dusk';
const legacySpotKind=k=>k==='minnow'?k:'pike';

const H_={
tree(o,a){const d=TREE[legacyTreeKind(o.k)];if(S.tools.hatchet<0)return msg('You need a hatchet on your belt to chop trees. Traders sell worn hatchets.','bad'),stop();if(L('woodcutting')<d.req)return msg(`You need Woodcutting ${d.req} to chop this.`,'bad'),stop();
  if(!canAdd(d.log))return msg('Your pack is full.','bad'),stop();
  if(a.t===1)msg('You swing your hatchet at the tree.');
  if(a.t%4===0&&Math.random()<Math.min(.95,.3+(L('woodcutting')-d.req)*.03+S.tools.hatchet*.14)){add(d.log);paidOff();xp('woodcutting',d.xp);E('log_'+d.log);rollRare('wc');msg(`You get some ${I[d.log].n.toLowerCase()}.`);if(Math.random()<1/80){const c=R(15,60);add('coins',c);msg(`Your hatchet breaks open a hollow in the trunk. Someone's hidden purse drops out: ${c} coins.`,'good')}if(Math.random()<d.dep){deplete(a.x,a.y,o,'stump',d.resp);stop()}}},
rock(o,a){const d=ROCK[legacyRockKind(o.k)];if(S.tools.pick<0)return msg('You need a pickaxe on your belt to mine. Ask a smith or buy one from a trader.','bad'),stop();if(L('mining')<d.req)return msg(`You need Mining ${d.req} to mine this.`,'bad'),stop();
  if(!canAdd(d.ore))return msg('Your pack is full.','bad'),stop();
  if(a.t===1)msg('You swing your pickaxe at the rock.');
  if(a.t%4===0&&Math.random()<Math.min(.95,.25+(L('mining')-d.req)*.03+S.tools.pick*.15)){add(d.ore);paidOff();xp('mining',d.xp);E('ore_'+d.ore);rollRare('mine');msg(`You mine some ${I[d.ore].n.toLowerCase()}.`);if(Math.random()<1/45&&canAdd('gem')){add('gem');E('gem');S.clog.gem=(S.clog.gem||0)+1;msg('You spot a rough gem in the rubble!','good')}if(Math.random()<d.dep){deplete(a.x,a.y,o,'rockx',d.resp);stop()}}},
spot(o,a){const lk=legacySpotKind(o.k),d=SPOT[lk],need=lk==='pike'?'rod':'net';if(!hasTool(need))return msg(lk==='pike'?'Those fish need a fishing rod. Traders sell them.':'You need a small net to catch minnows. Traders sell them.','bad'),stop();if(L('fishing')<d.req)return msg(`You need Fishing ${d.req} to fish here.`,'bad'),stop();
  if(!canAdd(d.fish))return msg('Your pack is full.','bad'),stop();
  if(a.t===1)msg('You cast your net into the water.');
  if(a.t%5===0&&Math.random()<Math.min(.9,.35+(L('fishing')-d.req)*.03)){add(d.fish);paidOff();xp('fishing',d.xp);E('fish_'+d.fish);rollRare('fish');msg(`You catch a ${I[d.fish].n.toLowerCase()}.`);
    if(L('fishing')>=d.req+15&&Math.random()<.15&&canAdd(d.fish)){add(d.fish);xp('fishing',d.xp/2);msg('Two in one cast!','good')}
    if(Math.random()<.05){const c=[];for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){const x=a.x+i,y=a.y+j;if(tl(x,y)!==1||obj[id(x,y)])continue;if([[1,0],[-1,0],[0,1],[0,-1]].some(([p,q])=>{const t=tl(x+p,y+q);return t!==1&&t!==7&&t!==9}))c.push([x,y])}
      if(c.length){const[nx,ny]=c[R(0,c.length-1)];setObj(id(a.x,a.y),null);put(nx,ny,o);msg('The shoal darts away to a new spot nearby.');stop()}}}},
range(o,a){cook(a,0)},fire(o,a){cook(a,1)},
furnace(o,a){if(NET.online){stop();furnaceAt=id(a.x,a.y);return openStation('furnace')}const sm=L('smithing'),opts=[['dusk_bar',30,[['dusk_ore',2]],30],['grey_bar',15,[['grey_ore',1],['rust_ore',1]],14],['rust_bar',1,[['rust_ore',1]],6]];
  const pick=opts.find(([,lv,need])=>sm>=lv&&need.every(([k,n])=>count(k)>=n));
  if(!pick){msg(count('dusk_ore')&&sm<30?'You need Smithing 30 to smelt duskiron.':count('grey_ore')?(sm<15?'You need Smithing 15 to smelt greystone.':'Greystone needs one rustite ore as flux.'):count('dusk_ore')?'Duskiron needs two ores per bar.':'You have no ore to smelt.','bad');return stop()}
  if(a.t===1)msg('You load the furnace.');
  if(a.t%4===0){pick[2].forEach(([k,n])=>remove(k,n));add(pick[0]);paidOff();xp('smithing',pick[3]);E('smelt_'+pick[0]);msg(`You smelt a ${I[pick[0]].n.toLowerCase()}.`)}},
anvil(){stop();if(NET.online)return openStation('anvil');if(!hasTool('hammer'))return msg('You need a hammer to work the anvil. Smiths and traders have them.','bad');openAnvil()},
flax(o,a){if(!canAdd('linen_thread'))return msg('Your pack is full.','bad'),stop();if(a.t===1)msg('You pick through the flax stems.');
  if(a.t%4===0&&Math.random()<.55){add('linen_thread');paidOff();xp('crafting',6);msg('You gather some flax.');if(Math.random()<.35){deplete(a.x,a.y,o,'flaxx',30);stop()}}},
flaxx(){stop();msg('The flax has been picked clean for now.')},
herb(){stop();if(!NET.online)msg('Herbs are picked when playing online.','bad')},
loom(){stop();if(NET.online)openStation('loom');else msg('The loom is available when playing online.','bad')},
altar(){stop();if(NET.online)openStation('altar');else msg('The arcane altar is available when playing online.','bad')},
shrine(o){stop();if(NET.online)openStation('shrine',o.k);else msg('The elemental shrine is available when playing online.','bad')},
chest(){stop();openBank()},
sanct(o){stop();msg(NET.online?'Nothing stirs.':'The Sanctum only answers when you are playing online.')},
transit(){stop();msg('Wagons and ferries only run when you are playing online.')},
hythe(o){stop();msg(o.k==='out'||o.k==='back'?'The boat only runs when you are playing online.':'Nothing stirs.')},
sovereign(){stop();msg('The Sovereign Hall only answers when you are playing online.')},
revel(o){stop();msg(NET.online?REVEX[o.k]||'Nothing comes of it.':'The Revel Hall only comes alive when you are playing online.')},
vault(o,a){stop();if(NET.online)vault.use(o);else msg("The Reeve only opens the door when you are playing online.")},
  cvy(o){stop();if(o.k==='wagon')return NET.online?cvyRef.talk():msg('The convoy only sets out when you are playing online.');msg(o.k==='gibbet'?'An iron cage on a black post. Whoever was in it paid no toll.':'A lantern left burning to show the night road.')},
bones(){stop();if(NET.online)bones.tap();else msg("The dice table only fills when you are playing online.")},
cru(o,a){stop();if(NET.online)cru.tap(o,id(a.x,a.y));else msg("The Ferryman only rows when you are playing online.")},
vigil(){stop()},
gal(o,a){stop();msg('The Steward\'s gibbet. A lamp burns where a rope once hung.')},
fw(o){stop();msg(o.k==='engine'?'A siege engine, built by the muster to show what yours must become.':'The colours of one of the two yards.')},
npc(o,a){stop();if(o.k==='brannoc')return NET.online?bstRef.talk():msg('The Castellan only opens the Bastion when you are playing online.');if(o.k==='sexton')return NET.online?vig.talk():msg("The Sexton only keeps his vigil when you are playing online.");if(o.k==='vey')return NET.online?vault.talk():msg("The Reeve only opens the door when you are playing online.");if(o.k==='crane')return NET.online?gal.talk():msg('The Steward only takes riders when you are playing online.');if(o.k==='hesk')return NET.online?cvyRef.talk():msg('The convoy only sets out when you are playing online.');if(o.k==='ulla')return NET.online?forge.talk():msg("The muster only gathers when you are playing online.");if(o.k==='cael')return NET.online?cru.talk():msg("The Ferryman only rows when you are playing online.");if(o.k==='warden')return NET.online?wardenUI.open(o):msg('The Warden Masters give out contracts when you are playing online.');if(o.k==='barnaby'||o.k==='bard')return NET.online?revel.talk(o):msg('The Revel Hall only comes alive when you are playing online.');if(NET.online&&srvTalk(o))return;if(storyTalk(o))return;/* a banker, trader or broker with quest business is spoken to here; their counter is the server's to open */const usual=()=>NET.online&&ON_SRV(o)?NET.interact(id(a.x,a.y)):everyday(o);if(!deedsUI.talk(o,usual))usual()},
hearth(o){stop();msg(o.lit?'The village hearth burns warm and bright. Hollowmere is safe again.':`The village hearth is cold. The Stone Warden took its ember.`)},
stall(o){stop();msg('The stall is piled high with goods from nearby farms and workshops. The trader in the shop handles the coin.')},
bench(o){stop();msg('You rest a moment on the bench and watch the square go by.')},
crates(o){stop();msg('Crates of goods, waiting for a cart.')},
barrels(o){stop();msg('Barrels of ale, salt fish and pickles, by the smell of them.')},
signpost(o){stop();if(NET.online)return NET.living('board');msg('The signpost points along the roads out of '+(o.home||'the settlement')+'.')},
pavilion(o){stop();openBank()},
brazier(o){stop();msg('A brazier keeps the Exchange square warm.')},
board(o){stop();msg('The Exchange price board. Prices from across the realm are pinned here.')},
elderspire(){stop();renownUI.shrine()},
gate(o){stop();msg('A heavy ironbound gate. It opens only for those who have just arrived.')},
fence(o){stop();msg('A rough pen of split timber, built to keep the rats in.')},
dummy(o){stop();msg('A straw man on a post, hacked at by every new arrival before you.')},
works(o){stop();const u=unlockMap.get(o.k);if(!u)return;if(!NET.online)return msg('That is available when playing online.','bad');
  if(!deedsUI.done(u.deed))return msg(`${u.label} is not yours to use. Finish ${GD.deedMap.get(u.deed).name} first.`,'bad');openStation(u.as||u.key)},
logpile(o){stop();msg('Split logs, stacked to season.')},
lamp(o){stop();msg('A lamppost. Its lantern is lit at dusk.')},
booth(o){stop();msg('A broker booth of the Exchange. The brokers trade here when you play online.')},
patch(o){stop();msg('Farming patches are tended in the online world.')},
arch(o){stop();msg('A stone archway into the Exchange.')},
archpost(o){stop();msg('A stone archway into the Exchange.')},
well(){stop();msg('Cool, clear water. You feel refreshed.');if(S.hp<maxHp()){S.hp=Math.min(maxHp(),S.hp+2);dirty=true}},fountain(){stop();msg('Coins glint at the bottom of the fountain. Someone made a wish here.')},
stump(){stop();msg('Only a stump is left. It will grow back soon.')},
ruin(){stop();msg('A broken wall, cold to the touch. Whoever built here is long gone.')},deadtree(){stop();msg('The wood is grey and hollow. Nothing worth the axe.')},
wildsign(){stop();msg(`DANGER: THE DEEPWILD. North of this line other players may attack you, more of them the further you go. Fall to one and you keep only your three most valuable things, worn or carried. Deep in, teleports take a moment and a blow breaks them.`,'bad')},
standingstone(){stop();msg('An old standing stone, its marks worn almost smooth.')},campfire(){stop();msg('Someone keeps this fire going. There is nobody to be seen.')},cairn(){stop();msg('A cairn of stacked stones, left to mark the way.')},rockx(){stop();msg('This rock is empty for now.')}
};
function cook(a,fire){const k=Object.keys(COOK).find(k=>count(k));if(!k)return msg('You have nothing to cook.','bad'),stop();const d=COOK[k];
  if(L('cooking')<d.req)return msg(`You need Cooking ${d.req} to cook that.`,'bad'),stop();
  if(a.t%4===0){remove(k);paidOff();const burn=Math.max(0,(fire?.55:.45)-(L('cooking')-d.req)*.04);if(Math.random()<burn){add('burnt');msg('You burn the fish.','bad')}else{add(d.to);xp('cooking',d.xp);E('cook_'+d.to);msg(`You cook the ${I[d.to].n.toLowerCase()}.`)}}}
function lightFire(slot){const s=S.inv[slot];const d=FIRE[s.id];if(!hasTool('tinderbox'))return msg('You need a tinderbox to light a fire. Traders sell them.','bad');if(L('firemaking')<d.req)return msg(`You need Firemaking ${d.req} to light these.`,'bad');
  if(obj[id(P.x,P.y)]||[4,7].includes(tl(P.x,P.y)))return msg("You can't light a fire here.",'bad');
  P.path=[];P.act={type:'light',k:s.id,t:0};msg('You try to light the logs.')}

function act(){const a=P.act;a.t=(a.t||0)+1;
  if(a.type==='obj'){const o=obj[id(a.x,a.y)];if(!o){stop();return}if(o!==a.o){if(o.t==='stump'||o.t==='rockx'){H_[o.t]();return}stop();return}
    if(cheb(P.x,P.y,a.x,a.y)>1){stop();return}face(a.x,a.y);if(o.t==='spot')SFX.splash();const h=H_[o.t];if(h)h(o,a);else stop()}
  else if(a.type==='light'){if(!count(a.k)){stop();return}const d=FIRE[a.k];
    if(a.t%3===0&&Math.random()<Math.min(.95,.45+(L('firemaking')-d.req)*.04)){remove(a.k);put(P.x,P.y,{t:'fire'});E('fire');fires.push({i:id(P.x,P.y),r:tickN+60+L('firemaking')*2+(a.k==='ash'?40:0)});xp('firemaking',d.xp);msg('The fire catches and the logs begin to burn.');
      stop();for(const[dx,dy]of[[-1,0],[1,0],[0,1],[0,-1]])if(passable(P.x+dx,P.y+dy)){P.path=[id(P.x+dx,P.y+dy)];break}}}
}
function face(x,y){if(x!==P.x||y!==P.y)P.dir=Math.atan2(x-P.x,y-P.y)}

/* ---------- combat ---------- */
function hitChance(acc,def){return (acc+10)/(acc+def+20)}
function playerAttack(m){const d=MD[m.k],w=wb();
  if(Math.random()<hitChance(L('attack')+w.acc,d.def*(1-w.pierce))){const max=Math.round((1+Math.floor((L('strength')+w.str)/4))*(w.scale||1));let dmg=1+Math.floor(Math.random()*max);if(w.crit&&Math.random()<w.crit){dmg*=2;msg('Critical hit!','good')}dmg=Math.min(m.hp,dmg);m.hp-=dmg;splat(m.x,m.y,dmg);xp(S.style,dmg*4);xp('hitpoints',dmg*1.4)}else splat(m.x,m.y,0);
  m.ag=1;m.hitT=performance.now();
  if(m.hp<=0){m.dead=1;m.deadAt=performance.now();m.resp=tickN+d.resp;P.act=null;msg(`You defeat the ${d.n}.`,'good');E('kill');E('kill_'+m.k);rollRare(m.k);
    for(const[p,k,a,b]of d.drop)if(Math.random()<p){const n=R(a,b);if(add(k,n))msg(`Loot: ${n>1?n+' ':''}${I[k].n}.`,'good');else msg(`Your pack is full; the ${I[k].n.toLowerCase()} is lost.`,'bad')}
    if(m.k==='warden'&&S.q.ember===1&&!count('ember')&&!S.bank.some(b=>b.id==='ember')){add('ember');msg("The Warden crumbles and leaves a glowing ember.",'lv')}}}
function monAttack(m){const d=MD[m.k];m.hitAt=performance.now();
  if(Math.random()<hitChance(d.atk,L('defence')+ab())){const dmg=Math.min(S.hp,R(1,d.max));S.hp-=dmg;splat(P.x,P.y,dmg,1)}else splat(P.x,P.y,0,1);
  P.hitT=performance.now();dirty=true;
  if(S.hp<=0)die()}
function die(){const c=count('coins');const lost=Math.floor(c/2);if(lost)remove('coins',lost);msg(`You have fallen. You wake in Hollowmere${lost?` and ${lost} coins are gone`:''}.`,'bad');
  S.hp=maxHp();P.x=P.px=SPAWN[0];P.y=P.py=SPAWN[1];P.path=[];P.act=null;mons.forEach(m=>m.ag=0)}
function splat(x,y,d,me,at){splats.push({x,y,d,t:at||performance.now(),me});const s=()=>{if(typeof SFX!=='undefined'){if(me)SFX.hurt();else if(d>0)SFX.hit();else SFX.miss()}};if(at)setTimeout(s,Math.max(0,at-performance.now()));else s()}

function stepToward(m,tx,ty){const p=bfs(m.x,m.y,(a,b)=>cheb(a,b,tx,ty)===1&&!(a===tx&&b===ty),900);if(p&&p.length){const n=p[0],nx=n%W,ny=(n/W)|0;if(!(nx===P.x&&ny===P.y)&&!mons.some(o=>o!==m&&!o.dead&&o.x===nx&&o.y===ny)){m.x=nx;m.y=ny}}}
function monTick(m){m.px=m.x;m.py=m.y;const d=MD[m.k];
  if(m.dead){if(tickN>=m.resp){m.dead=0;m.hp=d.hp;m.x=m.px=m.sx;m.y=m.py=m.sy;m.ag=0}return}
  const dist=cheb(m.x,m.y,P.x,P.y);
  if(!m.ag&&d.ag&&dist<=3&&cmb()<d.lvl*2)m.ag=1;
  if(m.ag){if(cheb(m.x,m.y,m.sx,m.sy)>9||dist>12){m.ag=0;if(P.act&&P.act.m===m)P.act=null;return}
    if(dist===1&&!(m.x===P.x&&m.y===P.y)){if(++m.t>=d.spd){m.t=0;monAttack(m)}}else stepToward(m,P.x,P.y);return}
  if(Math.random()<.12){const[dx,dy]=DIRS[R(0,7)],nx=m.x+dx,ny=m.y+dy;if(passable(nx,ny)&&cheb(nx,ny,m.sx,m.sy)<=4&&!(nx===P.x&&ny===P.y))(m.x=nx,m.y=ny)}}

/* ---------- tick ---------- */
/* online the server says when you cross into the Deepwild; on your own, the line does */
function offlineZone(){const lv=deepwildLevel(world,P.x,P.y);if(lv===(S.deepLevel||0))return;const was=S.danger;setZone(!!lv,lv);if(was&&!lv)msg('You leave the Deepwild.')}
function tick(){tickN++;P.px=P.x;P.py=P.y;
  const a=P.act;
  if(a&&a.type==='fight'){const m=a.m;if(m.dead)P.act=null;else if(cheb(P.x,P.y,m.x,m.y)!==1||(P.x===m.x&&P.y===m.y)){if(!P.path.length||tickN%2===0)P.path=netFollow(bfs(P.x,P.y,(x,y)=>cheb(x,y,m.x,m.y)===1,3000)||[])}else P.path=[]}
  const running=!NET.online&&S.run&&S.energy>.25&&P.path.length>1;
  if(!NET.online)for(let i=0;i<(running?2:1)&&P.path.length;i++){const n=P.path.shift(),nx=n%W,ny=(n/W)|0;if(!passable(nx,ny)){P.path=[];break}face(nx,ny);P.x=nx;P.y=ny}
  if(!NET.online){if(running){S.energy=Math.max(0,S.energy-.25);if(S.energy<=.25)S.run=false}else S.energy=Math.min(100,S.energy+1.2)}
  if(pendingPick&&cheb(P.x,P.y,pendingPick.x,pendingPick.y)<=1){const g=grounds.has(pendingPick.gid)?pendingPick.gid:groundAt(pendingPick.x,pendingPick.y);pendingPick=null;if(g!==null)takeGround(g)}
  for(const[gid,g]of[...grounds])if(g.goneAt&&performance.now()>g.goneAt)groundGone(gid);
  if(P.atk>0)P.atk--;
  if(P.act&&!P.path.length){if(P.act.type==='fight'){const m=P.act.m;if(!m.dead&&cheb(P.x,P.y,m.x,m.y)===1){face(m.x,m.y);if(P.atk<=0){const sp=wb().spd;playerAttack(m);P.atk=sp;P.swing=performance.now();P.swDur=Math.min(sp*TICK*.8,1500)}}}else act()}
  if(!offlineMons)for(const m of mons)if(m.dead||Math.abs(m.x-P.x)+Math.abs(m.y-P.y)<60)monTick(m);
  if(!offlineMons&&tickN%2===0)offlineZone();
  if(tickN%2===0){const z=SETT.find(s=>Math.hypot(s.x-P.x,s.y-P.y)<s.r+3)||null;if(z!==zone){zone=z;if(z){banner(z.name,KINDN[z.type]);discover(z)}}}
  storyTick();if(tickN%2===0)track();
  for(let i=res.length-1;i>=0;i--)if(tickN>=res[i].r){if(!(P.x===res[i].i%W&&P.y===((res[i].i/W)|0)))workScene.grown(res[i].i,()=>setObj(res[i].i,res[i].o));res.splice(i,1)}
  for(let i=fires.length-1;i>=0;i--)if(tickN>=fires[i].r){if(obj[fires[i].i]&&obj[fires[i].i].t==='fire')setObj(fires[i].i,null);fires.splice(i,1)}
  if(tickN%Math.max(4,12-Math.floor(L('hitpoints')/7))===0&&S.hp<maxHp()){S.hp++;dirty=true}
  if(tab==='map'&&tickN%4===0)worldMap.draw();
  S.x=P.x;S.y=P.y;
  if(tickN%2===0)hud();
  if(dirty){dirty=false;render()}
  if(tickN%25===0)save();
}

/* ---------- icons ---------- */
/* the pictures are icons.js's; the flat drawing below stands in until one is ready, or if it cannot be made */
let iconArt=null;
function icon(k){k=unworn(k);const flat=flatIcon(k);return iconArt?iconArt.url(k,ensureItem(k),flat):flat}
const icc={};
function flatIcon(k){if(icc[k])return icc[k];const d=ensureItem(k),c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');g.lineJoin='round';
  if(d.look){drawGearIcon(g,d);return icc[k]=c.toDataURL()}
  const C=d.c,ol='#1a1218';g.strokeStyle=ol;g.lineWidth=2;
  if(d.ic==='log'){g.save();g.translate(16,16);g.rotate(-.5);for(const o of[-5,5]){g.fillStyle=C;g.beginPath();g.roundRect(-12,o-4,24,8,4);g.fill();g.stroke();g.fillStyle='#e9d3a6';g.beginPath();g.ellipse(11,o,2.5,3.6,0,0,7);g.fill();g.stroke()}g.restore()}
  else if(d.ic==='ore'){g.fillStyle='#55505a';g.beginPath();g.moveTo(6,20);g.lineTo(10,9);g.lineTo(20,6);g.lineTo(27,13);g.lineTo(26,24);g.lineTo(14,27);g.closePath();g.fill();g.stroke();g.fillStyle=C;for(const[x,y]of[[12,13],[19,11],[16,20],[22,18],[10,21]]){g.fillRect(x,y,3,3)}}
  else if(d.ic==='bar'){g.fillStyle=C;g.beginPath();g.moveTo(4,22);g.lineTo(9,11);g.lineTo(28,11);g.lineTo(26,22);g.closePath();g.fill();g.stroke();g.fillStyle='#fff6';g.fillRect(10,13,15,2)}
  else if(d.ic==='fish'){const s=d.big?1.15:.9;g.save();g.translate(15,16);g.scale(s,s);g.fillStyle=C;g.beginPath();g.ellipse(0,0,10,5.5,0,0,7);g.fill();g.stroke();g.beginPath();g.moveTo(9,0);g.lineTo(15,-5);g.lineTo(15,5);g.closePath();g.fill();g.stroke();g.fillStyle='#111';g.fillRect(-6,-2,2,2);g.restore()}
  else if(d.ic==='blade'){g.save();g.translate(16,16);g.rotate(-Math.PI/4);g.fillStyle=C;g.beginPath();g.moveTo(-3,-13);g.lineTo(0,-16);g.lineTo(3,-13);g.lineTo(3,5);g.lineTo(-3,5);g.closePath();g.fill();g.stroke();g.fillStyle='#6a4a2a';g.fillRect(-7,5,14,3);g.strokeRect(-7,5,14,3);g.fillRect(-2,8,4,7);g.strokeRect(-2,8,4,7);g.restore()}
  else if(d.ic==='plate'){g.fillStyle=C;g.beginPath();g.moveTo(8,7);g.lineTo(13,5);g.lineTo(16,8);g.lineTo(19,5);g.lineTo(24,7);g.lineTo(28,13);g.lineTo(24,15);g.lineTo(23,27);g.lineTo(9,27);g.lineTo(8,15);g.lineTo(4,13);g.closePath();g.fill();g.stroke();g.strokeStyle='#0004';g.beginPath();g.moveTo(16,10);g.lineTo(16,26);g.stroke()}
  else if(d.ic==='coin'){for(const[x,y]of[[10,20],[20,21],[15,13]]){g.fillStyle=C;g.beginPath();g.ellipse(x,y,7,5,0,0,7);g.fill();g.stroke();g.fillStyle='#fff8';g.fillRect(x-2,y-2,3,2)}}
  else if(d.ic==='dagger'){g.save();g.translate(16,16);g.rotate(-Math.PI/4);g.fillStyle=C;g.beginPath();g.moveTo(-2.5,-8);g.lineTo(0,-13);g.lineTo(2.5,-8);g.lineTo(2.5,3);g.lineTo(-2.5,3);g.closePath();g.fill();g.stroke();g.fillStyle='#5a3a22';g.fillRect(-6,3,12,3);g.fillRect(-1.8,6,3.6,7);g.restore()}
  else if(d.ic==='axe'){g.save();g.translate(16,16);g.rotate(-.6);g.fillStyle='#6a4a2a';g.fillRect(-1.8,-13,3.6,27);g.strokeRect(-1.8,-13,3.6,27);g.fillStyle=C;g.beginPath();g.moveTo(1,-12);g.quadraticCurveTo(14,-14,13,-2);g.quadraticCurveTo(8,-6,1,-5);g.closePath();g.fill();g.stroke();g.beginPath();g.moveTo(-1,-12);g.quadraticCurveTo(-14,-14,-13,-2);g.quadraticCurveTo(-8,-6,-1,-5);g.closePath();g.fill();g.stroke();g.restore()}
  else if(d.ic==='mace'){g.save();g.translate(16,16);g.rotate(-.7);g.fillStyle='#6a4a2a';g.fillRect(-1.8,-6,3.6,20);g.strokeRect(-1.8,-6,3.6,20);g.fillStyle=C;for(let k=0;k<8;k++){g.save();g.translate(0,-10);g.rotate(k*Math.PI/4);g.beginPath();g.moveTo(-2,-5);g.lineTo(0,-10);g.lineTo(2,-5);g.fill();g.restore()}g.beginPath();g.arc(0,-10,6,0,7);g.fill();g.stroke();g.restore()}
  else if(d.ic==='spear'){g.save();g.translate(16,16);g.rotate(-Math.PI/4);g.fillStyle='#7a5a32';g.fillRect(-1.3,-8,2.6,24);g.fillStyle=C;g.beginPath();g.moveTo(-4,-8);g.lineTo(0,-16);g.lineTo(4,-8);g.closePath();g.fill();g.stroke();g.restore()}
  else if(d.ic==='helm'){g.fillStyle=C;g.beginPath();g.moveTo(5,22);g.quadraticCurveTo(5,5,16,5);g.quadraticCurveTo(27,5,27,22);g.lineTo(20,22);g.lineTo(20,15);g.lineTo(12,15);g.lineTo(12,22);g.closePath();g.fill();g.stroke();g.fillStyle='#0003';g.fillRect(15,8,2,16)}
  else if(d.ic==='shield'){g.fillStyle=C;g.beginPath();g.moveTo(16,4);g.lineTo(27,8);g.quadraticCurveTo(27,22,16,28);g.quadraticCurveTo(5,22,5,8);g.closePath();g.fill();g.stroke();g.fillStyle='#fff5';g.beginPath();g.arc(16,15,3,0,7);g.fill()}
  else if(d.ic==='pelt'){g.fillStyle=C;g.beginPath();g.moveTo(8,6);g.quadraticCurveTo(16,2,24,6);g.lineTo(27,14);g.lineTo(24,26);g.quadraticCurveTo(16,30,8,26);g.lineTo(5,14);g.closePath();g.fill();g.stroke();g.strokeStyle='#0003';for(let k=0;k<4;k++){g.beginPath();g.moveTo(10+k*4,9);g.lineTo(9+k*4,23);g.stroke()}}
  else if(d.ic==='letter'){g.fillStyle=C;g.fillRect(5,8,22,16);g.strokeRect(5,8,22,16);g.beginPath();g.moveTo(5,8);g.lineTo(16,17);g.lineTo(27,8);g.stroke();g.fillStyle='#b03020';g.beginPath();g.arc(16,17,3,0,7);g.fill()}
  else if(d.ic==='box'){g.fillStyle=C;g.fillRect(6,10,20,13);g.strokeRect(6,10,20,13);g.fillStyle='#c8a060';g.fillRect(6,10,20,4);g.fillStyle='#ff9a3a';g.beginPath();g.arc(21,7,3,0,7);g.fill()}
  else if(d.ic==='net'){g.strokeStyle=C;g.lineWidth=1.5;g.beginPath();g.arc(16,15,10,0,7);g.stroke();for(let k=-2;k<=2;k++){g.beginPath();g.moveTo(16+k*4,6);g.lineTo(16+k*4,24);g.moveTo(6,15+k*4);g.lineTo(26,15+k*4);g.stroke()}g.strokeStyle='#6a4a2a';g.lineWidth=3;g.beginPath();g.moveTo(23,22);g.lineTo(29,29);g.stroke()}
  else if(d.ic==='rod'){g.strokeStyle=C;g.lineWidth=2.5;g.beginPath();g.moveTo(5,28);g.lineTo(27,4);g.stroke();g.strokeStyle='#ddd';g.lineWidth=1;g.beginPath();g.moveTo(27,4);g.lineTo(27,20);g.stroke();g.fillStyle='#c33';g.beginPath();g.arc(27,21,2,0,7);g.fill()}
  else if(d.ic==='hammer'){g.save();g.translate(16,16);g.rotate(-.7);g.fillStyle='#6a4a2a';g.fillRect(-2,-6,4,20);g.strokeRect(-2,-6,4,20);g.fillStyle=C;g.fillRect(-9,-12,18,8);g.strokeRect(-9,-12,18,8);g.restore()}
  else if(d.ic==='tool'){g.save();g.translate(16,16);g.rotate(-.7);g.fillStyle='#7a5230';g.fillRect(-2,-12,4,26);g.strokeRect(-2,-12,4,26);g.fillStyle=C;if(d.pk){g.beginPath();g.moveTo(-13,-10);g.quadraticCurveTo(0,-17,13,-10);g.lineTo(0,-12);g.closePath();g.fill();g.stroke()}else{g.beginPath();g.moveTo(2,-13);g.lineTo(11,-15);g.lineTo(11,-3);g.lineTo(2,-6);g.closePath();g.fill();g.stroke()}g.restore()}
  else if(d.toolKind==='knife'){g.save();g.translate(16,16);g.rotate(-Math.PI/4);g.fillStyle=C;g.beginPath();g.moveTo(-2.5,-7);g.lineTo(0,-14);g.lineTo(2.5,-7);g.lineTo(2.5,3);g.lineTo(-2.5,3);g.closePath();g.fill();g.stroke();g.fillStyle='#5a3a22';g.fillRect(-2,3,4,10);g.strokeRect(-2,3,4,10);g.restore()}
  else if(d.toolKind==='needle'){g.strokeStyle=C;g.lineWidth=2.5;g.beginPath();g.moveTo(7,25);g.lineTo(24,8);g.stroke();g.strokeStyle='#b03050';g.lineWidth=1.6;g.beginPath();g.moveTo(22,10);g.quadraticCurveTo(28,16,20,20);g.quadraticCurveTo(13,23,15,16);g.stroke();g.fillStyle=ol;g.beginPath();g.ellipse(23,9,2.4,1.3,-.7,0,7);g.fill()}
  else if(d.toolKind==='chisel'){g.save();g.translate(16,16);g.rotate(-.7);g.fillStyle='#6a4a2a';g.fillRect(-3,2,6,12);g.strokeRect(-3,2,6,12);g.fillStyle=C;g.beginPath();g.moveTo(-2,2);g.lineTo(-1,-13);g.lineTo(2,-13);g.lineTo(2,2);g.closePath();g.fill();g.stroke();g.restore()}
  else if(d.ic==='gem'){const r=g.createLinearGradient(8,6,24,26);r.addColorStop(0,'#c8fff4');r.addColorStop(1,C);g.fillStyle=r;g.beginPath();g.moveTo(16,5);g.lineTo(26,13);g.lineTo(16,27);g.lineTo(6,13);g.closePath();g.fill();g.stroke();g.strokeStyle='#fff8';g.beginPath();g.moveTo(6,13);g.lineTo(26,13);g.stroke()}
  else if(d.ic==='ember'){const r=g.createRadialGradient(16,16,2,16,16,13);r.addColorStop(0,'#fff3b0');r.addColorStop(.5,'#ff8a3a');r.addColorStop(1,'#ff3a1a00');g.fillStyle=r;g.fillRect(0,0,32,32);g.fillStyle='#ffd27a';g.beginPath();g.arc(16,16,5,0,7);g.fill()}
  return icc[k]=c.toDataURL()}

/* ---------- UI ---------- */
/* set from the first welcome until logout: the server owns the world, reconnecting included */
let offlineMons=false;
let tab='pack',ctx=null,bankTab='all',bankQ=1,bankFind='';
const panel=$('panel'),TABN={combat:'Combat',spells:'Spells',skills:'Skills',quests:'Journal',pack:'Pack',gear:'Equipment',map:'World map',menu:'Settings',emotes:'Emotes'};
let emotes=null; /* made once the scene is */
function showTab(t){tab=t;$('app').classList.toggle('gearopen',t==='gear');document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t===t));$('emotebtn')?.classList.toggle('on',t==='emotes');render();panel.scrollTop=0}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>showTab(b.dataset.t));
function hud(){const m=maxHp();if(S.hp>m)S.hp=m;const h=$('hpo');h.textContent=S.hp;h.style.setProperty('--p',S.hp/m*100);const r=$('runb');r.textContent=Math.floor(S.energy);r.style.setProperty('--p',S.energy);r.style.setProperty('--c',S.run?'#e8c03a':'#6a5a2a');
  const c=$('cbo');c.textContent=cmb();if(tab!=='emotes')$('pts').textContent=tab==='pack'?`${myCoins()} coins · ${free()} free`:tab==='skills'?`Total ${SK.reduce((a,s)=>a+L(s[0]),0)}`:tab==='combat'?`Level ${cmb()}`:tab==='spells'?`Magic ${L('magic')}`:''}
$('runb').onclick=()=>{S.run=!S.run&&S.energy>5;try{localStorage.setItem(RUNKEY,S.run?'1':'0')}catch(e){}hud()};
$('hpo').onclick=()=>msg(`Hitpoints ${S.hp}/${maxHp()}. Eat food from your pack to heal.`);
$('cbo').onclick=()=>{tab='combat';document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t==='combat'));render()};
/* cut off, never rounded up: 1,029,000 coins reads 1.02M */
const qty=n=>n>=1e7?Math.floor(n/1e5)/10+'M':n>=1e6?Math.floor(n/1e4)/100+'M':n>=1e5?Math.floor(n/1e3)+'K':n;
/* how many uses a limited piece of jewellery has left (game-data/uses.ts) */
/* a badly worn piece carries a mark in its corner: amber from 80%, red once worn out */
const usesTag=k=>{const w=k?wornPct(k):0;if(w>=80)return`<em class="worn${w>=100?' out':''}" role="img" aria-label="${w>=100?'Worn out':'Badly worn'}">!</em>`;const n=usesLeft(k);return n===null?'':`<b>${n}</b>`};
/* streamer mode keeps what you own off the screen */
const myCoins=()=>streamer?'•••':count('coins').toLocaleString('en-GB'),stackText=(k,n)=>streamer&&k==='coins'?'•••':qty(n);
const slotHtml=(s,i,pre='p')=>s?`<button class="slot" data-${pre}="${i}" aria-label="${esc(I[s.id].n)}"><img src="${icon(s.id)}" alt="">${s.n>1||I[s.id].st?`<b>${stackText(s.id,s.n)}</b>`:usesTag(s.id)}</button>`:`<div class="slot"></div>`;
/* Every settlement has its own sigil: a glyph and two heraldic colours. The same sigil shows
   on its teleport in the Spells tab, on the world map, and on a real flag flying in the place. */
const GLYPHS={
  pine:{p:'M12 2.5 17.5 10 14.8 10 19.5 16.5 4.5 16.5 9.2 10 6.5 10Z M11 16.5h2V21h-2Z'},
  roundtree:{p:'M11 12.5h2V21h-2Z M12 2.8a4.8 4.8 0 1 1-.01 0Z M6.6 8a3.7 3.7 0 1 1-.01 0Z M17.4 8a3.7 3.7 0 1 1-.01 0Z'},
  leaf:{p:'M12 2.5c4.8 3.6 5.6 9.3 0 13.8C6.4 11.8 7.2 6.1 12 2.5Z M11 15.6h2l-.5 5.9h-1Z'},
  soar:{p:'M12 6.5 13.2 10 15.5 7.5 22 11.5 15 11.8 13.8 15.5 14.8 20.5 12 16.8 9.2 20.5 9.2 15.5 9 11.8 2 11.5 8.5 7.5 10.8 10Z'},
  waves:{p:'M3 9c3-2.6 6-2.6 9 0s6 2.6 9 0v2.6c-3 2.6-6 2.6-9 0s-6-2.6-9 0Z M3 15.5c3-2.6 6-2.6 9 0s6 2.6 9 0V18c-3 2.6-6 2.6-9 0s-6-2.6-9 0Z'},
  moon:{p:'M21 12.8A9 9 0 1 1 11.2 3 7.2 7.2 0 0 0 21 12.8Z'},
  sun:{p:'M12 8a4 4 0 1 1-.01 0Z M12 2l1.2 3h-2.4Z M12 22l-1.2-3h2.4Z M2 12l3-1.2v2.4Z M22 12l-3 1.2v-2.4Z M4.9 4.9l2.9.6-1.7 1.7Z M19.1 19.1l-2.9-.6 1.7-1.7Z M19.1 4.9l-.6 2.9-1.7-1.7Z M4.9 19.1l.6-2.9 1.7 1.7Z'},
  tower:{p:'M6 21V6h3v3h1.5V6h3v3H15V6h3v15Z',c:'M10.4 21v-4.6a1.6 1.6 0 0 1 3.2 0V21Z M11.2 11h1.6v2.4h-1.6Z'},
  thistle:{p:'M12 6c2.8 1.6 4 3.6 4 5.8a4 4.2 0 0 1-8 0C8 9.6 9.2 7.6 12 6Z M8.5 7 7 3.5 10 5.4 10.8 2.5 12 5.6 13.2 2.5 14 5.4 15.5 3.5 15.5 7Z M11.2 15.5h1.6V21h-1.6Z M11.2 17.5C9 17 7.4 15.8 6.8 13.8c2 .2 3.6 1.4 4.4 3.2Z M12.8 17.5c2.2-.5 3.8-1.7 4.4-3.7-2 .2-3.6 1.4-4.4 3.2Z'},
  house:{p:'M12 3 21 11h-2.6v9h-4.4v-5.5H10V20H5.6v-9H3Z',c:'M10.2 20v-5.2a1.8 1.8 0 0 1 3.6 0V20Z'},
  mushroom:{p:'M3.5 12.5C3.5 7.5 7.2 4 12 4s8.5 3.5 8.5 8.5Z M9.6 12.5h4.8l.7 6.2a3.4 3.4 0 0 1-6.2 0Z',c:'M8.6 7.6a1.3 1.3 0 1 1-.01 0Z M14.8 6.4a1 1 0 1 1-.01 0Z M12.4 9.8a.9.9 0 1 1-.01 0Z'},
  reeds:{p:'M6 21V9.5L7.2 6v15Z M11.4 21V5.8L12.6 2.5V21Z M16.8 21V9.5L18 6v15Z M4 21.8h16v1.4H4Z'},
  flame:{p:'M12 2.5c.8 3.2 1.2 4.4 2.3 6.2C15.9 11 17 12.7 17 15a5 5.5 0 0 1-10 0c0-1.7.6-3 1.4-4.4.4 1 1 1.8 1.9 2.3C10 10.6 10.6 6 12 2.5Z',c:'M12 12.2c.9 1.1 1.6 2 1.6 3.1a1.6 1.8 0 0 1-3.2 0c0-1.1.7-2 1.6-3.1Z'},
  owl:{p:'M5.5 6.5 8 4.8a8 8.4 0 0 1 8 0l2.5 1.7c.3 1 .5 2.1.5 3.3 0 6.6-3.1 10.2-7 10.2S5 16.4 5 9.8c0-1.2.2-2.3.5-3.3Z',c:'M9.2 10.2a1.7 1.7 0 1 1-.01 0Z M14.8 10.2a1.7 1.7 0 1 1-.01 0Z M12 13l1.1 1.8h-2.2Z'},
  lark:{p:'M6.5 14C6.5 10.5 9 8.5 12 8.5l4.5-3L15 8.2c1.8.8 3 2.6 3 4.8l4.5 5-3 .4L15.8 15c-1 .9-2.4 1.4-3.8 1.4A5.5 5.5 0 0 1 6.5 14Z',c:'M15.6 9.4a.8.8 0 1 1-.01 0Z'},
  sparkle:{p:'M12 3c.6 4.8 1.6 6.4 6.5 8-4.9 1.6-5.9 3.2-6.5 8-.6-4.8-1.6-6.4-6.5-8C10.4 9.4 11.4 7.8 12 3Z'},
  cross:{p:'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6Z M6.2 6.2a1.2 1.2 0 1 1-.01 0Z M17.8 6.2a1.2 1.2 0 1 1-.01 0Z M6.2 17.8a1.2 1.2 0 1 1-.01 0Z M17.8 17.8a1.2 1.2 0 1 1-.01 0Z'},
  gusts:{p:'M3 7.5h11.8a2.9 2.9 0 1 0-2.9-2.9c-.9 0-1.6.7-1.6 1.5s.7 1.4 1.5 1.3a1.2 1.2 0 0 1 .5 2.2C11 10.3 6 10 3 9.8Z M3 13h9.8a2.6 2.6 0 1 0-2.6-2.6c-.8 0-1.5.6-1.5 1.4s.6 1.3 1.4 1.2a1.1 1.1 0 0 1 .4 2.1C9.6 15.6 5.6 15.3 3 15.1Z M3 18.2h6.4a2.2 2.2 0 1 0-2.2-2.2c-.7 0-1.3.5-1.3 1.2s.5 1.1 1.2 1a1 1 0 0 1 .3 1.9C6.8 20 4.8 19.8 3 19.7Z'}
};
const SIGILS={
  'Aldermere':{g:'roundtree',bg:'#2e6b34',fg:'#e8b04a'},'Kestrelgate':{g:'soar',bg:'#2456a0',fg:'#e8e8e8'},'Varnholt':{g:'leaf',bg:'#a02c22',fg:'#e8b04a'},
  'Brackenford':{g:'waves',bg:'#1f6f6b',fg:'#e8e8e8'},'Duskwater':{g:'moon',bg:'#1d2f52',fg:'#cfd8e8'},'Embervale':{g:'sun',bg:'#7a1f16',fg:'#e8b04a'},
  'Stonereach':{g:'tower',bg:'#4a4a52',fg:'#e8b04a'},'Thistlecombe':{g:'thistle',bg:'#5e2f7a',fg:'#e8e8e8'},
  'Hollowmere':{g:'pine',bg:'#2456a0',fg:'#e8b04a'},'Fernwick':{g:'house',bg:'#1f4d2a',fg:'#e8e8e8'},'Mossbank':{g:'mushroom',bg:'#7a4a22',fg:'#efe3c2'},
  'Reedholm':{g:'reeds',bg:'#17524e',fg:'#e8b04a'},'Cinderlea':{g:'flame',bg:'#26221e',fg:'#e07a2a'},'Owlbrook':{g:'owl',bg:'#33261a',fg:'#e8b04a'},
  'Larkhollow':{g:'lark',bg:'#2a7a8c',fg:'#e8e8e8'},'Gorsefield':{g:'sparkle',bg:'#386b2a',fg:'#ffd94a'},'Pebblecross':{g:'cross',bg:'#55504a',fg:'#e8e8e8'},
  'Wyndle':{g:'gusts',bg:'#3a5a7a',fg:'#e8e8e8'}
};
const SIGILKEYS=Object.keys(GLYPHS),SIGILCOLS=[['#a02c22','#e8b04a'],['#2456a0','#e8e8e8'],['#2e6b34','#ffd94a'],['#5e2f7a','#e8e8e8'],['#26221e','#e07a2a'],['#1f6f6b','#e8b04a']];
function sigilOf(name){if(SIGILS[name])return SIGILS[name];let h=0;for(let i=0;i<name.length;i++)h=(h*31+name.charCodeAt(i))|0;const c=SIGILCOLS[Math.abs(h)%SIGILCOLS.length];return{g:SIGILKEYS[Math.abs(h>>3)%SIGILKEYS.length],bg:c[0],fg:c[1]}}
function sigilSVG(name,size=22){const s=sigilOf(name),gl=GLYPHS[s.g];return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="vertical-align:-6px;margin-right:3px" aria-hidden="true"><path d="M12 1.8 20 4.3v6.9c0 5-3.3 8.4-8 10.8C7.3 19.6 4 16.2 4 11.2V4.3Z" fill="${s.bg}" stroke="${s.fg}" stroke-width="1.1"/><g transform="translate(12 12.3) scale(.56) translate(-12 -12)"><path d="${gl.p}" fill="${s.fg}"/>${gl.c?`<path d="${gl.c}" fill="${s.bg}"/>`:''}</g></svg>`}
const flags=[];
/* chunks are CH tiles to a side; things made at boot are filed under the chunk they stand in */
const CH=16,NCX=Math.ceil(W/CH),NCZ=Math.ceil(H/CH);
const chunkKey=(x,y)=>Math.floor(y/CH)*NCX+Math.floor(x/CH);
const fileIn=(map,k,v)=>{let l=map.get(k);if(!l)map.set(k,l=[]);l.push(v)};
let BUILD=null; /* the chunk being built, which owns whatever is made now */
/* Townsfolk of the capital drift around the Exchange court (a visual ambience — their
   true positions stay where the world put them, so other players see them at home). */
const millers=[];const flagTexCache={};function flagTexture(s){const key=s.g+'|'+s.bg+'|'+s.fg;if(flagTexCache[key])return flagTexCache[key];const cv=document.createElement('canvas');cv.width=160;cv.height=112;const x=cv.getContext('2d'),gl=GLYPHS[s.g];
  x.fillStyle=s.bg;x.fillRect(0,0,160,112);x.strokeStyle=s.fg;x.lineWidth=6;x.strokeRect(6,6,148,100);
  x.save();x.translate(80,56);x.scale(3.1,3.1);x.translate(-12,-12);x.fillStyle=s.fg;x.fill(new Path2D(gl.p));if(gl.c){x.fillStyle=s.bg;x.fill(new Path2D(gl.c))}x.restore();
  const t=new THREE.CanvasTexture(cv);t.anisotropy=4;return flagTexCache[key]=t}
const settFlags=new Map();
for(const st of SETT){let bx=st.x,by=st.y;
  outer:for(let r=1;r<7;r++)for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){if(passable(st.x+dx,st.y+dy)){bx=st.x+dx;by=st.y+dy;break outer}}
  fileIn(settFlags,chunkKey(bx,by),{st,bx,by})}
function poleFlag(sg,w,h,x,y){const fm=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:flagTexture(sg),side:THREE.DoubleSide,roughness:.85}));fm.geometry.translate(x,0,0);fm.position.set(.03,y,0);return fm}
function flagHolder(ch,g,fm){const h=new THREE.Group();h.position.copy(g.position);h.rotation.copy(g.rotation);h.add(fm);shade(h);ch.g.add(h)}
function settFlag(ch,{st,bx,by}){const s=sigilOf(st.name),g=new THREE.Group();g.position.set(bx+.5,gh(bx,by),by+.5);
  addM(g,Cy(.035,.05,3.6,8),std(0x5a4028,.8),0,1.8,0);addM(g,Sp(.07,10,8),metal(0xe8b04a),0,3.66,0);
  const fm=poleFlag(s,1.18,.8,.59,3.16);
  let h=0;for(let i=0;i<st.name.length;i++)h=(h*31+st.name.charCodeAt(i))|0;g.rotation.y=(Math.abs(h)%628)/100;
  ch.flags.push({m:fm,ph:(Math.abs(h)%60)/10});shade(g);ch.bake.push(g);flagHolder(ch,g,fm)}
/* City wall towers fly their city's sigil too. */
function towerFlag(ch,x,y){let best=null,bd=1e9;for(const s of SETT){const d=Math.hypot(s.x-x,s.y-y);if(d<bd){bd=d;best=s}}if(!best||bd>40)return;const s=sigilOf(best.name);
  const g=new THREE.Group();g.position.set(x+.5,hW(x+.5,y+.5),y+.5);addM(g,Cy(.03,.04,1.9,7),std(0x4a3424,.85),0,5.3,0);
  const fm=poleFlag(s,.85,.55,.43,5.95);
  g.rotation.y=((x*7+y*13)%628)/100;ch.flags.push({m:fm,ph:((x+y)%60)/10});shade(g);ch.bake.push(g);flagHolder(ch,g,fm)}
/* Working doors and city gates. The doorway tiles stay walkable — the leaf is a visual that
   swings open as anyone approaches and clicks shut behind them. Clicking a door (or the ground
   through it) walks you to the other side. */
const doors=[],doorAt=new Map();
function doorWalk(d){const side=(P.x-d.x)*d.nx+(P.y-d.y)*d.ny;setHint(d.gate?'Through the gate':'Through the door');walkTo(d.x+(side>0?-d.nx:d.nx),d.y+(side>0?-d.ny:d.ny))}
/* each house's doorway, and which way it faces */
const inHouse=(x,y)=>{const t=tl(x,y);return t===4||t===5};
const houseDoors=HOUSES.map(([x0,y0,x1,y1])=>{let door=null;
  for(let x=x0;x<=x1&&!door;x++)for(let y=y0;y<=y1;y++)if((x===x0||x===x1||y===y0||y===y1)&&tl(x,y)===4&&(tl(x-1,y)===5||tl(x+1,y)===5||tl(x,y-1)===5||tl(x,y+1)===5)){door=[x,y];break}
  if(!door)return null;const[dx,dy]=door;let nx=0,ny=0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(dx+a,dy+b)){nx=a;ny=b;break}
  return nx||ny?{x:dx,y:dy,nx,ny,gate:false}:null});
for(const d of houseDoors)if(d)doorAt.set(id(d.x,d.y),d);
const gateBins=new Map();
for(const s of SETT){if(s.type!=='city')continue;const R=s.r+2,cx=s.x,cy=s.y,runs=[];
  const scan=cells=>{let run=[];for(const c of cells){if(tl(c[0],c[1])!==12)run.push(c);else{if(run.length>=2)runs.push(run);run=[]}}if(run.length>=2)runs.push(run)};
  const top=[],bot=[],lft=[],rgt=[];
  for(let a=-R;a<=R+1;a++){top.push([cx+a,cy-R]);bot.push([cx+a,cy+R+1])}
  for(let b=-R;b<=R+1;b++){lft.push([cx-R,cy+b]);rgt.push([cx+R+1,cy+b])}
  scan(top);scan(bot);scan(lft);scan(rgt);
  for(const run of runs){const mx=run.reduce((a,c)=>a+c[0],0)/run.length,my=run.reduce((a,c)=>a+c[1],0)/run.length,gx=Math.round(mx),gy=Math.round(my);
    if(doorAt.has(id(gx,gy)))continue;
    let nx=mx-cx,ny=my-cy;const al=Math.abs(nx)>Math.abs(ny);nx=al?Math.sign(nx):0;ny=al?0:Math.sign(ny);
    const rec={x:gx,y:gy,nx,ny,gate:true,mx,my,wdt:run.length};fileIn(gateBins,chunkKey(gx,gy),rec);
    for(const c of run)doorAt.set(id(c[0],c[1]),rec)}}
/* the moving leaves stay their own meshes; frames and posts are merged into the chunk */
function hinged(ch,g,rec,hinge,hinge2){for(const h of[hinge,hinge2])if(h){compact(h);h.traverse(c=>c.userData.dyn=true)}shade(g);ch.g.add(g);ch.doors.push(Object.assign({},rec,{hinge,hinge2,open:0,tgt:0}))}
function houseDoor(ch,hi){const d=houseDoors[hi];if(!d)return;const inf=houseInfo[hi],{x:dx,y:dy,nx,ny}=d,lh=Math.min(1.95,inf.wallH-.08);
  const g=new THREE.Group();g.position.set(dx+.5,gh(dx,dy),dy+.5);g.rotation.y=Math.atan2(nx,ny);
  const hinge=new THREE.Group();hinge.position.set(-.48,0,0);g.add(hinge);
  hinge.add(new THREE.Mesh(mk([[Bx(.94,lh,.07),0x6a4a2c,.47,lh/2,0,1,1,1,0,0,0,.05],[Bx(.94,.09,.09),0x2e2a28,.47,lh*.72,.005],[Bx(.94,.09,.09),0x2e2a28,.47,lh*.28,.005]]),woodMat));
  addM(hinge,Sp(.045,8,7),metal(0x8a8a92),.84,lh*.52,.07);
  hinged(ch,g,d,hinge);ch.bake.push(g)}
function cityGate(ch,d){const{x:gx,y:gy,nx,ny,mx,my,wdt}=d;
  const g=new THREE.Group();g.position.set(mx+.5,gh(gx,gy),my+.5);g.rotation.y=Math.atan2(nx,ny);
  const mkLeaf=side=>{const hinge=new THREE.Group();hinge.position.set(side*wdt/2,0,0);g.add(hinge);const lw=wdt/2-.04;
    hinge.add(new THREE.Mesh(mk([[Bx(lw,1.95,.09),0x5f4126,-side*lw/2,.975,0,1,1,1,0,0,0,.05],[Bx(lw,.11,.11),0x2e2a28,-side*lw/2,1.55,.01],[Bx(lw,.11,.11),0x2e2a28,-side*lw/2,.55,.01],[Bx(lw,.34,.1),0x4a3424,-side*lw/2,1.78,0]]),woodMat));return hinge};
  const h1=mkLeaf(-1),h2=mkLeaf(1);
  g.add(new THREE.Mesh(mk([[Bx(.24,2.14,.24),0x3a2818,-wdt/2-.05,1.07,0],[Bx(.24,2.14,.24),0x3a2818,wdt/2+.05,1.07,0],[Bx(wdt+.5,.22,.26),0x3a2818,0,2.06,0]]),woodMat));
  hinged(ch,g,d,h1,h2);ch.bake.push(g);ch.bake.push(arch.gatehouse(ch,d,gh(gx,gy),nearestSett(gx,gy).name))}

function render(){hud();magicUI?.refresh();$('ptn').textContent=TABN[tab];
  if(tab==='pack'){panel.innerHTML=`<div class="inv">${S.inv.map((s,i)=>slotHtml(s,i)).join('')}</div><p class="muted">Tap armour, weapons and tools to equip them. Press and hold (or right-click) an item for more options. ${NET.online?'Your toolbelt and the tools in your pack are used automatically.':`Axe and pick: ${toolName('hatchet')}, ${toolName('pick').toLowerCase()}.`}</p><div class="row"><button id="opbelt" style="min-height:44px;flex:1">Toolbelt</button></div>`;$('opbelt').onclick=()=>beltUI.openPanel();
    panel.querySelectorAll('[data-p]').forEach(b=>{b.onclick=()=>tapItem(+b.dataset.p);b.oncontextmenu=e=>{e.preventDefault();itemMenu(+b.dataset.p)};holdForMenu(b)})}
  else if(tab==='spells')magicUI.show(panel,travelSpells());
  else if(tab==='emotes')emotes?.render();
  else if(tab==='skills'){panel.innerHTML=`<div class="skl">${SK.map(([k,n,c])=>{const l=L(k),a=xpFor(l),b=xpFor(l+1),p=l>=MAXL?100:(S.sk[k]-a)/(b-a)*100;return`<button class="sk" data-g="${k}"><div><span class="sn">${emblemSVG(k,24)}${n}</span><b>${l}</b></div><div class="muted"><span>${Math.floor(S.sk[k]).toLocaleString()} xp</span><span>${l>=MAXL?'max':(b-Math.floor(S.sk[k])).toLocaleString()+' to go'}</span></div><div class="pb"><i style="width:${p}%"></i></div></button>`}).join('')}</div><p class="muted">Tap a skill for its level guide. Max level ${MAXL}.</p>`;
    panel.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>openGuide(b.dataset.g))}
  else if(tab==='combat'){const w=wb(),wn=S.eq.w?I[S.eq.w].n:'Bare fists',tot=w.tot||gearTotals();
    const styleName=w.style==='ranged'?'Ranged':w.style==='magic'?'Magic':'Melee';
    const info=!S.eq.w?'4-tick punches.':I[S.eq.w].gd?.tool?'A working tool: a poor weapon, but it stays in your hand at your work.':w.wt==='whip'?'Whip: quick, accurate blows with one hand, so a shield can go beside it.':I[S.eq.w].gd?.equip?`${styleName} weapon${w.range>1?`, range ${w.range} tiles`:''}${w.element?`, ${w.element} element`:''}${w.two?', two-handed':''}. ${w.crit?'5% chance of double-damage criticals.':w.pierce?`Pierces ${Math.round(w.pierce*100)}% of defence.`:''}`:(WT[w.wt]?.info||'');
    const mainLv=w.style==='ranged'?L('ranged'):w.style==='magic'?L('magic'):L('strength');
    const rows=[['Max hit',Math.round((1+Math.floor((mainLv+w.str)/4))*(w.scale||1))],['Accuracy bonus','+'+showStat(w.acc)],['Strength bonus','+'+showStat(w.str)],['Ranged accuracy','+'+showStat(tot.rangedAccuracy)],['Ranged strength','+'+showStat(tot.rangedStrength)],['Magic accuracy','+'+showStat(tot.magicAccuracy)],['Magic damage','+'+showStat(tot.magicDamage)],['Defence bonus','+'+showStat(tot.defence)],['Magic defence','+'+showStat(tot.magicDefence)],['Attack speed',`${w.spd} ticks (${(w.spd*.6).toFixed(1)}s)`],['Range',w.range>1?w.range+' tiles':'Adjacent'],['Special',specialName(S.eq.w)??(w.element?`${w.element[0].toUpperCase()+w.element.slice(1)} element`:w.crit?'5% critical hits':w.pierce?`Ignores ${Math.round(w.pierce*100)}% defence`:w.two?'Two-handed':'None')]];
    panel.innerHTML=`<div class="li"><img src="${S.eq.w?icon(S.eq.w):icon('coins')}" alt="" style="${S.eq.w?'':'opacity:0'}"><span><b>${esc(wn)}</b><br><small class="muted">${esc(info)}</small></span></div>
      <h3 style="margin:12px 0 4px;color:var(--ink2)">Training style</h3>${w.style!=='melee'?`<div class="li"><span><b>${styleName} XP</b><br><small class="muted">A ${w.style==='ranged'?'ranged':'magic'} weapon trains ${styleName} and Hitpoints. The choice of style is for melee weapons.</small></span></div>`:`<div class="row">${[['attack','Accurate','Attack XP'],['strength','Aggressive','Strength XP'],['defence','Defensive','Defence XP']].map(([s,n,d])=>`<button data-s="${s}" class="${S.style===s?'sel':''}" style="flex:1;min-width:90px"><b>${n}</b><br><small>${d}</small></button>`).join('')}</div>`}
      <div class="list" style="margin-top:8px">${rows.map(([a,b])=>`<div class="li"><span>${a}</span><b>${b}</b></div>`).join('')}</div>
      <p class="muted">Hitpoints always gain a share of combat XP. Combat level ${cmb()}.</p>`;
    panel.querySelector('.li').after(specUI.el); /* under the weapon, above the training style */
    panel.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{S.style=b.dataset.s;if(NET.online)NET.style(S.style);render()})}
  else if(tab==='map'){ /* kept as it is while open, so a redraw never interrupts a drag */
    if($('wmap')){if(!bigMap.isOpen())worldMap.draw()}
    else{const mb='position:absolute;right:6px;width:40px;height:40px;padding:0;font-size:18px';
      panel.innerHTML=`<button id="mbig" style="width:100%;min-height:44px;margin-bottom:8px">⤢ Big map</button><div style="position:relative"><canvas id="wmap" style="width:100%;height:clamp(180px,25vh,320px);border-radius:10px;display:block;border:1px solid var(--brass2)" aria-label="World map"></canvas><button id="mzi" aria-label="Zoom in" style="${mb};top:6px">+</button><button id="mzo" aria-label="Zoom out" style="${mb};top:50px">−</button><button id="mme" aria-label="Find me" style="${mb};top:94px">◎</button></div><p class="muted">Drag to move, pinch to zoom. Gold dots are cities and towns, pale ones villages. The red line is the edge of the Deepwild.</p>`;
      $('mbig').onclick=()=>bigMap.open();
      if(!bigMap.isOpen())mountMap()}}
  else if(tab==='gear'){const held=heldBy(S.eq8),renown=deedsUI.renown(),cell=i=>{const k=S.eq8[i],name=eqName(i),at=dollAt(i),jw=i>=7?' jw':'';
      if(i===6&&held)return`<div class="eqc e${i}" ${at}><button class="slot held" data-u="0" aria-label="${esc(held.label)}" title="${esc(held.label)}"><img src="${icon(S.eq8[0])}" alt=""></button><span>${name}</span></div>`;
      if(i===10&&!k&&renown<RENOWN_AT.seasoned)return`<div class="eqc e${i}" ${at}><div class="slot locked jw" title="Opens at ${RENOWN_AT.seasoned} Renown"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 15V10a7 7 0 0 1 14 0v5" fill="none" stroke="#150a04" stroke-width="6"/><path d="M9 15V10a7 7 0 0 1 14 0v5" fill="none" stroke="url(#gSteel)" stroke-width="3"/><rect x="5" y="14" width="22" height="16" rx="2" fill="url(#gBrass)" stroke="#150a04" stroke-width="1.5"/><path d="M16 19a2.6 2.6 0 0 1 1.3 4.8l1 4h-4.6l1-4A2.6 2.6 0 0 1 16 19z" fill="#1c1008"/></svg></div><span>${RENOWN_AT.seasoned} Renown</span></div>`;
      return`<div class="eqc e${i}" ${at}>${k?`<button class="slot on${jw}" data-u="${i}" aria-label="Remove ${esc(I[k].n)}" title="${esc(I[k].n)}"><img src="${icon(k)}" alt="">${usesTag(k)}</button>`:`<div class="slot${jw}"></div>`}<span>${name}</span></div>`};
    const tot=gearTotals(),adds=[['Melee accuracy',tot.accuracy],['Strength',tot.strength],['Ranged accuracy',tot.rangedAccuracy],['Ranged strength',tot.rangedStrength],['Magic accuracy',tot.magicAccuracy],['Magic damage',tot.magicDamage],['Defence',tot.defence],['Magic defence',tot.magicDefence]];
    const effects=S.eq8.map(k=>k&&ensureItem(k).gd?.effect).filter(Boolean);
    panel.innerHTML=`<div class="doll"><img class="dollme" src="${dollFigure()}" alt="Your character in what you are wearing">${DOLL_LINES}${DOLL_SLOTS.map((_,i)=>cell(i)).join('')}</div>
      <div class="eqstats">${adds.map(([a,v])=>`<div><span>${a}</span><b>+${showStat(v)}</b></div>`).join('')}</div>
      ${effects.length?`<div class="list">${[...new Set(effects)].map(e=>`<div class="li">${esc(EFFECT_TEXT[e][0].toUpperCase()+EFFECT_TEXT[e].slice(1))}.</div>`).join('')}</div>`:''}
      <div class="list">${EQ8.map((sl,i)=>i===6&&held?`<div class="li"><span>${eqName(i)}</span><b class="muted">${esc(held.short)}</b></div>`:S.eq8[i]?`<div class="li"><span>${eqName(i)}</span><b>${esc(I[S.eq8[i]].n)}</b></div>`:'').join('')}
      ${[['Hatchet',toolName('hatchet')],['Pickaxe',toolName('pick')]].map(([a,b])=>`<div class="li"><span>${a}</span><b>${b}</b></div>`).join('')}</div><p class="muted">Tap a worn item to take it off.${NET.online?' Tools in your pack are used automatically.':''}</p>`;
    /* a narrow panel shrinks the whole picture, so the lines still end on the figure */
    const doll=panel.querySelector('.doll'),dw=doll.clientWidth;if(dw&&dw<336){doll.style.width='340px';doll.style.maxWidth='none';doll.style.margin='2px 0 10px';doll.style.zoom=dw/340}
    panel.querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>{const i=+b.dataset.u;if(NET.online){SFX.equip();return NET.unequip(i)}if(!free())return msg('Your pack is full.','bad');SFX.equip();add(S.eq8[i]);msg(`You take off the ${I[S.eq8[i]].n.toLowerCase()}.`);S.eq8[i]=null;syncEqMirror();dirty=true;render()})}
  else if(tab==='quests')journal();
  else if(tab==='questsOLD'){const st=(v,d)=>v>=d?'<span class="tag done">Complete</span>':v>0?'<span class="tag go">In progress</span>':'<span class="tag">Not started</span>';
    panel.innerHTML=`<div class="q"><h3>Mabry's Supper ${st(S.q.supper,2)}</h3><p class="muted">${S.q.supper===0?'Speak to Elder Mabry in his house in Hollowmere.':S.q.supper===1?`Bring Mabry 3 cooked pike (${count('pike')}/3) and 5 pine logs (${count('pine')}/5).`:'Mabry ate well. Reward collected.'}</p></div>
    <div class="q"><h3>Ember of the Warden ${st(S.q.ember,2)}</h3><p class="muted">${S.q.supper<2?"Finish Mabry's Supper first.":S.q.ember===0?'Elder Mabry has another request.':S.q.ember===1?(count('ember')?'Bring the ember back to Mabry.':`Defeat the Stone Warden in Warden's Hollow, far to the ${WARDEN?dirName(...WARDEN):'wilds'} of Hollowmere, and take its ember. It is marked on your Map.`):'The Wardenfire blade is yours.'}</p></div>`}
  else if(tab==='menu'){panel.innerHTML=`${isStaff()?`<div class="row" style="margin:0 0 10px"><button id="staffbtn" class="sel" style="flex:1;min-height:48px">${staffLabel()}</button></div>`:''}<h3 style="color:var(--ink2)">How to play</h3><p class="muted">Tap the ground to walk. Tap trees, rocks, water, monsters and people to use them; you keep working until you stop. Long-press or right-click anything for more options. Drag to turn the camera, pinch or scroll to zoom, and tap the minimap to walk to that spot.</p><div class="row" style="margin:0 0 10px"><button id="pathbtn" aria-pressed="${pathOn}">Lit path on the ground: ${pathOn?'on':'off'}</button></div>
    ${NET.online?'<p class="muted">To report a player, long-press them or tap their name in chat. Forum posts have a Report button.</p>':''}
    ${NET.online&&charterUI.on?'<div class="row" style="margin:8px 0"><button id="ocharter" class="sel" style="min-height:44px;flex:1">'+(charterUI.state.free?'The Charter':'The Charter &amp; Royal Writs')+'</button></div>':''}
    <div class="row" style="margin:8px 0"><button id="obelt" style="min-height:44px">Toolbelt</button><button id="oloot" style="min-height:44px">Loot filter</button><button id="omarks" style="min-height:44px">Ground markers</button><label class="row" style="min-height:44px;margin:0"><input type="checkbox" id="oqbar" ${beltUI.shown()?'checked':''} style="width:22px;height:22px"> Quick bar</label></div>
    ${NET.online?`<label class="row" style="min-height:44px;margin:0"><input type="checkbox" id="ocrier" ${crierQuiet?'':'checked'} style="width:22px;height:22px"> Let the town crier call my name</label>`:''}
    <label class="row" style="min-height:44px;margin:0"><input type="checkbox" id="ostream" ${streamer?'checked':''} style="width:22px;height:22px"> Streamer mode (hide Missives, friend names, coins, Deepwild map, calls and values)</label>
    ${NET.online?`<label class="row" style="min-height:44px;margin:0"><input type="checkbox" id="ooath" ${dwState?.oath?'checked':''} style="width:22px;height:22px"> Red Oath: keep nothing in the Deepwild, double marks</label>`:''}
    <div class="row" style="margin:8px 0"><button id="lk">Change look</button><button id="fbtn">Forum</button>${NET.online?`<button id="lo2" class="sel">Log out</button>`:`<button id="li2" class="sel">Log in</button>`}</div>
    <div style="margin:8px 0">${[['sound','Sound',SFX.muted?0:SFX.soundVolume],['music','Music',SFX.muted||!SFX.musicOn?0:SFX.musicVolume]].map(([k,n,v])=>`<label class="vol">${n}<input type="range" min="0" max="100" step="5" value="${Math.round(v*100)}" data-vol="${k}"><output>${Math.round(v*100)}%</output></label>`).join('')}</div>
    ${padRef.settingsHtml()}
    <div class="row" style="margin:8px 0"><label style="flex:1">Graphics quality <select id="qsel"><option value="auto">Auto (recommended)</option><option value="high">High — best looking</option><option value="medium">Medium</option><option value="low">Low — fastest</option></select></label></div>
    ${NET.online?`<p class="muted">You are playing online. Your progress saves to your account automatically — there is no save button to press. Log out takes you back to the start screen.</p>`
    :`<div class="row"><button id="sv">Save now</button><button id="rs">Start over</button></div><p class="muted" id="svm">Progress saves in this browser every 15 seconds.</p>`}`;
    if(isStaff())$('staffbtn').onclick=()=>staffPanel.open();
    $('pathbtn').onclick=()=>{pathOn=!pathOn;try{localStorage.setItem(NOPATH,pathOn?'0':'1')}catch(e){}guideLine.stale();render()};
    $('lk').onclick=()=>openCreate();
    const och=$('ocharter');if(och)och.onclick=()=>charterUI.open();
    $('obelt').onclick=()=>beltUI.openPanel();$('oloot').onclick=()=>loot.open();$('omarks').onclick=()=>openMarkers();$('oqbar').onchange=e=>beltUI.setBar(e.target.checked);
    $('ostream').onchange=e=>padRef.fire('TOGGLE_STREAMER_PRIVACY');padRef.bindSettings(panel);
    const oo=$('ooath');if(oo)oo.onchange=e=>{NET.deepwild({oath:e.target.checked});e.target.checked=!!dwState?.oath;setTimeout(()=>{if(tab==='menu')render()},900)};
    const oc=$('ocrier');if(oc)oc.onchange=e=>{crierQuiet=!e.target.checked;NET.crier(crierQuiet)};
    $('fbtn').onclick=()=>openForum();
    /* moving a slider up switches that side back on */
    panel.querySelectorAll('[data-vol]').forEach(r=>{r.oninput=()=>{const k=r.dataset.vol,v=r.value/100;r.nextElementSibling.textContent=r.value+'%';if(v&&SFX.muted)SFX.toggle();if(v&&k==='music'&&!SFX.musicOn)SFX.toggleMusic();SFX.setVolume(k,v);soundButtons()};r.onchange=()=>{if(r.dataset.vol==='sound')SFX.coin()}});
    {const qs=$('qsel');qs.value=QMODE;qs.onchange=()=>{QMODE=qs.value;try{localStorage.setItem('hm_quality',QMODE)}catch(e){}applyQuality();msg(`Graphics quality: ${qs.options[qs.selectedIndex].text}.`,'good')}}
    if(NET.online)$('lo2').onclick=()=>confirmLogout();else $('li2').onclick=()=>loginView('start');
    if(!NET.online){$('sv').onclick=()=>{save();$('svm').textContent='Saved.'};
    $('rs').onclick=()=>dialog('<h2>Start over?</h2><p>This wipes your skills, pack and bank.</p><div class="row"><button id="yes" style="background:var(--red)">Wipe and restart</button><button data-close>Keep playing</button></div>',()=>{$('yes').onclick=()=>{try{localStorage.removeItem(KEY)}catch(e){}wiped=true;location.reload()}})}}
}
const sheet=$('sheet');
/* the shape of a body behind the worn slots, with a thread from the back, the neck and each ring to where it sits */
/* The worn-gear screen: the player's own character in the middle, five slots down each side and the head above.
   Each entry is [column (0 left, 1 middle, 2 right), row, the point on the figure its line runs to], by equipment slot. */
const DOLL_SLOTS=[[2,2,[222,236]],[1,0,[170,97]],[2,1,[181,170]],[0,3,[154,248]],[0,2,[126,208]],[0,4,[152,313]],[0,1,[122,176]],[0,0,[144,152]],[2,0,[169,148]],[2,3,[209,208]],[2,4,[204,218]]];
function dollAt(i){const[c,r]=DOLL_SLOTS[i];return`style="${c===1?'left:calc(50% - 28px)':c?'right:0':'left:0'};top:${r*66}px"`}
const DOLL_LINES=`<svg class="dolllines" viewBox="0 0 340 330" preserveAspectRatio="none" aria-hidden="true">${DOLL_SLOTS.map(([c,r,[x,y]])=>{const from=c===1?[170,54]:c?[284,r*66+26]:[56,r*66+26],bend=c===1?'':`L${c?268:72} ${from[1]}`;return`<path d="M${from}${bend}L${x} ${y}"/><circle cx="${x}" cy="${y}" r="2.6"/>`}).join('')}</svg>`;
/* drawn once for each change of clothes, so it costs the phone nothing while it stands there */
let dollShot={key:'',url:''};
function dollFigure(){const look=myLook||S.look||DEFLOOK,key=JSON.stringify([look,S.eq8]);if(dollShot.key===key)return dollShot.url;
  S.eq8.forEach(k=>{if(k)ensureItem(k)});
  const w=540,h=660,f=figure(lookToFig(look));equipFigure(f,[...S.eq8]);f.g.rotation.y=.22;
  const scene2=new THREE.Scene(),target=new THREE.WebGLRenderTarget(w,h);target.texture.encoding=THREE.sRGBEncoding;
  const sun=new THREE.DirectionalLight(0xffe2bc,1.5);sun.position.set(-.5,.8,.9);const rim=new THREE.DirectionalLight(0xc9a25a,1.3);rim.position.set(.9,.5,-.6);
  scene2.add(f.g,new THREE.HemisphereLight(0xc4ccd8,0x4a3828,1.15),sun,rim);
  const half=1.08,cam=new THREE.OrthographicCamera(-half*w/h,half*w/h,half,-half,.1,30);cam.position.set(0,1,8);cam.lookAt(0,1,0);
  const was=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),clear=renderer.getClearColor(new THREE.Color()),pix=new Uint8Array(w*h*4);
  renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene2,cam);renderer.readRenderTargetPixels(target,0,0,w,h,pix);
  renderer.setRenderTarget(was);renderer.setClearColor(clear,alpha);target.dispose();f.release();
  const cv2=document.createElement('canvas');cv2.width=w;cv2.height=h;const g=cv2.getContext('2d'),img=g.createImageData(w,h);
  for(let y=0;y<h;y++)img.data.set(pix.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);g.putImageData(img,0,0);
  dollShot={key,url:cv2.toDataURL()};return dollShot.url}
/* what the offhand slot says while a two-handed weapon has it */
function heldBy(eq){if(!twoHanded(eq[0]))return null;const short=`held by ${ensureItem(eq[0]).n} (two-handed)`;return{short,label:`${EQ8N.offhand}: ${short}`}}
// Safari on a phone never sends contextmenu for a long press, so the press is timed here.
// Browsers that do send it get there first (or second) and only one of the two opens the menu.
function holdForMenu(el){let t=0,held=false,x=0,y=0;const stop=()=>clearTimeout(t),menu=el.oncontextmenu;
  el.onpointerdown=e=>{held=false;stop();if(e.pointerType!=='touch')return;x=e.clientX;y=e.clientY;t=setTimeout(()=>{held=true;menu({preventDefault(){}})},480)};
  el.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>9)stop()};el.onpointerup=el.onpointercancel=stop;
  el.oncontextmenu=e=>{e.preventDefault();stop();if(!held)menu(e)};
  const tap=el.onclick;el.onclick=e=>{if(held){held=false;return}tap(e)}}
function tapItem(i){const s=S.inv[i];if(!s)return itemMenu(i);const d=ensureItem(s.id);
  if(d.gd?.equip||d.slot){ // armour, weapons and wearable tools: a tap tries to equip straight away
    if(d.gd?.equip){const bad=d.gd.equip.requires.find(r=>L(r.skill)<r.level);if(bad)return msg(`You need ${SKN[bad.skill]} ${bad.level} to equip that.`,'bad')}
    else if(d.req&&L(d.req[0])<d.req[1])return msg(`You need ${SKN[d.req[0]]} ${d.req[1]} to equip that.`,'bad');
    if(NET.online){SFX.equip();NET.item(i,'equip')}else equip(i);render();return}
  if(!NET.online&&d.tool){if(S.tools[d.tool]>=d.tier)return msg(`Your belt already holds a ${toolName(d.tool).toLowerCase()}.`);S.tools[d.tool]=d.tier;S.inv[i]=null;dirty=true;msg(`You hang the ${d.n.toLowerCase()} on your belt. You'll work faster now.`,'good');render();return}
  itemMenu(i)}
let sheetSlot=-1; /* the pack slot the open sheet is about */
function itemMenu(i){const s=S.inv[i];if(!s)return;sheetSlot=i;const d=I[s.id];
  if(ctx==='bank'){deposit(i);return}if(ctx==='shop'){sell(i);return}
  if(NET.online){const o=[];const sup=d.gd?.look?.piece==='potion';if(d.gd?.heal||d.heal||d.gd?.potion)o.push([sup?'Drink':'Eat',()=>{SFX.eat();NET.item(i,'eat')}]);
    if(s.id.startsWith('spoil_key'))o.push(['Open (at a bank)',()=>NET.item(i,'eat')]);
    if(d.gd?.feed)o.push(['Feed your mount',()=>NET.item(i,'eat')]);if(d.gd?.treat)o.push(['Give to your companion',()=>NET.item(i,'eat')]);
    if(d.gd?.effect==='field_anvil'||d.gd?.set&&wornEffect('field_anvil'))o.push(['Smith at this fire',()=>openStation('anvil')]);
    if(d.gd?.equip)o.push([d.gd.equip.slot==='weapon'?'Wield':'Wear',()=>{SFX.equip();NET.item(i,'equip')}]);
    if(GD.recipes.some(r=>r.station==='ground'&&r.inputs.some(x=>x.item===s.id)))o.push(['Light',()=>NET.item(i,'light')]);
    const pack=GD.recipes.filter(r=>(r.station==='pack'||r.station==='hearth'||r.station==='loom'&&wornEffect('loomless'))&&r.inputs.some(x=>x.item===s.id));
    if(pack.length){const skills=new Set(pack.map(r=>r.skill));o.push([skills.has('cooking')?'Prepare…':skills.has('draughtcraft')?'Brew…':skills.has('fletching')&&skills.has('crafting')?'Craft / Fletch…':skills.has('fletching')?'Fletch…':'Craft…',()=>openPackCraft(s.id)])}
    {const use=k=>()=>NET.fair('use',{key:k}),F={soul_wick:'Light',cider_vial:'Coat staff orb',candy_wrap:fair.state?.candy?'Unwrap staff':'Wrap staff',frostbeard_hood:'Unhook beard',frostbeard_cap:'Hook on beard'};if(F[s.id])o.push([F[s.id],use(s.id)]);
      const m=magicUI.useLabel(s.id);if(m)o.push([m,()=>NET.magic('use',{slot:i})]);
      if(s.id==='snowball_sack')o.push(['Throw',()=>msg('Tap a Frost Imp to pelt it, or long-press a player and choose Pelt.')])}
    if(s.id==='revel_cracker'||s.id==='yule_cracker')o.push(['Pull with…',()=>{const by=[...remotes.values()].filter(r=>!r.wanderer&&cheb(P.x,P.y,r.x,r.y)<=4).sort((a,b)=>cheb(P.x,P.y,a.x,a.y)-cheb(P.x,P.y,b.x,b.y))[0];if(!by)return msg('A cracker takes two. Stand beside somebody first.','bad');revel.offer(by.id,s.id)}]);
    o.push(...beasts.itemMenu(s.id,i));
    if(charterUI.on&&(s.id==='royal_writ_14d'||s.id==='royal_writ_30d'))o.push(['Redeem…',()=>charterUI.open()],['Gift…',()=>charterUI.open(true)],['Exchange',()=>msg('List it on an Exchange board in a market town. A 10% wax seal is taken from the sale.')]);
    if(charterUI.on&&s.id==='writ_shard')o.push(['Seal a Writ…',()=>charterUI.open()]);
    o.push(['Examine',()=>msg(examine(s))]);if(!/^(royal_writ_|writ_shard)/.test(s.id))o.push(['Drop',()=>{SFX.drop();NET.item(i,'drop')}]);o.push(['Cancel',()=>{}]);return showSheet(d,o)}
  const o=[];if(d.heal)o.push(['Eat',()=>{SFX.eat();eat(i)}]);if(d.tool)o.push(['Add to belt',()=>{if(S.tools[d.tool]>=d.tier)return msg(`Your belt already holds a ${toolName(d.tool).toLowerCase()}.`);S.tools[d.tool]=d.tier;S.inv[i]=null;dirty=true;msg(`You hang the ${d.n.toLowerCase()} on your belt. You'll work faster now.`,'good')}]);if(d.gd?.equip||d.slot)o.push([(d.gd?.equip?.slot==='weapon'||d.slot==='w')?'Wield':'Wear',()=>equip(i)]);if(FIRE[s.id])o.push(['Light',()=>lightFire(i)]);if(s.id==='hearthstone')o.push(['Snap: return home',()=>useHearthstone(i)]);
  o.push(['Examine',()=>msg(examine(s))]);if(s.id!=='ember'&&s.id!=='letter')o.push(['Drop',()=>dropOffline(i)]);o.push(['Cancel',()=>{}]);
  showSheet(d,o)}
function showSheet(d,o){sheet.innerHTML=`<div class="t">${badgeHTML(d.staff)}${esc(d.n)}</div>`+o.map((x,j)=>`<button data-o="${j}">${x[0]}</button>`).join('');sheet.classList.add('open');
  sheet.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{sheet.classList.remove('open');o[+b.dataset.o][1]();render()})}
/* the same rule the server uses: one worn thing with the effect, or all four of a work outfit */
function wornEffect(effect){const sets={};for(const k of S.eq8){const g=k&&ensureItem(k).gd;if(!g)continue;if(g.effect===effect)return true;if(g.set)sets[g.set]=(sets[g.set]||0)+1}return WORK_SETS.some(w=>w.effect===effect&&sets[w.id]===4)}
/* what a hearthware does, beyond its plain figures */
function wareText(k,gd){const out=[];if(gd.note)out.push(gd.note);
  if(gd.perk)out.push(`${perkText(gd.perk)}.`);
  if(gd.effect)out.push(`Worn: ${EFFECT_TEXT[gd.effect]}.`);
  const set=gd.set&&WORK_SETS.find(w=>w.id===gd.set);if(set)out.push(`Part of the ${set.name}. All four worn: ${EFFECT_TEXT[set.effect]}.`);
  if(gd.feed)out.push(`Gives your mount ${gd.feed} stamina.`);
  if(gd.calm)out.push(`Used up with a tether throw: +${Math.round(gd.calm*100)}% to tame.`);
  if(gd.treat)out.push(`Fed to your companion: ${gd.treat} Companion XP.`);
  const r=GD.recipes.find(r=>r.deed&&r.output?.item===k);if(r)out.push(`Making it takes ${[r.deed,r.also].filter(Boolean).map(i=>GD.deedMap.get(i).name).join(' and ')} finished.`);
  return out}
function examine(s){const pct=NET.online&&wornPct(s.id),w=pct&&mendCost(s.id);return examineItem(s)+(w?` ${pct>=100?'It is worn out and works worse':'It is '+pct+'% worn'}: an anvil puts it right for ${w.coins.toLocaleString('en-GB')} coins and ${w.qty} × ${ensureItem(w.material).n.toLowerCase()}.`:'')}
function examineItem(s){const d=ensureItem(s.id),gd=d.gd;
  if(s.id==='coins')return streamer?'Coins. Streamer mode hides how many.':`${s.n.toLocaleString()} coins.`;
  if(gd){const parts=[`${d.n}.`];
    if(gd.heal)parts.push(`Heals ${gd.heal} hitpoints.`);
    if(gd.potion)parts.push(`${potionText(gd.potion)}.`);
    parts.push(...wareText(s.id,gd));
    if(gd.tool)parts.push(`${gd.tool.kind[0].toUpperCase()+gd.tool.kind.slice(1)} tool, tier ${gd.tool.tier}${gd.tool.level>1?`, needs level ${gd.tool.level}`:''}.`);
    if(gd.equip){const e=gd.equip,stats=[['accuracy','Accuracy'],['strength','Strength'],['rangedAccuracy','Ranged accuracy'],['rangedStrength','Ranged strength'],['magicAccuracy','Magic accuracy'],['magicDamage','Magic damage'],['defence','Defence'],['magicDefence','Magic defence']].filter(([k])=>e[k]).map(([k,n])=>`${n} +${showStat(e[k])}`);
      parts.push(`Needs ${e.requires.map(r=>`${SKN[r.skill]} ${r.level}`).join(', ')}.`);
      if(stats.length)parts.push(stats.join(', ')+'.');
      if(e.slot==='weapon')parts.push(`${e.style[0].toUpperCase()+e.style.slice(1)} weapon, ${e.speedTicks||4}-tick attacks${e.range>1?`, range ${e.range}`:''}${e.element?`, ${e.element} element`:''}${e.twoHanded?', two-handed':''}${e.weaponType==='whip'?', a whip: room for a shield':''}.`)
      if(gd.tool&&gd.equip)parts.push('A working tool: wield it or leave it in your pack, it works either way.')}
    if(gd.look?.piece==='component'){const r=GD.recipes.find(r=>r.inputs.some(x=>x.item===s.id));
      if(r)parts.push(`Makes the ${ensureItem(r.output.item).n}: ${SKN[r.skill]} ${r.level}, ${r.station==='anvil'?'at an anvil with a hammer':'from your pack with a needle'}.`)}
    if(gd.value)parts.push(`Worth about ${gd.value} coins.`);
    return parts.join(' ')}
  if(d.heal)return`${d.n}: heals ${d.heal} hitpoints.`;
  if(d.slot&&d.req)return`${d.n}: needs ${SKN[d.req[0]]} ${d.req[1]}. ${d.slot==='w'?`Accuracy +${d.acc}, strength +${d.str}, ${d.spd}-tick attacks. ${WT[d.wt]?WT[d.wt].info:''}`:`Defence +${d.def}.`}`;
  return`${d.n}. Worth about ${d.v} coins.`}
function eat(i){const d=I[S.inv[i].id];if(S.hp>=maxHp())return msg("You're not hungry.");S.hp=Math.min(maxHp(),S.hp+d.heal);S.inv[i]=null;P.atk=Math.max(P.atk,2);msg(`You eat the ${d.n.toLowerCase()}. It heals some health.`,'good');dirty=true}
function equip(i){const k=S.inv[i].id,d=ensureItem(k);
  if(d.gd?.equip){const e=d.gd.equip,idx=EQ8.indexOf(e.slot),bad=e.requires.find(r=>L(r.skill)<r.level);
    if(bad)return msg(`You need ${SKN[bad.skill]} ${bad.level} to equip that.`,'bad');
    const clash=e.twoHanded&&S.eq8[6]?6:e.slot==='offhand'&&S.eq8[0]&&ensureItem(S.eq8[0]).gd?.equip?.twoHanded?0:null;
    if(clash!==null&&!free())return msg('Make room in your pack first.','bad');
    S.inv[i]=S.eq8[idx]?{id:S.eq8[idx],n:1}:null;S.eq8[idx]=k;
    if(clash!==null){add(S.eq8[clash]);S.eq8[clash]=null;msg(e.twoHanded?'You put your offhand away to hold it with both hands.':'You put away the two-handed weapon.')}
    SFX.equip();syncEqMirror();msg(`You equip the ${d.n.toLowerCase()}.`);dirty=true;return}
  if(!d.req||L(d.req[0])<d.req[1])return msg(`You need ${SKN[d.req[0]]} ${d.req[1]} to equip that.`,'bad');
  const idx={w:0,h:1,a:2,s:6}[d.slot],two=d.slot==='w'&&WT[d.wt]?.two,clash=two&&S.eq8[6]?6:d.slot==='s'&&S.eq.w&&WT[I[S.eq.w].wt]?.two?0:null;
  if(clash!==null&&!free())return msg('Make room in your pack first.','bad');
  S.inv[i]=S.eq8[idx]?{id:S.eq8[idx],n:1}:null;S.eq8[idx]=k;if(d.slot==='w')setTimeout(()=>E('equip_w'));
  if(clash!==null){add(S.eq8[clash]);S.eq8[clash]=null;msg(two?'You put your shield away to hold it with both hands.':'You put away the two-handed weapon.')}
  syncEqMirror();msg(`You equip the ${d.n.toLowerCase()}.`);dirty=true}

const dlg=$('dlg'),box=$('box');
function dialog(html,bind,wide,side){box.classList.remove('bt');delete box.dataset.warden;box.classList.toggle('wide',!!wide);dlg.classList.toggle('side',!!side);box.innerHTML='<div class="in">'+html+'<div class="row" style="justify-content:flex-end"><button data-close>Close</button></div></div>';dlg.classList.add('open');box.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeDlg);bind&&bind()}
function closeDlg(){if(typeof tradeState!=='undefined'&&tradeState&&tradeState.state==='open'&&NET.online)NET.trade('cancel');dlg.classList.remove('open');dlg.classList.remove('side');ctx=null;prices.close();render()}
dlg.onclick=e=>{if(e.target===dlg)closeDlg()};
/* ---------- toolbelt, quick bar, loadouts and loot filter (their own modules; this is what they may touch) ---------- */
const beltDialog=(html,bind)=>{dialog(html,bind);box.classList.add('bt')};
function beltVisit(type,kinds){let best=null;for(let y=P.y-6;y<=P.y+6;y++)for(let x=P.x-6;x<=P.x+6;x++){if(!inb(x,y))continue;const o=obj[id(x,y)];if(!o||o.t!==type||kinds&&!kinds.includes(o.k))continue;const d=cheb(P.x,P.y,x,y);if(!best||d<best.d)best={x,y,o,d}}
  if(!best)return false;setHint(label(best.o));interact(best.x,best.y,best.o);return true}
const beltUI=makeBeltUI({view:$('view'),chat:$('chat'),box,online:()=>NET.online,send:{preset:(a,i,n)=>NET.preset(a,i,n),prefs:c=>NET.prefs(c)},
  dialog:beltDialog,close:closeDlg,setCtx:c=>{ctx=c},getCtx:()=>ctx,msg,hint:t=>setHint(t),blocked:()=>dlg.classList.contains('open')||$('login').classList.contains('open')||!!$('load'),
  inv:()=>S.inv,level:k=>L(k),recipes:GD.recipes,
  earned:()=>onBelt('pestle')?[{id:'pestle',name:'Pestle and mortar',item:'herb_marshwort',made:'Stone',skill:'Draughtcraft',use:'Grinds three herbs into four draughts.',art:{look:{family:'misc',material:'stone',tier:1,piece:'pestle'}}}]:[],item:ensureItem,icon:k=>icon(k),
  toolIcon:t=>{if(t.art){const flat=flatIcon(t.item);return iconArt?iconArt.url(t.id,t.art,flat):flat}const own=t.id==='awl'||t.id==='shears',k=t.item==='small_net'?'net':t.item==='fishing_rod'?'rod':t.item;if(own){const flat=flatIcon(k);return iconArt?iconArt.url(t.id,{n:t.name},flat):flat}ensureItem(k);return icon(k)},
  fireLevel:k=>NET.online?GD.recipes.find(r=>r.station==='ground'&&r.inputs.some(x=>x.item===k))?.level??null:FIRE[k]?.req??null,
  light:i=>NET.online?NET.item(i,'light'):lightFire(i),visit:beltVisit,openBench:k=>openPackCraft(k),openBank:()=>openBank(),openLoot:()=>loot.open(),presetSlots:()=>presetSlots(deedsUI.renown()),
  ledger:()=>!!wardenUI.state()?.perks.includes('ledger'),openLedger:()=>{jTab='warden';tab='quests';document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t==='quests'));render()}});
const hasTool=k=>count(k)>0||beltUI.has(k);
/* Quest items are never hidden: whatever any step of any story asks to be had or handed over. */
const QUEST_ITEMS=new Set(['letter','ember','pelt','hearthstone',...GD.quests.flatMap(q=>q.steps.flatMap(t=>t.check.item?[t.check.item]:(t.check.items||[]).map(x=>x.item)))]);
const keptIds=new Set(),rung=new Set();let rungAt=0;
const loot=makeLootFilter({dialog:beltDialog,box,setCtx:c=>{ctx=c},canSync:()=>beltUI.ready(),send:f=>NET.prefs({filter:f}),changed:()=>refilter(),
  name:k=>ensureItem(k).n,catalogue:()=>NET.online?GD.items.map(i=>[i.key,i.name]):Object.entries(I).map(([k,d])=>[k,d.n])});
const packGrid=()=>`<div class="inv" style="margin-top:6px">${S.inv.map((s,i)=>slotHtml(s,i)).join('')}</div>`;
function bindPack(){box.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>itemMenu(+b.dataset.p))}
const BCAT={all:'All',res:'Resources',food:'Food',equip:'Equipment',tools:'Tools',misc:'Other'};
const catOf=k=>{const d=ensureItem(k);if(d.gd?.tool||d.tool)return'tools';if(d.gd?.equip||d.slot)return'equip';if(d.heal||COOK[k]||k==='burnt'||k==='burnt_fish')return'food';if(d.look&&['bar','logs','ore','material','thread','orb','component'].includes(d.look.piece))return'res';if(['ore','bar','log','gem'].includes(d.ic))return'res';return'misc'};
function openBank(){ctx='bank';const shown=S.bank.map((b,i)=>[b,i]).filter(([b])=>(bankTab==='all'||catOf(b.id)===bankTab)&&I[b.id].n.toLowerCase().includes(bankFind));
  dialog(`<h2>Bank of ${esc(zone?zone.name:'the realm')}</h2>
  <div class="btabs">${Object.entries(BCAT).map(([k,n])=>`<button data-bt="${k}" class="${bankTab===k?'sel':''}">${n}</button>`).join('')}</div>
  <div class="row" style="margin:4px 0"><input id="bsearch" placeholder="Search the bank" value="${esc(bankFind)}" aria-label="Search the bank"><span class="muted">${S.bank.length}${charterUI.on?` of ${charterUI.state.bankSlots} places`:' kinds'}</span><button id="bload" style="min-height:44px">Loadouts</button></div>
  <div class="bcols"><div><div class="bgrid">${shown.length?shown.map(([b,i])=>slotHtml(b,i,'b')).join(''):'<p class="muted" style="grid-column:1/-1">Nothing here.</p>'}</div>
    <div class="row"><span class="muted">Amount:</span>${[1,5,10,'All'].map(q=>`<button data-q="${q}" class="${bankQ===q?'sel':''}" style="min-height:32px;padding:2px 10px">${q}</button>`).join('')}</div></div>
  <div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b><button id="da" style="min-height:32px">Deposit pack</button><button id="dw" style="min-height:32px">Deposit worn</button></div>${packGrid()}</div></div>`,()=>{bindPack();
  box.querySelectorAll('[data-b]').forEach(b=>b.onclick=()=>withdraw(+b.dataset.b));box.querySelectorAll('[data-bt]').forEach(b=>b.onclick=()=>{bankTab=b.dataset.bt;openBank()});
  box.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{bankQ=b.dataset.q==='All'?'All':+b.dataset.q;openBank()});
  const se=$('bsearch');se.oninput=()=>{bankFind=se.value.toLowerCase();const p=se.selectionStart;openBank();const n=$('bsearch');n.focus();n.setSelectionRange(p,p)};
  $('bload').onclick=()=>beltUI.openLoadouts();
  $('da').onclick=()=>{if(NET.online)return NET.bank('deposit_all');S.inv.forEach((s,i)=>s&&deposit(i,1));openBank()};$('dw').onclick=()=>{if(NET.online){S.eq8.forEach((k,j)=>k&&NET.unequip(j));return NET.bank('deposit_all')}S.eq8.forEach((k,j)=>{if(k){bankAdd(k,1);S.eq8[j]=null}});syncEqMirror();dirty=true;openBank()}},true)}
function bankAdd(k,n){const b=S.bank.find(b=>b.id===k);if(b)b.n+=n;else S.bank.push({id:k,n})}
function deposit(i,quiet){const s=S.inv[i];if(!s)return;if(NET.online)return NET.bank('deposit',i,bankQ==='All'||I[s.id].st?'all':bankQ);const n=quiet||bankQ==='All'||I[s.id].st?count(s.id):Math.min(bankQ,count(s.id));bankAdd(s.id,n);if(I[s.id].st)S.inv[i]=null;else if(quiet)S.inv[i]=null;else remove(s.id,n);dirty=true;if(!quiet)openBank()}
function withdraw(i){const b=S.bank[i];if(NET.online)return NET.bank('withdraw',b.slot,bankQ==='All'?'all':bankQ);let n=bankQ==='All'?b.n:Math.min(bankQ,b.n);if(!I[b.id].st)n=Math.min(n,free());if(!n||!canAdd(b.id))return msg('Your pack is full.','bad');add(b.id,n);b.n-=n;if(b.n<=0)S.bank.splice(i,1);openBank()}
function openShop(){if(NET.online)return msg('Tap a trader to trade.','bad');ctx='shop';const LIST=zone&&zone.type==='city'?SHOP.concat(SHOP_CITY):SHOP;dialog(`<h2>${esc(zone?zone.name:'Hollowmere')} trading post</h2><p class="muted">The trader buys anything at about half of its worth. Tap your items to sell one.</p><div class="bcols"><div class="list">${LIST.map(([k,p],i)=>`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}</span><button data-buy="${i}">${p} coins</button></div>`).join('')}</div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b><span class="muted">${myCoins()} coins</span></div>${packGrid()}</div></div>`,()=>{bindPack();
  box.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{const[k,p]=LIST[+b.dataset.buy];if(count('coins')<p)return msg("You can't afford that.",'bad');if(!free()&&count('coins')!==p)return msg('Your pack is full.','bad');remove('coins',p);add(k);msg(`You buy a ${I[k].n.toLowerCase()}.`);openShop()})},true)}
function sell(i){const s=S.inv[i];if(s.id==='coins'||s.id==='ember'||s.id==='letter')return;const p=Math.floor(I[s.id].v*.6);S.inv[i]=null;if(p)add('coins',p);msg(`You sell the ${I[s.id].n.toLowerCase()} for ${p} coins.`);openShop()}
/* Staff panel and /give popup (staff-panel.js). The server enforces the staff role on every
   call; the client only shows these to accounts the welcome packet
   flagged as moderator or admin. */
const staffPanel=makeAdminFrame({api:(m,p,b)=>NET.authed(m,p,b),name:()=>myName});
const isStaff=()=>NET.online&&(myRole==='admin'||myRole==='moderator');
const staffLabel=()=>(myRole==='admin'?'Admin panel':'Staff panel')+(openReports?` (${openReports} open report${openReports===1?'':'s'})`:'');
/* How many reports are waiting, shown to staff on the Settings tab and on the panel. */
let openReports=0,reportPoll=0;
function showReportCount(n){openReports=n;const t=document.querySelector('#tabs [data-t=menu]');if(t){if(n)t.dataset.n=n>99?'99+':n;else delete t.dataset.n;t.setAttribute('aria-label',n?`Settings, ${n} open report${n===1?'':'s'}`:'Settings')}
  const b=$('staffbtn');if(b)b.textContent=staffLabel();}
function watchReports(on){clearInterval(reportPoll);showReportCount(0);if(!on)return;
  const ask=()=>NET.authed('GET','/admin/reports/count').then(d=>showReportCount(d.open),()=>{});ask();reportPoll=setInterval(ask,60_000)}
/* Online trading: the server holds offers in escrow; both sides must confirm. */
let tradeState=null;
function openTradeRequest(p){
  /* not under the opening story, where it could not be seen */
  if($('intro').classList.contains('open')){setTimeout(()=>{if(tradeState===p)openTradeRequest(p)},500);return}
  dialog(`<h2>Trade</h2><p>${staffBadge(p.partnerId)}${esc(p.partner)} wants to trade with you.</p><div class="row"><button data-tacc="1" class="sel">Accept</button><button data-tdec="1">Decline</button></div>`,()=>{box.querySelectorAll('[data-tacc]').forEach(b=>b.onclick=()=>NET.trade('accept'));box.querySelectorAll('[data-tdec]').forEach(b=>b.onclick=()=>{NET.trade('decline');closeDlg()})})}
function openTrade(){const st=tradeState;if(!st)return;ctx='trade';
  /* just after something is taken back the server will not take a confirm, so neither does the button */
  if(st.hold>0&&!st.until){st.until=Date.now()+st.hold;setTimeout(()=>{if(tradeState===st&&ctx==='trade')openTrade()},st.hold+50)}
  const held=Date.now()<(st.until||0);
  const offerRows=S.inv.map((s,sl)=>{if(!s)return'';ensureItem(s.id);const d=I[s.id];if(d.gd&&d.gd.tradeable===false)return'';return`<div class="li"><img src="${icon(s.id)}" alt=""><span>${esc(d.n)}${s.n>1?' ×'+s.n:''}</span><button data-toffer="${sl}">Offer 1</button>${s.n>1?`<button data-tofferall="${sl}">Offer all</button>`:''}</div>`}).join('');
  const list=(arr,rem)=>arr.map(([k,q],i)=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}${q>1?' ×'+q:''}</span>${rem?`<button data-trem="${i}">Take back</button>`:''}</div>`}).join('')||'<p class="muted">Nothing yet.</p>';
  dialog(`<h2>Trading with ${staffBadge(st.partnerId)}${esc(st.partner)}</h2><p class="muted">Offered items leave your pack until the trade finishes or is cancelled. Changing an offer clears both confirmations.</p><div class="bcols"><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">You offer ${st.youOk?'· confirmed ✓':''}</b></div><div class="list">${list(st.you,1)}</div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b></div><div class="list">${offerRows||'<p class="muted">Nothing to offer.</p>'}</div></div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">${esc(st.partner)} offers ${st.themOk?'· confirmed ✓':''}</b></div><div class="list">${list(st.them,0)}</div></div></div><div class="row"><button data-tconfirm="1" class="sel" ${st.youOk||held?'disabled':''}>${st.youOk?'Waiting for '+esc(st.partner)+'…':held?'Offer changed, check it…':'Confirm trade'}</button><button data-tcancel="1">Cancel trade</button></div>`,()=>{
  box.querySelectorAll('[data-toffer]').forEach(b=>b.onclick=()=>NET.trade('offer',{slot:+b.dataset.toffer,qty:1}));
  box.querySelectorAll('[data-tofferall]').forEach(b=>b.onclick=()=>{const s=S.inv[+b.dataset.tofferall];if(s)NET.trade('offer',{slot:+b.dataset.tofferall,qty:s.n})});
  box.querySelectorAll('[data-trem]').forEach(b=>b.onclick=()=>NET.trade('remove',{index:+b.dataset.trem}));
  box.querySelectorAll('[data-tconfirm]').forEach(b=>b.onclick=()=>NET.trade('confirm',{rev:st.rev}));
  box.querySelectorAll('[data-tcancel]').forEach(b=>b.onclick=()=>NET.trade('cancel'));
  box.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{NET.trade('cancel');closeDlg()})},true)}
/* Online shop: the server owns the stock, prices and coins. Stock is fixed; the pack list re-renders on every items packet. */
let shopState=null;
let listingsState=null,lastPending=null;
/* what a new account is told on the Exchange's screens (the server enforces it) */
/* the gate as the server reads it today, and this character's own rate of tax */
const gateText=()=>{const g=renownUI.gate();return g.total?`${g.renown} Renown and total level ${g.total}`:`${g.renown} Renown`};
const taxText=()=>`${exchangeTaxBp(deedsUI.renown())/100}%`;
const arrivalNote=text=>NET.online&&!deedsUI.trusted()?` <b style="color:#ffb08a">New arrival: ${text} Reach ${gateText()}.</b>`:'';
/* prices inside the Exchange's screens (price-panel.js); `brokers` is which screen to draw again */
const prices=makePricePanel({box,esc,name:k=>ensureItem(k).n,icon:k=>icon(k),dealt:k=>{const gd=ensureItem(k).gd;return!!gd&&k!=='coins'&&gd.tradeable!==false&&gd.value>0},
  history:(k,days)=>NET.priceHistory(k,days),redraw:()=>{if(ctx==='shopon')openShopOnline();else if(ctx==='listings')openListings()}});
function openListings(){if(!listingsState)return;if(ctx!=='listings')prices.close();ctx='listings';const st=listingsState;const mineIds=new Set(st.mine.map(r=>r[0]));
  const typed={};box.querySelectorAll('input[id^="lq"],input[id^="lp"]').forEach(inp=>{typed[inp.id]=inp.value});
  const buyRows=st.listings.filter(r=>!mineIds.has(r[0])).map(([id,k,q,price,seller])=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}${q>1?' ×'+q:''}<br><small class="muted">${price} coins each · sold by ${esc(seller)}</small><br>${prices.hint(k)}</span><button data-lbuy="${id}" data-q="1">Buy 1</button>${q>1?`<button data-lbuy="${id}" data-q="${q}">Buy all</button>`:''}</div>`}).join('');
  const mineRows=st.mine.map(([id,k,q,price])=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}${q>1?' ×'+q:''}<br><small class="muted">${price} coins each</small><br>${prices.hint(k)}</span><button data-lcancel="${id}">Take down</button></div>`}).join('');
  const sellRows=S.inv.map((s,sl)=>{if(!s||s.id==='coins')return'';ensureItem(s.id);const d=I[s.id];if(d.gd&&d.gd.tradeable===false)return'';return`<div class="li" style="flex-wrap:wrap"><img src="${icon(s.id)}" alt=""><span>${esc(d.n)}${s.n>1?' ×'+s.n:''}<br><small class="muted">worth ${d.v||0} coins</small><br>${prices.hint(s.id)}</span><span style="flex:1 1 100%;display:flex;gap:6px;align-items:center;justify-content:flex-end"><small class="muted">Qty</small><input type="number" min="1" max="${s.n}" value="${typed['lq'+sl]??s.n}" id="lq${sl}" style="width:56px" aria-label="How many to list"><small class="muted">Coins each</small><input type="number" min="1" value="${typed['lp'+sl]??Math.max(1,d.v||1)}" id="lp${sl}" style="width:76px" aria-label="Price per item in coins"><button data-llist="${sl}">List</button></span></div>`}).join('');
  dialog(`<h2>The Exchange — the board</h2>${prices.html()}<p class="muted">Players sell to players here, and the Exchange keeps ${taxText()} of every sale.${charterUI.on?` You have ${charterUI.state.listingSlots} places on the board. A Royal Writ pays a 10% wax seal in place of the usual share.`:''}${arrivalNote(`You have ${LISTING_SLOTS.fresh} places on the board and cannot list raw goods, bars or cooked fish.`)} Listed items are held by the Exchange until they sell or you take them down; sale coins wait here for you to collect. You carry ${myCoins()} coins.</p>${st.pending>0?`<div class="row" style="margin-top:0"><b style="color:var(--ink2)">${st.pending} coins from your sales are waiting.</b><button data-lcollect="1" class="sel">Collect</button></div>`:''}<div class="bcols"><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">For sale</b></div><div class="list">${buyRows||'<p class="muted">Nothing is listed right now.</p>'}</div><div class="row"><b style="color:var(--ink2)">Your listings</b></div><div class="list">${mineRows||'<p class="muted">You have nothing listed.</p>'}</div></div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Sell from your pack</b></div><div class="list">${sellRows||'<p class="muted">Nothing to sell.</p>'}</div></div></div>`,()=>{
  box.querySelectorAll('[data-lbuy]').forEach(b=>b.onclick=()=>NET.market('buy',{id:+b.dataset.lbuy,qty:+b.dataset.q}));
  box.querySelectorAll('[data-lcancel]').forEach(b=>b.onclick=()=>NET.market('cancel',{id:+b.dataset.lcancel}));
  box.querySelectorAll('[data-lcollect]').forEach(b=>b.onclick=()=>NET.market('collect'));
  box.querySelectorAll('[data-llist]').forEach(b=>b.onclick=()=>{const sl=+b.dataset.llist;const s=S.inv[sl];if(!s)return;const q=Math.max(1,Math.min(s.n,Math.floor(+box.querySelector('#lq'+sl).value)||1));const pr=Math.max(1,Math.floor(+box.querySelector('#lp'+sl).value)||1);NET.market('list',{slot:sl,qty:q,price:pr})});prices.bind()},true)}
/* Server-judged achievements and renown while online (the server pays the rewards). */
let srvAch=null,srvFavour=0;
const FAVOUR_NOTE='Favour swaps a task you do not want. It is not Renown, which only quests give.';
function openShopOnline(){if(!shopState)return;if(ctx!=='shopon')prices.close();ctx='shopon';const st=shopState;const hint=k=>st.quote?'<br>'+prices.hint(k):'';
  const sellRows=S.inv.map((s,sl)=>{if(!s||s.id==='coins')return'';ensureItem(s.id);const d=I[s.id];if(d.gd&&d.gd.tradeable===false)return'';const q=st.quote&&st.quote.sell[s.id+':'+s.n];if(st.quote&&!q)return'';const price=q?q[0]:Math.max(1,Math.floor((d.v||0)*st.buyRate));return`<div class="li"><img src="${icon(s.id)}" alt=""><span>${esc(d.n)}${s.n>1?' ×'+s.n:''}<br><small class="muted">sells for ${price} coin${price===1?'':'s'}${q&&s.n>1?(s.n>10000?', 10000 for ':', all for ')+q[1]:''}</small>${hint(s.id)}</span><button data-sell="${sl}">Sell 1</button>${s.n>1?`<button data-sellall="${sl}">Sell all</button>`:''}</div>`}).join('');
  const n=v=>v.toLocaleString('en-GB');
  const purse=st.purse?`<p class="muted">${st.purse.share===1?`Merchants will pay you full price for ${n(st.purse.left)} more coins of goods today.`:`<b>You have sold a great deal today, so merchants now pay ${Math.round(st.purse.share*100)}% of the price.</b>`} Full price returns at midnight UTC, and the amount grows with your total level. Selling to other players on the board is not limited.</p>`:'';
  const realm=(st.patron?`<div class="row"><b style="color:var(--ink2)">Gifts to the realm</b><span class="muted">${st.patron.rank?esc(st.patron.rank)+' · ':''}${n(st.patron.given)} given, next rank at ${n(st.patron.next)}</span></div><div class="row"><input id="giftCoins" type="number" min="1000" step="1000" value="1000" aria-label="Coins to give" style="width:9em"><button data-give="1">Give coins</button></div>`:'')+(st.hone?`<div class="row"><b style="color:var(--ink2)">The cutler</b><span class="muted">${st.hone.minutes?`Your edge holds for ${st.hone.minutes} more minutes.`:'+5% damage against creatures for an hour.'}</span>${st.hone.minutes?'':`<button data-hone="1">Hone for ${n(st.hone.cost)}</button>`}</div>`:'');
  dialog(`<h2>${esc(st.name)}</h2>${st.quote?prices.html():''}${purse}<p class="muted">You carry ${myCoins()} coins. ${st.quote?`Prices move with every unit traded. The Exchange keeps ${taxText()} of every sale.${arrivalNote('The brokers will not buy your raw goods, bars or cooked fish yet.')}`:`The shop buys at ${Math.round(st.buyRate*100)}% of an item's worth.`}</p><div class="bcols"><div class="list">${st.stock.map(([k,price])=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}<br><small class="muted">${price} coins${st.quote&&st.quote.buy10[k]?', ten for '+st.quote.buy10[k]:''}</small>${hint(k)}</span><button data-buy="${k}" data-price="${price}">Buy 1</button><button data-buy10="${k}" data-price="${price}">Buy 10</button></div>`}).join('')}</div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b></div><div class="list">${sellRows||'<p class="muted">Nothing to sell.</p>'}</div></div></div>${realm}`,()=>{
  box.querySelectorAll('[data-give]').forEach(b=>b.onclick=()=>{const c=Math.floor(+box.querySelector('#giftCoins').value);if(c>=1000)NET.shop('give',{coins:c});else msg('Gifts start at 1,000 coins.','bad')});
  box.querySelectorAll('[data-hone]').forEach(b=>b.onclick=()=>NET.shop('hone',{}));
  box.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>NET.shop('buy',{item:b.dataset.buy,qty:1}));
  box.querySelectorAll('[data-buy10]').forEach(b=>b.onclick=()=>NET.shop('buy',{item:b.dataset.buy10,qty:10}));
  box.querySelectorAll('[data-sell]').forEach(b=>b.onclick=()=>NET.shop('sell',{slot:+b.dataset.sell,qty:1}));
  box.querySelectorAll('[data-sellall]').forEach(b=>b.onclick=()=>{const s=S.inv[+b.dataset.sellall];if(s)NET.shop('sell',{slot:+b.dataset.sellall,qty:Math.min(s.n,10000)})});if(st.quote)prices.bind()},true)}
function openAnvil(){if(NET.online)return openStation('anvil');dialog(`<h2>Anvil</h2><p class="muted">Smithing ${L('smithing')}. Bars: ${count('rust_bar')} rustite, ${count('grey_bar')} greystone.</p><div class="list">${SMITH.map(([k,bar,n,req],i)=>`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}<br><small class="muted">${n} ${I[bar].n.toLowerCase()}s · level ${req}</small></span><button data-sm="${i}">Forge</button></div>`).join('')}</div>`,()=>{
  box.querySelectorAll('[data-sm]').forEach(b=>b.onclick=()=>{const[k,bar,n,req,x]=SMITH[+b.dataset.sm];if(L('smithing')<req)return msg(`You need Smithing ${req}.`,'bad');if(count(bar)<n)return msg(`You need ${n} ${I[bar].n.toLowerCase()}s.`,'bad');remove(bar,n);add(k);xp('smithing',x);E('forge_'+k);msg(`You hammer out a ${I[k].n.toLowerCase()}.`,'good');openAnvil()})})}
/* Online crafting dialogs. The server still checks the station, tool, level and materials. */
let stationTab=null,stationKind=null,furnaceAt=0;
/* with a mould in the pack, a furnace asks whether to cast or to smelt */
const hasMould=()=>count('neck_mould')>0||count('ring_mould')>0||GD.recipes.some(r=>r.key.startsWith('recharge_')&&count(r.inputs[0].item)>0); /* a dull piece in the pack wants the furnace's list too */
const TOOL_ITEM={tongs:'tongs',sickle:'sickle',hammer:'hammer',tinderbox:'tinderbox',knife:'fletching_knife',needle:'needle',chisel:'chisel',neck_mould:'neck_mould',ring_mould:'ring_mould'};
const TOOL_N={tongs:'forge tongs',sickle:'farming sickle',hammer:'hammer',tinderbox:'tinderbox',knife:'fletching knife',needle:'needle and thread',chisel:'chisel',neck_mould:'necklace mould',ring_mould:'ring mould'};
function recipeReady(r){return L(r.skill)>=r.level&&r.inputs.every(x=>count(x.item)>=x.qty)&&(!r.tool||hasTool(TOOL_ITEM[r.tool]))}
function recipeRow(r){const out=r.output?ensureItem(r.output.item):null,ready=recipeReady(r);
  const inputs=r.inputs.map(x=>`${count(x.item)}/${x.qty} ${esc(ensureItem(x.item).n.toLowerCase())}`).join(', ');
  return`<div class="li"><img src="${icon(r.output?r.output.item:r.inputs[0].item)}" alt=""><span><b>${r.key.startsWith('recharge_')?'Recharge ':''}${esc(out?out.n:'Light a fire')}</b>${r.output&&r.output.qty>1?' ×'+r.output.qty:''}<br><small class="muted">${inputs} · ${SKN[r.skill]} ${r.level} (you ${L(r.skill)})${r.tool?' · '+TOOL_N[r.tool]:''} · ${r.xp} xp</small></span><button data-make="${r.key}" ${ready?'':'disabled'}>${r.key.startsWith('recharge_')?'Recharge':'Make'}</button></div>`}
function bindRecipes(){box.querySelectorAll('[data-make]').forEach(b=>b.onclick=()=>{if(!NET.online)return msg('That is available when playing online.','bad');SFX.craft();NET.make(b.dataset.make)})}
/* a tool a finished quest put on the belt: its recipes are made from the pack like any other */
function onBelt(key){const u=unlockMap.get(key);return u?.kind==='belt'&&deedsUI.done(u.deed)}
function openPackCraft(itemKey){const recipes=GD.recipes.filter(r=>(r.station==='pack'||r.station==='hearth'||r.station==='loom'&&wornEffect('loomless')||onBelt(r.station))&&r.inputs.some(x=>x.item===itemKey)).sort((a,b)=>a.level-b.level||a.key.localeCompare(b.key));
  ctx='packcraft:'+itemKey;const skills=new Set(recipes.map(r=>r.skill));
  const title=skills.has('cooking')?'Cooking and fire':skills.has('firemaking')?'Fire and craft':skills.has('draughtcraft')?'Draughtcraft':skills.has('fletching')&&!skills.has('crafting')?'Fletching':skills.has('crafting')&&!skills.has('fletching')?'Crafting':'Crafting and fletching';
  dialog(`<h2>${title}</h2><p class="muted">Using ${esc(ensureItem(itemKey).n.toLowerCase())}. Each asks for its skill, its tool and every ingredient.${recipes.some(r=>r.station==='hearth')?' Dishes and fire work want a range or a lit fire at your side.':''}</p><div class="list">${recipes.map(recipeRow).join('')||'<p class="muted">Nothing can be made from that here.</p>'}</div>`,bindRecipes,true)}
function openStation(kind,shrineKind){stationKind=shrineKind||null;ctx='station:'+kind+(shrineKind?':'+shrineKind:'');
  let title='',intro='',recipes=[],tabs='';
  if(kind==='anvil'){title='Anvil';recipes=GD.recipes.filter(r=>r.station==='anvil');
    const whip=r=>ensureItem(r.output.item).look?.family==='whip';
    const bars=new Set(GD.items.map(i=>i.key)),metalOf=r=>{const m=ensureItem(r.output.item).look?.material;return JEWEL_ART[r.output.item]?'wares':!WARE_ART[r.output.item]&&m&&bars.has(m+'_bar')?m:WARE_ART[r.output.item]?'wares':'tools'};
    const metals=[...new Map(recipes.filter(r=>!whip(r)&&!['tools','wares'].includes(metalOf(r))).map(r=>[metalOf(r),ensureItem(r.output.item).look.tier])).entries()].sort((a,b)=>a[1]-b[1]).map(([m])=>m);
    for(const extra of ['tools','wares'])if(recipes.some(r=>!whip(r)&&metalOf(r)===extra))metals.push(extra);
    if(stationTab!=='whips'&&!metals.includes(stationTab))stationTab=metals.find(m=>count(m+'_bar')>0)||metals[0];
    tabs=`<div class="btabs">${[...metals,'whips'].map(m=>`<button data-stab="${m}" class="${stationTab===m?'sel':''}">${m==='whips'?'Whips':m==='tools'?'Tools':m==='wares'?'Wares':esc(ensureItem(m+'_bar').n.replace(/ bar$/,''))}</button>`).join('')}</div>`;
    recipes=recipes.filter(r=>stationTab==='whips'?whip(r):!whip(r)&&metalOf(r)===stationTab);
    intro=stationTab==='whips'?`Smithing ${L('smithing')}. A whip takes its component, bars, logs, cloth and orbs.`:stationTab==='wares'?`Smithing ${L('smithing')}. Fittings, work clothes and other hearthwares.`:stationTab==='tools'?`Smithing ${L('smithing')}. Spare tools, to use or to sell. Your toolbelt already holds one of each.`:`Smithing ${L('smithing')}. You carry ${count(stationTab+'_bar')} ${esc(ensureItem(stationTab+'_bar').n.toLowerCase())}s.`}
  else if(kind==='loom'){title='Loom';recipes=GD.recipes.filter(r=>r.station==='loom');intro=`Crafting ${L('crafting')}. Two threads weave into one cloth.`}
  else if(unlockMap.has(kind)){const u=unlockMap.get(kind);title=u.label;recipes=GD.recipes.filter(r=>r.station===kind);intro=`${SKN[u.skill]||u.skill} ${L(u.skill)}. ${u.text.split(': ')[1]?.replace(/^./,c=>c.toUpperCase())||''}.`}
  else if(kind==='furnace'){title='Furnace';recipes=GD.recipes.filter(r=>r.station==='furnace'&&(r.tool?.endsWith('_mould')&&count(r.tool)>0||r.key.startsWith('recharge_')&&count(r.inputs[0].item)>0));intro=`Crafting ${L('crafting')}. Necklaces and rings are cast in a mould, and dull pieces are recharged here (with a chisel).`}
  else if(kind==='altar'){title='Arcane altar';recipes=GD.recipes.filter(r=>r.station==='altar');intro=`Magic ${L('magic')}. Socket an elemental orb into a basic staff, split astral shards or inscribe a sigil.`}
  else if(kind==='shrine'){const el=shrineKind||'fire';title=el[0].toUpperCase()+el.slice(1)+' shrine';recipes=GD.recipes.filter(r=>r.station==='shrine'&&r.shrine===el);intro=`Magic ${L('magic')}. Charge a blank orb with ${el}.`}
  recipes.sort((a,b)=>a.level-b.level||a.key.localeCompare(b.key));
  const extra=kind==='furnace'?`<div class="list"><div class="li"><span><b>Smelt ore</b><br><small class="muted">Turn the ore in your pack into bars, as usual.</small></span><button data-smelt="1">Smelt</button></div></div>`:kind==='altar'?`<div class="list"><div class="li"><span><b>Arcane emporium</b><br><small class="muted">The arcanist here sells blank and elemental orbs.</small></span><button data-emporium="1">Trade</button></div></div>`:'';
  dialog(`<h2>${title}</h2><p class="muted">${intro}</p>${kind==='anvil'&&NET.online?repairRows():''}${tabs}${kind==='furnace'?extra:''}<div class="list">${recipes.map(recipeRow).join('')||'<p class="muted">Nothing to make here.</p>'}</div>${kind==='furnace'?'':extra}`,()=>{
    bindRecipes();box.querySelectorAll('[data-stab]').forEach(b=>b.onclick=()=>{stationTab=b.dataset.stab;openStation(kind,shrineKind)});box.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{b.disabled=true;SFX.craft();NET.care('repair',b.dataset.fix)});box.querySelectorAll('[data-smelt]').forEach(b=>b.onclick=()=>{closeDlg();NET.interact(furnaceAt)});box.querySelectorAll('[data-emporium]').forEach(b=>b.onclick=()=>NET.shop('open',{shop:'arcane_emporium'}))},true)}

/* online the server holds the story, so Mabry answers from what it last said, not from the offline copy */
function elderOnline(){const s=srvQuests&&srvQuests.story;
  if(!s||s.court||/^Prologue/.test(s.chapter))return 'Ah, a new face. Wren will show you the ropes first; come and find me when she is done with you.';
  if(s.done)return 'The hearth burns warm again, thanks to you. Still, I keep losing names I have known all my life, and I do not care for it. Keep your ears open out there.';
  return 'Still at it? Good. Sit a moment, if your legs will let you.'}
/* Things to ask about (topics.js): the answers are written, so this only picks which are open and shows one. */
function askContext(o){const s=srvQuests&&srvQuests.story,chapter=+(s?.chapter.match(/^Chapter (\d)/)?.[1]??1),ctx={chapter,done:!!s?.done,next:s&&!s.done?s.text:'',quests:questsDone,reeve:S_TOWN.name,captain:S_CITY.name,warden:wd()};
  if(o){const here=SETT.find(x=>x.name===o.home)||START,city=here.type==='city'?here:SETT.filter(x=>x.type==='city').sort((a,b)=>Math.hypot(a.x-here.x,a.y-here.y)-Math.hypot(b.x-here.x,b.y-here.y))[0];Object.assign(ctx,{town:here.name,city:city.name,way:dirFrom(here,city)})}
  return ctx}
const askHtml=(list,open)=>`<h3 style="margin:12px 0 4px;color:var(--brass)">Ask about</h3><div class="row" style="flex-wrap:wrap">${list.map(t=>`<button data-ask="${t.key}"${t.key===open?' class="sel"':''}>${esc(t.title)}</button>`).join('')}</div>${list.filter(t=>t.key===open).map(t=>`<p>${esc(t.answer)}</p>`).join('')}`;
function elderTalk(open){const list=topicsFor('elder',askContext());dialog(`<h2>Elder Mabry</h2><p>${esc(elderOnline())}</p>${askHtml(list,open)}`,()=>box.querySelectorAll('[data-ask]').forEach(b=>b.onclick=()=>elderTalk(b.dataset.ask)))}
function openElder(){if(NET.online)return elderTalk();const q=S.q;let t='',btn='';
  if(q.supper===0)t="Ah, a new face. Wren will show you the ropes first; come back when she sends you.";
  else if(q.supper===1){if(count('pike')>=3&&count('pine')>=5){t='Is that pike I smell? Wonderful!';btn='<button id="qa" class="sel">Hand them over</button>'}else t=`Pike live in the deeper rivers and lakes away from the village. You need Fishing 7, Cooking 7 and a fishing rod. So far you carry ${count('pike')}/3 pike and ${count('pine')}/5 pine logs.`}
  else if(q.ember===0)t=count('letter')?`Please, carry my letter to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}, to the ${dirFrom(START,S_TOWN)}.`:'Be safe out on the roads, friend.';
  else if(q.ember===1){if(count('ember')){t='The ember! Let me set it back in our hearth, and fold what heat is left into a blade for you.';btn='<button id="qa" class="sel">Give the ember</button>'}else t=`The Warden waits in Warden's Hollow, far to the ${wd()}. Bring food and the best armour you can make.`}
  else t='The hearth burns warm again, thanks to you. Wyrdmere is wide, friend. Go and see it.';
  dialog(`<h2>Elder Mabry</h2><p>${t}</p><div class="row">${btn}</div>`,()=>{const b=$('qa');if(b)b.onclick=()=>{
    if(q.supper===1){remove('pike',3);remove('pine',5);q.supper=2;add('coins',300);xp('cooking',400);xp('firemaking',300);msg("Mabry's Supper complete! 300 coins.",'lv')}
    else if(q.ember===1){remove('ember');q.ember=2;if(!add('ember_blade'))bankAdd('ember_blade',1);xp('attack',1500);xp('strength',1500);lightHearth();S.renown+=10;banner('The Hearth Burns','Story complete',1);msg('The hearth of Hollowmere roars back to life! You receive the Wardenfire blade and 10 Favour.','lv')}
    openElder()}})}
let tip=0;const TIPS=['Ash trees grow all round Hollowmere. Oaks stand further out, once your Woodcutting is up to them.','Light logs from your pack, then tap the fire to cook raw fish. A smithy range burns less food.',`A small tin quarry lies just ${QUARRY?dirName(...QUARRY):'outside'} of the village. Smelt ore at the furnace, then forge tools and gear at the anvil.`,'Forge a better hatchet or pickaxe and add it to your belt. Better tools work much faster.','Mudlings lurk close to the village. Thornwolves and cave grubs roam further out, and they bite back.','Roads link every village, town and city. Open the Map tab to find your way. Cities have banks, shops and smithies.','Elder Mabry lives here in Hollowmere and needs a hand.'];
const NPC_SAYS={ferrywoman:'"Out is paid for. Back is paid for. Do not ask me who paid."',chandler:'"Stand in my light, would you. There. Better."',bellman:'"All is well. I have to say it. It is the job."',limner:'"Fifty boards. I will get one to hold if it kills me, and out here it might not."',orrin:'"Lost the leg. Kept the grudge."',nameless:'"You did not see me. Do it again tomorrow."',widow:'"I sleep in the chair now. Away from the floor."',gammer:'"Ask me anything but names. Those keep slipping."',loomwife:'"My grandmother never wasted a thread. Or a word."',seamstress:'"Quickly. The master counts."',clerk:'"I only keep the books. God help me, I keep them well."',keeperwidow:'"The bees knew before I did."',falconheir:'"I have his glove. It does not fit yet."',turnedpoacher:'"Keep your back to a wall when you talk to me. I do."',mourner:'"I leave a lamp in the window. I am not sure any more who for."',forager:'"If it glows, leave it. If it hums, run."',engineer:'"Stand well back. No, further."',powderman:'"No pipes. No lamps. No sneezing."',carter:'"I do not drive at night now. Or listen."',scout:'"I count birds. When they stop, I leave."',apothecary:'"Do not touch that. Or that."',herbalist:'"Smell it first. Then decide if you want to live."',bogwife:'"The bog keeps everything. That is why I still visit."',salter:'"Salt, smoke and no questions."',steelman:'"Every sword here had an owner. Had."',rookkeeper:'"They remember faces. Be polite."',potter:'"Wet hands, sharp eyes."',burner:'"If I stop coughing, fetch someone."',ostler:'"Hear that? No? Neither do the horses, and they are gone."',weaver:'"I do not need eyes to know you are fidgeting."',boatman:'"The river gives back most of what it takes. Most."',crofter:'"Seed is the only money that grows. Do not tell the Reeve."',watchman:'"Seen nothing all night. I am paid to say that."',slagger:'"Iron remembers every blow. So do I."',orchardman:'"The fruit is sweetest off the trees nearest the old gibbet. I never ask why."',trapper:'"Check your knots. Then check what is in them."',smuggler:'"We have never met. Lovely to see you again."',sawyer:'"Count your fingers in, count them out."',miller:'"Everything in this town goes through my stones sooner or later."',courier:'"Keep walking. Standing still is how you get remembered."',tanner:'"You get used to the smell. Your family will not."',fletcher:'"An arrow that flies crooked has killed more archers than any enemy."',spinner:'"Mind the thread. It is the only thing in this house that still holds."',shepherd:'"Count them at dusk. Count them again at dawn. Do not ask why the numbers differ."',mason:'"Stone is patient. So am I, up to a point."'};
function everyday(o){if(NET.online&&o.home===COURTYARD.name)return NET.talk(o.k,o.home);if(o.k==='inn')return openInn(o);if(o.k==='smith'||o.k==='reeve'||o.k==='captain')return openGeneric(o);if(o.k==='banker')openBank();else if(o.k==='broker'){msg('"The Exchange floor trades while you are online — but your bank is right here."');openBank()}else if(o.k==='trader')openShop();else if(NPC_SAYS[o.k])dialog(`<h2>${esc(npcName(o))}</h2><p>${NPC_SAYS[o.k]}</p>`);else if(o.k==='elder')openElder();else if(o.k==='villager')openVillager(o);else openWren()}
function openVillager(o){const here=SETT.find(s=>s.name===o.home)||START,others=SETT.filter(s=>s!==here).sort((a,b)=>Math.hypot(a.x-here.x,a.y-here.y)-Math.hypot(b.x-here.x,b.y-here.y));const t=others[(o.name.length)%3]||others[0],big=SETT.filter(s=>s.type==='city').sort((a,b)=>Math.hypot(a.x-here.x,a.y-here.y)-Math.hypot(b.x-here.x,b.y-here.y))[0];
  const lines=[`Welcome to ${here.name}. Follow the road ${dirFrom(here,t)} and you'll reach ${t.name}.`,`If you need a bank, the nearest city is ${big.name}, to the ${dirFrom(here,big)}.`,'Keep to the roads after dark. The wolves stay off the cobbles.','Oak burns longer than ash, and a smith can always use iron.','I once saw a fish shoal swim right out from under a fisherman\'s net.'];
  dialog(`<h2>${esc(o.name)}</h2><p>${esc(lines[(o.name.charCodeAt(0)+tickN)%lines.length])}</p>`)}
function dirFrom(a,b){const ang=Math.atan2(b.y-a.y,b.x-a.x),i=((Math.round(ang/(Math.PI/4))%8)+8)%8;return['east','south-east','south','south-west','west','north-west','north','north-east'][i]}
/* the skill guide is its own module (skill-guide.js); this is all it needs to know of the game */
const skillGuideHost={GD,world:WG,view:$('view'),icon:k=>icon(k),sigil:sigilSVG,spawns:[],legacy:{TREE,ROCK,SPOT,tools:()=>S.tools},
  state:()=>{const online=NET.online||offlineMons;return{online,who:online?'on:'+myName:'off',xp:S.sk,inv:S.inv,eq:S.eq8,bank:S.bank,belt:NET.online?beltUI.items():[],style:S.style,pos:[P.x,P.y],ready:!$('login').classList.contains('open')&&!$('load')}},
  showOnMap(x,y,label){document.querySelector('#tabs [data-t=map]').click();worldMap.show(x,y,label)}};
for(let n=0;n<SPAWNS.at.length;n+=3)skillGuideHost.spawns.push({kind:SPAWNS.kinds[SPAWNS.at[n]],x:SPAWNS.at[n+1],y:SPAWNS.at[n+2]});
function openGuide(k){skillGuide.open(k)}
/* quests (deeds-ui.js): the journal tab, the conversations and the map pin */
/* what the server says this character may walk back to without the Magic level */
let travel={seen:[],until:0};
const travelFree=s=>L('magic')>=s.level||(NET.online&&deedsUI.renown()>=RENOWN_AT.waystones&&WAYSTONES.includes(s.name))||(NET.online&&wearsChronicle());
const travelRest=()=>Math.max(0,travel.until-Date.now());
const teleOk=s=>travelFree(s)||(NET.online&&travel.seen.includes(s.name)&&!travelRest());
const renownUI=makeRenown({esc,msg,online:()=>NET.online,renown:()=>deedsUI.renown(),send:a=>NET.renown(a),dialog:(h,bind)=>{dialog(h,()=>bind&&bind(box))},close:()=>closeDlg()});
const deedsUI=makeDeeds({gate:()=>renownUI.gate(),GD,esc,msg,online:()=>NET.online,level:k=>L(k),combat:()=>cmb(),skillName:k=>SKN[k]||k,npcName:o=>npcName(o),send:id=>NET.deed(id),
  carried:()=>[...S.inv.filter(Boolean).map(x=>[x.id,x.n]),...S.eq8.filter(Boolean).map(k=>[k,1])],belt:()=>NET.online?beltUI.items():[],
  dialog:(html,bind)=>dialog(html,bind&&(()=>bind(box))),close:()=>closeDlg(),rerender:()=>render(),where:()=>[P.x,P.y],locate:t=>deedPlace(t),pinned:(p,show)=>setPin(p,show),
  bank:()=>({at:nearObj(o=>o.t==='chest'||o.t==='pavilion'||(o.t==='npc'&&o.k==='banker'),P.x,P.y,200),label:'Your bank'}),
  bench:s=>({at:nearObj(o=>(BENCH[s]||[s]).includes(o.t),P.x,P.y,200),label:BENCH_NAME[s]||`The ${s.replaceAll('_',' ')}`,hint:''}),
  source:(item,qty)=>({label:GD.itemMap.get(item)?.name,...storyGoal.source(item,qty)}),train:(skill,have)=>storyGoal.train(skill,have)});
const BENCH={range_or_fire:['fire','range']},BENCH_NAME={anvil:'An anvil',furnace:'A furnace',range_or_fire:'A fire or range',loom:'A loom',altar:'An arcane altar'};
const wardenUI=makeWardenry({GD,esc,msg,icon:k=>icon(k),itemName:k=>ensureItem(k).n,level:k=>L(k),wearing:k=>S.eq8.includes(k),has:k=>S.eq8.includes(k)||S.inv.some(x=>x?.id===k)||S.bank.some(x=>x.id===k),online:()=>NET.online,send:(a,m,k)=>NET.warden(a,m,k),
  locate:t=>deedPlace(t),pin:(p,show)=>setPin(p,show),unpin:()=>{wardPin=null;setPin(deedPin)},needs:{state:(...a)=>deedsUI.needs.state(...a),spot:(...a)=>deedsUI.needs.spot(...a)},follow:go=>deedsUI.follow(go),
  dialog:(html,bind,id)=>{dialog(html,bind&&(()=>bind(box)));box.dataset.warden=id},showing:id=>dlg.classList.contains('open')&&box.dataset.warden===id,close:()=>closeDlg(),
  changed:()=>{track();if(tab==='quests'&&jTab==='warden')render()},portrait:(k,size)=>creaturePortrait(k,size)});
const charterUI=makeCharter({esc,msg,icon:k=>(ensureItem(k),icon(k)),count:k=>count(k),slotOf:k=>S.inv.findIndex(s=>s?.id===k),renown:()=>charterRenown,
  send:(a,sl,to)=>NET.writ(a,sl,to),pay:async product=>{location.assign(await NET.charterPay(product))},box:()=>box,dialog:(html,bind)=>{ctx='charter';dialog(html,bind&&(()=>bind(box)),true)},showing:()=>dlg.classList.contains('open')&&!!box.querySelector('.ch')});
let charterRenown=0;
const beasts=makeBeasts({warband:(a,o)=>NET.warband(a,o),THREE,scene:()=>scene,view:$('view'),esc,icon:k=>icon(k),itemName:k=>ensureItem(k).n,level:k=>L(k),count:k=>count(k),online:()=>NET.online,worn:e=>wornEffect(e),
  send:(a,o)=>NET.beast(a,o),ride:()=>padRef.fire('TOGGLE_MOUNT'),changed:()=>{if(tab==='quests'&&jTab==='beasts')render()},portrait:(k,size)=>creaturePortrait(k,size),creature:k=>creature(k,modelMat(),ghostMat()),height:(x,y)=>gh(x,y),
  monster:sid=>{const m=srvMons.get(sid);return m?{kind:m.k,x:m.x,y:m.y,dead:m.dead}:null},distance:m=>cheb(P.x,P.y,m.x,m.y),caught:sid=>{const m=srvMons.get(sid);if(m){marks.push({x:m.x,y:m.y,t:performance.now(),c:'#f0ad2e'})}}});
/* one creature, drawn once on its own dark ground for the Bounty Ledger */
function creaturePortrait(kind,size){const r=creature(kind,modelMat(),ghostMat()),s=new THREE.Scene(),target=new THREE.WebGLRenderTarget(size,size);
  target.texture.encoding=THREE.sRGBEncoding;s.add(r.g,new THREE.HemisphereLight(0xc4ccd8,0x4a3828,1.1));
  const key=new THREE.DirectionalLight(0xffe2bc,1.6);key.position.set(-.5,.8,.9);const rim=new THREE.DirectionalLight(0x8aa8d8,1.1);rim.position.set(.9,.4,-.5);s.add(key,rim);
  r.g.rotation.y=.55;r.g.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(r.g),c=b.getCenter(new THREE.Vector3()),d=b.getSize(new THREE.Vector3()),half=Math.max(d.x,d.y)*.55;
  const cam=new THREE.OrthographicCamera(-half,half,half,-half,.1,60);cam.position.set(c.x,c.y+2,c.z+10);cam.lookAt(c);
  const was=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),clear=renderer.getClearColor(new THREE.Color()),pix=new Uint8Array(size*size*4);
  renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(s,cam);renderer.readRenderTargetPixels(target,0,0,size,size,pix);
  renderer.setRenderTarget(was);renderer.setClearColor(clear,alpha);target.dispose();
  const cv=document.createElement('canvas');cv.width=cv.height=size;const g=cv.getContext('2d'),img=g.createImageData(size,size);
  for(let y=0;y<size;y++)img.data.set(pix.subarray((size-1-y)*size*4,(size-y)*size*4),y*size*4);g.putImageData(img,0,0);return cv.toDataURL()}
/* where a quest step happens: the person, or the nearest of the thing to the quest's own settlement */
function deedPlace(t){if(t.npc==='chronicler'&&sovereign)return[sovereign.door.x,sovereign.door.y];if(t.npc){const p=npcPos(t.npc,t.home);return p?[p[0],p[1]]:null}
  if(t.home===COURTYARD.name){const m=COURTYARD.marks;return t.monster?m.pen:t.node?m[t.node.startsWith('tin')?'rock':t.node.startsWith('minnow')?'pond':'tree']:m.guide}
  const s=SETT.find(x=>x.name===t.home);if(!s)return null;
  if(t.node){const i=t.node.lastIndexOf('_'),k=t.node.slice(0,i),type={rock:'rock',tree:'tree',shoal:'spot',pool:'spot',run:'spot',rift:'spot'}[t.node.slice(i+1)];
    for(const r of[60,140,320]){const at=nearObj(o=>o.t===type&&o.k===k,s.x,s.y,r);if(at)return at}return null}
  if(t.monster){let best=null,bd=1e9;for(let n=0;n<SPAWNS.at.length;n+=3){if(SPAWNS.kinds[SPAWNS.at[n]]!==t.monster)continue;const d=(SPAWNS.at[n+1]-s.x)**2+(SPAWNS.at[n+2]-s.y)**2;if(d<bd){bd=d;best=[SPAWNS.at[n+1],SPAWNS.at[n+2]]}}return best}
  return[s.x,s.y]}
/* a ring of ember light round the guide, while this character is still new */
let guideRing=null;
function makeGuideRing(){const[x,y]=COURTYARD.marks.guide,m=new THREE.MeshBasicMaterial({color:lin(0xffa830).multiplyScalar(2),transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),g=new THREE.Group();
  for(const[a,b]of[[.56,.6],[.86,.9],[1.2,1.23]])g.add(new THREE.Mesh(new THREE.RingGeometry(a,b,40).rotateX(-Math.PI/2),m));
  for(let k=0;k<8;k++){const q=new THREE.Mesh(new THREE.PlaneGeometry(.05,.22).rotateX(-Math.PI/2),m);q.position.set(Math.cos(k*Math.PI/4)*1.04,0,Math.sin(k*Math.PI/4)*1.04);q.rotation.y=Math.PI/2-k*Math.PI/4;g.add(q)}
  scene.add(g);return{g,x,y}}
function showGuideRing(on){if(!guideRing){if(!on)return;guideRing=makeGuideRing()}guideRing.g.visible=on;if(on)guideRing.g.position.set(guideRing.x+.5,gh(guideRing.x,guideRing.y)+.07,guideRing.y+.5)}
let deedPin=null,wardPin=null;
/* the quest pin and the contract pin stand side by side; each is put away on its own */
function setPin(p,show){if(p?.warden)wardPin=p;else deedPin=p;
  for(const[b,at]of[[beacon,deedPin],[wardBeacon,wardPin]]){b.visible=!!at;if(at)b.position.set(at.x+.5,gh(at.x,at.y),at.y+.5)}
  if(!p){const left=deedPin||wardPin;return left?worldMap.mark(left.x,left.y,left.label):worldMap.clear()}
  if(show){document.querySelector('#tabs [data-t=map]').click();worldMap.show(p.x,p.y,p.label)}else worldMap.mark(p.x,p.y,p.label)}
const worldMap=makeWorldMap({url:mapUrl,world:WG,where:()=>[P.x+.5,P.y+.5],target:()=>storyTgt,hidden:()=>streamer&&!!S.danger});
function mountMap(){if($('wmap'))worldMap.mount($('wmap'),{in:$('mzi'),out:$('mzo'),me:$('mme')})}
const bigMap=makeBigMap({map:worldMap,small:mountMap});
function openWren(){dialog(`<h2>Wren the Guide</h2><p>${TIPS[tip++%TIPS.length]}</p><div class="row"><button id="mt">Another tip</button></div>`,()=>{$('mt').onclick=openWren})}

/* ---------- progression: story, tasks, achievements, rares, discovery ---------- */
const PETS={mud:{n:'Mudpup',c:0x4a3420},thorn:{n:'Thornwhelp',c:0x7d8a8f},grub:{n:'Grublet',c:0xd8cfa6},bear:{n:'Duskcub',c:0x3a3028},cinder:{n:'Cindersprite',c:0x5a554e,glow:1},squirrel:{n:'Acorn the squirrel',c:0x9a5a2a},mole:{n:'Pebble the mole',c:0x3a3438},otter:{n:'Splash the otter',c:0x6a4a30}};
const RARE={mudling:[[1/300,'pet:mud'],[1/70,'gem']],thornwolf:[[1/400,'pet:thorn'],[1/80,'grey_dagger']],grub:[[1/300,'pet:grub'],[1/50,'grey_spear']],duskbear:[[1/250,'pet:bear'],[1/60,'dusk_axe']],warden:[[1/40,'pet:cinder'],[1/20,'ember_shield']],wc:[[1/1200,'pet:squirrel']],mine:[[1/1200,'pet:mole']],fish:[[1/1200,'pet:otter']]};
const CLOG=['pet:mud','pet:thorn','pet:grub','pet:bear','pet:cinder','pet:squirrel','pet:mole','pet:otter','grey_dagger','grey_spear','dusk_axe','ember_shield','gem'];
const clogName=k=>k.startsWith('pet:')?PETS[k.slice(4)].n:I[k].n;
S.story={i:0,c:0,seen:false};S.stats={};S.ach=[];S.clog={};S.pets=[];S.pet=null;S.renown=0;S.seenS=[];S.tasks=[];S.tasksDone=0;
function rollRare(key){for(const[p,it]of RARE[key]||[])if(Math.random()<p){
  if(it.startsWith('pet:')){const k=it.slice(4);S.clog[it]=(S.clog[it]||0)+1;if(!S.pets.includes(k)){S.pets.push(k);S.pet=k;banner(PETS[k].n,'Rare pet!',1);msg(`A small creature, ${PETS[k].n}, has decided to follow you home!`,'lv')}else msg(`You would have found another ${PETS[k].n}, but you already have one.`,'good')}
  else{S.clog[it]=(S.clog[it]||0)+1;if(add(it)){banner(I[it].n,'Rare drop!',1);msg(`Rare drop: ${I[it].n}!`,'lv')}else{bankAdd(it,1);msg(`Rare drop: ${I[it].n}! Your pack was full, so it was sent to your bank.`,'lv')}}
  E('rare');dirty=true}}
// event bus
function E(ev,n=1){S.stats[ev]=(S.stats[ev]||0)+n;storyEv(ev,n);taskEv(ev,n);checkAch()}
const totalLv=()=>SK.reduce((a,s)=>a+L(s[0]),0),maxLv=()=>Math.max(...SK.map(s=>L(s[0]))),st=k=>S.stats[k]||0,sumSt=p=>Object.keys(S.stats).filter(k=>k.startsWith(p)).reduce((a,k)=>a+S.stats[k],0);
const ACH=[['first_log',"A woodsman's start",'Chop your first log',()=>sumSt('log_')>=1,20],['first_kill','First blood','Defeat a monster',()=>st('kill')>=1,25],['fire10','Kindling','Light 10 fires',()=>st('fire')>=10,60],['fire100','Bonfire keeper','Light 100 fires',()=>st('fire')>=100,400],
  ['lv10','Apprentice','Reach level 10 in any skill',()=>maxLv()>=10,100],['lv20','Journeyman','Reach level 20 in any skill',()=>maxLv()>=20,300],['lv30','Expert','Reach level 30 in any skill',()=>maxLv()>=30,800],['lv50','Grandmaster','Reach level 50 in any skill',()=>maxLv()>=50,3000],
  ['tot100','Well rounded','Reach total level 100',()=>totalLv()>=100,400],['tot250','Pillar of the realm','Reach total level 250',()=>totalLv()>=250,1500],['tot500','Master of Wyrdmere','Reach total level 500 (every skill maxed)',()=>totalLv()>=500,10000],
  ['cmb20','Brawler','Reach combat level 20',()=>cmb()>=20,200],['cmb35','Champion','Reach combat level 35',()=>cmb()>=35,800],['kill100','Monster hunter','Defeat 100 monsters',()=>st('kill')>=100,500],['kill1000','Scourge of the wilds','Defeat 1,000 monsters',()=>st('kill')>=1000,4000],
  ['visit5','Wayfarer','Discover 5 settlements',()=>S.seenS.length>=5,200],['visit18','Cartographer','Discover all 18 settlements',()=>S.seenS.length>=SETT.length,2000],['cities','City lights','Visit all 3 cities',()=>SETT.filter(s=>s.type==='city').every(s=>S.seenS.includes(s.name)),600],
  ['rich','Well off','Own 10,000 coins',()=>count('coins')+(S.bank.find(b=>b.id==='coins')?.n||0)>=1e4,0],['dusk','Duskforged','Forge any duskiron item',()=>sumSt('forge_dusk')>=1,800],['gem10','Glimmer','Find 10 rough gems',()=>st('gem')>=10,300],
  ['pike50','Pike master','Cook 50 pike',()=>st('cook_pike')>=50,500],['warden','Ember bearer','Defeat the Stone Warden',()=>st('kill_warden')>=1,1000],['pet','Best friend','Find a pet',()=>S.pets.length>=1,500],
  ['task10','Reliable','Complete 10 tasks',()=>S.tasksDone>=10,300],['task50','Hero of the board','Complete 50 tasks',()=>S.tasksDone>=50,1500],['clog','Collector','Fill half of your collection log',()=>Object.keys(S.clog).length>=Math.ceil(CLOG.length/2),2000],['story','Hearth restored','Finish the story',()=>S.q.ember>=2,2500]];
function checkAch(){const srv=NET.online?new Set((GD.achievements||[]).map(a=>a.key)):null;for(const[k,n,,f,c]of ACH)if(!S.ach.includes(k)&&f()){if(srv&&srv.has(k))continue;S.ach.push(k);if(NET.online){banner(n,'Achievement unlocked',1);msg(`Achievement unlocked: ${n}!`,'lv')}else{S.renown+=2;if(c)add('coins',c)||bankAdd('coins',c);banner(n,'Achievement unlocked',1);msg(`Achievement unlocked: ${n}! +${c?c+' coins, ':''}2 Favour.`,'lv')}dirty=true}}
// task board
const TASKGEN=[()=>{const o=[['log_pine','Chop',`pine logs`,'woodcutting',1]];if(L('woodcutting')>=15)o.push(['log_ash','Chop','ashwood logs','woodcutting',15]);return o},
  ()=>{const o=[['ore_rust_ore','Mine','rustite ore','mining',1]];if(L('mining')>=15)o.push(['ore_grey_ore','Mine','greystone ore','mining',15]);if(L('mining')>=30)o.push(['ore_dusk_ore','Mine','duskiron ore','mining',30]);return o},
  ()=>{const o=[['fish_raw_minnow','Catch','minnows','fishing',1]];if(L('fishing')>=7)o.push(['fish_raw_pike','Catch','pike','fishing',7]);return o},
  ()=>{const o=[['cook_minnow','Cook','minnows','cooking',1],['fire','Light','fires','firemaking',1]];if(L('cooking')>=7)o.push(['cook_pike','Cook','pike','cooking',7]);return o},
  ()=>{const o=[['smelt_rust_bar','Smelt','rustite bars','smithing',1]];if(L('smithing')>=15)o.push(['smelt_grey_bar','Smelt','greystone bars','smithing',15]);if(L('smithing')>=30)o.push(['smelt_dusk_bar','Smelt','duskiron bars','smithing',30]);return o},
  ()=>{const c=cmb(),o=[];if(c<14)o.push(['kill_mudling','Defeat','mudlings',null,1]);if(c>=8)o.push(['kill_thornwolf','Defeat','thornwolves',null,12]);if(c>=18)o.push(['kill_grub','Defeat','cave grubs',null,21]);if(c>=28)o.push(['kill_duskbear','Defeat','duskbears',null,32]);return o}];
function newTask(avoid){let o;for(let k=0;k<20;k++){const g=TASKGEN[Math.floor(Math.random()*TASKGEN.length)]();o=g[Math.floor(Math.random()*g.length)];if(!avoid||!avoid.includes(o[0]))break}
  const[ev,verb,what,sk,lv]=o,n=sk?R(8,20):R(5,12);return{ev,t:`${verb} ${n} ${what}`,n,c:0,sk:sk||S.style,xp:Math.round(n*(12+lv*2.2)),coins:Math.round(n*(4+lv*1.5)),ren:1+(n>14?1:0)}}
function fillTasks(){if(NET.online)return;while(S.tasks.length<3)S.tasks.push(newTask(S.tasks.map(t=>t.ev)))}
function taskEv(ev,n){if(NET.online)return;for(const t of S.tasks)if(t.ev===ev&&t.c<t.n){t.c=Math.min(t.n,t.c+n);if(t.c>=t.n){S.tasksDone++;S.renown+=t.ren;add('coins',t.coins)||bankAdd('coins',t.coins);xp(t.sk,t.xp);banner(t.t,'Task complete',1);msg(`Task complete: ${t.t}! +${t.coins} coins, +${t.xp} ${SKN[t.sk]} xp, +${t.ren} Favour.`,'lv');S.tasks.splice(S.tasks.indexOf(t),1);fillTasks()}dirty=true;break}}
// story
const nearSett=type=>SETT.filter(s=>s.type===type).sort((a,b)=>Math.hypot(a.x-START.x,a.y-START.y)-Math.hypot(b.x-START.x,b.y-START.y))[0];
const S_TOWN=nearSett('town')||START,S_CITY=nearSett('city')||START;
function nearObj(pred,cx,cy,rad){let best=null,bd=1e9;for(let y=Math.max(0,cy-rad);y<Math.min(H,cy+rad);y++)for(let x=Math.max(0,cx-rad);x<Math.min(W,cx+rad);x++){const o=obj[id(x,y)];if(o&&pred(o)){const d=(x-cx)**2+(y-cy)**2;if(d<bd){bd=d;best=[x,y]}}}return best}
/* people live in settlements, so only their ground is searched */
/* Palehythe is no settlement, but its people have it for a home: they are looked for round the island's middle. */
const NPC_HOMES=[...SETT,{name:PALEHYTHE_NAME,x:PALEHYTHE.x0+(PALEHYTHE.w>>1),y:PALEHYTHE.y0+(PALEHYTHE.h>>1),r:PALEHYTHE.w>>1}];
const NPCP={};function npcPos(k,home){if(home===COURTYARD.name){const[x,y]=COURTYARD.marks.guide;return[x,y,obj[id(x,y)]]}
  if(!home&&NET.online){let best=null,bd=1e9;for(const s of NPC_HOMES){const at=npcPos(k,s.name);if(at){const d=(at[0]-P.x)**2+(at[1]-P.y)**2;if(d<bd){bd=d;best=at}}}return best}
  const key=k+'|'+(home||'');if(!(key in NPCP)){NPCP[key]=null;
  for(const s of NPC_HOMES){if(home&&s.name!==home)continue;const m=nearObj(o=>o.t==='npc'&&o.k===k&&(!home||o.home===home),s.x,s.y,s.r+4);if(m){NPCP[key]=[m[0],m[1],obj[id(m[0],m[1])]];break}}}return NPCP[key]}
const nameOf=(k,home)=>{const p=npcPos(k,home);return p?npcName(p[2]):'the '+k};
const SMITHY={furnace:nearObj(o=>o.t==='furnace',START.x,START.y,24),anvil:nearObj(o=>o.t==='anvil',START.x,START.y,24),range:nearObj(o=>o.t==='range',START.x,START.y,24)};
const nearP=(pred,r=50)=>nearObj(pred,P.x,P.y,r);
const nearMon=k=>{let b=null,bd=1e9;for(const m of NET.online?mons:spawned)if(!m.dead&&m.k===k){const d=(m.x-P.x)**2+(m.y-P.y)**2;if(d<bd){bd=d;b=[m.x,m.y]}}return b};
const elderAt=()=>npcPos('elder'),wd=()=>WARDEN?dirName(...WARDEN):'wilds';
const STORY=[
 {ch:'Prologue: A Cold Welcome',t:'Talk to Wren the Guide by the well',talk:'wren',say:()=>['Wren: There you are! The carter said a traveller was coming. Welcome to Hollowmere.','Wren: You will have heard the Ember Hearths are failing across Wyrdmere. Ours went cold a month ago, and the wild things grow bolder every night.',"Wren: If you mean to help, first learn to look after yourself. Here: a worn hatchet for your belt, a tinderbox and a small net. Every skill needs its tool.",'Wren: Chop some pine from the trees round the village. Follow the gold marker.'],act:()=>{S.tools.hatchet=Math.max(S.tools.hatchet,0);for(const k of['tinderbox','net'])if(!count(k))add(k)||bankAdd(k,1)}},
 {t:'Chop 3 pine logs',ev:'log_pine',n:3,to:()=>nearP(o=>o.t==='tree'&&(o.k==='ash'||o.k==='oak'))},
 {t:'Light a fire: tap the logs in your pack, then Light',ev:'fire',n:1},
 {t:'Catch 2 minnows',ev:'fish_raw_minnow',n:2,to:()=>nearP(o=>o.t==='spot'&&o.k==='minnow',70)},
 {t:'Cook a minnow on a fire or the smithy range',ev:'cook_minnow',n:1,to:()=>nearP(o=>o.t==='fire',15)||SMITHY.range},
 {t:'Ask Brannoc the Smith for a pickaxe and hammer',talk:'smith',say:()=>['Brannoc: Wren sent you? Good. A smith needs a miner, and a miner needs a pickaxe.','Brannoc: Take this worn pickaxe for your belt, and a hammer for the anvil. Mine some rustite at the quarry, smelt it in my furnace, and forge yourself a dagger.'],act:()=>{S.tools.pick=Math.max(S.tools.pick,0);if(!count('hammer'))add('hammer')||bankAdd('hammer',1)}},
 {t:'Mine 2 rustite ore at the quarry',ev:'ore_rust_ore',n:2,to:()=>QUARRY},
 {t:'Smelt a rustite bar at the smithy furnace',ev:'smelt_rust_bar',n:1,to:()=>SMITHY.furnace},
 {t:'Forge a rustite dagger at the anvil',ev:'forge_rust_dagger',n:1,to:()=>SMITHY.anvil},
 {t:'Wield your dagger from your pack',ev:'equip_w',n:1},
 {t:'Defeat a mudling outside the village',ev:'kill_mudling',n:1,to:()=>nearMon('mudling')},
 {t:'Report back to Wren',talk:'wren',say:()=>['Wren: Look at you! You can feed yourself, arm yourself and hold your own out there.','Wren: Take this hearthstone. Snap it whenever you are lost and it will carry you home to Hollowmere. Innkeepers trade more with those in favour.','Wren: Check the task board in your Journal for work that pays, and Elder Mabry has asked to see you. His house is in the south-east corner.'],act:()=>{add('hearthstone')||bankAdd('hearthstone',1);fillTasks()}},
 {ch:"Chapter 1: Mabry's Supper",t:'Speak to Elder Mabry',talk:'elder',say:()=>["Mabry: So you're the traveller Wren keeps talking about. Sit, sit.","Mabry: Since the hearth went cold nobody has the heart to cook properly. Bring an old man 3 cooked pike and 5 pine logs for his own fire, and we'll talk about the real trouble.",'Mabry: Pike live in the deeper rivers and lakes. You need Fishing 7, Cooking 7 and a fishing rod from the trader. Practise on minnows first.'],act:()=>{S.q.supper=Math.max(S.q.supper,1)}},
 {t:'Bring Mabry 3 cooked pike and 5 pine logs',cond:()=>S.q.supper>=2,to:()=>count('pike')>=3&&count('pine')>=5?elderAt():L('fishing')>=7?nearP(o=>o.t==='spot'&&o.k==='pike',80):nearP(o=>o.t==='spot'&&o.k==='minnow',70)},
 {ch:'Chapter 2: The Cold Hearth',t:'Ask Elder Mabry about the hearth',talk:'elder',say:()=>['Mabry: Now, the real trouble.',`Mabry: Our hearth went dark the night the Stone Warden woke in Warden's Hollow, far to the ${wd()}. It tore the ember from our hearth and carries it in its chest.`,`Mabry: You're not ready to face it, and I can't help you train. Take this letter to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}, to the ${dirFrom(START,S_TOWN)}. Follow the road.`],act:()=>{add('letter')||bankAdd('letter',1)}},
 {t:()=>`Deliver Mabry's letter to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}`,talk:'reeve',home:S_TOWN.name,say:()=>['The Reeve reads the letter slowly. "So Hollowmere has gone cold too."','"Thornwolves have stalked our roads since the hearths failed. Bring me 4 thornwolf pelts so I know you can handle yourself out there."','"Then I will send you to someone who can actually help."'],act:()=>remove('letter')},
 {t:'Collect 4 thornwolf pelts',have:['pelt',4],to:()=>nearMon('thornwolf')},
 {t:()=>`Bring the pelts to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}`,talk:'reeve',home:S_TOWN.name,say:()=>['"Four pelts! You will do. Here, for the road."',`"${nameOf('captain',S_CITY.name)} commands the guard in ${S_CITY.name}, to the ${dirFrom(S_TOWN,S_CITY)}. She has been hunting the Warden for weeks. Tell her I sent you."`],act:()=>{remove('pelt',4);add('coins',250)||bankAdd('coins',250);xp(S.style,400);S.renown+=3}},
 {ch:'Chapter 3: The Sunken Warden',t:()=>`Meet ${nameOf('captain',S_CITY.name)} in ${S_CITY.name}`,talk:'captain',home:S_CITY.name,say:()=>['"The Reeve sent you? Good. I need fighters, not farmers."',`"The Stone Warden squats inside a ring of boulders in Warden's Hollow, far to the ${wd()}. The ember in its chest is Hollowmere's."`,'"It hits hard. Train to combat level 25 at least, carry cooked pike, and wear greystone or better. Then take that ember back."'],act:()=>{S.q.ember=Math.max(S.q.ember,1)}},
 {t:"Defeat the Stone Warden and take back the ember",cond:()=>count('ember')>0||S.q.ember>=2,to:()=>WARDEN},
 {t:'Return the ember to Elder Mabry in Hollowmere',cond:()=>S.q.ember>=2,to:()=>elderAt()},
 {ch:'Epilogue: The Hearth Burns',t:'Hollowmere is warm again. Explore Wyrdmere, clear your task board and fill your collection log.',end:true}];
const ST=()=>STORY[S.story.i],stT=s=>typeof s.t==='function'?s.t():s.t;
let storyTgt=null;
function storyEv(ev,n){if(NET.online)return;const s=ST();if(s&&s.ev===ev){S.story.c+=n;if(S.story.c>=s.n)advance();dirty=true}}
function advance(){S.story.i=Math.min(STORY.length-1,S.story.i+1);S.story.c=0;const s=ST();if(s.ch)banner(s.ch,'New chapter',1);msg(`New objective: ${stT(s)}`,'lv');checkAch();dirty=true}
/* online the server says where the story is: the arrow follows that, not the offline copy of the story */
/* The story's arrow and hint online. Looked up again when the step, the pack or the place changes enough. */
const storyGoal=makeStoryGoal({GD,level:k=>L(k),skillName:k=>SKN[k]||k,carried:k=>count(k),banked:k=>S.bank.find(b=>b.id===k)?.n||0,
  hasTool:kind=>[...S.inv,...S.bank].map(x=>x?.id).concat(beltUI.items()).some(k=>k&&GD.itemMap.get(k)?.tool?.kind===kind),
  npc:k=>npcPos(k),thing:(...types)=>nearObj(o=>types.includes(o.t),P.x,P.y,60)||nearObj(o=>types.includes(o.t),START.x,START.y,60),
  node:key=>{const i=key.lastIndexOf('_'),k=key.slice(0,i),type={rock:'rock',tree:'tree',shoal:'spot',pool:'spot',run:'spot',rift:'spot'}[key.slice(i+1)];
    for(const r of[60,140,320]){const at=nearObj(o=>o.t===type&&o.k===k,P.x,P.y,r);if(at)return at}return null},
  spawn:key=>{if(key==='stone_warden'&&WARDEN)return WARDEN;let best=null,bd=1e9;for(let n=0;n<SPAWNS.at.length;n+=3){if(SPAWNS.kinds[SPAWNS.at[n]]!==key)continue;const d=(SPAWNS.at[n+1]-P.x)**2+(SPAWNS.at[n+2]-P.y)**2;if(d<bd){bd=d;best=[SPAWNS.at[n+1],SPAWNS.at[n+2]]}}return best},
  deepwild:key=>key==='stone_warden',
  placeName:at=>SETT.find(s=>Math.max(Math.abs(at[0]-s.x),Math.abs(at[1]-s.y))<=s.r+4)?.name});
let goalKey='',goalNow={at:null,hint:''};
function onlineGoal(){const q=srvQuests&&srvQuests.story;if(!q||q.done||q.court)return{at:q?.court?.at??null,hint:''};
  const step=GD.quests.find(x=>x.name===q.name)?.steps[q.past.length];
  const key=[q.past.length,P.x>>5,P.y>>5,L('fishing'),L('cooking'),S.inv.map(x=>x?x.id+x.n:'').join(),S.bank.length,beltUI.items().length].join('|');
  if(key!==goalKey){goalKey=key;goalNow=storyGoal(step)}return goalNow}
function storyTick(){deedsUI.tick();if(NET.online){const g=onlineGoal();storyTgt=g.at;const el=$('track').querySelector('.story-how');if(el&&el.textContent!==g.hint)track();return}const s=ST();if(!s||s.end){storyTgt=null;return}if((s.have&&count(s.have[0])>=s.have[1])||(s.cond&&s.cond()))return advance();
  storyTgt=s.to?s.to():s.talk?npcPos(s.talk,s.home):null}
function storyTalk(o){if(NET.online&&srvQuests)return false;const s=ST();if(!s||!s.talk||s.talk!==o.k||(s.home&&o.home!==s.home))return false;const lines=s.say();let i=0;
  const show=()=>dialog(`<h2>${esc(npcName(o))}</h2><p>${esc(lines[i])}</p><div class="row"><button id="nx" class="sel">${i<lines.length-1?'Continue':'Done'}</button></div>`,()=>{$('nx').onclick=()=>{if(++i<lines.length)show();else{closeDlg();s.act&&s.act();advance()}}});show();return true}
function lightHearth(){const h=nearObj(o=>o.t==='hearth'&&!o.lit,START.x,START.y,8);if(h)put(h[0],h[1],{t:'hearth',lit:true})}
function discover(z){if(S.seenS.includes(z.name))return;S.seenS.push(z.name);if(NET.online){E('visit');return}const b={village:120,town:300,city:700}[z.type];S.renown+=1;add('coins',b)||bankAdd('coins',b);msg(`Discovered ${z.name}! +${b} coins, +1 Favour.`,'lv');E('visit')}
let srvQuests=null,questsDone=0;
function srvTalk(o){const s=srvQuests&&srvQuests.story;if(!s||s.done||!(s.talk===o.k||(s.court&&o.k==='wren'))||(!s.court&&o.home===COURTYARD.name))return false;NET.talk(o.k,o.home);/* still short of what the story wants: they can be asked about their quests meanwhile */if(s.need&&s.need.some(n=>count(n.item)<n.qty)){const h=onlineGoal().hint;if(h)msg(`${h}.`);/* Mabry still has things to say: his topics open (see everyday) */return o.k!=='elder'&&!deedsUI.has(o)}if(s.lines&&s.lines.length)dialog(`<h2>${esc(npcName(o))}</h2>${s.lines.map(l=>`<p>${esc(l)}</p>`).join('')}`);return true}
function track(){const el=$('track');if(NET.online&&srvQuests){const court=!!srvQuests.story?.court;/* the fair's sleigh is not for anyone still in the courtyard */$('view').classList.toggle('arriving',court);const q=court?null:deedsUI.tracked(),ql=q?`<div class="tk t2 tq"><small>Quest · ${esc(q.name)}</small>${esc(q.text)}</div>`:'';const s=srvQuests.story,t0=court?null:srvQuests.tasks[0];el.innerHTML=`<div class="tk"><small>${esc(s?s.chapter||s.name:'')}</small><b>${esc(s?s.text:'')}${s&&s.n>1?` (${s.c}/${s.n})`:''}</b><em class="story-how">${esc(onlineGoal().hint)}</em></div>${t0?`<div class="tk t2"><small>Task board</small>${esc(t0.text)} <span>${t0.c}/${t0.n}</span><i style="width:${t0.c/t0.n*100}%"></i></div>`:''}`;el.insertAdjacentHTML('beforeend',ql+(court?'':wardenUI.line()));return}
  $('view').classList.remove('arriving');const s=ST();let ch='';for(let i=S.story.i;i>=0;i--)if(STORY[i].ch){ch=STORY[i].ch;break}
  const t0=S.tasks[0];el.innerHTML=`<div class="tk"><small>${esc(ch)}</small><b>${esc(stT(s))}${s.n?` (${S.story.c}/${s.n})`:s.have?` (${Math.min(count(s.have[0]),s.have[1])}/${s.have[1]})`:''}</b></div>${t0?`<div class="tk t2"><small>Task board</small>${esc(t0.t)} <span>${t0.c}/${t0.n}</span><i style="width:${t0.c/t0.n*100}%"></i></div>`:''}`}
/* On a phone the objective cards fold into one (the pinned quest, or else the story) with a button for the rest. */
{const view=$('view'),el=$('track'),more=document.createElement('button');more.id='objtoggle';more.type='button';
  const fold=()=>{const cards=[...el.querySelectorAll('.tk')],lead=el.querySelector('.tq')||cards[0],fair=$('fairhud'),n=cards.length-1+(fair&&fair.style.display!=='none'&&!view.classList.contains('arriving')?1:0),open=view.classList.contains('objopen');
    cards.forEach(c=>c.classList.toggle('lead',c===lead));more.hidden=n<1;const label=open?'▴ Less':`+${n} ▾`;if(more.textContent!==label)more.textContent=label;more.setAttribute('aria-expanded',String(open));more.setAttribute('aria-label',open?'Show one objective':`Show ${n} more objectives`);
    if(el.lastChild!==more)el.appendChild(more)};
  more.onclick=e=>{e.stopPropagation();view.classList.toggle('objopen');fold()};
  new MutationObserver(fold).observe(el,{childList:true});
  new MutationObserver(list=>{for(const m of list)for(const node of m.addedNodes)if(node.id==='fairhud'){new MutationObserver(fold).observe(node,{attributes:true,attributeFilter:['style']});fold()}}).observe(view,{childList:true})}
$('track').onclick=e=>{if(e.target.closest('.tw'))jTab='warden';if(e.target.closest('.tq')){jTab='quests';if(NET.online)NET.deed()}tab='quests';document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t==='quests'));render()};
let jTab='story';
const taleUI=makeTale({esc,online:()=>NET.online});
/* Whether the town crier leaves this character's name out; the server keeps it and says on joining. */
let crierQuiet=false;
/* Today's three errands, as the server last sent them. */
let srvErrands=null;
function errandsHtml(){if(!srvErrands?.list.length)return'';return'<h3 style="margin:10px 0 4px;color:var(--brass)">Today\'s day work</h3>'+srvErrands.list.map(e=>`<div class="li" style="${e.done?'opacity:.55':''}"><span><b>${e.done?'✓ ':''}${esc(e.title)}</b><br>${esc(e.story)}<br><small class="muted">${e.n} × ${esc(e.item)} to the innkeeper in ${esc(e.home)}${e.done?'':` · ${e.have}/${e.n} in your pack`} · ${e.coins} coins, ${e.xp} ${SKN[e.skill]||e.skill} xp, 1 Favour${e.ai?' · story written by AI':''}</small></span>${e.done?'':`<button data-errand="${e.slot}" style="min-height:44px">Hand in</button>`}</div>`).join('')+'<p class="muted">New work at midnight UTC.</p>'}
function journal(){const sub=`<div class="btabs">${[['story','Story'],['tale',taleUI.tab()],['quests','Quests'],['warden','Wardenry'],['beasts','Beasts'],['tasks','Tasks'],['ach','Achievements'],['clog','Collection']].map(([k,n])=>`<button data-j="${k}" class="${jTab===k?'sel':''}">${n}</button>`).join('')}</div>`;let h='';
  if(jTab==='quests'){h=deedsUI.html()+'<p class="muted">Renown comes only from quests, and opens the rewards below. It is not Favour, which tasks pay.</p>'+renownUI.html()}
  else if(jTab==='warden'){h=wardenUI.html()}
  else if(jTab==='beasts'){h=beasts.html()}
  else if(jTab==='tale'){h=taleUI.html()}
  else if(jTab==='story'){if(NET.online&&srvQuests&&srvQuests.story){const s=srvQuests.story;h=`<h3 style="margin:10px 0 4px;color:var(--brass)">${esc(s.name)}</h3>`+s.past.map(t=>`<div class="li" style="opacity:.55"><span>✓ ${esc(t)}</span></div>`).join('')+(s.done?`<div class="li"><span>✓ The story is complete.</span></div>`:`<h3 style="margin:10px 0 4px;color:var(--brass)">${esc(s.chapter)}</h3><div class="li"><span>▸ ${esc(s.text)}${s.n>1?` (${s.c}/${s.n})`:''}</span></div>`)}
    else{let ch='';h=STORY.slice(0,S.story.i+1).map((s,i)=>{const head=s.ch&&s.ch!==ch?(ch=s.ch,`<h3 style="margin:10px 0 4px;color:var(--brass)">${esc(s.ch)}</h3>`):'';return head+`<div class="li" style="${i<S.story.i?'opacity:.55':''}"><span>${i<S.story.i?'✓ ':'▸ '}${esc(stT(s))}</span></div>`}).join('')}}
  else if(jTab==='tasks'){if(NET.online&&srvQuests){h=errandsHtml()+`<h3 style="margin:14px 0 4px;color:var(--brass)">Task board</h3><p class="muted">Finish a task and a new one takes its place. Tasks pay coins, XP and Favour. ${FAVOUR_NOTE} Completed: ${srvQuests.tasksDone}. Favour: ${srvQuests.favour}.</p>`+srvQuests.tasks.map((t,i)=>`<div class="li"><span><b>${esc(t.text)}</b><br><small class="muted">${t.c}/${t.n} · ${t.coins} coins, ${t.xp} ${SKN[t.skill]||t.skill} xp, ${t.favour} Favour</small></span><button data-srvswap="${i}" title="Swap for another task">Swap</button></div>`).join('')+'<p class="muted">Swapping a task costs 1 Favour.</p>'}
    else{fillTasks();h=`<p class="muted">Finish a task and a new one takes its place. Tasks pay coins, XP and Favour. ${FAVOUR_NOTE} Completed: ${S.tasksDone}. Favour: ${S.renown}.</p>`+S.tasks.map((t,i)=>`<div class="li"><span><b>${esc(t.t)}</b><br><small class="muted">${t.c}/${t.n} · ${t.coins} coins, ${t.xp} ${SKN[t.sk]} xp, ${t.ren} Favour</small></span><button data-rr="${i}" title="Swap for another task">Swap</button></div>`).join('')+'<p class="muted">Swapping a task costs 1 Favour.</p>'}}
  else if(jTab==='ach'){if(NET.online&&srvAch)h=`<p class="muted">${srvAch.size} of ${GD.achievements.length} unlocked. Favour: ${srvFavour}. Judged and paid by the server.</p><p class="muted">${FAVOUR_NOTE}</p>`+GD.achievements.map(a=>`<div class="li" style="${srvAch.has(a.key)?'':'opacity:.5'}"><span><b>${srvAch.has(a.key)?'★ ':''}${esc(a.name)}</b><br><small class="muted">${esc(a.desc)}${a.coins?` · ${a.coins} coins`:''} · 2 Favour</small></span></div>`).join('');else h=`<p class="muted">${S.ach.length} of ${ACH.length} unlocked.</p>`+ACH.map(([k,n,d,,c])=>`<div class="li" style="${S.ach.includes(k)?'':'opacity:.5'}"><span><b>${S.ach.includes(k)?'★ ':''}${esc(n)}</b><br><small class="muted">${esc(d)}${c?` · ${c} coins`:''} · 2 Favour</small></span></div>`).join('')}
  else h=`<p class="muted">${Object.keys(S.clog).length} of ${CLOG.length} found. Rare drops and pets are logged here. Tap a pet to have it follow you.</p><div class="bgrid">${CLOG.map(k=>{const got=S.clog[k];return`<button class="slot" data-cl="${k}" title="${esc(clogName(k))}" style="${got?'':'opacity:.35;filter:grayscale(1)'}">${k.startsWith('pet:')?`<span style="width:60%;height:60%;border-radius:50%;background:#${PETS[k.slice(4)].c.toString(16).padStart(6,'0')};box-shadow:inset -4px -4px 0 #0004"></span>`:`<img src="${icon(k)}" alt="">`}${got?`<b>${got}</b>`:''}</button>`}).join('')}</div>`;
  panel.innerHTML=sub+h;panel.querySelectorAll('[data-j]').forEach(b=>b.onclick=()=>{jTab=b.dataset.j;if(jTab==='quests'&&NET.online)NET.deed();if(jTab==='tale'&&NET.online)NET.tale();if(jTab==='tasks'&&NET.online)NET.errands();render()});
  panel.querySelectorAll('[data-errand]').forEach(b=>b.onclick=()=>NET.errands(+b.dataset.errand,srvErrands.day));
  if(jTab==='quests'){deedsUI.bind(panel);renownUI.bind(panel)}
  if(jTab==='warden')wardenUI.bind(panel);
  if(jTab==='beasts')beasts.bind(panel);
  panel.querySelectorAll('[data-rr]').forEach(b=>b.onclick=()=>{if(S.renown<1)return msg('You need 1 Favour to swap a task.','bad');S.renown--;S.tasks.splice(+b.dataset.rr,1,newTask(S.tasks.map(t=>t.ev)));render()});
  panel.querySelectorAll('[data-srvswap]').forEach(b=>b.onclick=()=>{NET.taskswap(+b.dataset.srvswap)});
  panel.querySelectorAll('[data-cl]').forEach(b=>b.onclick=()=>{const k=b.dataset.cl;if(k.startsWith('pet:')&&S.pets.includes(k.slice(4))){S.pet=S.pet===k.slice(4)?null:k.slice(4);msg(S.pet?`${PETS[S.pet].n} follows you.`:'Your pet heads home.');render()}else msg(S.clog[k]?`${clogName(k)}: found ${S.clog[k]}.`:`${clogName(k)}: not found yet.`)})}
/* Online the server keeps the counter: it takes the coins or Favour and hands over what was bought (inn.ts). */
function openInnOnline(o){const price=k=>GD.shops.find(s=>s.key==='general_store').stock.find(s=>s.item===k).price;
  const R2=[['rest','Rest by the fire (full health)',`${INN.restCoins} coins`],['minnow','Buy a cooked minnow',`${price('minnow')} coins`],['pike','Buy a cooked pike',`${price('pike')} coins`],['hearthstone','Hearthstone (snap it to go home)',`${INN.hearthstoneFavour} Favour`],['tome','Tome of insight (XP in your lowest skill)',`${INN.tomeFavour} Favour`]];
  let open='';
  const draw=()=>dialog(`<h2>${esc(npcName(o))}</h2><p>Warm food, a fire and a bed. You have ${srvFavour} Favour and ${myCoins()} coins.</p><div class="list">${R2.map(([k,n,c])=>`<div class="li"><span>${n}</span><button data-inn="${k}">${c}</button></div>`).join('')}</div>${askHtml(topicsFor('inn',askContext(o)),open)}`,()=>{
    box.querySelectorAll('[data-ask]').forEach(b=>b.onclick=()=>{open=b.dataset.ask;draw();box.querySelector('[data-ask].sel')?.parentElement.nextElementSibling?.scrollIntoView({block:'nearest'})});
    box.querySelectorAll('[data-inn]').forEach(b=>b.onclick=()=>{NET.inn(b.dataset.inn);/* show the new purse once the server has answered */setTimeout(()=>{if(dlg.classList.contains('open')&&box.querySelector('[data-inn]'))draw()},900)})});
  draw()}
function openInn(o){if(NET.online)return openInnOnline(o);const R2=[['Rest by the fire (full health)',15,null,()=>{S.hp=maxHp();msg('You rest by the fire and feel restored.','good')}],['Buy a cooked minnow',8,null,()=>add('minnow')],['Buy a cooked pike',26,null,()=>add('pike')],['Hearthstone (return home)',0,4,()=>add('hearthstone')],['Tome of insight (XP in your lowest skill)',0,10,()=>{const k=SK.map(s=>s[0]).sort((a,b)=>S.sk[a]-S.sk[b])[0];xp(k,L(k)*80+200);msg(`You study the tome. ${SKN[k]} improves!`,'lv')}]];
  dialog(`<h2>${esc(npcName(o))}</h2><p>Warm food, a fire and a bed. Travellers in favour get the good stuff. You have ${S.renown} Favour and ${myCoins()} coins.</p><div class="list">${R2.map(([n,c,r],i)=>`<div class="li"><span>${n}</span><button data-inn="${i}">${r?r+' Favour':c+' coins'}</button></div>`).join('')}</div>`,()=>{
    box.querySelectorAll('[data-inn]').forEach(b=>b.onclick=()=>{const[n,c,r,f]=R2[+b.dataset.inn];if(r&&S.renown<r)return msg('You need more Favour.','bad');if(c&&count('coins')<c)return msg("You can't afford that.",'bad');if(!r&&c&&n.startsWith('Buy')&&!free())return msg('Your pack is full.','bad');if(r)S.renown-=r;if(c)remove('coins',c);f();dirty=true;openInn(o)})})}
function openGeneric(o){const L2={smith:['Brannoc: Tin takes one ore to the bar. Bronze wants tin and copper. Black steel is iron with two lumps of coal.','Brannoc: Better tools on your belt mean faster work. Forge a hatchet and pickaxe as soon as you can.'],reeve:['"Keep to the roads, traveller. The cobbles are safer than the woods."'],captain:['"The guard holds the walls. The wilds are your business."']}[o.k]||['They nod at you.'];
  dialog(`<h2>${esc(npcName(o))}</h2><p>${esc(L2[tickN%L2.length])}</p>`)}
const wearsChronicle=()=>(S.eq8[7]||'').startsWith('chronicle_cape');
/* the travel half of the Spells tab: Hollowmere first, then each place in the book's own order */
function travelSpells(){const tt=teleportTable(SETT).sort((a,b)=>(b.name===TRAVEL_HOME)-(a.name===TRAVEL_HOME));
  return{spells:tt.map((s,i)=>({id:'t'+i,attr:`data-tp="${esc(s.name)}"`,icon:sigilSVG(s.name),name:`${s.name} teleport`,label:s.name,level:s.level,
      cost:travelFree(s)?'Free to cast':NET.online?'By road, then a ten minute rest':'Free to cast',
      text:`${s.type[0].toUpperCase()+s.type.slice(1)}. Teleports fail deep in the Deepwild.`,
      why:teleOk(s)?null:!NET.online?`You need Magic ${s.level}.`:!travel.seen.includes(s.name)?`Walk there once, or reach Magic ${s.level}.`:`The road is still resting: ${Math.ceil(travelRest()/60000)} min.`,
      act:()=>castTeleport(s)})),
    hall:NET.online&&wearsChronicle()&&!!sovereign,goHall:()=>{SFX.teleport();NET.teleport(SOVEREIGN_NAME)}}}
function castTeleport(def){const s=SETT.find(x=>x.name===def.name);if(!s)return;if(!teleOk(def))return msg(NET.online&&travel.seen.includes(def.name)?`The road is still resting: ${Math.ceil(travelRest()/60000)} min.`:`${NET.online?`Walk to ${def.name} once, or reach`:'You need'} Magic level ${def.level}${NET.online?'.':` to cast the ${def.name} teleport.`}`,'bad');
  if(NET.online){SFX.teleport();NET.teleport(def.name);return}
  if(depthTier(S.deepLevel||0)>2)return msg("The Deepwild's grip tears the spell apart. Head back south first.",'bad');
  let tx=s.x,ty=s.y;if(!passable(tx,ty)){let f=null;for(let r=1;r<=4&&!f;r++)for(let dx=-r;dx<=r&&!f;dx++)for(let dy=-r;dy<=r;dy++)if(passable(s.x+dx,s.y+dy)){f=[s.x+dx,s.y+dy];break}if(!f)return msg('The spell fizzles — there is nowhere to land.','bad');tx=f[0];ty=f[1]}
  P.path=[];P.act=null;P.x=P.px=tx;P.y=P.py=ty;SFX.teleport();xp('magic',12+def.level);msg(`You cast the ${def.name} teleport.`,'good');dirty=true;render()}
function useHearthstone(i){if(NET.online){NET.item(i,'eat');return}if(P.act&&P.act.type==='fight')return msg("You can't use that in combat.",'bad');S.inv[i]=null;P.path=[];P.act=null;P.x=P.px=SPAWN[0];P.y=P.py=SPAWN[1];msg('The hearthstone flares and you find yourself back in Hollowmere.','lv');dirty=true}
function intro(then){const el=$('intro'),cards=['The realm of Wyrdmere was kept safe by its Ember Hearths: great fires that held the wild things of the dark at bay.',`One by one, the hearths have gone cold. Far to the ${wd()} of Hollowmere, a Stone Warden has woken with a stolen ember burning in its chest.`,NET.online?"You come in off the road at Wayfarer's Reach, a walled yard below the village of Hollowmere, with a few tools and fewer coins. Wren the Guide is waiting.":'You arrive in Hollowmere, a quiet village at the heart of Wyrdmere, with a worn hatchet, a worn pickaxe and a few coins. Wren, the village guide, is waiting by the well.'];let i=0;
  const show=()=>{el.innerHTML=`<div class="ic"><small>${i===0?'Wyrdmere':'Chapter 0'}</small><p>${esc(cards[i])}</p><div class="row" style="justify-content:center"><button id="iskip">Skip</button><button id="inext" class="sel">${i<cards.length-1?'Continue':'Begin your story'}</button></div></div>`;el.classList.add('open');
    $('inext').onclick=()=>{if(++i<cards.length)show();else done()};$('iskip').onclick=done};const done=()=>{el.classList.remove('open');S.story.seen=true;msg(`New objective: ${stT(ST())}`,'lv');save();then?.()};show()}

/* ---------- save ---------- */
const KEY='hollowmere-v1';let wiped=false;
const snap=()=>({v:4,xps:XP_SCALE,story:S.story,stats:S.stats,ach:S.ach,clog:S.clog,pets:S.pets,pet:S.pet,renown:S.renown,seenS:S.seenS,tasks:S.tasks,tasksDone:S.tasksDone,tools:S.tools,sk:S.sk,inv:S.inv,bank:S.bank,eq:S.eq,eq8:S.eq8,q:S.q,style:S.style,x:P.x,y:P.y,hp:S.hp,energy:S.energy,look:S.look});
function save(){if(wiped||NET.online||offlineMons)return;try{localStorage.setItem(KEY,JSON.stringify(snap()))}catch(e){}}
function load(d){if(!d||!d.sk)return;for(const[k,v]of Object.entries(d.sk))S.sk[skillKey(k)]=d.xps?v:v*XP_SCALE; /* a save from before a skill was renamed */if(Array.isArray(d.inv)){S.inv=d.inv.map(s=>s&&I[s.id]?s:null).slice(0,28);while(S.inv.length<28)S.inv.push(null)}if(Array.isArray(d.bank))S.bank=d.bank.filter(b=>I[b.id]);S.eq8=Array(EQ8.length).fill(null);if(Array.isArray(d.eq8))d.eq8.slice(0,8).forEach((k,i)=>{if(k&&I[k])S.eq8[i]=k});else if(d.eq){if(I[d.eq.w])S.eq8[0]=d.eq.w;if(I[d.eq.h])S.eq8[1]=d.eq.h;if(I[d.eq.a])S.eq8[2]=d.eq.a;if(I[d.eq.s])S.eq8[6]=d.eq.s}syncEqMirror();if(d.q)Object.assign(S.q,d.q);if(d.style)S.style=d.style;S.hp=d.hp||maxHp();S.energy=d.energy??100;
  if(d.tools)Object.assign(S.tools,d.tools);for(const k of['story','stats','ach','clog','pets','pet','renown','seenS','tasks','tasksDone'])if(d[k]!==undefined)S[k]=d[k];
  if(!d.v||d.v<3){for(const k of['tinderbox','net','hammer'])bankAdd(k,1);msg('The world has been rebuilt. Your skills and items are safe, and a tinderbox, net and hammer wait in your bank.','lv')}
  if(d.v===3)msg('The realm has grown far wider. You find yourself back in Hollowmere.','lv');
  if(d.v===4&&inb(d.x,d.y)&&passable(d.x,d.y)){P.x=P.px=d.x;P.y=P.py=d.y}if(S.q.ember>=2)lightHearth();if(S.story.i>11)fillTasks();if(d.look){S.look=d.look;setMyFigure(lookToFig(d.look))}}
addEventListener('pagehide',save);

/* ---------- 3D world: realistic renderer ---------- */
const cv=$('cv'),ov=$('ov'),og=ov.getContext('2d');let cw=1,ch=1,dpr=1;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),clampi=clamp;
const lin=h=>new THREE.Color(h).convertSRGBToLinear();
let renderer;try{renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'})}
catch(e){try{renderer=new THREE.WebGLRenderer({canvas:cv,antialias:false,stencil:false,powerPreference:'default'})}
catch(e2){noGame('This device cannot show the game','Wyrdmere needs 3D graphics (WebGL), and this browser cannot provide them. Try turning on hardware acceleration, updating the browser, or another device.');throw e2}}
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
installFog(); /* before any material is compiled (gfx.js) */
iconArt=makeIconArt(renderer);
skillGuide=makeSkillGuide(skillGuideHost);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(45,1,.1,900);
const U={uTime:{value:0}};

/* noise */
const tH0=0,tH=(i,j,p,s)=>hash(((i%p)+p)%p,((j%p)+p)%p,s);
function vnoise(x,y,p,s){const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),a=tH(i,j,p,s),b=tH(i+1,j,p,s),c=tH(i,j+1,p,s),d=tH(i+1,j+1,p,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
function fbm(x,y,p,s,o=4){let t=0,a=.5,f=1,n=0;for(let k=0;k<o;k++){t+=vnoise(x*f,y*f,p*f,s+k)*a;n+=a;a*=.5;f*=2}return t/n}
const vn=(x,y,s)=>vnoise(x,y,4096,s);
const n3=(x,y,z)=>(Math.sin(x*1.7+Math.sin(y*2.3))*Math.cos(z*1.9+Math.sin(x*1.3))+Math.sin(y*2.9+z*1.1)*.5)/1.5;

/* procedural textures */
function canvasTex(n,fn,srgb,rep=1){const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d'),im=x.createImageData(n,n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const v=fn(i,j),k=(j*n+i)*4;im.data[k]=v[0];im.data[k+1]=v[1];im.data[k+2]=v[2];im.data[k+3]=255}
  x.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);if(srgb)t.encoding=THREE.sRGBEncoding;t.anisotropy=4;return t}
function normalTex(n,hf,str,rep=1){const h=new Float32Array(n*n);for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[j*n+i]=hf(i,j);const g=(i,j)=>h[((j+n)%n)*n+((i+n)%n)];
  return canvasTex(n,(i,j)=>{const dx=(g(i-1,j)-g(i+1,j))*str,dy=(g(i,j-1)-g(i,j+1))*str,l=Math.hypot(dx,dy,1);return[(dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255]},false,rep)}
const N=256;
const groundTex=canvasTex(N,(i,j)=>{const v=205+(fbm(i/N*16,j/N*16,16,5,3)-.5)*105+(hash(i,j,8)-.5)*26+(hash(i,j,9)>.975?-34:0);return[v,v,v]},true);
/* leaves in clumps, painted once and laid over broadleaf crowns so their faces still read close to */
const leafTex=canvasTex(128,(i,j)=>{const C=8;let best=1e9,second=1e9,tone=0;
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const cx=(i/C|0)+a,cy=(j/C|0)+b,u=(cx+16)%16,w=(cy+16)%16,dx=i-(cx+hash(u,w,31))*C,dy=(j-(cy+hash(u,w,32))*C)*1.35,d=dx*dx+dy*dy;
    if(d<best){second=best;best=d;tone=hash(u,w,33)}else if(d<second)second=d}
  const edge=Math.min(1,(Math.sqrt(second)-Math.sqrt(best))/2.2),clump=vnoise(i/21.34,j/21.34,6,34);
  const v=128*(.5+.5*edge)*(.62+tone*.8)*(.72+clump*.62);return[v,v,v]},false);
/* stone, shingle and straw are painted as flat facets with a dark joint: one look with the flat-shaded props */
const stoneTex=canvasTex(N,(i,j)=>{const row=Math.floor(j/(N/4)),off=row%2?N/5:0,wob=Math.round(vn(i*.07,j*.07,3)*6-3),col=Math.floor((i+off+wob+N)%N/(N/2)),bx=(i+off+wob+N)%(N/2),by=(j+wob+N)%(N/4);
  const tone=196+Math.floor(hash(row,col,5)*5)*13,v=bx<5||by<5?128:by<11?tone+26:by>N/4-9?tone-30:tone+(vn(i*.045,j*.045,7)>.62?-18:0);return[v,v*.975,v*.945]},true);
const roofTex=canvasTex(N,(i,j)=>{const r=Math.floor(j/(N/6)),off=r*37,w=N/7,c=Math.floor((i+off)%N/w),x=((i+off)%N)%w,y=(j%(N/6))/(N/6);
  const tone=188+Math.floor(hash(r,c,4)*5)*15,v=x<3?135:y>.86?120:y<.12?tone+22:tone-y*28;return[v,v*.98,v*.96]},true);
const waterN=normalTex(N,(i,j)=>fbm(i/N*6,j/N*6,6,51,4),3);
const woodTex=canvasTex(128,(i,j)=>{const v=150+Math.sin(i*.25+fbm(i/128*4,j/128*16,4,8,3)*14)*30+(hash(i,j,2)-.5)*16;return[v,v*.92,v*.85]},true);

/* sky, light, fog — our own gradient dome, so the horizon IS the fog colour and distant ground
   sinks into a dark haze instead of washing out to white */
const SUN=new THREE.Vector3().setFromSphericalCoords(1,Math.PI/2-THREE.MathUtils.degToRad(24),THREE.MathUtils.degToRad(200));
const SKYSUN=SUN.clone();
const FOGC=lin(0x56646e),FOGRAW=FOGC.clone();scene.fog=new THREE.Fog(FOGC.clone(),24,64);scene.background=scene.fog.color;
const skyU={uTop:{value:lin(0x26384e)},uHor:{value:FOGC.clone()},uSunC:{value:lin(0xffe0b0)},uSunD:{value:SKYSUN},uBoost:{value:1}};
const skyShader=(boost,fogged)=>new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:Object.assign({},skyU,{uBoost:{value:boost},uHor:fogged?skyU.uHor:{value:FOGRAW}}),
  vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 uTop,uHor,uSunC,uSunD;uniform float uBoost;varying vec3 vD;
    void main(){vec3 d=normalize(vD);float s=max(dot(d,uSunD),0.);vec3 c=mix(uHor,uTop,smoothstep(.02,.45,d.y));
      c+=uSunC*(pow(s,600.)*3.+pow(s,10.)*.07)*step(0.,d.y);gl_FragColor=vec4(c*uBoost,1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`});
const sky=new THREE.Mesh(new THREE.SphereGeometry(400,20,12),skyShader(1,true));sky.renderOrder=-1;sky.frustumCulled=false;scene.add(sky);
/* environment light for the standard materials, rebuilt from the sky as the day turns (one
   generator and one source scene, and the old target is freed — the old code leaked all three) */
let envRT=null,pmrem=null;const envScene=new THREE.Scene(),envDome=new THREE.Mesh(new THREE.SphereGeometry(50,20,12),skyShader(1.6,false));envScene.add(envDome);
function refreshEnv(){try{pmrem=pmrem||new THREE.PMREMGenerator(renderer);const rt=pmrem.fromScene(envScene);scene.environment=rt.texture;if(envRT)envRT.dispose();envRT=rt}catch(e){}}
refreshEnv();
const hemi=new THREE.HemisphereLight(lin(0x9cb0c8),lin(0x443c2c),.5);scene.add(hemi);
const sun=new THREE.DirectionalLight(lin(0xffe0b0),2.6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:90});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00035;sun.shadow.normalBias=.035;scene.add(sun,sun.target);
renderer.shadowMap.autoUpdate=false; /* we decide when the shadow map is worth redrawing */
const fireLight=new THREE.PointLight(lin(0xff8a3a),0,9,2);scene.add(fireLight);
/* the pinned quest step: a pale column of light standing on the spot */
const beaconOf=colour=>{const g=new THREE.Group();g.visible=false;scene.add(g);
  for(const[r,o]of[[.34,.2],[.12,.5]]){const c=new THREE.Mesh(new THREE.CylinderGeometry(r,r,14,12,1,true),new THREE.MeshBasicMaterial({color:lin(colour),transparent:true,opacity:o,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));c.position.y=7;g.add(c)}return g};
const beacon=beaconOf(0x8fd3ff),wardBeacon=beaconOf(0xff9a5a);
const lantern=new THREE.PointLight(lin(0xffc890),0,10,1.6);scene.add(lantern);
const emberUI=makeEmberUI({view:$('view'),msg:(t,k)=>msg(t,k),streamer:()=>streamer});
const weather=makeWeather(THREE,{view:$('view')});scene.add(weather.group); /* the player's own pool of light, so night is never a black screen */

/* ---------- quality pass 3: a living sky — day cycle, stars, moon, sky-lit water ---------- */
const DAYMS=24*60*1000; // one full day and night = 24 real minutes, shared by every player (wall-clock phase)
/* [hour, haze/horizon, zenith, sky fill, ground fill, fill strength, exposure, night 0..1, sun colour, sun strength] */
const NIGHTKEY=[0x0f1a2a,0x050912,0x7890c8,0x34323c,.78,1.2,1,0x8ca8ec,1.05];
const DAYKEYS=[
 [0,...NIGHTKEY],[4.5,...NIGHTKEY],
 [6,0x34384a,0x182038,0x8a90bc,0x3a3430,.62,1.14,.75,0xffa870,.9],
 [7,0x645452,0x273048,0xa8a0b0,0x40362c,.55,1.06,.25,0xff9a50,1.7],
 [9,0x55646e,0x25374e,0x9cb0c8,0x584c38,.68,1.0,0,0xffdca8,2.8],
 [13,0x5c6c76,0x2a405a,0xa4b8d0,0x5a5038,.72,.98,0,0xfff0d8,2.9],
 [16.5,0x57626a,0x25364c,0x9cacc4,0x584a38,.66,1.0,0,0xffd8a0,2.7],
 [18.5,0x66463e,0x222644,0x9890c0,0x403234,.68,1.12,.4,0xff8440,2.0],
 [19.75,0x2a2a42,0x0e1228,0x8084bc,0x34323e,.72,1.18,.85,0xa89cd8,.9],
 [21,...NIGHTKEY],[24,...NIGHTKEY]];
const KC=DAYKEYS.map(k=>[lin(k[1]),lin(k[2]),lin(k[3]),lin(k[4]),lin(k[8])]),WDAY=lin(0x14333c),WNIGHT=lin(0x0a1a2a),MOONC=lin(0x8ca8ec),MOONRIM=lin(0x98a2b8) /* greyer than the moon itself, so dark dyes keep their colour */;
const skyDome=new THREE.Group();scene.add(skyDome);
const starMat=new THREE.PointsMaterial({color:0xcdd8ee,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
{const n=700,pos=new Float32Array(n*3);for(let i=0;i<n;i++){const th=Math.random()*Math.PI*2,ph=Math.acos(Math.random()*.96),r=390;pos[i*3]=r*Math.sin(ph)*Math.cos(th);pos[i*3+1]=r*Math.cos(ph)+2;pos[i*3+2]=r*Math.sin(ph)*Math.sin(th)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));skyDome.add(new THREE.Points(g,starMat))}
const moonMat=new THREE.MeshBasicMaterial({color:0xdfe8f5,transparent:true,opacity:0,fog:false});
const moon=new THREE.Mesh(new THREE.CircleGeometry(12,24),moonMat);skyDome.add(moon);
const moonHalo=new THREE.Mesh(new THREE.CircleGeometry(21,24),new THREE.MeshBasicMaterial({color:0x8fa8cc,transparent:true,opacity:0,fog:false,depthWrite:false}));skyDome.add(moonHalo);
let envAt=0,envNight=-1,lastClockMin=-1,NIGHT=0,dayHour=12;
/* without the composer three fogs AFTER tone mapping, so hand it the finished screen colour */
const onScreen=(c,e)=>{for(const k of['r','g','b']){const x=c[k]*e;c[k]=Math.pow(clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0,1),1/2.2)}return c};
/* how far into the Deepwild the light believes you are (0 outside, 1 deep), eased so it never snaps */
let gloom=0,gloomAt=0;const COLD=lin(0x8c9cb8),_gl=new THREE.Color();
function easeGloom(){const now=performance.now(),dt=Math.min(.1,(now-gloomAt)/1000);gloomAt=now;const to=S.danger?Math.min(1,.3+.7*(S.deepLevel||1)/45):0;gloom+=(to-gloom)*Math.min(1,dt*1.5);if(Math.abs(to-gloom)<.004)gloom=to;return gloom}
/* drains a sky colour towards a cold grey of the same brightness, then darkens it */
const chill=(c,k,dim)=>{const l=c.r*.3+c.g*.59+c.b*.11;return c.lerp(_gl.setRGB(l*.86,l*.9,l*1.12),k).multiplyScalar(1-dim)};
function updateSkyCycle(){
  const nowMs=Date.now(),clock=((nowMs%DAYMS)+DAYMS)%DAYMS/DAYMS*24,h=vigRef?.on?vigRef.hour:cvyRef?.on?22:inGallows(P.x,P.y)?19.3:weather.hour(clock); /* the convoy's road is walked by night; it is always dusk on the Gallows moor */
  let ki=DAYKEYS.length-2;for(let i=0;i<DAYKEYS.length-1;i++)if(h>=DAYKEYS[i][0]&&h<=DAYKEYS[i+1][0]){ki=i;break}
  const a=DAYKEYS[ki],b=DAYKEYS[ki+1],f=(h-a[0])/Math.max(.0001,b[0]-a[0]),L=i=>a[i]+(b[i]-a[i])*f,night=NIGHT=L(7),exp=L(6);
  const mix=(c,j)=>c.copy(KC[ki][j]).lerp(KC[ki+1][j],f);
  mix(FOGRAW,0);mix(skyU.uTop.value,1);mix(hemi.color,2);mix(hemi.groundColor,3);mix(sun.color,4);skyU.uSunC.value.copy(sun.color).multiplyScalar(1-night);
  const deep=easeGloom(),lit=1-night*.75; /* night is dark enough: the drop fades out with it */
  if(deep){chill(FOGRAW,deep,.34*deep*lit);chill(skyU.uTop.value,deep,.4*deep*lit);sun.color.lerp(COLD,.6*deep);hemi.color.lerp(COLD,.5*deep)}
  if(weather.kind!=='clear'){weather.tint(FOGRAW,1-night*.45);weather.tint(skyU.uTop.value,.8);if(weather.kind==='bloodmoon')weather.tint(hemi.color,.6)}
  skyU.uHor.value.copy(FOGRAW);scene.fog.color.copy(FOGRAW);if(!useComposer())onScreen(scene.fog.color,exp*1.1);
  /* no bloom or grade on the low tier, and phones live there: give it more light and exposure */
  hemi.intensity=L(5)*(useComposer()?1:1.2+night*.15);renderer.toneMappingExposure=useComposer()?exp:exp*.88;if(grade)grade.uniforms.uExp.value=exp;
  const se=Math.sin((h-6)/12*Math.PI)*56,sAz=140+(h-6)*140/12,me=Math.sin((h-18)/12*Math.PI)*48,mAz=sAz+180;
  /* stepped by half a degree so shadow edges hold still instead of crawling as the sun moves */
  const step=v=>Math.round(v*2)/2,put=(v,el,az)=>v.setFromSphericalCoords(1,Math.PI/2-THREE.MathUtils.degToRad(step(el)),THREE.MathUtils.degToRad(step(az)));
  put(SKYSUN,se,sAz);
  if(se>-1.5){put(SUN,Math.max(se,14),sAz);sun.intensity=L(9)}
  else{put(SUN,Math.max(me,34),mAz);sun.color.copy(MOONC);sun.intensity=NIGHTKEY[8]}
  if(deep){sun.intensity*=1-.3*deep*lit;hemi.intensity*=1-.12*deep*lit;
    /* a phone screen loses a night this dark: more moon and sky fill the further north */
    const lift=night*Math.min(1,deep*2);sun.intensity*=1+.34*lift;hemi.intensity*=1+.34*lift;
    renderer.toneMappingExposure*=1+.16*lift;if(grade)grade.uniforms.uExp.value=exp*(1+.16*lift)}
  if(cvyRef?.on){sun.intensity*=.72;hemi.intensity*=.72} /* the wagon carries the light */
  if(weather.kind!=='clear'){const dim=weather.dim();sun.intensity*=dim;hemi.intensity*=.5+dim*.5;if(weather.kind==='bloodmoon')weather.tint(sun.color,.8)}
  /* a race on the Forge War's moor has to be read at a glance, so its nights are lifted */
  if(fwRef?.on){sun.intensity*=1+.7*night;hemi.intensity*=1+.8*night;renderer.toneMappingExposure*=1+.3*night;if(grade)grade.uniforms.uExp.value=exp*(1+.3*night)}
  if(grade)grade.uniforms.uDeep.value=deep;
  moonlight().value.copy(MOONRIM).multiplyScalar(night*(1+.3*deep)*(useComposer()?1:1.2)); /* figures stay readable (models/kit) */
  winMat.emissiveIntensity=.2+night*1.9;
  const hidden=weather.kind==='rain'||weather.kind==='storm'||weather.kind==='snow'||weather.kind==='fog';
  moonMat.color.setHex(weather.kind==='bloodmoon'?0xc2301c:0xdfe8f5);moonHalo.material.color.setHex(weather.kind==='bloodmoon'?0x8a1408:0x8fa8cc);
  starMat.opacity=hidden?0:night*.9;moonMat.opacity=hidden?0:night;moonHalo.material.opacity=hidden?0:night*(weather.kind==='bloodmoon'?.34:.14);
  lampU.uLampK.value=night>.02?night*(useComposer()?2.1:1.7):0;
  if(bloomPass){bloomPass.strength=.34+.3*night;bloomPass.threshold=1.05-.12*night}
  rimlight().value.copy(sun.color).multiplyScalar(.55*(1-night)).add(_gl.setRGB(.55,.8,1.35).multiplyScalar(night));
  waterU.uSkyRefl.value.copy(FOGRAW).lerp(skyU.uTop.value,.45);waterU.uCaustic.value=1-night*.85;
  dayHour=h;
  moon.position.setFromSphericalCoords(385,Math.PI/2-THREE.MathUtils.degToRad(me),THREE.MathUtils.degToRad(mAz));moonHalo.position.copy(moon.position);
  moon.lookAt(skyDome.position);moonHalo.lookAt(skyDome.position);
  water.material.envMapIntensity=.16+(1-night)*.12;water.material.color.copy(WDAY).lerp(WNIGHT,night);
  if(Math.abs(night-envNight)>.12||nowMs-envAt>(Q===QT.high?15000:Q===QT.medium?30000:60000)){envAt=nowMs;envNight=night;refreshEnv()}
  const mins=Math.floor(clock*60);if(mins!==lastClockMin){lastClockMin=mins;const el=$('wclock');if(el)el.textContent=String(Math.floor(clock)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')}
}

/* post-processing: bloom + filmic grade (falls back to plain ACES) */
let composer=null,grade=null,bloomPass=null;
if(THREE.EffectComposer&&THREE.UnrealBloomPass&&THREE.ShaderPass){try{
  const rt=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:THREE.HalfFloatType});
  composer=new THREE.EffectComposer(renderer,rt);composer.addPass(new THREE.RenderPass(scene,camera));
  composer.addPass(bloomPass=new THREE.UnrealBloomPass(new THREE.Vector2(256,256),.34,.4,1.05)); /* only real light sources bloom, never sunlit walls */
  grade=new THREE.ShaderPass({uniforms:{tDiffuse:{value:null},uExp:{value:1},uHurt:{value:0},uDeep:{value:0}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D tDiffuse;uniform float uExp,uHurt,uDeep;varying vec2 vUv;
      vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(tDiffuse,vUv).rgb*uExp;c=aces(c);c=pow(c,vec3(1./2.2));
        float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,.9-.34*uDeep);c=mix(c,c*c*(3.-2.*c),.3);c*=mix(vec3(1.),vec3(.93,.96,1.04),uDeep);
        c*=mix(vec3(.93,.98,1.08),vec3(1.03,1.,.95),smoothstep(.1,.7,l)); /* cool shadows, warm lights */
        vec2 d=vUv-.5;float v=smoothstep(.95,.3,length(d*vec2(1.,.8)));c*=mix(.66,1.,v);
        c=mix(c,vec3(.55,0.,0.),uHurt*(1.-v)*.8);gl_FragColor=vec4(c,1.);}`});
  composer.addPass(grade)}catch(e){composer=null}}
if(!composer){renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputEncoding=THREE.sRGBEncoding}

/* ---------- quality tiers: the full look, scaled to the device ---------- */
let QMODE='auto';try{QMODE=localStorage.getItem('hm_quality')||'auto'}catch(e){}
/* fog: how far past the camera's focus the haze closes (nothing beyond it is drawn); box: half-width
   of the shadowed square; lod: where trees and rocks drop to their simple shapes */
const QT={high:{dpr:2,bloom:true,shadow:4096,box:18,fog:68,lod:40,grass:42,motes:260,full:20,fine:10},medium:{dpr:1.75,bloom:true,shadow:2048,box:15,fog:50,lod:27,grass:30,motes:140,full:14,fine:4},low:{dpr:1.25,bloom:false,shadow:1024,box:12,fog:38,lod:20,grass:22,motes:0,full:8,fine:2}};
let QMOTES=140,cullNow=true,surfaces=null; /* normal and roughness maps, medium tier and up */
const useComposer=()=>!!(composer&&Q.bloom);
let Q=QT.medium;
function qTier(){if(QMODE!=='auto')return QMODE;const s=Math.min(innerWidth,innerHeight);const t=s>=760||innerWidth>=1150?2:s>=420?1:0;return['low','medium','high'][Math.max(0,t-eased)]}
/* On automatic only: a device that cannot keep up is stepped down a tier for the rest of the visit. */
let eased=0,slowMs=0,seenMs=0;
function pace(ms){if(QMODE!=='auto'||document.hidden||ms<=0||ms>=200||qTier()==='low')return;
  seenMs+=ms;if(ms>40)slowMs+=ms;if(seenMs<10000)return;const slow=slowMs>seenMs*.6;seenMs=slowMs=0;
  if(slow){eased++;applyQuality();msg('Graphics eased to keep things smooth. You can choose a quality in the menu.')}}
function applyQuality(){Q=QT[qTier()]||QT.medium;QMOTES=Q.motes;cullNow=true;
  const sc=sun.shadow.camera;sc.left=sc.bottom=-Q.box;sc.right=sc.top=Q.box;sc.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;sun.shadow.mapSize.set(Q.shadow,Q.shadow);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  [groundTex,stoneTex,roofTex,woodTex].forEach(t=>t.anisotropy=Q.shadow>=4096?8:4);
  renderer.toneMapping=useComposer()?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
  renderer.outputEncoding=useComposer()?THREE.LinearEncoding:THREE.sRGBEncoding;
  surfaces?.(Q===QT.high?2:Q===QT.medium?1:0);setFootShade(Q!==QT.low);
  scene.traverse(o=>{if(o.material)o.material.needsUpdate=true});
  if(typeof resize==='function')resize()}
applyQuality();
function resize(){const r=cv.getBoundingClientRect();dpr=Math.min(Q.dpr,devicePixelRatio||1);cw=Math.max(1,r.width);ch=Math.max(1,r.height);renderer.setPixelRatio(dpr);renderer.setSize(cw,ch,false);
  if(composer){composer.setPixelRatio(Math.min(dpr,1.5));composer.setSize(cw,ch)}camera.aspect=cw/ch;camera.updateProjectionMatrix();ov.width=cw*dpr;ov.height=ch*dpr}
const ro=new ResizeObserver(resize);ro.observe(cv);

/* heights: flat village and paths, rolling hills in the wilds. Worked out a block at a time round
   wherever it is asked for (see stream.js). */
/* the fells and crags stand higher than the rest: sampled coarsely and blended, so no step shows */
const RELIEF=[1,1,.7,1.35,1,1,1,1.6];
const reliefAt=(x,y)=>{const u=x/24,v=y/24,i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j,q=(a,b)=>RELIEF[WG.region[clampi(b*24,0,H-1)*W+clampi(a*24,0,W-1)]];
  return(q(i,j)*(1-fx)+q(i+1,j)*fx)*(1-fy)+(q(i,j+1)*(1-fx)+q(i+1,j+1)*fx)*fy};
const heights=makeHeights({tileAt:tl,W,H,hash,noise:vn,relief:reliefAt,level:(x,y)=>x>=DROWNED.x0&&x<=DROWNED.x0+DROWNED.w&&y>=DROWNED.y0&&y<=DROWNED.y0+DROWNED.h});
const hW=heights.hW;
const gh=(fx,fy)=>hW(fx+.5,fy+.5);

/* geometry helpers */
const Bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d),Cy=(a,b,h,s=8)=>new THREE.CylinderGeometry(a,b,h,s),Co=(r,h,s=8)=>new THREE.ConeGeometry(r,h,s),Ic=(r,d=1)=>new THREE.IcosahedronGeometry(r,d),Sp=(r,w=12,h=10)=>new THREE.SphereGeometry(r,w,h);
const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_v=new THREE.Vector3(),_s=new THREE.Vector3();
function disp(g,f,a,s=0){const p=g.attributes.position;for(let i=0;i<p.count;i++){_v.fromBufferAttribute(p,i);const d=1+n3(_v.x*f+s,_v.y*f+s*.7,_v.z*f-s)*a;p.setXYZ(i,_v.x*d,_v.y*d,_v.z*d)}return g}
// parts: [geom,color,x,y,z,sx,sy,sz,ry,rx,rz,colourVariance]
/* (ox,oz) is the corner of the chunk the mesh will sit in: its vertices stay small numbers, which
   phones' floats hold exactly, while colour noise still follows the place in the world */
function mk(parts,ox=0,oz=0){const pos=[],nor=[],col=[],uv=[],idx=[];let off=0;
  for(const p of parts){const g=p[0];_e.set(p[9]||0,p[8]||0,p[10]||0);_q.setFromEuler(_e);_m.compose(_v.set((p[2]||0)-ox,p[3]||0,(p[4]||0)-oz),_q,_s.set(p[5]??1,p[6]??1,p[7]??1));g.applyMatrix4(_m);g.computeVertexNormals();
    const a=g.attributes.position.array,n=g.attributes.normal.array,u=g.attributes.uv?g.attributes.uv.array:null,cnt=a.length/3,b=lin(p[1]),cv=p[11]||0;
    for(let i=0;i<a.length;i++){pos.push(a[i]);nor.push(n[i])}
    for(let i=0;i<cnt;i++){const f=cv?1+(n3((a[i*3]+ox)*3,a[i*3+1]*3,(a[i*3+2]+oz)*3))*cv:1;col.push(b.r*f,b.g*f,b.b*f);uv.push(u?u[i*2]:0,u?u[i*2+1]:0)}
    if(g.index){const ix=g.index.array;for(let i=0;i<ix.length;i++)idx.push(ix[i]+off)}else for(let i=0;i<cnt;i++)idx.push(i+off);off+=cnt;g.dispose()}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeBoundingSphere();return g}
const std=(c,r=.85,m=0,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:lin(c),roughness:r,metalness:m},o));
const glow=(c,k)=>new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k)});
const VC=o=>new THREE.MeshStandardMaterial(Object.assign({vertexColors:true,roughness:.88},o));
function windify(mat,amp,start){mat.onBeforeCompile=s=>{s.uniforms.uTime=U.uTime;s.vertexShader='uniform float uTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  vec4 wq=vec4(0.,0.,0.,1.);
  #ifdef USE_INSTANCING
  wq=instanceMatrix*wq;
  #endif
  wq=modelMatrix*wq;float hg=max(0.,position.y-${start.toFixed(3)});
  transformed.x+=(sin(uTime*1.5+wq.x*.55+wq.z*.35)+.35*sin(uTime*3.7+wq.x*1.7))*${amp.toFixed(4)}*hg*hg;
  transformed.z+=cos(uTime*1.2+wq.x*.3+wq.z*.6)*${(amp*.6).toFixed(4)}*hg*hg;`)}}
const shade=(o,cast=true)=>{o.traverse(c=>{if(c.isMesh){c.castShadow=cast;c.receiveShadow=true}});return o};
const addM=(g,geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m};
/* A player's fire: soft flames over crossed logs and an ember bed, light thrown on the ground and sparks going up.
   It stands a step taller for each person who has fed it (n, 1 to 4). Shapes and paints are made once. */
let fireKit=null;
/* one tongue of flame, painted: hot in the middle low down, redder and thinner towards the edges and the tip */
function flameSkin(stops){const c=document.createElement('canvas');c.width=64;c.height=128;const x=c.getContext('2d'),img=x.createImageData(64,128),
    ease=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};
  for(let j=0;j<128;j++)for(let i=0;i<64;i++){const up=1-j/127,sway=Math.sin(up*7)*.13*up,
      wide=Math.pow(Math.max(0,1-up),.75)*ease(0,.2,up)*.92+.02,d=Math.abs((i-31.5)/32-sway)/wide,
      heat=Math.max(0,1-Math.hypot(d*.85,(up-.2)*1.35)),o=(j*64+i)*4,q=heat*(stops.length-1),k=Math.min(stops.length-2,Math.floor(q)),f=q-k;
    for(let n=0;n<3;n++)img.data[o+n]=stops[k][n]+(stops[k+1][n]-stops[k][n])*f;
    img.data[o+3]=255*(1-ease(.25,1,d))*ease(0,.08,up)*(1-ease(.72,1,up))}
  x.putImageData(img,0,0);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t}
function fireParts(){if(fireKit)return fireKit;
  const paint=(stops,opacity,add)=>new THREE.SpriteMaterial({map:flameSkin(stops),transparent:true,opacity,depthWrite:false,toneMapped:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending});
  const outer=paint([[120,14,0],[214,52,2],[255,112,8],[255,168,30]],.8),mid=paint([[235,70,0],[255,128,8],[255,186,40],[255,222,90]],.85),core=paint([[255,110,10],[255,170,40],[255,214,100],[255,240,180]],.75,true);
  /* [paint, x, z, width, height] */
  const flames=[[outer,0,0,.64,1.12],[outer,-.16,.03,.34,.66],[outer,.17,-.02,.36,.74],[outer,.03,-.14,.32,.6],[mid,-.04,.06,.4,.8],[mid,.09,.09,.26,.54],[core,0,.11,.26,.52]];
  return fireKit={flames,coal:[0xff4a08,0xc02a04,0xff8c14].map(c=>glow(c,1.1)),ember:Ic(.055,0),spark:Ic(.022,0),sparkPaint:glow(0xffa030,2.2),
    log:Cy(.04,.058,.46,6),bark:new THREE.MeshStandardMaterial({color:lin(0x3c2414),roughness:.95,emissive:lin(0x180802)}),char:new THREE.MeshStandardMaterial({color:lin(0x24160c),roughness:.9,emissive:lin(0x2a0e02)}),
    pool:new THREE.PlaneGeometry(1,1),poolPaint:new THREE.MeshBasicMaterial({map:glowDot,color:lin(0xff5a10).multiplyScalar(1.1),transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})}}
function hearthFire(g,u,n,fit=0,lift=0){const kit=fireParts(),s=fit||1+.28*(Math.min(4,Math.max(1,n))-1);
  /* a fire held up in a bowl throws its glow on the ground, not across the rim */
  const pool=addM(g,kit.pool,kit.poolPaint,0,.05,0);pool.rotation.x=-Math.PI/2;pool.scale.setScalar(2.2*s);
  /* logs leant into one another, more of them on a bigger fire */
  for(let k=0,logs=3+Math.min(4,n);k<logs;k++){const a=k/logs*Math.PI*2+.4,m=addM(g,kit.log,k%2?kit.char:kit.bark,Math.cos(a)*.2*s,lift+.09*s,Math.sin(a)*.2*s);m.rotation.set(0,-a,1.33,'YXZ');m.scale.setScalar(s)}
  for(let k=0;k<11;k++){const a=k*2.4,r=.04+(k%5)*.05;addM(g,kit.ember,kit.coal[k%3],Math.cos(a)*r*s,lift+.07+(k%3)*.015,Math.sin(a)*r*s).scale.y=.6}
  u.fl=[];u.flames=kit.flames.map(([mat,x,z,w,h])=>{const sp=new THREE.Sprite(mat);sp.center.set(.5,.06);sp.position.set(x*s,lift+.1,z*s);sp.scale.set(w*s,h*s,1);sp.raycast=()=>{};g.add(sp);return[sp,w*s,h*s,x*s]});
  u.rise=Array.from({length:4+2*Math.min(4,n)},()=>addM(g,kit.spark,kit.sparkPaint,0,0,0));u.anim=1;u.fire=1;u.big=s;u.lift=lift}
/* the Bastion's braziers and fire towers burn with the same flames, green in the bowl that heals */
let healFlame=null;
function bastionFire(g,lift,size,green){hearthFire(g,g.userData,1,size,lift);animObjs.add(g);if(!green)return;
  healFlame??=new THREE.SpriteMaterial({map:flameSkin([[8,60,14],[30,130,30],[90,200,60],[200,255,150]]),transparent:true,opacity:.85,depthWrite:false,toneMapped:false});
  for(const f of g.userData.flames)f[0].material=healFlame}
/* ---------- never lose sight of your own character ----------
   Anything built from these materials that stands between the camera and the player, above knee
   height, is cut cleanly away around them (walls, roofs, tree crowns, stalls); a part-way screen
   of dots was tried and read as coarse black speckle on a phone.
   aFade is the second control: it dissolves a whole roof. Shadows use their own depth material,
   so they never pop when something dissolves. */
/* uCutLo: how far above your feet the cut begins; raised while you fell a tree, so the trunk is still there to be struck */
const CUT={uCutP:{value:new THREE.Vector3(0,0,-10)},uCutUp:{value:new THREE.Vector3(0,1,0)},uCutLo:{value:.3}};
function cutaway(mat,key=''){const prev=mat.onBeforeCompile;mat.customProgramCacheKey=()=>'cut'+key;
  mat.onBeforeCompile=(s,r)=>{prev.call(mat,s,r);Object.assign(s.uniforms,CUT);
    s.vertexShader='attribute float aFade;varying float vFade;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vFade=aFade;if(aFade>.99)gl_Position=vec4(2.,2.,2.,1.);');
    s.fragmentShader='uniform vec3 uCutP,uCutUp;uniform float uCutLo;varying float vFade;\nfloat bay2(vec2 a){a=floor(a);return fract(a.x*.5+a.y*a.y*.75);}\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
    float dz=vViewPosition.z,pz=-uCutP.z;
    vec2 q=(-vViewPosition.xy*(pz/max(dz,.1))-uCutP.xy-uCutUp.xy*.95)/${key?'vec2(2.2,2.6)':'vec2(1.45,1.8)'};
    float cut=(1.-smoothstep(.55,1.15,length(q)))*step(dz,pz-.55)*smoothstep(uCutLo,uCutLo+.3,dot(-vViewPosition-uCutP,uCutUp));
    cut=max(vFade,max(cut,1.-smoothstep(1.,2.2,dz)));
    ${key?'cut=smoothstep(.49,.51,max(max(cut/.9,vFade),(1.-smoothstep(pz*.5,pz*.62,dz))*smoothstep(.3,.6,dot(-vViewPosition-uCutP,uCutUp))));':''}
    if(cut>0.){vec2 fc=mod(gl_FragCoord.xy,16.);if(cut>bay2(.5*fc)*.25+bay2(fc)+.03)discard;}`)};
  return mat}
const vegMat=VC({roughness:1,envMapIntensity:.45}); /* a glossier crown took the sky's grey and lost its green */windify(vegMat,.035,1.1);
const rockMat=VC({roughness:.72,flatShading:true});
const stdVC=VC({roughness:.85});
const woodMat=VC({map:woodTex,roughness:.8});
const stoneMat=VC({map:stoneTex,roughness:.92,flatShading:true});
const roofMat=VC({map:roofTex,roughness:.86,side:THREE.DoubleSide,flatShading:true});
/* a streaked thatch for village roofs */
const thatchTex=canvasTex(128,(i,j)=>{const col=Math.floor((i+vn(i*.09,j*.04,13)*5)/3),k=Math.floor((j+hash(col,1,14)*60)/26),v=178+hash(col,k,11)*74;return[v,v*.95,v*.85]},true);
const thatchMat=VC({map:thatchTex,roughness:.97,side:THREE.DoubleSide,flatShading:true});

/* ---------- chunked world: terrain, grass, scenery and trees stream by distance ---------- */
/* Instanced shapes share their vertex buffers, and disposing one view would free them for all, so
   views are never disposed: a chunk that goes hands them back for the next one. */
const LSPH=new THREE.Sphere(new THREE.Vector3(CH/2,1.5,CH/2),CH*.75+4),viewPool=new Map();
function view(src){let free=viewPool.get(src);if(!free)viewPool.set(src,free=[]);let g=free.pop();
  if(!g){g=new THREE.BufferGeometry();for(const k in src.attributes)g.setAttribute(k,src.attributes[k]);g.setIndex(src.index);g.boundingSphere=LSPH;g.userData.src=src}
  g.setDrawRange(0,Infinity);return g}
function dropInst(im){im.parent&&im.parent.remove(im);im.dispose&&im.dispose();viewPool.get(im.geometry.userData.src).push(im.geometry)}
/* a mesh whose vertices are measured from the chunk's corner */
const place=(ch,m)=>{m.position.set(ch.ox,0,ch.oz);ch.g.add(m);return m};
const hFine=(wx,wz)=>hW(wx,wz)+(vn(wx*1.7,wz*1.7,77)-.5)*.06;
/* the ground is painted a face at a time (models/ground.js); a soft grain lies over the paint */
const terrainMat=VC({roughness:.97,map:groundTex});
terrainMat.color.setScalar(1.6); /* the grain averages a shade under white */
groundDetail(terrainMat);
const objOn=(x,y)=>inb(x,y)?obj[id(x,y)]:null;
const burn=(x,z)=>scorch(x,z,WG.deepwildY,vn);
const ground=makeGround(THREE,{burn,W,H,tl,objAt:objOn,/* Palehythe is painted and grassed as ash country, grey and cold, whatever country it counts as */
  regionAt:(x,y)=>inPalehythe(x,y)?6:WG.region[clampi(Math.floor(y),0,H-1)*W+clampi(Math.floor(x),0,W-1)],deepwildY:WG.deepwildY,hFine,vn,dim:(x,y)=>inPalehythe(x,y)?.72:1});
/* everything that grows or lies about, baked a chunk at a time */
const natMat=VC({roughness:.95,flatShading:true,side:THREE.DoubleSide});cutaway(natMat);
const winMat=new THREE.MeshStandardMaterial({color:lin(0x20160c),emissive:lin(0xffa24a),emissiveIntensity:.9,roughness:.2,metalness:.3});
cutaway(vegMat,'veg');
/* broadleaf trees: the same stuff with the leaf grain on whatever is green, never on bark */
const leafMat=VC({roughness:1,envMapIntensity:.45});windify(leafMat,.035,1.1);
{const wind=leafMat.onBeforeCompile;leafMat.onBeforeCompile=(s,r)=>{wind.call(leafMat,s,r);s.uniforms.uLeaf={value:leafTex};
  s.vertexShader='varying vec3 vLeafP,vLeafN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLeafP=position;vLeafN=normal;');
  s.fragmentShader='uniform sampler2D uLeaf;varying vec3 vLeafP,vLeafN;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  if(vColor.g>vColor.r*1.02){float side=texture2D(uLeaf,vec2(vLeafP.x+vLeafP.z,vLeafP.y*1.3)*.62).r,top=texture2D(uLeaf,vLeafP.xz*.8).r;
    diffuseColor.rgb*=mix(side,top,smoothstep(.55,.85,abs(vLeafN.y)))*2.;}`)}}
cutaway(leafMat,'leaf');
const LEAFY=new Set(['ash','oak']);
[terrainMat,stoneMat,woodMat,stdVC,roofMat,thatchMat,rockMat,natMat,modelMat()].forEach(lamplit);
translucent(vegMat,.3);translucent(leafMat,.34);[stoneMat,woodMat,stdVC].forEach(footShade);
surfaces=surfaceMaps([[terrainMat,groundTex,1.6,0,true],[stoneMat,stoneTex,4.5,1.1],[woodMat,woodTex,3,.8],[roofMat,roofTex,4.2,.9],[thatchMat,thatchTex,3.2,.35]]);surfaces(Q===QT.high?2:Q===QT.medium?1:0);
const emberMat=new THREE.MeshBasicMaterial({vertexColors:true});emberMat.color.setScalar(2.4);
[rockMat,stdVC,woodMat,stoneMat,roofMat,thatchMat,winMat].forEach(m=>cutaway(m));
/* where windows, lamps and fires throw their light: gathered a chunk at a time and drawn into
   one small map (gfx.js), which costs one texture look-up instead of one light per lamp */
const FWGLOW={brazier:3.6,furnace:3.4,hearth:3.9,anvil:2.4,ore:1.8,timber:1.8};
const GLOWR={campfire:3.1,lamp:3.3,brazier:4,furnace:2.9,range:2.2,booth:2.2,hearth:3.9,fire:3.1};
function buildGlow(ch){const at=[];
  for(const[x,z]of ch.windows)
    /* push the pool out of the wall, to whichever side is not indoors */
    for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(Math.floor(x+a*.3),Math.floor(z+b*.3))){at.push([x+a*.75,z+b*.75,1.9]);break}
  for(const[x,z]of ch.hearths)at.push([x,z,1.9]);
  for(let y=ch.oz;y<Math.min(H,ch.oz+CH);y++)for(let x=ch.ox;x<Math.min(W,ch.ox+CH);x++){const o=obj[id(x,y)],r=o&&(o.t==='fw'?FWGLOW[o.k]:(o.t!=='hearth'||o.lit)&&GLOWR[o.t]);if(r)at.push([x+.5,y+.5,r])}
  ch.lamps=[]; /* where the low tier hangs its halos */
  for(let y=ch.oz;y<Math.min(H,ch.oz+CH);y++)for(let x=ch.ox;x<Math.min(W,ch.ox+CH);x++)if(obj[id(x,y)]?.t==='lamp')ch.lamps.push([x+.5,hW(x+.5,y+.5)+2.36,y+.92]);
  ch.pools=at.map(([x,z,r])=>[x,z,r*1.7,hW(x,z)]);lampsStale=true}
const grassMat=VC({side:THREE.DoubleSide,roughness:1});windify(grassMat,1.1,0);
/* a blade has one upward normal for both faces; three flips it on the back face, which drew half
   of all grass as black spikes */
{const wind=grassMat.onBeforeCompile;grassMat.customProgramCacheKey=()=>'grass';grassMat.onBeforeCompile=(s,r)=>{wind.call(grassMat,s,r);s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal);geometryNormal=normal;')}}
translucent(grassMat,.3);
function*buildTerrain(ch){
  const geo=yield*ground.mesh(ch.cx*CH,ch.cz*CH,CH);
  /* paint and normals live on the GPU once drawn; positions stay for taps to hit (a lost context rebuilds every chunk) */
  for(const k of['normal','color'])geo.attributes[k].onUpload(function(){this.array=null});
  ch.terrain=new THREE.Mesh(geo,terrainMat);ch.terrain.receiveShadow=true;place(ch,ch.terrain);
  if(sanctumZone(ch.ox,ch.oz)||sanctumZone(ch.ox+CH-1,ch.oz+CH-1))for(const lit of sanctArt.glows(ch.ox,ch.oz,CH))place(ch,lit)}
const tuft=tuftGeometry(THREE);
const sanctArt=makeSanctumArt({THREE,tl,hash,stoneMat}),sanctLit=new Set();
function buildGrass(ch){const x0=ch.ox,z0=ch.oz,list=tufts({tl,objAt:objOn,vn},ground,x0,z0,Math.min(W,x0+CH),Math.min(H,z0+CH),WG.deepwildY),c=new THREE.Color();
  if(!list.length)return;const im=new THREE.InstancedMesh(view(tuft),grassMat,list.length);
  list.forEach(([px,pz,sx,sy,turn,r,g,b],n)=>{_e.set(0,turn,0);_q.setFromEuler(_e);_m.compose(_v.set(px-x0,hW(px,pz)-.02,pz-z0),_q,_s.set(sx,sy,sx));im.setMatrixAt(n,_m);im.setColorAt(n,c.setRGB(r,g,b))});
  im.receiveShadow=true;ch.grass=im;place(ch,im)}
const homely=(x,y)=>SETT.some(s=>Math.abs(s.x-x)<s.r+22&&Math.abs(s.y-y)<s.r+22);
/* opened-out places are kept: no tumbled walls or brambles inside them */
const tended=(x,y)=>SETT.some(s=>Math.abs(x-s.x)<=s.r+12&&Math.abs(y-s.y)<=s.r+11);
const wilds=makeWilds({tended,burn,tl,objAt:objOn,hW,vn,country:ground.country,deepwildY:WG.deepwildY,homely});
/* a chunk's clutter is written once and never read again, so only the GPU keeps it */
const PSPH=new THREE.Sphere(LSPH.center.clone().divideScalar(PACK),LSPH.radius/PACK);
function natMesh(ch,b,cast){const g=b.packed(THREE,ch.ox,ch.oz);for(const k in g.attributes)g.attributes[k].onUpload(function(){this.array=null});
  g.boundingSphere=PSPH; /* a chunk's own bounds do, and cost nothing to work out */
  const m=new THREE.Mesh(g,natMat);m.scale.setScalar(PACK);m.castShadow=cast;m.receiveShadow=true;place(ch,m);return m}
/* stakes, thorn stones and bones along the Deepwild line, where it runs through this chunk */
function buildBorder(ch){const y=WG.deepwildY;if(y<ch.oz||y>=ch.oz+CH)return;
  const geo=borderGeo(ch.ox,Math.min(W,ch.ox+CH),ch.ox,ch.oz,{lineZ:y,height:hW,hash,
    open:(x,z)=>{if(!inb(x,z)||obj[id(x,z)])return false;const t=tl(x,z);return t===0||t===3||t===6||t===8}});
  if(!geo)return;const m=new THREE.Mesh(geo,modelMat());m.castShadow=m.receiveShadow=true;place(ch,m)}
/* Wayfarer's Reach is walled lower than a city, so that the yard stays in view over it */
function courtWall(st,x,y,gy){const hz=tl(x-1,y)===12||tl(x+1,y)===12||obj[id(x-1,y)]?.t==='gate'||obj[id(x+1,y)]?.t==='gate',vt=tl(x,y-1)===12||tl(x,y+1)===12,cx=x+.5,cz=y+.5,h=hash(x,y,31);
  const stone=h>.66?0x6a645c:h>.33?0x5c5750:0x746e64,cap=0x45413c;
  if((hz&&vt)||obj[id(x-1,y)]?.t==='gate'||obj[id(x+1,y)]?.t==='gate'){st.push([Bx(1.16,2.3,1.16),stone,cx,gy+1.1,cz,1,1,1,0,0,0,.14],[Bx(1.36,.18,1.36),cap,cx,gy+2.32,cz]);
    for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]])st.push([Bx(.34,.36,.34),stone,cx+a*.48,gy+2.58,cz+b*.48,1,1,1,0,0,0,.1]);return}
  const w=hz?1.02:.6,d=hz?.6:1.02;
  st.push([Bx(w,1.05,d),stone,cx,gy+.48,cz,1,1,1,0,0,0,.16],[Bx(hz?1.04:.72,.12,hz?.72:1.04),cap,cx,gy+1.06,cz]);
  if((x+y)&1)st.push([Bx(hz?.5:.6,.28,hz?.6:.5),stone,cx,gy+1.25,cz,1,1,1,0,0,0,.1]);
  if(h<.16)st.push([Bx(hz?.5:.64,.3,hz?.64:.5),0x3c4a2a,cx,gy+.14,cz])}
/* walls, fences, rocks and small plants, four rows of tiles to a slice */
function*buildScenery(ch){const x0=ch.ox,z0=ch.oz,x1=Math.min(W,x0+CH),z1=Math.min(H,z0+CH);
  const low=builder(),tall=builder(),st=[],wd=[],rk=[],vg=[],cw=paints({stone:stoneMat,plain:stdVC,shingle:roofMat},x0,z0),pv=painter(x0,z0);
  const town=SETT.find(s=>s.x>x0-s.r-4&&s.x<x1+s.r+3&&s.y>z0-s.r-4&&s.y<z1+s.r+3);
  for(let y=z0;y<z1;y++){if(y>z0&&!((y-z0)&3))yield;for(let x=x0;x<x1;x++){const t=tl(x,y),h=hash(x,y,13),gy=hW(x+.5,y+.5);
    if(t===5){ /* house walls are built with their house; this is only a stray wall tile */
      if(!houseAt.has(id(x,y))&&!annexAt.has(id(x,y)))st.push([Bx(1,.98,1),0x948d84,x+.5,.49,y+.5,1,1,1,0,0,0,.1])}
    else if(t===4){}
    else if(t===12&&inCourtyard(COURTYARD,x,y))courtWall(st,x,y,gy);
    else if(t>=13){if(t===14)sanctArt.wall(st,Bx,x,y)} /* the Sanctum's own stone (sanctum.js) */
    else if(t===12)arch.cityWall(x,y,hW(x+.5,y+.5)-.1,cw);
    else if(t===11&&inCourtyard(COURTYARD,x,y))props.paving(pv,x,y,'court');
    else if((t===11||(t===10&&h<.88))&&town&&Math.abs(x-town.x)<=town.r+3&&Math.abs(y-town.y)<=town.r+3)props.paving(pv,x,y,town.capital?'capital':town.type);
    else if(t===7){for(let k=0;k<4;k++)wd.push([Bx(.235,.07,1.02),hash(x,k,y)>.5?0x6a4a2e:0x5a3e26,x+.125+k*.25,.17,y+.5,1,1,1,0,(hash(k,x)-.5)*.04]);
      for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){if(tl(x+dx,y+dy)!==1)continue;const ox=x+.5+dx*.46,oz=y+.5+dy*.46,ry=dx?Math.PI/2:0;wd.push([Bx(1.02,.08,.09),0x5a3e24,ox,.82,oz,1,1,1,ry]);wd.push([Bx(1.02,.06,.07),0x5a3e24,ox,.52,oz,1,1,1,ry]);wd.push([Cy(.06,.07,.85,6),0x4a3220,ox,.5,oz])}}
    else wilds.tile(low,tall,x,y,t)}
  }
  yield;
  const around=housesNear(ch.cx,ch.cz);
  // garden hedges: a clipped segment either side of the path in front of house doors
  for(const hi of around){const[hx0,hy0,hx1,hy1]=HOUSES[hi];if(hx1<x0-3||hx0>x1+3||hy1<z0-3||hy0>z1+3)continue;
    let door=null;for(let hx=hx0;hx<=hx1&&!door;hx++)for(let hy=hy0;hy<=hy1;hy++)if((hx===hx0||hx===hx1||hy===hy0||hy===hy1)&&tl(hx,hy)===4&&(tl(hx-1,hy)===5||tl(hx+1,hy)===5||tl(hx,hy-1)===5||tl(hx,hy+1)===5)){door=[hx,hy];break}
    if(!door||houseInfo[hi].kind==='hall')continue;let nx=0,ny=0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(door[0]+a,door[1]+b)){nx=a;ny=b;break}
    if(!nx&&!ny)continue;const wx=ny,wz=nx;
    for(const sd of[-1,1]){const hx=door[0]+nx*2+wx*sd,hy=door[1]+ny*2+wz*sd;
      if(hx<x0||hx>=x1||hy<z0||hy>=z1||tl(hx,hy)!==0||obj[id(hx,hy)]||hash(hx,hy,131)<.35)continue;
      const gy2=hW(hx+.5,hy+.5),ry2=wx?0:Math.PI/2;
      /* the opened-out village has round bushes there instead of a clipped block */
      if(tended(hx,hy))vg.push([disp(Ic(.3,1),1.6,.12,hy),0x2f4623,hx+.5,gy2+.22,hy+.5,1.2,.85,1,hash(hy,hx,5)*3,0,0,.12]);
      else vg.push([Bx(.96,.5,.42),0x2f4623,hx+.5,gy2+.25,hy+.5,1,1,1,ry2,0,0,.06]);
      vg.push([disp(Ic(.3,0),1.8,.15,hx),0x3d5a26,hx+.5,gy2+.56,hy+.5,1,.55,1.05,hash(hx,hy,3)*3,0,0,.12]);
      vg.push([disp(Ic(.23,0),1.8,.15,hy+9),0x446231,hx+.5+wx*.17,gy2+.5,hy+.5+wz*.17,1,.5,1,hash(hy,hx,3)*3,0,0,.12]);
      if(hash(hx,hy,137)>.6)for(let k=0;k<4;k++)vg.push([Sp(.026,5,4),0xb03040,hx+.5+(hash(hx,hy,k+141)-.5)*.7,gy2+.55+hash(k,hy,hx)*.12,hy+.5+(hash(hy,hx,k+141)-.5)*.3])}}
  /* carts, wash lines, woodpiles and vegetable beds round the houses, in place of loose logs */
  const yd=painter(x0,z0);
  for(const hi of around){yield;if(houseInfo[hi].kind!=='hall')props.yard(yd,HOUSES[hi],houseDoors[hi],houseInfo[hi].style,houseInfo[hi].kind,[x0,z0,x1,z1])}
  for(const m of[pv.mesh(stdVC),yd.mesh(stdVC)])if(m)ch.bake.push(m);
  {const g=cw.group();if(g.children.length)ch.bake.push(g)}
  for(const[a,m]of[[st,stoneMat],[wd,woodMat],[rk,rockMat],[vg,vegMat]])if(a.length){yield;const g=shade(new THREE.Mesh(mk(a,x0,z0),m));g.position.set(x0,0,z0);ch.bake.push(g)}
  if(low.pos.length){yield;ch.low=natMesh(ch,low,false)}
  if(tall.pos.length){yield;natMesh(ch,tall,true)}
}
/* Per-building facts the renderer needs: the manner it is built in and its height, by settlement type */
const arch=architecture({mats:{stone:stoneMat,plain:stdVC,win:winMat,thatch:thatchMat,shingle:roofMat,ember:emberMat},hash,tl,obj,W,sigilOf,settlement:n=>SETT.find(s=>s.name===n)});
const pigment=(name,s,k)=>mute(parseInt(sigilOf(name).bg.slice(1),16),s,k);
const rooms=interiors({mats:{plain:stdVC,ember:emberMat},hash,tl,obj,W,pigment,barrel:arch.barrel});
const props=townProps({mats:{plain:stdVC},hash,hW,tl,obj,W,pigment,barrel:arch.barrel});
const hallArt=hallModels({mats:{plain:stdVC,ember:emberMat},hash,tl,obj,W,houses:HOUSES});
/* the Sovereign Hall (models/sovereign.js) and the closing scene of the last quest (finale-ui.js) */
const sovereignArt=sovereignModels({THREE,std,glow,addM,lin});
const paleArt=palehytheModels({THREE,std,glow,addM,lin,mk,woodMat,stoneMat});
const living=makeLiving({THREE,scene,view:$('view'),camera,ground:(x,y)=>gh(x,y),std,glow,halo:()=>glowDot,cut:cutaway,fire:(g,lift,size)=>{hearthFire(g,g.userData,1,size,lift)},animate:(g,on)=>on?animObjs.add(g):animObjs.delete(g),beast:k=>monBody(k),dialog:(h,b)=>dialog(h,()=>b(box)),closeDlg:()=>closeDlg(),msg:(t,c)=>msg(t,c),esc:t=>esc(t),send:(a,to)=>NET.living(a,to),names:k=>(GD.itemMap.get(k)?.name||k).toLowerCase()});
if(sovereign)scene.add(sovereignArt.floor(sovereign,hW));
let finaleScene=null;
function closingScene(p){
  /* the Chronicler's last words are read first: the scene waits for that window to shut */
  if(dlg.classList.contains('open')){const seen=new MutationObserver(()=>{if(dlg.classList.contains('open'))return;seen.disconnect();closingScene(p)});seen.observe(dlg,{attributes:true,attributeFilter:['class']});return}
  SFX.quest();
  const rise=sovereignArt.pages();scene.add(rise.group);
  finaleScene={rise,t0:performance.now(),was:[yaw,pitch,dist]};
  yaw=.5;pitch=.34;dist=7.2;
  showFinale({name:p.name,deeds:p.deeds,esc,onClose:()=>{if(!finaleScene)return;scene.remove(finaleScene.rise.group);[yaw,pitch,dist]=finaleScene.was;finaleScene=null}})}
function finaleFrame(now,dt){
  if(!finaleScene)return;
  finaleScene.rise.group.position.copy(pl.g.position);
  finaleScene.rise.update((now-finaleScene.t0)/1000);
  yaw+=dt*.12}
const nearestSett=(x,y)=>SETT.reduce((a,b)=>Math.hypot(b.x-x,b.y-y)<Math.hypot(a.x-x,a.y-y)?b:a,SETT[0]);
const houseInfo=HOUSES.map(([x0,y0,x1,y1,c,kind])=>{const s=nearestSett((x0+x1)/2,(y0+y1)/2);return Object.assign(arch.info([x0,y0,x1,y1],s.type),{kind,settle:s.name})});
/* the first village's roofs stand at their own heights, and some of its houses have sheds or wings built on */
const annexOf=new Map(),annexAt=new Set();
{const own=houseInfo.map((h,i)=>i).filter(i=>houseInfo[i].settle===START.name&&houseInfo[i].kind!=='hall');
  own.forEach((hi,n)=>{if(HOLLOWMERE_HEIGHTS[n])houseInfo[hi].wallH=HOLLOWMERE_HEIGHTS[n]});
  const byCorner=new Map(HOUSES.map((h,i)=>[id(h[0],h[1]),i]));
  for(const[x0,y0,x1,y1,hx,hy,type]of WG.annexes){const rect=[x0,y0,x1,y1],hi=byCorner.get(id(hx,hy));if(hi===undefined)continue;
    (annexOf.get(hi)||annexOf.set(hi,[]).get(hi)).push({rect,type});
    for(let y=rect[1];y<=rect[3];y++)for(let x=rect[0];x<=rect[2];x++)annexAt.add(id(x,y))}}
/* the one house in each place that carries its landmark */
const marked=new Set(Object.entries(LANDMARK).map(([name,[,kind]])=>houseInfo.findIndex(h=>h.settle===name&&h.kind===kind)));
const houseAt=new Map();HOUSES.forEach(([x0,y0,x1,y1],hi)=>{for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)houseAt.set(id(x,y),hi)});
/* each house is built by the chunk its first corner stands in */
const houseBins=new Map();HOUSES.forEach(([x0,y0],hi)=>fileIn(houseBins,chunkKey(x0,y0),hi));
const housesNear=(cx,cz)=>{const out=[];for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++)if(i>=0&&i<NCX)out.push(...houseBins.get(j*NCX+i)||[]);return out};

/* sea, rivers and seabed. The water and its bed are one patch that moves with the player, in steps
   of one ripple so the pattern never jumps. */
const WSIZE=512,SHORE=256;
const seabed=new THREE.Mesh(new THREE.PlaneGeometry(WSIZE+180,WSIZE+180).rotateX(-Math.PI/2),std(0x1c3436,1));seabed.position.y=-1.4;scene.add(seabed);
waterN.repeat.set(WSIZE/8,WSIZE/8);
const water=new THREE.Mesh(new THREE.PlaneGeometry(WSIZE,WSIZE,1,1).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:lin(0x14333c),roughness:.35,metalness:.1,transparent:true,normalMap:waterN,normalScale:new THREE.Vector2(.55,.55)}));
water.position.y=-.14;water.receiveShadow=true;scene.add(water);
/* a distance-to-shore map (one byte a tile) of the country round the player gives murky shallows and
   a moving foam line */
const shoreD=new Uint8Array(SHORE*SHORE),shorePx=new Uint8Array(SHORE*SHORE*4),shoreTex=new THREE.DataTexture(shorePx,SHORE,SHORE,THREE.RGBAFormat);
shoreTex.magFilter=shoreTex.minFilter=THREE.LinearFilter;
const shoreU={uShore:{value:shoreTex},uShoreAt:{value:new THREE.Vector2()},uPhase:{value:new THREE.Vector2()}};
let shoreX=-1e9,shoreY=-1e9;
function moveWater(x,y){const wx=Math.round(x/8)*8,wz=Math.round(y/8)*8;water.position.x=seabed.position.x=wx;water.position.z=seabed.position.z=wz;
  if(Math.abs(x-shoreX)<24&&Math.abs(y-shoreY)<24)return;shoreX=Math.floor(x);shoreY=Math.floor(y);const ox=shoreX-SHORE/2,oy=shoreY-SHORE/2;
  shoreWindow(tl,ox,oy,SHORE,shoreD,shorePx);shoreTex.needsUpdate=true;
  const turn=Math.PI*2;shoreU.uShoreAt.value.set(ox,oy);shoreU.uPhase.value.set((ox*2.1+oy*.7)%turn,(-oy*2.6)%turn)}
water.material.onBeforeCompile=s=>{Object.assign(s.uniforms,shoreU);s.uniforms.uTime=U.uTime;
  s.vertexShader='uniform vec2 uShoreAt;varying vec2 vW;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vW=(modelMatrix*vec4(position,1.)).xz-uShoreAt;`);
  s.fragmentShader='uniform sampler2D uShore;uniform float uTime;uniform vec2 uPhase;varying vec2 vW;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float sd=texture2D(uShore,vW*${(1/SHORE).toFixed(8)}).r;
    float wob=sin(uTime*1.3+vW.x*2.1+vW.y*.7+uPhase.x)*sin(uTime*.9-vW.y*2.6+uPhase.y);
    float deep=smoothstep(.08,.75,sd);
    diffuseColor.rgb=mix(diffuseColor.rgb*.95+vec3(.004,.008,.003),diffuseColor.rgb*.55,deep);
    diffuseColor.a=mix(.8,.96,deep);
    float foam=(1.-smoothstep(.0,.05,abs(sd-.17-wob*.045)))*.6+(1.-smoothstep(.0,.03,abs(sd-.36+wob*.07)))*.2;
    diffuseColor.rgb+=foam*diffuseColor.rgb*1.8;`).replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n reflectedLight.directSpecular*=.1; /* a glint, not a white sheet, when you look into a low sun */')};

waterDetail(water.material);
const emitters=[],roofs=[];
function buildHouse(ch,hi){const rect=HOUSES[hi],inf=houseInfo[hi],[x0,y0,x1,y1]=rect,door=houseDoors[hi];
  const feast=inf.kind==='hall',built=feast?{...inf,feast:true,kind:'house',style:'town',wallH:2.7,thatch:false}:inf;
  const b=arch.house(ch,hi,built,rect,door,0,marked.has(hi));
  ch.bake.push(b.still);
  for(const a of annexOf.get(hi)||[])ch.bake.push(arch.annex(ch,hi,inf,rect,a.rect,a.type,0));
  const glows=[],room=feast?hallArt.room(ch.ox,ch.oz,glows):rooms.room(ch.ox,ch.oz,rect,inf.kind,inf.style,door,inf.settle,.11,glows);
  ch.hearths.push(...glows);
  /* the Revel Hall's banners and sign: the low ones stay, the high ones lift with the upper walls */
  if(feast){const dress=hallArt.dressing(ch.ox,ch.oz,built.wallH);ch.bake.push(dress.still);if(dress.upper)b.upper.add(dress.upper)}
  /* the tops of the cut walls are only seen with the house open, so they come and go with its room */
  if(b.cap.children.length)room.add(...b.cap.children);
  /* the forge stands open, so its furniture is always in view; other rooms are drawn only once opened up */
  if(inf.kind==='smithy')ch.bake.push(room);else{room.visible=false;ch.g.add(room)}
  ch.roofGroups.push({grp:b.roof,upper:b.upper,room:inf.kind==='smithy'?null:room,x0,y0,x1,y1})}
/* each roof carries its own fade, as a vertex value, so all roofs still share their materials.
   Its shadow thins out with it, so nothing snaps and a lifted roof leaves a lit room. */
const roofDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
roofDepth.onBeforeCompile=s=>{s.vertexShader='attribute float aFade;varying float vFade;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFade=aFade;');
  s.fragmentShader='varying float vFade;\nfloat bay2(vec2 a){a=floor(a);return fract(a.x*.5+a.y*a.y*.75);}\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n if(vFade>0.){vec2 fc=mod(gl_FragCoord.xy,16.);if(vFade>bay2(.5*fc)*.25+bay2(fc)+.03)discard;}')};
/* a chunk's roofs are merged by material; each keeps the stretch of vertices that is its own */
function bakeRoofs(ch){if(!ch.roofGroups.length)return;const by=new Map(),box=new THREE.Box3();
  for(const rg of ch.roofGroups){const r={x0:rg.x0,y0:rg.y0,x1:rg.x1,y1:rg.y1,fade:0,shown:0,parts:[],up:0,upShown:0,upParts:[],top:0,room:rg.room};ch.roofs.push(r);
    /* the roof and the walls above the cut fade separately */
    for(const[grp,list]of[[rg.grp,r.parts],[rg.upper,r.upParts]]){grp.updateMatrixWorld(true);if(grp.children.length)r.top=Math.max(r.top,box.setFromObject(grp).max.y);
      grp.traverse(c=>{if(c.isMesh)fileIn(by,c.material,{mesh:c,list})})}}
  for(const[mat,list]of by){const{geo,ranges}=mergeMeshes(list.map(e=>e.mesh),ch.ox,ch.oz,null,null,hasMap(mat)),a=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count),1);geo.setAttribute('aFade',a);
    list.forEach((e,n)=>e.list.push({a,start:ranges[n][0],end:ranges[n][0]+ranges[n][1]}));
    const m=shade(new THREE.Mesh(uploadOnly(geo),mat));m.customDepthMaterial=roofDepth;place(ch,m)}
  ch.roofGroups=[]}
/* does the line from the eye to (x,y,z) pass through this building? */
function blocks(r,o,x,y,z){let t0=0,t1=1;
  for(const[a,b,lo,hi]of[[o.x,x,r.x0-.45,r.x1+1.45],[o.y,y,.3,Math.min(r.top,4.2)],[o.z,z,r.y0-.45,r.y1+1.45]]){const d=b-a;if(Math.abs(d)<1e-6){if(a<lo||a>hi)return false;continue}
    let u=(lo-a)/d,v=(hi-a)/d;if(u>v){const s=u;u=v;v=s}t0=Math.max(t0,u);t1=Math.min(t1,v);if(t0>t1)return false}
  return true}
/* A roof lifts when you are in or right beside the building, or when it hides you; the upper walls
   only when you are inside it or it hides you, so a house you merely walk past keeps its walls. */
function fadeRoofs(dt,x,y,z){const o=camera.position,rx=Math.cos(yaw)*.8,rz=-Math.sin(yaw)*.8;
  const ease=(v,want)=>cullNow?want:want>v?Math.min(1,v+dt*5):Math.max(0,v-dt*3);
  const paint=(parts,v)=>{for(const p of parts){p.a.array.fill(v,p.start,p.end);p.a.needsUpdate=true}renderer.shadowMap.needsUpdate=true};
  for(const r of roofs){if(Math.abs(r.x0-x)>40||Math.abs(r.y0-z)>40){if(r.room)r.room.visible=false;continue}
    const inside=x>r.x0-.1&&x<r.x1+1.1&&z>r.y0-.1&&z<r.y1+1.1,beside=x>r.x0-.7&&x<r.x1+1.7&&z>r.y0-.7&&z<r.y1+1.7;
    const hides=blocks(r,o,x,y+1.3,z)||blocks(r,o,x,y+.3,z)||blocks(r,o,x+rx,y+1,z+rz)||blocks(r,o,x-rx,y+1,z-rz);
    const want=beside||hides?1:0,up=inside||hides?1:0;
    if(r.fade!==want||r.shown!==want){r.fade=r.shown=ease(r.fade,want);paint(r.parts,r.fade)}
    if(r.up!==up||r.upShown!==up){r.up=r.upShown=ease(r.up,up);paint(r.upParts,r.up)}
    if(r.room)r.room.visible=r.fade>0||r.up>0}}

/* trees and rocks: instanced per chunk */
/* trees and rocks: instanced per chunk (shapes in models/trees.js and models/rocks.js) */
const WOODS=makeTrees(THREE),ORES=makeOres(THREE);
/* trees and rocks not drawn for the moment, while a stand-in falls or grows in their place */
const hiddenProps=new Set();
/* living crowns take no shadow: shading one another, they went black */
const GROVE=new Set(['pine',...TREE_KINDS]);
const GEO={
  ...WOODS.geo,...ORES.geo,
  stump:mk([[Cy(.2,.28,.4,10),0x4a3628,0,.2,0,1,1,1,0,0,0,.2],[Cy(.19,.19,.02,10),0xb39468,0,.41,0],[Cy(.1,.12,1.5,8),0x4a3628,.95,.12,.18,1,1,1,0,0,Math.PI/2,.2],[Cy(.105,.105,.03,9),0xb39468,.19,.12,.18,1,1,1,0,0,Math.PI/2,0],[Cy(.03,.05,.34,6),0x4a3628,1.15,.3,.18,1,1,1,0,0,.5,.2],[Cy(.11,.13,.32,9),0x503a2a,.45,.13,.62,1,1,1,0,Math.PI/2,0,.2],[Cy(.115,.115,.03,9),0xb39468,.45,.13,.79,1,1,1,0,Math.PI/2,0,0]]),
  ruin0:ruinGeo(0),ruin1:ruinGeo(1),ruin2:ruinGeo(2),standingstone:stoneGeo(),cairn:cairnGeo(),wildsign:wildsignGeo()};
/* which of them are plain props: no far shape of their own, and not scaled like growing things */
const PROPK={ruin0:rockMat,ruin1:rockMat,ruin2:rockMat,standingstone:rockMat,cairn:rockMat,wildsign:stdVC,deadtree:stdVC};
/* the old things scattered through the country */
function ruinGeo(v){const p=[],hs=[[1.35,.9,.55],[.5,.75,1.6],[1.1,.35,.8]][v];
  for(let k=0;k<3;k++){const x=-.33+k*.33,h=hs[k];p.push([Bx(.34,h,.42),[0x6e6a62,0x625e57,0x77736a][(k+v)%3],x,h/2-.04,0,1,1,1,0,0,0,.16]);p.push([Bx(.2+hash(k,v,3)*.1,.16,.34),0x55514a,x+.04,h+.02,0,1,1,1,hash(k,v)*.6,0,(hash(v,k)-.5)*.3,.1])}
  for(let k=0;k<4;k++)p.push([disp(Ic(.12+hash(k,v,5)*.08,0),2,.3,k+v),0x5c5850,-.4+hash(k,v,6)*.8,.06,(k%2?1:-1)*(.3+hash(v,k,7)*.15),1,.7,1,k,0,0,.14]);
  p.push([disp(Ic(.14,0),2,.3,v),0x3f4a2a,-.3+v*.3,.04,.24,1.4,.4,1,v,0,0,.2]);return mk(p)}
function stoneGeo(){return mk([[disp(Cy(.2,.36,1.75,6),2,.09,4),0x66625c,0,.84,0,1,1,.62,0,0,.05,.16],[disp(Ic(.21,0),2,.2,5),0x716d66,.01,1.72,0,1,.6,.65,0,0,0,.14],
  [Bx(.05,.55,.02),0x35322e,0,1.12,.19],[Bx(.24,.05,.02),0x35322e,0,1.22,.19],[disp(Ic(.2,0),2,.3,6),0x3f4a2a,-.14,.12,.18,1.3,.5,1,0,0,0,.2],[disp(Ic(.13,0),2,.3,7),0x4a4e34,.2,.5,.12,1,1,.5,0,0,0,.2]])}
function cairnGeo(){const p=[];[[.42,.12,0],[.33,.36,1],[.25,.56,2],[.19,.73,3],[.12,.87,4]].forEach(([r,y,k])=>p.push([disp(Ic(r,1),2.2,.16,k+9),k%2?0x6b675f:0x58544e,(hash(k,9)-.5)*.1,y,(hash(9,k)-.5)*.1,1,.52,1,k*1.3,0,0,.18]));
  for(let k=0;k<4;k++)p.push([disp(Ic(.11,0),2,.3,k),0x5c5850,Math.cos(k*1.7)*.48,.04,Math.sin(k*1.7)*.48,1,.6,1,k,0,0,.14]);return mk(p)}
/* the warning post on the edge of the Deepwild: a blood-dark board with a bone-pale skull */
function wildsignGeo(){return mk([[Cy(.055,.08,1.75,7),0x2e2218,0,.87,0,1,1,1,0,0,.03,.2],[Bx(.86,.62,.07),0x4e1712,0,1.42,.07,1,1,1,0,0,-.04,.1],[Bx(.94,.07,.1),0x241a12,0,1.75,.07,1,1,1,0,0,-.04],[Bx(.94,.07,.1),0x241a12,0,1.09,.07,1,1,1,0,0,-.04],
  [Sp(.155,9,7),0xc9bfa6,0,1.5,.11,1,.95,.45],[Bx(.15,.11,.05),0xb8ae96,0,1.33,.12],[Bx(.07,.065,.03),0x17100c,-.065,1.5,.18],[Bx(.07,.065,.03),0x17100c,.065,1.5,.18],[Bx(.025,.05,.03),0x17100c,0,1.41,.18],
  [Bx(.62,.055,.04),0xb8ae96,0,1.22,.12,1,1,1,0,0,.24],[Bx(.62,.055,.04),0xb8ae96,0,1.22,.12,1,1,1,0,0,-.24],[Cy(.02,.02,.2,5),0x241a12,-.3,1.82,.07],[Cy(.02,.02,.2,5),0x241a12,.3,1.84,.07],
  [disp(Ic(.14,0),2,.3,1),0x5c5850,.1,.05,.06,1,.6,1],[disp(Ic(.1,0),2,.3,2),0x514d46,-.14,.04,-.05,1,.6,1],[Bx(.13,.42,.02),0x7a1c14,.36,.88,.09,1,1,1,0,0,.1,.15]])}
/* far shapes live at the end of each geometry's own index, so switching is just a draw range */
const NEARN={...WOODS.counts,...ORES.counts};
{const draw=renderer.renderBufferDirect;renderer.renderBufferDirect=function(c,s,g,m,o,gr){const far=o.userData.far;
  if(far&&m.isMeshDepthMaterial){const{start,count}=g.drawRange;g.setDrawRange(far[0],far[1]);draw.call(this,c,s,g,m,o,gr);g.setDrawRange(start,count)}else draw.call(this,c,s,g,m,o,gr)}}
const regionOf=i=>WG.region[i];
const instKey=(o,i)=>!o?null:o.t==='tree'?o.k:o.t==='rock'?o.k:o.t==='ruin'?'ruin'+(i*7+((i/W)|0))%3:o.t==='stump'||o.t==='rockx'||PROPK[o.t]?o.t:null;
const isTreeK=k=>TREE_KINDS.includes(k)||k==='pine'||k==='stump'||k==='deadtree';
function rebuildChunkInst(ch){const x0=ch.ox,z0=ch.oz,x1=Math.min(W,x0+CH),z1=Math.min(H,z0+CH),list={};
  const here=[],woods=new Set();for(let y=z0;y<z1;y++)for(let x=x0;x<x1;x++){const i=id(x,y),kind=instKey(obj[i],i);if(!kind)continue;here.push([i,x,y,kind]);if(TREE_KINDS.includes(kind))woods.add(kind)}
  for(const[i,x,y,kind]of here){const k=shapeKey(kind,x,y,regionOf(i),y<WG.deepwildY,woods.size<(kind==='deadtree'?1:2));(list[k]=list[k]||[]).push(i)}
  for(const k in ch.inst)if(!list[k]){dropInst(ch.inst[k]);delete ch.inst[k]}
  for(const k in list){const ids=list[k],base=k.split('~')[0];let im=ch.inst[k];
    if(!im||im.userData.cap<ids.length){if(im)dropInst(im);const cap=Math.ceil(ids.length/8)*8;
      im=new THREE.InstancedMesh(view(GEO[k]),PROPK[base]||(LEAFY.has(base)?leafMat:isTreeK(base)?vegMat:rockMat),cap);im.userData.cap=cap;if(NEARN[k]){const[n,f]=NEARN[k];im.userData.far=[n,f];if(ch.far)im.geometry.setDrawRange(n,f);else im.geometry.setDrawRange(0,n)}im.castShadow=true;im.receiveShadow=!GROVE.has(base);ch.inst[k]=im;place(ch,im)}
    im.count=ids.length;im.userData.ids=ids;im.userData.hid=new Map();
    ids.forEach((i,n)=>{const x=i%W,y=(i/W)|0,h=hash(x,y,4),prop=PROPK[base]&&base!=='deadtree',big=!prop&&isTreeK(base)&&base!=='stump';let yaw=h*6.28,sc=big?.8+h*.45:.9+h*.3,tall=big?.85+hash(x,y,3)*.4:1;
      /* broken walls run the way their neighbours do, and the warning posts face the safe side */
      if(prop){sc=1;tall=1;if(k==='wildsign')yaw=(h-.5)*.3;else if(k.startsWith('ruin'))yaw=obj[id(x-1,y)]?.t==='ruin'||obj[id(x+1,y)]?.t==='ruin'?0:Math.PI/2;else{sc=.85+h*.35;tall=1}}
      _e.set(big?(hash(x,y,5)-.5)*.08:0,yaw,0);_q.setFromEuler(_e);
      _m.compose(_v.set(x-x0+.5+(big?(hash(x,y,8)-.5)*.25:0),gh(x,y)-.04,y-z0+.5+(big?(hash(x,y,6)-.5)*.25:0)),_q,_s.set(sc,sc*tall,sc));
      if(hiddenProps.has(i)){im.userData.hid.set(i,_m.clone());_m.scale(_v.set(0,0,0))}
      im.setMatrixAt(n,_m)});
    im.instanceMatrix.needsUpdate=true}}

/* the standing tree or rock on a tile, for whoever is working at it: its instance, its shape and where it is */
const nearViews=new Map();
function propAt(i){const ch=stream.live.get(chunkKey(i%W,(i/W)|0));if(!ch)return null;
  for(const k in ch.inst){const im=ch.inst[k],n=im.userData.ids?.indexOf(i)??-1;if(n<0||n>=im.count)continue;
    let geometry=nearViews.get(k);if(!geometry){geometry=view(GEO[k]);if(NEARN[k])geometry.setDrawRange(0,NEARN[k][0]);nearViews.set(k,geometry)}
    const matrix=new THREE.Matrix4(),kept=im.userData.hid.get(i);if(kept)matrix.copy(kept);else im.getMatrixAt(n,matrix);
    matrix.premultiply(new THREE.Matrix4().makeTranslation(ch.ox,0,ch.oz));const at=new THREE.Vector3().setFromMatrixPosition(matrix);
    return{i,n,mesh:im,geometry,material:im.material,matrix,x:at.x,y:at.y,z:at.z}}
  return null}

/* people: the geometry is built in ./models/figure.js. Figures that look alike share it, counted so that a
   player's old outfit is freed when the last figure wearing it is gone. */
const metal=c=>std(c,.32,.85);
const figCache=new Map();
function figGeo(c,wear,detail,grip){const key=JSON.stringify([c,wear,detail,grip]);let e=figCache.get(key);if(!e){e={key,geo:figureParts(c,wear,detail,grip),n:0};figCache.set(key,e)}e.n++;return e}
function figDrop(e){if(--e.n>0)return;for(const k in e.geo)e.geo[k].dispose();if(e.still)e.still.forEach(g=>g.dispose());figCache.delete(e.key)}
/* several of a model's parts as one geometry, in the space of `root` */
function joinParts(root,meshes){root.updateWorldMatrix(true,true);const inv=root.matrixWorld.clone().invert(),m=new THREE.Matrix4(),n3m=new THREE.Matrix3(),v=new THREE.Vector3(),out={position:[],normal:[],color:[],surf:[]};
  for(const mesh of meshes){m.multiplyMatrices(inv,mesh.matrixWorld);n3m.getNormalMatrix(m);const at=mesh.geometry.attributes;
    for(const k in out){const a=at[k];for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i);if(k==='position')v.applyMatrix4(m);else if(k==='normal')v.applyMatrix3(n3m).normalize();out[k].push(v.x,v.y,v.z)}}}
  const geo=new THREE.BufferGeometry();for(const k in out)geo.setAttribute(k,new THREE.Float32BufferAttribute(out[k],3));geo.computeBoundingSphere();return geo}
/* a standing figure in five draws (torso, head, legs, arms): head turn, arm sway and breathing still work */
function settle(f){const meshOf=p=>p.children.find(c=>c.isMesh),e=f.held,elbows=f.arms.map(a=>a.sh.children.find(c=>c.isGroup));
  const legs=f.legs.flatMap(l=>[meshOf(l.hip),meshOf(l.knee)]);
  if(!e.still)e.still=[joinParts(f.g,legs),...f.arms.map((a,i)=>joinParts(a.sh,[meshOf(a.sh),meshOf(elbows[i])]))];
  const lm=new THREE.Mesh(e.still[0],figureMat());lm.castShadow=lm.receiveShadow=true;f.g.add(lm);for(const l of f.legs)f.g.remove(l.hip);
  f.arms.forEach((a,i)=>{meshOf(a.sh).geometry=e.still[i+1];a.sh.remove(elbows[i])})}
function figure(c){const g=new THREE.Group(),X=shoulderX(c.female);g.rotation.order='YXZ'; /* so a lean is always the way it faces */
  const M=(par,y=0)=>{const m=new THREE.Mesh(undefined,figureMat());m.position.y=y;m.castShadow=m.receiveShadow=true;par.add(m);return m};
  const Pv=(x,y,par=g)=>{const p=new THREE.Group();p.position.set(x,y,0);par.add(p);return p};
  const torso=M(g,HIP_Y),head=M(g,HEAD_Y),skin=[];
  const legs=[-1,1].map(s=>{const hip=Pv(s*.095,HIP_Y),knee=Pv(0,-KNEE,hip);skin.push([M(hip),s<0?'hipL':'hipR'],[M(knee),s<0?'knL':'knR']);return{hip,knee}});
  const arms=[-1,1].map(s=>{const sh=Pv(s*X,SHOULDER_Y),el=Pv(0,-ELBOW,sh);skin.push([M(sh),s<0?'shL':'shR'],[M(el),s<0?'elL':'elR']);sh.rotation.z=s*.07;el.rotation.x=-.25;return{sh,el}});
  skin.push([torso,'torso'],[head,'head']);
  const f={g,legs,arms,torso,head,female:!!c.female,cape:null,held:null,two:null,bow:null,detail:'full',grip:[false,false],base:new THREE.Vector3(),slung:false,home:null,gripped:false,twisted:0,
    dress(wear){const e=figGeo(c,wear,f.detail,f.grip);if(f.held)figDrop(f.held);f.held=e;for(const[m,k]of skin)m.geometry=e.geo[k];
      if(e.geo.cape){if(!f.cape){f.cape=M(g,CAPE_Y);f.cape.position.z=-.14}f.cape.geometry=e.geo.cape;wearCape(f.cape,legs)}else if(f.cape){doffCape(f.cape);g.remove(f.cape);f.cape=null}},
    release(){crowd.restore(f);f.whip?.dispose();f.whip=null;doffCape(f.cape);if(f.held){figDrop(f.held);f.held=null}}};
  f.dress({});return f}
const crowd=makeCrowd({THREE,join:joinParts,material:figureMat});
const npcList=[];
const NPCLOOK={brannoc:{outfit:'captain',tunic:0x2c2a30,hair:0x8a8a84,beard:0x8a8a84,legs:0x1c1a1e,skin:0xc89a80,moustache:1,mailSleeve:1,helm:1,sword:1,shield:1,tabard:0x4a2a72,cape:0x2a1c44},sexton:{outfit:'trader',tunic:0x1a1c22,hair:0xb8b4ac,beard:0xb8b4ac,skin:0xc89a80,legs:0x101014,hood:0x14161c,cloak:0x1c2028,pants:1,staff:1},vey:{outfit:'trader',tunic:0x122420,hair:0x8a8a80,skin:0x9a7a68,legs:0x101412,hood:0x0e1c1a,cloak:0x1c3a30,pants:1,staff:1,female:1},crane:{outfit:'trader',tunic:0x2a1c14,hair:0x6a645c,beard:0x8a847a,skin:0xc98d6c,legs:0x17130f,hood:0x1a1210,cloak:0x241810,pants:1},hesk:{outfit:'trader',tunic:0x3a2a1a,hair:0x8a8278,beard:0x8a8278,skin:0xb88468,legs:0x1a140e,apron:0x2a1e14,flatcap:1,hat:0x1a1412,furCollar:1,tankard:1},ulla:{outfit:'smith',tunic:0x3a2418,hair:0x8a8078,skin:0xc08868,legs:0x1c1610,apron:0x4a3420,rolled:1,female:1},cael:{outfit:'trader',tunic:0x1c1a1c,hair:0x2a2624,beard:0x6a645c,skin:0xa8785c,legs:0x14120f,hood:0x121014,cloak:0x18141a,pants:1,staff:1},warden:{outfit:'guard',tunic:0x35281a,hair:0x6a6258,beard:0x6a6258,skin:0xc98d6c,legs:0x221a12,cape:0x4a1810,mailSleeve:1,furCollar:1,sword:1},broker:{outfit:'broker',tunic:0x2c4a38,hair:0x2a1a0c,skin:0xe0b090,legs:0x262228,tallhat:1,vest:0x8a7440,chain:1,scroll:1},
  reeve:{outfit:'reeve',tunic:0x6a2c2c,hair:0x3a2a1a,beard:0x3a2a1a,robe:1,skin:0xd8a888,furCollar:1,chain:1,flatcap:1,hat:0x2a1c1c},
  captain:{outfit:'captain',tunic:0x50555e,hair:0x6a6a6a,legs:0x34383e,skin:0xe0b090,moustache:1,mailSleeve:1,helm:1,sword:1,shield:1,tabard:0x7a2a24,cape:0x6a2420},
  inn:{outfit:'inn',tunic:0x7a4a32,hair:0x3a2414,skin:0xe8b898,apron:0xc8c0ac,rolled:1,moustache:1,tankard:1},
  smith:{outfit:'smith',tunic:0x4a3c34,hair:0x1a1410,skin:0xb07a55,bald:1,beard:0x1a1410,bareArms:1,apron:0x6a4a2e,hammer:1},
  banker:{outfit:'banker',tunic:0x2a3c68,hair:0xc9b07a,legs:0x26262c,skin:0xe0b090,robe:1,flatcap:1,hat:0x23262e,chain:1,book:1},
  trader:{outfit:'trader',tunic:0x8a6432,hair:0x3a2414,beard:0x3a2414,skin:0xae7a55,legs:0x4a3c2c,broadhat:1,pack:1},
  elder:{outfit:'elder',tunic:0x6a6258,hair:0x848482,beard:0x929290,longBeard:1,hairStyle:1,skin:0xd8a888,robe:1,rosary:1,staff:1},
  barnaby:{outfit:'inn',tunic:0x7a1c22,hair:0x8a8a8a,beard:0x9a948c,moustache:1,skin:0xe8b898,robe:1,vest:0xb08a34,chain:1,tallhat:1,tankard:1},
  bard:{outfit:'bard',tunic:0x24563c,hair:0x4a2e18,skin:0xd8a888,legs:0x2c2a3a,flatcap:1,hat:0x6a2030,cape:0x22386a},
  miller:{outfit:'inn',tunic:0x8a8272,hair:0x8a8a8a,beard:0x9a948c,skin:0xd8a888,apron:0xc8c0ac,rolled:1,flatcap:1,hat:0x4a443a},
  courier:{outfit:'trader',tunic:0x3a4438,hair:0x1a1410,skin:0xc98d6c,legs:0x26221c,hood:0x2a3228,cloak:0x2a3228,female:1,pants:1,pack:1},
  tanner:{outfit:'smith',tunic:0x4a3020,hair:0x2a1a0c,skin:0xb07a55,bald:1,beard:0x3a2414,bareArms:1,apron:0x5a3418},
  fletcher:{outfit:'inn',tunic:0x2e3a2a,hair:0x6a6a6a,skin:0xe8b898,female:1,apron:0x4a3a28,hood:0x1e1c1a,quiver:1},
  spinner:{outfit:'inn',tunic:0x4a3a48,hair:0x929290,skin:0xd8a888,female:1,robe:1,hood:0x2a2630,apron:0x6a6258},
  shepherd:{outfit:'trader',tunic:0x6a5a40,hair:0x4a2e18,beard:0x5a3a20,skin:0xae7a55,legs:0x3b3328,broadhat:1,cloak:0x4a4030,staff:1},
  bogwife:{outfit:'inn',tunic:0x3a3428,hair:0x5a5a52,skin:0xc9a080,female:1,hood:0x26281e,cloak:0x2e3022,apron:0x2a2418},
  salter:{outfit:'smith',tunic:0x4a5458,hair:0x6a6a6a,beard:0x8a8a86,skin:0xc98d6c,bald:1,apron:0x6a645a},
  steelman:{outfit:'smith',tunic:0x2e2e34,hair:0x1a1410,skin:0xae7a55,beard:0x1a1410,bareArms:1,apron:0x241e1a,hammer:1},
  rookkeeper:{outfit:'elder',tunic:0x222228,hair:0x929290,skin:0xe0b090,female:1,hood:0x141418,cloak:0x141418,staff:1},
  potter:{outfit:'inn',tunic:0x7a4a32,hair:0x3a2414,skin:0xb07a55,female:1,apron:0x8a6a50,rolled:1},
  burner:{outfit:'trader',tunic:0x1e1c1a,hair:0x0e0c0a,beard:0x14100c,skin:0x8a6450,legs:0x14120f,flatcap:1,hat:0x141210},
  ostler:{outfit:'trader',tunic:0x5a4026,hair:0x6a4a2a,beard:0x6a4a2a,skin:0xd8a888,legs:0x3a3024,broadhat:1},
  apothecary:{outfit:'inn',tunic:0x2e3a34,hair:0x3a3230,skin:0xd2a484,female:1,robe:1,hood:0x1e2824},
  herbalist:{outfit:'inn',tunic:0x3a3424,hair:0xc8c2b4,skin:0xc89878,robe:1},
  weaver:{outfit:'inn',tunic:0x3a3a4a,hair:0xb0aca4,skin:0xd8a888,female:1,robe:1,hood:0x282830},
  boatman:{outfit:'trader',tunic:0x3a4a52,hair:0x3a3a3a,beard:0x5a5a58,skin:0xae7a55,legs:0x26262a,hood:0x22282c,staff:1},
  crofter:{outfit:'inn',tunic:0x4a4030,hair:0x929290,skin:0xd8a888,female:1,apron:0x3a2e1c,broadhat:1},
  watchman:{outfit:'smith',tunic:0x2c3040,hair:0x2a1a0c,skin:0xc98d6c,beard:0x2a1a0c,flatcap:1,hat:0x1c1e24,cloak:0x22242c},
  slagger:{outfit:'smith',tunic:0x33261f,hair:0x6a3a1a,skin:0xb07a55,female:1,apron:0x1e1a18,bareArms:1,hammer:1},
  orchardman:{outfit:'inn',tunic:0x3a4a2a,hair:0x929290,beard:0xb0aca4,longBeard:1,skin:0xd8a888,flatcap:1,hat:0x3a3a24},
  trapper:{outfit:'trader',tunic:0x4a3a28,hair:0x1a1410,skin:0x9a6a48,female:1,pants:1,legs:0x2c2820,hood:0x2c2a20,pack:1},
  smuggler:{outfit:'trader',tunic:0x26242a,hair:0x1a1410,skin:0xc98d6c,hood:0x17161a,cloak:0x17161a,pants:1,legs:0x1c1c20},
  sawyer:{outfit:'smith',tunic:0x6a3a26,hair:0x4a2e18,beard:0x4a2e18,skin:0xc98d6c,bareArms:1,apron:0x4a3a28},
  mason:{outfit:'smith',tunic:0x55524c,hair:0x6a5a4a,skin:0xc98d6c,beard:0x6a5a4a,apron:0x3a3a3c,hammer:1},
  chronicler:{outfit:'elder',tunic:0x1c181a,hair:0xc8c8c8,beard:0xb8b8b4,longBeard:1,hairStyle:1,skin:0xc9a890,robe:1,furCollar:1,chain:1,book:1,hood:0x4a1014},
  wren:{outfit:'wren',tunic:0x4a5c34,hair:0x8a3a1a,skin:0xe8b898,hood:0x2c4a2a,cloak:0x2c4a2a,female:1,pants:1,quiver:1,legs:0x4a3a2a}};
/* the people the quests speak of by name: each wears a trade's clothes in their own colour */
for(const[k,base,tunic]of[['orrin','boatman',0x4a3a2a],['nameless','smuggler',0x2a2a30],['widow','spinner',0x1e1c22],['gammer','spinner',0x5a4a5a],['loomwife','weaver',0x6a3a3a],['seamstress','potter',0x3a4a5a],['clerk','banker',0x3a3a3a],['keeperwidow','crofter',0x3a3a4a],['falconheir','shepherd',0x5a4a2a],['turnedpoacher','smuggler',0x3a5a42],['mourner','bogwife',0x2f4f4f],['forager','shepherd',0x3a5a42],['engineer','steelman',0x5a4a3a],['powderman','sawyer',0x3a3430],['carter','ostler',0x7a6a4a],['scout','trapper',0x3a4a3a],['ferrywoman','boatman',0x1e2a2e],['chandler','spinner',0x4a3a1a],['bellman','watchman',0x26222a],['limner','potter',0x4a4438]])NPCLOOK[k]={...NPCLOOK[base],tunic};

/* The Revel Hall: balloons, the countdown, the chest and lever screens (revel.js). */
const hallRect=HOUSES.find(h=>h[5]==='hall')||[0,0,0,0];
const revel=createRevel({THREE,scene,camera,hall:hallRect,net:NET,sfx:{get muted(){return SFX.muted},get musicOn(){return SFX.musicOn},bus:()=>SFX.bus(),coin:()=>SFX.coin(),door:()=>SFX.door(),quest:()=>SFX.quest(),crack:()=>SFX.crackle()},
  dlg:document.getElementById('dlg'),box:document.getElementById('box'),dialog:(...a)=>dialog(...a),closeDlg:()=>closeDlg(),msg:(...a)=>msg(...a),esc,icon:k=>icon(k),item:k=>ensureItem(k),pack:()=>S.inv,me:()=>P,
  floorY:(x,y)=>gh(x,y),proj:(x,y,z)=>proj(x,y,z),lowQuality:()=>Q===QT.low,calm:()=>!!calmQuery?.matches,stop:()=>{P.act=null;P.path=[]},view:document.getElementById('view'),walkTo:(x,y)=>walkTo(x,y),player:id=>remotes.get(id),
  figureAt:id=>id===myId?pl.g.position:remotes.get(id)?.f.g.position});

/* The Thistlecombe Solstice Fair (fair.js). */
const glowDot=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,1,32,32,31);r.addColorStop(0,'rgba(255,255,255,.9)');r.addColorStop(.35,'rgba(255,255,255,.3)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const fairTone=(f0,len,type,vol,slide=0,when=0)=>{const b=SFX.bus();if(!b||SFX.muted)return;const t=b.ac.currentTime+when,o=b.ac.createOscillator(),g=b.ac.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);if(slide)o.frequency.linearRampToValueAtTime(f0+slide,t+len);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(b.out);o.start(t);o.stop(t+len+.05)};
const magicUI=makeMagicUI({net:NET,holdForMenu:el=>holdForMenu(el),esc,msg:(...a)=>msg(...a),level:k=>L(k),count:k=>count(k),icon:k=>icon(k),itemName:k=>ensureItem(k).n,
  pack:()=>S.inv.map(s=>s&&{id:s.id,value:ensureItem(s.id).gd?.value??0,tradeable:ensureItem(s.id).gd?.tradeable!==false}),dialog:(html,bind)=>dialog(html,bind&&(()=>bind(box))),closeDlg:()=>closeDlg(),
  staff:()=>{const d=S.eq8[0]&&ensureItem(S.eq8[0]).gd;return d?.equip?.weaponType==='staff'?{element:d.equip.element??null,tier:d.look?.tier??1,key:S.eq8[0]}:null},
  online:()=>NET.online,orbs:document.getElementById('orbs'),open:()=>document.querySelector('#tabs [data-t=spells]').click(),rerender:()=>{if(tab==='spells')render()}});
const fair=createFair({THREE,scene,camera,net:NET,layout:fairLayout(WG),glowTex:glowDot,wickLit:()=>magicUI.wickLit(),
  sfx:{whoosh:()=>fairTone(520,.18,'sine',.04,-300),thud:()=>fairTone(130,.12,'triangle',.09,-60),bell:()=>[0,.18,.36].forEach((d,i)=>fairTone([988,1175,1480][i],1.1,'sine',.07,0,d)),
    choir:()=>[[262,330,392],[294,370,440],[349,440,523],[392,494,587]].forEach((ch,i)=>ch.forEach(f=>fairTone(f,1.3,'triangle',.035,2,i*.95)))},
  dialog:(...a)=>dialog(...a),box:document.getElementById('box'),dialogOpen:()=>dlg.classList.contains('open'),closeDlg:()=>closeDlg(),msg:(...a)=>msg(...a),hint:t=>setHint(t),esc,icon:k=>icon(k),count:k=>count(k),
  me:()=>P,myId:()=>myId,floorY:(x,y)=>gh(x,y),proj:(x,y,z)=>proj(x,y,z),lowQuality:()=>Q===QT.low,calm:()=>!!calmQuery?.matches,stop:()=>{P.act=null;P.path=[]},view:document.getElementById('view'),
  figure:c=>figure(c),figureAt:i=>i===myId?pl.g.position:remotes.get(i)?.f.g.position,worn:()=>S.eq8,night:()=>NIGHT,south:WG.deepwildY,indoors:()=>!!sanctumZone(P.x,P.y)||!!roofAt(P.x,P.y),
  houses:HOUSES,snowOn:[[[terrainMat,roofMat,thatchMat,stoneMat,woodMat,stdVC,rockMat]],[[vegMat,leafMat],{from:.12,amount:.8}],[[grassMat],{flat:true,amount:.8}]],
  others:()=>[...remotes].map(([i,r])=>[i,r.eq,r.f.g.position]),
  figures:()=>[[myId,S.eq8,pl.g.position,pl,P.x,P.y,P.path.length>0],...[...remotes].map(([i,r])=>[i,r.eq,r.f.g.position,r.f,r.x,r.y,r.x!==r.px||r.y!==r.py])],
  fireNear:(x,y)=>{for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const o=inb(x+i,y+j)&&obj[id(x+i,y+j)];if(o&&(o.t==='fire'||o.t==='campfire'||o.t==='brazier'||o.t==='hearth'&&o.lit))return true}return false},
  redress:()=>{gearKey='';updateGear()}});
fairRef=fair;
const forge=createForgeUI({atWork:(who,info)=>works.tell(who===myId?'me':who,info),THREE,scene,net:NET,view:document.getElementById('view'),esc,groundY:(x,z)=>gh(Math.floor(x),Math.floor(z)),me:()=>P,streamer:()=>streamer,sfx:{crack:()=>SFX.crack(),boom:()=>{SFX.crack();SFX.wildIn()},wildIn:()=>SFX.wildIn()},
  where:i=>i===myId?[P.x+.5,P.y+.5]:(r=>r?[r.f.g.position.x,r.f.g.position.z]:null)(remotes.get(i)),
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;gearKey='';updateGear();SFX.wildIn()},onLeave:()=>{P.act=null;P.path=[];gearKey='';updateGear();render()}});
fwRef=forge;
const cru=createCrucibleUI({THREE,scene,net:NET,view:document.getElementById('view'),esc,icon:k=>{ensureItem(k);return icon(k)},itemName:k=>ensureItem(k).n,groundY:(x,y)=>gh(x,y),me:()=>P,streamer:()=>streamer,
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;gearKey='';updateGear();SFX.wildIn()},onLeave:()=>{P.act=null;P.path=[];gearKey='';updateGear();render()}});
cruRef=cru;
let vigCam=null;
const vig=createLongNightUI({THREE,net:NET,stoneMap:stoneTex,view:document.getElementById('view'),esc,icon:k=>{ensureItem(k);return icon(k)},myId:()=>myId,figureOf:i=>i===myId?pl.g:remotes.get(i)?.f.g,lieYaw:()=>yaw+Math.PI/2,
  fire:(g,u)=>hearthFire(g,u,1,1),light:(x,y,z)=>BUILD?.emitters.push([x,y,z,.5]),
  /* the chapel is longer east to west than north to south, so a tall screen looks along it; your own view comes back after */
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;gearKey='';updateGear();vigCam=[yaw,pitch,dist];const tall=innerHeight>innerWidth;yaw=tall?Math.PI/2:0;pitch=1.02;dist=tall?17:14},
  onLeave:()=>{P.act=null;P.path=[];gearKey='';updateGear();if(vigCam)[yaw,pitch,dist]=vigCam;vigCam=null;render()}});
vigRef=vig;
const bst=createBastionUI({THREE,scene,net:NET,view:document.getElementById('view'),stoneMap:stoneTex,height:(x,y)=>gh(x,y),light:(x,y,z)=>BUILD?.emitters.push([x,y,z,.5]),cut:cutaway,fire:bastionFire,snuff:g=>animObjs.delete(g),me:()=>[P.x,P.y],myId:()=>myId,foeFigure:sid=>srvMons.get(sid)?.r.g,
  guard:()=>{const f=figure({tunic:0x4a2a72,legs:0x1c1a1e,skin:0xc89a80,helm:1,sword:1,shield:1,mailSleeve:1});settle(f);return f.g},
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;gearKey='';updateGear();SFX.wildIn()},onLeave:()=>{P.act=null;P.path=[];gearKey='';updateGear();render()}});
bstRef=bst;
/* the warband: what the D-pad and keys set it on is whoever you have locked, else the server picks */
const warband=createWarbandUI({THREE,scene,net:NET,view:document.getElementById('view'),creature:k=>creature(k,modelMat(),ghostMat()),height:(x,y)=>gh(x,y),
  foeFigure:sid=>srvMons.get(sid)?.r.g,foes:()=>bst.on?[...srvMons.values()].filter(m=>!m.dead).map(m=>m.r.g):[],chosen:()=>padRef?.target?.srv??null});
warbandRef=warband;
/* fallen doorways stand in the way of walking like anything else on a tile; the stones themselves are drawn by the Vault */
const RUBBLE={t:'vault',k:'rubble'};
const vault=createVaultUI({THREE,scene,net:NET,view:document.getElementById('view'),esc,groundY:(x,y)=>gh(x,y),me:()=>P,width:W,
  block:(list,on)=>{for(const i of list)if(on)obj[i]=RUBBLE;else if(obj[i]===RUBBLE)obj[i]=null},walkTo:(x,y)=>walkTo(x,y),hemi,sun,renderer,outdoors:()=>[water,seabed,sky,skyDome,ambient.group,horizon.mesh,weather.group], /* some are made further down */
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;SFX.wildIn()},onLeave:()=>{P.act=null;P.path=[];render()}});
vaultRef=vault;
const gal=createGallowsUI({THREE,scene,net:NET,view:document.getElementById('view'),esc,groundY:(x,y)=>gh(x-.5,y-.5),creature:k=>creature(k,modelMat(),ghostMat()),streamer:()=>streamer,
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;P.path=[];galView??={yaw,pitch,dist};SFX.wildIn()},
  onLeave:()=>{P.act=null;P.path=[];if(galView)({yaw,pitch,dist}=galView);galView=null;rEx=null}});
galRef=gal;
Object.assign(MD,CONVOY_MONSTERS);
for(const[k,n]of[['0','Ash Sworn'],['1','Ember Sworn'],['hound0','Ash Hound'],['hound1','Ember Hound']])MD['event_cmd_'+k]={n,lvl:40,hp:75,atk:1,def:30,max:0,spd:5,ag:0,col:'#3a2a1a',drop:[],resp:999};
MD.caravan_wagon={n:'Deepwild supply wagon',lvl:40,hp:250,atk:1,def:30,max:0,spd:8,ag:0,col:'#4c3018',drop:[],resp:999};
ctlRef=createControlUI({THREE,scene,net:NET,view:document.getElementById('view'),esc,std,glow,halo:()=>glowDot,cut:cutaway,fire:(g,lift,size)=>{hearthFire(g,g.userData,1,size,lift)},animate:(g,on)=>on?animObjs.add(g):animObjs.delete(g),beast:k=>monBody(k),groundY:(x,y)=>gh(x,y),me:()=>P,sound:()=>SFX.horn()});
cmdRef=createCommanderUI({THREE,scene,net:NET,view:document.getElementById('view'),esc,std,world,tileAt:tl,groundY:(x,y)=>gh(x,y),me:()=>P,myId:()=>myId,monBody:k=>monBody(k),cut:cutaway,fire:(g,lift,size,green)=>bastionFire(g,lift,size,green),quench:g=>animObjs.delete(g),seal:()=>{ensureItem('iron_full_helm');return icon('iron_full_helm')},sound:()=>SFX.horn(),
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;gearKey='';updateGear();SFX.wildIn()},onLeave:()=>{P.act=null;P.path=[];gearKey='';updateGear();render()}});
cvyRef=createConvoyUI({THREE,scene,net:NET,view:document.getElementById('view'),esc,icon:k=>{ensureItem(k);return icon(k)},ensureItem,std,glow,halo:()=>glowDot,cut:cutaway,fire:(g,lift,size)=>{hearthFire(g,g.userData,1,size,lift)},animate:(g,on)=>on?animObjs.add(g):animObjs.delete(g),beast:k=>monBody(k),figure,equip:(f,eq)=>equipFigure(f,eq),slots:11,pose:{walk:(...a)=>poseWalk(...a),fight:(...a)=>poseFight(...a)},groundY:(x,y)=>gh(x,y),project:(x,y,z)=>proj(x,y,z),me:()=>P,angleTo:(m,x,y)=>Math.atan2(x-m.x,y-m.y),
  onEnter:()=>{closeDlg();closeCtx();sheet.classList.remove('open');P.act=null;pendingPick=null;gearKey='';updateGear();SFX.wildIn();yaw=.0;pitch=.85;dist=15},onLeave:()=>{P.act=null;P.path=[];gearKey='';updateGear();render()}});
const bones=createLiarsBonesUI({THREE,net:NET,view:document.getElementById('view'),esc,streamer:()=>streamer,onOpen:()=>{closeDlg();closeCtx()},me:()=>P,spot:(i=>[i%W,(i/W)|0])(obj.findIndex(o=>o?.t==='bones')),
  sfx:{boneShake:()=>SFX.boneShake(),boneLiar:()=>SFX.boneLiar(),boneLift:d=>SFX.boneLift(d)}});
bonesRef=bones;

/* interactive objects */
/* Settlement banners, in the sigil's colours. */
const bannerTexCache={};
function bannerTexture(sg){const key=sg.bg+sg.g;if(bannerTexCache[key])return bannerTexCache[key];const cv=document.createElement('canvas');cv.width=96;cv.height=144;const x=cv.getContext('2d'),gl=GLYPHS[sg.g];
  x.fillStyle=sg.bg;x.fillRect(0,0,96,144);x.strokeStyle=sg.fg;x.lineWidth=5;x.strokeRect(4,4,88,136);
  x.save();x.translate(48,50);x.scale(2.7,2.7);x.translate(-12,-12);x.fillStyle=sg.fg;x.fill(new Path2D(gl.p));if(gl.c){x.fillStyle=sg.bg;x.fill(new Path2D(gl.c))}x.restore();
  x.globalCompositeOperation='destination-out';x.beginPath();x.moveTo(28,144);x.lineTo(48,116);x.lineTo(68,144);x.closePath();x.fill();x.globalCompositeOperation='source-over';
  const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;bannerTexCache[key]=t;return t}
const boardTexCache={};
function boardTexture(name){if(boardTexCache[name])return boardTexCache[name];const cv=document.createElement('canvas');cv.width=256;cv.height=168;const x=cv.getContext('2d');
  x.fillStyle='#e8d6aa';x.fillRect(0,0,256,168);x.strokeStyle='#7a5c30';x.lineWidth=8;x.strokeRect(4,4,248,160);
  x.fillStyle='#3a2812';x.font='bold 20px Georgia,serif';x.textAlign='center';x.fillText('THE EXCHANGE',128,34);
  x.font='13px Georgia,serif';x.fillStyle='#5a4020';x.fillText('— '+name+' —',128,54);
  const picks=['tin_bar','bronze_bar','iron_bar','ash_logs','oak_logs','coal','minnow','pike'].map(k=>itemDef(k)).filter(d=>d&&d.value>0).slice(0,8);
  picks.forEach((d,i)=>{const nx=18+(i%2)*118,ny=68+((i/2)|0)*24;x.fillStyle=i%2?'#efe0ba':'#e2d0a0';x.fillRect(nx,ny,104,19);x.fillStyle='#3a2812';x.font='11px Georgia,serif';x.textAlign='left';x.fillText(d.name.slice(0,13),nx+6,ny+13);x.textAlign='right';x.fillText(d.value+'c',nx+98,ny+13);x.textAlign='center'});
  for(let r=picks.length;r<4;r++)for(let c=0;c<2;c++){const nx=18+c*118,ny=68+r*24;x.fillStyle=r%2?'#efe0ba':'#e2d0a0';x.fillRect(nx,ny,104,19);x.fillStyle='rgba(90,64,32,.55)';for(let l=0;l<2;l++)x.fillRect(nx+6,ny+6+l*7,60+((r*7+c*13+l*29)%30),2)}
  const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;boardTexCache[name]=t;return t}
function makeObj(o,i){const x=i%W,y=(i/W)|0,g=new THREE.Group();g.position.set(x+.5,o.t==='spot'?-.12:gh(x,y),y+.5);const u=g.userData;
  if(o.t==='spot'){u.rings=[0,1,2].map(()=>{const r=addM(g,new THREE.RingGeometry(.18,.22,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.5,depthWrite:false}),0,0,0);return r});
    u.fish=addM(g,Sp(.05,8,6),o.k==='voideel'?glow(0x3fe0e0,2.4):o.k==='lantern'?glow(0xd8a040,2.6):o.k==='pallid'?glow(0x9ab8b0,.8):std(o.k==='tunny'?0x6a9ab8:o.k==='gravecarp'?0x6a6a52:o.k==='sturgeon'?0x4a5460:o.k==='pike'?0x8a9a70:0x9aaab0,.3,.4),0,0,0);u.fish.scale.set(.6,.5,1.6);u.anim=1}
  else if(o.t==='fire'){g.add(new THREE.Mesh(mk([[Cy(.06,.07,.65,7),0x3e2a1c,0,.07,0,1,1,1,0,0,Math.PI/2,.3],[Cy(.06,.07,.65,7),0x2e1e14,0,.13,0,1,1,1,Math.PI/2,0,Math.PI/2,.3],...Array.from({length:8},(_,k)=>[disp(Ic(.08,0),3,.3,k),0x6a6660,Math.cos(k*.785)*.38,.04,Math.sin(k*.785)*.38,1,.7,1,k])]),VC({roughness:.9})));
    hearthFire(g,u,o.n||1)}
  else if(o.t==='campfire'){g.add(new THREE.Mesh(mk([...[0,1,2].map(k=>[Cy(.05,.065,.7,6),k%2?0x3e2a1c:0x2e1e14,Math.cos(k*2.1)*.13,.11,Math.sin(k*2.1)*.13,1,1,1,-k*2.1,0,1.25,.2]),...Array.from({length:9},(_,k)=>[disp(Ic(.11,0),3,.3,k),k%2?0x66625c:0x57534d,Math.cos(k*.7)*.48,.05,Math.sin(k*.7)*.48,1,.7,1,k,0,0,.12]),
      [Bx(.9,.2,.24),0x4a3424,0,.12,-1.0,1,1,1,0,0,0,.14],[Bx(.24,.2,.8),0x3e2c1e,1.0,.12,.1,1,1,1,0,0,0,.14]]),stdVC));
    u.fl=[[0xff3a0a,.19,.62,5],[0xff8a1a,.13,.46,6],[0xffd060,.07,.3,8]].map(([c,r,h,k])=>addM(g,Co(r,h,7),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.1+h/2,0));u.anim=1;u.fire=1}
  else if(o.t==='furnace'){g.add(new THREE.Mesh(mk([[Bx(1,1.15,.95),0x8a8279,0,.58,0,1,1,1,0,0,0,.08],[Bx(1.06,.12,1),0x5a5550,0,1.18,0],[Bx(.4,.9,.4),0x7a7269,.22,1.6,-.18,1,1,1,0,0,0,.08]]),stoneMat));u.glow=addM(g,Bx(.5,.36,.04),glow(0xff6a1a,5),0,.36,.47);addM(g,Bx(.62,.08,.1),std(0x2a2a2a,.5,.6),0,.57,.47);u.anim=1;u.fire=1}
  else if(o.t==='anvil'){g.add(new THREE.Mesh(mk([[Cy(.22,.26,.5,10),0x4a3628,0,.25,0]]),woodMat));const a=metal(0x3c3e44);addM(g,Bx(.22,.14,.18),a,0,.57,0);addM(g,Bx(.62,.12,.24),a,0,.69,0);addM(g,Co(.07,.26,6),a,.43,.69,0).rotation.z=-Math.PI/2}
  else if(o.t==='range'&&o.k==='pit'){g.add(new THREE.Mesh(mk([...Array.from({length:9},(_,k)=>[disp(Ic(.11,0),3,.3,k),k%2?0x5a5650:0x45423e,Math.cos(k*.7)*.42,.06,Math.sin(k*.7)*.42]),...[0,1,2].map(k=>[Cy(.05,.06,.6,6),k%2?0x3e2a1c:0x2e1e14,0,.11,0,1,1,1,-k*2.1,0,1.3,.2]),
      [Cy(.03,.035,1.05,6),0x2a2624,-.46,.52,0],[Cy(.03,.035,1.05,6),0x2a2624,.46,.52,0],[Cy(.022,.022,1,6),0x2a2624,0,1.0,0,1,1,1,0,0,Math.PI/2],[Cy(.17,.12,.22,10),0x17171a,0,.66,0]]),VC({roughness:.8})));
    u.fl=[[0xff3a0a,.2,.5,5],[0xff8a1a,.13,.4,6],[0xffd060,.07,.27,8]].map(([c,r,h,k])=>addM(g,Co(r,h,7),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.08+h/2,0));u.anim=1;u.fire=1}
  else if(o.t==='fence'){g.rotation.y=o.k==='y'?Math.PI/2:0;g.add(new THREE.Mesh(mk([[Cy(.07,.09,.95,6),0x3a2a1c,-.42,.46,0,1,1,1,0,.03,.04,.16],[Cy(.07,.09,.88,6),0x46321f,.1,.42,0,1,1,1,0,-.02,-.05,.16],[Bx(1.04,.09,.07),0x52391f,0,.66,0,1,1,1,0,0,.02,.14],[Bx(1.04,.08,.07),0x46301c,0,.34,0,1,1,1,0,0,-.03,.14]]),woodMat))}
  else if(o.t==='gate'){const iron=metal(0x34343c);
    g.add(new THREE.Mesh(mk([[Bx(1.04,.46,.9),0x55514a,0,2.12,0,1,1,1,0,0,0,.1],[Bx(.34,.3,.74),0x6a645c,-.33,2.5,0],[Bx(.34,.3,.74),0x6a645c,.33,2.5,0]]),stoneMat));
    for(let k=0;k<6;k++){const sx=-.4+k*.16;addM(g,Cy(.028,.028,1.9,6),iron,sx,.98,0);addM(g,Co(.045,.14,6),iron,sx,.05,0).rotation.x=Math.PI}
    for(const h of[.45,1.05,1.65])addM(g,Bx(.96,.07,.07),iron,0,h,0);
    u.fl=[];for(const sx of[-1,1])for(const sz of[-.68,.68]){addM(g,Cy(.035,.025,.3,6),std(0x3a2616,.9),sx,1.45,sz);for(const[c,r,h,k]of[[0xff5a10,.1,.3,5],[0xffc050,.055,.2,8]])u.fl.push(addM(g,Co(r,h,7),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),sx,1.6+h/2,sz))}u.anim=1;u.fire=1}
  else if(o.t==='dummy'){g.add(new THREE.Mesh(mk([[Cy(.26,.3,.1,10),0x3a2a1c,0,.05,0],[Cy(.06,.07,1.1,6),0x52391f,0,.55,0],[Bx(.74,.09,.09),0x52391f,0,.96,0],[Cy(.2,.16,.52,9),0x8a7250,0,.92,0,1,1,1,0,0,0,.14],[Sp(.15,8,7),0x97805c,0,1.34,0],[Bx(.3,.06,.34),0x3a2a1c,0,.8,0],[Bx(.3,.05,.34),0x3a2a1c,0,1.04,0]]),woodMat))}
  else if(o.t==='logpile'){g.rotation.y=o.face||0;g.add(new THREE.Mesh(mk([[-.24,.12],[0,.12],[.24,.12],[-.12,.32],[.12,.32]].flatMap(([a,h],k)=>[[Cy(.11,.11,.82,8),k%2?0x5a3e26:0x6a4a2e,a,h,0,1,1,1,Math.PI/2,0,0,.12],[Cy(.085,.085,.84,8),0xb09060,a,h,0,1,1,1,Math.PI/2]])),woodMat))}
  else if(o.t==='range'){addM(g,Bx(.9,.72,.8),std(0x26262a,.45,.8),0,.36,0);addM(g,Bx(.92,.04,.82),std(0x111114,.4,.8),0,.74,0);addM(g,Cy(.08,.08,1.4,8),std(0x26262a,.45,.8),-.28,1.45,-.25);u.glow=addM(g,Bx(.56,.18,.04),glow(0xff5a10,4),0,.28,.41);u.anim=1;u.fire=1}
  else if(o.t==='sanct'){Object.assign(u,sanctArt.thing(o,x,y,g));if(u.ward){const on=sanctLit.has(i);for(const f of u.ward)f.visible=on}}
  else if(o.t==='sovereign')sovereignArt.piece(g,o.k,u);
  else if(o.t==='cru')cruRef?.thing(o,id(x,y),g);
  else if(o.t==='vigil')vigRef?.thing(o,x,y,id(x,y),g,u);
  else if(o.t==='bst')bstRef?.thing(o,x,y,g);
  else if(o.t==='vault')vaultRef?.thing(o,g);
  else if(o.t==='gal')galRef?.thing(o,g);
  else if(o.t==='cvy'){const lit=cvyRef?.thing(o,id(x,y),g);if(lit)BUILD?.emitters.push([x+.5,lit,y+.5,.35])}
  else if(o.t==='bones')bonesRef?.thing(g);
  else if(o.t==='fw')fwRef?.thing(o,id(x,y),g,(h,r)=>BUILD.emitters.push([x+.5,h,y+.5,r]));
  else if(o.t==='transit')living.stop(o,g,u);
  else if(o.t==='hythe')paleArt.thing(o,x,y,g,u);
  else if(o.t==='revel'){if(o.k==='chest')g.add(hallArt.chest());else if(o.k==='lever'){const w=hallArt.winch(revel.boardMat);u.lever=w.userData.lever;revel.setLever(u.lever);g.add(w)}}
  else if(o.t==='chest'){g.add(new THREE.Mesh(mk([[Bx(.72,.42,.46),0x6a4024,0,.21,0],[Bx(.74,.16,.48),0x7a4a28,0,.5,0]]),woodMat));const m=metal(0x2e2e32);for(const sx of[-.25,.25])addM(g,Bx(.05,.6,.5),m,sx,.3,0);addM(g,Bx(.1,.12,.04),metal(0xd8a840),0,.38,.25)}
  else if(o.t==='npc'){const lk=o.k==='villager'?{tunic:o.look,hair:[0x3a2416,0x6a4a2a,0x1a1410,0xb08a50,0x8a8a8a][i%5],legs:0x3b3328,skin:[0xe0b090,0xc98d6c,0x9a6a48,0xf0c8a8][(i>>3)%4],robe:i%7===0,hood:i%5===0?o.look:0,female:i%2===0,strawhat:i%3===0,fork:i%5===0,apron:i%4===1?0x74563a:0}:NPCLOOK[o.k];const f=figure(o.k==='bard'?{...lk,tunic:[0x24563c,0x7a2430,0x233f6e][x%3],female:x%2===0}:lk);settle(f);g.add(f.g);u.fig=f;if(o.k==='bard'){g.position.y+=.36;u.bard=/Lisbet/.test(o.name)?'lute':/Oddo/.test(o.name)?'drum':'pipe';g.add(hallArt.instrument(u.bard))}g.rotation.y=o.face||0;u.anim=1}
  else if(o.t==='hearth'){const sm=std(0x8a8279,.92),ir=std(0x2a2624,.5,.6);addM(g,Bx(1.1,.35,1.1),sm,0,.17,0);addM(g,Bx(.85,.18,.85),sm,0,.43,0);addM(g,Bx(.7,.12,.7),ir,0,.58,0);
    if(o.lit){u.fl=[[0xff3a0a,.42,1.1,6],[0xff8a1a,.3,.85,7],[0xffd060,.16,.6,9]].map(([c,r,h,k])=>addM(g,Co(r,h,8),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.6+h/2,0));u.anim=1;u.fire=1}
    else for(let k=0;k<5;k++)addM(g,Bx(.12,.08,.12),std(0x1a1614,.9),Math.cos(k*1.3)*.18,.67,Math.sin(k*1.3)*.18)}
  else if(o.t==='well'){g.add(new THREE.Mesh(mk([[Cy(.5,.55,.7,14),0x8a8279,0,.35,0,1,1,1,0,0,0,.12]]),stoneMat));addM(g,new THREE.CircleGeometry(.4,14).rotateX(-Math.PI/2),std(0x102028,.1,.2),0,.6,0);
    g.add(new THREE.Mesh(mk([[Bx(.08,1.3,.08),0x4a3220,-.45,1,0],[Bx(.08,1.3,.08),0x4a3220,.45,1,0],[Cy(.05,.05,1,6),0x5a3e24,0,1.4,0,1,1,1,0,0,Math.PI/2]]),woodMat));addM(g,Co(.85,.55,4),roofMat,0,1.9,0).rotation.y=Math.PI/4;
    g.add(new THREE.Mesh(mk([[Cy(.012,.012,.35,5),0x2a2018,0,1.22,0],[Cy(.11,.09,.22,9),0x6a4a2e,0,.95,0],[Bx(.17,.03,.03),0x8a8279,0,1.07,0]]),woodMat))}
  else if(o.t==='fountain'){g.add(new THREE.Mesh(mk([[Cy(1.25,1.35,.5,12),0x8a837a,0,.25,0,1,1,1,0,0,0,.08]]),stoneMat));
    addM(g,new THREE.CircleGeometry(1.12,12).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:lin(0x2a5a6a),roughness:.05,metalness:.1,normalMap:waterN}),0,.42,0);g.add(arch.monument(nearestSett(x,y).name))}
  else if(o.t==='stall'){g.rotation.y=o.face||0;g.add(props.stall(o.home||'Hollowmere',(x*7+y*3)%997,x+y*5))}
  else if(o.t==='bench'){g.rotation.y=hash(x,y,7)*6.28;
    g.add(new THREE.Mesh(mk([[Bx(.09,.45,.5),0x4a3424,-.75,.22,0],[Bx(.09,.45,.5),0x4a3424,.75,.22,0],[Bx(.09,.9,.09),0x4a3424,-.75,.65,-.22],[Bx(.09,.9,.09),0x4a3424,.75,.65,-.22],[Bx(1.7,.07,.17),0x7a5a36,0,.47,.13],[Bx(1.7,.07,.17),0x7a5a36,0,.47,-.05],[Bx(1.7,.07,.17),0x7a5a36,0,.47,-.21],[Bx(1.7,.07,.15),0x7a5a36,0,.86,-.23],[Bx(1.7,.07,.15),0x7a5a36,0,.64,-.23]]),woodMat))}
  else if(o.t==='crates'){g.add(new THREE.Mesh(mk([[Bx(.62,.62,.62),0x8a6a42,-.16,.31,0,1,1,1,0,.2,0,.04],[Bx(.5,.5,.5),0x7a5c38,.34,.25,.14,1,1,1,0,.7,0,.04],[Bx(.42,.42,.42),0x9a7a4e,-.1,.83,.04,1,1,1,0,.45,0,.04]]),woodMat));
    addM(g,Sp(.3,8,6),std(0x9a8a70,.95),.38,.18,-.3).scale.y=.75}
  else if(o.t==='barrels'){g.add(new THREE.Mesh(mk([[Cy(.26,.3,.68,10),0x7a5a36,-.28,.34,-.04,1,1,1,0,0,0,.05],[Cy(.26,.3,.68,10),0x6e4e30,.3,.34,.1,1,1,1,0,0,0,.05],[Cy(.24,.28,.6,10),0x7a5a36,.02,.98,-.02,1,1,1,0,0,0,.05]]),woodMat));
    const bm=std(0x2e2a28,.5,.6);for(const[bx,bz]of[[-.28,-.04],[.3,.1]]){addM(g,Cy(.315,.315,.07,10),bm,bx,.18,bz);addM(g,Cy(.315,.315,.07,10),bm,bx,.5,bz)}}
  else if(o.t==='signpost'){g.add(new THREE.Mesh(mk([[Cy(.05,.065,1.9,7),0x4a3424,0,.95,0,1,1,1,0,0,0,.06],[Bx(.88,.16,.04),0x6a4a2c,0,1.58,0,1,1,1,0,.5,0],[Bx(.8,.15,.04),0x5f4126,0,1.32,0,1,1,1,0,-.7,0],[Bx(.3,.1,.3),0x3a2818,0,1.97,0]]),woodMat))}
  else if(o.t==='pavilion'){const sg=sigilOf(o.home||'Varnholt');
    if(!o.core)g.add(new THREE.Mesh(mk([[Bx(1.04,.2,1.04),0x9a9288,0,.1,0,1,1,1,0,0,0,.06]]),stoneMat));
    else{
      g.add(arch.exchange());
      const bt=bannerTexture(sg);for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
        const bp=new THREE.Mesh(new THREE.PlaneGeometry(.55,1.15),new THREE.MeshStandardMaterial({map:bt,transparent:true,side:THREE.DoubleSide,roughness:.9}));bp.geometry.translate(0,-.575,0);bp.position.set(ca*2.55,3.25,sa*2.55);bp.rotation.y=Math.PI/2-a;g.add(bp);BUILD.flags.push({m:bp,ph:k*1.7})}
      for(let k=0;k<4;k++){const a=k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);addM(g,Bx(.13,.17,.13),winMat,ca*2.5,2.92,sa*2.5)}
    }}
  else if(o.t==='brazier'){g.add(new THREE.Mesh(mk([[Cy(.3,.2,.35,8),0x55504a,0,.5,0,1,1,1,0,0,0,.08],[Cy(.42,.36,.18,8),0x6a655c,0,.75,0,1,1,1,0,0,0,.06],[Bx(.07,.4,.07),0x3a3630,-.2,.2,-.2],[Bx(.07,.4,.07),0x3a3630,.2,.2,-.2],[Bx(.07,.4,.07),0x3a3630,0,.2,.24]]),stoneMat));
    if(o.k==='soft'){/* the campfire's own flames, sitting in the bowl */hearthFire(g,u,1,.85,.8);BUILD.emitters.push([x+.5,1.6,y+.5,.35])}else{
    u.fl=[[0xff3a0a,.3,.8,6],[0xff8a1a,.21,.62,7],[0xffd060,.11,.42,9]].map(([c,r,h,k])=>addM(g,Co(r,h,8),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.85+h/2,0));u.anim=1;u.fire=1;
    BUILD.emitters.push([x+.5,1.6,y+.5,.35])}}
  else if(o.t==='board'){g.rotation.y=o.face||0;
    g.add(new THREE.Mesh(mk([[Bx(.11,2.3,.11),0x4a3424,-.85,1.15,0],[Bx(.11,2.3,.11),0x4a3424,.85,1.15,0],[Bx(2.0,.09,.09),0x4a3424,0,2.32,0],[Bx(2.1,.05,.34),0x6e4a30,0,2.44,.02]]),woodMat));
    const bd=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.25,.07),new THREE.MeshStandardMaterial({map:boardTexture(o.home||'Varnholt'),roughness:.85}));bd.position.set(0,1.62,.05);g.add(bd)}
  else if(o.t==='lamp'){g.add(new THREE.Mesh(mk([[Cy(.05,.07,2.6,7),0x2e2a28,0,1.3,0],[Bx(.5,.06,.06),0x2e2a28,0,2.55,.2],[Bx(.03,.12,.03),0x2e2a28,0,2.47,.42],[Bx(.16,.05,.16),0x2e2a28,0,2.28,.42]]),stdVC));
    addM(g,Bx(.13,.17,.13),winMat,0,2.36,.42)}
  else if(o.t==='booth'){g.rotation.y=o.face||0;const sg=sigilOf(o.home||'Varnholt');
    g.add(new THREE.Mesh(mk([[Bx(.95,.85,.6),0x6a4a2c,0,.55,-.05],[Bx(1.05,.07,.7),0x7a5a36,0,1.0,-.05],[Bx(.07,1.7,.07),0x4a3424,-.5,1.35,-.3],[Bx(.07,1.7,.07),0x4a3424,.5,1.35,-.3],[Bx(.07,1.5,.07),0x4a3424,-.5,1.25,.35],[Bx(.07,1.5,.07),0x4a3424,.5,1.25,.35]]),woodMat));
    const gr=[];for(const off of[-.3,-.15,0,.15,.3])gr.push([Bx(.045,.5,.04),0xb89a50,off,1.28,.27]);gr.push([Bx(.72,.05,.04),0xb89a50,0,1.55,.27]);gr.push([Bx(.72,.05,.04),0xb89a50,0,1.02,.27]);
    g.add(new THREE.Mesh(mk(gr),stdVC));
    g.add(new THREE.Mesh(mk([[Bx(1.25,.06,.95),parseInt(sg.bg.slice(1),16),0,2.24,-.02,1,1,1,.28,0,0]]),stdVC));
    addM(g,Bx(.11,.15,.11),winMat,.42,1.85,.3)}
  else if(o.t==='arch'||o.t==='archpost'){g.rotation.y=o.face||0;g.add(arch.arch(o.t==='archpost',o.home||'Varnholt'))}
  else if(o.t==='flax'||o.t==='flaxx'){const sparse=o.t==='flaxx',stem=std(0x5a7a3a,.9),head=std(0x8aa8d8,.7),seed=std(0xc8a860,.8);
    for(let k=0;k<(sparse?5:16);k++){const a=hash(i,k,71)*6.28,r=hash(k,i,72)*.34,x=Math.cos(a)*r,z=Math.sin(a)*r,h=.55+hash(i,k,73)*.35;
      const st=addM(g,Cy(.008,.014,h,4),stem,x,h/2,z);st.rotation.z=(hash(k,i,74)-.5)*.25;st.rotation.x=(hash(i,k,75)-.5)*.25;
      if(!sparse)addM(g,Sp(.035,6,5),k%3?head:seed,x,h+.03,z)}}
  else if(o.t==='works'){g.rotation.y=o.face||0;const u=unlockMap.get(o.k);worksModel(o.k,{g,addM,Bx,Cy,std,glow,open:u?.kind==='passage'?deedsUI.done(u.deed):null});u?.kind==='passage'&&shortcutAt.set(i,u.deed)}
  else if(o.t==='herb'){const tint={marshwort:[0x3f5a34,0x8a7a4a],yarrow:[0x55703a,0xd8d2b4],nettle:[0x2e4a28,0x5a3a5a],bloodroot:[0x4a5a2c,0x9a2a20],nightcap:[0x26303a,0x5a4a9a],wightsbane:[0x54685e,0xa8e0d0],inkcap:[0x2a2a30,0x14101c]}[o.k]||[0x3f5a34,0xaaaaaa];
    const leaf=std(tint[0],.95),bloom=o.k==='wightsbane'||o.k==='nightcap'?glow(tint[1],.9):std(tint[1],.7);
    for(let k=0;k<9;k++){const a=hash(i,k,91)*6.28,r=hash(k,i,92)*.26,x=Math.cos(a)*r,z=Math.sin(a)*r,h=.2+hash(i,k,93)*.26;
      const st=addM(g,Cy(.008,.016,h,4),leaf,x,h/2,z);st.rotation.z=(hash(k,i,94)-.5)*.5;st.rotation.x=(hash(i,k,95)-.5)*.5;
      const lf=addM(g,Co(.06,.16,4),leaf,x*1.35,.07+h*.2,z*1.35);lf.rotation.z=-Math.cos(a)*1.1;lf.rotation.x=Math.sin(a)*1.1;
      if(k%2===0)addM(g,o.k==='nightcap'?Co(.05,.08,6):Sp(.038,6,5),bloom,x,h+.025,z)}
    /* a hidden patch answers the light: pale motes over it */
    if(o.veiled){const mote=glow(o.k==='nightcap'?0x9a86ff:0xb8ffe8,1.6);for(let k=0;k<11;k++)addM(g,Sp(.038,6,5),mote,(R()-.5)*.8,.3+R()*.55,(R()-.5)*.8);
      const hue=o.k==='nightcap'?0x6a50e0:0x58d8b8;for(const[r,a]of[[.72,.16],[.45,.2]]){const d=addM(g,new THREE.CircleGeometry(r,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:hue,transparent:true,opacity:a,depthWrite:false,blending:THREE.AdditiveBlending}),0,.07,0);d.userData.dyn=true;d.castShadow=d.receiveShadow=false}}}
  else if(o.t==='patch'){const soil=std(0x4a3220,.95),dark=std(0x38261a,.95);
    addM(g,Bx(.92,.14,.92),soil,0,.07,0);
    for(const dz of[-.3,0,.3])addM(g,Bx(.86,.05,.16),dark,0,.15,dz);
    u.crop=new THREE.Group();g.add(u.crop);setTimeout(()=>paintPatch(i),0)}
  else if(o.t==='loom'){const wood=std(0x6a4a2c,.85),dark=std(0x4a3220,.9),cloth=std(0xe8e0cc,.95),thread=std(0xb8a878,.9);
    for(const sx of[-.42,.42]){addM(g,Bx(.08,1.25,.08),wood,sx,.62,-.18);addM(g,Bx(.08,.75,.08),wood,sx,.37,.3);addM(g,Bx(.08,.08,.62),dark,sx,.12,.04)}
    addM(g,Cy(.05,.05,.92,8),dark,0,1.22,-.18).rotation.z=Math.PI/2;addM(g,Cy(.055,.055,.92,8),dark,0,.48,.3).rotation.z=Math.PI/2;
    const web=addM(g,Bx(.72,.68,.025),cloth,0,.86,-.02);web.rotation.x=.22;
    for(let k=0;k<9;k++){const t=addM(g,Cy(.006,.006,.72,3),thread,-.32+k*.08,.87,-.005);t.rotation.x=.22}
    addM(g,Bx(.78,.07,.12),wood,0,.58,.18);addM(g,Bx(.5,.05,.3),cloth,0,.16,.28)}
  else if(o.t==='altar'){const stone=std(0x6a6674,.9),dark=std(0x3c3848,.85);
    addM(g,Cy(.48,.58,.22,8),stone,0,.11,0);addM(g,Bx(.62,.55,.62),dark,0,.48,0);addM(g,Bx(.82,.12,.82),stone,0,.82,0);
    for(const sx of[-.3,.3])for(const sz of[-.3,.3])addM(g,Co(.07,.34,4),stone,sx,1.02,sz);
    u.orb=addM(g,Sp(.17,16,12),glow(0xb48aff,3.2),0,1.18,0);u.ring=addM(g,new THREE.TorusGeometry(.3,.018,6,28),glow(0x7ab0ff,2.2),0,1.18,0);u.ring.rotation.x=Math.PI/2.4;u.anim=1}
  else if(o.t==='elderspire'){const stone=std(0x2a2630,.9),iron=std(0x1c1a19,.5,.7),flame=glow(0xd8862a,2.6);
    const course=std(0x55505e,.95),rune=glow(0xc97a2a,1.5);
    addM(g,Cy(.62,.72,.18,6),stone,0,.09,0);addM(g,Cy(.44,.52,.16,6),course,0,.26,0);addM(g,Cy(.1,.3,2.1,4),stone,0,1.39,0);addM(g,Co(.1,.4,4),stone,0,2.64,0);
    /* courses of dressed stone, two ledges, and worn marks cut in the faces */
    const rad=y=>.3-(y-.34)/2.1*.2;
    for(const y of[.62,.96,1.98,2.24])addM(g,Cy(rad(y)+.022,rad(y)+.03,.045,4),course,0,y,0);
    for(const[y,w]of[[1.22,.1],[2.44,.075]]){addM(g,Cy(rad(y)+w,rad(y)+w*.55,.07,4),course,0,y,0);addM(g,Cy(rad(y)+w*.35,rad(y)+w*.8,.05,4),stone,0,y+.06,0)}
    for(let f=0;f<4;f++){const a=Math.PI/4+f*Math.PI/2;for(const[y,strokes]of[[.79,[[0,0,.12,0],[.025,.025,.06,.8]]],[1.48,[[0,0,.13,0],[-.022,-.02,.055,-.8],[.022,.03,.055,.8]]],[1.74,[[0,0,.05,1.57],[0,0,.09,.6]]]]){
      const out=rad(y)*.707+.012,mark=new THREE.Group();mark.position.set(Math.sin(a)*out,y,Math.cos(a)*out);mark.rotation.y=a;g.add(mark);
      for(const[x,dy,len,tilt]of strokes)addM(mark,Bx(.016,len,.012),rune,x,dy,0).rotation.z=tilt}}
    addM(g,Bx(.04,.04,.42),iron,0,1.75,.3);addM(g,Bx(.2,.03,.2),iron,0,1.67,.5);u.orb=addM(g,Ic(.09,0),flame,0,1.54,.5);addM(g,Bx(.2,.03,.2),iron,0,1.4,.5);
    for(const[a,b]of[[-.09,-.09],[.09,-.09],[-.09,.09],[.09,.09]])addM(g,Bx(.015,.27,.015),iron,a,1.535,.5+b)}
  else if(o.t==='shrine'){const cols={fire:0xff6a20,water:0x3aa0e0,air:0xe8f2f8,earth:0x5a8a3a},c=cols[o.k]||0xffffff,stone=std(0x5c5852,.95);
    addM(g,Cy(.55,.68,.24,8),stone,0,.12,0);addM(g,Cy(.34,.46,.5,8),stone,0,.48,0);
    for(let k=0;k<4;k++){const a=k*Math.PI/2+.4,p=addM(g,Bx(.16,1.05,.16),stone,Math.cos(a)*.42,.72,Math.sin(a)*.42);p.rotation.z=Math.cos(a)*.12;p.rotation.x=-Math.sin(a)*.12}
    u.orb=addM(g,Ic(.24,1),glow(c,4.2),0,1.12,0);u.ring=addM(g,new THREE.TorusGeometry(.42,.02,6,32),glow(c,2.4),0,1.12,0);u.ring.rotation.x=Math.PI/2;u.anim=1;u.fire=1}
  shade(g,o.t!=='spot');g.traverse(c=>c.userData.i=i);return g}
/* The shortcuts on show, and whether each was drawn open: redrawn when the deed that opens one is done. */
const shortcutAt=new Map(),shortcutDrawn=new Map();
function paintShortcuts(){let any=false;for(const[i,deed]of shortcutAt){const open=!!deedsUI.done(deed);if(shortcutDrawn.get(i)!==open){shortcutDrawn.set(i,open);objDirty.add(i);any=true}}if(any)syncObjs()}
const objMesh=new Map(),animObjs=new Set(); /* tile index -> its group, for the chunks that are showing */
const npcName=o=>o.name||NPC[o.k].n;
/* Farming patches: the server sends your own crops; growth is drawn from the clock. */
const CROPCOL={potato:0xb08954,cabbage:0x7ac74f,sweetcorn:0xf2c230,pumpkin:0xe07b28,moonberry:0x8a6fe0};
let patchState=new Map();
const CROPSTEM_MAT=std(0x4a7a34,.9),CROPFRUIT_MATS={};
function paintPatch(i){const m=objMesh.get(i);if(!m||!m.userData.crop)return;const st=patchState.get(i),now=Date.now(),ready=st&&now>=st.readyAt,pr=st?Math.max(.12,Math.min(1,(now-st.plantedAt)/Math.max(1,st.readyAt-st.plantedAt))):0,bucket=!st?0:ready?9:1+Math.floor(pr*7);
  if(m.userData.pb===bucket)return;m.userData.pb=bucket;const cg=m.userData.crop;while(cg.children.length){const ch=cg.children[0];cg.remove(ch);if(ch.geometry)ch.geometry.dispose()}if(!st)return;
  const stem=CROPSTEM_MAT,fruit=CROPFRUIT_MATS[st.crop]||(CROPFRUIT_MATS[st.crop]=std(CROPCOL[st.crop]||0x7ac74f,.75));
  for(let k=0;k<9;k++){const x=-.3+(k%3)*.3,z=-.3+((k/3)|0)*.3,h=(.16+.5*pr)*(.85+hash(i,k,81)*.3);
    const s=addM(cg,Cy(.012,.02,h,4),stem,x,.14+h/2,z);s.rotation.z=(hash(k,i,82)-.5)*.2;
    if(ready)addM(cg,Sp(.075,7,6),fruit,x,.2+h,z)}}
const paintPatches=()=>{for(const ch of stream.live.values())for(const i of ch.patches)paintPatch(i)};
setInterval(()=>{if(NET.online)paintPatches()},4000);
function openPlant(objectId){ctx='plant';const lv=L('farming');
  dialog(`<h2>Farming patch</h2><p class="muted">Plant a seed and it grows in real time — come back when it is ready. Your Farming level is ${lv}.</p><div class="list">${GD.crops.map(c=>{const held=S.inv.some(s=>s&&s.id===c.seed);return`<div class="li"><img src="${icon(c.seed)}" alt=""><span>${esc(c.name)} — level ${c.level}, ready in ${Math.round(c.growMs/60000)} min${held?'':' · no seeds in pack'}</span><button data-plant="${c.seed}" ${held&&lv>=c.level?'':'disabled'}>Plant</button></div>`}).join('')}</div>`,()=>{box.querySelectorAll('[data-plant]').forEach(b=>b.onclick=()=>{NET.plant(objectId,b.dataset.plant);closeDlg()})})}
/* ---------- merging ----------
   Props that never move are merged into one mesh per look for the whole chunk: the same picture for
   a small fraction of the draw calls. */
const _bm=new THREE.Matrix4(),_nm=new THREE.Matrix3(),_bv=new THREE.Vector3(),WHITE=new THREE.Color(1,1,1);
function mergeMeshes(meshes,ox,oz,inv,tints,mapped=true){let nv=0,ni=0;const ranges=[];
  for(const m of meshes){const g=m.geometry,c=g.attributes.position.count;ranges.push([nv,c]);nv+=c;ni+=g.index?g.index.count:c}
  /* packed small: one byte a side for normals, two for colour, and no UVs where nothing reads them */
  const pos=new Float32Array(nv*3),nor=new Int8Array(nv*3),col=new Uint16Array(nv*3),uv=mapped?new Float32Array(nv*2):null,u16=v=>v<=0?0:v>=1?65535:v*65535+.5|0,idx=nv>65535?new Uint32Array(ni):new Uint16Array(ni);let ip=0;
  meshes.forEach((m,n)=>{const g=m.geometry,[at,c]=ranges[n],P_=g.attributes.position,N=g.attributes.normal,U_=g.attributes.uv,C=g.attributes.color,mat=m.material,tint=tints?tints[n]:null,useC=C&&(!tint||mat.vertexColors),tc=tint||WHITE,bare=!tint&&mat.vertexColors?.1:1;
    if(inv){m.updateWorldMatrix(true,false);_bm.multiplyMatrices(inv,m.matrixWorld)}else{m.updateWorldMatrix(true,false);_bm.copy(m.matrixWorld);_bm.elements[12]-=ox;_bm.elements[14]-=oz}
    _nm.getNormalMatrix(_bm);
    for(let i=0;i<c;i++){const a=at+i;_bv.fromBufferAttribute(P_,i).applyMatrix4(_bm);pos[a*3]=_bv.x;pos[a*3+1]=_bv.y;pos[a*3+2]=_bv.z;
      _bv.fromBufferAttribute(N,i).applyMatrix3(_nm).normalize();nor[a*3]=Math.round(_bv.x*127);nor[a*3+1]=Math.round(_bv.y*127);nor[a*3+2]=Math.round(_bv.z*127);
      col[a*3]=u16((useC?C.getX(i):bare)*tc.r);col[a*3+1]=u16((useC?C.getY(i):bare)*tc.g);col[a*3+2]=u16((useC?C.getZ(i):bare)*tc.b);
      if(U_&&uv){uv[a*2]=U_.getX(i);uv[a*2+1]=U_.getY(i)}}
    const ix=g.index;if(ix)for(let i=0;i<ix.count;i++)idx[ip++]=ix.getX(i)+at;else for(let i=0;i<c;i++)idx[ip++]=at+i;g.dispose()});
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.BufferAttribute(nor,3,true));geo.setAttribute('color',new THREE.BufferAttribute(col,3,true));if(uv)geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setIndex(new THREE.BufferAttribute(idx,1));geo.computeBoundingSphere();
  return{geo,ranges}}
/* plain materials that differ only in colour become one vertex-coloured material. Anything with its
   own shader hook, glow or see-through keeps the material it has. */
const bakeCache=new Map(),metalVC=VC({roughness:.34,metalness:.82});cutaway(metalVC);
function bakeMat(m){if(!m.isMeshStandardMaterial||m.transparent||m===winMat||m.emissive.getHex()||Object.prototype.hasOwnProperty.call(m,'customProgramCacheKey'))return[m,null];
  if(!m.map&&!m.normalMap&&m.side===THREE.FrontSide&&!m.flatShading)return[m.metalness>.4?metalVC:stdVC,m.color];
  const key=[m.roughness,m.metalness,m.side,m.flatShading?1:0,m.map&&m.map.uuid,m.normalMap&&m.normalMap.uuid,m.bumpMap&&m.bumpMap.uuid,m.bumpScale].join();
  let s=bakeCache.get(key);if(!s)bakeCache.set(key,s=VC({roughness:m.roughness,metalness:m.metalness,side:m.side,flatShading:m.flatShading,map:m.map,normalMap:m.normalMap,bumpMap:m.bumpMap,bumpScale:m.bumpScale}));
  return[s,m.color]}
const byLook=meshes=>{const out=new Map();for(const mesh of meshes){const[mat,tint]=bakeMat(mesh.material),key=mat.uuid+(mesh.castShadow?'c':'')+(mesh.receiveShadow?'r':'');let e=out.get(key);if(!e)out.set(key,e={mat,cast:mesh.castShadow,recv:mesh.receiveShadow,meshes:[],tints:[]});e.meshes.push(mesh);e.tints.push(tint)}return out.values()};
const hasMap=m=>!!(m.map||m.normalMap||m.bumpMap);
/* a chunk's merged meshes are never read again once the GPU has them (taps use the boxes), so the
   copy in ordinary memory is let go */
const uploadOnly=geo=>{const gone=function(){this.array=null};for(const k in geo.attributes)if(k!=='aFade')geo.attributes[k].onUpload(gone);geo.index.onUpload(gone);return geo};
const lookMesh=(e,geo)=>{const m=new THREE.Mesh(geo,e.mat);m.castShadow=e.cast;m.receiveShadow=e.recv;return m};
/* merge the still meshes that hang straight off one group (or anywhere under it), in its own space */
function compact(group,deep=true,skip){const list=[];
  if(deep)group.traverse(c=>{if(c.isMesh&&!c.userData.dyn&&c.visible&&!c.children.length)list.push(c)});
  else for(const c of group.children)if(c.isMesh&&c.visible&&!c.children.length&&!(skip&&skip.has(c)))list.push(c);
  if(list.length<2)return;group.updateWorldMatrix(true,true);const inv=group.matrixWorld.clone().invert();
  for(const e of byLook(list)){const{geo}=mergeMeshes(e.meshes,0,0,inv,e.tints,hasMap(e.mat)),m=lookMesh(e,geo);m.userData.i=group.userData.i;for(const old of e.meshes)old.parent.remove(old);group.add(m)}}
/* ---------- chunks: built as they come into range, a slice a frame, and let go behind you ---------- */
/* A hidden patch is there for anyone, but shown and pressed only with a light worn or walking beside you. */
const darkPatches=new Set();
const litNow=()=>S.eq8.some(k=>k&&LIGHTS.has(unworn(k)))||living.lit();
const unseen=o=>!!o?.veiled&&!litNow();
/* these can change while you watch, so each keeps a group of its own */
const OWNT=new Set(['spot','fire','patch','herb','flax','flaxx','hearth','npc']);
function addObject(ch,i,o,live){BUILD=ch;const m=makeObj(o,i);BUILD=null;const u=m.userData;
  for(const k of['fl','glow','jet','orb','ring','fish','rings','rise'])if(u[k])for(const c of[].concat(u[k]))c.userData.dyn=true;
  if(u.flames)for(const f of u.flames)f[0].userData.dyn=true;
  for(const f of ch.flags)f.m.userData.dyn=true;
  if(o.t==='revel'&&o.k!=='chest'&&o.k!=='lever')return; /* the stage and tables are part of the room */
  if(u.lever){u.lever.traverse(c=>{c.userData.dyn=true});m.userData.i=i;compact(m);ch.objs.set(i,m);ch.g.add(m);return}
  if(u.fig)m.userData.i=i;
  if(o.veiled){darkPatches.add(m);m.visible=litNow()}
  else if(o.t==='patch')compact(m,false);
  else if(o.t!=='spot'){
    if(live||OWNT.has(o.t))compact(m);
    else{ /* its still parts go into the chunk's merged meshes; a box remembers where to tap it */
      m.updateMatrixWorld(true);ch.picks.push({i,box:new THREE.Box3().setFromObject(m)});ch.baked.add(i);ch.bake.push(m);
      let moving=false;m.traverse(c=>{if((c.isMesh||c.isSprite)&&c.userData.dyn)moving=true});if(!moving)return}}
  ch.objs.set(i,m);ch.g.add(m)}
function*chunkSteps(ch){
  yield*buildTerrain(ch);yield;
  buildGrass(ch);yield;
  buildBorder(ch);
  yield*buildScenery(ch);yield;
  for(const hi of houseBins.get(ch.key)||[]){buildHouse(ch,hi);houseDoor(ch,hi);yield}
  for(const d of gateBins.get(ch.key)||[]){cityGate(ch,d);yield}
  for(const f of settFlags.get(ch.key)||[])settFlag(ch,f);
  const x1=Math.min(W,ch.ox+CH),z1=Math.min(H,ch.oz+CH);
  for(let y=ch.oz;y<z1;y++)for(let x=ch.ox;x<x1;x++){if(tl(x,y)!==12||inCourtyard(COURTYARD,x,y))continue;const hz=tl(x-1,y)===12||tl(x+1,y)===12,vt=tl(x,y-1)===12||tl(x,y+1)===12;if(hz&&vt){towerFlag(ch,x,y);yield}}
  let n=0;
  for(let y=ch.oz;y<z1;y++)for(let x=ch.ox;x<x1;x++){const i=id(x,y),o=obj[i];if(!o||instKey(o,i))continue;addObject(ch,i,o);if(o.t==='npc'||o.t==='pavilion'||!(++n%4))yield}
  rebuildChunkInst(ch);yield;
  for(const f of ch.flags)f.m.userData.dyn=true;
  const still=[];
  for(const root of ch.bake){root.traverse(c=>{if(c.isMesh&&!c.userData.dyn)still.push(c)});root.updateMatrixWorld(true)}
  const looks=[...byLook(still)];
  for(const e of looks){const{geo}=mergeMeshes(e.meshes,ch.ox,ch.oz,null,e.tints,hasMap(e.mat));for(const m of e.meshes)m.parent&&m.parent.remove(m);place(ch,lookMesh(e,uploadOnly(geo)));yield}
  ch.bake=[];
  bakeRoofs(ch)}
const roofMap=new Map();const roofAt=(x,y)=>roofMap.get(y*W+x);
function makeChunk(cx,cz){const ch={cx,cz,key:cz*NCX+cx,ox:cx*CH,oz:cz*CH,g:new THREE.Group(),sph:new THREE.Sphere(new THREE.Vector3(cx*CH+CH/2,1.5,cz*CH+CH/2),CH*.75+4),
    inst:{},grass:null,terrain:null,pools:null,glowDue:true,far:false,up:false,windows:[],hearths:[],objs:new Map(),baked:new Set(),picks:[],bake:[],flags:[],doors:[],emitters:[],roofGroups:[],roofs:[],npcs:[],millers:[],patches:new Set()};
  return{chunk:ch,steps:chunkSteps(ch)}}
/* what a showing chunk adds to the lists the frame loop walks */
function addLive(ch,i){const o=obj[i],m=ch.objs.get(i);if(!o)return;
  if(m){objMesh.set(i,m);if(m.userData.anim)animObjs.add(m)}
  if(o.t==='npc'){const n={i,k:o.k,name:npcName(o)};ch.npcs.push(n);npcList.push(n);
    if(m&&o.k==='villager'&&CAPITAL&&o.home===CAPITAL.name){const mm={i,g:m,hx:i%W,hy:(i/W)|0,tx:i%W,ty:(i/W)|0,next:performance.now()+1500+Math.random()*4000};ch.millers.push(mm);millers.push(mm)}}
  if(o.t==='patch'){ch.patches.add(i);paintPatch(i)}}
const without=(list,items)=>{for(const it of items){const n=list.indexOf(it);if(n>=0)list.splice(n,1)}};
function dropLive(ch,i){const m=ch.objs.get(i);if(m){if(objMesh.get(i)===m)objMesh.delete(i);animObjs.delete(m)}
  const n=ch.npcs.filter(n=>n.i===i),mm=ch.millers.filter(n=>n.i===i);without(npcList,n);without(millers,mm);without(ch.npcs,n);without(ch.millers,mm);ch.patches.delete(i)}
/* a figure's geometry is shared and counted, so it is handed back rather than freed */
function freeTree(root){const inst=[],walk=c=>{if(c.userData.fig){c.userData.fig.release();return}if(c.isInstancedMesh)inst.push(c);else if(c.isMesh&&!c.geometry.userData.src)c.geometry.dispose();c.children.forEach(walk)};walk(root);inst.forEach(dropInst)}
function chunkReady(ch){ch.up=true;scene.add(ch.g);
  flags.push(...ch.flags);doors.push(...ch.doors);emitters.push(...ch.emitters);roofs.push(...ch.roofs);
  for(const r of ch.roofs)for(let x=r.x0;x<=r.x1;x++)for(let y=r.y0;y<=r.y1;y++)roofMap.set(id(x,y),r);
  const x1=Math.min(W,ch.ox+CH),z1=Math.min(H,ch.oz+CH);
  for(let y=ch.oz;y<z1;y++)for(let x=ch.ox;x<x1;x++){const i=id(x,y),o=obj[i];if(o&&!instKey(o,i))addLive(ch,i)}
  cullNow=true;renderer.shadowMap.needsUpdate=true}
function chunkDrop(ch){
  if(ch.up){scene.remove(ch.g);ch.up=false;without(flags,ch.flags);without(doors,ch.doors);without(emitters,ch.emitters);without(roofs,ch.roofs);
    for(const r of ch.roofs)for(let x=r.x0;x<=r.x1;x++)for(let y=r.y0;y<=r.y1;y++)roofMap.delete(id(x,y));
    for(const i of[...ch.objs.keys(),...ch.patches,...ch.npcs.map(n=>n.i)])dropLive(ch,i)}
  freeTree(ch.g);for(const root of ch.bake)freeTree(root);for(const r of ch.roofGroups)freeTree(r.grp);
  heights.drop(ch.cx,ch.cz)}
const stream=makeStreamer({size:CH,ncx:NCX,ncz:NCZ,hysteresis:16,make:makeChunk,ready:chunkReady,drop:chunkDrop,now:()=>performance.now()});
/* If the GPU context is lost mid-game (driver reset, GPU memory pressure), the canvas
   freezes on its last frame and only a manual refresh recovers it. preventDefault lets
   the browser restore the context; if it is not back within 8 seconds, reload once
   (guarded by a timestamp so it cannot loop) instead of leaving a frozen screen. */
let ctxReloadT=0;
function ctxOverlay(show,text){let el=document.getElementById('ctxlost');if(show&&!el){el=document.createElement('div');el.id='ctxlost';el.style.cssText='position:fixed;inset:0;z-index:30;display:grid;place-items:center;background:rgba(12,14,19,.92);color:#ece7dc;font:600 16px Manrope,system-ui,sans-serif;text-align:center;padding:24px';document.body.appendChild(el)}if(el){el.style.display=show?'grid':'none';if(text)el.textContent=text}}
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ctxOverlay(true,'Graphics context lost — restoring…');clearTimeout(ctxReloadT);ctxReloadT=setTimeout(()=>{let last=0;try{last=+sessionStorage.getItem('hm_ctx_reload')||0}catch(_){}if(Date.now()-last>60000){try{sessionStorage.setItem('hm_ctx_reload',String(Date.now()))}catch(_){}location.reload()}else ctxOverlay(true,'Graphics context lost and could not be restored. Please refresh the page.')},8000)});
cv.addEventListener('webglcontextrestored',()=>{clearTimeout(ctxReloadT);ctxOverlay(false);scene.traverse(o=>{if(o.material)o.material.needsUpdate=true});resize();stream.clear();planX=-1e9;veil(true)});
/* apply what has changed since the last call: only the chunks concerned do any work */
function syncObjs(){if(!objDirty.size)return;const redo=new Set();
  for(const i of objDirty){const k=chunkKey(i%W,(i/W)|0),o=obj[i];
    if(stream.building(k))stream.rebuild(k);
    const ch=stream.live.get(k);if(!ch)continue;
    ch.glowDue=true; /* a new fire or a relit hearth gets its pool of light */
    if(ch.baked.has(i)){stream.rebuild(k);continue}
    const old=ch.objs.get(i);dropLive(ch,i);if(old){ch.g.remove(old);ch.objs.delete(i);freeTree(old)}
    if(o&&!instKey(o,i)){addObject(ch,i,o,true);addLive(ch,i)}
    redo.add(ch)}
  redo.forEach(rebuildChunkInst);objDirty.clear();cullNow=true}

/* The ring round the player: a little past where the haze closes, so nothing is seen arriving. */
const ringR=()=>Q.fog+14,NEARR=36;
let planX=-1e9,planY=-1e9,planYaw=0,veiled=false,veilEl=null,wakeN=0;
function veil(on){if(on===veiled)return;veiled=on;
  if(!veilEl){veilEl=document.createElement('div');veilEl.style.cssText='position:absolute;inset:0;background:#0a0d12;pointer-events:none;opacity:0';cv.after(veilEl)}
  veilEl.style.transition=on?'none':'opacity .45s';veilEl.style.opacity=on?'1':'0'}
function planStream(x,y){planX=x;planY=y;planYaw=yaw;stream.plan(x+.5,y+.5,ringR(),-Math.sin(yaw),-Math.cos(yaw))}
function streamFrame(x,y){
  if(Math.hypot(x-planX,y-planY)>4||Math.abs(yaw-planYaw)>.7||frameN%45===0)planStream(x,y);
  moveWater(x,y);
  const miss=stream.nearestMissing();stream.work(veiled?24:miss<NEARR?12:4);
  if(veiled&&stream.nearestMissing()>NEARR)veil(false);
  if(!offlineMons&&++wakeN%6===0)monWake()}
/* build everything within `r` now, behind the loading screen (and for the camera rig) */
async function buildAround(r,say){planStream(P.x,P.y);
  const total=stream.pending();
  while(stream.nearestMissing()<r){stream.work(40);if(say){say(1-stream.pending()/Math.max(1,total));await new Promise(f=>setTimeout(f,0))}}}

/* player and gear */
let pl=figure({tunic:0x3d5a80,hair:0x3a2416,legs:0x3b3328,skin:0xd09a78});scene.add(pl.g);
let hand=pl.arms[1].el;
const remotes=new Map();
const RLOOK=[0x6a3a3a,0x3a5a42,0x4a3a5a,0x5a4a3a,0x2f4f4f,0x7a5a2a];
/* Character creation: a Look ({female, skin, hair, tunic, hairStyle, beard}) becomes a figure. */
const SKINS=[0xf3d3b3,0xeec39f,0xe0b090,0xd09a78,0xbc7f56,0x9a6a48,0x7c4f30,0x5d3a22],HAIRCOLS=[0x1a1410,0x3a2416,0x6a4a2a,0x8a5a2a,0xb08a50,0xd8c898,0x8a8a8a,0xb03a2a],TUNICS=[0x3d5a80,0x4a7a3c,0x8a2f2f,0x7a5a32,0x2a2a30,0xd8d3c3,0x5a3a7a,0xc9a227,0x2a6a6a,0x74563a],HAIRSTYLES=['Short','Long','Topknot','Bald'];
const DEFLOOK={female:false,skin:0xd09a78,hair:0x3a2416,tunic:0x3d5a80,hairStyle:0,beard:false};
let myLook=null,lookAsked=false,askLook=false;
function lookToFig(l){return{tunic:l.tunic,hair:l.hair,legs:0x3b3328,skin:l.skin,female:!!l.female,hairStyle:l.hairStyle,bald:l.hairStyle===3,beard:l.beard?l.hair:0}}
function setMyFigure(fp){emotes?.stop('me');works.reset(pl);const nf=figure(fp);nf.g.position.copy(pl.g.position);nf.g.rotation.copy(pl.g.rotation);scene.remove(pl.g);pl.release();pl=nf;scene.add(pl.g);hand=pl.arms[1].el;gearKey='';updateGear()}
function openCreate(){const d={...(myLook||(NET.online?DEFLOOK:(S.look||DEFLOOK)))};
  const sw=(arr,key)=>`<div class="row" style="flex-wrap:wrap;gap:6px">${arr.map(c=>`<button data-sw="${key}:${c}" style="width:36px;height:36px;min-height:36px;border-radius:9px;background:#${c.toString(16).padStart(6,'0')};border:3px solid ${d[key]===c?'#ffd84a':'#00000066'};padding:0" aria-label="Colour"></button>`).join('')}</div>`;
  const seg=(key,opts)=>`<div class="row" style="flex-wrap:wrap;gap:6px">${opts.map(([v,t])=>`<button data-sg="${key}:${v}" class="${String(d[key])===String(v)?'sel':''}" style="min-height:36px">${t}</button>`).join('')}</div>`;
  dialog(`<div class="row" style="justify-content:space-between;margin:0 0 2px"><h2 style="margin:0">Create your character</h2><button data-close class="xbtn" aria-label="Close">✕</button></div>
  <h3 class="admsec">Body</h3>${seg('female',[[false,'Male'],[true,'Female']])}
  <h3 class="admsec">Skin</h3>${sw(SKINS,'skin')}
  <h3 class="admsec">Hair colour</h3>${sw(HAIRCOLS,'hair')}
  <h3 class="admsec">Hairstyle</h3>${seg('hairStyle',HAIRSTYLES.map((t,i)=>[i,t]))}
  ${d.female?'':`<h3 class="admsec">Beard</h3>${seg('beard',[[false,'No beard'],[true,'Beard']])}`}
  <h3 class="admsec">Tunic</h3>${sw(TUNICS,'tunic')}
  <div class="row" style="margin-top:14px"><button id="cc-done" class="sel">Done — this is me</button></div>
  <p class="muted">Your character stands beside this panel — every pick shows on them straight away, and you can even tap the ground to turn them round. Change your look any time from the menu tab.</p>`,()=>{
  const re=()=>{setMyFigure(lookToFig(d));openCreate2(d)};
  box.querySelectorAll('[data-sw]').forEach(b=>b.onclick=()=>{const[k,v]=b.dataset.sw.split(':');d[k]=+v;re()});
  box.querySelectorAll('[data-sg]').forEach(b=>b.onclick=()=>{const[k,v]=b.dataset.sg.split(':');d[k]=v==='true'?true:v==='false'?false:+v;if(k==='female'&&d.female)d.beard=false;re()});
  $('cc-done').onclick=()=>{myLook={...d};if(NET.online)NET.appearance(myLook);else{S.look=myLook;save()}closeDlg();msg('Looking good.','good')};
  },false,true)}
function openCreate2(d){const keep=myLook;myLook=d;openCreate();myLook=keep}
function remoteAdd(id,name,x,y,lk,cl){if(remotes.has(id))return;const f=figure(lk?lookToFig(lk):{tunic:RLOOK[id%RLOOK.length],hair:[0x3a2416,0x1a1410,0xb08a50,0x6a4a2a][id%4],legs:0x3b3328,skin:[0xe0b090,0xc98d6c,0x9a6a48,0xf0c8a8][id%4]});scene.add(f.g);f.detail='lite';f.dress({});const r={id,name,x,y,px:x,py:y,f,rot:0,look:lk||null,clvl:cl||3,eq:null,wanderer:isWandererId(id)};f.g.userData.rp=r;remotes.set(id,r)}
function remoteGone(id){skulls.delete(id);guarded.delete(id);snares.delete(id);const r=remotes.get(id);if(r){emotes.stop(id);works.drop(id);beasts.gone(id);scene.remove(r.f.g);r.f.release();remotes.delete(id)}}
/* The wanderers in view: drawn as other players are, but told of apart, so that they are never taken for one */
function wanderTick(t){for(const[i,n,x,y,lk,cl]of t.add){remoteAdd(i,n,x,y,lk,cl)}for(const[i,x,y]of t.ents){const r=remotes.get(i);if(r){r.px=r.x;r.py=r.y;r.x=x;r.y=y}}for(const i of t.gone)remoteGone(i)}
function setBubble(from,text){const until=performance.now()+Math.min(7000,2400+text.length*55);if(myName&&from===myName){myBubble={text,until};return}for(const r of remotes.values())if(r.name===from){r.bubble={text,until};return}}
function remoteTick(t){for(const r of remotes.values()){r.px=r.x;r.py=r.y}for(const[i,n,x,y,lk,cl]of t.add)remoteAdd(i,n,x,y,lk,cl);for(const[i,x,y]of t.ents){const r=remotes.get(i);if(r){r.x=x;r.y=y}}for(const i of t.gone)remoteGone(i)}
let petMesh=null,petKey='';const petP=new THREE.Vector3();
function updatePet(now,ex,ey){const k=S.pet||'';if(k!==petKey){petKey=k;if(petMesh){scene.remove(petMesh);petMesh=null}if(k){const d=PETS[k],m=std(d.c,.6);petMesh=new THREE.Group();
    const b=new THREE.Mesh(Sp(.16,14,10),m);b.position.y=.18;b.scale.set(1,.85,1.25);petMesh.add(b);const h=new THREE.Mesh(Sp(.11,12,8),m);h.position.set(0,.31,.17);petMesh.add(h);
    for(const s of[-1,1]){const e=new THREE.Mesh(Sp(.022,6,6),d.glow?glow(0xffa040,4):std(0x111111,.2));e.position.set(s*.045,.34,.26);petMesh.add(e);const ear=new THREE.Mesh(Co(.035,.08,5),m);ear.position.set(s*.06,.42,.14);petMesh.add(ear)}
    if(d.glow){const c=new THREE.Mesh(Sp(.06,8,6),glow(0xff5a10,5));c.position.set(0,.2,.18);petMesh.add(c)}shade(petMesh);scene.add(petMesh);petP.set(ex+.5,0,ey+.5)}}
  if(petMesh){const tx=ex+.5-Math.sin(pRot)*.95,tz=ey+.5-Math.cos(pRot)*.95,dx=tx-petP.x,dz=tz-petP.z;petP.x+=dx*.07;petP.z+=dz*.07;const mv=Math.hypot(dx,dz)>.1;
    petMesh.position.set(petP.x,hW(petP.x,petP.z)+(mv?Math.abs(Math.sin(now/120))*.07:0),petP.z);petMesh.rotation.y=Math.atan2(ex+.5-petP.x,ey+.5-petP.z)}}
const handGripY=-.3;
function heldMesh(geo,scale=1,to=hand){const o=new THREE.Mesh(geo,modelMat());o.position.set(0,handGripY,.01);o.rotation.x=Math.PI/2;o.scale.setScalar(scale);o.visible=false;o.castShadow=o.receiveShadow=true;to.add(o);return o}
function toolMesh(parts,to){return heldMesh(bake(parts),1,to)}
const haft=std(0x6a4a2c,.7);
let wMesh=null,gearKey='';
const weaponCache=new Map();
/* Carried angle at rest: blades and hafted heads hang forward and down, staves and spears stand upright.
   While fighting every weapon is levelled along the hand again (see the frame loop). */
/* an axe or pick is carried bit down, the way it is swung */
const rollOf=p=>TOOL_PIECES.includes(p)?-Math.PI/2:0;
/* a long-hafted tool hangs steeper than a blade, its head by the shin and not out in front */
const restAngle=p=>TOOL_PIECES.includes(p)?2.5:p.startsWith('staff')||p==='spear'?.3:/bow/.test(p)?1.85:2.15;
const aimAngle=p=>/bow/.test(p)?3.1:Math.PI/2;
function weaponModel(k,to){
  const hit=weaponCache.get(k);if(hit){const g=heldMesh(hit.geo,hit.sc,to);g.userData.rest=hit.rest;g.userData.aim=hit.aim;g.userData.roll=hit.roll;g.rotation.set(hit.rest,hit.roll,0);return fitStaff(g,hit.look,modelMat())}
  const d=ensureItem(k),look=d.look,piece=look?.piece||d.wt||'sword';
  const em=k==='ember_blade';
  const bm=em?new THREE.MeshStandardMaterial({color:lin(0x3a1a10),emissive:lin(0xff6a1a),emissiveIntensity:2.2,metalness:.6,roughness:.4}):metal(d.c);
  const tm=metal(0xb89a50),hd=std(0x3a2a1a,.6,.2),gr=std(0x2a1a10,.7),gold=metal(0xb89a50);
  const tier=look?.tier||1,sc=1+(tier-1)*.018;
  let g;const mesh=parts=>toolMesh(parts,to);
  /* guards flare and pommels gain a stone as the tier climbs */
  const sword=(w,len,guard,grip,pom)=>[[bladeGeo(w,len,.018,.09),bm,0,0,0],[Bx(.008,len*.62,.022),gr,0,.09+len*.34,0],[Bx(guard,.034,.045),tm,0,.072,0],
    ...(tier>=3?[-1,1].map(x=>[Co(.022,.08+tier*.006,4),tm,x*guard/2,.11,0]):[]),[Cy(.018,.02,grip,6),gr,0,.055-grip/2,0],[Ic(pom,0),tm,0,.045-grip-pom*.5,0],...(tier>=5?[[Ic(pom*.62,0),bm,0,.072,.024]]:[])];
  const axeHead=(sz,side,y)=>{const sh=new THREE.Shape();sh.moveTo(0,-.05);sh.lineTo(sz*.75,-sz*.8);sh.quadraticCurveTo(sz*1.25,0,sz*.75,sz*.8);sh.lineTo(0,.05);
    const geo=new THREE.ExtrudeGeometry(sh,{depth:.022,bevelEnabled:false});geo.translate(.02,0,-.011);geo.rotateY(side>0?-Math.PI/2:Math.PI/2);return[geo,bm,0,y,0]};
  const forged=weaponGeo(look); /* every item with a look is smithed in models/gear; the shapes below are the offline kit's own */
  if(forged)g=heldMesh(forged,1,to);else switch(piece){
    case'dagger':g=mesh(sword(.05,.34,.13,.12,.024));break;
    case'axe':g=mesh([[Cy(.022,.028,1.05,6),haft,0,.32,0],axeHead(.2,1,.76),axeHead(.17,-1,.76),[Cy(.038,.038,.16,6),tm,0,.76,0],[Co(.03,.12+tier*.01,4),tm,0,.91,0],[Cy(.031,.031,.08,6),tm,0,-.18,0],[Cy(.027,.027,.2,6),gr,0,.02,0]]);break;
    case'mace':g=mesh([[Cy(.02,.025,.64,6),haft,0,.23,0],[Cy(.03,.03,.05,6),tm,0,.5,0],[Ic(.07,0),bm,0,.62,0],...Array.from({length:6},(_,i)=>{const a=i*Math.PI/3,fl=new THREE.BoxGeometry(.075,.17,.018);fl.rotateY(-a);return[fl,i%2?tm:bm,Math.cos(a)*.07,.62,Math.sin(a)*.07]}),[Co(.025,.09+tier*.008,4),tm,0,.75,0],[Cy(.026,.026,.16,6),gr,0,0,0],[Ic(.03,0),tm,0,-.12,0]]);break;
    case'spear':g=mesh([[Cy(.016,.02,1.75,6),haft,0,.55,0],[Co(.04,.26,4),bm,0,1.55,0],[Cy(.026,.026,.05,6),gold,0,1.4,0]]);break;
    default:g=mesh([[Bx(.045,.78,.012),bm,0,.47,0],[Co(.023,.1,4),bm,0,.91,0],[Bx(.2,.035,.05),hd,0,.06,0],[Cy(.018,.018,.15,6),gr,0,-.03,0],[Sp(.028,8,6),gold,0,-.12,0]]);
  }
  const rest=restAngle(piece),aim=aimAngle(piece),roll=rollOf(piece);g.scale.setScalar(sc);g.userData.rest=rest;g.userData.aim=aim;g.userData.roll=roll;g.rotation.set(rest,roll,0);weaponCache.set(k,{geo:g.geometry,sc,rest,aim,roll,look});return fitStaff(g,look,modelMat());
}
const WEARSLOT=[null,'head','body','legs','hands','feet','offhand','back'];
/* The dyed colours a worn item is modelled in (see figureParts). */
function wornLook(k,slot){
  const d=ensureItem(k);
  return wornColours(d.look||{family:'metal',tier:2,heavy:slot==='body'||slot==='head'},slot,d.look?null:d.c||'#8a8a8a');
}
/* Dresses any figure, yours or another player's, in eight item keys. The armour's geometry is shared and
   counted (see figure), the weapon's is shared for good, so nothing here needs freeing when they leave. */
function equipFigure(f,eq){
  eq=eq.map(k=>k&&unworn(k)); /* wear does not change how a piece looks on someone */
  emotes?.stop(f===pl?'me':[...remotes.values()].find(r=>r.f===f)?.id);
  crowd.restore(f);works.reset(f);
  if(f.weapon){f.weapon.parent.remove(f.weapon);f.weapon=null}
  if(f.whip){f.whip.dispose();f.whip=null}
  f.slung=false;
  if(eq[0]){f.weapon=weaponModel(eq[0],f.arms[1].el);f.weapon.visible=true}
  const lash=f.weapon?.geometry.userData.whip;if(lash){new Whip(f,lash);f.whip.mesh.castShadow=f===pl} /* a whip's handle brings a lash that moves */
  const both=twoHanded(eq[0]),wear={};WEARSLOT.forEach((slot,i)=>{if(slot&&eq[i]&&!(both&&slot==='offhand'))wear[slot]=wornLook(eq[i],slot)}); /* no hand is left for a shield */
  /* a bow or crossbow is refitted to the hand that holds it, and brings a quiver */
  const rw=rangedEquip(f,eq[0]&&ensureItem(eq[0]).look,wear);if(rw)wear.ranged=rw;
  /* a hand closes on what it holds: the bow or shield arm too */
  f.grip=[!!(eq[6]||eq[0]&&(twoHanded(eq[0])||f.bow||wear.ranged)),!!eq[0]];
  f.dress(wear);f.wearing=wear;f.weaponKey=eq[0]||null;f.worn=Object.keys(wear);
  const kind=both?weaponKind(eq[0]):null;f.two=kind&&kind.style==='melee'?(/axe/.test(kind.wt)?'chop':'sweep'):null;
  f.head.rotation.y=0;if(f.gripped)letGo(f);if(f.two)poseCarry(f);else if(f.bow)carryRanged(f);
  if(f!==pl){for(const a of f.arms)for(const o of[...a.sh.children,...a.el.children])o.castShadow=false;for(const l of f.legs)for(const o of l.knee.children)o.castShadow=false;if(f.cape)f.cape.castShadow=false}
}
function updateGear(){
  const eq=[...(cmdRef?.gear||cvyRef?.gear||cruRef?.gear||fwRef?.gear||vigRef?.gear||bstRef?.gear||S.eq8)];if(eq[0]&&fair.state?.candy&&ensureItem(eq[0]).gd?.equip?.weaponType==='staff')eq[0]+=CANDY_MARK;
  const key=eq.map(k=>k||'').join('|');if(key===gearKey)return;gearKey=key;
  equipFigure(pl,eq);wMesh=pl.weapon||null;
}
/* takes both hands: the weapon and offhand slots together */
function twoHanded(k){if(!k)return false;const d=ensureItem(k);return d.gd?.equip?!!d.gd.equip.twoHanded:!!(d.slot==='w'&&WT[d.wt]?.two)}
/* how a weapon is swung */
function weaponKind(k){
  if(!k)return{style:'melee',wt:'fist',two:false,spd:4};
  const d=ensureItem(k),e=d.gd?.equip;
  return{style:e?.style||'melee',wt:e?.weaponType||d.look?.piece||d.wt||'sword',two:!!e?.twoHanded,spd:e?.speedTicks||4}}
/* one strike, k from 0 to 1 (2 or more: just standing ready) */
function poseFight(f,w,k,rot,shield){
  if(f.two&&f.weapon){poseSwing(f,f.two,k);return step(f,f.two,k,rot)}
  if(f.whip&&f.weapon){poseWhip(f,k,shield);return step(f,'whip',k,rot)}
  if(f.bow&&f.weapon){poseShot(f,k,rot);return step(f,f.bow.piece==='crossbow'?'cross':'bow',k,rot)}
  const Lf=f.arms[0],R_=f.arms[1];
  R_.sh.rotation.x=-.75;R_.el.rotation.x=-.9;Lf.sh.rotation.x=shield?-.7:-.5;Lf.el.rotation.x=-.9;
  const legs=!f.weapon?.userData.staff; /* a caster's footwork is the cast's own (models/gear/castpose) */
  if(k>=1)return legs&&step(f,'one',k,rot);
  const e=Math.sin(k*Math.PI);
  if(w.style==='ranged'){R_.sh.rotation.x=-1.35;R_.el.rotation.x=-.25;Lf.sh.rotation.x=-1.35;Lf.el.rotation.x=-.25-.75*e;f.g.rotation.y=rot+.25}
  else if(w.style==='magic'){R_.sh.rotation.x=-2.3+1.1*k;R_.el.rotation.x=-.35;Lf.sh.rotation.x=-.8;Lf.el.rotation.x=-.8}
  else if(w.wt==='sword'||w.wt==='shortsword'||w.wt==='longsword'||w.wt==='twohander'){R_.sh.rotation.x=-2.5+2.3*k;R_.sh.rotation.z=.9-1.3*k;R_.el.rotation.x=-.3;f.g.rotation.y=rot+.4-.8*k}
  else if(w.wt==='axe'||w.wt==='pickaxe'||w.wt==='battleaxe'||w.wt==='mace'){const up=k<.45?k/.45:1-(k-.45)/.55;R_.sh.rotation.x=-3+(1-up)*2.4;R_.el.rotation.x=-.25;if(w.two){Lf.sh.rotation.x=R_.sh.rotation.x;Lf.el.rotation.x=-.25;Lf.sh.rotation.z=-.35}}
  else if(w.wt==='spear'){R_.sh.rotation.x=-1.35;R_.el.rotation.x=-1.3+1.25*e;Lf.sh.rotation.x=-1.2;Lf.el.rotation.x=-.6;f.g.position.x+=Math.sin(rot)*.22*e;f.g.position.z+=Math.cos(rot)*.22*e}
  else{const st=Math.abs(Math.sin(k*Math.PI*2));R_.sh.rotation.x=-.6-1*st;R_.el.rotation.x=-1.3+1.2*st}
  if(legs)step(f,'one',k,rot);
}

/* monsters */
/* creatures are built in ./models/creatures.js; every one of a kind shares its geometry */
/* those with a sculpted model (models/rigged.js) show their code-built selves only until it has arrived */
function monBody(k){const build=()=>creature(k,modelMat(),ghostMat());return isRigged(k)?riggedCreature(k,build,r=>{girth.delete(r.g);emberCache.delete(r.g)}):build()}
/* A sculpted monster's blows stop at your body: in a fight it is drawn as far off you as it reaches, though it
   stands where the server has it. */
function standOff(m,g,rig,dt){const dx=g.position.x-pl.g.position.x,dz=g.position.z-pl.g.position.z,d=Math.hypot(dx,dz),
  want=m.ag&&d>.05&&d<4?Math.max(0,rig.reach*g.scale.x*.88+.1-d):0;m.off=(m.off||0)+(want-(m.off||0))*Math.min(1,dt*8);
  if(d>.05){g.position.x+=dx/d*m.off;g.position.z+=dz/d*m.off}}
function monModel(m){const r=m.k==='caravan_wagon'?ctlRef.model():m.k.startsWith('event_cmd_')?cmdRef.model(m.k):CONVOY_MONSTERS[m.k]?cvyRef.model(m.k):monBody(m.base??m.k);if(m.base)r.g.scale.multiplyScalar(1.35);r.g.traverse(c=>c.userData.m=m);scene.add(r.g);return r}
/* Offline, only the creatures near you are alive: models are lent from a pool by kind, and made a
   few at a time so that arriving somewhere new never stalls a frame. */
const monPool=new Map();
function retire(m){scene.remove(m.r.g);let p=monPool.get(m.k);if(!p)monPool.set(m.k,p=[]);if(p.length<3)p.push(m.r);else m.r.release?.();/* geometry is shared by the whole kind, so there is nothing to free */m.r=null;m.live=0}
function monWake(all){if(offlineMons)return;let made=0;
  for(const m of monGrid.near(P.x,P.y,48)){if(m.live)continue;
    const p=monPool.get(m.k);if(p&&p.length){m.r=p.pop();m.r.g.traverse(c=>c.userData.m=m);m.r.g.rotation.set(0,0,0);scene.add(m.r.g)}
    else{if(made>=3&&!all)continue;made++;m.r=monModel(m)}
    m.live=1;m.near=true;m.px=m.x;m.py=m.y;m.dead=0;m.hp=MD[m.k].hp;mons.push(m)}
  for(let i=mons.length-1;i>=0;i--){const m=mons[i];if(!m.srv&&!m.ag&&Math.max(Math.abs(m.x-P.x),Math.abs(m.y-P.y))>64){retire(m);mons.splice(i,1)}}}

/* smoke and floating motes */
const smokeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(235,235,235,.6)');r.addColorStop(1,'rgba(235,235,235,0)');x.fillStyle=r;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const puffs=Array.from({length:60},()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false,opacity:0,color:lin(0x8a8884)}));s.visible=false;scene.add(s);return{s,age:9,life:3}});
let puffI=0;function puff(x,y,z,big){const p=puffs[puffI++%puffs.length];p.age=0;p.life=2.5+Math.random()*1.5;p.big=big;p.s.position.set(x+(Math.random()-.5)*.15,y,z+(Math.random()-.5)*.15);p.s.visible=true}
const motes=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({color:lin(0xfff0c0).multiplyScalar(1.5),size:.045,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending}));
{const a=new Float32Array(240*3);for(let i=0;i<a.length;i++)a[i]=Math.random()*24-12;motes.geometry.setAttribute('position',new THREE.BufferAttribute(a,3));scene.add(motes)}


/* Projectiles from the server's shots packet. */
const projectiles=[],spells=makeSpells(scene),whipFx=makeWhipFx(scene);
let holdShots=false; /* pictures only: a shot is held half way */
/* ---------- emotes (emotes/) ---------- */
let tabBefore='pack';
const emoteFig=key=>key==='me'?pl:remotes.get(key)?.f;
emotes=makeEmotes({THREE,scene,view:$('view'),panel,net:NET,renderer,glowTex:glowDot,msg,
  online:()=>NET.online,myId:()=>myId,figureOf:emoteFig,
  current:()=>tab,show:()=>{if(tab!=='emotes')tabBefore=tab;showTab('emotes')},back:()=>showTab(tabBefore),title:t=>$('pts').innerHTML=t,
  previewFigure:()=>{const f=figure(lookToFig(myLook||S.look||DEFLOOK));f.hatted=false;return f},lookKey:()=>JSON.stringify(myLook||S.look||DEFLOOK),
  ownLantern:key=>{const eq=key==='me'?S.eq8:remotes.get(key)?.eq;return eq?.[6]==='festival_lantern'||eq?.[6]==='tallow_lantern'||eq?.[8]==='gloomstone_lantern_torc'},
  bareHead:key=>!(key==='me'?S.eq8:remotes.get(key)?.eq)?.[1],
  loudness:key=>{if(key==='me')return 1;const r=remotes.get(key);return r?loud(r.x,r.y)*.6:0},sfxBus:()=>SFX.bus(),
  muted:i=>{const r=remotes.get(i);return !!r&&muted.has(r.name.toLowerCase())},
  low:()=>Q===QT.low,calm:()=>!!calmQuery?.matches,chat:$('chat'),
  blocked:()=>dlg.classList.contains('open')||$('login').classList.contains('open'),
  /* as far as the browser knows, for play with no server: the server has its own records */
  facts:()=>({level:s=>L(s),renown:deedsUI.renown(),contracts:0,sanctumBoss:false,solsticeDone:false,light:S.eq8[6]==='festival_lantern'||S.eq8[6]==='tallow_lantern'||!!fair.state?.wick}),
  fighting:()=>P.act?.type==='fight',
  stopWalking:()=>{P.act=null;P.path=[];P.work=null}});
function shotPos(kind,id){
  if(kind===1){
    if(id===myId)return{x:P.x,y:P.y,h:1.25};
    const r=remotes.get(id);return r?{x:r.x,y:r.y,h:1.25}:null;
  }
  const m=srvMons.get(id);return m?{x:m.x,y:m.y,h:m.r?.float?1.25:.75}:null;
}
/* When a strike lands, so that the number shows as the arrow or spell gets there, or as the blade does. All on
   screen only: the server has already decided. A spell leaves as the staff's thrust lands. */
const flightMs=(a,b,spell)=>Math.min(spell?360:320,(spell?150:110)+Math.hypot(a.x-b.x,a.y-b.y)*(spell?35:32));
/* how far through its swing each kind of blow connects */
const CONTACT={whip:CRACK,fist:.35,dagger:.25,mace:.6,battleaxe:.6,axe:.6,pickaxe:.6,twohander:.57,scythe:.57};
/* where a blow or shot from a lands on b: a little to the near side, so it is not buried inside the body */
function hitPoint(a,b,out){const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy)||1,near=Math.min(.45,d*.3);
  return out.set(b.x+.5+dx/d*near,gh(b.x,b.y)+b.h,b.y+.5+dy/d*near)}
const _hit=new THREE.Vector3();
/* A whip's lash is aimed at what it strikes, cracks aloud, and two of them leave a lit streak where it passed. */
function whipStrike(fromId,toKind,toId){
  const f=fromId===myId?pl:remotes.get(fromId)?.f,a=shotPos(1,fromId),b=shotPos(toKind,toId);if(!f?.whip||!a||!b)return;
  f.whip.reach=Math.hypot(a.x-b.x,a.y-b.y)+.35;f.whip.aim=b.h;
  const {land}=strikeTiming(1,fromId,toKind,toId),kind=f.whip.kind;
  const away=Math.hypot(a.x-P.x,a.y-P.y);if(away<14)SFX.crack(land/1000,fromId===myId?1:(1-away/14)*.9);
  if((kind==='riftfang'||kind==='stormrune')&&Q!==QT.low&&!calmQuery?.matches)spells.hit('sweep_'+kind,hitPoint(a,b,_hit),performance.now()+land-70,Math.atan2(b.x-a.x,b.y-a.y))}
/* A whip's special, let loose as the lash arrives. */
function whipSpecial({kind,by,npc,also,player}){
  const at=player?1:0,a=shotPos(1,by),b=shotPos(at,npc);if(!a||!b)return;
  const chest=(p,h)=>new THREE.Vector3(p.x+.5,gh(p.x,p.y)+h,p.y+.5);
  whipFx.play(kind,chest(a,1.1),chest(b,b.h+.25),also.map(sid=>shotPos(0,sid)).filter(Boolean).map(o=>chest(o,o.h+.2)),
    performance.now()+strikeTiming(1,by,at,npc).land-90,Q===QT.low||!!calmQuery?.matches)}
function strikeTiming(fromKind,fromId,toKind,toId){
  const a=shotPos(fromKind,fromId),b=shotPos(toKind,toId);
  if(fromKind!==1){const m=srvMons.get(fromId),d=m&&GD.npcs.find(n=>(SRVK[n.key]||n.key)===m.k),style=d?.attackStyle||'melee';
    if(style==='melee'||!a||!b)return{land:190};const flight=flightMs(a,b,style==='magic');return{release:0,flight,land:flight,fx:style==='ranged'?'arrow':null}}
  const eq=fromId===myId?(cvyRef?.gear||S.eq8):remotes.get(fromId)?.eq,w=weaponKind(eq?.[0]),swing=Math.min(w.spd*TICK*.8,1500);
  if(w.style==='melee')return{land:Math.min(600,swing*(CONTACT[w.wt]??.5)),fx:!eq?.[0]?null:w.wt==='mace'||w.wt==='pickaxe'?'blunt':w.wt==='whip'?'whip_'+ensureItem(eq[0]).look?.material:'blade'};
  if(!a||!b)return{land:190};
  const magic=w.style==='magic',release=magic&&ensureItem(eq[0]).look?.family==='wood'?swing*RELEASE:0,flight=flightMs(a,b,magic);
  return{release,flight,land:release+flight,fx:magic?null:'arrow'}}
/* strikes heard of in 'swings' and not yet in 'hits', by who they are aimed at: the server sends both in the same order */
const landing=new Map();
function spawnShot(fromKind,fromId,toKind,toId,look){
  const a=shotPos(fromKind,fromId),b=shotPos(toKind,toId);if(!a||!b)return;
  const g=new THREE.Group();
  const from=new THREE.Vector3(a.x+.5,gh(a.x,a.y)+a.h,a.y+.5);
  /* an archer's shot leaves from the bow itself and wears its tier */
  const missile=look==='arrow'||look==='bolt';let tier=1,blade=null;
  if(missile&&fromKind===1){const eq=fromId===myId?S.eq8:remotes.get(fromId)?.eq,held=eq?.[0]&&ensureItem(eq[0]).look;
    if(held?.family==='metal')blade=thrownGeo(held.piece,held.tier); /* a knife or dart is what flies */
    if(held?.family==='wood'){tier=held.tier||1;const m=muzzle([0,0,0],held.piece,Math.atan2(b.x-a.x,b.y-a.y));from.set(a.x+.5+m[0],gh(a.x,a.y)+m[1],a.y+.5+m[2])}}
  const to=hitPoint(a,b,new THREE.Vector3());
  const timing=strikeTiming(fromKind,fromId,toKind,toId);
  SFX.shot(look,fromKind===1&&fromId===myId?1:loud(a.x,a.y)*.7,timing.release||0);
  if(!missile){ /* a spell leaves the head of the caster's staff as the thrust lands */
    const f=fromKind===1?(fromId===myId?pl:remotes.get(fromId)?.f):null,staff=f?.weapon?.userData.staff?f.weapon:null;
    spells.cast(look,from,to,performance.now(),staff?timing.release||0:0,staff,timing.flight);return}
  const m=new THREE.Mesh(blade||shotGeo(look,tier),modelMat()); /* shared geometry: never disposed (a thrown blade's is made per throw) */
  if(blade){m.rotation.x=Math.PI/2;m.scale.setScalar(1.5)}
  g.add(m);g.position.copy(from);g.lookAt(to);scene.add(g);
  projectiles.push({g,from,to,t0:performance.now(),dur:timing.flight||flightMs(a,b),look,blade:blade?m:null,tumble:blade&&/^knife/.test(ensureItem((fromId===myId?S.eq8:remotes.get(fromId).eq)[0]).look.piece)});
}
function updateProjectiles(now){
  spells.update(now);whipFx.update(now);
  for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i],k=holdShots&&now-p.t0>0?.55:(now-p.t0)/p.dur;
    if(k>=1){scene.remove(p.g);p.blade?.geometry.dispose();projectiles.splice(i,1);continue}
    if(p.tumble)p.blade.rotation.x=Math.PI/2+k*Math.PI*4; /* a knife turns over as it goes */
    p.g.position.lerpVectors(p.from,p.to,k);
    p.g.position.y+=Math.sin(k*Math.PI)*(p.look==='arrow'||p.look==='bolt'?.18:.32);
    if(p.look!=='arrow'&&p.look!=='bolt')p.g.scale.setScalar(1+Math.sin(now/45)*.16);
  }
}

/* shafts, cold fires and ash, and the far hills (models/sky.js) */
const ambient=makeAmbient(THREE,{wilds,country:ground.country,deepwildY:WG.deepwildY,hW,openAt:(x,y)=>!objOn(x,y)});
const horizon=makeHorizon(THREE,{regionAt:(x,y)=>WG.region[clampi(Math.floor(y),0,H-1)*W+clampi(Math.floor(x),0,W-1)],seaAt:(x,y)=>tl(Math.floor(x),Math.floor(y))===1,vn,colour:skyU.uHor});
scene.add(ambient.group,horizon.mesh);
const sanctAir=makeSanctumAir({scene,hemi,sun,renderer,outdoors:[water,seabed,sky,skyDome,ambient.group,horizon.mesh,weather.group]});
const warnings=makeWarnings({THREE,scene,height:(x,z)=>hW(x,z)+.04});
const specUI=makeSpecialButton({onTap:()=>padRef.fire('SPECIAL_ATTACK_1')});
/* ---------- lighting that follows what is on screen (gfx.js) ---------- */
const contacts=makeContacts(scene),halos=makeHalos(scene),sparks=makeHalos(scene,32,1.25),reflector=makeReflector(renderer,scene,camera,-.14);
const girth=new WeakMap(),mistSun=new THREE.Vector3(),mistGlow=new THREE.Color(),_box=new THREE.Box3();
let mistTop=0,mistThick=-1,wetAt='',wet=false;
const emberCache=new WeakMap(),_ember=new THREE.Vector3();
/* the glowing parts of a creature, read once from its vertices: [mesh, centre, colour] */
function embers(root){let out=emberCache.get(root);if(out)return out;out=[];
  root.traverse(o=>{const s=o.isMesh&&o.geometry.attributes.surf,p=s&&o.geometry.attributes.position,c=s&&o.geometry.attributes.color;if(!s||!s.array||!p.array||out.length>3)return;
    const at=new THREE.Vector3();let n=0,r=0,g=0,b=0;for(let i=0;i<s.count;i++)if(s.getZ(i)>.6){at.x+=p.getX(i);at.y+=p.getY(i);at.z+=p.getZ(i);r+=c.getX(i);g+=c.getY(i);b+=c.getZ(i);n++}
    if(n){const k=.9/Math.max(.001,r/n,g/n,b/n);out.push([o,at.divideScalar(n),[r/n*k,g/n*k,b/n*k]])}});
  emberCache.set(root,out);return out}
let lampsStale=true,lampsAt=0,lampsX=1e9,lampsZ=1e9;
function relight(now,x,z){
  if(NIGHT<.02||now-lampsAt<400||!(lampsStale||Math.abs(x-lampsX)+Math.abs(z-lampsZ)>12))return;
  lampsAt=now;lampsStale=false;lampsX=x;lampsZ=z;
  const list=[];for(const ch of stream.live.values())if(ch.pools)for(const p of ch.pools)list.push(p);
  drawLamps(x,z,list)}
/* how thick the mist lies: heaviest at dawn, then by night, thin at noon; marsh and forest hold it */
const MIST_BY_HOUR=[[0,.055],[4,.065],[6.2,.11],[7.6,.08],[9.5,.004],[15.5,.003],[18.5,.04],[21,.055],[24,.055]];
const MIST_BY_COUNTRY=[.7,1.45,2.6,.9,1.2,1.8,1.25,1.15],MIST_DAY=[0,.008,.055,0,.005,.018,.01,.008]; /* bog and dark woods keep some all day */
function lighting(now,dt,ex,ey,py){
  relight(now,ex,ey);
  const inside=roofAt(P.x,P.y)||sanctumZone(P.x,P.y)||vault.on;
  let i=0;while(i<MIST_BY_HOUR.length-2&&dayHour>MIST_BY_HOUR[i+1][0])i++;
  const[h0,a]=MIST_BY_HOUR[i],[h1,b]=MIST_BY_HOUR[i+1],region=WG.region[clampi(Math.floor(P.y),0,H-1)*W+clampi(Math.floor(P.x),0,W-1)];
  const want=inside?0:((a+(b-a)*clamp((dayHour-h0)/(h1-h0),0,1))*MIST_BY_COUNTRY[region]+MIST_DAY[region]*(1-NIGHT))*(1+.4*gloom);
  if(mistThick<0)mistThick=want;
  mistThick+=(want-mistThick)*Math.min(1,dt*(inside?8:.7));mistTop=mistThick<.001?py:mistTop+(py+.15-mistTop)*Math.min(1,dt*2);
  mistSun.copy(SUN);mistGlow.copy(sun.color).multiplyScalar((1-NIGHT*.7)*(useComposer()?1:.6));
  setMist({at:pl.g.position,thick:mistThick<.006?0:mistThick, /* too thin to see is not worth working out */top:mistTop,time:now/1000,sunDir:mistSun,glow:.3*clamp(1-SUN.y*1.2,0,1),colour:mistGlow});
  contacts.begin();
  const under=(o,size)=>{const p=o.position;contacts.add(p.x,hW(p.x,p.z),p.z,size)};
  under(pl.g,1.15);
  for(const r of remotes.values())if(r.f.g.visible)under(r.f.g,1.15);
  for(const m of mons)if(m.near&&!m.dead&&m.r.g.visible){let s=girth.get(m.r.g);
    if(s===undefined){_box.setFromObject(m.r.g);s=clamp(Math.max(_box.max.x-_box.min.x,_box.max.z-_box.min.z)*1.15,.6,4);girth.set(m.r.g,s)}under(m.r.g,s)}
  for(const g of animObjs)if(g.userData.fig&&g.visible&&g.parent.visible)under(g,1.15);
  for(const s of sentries.list())under(s.g,1.15);
  contacts.end();
  /* glowing eyes and cores throw a little light of their own after dark */
  sparks.begin();
  if(NIGHT>.05)for(const m of mons)if(m.near&&!m.dead&&m.r.g.visible)for(const[part,at,c]of embers(m.r.g)){_ember.copy(at);part.localToWorld(_ember);sparks.add(_ember.x,_ember.y,_ember.z,c[0]*NIGHT,c[1]*NIGHT,c[2]*NIGHT)}
  sparks.end();
  halos.begin();
  if(!useComposer()||NIGHT>.05){const k=(.18+NIGHT*.82)*(useComposer()?NIGHT*.6:1); /* bloom does most of it where there is bloom */
    for(const g of animObjs){const u=g.userData,p=g.position;if(!g.visible||!g.parent.visible||Math.abs(p.x-ex)+Math.abs(p.z-ey)>40)continue;
      if(u.orb){const c=u.orb.material.color,m=.32*k/Math.max(1,c.r,c.g,c.b);halos.add(p.x,p.y+u.orb.position.y,p.z,c.r*m,c.g*m,c.b*m)}
      else if(u.fire&&u.fl){const m=k*(u.big?.55*u.big:1);halos.add(p.x,p.y+.75,p.z,.6*m,.27*m,.08*m)}else if(u.glow)halos.add(p.x,p.y+.5,p.z,.45*k,.2*k,.05*k)}
    if(NIGHT>.05)for(const ch of stream.live.values())if(ch.g.visible&&ch.lamps)for(const[x,y,z]of ch.lamps)if(Math.abs(x-ex)+Math.abs(z-ey)<30){const k2=useComposer()?.6:1;halos.add(x,y,z,.62*NIGHT*k2,.36*NIGHT*k2,.12*NIGHT*k2)}}
  halos.end()}
/* the top tier's water shows what stands over it; only worth a second look at the world when water is about */
function reflect(){
  if(Q!==QT.high||!useComposer()){waterU.uReflOn.value=0;return}
  const here=(P.x>>2)+','+(P.y>>2);
  if(here!==wetAt){wetAt=here;wet=false;for(let j=-12;j<=12&&!wet;j+=2)for(let i=-12;i<=12;i+=2)if(tl(P.x+i,P.y+j)===1){wet=true;break}}
  if(!wet){waterU.uReflOn.value=0;return}
  if(frameN%2&&waterU.uReflOn.value)return; /* every other frame is enough, and halves what it costs */
  const z=CUT.uCutP.value.z;CUT.uCutP.value.z=10; /* the hole cut to show you belongs to your view, not the water's */
  const hide=[water,seabed,sky,skyDome,horizon.mesh,ambient.group,weather.group,contacts.mesh,halos.points,sparks.points];for(const ch of stream.live.values())if(ch.grass)hide.push(ch.grass);
  if(reflector.render(hide))waterU.uReflOn.value=1;
  CUT.uCutP.value.z=z}

/* camera and main loop */
/* Draw only what the haze lets you see, and drop parts too small to make out. Layers rather than
   .visible, so this never fights the code that shows and hides things itself. */
const _fwd=new THREE.Vector3(),_wp=new THREE.Vector3();
function trim(root,d){root.updateMatrixWorld(true);root.traverse(c=>{if(!c.isMesh||c.isSkinnedMesh)return;const u=c.userData;
  if(u.rad===undefined){const g=c.geometry;if(!g.boundingSphere)g.computeBoundingSphere();u.rad=g.boundingSphere.radius*c.matrixWorld.getMaxScaleOnAxis();u.cast=c.castShadow}
  c.layers.set(u.rad>d*.0032?0:1);c.castShadow=u.cast&&u.rad>.1})}
function cull(){camera.getWorldDirection(_fwd);const far=scene.fog.far;
  for(const ch of stream.live.values()){const c=ch.sph.center,dx=c.x-camT.x,dz=c.z-camT.z,d=Math.hypot(dx,dz);
    /* fog is measured along the view, so that is what decides whether a chunk can be seen at all */
    ch.g.visible=(c.x-camera.position.x)*_fwd.x+(c.y-camera.position.y)*_fwd.y+(c.z-camera.position.z)*_fwd.z<far+12&&d<far+24;
    if(!ch.g.visible)continue;if(ch.grass)ch.grass.visible=d<Q.grass;if(ch.low)ch.low.visible=d<Q.lod+14;
    const lod=d>Q.lod;if(lod!==!!ch.far){ch.far=lod;for(const k in ch.inst){const im=ch.inst[k];if(im&&im.userData.far){const[n,f]=im.userData.far;im.geometry.setDrawRange(lod?n:0,lod?f:n)}}}
    if(d<40&&ch.glowDue!==false){ch.glowDue=false;buildGlow(ch)}
    if(d<far+12)for(const o of ch.g.children)if(o.userData.i!==undefined){o.getWorldPosition(_wp);const q=camera.position.distanceTo(_wp);o.visible=q<far-6;if(o.visible)trim(o,q)}}
  for(const m of mons){const q=Math.hypot(m.x-camT.x,m.y-camT.z);m.near=q<far-8;if(m.near)trim(m.r.g,camera.position.distanceTo(m.r.g.position))}
  detailMonsters()}
/* only the nearest few sculpted monsters, and any boss, are drawn in full: a crowd costs little more than a few */
function detailMonsters(){const by=mons.filter(m=>m.r.rig&&m.near&&!m.dead).map(m=>[Math.hypot(m.x-P.x,m.y-P.y),m]).sort((a,b)=>a[0]-b[0]),most=Q===QT.low?4:Q===QT.medium?8:14;
  by.forEach(([d,m],i)=>m.r.rig.detail(isBoss(m)||(i<most&&d<9)))}
const shadowAt=new THREE.Vector3(),_sr=new THREE.Vector3(),_su=new THREE.Vector3(),_sp=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
/* move the shadow box in whole texels, so edges don't shimmer as you walk */
function placeSun(){_sr.crossVectors(UP,SUN).normalize();_su.crossVectors(SUN,_sr);const tx=2*Q.box/Q.shadow,r=camT.dot(_sr),u=camT.dot(_su);
  _sp.copy(camT).addScaledVector(_sr,Math.round(r/tx)*tx-r).addScaledVector(_su,Math.round(u/tx)*tx-u);
  const moved=_sp.distanceToSquared(shadowAt)>tx*tx*.25;shadowAt.copy(_sp);
  sun.target.position.copy(_sp);sun.position.copy(SUN).multiplyScalar(45).add(_sp);
  /* standing still, every other frame is plenty for swaying leaves and idle figures */
  if(moved||frameN%2===0)renderer.shadowMap.needsUpdate=true}
let yaw=.55,pitch=.6,dist=10.5,wasX=0,wasY=0,camT=new THREE.Vector3(P.x+.5,0,P.y+.5),lastNow=performance.now();
const lerpAng=(a,b,t)=>{const d=((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;return a+d*t};
let renderMs=0,pRot=0,frameN=0,walkPhase=0,walkAmt=0,runAmt=0,pEx=P.x,pEy=P.y,rEx=null;const V=new THREE.Vector3();
/* every figure is drawn walking the tiles it crossed (motion.js); rEx=null puts yours straight on its tile */
const walker=makeFollower(P.x,P.y,TICK),routeMine=routeOn(world),routeServer=routeOn(markWorld);
function follow(o,f,ms){f.aim(o.x,o.y,NET.online?routeServer:routeMine);return f.advance(ms)}
function proj(x,y,z){V.set(x,y,z).project(camera);return V.z<1&&V.z>-1?[(V.x+1)/2*cw,(1-V.y)/2*ch]:null}
function poseWalk(f,ph,amt,busy,run=0){gait(f,ph,amt,run);if(f.whip){const w=f.whip;w.k=null;w.fighting=false;w.amt=amt;w.run=run;w.phase=ph}f.arms.forEach((a,i)=>{const sn=Math.sin(ph+(i?Math.PI:0)),pump=i&&f.weapon?run*.15:run;a.sh.rotation.x=-sn*(.42+.45*pump)*amt; /* the arm with the blade pumps less, or the point flails */a.el.rotation.x=-.25-amt*(.2+Math.max(0,-sn)*.35*(i&&f.weapon?1-run:1)+pump*.9);a.sh.rotation.y=0;a.sh.rotation.z=i?.07:-.07});
  if(f.twisted)twist(f,0);f.gripped=false;if(f.bow)f.head.rotation.y=0;f.head.rotation.x=-f.g.rotation.x*.6;
  f.torso.rotation.y=Math.sin(ph)*(.08+.08*run)*amt;
  if(f.slung)return;
  if(f.two&&f.weapon&&!busy)poseCarry(f,ph,amt,run);else if(f.bow&&f.weapon&&!busy)carryRanged(f,ph,amt,run)} /* both hands on it, unless they are needed for work */
/* Every whip's lash is laid once all the posing is done, so that it hangs from where the hand ended up. */
const calmQuery=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const whipOpt={ground:(x,z)=>hW(x,z),far:0,plain:false,calm:false,snap:false};
function layWhip(f,now){if(!f.whip)return;if(!f.whip.fighting)f.whip.hold(f);
  whipOpt.far=camera.position.distanceTo(f.g.position);whipOpt.plain=Q===QT.low;whipOpt.calm=!!calmQuery?.matches;f.whip.update(f,now,whipOpt)}
function layWhips(now){layWhip(pl,now);for(const r of remotes.values())layWhip(r.f,now)}
/* Work that wants the hands: the weapon goes on the back until it is done. */
/* stations worked at through a panel; everything else at work is told by the server (or, offline, by P.act) */
const WORK_AT=new Set(['anvil','loom','altar','shrine','works']),STATIONS=WORK_AT;
function working(striking){
  if(striking||P.path.length||P.act?.type==='fight')return false;
  if(dlg.classList.contains('open')&&(ctx?.startsWith('station:')||ctx?.startsWith('packcraft:')))return true;
  const w=P.work;if(!w)return false;
  if(cheb(P.x,P.y,w.x,w.y)>1){if(w.at!==null)P.work=null;return false}
  if(w.at===null)w.at=id(P.x,P.y);
  if(w.at!==id(P.x,P.y)||obj[id(w.x,w.y)]!==w.o){P.work=null;return false}
  return dlg.classList.contains('open');
}
/* ---------- work: chopping, mining and the rest (workscene.js) ---------- */
const workScene=makeWorkScene({scene,hW,W,hidden:hiddenProps,propAt,redraw:i=>{objDirty.add(i);syncObjs()},sfx:{work:(k,v)=>SFX.work(k,v)},
  lookOf:k=>{const b=/^belt:(\w+):(\d)$/.exec(k);return b?{piece:b[1],tier:+b[2]}:ensureItem(k).look},
  here:()=>pl.g.position,quality:()=>({low:Q===QT.low,calm:!!calmQuery?.matches})}),works=workScene.works;
const paidOff=()=>workScene.paid('me',pl);
/* frames stop in a hidden tab, so what was half played is dropped on the way back */
document.addEventListener('visibilitychange',()=>{if(!document.hidden)workScene.resume()});
/* on your own, what you are doing is P.act */
function offlineWork(){const a=P.act;if(!a||P.path.length)return null;
  if(a.type==='light')return{skill:'firemaking',tool:null,x:P.x,y:P.y};
  if(a.type!=='obj'||!a.o||obj[id(a.x,a.y)]!==a.o||cheb(P.x,P.y,a.x,a.y)>1)return null;
  const t=a.o.t,at=(skill,tool)=>({skill,tool,x:a.x,y:a.y});
  if(t==='tree')return S.tools.hatchet<0?null:at('woodcutting','belt:axe:'+(S.tools.hatchet+1));
  if(t==='rock')return S.tools.pick<0?null:at('mining','belt:pickaxe:'+(S.tools.pick+1));
  if(t==='spot')return at('fishing',legacySpotKind(a.o.k)==='pike'?'fishing_rod':'small_net');
  return t==='flax'?at('crafting',null):t==='herb'?at('draughtcraft',null):t==='fire'||t==='range'?at('cooking',null):t==='furnace'?at('smithing',null):null}
/* your own figure, after it has been walked and posed for anything else */
let staged; /* the camera rig's own job for you, in development */
function poseOwnWork(now,dt,still,striking){
  if(!NET.online&&!offlineMons)works.tell('me',staged!==undefined?staged:offlineWork());
  return works.update('me',pl,{now,dt,tile:{x:P.x,y:P.y,rot:pRot},still,calm:!!calmQuery?.matches,
    busy:striking||P.act?.type==='fight'||S.hp<=0||recently(P.threatT,2400)})}
/* The server does not say what others are doing; one standing idle by a station is taken to be using it. */
function atStation(x,y){for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const o=inb(x+i,y+j)&&obj[id(x+i,y+j)];if(o&&STATIONS.has(o.t))return true}return false}
function frame(now){
  /* asked for first: one fault further down must never stop the screen for good */
  requestAnimationFrame(frame);
  /* offlineMons means "the server owns the world": it stays set while reconnecting, when nothing local may run */
  /* nor does the offline game run behind the start screen */
  if(!NET.online&&!offlineMons&&now-lastTick>=TICK&&!$('login').classList.contains('open')){if(now-lastTick>TICK*5)lastTick=now;else lastTick+=TICK;tick();syncObjs()}
  const ms=Math.max(0,Math.min(250,now-lastNow)),dt=Math.min(.05,ms/1000);lastNow=now;U.uTime.value=now/1000;frameN++;pace(ms);
  if(rEx===null){walker.reset(P.x,P.y);rEx=0}
  follow(P,walker,ms);
  /* on the Gallows moor the gallop says where you are, and the camera rides behind */
  const gp=gal.pose(now,dt);if(gp){P.x=P.px=Math.round(gp.x);P.y=P.py=Math.round(gp.y);P.path=[];P.dir=pRot=gp.face;yaw=gp.yaw;pitch=.52;dist=10}
  const ex=gp?gp.x:walker.x,ey=gp?gp.y:walker.y;gal.near(P.x,P.y);
  const py=gh(ex,ey);
  /* a teleport: jump the camera and draw a veil over the country until it is built */
  /* on the Forge War's moor the camera follows a shot to the far gate and back, so there it is you who must have jumped */
  if(forge.on?Math.hypot(ex-wasX,ey-wasY)>24:Math.hypot(camT.x-ex-.5,camT.z-ey-.5)>24){camT.set(ex+.5,py,ey+.5);veil(true);planX=-1e9}
  wasX=ex;wasY=ey;
  streamFrame(ex,ey);
  watchLine();dwui.badge(S.danger?S.deepLevel:0,cmb());
  updateGear();updatePet(now,ex,ey);
  /* who is far enough down the queue to be drawn simply: beyond the nearest few, or a long way off */
  if(frameN%10===0)[...remotes.values()].map(r=>[cheb(r.x,r.y,P.x,P.y),r]).sort((a,b)=>a[1].wanderer-b[1].wanderer||a[0]-b[0]||a[1].id-b[1].id).forEach(([d,r],i)=>{r.far=i>=Q.full||d>14;const want=i<Q.fine&&!r.far?'full':'lite'; /* only the nearest few are sculpted in full */if(r.f.detail!==want){r.f.detail=want;r.redress=true}});
  let lumps=0;
  for(const r of remotes.values()){const w=follow(r,r.walker||(r.walker=makeFollower(r.x,r.y,TICK)),ms),rx=w.x,ry=w.y,mv=w.moving;
    const rd=r.rx===undefined?0:Math.min(.2,Math.hypot(rx-r.rx,ry-r.ry));r.rx=rx;r.ry=ry;r.rd=rd;
    r.phase=(r.phase||0)+rd*Math.PI*(1-.26*(r.run||0));r.amt=(r.amt||0)+((mv?1:0)-(r.amt||0))*Math.min(1,dt*10);
    r.f.g.position.set(rx+.5,gh(rx,ry),ry+.5);
    const k=r.swingT?(now-r.swingT)/r.swingDur:2;
    if(r.x!==r.px||r.y!==r.py)r.pace=cheb(r.x,r.y,r.px,r.py)>1?1:0;r.run=(r.run||0)+((mv?r.pace:0)-(r.run||0))*Math.min(1,dt*8);
    if(mv)r.stopped=now;if(!works.working(r.id))sling(r.f,!mv&&(r.f.two||r.f.bow)&&now-(r.stopped||0)>700&&!(r.swingT&&now-r.swingT<8000)&&atStation(r.x,r.y));
    if(mv)r.rot=lerpAng(r.rot,Math.atan2(w.dx,w.dy),Math.min(1,dt*14));else if(k<1.6&&r.foe)r.rot=lerpAng(r.rot,Math.atan2(r.foe.x-r.x,r.foe.y-r.y),.3);
    r.f.g.rotation.y=r.rot;r.f.arms[1].sh.rotation.z=.07;poseWalk(r.f,r.phase,r.amt,false,r.run);
    if(!mv&&k<(r.f.bow?1.75:1.6))poseFight(r.f,weaponKind(r.eq?.[0]),k,r.rot,r.eq?.[6]);
    const atWork=works.update(r.id,r.f,{now,dt,tile:{x:r.x,y:r.y,rot:r.rot},still:!mv&&Math.hypot(rx-r.x,ry-r.y)<.08,calm:!!calmQuery?.matches,busy:recently(r.swingT,2400)||recently(r.hitT,2400)});
    if(atWork)r.rot=r.f.g.rotation.y; /* they turn away from the work, not from where they faced before it */
    if(r.f.weapon&&!r.f.gripped&&!r.f.slung&&!r.f.whip){r.f.weapon.rotation.set(!mv&&k<1.6?r.f.weapon.userData.aim:r.f.weapon.userData.rest,r.f.weapon.userData.roll||0,0)
      if(r.f.weapon.userData.staff&&!atWork)poseStaff(r.f,r.amt,r.phase,!mv&&k<1.6?k:null,r.run)}
    if(emotes.apply(r.id,r.f,now,mv||k<1.6||recently(r.hitT,600)))crowd.restore(r.f);
    else if(r.far&&!mv&&!beasts.mounted(r.id)&&k>=1.75&&r.amt<.02&&!atWork&&!r.redress&&!r.f.whip&&now-(r.stopped||0)>900&&!recently(r.hitT,2400)){if(!r.f.lump&&lumps<2&&crowd.merge(r.f))lumps++}
    else if(r.f.lump)crowd.restore(r.f)}
  /* dress a few newcomers a frame, so a crowd arriving at once never stalls one */
  {let n=0;for(const r of remotes.values())if(r.redress){r.redress=false;if(r.eq)equipFigure(r.f,r.eq);else{crowd.restore(r.f);r.f.dress({})}if(++n>=3)break}}
  const pdx=ex-pEx,pdy=ey-pEy,pDist=Math.hypot(pdx,pdy);pEx=ex;pEy=ey;
  for(const g of grounds.values())if(g.y0!==undefined)g.m.position.y=g.y0+(1+Math.sin(now/700+g.x*2+g.y))*0.01;
  for(const fl of flags){fl.m.rotation.y=Math.sin(now/340+fl.ph)*.16;fl.m.rotation.z=Math.sin(now/520+fl.ph*1.7)*.045}
  for(let mi=millers.length-1;mi>=0;mi--){const mm=millers[mi];if(objMesh.get(mm.i)!==mm.g){millers.splice(mi,1);continue}
    const gx=mm.g.position.x-.5,gz=mm.g.position.z-.5,dx=mm.tx-gx,dz=mm.ty-gz,dd=Math.hypot(dx,dz);
    if(dd>.06){const step=Math.min(dd,dt*1.15);mm.g.position.x+=dx/dd*step;mm.g.position.z+=dz/dd*step;mm.g.position.y=hW(mm.g.position.x,mm.g.position.z);mm.g.rotation.y=Math.atan2(dx,dz)}
    else if(now>mm.next){let placed=false;for(let tr=0;tr<12&&!placed;tr++){const nx=mm.hx+RI(-3,3),ny=mm.hy+RI(-3,3);if((nx!==mm.hx||ny!==mm.hy)&&passable(nx,ny)&&CAPITAL&&Math.hypot(nx-CAPITAL.x,ny-CAPITAL.y)<=9.5){mm.tx=nx;mm.ty=ny;placed=true}}mm.next=now+(placed?400:2600+Math.random()*4200)}}
  for(const d of doors){const ddx=d.x-P.x,ddy=d.y-P.y;if(ddx*ddx+ddy*ddy>220)continue;
    let nr=Math.hypot(ddx,ddy)<(d.tgt?2.1:1.6);
    if(!nr)for(const r of remotes.values()){if(Math.hypot(r.x-d.x,r.y-d.y)<1.6){nr=true;break}}
    if(nr!==!!d.tgt){d.tgt=nr?1:0;if(Math.hypot(ddx,ddy)<7)SFX.door()}
    d.open+=(d.tgt-d.open)*Math.min(1,dt*6);const a=d.open*(d.gate?1.65:1.85);d.hinge.rotation.y=a;if(d.hinge2)d.hinge2.rotation.y=-a}
  const runs=cheb(P.x,P.y,P.px,P.py)>1?1:0;runAmt+=((pDist>.001?runs:0)-runAmt)*Math.min(1,dt*8);
  walkPhase+=Math.min(pDist,.2)*Math.PI*(1-.26*runAmt); /* a longer stride, so fewer of them */
  walkAmt+=((pDist>.001?1:0)-walkAmt)*Math.min(1,dt*10);
  if(pDist>.004)P.dir=Math.atan2(pdx,pdy);
  revel.frame(now,dt);finaleFrame(now,dt);
  fair.frame(now,dt);
  pl.g.position.set(ex+.5,py+(gp?gp.lift:0),ey+.5);pRot=lerpAng(pRot,P.dir,Math.min(1,dt*14));pl.g.rotation.y=pRot;
  const striking=recently(P.netSwing,P.swDur||0); /* online the server says when you strike */
  if(!works.working('me'))sling(pl,working(striking));
  const astride=beasts.mounted(myId);poseWalk(pl,walkPhase,astride?0:walkAmt,false,astride?0:runAmt);if(!astride)footfall(walkPhase,walkAmt,runAmt);pl.torso.scale.y=1+Math.sin(now/600)*.012;
  if(striking&&!P.path.length)poseFight(pl,weaponKind(S.eq8[0]),(now-P.swing)/P.swDur,pRot,S.eq8[6]);
  if(P.act?.type==='fight'&&!P.path.length)poseFight(pl,wb(),P.swing?(now-P.swing)/P.swDur:2,pRot,S.eq8[6]);
  const atWork=poseOwnWork(now,dt,!P.path.length&&pDist<.004&&Math.hypot(ex-P.x,ey-P.y)<.08,striking);
  if(atWork)P.dir=pRot=pl.g.rotation.y;
  if(wMesh&&!pl.gripped&&!pl.slung&&!pl.whip)wMesh.rotation.set((P.act&&P.act.type==='fight'||striking)&&!P.path.length?wMesh.userData.aim:wMesh.userData.rest,wMesh.userData.roll||0,0);
  /* an archer's aim is held between shots, so the bow does not drop and rise again every time */
  if(pl.bow&&!pl.slung&&!atWork&&!striking&&!P.path.length&&P.act?.type!=='fight'&&recently(P.netSwing,(P.swDur||0)*2))poseFight(pl,weaponKind(S.eq8[0]),2,pRot);
  if(wMesh?.userData.staff&&!atWork)poseStaff(pl,walkAmt,walkPhase,(P.act&&P.act.type==='fight'||striking)&&!P.path.length?(P.swing?(now-P.swing)/P.swDur:2):null,runAmt);
  emotes.apply('me',pl,now,!!P.path.length||pDist>.004||striking||P.act?.type==='fight'||S.hp<=0||recently(P.hitT,600));
  emotes.frame(dt);
  workScene.update(dt);
  fair.sit();
  layWhips(now);
  if(darkPatches.size){const lit=litNow();for(const v of darkPatches){if(!v.parent)darkPatches.delete(v);else v.visible=lit}}
  for(const m of mons){if(m.ward)wardShow(m,now);const g=m.r.g,dying=m.dead&&m.deadAt&&now-m.deadAt<900;g.visible=(!m.dead||dying)&&m.near!==false;if(!g.visible)continue;const rig=m.r.rig;if(rig)rig.update(dt,{dead:m.dead,moving:m.walker?.moving,winding:m.windUntil>now,attacked:m.lungeT||m.hitAt,hurt:(m.hurtAt||m.hitT)<=now?(m.hurtAt||m.hitT):0});if(dying&&rig){g.position.y=gh(m.x,m.y);continue}if(dying){const k=Math.max(0,(now-m.deadAt)/900);g.rotation.z=k*1.4;g.position.y=gh(m.x,m.y)-k*.6;continue}g.rotation.z=0;const w=follow(m,m.walker||(m.walker=makeFollower(m.x,m.y,TICK)),ms),mx=w.x,my=w.y;const lung=!rig&&m.lungeT&&now-m.lungeT<280?Math.sin((now-m.lungeT)/280*Math.PI)*.16:0;g.position.set(mx+.5+Math.sin(m.rot||0)*lung,gh(mx,my),my+.5+Math.cos(m.rot||0)*lung);const mv=w.moving;
    const fc=cvyRef?.on?cvyRef.faces(m):null,tr=fc!=null?fc:m.ag&&!cvyRef?.on?Math.atan2(P.x-m.x,P.y-m.y):mv?Math.atan2(w.dx,w.dy):m.rot;m.rot=lerpAng(m.rot,tr,.15);g.rotation.y=m.rot;
    const lg=!rig&&m.hitAt&&now-m.hitAt<300?Math.sin((now-m.hitAt)/300*Math.PI):0;g.position.x+=Math.sin(m.rot)*lg*.28;g.position.z+=Math.cos(m.rot)*lg*.28;if(rig)standOff(m,g,rig,dt);const r=m.r,ph=now/110+m.sx;
    if(r.body){r.body.scale.set(1+Math.sin(now/260+m.sx)*.04,1+Math.sin(now/260+m.sx+1.6)*.07,1)}
    if(r.legs&&r.legs.length===4)r.legs.forEach((l,i)=>l.rotation.x=mv?Math.sin(ph+(i===0||i===3?0:Math.PI))*.55:0);
    if(r.legs&&r.legs.length===2)r.legs.forEach((l,i)=>l.rotation.x=mv?Math.sin(now/220+i*Math.PI)*.35:0);
    if(r.legs&&r.legs.length===8)r.legs.forEach((l,i)=>l.rotation.x=mv?Math.sin(ph+i*1.7)*.28:Math.sin(now/500+i)*.04);
    if(r.float)g.position.y+=r.float+Math.sin(now/420+m.sx)*.12;
    if(r.wings)r.wings.forEach((w,i)=>w.rotation.z=(i?-1:1)*(.12+Math.sin(now/(m.k==='rune_moth'?90:180)+m.sx)*.38));
    if(r.orbit){r.orbit.rotation.y=now/650;r.orbit.rotation.x=Math.sin(now/800)*.35}
    if(r.head)r.head.rotation.x=lg?-.4*lg:Math.sin(now/900+m.sx)*.06;if(r.tail)r.tail.rotation.y=Math.sin(now/(mv?190:620)+m.sx)*(mv?.3:.2);
    if(r.jaw)r.jaw.rotation.x=lg*.55+(m.ag?.14+Math.sin(now/210+m.sx)*.08:Math.max(0,Math.sin(now/1700+m.sx*3))*.12);
    if(r.torso){const br=Math.sin(now/(m.ag?340:760)+m.sx);r.torso.scale.set(1+br*.018,1+br*.028,1)}
    if(r.segs)r.segs.forEach((s,i)=>{s.position.x=Math.sin(now/260-i*.9)*.05;s.scale.y=1+Math.sin(now/200-i)*.05});
    if(r.arms)r.arms.forEach((ar,i)=>ar.rotation.x=lg?-lg*1.8:Math.sin(now/700+i*3)*.08);
    if(r.core)r.core.scale.setScalar(1+Math.sin(now/170)*.15);
    if(m.windUntil>now){/* both arms raised, leaning back, until the blow lands */if(r.arms)for(const ar of r.arms)ar.rotation.x=-2.3;if(r.wings)r.wings.forEach((w,i)=>w.rotation.z=(i?-1:1)*.45)}}
  for(const m of mons)if(m.r.g.visible)leaveTrail(m.r.g,now);for(const r of remotes.values())leaveTrail(r.f.g,now);
  let best=null,bd=10;
  for(const g of animObjs){const u=g.userData;if(!g.parent.visible||!g.visible||Math.abs(g.position.x-ex)+Math.abs(g.position.z-ey)>50)continue;if(u.jet)u.jet.scale.y=1+Math.sin(now/120)*.08;if(u.orb){u.orb.position.y=1.14+Math.sin(now/450+g.position.x)*.06;u.orb.rotation.y=now/900}if(u.ring){u.ring.position.y=u.orb?u.orb.position.y:1.12;u.ring.rotation.z=now/1200}
    if(u.rings){u.rings.forEach((rg,k)=>{const p=(now/1400+k/3)%1;rg.scale.setScalar(.5+p*2.2);rg.material.opacity=.45*(1-p)});const j=(now/1600+g.position.x)%1;u.fish.position.set(Math.sin(g.position.z)*.2,j<.25?Math.sin(j*4*Math.PI)*.25:-.2,0);u.fish.rotation.x=j*6}
    if(u.ride)living.animate(u,now);
    if(u.fl)u.fl.forEach((f,k)=>f.scale.set(1+Math.sin(now/70+k)*.1,.8+Math.sin(now/90+k*2)*.25+Math.random()*.08,1+Math.cos(now/80+k)*.1));
    if(u.flames)u.flames.forEach(([sp,w,h,x],k)=>{const t=now/1000+g.position.x+k*1.7;sp.scale.set(w*(1+Math.sin(t*9)*.07),h*(1+Math.sin(t*13+k)*.12+Math.sin(t*23)*.05),1);sp.position.x=x+Math.sin(t*7)*.025});
    if(u.rise)u.rise.forEach((m,k)=>{const q=(now/1500+k/u.rise.length+g.position.x*.13)%1;m.position.set(Math.sin(k*2.4+q*4)*.2*u.big,.35+(u.lift||0)+q*1.5*u.big,Math.cos(k*1.7+q*3)*.2*u.big);m.scale.setScalar(1-q)});
    if(u.glow)u.glow.material.color.copy(lin(0xff6a1a)).multiplyScalar(4+Math.sin(now/160)*.8+Math.random()*.4);
    if(u.fig){const f=u.fig,s=Math.sin(now/900+g.position.x);f.head.rotation.y=Math.sin(now/2300+g.position.z)*.35;f.arms[0].sh.rotation.x=s*.05;f.arms[1].sh.rotation.x=-s*.05;f.torso.scale.y=1+Math.sin(now/650+g.position.z)*.012}
    if(u.bard)revel.playing(u.fig,u.bard,now,g.position.x);
    if(u.fire){const d=Math.hypot(g.position.x-ex-.5,g.position.z-ey-.5);if(d<bd){bd=d;best=g}if(u.fl&&d<16&&Math.random()<dt*3)puff(g.position.x,g.position.y+.7,g.position.z)}}
  if(best){fireLight.position.set(best.position.x,best.position.y+.9,best.position.z+.3);fireLight.intensity=(1.6+NIGHT*3.6)*(best.userData.big||1)*(1+Math.sin(now/90)*.14+Math.random()*.08)}else{let at=null,near=12;if(NIGHT>.1)for(const ch of stream.live.values())for(const l of ch.lamps||[]){const d=Math.hypot(l[0]-ex-.5,l[2]-ey-.5);if(d<near){near=d;at=l}}
    if(at){fireLight.position.set(at[0],at[1]-.15,at[2]);fireLight.intensity=NIGHT*3.2}else fireLight.intensity=0}
  for(const[x,y,z,r]of emitters)if(Math.hypot(x-ex,z-ey)<20&&Math.random()<dt*r*3)puff(x,y,z,1);
  for(const p of puffs){if(!p.s.visible)continue;p.age+=dt;if(p.age>p.life){p.s.visible=false;continue}const k=p.age/p.life;p.s.position.y+=dt*(p.big?.7:.45);p.s.position.x+=dt*.25;p.s.scale.setScalar((p.big?.5:.3)+k*(p.big?1.8:1.1));p.s.material.opacity=(k<.15?k/.15:1-k)*(p.big?.55:.4)}
  motes.visible=QMOTES>0;motes.geometry.setDrawRange(0,Math.min(QMOTES,240));if(QMOTES>0){const pa=motes.geometry.attributes.position.array;for(let i=0;i<pa.length;i+=3){pa[i]+=Math.sin(now/1700+i)*dt*.15;pa[i+1]+=Math.sin(now/1300+i*.7)*dt*.08;pa[i+2]+=Math.cos(now/1900+i)*dt*.15;
    for(let ax=0;ax<3;ax+=2){const c=ax?camT.z:camT.x;if(pa[i+ax]<c-12)pa[i+ax]+=24;else if(pa[i+ax]>c+12)pa[i+ax]-=24}if(pa[i+1]<camT.y+.2)pa[i+1]+=3;else if(pa[i+1]>camT.y+3.5)pa[i+1]-=3}motes.geometry.attributes.position.needsUpdate=true}
  waterN.offset.set(now/60000,now/90000);
  updateSkyCycle();
  sanctAir(P.x,P.y,useComposer());if(vault.air()&&grade)grade.uniforms.uExp.value=1;warnings.frame();
  const lookAt=forge.cam();
  if(gp)camT.set(ex+.5+gp.fx*2.5,py,ey+.5+gp.fy*2.5);else /* the ride is smooth already, and a lagging camera would lose them */
  camT.lerp(lookAt?V.set(lookAt.x,lookAt.y,lookAt.z):V.set(ex+.5,py,ey+.5),1-Math.exp(-dt*(lookAt?5:7.5)));
  const cp=Math.cos(pitch);camera.position.set(camT.x+Math.sin(yaw)*cp*dist,camT.y+Math.sin(pitch)*dist+.6,camT.z+Math.cos(yaw)*cp*dist);
  const ground=hW(camera.position.x,camera.position.z)+.6;if(camera.position.y<ground)camera.position.y=ground;camera.lookAt(camT.x,camT.y+1.1,camT.z);
  if(forge.shake>.02&&!stillness.matches){const s=forge.shake*.22;camera.position.x+=(Math.random()-.5)*s;camera.position.y+=(Math.random()-.5)*s}
  scene.fog.near=Math.max(1,dist+weather.near()*living.sight());scene.fog.far=dist+Q.fog*weather.far()*living.sight();
  camera.updateMatrixWorld();
  CUT.uCutP.value.set(ex+.5,py,ey+.5).applyMatrix4(camera.matrixWorldInverse);CUT.uCutUp.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
  CUT.uCutLo.value+=((works.state('me')?.skill==='woodcutting'?1.15:.3)-CUT.uCutLo.value)*Math.min(1,dt*6);
  fadeRoofs(dt,ex+.5,py,ey+.5);
  if(cullNow||frameN%10===0){cull();cullNow=false}
  placeSun();
  beasts.frame(now,dt,[[myId,pl,pRot,pDist,beasts.saddle()],...[...remotes.values()].map(r=>[r.id,r.f,r.rot,r.rd||0,null])]);
  const inside=roofAt(P.x,P.y)||vault.on?1:0;lantern.position.set(ex+.5+Math.sin(yaw)*.9,py+2.5,ey+.5+Math.cos(yaw)*.9);lantern.intensity=Math.max(NIGHT*1.35*(1+.5*gloom),inside*.7);
  {const b=beasts.light(myId);lantern.distance=b?b.reach:10;if(b){lantern.intensity*=b.k;if(b.at)lantern.position.set(b.at.x,b.at.y+1.3,b.at.z)}}
  sky.position.set(camT.x,0,camT.z);skyDome.position.set(camT.x,0,camT.z);
  horizon.update(camT.x,camT.z,scene.fog.far);ambient.update(camT.x,camT.z,py,now,NIGHT);
  lighting(now,dt,ex,ey,py);
  {const flash=weather.update(camT,py,now,!!inside||!!sanctumZone(P.x,P.y),Q===QT.low,camera);renderer.toneMappingExposure*=1+flash*3;if(grade)grade.uniforms.uExp.value*=1+flash*3} /* the sky clock sets the exposure afresh every frame, so a flash does not stay */
  const hurt=S.hp<maxHp()*.3&&S.hp>0?.5+Math.sin(now/250)*.25:(now<P.hitT?0:Math.max(0,1-(now-P.hitT)/350)*.6);
  const drawT=performance.now();
  vig.frame();warband.frame(now,dt);bst.frame(now,dt);ctlRef.frame(yaw,now);cmdRef.frame(16);
  reflect();
  if(useComposer()){grade.uniforms.uHurt.value=hurt;composer.render()}else renderer.render(scene,camera);
  renderMs=performance.now()-drawT;
  markers?.frame(now);updateProjectiles(now);guide(now);sentries.update(P,now);living.barks(guardsNear,barkFacts,now,P);cru.frame(16);bones.frame();forge.frame();if(!cmdRef?.commanding)padRef?.frame(now);vault.frame(16);gal.frame(now,dt);cvyRef.frame(dt,now);overlay(now,ex,ey,py);drawMini()}

/* the round buttons and the little map lie over the view: a name that would slip under them stops beside them */
function keepClear([x,y],w,top=10,bottom=10){for(const k of['orbs','mini','compass']){const e=$(k),l=e.offsetLeft-4,t=e.offsetTop-4;if(x+w/2>l&&x-w/2<l+e.offsetWidth+8&&y+bottom>t&&y-top<t+e.offsetHeight+8)x=l-w/2}return[x,y]}
/* the story, task and fair boxes down the left, and the Deepwild badge: an arrow or a number slides below them */
function belowBoxes(x,y,w,top,bottom){const v=$('view').getBoundingClientRect();for(const e of[...$('track').children,$('fairhud'),document.querySelector('#view .dwbadge')]){const r=e?.getBoundingClientRect();if(!r?.width||!r.height)continue;if(x+w/2>r.left-v.left-4&&x-w/2<r.right-v.left+4&&y+bottom>r.top-v.top-4&&y-top<r.bottom-v.top+4)y=r.bottom-v.top+top+4}return[x,y]}
/* left of the round buttons first, since that step can carry it in under a left-hand box */
const clearSpot=(x,y,w,top,bottom)=>keepClear(belowBoxes(...keepClear([x,y],w,top,bottom),w,top,bottom),w,top,bottom);
/* the level each locked resource needs, standing above it */
function markLevels(){og.font='800 11px Inter,Manrope,system-ui';for(const r of markers?.marked().resources??[]){if(!r.level||r.state!=='locked'||cheb(r.x,r.y,P.x,P.y)>10)continue;const p=proj(r.x+.5,gh(r.x,r.y)+(r.kind==='fish'?.7:1.6),r.y+.5);if(!p)continue;const text='Lv '+r.level,w=og.measureText(text).width+10,[x,y]=clearSpot(p[0],p[1],w,8,8);if(Math.hypot(x-p[0],y-p[1])>1)continue;
  og.fillStyle='rgba(20,13,7,.9)';og.strokeStyle='#8a6a34';og.lineWidth=1.5;og.beginPath();og.roundRect(x-w/2,y-8,w,16,4);og.fill();og.stroke();og.fillStyle='#e6d4ac';og.fillText(text,x,y+1)}}
function drawBubble(p,text){og.font='600 12px Manrope,system-ui';const words=text.split(/\s+/),lines=[];let line='';
  for(const w of words){const cand=line?line+' '+w:w;if(line&&og.measureText(cand).width>148){lines.push(line);line=w}else line=cand}
  if(line)lines.push(line);
  const shown=lines.slice(0,3);if(lines.length>3)shown[2]=shown[2].slice(0,Math.max(1,shown[2].length-1))+'…';
  const w=Math.max(...shown.map(l=>og.measureText(l).width))+16,h=shown.length*15+9,x=p[0],y=p[1]-16-h/2;
  og.fillStyle='rgba(8,10,16,.8)';og.beginPath();og.roundRect(x-w/2,y-h/2,w,h,8);og.fill();
  og.beginPath();og.moveTo(x-5,y+h/2-1);og.lineTo(x+5,y+h/2-1);og.lineTo(x,y+h/2+6);og.closePath();og.fill();
  og.fillStyle='#fff';shown.forEach((l,i)=>og.fillText(l,x,y-h/2+11+i*15))}
function overlay(now,ex,ey,py){og.setTransform(dpr,0,0,dpr,0,0);og.clearRect(0,0,cw,ch);og.textAlign='center';og.textBaseline='middle';
  markLevels(); /* first, so an arrow or its distance lies over a number, never under it */
  drawRisks(now);
  if(!cmdRef?.on&&!cruRef?.on&&!bstRef?.on&&!vigRef?.on&&!vaultRef?.on&&!galRef?.on&&!cvyRef?.on&&!fwRef?.on&&!$('intro').classList.contains('open')){if(storyTgt)pointer(now,storyTgt,'#ffd24a','#3a2408','');if(deedPin)pointer(now,[deedPin.x,deedPin.y],'#8fd3ff','#0b2434',deedPin.label);if(wardPin)pointer(now,[wardPin.x,wardPin.y],'#ff9a5a','#341505',wardPin.label)}
  overlayRest(now,ex,ey,py)}
/* an arrow over a marked spot, or at the edge of the screen pointing to it, with how far it is */
function pointer(now,at,fill,edge,label){const[tx,ty]=at,dd=Math.hypot(tx-P.x,ty-P.y);V.set(tx+.5,gh(tx,ty)+2.4+Math.sin(now/250)*.15,ty+.5).project(camera);let sx=(V.x+1)/2*cw,sy=(1-V.y)/2*ch;const floor=$('chat').offsetTop||ch,behind=V.z>1,on=!behind&&sx>20&&sx<cw-20&&sy>20&&sy<floor-20; /* the chat lies over the foot of the view */
    og.fillStyle=fill;og.strokeStyle=edge;og.lineWidth=2.5;
    if(on&&dd>1.5){[sx,sy]=clearSpot(sx,sy,label?og.measureText(label).width+12:28,32,14);og.beginPath();og.moveTo(sx,sy+12);og.lineTo(sx-11,sy-6);og.lineTo(sx-4,sy-6);og.lineTo(sx-4,sy-18);og.lineTo(sx+4,sy-18);og.lineTo(sx+4,sy-6);og.lineTo(sx+11,sy-6);og.closePath();og.fill();og.stroke();if(label){og.font='800 11px Manrope';og.lineWidth=3;og.strokeText(label,sx,sy-27);og.fillText(label,sx,sy-27)}}
    else if(!on){let vx=sx-cw/2,vy=sy-ch/2;if(behind){vx=-vx;vy=-vy}const a=Math.atan2(vy,vx),r=Math.min(cw,ch)/2-34,[px,py2]=clearSpot(cw/2+Math.cos(a)*Math.min(r*1.4,cw/2-30),Math.min(floor-30,ch/2+Math.sin(a)*Math.min(r,ch/2-30)),48,18,30);
      og.save();og.translate(px,py2);og.rotate(a);og.beginPath();og.moveTo(16,0);og.lineTo(-8,-11);og.lineTo(-3,0);og.lineTo(-8,11);og.closePath();og.fill();og.stroke();og.restore();og.font='800 11px Manrope';og.lineWidth=3;og.strokeText(Math.round(dd)+'m',px,py2+20);og.fillText(Math.round(dd)+'m',px,py2+20)}}
function overlayRest(now,ex,ey,py){
  for(const m of marks){const a=1-(now-m.t)/600;if(a<=0)continue;const p=proj(m.x+.5,gh(m.x,m.y)+.05,m.y+.5);if(!p)continue;og.globalAlpha=a;og.strokeStyle=m.c;og.lineWidth=2.5;og.beginPath();og.ellipse(p[0],p[1],14*(1.4-a*.4),7*(1.4-a*.4),0,0,7);og.stroke();og.globalAlpha=1}
  while(marks.length&&now-marks[0].t>600)marks.shift();
  og.font='700 12px Manrope,system-ui';
  fair.labels(og);
  /* someone who may attack you where you both stand gets a red plate */
  const plate=(at,name,lvl,foe,staff,wanderer)=>{const title=wanderer?`${WANDERER_TITLE} `:'',nw=wanderer?og.measureText(title+name).width:nameWidth(og,name,staff),p=keepClear(at,Math.max(nw,54)+12,10,20);if(foe){const w=Math.max(nw,54)+12;og.fillStyle='rgba(96,8,4,.86)';og.strokeStyle='#ff5a44';og.lineWidth=1.5;og.beginPath();og.roundRect(p[0]-w/2,p[1]-9,w,28,6);og.fill();og.stroke()}
    og.lineWidth=3;og.strokeStyle='#000c';
    if(wanderer){const x=p[0]-nw/2,tw=og.measureText(title).width;og.textAlign='left';og.strokeText(title+name,x,p[1]);og.fillStyle='#c2a878';og.fillText(title,x,p[1]);og.fillStyle='#a3b878';og.fillText(name,x+tw,p[1]);og.textAlign='center'}
    else{og.fillStyle=foe?'#ffd2c8':'#eaf6ff';drawName(og,p[0],p[1],name,staff)}
    og.font='700 10px Manrope,system-ui';const lt=`Level ${lvl}`;og.strokeText(lt,p[0],p[1]+12);og.fillStyle=foe?'#ff8a72':'#ffd24a';og.fillText(lt,p[0],p[1]+12);og.font='700 12px Manrope,system-ui'};
  for(const r of remotes.values()){const rx=r.rx??r.x,ry=r.ry??r.y;if(Math.abs(rx-ex)+Math.abs(ry-ey)>40)continue;const p=proj(rx+.5,gh(rx,ry)+2.15+(beasts.mounted(r.id)?.35:0),ry+.5);if(!p)continue;plate(p,r.name,r.clvl??3,attackable(r),r.staff,r.wanderer);if(skulls.has(r.id))drawSkull(p[0],p[1]-20,skulls.get(r.id));drawSnare(r.id,rx,ry,p);if(r.bubble){if(now<r.bubble.until)drawBubble([p[0],p[1]-14],r.bubble.text);else r.bubble=null}}
  if(myName&&!galRef?.on){const p=proj(ex+.5,py+2.15+(beasts.mounted(myId)?.35:0),ey+.5);if(p){plate(p,myName,cmb(),false,NET.online?myRole:null);if(dwState&&dwState.skull!=='NONE')drawSkull(p[0],p[1]-20,dwState.skull);drawSnare(myId,ex,ey,p)}}
  if(myBubble){if(now<myBubble.until){const p=proj(ex+.5,py+2.35,ey+.5);if(p)drawBubble(p,myBubble.text)}else myBubble=null}
  og.font='600 12px Manrope,system-ui';
  for(const s of sentries.list()){if(cheb(s.x,s.y,P.x,P.y)>9)continue;const p=proj(s.x+.5,gh(s.x,s.y)+2,s.y+.5);if(!p)continue;const w=og.measureText('Sentry').width+14;[p[0],p[1]]=keepClear(p,w);og.fillStyle='rgba(10,12,18,.62)';og.beginPath();og.roundRect(p[0]-w/2,p[1]-10,w,20,10);og.fill();og.fillStyle='#f3e7c8';og.fillText('Sentry',p[0],p[1]+1)}
  for(const n of npcList){const mm=millers.find(m=>m.i===n.i);const x=n.i%W,y=(n.i/W)|0;const px=mm?mm.g.position.x-.5:x,py=mm?mm.g.position.z-.5:y;if(cheb(px,py,P.x,P.y)>9)continue;const r=roofAt(x,y);if(r&&r.fade<.5)continue;const p=mm?proj(mm.g.position.x,mm.g.position.y+2,mm.g.position.z):proj(x+.5,gh(x,y)+2,y+.5);if(!p)continue;
    const w=og.measureText(n.name).width+14;[p[0],p[1]]=keepClear(p,w);og.fillStyle='rgba(10,12,18,.62)';og.beginPath();og.roundRect(p[0]-w/2,p[1]-10,w,20,10);og.fill();og.fillStyle='#f3e7c8';og.fillText(n.name,p[0],p[1]+1);const mk=deedsUI.mark(obj[n.i]);if(mk){og.font='800 22px Cinzel,serif';og.lineWidth=4;og.strokeStyle='#1a1006';og.strokeText(mk,p[0],p[1]-23);og.fillStyle='#ffd24a';og.fillText(mk,p[0],p[1]-23);og.font='600 12px Manrope,system-ui'}}
  const bar=(x,y,f)=>{const w=46;og.fillStyle='rgba(8,8,12,.7)';og.beginPath();og.roundRect(x-w/2-1,y-1,w+2,7,3.5);og.fill();og.fillStyle=f>.5?'#4ed06a':f>.25?'#e8c04a':'#e0524a';og.beginPath();og.roundRect(x-w/2,y,Math.max(2,w*f),5,2.5);og.fill()};
  for(const m of mons){if(m.dead)continue;const d=MD[m.k];if(!(m.ag||m.hp<d.hp||m.cast?.until>now))continue;const{x:mx,y:my}=m.walker||m,hh={tallow_drowned:2.05,wick_crawler:1.2,blank_townsman:2.3,ledger_hound:1.5,pumice_scribe:2,erased_shade:2.2,courtyard_rat:.75,cellar_rat:.9,mudling:1.2,thornwolf:1.45,duskbear:2,grub:.95,warden:3.2,sheep:1.15,boar:1.2,weavespider:1.35,basilisk:1.05,rune_moth:1.9,wyvern:2.75,aether_wisp:1.9,shadow_stalker:1.75,wraith:2.45,gloomdrake:3.2,void_beast:2.7,aurelia:3.2,vaelen:3.5,caelor:3.4,solari_zealot:2.15,umbral_zealot:2.15,tempest_zealot:2.15,field_rat:.75,moss_sprite:1.2,crypt_shambler:1.85,quarry_golem:2.1,crag_falcon:2,deepwild_poacher:2.05,sporeling:1.35,bog_leech:.85,bog_horror:2.2,bog_wyrm:2.3,gloomdrake_hatchling:2,pebblecross_wraith:3.5,deepwild_gloomdrake:4.5,void_ravager:4}[m.base??m.k]??BOSS_LOOK[m.k]?.high??m.r.high??1.4;const p=proj(mx+.5,gh(mx,my)+hh,my+.5);const plated=padRef?.target===m;if(p&&!plated)bar(p[0],p[1],m.hp/d.hp);staggerBars(og,m,p,now,plated)}
  if(now-P.hitT<4000){const p=proj(ex+.5,py+2.05,ey+.5);if(p){const run=cvyRef?.on&&cvyRef.state;bar(p[0],p[1],run?run.hp/run.maxHp:S.hp/maxHp())}}
  for(let i=splats.length-1;i>=0;i--){const s=splats[i],a=(now-s.t)/1000;if(a>1){splats.splice(i,1);continue}if(a<0)continue;const p=proj(s.x+.5,gh(s.x,s.y)+(s.me?1.5:1)+a*.5,s.y+.5);if(!p)continue;
    const sc=a<.12?1+(1-a/.12)*.6:1;og.globalAlpha=a>.7?(1-a)/.3:1;og.font=`800 ${Math.round(20*sc)}px Manrope,system-ui`;og.lineWidth=4;og.strokeStyle='rgba(0,0,0,.75)';const tx=s.d?String(s.d):'miss',x=p[0]+(s.me?-10:10);
    og.strokeText(tx,x,p[1]);og.fillStyle=s.d?(s.me?'#ff6a5a':'#ffffff'):'#8ab8ff';og.fillText(tx,x,p[1]);og.globalAlpha=1}
  /* the Tame Window goes on last: it lasts seconds, and no name plate may cover it */
  beasts.bars(og,now,sid=>{const m=srvMons.get(sid);if(!m)return null;const w=m.walker||m;return proj(w.x+.5,gh(w.x,w.y)+1.55,w.y+.5)});
}

const needle=$('needle'),mini=$('mini'),mg=mini.getContext('2d'),MC=['#4e6a2c','#2a5a6e','#9a8460','#b8a278','#6a4c34','#8a847c','#6a645a','#6a4a2c','#4a4430','#3e3a36','#b0a898','#c8c0b0','#8a847c','#6a5e54','#151010','#3a1408','#d8600e'];
/* only the country round you is painted, and again once you near its edge */
const MW=128,base=document.createElement('canvas');base.width=base.height=MW;
const bg=base.getContext('2d'),miniImg=bg.createImageData(MW,MW),rgb=h=>[1,3,5].map(k=>parseInt(h.slice(k,k+2),16)),MCR=MC.map(rgb),TREEC=rgb('#26381e'),OUTC=rgb('#2a5a6e');
let miniX=-1e9,miniY=-1e9;
function paintMini(){miniX=P.x-MW/2;miniY=P.y-MW/2;const d=miniImg.data;
  for(let j=0;j<MW;j++)for(let i=0;i<MW;i++){const x=miniX+i,y=miniY+j,o=inb(x,y)?obj[id(x,y)]:null,c=!inb(x,y)?OUTC:o&&(o.t==='tree'||o.t==='deadtree')?TREEC:MCR[tl(x,y)],k=(j*MW+i)*4;d[k]=c[0];d[k+1]=c[1];d[k+2]=c[2];d[k+3]=255}
  bg.putImageData(miniImg,0,0)}
/* what is marked, the one the lit path follows first: your own pin, then the contract, then the story */
const aims=()=>{if(cmdRef?.on||cruRef?.on||bstRef?.on||vigRef?.on||vaultRef?.on||galRef?.on||cvyRef?.on||fwRef?.on)return[];const l=[deedPin&&[deedPin.x,deedPin.y,'#8fd3ff',deedPin.label||'Your deed'],wardPin&&[wardPin.x,wardPin.y,'#ff9a5a',wardPin.label||'Your contract'],storyTgt&&[storyTgt[0],storyTgt[1],'#ffd24a','Your story']].filter(Boolean);return padRef?.turn(l)??l};
const NOPATH='hm_nopath',stillness=matchMedia('(prefers-reduced-motion: reduce)');
let pathOn=(()=>{try{return localStorage.getItem(NOPATH)!=='1'}catch(e){return true}})();
const sentries=makeSentries({THREE,world,figure,scene,ground:gh,equip:f=>equipFigure(f,['grey_spear'])});
/* The living world (living-ui.js). Guards within a few paces: captains, reeves, wardens and the border posts. */
let wardAlert=false,guardsAt=0,guardList=[];
function guardsNear(){const t=performance.now();if(t-guardsAt<800)return guardList;guardsAt=t;guardList=[];
  for(let y=P.y-4;y<=P.y+4;y++)for(let x=P.x-4;x<=P.x+4;x++){const o=x>=0&&y>=0&&x<W&&y<H&&obj[y*W+x];if(o&&o.t==='npc'&&(o.k==='captain'||o.k==='reeve'||o.k==='warden'))guardList.push({key:y*W+x,x,y})}
  for(const s of sentries.list())if(Math.max(Math.abs(s.x-P.x),Math.abs(s.y-P.y))<=4)guardList.push({key:'s'+s.x+','+s.y,x:s.x,y:s.y});
  return guardList}
function barkFacts(){const worn=S.eq8.filter(Boolean);return{renown:deedsUI.renown(),level:cmb(),cape:worn.some(k=>k.includes('chronicle')),god:worn.some(k=>/^(solari|umbral|tempest)_/.test(k)),voidalloy:worn.some(k=>k.startsWith('voidalloy')),alert:wardAlert,dark:S.danger&&!worn.some(k=>living.lights.has(k))}}
const guideLine=makeGuideLine(THREE,scene,{walk:(x,y)=>world.passable(x,y),height:(x,z)=>gh(Math.floor(x),Math.floor(z)),colour:lin(0xffc45a)});
/* the courtyard is walled: anything beyond it is reached by its gate */
function aimNow(){const t=aims()[0];return t&&inCourtyard(COURTYARD,P.x,P.y)&&!inCourtyard(COURTYARD,t[0],t[1])?COURTYARD.marks.gate:t}
function guide(now){const t=aimNow();
  guideLine.update([P.x,P.y],pathOn&&!$('intro').classList.contains('open')&&t?[t[0],t[1]]:null,now,stillness.matches)}
function drawMini(){needle.style.transform=`rotate(${yaw}rad)`;mg.clearRect(0,0,80,80);mg.save();mg.beginPath();mg.arc(40,40,40,0,7);mg.clip();mg.translate(40,40);mg.rotate(yaw);mg.scale(2,2);mg.translate(-P.x-.5,-P.y-.5);mg.imageSmoothingEnabled=false;
  if(streamer&&S.danger){mg.restore();mg.fillStyle='#14100e';mg.beginPath();mg.arc(40,40,40,0,7);mg.fill();mg.fillStyle='#c8b890';mg.font='700 9px Manrope,system-ui';mg.textAlign='center';mg.fillText('Map hidden',40,37);mg.fillText('(streaming)',40,49);return}
  if(Math.abs(P.x-miniX-MW/2)>32||Math.abs(P.y-miniY-MW/2)>32)paintMini();mg.drawImage(base,miniX,miniY);
  if(S.danger){const sites=pvpSites(world);mg.fillStyle='#7ee0c8';for(const s of sites.shrines)mg.fillRect(s.x-1,s.y-1,3,3);mg.strokeStyle='#ff9a2a';mg.lineWidth=.6;for(const s of sites.ruins)if(s.name===dwState?.hot){mg.beginPath();mg.arc(s.x+.5,s.y+.5,s.r,0,7);mg.stroke()}const v=dwState?.vein;if(v&&v[0]){mg.strokeStyle='#c07cff';mg.lineWidth=.8;mg.beginPath();mg.moveTo(v[0],v[1]-6);mg.lineTo(v[0]+6,v[1]);mg.lineTo(v[0],v[1]+6);mg.lineTo(v[0]-6,v[1]);mg.closePath();mg.stroke()}}
  if(P.y<WG.deepwildY+40){mg.strokeStyle='#c2452e';mg.lineWidth=.7;mg.beginPath();mg.moveTo(P.x-40,WG.deepwildY);mg.lineTo(P.x+40,WG.deepwildY);mg.stroke()}
  cru.mini(mg);vig.mini(mg);gal.mini(mg,P.x,P.y);cvyRef.mini(mg);forge.mini(mg);ctlRef.mini(mg);
  /* a dark-edged diamond: a red speck on grass or road is all but invisible to the colour-blind */mg.fillStyle='#ff6a5c';mg.strokeStyle='#140604';mg.lineWidth=.6;for(const m of mons)if(!m.dead&&m.ag){mg.beginPath();mg.moveTo(m.x+.5,m.y-.6);mg.lineTo(m.x+1.6,m.y+.5);mg.lineTo(m.x+.5,m.y+1.6);mg.lineTo(m.x-.6,m.y+.5);mg.closePath();mg.stroke();mg.fill()}mg.fillStyle='#ffd866';for(const n of npcList)mg.fillRect(n.i%W,(n.i/W)|0,1,1);if(storyTgt){mg.fillStyle='#ffb020';mg.beginPath();mg.arc(storyTgt[0]+.5,storyTgt[1]+.5,1.6,0,7);mg.fill()}for(const[at,colour]of[[deedPin,'#8fd3ff'],[wardPin,'#ff9a5a']])if(at){mg.fillStyle=colour;mg.beginPath();mg.arc(at.x+.5,at.y+.5,2,0,7);mg.fill()}mg.restore();
  /* what is off the little map gets a chevron on its rim, pointing the way */
  for(const[tx,ty,colour]of vault.on?[vault.aim()].filter(Boolean):cvyRef.on?[cvyRef.aim()]:cru.on?[cru.aim()]:forge.on?[forge.aim()]:aims()){const c=chevron(tx-P.x,ty-P.y,yaw,2,33);if(!c)continue;mg.save();mg.translate(40+c.x,40+c.y);mg.rotate(c.angle);mg.beginPath();mg.moveTo(6,0);mg.lineTo(-3,-6);mg.lineTo(-.5,0);mg.lineTo(-3,6);mg.closePath();mg.fillStyle=colour;mg.strokeStyle='#140a04';mg.lineWidth=1.5;mg.stroke();mg.fill();mg.restore()}
  mg.fillStyle='#fff';mg.beginPath();mg.arc(40,40,2.5,0,7);mg.fill()}

/* input: tap to act, drag to orbit, pinch or wheel to zoom */
const hint=$('hint');let hintT=0;
function setHint(t){hint.textContent=t;clearTimeout(hintT);hintT=setTimeout(()=>hint.textContent='',1800)}
function label(o){if(o.t==='vault')return vault.label(o);if(o.t==='cvy')return cvyRef.label(o);if(o.t==='cru')return cru.label(o);if(o.t==='vigil')return vig.label(o);if(o.t==='gal')return'Look at the gibbet';if(o.t==='bones')return"Sit at the dice table (Liar's Bones)";if(o.t==='fw')return forge.label(o);if(o.t==='sanct')return{breach:`Climb down the ${o.name} breach`,ascend:'Climb back up',ward:'Light the ward',door:'Pass the warded door',forge:'Forge a Relicblade'}[o.k]||'Examine';if(o.t==='hythe')return{out:'Take the boat to Palehythe',back:'Take the boat back',board:'Read the name board',hulk:'Examine the wreck',candle:'Examine the candle',vat:'Examine the vat',frame:'Examine the frame',desk:'Examine the desk',gable:'Examine the gable',rack:'Examine the rack',table:'Examine the work table',shell:'Examine the house'}[o.k];if(o.t==='sovereign')return{door:'Pass through the great door',lectern:'Read the lectern',pillar:'Examine the pillar',brazier:'Examine the brazier'}[o.k];if(o.t==='revel')return{chest:'Open the Revel Chest',lever:'The party lever',stage:'The bards\' stage',table:'A feast table',keg:'A keg of cider'}[o.k]||'Examine';if(o.t==='tree')return`Chop ${TREE_N[o.k]||o.k}`;if(o.t==='rock')return`Mine ${ROCK_N[o.k]||o.k}`;if(o.t==='spot')return`Fish ${SPOT_N[o.k]||o.k}`;if(o.t==='npc')return`Talk to ${npcName(o)}`;
  if(o.t==='shrine')return`Use ${o.k} shrine`;
  if(o.t==='herb')return`Pick ${NODES.get(o.k+'_herb')?.name.toLowerCase()||'herbs'}`;
  if(o.t==='works'){const u=unlockMap.get(o.k);return u?({station:'Use',bank:'Open',passage:'Go through',claim:'Take from'})[u.kind]+u.label.replace(/^The/,' the'):'Examine'}
  return({fire:'Cook on fire',range:'Cook on range',furnace:'Smelt at furnace',anvil:'Use anvil',loom:'Weave at loom',altar:'Use arcane altar',flax:'Pick flax',flaxx:'Picked flax',chest:'Open bank chest',hearth:'The village hearth',well:'A village well',fountain:'A city fountain',stall:'A market stall',bench:'A bench',crates:'Crates',barrels:'Barrels',signpost:'A signpost',pavilion:'The Exchange',brazier:'A brazier',board:'Exchange price board',lamp:'A lamppost',booth:'Broker booth',arch:'Exchange archway',archpost:'Exchange archway',stump:'Tree stump',rockx:'Empty rock',patch:'Farming patch',gate:'Go through the gate',elderspire:'Elderspire shrine',fence:'A rat pen',dummy:'A training dummy',logpile:'A log pile'})[o.t]||'Examine'}
const ray=new THREE.Raycaster(),NDC=new THREE.Vector2();
function doMon(m){const d=MD[m.k];setHint(`Attack ${d.n} (level ${d.lvl})`);if(!reaping()){const p=bfs(P.x,P.y,(a,b)=>cheb(a,b,m.x,m.y)<=1);if(p&&holdAtLine(p,()=>doMon(m)))return}if(NET.online&&m.srv){P.act=null;P.path=[];NET.attack(m.srv);marks.push({x:m.x,y:m.y,t:performance.now(),c:'#ff5c5c'});return}fight(m)}
/* the box round a creature, in its own frame, measured once for each shape it wears; people are all of a size */
const boxes=new WeakMap(),PERSON=new THREE.Box3(new THREE.Vector3(-.3,0,-.22),new THREE.Vector3(.3,1.75,.22));
function monBox(g){const worn=g.children[0]||g;let b=boxes.get(worn);if(b)return b;b=new THREE.Box3();g.updateWorldMatrix(true,true);const back=new THREE.Matrix4().copy(g.matrixWorld).invert(),m4=new THREE.Matrix4(),part=new THREE.Box3();
  g.traverseVisible(o=>{if(!o.isMesh||o.material.transparent||!o.geometry.attributes.position)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();b.union(part.copy(o.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(back,o.matrixWorld)))});
  if(b.isEmpty())b.copy(PERSON);else{/* a little in from the tips of horns and tail */const dx=(b.max.x-b.min.x)*.06,dz=(b.max.z-b.min.z)*.06;b.min.x+=dx;b.max.x-=dx;b.min.z+=dz;b.max.z-=dz}
  boxes.set(worn,b);return b}
/* where each figure has lately been drawn, for a press that lands just behind one on the move */
function leaveTrail(g,now){const t=g.userData.trail||(g.userData.trail=[]);t.push([now,g.position.x,g.position.y,g.position.z]);while(t.length>2&&now-t[1][0]>TRAIL_MS)t.shift()} /* never less than the frame before: on a slow phone that is what was on screen */
/* every creature and person on screen, as the outline a press is tried against; with `past`, also where they were */
function figuresOnScreen(past){const out=[],v=new THREE.Vector3(),now=performance.now();
  const add=(g,box,what)=>{const pts=[];g.updateWorldMatrix(true,false);for(let i=0;i<8;i++){v.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).applyMatrix4(g.matrixWorld);const p=proj(v.x,v.y,v.z);if(!p)return;pts.push(p)}
    box.getCenter(v).applyMatrix4(g.matrixWorld);const depth=v.distanceTo(camera.position),mid=proj(v.x,v.y,v.z);if(!mid)return;const f={...what,hull:outline(pts),mid,depth};
    if(!past){out.push(f);return}
    const h=(box.min.y+box.max.y)/2*g.scale.y,at=proj(g.position.x,g.position.y+h,g.position.z);if(!at)return;
    const trail=g.userData.trail||[];for(let k=0;k<trail.length;k++){const[t,x,y,z]=trail[k];if(now-t>TRAIL_MS&&k<trail.length-2)continue;const was=proj(x,y+h,z);if(was&&Math.hypot(was[0]-at[0],was[1]-at[1])>3)out.push({...f,shift:[was[0]-at[0],was[1]-at[1]]})}};
  for(const m of mons)if(!m.dead&&m.near!==false&&m.r.g.visible)add(m.r.g,monBox(m.r.g),{m});
  for(const r of remotes.values()){const rp=r.f.g.userData.rp;if(rp)add(r.f.g,PERSON,{rp})}
  return out}
/* whether something at a world point is in the hole cut round you (CUT's shader): drawn see-through, so a press goes through it too */
function seenThrough(point,leaves){const v=point.applyMatrix4(camera.matrixWorldInverse),c=CUT.uCutP.value,u=CUT.uCutUp.value,dz=-v.z,pz=-c.z;const high=v.clone().sub(c).dot(u);if(leaves&&dz<pz*.56&&high>.45)return true; /* leaves close to the eye go altogether */
  if(!(dz<pz-.55))return false;
  const s=pz/Math.max(dz,.1),qx=(v.x*s-c.x-u.x*.95)/1.45,qy=(v.y*s-c.y-u.y*.95)/1.8;return Math.hypot(qx,qy)<.85&&v.sub(c).dot(u)>CUT.uCutLo.value+.15}
/* what a near miss could have meant: things and doors round the tile hit */
function tapNear(lx,ly,at){const list=[],up=(x,z,hs)=>{const y=gh(x,z);return hs.map(h=>proj(x+.5,y+h,z+.5))};
  const[cx,cy]=at||[P.x,P.y],R_=5;
  for(let y=Math.max(0,cy-R_);y<=Math.min(H-1,cy+R_);y++)for(let x=Math.max(0,cx-R_);x<=Math.min(W-1,cx+R_);x++){
    const o=obj[id(x,y)],dr=doorAt.get(id(x,y));
    if(o&&AIM[o.t]&&!unseen(o))list.push({o,tx:x,ty:y,points:up(x,y,AIM[o.t])});else if(dr)list.push({door:dr,tx:x,ty:y,points:up(x,y,DOOR_AIM)})}
  return nearestOnScreen(lx,ly,list,reachAt(finger,dist))}
/* how far a tap is from the nearest person standing near by, if it is on them at all */
function personAt(lx,ly){let best=1e9;for(let y=P.y-8;y<=P.y+8;y++)for(let x=P.x-8;x<=P.x+8;x++){if(!inb(x,y)||obj[id(x,y)]?.t!=='npc')continue;const g=gh(x,y);for(const h of[.5,1,1.5]){const p=proj(x+.5,g+h,y+.5);if(p)best=Math.min(best,Math.hypot(p[0]-lx,p[1]-ly))}}return best<30?best:1e9}
let finger=false; /* whether the last press on the world was a finger rather than a mouse */
function tap(cx,cy,menu,dry){if(!dry){if(sheet.classList.contains('open'))sheet.classList.remove('open');closeCtx()}
  { // ground items are small: forgive aim — a tap near one on screen counts as a tap on it
    const rr=cv.getBoundingClientRect(),lx=cx-rr.left,ly=cy-rr.top;
    if(!dry&&!menu&&NET.online&&revel.tap(lx,ly))return;
    if(!dry&&!menu&&NET.online&&fair.tap(lx,ly,personAt(lx,ly)))return;
    let bestG=null,bd=figureAt(lx,ly,figuresOnScreen())?16:54;for(const[gid,g]of grounds){if(g.hidden||Math.abs(g.x-P.x)+Math.abs(g.y-P.y)>12)continue;const p=proj(g.x+.5,(g.y0??0)+.25,g.y+.5);if(!p)continue;const d=Math.hypot(p[0]-lx,p[1]-ly);if(d<bd){bd=d;bestG=gid}}
    if(bestG!==null&&dry)return{item:bestG};
    if(bestG!==null){const g=grounds.get(bestG);if(menu)return openCtx({tx:g.x,ty:g.y},cx,cy);setHint('Take '+I[g.k].n.toLowerCase());if(cheb(P.x,P.y,g.x,g.y)<=1)takeGround(bestG);else{walkTo(g.x,g.y);pendingPick={x:g.x,y:g.y}}return}
  }
  const go=t=>!menu&&!dry&&cmdRef?.wallAt(t.tx,t.ty)?t:(t.o&&unseen(t.o)&&(t={...t,o:null}),dry)?t:t.rp&&!menu?(attackable(t.rp)?duel(t.rp):inspect(t.rp)):!menu&&!t.m&&groundAt(t.tx,t.ty)!==null?(setHint('Take '+I[grounds.get(groundAt(t.tx,t.ty)).k].n.toLowerCase()),cheb(P.x,P.y,t.tx,t.ty)<=1?takeGround(groundAt(t.tx,t.ty)):(walkTo(t.tx,t.ty),pendingPick={x:t.tx,y:t.ty})):menu?openCtx(t,cx,cy):t.m?doMon(t.m):t.o?(setHint(label(t.o)),interact(t.tx,t.ty,t.o)):vault.on&&vault.tap(id(t.tx,t.ty))?setHint('Search'):cru.on&&cru.pileAt(id(t.tx,t.ty))?setHint('Search the fallen pack'):forge.on&&forge.pileAt(id(t.tx,t.ty))?setHint('Take the fallen load'):(setHint('Go here'),walkTo(t.tx,t.ty));const r=cv.getBoundingClientRect();NDC.set((cx-r.left)/r.width*2-1,-((cy-r.top)/r.height)*2+1);ray.setFromCamera(NDC,camera);
  const near=(o,r=40)=>Math.abs(o.position.x-P.x)+Math.abs(o.position.z-P.y)<r*2;
  const close=[...stream.live.values()].filter(c=>c.g.visible&&Math.hypot(c.sph.center.x-camT.x,c.sph.center.z-camT.z)<60);
  const hits=ray.intersectObjects([...close.map(c=>c.terrain),...[...objMesh.values()].filter(o=>o.visible&&o.parent&&o.parent.visible&&near(o)),...mons.filter(m=>!m.dead&&m.near!==false).map(m=>m.r.g),...[...remotes.values()].map(r=>r.f.g)],true);
  const o3=ray.ray.origin,d3=ray.ray.direction;let pk=null,pd=hits.length?hits[0].distance:1e9;
  const boxAt=new THREE.Vector3();for(const c of close)for(const p of c.picks){if(ray.ray.intersectBox(p.box,boxAt)){const d=boxAt.distanceTo(o3);if(d<pd){pd=d;pk=p.i}}}
  for(let y=Math.max(0,P.y-30);y<Math.min(H,P.y+30);y++)for(let x=Math.max(0,P.x-30);x<Math.min(W,P.x+30);x++){const k=instKey(obj[id(x,y)],id(x,y));if(!k)continue;const tall=isTreeK(k)&&k!=='stump',rad=tall?.55:.5,ht=tall?3.6:.8,cx=x+.5,cz=y+.5;
    const dd=d3.x*d3.x+d3.z*d3.z,t=((cx-o3.x)*d3.x+(cz-o3.z)*d3.z)/dd;if(t<=0||t>=pd)continue;const qx=o3.x+d3.x*t-cx,qz=o3.z+d3.z*t-cz,qy=o3.y+d3.y*t-gh(x,y);if(qx*qx+qz*qz<rad*rad&&qy>-.2&&qy<ht){pd=t;pk=id(x,y)}}
  const rpOf=o=>{while(o){if(o.userData.rp)return o.userData.rp;o=o.parent}return null};
  let got;const assist=(at)=>{const t=tapNear(cx-r.left,cy-r.top,at);if(!t)return false;if(dry)got=t;else if(t.door&&!menu)doorWalk(t.door);else go(t);return true};
  if(!hits.length&&pk==null){const lx=cx-r.left,ly=cy-r.top,grace=GRACE[finger?'touch':'mouse'],f=figureAt(lx,ly,figuresOnScreen().filter(f=>menu||!f.rp||!attackable(f.rp)),grace);if(f)return go(f.m?{m:f.m,tx:f.m.x,ty:f.m.y}:{rp:f.rp,tx:f.rp.x,ty:f.rp.y});assist(null);return got}
  /* a tree seen through does not stand in front of anyone */
  const front=(hits.length||pk!=null)&&seenThrough(ray.ray.at(pd,new THREE.Vector3()),pk!=null&&/tree/.test(obj[pk]?.t))?1e9:pd;
  const mh=hits.find(h=>h.object.userData.m&&h.distance<=front+2),rh=hits.find(h=>rpOf(h.object)&&h.distance<=front+2);
  /* whichever of a creature and a person is in front */
  if(rh&&!(mh&&mh.distance<rh.distance)){const rp=rpOf(rh.object);return go({rp,tx:rp.x,ty:rp.y})}
  if(mh)return go({m:mh.object.userData.m,tx:mh.object.userData.m.x,ty:mh.object.userData.m.y});
  /* a quest boss is tall and full of gaps: a finger anywhere down its middle is on it */
  const bm=mons.find(m=>{if(m.dead||!BOSS_LOOK[m.k]||m.near===false||!m.r||!m.r.g.visible)return false;const w=m.walker||m,y=gh(w.x,w.y),a=proj(w.x+.5,y+.3,w.y+.5),b=proj(w.x+.5,y+BOSS_LOOK[m.k].high*.8,w.y+.5);if(!a||!b)return false;const ux=b[0]-a[0],uy=b[1]-a[1],t=Math.max(0,Math.min(1,((cx-r.left-a[0])*ux+(cy-r.top-a[1])*uy)/(ux*ux+uy*uy||1)));return Math.hypot(cx-r.left-a[0]-ux*t,cy-r.top-a[1]-uy*t)<30});
  if(bm)return go({m:bm,tx:bm.x,ty:bm.y});
  const lx=cx-r.left,ly=cy-r.top,grace=GRACE[finger?'touch':'mouse'];
  /* on a figure's outline, gaps and all: it is theirs, unless something of use stands in front */
  const onFig=(list,o)=>{const f=figureAt(lx,ly,list.filter(f=>f.depth<=front+1.5),o);if(!f)return false;const t=f.m?{m:f.m,tx:f.m.x,ty:f.m.y}:{rp:f.rp,tx:f.rp.x,ty:f.rp.y};got=go(t);return true};
  /* a person who was there a moment ago is weighed alongside whatever stands there now, nearest middle winning */
  /* but a townsperson or a thing of use whose own shape is under the press is not lost to the empty room round a
     creature standing nearer: its body would have been hit above */
  const under=front===pd&&pk==null?obj[hits[0]?.object.userData.i]:null;
  const now_=figuresOnScreen();if(!(under&&AIM[under.t])&&onFig([...now_,...figuresOnScreen(true).filter(f=>f.rp&&(menu||!attackable(f.rp)))]))return got;
  const h=pk!=null?null:hits[0];let i=pk!=null?pk:h?.object.userData.i;
  let tx,ty;if(i!=null){tx=i%W;ty=(i/W)|0}else{tx=Math.floor(h.point.x);ty=Math.floor(h.point.z)}if(!inb(tx,ty))return;
  const m=mons.find(m=>!m.dead&&m.x===tx&&m.y===ty);if(m)return go({m,tx,ty});
  const dr=doorAt.get(id(tx,ty)),o=obj[id(tx,ty)];
  /* just beside one, or where it was a moment ago. Never for someone who could be fought: nobody starts a duel by missing */
  if(!(dr||o&&AIM[o.t])){const safe=f=>menu||!f.rp||!attackable(f.rp);
    if(onFig(now_.filter(safe),grace))return got;if(onFig(figuresOnScreen(true).filter(safe),grace))return got}
  if(dr&&!menu){if(dry)return{};doorWalk(dr);return}
  /* nothing of use under the finger: take the nearest thing beside it */
  if(!(o&&AIM[o.t])&&groundAt(tx,ty)===null&&assist([tx,ty]))return got;
  return go(o?{o,tx,ty}:{tx,ty})}
const ctxEl=$('ctx');function closeCtx(){ctxEl.classList.remove('open')}
const SANCTX={breach:'A rent in the ground with a stair cut into it. Warm air rises from below.',ascend:'The stair back to the surface.',ward:'A cold ward stone. Light all three in a hall to open its great door.',door:'Iron and old stone, sealed by three wards.',forge:'A god\'s own forge. Bring a hilt, a relic core, a void shard and the fee.',obelisk:'A cracked obelisk, carved by all three faiths and defaced by each.',torch:'A torch that has not gone out in an age.',brazier:'A bowl of fire in its god\'s colour.',anvil:'A great anvil, still warm.',tomb:'A stone coffin. The lid has moved.',tower:'A round tower over a long drop.',rod:'A rod of iron that drinks the lightning.'};
const MEX={tallow_drowned:'Drowned, then dipped. The wax has not let the water out.',wick_crawler:'It carries its own light, and goes looking for more.',blank_townsman:'Someone from Blank Town. There is no asking who.',ledger_hound:'It still has a warrant in its teeth.',pumice_scribe:'Scraping at a page that is already bare.',erased_shade:'What is left when the name has gone.',sporeling:'A walking toadstool that sheds bad dreams.',bog_leech:'Longer than your arm and hungrier than it looks.',bog_horror:'The bog stood up and took offence.',bog_wyrm:'Old, patient and coiled where the path narrows.',gloomdrake_hatchling:'Young, which is not the same as harmless.',pebblecross_wraith:'It sings the burial service backwards, and the village bars its shutters.',deepwild_gloomdrake:'The matriarch\'s eldest daughter. She has not slept in a long while.',void_ravager:'It came through something that should have stayed shut.',field_rat:'A grain-fat rat with a bald tail and no fear of boots.',moss_sprite:'A knot of moss and root that walks when it thinks no one watches.',crypt_shambler:'Whoever this was, they were not buried deep enough.',quarry_golem:'Quarried stone that got up and kept walking. Something glows in its seams.',crag_falcon:'A falcon big enough to carry off a lamb, and bold enough to try a traveller.',deepwild_poacher:'A hunter who stopped caring what, or who, they hunt.',aurelia:'Aurelia, Dawn-Warden. Her shield carries a sun that hurts to look at. Water troubles her.',vaelen:'Vaelen, Eclipse-Keeper. The light bends towards him and does not come back. Fire troubles him.',caelor:'Caelor, Storm-Caller. Wings, talons and a trident full of thunder. Earth troubles him.',solari_zealot:'A keeper of the Solari flame.',umbral_zealot:'A hooded servant of the eclipse.',tempest_zealot:'A spire guard, sworn to the storm.',mudling:'A wobbling heap of living swamp mud.',thornwolf:'A lean wolf with thorny growths along its spine.',duskbear:'A huge bear, black as a coal seam.',grub:'A pale, slimy grub the size of a dog.',warden:'An ancient stone guardian with a burning core.',
cellar_rat:'A cellar rat the size of a small dog, greased black from the casks.',courtyard_rat:'A lean, red-eyed rat that has grown fat on the courtyard stores.',sheep:'A placid sheep with a thick woolly coat.',boar:'A sturdy woodland boar with sharp tusks.',weavespider:'A great spider that spins arcane silk.',basilisk:'A scaled basilisk. Its hide makes fine ranged armour.',rune_moth:'A huge moth with runes glowing on its wings.',wyvern:'A winged wyvern that spits from afar.',aether_wisp:'A drifting knot of aether and light.',shadow_stalker:'A lean predator that seems made of shadow.',wraith:'A cold, drifting wraith trailing pale silk.',gloomdrake:'A heavy drake with gloom-dark scales.',void_beast:'Something from the void, wearing a beast like a coat.'};
const REVEX={chest:'A great brass-bound chest. What goes in is given away.',lever:'A lever, a winch and a board. Pulling it brings the balloons down.',stage:'A low stage for three bards.',table:'A long table laid for a feast.',keg:'A keg of last autumn\'s cider.'};
const OEX={bst:'Rough stone, hurriedly laid. It has to hold.',vigil:'Old stone and older graves. The Sexton tends them.',vault:'Black, wet stone. The sea wants it back.',gal:"The Steward's gibbet. A lamp burns where a rope once hung.",cvy:'Black oak and iron, for the night road.',bones:'A scarred round table, three cups and a fist of bone dice.',fw:'Iron, oak and soot. It belongs to the Forge War.',cru:'Ash-grey wood and cold iron. It belongs to the Crucible.',gate:'Oak and iron. Beyond it, the road to Hollowmere.',elderspire:'A black spire of old stone, with a single iron lamp.',fence:'Split timber, gnawed low down.',dummy:'Straw and sacking, much repaired.',logpile:'Seasoning for the winter.',hearth:'The great hearth of Hollowmere.',tree:'A sturdy tree. Good for logs.',rock:'A rock with ore veins running through it.',spot:'Fish are moving under the surface.',stump:'A tree stump. It will grow back.',rockx:'This rock has been mined out for now.',furnace:'A hot furnace for smelting ore.',anvil:'Used to forge metal bars into gear.',range:'A cooking range. Burns less food than a fire.',chest:'A bank chest.',fire:'A crackling fire.',well:'A stone well.',fountain:'A grand city fountain.',
flax:'Tall flax stems, ready to pick for linen thread.',flaxx:'The flax here has been picked clean for now.',herb:'A wild herb, worth picking if you know your Draughtcraft.',loom:'A loom for weaving thread into cloth.',altar:'An arcane altar. Socket an elemental orb into a basic staff here.',shrine:'An elemental shrine. Charge a blank orb here.',patch:'A tilled farming patch. Plant seeds here and harvest the crop when it is ready. Your patches grow only for you.',stall:'A market stall, its awning striped in the settlement colours.',bench:'A bench facing the square.',crates:'Crates of goods waiting for a cart.',barrels:'Barrels of ale, salt fish and pickles.',signpost:'A signpost pointing along the roads.',pavilion:'The Exchange — the trading heart of the capital.',brazier:'A stone brazier, burning day and night.',board:'Pinned prices and notices from traders across the realm.',lamp:'An iron lamppost with a hanging lantern.',booth:'A broker booth of the Exchange, with a brass grille.',arch:'A stone archway into the Exchange court, hung with the capital\u2019s banner.',archpost:'A stone archway into the Exchange court.'};
function openCtx(t,cx,cy){const r=$('view').getBoundingClientRect(),o=[];
  const lying=[...grounds].filter(([,g])=>g.x===t.tx&&g.y===t.ty).sort((a,b)=>a[1].hidden-b[1].hidden).slice(0,6);
  for(const[gid,g]of lying)o.push([`Take <span class="ob">${esc(I[g.k].n)}</span>${g.q>1?' ×'+g.q:''}${g.hidden?' <small>(filtered)</small>':''}`,()=>{if(cheb(P.x,P.y,t.tx,t.ty)<=1)takeGround(gid);else{walkTo(t.tx,t.ty);pendingPick={x:t.tx,y:t.ty,gid}}}]);
  for(const[,g]of lying.slice(0,1))o.push([`Examine <span class="ob">${esc(I[g.k].n)}</span>`,()=>msg(examine({id:g.k,n:g.q}))]);
  if(t.rp?.wanderer){const nm=`<span class="np" style="color:#a3b878">${esc(t.rp.name)}</span>`;o.push([`Talk to ${nm}`,()=>NET.wanderer(t.rp.id)],[`Inspect ${nm}`,()=>inspect(t.rp)],[`Trade with ${nm}`,()=>NET.trade('request',{target:t.rp.id})])}
  else if(t.rp){const at=[`Attack <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>duel(t.rp)],look=[`Inspect <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>inspect(t.rp)];o.push(...(attackable(t.rp)?[at,look]:[look,at]),...magicUI.menu(t.rp));if(NET.online&&!cru.on&&!forge.on)o.push([`Trade with <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>{NET.trade('request',{target:t.rp.id})}],[`Report <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>reportPlayer(t.rp.name,t.rp.id)],[`Add friend <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>socialUI.add({id:t.rp.id})],[`Missive <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>socialUI.compose(t.rp.id,t.rp.name)],[`${socialUI.warded(t.rp.id)?'Unward':'Ward'} <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>socialUI.ward({id:t.rp.id})]);if(NET.online&&count('revel_cracker'))o.splice(o.length-1,0,[`Pull a cracker with <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>revel.offer(t.rp.id,'revel_cracker')]);if(NET.online&&count('yule_cracker'))o.splice(o.length-1,0,[`Pull a Yuletide Cracker with <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span>`,()=>revel.offer(t.rp.id,'yule_cracker')]);if(fair.open&&count('snowball_sack'))o.splice(o.length-1,0,[`Pelt <span class="np">${badgeHTML(t.rp.staff)}${esc(t.rp.name)}</span> with a snowball`,()=>NET.fair('throw',{target:t.rp.id})])}
  else if(t.m){const d=MD[t.m.k];o.push(...beasts.monsterMenu(t.m.srv,t.m.k),[`Attack <span class="mo">${esc(d.n)}</span> (level ${d.lvl})`,()=>doMon(t.m)],[`Examine <span class="mo">${esc(d.n)}</span>`,()=>msg(beasts.examine(t.m.k)||MEX[t.m.k]||BOSS_LOOK[t.m.k]?.text)])}
  else if(t.o){const nm=t.o.t==='npc'?`<span class="np">${esc(npcName(t.o))}</span>`:`<span class="ob">${esc(label(t.o))}</span>`;o.push([t.o.t==='npc'?`Talk to ${nm}`:nm,()=>{setHint(label(t.o));interact(t.tx,t.ty,t.o)}],...(NET.online&&t.o.t==='fire'?[[`Add a log to <span class="ob">the fire</span>`,()=>tendFire(t.tx,t.ty)]]:[]),[`Examine`,()=>msg(t.o.t==='sanct'?SANCTX[t.o.k]||'Old stone.':t.o.t==='npc'?`${npcName(t.o)}, a resident of ${t.o.home||'Hollowmere'}.`:(t.o.t==='revel'?REVEX[t.o.k]:t.o.t==='works'?unlockMap.get(t.o.k)?.examine:OEX[t.o.t])||'Nothing comes of it.')])}
  if(doorAt.has(id(t.tx,t.ty)))o.push([`Open the ${doorAt.get(id(t.tx,t.ty)).gate?'gate':'door'}`,()=>doorWalk(doorAt.get(id(t.tx,t.ty)))]);
  o.push(['Go here',()=>walkTo(t.tx,t.ty)],['Cancel',()=>{}]);
  ctxEl.innerHTML='<div class="h">Choose option</div>'+o.map((x,i)=>`<button data-c="${i}">${x[0]}</button>`).join('');ctxEl.classList.add('open');
  const w=ctxEl.offsetWidth,h=ctxEl.offsetHeight;ctxEl.style.left=clamp(cx-r.left-w/2,4,r.width-w-4)+'px';ctxEl.style.top=clamp(cy-r.top-12,4,r.height-h-4)+'px';
  ctxEl.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{closeCtx();o[+b.dataset.c][1]()})}
const ptrs=new Map();let drag=false,pressed=null,pinch0=0,dist0=0,downX=0,downY=0;
let lpT=0,lpFired=false;cv.addEventListener('contextmenu',e=>{e.preventDefault();tap(e.clientX,e.clientY,true)});
cv.addEventListener('pointerdown',e=>{forge.look();finger=e.pointerType!=='mouse';if(e.button===2)return;try{cv.setPointerCapture(e.pointerId)}catch(_){}ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});clearTimeout(lpT);lpFired=false;if(ptrs.size===1){drag=false;downX=e.clientX;downY=e.clientY;{const t=tap(downX,downY,false,true);pressed=t&&(t.m||t.rp)?t:null}if(e.pointerType==='touch')lpT=setTimeout(()=>{if(!drag&&ptrs.size===1){lpFired=true;tap(downX,downY,true)}},480)}else if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch0=Math.hypot(a.x-b.x,a.y-b.y)||1;dist0=dist;drag=true}});
cv.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(ptrs.size===2){const[a,b]=[...ptrs.values()];dist=clamp(dist0*pinch0/(Math.hypot(a.x-b.x,a.y-b.y)||1),5,22)}else{/* a mouse slides a few pixels while chasing something that moves: that is still a click */if(Math.hypot(e.clientX-downX,e.clientY-downY)>(pressed?20:9)){drag=true;clearTimeout(lpT)}if(drag){yaw-=dx*.009;pitch=clamp(pitch+dy*.006,.22,1.35)}}});
const upH=e=>{clearTimeout(lpT);const had=ptrs.delete(e.pointerId);if(had&&e.type==='pointerup'&&!drag&&!lpFired&&ptrs.size===0)release(e.clientX,e.clientY)};
/* what was under the pointer when it went down is what was meant, even if it has stepped away by the time it lifts */
function release(x,y){const was=pressed;pressed=null;if(was&&!(was.m&&was.m.dead)){const t=tap(x,y,false,true);if(!t||!(t.m||t.rp)){closeCtx();sheet.classList.remove('open');
  if(was.m)doMon(was.m);else if(remotes.get(was.rp.id)===was.rp)attackable(was.rp)?duel(was.rp):inspect(was.rp);return}}tap(x,y)}
cv.addEventListener('pointerup',upH);cv.addEventListener('pointercancel',upH);
// The game acts on pointerup, so the click a phone makes afterwards must not exist: it would land on
// whatever the tap just opened and shut it again (or press a button in it).
cv.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
cv.addEventListener('wheel',e=>{e.preventDefault();dist=clamp(dist*(1+e.deltaY*.001),5,22)},{passive:false});
addEventListener('keydown',e=>{if(e.key==='Escape'){if(dlg.classList.contains('open'))closeDlg();sheet.classList.remove('open')}if(dlg.classList.contains('open'))return;
  if(e.key==='ArrowLeft')yaw+=.12;if(e.key==='ArrowRight')yaw-=.12;if(e.key==='ArrowUp')pitch=clamp(pitch+.06,.22,1.35);if(e.key==='ArrowDown')pitch=clamp(pitch-.06,.22,1.35)});
syncObjs();
$('mini').onclick=e=>{const r=mini.getBoundingClientRect(),mx=(e.clientX-r.left)*80/r.width-40,my=(e.clientY-r.top)*80/r.height-40;
  const c=Math.cos(yaw),s=Math.sin(yaw),vx=(mx*c+my*s)/2,vy=(-mx*s+my*c)/2;
  const tx=Math.floor(P.x+.5+vx),ty=Math.floor(P.y+.5+vy);
  if(!inb(tx,ty)||(tx===P.x&&ty===P.y))return;
  setHint('Go here');walkTo(tx,ty);marks.push({x:tx,y:ty,t:performance.now(),c:'#ffd84a'})};

/* the compass turns with the little map; pressing it swings the camera round to face north */
$('compass').onclick=()=>{yaw=0;setHint('Facing north')};

/* ---------- boot ---------- */
/* build the shaders of what comes later while the loading screen is still up (warm.js) */
async function warmUp(){
  loadSay('Lighting the lamps…',1);
  const rat=await riggedSample('field_rat');
  const flat=(o={})=>new THREE.MeshStandardMaterial(Object.assign({map:woodTex},o));
  const solid=[natMat,woodMat,stoneMat,roofMat,thatchMat,terrainMat,leafMat,vegMat,rockMat,winMat,emberMat,modelMat(),figureMat(),ghostMat(),VC(),VC({normalMap:waterN}),flat({transparent:true,side:THREE.DoubleSide}),flat({side:THREE.DoubleSide})];
  const clear=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  const flame=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false}));
  const yard=[...bstRef.samples(),...warbandRef.samples()];
  resize();camera.updateMatrixWorld();
  warmShaders({THREE,renderer,scene,camera,at:camT,draw:()=>useComposer()?composer.render():renderer.render(scene,camera),
    materials:solid,instanced:[rockMat,vegMat,leafMat,stdVC,clear],tinted:[grassMat],extras:[flame,...yard,...(rat?.objects??[])]});
  for(const o of yard)o.geometry.dispose();
  rat?.done();
}
/* a character nobody has played: what "offline" means on a device with no save of its own */
let blank='null';
async function start(d){blank=JSON.stringify(snap());let s=d&&d.sk?d:null;if(!s){try{s=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}}load(s);
  window.claude?.hot?.snapshot?.(snap);
  camT.set(P.x+.5,gh(P.x,P.y),P.y+.5);moveWater(P.x,P.y);
  await buildAround(NEARR,f=>loadSay(`Raising ${SETT.find(s=>Math.hypot(s.x-P.x,s.y-P.y)<s.r+12)?.name||'the land'}…`,f));
  monWake(true);
  await warmUp();
  $('load')?.remove();
  resize();render();beltUI.refresh();msg(s?'Welcome back to Wyrdmere.':'Welcome to Wyrdmere! Drag to turn the camera, pinch to zoom. Tap Wren, the hooded guide, for tips, and open the Map tab to see the world.','lv');
  setInterval(save,15000);requestAnimationFrame(frame);track()}
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data??{});

/* ---------- online play ---------- */
/* for the end-to-end tests, read only: how a figure (yours, or another player's by name) holds its weapon */
function debugFigure(name){const r=name?[...remotes.values()].find(r=>r.name===name):null,f=name?r?.f:pl;if(!f)return null;
  const w=f.weapon,at=v=>v.toArray().map(n=>+n.toFixed(3)),o={held:f.weaponKey||null,weapon:!!w&&!!w.parent&&w.visible,two:f.two||null,bow:f.bow?.piece||null,whip:f.whip?.kind||null,gripped:!!f.gripped,worn:f.worn||[],feet:at(f.g.position)};
  if(w){f.g.updateMatrixWorld(true);o.hand=f.arms.findIndex(a=>a.el===w.parent);o.grip=at(w.getWorldPosition(new THREE.Vector3()));
    o.hands=f.arms.map(a=>at(a.el.localToWorld(new THREE.Vector3(0,-.3,.01))));if(w.userData.staff)o.head=at(w.localToWorld(new THREE.Vector3(0,w.geometry.userData.head,0)))}
  return o}
/* every shot and spell now in the air or bursting */
const debugFlights=()=>[...projectiles.map(p=>({look:p.look,spell:false,t0:p.t0,dur:p.dur,from:p.from.toArray(),to:p.to.toArray(),pos:p.g.position.toArray(),who:p.who})),
  ...spells.slots.filter(s=>s.live).map(s=>({look:s.el,spell:true,t0:s.t0,dur:s.dur,from:s.from.toArray(),to:s.to.toArray(),pos:s.g.position.toArray(),bursting:s.burst.visible,who:s.who}))];
globalThis.HOLLOWMERE_DEBUG={
  pad:()=>({...padRef.debug(),yaw,pitch,dist,at:[P.x,P.y],streamer}),
  snares:()=>[...snares].map(([id,s])=>({id,kind:s.kind})),
  /* what a press at a point on the page would act on, without acting; and points on the surface of every figure drawn, for measuring missed clicks */
  pickAt:(x,y)=>{const t=tap(x,y,false,true);return t?t.m?'m'+t.m.srv:t.rp?'p'+t.rp.id:t.o?'o:'+t.o.t:t.item?'item':'walk':'none'},
  aim(n=12,all){const out=[],r=cv.getBoundingClientRect(),v=new THREE.Vector3();
    const sample=(id,g,moving)=>{const pts=[];g.updateWorldMatrix(true,true);g.traverseVisible(o=>{if(!o.isMesh||!o.geometry.attributes.position||o.material.transparent||o.layers.mask!==1)return;const a=o.geometry.attributes.position,ix=o.geometry.index,d=o.geometry.drawRange,c=Math.min(ix?ix.count:a.count,d.start+d.count);for(let k=d.start;k+2<c;k+=3){const P3=[0,0,0].map((_,j)=>{const i=ix?ix.getX(k+j):k+j;v.fromBufferAttribute(a,i);if(o.isSkinnedMesh)o.boneTransform(i,v);return v.clone().applyMatrix4(o.matrixWorld)});const a2=P3.map(q=>{q.project(camera);return[(q.x+1)/2*r.width,(1-q.y)/2*r.height]});const area=Math.abs((a2[1][0]-a2[0][0])*(a2[2][1]-a2[0][1])-(a2[2][0]-a2[0][0])*(a2[1][1]-a2[0][1]))/2;pts.push([(a2[0][0]+a2[1][0]+a2[2][0])/3,(a2[0][1]+a2[1][1]+a2[2][1])/3,area])}});
      const tot=pts.reduce((s,p)=>s+p[2],0);if(!tot)return;const pick=[];let acc=0,k=0;for(let i=0;i<n;i++){const want=(i+.5)/n*tot;while(acc+pts[k][2]<want&&k<pts.length-1)acc+=pts[k++][2];pick.push([pts[k][0]+r.left,pts[k][1]+r.top])}
      if(all||pick.every(([x,y])=>x>r.left+20&&x<r.right-20&&y>r.top+20&&y<r.bottom-20))out.push({id,pts:all?pick:pick.filter(([x,y])=>document.elementFromPoint(x,y)===cv),moving})};
    for(const m of mons)if(!m.dead&&m.near!==false&&m.r.g.visible)sample('m'+m.srv,m.r.g,!!m.walker?.moving);
    for(const q of remotes.values())sample('p'+q.id,q.f.g,!!q.walker?.moving);return out},
  view(d,y){dist=d;if(y!==undefined)yaw=y},
  bastion:()=>bst.state,warband:()=>warband.state,warbandSeen:()=>warband.seen,ringed:()=>warband.ringed,
  gallows:()=>gal.state,crucible:()=>cru.state,commander:()=>cmdRef.state,commanderGear:()=>cmdRef.gear,commanderAsk:a=>NET.commander(a),longNight:()=>vig.state,longNightAct:(a,o)=>NET.longNight(a,o),vaultTap:t=>vault.tap(t),vaultPicture:l=>vault.picture(l),vault:()=>vault.state&&{...vault.state,map:vault.map},bones:()=>bones.state,  convoy:()=>cvyRef.state,control:()=>ctlRef.state,foes:()=>[...srvMons.values()].filter(m=>m.k.startsWith('convoy_')&&!m.dead).map(m=>cheb(P.x,P.y,m.x,m.y)),convoyNet:(a,x)=>NET.convoy(a,x),  forge:()=>forge.state,forgeUse:t=>NET.forge('use',{n:t}),forgeTalk:()=>forge.talk(),attackPlayer:name=>{const r=[...remotes.values()].find(r=>r.name===name);if(r)duel(r)},
  emotes:()=>emotes.state(),holdEmote:t=>emotes.hold(t),beast:()=>beasts.state(),beastSend:(a,o)=>NET.beast(a,o),
  wild:k=>[...srvMons].filter(([,m])=>m.k===k&&!m.dead).map(([sid,m])=>({sid,x:m.x,y:m.y,d:cheb(P.x,P.y,m.x,m.y)})).sort((a,b)=>a.d-b.d)[0]??null,attackWild:sid=>{const m=srvMons.get(sid);if(m)doMon(m)},marks:()=>markers?.marked(),drawn:()=>[walker.x,walker.y],screen:(x,y,h)=>proj(x+.5,gh(x,y)+h,y+.5),look:(y,p,d)=>{yaw=y;pitch=p;dist=d},bursts:()=>spells.hits.filter(h=>h.live).map(h=>({kind:h.kind,t0:h.t0,at:h.mesh.position.toArray()})),splats:()=>splats.map(s=>({t:s.t,d:s.d,me:!!s.me})),figure:debugFigure,
  /* what someone is seen to be working at: the server's word, and whether their figure is posed to it */
  work:name=>{const id=name?[...remotes.values()].find(r=>r.name===name)?.id:'me',i=works.info(id);return{skill:i?.skill??null,tool:i?.tool??null,posed:works.working(id)}},slot:k=>S.inv.findIndex(x=>x&&x.id===k),flights:debugFlights,swung:name=>(name?[...remotes.values()].find(r=>r.name===name)?.swingT:P.netSwing)||0,
  swingLength:name=>(name?[...remotes.values()].find(r=>r.name===name)?.swingDur:P.swDur)||0,remotes:()=>[...remotes.values()].map(r=>({name:r.name,x:r.x,y:r.y,id:r.id,level:r.clvl,eq:r.eq,holding:!!r.f.weapon&&r.f.weapon.visible,struck:!!r.swingT,foe:attackable(r)})),zone:()=>({danger:!!S.danger,level:S.deepLevel||0}),
  /* what a zone packet does, so tests need not walk to the far north */
  setZone:level=>setZone(level>0,level),
  /* what tapping a person does, wherever they are on the map */
  speak:(k,home)=>{const m=npcPos(k,home);if(m)interact(m[0],m[1],m[2])},npcAt:(k,home)=>npcPos(k,home)?.slice(0,2),pin:()=>deedPin??wardPin,pins:()=>[deedPin,wardPin],path:()=>guideLine.length(),sentries:()=>sentries.list().map(s=>[s.x,s.y]),inspect:name=>{const r=[...remotes.values()].find(r=>r.name===name);if(r)inspect(r)},walkTo:(x,y)=>walkTo(x,y),deepwildY:()=>WG.deepwildY,pos:()=>[P.x,P.y],online:()=>NET.online,hp:()=>S.hp,mons:()=>mons.map(m=>({k:m.k,x:m.x,y:m.y,hp:m.hp,srv:m.srv||0,dead:m.dead})),attackNearest:k=>{let b=null,bd=1e9;for(const m of mons)if(m.k===k&&m.srv&&!m.dead){const d=Math.max(Math.abs(m.x-P.x),Math.abs(m.y-P.y));if(d<bd){bd=d;b=m}}if(b)doMon(b);return b?b.srv:0},inv:()=>S.inv.filter(Boolean).map(x=>x.id+'x'+x.n),xp:k=>S.sk[k],icon:k=>icon(k),eq8:()=>[...S.eq8],skills:()=>SK.map(s=>s[0]),
  /* rings outward, a few hundred paces at most */
  nearest:t=>{let best=-1,bd=1e9;for(let r=0;r<=Math.min(bd,400);r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r?1:2*r||1){const x=P.x+i,y=P.y+j;if(!inb(x,y))continue;const o=obj[id(x,y)];if(o&&o.t===t&&(!o.k||o.k==='ash'||o.k==='oak'||t!=='tree')){const d=Math.abs(i)+Math.abs(j);if(d<bd){bd=d;best=id(x,y)}}}return best},
  magic:()=>magicUI.state,foe:()=>[...srvMons.values()].filter(m=>!m.dead).sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y))[0]?.srv,revel:()=>revel.debug(),fair:()=>fair.debug(),fairNet:(a,o)=>NET.fair(a,o),fairJournal:()=>fair.journal(),use:i=>interact(i%W,(i/W)|0,obj[i]),warnings:()=>warnings.count(),holdShots:on=>{holdShots=on},shotsUp:()=>projectiles.length,reading:()=>mons.filter(m=>!m.dead&&(m.cast||m.poise)).map(m=>({k:m.k,cast:!!m.cast&&m.cast.until>performance.now(),broken:!!m.poise&&m.poise.broken>performance.now(),name:m.cast&&m.cast.until>performance.now()?m.cast.name:''})),
  fightNearest:()=>{let best=null,bd=1e9;for(const m of mons){const d=cheb(P.x,P.y,m.x,m.y);if(!m.dead&&d<bd){bd=d;best=m}}if(best)doMon(best);return best?.k}};
/* Dev-only camera rig for e2e/shots.mjs. Vite strips this whole block from the production build. */
if(import.meta.env.DEV){
/* builds one model for the screenshot studio below */
function studioModel(it){
  if(it.geo){const g=view(GEO[it.geo]),base=it.geo.split('~')[0],n=NEARN[it.geo];if(n)g.setDrawRange(0,n[0]);const m=new THREE.InstancedMesh(g,PROPK[base]||(LEAFY.has(base)?leafMat:isTreeK(base)?vegMat:rockMat),1);m.setMatrixAt(0,new THREE.Matrix4());return m}
  if(it.mon){const r=monModel({k:it.mon,sx:1});scene.remove(r.g);if(it.walk!==undefined&&r.legs)r.legs.forEach((l,i)=>l.rotation.x=Math.sin(it.walk+(i===0||i===3?0:Math.PI))*.55);r.g.userData.lift=r.float?r.float*1:0;return r.g}
  if(it.weapon){const m=weaponModel(it.weapon,scene);scene.remove(m);m.visible=true;m.position.set(0,0,0);m.rotation.set(it.tilt||0,0,0);return m}
  if(it.shield)return shieldPreview(...it.shield);
  if(it.spell)return spellPreview(it.spell,it.impact??null);
  if(it.strike)return strikePreview(it.strike,it.at);
  let f;
  if(it.npc)f=figure(typeof it.npc==='string'?NPCLOOK[it.npc]:it.npc);
  else{const l={...DEFLOOK,...(it.look||{})};S.look=l;S.eq8=Array(EQ8.length).fill(null);(it.eq||[]).forEach((k,i)=>{if(k){ensureItem(k);S.eq8[i]=k}});setMyFigure(lookToFig(l));f=pl}
  f.base.set(0,0,0);f.g.position.set(0,0,0);f.g.rotation.set(0,0,0);if(it.sling)sling(f,true);
  poseWalk(f,it.walk||0,it.walk!==undefined?1:0,false,it.run||0);
  if(it.aim&&wMesh&&!f.two)wMesh.rotation.x=wMesh.userData.aim;
  if(it.swing!==undefined)poseFight(f,weaponKind(it.eq[0]),it.swing,0);
  if(it.aim||it.draw!==undefined)poseFight(f,weaponKind(it.eq[0]),it.draw??2,0);
  if(it.pose)for(const[n,v]of Object.entries(it.pose)){const [a,i,p]=n.split('.');f[a][+i][p].rotation.x=v}
  if(f.whip){if(!f.whip.fighting)f.whip.hold(f);f.whip.update(f,it.time||0,{snap:true,ground:()=>0})}
  if(f.weapon?.userData.staff)poseStaff(f,it.walk!==undefined?1:0,it.walk||0,it.cast??null,it.run||0);
  return it.npc?f.g:(()=>{const g=f.g.clone(true);if(it.swing===undefined&&!(f.bow&&(it.aim||it.draw!==undefined)))g.rotation.y=0;
    if(f.cape)stillCape(g.children[f.g.children.indexOf(f.cape)],f.legs,it.walk===undefined?0:it.run?3.3:1.67,it.walk||0,f.cape);
    const lash=g.getObjectByName('lash');if(lash)lash.geometry=lash.geometry.clone(); /* the player's own is laid again for the next pose */
    return new THREE.Group().add(g)})() /* wrapped: the stage places it, and the stance keeps its own offset inside */}
globalThis.__dbg={stream,scene,camera,renderer};
globalThis.HM_SHOT={W,H,dayMs:DAYMS,settlements:SETT,start:START,obj,tiles,houses:HOUSES,
  pose(o){cullNow=true;if(o.x!==undefined){P.x=P.px=o.x;P.y=P.py=o.y;P.path=[];rEx=null;camT.set(o.x+.5,gh(o.x+.5,o.y+.5),o.y+.5)}if(o.yaw!==undefined)yaw=o.yaw;if(o.pitch!==undefined)pitch=o.pitch;if(o.dist!==undefined)dist=o.dist;
    planStream(P.x,P.y);while(stream.pending())stream.work(1e9);moveWater(P.x,P.y);monWake(true);veil(false);miniX=-1e9},
  /* one step of a walk: no forced building, so the streamer works to its normal budget */
  /* change an object as the server would */
  set(i,o){setObj(i,o);syncObjs()},
  /* the Revel Hall, fed the packets the server would send, for the pictures */
  revel(p){revel.packet(p)},
  /* stand in the Deepwild at a level, as the server would say, with the light already settled */
  /* a fresh scene: no panel, notice or depth left over from the last */
  calm(){mistThick=-1;lampsStale=true;lampsAt=0;closeDlg();setZone(false,0);lineY0=null;crossing=null;dwui.clear();gloom=0;for(const i of[...remotes.keys()])remoteGone(i)},
  combat(n){for(const k of['attack','strength','defence','hitpoints'])S.sk[k]=xpFor(n);S.hp=maxHp();render()},
  zone(level){setZone(level>0,level);gloom=level?Math.min(1,.3+.7*level/45):0},
  warn(){askToEnter()},
  /* other players standing about: {name,dx,dy,level,eq,look} relative to you */
  others(list){for(const i of[...remotes.keys()])remoteGone(i);list.forEach((o,n)=>{const i=9000+n;remoteAdd(i,o.name,P.x+o.dx,P.y+o.dy,o.look||null,o.level);const r=remotes.get(i);(o.eq||[]).forEach(k=>{if(k)ensureItem(k)});r.eq=o.eq||null;if(r.eq)equipFigure(r.f,r.eq)})},
  inspect(n){inspect([...remotes.values()][n])},
  /* things lying on the ground about the player, for the pictures: [item, dx, dy] */
  drops(list){list.forEach(([k,dx,dy],i)=>{groundGone(-900-i);groundAdd(-900-i,k,1,Math.round(P.x)+dx,Math.round(P.y)+dy)})},
  /* a full pack and bank, and the screens that show them, for the icon pictures */
  stock(inv,bank){S.inv=Array.from({length:28},(_,i)=>inv[i]?{id:ensureItem(inv[i]).gd?.key??inv[i],n:1}:null);S.bank=bank.map((id,i)=>(ensureItem(id),{id,n:i%3?1:25}));render()},
  icon:k=>icon(k),iconsBusy:()=>!!iconArt?.busy(),iconStats:()=>iconArt?.stats(),openBank(){openBank()},openShop(){openShop()},tab(t){document.querySelector(`#tabs [data-t=${t}]`).click()},itemKeys:()=>Object.keys(I),
  wear(list){S.eq8=Array(EQ8.length).fill(null);list.forEach((k,i)=>{if(k){ensureItem(k);S.eq8[i]=k}});syncEqMirror();updateGear();render()},
  /* work, for the pictures and the churn check: what you are told to be at (undefined: whatever you are doing) */
  job(info){staged=info},
  works,fx:workScene.fx,
  hideMons(){for(const m of mons){m.dead=1;m.deadAt=0}},
  /* sets how far round its swing a worker is */
  swingTo(who,u,turn=2){const st=works.state(who);if(st){st.ph=turn+u;st.beats=Math.floor(st.ph+.4);st.age=9;st.sync=0;st.pulse=9}},
  /* uses up, or brings back, a tree or rock as the server would */
  spend(i){const o=obj[i];if(!srvObj.has(i))srvObj.set(i,o);workScene.usedUp(i,o.t,()=>setObj(i,{t:o.t==='tree'?'stump':'rockx'}));syncObjs()},
  restore(i){const was=srvObj.get(i);if(was){srvObj.delete(i);workScene.grown(i,()=>setObj(i,was));syncObjs()}},
  note(){dwui.notice(S.deepLevel||0)},
  /* stands beside the nearest thing of a kind and sets to work on it, as a tap would */
  work(type){let b=null,bd=1e9;for(let j=-30;j<=30;j++)for(let i=-30;i<=30;i++){const x=P.x+i,y=P.y+j,o=inb(x,y)&&obj[id(x,y)],d=Math.hypot(i,j);if(o&&o.t===type&&d<bd){bd=d;b={x,y,o}}}
    if(!b)return false;const at=[[0,1],[1,0],[-1,0],[0,-1]].map(([i,j])=>[b.x+i,b.y+j]).find(([x,y])=>passable(x,y));if(!at)return false;
    P.x=P.px=at[0];P.y=P.py=at[1];rEx=null;camT.set(P.x+.5,gh(P.x,P.y),P.y+.5);P.dir=pRot=Math.atan2(b.x-P.x,b.y-P.y);interact(b.x,b.y,b.o);P.path=[];if(type==='anvil'){P.act=null;dlg.classList.add('open')}return true},
  /* your own whip, posed for a picture: walking or running in from behind for a second, then `k` of the way through
     a strike (played up to it, as the game would), and drawn from the camera as it stands. `o.fx` shows its effects. */
  whip(o={}){const face=o.face??0,speed=o.run?3.3:o.walk?1.67:0,weapon=weaponKind(S.eq8[0]),N=o.steps??30,x=P.x+.5,z=P.y+.5,T=performance.now();let now=T;
    const set=(back,k,ph)=>{const px=x-Math.sin(face)*back,pz=z-Math.cos(face)*back;pl.g.position.set(px,hW(px,pz),pz);pl.g.rotation.set(0,face,0);
      poseWalk(pl,ph,speed?1:0,false,o.run?1:0);if(k!==null)poseFight(pl,weapon,k,face,S.eq8[6]);layWhip(pl,now)};
    pl.whip.reach=o.reach??1.35;pl.whip.aim=o.aim??.95;pl.whip.live=false;
    for(let i=N;i>=0;i--){now+=33;set(speed*.033*i,o.k===undefined?null:2,-speed*.033*i*Math.PI*(o.run?.74:1))}
    if(o.k!==undefined)for(let k=0;;k+=33/1500){now+=33;const at=Math.min(k,o.k);set(0,at,0);if(at>=o.k)break}
    if(o.fx!==undefined){const to=_hit.set(x+Math.sin(face)*1.25,hW(x,z)+(o.aim??.95),z+Math.cos(face)*1.25);
      spells.hits.forEach(h=>{h.live=h.mesh.visible=false});for(const kind of o.kinds)spells.hit(kind,to,now-o.fx,face);spells.update(now)}
    else{spells.hits.forEach(h=>{h.live=h.mesh.visible=false})}
    renderer.info.reset();if(useComposer())composer.render();else renderer.render(scene,camera); /* the reset moves the frame on, so the new shape is uploaded */
    const g=pl.whip.mesh.geometry;return{lash:(g.drawRange.count===Infinity?g.userData.full:g.drawRange.count)/3,handle:pl.weapon.geometry.attributes.position.count/3}},
  /* how long laying one lash takes, in milliseconds */
  whipCost(n){const t0=performance.now();let now=t0;for(let i=0;i<n;i++){now+=16;layWhip(pl,now)}return(performance.now()-t0)/n},
  drawsOf(n){let c=0;[...remotes.values()][n].f.g.traverse(o=>{if(o.isMesh&&o.visible)c++});return c},

  walk(x,y){P.x=P.px=x;P.y=P.py=y;P.path=[];rEx=null},
  /* sets off walking, as a tap on the ground would, for the pictures of a stride */
  go(dx,dy,now){P.px=P.x;P.py=P.y;P.x+=dx;P.y+=dy;P.path=[];lastTick=now},
  /* your own blow with whatever you wield, `k` of the way through, as at frame time `t` */
  blow(k,t){P.swDur=1000;P.swing=t-k*1000;P.netSwing=performance.now()},
  at(){return{x:P.x,y:P.y}},
  /* one frame's streaming work without drawing, timed: what a phone's main thread pays on top of the picture */
  step(x,y){const t0=performance.now();P.x=P.px=Math.round(x);P.y=P.py=Math.round(y);frameN++;camT.set(x+.5,0,y+.5);streamFrame(x,y);syncObjs();return performance.now()-t0},
  deepwildY:WG.deepwildY,region:(x,y)=>WG.region[id(x,y)],
  stream:()=>({...stream.stats,live:stream.live.size,pending:stream.pending(),missing:stream.nearestMissing(),heights:heights.size(),mons:mons.length,veiled}),
  resetStats(){Object.assign(stream.stats,{built:0,dropped:0,maxStepMs:0,totalMs:0,maxChunkMs:0})},
  frame:t=>{renderer.info.autoReset=false;renderer.info.reset();frameN&=~1;frameN++;const t0=performance.now();frame(t);return performance.now()-t0-renderMs}, /* odd→even: count the dearer frame, with its shadow pass */ /* so info() counts every pass of the last frame */
  /* stand one of each named creature in a row in front of the player */
  /* where one kind of creature lives, for timing a crowd of them */
  homesOf:k=>spawned.filter(m=>m.k===k).map(m=>[m.x,m.y]),
  /* creatures at given tiles from you, as the server would add them: for timing a crowd */
  crowd(k,at){MD[k]??={n:k,hp:100,lvl:1};at.forEach(([dx,dy],i)=>srvMonAdd('crowd'+i,k,P.x+dx,P.y+dy,MD[k].hp));cullNow=true},
  /* one of the crowd strikes, is struck, winds up or falls at frame time `t`: for filming a fight */
  clash(i,what,t){const m=srvMons.get('crowd'+i);if(what==='face'){m.ag=1;P.dir=pRot=Math.atan2(m.x-P.x,m.y-P.y)}else if(what==='hit')m.lungeT=t;else if(what==='hurt'){m.hitT=t;m.hurtAt=t}else if(what==='wind')m.windUntil=t+700;else if(what==='die'){m.dead=1;m.deadAt=t}},
  /* fetch the sculpted models before judging or timing them */
  models:kinds=>Promise.all(kinds.filter(isRigged).map(loadRigged)),
  lineup(kinds,gap=2,turn=0){kinds.forEach((k,i)=>{const r=monModel({k}),x=P.x+(i-(kinds.length-1)/2)*gap,z=P.y-2;r.g.position.set(x+.5,gh(x+.5,z+.5),z+.5);r.g.rotation.y=turn;scene.add(r.g)})},
  /* A bare stage for judging models: everything but the lights is hidden, the items are stood in a grid on flat
     ground, and one extra frame is rendered from a camera fitted to them. */
  studio(sp){const root=new THREE.Group(),hidden=[],gy=gh(P.x,P.y),cx=P.x+.5,cz=P.y+.5,box=new THREE.Box3(),tmp=new THREE.Box3();
    const models=sp.items.map(studioModel); /* first: dressing the player puts it back in the scene */
    for(const o of scene.children)if(o.visible&&!o.isLight&&o!==sun.target){o.visible=false;hidden.push(o)}
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(80,80).rotateX(-Math.PI/2),std(sp.ground||0x4a4636,1));floor.position.set(cx,gy,cz);floor.receiveShadow=!sp.wall;
    if(sp.wall){floor.rotation.x=Math.PI/2;floor.position.z=cz-.6} /* a backdrop for things hung in rows */root.add(floor);
    const cols=sp.cols||sp.items.length,rows=Math.ceil(sp.items.length/cols),dx=sp.dx||1.3,dz=sp.dz||1.8;
    sp.items.forEach((it,n)=>{const w=new THREE.Group(),o=models[n];o.position.set(0,o.userData.lift||0,0);w.add(o);w.rotation.y=it.yaw??sp.turn??0;
      const row=(n/cols)|0,x=cx+(n%cols-(cols-1)/2)*dx;
      if(sp.wall)w.position.set(x,gy+.6+(rows-1-row)*dz,cz);else w.position.set(x,gy,cz+(row-(rows-1)/2)*dz);root.add(w);w.updateMatrixWorld(true);
      w.traverse(c=>{if(c.isMesh&&c.visible){if(!c.geometry.boundingBox)c.geometry.computeBoundingBox();tmp.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld);box.union(tmp)}})});
    if(sp.fromY)box.min.y=gy+sp.fromY;scene.add(root);const c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3()),pitch=sp.pitch??.22,fov=24,old=[camera.fov,scene.fog.near,scene.fog.far,camera.position.clone(),camera.quaternion.clone()];
    const t=Math.tan(fov*Math.PI/360),need=Math.max(sz.x/2/(t*camera.aspect),(sz.y*Math.cos(pitch)+sz.z*Math.sin(pitch))/2/t),d=need*(sp.pad||1.08)+sz.z/2;
    camera.fov=fov;camera.updateProjectionMatrix();camera.position.set(c.x,c.y+Math.sin(pitch)*d,c.z+Math.cos(pitch)*d);camera.lookAt(c);scene.fog.near=200;scene.fog.far=300;
    /* sp.sun puts the light where the camera can see what it lights; the shadow map is redrawn for the bare stage either way */
    const was=[sun.position.clone(),sun.target.position.clone()];
    if(sp.sun){sun.target.position.copy(c);sun.position.copy(c).add(new THREE.Vector3(...sp.sun));sun.target.updateMatrixWorld()}
    renderer.shadowMap.needsUpdate=true;
    renderer.info.reset();if(useComposer())composer.render();else renderer.render(scene,camera);
    sun.position.copy(was[0]);sun.target.position.copy(was[1]);sun.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;
    const calls=renderer.info.render.calls;scene.remove(root);for(const o of hidden)o.visible=true;camera.fov=old[0];scene.fog.near=old[1];scene.fog.far=old[2];camera.position.copy(old[3]);camera.quaternion.copy(old[4]);camera.updateProjectionMatrix();return calls},
  /* how many meshes (= draw calls, before shadows) one model is made of */
  meshes(it){const o=studioModel(it);let n=0;o.traverse(c=>{if(c.isMesh&&c.visible&&c.geometry.attributes.position)n++});return n},
  /* makes and removes a hundred creatures and outfits, drawing each so it really reaches the GPU */
  churn(kinds,sets){const draw=o=>{o.traverse(c=>c.frustumCulled=false);scene.add(o);renderer.render(scene,camera);scene.remove(o)};
    const mon=k=>{const r=monModel({k});scene.remove(r.g);draw(r.g);r.release?.()},look=i=>{const f=figure(lookToFig({...DEFLOOK,tunic:TUNICS[i%TUNICS.length],hair:HAIRCOLS[i%7],skin:SKINS[i%5]}));draw(f.g);f.release()};
    kinds.forEach(mon);S.eq8=Array(EQ8.length).fill(null);setMyFigure(lookToFig(DEFLOOK));
    const wear=i=>{S.eq8=Array(EQ8.length).fill(null);sets[i%sets.length].forEach((k,n)=>{if(k){ensureItem(k);S.eq8[n]=k}});updateGear()};
    sets.forEach((_,i)=>{wear(i);renderer.render(scene,camera)});wear(0);renderer.render(scene,camera);const before=renderer.info.memory.geometries;
    for(let i=0;i<100;i++){mon(kinds[i%kinds.length]);look(i);wear(i);renderer.render(scene,camera)}
    wear(0);renderer.render(scene,camera);return{before,after:renderer.info.memory.geometries}},
  info:()=>({calls:renderer.info.render.calls,tris:renderer.info.render.triangles,geoms:renderer.info.memory.geometries,textures:renderer.info.memory.textures})};
}
/* Sound effects, synthesised with WebAudio (no audio files to host). Starts on the first tap or keypress, as browsers require. */
const SFX=makeSFX({dayMs:DAYMS,place:()=>soundPlace()});
/* where the ears are: a boss fight is over the ground it is fought on; after that the Deepwild, the Sanctum and a roof */
let bossUntil=0,stepHalf=0;
function soundPlace(){return performance.now()<bossUntil?'boss':S.danger?'wild':sanctumZone(P.x,P.y)?'sanct':inHouse(P.x,P.y)?'indoor':'out'}
const BOSS_KINDS=new Set(['aurelia','vaelen','caelor','stone_warden','warden']);
const isBoss=m=>{const d=NPCS.get(m.k)||NPCS.get(m.base);return BOSS_KINDS.has(m.k)||!!(d?.slam||d?.quest)};
/* full near by, nothing from across the screen and beyond */
const loud=(x,y)=>Math.max(0,1-cheb(P.x,P.y,x,y)/11);
function monsterCry(m,dead){SFX.voice(m.base||m.k,loud(m.x,m.y),dead,isBoss(m))}
/* a foot comes down every half turn of the walk */
function footfall(phase,amt,run){const half=Math.floor(phase/Math.PI);if(half===stepHalf)return;stepHalf=half;if(amt<.5)return;const t=tl(P.x,P.y);
  SFX.step(t===4||t===7?'wood':t===2||t===5||t===6||(t>=9&&t<=12)||sanctumZone(P.x,P.y)?'stone':'grass',run>.5)}
/* a phone keeps sound locked until a tap ends, so every kind of gesture tries until one takes */
{const events=['pointerdown','pointerup','touchend','click','keydown'],wake=()=>{if(SFX.unlock())for(const e of events)removeEventListener(e,wake,true)};for(const e of events)addEventListener(e,wake,true)}
const ICON={on:'<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 12h6l8-7v22l-8-7H3z" fill="#c59b52" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 12h6v8H3z" fill="#7c4a22" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><path d="M17 5q4 11 0 22z" fill="#ffe9a8" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><path d="M22 11q4 5 0 10M25 7q7 9 0 18" fill="none" stroke="#e8c27a" stroke-width="2.4" stroke-linecap="round"/></svg>',off:'<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 12h6l8-7v22l-8-7H3z" fill="#c59b52" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 12h6v8H3z" fill="#7c4a22" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><path d="M17 5q4 11 0 22z" fill="#ffe9a8" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><path d="M21 11l9 10M30 11l-9 10" stroke="#d0533c" stroke-width="3" stroke-linecap="round"/></svg>',music:'<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M11 24V7l17-4v17h-3V9l-11 2.6V24z" fill="#c59b52" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="9" cy="24.5" rx="5" ry="4.2" fill="#a3542e" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="23" cy="20.5" rx="5" ry="4.2" fill="#a3542e" stroke="#150a04" stroke-width="1.6" stroke-linejoin="round"/></svg>'};
{const b=document.createElement('button');b.id='sfxbtn';b.title='Sound on or off';b.setAttribute('aria-label',b.title);b.innerHTML=SFX.muted?ICON.off:ICON.on;b.onclick=()=>{SFX.toggle();soundButtons()};const anchor=$('netst');if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(b,anchor.nextSibling)}
{const b=document.createElement('button');b.id='musicbtn';b.title='Music on or off';b.setAttribute('aria-label',b.title);b.innerHTML=ICON.music;b.style.opacity=SFX.musicOn?'1':'.35';b.onclick=()=>{SFX.toggleMusic();soundButtons()};const anchor=$('sfxbtn');if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(b,anchor.nextSibling)}
/* draughts at work: a small chip each, counting down */
let boosts=[],boostT=0;
function showBoosts(list){const now=performance.now();boosts=list.map(([effect,amount,secs])=>({effect,amount,ends:now+secs*1000}));paintBoosts();clearInterval(boostT);boostT=boosts.length?setInterval(paintBoosts,1000):0}
function paintBoosts(){let el=$('boosts');if(!el){el=document.createElement('div');el.id='boosts';el.style.cssText='position:absolute;right:8px;bottom:8px;z-index:3;display:grid;gap:3px;pointer-events:none;font:700 11px Manrope,system-ui';$('view').appendChild(el)}
  /* above the chat (and the weather warning, when one shows), so neither is written over */
  {const v=$('view').getBoundingClientRect(),tops=['chat','exposure'].map(i=>$(i)?.getBoundingClientRect()).filter(r=>r&&r.height).map(r=>r.top);el.style.bottom=(tops.length?v.bottom-Math.min(...tops)+6:8)+'px'}
  const now=performance.now(),N={strength:'Strength',defence:'Defence',accuracy:'Aim',arcane:'Ranged & Magic',gathering:'Gathering',tireless:'Easy running',braced:'Braced',bloodlust:'Bloodlust',mending:'Mending',luck:'Luck'};
  el.innerHTML=NET.online?boosts.filter(b=>b.ends>now).map(b=>{const s=Math.ceil((b.ends-now)/1000);return`<div style="background:#120c08d9;border:1px solid #7a5a24;border-radius:7px;padding:2px 8px;color:#f0c869">${N[b.effect]||b.effect} ${b.effect==='mending'||b.effect==='luck'?'':' +'+b.amount}${b.effect==='gathering'||b.effect==='tireless'||b.effect==='braced'?'%':''} · ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}</div>`}).join('')+(hearthN?`<div style="background:#120c08d9;border:1px solid #7a5a24;border-radius:7px;padding:2px 8px;color:#f0c869">By the hearth · healing and Focus +${hearthN*5}%</div>`:''):''}

/* online: the server owns items, skills, banks and world objects */
const ON_SRV=o=>['transit','hythe','sovereign','tree','rock','spot','flax','herb','furnace','range','fire','chest','patch','pavilion','booth','board','gate'].includes(o.t)||o.t==='well'||(o.t==='npc'&&(o.k==='banker'||o.k==='trader'||o.k==='broker'))||(o.t==='revel'&&(o.k==='chest'||o.k==='lever'))||(o.t==='works'&&unlockMap.get(o.k)?.kind!=='station')||o.t==='sanct';
const srvObj=new Map();let pendingPick=null,pendingTend=null;
/* how big each fire stands (by tile) and how many are at this player's hearth, as the server says */
const blaze=new Map();
let hearthN=0,hearthT=0;
/* what a repair of this very piece would take; the server works it out again before it is done */
const mendCost=k=>repairCost(GD.itemMap.get(baseKey(k)),wornPct(k)/100,n=>assemblyFee(n,deedsUI.renown()));
function repairRows(){const list=[...new Set([...S.eq8,...S.inv.map(x=>x?.id)].filter(k=>k&&wornPct(k)))].sort((a,b)=>wornPct(b)-wornPct(a));
  if(!list.length)return'';
  return`<h3 style="margin:4px 0;color:var(--brass)">Repairs</h3><div class="list">${list.map(k=>{const w=mendCost(k),pct=wornPct(k),mat=ensureItem(w.material).n.toLowerCase(),ok=count('coins')>=w.coins&&count(w.material)>=w.qty;
    return`<div class="li"><img src="${icon(k)}" alt=""><span><b>${esc(ensureItem(baseKey(k)).n)}</b><br><small class="muted">${pct>=100?'Worn out: works worse':pct+'% worn'} · ${w.coins.toLocaleString('en-GB')} coins (you have ${myCoins()}) · ${count(w.material)}/${w.qty} ${esc(mat)}</small></span><button data-fix="${k}" ${ok?'':'disabled'}>Repair</button></div>`}).join('')}</div>`}
/* a log goes on once the player is close enough */
function tendFire(x,y){if(cheb(P.x,P.y,x,y)<=2)return NET.care('tend',undefined,id(x,y));walkTo(x,y);pendingTend={x,y}}
function objState(i,st){const o=obj[i];markTick++;
  if(st==='depleted'){if(!srvObj.has(i))srvObj.set(i,o);const b=srvObj.get(i);workScene.usedUp(i,o?.t,()=>setObj(i,b&&b.t==='tree'?{t:'stump'}:b&&b.t==='rock'?{t:'rockx'}:null))}
  else if(st==='ready'){if(srvObj.has(i)){const was=srvObj.get(i);srvObj.delete(i);workScene.grown(i,()=>setObj(i,was))}}
  else if(st==='fire'){if(!srvObj.has(i))srvObj.set(i,o);setObj(i,{t:'fire',n:blaze.get(i)||1})}
  else if(st==='none'&&o&&o.t==='fire'){blaze.delete(i);setObj(i,srvObj.has(i)?srvObj.get(i):null);srvObj.delete(i)}}
const grounds=new Map();
/* monsters online come from the server; the offline ones are put away and woken again on disconnect */
let myId=0,myName='',myBubble=null,myRole='player';const movedNow=new Set(),srvMons=new Map();
/* ---------- ground markers: what is true this moment, for markers.js to draw ---------- */
const NODES=new Map(GD.nodes.map(n=>[n.key,n])),NPCS=new Map(GD.npcs.map(n=>[n.key,n]));
function markTool(kind){for(const s of[{id:S.eq8[0]},...S.inv]){const t=s?.id&&ensureItem(s.id).gd?.tool;if(t&&t.kind===kind&&L(kind==='axe'?'woodcutting':kind==='pickaxe'?'mining':'fishing')>=t.level)return true}
  return beltUI.has(kind==='net'?'small_net':kind==='rod'?'fishing_rod':kind)}
function markLook(){const e=S.eq8[0]?ensureItem(S.eq8[0]).gd?.equip:null,mons=[];
  for(const[sid,m]of srvMons){if(m.dead)continue;const n=(sid-1e9)*3,kind=SPAWNS.kinds[SPAWNS.at[n]],def=NPCS.get(kind);if(def)mons.push({id:sid,kind,x:m.x,y:m.y,range:def.range??1})}
  return{online:NET.online,px:P.x,py:P.y,range:e&&(e.style==='ranged'||e.style==='magic')?e.range:0,mons,
    open:passable,object:i=>unseen(obj[i])?null:obj[i],spent:i=>{const o=srvObj.get(i);return o&&(o.t==='tree'||o.t==='rock'||o.t==='flax'||o.t==='herb')&&obj[i]?.t!=='fire'?o:null},node:k=>NODES.get(k),level:k=>L(k),hasTool:markTool,
    stamp:`${markTick}|${S.eq8[0]}|${L('woodcutting')},${L('mining')},${L('fishing')}|${S.inv.map(s=>s?.id??'').join()}|${beltUI.has('small_net')},${beltUI.has('fishing_rod')}`}}
markers=makeMarkers({THREE,scene,world:markWorld,height:hW,water:-.09,look:markLook});
function openMarkers(){ctx='markers';const armed=markLook().range>1;
  const note=k=>k==='safe'&&!armed?' <b style="color:#e39b38">You hold neither, so none show.</b>':(k==='safe'||k==='boss')&&!NET.online?' <b style="color:#e39b38">Shown only when playing online.</b>':'';
  dialog(`<h2>Ground markers</h2><p class="muted">Painted on the ground round you. Only you see them.</p><div class="list">${MARKER_KINDS.map(([k,n,t])=>`<label class="li mk"><i class="mk-${k}" aria-hidden="true"></i><span><b>${n}</b><br><small class="muted">${t}${note(k)}</small></span><input type="checkbox" data-mark="${k}" ${markers.on[k]?'checked':''}></label>`).join('')}</div>`,()=>{
    box.querySelectorAll('[data-mark]').forEach(c=>c.onchange=()=>{markers.set(c.dataset.mark,c.checked);$('mko').classList.toggle('on',markers.any())})},false,true)}
$('mko').onclick=()=>openMarkers();$('mko').classList.toggle('on',markers.any());
function goOnlineMons(){if(offlineMons)return;offlineMons=true;mons.forEach(retire);mons.length=0}
function goOfflineMons(){if(!offlineMons)return;offlineMons=false;for(const m of mons){scene.remove(m.r.g);m.r.release?.()}mons.length=0;srvMons.clear()}
/* A creature's ward, drawn so it can be read at a glance: a shell that is clear in the middle and bright at the
   rim, in the colour of what it turns aside (steel blades, green arrows, violet spells), with a ring at its feet. */
const WARD_HUE={blades:0x9fc4e8,arrows:0x5fd23c,spells:0xa45cff};let wardGeo=null;
function wardShell(m,name,ms){const hue=WARD_HUE[name.split(' ').pop()];if(!hue||!m.r)return;const g=m.r.g,until=performance.now()+ms;
  if(!m.ward){wardGeo??={ball:new THREE.SphereGeometry(1,32,20),ring:new THREE.RingGeometry(.82,1,40).rotateX(-Math.PI/2)};
    const box=new THREE.Box3().setFromObject(g),sc=g.scale.x||1,high=Math.min(3.4,Math.max(1.4,(box.max.y-box.min.y)||1.8))/sc,wide=Math.max(.8/sc,high*.48);
    const shell=new THREE.ShaderMaterial({uniforms:{c:{value:new THREE.Color()},a:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader:'uniform vec3 c;uniform float a;varying vec3 n,v;void main(){float r=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,a*(.03+.6*pow(r,2.8)));}'});
    const flat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
    const o=new THREE.Group(),ball=new THREE.Mesh(wardGeo.ball,shell),ring=new THREE.Mesh(wardGeo.ring,flat);
    ball.scale.set(wide,high*.56,wide);ball.position.y=high*.5;ring.scale.setScalar(wide*1.15);ring.position.y=.06/sc;ball.raycast=ring.raycast=()=>{};o.add(ball,ring);g.add(o);m.ward={o,shell,flat}}
  m.ward.until=until;m.ward.shell.uniforms.c.value.set(hue);m.ward.flat.color.set(hue)}
function wardShow(m,now){const w=m.ward;if(now>w.until||m.dead){w.o.parent?.remove(w.o);w.shell.dispose();w.flat.dispose();m.ward=null;return}
  const p=.85+.15*Math.sin(now/140);w.shell.uniforms.a.value=p;w.flat.opacity=.55*p}
function srvMonAdd(sid,kind,x,y,hp){if(srvMons.has(sid))return;let k=SRVK[kind]||kind,base;
  if(kind.startsWith('event_')){const b=kind.slice(6);k=base=SRVK[b]||b}
  for(const[pre,name,up,more]of[['champion_',b=>b.n.replace(/ zealot$/i,' Champion'),1.3,3],['mutant_',b=>'Mutated '+b.n.toLowerCase(),1.2,2.5]])if(kind.startsWith(pre)){const b=kind.slice(pre.length);base=SRVK[b]||b;if(!MD[base])return;MD[k]??={...MD[base],n:name(MD[base]),lvl:Math.ceil(MD[base].lvl*up),hp:Math.round(MD[base].hp*more)}}
  if(kind.startsWith('patrol_')){const b=kind.slice(7);base=SRVK[b]||b;if(!MD[base])return;MD[k]??={...MD[base],n:'Armoured '+MD[base].n.toLowerCase(),lvl:Math.ceil(MD[base].lvl*1.25),hp:MD[base].hp*3}}
  if(kind.startsWith('elder_')){const b=kind.slice(6);base=SRVK[b]||b;if(!MD[base])return;MD[k]??={...MD[base],n:'Elder '+MD[base].n.toLowerCase(),lvl:Math.ceil(MD[base].lvl*1.3),hp:Math.round(MD[base].hp*2.5)}}
  if(!MD[k])return;const m={k,base,x,y,px:x,py:y,sx:x,sy:y,hp,dead:0,resp:0,t:0,ag:0,hitT:0,srv:sid,rot:0};m.r=monModel(m);mons.push(m);srvMons.set(sid,m)}
/* A new connection is told everything afresh. What an older one left behind would sit there as ghosts, or
   stand in the way of the new news about the same creature or player. */
function forgetServerView(){for(const m of[...srvMons.values()]){scene.remove(m.r.g);m.r.release?.();const i=mons.indexOf(m);if(i>=0)mons.splice(i,1)}srvMons.clear();
  workScene.clear();for(const i of[...remotes.keys()])remoteGone(i);for(const g of[...grounds.keys()])groundGone(g);for(const[i,o]of srvObj)obj[i]=o;srvObj.clear();syncObjs()}
function srvMonGone(sid){const m=srvMons.get(sid);if(!m)return;srvMons.delete(sid);const rm=()=>{scene.remove(m.r.g);m.r.release?.();const i=mons.indexOf(m);if(i>=0)mons.splice(i,1)};if(m.dead)setTimeout(rm,950);else rm()}
function groundAdd(gid,k,q,x,y){if(grounds.has(gid))return;const m=dropModel(k,ensureItem(k),((x*7+y*13)%7-3)*.12);const y0=hW(x+.5,y+.5)+(tl(x,y)===4?.14:.015); /* boards lie a hand above the earth indoors */m.position.set(x+.5,y0,y+.5);scene.add(m);const g={k,q,x,y,m,y0,hidden:false};grounds.set(gid,g);showDrop(gid,g,true)}
/* Display only: a hidden thing keeps its place in the list, so a long press still finds it. */
function showDrop(gid,g,fresh){const d=ensureItem(g.k),f=loot.get();
  const r=classify(f,{key:g.k,value:d.gd?.value??d.v??0,qty:g.q,quest:QUEST_ITEMS.has(g.k),untradeable:d.gd?.tradeable===false,kept:keptIds.has(gid),prized:['whip','orb'].includes(d.gd?.look?.piece)||d.gd?.look?.family==='whip'});
  g.hidden=r.hidden;g.m.visible=!r.hidden;const rare=r.rare&&!r.hidden&&!keptIds.has(gid);
  markRare(g.m,rare&&f.highlight?d.n+(g.q>1?' ×'+g.q:''):null);
  if(rare&&fresh&&!rung.has(gid)){rung.add(gid);if(f.highlight||f.sound)msg(`A rare find lies on the ground: ${d.n.toLowerCase()}.`,'good');if(f.sound&&performance.now()-rungAt>800){rungAt=performance.now();SFX.rare()}}}
function refilter(){for(const[gid,g]of grounds)showDrop(gid,g,false)}
function groundGone(gid){const g=grounds.get(gid);if(g){scene.remove(g.m);clearDrop(g.m);grounds.delete(gid)}}
function groundAt(x,y){for(const[gid,g]of grounds)if(!g.hidden&&g.x===x&&g.y===y)return gid;return null}
function takeGround(gid){if(NET.online)return NET.pickup(gid);const g=grounds.get(gid);if(!g)return;if(add(g.k,g.q)){groundGone(gid);msg(`You pick up the ${I[g.k].n.toLowerCase()}.`)}else msg('Your pack is full.','bad')}
let offGid=-1;
function dropOffline(i){const s=S.inv[i];if(!s)return;SFX.drop();S.inv[i]=null;dirty=true;const gid=offGid--;keptIds.add(gid);groundAdd(gid,s.id,s.n,P.x,P.y);const g=grounds.get(gid);if(g)g.goneAt=performance.now()+90000;msg(`You drop the ${I[s.id].n.toLowerCase()}.`)}
const MODEN={wayfarer:'Wayfarer',lone_hearth:'Lone Hearth',emberbound:'Emberbound'};
/* may they and you fight, standing where you both are? (the server decides; this mirrors its rule) */
/* the admin's reaper scythe: a touch kills anyone on any ground. The server decides; this only lets the tap ask */
function reaping(){return NET.online&&myRole==='admin'&&S.eq8[0]==='reaper_scythe'&&!cmdRef?.on&&!cruRef?.on&&!fwRef?.on}
function attackable(r){if(reaping())return!r.wanderer;if(cmdRef?.on)return cmdRef.foe(r.id);if(cruRef?.on)return true;if(fwRef?.on)return fwRef.foe(r.id);return !dwState?.safe&&!guarded.has(r.id)&&deepwildCanFight(cmb(),S.danger?S.deepLevel:0,r.clvl??3,deepwildLevel(world,r.x,r.y))}
/* ---------- controller (input/): what it may see and ask for. It sends only what a tap would send ---------- */
padRef=makeController({warband,spec:()=>specUI.el,THREE,scene,view:$('view'),esc,P,S,net:NET,tickMs:TICK,mons,remotes,grounds,cru,beasts,bigMap,
  cam:{get yaw(){return yaw},set yaw(v){yaw=v},get pitch(){return pitch},set pitch(v){pitch=v},get dist(){return dist},set dist(v){dist=clamp(v,5,22)}},
  proj,height:hW,floor:gh,tile:id,objAt:(x,y)=>inb(x,y)?obj[id(x,y)]:null,doorAt:(x,y)=>doorAt.get(id(x,y)),usable:o=>!!H_[o.t],label:o=>o.t==='npc'?npcName(o):label(o),
  ground:(x,y)=>!inb(x,y)||tl(x,y)===1?'sea':passable(x,y)?'open':'shut',canStep:(x,y,dx,dy)=>world.canStep(x,y,dx,dy),
  kind:m=>MD[m.k],tall:o=>o.r?clamp(monBox(o.r.g).max.y*(o.r.g.scale.y||1),.6,5):1.85,girth:o=>o.r?girth.get(o.r.g)??1:1,
  steerTo,walkTo,halt,doMon,duel,interact,doorWalk,attackable,pick:(gid,g)=>{setHint('Take '+I[g.k].n.toLowerCase());if(cheb(P.x,P.y,g.x,g.y)<=1)takeGround(gid);else{walkTo(g.x,g.y);pendingPick={x:g.x,y:g.y,gid}}},
  fighting:()=>recently(P.threatT,2500)||recently(P.hitT||undefined,2500)||(P.act?.type==='fight'&&!P.act.m.dead),
  item:ensureItem,icon:k=>{ensureItem(k);return icon(k)},qty:stackText,eqName,examine,tapItem,itemMenu,sheetSlot:()=>sheetSlot,level:L,maxHp,hearthstone:useHearthstone,
  magic:()=>magicUI.state,wickLit:()=>magicUI.wickLit()||!!fair.state?.wick,lightWick:i=>S.inv[i].id==='soul_wick'?NET.fair('use',{key:'soul_wick'}):NET.magic('use',{slot:i}),
  species:k=>SPECIES_BY_ID.get(k),portrait:k=>beasts.portrait(k),myId:()=>myId,
  pins:aims,aim:aimNow,wayTo:t=>route((x,y)=>world.passable(x,y),[P.x,P.y],[t[0],t[1]]),deepwild:()=>dwState,streamer:()=>streamer,setStreamer,
  social:()=>socialUI,showTab,tab:()=>tab,closeDlg:()=>{if(dlg.classList.contains('open'))closeDlg()}});

function inspect(r){
  const held=heldBy(r.eq||[]),rows=EQ8.map((sl,i)=>{const k=r.eq?.[i];if(i===6&&held)return`<div class="li held"><img src="${icon(r.eq[0])}" alt=""><span>${eqName(i)}</span><b class="muted">${esc(held.short)}</b></div>`;return k?`<div class="li"><img src="${icon(k)}" alt=""><span>${eqName(i)}</span><b>${esc(ensureItem(k).n)}</b></div>`:''}).join('');
  const risk=attackable(r)?'<p style="color:#ff8a72"><b>Can attack you, and you them.</b></p>':S.danger&&deepwildLevel(world,r.x,r.y)?'<p class="muted">Too far from your combat level to fight here.</p>':'';
  dialog(`<h2>${badgeHTML(r.staff)}${esc(r.name)}</h2>${r.wanderer?`<p class="muted"><b style="color:#a3b878">${WANDERER_TITLE}.</b> A character of the game, not another player.</p>`:''}
    <p>Combat level <b>${r.clvl??3}</b></p>${risk}<h3 class="admsec">Wearing</h3><div class="list">${rows||'<p class="muted">Nothing worth naming.</p>'}</div>
    ${NET.online&&!r.wanderer?'<div class="row"><button id="insp-report" style="min-height:44px">Report player</button></div>':''}`,()=>{const b=$('insp-report');if(b)b.onclick=()=>{closeDlg();reportPlayer(r.name,r.id)}})}
/* The badge for somebody in view, by their id. */
function staffBadge(id){return badgeHTML(remotes.get(id)?.staff)}
/* Reporting. The server takes the evidence from its own record; only a reason and note are sent. */
function reportPlayer(name,accountId){openReport({title:`Report ${name}`,send:b=>NET.authed('POST','/reports',{...(accountId?{accountId}:{name}),...b})})}
socialUI=createSocialUI({net:NET,view:$('view'),chat:$('chat'),input:$('chatin'),esc,msg:(t,k,who)=>msg(t,k,who),streamer:()=>streamer,myId:()=>myId,
  sheet:(d,o)=>showSheet(d,o),report:(n,i)=>reportPlayer(n,i),hold:el=>holdForMenu(el),openChat:()=>chatSize(false)});
function reportPost(post,author){openReport({title:`Report a post by ${author}`,send:b=>NET.authed('POST',`/forum/posts/${post}/report`,b)})}
$('chatlog').addEventListener('click',e=>{const b=e.target.closest('[data-who]');if(!b||!NET.online)return;const name=b.dataset.who,near=[...remotes.values()].find(r=>r.name===name);
  const real=!(near?.wanderer||isWandererName(name));
  showSheet({n:name,staff:near?.staff},[...(near?[['Inspect',()=>inspect(near)]]:[]),...(real&&socialUI.ready?[['Missive',()=>socialUI.compose(near?.id,name)],['Add friend',()=>socialUI.add({name})],['Add to Ward List',()=>socialUI.mute(name,true)]]:[]),...(real?[['Report',()=>reportPlayer(name,near?.id)]]:[]),['Cancel',()=>{}]])});
function duel(rp){if(forge.on&&!forge.foe(rp.id))return walkTo(rp.x,rp.y);if(!reaping()&&!S.danger&&!cru.on&&!cmdRef?.on&&!forge.on){setHint(rp.name);msg(`You can only fight other players in the Deepwild.`);return walkTo(rp.x,rp.y)}setHint(`Attack ${rp.name}`);P.act=null;P.path=[];NET.attack(rp.id);marks.push({x:rp.x,y:rp.y,t:performance.now(),c:'#ff5c5c'})}
function onGame(p){
  if(socialUI.packet(p))return;
  if(vig.packet(p))return;
  if(bst.packet(p))return;
  if(warband.packet(p))return;
  if(vault.packet(p))return;
  if(gal.packet(p))return;
  if(cvyRef.packet(p))return;
  if(p.t==='msg')cmdRef.heard(p.text);
  if(cmdRef.packet(p)){if(p.t==='gear'){p.eq.forEach(k=>{if(k)ensureItem(k)});gearKey='';updateGear()}return}
  if(ctlRef.packet(p))return;
  if(bones.packet(p))return;
  if(forge.packet(p,myId,W))return;
  if(cru.packet(p,myId,W)){if(p.t==='gear'){p.eq.forEach(k=>{if(k)ensureItem(k)});gearKey='';updateGear()}return}
  if(revel.packet(p))return;
  if(fair.packet(p))return;
  if(beasts.packet(p))return;
  if(magicUI.packet(p))return;
  if(p.t==='world'){weather.packet(p);return}
  if(p.t==='ember'){emberUI.packet(p);return}
  if(emotes.packet(p))return;
  if(p.t==='travel'){travel={seen:p.seen,until:Date.now()+p.ms};render();return}
  if(p.t==='zone'){setZone(p.danger,p.level);render();return}
  if(p.t==='mode'){S.mode=p.mode;render();return}
  if(p.t==='warn'&&p.calm){const m=srvMons.get(p.npc);if(m&&p.name){m.cast={name:p.name,from:performance.now(),until:performance.now()+p.ticks*600};wardShell(m,p.name,p.ticks*600)}return}
  if(p.t==='warn'){warnings.add(p.npc,p.tiles,p.ticks*600);SFX.warn();bossUntil=performance.now()+12000;const m=srvMons.get(p.npc);if(m){m.windUntil=performance.now()+p.ticks*600;if(p.name)m.cast={name:p.name,from:performance.now(),until:m.windUntil}}return}
  if(p.t==='sanctum'){const before=new Set(sanctLit);sanctLit.clear();for(const i of p.lit)sanctLit.add(i);for(const i of new Set([...before,...sanctLit])){const g=objMesh.get(i);if(g?.userData.ward)for(const f of g.userData.ward)f.visible=sanctLit.has(i)}return}
  if(p.t==='spec'){specUI.set(p);return}
  if(p.t==='dw'){dwState=p;dwui.state(p);return}
  if(p.t==='skull'){if(p.state==='NONE')skulls.delete(p.id);else skulls.set(p.id,p.state);if(p.safe)guarded.add(p.id);else guarded.delete(p.id);return}
  if(p.t==='snare'){if(p.kind==='free')snares.delete(p.id);else snares.set(p.id,{kind:p.kind,until:performance.now()+p.ms});return}
  if(p.t==='dwcall'){if(streamer&&p.bounty)return;msg(p.text+(p.value==null?'':streamer?' Its worth is hidden.':` Worth about ${p.value.toLocaleString('en-GB')} coins.`),'lv');return}
  if(p.t==='specfx'){whipSpecial(p);return}
  if(p.t==='poise'){const now=performance.now();for(const[sid,left,max,ticks]of p.list){const m=srvMons.get(sid);if(!m)continue;m.poise={left,max,at:now,broken:ticks?now+ticks*600:0};if(ticks){m.cast=null;m.windUntil=0}}return}
  if(p.t==='npcs'){for(const[sid,k,x,y,hp]of p.add)srvMonAdd(sid,k,x,y,hp);for(const[sid,x,y]of p.move){const m=srvMons.get(sid);if(m){m.px=m.x;m.py=m.y;m.x=x;m.y=y;movedNow.add(m)}}for(const sid of p.gone)srvMonGone(sid);return}
  if(p.t==='swings'){const now=performance.now();landing.clear();for(const[ak,aid,tk,tid]of p.list){
    const on=tk+':'+tid;if(!landing.has(on))landing.set(on,[]);landing.get(on).push({...strikeTiming(ak,aid,tk,tid),from:[ak,aid]});
    if(tk===1&&tid===myId)P.threatT=now;
    if(ak!==1){const m=srvMons.get(aid);if(m){m.lungeT=now;if(tk===1&&tid===myId)m.onMe=now;monsterCry(m);if(tk===1&&tid===myId&&isBoss(m))bossUntil=now+9000}continue}
    const foe=tk===1?(tid===myId?P:remotes.get(tid)):srvMons.get(tid);
    if(aid===myId){const sp=wb().spd;if(tk===0&&foe&&isBoss(foe))bossUntil=now+9000;P.swing=now;P.swDur=Math.min(sp*TICK*.8,1500);P.netSwing=now;P.threatT=now;if(foe)face(foe.x,foe.y)}
    else{const r=remotes.get(aid);if(r){r.swingT=now;if(tk===1&&tid===myId)r.onMe=now;r.swingDur=Math.min(weaponKind(r.eq?.[0]).spd*TICK*.8,1500);r.foe=foe}}
    whipStrike(aid,tk,tid)}return}
  if(p.t==='hits'){const now=performance.now();for(const[kind,hid,dmg,left]of p.list){
      const blow=landing.get(kind+':'+hid)?.shift(),at=now+(blow?.land??190);
      if(blow?.fx&&dmg>0){const a=shotPos(...blow.from),b=shotPos(kind===0?0:1,hid);if(a&&b)spells.hit(blow.fx,hitPoint(a,b,_hit),at,Math.atan2(b.x-a.x,b.y-a.y))}
      if(kind===0){const m=srvMons.get(hid);if(!m)continue;splat(m.x,m.y,dmg,0,at);m.hp=left;m.ag=1;m.hitT=now;m.hurtAt=at;if(left<=0){m.dead=1;m.deadAt=at;if(isBoss(m))bossUntil=0;setTimeout(()=>monsterCry(m,true),Math.max(0,at-now))}} /* it falls when the blow gets there */
      else if(hid===myId){splat(P.x,P.y,dmg,1,at);P.hitT=at;if(!cvyRef.on){S.hp=left;dirty=true}} /* on the convoy the health is the job's, not yours */else{const r=remotes.get(hid);if(r){splat(r.x,r.y,dmg,1,at);r.hitT=now}}}return}
  if(p.t==='shots'){for(const[fromKind,fromId,toKind,toId,look]of p.list)spawnShot(fromKind,fromId,toKind,toId,look);return}
  if(p.t==='work'){works.tell(p.id===myId?'me':p.id,p.skill?p:null);return}
  if(p.t==='worked'){const me=p.id===myId;workScene.paid(me?'me':p.id,me?pl:remotes.get(p.id)?.f);return}
  if(p.t==='hp'){S.hp=p.hp;render();return}
  if(p.t==='died'){SFX.die();works.tell('me',null);P.path=[];P.act=null;P.x=P.px=p.x;P.y=P.py=p.y;return}
  if(p.t==='items'){S.inv=Array(28).fill(null);for(const[sl,k,q]of p.inv){ensureItem(k);S.inv[sl]={id:k,n:q}}
    S.eq8=Array(EQ8.length).fill(null);for(const[sl,k]of p.equip){ensureItem(k);if(sl>=0&&sl<EQ8.length)S.eq8[sl]=k}syncEqMirror();
    S.tools={hatchet:-1,pick:-1};render();
    if(ctx==='bank')openBank();
    else if(ctx==='shopon')openShopOnline();
    else if(ctx==='listings'){if(!box.querySelector('input:focus'))openListings()}
    else if(ctx==='trade')openTrade();
    else if(ctx==='charter')charterUI.refresh();
    else if(ctx&&ctx.startsWith('station:')){const[,kind,shrine]=ctx.split(':');openStation(kind,shrine)}
    else if(ctx&&ctx.startsWith('packcraft:'))openPackCraft(ctx.slice(10))}
  else if(p.t==='charter'){charterUI.told(p);if(tab==='menu')render()}
  else if(p.t==='bank'){S.bank=p.slots.map(([sl,k,q])=>{ensureItem(k);return{id:k,n:q,slot:sl}});if(p.open||ctx==='bank')openBank()}
  else if(p.t==='shop'){shopState={key:p.shop,name:p.name,stock:p.stock,buyRate:p.buyRate,quote:p.quote,purse:p.purse,patron:p.patron,hone:p.hone};if(p.quote)prices.told(p.last);openShopOnline()}
  else if(p.t==='listings'){if(typeof lastPending==='number'&&p.pending>lastPending)SFX.sold();lastPending=p.pending;listingsState=p;prices.told(p.last);openListings()}
  else if(p.t==='achievements'){const prev=srvAch;srvAch=new Set(p.unlocked);srvFavour=p.favour;if(prev)for(const k of p.unlocked)if(!prev.has(k)){const a=(GD.achievements||[]).find(x=>x.key===k);if(a)banner(a.name,'Achievement unlocked',1)}render()}
  else if(p.t==='trade'){tradeState=p;if(p.state==='requested')openTradeRequest(streamer?{...p,partner:'A player'}:p);else if(p.state==='open')openTrade();else{closeDlg();tradeState=null;if(p.state==='declined')msg(p.partner+' does not want to trade.','bad');else if(p.state==='cancelled')msg('The trade was cancelled.','bad')}}
  else if(p.t==='quests'){const was=srvQuests?.story?.court;srvQuests=p;track();showGuideRing(!!p.story?.court);
    if(p.story?.court&&!was)banner(p.story.chapter,'A new arrival',1);else if(was&&!p.story?.court)banner("The Wayfarer's Arrival",'Quest complete +1 Renown',1);if(askLook){askLook=false;const begin=()=>{if(NET.online)openCreate()};
    /* the opening story is for someone who has not begun it, not a veteran who never picked a look */
    const told='hm_told_'+myId;let heard=false;try{heard=!!localStorage.getItem(told)}catch(e){} /* once a device, though nothing has been done yet */
    if(!heard&&p.story&&!p.story.past.length&&!p.story.done)intro(()=>{try{localStorage.setItem(told,'1')}catch(e){}begin()});else begin()}}
  else if(p.t==='patch')openPlant(p.objectId);
  else if(p.t==='patches'){patchState=new Map(p.list.map(([i,c,pa,ra])=>[i,{crop:c,plantedAt:pa,readyAt:ra}]));paintPatches()}
  else if(p.t==='skills'){for(const k in p.xp)S.sk[k]=p.xp[k];S.hp=p.hp;render()}
  else if(p.t==='xp'){S.sk[p.skill]=p.total;if(p.gained<=0){render();return}skillGuide?.gain(p.skill,p.gained);const d=document.createElement('div');d.textContent=`+${p.gained} ${SKN[p.skill]||p.skill}`;$('xpd').appendChild(d);setTimeout(()=>d.remove(),1600);render()}
  else if(p.t==='exposure'){living.exposed(p);if(hearthN||boosts.length)paintBoosts();return}
  else if(p.t==='notices'){wardAlert=p.towns.some(t=>t.alertMs&&t.name===p.here);living.openNotices(p);return}
  else if(p.t==='stop'){living.openStop(p);return}
  else if(p.t==='ride'){living.rode(p);return}
  else if(p.t==='sentry'){sentries.halt(p.x,p.y,P,performance.now());return}
  else if(p.t==='msg'){if(p.kind==='bad')SFX.error();if(p.text.startsWith('Achievement unlocked'))SFX.ach();else if(/^Your \w+ level is now/.test(p.text))SFX.level();else if(p.text.startsWith('You buy')||p.text.startsWith('You sell'))SFX.coin();else if(p.text.startsWith('Discovered '))SFX.level();msg(p.text,p.kind==='level'?'lv':p.kind==='game'?'':p.kind)}
  else if(p.t==='objects'){for(const[i,st]of p.changes)objState(i,st);syncObjs()}
  else if(p.t==='clevel'){const r=remotes.get(p.id);if(r)r.clvl=p.lvl}
  else if(p.t==='wander')wanderTick(p);
  else if(p.t==='look'){const r=remotes.get(p.id);if(r&&p.id!==myId){emotes.stop(p.id);r.look=p.look;const nf=figure(lookToFig(p.look));nf.g.position.copy(r.f.g.position);nf.g.rotation.copy(r.f.g.rotation);scene.remove(r.f.g);r.f.release();r.f=nf;nf.g.userData.rp=r;scene.add(nf.g);r.redress=!!r.eq}}
  else if(p.t==='gear'){const r=remotes.get(p.id);if(r){p.eq.forEach(k=>{if(k)ensureItem(k)});r.eq=p.eq;r.redress=true}}
  else if(p.t==='perks'){renownUI.packet(p);if(tab==='quests'&&jTab==='quests')render()}
  else if(p.t==='boosts'){showBoosts(p.list)}
  else if(p.t==='blaze'){for(const[i,n]of p.list){blaze.set(i,n);const o=obj[i];if(o?.t==='fire'&&o.n!==n)setObj(i,{t:'fire',n})}}
  else if(p.t==='hearth'){hearthN=p.n;paintBoosts();clearInterval(hearthT);hearthT=hearthN?setInterval(paintBoosts,1000):0}
  else if(p.t==='warden'){wardenUI.packet(p)}
  else if(p.t==='standing'){charterRenown=p.renown;deedsUI.standing(p);if(tab==='quests'&&jTab==='quests')render()}
  else if(p.t==='finale')closingScene(p);
  else if(p.t==='errands'){srvErrands=p;if(tab==='quests'&&jTab==='tasks')render()}
  else if(p.t==='crier'){crierQuiet=p.quiet;if(tab==='menu')render()}
  else if(p.t==='tale'){taleUI.packet(p);if(tab==='quests'&&jTab==='tale')render()}
  else if(p.t==='deeds'){questsDone=p.list.filter(d=>d.done&&d.id!=='E00').length;deedsUI.packet(p);paintShortcuts();track();if(tab==='quests'&&jTab==='quests')render()}
  else if(p.t==='belt'||p.t==='prefs'||p.t==='presets'){beltUI.packet(p);if(p.t==='prefs')loot.load(p.filter);if(p.t!=='presets')render()}
  else if(p.t==='kept'){for(const i of p.ids)keptIds.add(i)}
  else if(p.t==='ground'){for(const[gid,k,q,x,y]of p.add)groundAdd(gid,k,q,x,y);for(const gid of p.gone)groundGone(gid)}}
/* The server's map and ours must be the same one. The site is published a few minutes before the
   server, so either side can be the older: reload once if it may be us, otherwise wait it out. */
let worldTries=0,worldNote=null;
function worldMessage(text){if(!worldNote){worldNote=document.createElement('div');worldNote.id='worldnote';worldNote.setAttribute('role','alert');worldNote.style.cssText='position:fixed;left:12px;right:12px;top:30%;z-index:100000;padding:16px;text-align:center;line-height:1.5;background:#171310;color:#f3e7c8;border:1px solid #7a5a24;border-radius:12px';document.body.appendChild(worldNote)}
  worldNote.textContent=text;worldNote.hidden=!text}
function worldOk(w){let done=null;try{done=sessionStorage.getItem('hm_reload')}catch(e){}
  let v=versionVerdict({hash:worldMeta.hash,version:WORLD_VERSION},w,done);
  if(v==='ok'){worldTries=0;if(worldNote)worldMessage('');try{sessionStorage.removeItem('hm_reload')}catch(e){}return true}
  NET.pause();closeLogin();$('netst').textContent='Offline';$('netst').className='wait';
  /* without somewhere to remember the reload, reloading could go round for ever */
  if(v==='reload')try{sessionStorage.setItem('hm_reload',w.worldHash)}catch(e){v='wait'}
  if(v==='reload'){worldMessage('The world has been updated - reloading');setTimeout(()=>location.reload(),1500);return false}
  const wait=retryDelay(worldTries++);
  worldMessage(done&&done===w.worldHash?'Your map and the server\'s still do not match. Close this page and open it again in a few minutes.':`The world is being updated. Trying the server again in ${wait} seconds.`);
  setTimeout(async()=>{await NET.resume();NET.connect(handlers)},wait*1000);return false}
let inSession=false;
const handlers={game:onGame,
  welcome(w){lostVeil(false);if(!worldOk(w))return;hearthN=0;pendingTend=null;blaze.clear();if(!inSession){inSession=true;msgs.length=0;renderChat()}forgetServerView();socialUI.reset();forge.reset();cru.reset();cmdRef.reset();vig.reset();bst.reset();warband.reset();vault.reset();gal.reset();cvyRef.reset();ctlRef.reset();bones.reset();revel.reset();fair.reset();magicUI.reset();emotes.reset();beltUI.reset();deedsUI.reset();renownUI.reset();wardenUI.reset();beasts.reset();keptIds.clear();rung.clear();myId=w.playerId;myName=w.name;myRole=w.role||'player';if(tab==='menu')render();watchReports(myRole==='admin'||myRole==='moderator');S.mode=w.mode||'wayfarer';S.danger=false;S.deepLevel=0;dwState=null;skulls.clear();guarded.clear();snares.clear();dwui.reset();document.body.classList.remove('deepwild');goOnlineMons();if(w.y<WG.deepwildY)gate.crossed();lineY0=null;if(S.mode!=='wayfarer')msg(`You play as ${S.mode==='lone_hearth'?'a':'an'} ${MODEN[S.mode]}.`,'lv');NET.style(S.style||'attack');P.x=P.px=w.x;P.y=P.py=w.y;P.path=[];P.act=null;S.energy=w.energy/100;$('chatin').hidden=false;$('netst').textContent='Online';$('netst').className='on';const ls=$('lsrv');if(ls){ls.className='srv on';ls.querySelector('b').textContent='Online'}msg(`Connected to the Wyrdmere server as ${w.name}.`,'lv');if(w.look){myLook=w.look;setMyFigure(lookToFig(myLook))}else if(!lookAsked){lookAsked=true;askLook=true/* asked once the story state has arrived */}closeLogin()},
  tick(t){const ox=P.x,oy=P.y;P.x=t.you[0];P.y=t.you[1];S.energy=t.you[2]/100;
    if(P.path.length){const here=id(P.x,P.y),k=P.path.indexOf(here);if(k>=0)P.path=P.path.slice(k+1);else if(P.x!==ox||P.y!==oy){}}
    if(P.x!==ox||P.y!==oy)face(P.x,P.y);
    if(pendingPick&&cheb(P.x,P.y,pendingPick.x,pendingPick.y)<=1){const g=grounds.has(pendingPick.gid)?pendingPick.gid:groundAt(pendingPick.x,pendingPick.y);pendingPick=null;if(g!==null)NET.pickup(g)}
    if(pendingTend&&cheb(P.x,P.y,pendingTend.x,pendingTend.y)<=2){const f=pendingTend;pendingTend=null;NET.care('tend',undefined,id(f.x,f.y))}
    for(const m of mons)if(!movedNow.has(m)){m.px=m.x;m.py=m.y}movedNow.clear();
    tick();P.px=ox;P.py=oy;remoteTick(t);revel.tick();lastTick=performance.now();syncObjs()},
  staff(id,role){if(id===myId){myRole=role||'player';return}const r=remotes.get(id);if(r)r.staff=role},
  chat(from,ch,text,staff){if(ch!=='system'&&muted.has(from.toLowerCase()))return;const pre=ch==='global'?'[World] ':'';msg(`${pre}${from}: ${text}`,'chat',ch!=='system'&&from!==myName?from:'',staff?{role:staff,at:pre.length}:null);if(ch!=='system')setBubble(from,text)},
  error(code,m){if(code==='cannot_move'){P.path=[];P.act=null}msg(m,'bad')},
  closed(r){lostVeil(r==='reconnecting');socialUI.reset();if(r!=='reconnecting'){inSession=false;fair.reset();magicUI.reset()}forge.reset();cru.reset();cmdRef.reset();vig.reset();bst.reset();warband.reset();vault.reset();gal.reset();cvyRef.reset();ctlRef.reset();bones.reset();workScene.clear();closeForum();closeReport();watchReports(false);if(r!=='reconnecting')staffPanel.close();if(r!=='reconnecting'){myRole='player';if(tab==='menu')render()}$('netst').textContent=r==='reconnecting'?'Retrying…':'Offline';$('netst').className=r==='reconnecting'?'wait':'';myBubble=null;const ls=$('lsrv');if(ls){ls.className='srv';ls.querySelector('b').textContent=r==='reconnecting'?'Reconnecting':'Offline'}if(r!=='reconnecting'){$('chatin').hidden=true;for(const i of[...remotes.keys()])remoteGone(i);for(const g of[...grounds.keys()])groundGone(g);for(const[i,o]of srvObj)obj[i]=o;srvObj.clear();goOfflineMons();emotes.reset();beltUI.reset();deedsUI.reset();keptIds.clear();loot.load(null);S.danger=false;S.deepLevel=0;document.body.classList.remove('deepwild');syncObjs();try{load(JSON.parse(blank));load(JSON.parse(localStorage.getItem(KEY)||'null'))}catch(e){}render();const why=LOST[r];if(why){closeDlg();msg(why,'bad');loginView('login',why)}}}};
/* Said on the start screen, so that a lost session can never be mistaken for the game going on. */
const LOST={logged_in_elsewhere:'You logged in somewhere else, so this screen was signed out.',kicked_by_staff:'Staff have disconnected you. You can log in again unless your account is banned.',session_expired:'Your session has ended. Log in again to carry on.'};
/* While the connection is being found again nothing can be done, so nothing is let through to the game. */
function lostVeil(on){let v=$('lost');if(!v){if(!on)return;v=document.createElement('div');v.id='lost';v.setAttribute('role','alert');v.innerHTML='<div class="wood"><b>Reconnecting…</b><p>The connection dropped. Your character is safe on the server.</p></div>';document.body.appendChild(v)}v.hidden=!on}
/* Muting is this device's own choice: a muted player's chat and speech bubbles are simply not shown here. */
const muted=new Set((()=>{try{return JSON.parse(localStorage.getItem('wyrdmere.muted')||'[]')}catch(e){return[]}})());
function setMute(name,on){const k=name.toLowerCase();if(on)muted.add(k);else muted.delete(k);try{localStorage.setItem('wyrdmere.muted',JSON.stringify([...muted]))}catch(e){}msg(on?`You will not see chat from ${name} on this device. Type /unmute ${name} to undo it.`:`You will see chat from ${name} again.`,'lv')}
$('chatin').addEventListener('keydown',e=>{if(e.key!=='Enter')return;const v=e.target.value.trim();if(!v)return;if(v==='/give'&&NET.online&&myRole==='admin'){e.preventDefault()/* or this Enter presses the panel's Close button */;e.target.value='';e.target.blur();staffPanel.open(`player-${myId}`);return}const m=/^\/(un)?mute\s+(\S+)$/i.exec(v);if(m){if(socialUI.mute(m[2],!m[1])){if(m[1])setMute(m[2],false)}else setMute(m[2],!m[1]);e.target.value='';return}if(socialUI.typed(v)){e.target.value='';return}if(emotes.command(v)){e.target.value='';e.target.blur();return}const g=v.startsWith('/g ');NET.chat(g?v.slice(3):v,g?'global':'local');e.target.value=''});
function closeLogin(){$('login').classList.remove('open')}
function openNews(){dialog(`<h2>Wyrdmere News</h2><p><b style="color:var(--gold)">Wyrdmere is live.</b> The realm is open: create an account, confirm your email, and your character saves on the server — log in on any device and carry on where you left off.</p><p><b>The great widening.</b> The realm is many times larger, with the same towns and villages spread across it, so everyone wakes in Hollowmere. Your items, bank and levels are safe, and anything you had growing is back in your bank as seed.</p><p><b>The Deepwild lies north.</b> Skull signs mark the line. Past it other players can attack you, and it grows deadlier the further you go.</p><p class="muted">Also new: every weapon and suit of armour redrawn, two-handed fighting, furnished buildings, new woods and wilds, pictures of the real items in your pack, and a Report button for players and posts.</p>`,null)}
const lnb=$('lnews');if(lnb)lnb.onclick=()=>openNews();
/* the start screen says whether the server is up before anyone has logged in */
NET.up().then(ok=>{const ls=$('lsrv');if(ls){ls.className=ok?'srv on':'srv';ls.querySelector('b').textContent=ok?'Online':'Offline'}});
/* ---------- forum (in-game overlay; the website has its own) ---------- */
const fwhen=ts=>{const d=new Date(ts);return d.toLocaleDateString([],{day:'numeric',month:'short'})+', '+d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})};
/* Long lists come a screenful at a time. A server that pages says `more`; one that does not sends the whole (capped) list, revealed from memory. */
const THREADS_PAGE=15,POSTS_PAGE=20;
function showMore(list,rows,more,size,row,next,all){const btn=document.createElement('button');let shown=0;
  const show=n=>{list.insertAdjacentHTML('beforeend',rows.slice(shown,shown+n).map(row).join(''));shown=Math.min(rows.length,shown+n);btn.textContent='Show more';btn.hidden=shown>=rows.length&&!more};
  btn.onclick=async()=>{btn.disabled=true;try{if(more&&rows.length-shown<size){const p=await next(rows[rows.length-1]);rows.push(...p.rows);more=!!p.more&&p.rows.length>0}show(size)}catch(e){btn.textContent='Could not load more. Try again'}btn.disabled=false};
  list.after(btn);show(all?rows.length:size)}
function openForum(){$('forum').classList.add('open');forumBoards()}
function closeForum(){$('forum').classList.remove('open')}
$('fclose').onclick=closeForum;$('fback').onclick=()=>forumBoards();
const fPostBox=(label)=>NET.hasSession()?`<textarea id="ftext" maxlength="2000" placeholder="Write as ${esc(myName||'your character')}…"></textarea><div class="row"><button id="fpost" class="sel">${label}</button><span class="fnote" id="fnote"></span></div>`:`<p class="fnote">You are reading as a guest. <button id="flogin" class="lnk">Log in with your game account</button> to post — the forum uses the same login as the game.</p>`;
function fBindLogin(){const b=$('flogin');if(b)b.onclick=()=>{closeForum();loginView('login')}}
async function forumBoards(){$('ftitle').textContent='Forum';$('fback').hidden=true;const b=$('fbody');b.innerHTML='<p class="fnote">Loading…</p>';
  try{const d=await NET.forumGet('/boards');b.innerHTML=d.boards.map(x=>`<button class="frow" data-b="${x.id}"><span class="ft">${esc(x.name)}</span><span>${esc(x.desc)}</span><span class="fm">${x.threads} thread${x.threads===1?'':'s'}${x.latest?` · latest “${esc(x.latest.title)}” by ${badgeHTML(x.latest.staff)}${esc(x.latest.authorName)}`:''}</span></button>`).join('');
    b.querySelectorAll('[data-b]').forEach(el=>el.onclick=()=>forumThreads(el.dataset.b,d.boards.find(x=>x.id===el.dataset.b)))}catch(e){b.innerHTML=`<p class="fnote bad">${esc(e.message)}</p>`}}
async function forumThreads(boardId,board){$('ftitle').textContent=board?board.name:'Board';$('fback').hidden=false;$('fback').onclick=()=>forumBoards();const b=$('fbody');b.innerHTML='<p class="fnote">Loading…</p>';
  try{const url=`/threads?board=${encodeURIComponent(boardId)}&limit=${THREADS_PAGE}`,d=await NET.forumGet(url);
    const canStart=!board?.staffPost||(myRole==='admin'||myRole==='moderator');
    b.innerHTML=(NET.hasSession()&&canStart?`<input id="ftitle2" class="ftext" maxlength="80" placeholder="New thread title…">${fPostBox('Start thread')}`:board?.staffPost?'<p class="fnote">Announcements are posted by the Wyrdmere team. You can still reply to them.</p>':fPostBox('Start thread'))+(d.threads.length?'<div id="flist" style="display:flex;flex-direction:column;gap:6px"></div>':'<p class="fnote">No threads yet. Start the first one.</p>');
    if(!NET.hasSession())fBindLogin();
    if(d.threads.length){const list=$('flist');list.onclick=e=>{const el=e.target.closest('[data-t]');if(el)forumThread(+el.dataset.t,boardId,board)};
      showMore(list,d.threads,!!d.more,THREADS_PAGE,t=>`<button class="frow" data-t="${t.id}"><span class="ft">${esc(t.title)}</span><span class="fm">by ${badgeHTML(t.staff)}${esc(t.author)} · ${t.posts} post${t.posts===1?'':'s'} · last ${fwhen(t.lastAt)}</span></button>`,async last=>{const p=await NET.forumGet(`${url}&before=${last.id}`);return{rows:p.threads,more:p.more}})}
    const pb=$('fpost');if(pb)pb.onclick=async()=>{const note=$('fnote');try{const r=await NET.forumPost('/threads',{board:boardId,title:$('ftitle2').value,body:$('ftext').value});forumThread(r.id,boardId,board)}catch(e){note.textContent=e.message;note.classList.add('bad')}}}
  catch(e){b.innerHTML=`<p class="fnote bad">${esc(e.message)}</p>`}}
/* toEnd follows every page, so that a reply just posted is on screen. */
async function forumThread(id,boardId,board,toEnd,focus){$('fback').hidden=false;const b=$('fbody');b.innerHTML='<p class="fnote">Loading…</p>';
  try{const url=`/threads/${id}?limit=${toEnd?200:POSTS_PAGE}`,after=async last=>{const p=await NET.forumGet(`${url}&after=${last.id}`);return{rows:p.posts,more:p.more}},d=await NET.forumGet(url);$('ftitle').textContent=d.thread.title;
    while(toEnd&&d.more&&d.posts.length){const p=await after(d.posts[d.posts.length-1]);d.posts.push(...p.rows);d.more=!!p.more&&p.rows.length>0}
    b.innerHTML='<div id="flist" style="display:flex;flex-direction:column;gap:6px"></div>'+fPostBox('Reply');
    showMore($('flist'),d.posts,!!d.more,POSTS_PAGE,p=>`<div class="fpost" data-post="${p.id}"><div class="fh"><b>${badgeHTML(p.staff)}${esc(p.author)}</b><span>${fwhen(p.at)}</span></div><p>${esc(p.body)}</p>${NET.online&&NET.hasSession()&&p.author.toLowerCase()!==myName.toLowerCase()?`<div class="fa"><button type="button" class="freport" data-report="${p.id}" data-by="${esc(p.author)}" aria-label="Report this post by ${esc(p.author)}">Report</button></div>`:''}</div>`,after,toEnd);
    $('flist').onclick=e=>{const r=e.target.closest('[data-report]');if(r)reportPost(+r.dataset.report,r.dataset.by)};
    if(focus){const el=$('flist').querySelector(`[data-post="${focus}"]`);if(el){el.classList.add('found');el.scrollIntoView({block:'center'})}}
    else if(toEnd)$('flist').lastElementChild?.scrollIntoView({block:'nearest'});
    if(!NET.hasSession())fBindLogin();
    const pb=$('fpost');if(pb)pb.onclick=async()=>{const note=$('fnote');try{await NET.forumPost(`/threads/${id}/posts`,{body:$('ftext').value});forumThread(id,boardId,board,true)}catch(e){note.textContent=e.message;note.classList.add('bad')}};
    $('fback').onclick=()=>boardId?forumThreads(boardId,board):forumBoards()}
  catch(e){b.innerHTML=`<p class="fnote bad">${esc(e.message)}</p>`}}
/* The start screen. The email, and only the email, can be remembered on this device. */
const EMAILKEY='hm_email';
const remembered=()=>{try{return localStorage.getItem(EMAILKEY)||''}catch(e){return''}};
const remember=v=>{try{v?localStorage.setItem(EMAILKEY,v):localStorage.removeItem(EMAILKEY)}catch(e){}};
function soundButtons(){$('lsfx').setAttribute('aria-pressed',String(!SFX.muted));$('lmus').setAttribute('aria-pressed',String(SFX.musicOn));
  const a=$('sfxbtn'),b=$('musicbtn');if(a)a.innerHTML=SFX.muted?ICON.off:ICON.on;if(b)b.style.opacity=SFX.musicOn?'1':'.35';
  $('lsfx').querySelector('.sico').innerHTML=SFX.muted?ICON.off:ICON.on}
$('lsfx').onclick=()=>{SFX.toggle();soundButtons()};$('lmus').onclick=()=>{SFX.toggleMusic();soundButtons()};
let loginBusy=false;
/* The login screen fits the window instead of scrolling: whatever is still too tall is drawn smaller, down to 70% (80% on touch screens).
   A phone's keyboard also shortens the window; the size is left alone then, so the box being typed in stays readable. */
function fitLogin(){const L=$('login');if(!L.classList.contains('open')||(matchMedia('(pointer:coarse)').matches&&/^(INPUT|SELECT)$/.test(document.activeElement?.tagName)))return;
  const least=matchMedia('(pointer:coarse)').matches?.8:.7;let z=1;L.style.setProperty('--fit','1');
  for(let i=0;i<4&&L.scrollHeight>L.clientHeight&&z>least;i++){z=Math.max(least,z*L.clientHeight/L.scrollHeight-.004);L.style.setProperty('--fit',z.toFixed(3))}}
addEventListener('resize',fitLogin);new MutationObserver(fitLogin).observe($('login').querySelector('.lb'),{childList:true,subtree:true,characterData:true});document.fonts?.ready.then(fitLogin);
function loginView(view,note){const L=$('login');L.classList.add('open');soundButtons();
  const f=(id,label,type,ac,extra='')=>`<div class="fg"><label for="${id}">${label}</label><div class="field"><input id="${id}" type="${type}" autocomplete="${ac}" required ${extra}>${type==='password'?`<button type="button" class="peek" data-peek="${id}" aria-label="Show password" aria-pressed="false">Show</button>`:''}</div></div>`;
  const em=(id,ac)=>f(id,'Email','email',ac,'autocapitalize="none" spellcheck="false"');
  const form=(inner,go,label,back,backLabel='Back')=>`<form id="lform" method="post" data-go="${go}">${inner}<div class="lrow"><button id="${go}" type="submit" class="sel">${label}</button><button id="${back}" type="button">${backLabel}</button></div></form>`;
  const signIn=`<p class="llead">Play online with others, or keep playing on this device.</p>`
    +form(em('le','username')+f('lp','Password','password','current-password','maxlength="128"')+`<label class="lcheck"><input type="checkbox" id="lrem"${remembered()?' checked':''}> Remember my email</label>`,'do-login','Log in','go-reg','Create account')
    +`<div class="llinks"><button type="button" id="go-off" class="lnk">Play offline</button><button type="button" id="go-forgot" class="lnk">Forgot password?</button></div>`;
  const v={start:signIn,login:signIn,
    reg:`<h2 tabindex="-1">Create account</h2>`+form(f('rn','Character name','text','nickname','minlength="3" maxlength="12"')+em('re','email')+f('rp','Password (10+ characters)','password','new-password','minlength="10" maxlength="128"')+`<div class="fg"><label for="rm">How you play</label><div class="field"><select id="rm"><option value="wayfarer">Wayfarer: the standard way</option><option value="lone_hearth">Lone Hearth: only use what you gather and earn yourself</option><option value="emberbound">Emberbound: one life, then you carry on as a Wayfarer</option></select></div></div><label class="lcheck"><input type="checkbox" id="rage" required> I am 13 or over</label><p>Creating an account means you agree to the Terms of Use.</p>`,'do-reg','Create','go-start'),
    forgot:`<h2 tabindex="-1">Reset password</h2>`+form(em('fe','username'),'do-forgot','Send link','go-login'),
    reset:`<h2 tabindex="-1">Choose a new password</h2>`+form(f('np','New password (10+ characters)','password','new-password','minlength="10" maxlength="128"'),'do-reset','Save','go-start')}[view];
  L.querySelector('.lb').innerHTML=v+`<p class="note" role="alert">${esc(note||'')}</p><p class="llegal"><a href="/terms" target="_blank" rel="noopener">Terms of Use</a> · <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a></p>`;
  L.scrollTop=0;
  if($('le')){$('le').value=remembered();$('lrem').onchange=e=>{if(!e.target.checked)remember('')}}
  L.querySelectorAll('[data-peek]').forEach(b=>b.onclick=()=>{const i=$(b.dataset.peek),on=i.type==='password';i.type=on?'text':'password';b.textContent=on?'Hide':'Show';b.setAttribute('aria-pressed',String(on))});
  const n=L.querySelector('.note');
  const run=async(fn,btn)=>{if(loginBusy)return;loginBusy=true;if(btn)btn.disabled=true;n.textContent='One moment…';
    try{await fn()}catch(e){n.textContent=e instanceof TypeError?'Could not reach the server. Check your connection and try again.':e.message;
      if(e.code==='bad_credentials'){const email=$('le').value,a=document.createElement('button');a.type='button';a.className='lnk';a.id='go-resend';a.textContent='Send the confirmation link again';
        a.onclick=()=>run(async()=>{await NET.resend(email);n.textContent='A new link is on its way. Check your email.'},a);n.append(document.createElement('br'),a)}}
    loginBusy=false;if(btn)btn.disabled=false};
  const go=(id,to)=>{const b=$(id);if(b)b.onclick=()=>{loginView(to);L.querySelector('h2')?.focus()}};
  go('go-login','login');go('go-reg','reg');go('go-start','start');go('go-forgot','forgot');
  const off=$('go-off');if(off)off.onclick=()=>{closeLogin();if(!S.story.seen)intro()};
  const act={
    'do-login':async()=>{const email=$('le').value,keep=$('lrem').checked;await NET.login(email,$('lp').value);remember(keep?email.trim():'');$('lp').value='';n.textContent='Entering the world…';NET.connect(handlers)},
    'do-reg':async()=>{const r=await NET.register($('re').value,$('rp').value,$('rn').value,$('rm').value,$('rage').checked);loginView('login',r.message)},
    'do-forgot':async()=>{const r=await NET.requestReset($('fe').value);loginView('login',r.message)},
    'do-reset':async()=>{await NET.resetPassword(new URLSearchParams(location.search).get('token')||'',$('np').value);history.replaceState(null,'','/play');loginView('login','Password changed. Log in with your new password.')}};
  fitLogin();
  const fm=$('lform');fm.onsubmit=e=>{e.preventDefault();run(act[fm.dataset.go],$(fm.dataset.go))}}
function confirmLogout(){dialog('<h2>Log out?</h2><p>Your character is saved on the server.</p><div class="row"><button id="lo" class="sel">Log out</button></div>',()=>{$('lo').onclick=async()=>{await NET.logout();closeDlg();loginView('start','Logged out.')}})}
(async()=>{const q=new URLSearchParams(location.search),tok=q.get('token');
  if(tok&&location.pathname.endsWith('/verify')){try{await NET.verify(tok);loginView('login','Email confirmed. You can log in now.')}catch(e){loginView('login',e.message)}history.replaceState(null,'','/play');return}
  if(tok&&location.pathname.endsWith('/reset'))return loginView('reset');
  if(await NET.resume())NET.connect(handlers);else loginView('start')})();
}
