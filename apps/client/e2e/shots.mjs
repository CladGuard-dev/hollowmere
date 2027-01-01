// Screenshot rig: loads the real client offline in Chrome (software GL is fine), freezes the
// render loop, and renders only the frames asked for.
//   node e2e/shots.mjs <outDir> journey        walk the realm and print memory, stall and streaming figures
//   node e2e/shots.mjs <outDir> [sceneName ...]      PORT=5199  QUALITY=low|medium|high  SIZE=phone|narrow|landscape|wide|desktop  UI=1 (keep the interface on screen)
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { studioScenes } from './studio.mjs';

const [out = '/tmp/shots', ...only] = process.argv.slice(2);
const PORT = Number(process.env.PORT ?? 5199), QUALITY = process.env.QUALITY ?? 'medium';
const viewport = process.env.SIZE === 'strip' ? { width: 2200, height: 720 } : process.env.SIZE === 'big' ? { width: 1400, height: 1000 } : process.env.SIZE === 'desktop' ? { width: 1280, height: 720 } : process.env.SIZE === 'phone' ? { width: 412, height: 780 } : process.env.SIZE === 'narrow' ? { width: 360, height: 740 } : process.env.SIZE === 'landscape' ? { width: 780, height: 360 } : process.env.SIZE === 'wide' ? { width: 915, height: 412 } : { width: 640, height: 640 };
mkdirSync(out, { recursive: true });
// `at` runs in the page with HM_SHOT as its argument and returns {x, y}.
const S = (name) => `(h)=>{const s=h.settlements.find(q=>q.name===${JSON.stringify(name)});return{x:s.x,y:s.y+4}}`;
const nearObj = (t, k) => `(h)=>{const s=h.start;for(let r=0;r<400;r++){let b=null,d=1e9;for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r?1:2*r||1){const x=s.x+i,y=s.y+j,o=h.obj[y*h.W+x];if(!o||o.t!==${JSON.stringify(t)}||(${JSON.stringify(k ?? null)}&&o.k!==${JSON.stringify(k ?? null)}))continue;const q=Math.hypot(i,j);if(q<d){d=q;b={x,y:y+3}}}if(b)return b}return s}`;
// an open patch of grass, away from houses and trees, for judging models
const OPEN = `(h)=>{const s=h.start;for(let r=14;r<200;r++)for(let a=0;a<40;a++){const x=Math.round(s.x+Math.cos(a/40*6.283)*r),y=Math.round(s.y+Math.sin(a/40*6.283)*r);let ok=1;for(let j=-5;j<=4&&ok;j++)for(let i=-5;i<=5;i++){const k=(y+j)*h.W+x+i,t=h.tiles[k];if(h.obj[k]||(t!==0&&t!==8&&t!==2)){ok=0;break}}if(ok)return{x,y}}return s}`;
// the spot nearest Hollowmere that is well inside one region (see REGION in the world generator)
const COUNTRY = (k, way = false, north = false) => `(h)=>{const s=h.start;let b=s,d=1e9;const is=(x,y)=>x>0&&y>0&&x<h.W&&y<h.H&&h.region(x,y)===${k};
  for(let y=20;y<h.H-20;y+=3)for(let x=20;x<h.W-20;x+=3){if(${north}&&y>h.deepwildY-60)continue;if(!${north}&&y<h.deepwildY+40)continue;const t=h.tiles[y*h.W+x];if(${way}?!(t===2||t===10):(t===1||t===4||t===5))continue;
    const q=Math.hypot(x-s.x,y-s.y);if(q<d&&is(x,y)&&is(x-24,y)&&is(x+24,y)&&is(x,y-24)&&is(x,y+24)){d=q;b={x,y}}}return b}`;
const BORDER = `(h)=>{const s=h.start,y=h.deepwildY;for(let r=0;r<h.W;r++)for(const x of[s.x+r,s.x-r])if(h.obj[y*h.W+x]?.t==='wildsign')return{x,y:y+4};return{x:s.x,y:y+4}}`;
// the Deepwild: rows south (+) or north (-) of the line, and a spot at a given depth
const LINE = (dy) => `(h)=>{const s=h.start,y=h.deepwildY;for(let r=0;r<h.W;r++)for(const x of[s.x+r,s.x-r])if(h.obj[y*h.W+x]?.t==='wildsign')return{x:x-2,y:y+(${dy})};return{x:s.x,y:y+(${dy})}}`;
const DEPTH = (level) => `(h)=>{const x=h.start.x,y=h.deepwildY-1-(${level}-1)*10-4;for(let r=0;r<200;r++)for(const i of[x+r,x-r]){const t=h.tiles[y*h.W+i];if((t===0||t===8)&&!h.obj[y*h.W+i])return{x:i,y}}return{x,y}}`;
// others standing about, in gear, some near enough in level to be a threat
const FOLK = `[{name:'Morrec',dx:-2,dy:-2,level:40,eq:['iron_longsword','iron_full_helm','iron_platebody','iron_platelegs','iron_gauntlets','iron_greaves','iron_kiteshield',null]},
  {name:'Sella',dx:2,dy:-3,level:44,eq:['yew_longbow',null,null,null,null,null,null,null]},
  {name:'Old Harn',dx:3,dy:0,level:99,eq:['tin_shortsword',null,null,null,null,null,null,null]}]`;
const dw = (level, extra = '') => `(h)=>{h.combat(37);h.zone(${level});${extra}}`;
const DEEPWILD = {
  line_south: { at: LINE(5), hour: 13, yaw: 0.2, pitch: 0.55, dist: 13 },
  line_north: { at: LINE(-4), hour: 13, yaw: 3.35, pitch: 0.55, dist: 13 },
  line_night: { at: LINE(4), hour: 23, yaw: 0.2, pitch: 0.55, dist: 12 },
  line_close: { at: LINE(2), hour: 15, yaw: 0.7, pitch: 0.4, dist: 7 },
  warn: { at: LINE(4), hour: 13, yaw: 0.2, pitch: 0.55, dist: 13, run: '(h)=>h.warn()' },
  enter: { at: DEPTH(1), hour: 13, yaw: 0.4, pitch: 0.55, dist: 13, run: dw(1), then: '(h)=>h.note()' },
  dw1: { at: DEPTH(1), hour: 13, yaw: 0.4, pitch: 0.55, dist: 13, run: dw(1) },
  dw15: { at: DEPTH(15), hour: 13, yaw: 0.4, pitch: 0.55, dist: 13, run: dw(15, `h.others(${FOLK})`) },
  dw45: { at: DEPTH(45), hour: 13, yaw: 0.4, pitch: 0.55, dist: 13, run: dw(45, `h.others(${FOLK})`) },
  dw45night: { at: DEPTH(45), hour: 23, yaw: 0.4, pitch: 0.55, dist: 13, run: dw(45, `h.others(${FOLK})`) },
  inspect: { at: DEPTH(15), hour: 13, yaw: 0.4, pitch: 0.55, dist: 13, run: dw(15, `h.others(${FOLK});h.inspect(0)`), then: "()=>document.head.insertAdjacentHTML('beforeend','<style>#dlg.open{display:flex!important}</style>')" },
  gear: { at: LINE(14), hour: 14, yaw: 0, pitch: 0.4, dist: 6, run: `(h)=>{h.combat(37);h.others(${FOLK})}` },
  crowd: { at: OPEN, hour: 13, yaw: 0, pitch: 0.8, dist: 17, run: `(h)=>{const sets=[${['tin', 'bronze', 'iron', 'blacksteel', 'cobalt'].map((m) => `['${m}_longsword','${m}_full_helm','${m}_platebody','${m}_platelegs','${m}_gauntlets','${m}_greaves','${m}_kiteshield',null]`).join(',')}];
    h.others(Array.from({length:30},(_,i)=>({name:'P'+i,dx:(i%6)*1.4-3.5,dy:Math.floor(i/6)*1.4-3,level:30+i,eq:sets[i%5]})));console.log('draws per geared figure',Math.max(...Array.from({length:30},(_,i)=>h.drawsOf(i))))}` },
};
const MONS1 = ['mudling', 'sheep', 'boar', 'thornwolf', 'duskbear', 'weavespider'], MONS2 = ['basilisk', 'rune_moth', 'wyvern', 'wraith', 'gloomdrake', 'void_beast'];
// every region at the player's height and from higher up
const regionScene = (k, north, hour = 12) => ({ at: COUNTRY(k, false, north), hour, yaw: 0.5, pitch: 0.3, dist: 9 });
const LAND = { grassland: [0, false], forest: [1, false], marshland: [2, false], fells: [3, false], lakeland: [4, false], gallows: [5, true], ashen: [6, true], crags: [7, true] };
// a place well inside the Deepwild at a share of the way north
const NORTH = (f) => `(h)=>{const s=h.start,y0=Math.round(h.deepwildY*(1-${f}));const dry=(x)=>{for(let j=-20;j<=8;j+=4)for(let i=-12;i<=12;i+=4)if(h.tiles[(y0+j)*h.W+x+i]===1)return false;return true};for(let r=0;r<900;r+=3)for(const x of[s.x+r,s.x-r]){const t=h.tiles[y0*h.W+x];if(t!==1&&t!==9&&t!==5&&!h.obj[y0*h.W+x]&&dry(x))return{x,y:y0}}return{x:s.x,y:y0}}`;
// the highway a little way out of Hollowmere
const HIGHWAY = `(h)=>{const s=h.start;for(let r=40;r<200;r++)for(let a=0;a<72;a++){const x=Math.round(s.x+Math.cos(a/72*6.283)*r),y=Math.round(s.y+Math.sin(a/72*6.283)*r);const T=(i,j)=>h.tiles[(y+j)*h.W+x+i];let ok=T(0,0)===10;for(let i=-8;i<=8&&ok;i++)ok=T(i,0)===10;if(ok&&h.region(x,y)===0)return{x,y}}return s}`;
const WOODS8 = ['ash', 'oak', 'yew', 'ironwood', 'silverbark', 'ghostwood', 'starwood', 'celestial'], ORES8 = ['tin', 'copper', 'iron', 'coal', 'cobalt', 'gold', 'gloomstone', 'void'];
const geos = (keys, cols, dx, dz, pitch) => st({ items: keys.map((geo) => ({ geo })), cols, dx, dz, pitch, ground: 0x3c4228 });
// The studio: models alone on a bare floor, for judging shape, gear and draw calls.
const st = (studio) => ({ at: OPEN, hour: studio.hour ?? 12, yaw: 0, pitch: 0.35, dist: 8, studio });
const STUDIO = Object.fromEntries(Object.entries(studioScenes()).map(([k, v]) => [k, st(v)]));
const MODELS = {
  woods8: geos(WOODS8, 8, 2.9, 3, 0.1),
  woodsnear: geos(WOODS8, 4, 2.9, 4, 0.22),
  woodshapes: geos(WOODS8.flatMap((k) => [`${k}~1`]).concat(WOODS8.map((k) => `${k}~2`)), 8, 2.9, 5, 0.3),
  deadwoods: geos(['pine', 'pine~1', 'pine~2', 'deadtree', 'deadtree~lean', 'deadtree~split', 'deadtree~gibbet', 'deadtree~gibbet2'], 8, 2.7, 3, 0.1),
  ores8: geos([...ORES8, 'rockx'], 5, 1.7, 1.9, 0.5),
};
export const SCENES = {
  ...MODELS,
  village: { at: S('Hollowmere'), hour: 11, yaw: 0.55, pitch: 0.6, dist: 14 },
  close: { at: S('Hollowmere'), hour: 15, yaw: 0.2, pitch: 0.35, dist: 5 },
  dusk: { at: S('Hollowmere'), hour: 18.5, yaw: 2.4, pitch: 0.4, dist: 12 },
  night: { at: S('Hollowmere'), hour: 23, yaw: 0.55, pitch: 0.5, dist: 12 },
  capital: { at: S('Varnholt'), hour: 12, yaw: 0.7, pitch: 0.6, dist: 20 },
  town: { at: S('Duskwater'), hour: 10, yaw: 1.2, pitch: 0.55, dist: 16 },
  oaks: { at: nearObj('tree', 'oak'), hour: 13, yaw: 0.4, pitch: 0.45, dist: 11 },
  water: { at: nearObj('spot'), hour: 16, yaw: 1.8, pitch: 0.45, dist: 13 },
  shore: { at: nearObj('spot'), hour: 11, yaw: 0.2, pitch: 0.75, dist: 10 },
  rocks: { at: nearObj('rock', 'iron'), hour: 14, yaw: 0.4, pitch: 0.5, dist: 9 },
  people: { at: nearObj('npc', 'villager'), hour: 13, yaw: 0.15, pitch: 0.25, dist: 5 },
  border: { at: BORDER, hour: 13, yaw: 0.25, pitch: 0.42, dist: 11 },
  deep: { at: COUNTRY(6, false, true), hour: 14, yaw: 0.6, pitch: 0.45, dist: 14 },
  marsh: { at: COUNTRY(2), hour: 10, yaw: 0.8, pitch: 0.5, dist: 14 },
  highlands: { at: COUNTRY(3), hour: 15, yaw: 2.2, pitch: 0.42, dist: 15 },
  lakes: { at: COUNTRY(4), hour: 17, yaw: 0.4, pitch: 0.5, dist: 16 },
  forestroad: { at: COUNTRY(1, true), hour: 12, yaw: 0.3, pitch: 0.45, dist: 13 },
  monsters1: { at: OPEN, hour: 12, yaw: 0, pitch: 0.35, dist: 8, lineup: MONS1 },
  monsters2: { at: OPEN, hour: 12, yaw: 0, pitch: 0.35, dist: 8, lineup: MONS2 },
  ...Object.fromEntries(Object.entries(LAND).map(([n, [k, north]]) => [n, regionScene(k, north)])),
  ...Object.fromEntries(Object.entries(LAND).map(([n, [k, north]]) => [`${n}high`, { at: COUNTRY(k, false, north), hour: 13, yaw: 2.3, pitch: 0.75, dist: 18 }])),
  deep1: { at: NORTH(0.06), hour: 13, yaw: 0, pitch: 0.34, dist: 10 },
  deep2: { at: NORTH(0.4), hour: 13, yaw: 0, pitch: 0.34, dist: 10 },
  deep3: { at: NORTH(0.85), hour: 13, yaw: 0, pitch: 0.34, dist: 10 },
  deepnight: { at: NORTH(0.5), hour: 23, yaw: 0.4, pitch: 0.45, dist: 11 },
  highway: { at: HIGHWAY, hour: 11, yaw: 1.2, pitch: 0.42, dist: 11 },
  dawnforest: { at: COUNTRY(1, true), hour: 6.3, yaw: 0.9, pitch: 0.34, dist: 11 },
  nightforest: { at: COUNTRY(1, true), hour: 23.5, yaw: 0.3, pitch: 0.45, dist: 11 },
  ...STUDIO,
  // the eight metals standing about at the normal play camera: heavy behind, light in front
  ...Object.fromEntries([['melee_world', 13], ['melee_world_night', 23]].map(([k, hour]) => [k, { at: OPEN, hour, yaw: 0, pitch: 0.62, dist: 11, run: `(h)=>{h.others(Array.from({length:16},(_,i)=>{const m=['tin','bronze','iron','blacksteel','cobalt','goldplate','gloomstone','voidalloy'][i%8],r=Math.floor(i/4),heavy=(i+r+Math.floor(i/8))%2===0;
      return{name:' ',dx:(i%4)*1.35-2.2+(r%2)*0.55,dy:r*2.1-4.6,level:30,eq:[m+'_longsword',...(heavy?['full_helm','platebody','platelegs','heavy_gauntlets','sabatons','kite_shield']:['open_helm','chainbody','greaves','gauntlets','boots','buckler']).map(p=>m+'_'+p),null]}}))}` }])),
  // mages at the normal play camera, casting and carrying
  ...Object.fromEntries([['mage_world', 13], ['mage_world_night', 23]].map(([k, hour]) => [k, { at: OPEN, hour, yaw: 0, pitch: 0.62, dist: 11, run: `(h)=>{h.others(Array.from({length:16},(_,i)=>{const f=['linen','woolweave','arcanesilk','runedvelvet','aethercloth','wraithsilk','gloomweave','voidweave'][i%8],w=['ash','oak','yew','ironwood','silverbark','ghostwood','starwood','celestial'][i%8],r=Math.floor(i/4),heavy=(i+r+Math.floor(i/8))%2===0;
      return{name:' ',dx:(i%4)*1.35-2.2+(r%2)*0.55,dy:r*2.1-4.6,level:30,eq:[w+'_staff_'+['fire','water','air','earth'][(i+r)%4],...(heavy?['battlemage_helm','battlemage_robe','heavy_robe_bottoms','runed_gauntlets','heavy_wizard_boots','arcane_sigil']:['wizard_hat','robe_top','robe_bottoms','wizard_gloves','wizard_boots','spellbook']).map(p=>f+'_'+p),null]}}))}` }])),
  ...DEEPWILD,
  // the eight hides at the normal play camera: the reinforced behind with crossbows, scouts in front with bows
  ...Object.fromEntries([['hide_world', 13], ['hide_world_night', 23]].map(([k, hour]) => [k, { at: OPEN, hour, yaw: 0, pitch: 0.62, dist: 11, run: `(h)=>{h.others(Array.from({length:16},(_,i)=>{const n=i%8,m=['leather','studded','wolfpelt','basilisk','wyvern','shadowpelt','gloomscale','voidhide'][n],w=['ash','oak','yew','ironwood','silverbark','ghostwood','starwood','celestial'][n],r=Math.floor(i/4),heavy=i<8;
      return{name:' ',dx:(i%4)*1.35-2.2+(r%2)*0.55,dy:r*2.1-4.6,level:30,eq:[w+'_'+(heavy?'crossbow':i%2?'longbow':'shortbow'),...(heavy?['heavy_coif','reinforced_body','heavy_chaps','heavy_vambraces','heavy_boots']:['coif','ranger_body','chaps','vambraces','boots']).map(p=>m+'_'+p),null,m+'_'+(heavy?'heavy_cloak':'quiver')]}}))}` }])),
  // the worn gear screen and another player's inspect panel with a two-handed weapon (run with SIZE=phone UI=1)
  gear_two: { at: OPEN, hour: 13, yaw: 0, pitch: 0.5, dist: 8, run: `(h)=>{h.wear(['iron_battleaxe','iron_full_helm','iron_platebody',null,null,null,null,null]);document.querySelector('#tabs [data-t=gear]').click()}` },
  gear_bow: { at: OPEN, hour: 13, yaw: 0, pitch: 0.5, dist: 8, run: `(h)=>{h.wear(['yew_longbow',null,null,null,null,null,null,null]);document.querySelector('#tabs [data-t=gear]').click()}` },
  inspect_two: { at: OPEN, hour: 13, yaw: 0, pitch: 0.5, dist: 8, run: `(h)=>{h.others([{name:'Morrec',dx:1,dy:-2,level:40,eq:['iron_twohander','iron_full_helm','iron_platebody',null,null,null,'iron_kite_shield',null]}]);h.inspect(0)}`, then: "()=>document.head.insertAdjacentHTML('beforeend','<style>#dlg.open{display:flex!important}</style>')" },
};
// cloaks in the running game: the player really moves (run with SIZE=phone), so this exercises the live sway, not the studio's still poses
const CAPED = "[['cobalt_longsword','cobalt_open_helm','cobalt_chainbody','cobalt_greaves','cobalt_gauntlets','cobalt_boots',null,'cobalt_cape'],['yew_longbow','wolfpelt_coif','wolfpelt_ranger_body','wolfpelt_chaps','wolfpelt_vambraces','wolfpelt_boots',null,'wolfpelt_heavy_cloak'],['yew_staff_fire','arcanesilk_wizard_hat','arcanesilk_robe_top','arcanesilk_robe_bottoms',null,null,null,'arcanesilk_mage_cape']]";
for (const [name, gait, eq] of [['cape_world_stand', 0, 0], ['cape_world_walk', 1.67, 0], ['cape_world_run', 3.3, 0], ['cape_world_bow', 3.3, 1], ['cape_world_mage', 1.67, 2]])
  SCENES[name] = { at: OPEN, hour: 13, yaw: 0, pitch: 0.55, dist: 7.5, run: `(h)=>{const c=${CAPED};h.wear(c[${eq}]);h.others(c.map((e,i)=>({name:' ',dx:i*1.5-1.5,dy:-2.2,level:30,eq:e})));window.__from={x:h.at().x,y:h.at().y}}`,
    then: `async(h)=>{const real=performance.now.bind(performance);let t=real();performance.now=()=>t;const{x,y}=window.__from;for(let i=0;i<=45;i++){t+=33;h.walk(x-${gait}*0.033*(45-i),y);h.frame(t)}performance.now=real}` };
// stand just north of a house and swing the camera right round it: the character must show at every yaw
const HOUSE = (where, two) => `(h)=>{const s=h.start,d=q=>Math.hypot((q[0]+q[2])/2-s.x,(q[1]+q[3])/2-s.y);const all=h.houses.filter(q=>q[5]!=='smithy'&&q[5]!=='bank').sort((a,b)=>d(a)-d(b));
  const town=h.settlements.find(q=>q.name==='Duskwater');const t=h.houses.filter(q=>q[5]!=='smithy'&&q[5]!=='bank').sort((a,b)=>Math.hypot(a[0]-town.x,a[1]-town.y)-Math.hypot(b[0]-town.x,b[1]-town.y));
  const q=(${two ? 't' : 'all'})[0],x=Math.round((q[0]+q[2])/2),y=Math.round((q[1]+q[3])/2);return ${where === 'in' ? '{x,y}' : '{x,y:q[1]-2}'}}`;
for (let i = 0; i < 8; i++) SCENES[`behind${i}`] = { at: HOUSE('behind'), hour: 12, yaw: i * Math.PI / 4, pitch: 0.55, dist: 12 };
for (let i = 0; i < 8; i++) SCENES[`tall${i}`] = { at: HOUSE('behind', true), hour: 12, yaw: i * Math.PI / 4, pitch: 0.35, dist: 9 };
SCENES.inside = { at: HOUSE('in'), hour: 14, yaw: 0.5, pitch: 0.7, dist: 9 };
SCENES.insidenight = { at: HOUSE('in', true), hour: 23, yaw: 0.5, pitch: 0.6, dist: 9 };
// town and building scenes: every interior, each city, three towns, a street at eye height and the city gates
const ROOM = (town, kind) => `(h)=>{const s=h.settlements.find(q=>q.name===${JSON.stringify(town)}),d=q=>Math.hypot((q[0]+q[2])/2-s.x,(q[1]+q[3])/2-s.y);const q=h.houses.filter(q=>q[5]===${JSON.stringify(kind)}).sort((a,b)=>d(a)-d(b))[0];
  const cx=(q[0]+q[2])/2,cy=(q[1]+q[3])/2;let b=null,bd=1e9;for(let y=q[1]+1;y<q[3];y++)for(let x=q[0]+1;x<q[2];x++){const k=Math.hypot(x-cx,y-cy);if(!h.obj[y*h.W+x]&&k<bd){bd=k;b={x,y}}}return b}`;
const AT = (name, dx, dy) => `(h)=>{const s=h.settlements.find(q=>q.name===${JSON.stringify(name)});return{x:s.x+${dx},y:s.y+${dy}}}`;
for (const [name, town, kind] of [['room_inn', 'Hollowmere', 'inn'], ['room_bank', 'Hollowmere', 'bank'], ['room_shop', 'Hollowmere', 'shop'], ['room_smithy', 'Hollowmere', 'smithy'], ['room_elder', 'Hollowmere', 'elder'], ['room_house', 'Hollowmere', 'house'], ['room_towninn', 'Duskwater', 'inn'], ['room_cityshop', 'Aldermere', 'shop']])
  SCENES[name] = { at: ROOM(town, kind), hour: 14, yaw: 0.35, pitch: 0.95, dist: 7.5 };
// a two-handed weapon goes on the back for work: beside the smithy's range, furnace and anvil
for (const [name, at, eq] of [['work_cook', 'range', 'iron_twohander'], ['work_smelt', 'furnace', 'yew_longbow'], ['work_smith', 'anvil', 'iron_battleaxe']])
  SCENES[name] = { at: ROOM('Hollowmere', 'smithy'), hour: 13, yaw: 0.7, pitch: 0.55, dist: 6.5, run: `(h)=>{h.stock(['raw_minnow','raw_minnow','raw_minnow','hammer','rust_ore','rust_ore'],[]);h.wear(['${eq}','iron_open_helm','iron_chainbody','iron_greaves',null,null,null,null]);h.work('${at}')}` };
// and another player idle at the range: theirs is on their back too
SCENES.work_other = { at: ROOM('Hollowmere', 'smithy'), hour: 13, yaw: 0.7, pitch: 0.55, dist: 6.5, run: `(h)=>{h.work('range');h.others([{name:'Morrec',dx:1,dy:1,level:40,eq:['iron_twohander','iron_open_helm','iron_chainbody','iron_greaves',null,null,null,null]},{name:'Sella',dx:-1,dy:1,level:44,eq:['yew_longbow',null,null,null,null,null,null,null]}])}` };
for (const [name, town] of [['aldermere', 'Aldermere'], ['kestrelgate', 'Kestrelgate'], ['brackenford', 'Brackenford'], ['embervale', 'Embervale'], ['stonereach', 'Stonereach'], ['thistlecombe', 'Thistlecombe']])
  SCENES[name] = { at: S(town), hour: 13, yaw: 0.7, pitch: 0.5, dist: 22 };
// each place's landmark, looking at the building that carries it, far enough back to take in its height
for (const [name, town, kind] of [['lm_aldermere', 'Aldermere', 'bank'], ['lm_kestrelgate', 'Kestrelgate', 'bank'], ['lm_brackenford', 'Brackenford', 'bank'], ['lm_duskwater', 'Duskwater', 'inn'], ['lm_embervale', 'Embervale', 'shop'], ['lm_stonereach', 'Stonereach', 'bank'], ['lm_thistlecombe', 'Thistlecombe', 'inn']])
  SCENES[name] = { at: `(h)=>{const s=h.settlements.find(q=>q.name===${JSON.stringify(town)}),d=q=>Math.hypot((q[0]+q[2])/2-s.x,(q[1]+q[3])/2-s.y);const q=h.houses.filter(q=>q[5]===${JSON.stringify(kind)}).sort((a,b)=>d(a)-d(b))[0];return{x:Math.round((q[0]+q[2])/2),y:q[3]+5}}`, hour: 15, yaw: 0.5, pitch: 0.3, dist: 20 };
// dropped items lying in the grass
const LITTER = ['coins', 'iron_longsword', 'voidalloy_battleaxe', 'cobalt_plate_helm', 'iron_ore', 'raw_minnow', 'yew_longbow', 'cobalt_chainbody', 'ash_logs', 'iron_bar', 'iron_boots', 'gold_kiteshield', 'burnt', 'fire_orb'];
SCENES.drops = { at: `(h)=>{const s=h.settlements.find(q=>q.name==='Hollowmere');return{x:s.x+16,y:s.y+30}}`, hour: 12, yaw: 0.4, pitch: 0.75, dist: 9, run: `(h)=>{const all=new Set(h.itemKeys());h.drops(${JSON.stringify(LITTER)}.filter(k=>all.has(k)).map((k,i)=>[k,i%5-2,(i/5|0)*2-1]))}` };
SCENES.street = { at: AT('Hollowmere', 0, 1), hour: 10, yaw: 1.5708, pitch: 0.2, dist: 7 };
SCENES.townstreet = { at: AT('Duskwater', -5, 0), hour: 11, yaw: 1.5708, pitch: 0.2, dist: 8 };
SCENES.towndusk = { at: S('Duskwater'), hour: 18.7, yaw: 2.4, pitch: 0.4, dist: 14 };
SCENES.gate = { at: AT('Varnholt', 0, 22), hour: 15, yaw: 0.25, pitch: 0.55, dist: 18 };
// village layout pictures: the play camera in the square, along the street and at the edge, and one from high above
const HM = (dx, dy) => `(h)=>({x:h.start.x+(${dx}),y:h.start.y+(${dy})})`;
Object.assign(SCENES, {
  town_square: { at: HM(0, 4), hour: 13, yaw: 0.55, pitch: 0.6, dist: 10.5 },
  town_street: { at: HM(-9, 0), hour: 13, yaw: 0.55, pitch: 0.6, dist: 10.5 },
  town_north: { at: HM(1, -8), hour: 13, yaw: 0.0, pitch: 0.6, dist: 10.5 },
  town_above: { at: HM(0, 3), hour: 12, yaw: 0, pitch: 1.5, dist: 58 },
});
// the same view of one place of each kind, for before and after pictures
for (const [n, name, dx, dy] of [['tw_village', 'Fernwick', 0, 6], ['tw_woodvillage', 'Mossbank', 0, 6], ['tw_town', 'Duskwater', 0, 7], ['tw_town2', 'Thistlecombe', 0, 7], ['tw_city', 'Aldermere', -4, 6], ['tw_capital', 'Varnholt', -6, -8]])
  SCENES[n] = { at: AT(name, dx, dy), hour: 13, yaw: 0.55, pitch: 0.62, dist: 15 };
// every other place from the play camera (pl_), and the cities' squares from further back (sq_)
for (const name of ['Brackenford', 'Duskwater', 'Embervale', 'Stonereach', 'Thistlecombe', 'Fernwick', 'Mossbank', 'Reedholm', 'Cinderlea', 'Owlbrook', 'Larkhollow', 'Gorsefield', 'Pebblecross', 'Wyndle', 'Aldermere', 'Kestrelgate', 'Varnholt'])
  SCENES['pl_' + name] = { at: AT(name, 0, 6), hour: 13, yaw: 0.55, pitch: 0.65, dist: 17 };
for (const name of ['Aldermere', 'Kestrelgate', 'Varnholt']) SCENES['sq_' + name] = { at: AT(name, 0, 9), hour: 13, yaw: 0.0, pitch: 0.85, dist: 26 };
SCENES.exchange = { at: AT('Varnholt', 0, 7), hour: 16, yaw: 0.3, pitch: 0.42, dist: 14 };
// Palehythe, the island off the south-west coast: its town, the Scraping House, the Tallow Shore and the three bosses
const PALE = (x, y) => `(h)=>({x:${56 + x},y:${1696 + y}})`;
for (const [n, x, y, hour, yaw, pitch, dist] of [['pale_landing', 159, 92, 16, 1.57, 0.5, 14], ['pale_high', 95, 75, 12, 0.6, 0.95, 60], ['pale_town', 70, 80, 15, 0.6, 0.55, 18],
  ['pale_house', 91, 40, 17, 0.0, 0.6, 20], ['pale_wreck', 148, 92, 15, 1.2, 0.5, 13], ['pale_news', 70, 79, 15, 0.0, 0.36, 11], ['pale_street', 70, 80, 15, 0.0, 0.42, 16], ['pale_shore', 122, 114, 18.3, 0.5, 0.45, 15]]) SCENES[n] = { at: PALE(x, y), hour, yaw, pitch, dist };
for (const [n, x, y, hour] of [['pale_wick', 122, 122, 17], ['pale_bailiff', 70, 80, 15], ['pale_scraper', 91, 33, 15]]) SCENES[n] = { at: PALE(x, y), hour, yaw: 0, pitch: 0.42, dist: 9.5 };
for (const [n, mons, hour] of [['pale_bosses', ['wick_mother', 'bailiff_of_none', 'the_scraper'], 12], ['pale_bosses_night', ['wick_mother', 'bailiff_of_none', 'the_scraper'], 21],
  ])
  SCENES[n] = st({ items: mons.map((mon) => ({ mon, yaw: 0.4 })), cols: 3, dx: 3.2, dz: 4, pitch: 0.18, hour, ground: 0x4a463c });
SCENES.pale_folk = st({ items: ['tallow_drowned', 'wick_crawler', 'blank_townsman', 'ledger_hound', 'pumice_scribe', 'erased_shade'].map((mon) => ({ mon, yaw: 0.45 })), cols: 2, dx: 1.9, dz: 3, pitch: 0.22, ground: 0x3e3a34 });
for (const [n, eq] of [['pale_set_magic', [null, 'greythread_cowl', null, null, null, null, 'wickmans_lantern', null]],
  ['pale_set_ranged', [null, null, 'bailiffs_coat', null, null, 'waxed_wreckers_boots', null, null]], ['pale_set_melee', ['scrapers_knife', null, null, null, null, null, 'chalkbone_buckler', null]]])
  SCENES[n] = st({ items: [{ eq, yaw: -0.15 }, { eq, yaw: 1.15 }], cols: 2, dx: 1.05, pitch: 0.1, pad: 1.0, sun: [-5, 7, 8], ground: 0x2e2c28 });
SCENES.pale_knife = st({ items: [{ weapon: 'scrapers_knife', yaw: 0.2 }], cols: 1, pitch: 0, pad: 1.1, sun: [-5, 7, 8], ground: 0x2e2c28 });
/* Hollowmere to Varnholt, Kestrelgate, deep into the north and home again, a third of a tile a frame
   (six times running pace at 60 frames a second), drawing now and then so the GPU really holds what is built. */
async function journey(page) {
  const cdp = await page.context().newCDPSession(page);
  const memory = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const u = await cdp.send('Runtime.getHeapUsage');
    return { heapMB: +(u.usedSize / 1048576).toFixed(1), buffersMB: +((u.backingStorageSize ?? 0) / 1048576).toFixed(1) };
  };
  const look = () => page.evaluate(() => { const h = globalThis.HM_SHOT; h.frame(performance.now()); return { ...h.info(), ...h.stream() }; });
  const legs = await page.evaluate(() => {
    const h = globalThis.HM_SHOT, at = (n) => { const s = h.settlements.find((q) => q.name === n); return [s.x, s.y + 4]; };
    const home = at('Hollowmere');
    return [['start', home], ['Varnholt', at('Varnholt')], ['Kestrelgate', at('Kestrelgate')], ['north Deepwild', [home[0], Math.round(h.deepwildY / 4)]], ['Hollowmere', home]];
  });
  await page.evaluate(([x, y]) => globalThis.HM_SHOT.pose({ x, y, yaw: 0.55, pitch: 0.6, dist: 12 }), legs[0][1]);
  await look();
  console.log('journey start', JSON.stringify({ ...(await memory()), ...(await look()) }));
  await page.evaluate(() => globalThis.HM_SHOT.resetStats());
  for (let n = 1; n < legs.length; n++) {
    const [[, a], [name, b]] = [legs[n - 1], legs[n]];
    const r = await page.evaluate(async ([a, b]) => {
      const h = globalThis.HM_SHOT, len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(len * 3), times = [];
      let late = 0;
      for (let i = 1; i <= steps; i++) {
        const x = a[0] + (b[0] - a[0]) * i / steps, y = a[1] + (b[1] - a[1]) * i / steps;
        times.push(h.step(x, y));
        if (i % 6 === 0 && h.stream().missing < 24) late++;
        if (i % 90 === 0) { h.walk(Math.round(x), Math.round(y)); h.frame(performance.now()); await new Promise((f) => setTimeout(f, 0)); }
      }
      times.sort((p, q) => p - q);
      return { tiles: Math.round(len), maxWorkMs: +times.at(-1).toFixed(1), p99WorkMs: +times[Math.floor(times.length * 0.99)].toFixed(1), lateChecks: late };
    }, [a, b]);
    console.log(`journey to ${name}`, JSON.stringify({ ...r, ...(await look()), ...(await memory()) }));
  }
}
const web = spawn('pnpm', ['exec', 'vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-web.pid); } catch {} };
let failed = false;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/play.html`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport, ignoreHTTPSErrors: true, deviceScaleFactor: Number(process.env.DSF ?? 1) });
  page.setDefaultTimeout(240_000);
  page.on('console', (m) => { if (m.text().startsWith('draws ')) console.log(m.text()); });
  page.on('pageerror', (e) => { failed = true; console.error('PAGE ERROR', e.message, (e.stack ?? '').split('\n')[1]); });
  await page.addInitScript((q) => {
    localStorage.setItem('hm_quality', q);
    window.requestAnimationFrame = () => 0; // the rig draws frames itself
    const real = Date.now.bind(Date); window.__off = 0; Date.now = () => real() + window.__off;
  }, QUALITY);
  const t0 = Date.now();
  await page.goto(`http://localhost:${PORT}/play.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => globalThis.HM_SHOT && document.getElementById('login') && !document.getElementById('load'), null, { polling: 100 });
  console.log(`client ready in ${Date.now() - t0} ms`);
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#login,#intro,#load,#dlg{display:none!important}' + (process.env.UI ? '' : '#cv{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:99999!important}') });
  if (only.includes('journey')) await journey(page);
  for (const [name, sc] of Object.entries(SCENES)) {
    if (only.length && !only.includes(name)) continue;
    const t = Date.now();
    const info = await page.evaluate(async ([sc]) => {
      const h = globalThis.HM_SHOT, p = (0, eval)(sc.at)(h), DAY = globalThis.__DAYMS ?? h.dayMs;
      if (DAY) { window.__off = 0; const now = Date.now() % DAY; window.__off = (sc.hour / 24) * DAY - now; }
      h.calm?.();
      h.pose({ ...p, yaw: sc.yaw, pitch: sc.pitch, dist: sc.dist });
      // the sky and light north of the line follow the level the server would report there
      h.zone?.(p.y < h.deepwildY ? Math.floor((h.deepwildY - 1 - p.y) / 10) + 1 : 0);
      if (sc.lineup) h.lineup(sc.lineup);
      if (sc.run) (0, eval)(sc.run)(h);
      const n = performance.now(); for (let i = 0; i < (sc.studio ? 2 : 14); i++) h.frame(n + i * 50); // a few frames so chunks, sky and camera settle
      if (sc.studio) return { ...h.info(), studioCalls: h.studio(sc.studio) };
      return h.info();
    }, [sc]);
    if (process.env.PROBE) console.log(await page.evaluate(() => { const d=globalThis.__dbg,h=globalThis.HM_SHOT;const run=()=>{h.frame(performance.now());return [h.info().calls,h.info().tris]};
      const base=run();const res={base};const chs=[...d.stream.live.values()];
      const off=(label,pick)=>{const hid=[];for(const c of chs)for(const o of pick(c))if(o&&o.visible){o.layers.set(5);o.traverse(q=>q.layers.set(5));hid.push(o)}const r=run();res[label]=[base[0]-r[0],base[1]-r[1]];for(const o of hid)o.traverse(q=>q.layers.set(0))};
      off('inst',c=>Object.values(c.inst));off('grass',c=>[c.grass]);off('low',c=>[c.low]);off('terrain',c=>[c.terrain]);off('all',c=>[c.g]);
      const kinds={};for(const c of chs)if(c.g.visible)for(const k in c.inst)kinds[k]=(kinds[k]||0)+1;res.kinds=kinds;res.chunks=chs.filter(c=>c.g.visible).length;return JSON.stringify(res)}));
    if (sc.then) { await page.evaluate((js) => (0, eval)(js)(globalThis.HM_SHOT), sc.then); await page.waitForTimeout(700); }
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(name, `${Date.now() - t} ms`, JSON.stringify(info));
  }
  await browser.close();
} catch (e) { failed = true; console.error('FAILED', e.message); } finally { stop(); }
process.exit(failed ? 1 : 0);
