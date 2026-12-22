// Hollowmere game client. Ported from the single-file game; networking hooks call into net.ts.
import { World, deepwildLevel, WORLD_W, WORLD_H, WORLD_VERSION } from '@hollowmere/world';
import worldUrl from '@hollowmere/world/world.bin?url';
import spawnsUrl from '@hollowmere/world/spawns.json?url';
import mapUrl from '@hollowmere/world/map.png?url';
import worldMeta from '@hollowmere/world/world.json';
import { loadWorldFile } from './load.js';
import { makeHeights, shoreWindow, chunkDist, makeStreamer, makeGrid, versionVerdict, retryDelay } from './stream.js';
import { makeWorldMap } from './worldmap.js';
import { teleportTable } from '@hollowmere/shared';
import { NET } from './net.ts';
import { GD, itemDef, drawGearIcon, matOf, hex } from './gear-art.js';
{
if(!window.THREE){const l=document.getElementById('load');if(l)l.innerHTML='<div style="padding:44px 22px;text-align:center;font-size:17px;line-height:1.5">The 3D engine could not load.<br>Check your connection and reload.</div>';const h=document.getElementById('hint');if(h)h.textContent='The 3D engine could not load. Check your connection and reload.';throw new Error('three.js failed to load')}
const TICK=600,W=WORLD_W,H=WORLD_H,MAXL=99;
const $=i=>document.getElementById(i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash=(x,y,s=0)=>{let h=(x*374761393+y*668265263+s*2246822519)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295};
const R=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const cheb=(ax,ay,bx,by)=>Math.max(Math.abs(ax-bx),Math.abs(ay-by));

/* ---------- data ---------- */
const SK=GD.skills.map(s=>[s.id,s.name,s.colour]);
const SKN=Object.fromEntries(SK.map(s=>[s[0],s[1]]));
const xpFor=L=>L<=1?0:Math.floor(25*Math.pow(L-1,2.1));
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
hammer:{n:'Hammer',v:8,ic:'hammer',c:'#9aa0a8'},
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
const COOK={raw_minnow:{to:'minnow',req:1,xp:15},raw_pike:{to:'pike',req:12,xp:35}};
const TREE={pine:{n:'Pine tree',req:1,xp:15,log:'pine',dep:.2,resp:20},ash:{n:'Ashwood tree',req:15,xp:40,log:'ash',dep:.12,resp:35}};
const ROCK={rust:{n:'Rustite rock',req:1,xp:17,ore:'rust_ore',dep:.5,resp:8,c:'#d0703e'},grey:{n:'Greystone rock',req:15,xp:38,ore:'grey_ore',dep:.6,resp:25,c:'#a8c0d2'},dusk:{n:'Duskiron rock',req:30,xp:65,ore:'dusk_ore',dep:.7,resp:40,c:'#6a78a8'}};
const SPOT={minnow:{n:'Minnow shoal',req:1,xp:12,fish:'raw_minnow'},pike:{n:'Pike pool',req:12,xp:30,fish:'raw_pike'}};
const FIRE={pine:{req:1,xp:20},ash:{req:15,xp:45}};
const TIERS=[['rust','Rustite','#c8683c',1,1],['grey','Greystone','#a9bccb',15,2.8],['dusk','Duskiron','#5a6078',30,5]];
const WT={sword:{n:'sword',ic:'blade',spd:4,acc:1,str:1,bars:2,off:0,info:'Balanced. 4-tick swings.'},dagger:{n:'dagger',ic:'dagger',spd:3,acc:1.1,str:.6,bars:1,off:-1,crit:.15,info:'Fast 3-tick stabs. 15% chance of a double-damage critical.'},
  axe:{n:'battleaxe',ic:'axe',spd:5,acc:.8,str:1.5,bars:3,off:3,two:1,info:'Slow 5-tick chops that hit very hard. Two-handed.'},mace:{n:'mace',ic:'mace',spd:5,acc:.95,str:1.25,bars:2,off:2,pierce:.35,info:'Crushing blows ignore 35% of enemy defence. 5-tick swings.'},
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
  const gd=itemDef(key);
  if(!gd){if(!I[key])I[key]={n:String(key).replace(/_/g,' ').replace(/^./,x=>x.toUpperCase()),v:1,ic:'gem',c:'#9a8a70'};return I[key]}
  if(I[key]&&!I[key].gd&&!gd.look){Object.assign(I[key],{gd:gd.gd,heal:gd.heal??I[key].heal});return I[key]}
  if(!I[key]){
    I[key]=gd;
    const alias=LEGACY_ICON[key]&&I[LEGACY_ICON[key]];
    if(alias&&!gd.look){I[key].ic=alias.ic;I[key].c=alias.c;if(alias.big)I[key].big=alias.big}
    if(!gd.look&&gd.gd.tool){I[key].toolKind=gd.gd.tool.kind;I[key].c={knife:'#b8bcc0',needle:'#d8d8d8',chisel:'#9aa0a8',hammer:'#9aa0a8',tinderbox:'#8a6a3a'}[gd.gd.tool.kind]||I[key].c}
    if(/tunny|void_eel/.test(key)){I[key].ic='fish';I[key].big=1;I[key].c=key.includes('void')?'#2a4a5a':'#7a9ab0'}
  }
  return I[key];
}
GD.items.forEach(it=>ensureItem(it.key));
const EQ8=['weapon','head','body','legs','hands','feet','offhand','back'];
const EQ8N={weapon:'Weapon',head:'Head',body:'Body',legs:'Legs',hands:'Hands',feet:'Feet',offhand:'Offhand',back:'Back'};
function syncEqMirror(){S.eq.w=S.eq8[0]||null;S.eq.h=S.eq8[1]||null;S.eq.a=S.eq8[2]||null;S.eq.s=S.eq8[6]||null}
function gearTotals(){const t={accuracy:0,strength:0,rangedAccuracy:0,rangedStrength:0,magicAccuracy:0,magicDamage:0,defence:0,magicDefence:0};
  for(const k of S.eq8){if(!k)continue;const d=ensureItem(k),e=d.gd?.equip;if(e)for(const f in t)t[f]+=e[f]||0;else if(d.def)t.defence+=d.def}
  return t}

const NPC={banker:{n:'Banker Ilse',c:'#4a6fb0',h:'#e8d2a0'},trader:{n:'Oska the Trader',c:'#b07a3a',h:'#5a3a22'},elder:{n:'Elder Mabry',c:'#7a5ab0',h:'#ddd'},wren:{n:'Wren the Guide',c:'#3aa58a',h:'#c0602a'}};
const MD={
mudling:{n:'Mudling',lvl:3,hp:6,atk:2,def:1,max:1,spd:5,ag:0,col:'#7a5a3a',drop:[[1,'coins',3,9],[.15,'raw_minnow',1,1]],resp:18},
thornwolf:{n:'Thornwolf',lvl:12,hp:16,atk:12,def:9,max:3,spd:4,ag:1,col:'#7d8a8f',drop:[[1,'coins',8,25],[.15,'rust_ore',1,1],[.1,'pine',1,1],[.4,'pelt',1,1]],resp:28},
duskbear:{n:'Duskbear',lvl:32,hp:48,atk:30,def:27,max:7,spd:5,ag:1,col:'#3a3430',drop:[[1,'coins',40,95],[.3,'dusk_ore',1,2],[.12,'pike',1,2]],resp:40},
grub:{n:'Cave grub',lvl:21,hp:28,atk:20,def:18,max:5,spd:5,ag:1,col:'#d8cfa6',drop:[[1,'coins',15,40],[.2,'grey_ore',1,1],[.1,'raw_pike',1,1]],resp:28},
warden:{n:'Stone Warden',lvl:38,hp:90,atk:34,def:32,max:9,spd:5,ag:1,col:'#6b6676',drop:[[1,'coins',150,300]],resp:120},
sheep:{n:'Sheep',lvl:2,hp:9,atk:2,def:2,max:1,spd:5,ag:0,col:'#e8e2d4',drop:[[1,'woolweave_thread',1,2]],resp:21},
boar:{n:'Woodland boar',lvl:6,hp:16,atk:6,def:5,max:1,spd:5,ag:0,col:'#6a4a34',drop:[[1,'coins',9,21],[.8,'leather_hide',1,1]],resp:23},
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
const WG=await loadWorldFile(worldUrl,worldMeta,loadSay).catch(e=>{const l=$('load');if(l){l.innerHTML='<div style="padding:44px 22px;text-align:center;font-size:17px;line-height:1.5">The world could not load.<br>Check your connection.<br><br><button id="ldretry">Try again</button></div>';$('ldretry').onclick=()=>location.reload()}throw e});
const SPAWNS=await spawnsP;
const tiles=WG.tiles,obj=WG.obj,SETT=WG.settlements,START=WG.start,HOUSES=WG.houses,QUARRY=WG.quarry,WARDEN=WG.warden,dirName=WG.dirName;
const CAPITAL=SETT.find(s=>s.capital)||null;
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
const passable=(x,y)=>{const t=tl(x,y);if(t===1||t===5||t===9||t===12)return false;return !obj[id(x,y)]};
const DIRS=DIRS8;
/* paths are searched in a window round the walker (the same code the server runs) */
const world=new World(WG);
const bfs=(sx,sy,goal,limit=20000)=>world.findPath(sx,sy,goal,limit,true);
function findSpot(x0,y0,x1,y1,ok){for(let i=0;i<400;i++){const x=R(x0,x1),y=R(y0,y1);if(passable(x,y)&&(!ok||ok(x,y)))return[x,y]}return[x0,y0]}
SPAWN=[world.spawn.x,world.spawn.y];

/* ---------- state ---------- */
const S={sk:{},inv:Array(28).fill(null),bank:[],eq:{w:null,a:null,h:null,s:null},eq8:Array(8).fill(null),tools:{hatchet:-1,pick:-1},q:{supper:0,ember:0},style:'attack',x:0,y:0,hp:10,run:false,energy:100,look:null};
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
function renderChat(){const f=chatF==='game'?m=>m[1]!=='good':chatF==='loot'?m=>m[1]==='good':()=>true;chatEl.innerHTML=msgs.filter(f).slice(-40).map(m=>`<div class="${m[1]}">${esc(m[0])}</div>`).join('');chatEl.scrollTop=chatEl.scrollHeight}
function msg(t,c=''){msgs.push([t,c]);if(msgs.length>120)msgs.shift();renderChat()}
document.querySelectorAll('#chat [data-f]').forEach(b=>b.onclick=()=>{if(b.dataset.f==='min'){$('chat').classList.toggle('min');return}chatF=b.dataset.f;document.querySelectorAll('#chat [data-f]').forEach(x=>x.classList.toggle('on',x===b));renderChat()});
function xp(k,a){const b=L(k);S.sk[k]=Math.min(xpFor(MAXL)*1.2,S.sk[k]+a);const d=document.createElement('div');d.textContent=`+${Math.round(a)} ${SKN[k]}`;$('xpd').appendChild(d);setTimeout(()=>d.remove(),1600);
  const n=L(k);if(n>b){msg(`Level up! ${SKN[k]} is now level ${n}.`,'lv');banner(`${SKN[k]} ${n}`,'Level up!',1);if(typeof checkAch==='function')setTimeout(checkAch);if(k==='hitpoints')S.hp+=n-b}dirty=true}
const maxHp=()=>L('hitpoints');
const cmb=()=>Math.max(3,Math.floor((L('attack')+L('strength')+L('defence')+L('hitpoints'))/4*1.15));
const wb=()=>{const w=S.eq.w&&ensureItem(S.eq.w),e=w?.gd?.equip,t=w&&WT[w.wt]||{},tot=gearTotals();
  if(e){const style=e.style||'melee',wt=e.weaponType||w.look?.piece||'sword';
    return{style,acc:style==='ranged'?tot.rangedAccuracy:style==='magic'?tot.magicAccuracy:tot.accuracy,
      str:style==='ranged'?tot.rangedStrength:style==='magic'?tot.magicDamage:tot.strength,
      spd:e.speedTicks||4,wt,range:e.range||1,element:e.element,crit:wt==='dagger'?.15:0,
      pierce:wt==='mace'?.35:wt==='crossbow'?.2:0,two:!!e.twoHanded,tot}}
  return{style:'melee',acc:w?w.acc||0:0,str:w?w.str||0:0,spd:w?w.spd||4:4,wt:w?w.wt:'fist',range:1,crit:t.crit||0,pierce:t.pierce||0,two:!!t.two,tot}};
const ab=()=>S.eq8.some(Boolean)?gearTotals().defence:['a','h','s'].reduce((n,k)=>n+(S.eq[k]?I[S.eq[k]].def||0:0),0);

/* ---------- actions ---------- */
function stop(){P.act=null}
function walkTo(x,y){P.act=null;let p=bfs(P.x,P.y,(a,b)=>a===x&&b===y);if(!p)p=bfs(P.x,P.y,(a,b)=>cheb(a,b,x,y)<=1);P.path=p||[];if(NET.online)NET.move(x,y,S.run);marks.push({x,y,t:performance.now(),c:'#ffe066'})}
function interact(x,y,o){const p=bfs(P.x,P.y,(a,b)=>cheb(a,b,x,y)===1&&!(o.t==='spot'&&a!==x&&b!==y));if(!p){msg("You can't reach that.",'bad');return}P.path=p;if(NET.online&&ON_SRV(o)){NET.interact(id(x,y));P.act=null;marks.push({x,y,t:performance.now(),c:'#ff5c5c'});return}if(NET.online&&p.length){const k=p[p.length-1];NET.move(k%W,(k/W)|0,S.run)}P.act={type:'obj',x,y,o,t:0};marks.push({x,y,t:performance.now(),c:'#ff5c5c'})}
function netFollow(p){if(NET.online&&p.length){const k=p[p.length-1];NET.move(k%W,(k/W)|0,S.run)}return p}
function fight(m){P.act={type:'fight',m};P.path=[];marks.push({x:m.x,y:m.y,t:performance.now(),c:'#ff5c5c'})}
function deplete(x,y,o,to,r){setObj(id(x,y),{t:to,k:o.k});res.push({i:id(x,y),o,r:tickN+r})}

/* Offline play keeps the old local skill tables; new world kinds fold onto them. */
const TREE_KINDS=['ash','oak','yew','ironwood','silverbark','ghostwood','starwood','celestial'];
const ROCK_KINDS=['tin','copper','iron','coal','cobalt','gold','gloomstone','void'];
const TREE_N={ash:'Ash tree',oak:'Oak tree',yew:'Yew tree',ironwood:'Ironwood tree',silverbark:'Silverbark tree',ghostwood:'Ghostwood tree',starwood:'Starwood tree',celestial:'Celestial Bough tree',pine:'Pine tree'};
const ROCK_N={tin:'Tin rock',copper:'Copper rock',iron:'Iron rock',coal:'Coal rock',cobalt:'Cobalt rock',gold:'Gold rock',gloomstone:'Gloomstone rock',void:'Void-touched rock',rust:'Rustite rock',grey:'Greystone rock',dusk:'Duskiron rock'};
const SPOT_N={minnow:'Minnow shoal',pike:'Pike pool',tunny:'Tunny run',voideel:'Void eel rift'};
const legacyTreeKind=k=>k==='ash'||k==='oak'||k==='pine'?'pine':'ash';
const legacyRockKind=k=>k==='tin'||k==='copper'||k==='rust'?'rust':k==='iron'||k==='coal'||k==='grey'?'grey':'dusk';
const legacySpotKind=k=>k==='tunny'||k==='voideel'?'pike':k;

const H_={
tree(o,a){const d=TREE[legacyTreeKind(o.k)];if(S.tools.hatchet<0)return msg('You need a hatchet on your belt to chop trees. Traders sell worn hatchets.','bad'),stop();if(L('woodcutting')<d.req)return msg(`You need Woodcutting ${d.req} to chop this.`,'bad'),stop();
  if(!canAdd(d.log))return msg('Your pack is full.','bad'),stop();
  if(a.t===1)msg('You swing your hatchet at the tree.');
  if(a.t%4===0&&Math.random()<Math.min(.95,.3+(L('woodcutting')-d.req)*.03+S.tools.hatchet*.14)){add(d.log);xp('woodcutting',d.xp);E('log_'+d.log);rollRare('wc');msg(`You get some ${I[d.log].n.toLowerCase()}.`);if(Math.random()<1/80){const c=R(15,60);add('coins',c);msg(`A bird's nest tumbles down. Inside are ${c} coins!`,'good')}if(Math.random()<d.dep){deplete(a.x,a.y,o,'stump',d.resp);stop()}}},
rock(o,a){const d=ROCK[legacyRockKind(o.k)];if(S.tools.pick<0)return msg('You need a pickaxe on your belt to mine. Ask a smith or buy one from a trader.','bad'),stop();if(L('mining')<d.req)return msg(`You need Mining ${d.req} to mine this.`,'bad'),stop();
  if(!canAdd(d.ore))return msg('Your pack is full.','bad'),stop();
  if(a.t===1)msg('You swing your pickaxe at the rock.');
  if(a.t%4===0&&Math.random()<Math.min(.95,.25+(L('mining')-d.req)*.03+S.tools.pick*.15)){add(d.ore);xp('mining',d.xp);E('ore_'+d.ore);rollRare('mine');msg(`You mine some ${I[d.ore].n.toLowerCase()}.`);if(Math.random()<1/45&&canAdd('gem')){add('gem');E('gem');S.clog.gem=(S.clog.gem||0)+1;msg('You spot a rough gem in the rubble!','good')}if(Math.random()<d.dep){deplete(a.x,a.y,o,'rockx',d.resp);stop()}}},
spot(o,a){const lk=legacySpotKind(o.k),d=SPOT[lk],need=lk==='pike'?'rod':'net';if(!count(need))return msg(lk==='pike'?'Those fish need a fishing rod. Traders sell them.':'You need a small net to catch minnows. Traders sell them.','bad'),stop();if(L('fishing')<d.req)return msg(`You need Fishing ${d.req} to fish here.`,'bad'),stop();
  if(!canAdd(d.fish))return msg('Your pack is full.','bad'),stop();
  if(a.t===1)msg('You cast your net into the water.');
  if(a.t%5===0&&Math.random()<Math.min(.9,.35+(L('fishing')-d.req)*.03)){add(d.fish);xp('fishing',d.xp);E('fish_'+d.fish);rollRare('fish');msg(`You catch a ${I[d.fish].n.toLowerCase()}.`);
    if(L('fishing')>=d.req+15&&Math.random()<.15&&canAdd(d.fish)){add(d.fish);xp('fishing',d.xp/2);msg('Two in one cast!','good')}
    if(Math.random()<.05){const c=[];for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){const x=a.x+i,y=a.y+j;if(tl(x,y)!==1||obj[id(x,y)])continue;if([[1,0],[-1,0],[0,1],[0,-1]].some(([p,q])=>{const t=tl(x+p,y+q);return t!==1&&t!==7&&t!==9}))c.push([x,y])}
      if(c.length){const[nx,ny]=c[R(0,c.length-1)];setObj(id(a.x,a.y),null);put(nx,ny,o);msg('The shoal darts away to a new spot nearby.');stop()}}}},
range(o,a){cook(a,0)},fire(o,a){cook(a,1)},
furnace(o,a){const sm=L('smithing'),opts=[['dusk_bar',30,[['dusk_ore',2]],30],['grey_bar',15,[['grey_ore',1],['rust_ore',1]],14],['rust_bar',1,[['rust_ore',1]],6]];
  const pick=opts.find(([,lv,need])=>sm>=lv&&need.every(([k,n])=>count(k)>=n));
  if(!pick){msg(count('dusk_ore')&&sm<30?'You need Smithing 30 to smelt duskiron.':count('grey_ore')?(sm<15?'You need Smithing 15 to smelt greystone.':'Greystone needs one rustite ore as flux.'):count('dusk_ore')?'Duskiron needs two ores per bar.':'You have no ore to smelt.','bad');return stop()}
  if(a.t===1)msg('You load the furnace.');
  if(a.t%4===0){pick[2].forEach(([k,n])=>remove(k,n));add(pick[0]);xp('smithing',pick[3]);E('smelt_'+pick[0]);msg(`You smelt a ${I[pick[0]].n.toLowerCase()}.`)}},
anvil(){stop();if(NET.online)return openStation('anvil');if(!count('hammer'))return msg('You need a hammer to work the anvil. Smiths and traders have them.','bad');openAnvil()},
flax(o,a){if(!canAdd('linen_thread'))return msg('Your pack is full.','bad'),stop();if(a.t===1)msg('You pick through the flax stems.');
  if(a.t%4===0&&Math.random()<.55){add('linen_thread');xp('crafting',6);msg('You gather some flax.');if(Math.random()<.35){deplete(a.x,a.y,o,'flaxx',30);stop()}}},
flaxx(){stop();msg('The flax has been picked clean for now.')},
loom(){stop();if(NET.online)openStation('loom');else msg('The loom is available when playing online.','bad')},
altar(){stop();if(NET.online)openStation('altar');else msg('The arcane altar is available when playing online.','bad')},
shrine(o){stop();if(NET.online)openStation('shrine',o.k);else msg('The elemental shrine is available when playing online.','bad')},
chest(){stop();openBank()},
npc(o){stop();if(NET.online&&srvTalk(o))return;if(storyTalk(o))return;if(o.k==='inn')return openInn(o);if(o.k==='smith'||o.k==='reeve'||o.k==='captain')return openGeneric(o);if(o.k==='banker')openBank();else if(o.k==='broker'){msg('"The Exchange floor trades while you are online — but your bank is right here."');openBank()}else if(o.k==='trader')openShop();else if(o.k==='elder')openElder();else if(o.k==='villager')openVillager(o);else openWren()},
hearth(o){stop();msg(o.lit?'The village hearth burns warm and bright. Hollowmere is safe again.':`The village hearth is cold. The Stone Warden took its ember.`)},
stall(o){stop();msg('The stall is piled high with goods from nearby farms and workshops. The trader in the shop handles the coin.')},
bench(o){stop();msg('You rest a moment on the bench and watch the square go by.')},
crates(o){stop();msg('Crates of goods, waiting for a cart.')},
barrels(o){stop();msg('Barrels of ale, salt fish and pickles, by the smell of them.')},
signpost(o){stop();msg('The signpost points along the roads out of '+(o.home||'the settlement')+'.')},
pavilion(o){stop();openBank()},
brazier(o){stop();msg('A brazier keeps the Exchange square warm.')},
board(o){stop();msg('The Exchange price board. Prices from across the realm are pinned here.')},
lamp(o){stop();msg('A lamppost. Its lantern is lit at dusk.')},
booth(o){stop();msg('A broker booth of the Grand Trade Exchange. The brokers trade here when you play online.')},
patch(o){stop();msg('Farming patches are tended in the online world.')},
arch(o){stop();msg('A stone archway into the Grand Trade Exchange.')},
archpost(o){stop();msg('A stone archway into the Grand Trade Exchange.')},
well(){stop();msg('Cool, clear water. You feel refreshed.');if(S.hp<maxHp()){S.hp=Math.min(maxHp(),S.hp+2);dirty=true}},fountain(){stop();msg('Coins glint at the bottom of the fountain. Someone made a wish here.')},
stump(){stop();msg('Only a stump is left. It will grow back soon.')},
ruin(){stop();msg('A broken wall, cold to the touch. Whoever built here is long gone.')},deadtree(){stop();msg('The wood is grey and hollow. Nothing worth the axe.')},
wildsign(){stop();msg('DANGER. North of this line is the Deepwild: other travellers may attack you there, and you drop your pack if you fall.','bad')},
standingstone(){stop();msg('An old standing stone, its marks worn almost smooth.')},campfire(){stop();msg('Someone keeps this fire going. There is nobody to be seen.')},cairn(){stop();msg('A cairn of stacked stones, left to mark the way.')},rockx(){stop();msg('This rock is empty for now.')}
};
function cook(a,fire){const k=Object.keys(COOK).find(k=>count(k));if(!k)return msg('You have nothing to cook.','bad'),stop();const d=COOK[k];
  if(L('cooking')<d.req)return msg(`You need Cooking ${d.req} to cook that.`,'bad'),stop();
  if(a.t%4===0){remove(k);const burn=Math.max(0,(fire?.55:.45)-(L('cooking')-d.req)*.04);if(Math.random()<burn){add('burnt');msg('You burn the fish.','bad')}else{add(d.to);xp('cooking',d.xp);E('cook_'+d.to);msg(`You cook the ${I[d.to].n.toLowerCase()}.`)}}}
function lightFire(slot){const s=S.inv[slot];const d=FIRE[s.id];if(!count('tinderbox'))return msg('You need a tinderbox to light a fire. Traders sell them.','bad');if(L('firemaking')<d.req)return msg(`You need Firemaking ${d.req} to light these.`,'bad');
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
  if(Math.random()<hitChance(L('attack')+w.acc,d.def*(1-w.pierce))){const max=1+Math.floor((L('strength')+w.str)/4);let dmg=1+Math.floor(Math.random()*max);if(w.crit&&Math.random()<w.crit){dmg*=2;msg('Critical hit!','good')}dmg=Math.min(m.hp,dmg);m.hp-=dmg;splat(m.x,m.y,dmg);xp(S.style,dmg*4);xp('hitpoints',dmg*1.4)}else splat(m.x,m.y,0);
  m.ag=1;m.hitT=performance.now();
  if(m.hp<=0){m.dead=1;m.deadAt=performance.now();m.resp=tickN+d.resp;P.act=null;msg(`You defeat the ${d.n}.`,'good');E('kill');E('kill_'+m.k);rollRare(m.k);
    for(const[p,k,a,b]of d.drop)if(Math.random()<p){const n=R(a,b);if(add(k,n))msg(`Loot: ${n>1?n+' ':''}${I[k].n}.`,'good');else msg(`Your pack is full; the ${I[k].n.toLowerCase()} is lost.`,'bad')}
    if(m.k==='warden'&&S.q.ember===1&&!count('ember')&&!S.bank.some(b=>b.id==='ember')){add('ember');msg("The Warden crumbles and leaves a glowing ember.",'lv')}}}
function monAttack(m){const d=MD[m.k];m.hitAt=performance.now();
  if(Math.random()<hitChance(d.atk,L('defence')+ab())){const dmg=Math.min(S.hp,R(1,d.max));S.hp-=dmg;splat(P.x,P.y,dmg,1)}else splat(P.x,P.y,0,1);
  P.hitT=performance.now();dirty=true;
  if(S.hp<=0)die()}
function die(){const c=count('coins');const lost=Math.floor(c/2);if(lost)remove('coins',lost);msg(`Oh dear, you are dead! You wake in Hollowmere${lost?` and ${lost} coins are gone`:''}.`,'bad');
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
function offlineZone(){const lv=deepwildLevel(world,P.x,P.y);S.deepLevel=lv;if(!!lv===!!S.danger)return;S.danger=!!lv;document.body.classList.toggle('deepwild',!!lv);if(lv)banner('The Deepwild','Danger',true);else msg('You leave the Deepwild.')}
function tick(){tickN++;P.px=P.x;P.py=P.y;
  const a=P.act;
  if(a&&a.type==='fight'){const m=a.m;if(m.dead)P.act=null;else if(cheb(P.x,P.y,m.x,m.y)!==1||(P.x===m.x&&P.y===m.y)){if(!P.path.length||tickN%2===0)P.path=netFollow(bfs(P.x,P.y,(x,y)=>cheb(x,y,m.x,m.y)===1,3000)||[])}else P.path=[]}
  const running=!NET.online&&S.run&&S.energy>.25&&P.path.length>1;
  if(!NET.online)for(let i=0;i<(running?2:1)&&P.path.length;i++){const n=P.path.shift(),nx=n%W,ny=(n/W)|0;if(!passable(nx,ny)){P.path=[];break}face(nx,ny);P.x=nx;P.y=ny}
  if(!NET.online){if(running){S.energy=Math.max(0,S.energy-.25);if(S.energy<=.25)S.run=false}else S.energy=Math.min(100,S.energy+1.2)}
  if(pendingPick&&cheb(P.x,P.y,pendingPick.x,pendingPick.y)<=1){const g=groundAt(pendingPick.x,pendingPick.y);pendingPick=null;if(g!==null)takeGround(g)}
  for(const[gid,g]of[...grounds])if(g.goneAt&&performance.now()>g.goneAt)groundGone(gid);
  if(P.atk>0)P.atk--;
  if(P.act&&!P.path.length){if(P.act.type==='fight'){const m=P.act.m;if(!m.dead&&cheb(P.x,P.y,m.x,m.y)===1){face(m.x,m.y);if(P.atk<=0){const sp=wb().spd;playerAttack(m);P.atk=sp;P.swing=performance.now();P.swDur=Math.min(sp*TICK*.8,1500)}}}else act()}
  if(!NET.online)for(const m of mons)if(m.dead||Math.abs(m.x-P.x)+Math.abs(m.y-P.y)<60)monTick(m);
  if(!NET.online&&tickN%2===0)offlineZone();
  if(tickN%2===0){const z=SETT.find(s=>Math.hypot(s.x-P.x,s.y-P.y)<s.r+3)||null;if(z!==zone){zone=z;if(z){banner(z.name,KINDN[z.type]);discover(z)}}}
  storyTick();if(tickN%2===0)track();
  for(let i=res.length-1;i>=0;i--)if(tickN>=res[i].r){if(!(P.x===res[i].i%W&&P.y===((res[i].i/W)|0)))setObj(res[i].i,res[i].o);res.splice(i,1)}
  for(let i=fires.length-1;i>=0;i--)if(tickN>=fires[i].r){if(obj[fires[i].i]&&obj[fires[i].i].t==='fire')setObj(fires[i].i,null);fires.splice(i,1)}
  if(tickN%Math.max(4,12-Math.floor(L('hitpoints')/7))===0&&S.hp<maxHp()){S.hp++;dirty=true}
  if(tab==='map'&&tickN%4===0)worldMap.draw();
  S.x=P.x;S.y=P.y;
  if(tickN%2===0)hud();
  if(dirty){dirty=false;render()}
  if(tickN%25===0)save();
}

/* ---------- icons ---------- */
const icc={};
function icon(k){if(icc[k])return icc[k];const d=ensureItem(k),c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');g.lineJoin='round';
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
let tab='pack',ctx=null,bankTab='all',bankQ=1,bankFind='';
const panel=$('panel'),TABN={combat:'Combat',spells:'Spells',skills:'Skills',quests:'Journal',pack:'Pack',gear:'Equipment',map:'World map',menu:'Settings'};
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x===b));render()});
function hud(){const m=maxHp();if(S.hp>m)S.hp=m;const h=$('hpo');h.textContent=S.hp;h.style.setProperty('--p',S.hp/m*100);const r=$('runb');r.textContent=Math.floor(S.energy);r.style.setProperty('--p',S.energy);r.style.setProperty('--c',S.run?'#e8c03a':'#6a5a2a');
  const c=$('cbo');c.textContent=cmb();$('pts').textContent=tab==='pack'?`${count('coins').toLocaleString()} coins · ${free()} free`:tab==='skills'?`Total ${SK.reduce((a,s)=>a+L(s[0]),0)}`:tab==='combat'?`Level ${cmb()}`:tab==='spells'?`Magic ${L('magic')}`:''}
$('runb').onclick=()=>{S.run=!S.run&&S.energy>5;hud()};
$('hpo').onclick=()=>msg(`Hitpoints ${S.hp}/${maxHp()}. Eat food from your pack to heal.`);
$('cbo').onclick=()=>{tab='combat';document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t==='combat'));render()};
const qty=n=>n>=1e7?Math.floor(n/1e6)+'M':n>=1e5?Math.floor(n/1e3)+'K':n;
const slotHtml=(s,i,pre='p')=>s?`<button class="slot" data-${pre}="${i}" aria-label="${esc(I[s.id].n)}"><img src="${icon(s.id)}" alt="">${s.n>1||I[s.id].st?`<b>${qty(s.n)}</b>`:''}</button>`:`<div class="slot"></div>`;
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
  if(inf.wallH-lh>.06)addM(g,Bx(1,inf.wallH-lh,.1),std(0x4a3424,.85),0,lh+(inf.wallH-lh)/2,0);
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
  hinged(ch,g,d,h1,h2);ch.bake.push(g)}

function render(){hud();$('ptn').textContent=TABN[tab];
  if(tab==='pack'){panel.innerHTML=`<div class="inv">${S.inv.map((s,i)=>slotHtml(s,i)).join('')}</div><p class="muted">Tap armour, weapons and tools to equip them. Right-click an item for more options. ${NET.online?'Tools in your pack are used automatically.':`Belt: ${toolName('hatchet')}, ${toolName('pick').toLowerCase()}.`}</p>`;
    panel.querySelectorAll('[data-p]').forEach(b=>{b.onclick=()=>tapItem(+b.dataset.p);b.oncontextmenu=e=>{e.preventDefault();itemMenu(+b.dataset.p)}})}
  else if(tab==='spells'){const ml=L('magic'),tt=teleportTable(SETT);panel.innerHTML=`<div class="skl">${tt.map((s,i)=>`<button class="sk" data-tp="${i}" ${ml>=s.level?'':'disabled'}><div><span>${sigilSVG(s.name)}${esc(s.name)} teleport</span><b>${s.level}</b></div><div class="muted"><span>${s.type[0].toUpperCase()+s.type.slice(1)} · ${ml>=s.level?'Tap to cast':'Magic '+s.level+' needed'}</span></div></button>`).join('')}</div><p class="muted">One teleport for every city, town and village, each with its own Magic level, in the book's own order. Casting teaches a little Magic. Teleports fail in the Deepwild.</p>`;
    panel.querySelectorAll('[data-tp]').forEach(b=>b.onclick=()=>castTeleport(tt[+b.dataset.tp]))}
  else if(tab==='skills'){panel.innerHTML=`<div class="skl">${SK.map(([k,n,c])=>{const l=L(k),a=xpFor(l),b=xpFor(l+1),p=l>=MAXL?100:(S.sk[k]-a)/(b-a)*100;return`<button class="sk" data-g="${k}"><div><span>${n}</span><b>${l}</b></div><div class="muted"><span>${Math.floor(S.sk[k]).toLocaleString()} xp</span><span>${l>=MAXL?'max':(b-Math.floor(S.sk[k])).toLocaleString()+' to go'}</span></div><div class="pb"><i style="width:${p}%"></i></div></button>`}).join('')}</div><p class="muted">Tap a skill for its level guide. Max level ${MAXL}.</p>`;
    panel.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>openGuide(b.dataset.g))}
  else if(tab==='combat'){const w=wb(),wn=S.eq.w?I[S.eq.w].n:'Bare fists',tot=w.tot||gearTotals();
    const styleName=w.style==='ranged'?'Ranged':w.style==='magic'?'Magic':'Melee';
    const info=!S.eq.w?'4-tick punches.':I[S.eq.w].gd?.equip?`${styleName} weapon${w.range>1?`, range ${w.range} tiles`:''}${w.element?`, ${w.element} element`:''}${w.two?', two-handed':''}. ${w.crit?'15% chance of double-damage criticals.':w.pierce?`Pierces ${Math.round(w.pierce*100)}% of defence.`:''}`:(WT[w.wt]?.info||'');
    const mainLv=w.style==='ranged'?L('ranged'):w.style==='magic'?L('magic'):L('strength');
    const rows=[['Max hit',1+Math.floor((mainLv+w.str)/4)],['Accuracy bonus','+'+w.acc],['Strength bonus','+'+w.str],['Ranged accuracy','+'+tot.rangedAccuracy],['Ranged strength','+'+tot.rangedStrength],['Magic accuracy','+'+tot.magicAccuracy],['Magic damage','+'+tot.magicDamage],['Defence bonus','+'+tot.defence],['Magic defence','+'+tot.magicDefence],['Attack speed',`${w.spd} ticks (${(w.spd*.6).toFixed(1)}s)`],['Range',w.range>1?w.range+' tiles':'Adjacent'],['Special',w.element?`${w.element[0].toUpperCase()+w.element.slice(1)} element`:w.crit?'15% critical hits':w.pierce?`Ignores ${Math.round(w.pierce*100)}% defence`:w.two?'Two-handed':'None']];
    panel.innerHTML=`<div class="li"><img src="${S.eq.w?icon(S.eq.w):icon('coins')}" alt="" style="${S.eq.w?'':'opacity:0'}"><span><b>${esc(wn)}</b><br><small class="muted">${esc(info)}</small></span></div>
      <h3 style="margin:12px 0 4px;color:var(--ink2)">Training style</h3><div class="row">${[['attack','Accurate','Attack XP'],['strength','Aggressive','Strength XP'],['defence','Defensive','Defence XP']].map(([s,n,d])=>`<button data-s="${s}" class="${S.style===s?'sel':''}" style="flex:1;min-width:90px"><b>${n}</b><br><small>${d}</small></button>`).join('')}</div>
      ${w.style!=='melee'?`<p class="muted">${styleName} weapons train ${styleName} and Hitpoints.</p>`:''}
      <div class="list" style="margin-top:8px">${rows.map(([a,b])=>`<div class="li"><span>${a}</span><b>${b}</b></div>`).join('')}</div>
      <p class="muted">Hitpoints always gain a share of combat XP. Combat level ${cmb()}.</p>`;
    panel.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{S.style=b.dataset.s;if(NET.online)NET.style(S.style);render()})}
  else if(tab==='map'){ /* kept as it is while open, so a redraw never interrupts a drag */
    if($('wmap'))worldMap.draw();
    else{const mb='position:absolute;right:6px;width:40px;height:40px;padding:0;font-size:18px';
      panel.innerHTML=`<div style="position:relative"><canvas id="wmap" style="width:100%;height:clamp(180px,25vh,320px);border-radius:10px;display:block;border:1px solid var(--brass2)" aria-label="World map"></canvas><button id="mzi" aria-label="Zoom in" style="${mb};top:6px">+</button><button id="mzo" aria-label="Zoom out" style="${mb};top:50px">−</button><button id="mme" aria-label="Find me" style="${mb};top:94px">◎</button></div><p class="muted">Drag to move, pinch to zoom. Gold dots are cities and towns, pale ones villages. The red line is the edge of the Deepwild.</p>`;
      worldMap.mount($('wmap'),{in:$('mzi'),out:$('mzo'),me:$('mme')})}}
  else if(tab==='gear'){const cell=i=>{const k=S.eq8[i];return k?`<button class="slot" data-u="${i}" aria-label="Remove ${esc(I[k].n)}" title="${esc(I[k].n)}"><img src="${icon(k)}" alt=""></button>`:`<div class="slot"><i>${EQ8N[EQ8[i]]}</i></div>`};
    const tot=gearTotals();
    panel.innerHTML=`<div class="doll"><div></div>${cell(1)}${cell(7)}${cell(0)}${cell(2)}${cell(6)}${cell(4)}${cell(3)}${cell(5)}</div>
      <div class="list">${EQ8.map((sl,i)=>`<div class="li"><span>${EQ8N[sl]}</span><b>${S.eq8[i]?esc(I[S.eq8[i]].n):'—'}</b></div>`).join('')}
      ${[['Accuracy','+'+tot.accuracy],['Strength','+'+tot.strength],['Ranged','+'+tot.rangedAccuracy+' / +'+tot.rangedStrength],['Magic','+'+tot.magicAccuracy+' / +'+tot.magicDamage],['Defence','+'+tot.defence],['Magic defence','+'+tot.magicDefence],['Hatchet',toolName('hatchet')],['Pickaxe',toolName('pick')]].map(([a,b])=>`<div class="li"><span>${a}</span><b>${b}</b></div>`).join('')}</div><p class="muted">Tap a worn item to take it off.${NET.online?' Tools in your pack are used automatically.':''}</p>`;
    panel.querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>{const i=+b.dataset.u;if(NET.online)return NET.unequip(i);if(!free())return msg('Your pack is full.','bad');add(S.eq8[i]);msg(`You take off the ${I[S.eq8[i]].n.toLowerCase()}.`);S.eq8[i]=null;syncEqMirror();dirty=true;render()})}
  else if(tab==='quests')journal();
  else if(tab==='questsOLD'){const st=(v,d)=>v>=d?'<span class="tag done">Complete</span>':v>0?'<span class="tag go">In progress</span>':'<span class="tag">Not started</span>';
    panel.innerHTML=`<div class="q"><h3>Mabry's Supper ${st(S.q.supper,2)}</h3><p class="muted">${S.q.supper===0?'Speak to Elder Mabry in his house in Hollowmere.':S.q.supper===1?`Bring Mabry 3 cooked pike (${count('pike')}/3) and 5 pine logs (${count('pine')}/5).`:'Mabry ate well. Reward collected.'}</p></div>
    <div class="q"><h3>Ember of the Warden ${st(S.q.ember,2)}</h3><p class="muted">${S.q.supper<2?"Finish Mabry's Supper first.":S.q.ember===0?'Elder Mabry has another request.':S.q.ember===1?(count('ember')?'Bring the ember back to Mabry.':`Defeat the Stone Warden in Warden's Hollow, far to the ${WARDEN?dirName(...WARDEN):'wilds'} of Hollowmere, and take its ember. It is marked on your Map.`):'The Wardenfire blade is yours.'}</p></div>`}
  else if(tab==='menu'){panel.innerHTML=`<h3 style="color:var(--ink2)">How to play</h3><p class="muted">Tap the ground to walk. Tap trees, rocks, water, monsters and people to use them; you keep working until you stop. Long-press or right-click anything for more options. Drag to turn the camera, pinch or scroll to zoom, and tap the minimap to walk to that spot.</p>
    <div class="row" style="margin:8px 0"><button id="lk">Change look</button><button id="fbtn">Forum</button>${NET.online?`<button id="lo2" class="sel">Log out</button>`:''}</div>
    <div class="row" style="margin:8px 0"><label style="flex:1">Graphics quality <select id="qsel"><option value="auto">Auto (recommended)</option><option value="high">High — RS3 look</option><option value="medium">Medium</option><option value="low">Low — fastest</option></select></label></div>
    ${NET.online?`<p class="muted">You are playing online. Your progress saves to your account automatically — there is no save button to press. Log out takes you back to the start screen.</p>`
    :`<div class="row"><button id="sv">Save now</button><button id="rs">Start over</button></div><p class="muted" id="svm">Progress saves in this browser every 15 seconds.</p>`}`;
    $('lk').onclick=()=>openCreate();
    $('fbtn').onclick=()=>openForum();
    {const qs=$('qsel');qs.value=QMODE;qs.onchange=()=>{QMODE=qs.value;try{localStorage.setItem('hm_quality',QMODE)}catch(e){}applyQuality();msg(`Graphics quality: ${qs.options[qs.selectedIndex].text}.`,'good')}}
    if(NET.online)$('lo2').onclick=()=>confirmLogout();
    if(!NET.online){$('sv').onclick=()=>{save();$('svm').textContent='Saved.'};
    $('rs').onclick=()=>dialog('<h2>Start over?</h2><p>This wipes your skills, pack and bank.</p><div class="row"><button id="yes" style="background:var(--red)">Wipe and restart</button><button data-close>Keep playing</button></div>',()=>{$('yes').onclick=()=>{try{localStorage.removeItem(KEY)}catch(e){}wiped=true;location.reload()}})}}
}
const sheet=$('sheet');
function tapItem(i){const s=S.inv[i];if(!s)return itemMenu(i);const d=ensureItem(s.id);
  if(d.gd?.equip||d.slot){ // armour, weapons and wearable tools: a tap tries to equip straight away
    if(d.gd?.equip){const bad=d.gd.equip.requires.find(r=>L(r.skill)<r.level);if(bad)return msg(`You need ${SKN[bad.skill]} ${bad.level} to equip that.`,'bad')}
    else if(d.req&&L(d.req[0])<d.req[1])return msg(`You need ${SKN[d.req[0]]} ${d.req[1]} to equip that.`,'bad');
    if(NET.online)NET.item(i,'equip');else equip(i);render();return}
  if(!NET.online&&d.tool){if(S.tools[d.tool]>=d.tier)return msg(`Your belt already holds a ${toolName(d.tool).toLowerCase()}.`);S.tools[d.tool]=d.tier;S.inv[i]=null;dirty=true;msg(`You hang the ${d.n.toLowerCase()} on your belt. You'll work faster now.`,'good');render();return}
  itemMenu(i)}
function itemMenu(i){const s=S.inv[i];if(!s)return;const d=I[s.id];
  if(ctx==='bank'){deposit(i);return}if(ctx==='shop'){sell(i);return}
  if(NET.online){const o=[];if(d.gd?.heal||d.heal)o.push(['Eat',()=>{SFX.eat();NET.item(i,'eat')}]);
    if(d.gd?.equip)o.push([d.gd.equip.slot==='weapon'?'Wield':'Wear',()=>NET.item(i,'equip')]);
    if(GD.recipes.some(r=>r.station==='ground'&&r.inputs.some(x=>x.item===s.id)))o.push(['Light',()=>NET.item(i,'light')]);
    const pack=GD.recipes.filter(r=>r.station==='pack'&&r.inputs.some(x=>x.item===s.id));
    if(pack.length){const skills=new Set(pack.map(r=>r.skill));o.push([skills.has('fletching')&&skills.has('crafting')?'Craft / Fletch…':skills.has('fletching')?'Fletch…':'Craft…',()=>openPackCraft(s.id)])}
    o.push(['Examine',()=>msg(examine(s))]);o.push(['Drop',()=>NET.item(i,'drop')]);o.push(['Cancel',()=>{}]);return showSheet(d,o)}
  const o=[];if(d.heal)o.push(['Eat',()=>{SFX.eat();eat(i)}]);if(d.tool)o.push(['Add to belt',()=>{if(S.tools[d.tool]>=d.tier)return msg(`Your belt already holds a ${toolName(d.tool).toLowerCase()}.`);S.tools[d.tool]=d.tier;S.inv[i]=null;dirty=true;msg(`You hang the ${d.n.toLowerCase()} on your belt. You'll work faster now.`,'good')}]);if(d.gd?.equip||d.slot)o.push([(d.gd?.equip?.slot==='weapon'||d.slot==='w')?'Wield':'Wear',()=>equip(i)]);if(FIRE[s.id])o.push(['Light',()=>lightFire(i)]);if(s.id==='hearthstone')o.push(['Snap: return home',()=>useHearthstone(i)]);
  o.push(['Examine',()=>msg(examine(s))]);if(s.id!=='ember'&&s.id!=='letter')o.push(['Drop',()=>dropOffline(i)]);o.push(['Cancel',()=>{}]);
  showSheet(d,o)}
function showSheet(d,o){sheet.innerHTML=`<div class="t">${esc(d.n)}</div>`+o.map((x,j)=>`<button data-o="${j}">${x[0]}</button>`).join('');sheet.classList.add('open');
  sheet.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{sheet.classList.remove('open');o[+b.dataset.o][1]();render()})}
function examine(s){const d=ensureItem(s.id),gd=d.gd;
  if(s.id==='coins')return`${s.n.toLocaleString()} coins.`;
  if(gd){const parts=[`${d.n}.`];
    if(gd.heal)parts.push(`Heals ${gd.heal} hitpoints.`);
    if(gd.tool)parts.push(`${gd.tool.kind[0].toUpperCase()+gd.tool.kind.slice(1)} tool, tier ${gd.tool.tier}${gd.tool.level>1?`, needs level ${gd.tool.level}`:''}.`);
    if(gd.equip){const e=gd.equip,stats=[['accuracy','Accuracy'],['strength','Strength'],['rangedAccuracy','Ranged accuracy'],['rangedStrength','Ranged strength'],['magicAccuracy','Magic accuracy'],['magicDamage','Magic damage'],['defence','Defence'],['magicDefence','Magic defence']].filter(([k])=>e[k]).map(([k,n])=>`${n} +${e[k]}`);
      parts.push(`Needs ${e.requires.map(r=>`${SKN[r.skill]} ${r.level}`).join(', ')}.`);
      if(stats.length)parts.push(stats.join(', ')+'.');
      if(e.slot==='weapon')parts.push(`${e.style[0].toUpperCase()+e.style.slice(1)} weapon, ${e.speedTicks||4}-tick attacks${e.range>1?`, range ${e.range}`:''}${e.element?`, ${e.element} element`:''}${e.twoHanded?', two-handed':''}.`)}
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
    syncEqMirror();msg(`You equip the ${d.n.toLowerCase()}.`);dirty=true;return}
  if(!d.req||L(d.req[0])<d.req[1])return msg(`You need ${SKN[d.req[0]]} ${d.req[1]} to equip that.`,'bad');
  const idx={w:0,h:1,a:2,s:6}[d.slot],two=d.slot==='w'&&WT[d.wt]?.two,clash=two&&S.eq8[6]?6:d.slot==='s'&&S.eq.w&&WT[I[S.eq.w].wt]?.two?0:null;
  if(clash!==null&&!free())return msg('Make room in your pack first.','bad');
  S.inv[i]=S.eq8[idx]?{id:S.eq8[idx],n:1}:null;S.eq8[idx]=k;if(d.slot==='w')setTimeout(()=>E('equip_w'));
  if(clash!==null){add(S.eq8[clash]);S.eq8[clash]=null;msg(two?'You put your shield away to hold it with both hands.':'You put away the two-handed weapon.')}
  syncEqMirror();msg(`You equip the ${d.n.toLowerCase()}.`);dirty=true}

const dlg=$('dlg'),box=$('box');
function dialog(html,bind,wide,side){box.classList.toggle('wide',!!wide);dlg.classList.toggle('side',!!side);box.innerHTML='<div class="in">'+html+'<div class="row" style="justify-content:flex-end"><button data-close>Close</button></div></div>';dlg.classList.add('open');box.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeDlg);bind&&bind()}
function closeDlg(){if(typeof tradeState!=='undefined'&&tradeState&&tradeState.state==='open'&&NET.online)NET.trade('cancel');dlg.classList.remove('open');dlg.classList.remove('side');ctx=null;render()}
dlg.onclick=e=>{if(e.target===dlg)closeDlg()};
const packGrid=()=>`<div class="inv" style="margin-top:6px">${S.inv.map((s,i)=>slotHtml(s,i)).join('')}</div>`;
function bindPack(){box.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>itemMenu(+b.dataset.p))}
const BCAT={all:'All',res:'Resources',food:'Food',equip:'Equipment',tools:'Tools',misc:'Other'};
const catOf=k=>{const d=ensureItem(k);if(d.gd?.equip||d.slot)return'equip';if(d.gd?.tool||d.tool)return'tools';if(d.heal||COOK[k]||k==='burnt'||k==='burnt_fish')return'food';if(d.look&&['bar','logs','ore','material','thread','orb'].includes(d.look.piece))return'res';if(['ore','bar','log','gem'].includes(d.ic))return'res';return'misc'};
function openBank(){ctx='bank';const shown=S.bank.map((b,i)=>[b,i]).filter(([b])=>(bankTab==='all'||catOf(b.id)===bankTab)&&I[b.id].n.toLowerCase().includes(bankFind));
  dialog(`<h2>Bank of ${esc(zone?zone.name:'the realm')}</h2>
  <div class="btabs">${Object.entries(BCAT).map(([k,n])=>`<button data-bt="${k}" class="${bankTab===k?'sel':''}">${n}</button>`).join('')}</div>
  <div class="row" style="margin:4px 0"><input id="bsearch" placeholder="Search the bank" value="${esc(bankFind)}" aria-label="Search the bank"><span class="muted">${S.bank.length} kinds</span></div>
  <div class="bcols"><div><div class="bgrid">${shown.length?shown.map(([b,i])=>slotHtml(b,i,'b')).join(''):'<p class="muted">Nothing here.</p>'}</div>
    <div class="row"><span class="muted">Amount:</span>${[1,5,10,'All'].map(q=>`<button data-q="${q}" class="${bankQ===q?'sel':''}" style="min-height:32px;padding:2px 10px">${q}</button>`).join('')}</div></div>
  <div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b><button id="da" style="min-height:32px">Deposit pack</button><button id="dw" style="min-height:32px">Deposit worn</button></div>${packGrid()}</div></div>`,()=>{bindPack();
  box.querySelectorAll('[data-b]').forEach(b=>b.onclick=()=>withdraw(+b.dataset.b));box.querySelectorAll('[data-bt]').forEach(b=>b.onclick=()=>{bankTab=b.dataset.bt;openBank()});
  box.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{bankQ=b.dataset.q==='All'?'All':+b.dataset.q;openBank()});
  const se=$('bsearch');se.oninput=()=>{bankFind=se.value.toLowerCase();const p=se.selectionStart;openBank();const n=$('bsearch');n.focus();n.setSelectionRange(p,p)};
  $('da').onclick=()=>{if(NET.online)return NET.bank('deposit_all');S.inv.forEach((s,i)=>s&&deposit(i,1));openBank()};$('dw').onclick=()=>{if(NET.online){S.eq8.forEach((k,j)=>k&&NET.unequip(j));return NET.bank('deposit_all')}S.eq8.forEach((k,j)=>{if(k){bankAdd(k,1);S.eq8[j]=null}});syncEqMirror();dirty=true;openBank()}},true)}
function bankAdd(k,n){const b=S.bank.find(b=>b.id===k);if(b)b.n+=n;else S.bank.push({id:k,n})}
function deposit(i,quiet){const s=S.inv[i];if(!s)return;if(NET.online)return NET.bank('deposit',i,bankQ==='All'||I[s.id].st?'all':bankQ);const n=quiet||bankQ==='All'||I[s.id].st?count(s.id):Math.min(bankQ,count(s.id));bankAdd(s.id,n);if(I[s.id].st)S.inv[i]=null;else if(quiet)S.inv[i]=null;else remove(s.id,n);dirty=true;if(!quiet)openBank()}
function withdraw(i){const b=S.bank[i];if(NET.online)return NET.bank('withdraw',b.slot,bankQ==='All'?'all':bankQ);let n=bankQ==='All'?b.n:Math.min(bankQ,b.n);if(!I[b.id].st)n=Math.min(n,free());if(!n||!canAdd(b.id))return msg('Your pack is full.','bad');add(b.id,n);b.n-=n;if(b.n<=0)S.bank.splice(i,1);openBank()}
function openShop(){if(NET.online)return msg('Tap a trader to trade.','bad');ctx='shop';const LIST=zone&&zone.type==='city'?SHOP.concat(SHOP_CITY):SHOP;dialog(`<h2>${esc(zone?zone.name:'Hollowmere')} trading post</h2><p class="muted">The trader buys anything at about 60% of its worth. Tap your items to sell one.</p><div class="bcols"><div class="list">${LIST.map(([k,p],i)=>`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}</span><button data-buy="${i}">${p} coins</button></div>`).join('')}</div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b><span class="muted">${count('coins')} coins</span></div>${packGrid()}</div></div>`,()=>{bindPack();
  box.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{const[k,p]=LIST[+b.dataset.buy];if(count('coins')<p)return msg("You can't afford that.",'bad');if(!free()&&count('coins')!==p)return msg('Your pack is full.','bad');remove('coins',p);add(k);msg(`You buy a ${I[k].n.toLowerCase()}.`);openShop()})},true)}
function sell(i){const s=S.inv[i];if(s.id==='coins'||s.id==='ember'||s.id==='letter')return;const p=Math.floor(I[s.id].v*.6);S.inv[i]=null;if(p)add('coins',p);msg(`You sell the ${I[s.id].n.toLowerCase()} for ${p} coins.`);openShop()}
/* Staff panel and /give popup. The server enforces the staff role on every
   command; the client only shows these to accounts the welcome packet
   flagged as moderator or admin. */
function admCatalogue(){const q=admFind.trim().toLowerCase();return Object.keys(I).filter(k=>!q||I[k].n.toLowerCase().includes(q)||k.includes(q)).sort((a,b)=>I[a].n.localeCompare(I[b].n))}
function renderAdminList(){const list=$('adm-list');if(!list)return;const keys=admCatalogue(),cap=200;
  list.innerHTML=(keys.length?keys.slice(0,cap).map(k=>`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}</span><button data-add="${k}">Add</button></div>`).join(''):'<p class="muted">No items match.</p>')+(keys.length>cap?`<p class="muted">${keys.length-cap} more — keep typing to narrow it down.</p>`:'');
  list.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{const k=b.dataset.add;if(!admSel.some(s=>s.k===k))admSel.push({k,qty:1});renderAdminSel()});
  const c=$('adm-count');if(c)c.textContent=Object.keys(I).length+' items in the game'}
function renderAdminSel(){const el=$('adm-sel');if(!el)return;
  el.innerHTML=admSel.length?admSel.map(s=>`<div class="li"><img src="${icon(s.k)}" alt=""><span>${esc(I[s.k].n)}</span><input type="number" min="1" max="1000000" value="${s.qty}" data-qty="${s.k}" style="width:76px" aria-label="Amount"><button data-del="${s.k}">Remove</button></div>`).join(''):'<p class="muted">Nothing selected yet — tap Add on items below.</p>';
  el.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{admSel=admSel.filter(s=>s.k!==b.dataset.del);renderAdminSel()});
  el.querySelectorAll('[data-qty]').forEach(inp=>inp.onchange=()=>{const s=admSel.find(x=>x.k===inp.dataset.qty);if(s)s.qty=Math.max(1,Math.min(1000000,Math.floor(+inp.value)||1))})}
function openAdmin(focus){if(!NET.online)return;ctx='admin';
  const near=[...new Set([myName,...[...remotes.values()].map(r=>r.name)])].filter(Boolean);
  dialog(`<div class="row" style="justify-content:space-between;margin:0 0 2px"><h2 style="margin:0">${focus==='give'?'Give items':'Admin panel'}</h2><button data-close class="xbtn" aria-label="Close">✕</button></div>
  <h3 class="admsec">Player</h3>
  <div class="row" style="margin:4px 0"><input id="adm-name" placeholder="Player name (must be online)" value="${esc(admTarget)}" aria-label="Player name" style="flex:1"></div>
  ${near.length?`<div class="row" style="margin:2px 0">${near.map(n=>`<button data-near="${esc(n)}" style="min-height:30px">${esc(n)}</button>`).join('')}</div>`:''}
  <h3 class="admsec">Give items <span class="muted" id="adm-count" style="font-family:Manrope;font-size:12px;letter-spacing:0"></span></h3>
  <div id="adm-sel"></div>
  <div class="row" style="margin:6px 0"><input id="adm-find" placeholder="Search every item in the game" value="${esc(admFind)}" aria-label="Search items" style="flex:1"></div>
  <div class="list" id="adm-list" style="max-height:190px;overflow-y:auto"></div>
  <div class="row" style="margin-top:8px"><button id="adm-give" class="sel">Give selected items</button></div>
  ${focus==='give'?'':`<h3 class="admsec">Set a level</h3>
  <div class="row" style="margin:4px 0"><select id="adm-skill" aria-label="Skill" style="flex:1">${SK.map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select><input id="adm-lvl" type="number" min="1" max="99" value="99" aria-label="Level" style="width:76px"><button id="adm-setlvl" class="sel">Set level</button></div>
  <h3 class="admsec">Announce</h3>
  <div class="row" style="margin:4px 0"><input id="adm-ann" placeholder="Message to every player" aria-label="Announcement" style="flex:1"><button id="adm-annb">Announce</button></div>
  <h3 class="admsec">Kick</h3>
  <div class="row" style="margin:4px 0"><button id="adm-kick">Kick the named player</button></div>`}`,()=>{
  box.querySelectorAll('[data-near]').forEach(b=>b.onclick=()=>{$('adm-name').value=b.dataset.near;admTarget=b.dataset.near});
  $('adm-name').oninput=e=>admTarget=e.target.value;
  const se=$('adm-find');se.oninput=()=>{admFind=se.value;renderAdminList()};
  renderAdminList();renderAdminSel();
  $('adm-give').onclick=()=>{const name=$('adm-name').value.trim();if(!name)return msg('Type the player name first.','bad');if(!admSel.length)return msg('Add at least one item first.','bad');
    for(const s of admSel)NET.chat(`/give ${name} ${s.k} ${s.qty}`,'local');
    admSel=[];closeDlg()};
  const sl=$('adm-setlvl');if(sl)sl.onclick=()=>{const name=$('adm-name').value.trim();if(!name)return msg('Type the player name first.','bad');const lvl=Math.max(1,Math.min(99,Math.floor(+$('adm-lvl').value)||1));NET.chat(`/setlevel ${name} ${$('adm-skill').value} ${lvl}`,'local')};
  const ab=$('adm-annb');if(ab)ab.onclick=()=>{const v=$('adm-ann').value.trim();if(!v)return;NET.chat('/announce '+v,'local');$('adm-ann').value=''};
  const kb=$('adm-kick');if(kb)kb.onclick=()=>{const name=$('adm-name').value.trim();if(!name)return msg('Type the player name first.','bad');NET.chat('/kick '+name,'local');closeDlg()};
  },true)}
/* Online trading: the server holds offers in escrow; both sides must confirm. */
let tradeState=null;
function openTradeRequest(p){dialog(`<h2>Trade</h2><p>${esc(p.partner)} wants to trade with you.</p><div class="row"><button data-tacc="1" class="sel">Accept</button><button data-tdec="1">Decline</button></div>`,()=>{box.querySelectorAll('[data-tacc]').forEach(b=>b.onclick=()=>NET.trade('accept'));box.querySelectorAll('[data-tdec]').forEach(b=>b.onclick=()=>{NET.trade('decline');closeDlg()})})}
function openTrade(){const st=tradeState;if(!st)return;ctx='trade';
  const offerRows=S.inv.map((s,sl)=>{if(!s)return'';ensureItem(s.id);const d=I[s.id];if(d.gd&&d.gd.tradeable===false)return'';return`<div class="li"><img src="${icon(s.id)}" alt=""><span>${esc(d.n)}${s.n>1?' ×'+s.n:''}</span><button data-toffer="${sl}">Offer 1</button>${s.n>1?`<button data-tofferall="${sl}">Offer all</button>`:''}</div>`}).join('');
  const list=(arr,rem)=>arr.map(([k,q],i)=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}${q>1?' ×'+q:''}</span>${rem?`<button data-trem="${i}">Take back</button>`:''}</div>`}).join('')||'<p class="muted">Nothing yet.</p>';
  dialog(`<h2>Trading with ${esc(st.partner)}</h2><p class="muted">Offered items leave your pack until the trade finishes or is cancelled. Changing an offer clears both confirmations.</p><div class="bcols"><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">You offer ${st.youOk?'· confirmed ✓':''}</b></div><div class="list">${list(st.you,1)}</div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b></div><div class="list">${offerRows||'<p class="muted">Nothing to offer.</p>'}</div></div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">${esc(st.partner)} offers ${st.themOk?'· confirmed ✓':''}</b></div><div class="list">${list(st.them,0)}</div></div></div><div class="row"><button data-tconfirm="1" class="sel" ${st.youOk?'disabled':''}>${st.youOk?'Waiting for '+esc(st.partner)+'…':'Confirm trade'}</button><button data-tcancel="1">Cancel trade</button></div>`,()=>{
  box.querySelectorAll('[data-toffer]').forEach(b=>b.onclick=()=>NET.trade('offer',{slot:+b.dataset.toffer,qty:1}));
  box.querySelectorAll('[data-tofferall]').forEach(b=>b.onclick=()=>{const s=S.inv[+b.dataset.tofferall];if(s)NET.trade('offer',{slot:+b.dataset.tofferall,qty:s.n})});
  box.querySelectorAll('[data-trem]').forEach(b=>b.onclick=()=>NET.trade('remove',{index:+b.dataset.trem}));
  box.querySelectorAll('[data-tconfirm]').forEach(b=>b.onclick=()=>NET.trade('confirm'));
  box.querySelectorAll('[data-tcancel]').forEach(b=>b.onclick=()=>NET.trade('cancel'));
  box.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{NET.trade('cancel');closeDlg()})},true)}
/* Online shop: the server owns the stock, prices and coins. Stock is fixed; the pack list re-renders on every items packet. */
let shopState=null;
let listingsState=null,lastPending=null;
function openListings(){if(!listingsState)return;ctx='listings';const st=listingsState;const mineIds=new Set(st.mine.map(r=>r[0]));
  const typed={};box.querySelectorAll('input[id^="lq"],input[id^="lp"]').forEach(inp=>{typed[inp.id]=inp.value});
  const buyRows=st.listings.filter(r=>!mineIds.has(r[0])).map(([id,k,q,price,seller])=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}${q>1?' ×'+q:''}<br><small class="muted">${price} coins each · sold by ${esc(seller)}</small></span><button data-lbuy="${id}" data-q="1">Buy 1</button>${q>1?`<button data-lbuy="${id}" data-q="${q}">Buy all</button>`:''}</div>`}).join('');
  const mineRows=st.mine.map(([id,k,q,price])=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}${q>1?' ×'+q:''}<br><small class="muted">${price} coins each</small></span><button data-lcancel="${id}">Take down</button></div>`}).join('');
  const sellRows=S.inv.map((s,sl)=>{if(!s||s.id==='coins')return'';ensureItem(s.id);const d=I[s.id];if(d.gd&&d.gd.tradeable===false)return'';return`<div class="li" style="flex-wrap:wrap"><img src="${icon(s.id)}" alt=""><span>${esc(d.n)}${s.n>1?' ×'+s.n:''}<br><small class="muted">worth ${d.v||0} coins</small></span><span style="flex:1 1 100%;display:flex;gap:6px;align-items:center;justify-content:flex-end"><small class="muted">Qty</small><input type="number" min="1" max="${s.n}" value="${typed['lq'+sl]??s.n}" id="lq${sl}" style="width:56px" aria-label="How many to list"><small class="muted">Coins each</small><input type="number" min="1" value="${typed['lp'+sl]??Math.max(1,d.v||1)}" id="lp${sl}" style="width:76px" aria-label="Price per item in coins"><button data-llist="${sl}">List</button></span></div>`}).join('');
  dialog(`<h2>Grand Trade Exchange — the board</h2><p class="muted">Players sell to players here. Listed items are held by the Exchange until they sell or you take them down; sale coins wait here for you to collect. You carry ${count('coins')} coins.</p>${st.pending>0?`<div class="row" style="margin-top:0"><b style="color:var(--ink2)">${st.pending} coins from your sales are waiting.</b><button data-lcollect="1" class="sel">Collect</button></div>`:''}<div class="bcols"><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">For sale</b></div><div class="list">${buyRows||'<p class="muted">Nothing is listed right now.</p>'}</div><div class="row"><b style="color:var(--ink2)">Your listings</b></div><div class="list">${mineRows||'<p class="muted">You have nothing listed.</p>'}</div></div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Sell from your pack</b></div><div class="list">${sellRows||'<p class="muted">Nothing to sell.</p>'}</div></div></div>`,()=>{
  box.querySelectorAll('[data-lbuy]').forEach(b=>b.onclick=()=>NET.market('buy',{id:+b.dataset.lbuy,qty:+b.dataset.q}));
  box.querySelectorAll('[data-lcancel]').forEach(b=>b.onclick=()=>NET.market('cancel',{id:+b.dataset.lcancel}));
  box.querySelectorAll('[data-lcollect]').forEach(b=>b.onclick=()=>NET.market('collect'));
  box.querySelectorAll('[data-llist]').forEach(b=>b.onclick=()=>{const sl=+b.dataset.llist;const s=S.inv[sl];if(!s)return;const q=Math.max(1,Math.min(s.n,Math.floor(+box.querySelector('#lq'+sl).value)||1));const pr=Math.max(1,Math.floor(+box.querySelector('#lp'+sl).value)||1);NET.market('list',{slot:sl,qty:q,price:pr})})},true)}
/* Server-judged achievements and renown while online (the server pays the rewards). */
let srvAch=null,srvRenown=0;
function openShopOnline(){if(!shopState)return;ctx='shopon';const st=shopState;
  const sellRows=S.inv.map((s,sl)=>{if(!s||s.id==='coins')return'';ensureItem(s.id);const d=I[s.id];if(d.gd&&d.gd.tradeable===false)return'';const price=Math.max(1,Math.floor((d.v||0)*st.buyRate));return`<div class="li"><img src="${icon(s.id)}" alt=""><span>${esc(d.n)}${s.n>1?' ×'+s.n:''}<br><small class="muted">sells for ${price} coins</small></span><button data-sell="${sl}">Sell 1</button>${s.n>1?`<button data-sellall="${sl}">Sell all</button>`:''}</div>`}).join('');
  dialog(`<h2>${esc(st.name)}</h2><p class="muted">You carry ${count('coins')} coins. The shop buys at ${Math.round(st.buyRate*100)}% of an item's worth.</p><div class="bcols"><div class="list">${st.stock.map(([k,price])=>{ensureItem(k);return`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}<br><small class="muted">${price} coins</small></span><button data-buy="${k}" data-price="${price}">Buy 1</button><button data-buy10="${k}" data-price="${price}">Buy 10</button></div>`}).join('')}</div><div><div class="row" style="margin-top:0"><b style="color:var(--ink2)">Your pack</b></div><div class="list">${sellRows||'<p class="muted">Nothing to sell.</p>'}</div></div></div>`,()=>{
  box.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>NET.shop('buy',{item:b.dataset.buy,qty:1}));
  box.querySelectorAll('[data-buy10]').forEach(b=>b.onclick=()=>NET.shop('buy',{item:b.dataset.buy10,qty:10}));
  box.querySelectorAll('[data-sell]').forEach(b=>b.onclick=()=>NET.shop('sell',{slot:+b.dataset.sell,qty:1}));
  box.querySelectorAll('[data-sellall]').forEach(b=>b.onclick=()=>{const s=S.inv[+b.dataset.sellall];if(s)NET.shop('sell',{slot:+b.dataset.sellall,qty:s.n})})},true)}
function openAnvil(){if(NET.online)return openStation('anvil');dialog(`<h2>Anvil</h2><p class="muted">Smithing ${L('smithing')}. Bars: ${count('rust_bar')} rustite, ${count('grey_bar')} greystone.</p><div class="list">${SMITH.map(([k,bar,n,req],i)=>`<div class="li"><img src="${icon(k)}" alt=""><span>${esc(I[k].n)}<br><small class="muted">${n} ${I[bar].n.toLowerCase()}s · level ${req}</small></span><button data-sm="${i}">Forge</button></div>`).join('')}</div>`,()=>{
  box.querySelectorAll('[data-sm]').forEach(b=>b.onclick=()=>{const[k,bar,n,req,x]=SMITH[+b.dataset.sm];if(L('smithing')<req)return msg(`You need Smithing ${req}.`,'bad');if(count(bar)<n)return msg(`You need ${n} ${I[bar].n.toLowerCase()}s.`,'bad');remove(bar,n);add(k);xp('smithing',x);E('forge_'+k);msg(`You hammer out a ${I[k].n.toLowerCase()}.`,'good');openAnvil()})})}
/* Online crafting dialogs. The server still checks the station, tool, level and materials. */
let stationTab=null,stationKind=null;
const TOOL_ITEM={hammer:'hammer',tinderbox:'tinderbox',knife:'fletching_knife',needle:'needle',chisel:'chisel'};
const TOOL_N={hammer:'hammer',tinderbox:'tinderbox',knife:'fletching knife',needle:'needle and thread',chisel:'chisel'};
function recipeReady(r){return L(r.skill)>=r.level&&r.inputs.every(x=>count(x.item)>=x.qty)&&(!r.tool||count(TOOL_ITEM[r.tool])>0)}
function recipeRow(r){const out=r.output?ensureItem(r.output.item):null,ready=recipeReady(r);
  const inputs=r.inputs.map(x=>`${count(x.item)}/${x.qty} ${esc(ensureItem(x.item).n.toLowerCase())}`).join(', ');
  return`<div class="li"><img src="${icon(r.output?r.output.item:r.inputs[0].item)}" alt=""><span><b>${esc(out?out.n:'Light a fire')}</b>${r.output&&r.output.qty>1?' ×'+r.output.qty:''}<br><small class="muted">${inputs} · ${SKN[r.skill]} ${r.level} (you ${L(r.skill)})${r.tool?' · '+TOOL_N[r.tool]:''} · ${r.xp} xp</small></span><button data-make="${r.key}" ${ready?'':'disabled'}>Make</button></div>`}
function bindRecipes(){box.querySelectorAll('[data-make]').forEach(b=>b.onclick=()=>{if(!NET.online)return msg('That is available when playing online.','bad');SFX.craft();NET.make(b.dataset.make)})}
function openPackCraft(itemKey){const recipes=GD.recipes.filter(r=>r.station==='pack'&&r.inputs.some(x=>x.item===itemKey)).sort((a,b)=>a.level-b.level||a.key.localeCompare(b.key));
  ctx='packcraft:'+itemKey;const skills=new Set(recipes.map(r=>r.skill));
  const title=skills.has('fletching')&&!skills.has('crafting')?'Fletching':skills.has('crafting')&&!skills.has('fletching')?'Crafting':'Crafting and fletching';
  dialog(`<h2>${title}</h2><p class="muted">Using ${esc(ensureItem(itemKey).n.toLowerCase())}. The server checks your level, tool and materials.</p><div class="list">${recipes.map(recipeRow).join('')||'<p class="muted">Nothing can be made from that here.</p>'}</div>`,bindRecipes,true)}
function openStation(kind,shrineKind){stationKind=shrineKind||null;ctx='station:'+kind+(shrineKind?':'+shrineKind:'');
  let title='',intro='',recipes=[],tabs='';
  if(kind==='anvil'){title='Anvil';recipes=GD.recipes.filter(r=>r.station==='anvil');
    const metals=[...new Map(recipes.map(r=>[ensureItem(r.output.item).look?.material,ensureItem(r.output.item).look?.tier])).entries()].filter(([m])=>m).sort((a,b)=>a[1]-b[1]).map(([m])=>m);
    if(!metals.includes(stationTab))stationTab=metals.find(m=>count(m+'_bar')>0)||metals[0];
    tabs=`<div class="btabs">${metals.map(m=>`<button data-stab="${m}" class="${stationTab===m?'sel':''}">${esc(ensureItem(m+'_bar').n.replace(/ bar$/,''))}</button>`).join('')}</div>`;
    recipes=recipes.filter(r=>ensureItem(r.output.item).look?.material===stationTab);
    intro=`Smithing ${L('smithing')}. You carry ${count(stationTab+'_bar')} ${esc(ensureItem(stationTab+'_bar').n.toLowerCase())}s.`}
  else if(kind==='loom'){title='Loom';recipes=GD.recipes.filter(r=>r.station==='loom');intro=`Crafting ${L('crafting')}. Two threads weave into one cloth.`}
  else if(kind==='altar'){title='Arcane altar';recipes=GD.recipes.filter(r=>r.station==='altar');intro=`Magic ${L('magic')}. Socket an elemental orb into a basic staff.`}
  else if(kind==='shrine'){const el=shrineKind||'fire';title=el[0].toUpperCase()+el.slice(1)+' shrine';recipes=GD.recipes.filter(r=>r.station==='shrine'&&r.shrine===el);intro=`Magic ${L('magic')}. Charge a blank orb with ${el}.`}
  recipes.sort((a,b)=>a.level-b.level||a.key.localeCompare(b.key));
  const extra=kind==='altar'?`<div class="list"><div class="li"><span><b>Arcane emporium</b><br><small class="muted">The arcanist here sells blank and elemental orbs.</small></span><button data-emporium="1">Trade</button></div></div>`:'';
  dialog(`<h2>${title}</h2><p class="muted">${intro}</p>${tabs}<div class="list">${recipes.map(recipeRow).join('')||'<p class="muted">Nothing to make here.</p>'}</div>${extra}`,()=>{
    bindRecipes();box.querySelectorAll('[data-stab]').forEach(b=>b.onclick=()=>{stationTab=b.dataset.stab;openStation(kind,shrineKind)});box.querySelectorAll('[data-emporium]').forEach(b=>b.onclick=()=>NET.shop('open',{shop:'arcane_emporium'}))},true)}

function openElder(){const q=S.q;let t='',btn='';
  if(q.supper===0)t="Ah, a new face. Wren will show you the ropes first; come back when she sends you.";
  else if(q.supper===1){if(count('pike')>=3&&count('pine')>=5){t='Is that pike I smell? Wonderful!';btn='<button id="qa" class="sel">Hand them over</button>'}else t=`Pike live in the deeper rivers and lakes away from the village. You need Fishing 12, Cooking 12 and a fishing rod. So far you carry ${count('pike')}/3 pike and ${count('pine')}/5 pine logs.`}
  else if(q.ember===0)t=count('letter')?`Please, carry my letter to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}, to the ${dirFrom(START,S_TOWN)}.`:'Be safe out on the roads, friend.';
  else if(q.ember===1){if(count('ember')){t='The ember! Let me set it back in our hearth, and fold what heat is left into a blade for you.';btn='<button id="qa" class="sel">Give the ember</button>'}else t=`The Warden waits in Warden's Hollow, far to the ${wd()}. Bring food and greystone gear or better.`}
  else t='The hearth burns warm again, thanks to you. Vael is wide, friend. Go and see it.';
  dialog(`<h2>Elder Mabry</h2><p>${t}</p><div class="row">${btn}</div>`,()=>{const b=$('qa');if(b)b.onclick=()=>{
    if(q.supper===1){remove('pike',3);remove('pine',5);q.supper=2;add('coins',300);xp('cooking',400);xp('firemaking',300);msg("Mabry's Supper complete! 300 coins.",'lv')}
    else if(q.ember===1){remove('ember');q.ember=2;if(!add('ember_blade'))bankAdd('ember_blade',1);xp('attack',1500);xp('strength',1500);lightHearth();S.renown+=10;banner('The Hearth Burns','Story complete',1);msg('The hearth of Hollowmere roars back to life! You receive the Wardenfire blade and 10 renown.','lv')}
    openElder()}})}
let tip=0;const TIPS=['Pine grows all around Hollowmere. Ashwood grows deeper in the wilds once you reach Woodcutting 15.','Light logs from your pack, then tap the fire to cook raw fish. A smithy range burns less food.',`A small rustite quarry lies just ${QUARRY?dirName(...QUARRY):'outside'} of the village. Smelt ore at the furnace, then forge tools and gear at the anvil.`,'Forge a better hatchet or pickaxe and add it to your belt. Better tools work much faster.','Mudlings lurk close to the village. Thornwolves and cave grubs roam further out, and they bite back.','Roads link every village, town and city. Open the Map tab to find your way. Cities have banks, shops and smithies.','Elder Mabry lives here in Hollowmere and needs a hand.'];
function openVillager(o){const here=SETT.find(s=>s.name===o.home)||START,others=SETT.filter(s=>s!==here).sort((a,b)=>Math.hypot(a.x-here.x,a.y-here.y)-Math.hypot(b.x-here.x,b.y-here.y));const t=others[(o.name.length)%3]||others[0],big=SETT.filter(s=>s.type==='city').sort((a,b)=>Math.hypot(a.x-here.x,a.y-here.y)-Math.hypot(b.x-here.x,b.y-here.y))[0];
  const lines=[`Welcome to ${here.name}. Follow the road ${dirFrom(here,t)} and you'll reach ${t.name}.`,`If you need a bank, the nearest city is ${big.name}, to the ${dirFrom(here,big)}.`,'Keep to the roads after dark. The wolves stay off the cobbles.','Ashwood burns hotter than pine, and the smith pays well for greystone.','I once saw a fish shoal swim right out from under a fisherman\'s net.'];
  dialog(`<h2>${esc(o.name)}</h2><p>${esc(lines[(o.name.charCodeAt(0)+tickN)%lines.length])}</p>`)}
function dirFrom(a,b){const ang=Math.atan2(b.y-a.y,b.x-a.x),i=((Math.round(ang/(Math.PI/4))%8)+8)%8;return['east','south-east','south','south-west','west','north-west','north','north-east'][i]}
function openGuide(k){const rows=[];const T=(l,t)=>rows.push([l,t]);
  if(k==='woodcutting'){Object.values(TREE).forEach(d=>T(d.req,`Chop ${d.n.toLowerCase()} (${d.xp} xp)`));T(1,`Belt hatchet: ${toolName('hatchet')}. Better hatchets chop much faster.`);T(1,"Rare bird's nests drop coins.")}
  if(k==='mining'){Object.values(ROCK).forEach(d=>T(d.req,`Mine ${d.n.toLowerCase()} (${d.xp} xp)`));T(1,`Belt pickaxe: ${toolName('pick')}. Better pickaxes mine much faster.`);T(1,'Rough gems turn up about once in 45 ores.')}
  if(k==='fishing'){Object.values(SPOT).forEach(d=>T(d.req,`${d.n} (${d.xp} xp)`));T(16,'Minnow double catches start 15 levels above the spot.');T(1,'Shoals sometimes swim to a new spot nearby.')}
  if(k==='cooking'){Object.entries(COOK).forEach(([r,d])=>{T(d.req,`Cook ${I[r].n.toLowerCase()} (${d.xp} xp, heals ${I[d.to].heal})`);T(d.req+12,`Never burn ${I[d.to].n.toLowerCase()} on a range (fires: level ${d.req+14})`)})}
  if(k==='firemaking'){Object.entries(FIRE).forEach(([l,d])=>T(d.req,`Light ${I[l].n.toLowerCase()} (${d.xp} xp)`));T(1,'Higher levels light faster and fires burn longer. Ashwood burns longest.')}
  if(k==='smithing'){T(1,'Smelt rustite ore into bars (6 xp)');T(15,'Smelt greystone ore plus one rustite flux (14 xp)');T(30,'Smelt two duskiron ores into a bar (30 xp)');SMITH.forEach(([it,b,n,l,x])=>T(l,`Forge ${I[it].n.toLowerCase()} from ${n} bars (${x} xp)`))}
  if(k==='attack'||k==='strength'||k==='defence')Object.entries(I).filter(([,d])=>d.req&&d.req[0]===k).forEach(([,d])=>T(d.req[1],`Equip ${d.n.toLowerCase()}`));
  if(k==='strength')[1,10,20,30,40,50].forEach(l=>T(l,`Max hit ${1+Math.floor((l+wb().str)/4)} with your current weapon`));
  if(k==='attack'){T(1,'Accuracy rises with every level and your weapon bonus.');Object.values(WT).forEach(w=>T(1,`${w.n[0].toUpperCase()+w.n.slice(1)}s: ${w.info}`))}if(k==='defence')T(1,'Each level and your armour make monsters miss more.');
  if(k==='hitpoints')[1,14,28,42].forEach(l=>T(l,`Regain 1 health every ${Math.max(4,12-Math.floor(l/7))} ticks`));
  if(k==='ranged'){[1,10,20,30,40,50,60,75].forEach((l,i)=>T(l,`Tier ${i+1} bows and hide armour`));T(1,'Bows strike from range; keep a clear line to your target.')}
  if(k==='magic'){[1,10,20,30,40,50,60,75].forEach((l,i)=>T(l,`Tier ${i+1} staves and mage armour`));T(1,'Socket elemental orbs into staves at an arcane altar.');T(1,'Charge blank orbs at the matching elemental shrine.')}
  if(k==='fletching'){[1,10,20,30,40,50,60,75].forEach((l,i)=>T(l,`Tier ${i+1} bows and staves from logs`));T(1,'Tap logs in your pack and choose Fletch. You need a fletching knife.')}
  if(k==='crafting'){T(1,'Pick flax and weave linen cloth at a loom.');T(5,'Cut a blank orb from a rough gem with a chisel.');[1,10,20,30,40,50,60,75].forEach((l,i)=>T(l,`Tier ${i+1} hide and fabric armour`));T(1,'Tap hides or cloth in your pack and choose Craft. You need a needle.')}
  if(k==='farming'){GD.crops.forEach(c=>T(c.level,`Plant ${c.name.toLowerCase()} (ready in ${Math.round(c.growMs/60000)} min, ${c.xp} xp)`));T(1,'Every settlement has farming patches. Seeds are sold at the general store. Crops grow in real time, even while you are away.')}
  rows.sort((a,b)=>a[0]-b[0]);const lv=L(k);
  dialog(`<h2>${SKN[k]} guide</h2><p class="muted">Level ${lv}. Unlocked items are bright.</p><div class="list">${rows.map(([l,t])=>`<div class="li" style="opacity:${lv>=l?1:.45}"><b style="width:34px;text-align:center">${l}</b><span>${esc(t)}</span></div>`).join('')}</div>`)}
const worldMap=makeWorldMap({url:mapUrl,world:WG,where:()=>[P.x+.5,P.y+.5],target:()=>storyTgt});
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
  ['tot100','Well rounded','Reach total level 100',()=>totalLv()>=100,400],['tot250','Pillar of the realm','Reach total level 250',()=>totalLv()>=250,1500],['tot500','Master of Vael','Reach total level 500 (every skill maxed)',()=>totalLv()>=500,10000],
  ['cmb20','Brawler','Reach combat level 20',()=>cmb()>=20,200],['cmb35','Champion','Reach combat level 35',()=>cmb()>=35,800],['kill100','Monster hunter','Defeat 100 monsters',()=>st('kill')>=100,500],['kill1000','Scourge of the wilds','Defeat 1,000 monsters',()=>st('kill')>=1000,4000],
  ['visit5','Wayfarer','Discover 5 settlements',()=>S.seenS.length>=5,200],['visit18','Cartographer','Discover all 18 settlements',()=>S.seenS.length>=SETT.length,2000],['cities','City lights','Visit all 3 cities',()=>SETT.filter(s=>s.type==='city').every(s=>S.seenS.includes(s.name)),600],
  ['rich','Well off','Own 10,000 coins',()=>count('coins')+(S.bank.find(b=>b.id==='coins')?.n||0)>=1e4,0],['dusk','Duskforged','Forge any duskiron item',()=>sumSt('forge_dusk')>=1,800],['gem10','Glimmer','Find 10 rough gems',()=>st('gem')>=10,300],
  ['pike50','Pike master','Cook 50 pike',()=>st('cook_pike')>=50,500],['warden','Ember bearer','Defeat the Stone Warden',()=>st('kill_warden')>=1,1000],['pet','Best friend','Find a pet',()=>S.pets.length>=1,500],
  ['task10','Reliable','Complete 10 tasks',()=>S.tasksDone>=10,300],['task50','Hero of the board','Complete 50 tasks',()=>S.tasksDone>=50,1500],['clog','Collector','Fill half of your collection log',()=>Object.keys(S.clog).length>=Math.ceil(CLOG.length/2),2000],['story','Hearth restored','Finish the story',()=>S.q.ember>=2,2500]];
function checkAch(){const srv=NET.online?new Set((GD.achievements||[]).map(a=>a.key)):null;for(const[k,n,,f,c]of ACH)if(!S.ach.includes(k)&&f()){if(srv&&srv.has(k))continue;S.ach.push(k);if(NET.online){banner(n,'Achievement unlocked',1);msg(`Achievement unlocked: ${n}!`,'lv')}else{S.renown+=2;if(c)add('coins',c)||bankAdd('coins',c);banner(n,'Achievement unlocked',1);msg(`Achievement unlocked: ${n}! +${c?c+' coins, ':''}2 renown.`,'lv')}dirty=true}}
// task board
const TASKGEN=[()=>{const o=[['log_pine','Chop',`pine logs`,'woodcutting',1]];if(L('woodcutting')>=15)o.push(['log_ash','Chop','ashwood logs','woodcutting',15]);return o},
  ()=>{const o=[['ore_rust_ore','Mine','rustite ore','mining',1]];if(L('mining')>=15)o.push(['ore_grey_ore','Mine','greystone ore','mining',15]);if(L('mining')>=30)o.push(['ore_dusk_ore','Mine','duskiron ore','mining',30]);return o},
  ()=>{const o=[['fish_raw_minnow','Catch','minnows','fishing',1]];if(L('fishing')>=12)o.push(['fish_raw_pike','Catch','pike','fishing',12]);return o},
  ()=>{const o=[['cook_minnow','Cook','minnows','cooking',1],['fire','Light','fires','firemaking',1]];if(L('cooking')>=12)o.push(['cook_pike','Cook','pike','cooking',12]);return o},
  ()=>{const o=[['smelt_rust_bar','Smelt','rustite bars','smithing',1]];if(L('smithing')>=15)o.push(['smelt_grey_bar','Smelt','greystone bars','smithing',15]);if(L('smithing')>=30)o.push(['smelt_dusk_bar','Smelt','duskiron bars','smithing',30]);return o},
  ()=>{const c=cmb(),o=[];if(c<14)o.push(['kill_mudling','Defeat','mudlings',null,1]);if(c>=8)o.push(['kill_thornwolf','Defeat','thornwolves',null,12]);if(c>=18)o.push(['kill_grub','Defeat','cave grubs',null,21]);if(c>=28)o.push(['kill_duskbear','Defeat','duskbears',null,32]);return o}];
function newTask(avoid){let o;for(let k=0;k<20;k++){const g=TASKGEN[Math.floor(Math.random()*TASKGEN.length)]();o=g[Math.floor(Math.random()*g.length)];if(!avoid||!avoid.includes(o[0]))break}
  const[ev,verb,what,sk,lv]=o,n=sk?R(8,20):R(5,12);return{ev,t:`${verb} ${n} ${what}`,n,c:0,sk:sk||S.style,xp:Math.round(n*(12+lv*2.2)),coins:Math.round(n*(4+lv*1.5)),ren:1+(n>14?1:0)}}
function fillTasks(){if(NET.online)return;while(S.tasks.length<3)S.tasks.push(newTask(S.tasks.map(t=>t.ev)))}
function taskEv(ev,n){if(NET.online)return;for(const t of S.tasks)if(t.ev===ev&&t.c<t.n){t.c=Math.min(t.n,t.c+n);if(t.c>=t.n){S.tasksDone++;S.renown+=t.ren;add('coins',t.coins)||bankAdd('coins',t.coins);xp(t.sk,t.xp);banner(t.t,'Task complete',1);msg(`Task complete: ${t.t}! +${t.coins} coins, +${t.xp} ${SKN[t.sk]} xp, +${t.ren} renown.`,'lv');S.tasks.splice(S.tasks.indexOf(t),1);fillTasks()}dirty=true;break}}
// story
const nearSett=type=>SETT.filter(s=>s.type===type).sort((a,b)=>Math.hypot(a.x-START.x,a.y-START.y)-Math.hypot(b.x-START.x,b.y-START.y))[0];
const S_TOWN=nearSett('town')||START,S_CITY=nearSett('city')||START;
function nearObj(pred,cx,cy,rad){let best=null,bd=1e9;for(let y=Math.max(0,cy-rad);y<Math.min(H,cy+rad);y++)for(let x=Math.max(0,cx-rad);x<Math.min(W,cx+rad);x++){const o=obj[id(x,y)];if(o&&pred(o)){const d=(x-cx)**2+(y-cy)**2;if(d<bd){bd=d;best=[x,y]}}}return best}
/* people live in settlements, so only their ground is searched */
const NPCP={};function npcPos(k,home){const key=k+'|'+(home||'');if(!(key in NPCP)){NPCP[key]=null;
  for(const s of SETT){if(home&&s.name!==home)continue;const m=nearObj(o=>o.t==='npc'&&o.k===k&&(!home||o.home===home),s.x,s.y,s.r+4);if(m){NPCP[key]=[m[0],m[1],obj[id(m[0],m[1])]];break}}}return NPCP[key]}
const nameOf=(k,home)=>{const p=npcPos(k,home);return p?npcName(p[2]):'the '+k};
const SMITHY={furnace:nearObj(o=>o.t==='furnace',START.x,START.y,24),anvil:nearObj(o=>o.t==='anvil',START.x,START.y,24),range:nearObj(o=>o.t==='range',START.x,START.y,24)};
const nearP=(pred,r=50)=>nearObj(pred,P.x,P.y,r);
const nearMon=k=>{let b=null,bd=1e9;for(const m of NET.online?mons:spawned)if(!m.dead&&m.k===k){const d=(m.x-P.x)**2+(m.y-P.y)**2;if(d<bd){bd=d;b=[m.x,m.y]}}return b};
const elderAt=()=>npcPos('elder'),wd=()=>WARDEN?dirName(...WARDEN):'wilds';
const STORY=[
 {ch:'Prologue: A Cold Welcome',t:'Talk to Wren the Guide by the well',talk:'wren',say:()=>['Wren: There you are! The carter said a traveller was coming. Welcome to Hollowmere.','Wren: You will have heard the Ember Hearths are failing across Vael. Ours went cold a month ago, and the wild things grow bolder every night.',"Wren: If you mean to help, first learn to look after yourself. Here: a worn hatchet for your belt, a tinderbox and a small net. Every skill needs its tool.",'Wren: Chop some pine from the trees round the village. Follow the gold marker.'],act:()=>{S.tools.hatchet=Math.max(S.tools.hatchet,0);for(const k of['tinderbox','net'])if(!count(k))add(k)||bankAdd(k,1)}},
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
 {t:'Report back to Wren',talk:'wren',say:()=>['Wren: Look at you! You can feed yourself, arm yourself and hold your own out there.','Wren: Take this hearthstone. Snap it whenever you are lost and it will carry you home to Hollowmere. Innkeepers trade more for renown.','Wren: Check the task board in your Journal for work that pays, and Elder Mabry has asked to see you. His house is in the south-east corner.'],act:()=>{add('hearthstone')||bankAdd('hearthstone',1);fillTasks()}},
 {ch:"Chapter 1: Mabry's Supper",t:'Speak to Elder Mabry',talk:'elder',say:()=>["Mabry: So you're the traveller Wren keeps talking about. Sit, sit.","Mabry: Since the hearth went cold nobody has the heart to cook properly. Bring an old man 3 cooked pike and 5 pine logs for his own fire, and we'll talk about the real trouble.",'Mabry: Pike live in the deeper rivers and lakes. You need Fishing 12, Cooking 12 and a fishing rod from the trader. Practise on minnows first.'],act:()=>{S.q.supper=Math.max(S.q.supper,1)}},
 {t:'Bring Mabry 3 cooked pike and 5 pine logs',cond:()=>S.q.supper>=2,to:()=>count('pike')>=3&&count('pine')>=5?elderAt():L('fishing')>=12?nearP(o=>o.t==='spot'&&o.k==='pike',80):nearP(o=>o.t==='spot'&&o.k==='minnow',70)},
 {ch:'Chapter 2: The Cold Hearth',t:'Ask Elder Mabry about the hearth',talk:'elder',say:()=>['Mabry: Now, the real trouble.',`Mabry: Our hearth went dark the night the Stone Warden woke in Warden's Hollow, far to the ${wd()}. It tore the ember from our hearth and carries it in its chest.`,`Mabry: You're not ready to face it, and I can't help you train. Take this letter to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}, to the ${dirFrom(START,S_TOWN)}. Follow the road.`],act:()=>{add('letter')||bankAdd('letter',1)}},
 {t:()=>`Deliver Mabry's letter to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}`,talk:'reeve',home:S_TOWN.name,say:()=>['The Reeve reads the letter slowly. "So Hollowmere has gone cold too."','"Thornwolves have stalked our roads since the hearths failed. Bring me 4 thornwolf pelts so I know you can handle yourself out there."','"Then I will send you to someone who can actually help."'],act:()=>remove('letter')},
 {t:'Collect 4 thornwolf pelts',have:['pelt',4],to:()=>nearMon('thornwolf')},
 {t:()=>`Bring the pelts to ${nameOf('reeve',S_TOWN.name)} in ${S_TOWN.name}`,talk:'reeve',home:S_TOWN.name,say:()=>['"Four pelts! You will do. Here, for the road."',`"${nameOf('captain',S_CITY.name)} commands the guard in ${S_CITY.name}, to the ${dirFrom(S_TOWN,S_CITY)}. She has been hunting the Warden for weeks. Tell her I sent you."`],act:()=>{remove('pelt',4);add('coins',250)||bankAdd('coins',250);xp(S.style,400);S.renown+=3}},
 {ch:'Chapter 3: The Sunken Warden',t:()=>`Meet ${nameOf('captain',S_CITY.name)} in ${S_CITY.name}`,talk:'captain',home:S_CITY.name,say:()=>['"The Reeve sent you? Good. I need fighters, not farmers."',`"The Stone Warden squats inside a ring of boulders in Warden's Hollow, far to the ${wd()}. The ember in its chest is Hollowmere's."`,'"It hits hard. Train to combat level 25 at least, carry cooked pike, and wear greystone or better. Then take that ember back."'],act:()=>{S.q.ember=Math.max(S.q.ember,1)}},
 {t:"Defeat the Stone Warden and take back the ember",cond:()=>count('ember')>0||S.q.ember>=2,to:()=>WARDEN},
 {t:'Return the ember to Elder Mabry in Hollowmere',cond:()=>S.q.ember>=2,to:()=>elderAt()},
 {ch:'Epilogue: The Hearth Burns',t:'Hollowmere is warm again. Explore Vael, clear your task board and fill your collection log.',end:true}];
const ST=()=>STORY[S.story.i],stT=s=>typeof s.t==='function'?s.t():s.t;
let storyTgt=null;
function storyEv(ev,n){if(NET.online)return;const s=ST();if(s&&s.ev===ev){S.story.c+=n;if(S.story.c>=s.n)advance();dirty=true}}
function advance(){S.story.i=Math.min(STORY.length-1,S.story.i+1);S.story.c=0;const s=ST();if(s.ch)banner(s.ch,'New chapter',1);msg(`New objective: ${stT(s)}`,'lv');checkAch();dirty=true}
function storyTick(){const s=ST();if(!s||s.end){storyTgt=null;return}if((s.have&&count(s.have[0])>=s.have[1])||(s.cond&&s.cond()))return advance();
  storyTgt=s.to?s.to():s.talk?npcPos(s.talk,s.home):null}
function storyTalk(o){const s=ST();if(!s||!s.talk||s.talk!==o.k||(s.home&&o.home!==s.home))return false;const lines=s.say();let i=0;
  const show=()=>dialog(`<h2>${esc(npcName(o))}</h2><p>${esc(lines[i])}</p><div class="row"><button id="nx" class="sel">${i<lines.length-1?'Continue':'Done'}</button></div>`,()=>{$('nx').onclick=()=>{if(++i<lines.length)show();else{closeDlg();s.act&&s.act();advance()}}});show();return true}
function lightHearth(){const h=nearObj(o=>o.t==='hearth'&&!o.lit,START.x,START.y,8);if(h)put(h[0],h[1],{t:'hearth',lit:true})}
function discover(z){if(S.seenS.includes(z.name))return;S.seenS.push(z.name);if(NET.online){E('visit');return}const b={village:120,town:300,city:700}[z.type];S.renown+=1;add('coins',b)||bankAdd('coins',b);msg(`Discovered ${z.name}! +${b} coins, +1 renown.`,'lv');E('visit')}
let srvQuests=null;
function srvTalk(o){const s=srvQuests&&srvQuests.story;if(!s||s.done||!s.talk||s.talk!==o.k)return false;NET.talk(o.k,o.home);if(s.lines&&s.lines.length)dialog(`<h2>${esc(npcName(o))}</h2>${s.lines.map(l=>`<p>${esc(l)}</p>`).join('')}`);return true}
function track(){const el=$('track');if(NET.online&&srvQuests){const s=srvQuests.story,t0=srvQuests.tasks[0];el.innerHTML=`<div class="tk"><small>${esc(s?s.chapter||s.name:'')}</small><b>${esc(s?s.text:'')}${s&&s.n>1?` (${s.c}/${s.n})`:''}</b></div>${t0?`<div class="tk t2"><small>Task board</small>${esc(t0.text)} <span>${t0.c}/${t0.n}</span><i style="width:${t0.c/t0.n*100}%"></i></div>`:''}`;return}
  const s=ST();let ch='';for(let i=S.story.i;i>=0;i--)if(STORY[i].ch){ch=STORY[i].ch;break}
  const t0=S.tasks[0];el.innerHTML=`<div class="tk"><small>${esc(ch)}</small><b>${esc(stT(s))}${s.n?` (${S.story.c}/${s.n})`:s.have?` (${Math.min(count(s.have[0]),s.have[1])}/${s.have[1]})`:''}</b></div>${t0?`<div class="tk t2"><small>Task board</small>${esc(t0.t)} <span>${t0.c}/${t0.n}</span><i style="width:${t0.c/t0.n*100}%"></i></div>`:''}`}
$('track').onclick=()=>{tab='quests';document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t==='quests'));render()};
let jTab='story';
function journal(){const sub=`<div class="btabs">${[['story','Story'],['tasks','Tasks'],['ach','Achievements'],['clog','Collection']].map(([k,n])=>`<button data-j="${k}" class="${jTab===k?'sel':''}">${n}</button>`).join('')}</div>`;let h='';
  if(jTab==='story'){if(NET.online&&srvQuests&&srvQuests.story){const s=srvQuests.story;h=`<h3 style="margin:10px 0 4px;color:var(--brass)">${esc(s.name)}</h3>`+s.past.map(t=>`<div class="li" style="opacity:.55"><span>✓ ${esc(t)}</span></div>`).join('')+(s.done?`<div class="li"><span>✓ The story is complete.</span></div>`:`<h3 style="margin:10px 0 4px;color:var(--brass)">${esc(s.chapter)}</h3><div class="li"><span>▸ ${esc(s.text)}${s.n>1?` (${s.c}/${s.n})`:''}</span></div>`)}
    else{let ch='';h=STORY.slice(0,S.story.i+1).map((s,i)=>{const head=s.ch&&s.ch!==ch?(ch=s.ch,`<h3 style="margin:10px 0 4px;color:var(--brass)">${esc(s.ch)}</h3>`):'';return head+`<div class="li" style="${i<S.story.i?'opacity:.55':''}"><span>${i<S.story.i?'✓ ':'▸ '}${esc(stT(s))}</span></div>`}).join('')}}
  else if(jTab==='tasks'){if(NET.online&&srvQuests){h=`<p class="muted">Finish a task and a new one takes its place. Tasks pay coins, XP and renown. Completed: ${srvQuests.tasksDone}. Renown: ${srvQuests.renown}.</p>`+srvQuests.tasks.map((t,i)=>`<div class="li"><span><b>${esc(t.text)}</b><br><small class="muted">${t.c}/${t.n} · ${t.coins} coins, ${t.xp} ${SKN[t.skill]||t.skill} xp, ${t.renown} renown</small></span><button data-srvswap="${i}" title="Swap for another task">Swap</button></div>`).join('')+'<p class="muted">Swapping a task costs 1 renown.</p>'}
    else{fillTasks();h=`<p class="muted">Finish a task and a new one takes its place. Tasks pay coins, XP and renown. Completed: ${S.tasksDone}. Renown: ${S.renown}.</p>`+S.tasks.map((t,i)=>`<div class="li"><span><b>${esc(t.t)}</b><br><small class="muted">${t.c}/${t.n} · ${t.coins} coins, ${t.xp} ${SKN[t.sk]} xp, ${t.ren} renown</small></span><button data-rr="${i}" title="Swap for another task">Swap</button></div>`).join('')+'<p class="muted">Swapping a task costs 1 renown.</p>'}}
  else if(jTab==='ach'){if(NET.online&&srvAch)h=`<p class="muted">${srvAch.size} of ${GD.achievements.length} unlocked. Renown: ${srvRenown}. Judged and paid by the server.</p>`+GD.achievements.map(a=>`<div class="li" style="${srvAch.has(a.key)?'':'opacity:.5'}"><span><b>${srvAch.has(a.key)?'★ ':''}${esc(a.name)}</b><br><small class="muted">${esc(a.desc)}${a.coins?` · ${a.coins} coins`:''} · 2 renown</small></span></div>`).join('');else h=`<p class="muted">${S.ach.length} of ${ACH.length} unlocked.</p>`+ACH.map(([k,n,d,,c])=>`<div class="li" style="${S.ach.includes(k)?'':'opacity:.5'}"><span><b>${S.ach.includes(k)?'★ ':''}${esc(n)}</b><br><small class="muted">${esc(d)}${c?` · ${c} coins`:''} · 2 renown</small></span></div>`).join('')}
  else h=`<p class="muted">${Object.keys(S.clog).length} of ${CLOG.length} found. Rare drops and pets are logged here. Tap a pet to have it follow you.</p><div class="bgrid">${CLOG.map(k=>{const got=S.clog[k];return`<button class="slot" data-cl="${k}" title="${esc(clogName(k))}" style="${got?'':'opacity:.35;filter:grayscale(1)'}">${k.startsWith('pet:')?`<span style="width:60%;height:60%;border-radius:50%;background:#${PETS[k.slice(4)].c.toString(16).padStart(6,'0')};box-shadow:inset -4px -4px 0 #0004"></span>`:`<img src="${icon(k)}" alt="">`}${got?`<b>${got}</b>`:''}</button>`}).join('')}</div>`;
  panel.innerHTML=sub+h;panel.querySelectorAll('[data-j]').forEach(b=>b.onclick=()=>{jTab=b.dataset.j;render()});
  panel.querySelectorAll('[data-rr]').forEach(b=>b.onclick=()=>{if(S.renown<1)return msg('You need 1 renown to swap a task.','bad');S.renown--;S.tasks.splice(+b.dataset.rr,1,newTask(S.tasks.map(t=>t.ev)));render()});
  panel.querySelectorAll('[data-srvswap]').forEach(b=>b.onclick=()=>{NET.taskswap(+b.dataset.srvswap)});
  panel.querySelectorAll('[data-cl]').forEach(b=>b.onclick=()=>{const k=b.dataset.cl;if(k.startsWith('pet:')&&S.pets.includes(k.slice(4))){S.pet=S.pet===k.slice(4)?null:k.slice(4);msg(S.pet?`${PETS[S.pet].n} follows you.`:'Your pet heads home.');render()}else msg(S.clog[k]?`${clogName(k)}: found ${S.clog[k]}.`:`${clogName(k)}: not found yet.`)})}
function openInn(o){const R2=[['Rest by the fire (full health)',15,null,()=>{S.hp=maxHp();msg('You rest by the fire and feel restored.','good')}],['Buy a cooked minnow',8,null,()=>add('minnow')],['Buy a cooked pike',26,null,()=>add('pike')],['Hearthstone (return home)',0,4,()=>add('hearthstone')],['Tome of insight (XP in your lowest skill)',0,10,()=>{const k=SK.map(s=>s[0]).sort((a,b)=>S.sk[a]-S.sk[b])[0];xp(k,L(k)*80+200);msg(`You study the tome. ${SKN[k]} improves!`,'lv')}]];
  dialog(`<h2>${esc(npcName(o))}</h2><p>Warm food, a fire and a bed. Travellers with renown get the good stuff. You have ${S.renown} renown and ${count('coins')} coins.</p><div class="list">${R2.map(([n,c,r],i)=>`<div class="li"><span>${n}</span><button data-inn="${i}">${r?r+' renown':c+' coins'}</button></div>`).join('')}</div>`,()=>{
    box.querySelectorAll('[data-inn]').forEach(b=>b.onclick=()=>{const[n,c,r,f]=R2[+b.dataset.inn];if(r&&S.renown<r)return msg('You need more renown.','bad');if(c&&count('coins')<c)return msg("You can't afford that.",'bad');if(!r&&c&&n.startsWith('Buy')&&!free())return msg('Your pack is full.','bad');if(r)S.renown-=r;if(c)remove('coins',c);f();dirty=true;openInn(o)})})}
function openGeneric(o){const L2={smith:['Brannoc: Rustite takes one ore per bar. Greystone needs a rustite ore as flux. Duskiron needs two of its own.','Brannoc: Better tools on your belt mean faster work. Forge a hatchet and pickaxe as soon as you can.'],reeve:['"Keep to the roads, traveller. The cobbles are safer than the woods."'],captain:['"The guard holds the walls. The wilds are your business."']}[o.k]||['They nod at you.'];
  dialog(`<h2>${esc(npcName(o))}</h2><p>${esc(L2[tickN%L2.length])}</p>`)}
function castTeleport(def){const s=SETT.find(x=>x.name===def.name);if(!s)return;if(L('magic')<def.level)return msg(`You need Magic level ${def.level} to cast the ${def.name} teleport.`,'bad');
  if(NET.online){SFX.teleport();NET.teleport(def.name);return}
  if((S.deepLevel||0)>20)return msg("The Deepwild's grip tears the spell apart. Head back south first.",'bad');
  let tx=s.x,ty=s.y;if(!passable(tx,ty)){let f=null;for(let r=1;r<=4&&!f;r++)for(let dx=-r;dx<=r&&!f;dx++)for(let dy=-r;dy<=r;dy++)if(passable(s.x+dx,s.y+dy)){f=[s.x+dx,s.y+dy];break}if(!f)return msg('The spell fizzles — there is nowhere to land.','bad');tx=f[0];ty=f[1]}
  P.path=[];P.act=null;P.x=P.px=tx;P.y=P.py=ty;SFX.teleport();xp('magic',12+def.level);msg(`You cast the ${def.name} teleport.`,'good');dirty=true;render()}
function useHearthstone(i){if(P.act&&P.act.type==='fight')return msg("You can't use that in combat.",'bad');S.inv[i]=null;P.path=[];P.act=null;P.x=P.px=SPAWN[0];P.y=P.py=SPAWN[1];msg('The hearthstone flares and you find yourself back in Hollowmere.','lv');dirty=true}
function intro(){const el=$('intro'),cards=['The realm of Vael was kept safe by its Ember Hearths: great fires that held the wild things of the dark at bay.',`One by one, the hearths have gone cold. Far to the ${wd()} of Hollowmere, a Stone Warden has woken with a stolen ember burning in its chest.`,'You arrive in Hollowmere, a quiet village at the heart of Vael, with a worn hatchet, a worn pickaxe and a few coins. Wren, the village guide, is waiting by the well.'];let i=0;
  const show=()=>{el.innerHTML=`<div class="ic"><small>${i===0?'Hollowmere':'Chapter 0'}</small><p>${esc(cards[i])}</p><div class="row" style="justify-content:center"><button id="iskip">Skip</button><button id="inext" class="sel">${i<cards.length-1?'Continue':'Begin your story'}</button></div></div>`;el.classList.add('open');
    $('inext').onclick=()=>{if(++i<cards.length)show();else done()};$('iskip').onclick=done};const done=()=>{el.classList.remove('open');S.story.seen=true;msg(`New objective: ${stT(ST())}`,'lv');save()};show()}

/* ---------- save ---------- */
const KEY='hollowmere-v1';let wiped=false;
const snap=()=>({v:4,story:S.story,stats:S.stats,ach:S.ach,clog:S.clog,pets:S.pets,pet:S.pet,renown:S.renown,seenS:S.seenS,tasks:S.tasks,tasksDone:S.tasksDone,tools:S.tools,sk:S.sk,inv:S.inv,bank:S.bank,eq:S.eq,eq8:S.eq8,q:S.q,style:S.style,x:P.x,y:P.y,hp:S.hp,energy:S.energy,look:S.look});
function save(){if(wiped||NET.online)return;try{localStorage.setItem(KEY,JSON.stringify(snap()))}catch(e){}}
function load(d){if(!d||!d.sk)return;Object.assign(S.sk,d.sk);if(Array.isArray(d.inv)){S.inv=d.inv.map(s=>s&&I[s.id]?s:null).slice(0,28);while(S.inv.length<28)S.inv.push(null)}if(Array.isArray(d.bank))S.bank=d.bank.filter(b=>I[b.id]);S.eq8=Array(8).fill(null);if(Array.isArray(d.eq8))d.eq8.slice(0,8).forEach((k,i)=>{if(k&&I[k])S.eq8[i]=k});else if(d.eq){if(I[d.eq.w])S.eq8[0]=d.eq.w;if(I[d.eq.h])S.eq8[1]=d.eq.h;if(I[d.eq.a])S.eq8[2]=d.eq.a;if(I[d.eq.s])S.eq8[6]=d.eq.s}syncEqMirror();if(d.q)Object.assign(S.q,d.q);if(d.style)S.style=d.style;S.hp=d.hp||maxHp();S.energy=d.energy??100;
  if(d.tools)Object.assign(S.tools,d.tools);for(const k of['story','stats','ach','clog','pets','pet','renown','seenS','tasks','tasksDone'])if(d[k]!==undefined)S[k]=d[k];
  if(!d.v||d.v<3){for(const k of['tinderbox','net','hammer'])bankAdd(k,1);msg('The world has been rebuilt. Your skills and items are safe, and a tinderbox, net and hammer wait in your bank.','lv')}
  if(d.v===3)msg('The realm has grown far wider. You find yourself back in Hollowmere.','lv');
  if(d.v===4&&inb(d.x,d.y)&&passable(d.x,d.y)){P.x=P.px=d.x;P.y=P.py=d.y}if(S.q.ember>=2)lightHearth();if(S.story.i>11)fillTasks();if(d.look){S.look=d.look;setMyFigure(lookToFig(d.look))}}
addEventListener('pagehide',save);

/* ---------- 3D world: realistic renderer ---------- */
const cv=$('cv'),ov=$('ov'),og=ov.getContext('2d');let cw=1,ch=1,dpr=1;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),clampi=clamp;
const lin=h=>new THREE.Color(h).convertSRGBToLinear();
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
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
const gH=(i,j)=>fbm(i/N*8,j/N*8,8,3,5);
const groundTex=canvasTex(N,(i,j)=>{const v=200+(gH(i,j)-.5)*120+(hash(i,j,9)>.97?-40:0);return[v,v,v]},true);
const groundN=normalTex(N,gH,6);
const stoneH=(i,j)=>{const row=Math.floor(j/(N/4)),off=row%2?N/4:0,col=Math.floor((i+off)/(N/2)),bx=(i+off)%(N/2),by=j%(N/4);const edge=Math.min(bx,N/2-bx,by,N/4-by);return Math.min(1,edge/6)*.7+fbm(i/N*6,j/N*6,6,row*7+col,3)*.3};
const stoneTex=canvasTex(N,(i,j)=>{const row=Math.floor(j/(N/4)),off=row%2?N/4:0,col=Math.floor((i+off)/(N/2)),e=stoneH(i,j),t=.75+hash(row,col,5)*.4,v=(e<.25?70:150+fbm(i/N*10,j/N*10,10,2,3)*90)*t;return[v,v*.97,v*.93]},true);
const stoneN=normalTex(N,stoneH,5);
const shingH=(i,j)=>{const r=Math.floor(j/(N/8)),off=r%2?N/16:0,c=Math.floor((i+off)/(N/8));const y=(j%(N/8))/(N/8),x=((i+off)%(N/8))/(N/8);return(1-y)*.6+(x<.05||x>.95?-.4:0)+hash(r,c,3)*.2};
const roofTex=canvasTex(N,(i,j)=>{const r=Math.floor(j/(N/8)),off=r%2?N/16:0,c=Math.floor((i+off)/(N/8)),y=(j%(N/8))/(N/8),x=((i+off)%(N/8))/(N/8);const v=(y>.9||x<.04?60:160+hash(r,c,4)*70-y*40)+(hash(i,j,1)-.5)*20;return[v,v,v]},true);
const roofN=normalTex(N,shingH,4);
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
const lantern=new THREE.PointLight(lin(0xffc890),0,10,1.6);scene.add(lantern); /* the player's own pool of light, so night is never a black screen */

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
const KC=DAYKEYS.map(k=>[lin(k[1]),lin(k[2]),lin(k[3]),lin(k[4]),lin(k[8])]),WDAY=lin(0x14333c),WNIGHT=lin(0x0a1a2a),MOONC=lin(0x8ca8ec);
const skyDome=new THREE.Group();scene.add(skyDome);
const starMat=new THREE.PointsMaterial({color:0xcdd8ee,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
{const n=700,pos=new Float32Array(n*3);for(let i=0;i<n;i++){const th=Math.random()*Math.PI*2,ph=Math.acos(Math.random()*.96),r=390;pos[i*3]=r*Math.sin(ph)*Math.cos(th);pos[i*3+1]=r*Math.cos(ph)+2;pos[i*3+2]=r*Math.sin(ph)*Math.sin(th)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));skyDome.add(new THREE.Points(g,starMat))}
const moonMat=new THREE.MeshBasicMaterial({color:0xdfe8f5,transparent:true,opacity:0,fog:false});
const moon=new THREE.Mesh(new THREE.CircleGeometry(12,24),moonMat);skyDome.add(moon);
const moonHalo=new THREE.Mesh(new THREE.CircleGeometry(21,24),new THREE.MeshBasicMaterial({color:0x8fa8cc,transparent:true,opacity:0,fog:false,depthWrite:false}));skyDome.add(moonHalo);
let envAt=0,envNight=-1,lastClockMin=-1,NIGHT=0;
/* without the composer three fogs AFTER tone mapping, so hand it the finished screen colour */
const onScreen=(c,e)=>{for(const k of['r','g','b']){const x=c[k]*e;c[k]=Math.pow(clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0,1),1/2.2)}return c};
function updateSkyCycle(){
  const nowMs=Date.now(),h=((nowMs%DAYMS)+DAYMS)%DAYMS/DAYMS*24;
  let ki=DAYKEYS.length-2;for(let i=0;i<DAYKEYS.length-1;i++)if(h>=DAYKEYS[i][0]&&h<=DAYKEYS[i+1][0]){ki=i;break}
  const a=DAYKEYS[ki],b=DAYKEYS[ki+1],f=(h-a[0])/Math.max(.0001,b[0]-a[0]),L=i=>a[i]+(b[i]-a[i])*f,night=NIGHT=L(7),exp=L(6);
  const mix=(c,j)=>c.copy(KC[ki][j]).lerp(KC[ki+1][j],f);
  mix(FOGRAW,0);mix(skyU.uTop.value,1);mix(hemi.color,2);mix(hemi.groundColor,3);mix(sun.color,4);skyU.uSunC.value.copy(sun.color).multiplyScalar(1-night);
  skyU.uHor.value.copy(FOGRAW);scene.fog.color.copy(FOGRAW);if(!useComposer())onScreen(scene.fog.color,exp*1.1);
  /* no bloom or grade on the low tier, and phones live there: give it more light and exposure */
  hemi.intensity=L(5)*(useComposer()?1:1.2+night*.15);renderer.toneMappingExposure=useComposer()?exp:exp*.88;if(grade)grade.uniforms.uExp.value=exp;
  const se=Math.sin((h-6)/12*Math.PI)*56,sAz=140+(h-6)*140/12,me=Math.sin((h-18)/12*Math.PI)*48,mAz=sAz+180;
  /* stepped by half a degree so shadow edges hold still instead of crawling as the sun moves */
  const step=v=>Math.round(v*2)/2,put=(v,el,az)=>v.setFromSphericalCoords(1,Math.PI/2-THREE.MathUtils.degToRad(step(el)),THREE.MathUtils.degToRad(step(az)));
  put(SKYSUN,se,sAz);
  if(se>-1.5){put(SUN,Math.max(se,14),sAz);sun.intensity=L(9)}
  else{put(SUN,Math.max(me,34),mAz);sun.color.copy(MOONC);sun.intensity=NIGHTKEY[8]}
  winMat.emissiveIntensity=.2+night*1.9;glowMat.color.setRGB(1,.56,.24).multiplyScalar(night*(useComposer()?3.4:1.8));
  starMat.opacity=night*.9;moonMat.opacity=night;moonHalo.material.opacity=night*.14;
  moon.position.setFromSphericalCoords(385,Math.PI/2-THREE.MathUtils.degToRad(me),THREE.MathUtils.degToRad(mAz));moonHalo.position.copy(moon.position);
  moon.lookAt(skyDome.position);moonHalo.lookAt(skyDome.position);
  water.material.envMapIntensity=.16+(1-night)*.12;water.material.color.copy(WDAY).lerp(WNIGHT,night);
  if(Math.abs(night-envNight)>.12||nowMs-envAt>(Q===QT.high?15000:Q===QT.medium?30000:60000)){envAt=nowMs;envNight=night;refreshEnv()}
  const mins=Math.floor(h*60);if(mins!==lastClockMin){lastClockMin=mins;const el=$('wclock');if(el)el.textContent=String(Math.floor(h)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')}
}

/* post-processing: bloom + filmic grade (falls back to plain ACES) */
let composer=null,grade=null;
if(THREE.EffectComposer&&THREE.UnrealBloomPass&&THREE.ShaderPass){try{
  const rt=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:THREE.HalfFloatType});
  composer=new THREE.EffectComposer(renderer,rt);composer.addPass(new THREE.RenderPass(scene,camera));
  composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(256,256),.34,.4,1.05)); /* only real light sources bloom, never sunlit walls */
  grade=new THREE.ShaderPass({uniforms:{tDiffuse:{value:null},uExp:{value:1},uHurt:{value:0}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D tDiffuse;uniform float uExp,uHurt;varying vec2 vUv;
      vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(tDiffuse,vUv).rgb*uExp;c=aces(c);c=pow(c,vec3(1./2.2));
        float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,.9);c=mix(c,c*c*(3.-2.*c),.22);
        c*=mix(vec3(.93,.98,1.08),vec3(1.03,1.,.95),smoothstep(.1,.7,l)); /* cool shadows, warm lights */
        vec2 d=vUv-.5;float v=smoothstep(.95,.3,length(d*vec2(1.,.8)));c*=mix(.66,1.,v);
        c=mix(c,vec3(.55,0.,0.),uHurt*(1.-v)*.8);gl_FragColor=vec4(c,1.);}`});
  composer.addPass(grade)}catch(e){composer=null}}
if(!composer){renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputEncoding=THREE.sRGBEncoding}

/* ---------- quality tiers: RS3-leaning visuals, scaled to the device ---------- */
let QMODE='auto';try{QMODE=localStorage.getItem('hm_quality')||'auto'}catch(e){}
/* fog: how far past the camera's focus the haze closes (nothing beyond it is drawn); box: half-width
   of the shadowed square; lod: where trees and rocks drop to their simple shapes */
const QT={high:{dpr:2,bloom:true,shadow:4096,box:18,fog:68,lod:40,grass:42,motes:260},medium:{dpr:1.75,bloom:true,shadow:2048,box:15,fog:50,lod:27,grass:30,motes:140},low:{dpr:1.25,bloom:false,shadow:1024,box:12,fog:38,lod:20,grass:22,motes:0}};
let QMOTES=140,cullNow=true;const useComposer=()=>!!(composer&&Q.bloom);
let Q=QT.medium;
function qTier(){if(QMODE!=='auto')return QMODE;const s=Math.min(innerWidth,innerHeight);return s>=760||innerWidth>=1150?'high':s>=420?'medium':'low'}
function applyQuality(){Q=QT[qTier()]||QT.medium;QMOTES=Q.motes;cullNow=true;
  const sc=sun.shadow.camera;sc.left=sc.bottom=-Q.box;sc.right=sc.top=Q.box;sc.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;sun.shadow.mapSize.set(Q.shadow,Q.shadow);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  [groundTex,stoneTex,roofTex,woodTex].forEach(t=>t.anisotropy=Q.shadow>=4096?8:4);
  renderer.toneMapping=useComposer()?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
  renderer.outputEncoding=useComposer()?THREE.LinearEncoding:THREE.sRGBEncoding;
  scene.traverse(o=>{if(o.material)o.material.needsUpdate=true});
  if(typeof resize==='function')resize()}
applyQuality();
function resize(){const r=cv.getBoundingClientRect();dpr=Math.min(Q.dpr,devicePixelRatio||1);cw=Math.max(1,r.width);ch=Math.max(1,r.height);renderer.setPixelRatio(dpr);renderer.setSize(cw,ch,false);
  if(composer){composer.setPixelRatio(Math.min(dpr,1.5));composer.setSize(cw,ch)}camera.aspect=cw/ch;camera.updateProjectionMatrix();ov.width=cw*dpr;ov.height=ch*dpr}
const ro=new ResizeObserver(resize);ro.observe(cv);

/* heights: flat village and paths, rolling hills in the wilds. Worked out a block at a time round
   wherever it is asked for (see stream.js). */
const heights=makeHeights({tileAt:tl,W,H,hash,noise:vn});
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
/* ---------- never lose sight of your own character ----------
   Anything built from these materials that stands between the camera and the player, above knee
   height, dissolves in a screen-door pattern around them (walls, roofs, tree crowns, stalls).
   aFade is the second control: it dissolves a whole roof. Shadows use their own depth material,
   so they never pop when something dissolves. */
const CUT={uCutP:{value:new THREE.Vector3(0,0,-10)},uCutUp:{value:new THREE.Vector3(0,1,0)}};
function cutaway(mat,key=''){const prev=mat.onBeforeCompile;mat.customProgramCacheKey=()=>'cut'+key;
  mat.onBeforeCompile=(s,r)=>{prev.call(mat,s,r);Object.assign(s.uniforms,CUT);
    s.vertexShader='attribute float aFade;varying float vFade;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vFade=aFade;if(aFade>.99)gl_Position=vec4(2.,2.,2.,1.);');
    s.fragmentShader='uniform vec3 uCutP,uCutUp;varying float vFade;\nfloat bay2(vec2 a){a=floor(a);return fract(a.x*.5+a.y*a.y*.75);}\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
    float dz=vViewPosition.z,pz=-uCutP.z;
    vec2 q=(-vViewPosition.xy*(pz/max(dz,.1))-uCutP.xy-uCutUp.xy*.95)/vec2(1.45,1.8);
    float cut=(1.-smoothstep(.75,1.,length(q)))*step(dz,pz-.55)*smoothstep(.3,.6,dot(-vViewPosition-uCutP,uCutUp));
    cut=max(cut*.9,max(vFade,1.-smoothstep(1.,2.2,dz)));
    if(cut>0.){vec2 fc=mod(gl_FragCoord.xy,16.);if(cut>bay2(.5*fc)*.25+bay2(fc)+.03)discard;}`)};
  return mat}
const vegMat=VC({roughness:.8});windify(vegMat,.035,1.1);
const rockMat=VC({roughness:.72,flatShading:true});
const stdVC=VC({roughness:.85});
const woodMat=VC({map:woodTex,roughness:.8});
const stoneMat=VC({map:stoneTex,normalMap:stoneN,roughness:.92});
const roofMat=VC({map:roofTex,normalMap:roofN,roughness:.8,side:THREE.DoubleSide});
/* Timber-frame plaster for house walls (dark oak beams over warm plaster, drawn panel-style so
   it reads at any height) and a streaked thatch for village roofs — the model-sheet look. */
const timberTex=canvasTex(128,(i,j)=>{const beam=i<11||i>116||j<9||j>118||(j>59&&j<68)||(i>59&&i<68);
  const dA=Math.abs((i-11)/106-(j-9)/50)<.10,dB=Math.abs((i-11)/106+(j-68)/50-1)<.10;
  if(beam||dA||dB){const n=hash(i,j,5)*14;return[74+n,54+n*.8,34+n*.6]}
  const st=vn(i*.05,j*.05,9)*22,n=hash(i,j,6)*16-8;return[214+st+n,198+st+n,164+st*.8+n]},true);
const timberMat=VC({map:timberTex,roughness:.92,side:THREE.DoubleSide});
const thatchTex=canvasTex(128,(i,j)=>{const streak=hash(Math.floor(i/3),0,11)*26,flow=Math.sin(i*.7+j*.05)*6,v=118+streak+flow-hash(i,j,12)*18;return[v*1.06,v*.82,v*.45]},true);
const thatchMat=VC({map:thatchTex,normalMap:roofN,roughness:.95,side:THREE.DoubleSide});

/* ---------- chunked world: terrain, grass, scenery and trees stream by distance ---------- */
const TCOLS=[0x485c30,0x4a5440,0x7a6449,0xae9870,0x5e4430,0x6a6460,0x6a6258,0x5a4028,0x4a4430,0x5a554e,0x6e6a62,0x8a8478,0x6a6460].map(lin);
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
const terrainMat=VC({map:groundTex,normalMap:groundN,normalScale:new THREE.Vector2(.8,.8),roughness:.96});
const winMat=new THREE.MeshStandardMaterial({color:lin(0x20160c),emissive:lin(0xffa24a),emissiveIntensity:.9,roughness:.2,metalness:.3});
cutaway(vegMat,'veg');
thatchMat.color.setRGB(1.5,1.45,1.35);[rockMat,stdVC,woodMat,stoneMat,roofMat,thatchMat,timberMat,winMat].forEach(m=>cutaway(m));
/* warm pools on the ground under windows, lamps and fires: they multiply what is there (so they
   read as light, not paint) and cost one draw per chunk instead of one light per lamp */
const glowTex=canvasTex(64,(i,j)=>{const d=Math.hypot(i-31.5,j-31.5)/31.5,v=255*Math.pow(Math.max(0,1-d),1.6);return[v,v,v]},false);
const glowMat=new THREE.MeshBasicMaterial({map:glowTex,transparent:true,depthWrite:false,fog:false,blending:THREE.CustomBlending,blendSrc:THREE.DstColorFactor,blendDst:THREE.OneFactor,polygonOffset:true,polygonOffsetFactor:-2});
const glowGeo=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2);
const GLOWR={campfire:2.8,lamp:3,brazier:3.6,furnace:2.6,range:2,booth:2,hearth:3.6,fire:2.8};
function buildGlow(ch){const at=[];
  for(const[x,z]of ch.windows)
    /* push the pool out of the wall, to whichever side is not indoors */
    for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(Math.floor(x+a*.3),Math.floor(z+b*.3))){at.push([x+a*.7,z+b*.7,1.7]);break}
  for(let y=ch.oz;y<Math.min(H,ch.oz+CH);y++)for(let x=ch.ox;x<Math.min(W,ch.ox+CH);x++){const o=obj[id(x,y)],r=o&&(o.t!=='hearth'||o.lit)&&GLOWR[o.t];if(r)at.push([x+.5,y+.5,r])}
  if(ch.glow){dropInst(ch.glow);ch.glow=null}
  if(!at.length)return;const im=new THREE.InstancedMesh(view(glowGeo),glowMat,at.length);
  at.forEach(([x,z,r],n)=>{_m.compose(_v.set(x-ch.ox,hW(x,z)+.11,z-ch.oz),_q.identity(),_s.set(r,1,r));im.setMatrixAt(n,_m)});ch.glow=im;place(ch,im)}
const grassMat=VC({side:THREE.DoubleSide,roughness:1});windify(grassMat,1.1,0);
/* a blade has one upward normal for both faces; three flips it on the back face, which drew half
   of all grass as black spikes */
{const wind=grassMat.onBeforeCompile;grassMat.customProgramCacheKey=()=>'grass';grassMat.onBeforeCompile=(s,r)=>{wind.call(grassMat,s,r);s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal);geometryNormal=normal;')}}
const blade=(()=>{const bl=new THREE.BufferGeometry(),w=.035,h=.42;bl.setAttribute('position',new THREE.Float32BufferAttribute([-w,0,0,w,0,0,-w*.7,h*.55,0,w*.7,h*.55,0,0,h,0],3));bl.setAttribute('normal',new THREE.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0,0,1,0],3));
  const cb=lin(0x2e3a1f),cm=lin(0x475a2e),ct=lin(0x6e7246);bl.setAttribute('color',new THREE.Float32BufferAttribute([cb.r,cb.g,cb.b,cb.r,cb.g,cb.b,cm.r,cm.g,cm.b,cm.r,cm.g,cm.b,ct.r,ct.g,ct.b],3));bl.setIndex([0,1,3,0,3,2,2,3,4]);return bl})();
/* country that is not the green heartland colours the ground it covers (by REGION number) */
const RTINT=[null,[0x26331f,.25],[0x2b3326,.55],[0x6e6658,.4],null,[0x55524a,.65],[0x3c3836,.75],[0x5c5a58,.5]].map(t=>t&&[lin(t[0]),t[1]]);
const DEEPTINT=lin(0x3a2e2a);
function buildTerrain(ch){const x0=ch.cx*CH,z0=ch.cz*CH,x1=Math.min(W,x0+CH),z1=Math.min(H,z0+CH),RES=2,nx=(x1-x0)*RES+1,nz=(z1-z0)*RES+1;
  const pos=new Float32Array(nx*nz*3),nor=new Float32Array(nx*nz*3),col=new Float32Array(nx*nz*3),uvs=new Float32Array(nx*nz*2),c=new THREE.Color(),dry=lin(0x7a7246),rkc=lin(0x6c604c),moss=lin(0x3e5a24),e=.25;
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const wx=x0+i/RES,wz=z0+j/RES,k=j*nx+i,h=hFine(wx,wz);pos[k*3]=wx-x0;pos[k*3+1]=h;pos[k*3+2]=wz-z0;uvs[k*2]=wx/2.5;uvs[k*2+1]=wz/2.5;
    const gx=(hFine(wx+e,wz)-hFine(wx-e,wz))/(2*e),gz=(hFine(wx,wz+e)-hFine(wx,wz-e))/(2*e),nl=Math.hypot(gx,1,gz);nor[k*3]=-gx/nl;nor[k*3+1]=1/nl;nor[k*3+2]=-gz/nl;
    const sx=wx-.5,sz=wz-.5,ti=Math.floor(sx),tj=Math.floor(sz),fx=sx-ti,fz=sz-tj;c.setRGB(0,0,0);
    for(const[a,b,w]of[[ti,tj,(1-fx)*(1-fz)],[ti+1,tj,fx*(1-fz)],[ti,tj+1,(1-fx)*fz],[ti+1,tj+1,fx*fz]]){const q=TCOLS[tl(a,b)];c.r+=q.r*w;c.g+=q.g*w;c.b+=q.b*w}
    const tx=clampi(Math.floor(wx),0,W-1),tz=clampi(Math.floor(wz),0,H-1),t=tl(tx,tz),n1=vn(wx*.18,wz*.18,31),n2=vn(wx*.9,wz*.9,41);
    if(t===0)c.lerp(dry,THREE.MathUtils.smoothstep(n1,.45,.8)*.6).lerp(moss,THREE.MathUtils.smoothstep(n2,.6,.9)*.4);
    if(t===0||t===3||t===6||t===8){const rt=RTINT[WG.region[id(tx,tz)]];if(rt)c.lerp(rt[0],rt[1]*(.6+n1*.6));if(wz<WG.deepwildY)c.lerp(DEEPTINT,.25+.2*n1)}
    const sl=Math.abs(gx)+Math.abs(gz);if(sl>.7)c.lerp(rkc,Math.min(1,(sl-.7)*.8));
    let f=.86+n2*.28;const on=obj[id(tx,tz)]?.t;if(on==='tree'||on==='stump')f*=.68;col[k*3]=c.r*f;col[k*3+1]=c.g*f;col[k*3+2]=c.b*f}
  const idx=new Uint32Array((nx-1)*(nz-1)*6);let p=0;for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i,b=a+1,cc=a+nx,d=cc+1;idx[p++]=a;idx[p++]=cc;idx[p++]=b;idx[p++]=b;idx[p++]=cc;idx[p++]=d}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('uv',new THREE.BufferAttribute(uvs,2));g.setIndex(new THREE.BufferAttribute(idx,1));g.computeBoundingSphere();
  ch.terrain=new THREE.Mesh(g,terrainMat);ch.terrain.receiveShadow=true;place(ch,ch.terrain)}
/* deadwood, ashlands and crags: nothing lush grows there */
const waste_=(x,y)=>inb(x,y)&&WG.region[id(x,y)]>=5;
function buildGrass(ch){const x0=ch.ox,z0=ch.oz,x1=Math.min(W,x0+CH),z1=Math.min(H,z0+CH),c=new THREE.Color();
  const spots=[];for(let y=z0;y<z1;y++)for(let x=x0;x<x1;x++){const t=tl(x,y);if(t===0||(t===8&&hash(x,y,17)>.5))spots.push([x,y,t])}
  const deep=z0+CH/2<WG.deepwildY,waste=waste_(x0+8,z0+8),ash=lin(0x5c5448);
  if(spots.length){const per=waste?4:7,im=new THREE.InstancedMesh(view(blade),grassMat,spots.length*per),dryG=lin(0xb09c68);let n=0;
    for(const[x,y,t]of spots)for(let k=0;k<per;k++){const px=x+hash(x*7+k,y,1),pz=y+hash(x,y*7+k,2),s=.6+hash(x,y,k+30)*.9;
      _e.set((hash(k,x,y)-.5)*.5,hash(x+k,y,4)*6.28,0);_q.setFromEuler(_e);_m.compose(_v.set(px-x0,hW(px,pz)-.02,pz-z0),_q,_s.set(1,s*(t===8?1.6:1),1));im.setMatrixAt(n,_m);
      c.setRGB(1,1,1).lerp(dryG,THREE.MathUtils.smoothstep(vn(px*.18,pz*.18,31),.45,.8)*.5);if(waste||deep)c.lerp(ash,waste?.7:.35);c.multiplyScalar(.8+hash(px*9,pz*9,5)*.4);im.setColorAt(n,c);n++}
    im.receiveShadow=true;ch.grass=im;place(ch,im)}}
const homely=(x,y)=>SETT.some(s=>Math.abs(s.x-x)<s.r+22&&Math.abs(s.y-y)<s.r+22);
/* walls, fences, rocks and small plants, four rows of tiles to a slice */
function*buildScenery(ch){const x0=ch.ox,z0=ch.oz,x1=Math.min(W,x0+CH),z1=Math.min(H,z0+CH);
  const st=[],wd=[],rk=[],vg=[],wn=[],tm=[];
  for(let y=z0;y<z1;y++){if(y>z0&&!((y-z0)&3))yield;for(let x=x0;x<x1;x++){const t=tl(x,y),h=hash(x,y,13),gy=hW(x+.5,y+.5);
    if(t===5){const hi2=houseAt.get(id(x,y)),wh=hi2!==undefined?houseInfo[hi2].wallH:1.78,isBank=hi2!==undefined&&houseInfo[hi2].kind==='bank';
      st.push([Bx(1,.98,1),h>.5?0xa39c92:0x948d84,x+.5,.49,y+.5,1,1,1,0,0,0,.1]);
      if(isBank)st.push([Bx(.99,wh-.9,.99),h>.5?0xa39c92:0x948d84,x+.5,.92+(wh-.9)/2,y+.5,1,1,1,0,0,0,.06]);
      else tm.push([Bx(.98,wh-.9,.98),0xffffff,x+.5,.92+(wh-.9)/2,y+.5]);
      if(isBank)st.push([Bx(1.12,.13,1.12),0x77716a,x+.5,wh+.06,y+.5]);else wd.push([Bx(1.12,.13,1.12),0x4a3424,x+.5,wh+.06,y+.5]);
      const ns=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>!inHouse(x+dx,y+dy));const wl=[[1,0],[-1,0]].some(([dx])=>tl(x+dx,y)===5)&&[[0,1],[0,-1]].some(([,dy])=>tl(x,y+dy)===5);
      if(!wl&&ns.length===1&&h>.45){const[dx,dy]=ns[0],ox=x+.5+dx*.5,oz=y+.5+dy*.5,ry=dx?Math.PI/2:0,winAt=wy=>{wd.push([Bx(.66,.66,.08),0x4a3424,ox,wy,oz,1,1,1,ry]);wn.push([Bx(.5,.5,.06),0xffffff,ox+dx*.02,wy,oz+dy*.02,1,1,1,ry]);wd.push([Bx(.06,.5,.1),0x3a2818,ox+dx*.04,wy,oz+dy*.04,1,1,1,ry])};
        winAt(wh>2?1.35:1.28);if(wh>2&&h>.6)winAt(2.18)}}
    else if(t===4){const hi2=houseAt.get(id(x,y));if(hi2!==undefined){const[hx0,hy0,hx1,hy1]=HOUSES[hi2];
      if(x===hx0||x===hx1||y===hy0||y===hy1){let nx=0,ny=0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(x+a,y+b)){nx=a;ny=b;break}
        if(nx||ny){const wh=houseInfo[hi2].wallH;st.push([Bx(.92,.09,.92),0x8a8279,x+.5,.045,y+.5,1,1,1,0,0,0,.08]);
          if(ny)wd.push([Bx(1.08,.15,.2),0x3a2818,x+.5,wh-.06,y+.5]);else wd.push([Bx(.2,.15,1.08),0x3a2818,x+.5,wh-.06,y+.5])}}}}
    else if(t===12){const by=hW(x+.5,y+.5)-.1;st.push([Bx(1,2.9,1),h>.5?0x8f887e:0x857e74,x+.5,by+1.45,y+.5,1,1,1,0,0,0,.12]);if((x+y)%2)st.push([Bx(.5,.45,1.02),0x7a736a,x+.5,by+3.1,y+.5]);
      const hz=tl(x-1,y)===12||tl(x+1,y)===12,vt=tl(x,y-1)===12||tl(x,y+1)===12;if(hz&&vt){st.push([Cy(.95,1.05,4,12),0x8a837a,x+.5,by+2,y+.5,1,1,1,0,0,0,.1]);wd.push([Co(1.25,1.6,12),0x3e4452,x+.5,by+4.8,y+.5])}}
    else if(t===9){const hh=1.2+h*1.1;rk.push([disp(Ic(.75,1),1.6,.22,h*9),h>.5?0x55504a:0x4a4642,x+.5,gy+hh*.4,y+.5,1,hh/1.4,1,h*6,0,0,.18]);rk.push([Bx(.85,.5,.8),0x4e4a44,x+.5+(hash(x,y,571)-.5)*.5,gy+hh*.16,y+.5+(hash(y,x,571)-.5)*.5,1,1,1,hash(x,y,573)*.8,0,0,.1]);if(h>.45)rk.push([Bx(.7,.16,.66),0x3f3b36,x+.5,gy+hh*.52,y+.5,1,1,1,hash(x,y,577)*.8,0,0,.08]);if(h>.6)rk.push([disp(Ic(.4,1),2,.25,h*3),0x5c5750,x+.5+(h-.6),gy+hh*.85,y+.4,1,.8,1,h*4])}
    else if(t===7){for(let k=0;k<4;k++)wd.push([Bx(.235,.07,1.02),hash(x,k,y)>.5?0x6a4a2e:0x5a3e26,x+.125+k*.25,.17,y+.5,1,1,1,0,(hash(k,x)-.5)*.04]);
      for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){if(tl(x+dx,y+dy)!==1)continue;const ox=x+.5+dx*.46,oz=y+.5+dy*.46,ry=dx?Math.PI/2:0;wd.push([Bx(1.02,.08,.09),0x5a3e24,ox,.82,oz,1,1,1,ry]);wd.push([Bx(1.02,.06,.07),0x5a3e24,ox,.52,oz,1,1,1,ry]);wd.push([Cy(.06,.07,.85,6),0x4a3220,ox,.5,oz])}}
    else if(t===8&&h>.72){for(let k=0;k<5;k++)vg.push([Cy(.012,.02,.9+hash(k,x,y)*.5,4),0x6a7038,x+.2+hash(x,y,k+3)*.6,gy+.45,y+.2+hash(y,x,k+3)*.6,1,1,1,0,(hash(k,y)-.5)*.3])}
    else if(t===8&&h>.6){for(let k=0;k<2;k++){const mx=x+.25+hash(x,y,k+71)*.5,mz=y+.25+hash(y,x,k+71)*.5;vg.push([Cy(.012,.02,.07,5),0xe8e0cc,mx,gy+.1,mz]);vg.push([Sp(.05,7,5),0x3fd8d8,mx,gy+.15,mz,1,.55,1,0,0,0,.1])}}
    else if((t===2||t===3||t===10)&&h>.88)rk.push([disp(Ic(.1,0),2,.3,h),0x8a8478,x+hash(x,y,3),gy+.03,y+hash(y,x,3),1,.5,1,h*5]);
    else if(t===0&&!obj[id(x,y)]){const bare=waste_(x,y),meadow=!bare&&y>=WG.deepwildY&&vn(x*.055,y*.055,77)>.52;
      if(h>.9965){const ry=hash(x,y,81)*3.1;wd.push([Cy(.09,.11,1.15,7),0x5a4230,x+.5,gy+.1,y+.5,1,1,1,Math.PI/2,0,ry,.15]);wd.push([Cy(.085,.085,.03,9),0xb39468,x+.5+Math.sin(ry)*.58,gy+.1,y+.5+Math.cos(ry)*.58,1,1,1,Math.PI/2,0,ry,0])}
      if(h>.968){const bn=4+Math.floor(hash(x,y,83)*3);for(let k=0;k<bn;k++)vg.push([disp(Ic(.17+hash(x,k,y+7)*.14,0),1.8,.16,k+x),(bare?[0x3a332a,0x453a2c,0x2e2a24,0x4a4132]:[0x39512a,0x446231,0x2f4623,0x4d7038])[k%4],x+.3+hash(x,y,k+101)*.4,gy+.17+hash(k,x,y)*.13,y+.3+hash(y,x,k+101)*.4,1,.78,1,hash(k,y)*3,0,0,.12]);
        if(!bare&&hash(x,y,99)>.5)for(let k=0;k<6;k++)vg.push([Sp(.028,5,4),hash(k,x,y)>.5?0xb03040:0x6e3a8a,x+.25+hash(x,y,k+111)*.5,gy+.32+hash(k,y,x)*.18,y+.25+hash(y,x,k+111)*.5])}
      else if(meadow&&h>.88){const fcols=[0xd84a3a,0xf2e06b,0xe8e4f0,0xe88ab0,0xb48ad0,0x7ab0e8];
        for(let k=0;k<10;k++){const fx=x+.15+hash(x,y,k+201)*.7,fz=y+.15+hash(y,x,k+201)*.7,fh=.2+hash(k,x,y+5)*.14;
          vg.push([Cy(.006,.011,fh,4),0x4a6a30,fx,gy+fh/2,fz]);
          vg.push([Ic(.034,0),fcols[Math.floor(hash(x,y,k+221)*6)],fx,gy+fh+.02,fz,1,.8,1,0,0,0,.1])}}
      else if(h>.93)for(let k=0;k<3;k++){const mx=x+.25+hash(x,y,k+55)*.5,mz=y+.25+hash(y,x,k+55)*.5;vg.push([Cy(.014,.02,.09,5),0xe8e0cc,mx,gy+.12,mz]);vg.push([Sp(.055,7,5),k?0x8a5a3a:0xb03a2a,mx,gy+.17,mz,1,.55,1,0,0,0,.12])}
      else if(h>.885){for(let k=0;k<7;k++){const a=k*.9+hash(x,y,61)*2;vg.push([Cy(.004,.05,.62,4),[0x3f7a34,0x4c8a3a,0x356b2c][k%3],x+.5+Math.cos(a)*.09,gy+.17,y+.5+Math.sin(a)*.09,1,1,.3,-a,(hash(k,x)-.5)*.2,.85,.15]);
        if(k<4){const a2=a+.45;vg.push([Cy(.003,.035,.4,4),0x4c8a3a,x+.5+Math.cos(a2)*.05,gy+.13,y+.5+Math.sin(a2)*.05,1,1,.3,-a2,0,1,.15])}}}
      else if(h>.8)for(let k=0;k<3;k++)rk.push([disp(Ic(.06,0),2,.3,k+x),0x8a8478,x+.2+hash(x,y,k+91)*.6,gy+.02,y+.2+hash(y,x,k+91)*.6,1,.45,1,hash(k,y)*5]);
      if(hash(x,y,23)>.9)for(let k=0;k<5;k++)vg.push([Co(.055,.34+hash(k,x,y)*.22,4),[0x55702e,0x68803a,0x47632a][k%3],x+.2+hash(x,y,k+231)*.6,gy+.2,y+.2+hash(y,x,k+231)*.6,1,1,.55,(hash(k,y,x)-.5)*.5,0,(hash(k,x,y)-.5)*.5,.15]);
      if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>tl(x+dx,y+dy)===1)&&hash(x,y,241)>.45){const nb2=3+Math.floor(hash(x,y,243)*3);
        for(let k=0;k<nb2;k++){const bx2=x+.2+hash(x,y,k+251)*.6,bz2=y+.2+hash(y,x,k+251)*.6,bh=.9+hash(k,x,y+9)*.5;
          vg.push([Cy(.012,.02,bh,5),0x5a7038,bx2,gy+bh/2,bz2]);
          if(k%2)vg.push([Cy(.032,.032,.24,7),0x6a4a26,bx2,gy+bh-.05,bz2])}}
      if(hash(x,y,29)>.9)for(let k=0;k<3;k++){const cx2=x+.25+hash(x,y,k+261)*.5,cz2=y+.25+hash(y,x,k+261)*.5;
        vg.push([Cy(.15,.17,.035,9),k%2?0x3c6028:0x356324,cx2,gy+.03,cz2,1,1,1,0,0,0,.1]);
        vg.push([Sp(.022,5,4),0x9fc46a,cx2+(hash(k,x,y)-.5)*.16,gy+.06,cz2+(hash(k,y,x)-.5)*.16])}
      if(hash(x,y,31)>(homely(x,y)?.93:.992)){const la=hash(x,y,311)*3.1;
        for(const[ox,oz,ly]of[[0,0,.1],[.06,.3,.1],[.03,.15,.3]])wd.push([Cy(.09,.1,1.05,8),0x503a2a,x+.5+ox,gy+ly,y+.5+oz,1,1,1,la,0,Math.PI/2,.15]);
        for(const sd2 of[-1,1])wd.push([Cy(.095,.095,.03,9),0xb39468,x+.5-Math.cos(la)*.53*sd2,gy+.1,y+.5+Math.sin(la)*.53*sd2,1,1,1,la,0,Math.PI/2,0])}}
      if((t===2||t===3||t===10)&&hash(x,y,43)>.5)for(let k=0;k<3;k++)vg.push([disp(Ic(.08+hash(k,x,y)*.05,0),1.8,.3,k),k%2?0x6a5136:0x59422c,x+.2+hash(x,y,k+401)*.6,gy+.03,y+.2+hash(y,x,k+401)*.6,1,.5,1,hash(k,y)*5,0,0,.2]);
      else if(t===8&&hash(x,y,47)>.6)for(let k=0;k<2;k++)vg.push([disp(Ic(.09,0),1.8,.3,k+7),0x63502f,x+.25+hash(x,y,k+411)*.5,gy+.03,y+.25+hash(y,x,k+411)*.5,1,.5,1,hash(k,x)*5,0,0,.2]);
      if(t===0&&!obj[id(x,y)]&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>tl(x+dx,y+dy)===9)&&hash(x,y,53)>.4){const nb3=2+Math.floor(hash(x,y,541)*3);
        for(let k=0;k<nb3;k++)rk.push([disp(Ic(.2+hash(x,k,y+3)*.26,1),2,.24,k+x),[0x6b675f,0x5b5750,0x77726a][k%3],x+.3+hash(x,y,k+551)*.45,gy+.08,y+.3+hash(y,x,k+551)*.45,1,.75,1,hash(k,y,x)*6,0,0,.16])}
      else if(t===0&&!obj[id(x,y)]&&hash(x,y,41)>.965)for(let k=0;k<3;k++)rk.push([disp(Ic(.22+hash(x,k,y+5)*.2,1),2,.24,k+y),[0x6b675f,0x5b5750][k%2],x+.3+hash(x,y,k+561)*.4,gy+.08,y+.3+hash(y,x,k+561)*.4,1,.78,1,hash(k,x,y)*6,0,0,.16])}
  }
  yield;
  const around=housesNear(ch.cx,ch.cz);
  // garden hedges: a clipped segment either side of the path in front of house doors
  for(const hi of around){const[hx0,hy0,hx1,hy1]=HOUSES[hi];if(hx1<x0-3||hx0>x1+3||hy1<z0-3||hy0>z1+3)continue;
    let door=null;for(let hx=hx0;hx<=hx1&&!door;hx++)for(let hy=hy0;hy<=hy1;hy++)if((hx===hx0||hx===hx1||hy===hy0||hy===hy1)&&tl(hx,hy)===4&&(tl(hx-1,hy)===5||tl(hx+1,hy)===5||tl(hx,hy-1)===5||tl(hx,hy+1)===5)){door=[hx,hy];break}
    if(!door)continue;let nx=0,ny=0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(door[0]+a,door[1]+b)){nx=a;ny=b;break}
    if(!nx&&!ny)continue;const wx=ny,wz=nx;
    for(const sd of[-1,1]){const hx=door[0]+nx*2+wx*sd,hy=door[1]+ny*2+wz*sd;
      if(hx<x0||hx>=x1||hy<z0||hy>=z1||tl(hx,hy)!==0||obj[id(hx,hy)]||hash(hx,hy,131)<.35)continue;
      const gy2=hW(hx+.5,hy+.5),ry2=wx?0:Math.PI/2;
      vg.push([Bx(.96,.5,.42),0x2f4623,hx+.5,gy2+.25,hy+.5,1,1,1,ry2,0,0,.06]);
      vg.push([disp(Ic(.3,0),1.8,.15,hx),0x3d5a26,hx+.5,gy2+.56,hy+.5,1,.55,1.05,hash(hx,hy,3)*3,0,0,.12]);
      vg.push([disp(Ic(.23,0),1.8,.15,hy+9),0x446231,hx+.5+wx*.17,gy2+.5,hy+.5+wz*.17,1,.5,1,hash(hy,hx,3)*3,0,0,.12]);
      if(hash(hx,hy,137)>.6)for(let k=0;k<4;k++)vg.push([Sp(.026,5,4),0xb03040,hx+.5+(hash(hx,hy,k+141)-.5)*.7,gy2+.55+hash(k,hy,hx)*.12,hy+.5+(hash(hy,hx,k+141)-.5)*.3])}}
  // log piles and rope-bound timber stacks beside houses, smithies first
  for(const hi2 of around){const[hx0,hy0,hx1,hy1]=HOUSES[hi2];
    if(hx1<x0-3||hx0>x1+3||hy1<z0-3||hy0>z1+3)continue;
    let door=null;for(let hx=hx0;hx<=hx1&&!door;hx++)for(let hy=hy0;hy<=hy1;hy++)if((hx===hx0||hx===hx1||hy===hy0||hy===hy1)&&tl(hx,hy)===4&&(tl(hx-1,hy)===5||tl(hx+1,hy)===5||tl(hx,hy-1)===5||tl(hx,hy+1)===5)){door=[hx,hy];break}
    if(!door)continue;let nx=0,ny=0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(door[0]+a,door[1]+b)){nx=a;ny=b;break}
    if(!nx&&!ny)continue;const wx=ny,wz=nx,sd=hash(hx0,hy0,331)>.5?1:-1,tx2=door[0]+nx+wx*sd*2,ty2=door[1]+ny+wz*sd*2;
    if(tx2<x0||tx2>=x1||ty2<z0||ty2>=z1)continue;const tt=tl(tx2,ty2);
    if((tt!==0&&tt!==2&&tt!==3)||obj[id(tx2,ty2)]||hash(tx2,ty2,337)<.3)continue;
    const gy3=hW(tx2+.5,ty2+.5),ry2=wx?0:Math.PI/2;
    if(houseInfo[hi2]?.kind==='smithy'||hash(tx2,ty2,341)>.55){
      for(let r2=0;r2<3;r2++)for(let c2=0;c2<2;c2++)wd.push([Bx(.92,.1,.3),r2%2?0x8a6844:0x9a764e,tx2+.5+(c2?.02:-.02),gy3+.08+r2*.11,ty2+.5+(c2?.16:-.16),1,1,1,ry2,0,0,.05]);
      wd.push([Bx(.98,.36,.06),0x3a2c1c,tx2+.5,gy3+.18,ty2+.5,1,1,1,ry2,0,0,.03]);
      wd.push([Bx(.06,.36,.36),0x3a2c1c,tx2+.5,gy3+.18,ty2+.5,1,1,1,ry2,0,0,.03]);
    }else for(const[ox,oz,ly]of[[0,0,.1],[.05,.24,.1],[.02,.12,.29]])wd.push([Cy(.085,.095,1,8),0x503a2a,tx2+.5+ox,gy3+ly,ty2+.5+oz,1,1,1,wx?0:Math.PI/2,0,Math.PI/2,.12])}
  for(const[a,m]of[[st,stoneMat],[wd,woodMat],[rk,rockMat],[vg,vegMat],[tm,timberMat]])if(a.length){yield;const g=shade(new THREE.Mesh(mk(a,x0,z0),m));g.position.set(x0,0,z0);ch.bake.push(g)}
  if(wn.length){for(const p of wn)ch.windows.push([p[2],p[4]]);const g=new THREE.Mesh(mk(wn,x0,z0),winMat);g.position.set(x0,0,z0);ch.bake.push(g)}}
/* Per-building facts the renderer needs: wall height and roof kind by settlement type
   (villages stay low and thatched; towns and cities stand two storeys under slate). */
const houseInfo=HOUSES.map(([x0,y0,x1,y1,c,kind])=>{const cx=(x0+x1)/2,cy=(y0+y1)/2;const s=SETT.reduce((a,b)=>Math.hypot(b.x-cx,b.y-cy)<Math.hypot(a.x-cx,a.y-cy)?b:a,SETT[0]);const village=s.type==='village';return{wallH:village?1.78:2.62,thatch:village,kind,settle:s.name}});
const houseAt=new Map();HOUSES.forEach(([x0,y0,x1,y1],hi)=>{for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)houseAt.set(id(x,y),hi)});
/* each house is built by the chunk its first corner stands in */
const houseBins=new Map();HOUSES.forEach(([x0,y0],hi)=>fileIn(houseBins,chunkKey(x0,y0),hi));
const housesNear=(cx,cz)=>{const out=[];for(let j=cz-1;j<=cz+1;j++)for(let i=cx-1;i<=cx+1;i++)if(i>=0&&i<NCX)out.push(...houseBins.get(j*NCX+i)||[]);return out};
function houseCorners(ch,hi){const[x0,y0,x1,y1]=HOUSES[hi],parts=[];for(const[x,y]of[[x0,y0],[x1+1,y0],[x0,y1+1],[x1+1,y1+1]])parts.push([Bx(.22,1.95,.22),0x3a2818,x,1,y]);ch.bake.push(shade(new THREE.Mesh(mk(parts),woodMat)))}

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

/* Gable roofs in the model-sheet style: two slopes (slate in towns and cities, thatch in the
   villages) with timber-framed gable ends, hidden while you stand inside. */
function gableRoof(x0,y0,x1,y1,tint,baseH){const ex=.38,w=x1-x0+1+ex*2,d=y1-y0+1+ex*2,cx=(x0+x1+1)/2,cz=(y0+y1+1)/2,hr=Math.min(w,d)*.40+.55,alongX=w>=d,L=alongX?w:d,S=alongX?d:w,slopeLen=Math.hypot(S/2,hr);
  const P=(u,v,y)=>alongX?[cx+u,y,cz+v]:[cx+v,y,cz+u];
  const A=P(-L/2,-S/2,baseH),B=P(L/2,-S/2,baseH),C=P(L/2,S/2,baseH),D=P(-L/2,S/2,baseH),R0=P(-L/2,0,baseH+hr),R1=P(L/2,0,baseH+hr);
  const tc=lin(tint),pos=[],uv=[],col=[];
  const tri=(p1,p2,p3)=>{for(const p of[p1,p2,p3]){pos.push(...p);const along=alongX?p[0]-cx:p[2]-cz,across=alongX?p[2]-cz:p[0]-cx;uv.push(along*.9,(S/2-Math.abs(across))/(S/2)*slopeLen*.9);col.push(tc.r,tc.g,tc.b)}};
  tri(A,B,R1);tri(A,R1,R0);tri(D,R0,R1);tri(D,R1,C);
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));sg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));sg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));sg.computeVertexNormals();
  const gp=[],guv=[],gcol=[],cream=lin(0xe6dbc2);
  for(const s of[-1,1]){const g1=P(s*L/2,-S/2,baseH),g2=P(s*L/2,S/2,baseH),g3=P(s*L/2,0,baseH+hr);for(const p of[g1,g2,g3]){gp.push(...p);const across=alongX?p[2]-cz:p[0]-cx;guv.push((across+S/2)/S*1.4,(p[1]-baseH)/hr*1.4);gcol.push(cream.r,cream.g,cream.b)}}
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(guv,2));gg.setAttribute('color',new THREE.Float32BufferAttribute(gcol,3));gg.computeVertexNormals();
  return{slopes:sg,gables:gg,hr}}
const emitters=[],roofs=[];
function houseRoof(ch,hi){const[x0,y0,x1,y1,c,kind]=HOUSES[hi],inf=houseInfo[hi],grp=new THREE.Group(),cx=(x0+x1+1)/2,cz=(y0+y1+1)/2;
  if(kind==='smithy'){ /* the forge is an open shed: one sloped roof on posts, high side at the back */
    const st2=SETT.find(s=>s.name===inf.settle);let fx=st2.x+.5-cx,fz=st2.y+.5-cz;const ax=Math.abs(fx)>Math.abs(fz);fx=ax?Math.sign(fx):0;fz=ax?0:Math.sign(fz);
    const slab=new THREE.Mesh(mk([[Bx(x1-x0+1.8,.09,y1-y0+1.8),c,0,0,0]]),roofMat);slab.position.set(cx,2.62,cz);
    if(fz)slab.rotation.x=fz>0?.1:-.1;else slab.rotation.z=fx>0?-.1:.1;
    grp.add(slab);grp.add(new THREE.Mesh(mk([[Bx(fz?x1-x0+1.8:.14,.14,fz?.14:y1-y0+1.8),0x3a3230,cx+(fz?0:-fx*((x1-x0+1)/2+.55)),2.95,cz+(fz?-fz*((y1-y0+1)/2+.55):0)]]),stdVC));
    shade(grp);ch.roofGroups.push({grp,x0,y0,x1,y1});return}
  const gr=gableRoof(x0,y0,x1,y1,c,inf.wallH);
  grp.add(new THREE.Mesh(gr.slopes,inf.thatch?thatchMat:roofMat));grp.add(new THREE.Mesh(gr.gables,timberMat));
  const wide=x1-x0>=y1-y0,ridgeY=inf.wallH+gr.hr,span=(wide?(x1-x0+1):(y1-y0+1)),alongOff=span*.26;
  grp.add(new THREE.Mesh(mk([[Bx(wide?span-.6:.16,.13,wide?.16:span-.6),0x3a3230,cx,ridgeY+.04,cz]]),stdVC));
  const px=wide?cx-alongOff:cx,pz=wide?cz:cz-alongOff,big=kind==='smithy'?1.3:1;
  grp.add(new THREE.Mesh(mk([[Bx(.55*big,1.5,.55*big),0x8a8279,px,ridgeY+.3,pz,1,1,1,0,0,0,.08],[Bx(.68*big,.13,.68*big),0x5a5550,px,ridgeY+1.08,pz]]),stoneMat));
  if(kind==='smithy')ch.emitters.push([px,ridgeY+1.3,pz,.8]);else if(kind==='inn')ch.emitters.push([px,ridgeY+1.3,pz,.3]);
  shade(grp);ch.roofGroups.push({grp,x0,y0,x1,y1})}
/* each roof carries its own fade, as a vertex value, so all roofs still share their materials.
   Its shadow thins out with it (to a trace), so nothing snaps and a lifted roof leaves a lit room. */
const roofDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
roofDepth.onBeforeCompile=s=>{s.vertexShader='attribute float aFade;varying float vFade;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFade=aFade;');
  s.fragmentShader='varying float vFade;\nfloat bay2(vec2 a){a=floor(a);return fract(a.x*.5+a.y*a.y*.75);}\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n if(vFade*.85>0.){vec2 fc=mod(gl_FragCoord.xy,16.);if(vFade*.85>bay2(.5*fc)*.25+bay2(fc)+.03)discard;}')};
/* a chunk's roofs are merged by material; each keeps the stretch of vertices that is its own */
function bakeRoofs(ch){if(!ch.roofGroups.length)return;const by=new Map(),box=new THREE.Box3();
  for(const rg of ch.roofGroups){const r={x0:rg.x0,y0:rg.y0,x1:rg.x1,y1:rg.y1,fade:0,shown:0,parts:[],top:0};ch.roofs.push(r);rg.grp.updateMatrixWorld(true);r.top=box.setFromObject(rg.grp).max.y;
    rg.grp.traverse(c=>{if(c.isMesh)fileIn(by,c.material,{mesh:c,roof:r})})}
  for(const[mat,list]of by){const{geo,ranges}=mergeMeshes(list.map(e=>e.mesh),ch.ox,ch.oz,null,null,hasMap(mat)),a=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count),1);geo.setAttribute('aFade',a);
    list.forEach((e,n)=>e.roof.parts.push({a,start:ranges[n][0],end:ranges[n][0]+ranges[n][1]}));
    const m=shade(new THREE.Mesh(uploadOnly(geo),mat));m.customDepthMaterial=roofDepth;place(ch,m)}
  ch.roofGroups=[]}
/* does the line from the eye to (x,y,z) pass through this building? */
function blocks(r,o,x,y,z){let t0=0,t1=1;
  for(const[a,b,lo,hi]of[[o.x,x,r.x0-.45,r.x1+1.45],[o.y,y,.3,Math.min(r.top,4.2)],[o.z,z,r.y0-.45,r.y1+1.45]]){const d=b-a;if(Math.abs(d)<1e-6){if(a<lo||a>hi)return false;continue}
    let u=(lo-a)/d,v=(hi-a)/d;if(u>v){const s=u;u=v;v=s}t0=Math.max(t0,u);t1=Math.min(t1,v);if(t0>t1)return false}
  return true}
/* a roof lifts when you are in or right beside the building, or when it hides you */
function fadeRoofs(dt,x,y,z){const o=camera.position,rx=Math.cos(yaw)*.8,rz=-Math.sin(yaw)*.8;
  for(const r of roofs){if(Math.abs(r.x0-x)>40||Math.abs(r.y0-z)>40)continue;
    const want=(x>r.x0-.7&&x<r.x1+1.7&&z>r.y0-.7&&z<r.y1+1.7)||blocks(r,o,x,y+1.3,z)||blocks(r,o,x,y+.3,z)||blocks(r,o,x+rx,y+1,z+rz)||blocks(r,o,x-rx,y+1,z-rz)?1:0;
    if(r.fade===want&&r.shown===want)continue;
    r.fade=cullNow?want:want>r.fade?Math.min(1,r.fade+dt*5):Math.max(0,r.fade-dt*3);r.shown=r.fade;
    for(const p of r.parts){p.a.array.fill(r.fade,p.start,p.end);p.a.needsUpdate=true}renderer.shadowMap.needsUpdate=true;}}
/* Forge shed structure: posts, a stone chimney breast over the forge, a work bench and a tool
   rack. Always visible, unlike the roof slab, which lifts away when you step inside. */
function houseForge(ch,hi){const[x0,y0,x1,y1,c,kind]=HOUSES[hi];if(kind!=='smithy')return;const inf=houseInfo[hi],st2=SETT.find(s=>s.name===inf.settle),cx=(x0+x1+1)/2,cz=(y0+y1+1)/2,gy=gh(x0,y0);
  let fx=st2.x+.5-cx,fz=st2.y+.5-cz;const ax=Math.abs(fx)>Math.abs(fz);fx=ax?Math.sign(fx):0;fz=ax?0:Math.sign(fz);
  const bx=cx-fx*((x1-x0+1)/2-.45),bz=cz-fz*((y1-y0+1)/2-.45),px2=fz,pz2=fx;
  const wood=[],stone=[];
  for(const[ox,oz]of[[x0+.18,y0+.18],[x1+.82,y0+.18],[x0+.18,y1+.82],[x1+.82,y1+.82]])wood.push([Bx(.17,2.5,.17),0x4a3424,ox,gy+1.25,oz]);
  if(x1-x0>y1-y0){wood.push([Bx(.15,2.5,.15),0x4a3424,cx,gy+1.25,y0+.18]);wood.push([Bx(.15,2.5,.15),0x4a3424,cx,gy+1.25,y1+.82])}
  else{wood.push([Bx(.15,2.5,.15),0x4a3424,x0+.18,gy+1.25,cz]);wood.push([Bx(.15,2.5,.15),0x4a3424,x1+.82,gy+1.25,cz])}
  const chx=bx-px2*1.6,chz=bz-pz2*1.6;
  stone.push([Bx(.85,3.3,.85),0x8a8279,chx,gy+1.65,chz,1,1,1,0,0,0,.07],[Bx(.98,.14,.98),0x5a5550,chx,gy+3.36,chz]);
  ch.emitters.push([chx,gy+3.5,chz,.8]);
  wood.push([Bx(px2?2.2:.5,.09,pz2?2.2:.5),0x7a5a36,bx,gy+.82,bz],[Bx(.12,.8,.12),0x4a3424,bx-px2*.9,gy+.4,bz-pz2*.9],[Bx(.12,.8,.12),0x4a3424,bx+px2*.9,gy+.4,bz+pz2*.9]);
  wood.push([Bx(px2?1.7:.06,.95,pz2?1.7:.06),0x5f4126,bx,gy+1.75,bz]);
  for(const k of[-.5,0,.5])wood.push([Bx(.07,.6,.05),0x2e2a28,bx+px2*k+fx*.06,gy+1.6,bz+pz2*k+fz*.06]);
  const g=new THREE.Group();g.add(new THREE.Mesh(mk(wood),woodMat));g.add(new THREE.Mesh(mk(stone),stoneMat));shade(g);ch.bake.push(g)}
/* Building signs, flat on the wall by the door — above it where the wall is
   tall enough, beside it in villages — painted with the settlement's sigil colours. */
const KINDGLYPH={bank:'tower',shop:'sparkle',smithy:'flame',inn:'house',elder:'moon'};
const signTexCache={};function signTexture(kind,sg){const key=kind+'|'+sg.bg+'|'+sg.fg;if(signTexCache[key])return signTexCache[key];const cv=document.createElement('canvas');cv.width=96;cv.height=112;const x=cv.getContext('2d'),gl=GLYPHS[KINDGLYPH[kind]];
  x.fillStyle='#2c1e11';x.fillRect(0,0,96,112);x.fillStyle=sg.bg;x.fillRect(0,0,96,16);x.strokeStyle='#c49a45';x.lineWidth=4;x.strokeRect(3,3,90,106);
  x.save();x.translate(48,66);x.scale(2.6,2.6);x.translate(-12,-12);x.fillStyle='#e8b04a';x.fill(new Path2D(gl.p));if(gl.c){x.fillStyle='#2c1e11';x.fill(new Path2D(gl.c))}x.restore();
  const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return signTexCache[key]=t}
function houseSign(ch,hi){const[x0,y0,x1,y1,c,kind]=HOUSES[hi];if(!KINDGLYPH[kind])return;const inf=houseInfo[hi];let door=null;
  for(let x=x0;x<=x1&&!door;x++)for(let y=y0;y<=y1;y++)if((x===x0||x===x1||y===y0||y===y1)&&tl(x,y)===4&&(tl(x-1,y)===5||tl(x+1,y)===5||tl(x,y-1)===5||tl(x,y+1)===5)){door=[x,y];break}
  let nx=0,ny=0;
  if(door){for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(door[0]+a,door[1]+b)){nx=a;ny=b;break}}
  else if(kind==='smithy'){const st2=SETT.find(s=>s.name===inf.settle),ccx=(x0+x1)/2,ccy=(y0+y1)/2;let fx=st2.x-ccx,fy=st2.y-ccy;const ax2=Math.abs(fx)>Math.abs(fy);fx=ax2?Math.sign(fx):0;fy=ax2?0:Math.sign(fy);
    door=[fx>0?x1:fx<0?x0:Math.round(ccx),fy>0?y1:fy<0?y0:Math.round(ccy)];nx=fx;ny=fy}
  if(!door||(!nx&&!ny))return;const[dx,dy]=door;
  const lh2=Math.min(1.95,inf.wallH-.08),gy2=gh(dx,dy),wx=ny,wz=nx,above=inf.wallH>=2.2;
  const g=new THREE.Group();
  if(above)g.position.set(dx+.5+nx*.56,gy2+lh2+.36,dy+.5+ny*.56);
  else g.position.set(dx+.5+nx*.56+wx*.68,gy2+1.12,dy+.5+ny*.56+wz*.68);
  g.rotation.y=Math.atan2(nx,ny);
  addM(g,Bx(.64,.74,.045),std(0x3a2818,.85),0,0,-.012);
  const board=new THREE.Mesh(new THREE.PlaneGeometry(.58,.68),new THREE.MeshStandardMaterial({map:signTexture(kind,sigilOf(inf.settle)),side:THREE.DoubleSide,roughness:.85}));board.position.set(0,0,.012);g.add(board);
  shade(g);ch.bake.push(g)}
/* Banks: a stone arch over the door, and inside, a vault counter along the back wall — a counter
   run with a barred vault recess in the middle. All of it sits on the wall faces, so the chests
   and the banker work exactly as before. */
function houseBank(ch,hi){const[x0,y0,x1,y1,c,kind]=HOUSES[hi];if(kind!=='bank')return;const inf=houseInfo[hi];let door=null;
  for(let x=x0;x<=x1&&!door;x++)for(let y=y0;y<=y1;y++)if((x===x0||x===x1||y===y0||y===y1)&&tl(x,y)===4&&(tl(x-1,y)===5||tl(x+1,y)===5||tl(x,y-1)===5||tl(x,y+1)===5)){door=[x,y];break}
  if(!door)return;const[dx,dy]=door;let nx=0,ny=0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]])if(!inHouse(dx+a,dy+b)){nx=a;ny=b;break}
  if(!nx&&!ny)return;const gy=gh(dx,dy),g=new THREE.Group(),px2=ny,pz2=nx,ox=dx+.5+nx*.05,oz=dy+.5+ny*.05;
  g.add(new THREE.Mesh(mk([[Bx(.24,inf.wallH+.15,.24),0x8a8279,ox-px2*.62,gy+(inf.wallH+.15)/2,oz-pz2*.62,1,1,1,0,0,0,.05],[Bx(.24,inf.wallH+.15,.24),0x8a8279,ox+px2*.62,gy+(inf.wallH+.15)/2,oz+pz2*.62,1,1,1,0,0,0,.05],[Bx(px2?1.55:.3,.34,pz2?1.55:.3),0x8a8279,ox,gy+inf.wallH+.12,oz,1,1,1,0,0,0,.05]]),stoneMat));
  const alongX=ny!==0,backT=alongX?(ny>0?y0:y1):(nx>0?x0:x1),lo=alongX?x0+1:y0+1,hiT=alongX?x1-1:y1-1,wood=[],dark=[];
  for(let t=lo;t<=hiT;t++){const ccx=alongX?t+.5:backT+.5+nx*.62,ccz=alongX?backT+.5+ny*.62:t+.5;
    wood.push([Bx(alongX?.98:.24,.95,alongX?.24:.98),0x6a4a2c,ccx,gy+.48,ccz,1,1,1,0,0,0,.03]);
    wood.push([Bx(alongX?1.02:.34,.06,alongX?.34:1.02),0x7a5a36,alongX?ccx:backT+.5+nx*.65,gy+.99,alongX?backT+.5+ny*.65:ccz])}
  const mid=(lo+hiT)/2+.5,rx=alongX?mid:backT+.5+nx*.54,rz=alongX?backT+.5+ny*.54:mid;
  dark.push([Bx(alongX?1.8:.1,1.9,alongX?.1:1.8),0x14100c,rx,gy+1.15,rz]);
  for(const k of[-2,-1,0,1,2])dark.push([Bx(.05,1.9,.05),0x3a3a40,alongX?mid+k*.36:backT+.5+nx*.62,gy+1.15,alongX?backT+.5+ny*.62:mid+k*.36]);
  for(const ry of[.45,1.85])dark.push([Bx(alongX?1.8:.05,.06,alongX?.05:1.8),0x3a3a40,alongX?mid:backT+.5+nx*.62,gy+ry,alongX?backT+.5+ny*.62:mid]);
  g.add(new THREE.Mesh(mk(wood),woodMat));g.add(new THREE.Mesh(mk(dark),stdVC));shade(g);ch.bake.push(g)}

/* trees and rocks: instanced per chunk */
const shC=(c,f)=>{const rr=Math.min(255,((c>>16)&255)*f)|0,gg=Math.min(255,((c>>8)&255)*f)|0,bb=Math.min(255,(c&255)*f)|0;return(rr<<16)|(gg<<8)|bb};
function treeRoots(p,trunk,seed=0,n=5){for(let k=0;k<n;k++){const a=k/n*6.283+seed;p.push([Bx(.17,.36,.11),shC(trunk,.72),Math.cos(a)*.19,.1,Math.sin(a)*.19,1,1,1,-a,0,0,.12])}}
function pineGeo(){const p=[[Cy(.05,.15,2.4,7),0x3b2a1e,0,1.2,0,1,1,1,0,0,0,.25],[Cy(.17,.26,.3,8),0x3b2a1e,0,.15,0,1,1,1,0,0,0,.2]];treeRoots(p,0x3b2a1e,1);
  for(let i=0;i<6;i++){const r=1.05-i*.15;p.push([disp(Co(r,1,9),2.2,.13,i*3),[0x1c2e1c,0x22381f,0x284024,0x2c4627,0x33502b,0x3a5a30][i],0,.9+i*.45,0,1,1,1,i,0,0,.2])}return mk(p)}
function coniferGeo(trunk,leaves,seed=0,extra=[]){const p=[[Cy(.06,.17,2.5,7),trunk,0,1.25,0,1,1,1,0,0,0,.25],[Cy(.16,.24,.3,8),trunk,0,.15,0,1,1,1,0,0,0,.2]];treeRoots(p,trunk,seed);
  for(let i=0;i<8;i++){const r=1.12-i*.125;p.push([disp(Co(r,1.02,9),2.2,.13,i*3+seed),leaves[i%leaves.length],0,.92+i*.4,0,1,1,1,i+seed,0,0,.2])}return mk([...p,...extra])}
function ashGeo(){const p=[[Cy(.07,.16,2.7,8),0x847a68,0,1.35,0,1,1,1,0,0,0,.2],[Cy(.15,.22,.3,8),0x847a68,0,.15,0,1,1,1,0,0,0,.2]];treeRoots(p,0x847a68,2,4);
  for(let k=0;k<3;k++)p.push([Cy(.025,.06,1.15,6),0x96876e,Math.cos(k*2.1)*.26,2.6,Math.sin(k*2.1)*.26,1,1,1,-k*2.1,0,.45,.2]);
  const pal=[0x5c6a36,0x697844,0x505c32,0x74824c];
  p.push([disp(Ic(.46,0),1.6,.13,3),pal[1],0,3.35,0,1,.85,1,0,0,0,.15]);
  for(let k=0;k<5;k++){const a=k*1.256+1;p.push([disp(Ic(.34+hash(k,3)*.12,0),1.6,.13,k+4),pal[k%4],Math.cos(a)*.42,3.05+(hash(k,4)-.5)*.3,Math.sin(a)*.42,1,.85,1,0,0,0,.15])}
  for(let k=0;k<3;k++){const a=k*2.1+.6;p.push([disp(Ic(.26,0),1.6,.13,k+9),pal[(k+2)%4],Math.cos(a)*.55,2.8,Math.sin(a)*.55,1,.85,1,0,0,0,.15])}
  return mk(p)}
function broadGeo(trunk,leaves,seed=0,spread=1,extra=[],o={}){const cluster=o.cluster??.55,crownY=o.crownY??2.62,tr=o.trunkR??1,p=[];
  if(o.gnarl){p.push([Cy(.11*tr,.24*tr,1.15,8),trunk,0,.57,0,1,1,1,0,0,.05,.2],[Cy(.09*tr,.12*tr,1.1,8),trunk,.06,1.6,.02,1,1,1,.5,0,-.08,.2],[Cy(.07*tr,.1*tr,1,8),trunk,.01,2.45,.05,1,1,1,1,0,.1,.2])}
  else p.push([Cy(.1*tr,.23*tr,2.25,8),trunk,0,1.12,0,1,1,1,0,0,0,.2]);
  p.push([Cy(.2*tr,.3*tr,.34,8),trunk,0,.17,0,1,1,1,0,0,0,.2]);treeRoots(p,trunk,seed,o.gnarl?4:5);
  const nb=o.gnarl?4:5;
  for(let k=0;k<nb;k++){const a=k*(6.283/nb)+seed;p.push([Cy(.032,.078,1.15,6),trunk,Math.cos(a)*.32,2.02,Math.sin(a)*.32,1,1,1,-a,0,.78,.2])}
  const cl=(R,x,y,z,ci,sy2=.85)=>p.push([disp(Ic(R,0),1.6,o.crystal?.06:.13,seed+ci*7),leaves[ci%leaves.length],x,y,z,1,o.crystal?1.45:sy2,1,0,0,0,.15]);
  cl(cluster*1.12,0,crownY+.38,0,1);
  for(let k=0;k<5;k++){const a=k*1.256+seed;cl(cluster*(.82+hash(k,seed+1)*.3),Math.cos(a)*.52*spread,crownY+(hash(k,seed+2)-.5)*.22,Math.sin(a)*.52*spread,k+2)}
  if(!o.sparse)for(let k=0;k<4;k++){const a=k*1.57+seed*.7;cl(cluster*.68,Math.cos(a)*.78*spread,crownY-.38,Math.sin(a)*.78*spread,k+3)}
  const un=o.sparse?1:2;
  for(let k=0;k<un;k++){const a=k*2.4+seed;cl(cluster*.5,Math.cos(a)*.34*spread,crownY-.55,Math.sin(a)*.34*spread,k+4)}
  return mk([...p,...extra])}
function rockGeo(base,ore,s,style='chunk'){const p=[];
  const sh=(c,f)=>{const rr=Math.min(255,((c>>16)&255)*f)|0,gg=Math.min(255,((c>>8)&255)*f)|0,bb=Math.min(255,(c&255)*f)|0;return(rr<<16)|(gg<<8)|bb};
  const R=(r,x,y,z,ci,f=1)=>p.push([disp(Ic(r,1),2.2,.22,s+ci),sh(base,f),x,y,z,1,.72,1,hash(ci,s)*6.28,0,0,.18]);
  R(.52,0,.3,0,0);R(.31,.4,.17,.14,1,.92);R(.27,-.37,.15,-.1,2,1.05);R(.21,.08,.13,-.4,3,.88);if(s%2)R(.17,-.18,.11,.4,4,.97);
  if(ore){
    if(style==='crystal')for(let k=0;k<6;k++){const a=k*1.13+s;p.push([Ic(.075,0),ore,Math.cos(a)*.3,.36+hash(k,s+5)*.22,Math.sin(a)*.3,1,2.1,1,a,0,(hash(k,s+6)-.5)*.7,.1])}
    else if(style==='band')for(let k=0;k<3;k++)p.push([Bx(.78-k*.1,.075,.56-k*.07),ore,0,.2+k*.17,0,1,1,1,(hash(k,s+7)-.5)*.3,(hash(k,s+8)-.5)*.24,(hash(k,s+9)-.5)*.3,.08]);
    else if(style==='crack'){for(let k=0;k<6;k++){const a=k*1.25+s;p.push([Bx(.022,.26,.1),ore,Math.cos(a)*.4,.33,Math.sin(a)*.4,1,1,1,-a,(hash(k,s+3)-.5)*.9,.4,.05])}
      p.push([Bx(.022,.34,.12),ore,.1,.37,.3,1,1,1,.6,.3,.2,.05]);p.push([Bx(.022,.3,.1),ore,-.25,.31,-.28,1,1,1,2.2,-.4,.3,.05])}
    else for(let k=0;k<6;k++){const a=k*1.7+s,e=.3+hash(k,s)*.7;p.push([disp(Ic(.1+hash(k,s+2)*.05,0),3,.25,k),ore,Math.cos(a)*.44*Math.cos(e),.3+Math.sin(e)*.28,Math.sin(a)*.44*Math.cos(e),1,.85,1,a,0,0,.12])}
  }
  return mk(p)}
const GEO={
  pine:pineGeo(),
  ash:ashGeo(),
  oak:broadGeo(0x4a3624,[0x3d5a26,0x4a6a2e,0x557436,0x425f28],2,1.12,[],{cluster:.62,crownY:2.5,trunkR:1.18}),
  yew:coniferGeo(0x4a2a20,[0x1e3320,0x263d26,0x2e4a2c,0x354f30],3,Array.from({length:6},(_,k)=>{const a=k*1.9;return[Sp(.032,5,4),0xa02828,Math.cos(a)*.5,1.5+hash(k,31)*1.1,Math.sin(a)*.5]})),
  ironwood:broadGeo(0x3a2f28,[0x4a5a3a,0x55684a,0x3f5034,0x647454],4,.85,[],{gnarl:1,cluster:.46,sparse:1,crownY:2.55}),
  silverbark:broadGeo(0xd8dde0,[0x9ab8a8,0xaec8b8,0x8aa898,0xc0d4c4],5,1.02,[],{cluster:.5,crownY:2.7}),
  ghostwood:broadGeo(0xc9e6ee,[0xbfe8f2,0xd8f4fa,0xa8dcea,0xe8fbff],6,.95,Array.from({length:6},(_,k)=>{const a=k*1.7,len=.5+hash(k,41)*.45;return[Cy(.008,.014,len,4),0xd8f4fa,Math.cos(a)*.58,2.62-len/2,Math.sin(a)*.58,1,1,1,(hash(k,43)-.5)*.2,0,(hash(k,44)-.5)*.2,.1]})),
  starwood:broadGeo(0x241d3d,[0x1c2450,0x232c5e,0x2c386e,0x39477e],7,1.05,Array.from({length:6},(_,k)=>{const a=k*2.3;return[Sp(.045,6,5),k%2?0xf0d878:0x9fd8ff,Math.cos(a)*.55,1.6+hash(k,51)*1.6,Math.sin(a)*.55]})),
  celestial:broadGeo(0x1e4a56,[0x2aa8bc,0x37c8dc,0x5fe0ea,0x8ff2fa],8,1.08,Array.from({length:5},(_,k)=>{const a=k*1.9+.5;return[Sp(.06,6,5),k%2?0xf0d878:0x7ab0ff,Math.cos(a)*.6,2.3+hash(k,61)*.6,Math.sin(a)*.6]})),
  stump:mk([[Cy(.2,.28,.4,10),0x4a3628,0,.2,0,1,1,1,0,0,0,.2],[Cy(.19,.19,.02,10),0xb39468,0,.41,0],[Cy(.1,.12,1.5,8),0x4a3628,.95,.12,.18,1,1,1,0,0,Math.PI/2,.2],[Cy(.105,.105,.03,9),0xb39468,.19,.12,.18,1,1,1,0,0,Math.PI/2,0],[Cy(.03,.05,.34,6),0x4a3628,1.15,.3,.18,1,1,1,0,0,.5,.2],[Cy(.11,.13,.32,9),0x503a2a,.45,.13,.62,1,1,1,0,Math.PI/2,0,.2],[Cy(.115,.115,.03,9),0xb39468,.45,.13,.79,1,1,1,0,Math.PI/2,0,0]]),
  tin:rockGeo(0x6b6760,0xc8ccd0,11,'chunk'),copper:rockGeo(0x66584e,0xc8743a,12,'band'),iron:rockGeo(0x5a534c,0x9a7a66,13,'chunk'),coal:rockGeo(0x4a4642,0x17171a,14,'band'),
  cobalt:rockGeo(0x4c5058,0x3f6db0,15,'crystal'),gold:rockGeo(0x6a6050,0xe0b030,16,'chunk'),gloomstone:rockGeo(0x443c52,0x8a64c8,17,'crystal'),void:rockGeo(0x242832,0x3fe0e0,18,'crack'),
  rust:rockGeo(0x6b6760,0xa8542a,1,'chunk'),grey:rockGeo(0x55524f,0xa8c4d8,2,'chunk'),dusk:rockGeo(0x3e3c44,0x6a78c8,3,'crystal'),
  rockx:mk([[disp(Ic(.42,1),2.4,.25,3),0x57534d,0,.15,0,1,.48,1,0,0,0,.2],[disp(Ic(.24,1),2.4,.25,4),0x4c4844,.34,.08,.12,1,.5,1,1,0,0,.2],[disp(Ic(.19,1),2.4,.25,5),0x615d57,-.3,.07,-.14,1,.5,1,2,0,0,.2]]),
  deadtree:deadtreeGeo(),ruin0:ruinGeo(0),ruin1:ruinGeo(1),ruin2:ruinGeo(2),standingstone:stoneGeo(),cairn:cairnGeo(),wildsign:wildsignGeo()};
/* which of them are plain props: no far shape of their own, and not scaled like growing things */
const PROPK={ruin0:rockMat,ruin1:rockMat,ruin2:rockMat,standingstone:rockMat,cairn:rockMat,wildsign:stdVC,deadtree:stdVC};
/* the old things scattered through the country */
function ruinGeo(v){const p=[],hs=[[1.35,.9,.55],[.5,.75,1.6],[1.1,.35,.8]][v];
  for(let k=0;k<3;k++){const x=-.33+k*.33,h=hs[k];p.push([Bx(.34,h,.42),[0x6e6a62,0x625e57,0x77736a][(k+v)%3],x,h/2-.04,0,1,1,1,0,0,0,.16]);p.push([Bx(.2+hash(k,v,3)*.1,.16,.34),0x55514a,x+.04,h+.02,0,1,1,1,hash(k,v)*.6,0,(hash(v,k)-.5)*.3,.1])}
  for(let k=0;k<4;k++)p.push([disp(Ic(.12+hash(k,v,5)*.08,0),2,.3,k+v),0x5c5850,-.4+hash(k,v,6)*.8,.06,(k%2?1:-1)*(.3+hash(v,k,7)*.15),1,.7,1,k,0,0,.14]);
  p.push([disp(Ic(.14,0),2,.3,v),0x3f4a2a,-.3+v*.3,.04,.24,1.4,.4,1,v,0,0,.2]);return mk(p)}
function deadtreeGeo(){const p=[[Cy(.07,.19,1.5,7),0x4a423a,0,.75,0,1,1,1,0,0,.04,.22],[Cy(.04,.07,1.2,6),0x564d44,-.04,2,.02,1,1,1,0,.05,-.1,.22],[Cy(.015,.04,.7,5),0x5e544a,.04,2.82,.06,1,1,1,0,.15,.18,.2]];treeRoots(p,0x3c342d,3,4);
  for(const[y,a,len,t]of[[1.35,.4,.95,.9],[1.75,2.5,.8,1.05],[2.2,4.4,.7,.75],[2.5,1.4,.55,1.1]]){const r=Math.sin(t)*len/2,up=Math.cos(t)*len/2;
    p.push([Cy(.018,.05,len,5),0x514840,Math.cos(a)*r,y+up,Math.sin(a)*r,1,1,1,-a,0,-t,.2]);
    p.push([Cy(.008,.018,len*.45,4),0x5e544a,Math.cos(a)*r*2,y+up*2+len*.14,Math.sin(a)*r*2,1,1,1,-a,0,-t*.3,.2])}
  return mk(p)}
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
const NEARN={};
for(const k in GEO){if(k==='stump'||k==='rockx'||PROPK[k])continue;const g=GEO[k],bb=(g.computeBoundingBox(),g.boundingBox),col=g.attributes.color,pos=g.attributes.position,h=bb.max.y;
  const tree=TREE_KINDS.includes(k)||k==='pine',pick=(lo,hi)=>{let r=0,gr=0,b=0,n=0;for(let i=0;i<pos.count;i++){const y=pos.getY(i)/h;if(y<lo||y>hi)continue;r+=col.getX(i);gr+=col.getY(i);b+=col.getZ(i);n++}n=n||1;return new THREE.Color(r/n,gr/n,b/n).convertLinearToSRGB().getHex()};
  const p=[];
  if(!tree){const c=pick(0,1);p.push([Ic(.56,0),c,0,.27,0,1,.72,1],[Ic(.32,0),c,.38,.16,.14,1,.72,1,1])}
  else{const trunk=pick(0,.2),leaf=pick(.55,1),w=Math.min(bb.max.x-bb.min.x,bb.max.z-bb.min.z)/2;p.push([new THREE.CylinderGeometry(.08,.2,h*.6,5,1,true),trunk,0,h*.3,0]);
    if(k==='pine'||k==='yew')for(let i=0;i<3;i++)p.push([Co(w*(1-i*.26),h*.36,7),leaf,0,h*(.46+i*.2),0,1,1,1,i]);
    else{p.push([Ic(w*.6,0),leaf,0,h*.8,0,1,.85,1]);for(let i=0;i<4;i++){const a=i*1.57+.4;p.push([Ic(w*.45,0),shC(leaf,i%2?.9:1.08),Math.cos(a)*w*.52,h*.72,Math.sin(a)*w*.52,1,.85,1,i])}}}
  const lo=mk(p),n0=pos.count,out=new THREE.BufferGeometry();
  for(const a of['position','normal','color','uv']){const A=g.attributes[a],B=lo.attributes[a],m=new Float32Array(A.array.length+B.array.length);m.set(A.array);m.set(B.array,A.array.length);out.setAttribute(a,new THREE.BufferAttribute(m,A.itemSize))}
  const ia=g.index.array,ib=lo.index.array,ix=Array.from(ia);for(let i=0;i<ib.length;i++)ix.push(ib[i]+n0);out.setIndex(ix);out.computeBoundingSphere();
  NEARN[k]=[ia.length,ib.length];GEO[k]=out;g.dispose();lo.dispose()}
{const draw=renderer.renderBufferDirect;renderer.renderBufferDirect=function(c,s,g,m,o,gr){const far=o.userData.far;
  if(far&&m.isMeshDepthMaterial){const{start,count}=g.drawRange;g.setDrawRange(far[0],far[1]);draw.call(this,c,s,g,m,o,gr);g.setDrawRange(start,count)}else draw.call(this,c,s,g,m,o,gr)}}
const instKey=(o,i)=>!o?null:o.t==='tree'?o.k:o.t==='rock'?o.k:o.t==='ruin'?'ruin'+(i*7+((i/W)|0))%3:o.t==='stump'||o.t==='rockx'||PROPK[o.t]?o.t:null;
const isTreeK=k=>TREE_KINDS.includes(k)||k==='pine'||k==='stump'||k==='deadtree';
function rebuildChunkInst(ch){const x0=ch.ox,z0=ch.oz,x1=Math.min(W,x0+CH),z1=Math.min(H,z0+CH),list={};
  for(let y=z0;y<z1;y++)for(let x=x0;x<x1;x++){const i=id(x,y),k=instKey(obj[i],i);if(k)(list[k]=list[k]||[]).push(i)}
  for(const k in ch.inst)if(!list[k]){dropInst(ch.inst[k]);delete ch.inst[k]}
  for(const k in list){const ids=list[k];let im=ch.inst[k];
    if(!im||im.userData.cap<ids.length){if(im)dropInst(im);const cap=Math.ceil(ids.length/8)*8;
      im=new THREE.InstancedMesh(view(GEO[k]),PROPK[k]||(isTreeK(k)?vegMat:rockMat),cap);im.userData.cap=cap;if(NEARN[k]){const[n,f]=NEARN[k];im.userData.far=[n,f];if(ch.far)im.geometry.setDrawRange(n,f);else im.geometry.setDrawRange(0,n)}im.castShadow=im.receiveShadow=true;ch.inst[k]=im;place(ch,im)}
    im.count=ids.length;
    ids.forEach((i,n)=>{const x=i%W,y=(i/W)|0,h=hash(x,y,4),prop=PROPK[k]&&k!=='deadtree',big=!prop&&isTreeK(k)&&k!=='stump';let yaw=h*6.28,sc=big?.8+h*.45:.9+h*.3,tall=big?.85+hash(x,y,3)*.4:1;
      /* broken walls run the way their neighbours do, and the warning posts face the safe side */
      if(prop){sc=1;tall=1;if(k==='wildsign')yaw=(h-.5)*.3;else if(k.startsWith('ruin'))yaw=obj[id(x-1,y)]?.t==='ruin'||obj[id(x+1,y)]?.t==='ruin'?0:Math.PI/2;else{sc=.85+h*.35;tall=1}}
      _e.set(big?(hash(x,y,5)-.5)*.08:0,yaw,0);_q.setFromEuler(_e);
      _m.compose(_v.set(x-x0+.5+(big?(hash(x,y,8)-.5)*.25:0),gh(x,y)-.04,y-z0+.5+(big?(hash(x,y,6)-.5)*.25:0)),_q,_s.set(sc,sc*tall,sc));im.setMatrixAt(n,_m)});
    im.instanceMatrix.needsUpdate=true}}

/* people */
const metal=c=>std(c,.32,.85);
const weaveTex=canvasTex(64,(i,j)=>{const v=218+((i+j)%2?13:-13)+(hash(i,j,3)-.5)*22;return[v,v,v]},false,3);
const clothMat=(c,r=.88)=>{const m=std(c,r);m.bumpMap=weaveTex;m.bumpScale=.25;return m};
function figure(c){const g=new THREE.Group(),cloth=clothMat(c.tunic),pants=clothMat(c.legs||0x3b3328,.92),skin=std(c.skin||0xc98d6c,.48),hairM=std(c.hair,.62),boot=std(0x2a1f17,.5),sole=std(0x141010,.8),leather=std(0x4a3222,.5),dark=std(0x120d0a,.25),white=std(0xf2ede4,.3),lip=std(0x8a4a3e,.55),gold=metal(0xb89a50);
  if(c.mail){cloth.metalness=.55;cloth.roughness=.48}
  const M=(geo,mat,x,y,z,par=g,sx=1,sy=1,sz=1)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);par.add(m);return m};
  const Pv=(x,y,z,par=g)=>{const p=new THREE.Group();p.position.set(x,y,z);par.add(p);return p};
  const V2=a=>a.map(p=>new THREE.Vector2(p[0],p[1])),SP=(r,w=18,h=14)=>new THREE.SphereGeometry(r,w,h),CY=(a,b,h,s=14)=>new THREE.CylinderGeometry(a,b,h,s);
  const legs=[-1,1].map(s=>{const hip=Pv(s*.098,.92,0);M(SP(.086),pants,0,0,0,hip);M(CY(.088,.064,.44),pants,0,-.22,0,hip);const knee=Pv(0,-.44,0,hip);M(SP(.064),pants,0,0,0,knee);M(CY(.06,.046,.4),pants,0,-.2,0,knee);
    M(CY(.063,.069,.21),boot,0,-.32,0,knee);M(CY(.072,.072,.03),boot,0,-.22,0,knee);const foot=Pv(0,-.43,0,knee);M(SP(.06,16,10),boot,0,0,.05,foot,.95,.62,1.8);M(new THREE.BoxGeometry(.1,.022,.22),sole,0,-.034,.05,foot);return{hip,knee}});
  const torso=M(new THREE.LatheGeometry(V2(c.female?[[0,0],[.152,0],[.172,.05],[.14,.18],[.128,.28],[.15,.38],[.185,.47],[.2,.54],[.185,.6],[.125,.645],[.06,.665],[0,.67]]:[[0,0],[.15,0],[.168,.05],[.152,.16],[.148,.26],[.168,.36],[.2,.46],[.214,.54],[.196,.6],[.14,.645],[.07,.665],[0,.67]]),28),cloth,0,.86,0);torso.scale.z=.64;
  M(new THREE.LatheGeometry(V2([[.158,.14],[.182,.02],[.19,-.05]]),28),cloth,0,.86,0).scale.z=.7;
  if(c.robe)M(new THREE.LatheGeometry(V2([[.001,0],[.235,0],[.215,.18],[.185,.42],[.16,.62]]),28),cloth,0,.24,0).scale.z=.82;
  if(c.female&&!c.robe)M(new THREE.LatheGeometry(V2([[.001,0],[.215,0],[.2,.12],[.175,.26],[.16,.4]]),28),cloth,0,.4,0).scale.z=.82;
  M(CY(.163,.163,.055,28),leather,0,.905,0,g,1,1,.68);M(new THREE.BoxGeometry(.05,.042,.016),gold,0,.905,.112);
  if(c.apron){const ap=M(new THREE.BoxGeometry(.27,.52,.018),std(c.apron,.92),0,1.13,.148);ap.rotation.x=.05;M(new THREE.BoxGeometry(.27,.05,.02),std(c.apron,.92),0,1.4,.138)}
  if(c.pack){M(new THREE.BoxGeometry(.3,.4,.15),leather,0,1.2,-.22);const roll=M(CY(.05,.05,.3,10),std(0x7a4a3a,.9),0,1.45,-.22);roll.rotation.z=Math.PI/2;for(const s of[-1,1])M(new THREE.BoxGeometry(.09,.12,.05),leather,s*.15,.93,-.12)}
  if(c.rosary){const rs=M(new THREE.TorusGeometry(.075,.008,6,20),std(0x2a1c10,.6),0,1.36,.145);rs.rotation.x=.35;M(new THREE.BoxGeometry(.012,.05,.008),gold,0,1.24,.165);M(new THREE.BoxGeometry(.032,.012,.008),gold,0,1.245,.165)}
  const col=M(new THREE.TorusGeometry(.062,.02,8,18),cloth,0,1.52,0);col.rotation.x=Math.PI/2;
  M(CY(.044,.052,.13),skin,0,1.55,0);
  const hd=Pv(0,1.6,0);M(SP(.1,24,20),skin,0,.075,.004,hd,.9,1.1,1);M(SP(.084,20,14),skin,0,.028,.018,hd,.86,.82,.94);
  for(const s of[-1,1]){M(SP(.024,10,8),skin,s*.09,.07,-.004,hd,.45,1,.8);M(SP(.015,12,10),white,s*.034,.085,.08,hd,1,.75,.55);M(SP(.0085,10,8),dark,s*.034,.085,.088,hd);
    M(new THREE.BoxGeometry(.034,.007,.01),hairM,s*.035,.104,.086,hd).rotation.z=-s*.14}
  M(SP(.016,12,10),skin,0,.06,.094,hd,.8,1.25,1);M(SP(.012,10,8),skin,0,.047,.098,hd,1.4,.7,.8);M(new THREE.BoxGeometry(.03,.006,.008),lip,0,.026,.086,hd);
  const st=c.bald?3:(c.hairStyle!=null?c.hairStyle:Math.floor(hash(c.tunic,c.hair,7)*3));
  const cap=M(new THREE.SphereGeometry(.108,24,12,0,Math.PI*2,0,Math.PI*.52),hairM,0,.085,-.006,hd);cap.rotation.x=-.22;const capBack=M(SP(.098,18,12),hairM,0,.06,-.042,hd,1.03,1.05,.72);
  if(st===1)M(SP(.09,16,12),hairM,0,-.03,-.06,hd,1.05,1.45,.55);if(st===2)M(SP(.045,12,10),hairM,0,.14,-.07,hd);
  if(c.female){M(SP(.1,16,12),hairM,0,-.06,-.055,hd,1.02,1.75,.6);for(const s of[-1,1])M(SP(.028,10,8),hairM,s*.088,-.02,.03,hd,.6,2.1,.6)}
  if(c.beard)M(new THREE.SphereGeometry(.082,18,10,0,Math.PI*2,Math.PI*.45,Math.PI*.55),std(c.beard,.7),0,.07,.024,hd,1,1.28,1);
  if(c.moustache)for(const s of[-1,1]){const ms=M(new THREE.BoxGeometry(.036,.009,.012),hairM,s*.019,.042,.092,hd);ms.rotation.z=s*.25;ms.rotation.y=s*.2}
  if(c.hood){const h=M(new THREE.SphereGeometry(.13,20,12,0,Math.PI*2,0,Math.PI*.62),std(c.hood,.9),0,.08,-.02,hd);h.rotation.x=-.4}
  if(c.helm){const hm=metal(0x9aa2ac),dome=M(new THREE.SphereGeometry(.112,20,12,0,Math.PI*2,0,Math.PI*.55),hm,0,.088,-.004,hd);dome.rotation.x=-.18;const brim=M(new THREE.TorusGeometry(.108,.009,8,22),hm,0,.093,.002,hd);brim.rotation.x=Math.PI/2-.18;M(new THREE.BoxGeometry(.016,.05,.008),hm,0,.045,.1,hd);cap.visible=false;capBack.visible=false}
  if(c.flatcap){M(SP(.104,18,10),cloth,0,.098,-.002,hd,1.02,.5,1.02);const br=M(CY(.075,.085,.012,14),cloth,0,.082,.085,hd);br.rotation.x=.25;cap.visible=false;capBack.visible=false}
  if(c.strawhat){const sm=std(0xc9a55e,.95);M(CY(.215,.215,.014,20),sm,0,.1,-.002,hd);M(new THREE.SphereGeometry(.095,16,8,0,Math.PI*2,0,Math.PI*.5),sm,0,.1,-.002,hd);cap.visible=false;capBack.visible=false}
  if(c.bald){cap.visible=false;capBack.visible=false}
  const arms=[-1,1].map(s=>{const sh=Pv(s*.212,1.44,0);M(SP(.07),cloth,0,0,0,sh);M(CY(.059,.048,.3),cloth,0,-.15,0,sh);const el=Pv(0,-.3,0,sh);M(SP(.049),cloth,0,0,0,el);M(CY(.051,.051,.035),cloth,0,-.03,0,el);
    M(CY(.045,.035,.24),skin,0,-.13,0,el);M(SP(.041,16,12),skin,0,-.285,.008,el,.78,1.2,.58);M(SP(.016,10,8),skin,-s*.032,-.262,.026,el,1,1.7,1);sh.rotation.z=s*.07;el.rotation.x=-.25;return{sh,el}});
  const pads=[-1,1].map(s=>{const p=M(new THREE.SphereGeometry(.098,16,10,0,Math.PI*2,0,Math.PI*.55),metal(0x888888),s*.215,1.465,0);p.visible=false;return p});
  const hold=(arm,x,y,z,rx=0)=>{const p=Pv(x,y,z,arm.el);p.rotation.x=rx;return p};
  if(c.sword){const p=hold(arms[1],0,-.29,.01,-1.15);M(CY(.013,.015,.09,8),std(0x2a1a10,.7),0,.02,0,p);M(new THREE.BoxGeometry(.075,.018,.03),gold,0,.075,0,p);M(new THREE.BoxGeometry(.011,.5,.042),metal(0xb9c1c9),0,.33,0,p);M(SP(.014,8,6),gold,0,-.03,0,p)}
  if(c.shield){const p=hold(arms[0],-.08,-.16,.02);p.rotation.z=Math.PI/2;M(CY(.2,.2,.03,20),std(0x6a4a2c,.7),0,0,0,p);const rim=M(new THREE.TorusGeometry(.2,.012,8,24),metal(0x8a8f96),0,0,0,p);rim.rotation.x=Math.PI/2;M(SP(.045,12,10),metal(0x9aa2ac),0,.028,0,p)}
  if(c.book){const p=hold(arms[0],0,-.3,.05,-.5);M(new THREE.BoxGeometry(.17,.21,.04),std(0x5a1f1f,.6),0,0,0,p);M(new THREE.BoxGeometry(.15,.19,.008),std(0xe8dfc8,.9),0,0,.024,p)}
  if(c.tankard){const p=hold(arms[1],0,-.31,.01);M(CY(.04,.034,.1,12),std(0x9aa0a6,.35,.7),0,-.03,0,p);M(new THREE.TorusGeometry(.028,.006,6,14),std(0x9aa0a6,.35,.7),.048,-.03,0,p);M(CY(.037,.037,.012,12),std(0xf3e3b0,.6),0,.025,0,p)}
  if(c.fork){const p=hold(arms[1],0,-.29,.01,-.12);M(CY(.011,.013,1.05,8),std(0x6a4a2a,.8),0,.45,0,p);M(new THREE.BoxGeometry(.07,.014,.014),metal(0x8a8f96),0,.99,0,p);for(const px of[-.026,0,.026])M(CY(.0035,.0035,.15,5),metal(0x8a8f96),px,1.06,0,p)}
  return{g:shade(g),legs,arms,cloth,pants,boot,torso,pads,base:c.tunic,head:hd}}
const npcList=[];
const NPCLOOK={broker:{tunic:0x274435,hair:0x2a1a0c,skin:0xe0b090,flatcap:1,book:1},reeve:{tunic:0x5a2a2a,hair:0x3a2a1a,beard:0x3a2a1a,robe:1,skin:0xd8a888},captain:{tunic:0x707880,hair:0x6a6a6a,legs:0x3a3f45,skin:0xe0b090,mail:1,helm:1,sword:1,shield:1},inn:{tunic:0x8a7a5a,hair:0x3a2414,skin:0xe8b898,apron:0xe6dfd2,tankard:1},smith:{tunic:0x4a4238,hair:0x1a1410,skin:0xb07a55,bald:1,moustache:1,apron:0x6a4a2e},banker:{tunic:0x2f3f5c,hair:0xc9b07a,legs:0x26262c,skin:0xe0b090,robe:1,flatcap:1,book:1},trader:{tunic:0x7a5a32,hair:0x3a2414,beard:0x3a2414,skin:0xae7a55,legs:0x4a3c2c,flatcap:1,pack:1},elder:{tunic:0x5a4030,hair:0xcfcfcf,beard:0xe4e4e4,skin:0xd8a888,robe:1,rosary:1},wren:{tunic:0x3c5a3a,hair:0x8a3a1a,skin:0xe8b898,hood:0x34502f,female:1}};

/* interactive objects */
/* Market stall awnings are striped in the home settlement's sigil colours. */
const stallTexCache={};
const bannerTexCache={};
function bannerTexture(sg){const key=sg.bg+sg.g;if(bannerTexCache[key])return bannerTexCache[key];const cv=document.createElement('canvas');cv.width=96;cv.height=144;const x=cv.getContext('2d'),gl=GLYPHS[sg.g];
  x.fillStyle=sg.bg;x.fillRect(0,0,96,144);x.strokeStyle=sg.fg;x.lineWidth=5;x.strokeRect(4,4,88,136);
  x.save();x.translate(48,50);x.scale(2.7,2.7);x.translate(-12,-12);x.fillStyle=sg.fg;x.fill(new Path2D(gl.p));if(gl.c){x.fillStyle=sg.bg;x.fill(new Path2D(gl.c))}x.restore();
  x.globalCompositeOperation='destination-out';x.beginPath();x.moveTo(28,144);x.lineTo(48,116);x.lineTo(68,144);x.closePath();x.fill();x.globalCompositeOperation='source-over';
  const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;bannerTexCache[key]=t;return t}
const boardTexCache={};
function boardTexture(name){if(boardTexCache[name])return boardTexCache[name];const cv=document.createElement('canvas');cv.width=256;cv.height=168;const x=cv.getContext('2d');
  x.fillStyle='#e8d6aa';x.fillRect(0,0,256,168);x.strokeStyle='#7a5c30';x.lineWidth=8;x.strokeRect(4,4,248,160);
  x.fillStyle='#3a2812';x.font='bold 20px Georgia,serif';x.textAlign='center';x.fillText('GRAND TRADE EXCHANGE',128,34);
  x.font='13px Georgia,serif';x.fillStyle='#5a4020';x.fillText('— '+name+' —',128,54);
  const picks=['tin_bar','bronze_bar','iron_bar','ash_logs','oak_logs','coal','minnow','pike'].map(k=>itemDef(k)).filter(d=>d&&d.value>0).slice(0,8);
  picks.forEach((d,i)=>{const nx=18+(i%2)*118,ny=68+((i/2)|0)*24;x.fillStyle=i%2?'#efe0ba':'#e2d0a0';x.fillRect(nx,ny,104,19);x.fillStyle='#3a2812';x.font='11px Georgia,serif';x.textAlign='left';x.fillText(d.name.slice(0,13),nx+6,ny+13);x.textAlign='right';x.fillText(d.value+'c',nx+98,ny+13);x.textAlign='center'});
  for(let r=picks.length;r<4;r++)for(let c=0;c<2;c++){const nx=18+c*118,ny=68+r*24;x.fillStyle=r%2?'#efe0ba':'#e2d0a0';x.fillRect(nx,ny,104,19);x.fillStyle='rgba(90,64,32,.55)';for(let l=0;l<2;l++)x.fillRect(nx+6,ny+6+l*7,60+((r*7+c*13+l*29)%30),2)}
  const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;boardTexCache[name]=t;return t}
const hexRgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
function stallTexture(name,ex,par){const key=ex?('ex'+par):name;if(stallTexCache[key])return stallTexCache[key];
  const[c1,c2]=ex?(par?[[44,84,168],[240,204,84]]:[[196,44,36],[238,230,210]]):[hexRgb(sigilOf(name).bg),[238,230,210]];
  const t=canvasTex(128,(i,j)=>{const s=Math.floor(i/16)%2===0?c1:c2,sh=.92+hash(i,j,3)*.12;return[s[0]*sh,s[1]*sh,s[2]*sh]},true);stallTexCache[key]=t;return t}
function makeObj(o,i){const x=i%W,y=(i/W)|0,g=new THREE.Group();g.position.set(x+.5,o.t==='spot'?-.12:gh(x,y),y+.5);const u=g.userData;
  if(o.t==='spot'){u.rings=[0,1,2].map(()=>{const r=addM(g,new THREE.RingGeometry(.18,.22,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.5,depthWrite:false}),0,0,0);return r});
    u.fish=addM(g,Sp(.05,8,6),o.k==='voideel'?glow(0x3fe0e0,2.4):std(o.k==='tunny'?0x6a9ab8:o.k==='pike'?0x8a9a70:0x9aaab0,.3,.4),0,0,0);u.fish.scale.set(.6,.5,1.6);u.anim=1}
  else if(o.t==='fire'){g.add(new THREE.Mesh(mk([[Cy(.06,.07,.65,7),0x3e2a1c,0,.07,0,1,1,1,0,0,Math.PI/2,.3],[Cy(.06,.07,.65,7),0x2e1e14,0,.13,0,1,1,1,Math.PI/2,0,Math.PI/2,.3],...Array.from({length:8},(_,k)=>[disp(Ic(.08,0),3,.3,k),0x6a6660,Math.cos(k*.785)*.38,.04,Math.sin(k*.785)*.38,1,.7,1,k])]),VC({roughness:.9})));
    u.fl=[[0xff3a0a,.22,.6,5],[0xff8a1a,.15,.48,6],[0xffd060,.08,.32,8]].map(([c,r,h,k])=>{const m=addM(g,Co(r,h,8),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.14+h/2,0);return m});u.anim=1;u.fire=1}
  else if(o.t==='campfire'){g.add(new THREE.Mesh(mk([...[0,1,2].map(k=>[Cy(.05,.065,.7,6),k%2?0x3e2a1c:0x2e1e14,Math.cos(k*2.1)*.13,.11,Math.sin(k*2.1)*.13,1,1,1,-k*2.1,0,1.25,.2]),...Array.from({length:9},(_,k)=>[disp(Ic(.11,0),3,.3,k),k%2?0x66625c:0x57534d,Math.cos(k*.7)*.48,.05,Math.sin(k*.7)*.48,1,.7,1,k,0,0,.12]),
      [Bx(.9,.2,.24),0x4a3424,0,.12,-1.0,1,1,1,0,0,0,.14],[Bx(.24,.2,.8),0x3e2c1e,1.0,.12,.1,1,1,1,0,0,0,.14]]),stdVC));
    u.fl=[[0xff3a0a,.19,.62,5],[0xff8a1a,.13,.46,6],[0xffd060,.07,.3,8]].map(([c,r,h,k])=>addM(g,Co(r,h,7),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.1+h/2,0));u.anim=1;u.fire=1}
  else if(o.t==='furnace'){g.add(new THREE.Mesh(mk([[Bx(1,1.15,.95),0x8a8279,0,.58,0,1,1,1,0,0,0,.08],[Bx(1.06,.12,1),0x5a5550,0,1.18,0],[Bx(.4,.9,.4),0x7a7269,.22,1.6,-.18,1,1,1,0,0,0,.08]]),stoneMat));u.glow=addM(g,Bx(.5,.36,.04),glow(0xff6a1a,5),0,.36,.47);addM(g,Bx(.62,.08,.1),std(0x2a2a2a,.5,.6),0,.57,.47);u.anim=1;u.fire=1}
  else if(o.t==='anvil'){g.add(new THREE.Mesh(mk([[Cy(.22,.26,.5,10),0x4a3628,0,.25,0]]),woodMat));const a=metal(0x3c3e44);addM(g,Bx(.22,.14,.18),a,0,.57,0);addM(g,Bx(.62,.12,.24),a,0,.69,0);addM(g,Co(.07,.26,6),a,.43,.69,0).rotation.z=-Math.PI/2}
  else if(o.t==='range'){addM(g,Bx(.9,.72,.8),std(0x26262a,.45,.8),0,.36,0);addM(g,Bx(.92,.04,.82),std(0x111114,.4,.8),0,.74,0);addM(g,Cy(.08,.08,1.4,8),std(0x26262a,.45,.8),-.28,1.45,-.25);u.glow=addM(g,Bx(.56,.18,.04),glow(0xff5a10,4),0,.28,.41);u.anim=1;u.fire=1}
  else if(o.t==='chest'){g.add(new THREE.Mesh(mk([[Bx(.72,.42,.46),0x6a4024,0,.21,0],[Bx(.74,.16,.48),0x7a4a28,0,.5,0]]),woodMat));const m=metal(0x2e2e32);for(const sx of[-.25,.25])addM(g,Bx(.05,.6,.5),m,sx,.3,0);addM(g,Bx(.1,.12,.04),metal(0xd8a840),0,.38,.25)}
  else if(o.t==='npc'){const lk=o.k==='villager'?{tunic:o.look,hair:[0x3a2416,0x6a4a2a,0x1a1410,0xb08a50,0x8a8a8a][i%5],legs:0x3b3328,skin:[0xe0b090,0xc98d6c,0x9a6a48,0xf0c8a8][(i>>3)%4],robe:i%7===0,hood:i%5===0?o.look:0,female:i%2===0,strawhat:i%3===0,fork:i%5===0,apron:i%4===1?0x74563a:0}:NPCLOOK[o.k];const f=figure(lk);g.add(f.g);u.fig=f;g.rotation.y=o.face||0;u.anim=1}
  else if(o.t==='hearth'){const sm=std(0x8a8279,.92),ir=std(0x2a2624,.5,.6);addM(g,Bx(1.1,.35,1.1),sm,0,.17,0);addM(g,Bx(.85,.18,.85),sm,0,.43,0);addM(g,Bx(.7,.12,.7),ir,0,.58,0);
    if(o.lit){u.fl=[[0xff3a0a,.42,1.1,6],[0xff8a1a,.3,.85,7],[0xffd060,.16,.6,9]].map(([c,r,h,k])=>addM(g,Co(r,h,8),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.6+h/2,0));u.anim=1;u.fire=1}
    else for(let k=0;k<5;k++)addM(g,Bx(.12,.08,.12),std(0x1a1614,.9),Math.cos(k*1.3)*.18,.67,Math.sin(k*1.3)*.18)}
  else if(o.t==='well'){g.add(new THREE.Mesh(mk([[Cy(.5,.55,.7,14),0x8a8279,0,.35,0,1,1,1,0,0,0,.12]]),stoneMat));addM(g,new THREE.CircleGeometry(.4,14).rotateX(-Math.PI/2),std(0x102028,.1,.2),0,.6,0);
    g.add(new THREE.Mesh(mk([[Bx(.08,1.3,.08),0x4a3220,-.45,1,0],[Bx(.08,1.3,.08),0x4a3220,.45,1,0],[Cy(.05,.05,1,6),0x5a3e24,0,1.4,0,1,1,1,0,0,Math.PI/2]]),woodMat));addM(g,Co(.85,.55,4),roofMat,0,1.9,0).rotation.y=Math.PI/4;
    g.add(new THREE.Mesh(mk([[Cy(.012,.012,.35,5),0x2a2018,0,1.22,0],[Cy(.11,.09,.22,9),0x6a4a2e,0,.95,0],[Bx(.17,.03,.03),0x8a8279,0,1.07,0]]),woodMat))}
  else if(o.t==='fountain'){g.add(new THREE.Mesh(mk([[Cy(1.25,1.35,.5,20),0x9a9288,0,.25,0,1,1,1,0,0,0,.08],[Cy(.18,.25,1.3,10),0x9a9288,0,.9,0],[Cy(.55,.2,.2,16),0x9a9288,0,1.55,0]]),stoneMat));
    addM(g,new THREE.CircleGeometry(1.12,20).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:lin(0x2a5a6a),roughness:.05,metalness:.1,normalMap:waterN}),0,.42,0);u.jet=addM(g,Cy(.04,.12,.8,8),new THREE.MeshStandardMaterial({color:lin(0xd8f0ff),transparent:true,opacity:.55,roughness:.1}),0,1.95,0);u.anim=1}
  else if(o.t==='stall'){g.rotation.y=o.face||0;
    g.add(new THREE.Mesh(mk([[Bx(.09,2.05,.09),0x4a3424,-.85,1.02,-.55],[Bx(.09,2.05,.09),0x4a3424,.85,1.02,-.55],[Bx(.09,2.05,.09),0x4a3424,-.85,1.02,.55],[Bx(.09,2.05,.09),0x4a3424,.85,1.02,.55],[Bx(1.85,.85,.5),0x6a4a2c,0,.55,.42],[Bx(1.95,.07,.62),0x7a5a36,0,1.0,.42],[Bx(1.8,.06,.4),0x6a4a2c,0,.8,-.5],[Bx(.5,.45,.5),0x8a6a42,-.55,.22,.42],[Bx(.45,.4,.45),0x7a5c38,.6,.2,.45]]),woodMat));
    const cn=addM(g,Bx(2.05,.05,1.55),VC({map:stallTexture(o.home||'Hollowmere'),roughness:.9,side:THREE.DoubleSide}),0,2.14,0);cn.rotation.x=-.16;
    const goods=[0xc23a2a,0x7ab648,0xe08a2a,0x4a6ac2,0x8a4ac2];for(let k=0;k<5;k++)addM(g,Sp(.09,7,6),std(goods[k],.6),-.68+k*.34,1.13,.42)}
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
      g.add(new THREE.Mesh(mk([[Cy(1.95,2.05,.2,8),0x9a9288,0,.1,0,1,1,1,0,Math.PI/8,0,.04],[Cy(1.78,1.9,.2,8),0x8f887e,0,.3,0,1,1,1,0,Math.PI/8,0,.04],[Cy(1.62,1.7,.18,8),0x9a9288,0,.49,0,1,1,1,0,Math.PI/8,0,.04]]),stoneMat));
      g.add(new THREE.Mesh(mk([[Cy(1.5,1.58,.72,8),0x6a4a2c,0,.94,0,1,1,1,0,Math.PI/8,0,.03],[Cy(1.66,1.66,.08,8),0x7a5a36,0,1.34,0,1,1,1,0,Math.PI/8,0]]),woodMat));
      const grille=[];for(let k=0;k<8;k++){const a=k/8*Math.PI*2+Math.PI/8,ca=Math.cos(a),sa=Math.sin(a);
        for(const off of[-.26,0,.26])grille.push([Bx(.05,.48,.05),0xb89a50,ca*1.58-sa*off,1.62,sa*1.58+ca*off]);
        grille.push([Bx(.6,.06,.05),0xb89a50,ca*1.58,1.89,sa*1.58,1,1,1,0,Math.PI/2-a,0])}
      g.add(new THREE.Mesh(mk(grille),stdVC));
      const pil=[];for(let k=0;k<8;k++){const a=k/8*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);pil.push([Cy(.13,.16,2.5,8),0x9a9288,ca*1.72,1.83,sa*1.72,1,1,1,0,0,0,.04]);pil.push([Cy(.18,.18,.09,8),0xb89a50,ca*1.72,.95,sa*1.72]);pil.push([Cy(.18,.18,.09,8),0xb89a50,ca*1.72,2.72,sa*1.72])}
      g.add(new THREE.Mesh(mk(pil),stdVC));
      g.add(new THREE.Mesh(mk([[Co(2.95,1.1,8),0xa06a3a,0,3.6,0,1,1,1,0,Math.PI/8,0,.05],[Cy(1.65,1.75,.45,8),0x8a8279,0,4.35,0,1,1,1,0,Math.PI/8,0,.04],[Co(1.85,.9,8),0x8a5a34,0,5.0,0,1,1,1,0,Math.PI/8,0,.05]]),roofMat));
      addM(g,Sp(.11,10,8),metal(0xe8b04a),0,5.55,0);addM(g,Cy(.015,.04,.35,6),metal(0xe8b04a),0,5.78,0);
      const bt=bannerTexture(sg);for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
        const bp=new THREE.Mesh(new THREE.PlaneGeometry(.55,1.15),new THREE.MeshStandardMaterial({map:bt,transparent:true,side:THREE.DoubleSide,roughness:.9}));bp.geometry.translate(0,-.575,0);bp.position.set(ca*2.55,3.25,sa*2.55);bp.rotation.y=Math.PI/2-a;g.add(bp);BUILD.flags.push({m:bp,ph:k*1.7})}
      for(let k=0;k<4;k++){const a=k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);addM(g,Bx(.13,.17,.13),winMat,ca*2.5,2.92,sa*2.5)}
    }}
  else if(o.t==='brazier'){g.add(new THREE.Mesh(mk([[Cy(.3,.2,.35,8),0x55504a,0,.5,0,1,1,1,0,0,0,.08],[Cy(.42,.36,.18,8),0x6a655c,0,.75,0,1,1,1,0,0,0,.06],[Bx(.07,.4,.07),0x3a3630,-.2,.2,-.2],[Bx(.07,.4,.07),0x3a3630,.2,.2,-.2],[Bx(.07,.4,.07),0x3a3630,0,.2,.24]]),stoneMat));
    u.fl=[[0xff3a0a,.3,.8,6],[0xff8a1a,.21,.62,7],[0xffd060,.11,.42,9]].map(([c,r,h,k])=>addM(g,Co(r,h,8),new THREE.MeshBasicMaterial({color:lin(c).multiplyScalar(k),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),0,.85+h/2,0));u.anim=1;u.fire=1;
    BUILD.emitters.push([x+.5,1.6,y+.5,.35])}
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
  else if(o.t==='arch'){g.rotation.y=o.face||0;const sg=sigilOf(o.home||'Varnholt');
    g.add(new THREE.Mesh(mk([[Bx(.55,2.6,.55),0x9a9288,0,1.3,0,1,1,1,0,0,0,.07],[Bx(.7,.3,.7),0x8f887e,0,2.72,0],[Bx(.62,.34,2.5),0x9a9288,0,2.62,-1.0,1,1,1,0,0,0,.06],[Bx(.66,.14,2.54),0x7d766c,0,2.42,-1.0]]),stoneMat));
    const bp=new THREE.Mesh(new THREE.PlaneGeometry(.48,.62),new THREE.MeshStandardMaterial({map:bannerTexture(sg),transparent:true,side:THREE.DoubleSide,roughness:.9}));bp.geometry.translate(0,-.31,0);bp.position.set(0,2.55,-1.0);g.add(bp);BUILD.flags.push({m:bp,ph:x*.7+y*.3})}
  else if(o.t==='archpost'){g.add(new THREE.Mesh(mk([[Bx(.55,2.6,.55),0x9a9288,0,1.3,0,1,1,1,0,0,0,.07],[Bx(.7,.3,.7),0x8f887e,0,2.72,0]]),stoneMat))}
  else if(o.t==='flax'||o.t==='flaxx'){const sparse=o.t==='flaxx',stem=std(0x5a7a3a,.9),head=std(0x8aa8d8,.7),seed=std(0xc8a860,.8);
    for(let k=0;k<(sparse?5:16);k++){const a=hash(i,k,71)*6.28,r=hash(k,i,72)*.34,x=Math.cos(a)*r,z=Math.sin(a)*r,h=.55+hash(i,k,73)*.35;
      const st=addM(g,Cy(.008,.014,h,4),stem,x,h/2,z);st.rotation.z=(hash(k,i,74)-.5)*.25;st.rotation.x=(hash(i,k,75)-.5)*.25;
      if(!sparse)addM(g,Sp(.035,6,5),k%3?head:seed,x,h+.03,z)}}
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
  else if(o.t==='shrine'){const cols={fire:0xff6a20,water:0x3aa0e0,air:0xe8f2f8,earth:0x5a8a3a},c=cols[o.k]||0xffffff,stone=std(0x5c5852,.95);
    addM(g,Cy(.55,.68,.24,8),stone,0,.12,0);addM(g,Cy(.34,.46,.5,8),stone,0,.48,0);
    for(let k=0;k<4;k++){const a=k*Math.PI/2+.4,p=addM(g,Bx(.16,1.05,.16),stone,Math.cos(a)*.42,.72,Math.sin(a)*.42);p.rotation.z=Math.cos(a)*.12;p.rotation.x=-Math.sin(a)*.12}
    u.orb=addM(g,Ic(.24,1),glow(c,4.2),0,1.12,0);u.ring=addM(g,new THREE.TorusGeometry(.42,.02,6,32),glow(c,2.4),0,1.12,0);u.ring.rotation.x=Math.PI/2;u.anim=1;u.fire=1}
  shade(g,o.t!=='spot');g.traverse(c=>c.userData.i=i);return g}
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
const bakeCache=new Map(),metalVC=VC({roughness:.34,metalness:.82}),figMat=VC({roughness:.7});cutaway(metalVC);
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
/* a townsperson only turns their head, swings their arms and breathes, so the rest is one piece */
function compactFigure(f){const anchors=[f.g,f.head,...f.arms.map(a=>a.sh)],own=new Set(anchors);f.g.updateWorldMatrix(true,true);
  for(const a of anchors){const list=[],walk=o=>{for(const c of o.children){if(own.has(c))continue;if(c.isMesh&&c.visible&&!c.children.length&&c!==f.torso&&!f.pads.includes(c))list.push(c);else walk(c)}};walk(a);if(!list.length)continue;
    const inv=a.matrixWorld.clone().invert(),metals=list.filter(m=>m.material.metalness>.4),rest=list.filter(m=>m.material.metalness<=.4);
    for(const[set,mat]of[[rest,figMat],[metals,metalVC]]){if(!set.length)continue;const{geo}=mergeMeshes(set,0,0,inv,set.map(m=>m.material.color)),m=new THREE.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;m.userData.i=f.g.parent.userData.i;for(const old of set)old.parent.remove(old);a.add(m)}}}

/* ---------- chunks: built as they come into range, a slice a frame, and let go behind you ---------- */
/* these can change while you watch, so each keeps a group of its own */
const OWNT=new Set(['spot','fire','patch','flax','flaxx','hearth','npc']);
function addObject(ch,i,o,live){BUILD=ch;const m=makeObj(o,i);BUILD=null;const u=m.userData;
  for(const k of['fl','glow','jet','orb','ring','fish','rings'])if(u[k])for(const c of[].concat(u[k]))c.userData.dyn=true;
  for(const f of ch.flags)f.m.userData.dyn=true;
  if(u.fig){m.userData.i=i;compactFigure(u.fig)}
  else if(o.t==='patch')compact(m,false);
  else if(o.t!=='spot'){
    if(live||OWNT.has(o.t))compact(m);
    else{ /* its still parts go into the chunk's merged meshes; a box remembers where to tap it */
      m.updateMatrixWorld(true);ch.picks.push({i,box:new THREE.Box3().setFromObject(m)});ch.baked.add(i);ch.bake.push(m);
      let moving=false;m.traverse(c=>{if(c.isMesh&&c.userData.dyn)moving=true});if(!moving)return}}
  ch.objs.set(i,m);ch.g.add(m)}
function*chunkSteps(ch){
  buildTerrain(ch);yield;
  buildGrass(ch);yield;
  yield*buildScenery(ch);yield;
  for(const hi of houseBins.get(ch.key)||[]){houseCorners(ch,hi);houseRoof(ch,hi);houseForge(ch,hi);houseSign(ch,hi);houseBank(ch,hi);houseDoor(ch,hi);yield}
  for(const d of gateBins.get(ch.key)||[]){cityGate(ch,d);yield}
  for(const f of settFlags.get(ch.key)||[])settFlag(ch,f);
  const x1=Math.min(W,ch.ox+CH),z1=Math.min(H,ch.oz+CH);
  for(let y=ch.oz;y<z1;y++)for(let x=ch.ox;x<x1;x++){if(tl(x,y)!==12)continue;const hz=tl(x-1,y)===12||tl(x+1,y)===12,vt=tl(x,y-1)===12||tl(x,y+1)===12;if(hz&&vt){towerFlag(ch,x,y);yield}}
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
    inst:{},grass:null,terrain:null,glow:null,glowDue:true,far:false,up:false,windows:[],objs:new Map(),baked:new Set(),picks:[],bake:[],flags:[],doors:[],emitters:[],roofGroups:[],roofs:[],npcs:[],millers:[],patches:new Set()};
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
function freeTree(root){const inst=[];root.traverse(c=>{if(c.isInstancedMesh)inst.push(c);else if(c.isMesh&&!c.geometry.userData.src)c.geometry.dispose()});inst.forEach(dropInst)}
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
cv.addEventListener('webglcontextrestored',()=>{stream.clear();planX=-1e9;veil(true)});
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
  if(!NET.online&&++wakeN%6===0)monWake()}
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
let myLook=null,lookAsked=false;
function lookToFig(l){return{tunic:l.tunic,hair:l.hair,legs:0x3b3328,skin:l.skin,female:!!l.female,hairStyle:l.hairStyle,bald:l.hairStyle===3,beard:l.beard?l.hair:0}}
function setMyFigure(fp){const nf=figure(fp);nf.g.position.copy(pl.g.position);nf.g.rotation.copy(pl.g.rotation);scene.remove(pl.g);pl=nf;scene.add(pl.g);hand=pl.arms[1].el;for(const k in handTools){hand.add(handTools[k]);handTools[k].position.set(0,handGripY,.01)}gearKey='';updateGear()}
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
function remoteAdd(id,name,x,y,lk,cl){if(remotes.has(id))return;const f=figure(lk?lookToFig(lk):{tunic:RLOOK[id%RLOOK.length],hair:[0x3a2416,0x1a1410,0xb08a50,0x6a4a2a][id%4],legs:0x3b3328,skin:[0xe0b090,0xc98d6c,0x9a6a48,0xf0c8a8][id%4]});scene.add(f.g);const r={id,name,x,y,px:x,py:y,f,rot:0,look:lk||null,clvl:cl||3};f.g.userData.rp=r;remotes.set(id,r)}
function remoteGone(id){const r=remotes.get(id);if(r){scene.remove(r.f.g);remotes.delete(id)}}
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
function toolMesh(parts){const g=new THREE.Group();for(const[geo,mat,x,y,z,rx]of parts){const m=addM(g,geo,mat,x,y,z);if(rx)m.rotation.x=rx}g.position.set(0,handGripY,.01);g.rotation.x=Math.PI/2;g.visible=false;shade(g);hand.add(g);return g}
const haft=std(0x6a4a2c,.7),steel=metal(0x9aa0a8);
const handTools={hatchet:toolMesh([[Cy(.016,.02,.62,6),haft,0,.22,0],[Bx(.025,.16,.2),steel,0,.47,.08]]),pick:toolMesh([[Cy(.016,.02,.62,6),haft,0,.22,0],[Co(.03,.26,6),steel,0,.5,.12,Math.PI/2],[Co(.03,.26,6),steel,0,.5,-.12,-Math.PI/2]]),rod:toolMesh([[Cy(.008,.018,1.5,6),haft,0,.6,0]])};
let wMesh=null,gearKey='',gearMeshes=[];
const EL_COL={fire:0xff6a20,water:0x3aa0e0,air:0xe8f2f8,earth:0x5a8a3a};
/* The OSRS treatment for armour (John asked for OSRS quality, looked up
   2026-12-22): no textures at all — flat colours, flat-shaded facets, and the
   shading done the way Jagex's artists do it, by painting the parts in tones
   of the set colour (light top plates, dark undersides) on clean box-modelled
   silhouettes. tone: -1 dark shade, +1 highlight. */
function gearMat(look,trim=false,tone=0){
  const m=matOf(look),c=hex(trim&&m.trim?m.trim:m.colour);
  const metalness=look?.family==='metal'?.3:look?.family==='wood'?.05:0;
  const roughness=look?.family==='metal'?.58:look?.family==='fabric'?.95:.8;
  const o={flatShading:true};
  if(m.glow&&!trim){o.emissive=lin(hex(m.glow));o.emissiveIntensity=look.tier>=8?.7:.45}
  const mt=std(c,roughness,metalness,o);
  if(tone)mt.color.multiplyScalar(tone<0?.48:1.15);
  return mt;
}
function weaponModel(k){
  const d=ensureItem(k),look=d.look,piece=look?.piece||d.wt||'sword';
  const em=k==='ember_blade';
  const bm=em?new THREE.MeshStandardMaterial({color:lin(0x3a1a10),emissive:lin(0xff6a1a),emissiveIntensity:2.2,metalness:.6,roughness:.4}):look?gearMat(look):metal(d.c);
  const tm=look?gearMat(look,true):metal(0xb89a50),hd=std(0x3a2a1a,.6,.2),gr=std(0x2a1a10,.7),gold=metal(0xb89a50);
  const tier=look?.tier||1,sc=1+(tier-1)*.018;
  let g;
  switch(piece){
    case'dagger':g=toolMesh([[Bx(.04,.32,.012),bm,0,.26,0],[Co(.02,.08,4),bm,0,.46,0],[Bx(.13,.03,.04),tm,0,.08,0],[Cy(.016,.016,.12,6),gr,0,0,0],[Sp(.02,8,6),tm,0,-.07,0]]);break;
    case'shortsword':g=toolMesh([[Bx(.045,.62,.012),bm,0,.4,0],[Co(.023,.09,4),bm,0,.75,0],[Bx(.17,.035,.045),tm,0,.07,0],[Cy(.018,.018,.14,6),gr,0,-.02,0],[Sp(.026,8,6),tm,0,-.11,0]]);break;
    case'longsword':g=toolMesh([[Bx(.05,.86,.014),bm,0,.52,0],[Co(.025,.11,4),bm,0,1,0],[Bx(.22,.04,.05),tm,0,.07,0],[Cy(.019,.019,.18,6),gr,0,-.04,0],[Sp(.03,8,6),tm,0,-.15,0]]);break;
    case'twohander':g=toolMesh([[Bx(.065,1.08,.018),bm,0,.64,0],[Co(.033,.14,4),bm,0,1.24,0],[Bx(.3,.045,.06),tm,0,.08,0],[Cy(.022,.022,.3,6),gr,0,-.08,0],[Sp(.038,8,6),tm,0,-.25,0]]);break;
    case'battleaxe':case'axe':g=toolMesh([[Cy(.022,.027,1.05,6),haft,0,.32,0],[Bx(.02,.34,.3),bm,0,.78,.14],[Bx(.02,.34,.24),bm,0,.78,-.12],[Sp(.04,8,6),tm,0,.88,0],[Cy(.03,.03,.08,6),tm,0,-.18,0]]);break;
    case'mace':g=toolMesh([[Cy(.02,.024,.66,6),haft,0,.24,0],[Ic(.095,1),bm,0,.62,0],...Array.from({length:8},(_,i)=>{const a=i*.785;return[Co(.026,.09,4),bm,Math.cos(a)*.095,.62,Math.sin(a)*.095]}),[Sp(.028,8,6),tm,0,-.12,0]]);break;
    case'spear':g=toolMesh([[Cy(.016,.02,1.75,6),haft,0,.55,0],[Co(.04,.26,4),bm,0,1.55,0],[Cy(.026,.026,.05,6),gold,0,1.4,0]]);break;
    case'shortbow':case'longbow':{
      const r=piece==='longbow'?.62:.48,arc=2.25;
      const bow=new THREE.TorusGeometry(r,.022,7,28,arc);bow.rotateZ(Math.PI/2-arc/2);
      const y1=r*Math.cos(arc/2),x1=r*Math.sin(arc/2);
      const string=new THREE.CylinderGeometry(.004,.004,x1*2,4);string.rotateZ(Math.PI/2);
      const arrow=new THREE.CylinderGeometry(.006,.006,.72,5);arrow.rotateZ(Math.PI/2);
      g=toolMesh([[bow,bm,0,.28,0],[string,std(0xe8e2d0,.8),0,.28+y1,0],[arrow,std(0x8a6a44,.8),0,.28+y1+.02,0],
        [Co(.025,.07,4),tm,.39,.28+y1+.02,0],[Bx(.07,.035,.01),std(0xe8e2d0,.8),-.36,.28+y1+.02,0],
        [Cy(.03,.03,.14,6),gr,0,.28+r,0]]);
      break}
    case'crossbow':{
      const arc=2.0,bow=new THREE.TorusGeometry(.42,.02,7,24,arc);bow.rotateZ(Math.PI/2-arc/2);
      const string=new THREE.CylinderGeometry(.004,.004,.7,4);string.rotateZ(Math.PI/2);
      g=toolMesh([[Bx(.07,.82,.05),bm,0,.3,0],[bow,tm,0,.48,0],[string,std(0xe8e2d0,.8),0,.48+.42*Math.cos(arc/2),0],
        [Cy(.008,.008,.58,5),std(0x8a6a44,.8),0,.52,.045],[Co(.025,.07,4),tm,0,.84,.045],[Bx(.12,.05,.08),gr,0,-.08,0]]);
      break}
    default:{
      if(piece.startsWith('staff')){
        const el=piece.split('_')[1],parts=[[Cy(.02,.028,1.35,7),bm,0,.42,0],[Cy(.034,.034,.07,7),tm,0,.08,0],[Cy(.03,.03,.05,7),tm,0,-.22,0]];
        for(const sx of[-1,1]){const pr=Co(.028,.24,5);pr.rotateZ(sx*.42);parts.push([pr,bm,sx*.07,1.12,0])}
        parts.push([Co(.032,.28,5),bm,0,1.18,0]);
        if(el)parts.push([Sp(.085,14,10),glow(EL_COL[el],3.6),0,1.16,0]);
        g=toolMesh(parts);
      }else g=toolMesh([[Bx(.045,.78,.012),bm,0,.47,0],[Co(.023,.1,4),bm,0,.91,0],[Bx(.2,.035,.05),hd,0,.06,0],[Cy(.018,.018,.15,6),gr,0,-.03,0],[Sp(.028,8,6),gold,0,-.12,0]]);
    }
  }
  g.scale.setScalar(sc);return g;
}
function headModel(k){
  const d=ensureItem(k),look=d.look,g=new THREE.Group();
  const m=look?gearMat(look):metal(d.c),tm=look?gearMat(look,true):metal(0xb89a50),dark=std(0x100c0a,.5);
  const add=(geo,mat,x,y,z)=>addM(g,geo,mat,x,y,z);
  if(look?.family==='fabric'&&!look.heavy){
    add(Cy(.23,.24,.025,20),m,0,1.72,0);
    const cone=add(Co(.13,.42,16),m,.015,1.94,-.01);cone.rotation.z=-.16;
    add(Cy(.135,.14,.045,16),tm,0,1.76,0);
    if(look.tier>=6)add(Ic(.035,0),glow(0x9fd8ff,2.6),0,1.79,.13);
  }else{
    const heavy=!!look?.heavy;
    const dome=add(new THREE.SphereGeometry(.128,11,8,0,Math.PI*2,0,Math.PI*(heavy?.72:.56)),m,0,1.675,0);
    dome.scale.set(1,heavy?1.08:1,1.04);
    const rim=add(new THREE.TorusGeometry(.124,.013,6,22),tm,0,heavy?1.66:1.7,0);rim.rotation.x=Math.PI/2;
    add(Bx(.028,heavy?.16:.1,.022),tm,0,heavy?1.6:1.63,.122);
    if(heavy){
      add(Bx(.16,.032,.02),dark,0,1.665,.124);
      add(Bx(.09,.018,.018),dark,0,1.6,.126);
      for(const sx of[-1,1])add(Bx(.045,.17,.09),m,sx*.105,1.58,.035);
      add(Bx(.035,.09,.16),tm,0,1.82,-.01);
    }else if(look?.family==='hide'){
      add(Bx(.17,.24,.035),m,0,1.56,-.105);
      for(const sx of[-1,1])add(Bx(.035,.18,.08),m,sx*.11,1.58,-.015);
    }else{
      for(const sx of[-1,1])add(Bx(.035,.13,.07),m,sx*.11,1.61,.02);
    }
    if(look?.tier>=8)add(Ic(.032,0),glow(0x3fe0e0,3),0,1.78,.1);
  }
  shade(g);return g;
}
function offhandModel(k){
  const d=ensureItem(k),look=d.look,g=new THREE.Group();
  const m=look?gearMat(look):metal(d.c),tm=look?gearMat(look,true):metal(0xb89a50);
  const add=(geo,mat,x,y,z)=>addM(g,geo,mat,x,y,z);
  if(look?.family==='fabric'&&!look.heavy){
    add(Bx(.2,.27,.055),m,0,0,0);add(Bx(.17,.24,.062),std(0xe8e0c8,.95),.012,0,0);
    add(Bx(.025,.27,.07),tm,-.1,0,0);const gem=add(Ic(.04,0),tm,.02,.02,-.045);gem.scale.z=.45;
  }else if(look?.family==='fabric'&&look.heavy){
    const disc=add(Cy(.24,.24,.04,24),m,0,0,0);disc.rotation.z=Math.PI/2;
    const ring=add(new THREE.TorusGeometry(.17,.018,6,28),tm,-.028,0,0);ring.rotation.y=Math.PI/2;
    const dia=add(Ic(.075,0),tm,-.04,0,0);dia.scale.set(.45,1.25,.8);
  }else if(!look?.heavy&&look?.family==='metal'){
    const shape=new THREE.Shape();
    shape.moveTo(0,.27);shape.lineTo(.2,.19);shape.quadraticCurveTo(.215,-.04,0,-.3);shape.quadraticCurveTo(-.215,-.04,-.2,.19);shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:true,bevelThickness:.01,bevelSize:.01,bevelSegments:1});
    geo.rotateY(Math.PI/2);geo.translate(-.02,0,0);
    add(geo,m,0,0,0);
    add(Bx(.022,.46,.03),tm,-.04,0,0);add(Bx(.022,.03,.34),tm,-.04,.125,0);
    const boss=add(Ic(.055,0),tm,-.048,.015,0);boss.scale.x=.55;
  }else if(!look?.heavy){
    const disc=add(Cy(.27,.27,.045,22),m,0,0,0);disc.rotation.z=Math.PI/2;
    const rim=add(new THREE.TorusGeometry(.27,.02,6,26),tm,0,0,0);rim.rotation.y=Math.PI/2;
    const boss=add(Sp(.065,12,8),tm,-.035,0,0);boss.scale.x=.65;
    for(let i=0;i<6;i++){const a=i*Math.PI/3;add(Sp(.018,6,5),tm,-.028,Math.cos(a)*.18,Math.sin(a)*.18)}
  }else{
    const shape=new THREE.Shape();
    shape.moveTo(0,.34);shape.lineTo(.25,.24);shape.quadraticCurveTo(.27,-.05,0,-.38);shape.quadraticCurveTo(-.27,-.05,-.25,.24);shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:1});
    geo.rotateY(Math.PI/2);geo.translate(-.022,0,0);
    add(geo,m,0,0,0);
    add(Bx(.025,.58,.035),tm,-.045,0,0);add(Bx(.025,.035,.42),tm,-.045,.16,0);
    const boss=add(Ic(.07,0),tm,-.055,.02,0);boss.scale.x=.55;
    for(const[ry,rz]of[[.22,.13],[.22,-.13],[-.18,.09],[-.18,-.09]])add(Ic(.015,0),gearMat(look,false,-1),-.06,ry,rz);
  }
  g.position.set(-.08,-.18,.03);shade(g);return g;
}
function backModel(k){
  const d=ensureItem(k),look=d.look,g=new THREE.Group();
  const m=look?gearMat(look):std(hex(d.c),.9),tm=look?gearMat(look,true):metal(0xb89a50);
  const add=(geo,mat,x,y,z)=>addM(g,geo,mat,x,y,z);
  if(look?.family==='hide'&&!look.heavy){
    const q=add(Cy(.075,.09,.52,10),m,.1,1.12,-.2);q.rotation.z=.42;q.rotation.x=-.12;
    add(Cy(.082,.082,.045,10),tm,.205,1.35,-.23).rotation.z=.42;
    for(let i=0;i<4;i++){const a=add(Cy(.006,.006,.34,4),std(0x8a6a44,.8),.18+i*.025,1.48,-.24+i*.012);a.rotation.z=.42;
      add(Bx(.035,.07,.01),std(0xe8e2d0,.9),.11+i*.025,1.62,-.24+i*.012)}
    const strap=add(Bx(.035,.62,.018),std(0x4a3220,.8),0,1.18,-.17);strap.rotation.z=.65;
  }else{
    const heavy=!!look?.heavy,w=heavy?.34:.27,len=heavy?.98:.82;
    const shape=new THREE.Shape();shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(w*.62,-len);shape.lineTo(0,-len+.09);shape.lineTo(-w*.62,-len);shape.closePath();
    const cape=add(new THREE.ShapeGeometry(shape),new THREE.MeshStandardMaterial({color:m.color,roughness:m.roughness,metalness:m.metalness,emissive:m.emissive,emissiveIntensity:m.emissiveIntensity,side:THREE.DoubleSide}),0,1.48,-.17);
    cape.rotation.x=.1;
    add(Bx(w,.045,.025),tm,0,1.48,-.165);
    if(heavy)for(const sx of[-1,1])add(Sp(.035,8,6),tm,sx*.17,1.46,-.1);
  }
  shade(g);return g;
}

function updateGear(){
  const key=S.eq8.map(k=>k||'').join('|');if(key===gearKey)return;gearKey=key;
  for(const m of gearMeshes)m.parent&&m.parent.remove(m);gearMeshes=[];wMesh=null;
  const put=(mesh,parent)=>{parent.add(mesh);gearMeshes.push(mesh);return mesh};
  if(S.eq8[0]){wMesh=weaponModel(S.eq8[0]);wMesh.visible=true;gearMeshes.push(wMesh)}
  if(S.eq8[1])put(headModel(S.eq8[1]),pl.g);
  if(S.eq8[6])put(offhandModel(S.eq8[6]),pl.arms[0].el);
  if(S.eq8[7])put(backModel(S.eq8[7]),pl.g);
  if(S.eq8[4]){
    const look=ensureItem(S.eq8[4]).look,m=look?gearMat(look):metal(0x888888),tm=look?gearMat(look,true):metal(0xb89a50);
    for(const arm of pl.arms){const g=new THREE.Group();
      addM(g,Cy(.055,.047,.2,10),m,0,-.19,0);addM(g,Cy(.06,.06,.035,10),tm,0,-.1,0);
      addM(g,Bx(.075,.11,.045),m,0,-.32,.01);shade(g);put(g,arm.el)}
  }
  const body=S.eq8[2]&&ensureItem(S.eq8[2]),legs=S.eq8[3]&&ensureItem(S.eq8[3]),feet=S.eq8[5]&&ensureItem(S.eq8[5]);
  pl.cloth.color.copy(lin(body?hex(body.c):pl.base));
  pl.cloth.metalness=body?.look?.family==='metal'?.72:0;
  pl.cloth.roughness=body?.look?.family==='metal'?.4:body?.look?.family==='fabric'?.94:.86;
  pl.cloth.emissive.copy(lin(0x000000));pl.cloth.emissiveIntensity=0;
  if(body?.look){const mm=matOf(body.look);if(mm.glow){pl.cloth.emissive.copy(lin(hex(mm.glow)));pl.cloth.emissiveIntensity=.28}}
  pl.cloth.flatShading=!!body;pl.cloth.needsUpdate=true;
  pl.pads.forEach(p=>{p.visible=!!body?.look?.heavy&&body.look.family!=='metal';if(body&&p.visible)p.material=gearMat(body.look)});
  const gm=(geo,mat,x,y,z,par)=>{const ms=new THREE.Mesh(geo,mat);ms.position.set(x,y,z);shade(ms);put(ms,par);return ms};
  if(body&&(body.look?.heavy||body.look?.family==='metal')){
    const L=body.look;
    const prof=(S.look?.female?[[.152,0],[.172,.05],[.14,.18],[.128,.28],[.15,.38],[.185,.47],[.2,.54],[.185,.6],[.125,.645],[.07,.665]]:[[.15,0],[.168,.05],[.152,.16],[.148,.26],[.168,.36],[.2,.46],[.214,.54],[.196,.6],[.14,.645],[.07,.665]]).map(p=>new THREE.Vector2(p[0]+.014,p[1]));
    const shell=new THREE.Mesh(new THREE.LatheGeometry(prof,L.heavy?8:12),gearMat(L, false, L.family==='metal'&&!L.heavy?-1:0));shell.position.y=.855;shell.scale.z=.64;shade(shell);put(shell,pl.g);
    if(L.family==='metal'){const fp=gm(Bx(.35,.3,.05),gearMat(L,false,1),0,1.36,.112,pl.g);fp.rotation.x=-.05;
      const rm=gearMat(L,false,-1);for(const[rx,ry]of[[-.13,.11],[.13,.11],[-.13,-.11],[.13,-.11]])gm(Bx(.02,.02,.016),rm,rx,1.36+ry,.14,pl.g)}
    const gor=gm(Cy(.082,.088,.045,8),gearMat(L,true),0,1.5,0,pl.g);gor.scale.z=.72;
    const wb=gm(Cy(.18,.188,.05,12),gearMat(L,true),0,.935,0,pl.g);wb.scale.z=.66;
    if(L.heavy){const tm2=gearMat(L,false,-1);
      const tf=gm(Bx(.17,.17,.04),tm2,0,.845,.148,pl.g);tf.rotation.x=.16;
      for(const sd of[-1,1]){const ts=gm(Bx(.04,.17,.2),tm2,sd*.163,.845,.02,pl.g);ts.rotation.x=.1;ts.rotation.z=sd*.1}
      if(L.family==='metal'){for(const sd of[-1,1]){gm(Bx(.19,.09,.23),gearMat(L,false,-1),sd*.252,1.445,0,pl.g).rotation.z=sd*.14;
        gm(Bx(.215,.1,.255),gearMat(L,false,1),sd*.248,1.515,0,pl.g).rotation.z=sd*.2;
        for(const dz of[-.06,.06])gm(Bx(.022,.022,.022),gearMat(L,false,-1),sd*.248,1.572,dz,pl.g)}}
    }
    if(L.tier>=5){const em=gm(Bx(.085,.085,.03),gearMat(L,true),0,1.335,.138,pl.g);em.rotation.z=Math.PI/4;em.rotation.x=-.05}
    if(L.tier>=7)gm(Ic(.02,0),gearMat(L,true),0,1.335,.152,pl.g);
    if(L.family==='hide'){gm(Bx(.31,.05,.03),gearMat(L,false,-1),0,1.31,.147,pl.g);
      gm(Bx(.07,.07,.04),gearMat(L,true),0,1.31,.15,pl.g)}
    if(L.family==='fabric'){const sh=gm(Bx(.35,.07,.03),gearMat(L,false,-1),0,1.02,.145,pl.g);sh.rotation.z=.06}
  }
  if(legs&&(legs.look?.heavy||legs.look?.family==='metal'))for(const L of pl.legs){
    gm(Bx(.175,.42,.2),gearMat(legs.look),0,-.22,0,L.hip);
    gm(Bx(.15,.38,.17),gearMat(legs.look,false,-1),0,-.2,.005,L.knee);
    const kc=gm(Cy(.095,.095,.055,8),gearMat(legs.look,true),0,0,.055,L.knee);kc.rotation.x=Math.PI/2;
    if(legs.look.family==='metal')for(const sy of[-.1,-.3])gm(Bx(.158,.032,.178),gearMat(legs.look,false,-1),0,sy,.005,L.knee);
    if(legs.look.heavy){gm(Bx(.3,.15,.04),gearMat(legs.look,false,-1),0,-.04,.135,L.hip).rotation.x=.14;
      for(const sd of[-1,1])gm(Bx(.04,.15,.24),gearMat(legs.look,false,-1),sd*.145,-.04,0,L.hip).rotation.z=sd*.1}
  }
  if(feet&&(feet.look?.heavy||feet.look?.family==='metal'))for(const L of pl.legs){
    gm(Bx(.145,.21,.165),gearMat(feet.look),0,-.325,0,L.knee);
    gm(Bx(.135,.075,.26),gearMat(feet.look,false,-1),0,-.452,.05,L.knee);
  }
  pl.pants.color.copy(lin(legs?hex(legs.c):0x3b3328));
  pl.pants.metalness=legs?.look?.family==='metal'?.65:0;pl.pants.roughness=legs?.look?.family==='metal'?.45:.9;
  pl.pants.flatShading=!!legs;pl.pants.needsUpdate=true;
  pl.boot.color.copy(lin(feet?hex(feet.c):0x2a1f17));
  pl.boot.metalness=feet?.look?.family==='metal'?.7:.05;pl.boot.roughness=feet?.look?.family==='metal'?.4:.55;
  pl.boot.flatShading=!!feet;pl.boot.needsUpdate=true;
}

/* monsters */
function monModel(m){const k=m.k,g=new THREE.Group(),r={g};
  const M=(geo,mat,x,y,z,par=g)=>{const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);par.add(o);return o};
  const Pv=(x,y,z,par=g)=>{const p=new THREE.Group();p.position.set(x,y,z);par.add(p);return p};
  const F=(c,rr=.92,o={})=>std(c,rr,0,Object.assign({flatShading:true},o));
  const SH=(c,f)=>{const rr=Math.min(255,((c>>16)&255)*f)|0,gg=Math.min(255,((c>>8)&255)*f)|0,bb=Math.min(255,(c&255)*f)|0;return(rr<<16)|(gg<<8)|bb};
  const BONE=F(0xd8cfb8,.6),DARK=F(0x14100c,.5);
  if(k==='mudling'){const b=Pv(0,0,0);r.body=b;const mud=F(0x4a3421,.34),mudD=F(0x2e2013,.4),stn=F(0x6a655c,.95);
    M(disp(Sp(.38,18,13),3,.15,m.sx),mud,0,.3,0,b).scale.set(1,.78,1);
    M(disp(Sp(.3,14,10),4,.12,m.sx+2),mudD,0,.16,.06,b).scale.set(1.05,.6,1.05);
    for(let i=0;i<5;i++)M(Sp(.06+hash(i,m.sx)*.05,7,5),mudD,Math.cos(i*1.3)*.36,.05,Math.sin(i*1.3)*.36,b);
    M(Ic(.07,0),stn,.2,.42,.18,b);M(Ic(.05,0),stn,-.26,.3,.14,b);M(Cy(.012,.02,.22,5),BONE,.12,.5,-.1,b).rotation.z=.7;
    for(const s of[-1,1])M(Sp(.03,7,5),glow(0xffb84a,2),s*.11,.42,.31,b);
    M(Bx(.17,.03,.02),DARK,0,.3,.35,b);for(const s of[-1,1]){const t=M(Co(.016,.05,4),BONE,s*.05,.265,.35,b);t.rotation.x=Math.PI}}
  else if(k==='thornwolf'||k==='duskbear'){const bear=k==='duskbear',base=bear?0x4a3826:0x68727b,fur=F(base,.96),furD=F(SH(base,.55),.96),pale=F(SH(base,1.25),.95),blk=F(0x14161a,.45);
    if(bear)g.scale.set(1.55,1.45,1.35);
    M(Sp(.22,13,10),fur,0,.64,-.05).scale.set(1,.95,2.1);M(Sp(.21,12,9),fur,0,.66,.32).scale.set(1.08,1.12,1);M(Sp(.2,11,8),furD,0,.52,-.02).scale.set(.92,.62,1.9);
    M(Sp(.19,11,8),furD,0,.76,-.06).scale.set(.72,.5,1.9);
    if(!bear){for(let i=0;i<7;i++){const rf=M(Co(.03,.16,5),furD,(hash(i,7)-.5)*.1,.86,.3-i*.15);rf.rotation.x=-.5}}
    else M(Sp(.21,11,8),fur,0,.84,.14).scale.set(1.12,.72,1.25);
    const hd=Pv(0,.84,.52);r.head=hd;M(Sp(.13,12,9),fur,0,0,.04,hd).scale.set(1,.92,1.2);
    M(Cy(.045,.078,.26,8),pale,0,-.035,.25,hd).rotation.x=Math.PI/2;M(Sp(.03,7,5),blk,0,-.015,.39,hd);
    M(Bx(.11,.035,.2),furD,0,-.1,.26,hd);
    for(const s of[-1,1]){const fn=M(Co(.014,.055,4),BONE,s*.032,-.075,.36,hd);fn.rotation.x=Math.PI;
      M(Co(.04,bear?.09:.14,4),furD,s*.075,.13,-.01,hd).rotation.z=s*.15;
      M(Sp(.017,6,5),bear?blk:glow(0xffa030,2),s*.056,.03,.15,hd)}
    if(!bear)for(const s of[-1,1])M(Co(.011,.04,4),BONE,s*.055,-.045,.37,hd).rotation.x=Math.PI;
    r.legs=[[-.12,.32],[.12,.32],[-.12,-.4],[.12,-.4]].map(([x,z])=>{const hp=Pv(x,.6,z);M(Cy(.056,.046,.31,7),fur,0,-.155,0,hp);const kn=Pv(0,-.31,0,hp);M(Cy(.041,.033,.29,7),furD,0,-.145,0,kn);M(Sp(.046,7,5),furD,0,-.29,.02,kn).scale.set(1,.6,1.3);
      if(z>0)for(let c2=0;c2<3;c2++){const cl=M(Co(.008,.035,4),blk,(c2-1)*.022,-.315,.075,kn);cl.rotation.x=1.25}return hp});
    const tp=Pv(0,.72,-.55);M(Cy(.062,.02,.55,7),furD,0,-.25,0,tp);tp.rotation.x=.7;r.tail=tp}
  else if(k==='grub'){const fl=F(0x77683f,.5),flD=F(0x57502f,.55),hdM=F(0x3d3826,.45);r.segs=[];
    for(let i=0;i<6;i++){const s=Pv(0,0,.32-i*.17);M(Sp(.2-i*.018,12,9),i%2?flD:fl,0,.19-i*.012,0,s).scale.set(1,.92,1);
      if(i)M(new THREE.TorusGeometry(.185-i*.018,.013,5,14),flD,0,.19-i*.012,.02,s).rotation.x=.35;
      if(i>0&&i<5)for(const sx of[-1,1]){const br=M(Co(.008,.05,4),hdM,sx*.16,.3-i*.012,.02,s);br.rotation.z=sx*.5}
      r.segs.push(s)}
    M(Sp(.145,12,9),hdM,0,.2,.48).scale.set(1,.95,1.05);
    for(const s of[-1,1]){const md=M(Co(.024,.13,5),hdM,s*.07,.12,.57);md.rotation.x=1.15;md.rotation.z=s*.3;M(Sp(.015,6,5),F(0x0a0a0a,.25),s*.07,.27,.56)}}
  else if(k==='sheep'||k==='boar'||k==='basilisk'||k==='shadow_stalker'||k==='void_beast'){
    const conf={
      sheep:{s:.82,body:0xb5aea0,dark:0x4a3c34,eye:0x181818,leg:.34,neck:.62},
      boar:{s:.95,body:0x5f4230,dark:0x33241a,eye:0x181818,leg:.38,neck:.66},
      basilisk:{s:1.08,body:0x2f6e68,dark:0x1a403e,eye:0xffc84a,leg:.34,neck:.58},
      shadow_stalker:{s:1.12,body:0x2c2539,dark:0x151020,eye:0xb48aff,leg:.52,neck:.78},
      void_beast:{s:1.45,body:0x232a3d,dark:0x11151f,eye:0x3fe0e0,leg:.58,neck:.86},
    }[k];
    g.scale.setScalar(conf.s);
    const fur=F(conf.body,k==='sheep'?.98:.88),furL=F(SH(conf.body,1.22),.9),dark=F(conf.dark,.92),blk=F(0x111111,.4);
    M(Sp(.24,13,10),fur,0,.62,-.04).scale.set(1,.95,k==='basilisk'?2.35:2.05);
    M(Sp(.22,12,9),fur,0,.64,.3).scale.set(1.05,1.05,1);
    M(Sp(.21,11,8),dark,0,.5,-.02).scale.set(.94,.6,1.85);
    if(k==='sheep'){for(let i=0;i<13;i++){const a=i*2.4;M(Ic(.1+hash(i,3)*.04,0),i%3?fur:furL,Math.cos(a)*.16,.7+hash(i,4)*.15,-.36+i*.056).scale.set(1,.72,1)}}
    if(k==='boar')for(let i=0;i<8;i++){const br=M(Co(.02,.13,4),dark,(hash(i,5)-.5)*.05,.86,.34-i*.11);br.rotation.x=-.55}
    if(k==='basilisk'||k==='void_beast')for(let i=0;i<7;i++){const sp=M(Co(.042,.19,4),k==='void_beast'?glow(0x3fe0e0,1.7):dark,0,.86,-.48+i*.16);sp.rotation.x=-.35}
    if(k==='shadow_stalker')for(let i=0;i<5;i++){const sp=M(Co(.032,.17,4),dark,0,.88,.22-i*.16);sp.rotation.x=-.5}
    const hd=Pv(0,conf.neck,.52);r.head=hd;
    M(Sp(.14,12,9),k==='sheep'?dark:fur,0,0,.04,hd).scale.set(.95,.92,1.2);
    if(k==='boar'){M(Cy(.072,.092,.19,9),dark,0,-.04,.22,hd).rotation.x=Math.PI/2;M(Sp(.055,8,6),F(0x241812,.5),0,-.045,.315,hd).scale.set(1.1,.7,.5);
      for(const sx of[-1,1]){const t=M(Co(.024,.17,4),BONE,sx*.095,-.075,.23,hd);t.rotation.x=-.55;t.rotation.z=sx*.4}}
    else if(k==='basilisk'){M(Cy(.035,.078,.3,8),dark,0,-.03,.25,hd).rotation.x=Math.PI/2;M(Bx(.09,.03,.2),dark,0,-.095,.27,hd);
      for(const sx of[-1,1]){M(Co(.028,.15,4),dark,sx*.08,.14,-.02,hd).rotation.z=sx*.35;const fn=M(Co(.012,.05,4),BONE,sx*.03,-.09,.38,hd);fn.rotation.x=Math.PI}
      const tongue=M(Bx(.022,.01,.19),F(0x8e2438,.55),0,-.07,.42,hd);tongue.rotation.x=.08}
    else M(Cy(.04,.07,.22,8),dark,0,-.035,.23,hd).rotation.x=Math.PI/2;
    if(k==='sheep')M(Bx(.1,.03,.16),dark,0,-.09,.24,hd);
    for(const sx of[-1,1]){
      if(k==='sheep'){const ear=M(Sp(.055,7,5),dark,sx*.14,.06,-.01,hd);ear.scale.set(1.25,.45,.7);ear.rotation.z=sx*.5}
      else{const er=M(Co(.042,k==='shadow_stalker'?.19:.12,4),dark,sx*.075,.14,-.01,hd);er.rotation.z=sx*.18}
      M(Sp(.018,6,5),k==='sheep'||k==='boar'?blk:glow(conf.eye,2.1),sx*.06,.035,.155,hd);
    }
    r.legs=[[-.12,.3],[.12,.3],[-.12,-.38],[.12,-.38]].map(([x,z])=>{const hp=Pv(x,.58,z);
      M(Cy(.056,.046,conf.leg*.55,7),fur,0,-conf.leg*.27,0,hp);
      const kn=Pv(0,-conf.leg*.55,0,hp);M(Cy(.041,.033,conf.leg*.5,7),dark,0,-conf.leg*.25,0,kn);
      M(Sp(.046,7,5),dark,0,-conf.leg*.5,.02,kn).scale.set(1,.6,1.3);
      if(k==='basilisk'||k==='shadow_stalker'||k==='void_beast')for(let c2=0;c2<3;c2++){const cl=M(Co(.007,.03,4),blk,(c2-1)*.02,-conf.leg*.5-.02,.06,kn);cl.rotation.x=1.2}return hp});
    const tp=Pv(0,.7,-.55);r.tail=tp;
    if(k==='basilisk'||k==='void_beast'||k==='shadow_stalker'){const t=M(Cy(.02,.068,.85,7),dark,0,-.18,-.3,tp);t.rotation.x=1.15;
      if(k!=='shadow_stalker')M(Co(.058,.19,4),k==='void_beast'?glow(0x3fe0e0,1.7):dark,0,-.34,-.72,tp).rotation.x=-1.2}
    else{M(Cy(.046,.018,.42,7),dark,0,-.2,0,tp);tp.rotation.x=.65}
    if(k==='void_beast')for(let i=0;i<5;i++){const c=M(Bx(.014,.17,.014),glow(0x3fe0e0,2.2),(hash(i,8)-.5)*.28,.66+(hash(i,9)-.5)*.22,.16-i*.13);c.rotation.z=(hash(i,10)-.5)*1.4}
  }
  else if(k==='weavespider'){
    const body=F(0x2a2132,.62),dark=F(0x16111e,.7),pale=F(0x8a7f96,.6);
    M(Sp(.34,14,10),body,0,.55,-.28).scale.set(1,.88,1.25);
    M(Sp(.31,12,9),dark,0,.47,-.3).scale.set(.96,.6,1.15);
    M(Sp(.2,12,9),dark,0,.52,.22).scale.set(1,.85,1.1);
    for(let i=0;i<4;i++)M(new THREE.TorusGeometry(.28-i*.03,.011,5,16),dark,0,.56,-.44+i*.14).rotation.x=.25;
    M(Ic(.09,0),pale,0,.82,-.42).scale.set(1,.4,1.3);
    const hd=Pv(0,.56,.42);r.head=hd;
    for(const sx of[-1,1]){M(Sp(.02,6,5),glow(0xff3a2a,1.9),sx*.065,.05,.155,hd);M(Sp(.013,6,5),glow(0xff3a2a,1.7),sx*.032,.095,.16,hd);
      const fang=M(Co(.024,.17,4),dark,sx*.06,-.11,.14,hd);fang.rotation.x=Math.PI;M(Sp(.012,5,4),pale,sx*.06,-.19,.115,hd)}
    r.legs=[];
    for(const sx of[-1,1])for(let i=0;i<4;i++){const hip=Pv(sx*.16,.55,.28-i*.18);hip.rotation.z=sx*.25;hip.rotation.y=sx*(.55-i*.34);
      const upper=M(Cy(.026,.019,.48,6),dark,sx*.22,.12,0,hip);upper.rotation.z=sx*1.15;
      const lower=M(Cy(.017,.01,.58,6),dark,sx*.46,-.22,0,hip);lower.rotation.z=sx*.28;
      const foot=M(Cy(.008,.004,.2,5),dark,sx*.56,-.48,0,hip);foot.rotation.z=sx*.9;
      r.legs.push(hip)}
  }
  else if(k==='rune_moth'||k==='aether_wisp'||k==='wraith'){
    r.float=k==='wraith'?.55:1.05;
    if(k==='rune_moth'){
      const body=F(0x4c3d33,.9),wing=F(0x6e5a72,.85,{side:THREE.DoubleSide}),wingD=F(0x453549,.85,{side:THREE.DoubleSide}),spot=F(0x2e2430,.8);
      M(Sp(.16,12,9),body,0,0,0).scale.set(.85,1.35,.85);
      const hd=Pv(0,.25,.05);r.head=hd;M(Sp(.11,11,9),body,0,0,0,hd);
      for(const sx of[-1,1]){M(Sp(.022,6,5),glow(0xc9a0ff,2),sx*.05,.03,.09,hd);
        const ant=M(Cy(.006,.01,.34,4),body,sx*.08,.2,0,hd);ant.rotation.z=sx*.65;M(Sp(.028,7,5),F(0x8a76a8,.7),sx*.19,.34,0,hd)}
      r.wings=[-1,1].map(sx=>{const w=Pv(sx*.08,.12,-.02);
        const upper=M(Sp(.34,13,9),wing,sx*.34,.08,-.05,w);upper.scale.set(1.25,.12,.72);upper.rotation.z=sx*.28;
        const lower=M(Sp(.27,12,9),wingD,sx*.28,-.16,-.08,w);lower.scale.set(1.1,.1,.62);lower.rotation.z=sx*-.35;
        M(Sp(.07,8,6),spot,sx*.42,.1,.1,w).scale.set(1,.16,1);M(Sp(.04,7,5),spot,sx*.3,-.14,.06,w).scale.set(1,.16,1);
        return w});
    }else if(k==='aether_wisp'){
      r.core=M(Sp(.16,14,11),glow(0x9fd8ff,3.4),0,0,0);
      M(Sp(.27,14,11),new THREE.MeshStandardMaterial({color:lin(0x5aa3d8),transparent:true,opacity:.22,roughness:.2,emissive:lin(0x2a6aa8),emissiveIntensity:.7,flatShading:true}),0,0,0);
      r.orbit=Pv(0,0,0);
      for(let i=0;i<6;i++){const a=i*Math.PI/3;M(Ic(.05,0),glow(0xb8e2ff,2.4),Math.cos(a)*.42,Math.sin(a*2)*.12,Math.sin(a)*.42,r.orbit)}
      for(const sx of[-1,1])M(Sp(.024,6,5),glow(0xffffff,3),sx*.07,.04,.15);
    }else{
      const robe=new THREE.MeshStandardMaterial({color:lin(0x7787a3),transparent:true,opacity:.8,roughness:.92,emissive:lin(0x232f47),emissiveIntensity:.5,side:THREE.DoubleSide,flatShading:true});
      const dark=F(0x232a3d,.9),pale=F(0xc9d4e4,.55);
      M(Cy(.17,.42,1.05,11),robe,0,.45,0);
      for(let i=0;i<7;i++){const a=i/7*Math.PI*2,t=M(Co(.09,.34,4),robe,Math.cos(a)*.34,-.12,Math.sin(a)*.34);t.rotation.x=Math.PI}
      const hd=Pv(0,1.12,0);r.head=hd;
      M(new THREE.SphereGeometry(.19,13,9,0,Math.PI*2,0,Math.PI*.68),dark,0,.02,-.02,hd);
      M(Sp(.115,12,9),pale,0,-.015,.035,hd).scale.set(.9,1.1,.95);
      for(const sx of[-1,1])M(Sp(.019,6,5),glow(0x9fd8ff,2.6),sx*.045,.02,.135,hd);
      r.arms=[-1,1].map(sx=>{const sh=Pv(sx*.2,.92,0);M(Cy(.055,.04,.52,7),robe,0,-.24,0,sh);
        M(Sp(.05,7,5),pale,0,-.54,.02,sh).scale.set(.8,1.25,.55);sh.rotation.z=sx*.32;return sh});
      r.core=M(Sp(.065,9,7),glow(0x9fd8ff,2.6),0,.78,.18);
    }
  }
  else if(k==='wyvern'||k==='gloomdrake'){
    const drake=k==='gloomdrake',bodyC=drake?0x4e3a78:0x7e2622,darkC=drake?0x2a1e42:0x47120f;
    g.scale.setScalar(drake?1.38:1.12);
    const body=F(bodyC,.82),dark=F(darkC,.88),pale=F(SH(bodyC,1.3),.85),wingM=F(darkC,.92,{side:THREE.DoubleSide});
    M(Sp(.27,14,10),body,0,.72,-.02).scale.set(1,.95,2.05);
    M(Sp(.24,12,9),body,0,.76,.34).scale.set(1.05,1.05,1);
    for(let i=0;i<3;i++)M(Bx(.2-i*.03,.03,.24),pale,0,.47,.28-i*.26).rotation.x=.15;
    for(let i=0;i<7;i++){const sp=M(Co(.038,.18,4),dark,0,.98,.34-i*.15);sp.rotation.x=-.4}
    M(Cy(.075,.1,.3,8),body,0,.9,.5).rotation.x=1.05;
    const hd=Pv(0,.98,.62);r.head=hd;
    M(Sp(.15,12,9),body,0,0,.03,hd).scale.set(.92,.9,1.25);
    M(Cy(.045,.088,.3,8),dark,0,-.04,.27,hd).rotation.x=Math.PI/2;
    M(Bx(.1,.032,.22),dark,0,-.105,.26,hd);
    for(const sx of[-1,1]){const horn=M(Co(.033,.27,4),BONE,sx*.09,.16,-.05,hd);horn.rotation.x=-.75;horn.rotation.z=sx*.3;
      M(Sp(.02,6,5),glow(drake?0xd8b4ff:0xffa040,2.4),sx*.065,.045,.16,hd);
      const fang=M(Co(.017,.1,4),BONE,sx*.055,-.11,.34,hd);fang.rotation.x=Math.PI;
      const fang2=M(Co(.013,.07,4),BONE,sx*.03,-.125,.3,hd);fang2.rotation.x=Math.PI}
    r.wings=[-1,1].map(sx=>{const w=Pv(sx*.2,.92,.08);
      const mem=M(Sp(.52,13,9),wingM,sx*.52,.18,-.12,w);mem.scale.set(1.25,.08,.72);mem.rotation.z=sx*.38;mem.rotation.y=sx*-.25;
      const arm=M(Cy(.028,.04,.95,6),dark,sx*.45,.28,.08,w);arm.rotation.z=sx*1.18;
      for(let i=0;i<3;i++){const rib=M(Cy(.012,.018,.72-i*.1,5),dark,sx*(.35+i*.22),.16-i*.04,-.12-i*.08,w);rib.rotation.z=sx*1.25;rib.rotation.y=sx*-.35}
      return w});
    r.legs=[[-.14,.32],[.14,.32],[-.14,-.38],[.14,-.38]].map(([x,z])=>{const hp=Pv(x,.66,z);
      M(Cy(.06,.045,.34,7),body,0,-.17,0,hp);const kn=Pv(0,-.34,0,hp);M(Cy(.042,.032,.32,7),dark,0,-.16,0,kn);
      M(Sp(.05,7,5),dark,0,-.33,.03,kn).scale.set(1,.6,1.35);
      for(let c2=0;c2<3;c2++){const cl=M(Co(.009,.04,4),DARK,(c2-1)*.024,-.37,.06,kn);cl.rotation.x=1.2}return hp});
    const tp=Pv(0,.78,-.58);r.tail=tp;const tail=M(Cy(.02,.075,.95,7),dark,0,-.16,-.38,tp);tail.rotation.x=1.12;
    M(Co(.068,.23,4),dark,0,-.36,-.84,tp).rotation.x=-1.2;
  }
  else{const rkM=F(0x5d5852,.95),rk2=F(0x403c37,.95),rkL=F(0x767168,.95),ms=F(0x4a5a2a,.95);g.scale.setScalar(1.15);
    r.legs=[-1,1].map(s=>{const hp=Pv(s*.26,.78,0);M(disp(Ic(.21,1),2,.2,s),rk2,0,-.2,0,hp).scale.set(1,1.5,1);M(disp(Ic(.2,1),2,.2,s+3),rkM,0,-.58,0,hp).scale.set(1,1.4,1.1);return hp});
    M(disp(Ic(.52,1),1.6,.18,5),rkM,0,1.38,0).scale.set(1.1,.95,.75);M(disp(Ic(.25,1),2,.2,6),rk2,0,2.02,.02).scale.set(1,.9,1);
    M(Bx(.34,.09,.06),rk2,0,1.86,.17);M(Bx(.3,.16,.05),rkL,0,1.62,.2);
    for(const s of[-1,1]){M(Bx(.055,.04,.018),glow(0xffa040,2.6),s*.085,2.03,.225);M(disp(Ic(.16,0),2,.2,s),ms,s*.5,1.82,-.05)}
    for(let i=0;i<4;i++)M(Bx(.16,.02,.02),DARK,(hash(i,21)-.5)*.3,1.5+(hash(i,22)-.5)*.5,.4).rotation.z=(hash(i,23)-.5)*.8;
    r.arms=[-1,1].map(s=>{const sp=Pv(s*.66,1.66,0);M(disp(Ic(.26,1),2,.2,s+8),rk2,0,0,0,sp);M(disp(Ic(.18,1),2,.2,s+9),rkM,0,-.38,0,sp).scale.set(1,1.7,1);M(disp(Ic(.22,1),2,.2,s+10),rk2,0,-.86,0,sp).scale.set(1,1.5,1);M(disp(Ic(.13,0),2,.18,s+11),rkL,s*.06,-1.2,0,sp);return sp});
    r.core=M(Sp(.13,12,9),glow(0xff5a10,3.2),0,1.38,.36);for(let i=0;i<4;i++){const c=M(Bx(.02,.26,.016),glow(0xff4a0a,2.4),(hash(i,1)-.5)*.55,1.3+(hash(i,2)-.5)*.35,.38);c.rotation.z=(hash(i,3)-.5)*1.8}}
  shade(g);g.traverse(c=>c.userData.m=m);scene.add(g);return r}
/* Offline, only the creatures near you are alive: models are lent from a pool by kind, and made a
   few at a time so that arriving somewhere new never stalls a frame. */
const monPool=new Map();
function retire(m){scene.remove(m.r.g);let p=monPool.get(m.k);if(!p)monPool.set(m.k,p=[]);if(p.length<3)p.push(m.r);else m.r.g.traverse(c=>{c.isMesh&&c.geometry.dispose()});m.r=null;m.live=0}
function monWake(all){if(NET.online)return;let made=0;
  for(const m of monGrid.near(P.x,P.y,48)){if(m.live)continue;
    const p=monPool.get(m.k);if(p&&p.length){m.r=p.pop();m.r.g.traverse(c=>c.userData.m=m);m.r.g.rotation.set(0,0,0);scene.add(m.r.g)}
    else{if(made>=3&&!all)continue;made++;m.r=monModel(m)}
    m.live=1;m.near=true;m.px=m.x;m.py=m.y;m.dead=0;m.hp=MD[m.k].hp;mons.push(m)}
  for(let i=mons.length-1;i>=0;i--){const m=mons[i];if(!m.ag&&Math.max(Math.abs(m.x-P.x),Math.abs(m.y-P.y))>64){retire(m);mons.splice(i,1)}}}

/* smoke and floating motes */
const smokeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(235,235,235,.6)');r.addColorStop(1,'rgba(235,235,235,0)');x.fillStyle=r;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const puffs=Array.from({length:60},()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,depthWrite:false,opacity:0,color:lin(0x8a8884)}));s.visible=false;scene.add(s);return{s,age:9,life:3}});
let puffI=0;function puff(x,y,z,big){const p=puffs[puffI++%puffs.length];p.age=0;p.life=2.5+Math.random()*1.5;p.big=big;p.s.position.set(x+(Math.random()-.5)*.15,y,z+(Math.random()-.5)*.15);p.s.visible=true}
const motes=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({color:lin(0xfff0c0).multiplyScalar(1.5),size:.045,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending}));
{const a=new Float32Array(240*3);for(let i=0;i<a.length;i++)a[i]=Math.random()*24-12;motes.geometry.setAttribute('position',new THREE.BufferAttribute(a,3));scene.add(motes)}


/* Projectiles from the server's shots packet. */
const projectiles=[];
function shotPos(kind,id){
  if(kind===1){
    if(id===myId)return{x:P.x,y:P.y,h:1.25};
    const r=remotes.get(id);return r?{x:r.x,y:r.y,h:1.25}:null;
  }
  const m=srvMons.get(id);return m?{x:m.x,y:m.y,h:m.r?.float?1.25:.75}:null;
}
function spawnShot(fromKind,fromId,toKind,toId,look){
  const a=shotPos(fromKind,fromId),b=shotPos(toKind,toId);if(!a||!b)return;
  const g=new THREE.Group();
  const from=new THREE.Vector3(a.x+.5,gh(a.x,a.y)+a.h,a.y+.5);
  const to=new THREE.Vector3(b.x+.5,gh(b.x,b.y)+b.h,b.y+.5);
  if(look==='arrow'||look==='bolt'){
    const shaft=addM(g,Cy(.012,.012,look==='bolt'?.42:.58,5),std(0x8a6a44,.8),0,0,0);shaft.rotation.x=Math.PI/2;
    const head=addM(g,Co(.035,.11,5),metal(0xb8bcc0),0,0,look==='bolt'?.26:.34);head.rotation.x=Math.PI/2;
    for(const sx of[-1,1]){const f=addM(g,Bx(.07,.045,.012),std(0xe8e2d0,.9),sx*.035,0,-(look==='bolt'?.18:.26));f.rotation.y=sx*.5}
  }else{
    const c=look==='magic'?0xb48aff:EL_COL[look]||0xffffff;
    addM(g,Sp(.11,14,10),glow(c,4.6),0,0,0);
    addM(g,Sp(.2,14,10),new THREE.MeshBasicMaterial({color:lin(c),transparent:true,opacity:.28,blending:THREE.AdditiveBlending,depthWrite:false}),0,0,0);
  }
  g.position.copy(from);g.lookAt(to);scene.add(g);
  projectiles.push({g,from,to,t0:performance.now(),dur:450,look});
}
function updateProjectiles(now){
  for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i],k=(now-p.t0)/p.dur;
    if(k>=1){scene.remove(p.g);projectiles.splice(i,1);continue}
    p.g.position.lerpVectors(p.from,p.to,k);
    p.g.position.y+=Math.sin(k*Math.PI)*(p.look==='arrow'||p.look==='bolt'?.18:.32);
    if(p.look!=='arrow'&&p.look!=='bolt')p.g.scale.setScalar(1+Math.sin(now/45)*.16);
  }
}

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
    if(!ch.g.visible)continue;if(ch.grass)ch.grass.visible=d<Q.grass;
    const lod=d>Q.lod;if(lod!==!!ch.far){ch.far=lod;for(const k in ch.inst){const im=ch.inst[k];if(im&&im.userData.far){const[n,f]=im.userData.far;im.geometry.setDrawRange(lod?n:0,lod?f:n)}}}
    if(d<40&&ch.glowDue!==false){ch.glowDue=false;buildGlow(ch)}
    if(d<far+12)for(const o of ch.g.children)if(o.userData.i!==undefined){o.getWorldPosition(_wp);const q=camera.position.distanceTo(_wp);o.visible=q<far-6;if(o.visible)trim(o,q)}}
  for(const m of mons){const q=Math.hypot(m.x-camT.x,m.y-camT.z);m.near=q<far-8;if(m.near)trim(m.r.g,camera.position.distanceTo(m.r.g.position))}}
const shadowAt=new THREE.Vector3(),_sr=new THREE.Vector3(),_su=new THREE.Vector3(),_sp=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
/* move the shadow box in whole texels, so edges don't shimmer as you walk */
function placeSun(){_sr.crossVectors(UP,SUN).normalize();_su.crossVectors(SUN,_sr);const tx=2*Q.box/Q.shadow,r=camT.dot(_sr),u=camT.dot(_su);
  _sp.copy(camT).addScaledVector(_sr,Math.round(r/tx)*tx-r).addScaledVector(_su,Math.round(u/tx)*tx-u);
  const moved=_sp.distanceToSquared(shadowAt)>tx*tx*.25;shadowAt.copy(_sp);
  sun.target.position.copy(_sp);sun.position.copy(SUN).multiplyScalar(45).add(_sp);
  /* standing still, every other frame is plenty for swaying leaves and idle figures */
  if(moved||frameN%2===0)renderer.shadowMap.needsUpdate=true}
let yaw=.55,pitch=.6,dist=10.5,camT=new THREE.Vector3(P.x+.5,0,P.y+.5),lastNow=performance.now();
const lerpAng=(a,b,t)=>{const d=((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;return a+d*t};
let renderMs=0,pRot=0,frameN=0,walkPhase=0,walkAmt=0,pEx=P.x,pEy=P.y,rEx=null,rEy=null;const V=new THREE.Vector3();
function proj(x,y,z){V.set(x,y,z).project(camera);return V.z<1&&V.z>-1?[(V.x+1)/2*cw,(1-V.y)/2*ch]:null}
function poseWalk(f,ph,amt){f.legs.forEach((l,i)=>{const p=ph+(i?Math.PI:0);l.hip.rotation.x=Math.sin(p)*.55*amt;l.knee.rotation.x=(.05+Math.max(0,Math.cos(p))*.75)*amt});f.arms.forEach((a,i)=>{a.sh.rotation.x=-Math.sin(ph+(i?Math.PI:0))*.42*amt;a.el.rotation.x=-.25-amt*.15;a.sh.rotation.z=i?.07:-.07})}
function frame(now){
  if(!NET.online&&now-lastTick>=TICK){if(now-lastTick>TICK*5)lastTick=now;else lastTick+=TICK;tick();syncObjs()}
  const dt=Math.min(.05,(now-lastNow)/1000);lastNow=now;U.uTime.value=now/1000;frameN++;
  const t0=(now-lastTick)/TICK;let t=Math.min(1,t0);
  if(t0>1&&(P.x!==P.px||P.y!==P.py))t=Math.min(t0,1.35); /* late tick: keep gliding instead of freezing mid-step */
  let ex=P.px+(P.x-P.px)*t,ey=P.py+(P.y-P.py)*t;
  /* A light follow on the rendered position rounds the tile joins and absorbs tick jitter. */
  if(rEx===null||Math.hypot(ex-rEx,ey-rEy)>2.5){rEx=ex;rEy=ey}
  const fk=1-Math.exp(-dt*20);rEx+=(ex-rEx)*fk;rEy+=(ey-rEy)*fk;ex=rEx;ey=rEy;
  const py=gh(ex,ey);
  /* a teleport: jump the camera and draw a veil over the country until it is built */
  if(Math.hypot(camT.x-ex-.5,camT.z-ey-.5)>24){camT.set(ex+.5,py,ey+.5);veil(true);planX=-1e9}
  streamFrame(ex,ey);
  updateGear();updatePet(now,ex,ey);
  for(const r of remotes.values()){let rt=Math.min(1,t0);if(t0>1&&(r.x!==r.px||r.y!==r.py))rt=Math.min(t0,1.3);
    let rx=r.px+(r.x-r.px)*rt,ry=r.py+(r.y-r.py)*rt;
    if(r.sx===undefined||Math.hypot(rx-r.sx,ry-r.sy)>2.5){r.sx=rx;r.sy=ry}
    r.sx+=(rx-r.sx)*fk;r.sy+=(ry-r.sy)*fk;rx=r.sx;ry=r.sy;
    const rd=r.rx===undefined?0:Math.min(.2,Math.hypot(rx-r.rx,ry-r.ry));r.rx=rx;r.ry=ry;
    r.phase=(r.phase||0)+rd*Math.PI;r.amt=(r.amt||0)+(((r.x!==r.px||r.y!==r.py)?1:0)-(r.amt||0))*Math.min(1,dt*10);
    r.f.g.position.set(rx+.5,gh(rx,ry)+Math.abs(Math.sin(r.phase))*.05*r.amt,ry+.5);
    const mv=r.x!==r.px||r.y!==r.py;if(mv)r.rot=lerpAng(r.rot,Math.atan2(r.x-r.px,r.y-r.py),.25);r.f.g.rotation.y=r.rot;poseWalk(r.f,r.phase,r.amt)}
  const pdx=ex-pEx,pdy=ey-pEy,pDist=Math.hypot(pdx,pdy);pEx=ex;pEy=ey;
  for(const g of grounds.values())if(g.y0!==undefined)g.m.position.y=g.y0+Math.sin(now/500+g.x*2+g.y)*0.045;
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
  walkPhase+=Math.min(pDist,.2)*Math.PI;
  walkAmt+=((pDist>.001?1:0)-walkAmt)*Math.min(1,dt*10);
  if(pDist>.004)P.dir=Math.atan2(pdx,pdy);
  pl.g.position.set(ex+.5,py+Math.abs(Math.sin(walkPhase))*.05*walkAmt,ey+.5);pRot=lerpAng(pRot,P.dir,Math.min(1,dt*14));pl.g.rotation.y=pRot;
  let tool=null;
  {
  poseWalk(pl,walkPhase,walkAmt);pl.torso.scale.y=1+Math.sin(now/600)*.012;
  const a=P.act,R_=pl.arms[1];
  const Lf=pl.arms[0];
  if(a&&!P.path.length){if(a.type==='fight'){const w=wb(),k=P.swing?(now-P.swing)/P.swDur:2;
      R_.sh.rotation.x=-.75;R_.el.rotation.x=-.9;Lf.sh.rotation.x=S.eq.s?-.7:-.5;Lf.el.rotation.x=-.9;
      if(k<1){const e=Math.sin(k*Math.PI);
        if(w.style==='ranged'){R_.sh.rotation.x=-1.35;R_.el.rotation.x=-.25;Lf.sh.rotation.x=-1.35;Lf.el.rotation.x=-.25-.75*e;pl.g.rotation.y=pRot+.25}
        else if(w.style==='magic'){R_.sh.rotation.x=-2.3+1.1*k;R_.el.rotation.x=-.35;Lf.sh.rotation.x=-.8;Lf.el.rotation.x=-.8}
        else if(w.wt==='sword'||w.wt==='shortsword'||w.wt==='longsword'||w.wt==='twohander'){R_.sh.rotation.x=-2.5+2.3*k;R_.sh.rotation.z=.9-1.3*k;R_.el.rotation.x=-.3;pl.g.rotation.y=pRot+.4-.8*k}
        else if(w.wt==='axe'||w.wt==='battleaxe'||w.wt==='mace'){const up=k<.45?k/.45:1-(k-.45)/.55;R_.sh.rotation.x=-3+(1-up)*2.4;R_.el.rotation.x=-.25;if(w.two){Lf.sh.rotation.x=R_.sh.rotation.x;Lf.el.rotation.x=-.25;Lf.sh.rotation.z=-.35}}
        else if(w.wt==='spear'){R_.sh.rotation.x=-1.35;R_.el.rotation.x=-1.3+1.25*e;Lf.sh.rotation.x=-1.2;Lf.el.rotation.x=-.6;pl.g.position.x+=Math.sin(pRot)*.22*e;pl.g.position.z+=Math.cos(pRot)*.22*e}
        else{const st=Math.abs(Math.sin(k*Math.PI*2));R_.sh.rotation.x=-.6-1*st;R_.el.rotation.x=-1.3+1.2*st}}}
    else if(a.type==='obj'&&a.o){const ty=a.o.t;if(ty==='tree'||ty==='rock'){tool=ty==='tree'?'hatchet':'pick';const s=Math.abs(Math.sin(now/330));R_.sh.rotation.x=-.5-1.7*s;R_.el.rotation.x=-.3;pl.arms[0].sh.rotation.x=-.5-1.2*s}
      else if(ty==='spot'){tool='rod';R_.sh.rotation.x=-1.05+Math.sin(now/600)*.06;R_.el.rotation.x=-.5}else if(ty==='fire'||ty==='range'||ty==='furnace'){R_.sh.rotation.x=pl.arms[0].sh.rotation.x=-1;R_.el.rotation.x=pl.arms[0].el.rotation.x=-.4}}}
  }
  for(const k in handTools)handTools[k].visible=k===tool;if(wMesh)wMesh.visible=!tool;
  for(const m of mons){const g=m.r.g,dying=m.dead&&m.deadAt&&now-m.deadAt<900;g.visible=(!m.dead||dying)&&m.near!==false;if(!g.visible)continue;if(dying){const k=(now-m.deadAt)/900;g.rotation.z=k*1.4;g.position.y=gh(m.x,m.y)-k*.6;continue}g.rotation.z=0;const mx=m.px+(m.x-m.px)*t,my=m.py+(m.y-m.py)*t;const lung=m.lungeT&&now-m.lungeT<280?Math.sin((now-m.lungeT)/280*Math.PI)*.16:0;g.position.set(mx+.5+Math.sin(m.rot||0)*lung,gh(mx,my),my+.5+Math.cos(m.rot||0)*lung);const mv=m.x!==m.px||m.y!==m.py;
    const tr=m.ag?Math.atan2(P.x-m.x,P.y-m.y):mv?Math.atan2(m.x-m.px,m.y-m.py):m.rot;m.rot=lerpAng(m.rot,tr,.15);g.rotation.y=m.rot;
    const lg=m.hitAt&&now-m.hitAt<300?Math.sin((now-m.hitAt)/300*Math.PI):0;g.position.x+=Math.sin(m.rot)*lg*.28;g.position.z+=Math.cos(m.rot)*lg*.28;const r=m.r,ph=now/110+m.sx;
    if(r.body){r.body.scale.set(1+Math.sin(now/260+m.sx)*.04,1+Math.sin(now/260+m.sx+1.6)*.07,1)}
    if(r.legs&&r.legs.length===4)r.legs.forEach((l,i)=>l.rotation.x=mv?Math.sin(ph+(i===0||i===3?0:Math.PI))*.55:0);
    if(r.legs&&r.legs.length===2)r.legs.forEach((l,i)=>l.rotation.x=mv?Math.sin(now/220+i*Math.PI)*.35:0);
    if(r.legs&&r.legs.length===8)r.legs.forEach((l,i)=>l.rotation.x=mv?Math.sin(ph+i*1.7)*.28:Math.sin(now/500+i)*.04);
    if(r.float)g.position.y+=r.float+Math.sin(now/420+m.sx)*.12;
    if(r.wings)r.wings.forEach((w,i)=>w.rotation.z=(i?-1:1)*(.12+Math.sin(now/(m.k==='rune_moth'?90:180)+m.sx)*.38));
    if(r.orbit){r.orbit.rotation.y=now/650;r.orbit.rotation.x=Math.sin(now/800)*.35}
    if(r.head)r.head.rotation.x=lg?-.4*lg:Math.sin(now/900+m.sx)*.06;if(r.tail)r.tail.rotation.z=Math.sin(now/240+m.sx)*.25;
    if(r.segs)r.segs.forEach((s,i)=>{s.position.x=Math.sin(now/260-i*.9)*.05;s.scale.y=1+Math.sin(now/200-i)*.05});
    if(r.arms)r.arms.forEach((ar,i)=>ar.rotation.x=lg?-lg*1.8:Math.sin(now/700+i*3)*.08);
    if(r.core)r.core.scale.setScalar(1+Math.sin(now/170)*.15)}
  let best=null,bd=10;
  for(const g of animObjs){const u=g.userData;if(!g.parent.visible||!g.visible||Math.abs(g.position.x-ex)+Math.abs(g.position.z-ey)>50)continue;if(u.jet)u.jet.scale.y=1+Math.sin(now/120)*.08;if(u.orb){u.orb.position.y=1.14+Math.sin(now/450+g.position.x)*.06;u.orb.rotation.y=now/900}if(u.ring){u.ring.position.y=u.orb?u.orb.position.y:1.12;u.ring.rotation.z=now/1200}
    if(u.rings){u.rings.forEach((rg,k)=>{const p=(now/1400+k/3)%1;rg.scale.setScalar(.5+p*2.2);rg.material.opacity=.45*(1-p)});const j=(now/1600+g.position.x)%1;u.fish.position.set(Math.sin(g.position.z)*.2,j<.25?Math.sin(j*4*Math.PI)*.25:-.2,0);u.fish.rotation.x=j*6}
    if(u.fl)u.fl.forEach((f,k)=>f.scale.set(1+Math.sin(now/70+k)*.1,.8+Math.sin(now/90+k*2)*.25+Math.random()*.08,1+Math.cos(now/80+k)*.1));
    if(u.glow)u.glow.material.color.copy(lin(0xff6a1a)).multiplyScalar(4+Math.sin(now/160)*.8+Math.random()*.4);
    if(u.fig){const f=u.fig,s=Math.sin(now/900+g.position.x);f.head.rotation.y=Math.sin(now/2300+g.position.z)*.35;f.arms[0].sh.rotation.x=s*.05;f.arms[1].sh.rotation.x=-s*.05;f.torso.scale.y=1+Math.sin(now/650+g.position.z)*.012}
    if(u.fire){const d=Math.hypot(g.position.x-ex-.5,g.position.z-ey-.5);if(d<bd){bd=d;best=g}if(u.fl&&d<16&&Math.random()<dt*3)puff(g.position.x,g.position.y+.7,g.position.z)}}
  if(best){fireLight.position.set(best.position.x,best.position.y+.9,best.position.z+.3);fireLight.intensity=(1.6+NIGHT*2.4)*(1+Math.sin(now/90)*.14+Math.random()*.08)}else fireLight.intensity=0;
  for(const[x,y,z,r]of emitters)if(Math.hypot(x-ex,z-ey)<20&&Math.random()<dt*r*3)puff(x,y,z,1);
  for(const p of puffs){if(!p.s.visible)continue;p.age+=dt;if(p.age>p.life){p.s.visible=false;continue}const k=p.age/p.life;p.s.position.y+=dt*(p.big?.7:.45);p.s.position.x+=dt*.25;p.s.scale.setScalar((p.big?.5:.3)+k*(p.big?1.8:1.1));p.s.material.opacity=(k<.15?k/.15:1-k)*(p.big?.55:.4)}
  motes.visible=QMOTES>0;motes.geometry.setDrawRange(0,Math.min(QMOTES,240));if(QMOTES>0){const pa=motes.geometry.attributes.position.array;for(let i=0;i<pa.length;i+=3){pa[i]+=Math.sin(now/1700+i)*dt*.15;pa[i+1]+=Math.sin(now/1300+i*.7)*dt*.08;pa[i+2]+=Math.cos(now/1900+i)*dt*.15;
    for(let ax=0;ax<3;ax+=2){const c=ax?camT.z:camT.x;if(pa[i+ax]<c-12)pa[i+ax]+=24;else if(pa[i+ax]>c+12)pa[i+ax]-=24}if(pa[i+1]<camT.y+.2)pa[i+1]+=3;else if(pa[i+1]>camT.y+3.5)pa[i+1]-=3}motes.geometry.attributes.position.needsUpdate=true}
  waterN.offset.set(now/60000,now/90000);
  updateSkyCycle();
  camT.lerp(V.set(ex+.5,py,ey+.5),1-Math.exp(-dt*7.5));
  const cp=Math.cos(pitch);camera.position.set(camT.x+Math.sin(yaw)*cp*dist,camT.y+Math.sin(pitch)*dist+.6,camT.z+Math.cos(yaw)*cp*dist);
  const ground=hW(camera.position.x,camera.position.z)+.6;if(camera.position.y<ground)camera.position.y=ground;camera.lookAt(camT.x,camT.y+1.1,camT.z);
  scene.fog.near=dist+6;scene.fog.far=dist+Q.fog;
  camera.updateMatrixWorld();
  CUT.uCutP.value.set(ex+.5,py,ey+.5).applyMatrix4(camera.matrixWorldInverse);CUT.uCutUp.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
  fadeRoofs(dt,ex+.5,py,ey+.5);
  if(cullNow||frameN%10===0){cull();cullNow=false}
  placeSun();
  const inside=roofAt(P.x,P.y)?1:0;lantern.position.set(ex+.5+Math.sin(yaw)*.9,py+2.5,ey+.5+Math.cos(yaw)*.9);lantern.intensity=Math.max(NIGHT*1.35,inside*.7);
  sky.position.set(camT.x,0,camT.z);skyDome.position.set(camT.x,0,camT.z);
  const hurt=S.hp<maxHp()*.3&&S.hp>0?.5+Math.sin(now/250)*.25:Math.max(0,1-(now-P.hitT)/350)*.6;
  const drawT=performance.now();
  if(useComposer()){grade.uniforms.uHurt.value=hurt;composer.render()}else renderer.render(scene,camera);
  renderMs=performance.now()-drawT;
  updateProjectiles(now);overlay(now,t,ex,ey,py);drawMini();requestAnimationFrame(frame)}

function drawBubble(p,text){og.font='600 12px Manrope,system-ui';const words=text.split(/\s+/),lines=[];let line='';
  for(const w of words){const cand=line?line+' '+w:w;if(line&&og.measureText(cand).width>148){lines.push(line);line=w}else line=cand}
  if(line)lines.push(line);
  const shown=lines.slice(0,3);if(lines.length>3)shown[2]=shown[2].slice(0,Math.max(1,shown[2].length-1))+'…';
  const w=Math.max(...shown.map(l=>og.measureText(l).width))+16,h=shown.length*15+9,x=p[0],y=p[1]-16-h/2;
  og.fillStyle='rgba(8,10,16,.8)';og.beginPath();og.roundRect(x-w/2,y-h/2,w,h,8);og.fill();
  og.beginPath();og.moveTo(x-5,y+h/2-1);og.lineTo(x+5,y+h/2-1);og.lineTo(x,y+h/2+6);og.closePath();og.fill();
  og.fillStyle='#fff';shown.forEach((l,i)=>og.fillText(l,x,y-h/2+11+i*15))}
function overlay(now,t,ex,ey,py){og.setTransform(dpr,0,0,dpr,0,0);og.clearRect(0,0,cw,ch);og.textAlign='center';og.textBaseline='middle';
  if(storyTgt&&!$('intro').classList.contains('open')){const[tx,ty]=storyTgt,dd=Math.hypot(tx-P.x,ty-P.y);V.set(tx+.5,gh(tx,ty)+2.4+Math.sin(now/250)*.15,ty+.5).project(camera);let sx=(V.x+1)/2*cw,sy=(1-V.y)/2*ch;const behind=V.z>1,on=!behind&&sx>20&&sx<cw-20&&sy>20&&sy<ch-20;
    og.fillStyle='#ffd24a';og.strokeStyle='#3a2408';og.lineWidth=2.5;
    if(on&&dd>1.5){og.beginPath();og.moveTo(sx,sy+12);og.lineTo(sx-11,sy-6);og.lineTo(sx-4,sy-6);og.lineTo(sx-4,sy-18);og.lineTo(sx+4,sy-18);og.lineTo(sx+4,sy-6);og.lineTo(sx+11,sy-6);og.closePath();og.fill();og.stroke()}
    else if(!on){let vx=sx-cw/2,vy=sy-ch/2;if(behind){vx=-vx;vy=-vy}const a=Math.atan2(vy,vx),r=Math.min(cw,ch)/2-34,px=cw/2+Math.cos(a)*Math.min(r*1.4,cw/2-30),py2=ch/2+Math.sin(a)*Math.min(r,ch/2-30);
      og.save();og.translate(px,py2);og.rotate(a);og.beginPath();og.moveTo(16,0);og.lineTo(-8,-11);og.lineTo(-3,0);og.lineTo(-8,11);og.closePath();og.fill();og.stroke();og.restore();og.font='800 11px Manrope';og.lineWidth=3;og.strokeText(Math.round(dd)+'m',px,py2+20);og.fillText(Math.round(dd)+'m',px,py2+20)}}
  for(const m of marks){const a=1-(now-m.t)/600;if(a<=0)continue;const p=proj(m.x+.5,gh(m.x,m.y)+.05,m.y+.5);if(!p)continue;og.globalAlpha=a;og.strokeStyle=m.c;og.lineWidth=2.5;og.beginPath();og.ellipse(p[0],p[1],14*(1.4-a*.4),7*(1.4-a*.4),0,0,7);og.stroke();og.globalAlpha=1}
  while(marks.length&&now-marks[0].t>600)marks.shift();
  og.font='700 12px Manrope,system-ui';
  const plate=(p,name,lvl)=>{og.lineWidth=3;og.strokeStyle='#000c';og.strokeText(name,p[0],p[1]);og.fillStyle='#eaf6ff';og.fillText(name,p[0],p[1]);og.font='700 10px Manrope,system-ui';const lt=`Level ${lvl}`;og.strokeText(lt,p[0],p[1]+12);og.fillStyle='#ffd24a';og.fillText(lt,p[0],p[1]+12);og.font='700 12px Manrope,system-ui'};
  for(const r of remotes.values()){const rx=r.rx??r.x,ry=r.ry??r.y;if(Math.abs(rx-ex)+Math.abs(ry-ey)>40)continue;const p=proj(rx+.5,gh(rx,ry)+2.15,ry+.5);if(!p)continue;plate(p,r.name,r.clvl??3);if(r.bubble){if(now<r.bubble.until)drawBubble([p[0],p[1]-14],r.bubble.text);else r.bubble=null}}
  if(myName){const p=proj(ex+.5,py+2.15,ey+.5);if(p)plate(p,myName,cmb())}
  if(myBubble){if(now<myBubble.until){const p=proj(ex+.5,py+2.35,ey+.5);if(p)drawBubble(p,myBubble.text)}else myBubble=null}
  og.font='600 12px Manrope,system-ui';
  for(const n of npcList){const mm=millers.find(m=>m.i===n.i);const x=n.i%W,y=(n.i/W)|0;const px=mm?mm.g.position.x-.5:x,py=mm?mm.g.position.z-.5:y;if(cheb(px,py,P.x,P.y)>9)continue;const r=roofAt(x,y);if(r&&r.fade<.5)continue;const p=mm?proj(mm.g.position.x,mm.g.position.y+2,mm.g.position.z):proj(x+.5,gh(x,y)+2,y+.5);if(!p)continue;
    const w=og.measureText(n.name).width+14;og.fillStyle='rgba(10,12,18,.62)';og.beginPath();og.roundRect(p[0]-w/2,p[1]-10,w,20,10);og.fill();og.fillStyle='#f3e7c8';og.fillText(n.name,p[0],p[1]+1)}
  const bar=(x,y,f)=>{const w=46;og.fillStyle='rgba(8,8,12,.7)';og.beginPath();og.roundRect(x-w/2-1,y-1,w+2,7,3.5);og.fill();og.fillStyle=f>.5?'#4ed06a':f>.25?'#e8c04a':'#e0524a';og.beginPath();og.roundRect(x-w/2,y,Math.max(2,w*f),5,2.5);og.fill()};
  for(const m of mons){if(m.dead)continue;const d=MD[m.k];if(!(m.ag||m.hp<d.hp))continue;const mx=m.px+(m.x-m.px)*t,my=m.py+(m.y-m.py)*t,hh={mudling:.85,thornwolf:1.3,duskbear:1.9,grub:.75,warden:2.9,sheep:.85,boar:.95,weavespider:1,basilisk:1.15,rune_moth:1.7,wyvern:2.3,aether_wisp:1.8,shadow_stalker:2,wraith:2.1,gloomdrake:2.7,void_beast:2.9}[m.k]??1.4;const p=proj(mx+.5,gh(mx,my)+hh,my+.5);if(p)bar(p[0],p[1],m.hp/d.hp)}
  if(now-P.hitT<4000){const p=proj(ex+.5,py+2.05,ey+.5);if(p)bar(p[0],p[1],S.hp/maxHp())}
  for(let i=splats.length-1;i>=0;i--){const s=splats[i],a=(now-s.t)/1000;if(a>1){splats.splice(i,1);continue}if(a<0)continue;const p=proj(s.x+.5,gh(s.x,s.y)+(s.me?1.5:1)+a*.5,s.y+.5);if(!p)continue;
    const sc=a<.12?1+(1-a/.12)*.6:1;og.globalAlpha=a>.7?(1-a)/.3:1;og.font=`800 ${Math.round(20*sc)}px Manrope,system-ui`;og.lineWidth=4;og.strokeStyle='rgba(0,0,0,.75)';const tx=s.d?String(s.d):'miss',x=p[0]+(s.me?-10:10);
    og.strokeText(tx,x,p[1]);og.fillStyle=s.d?(s.me?'#ff6a5a':'#ffffff'):'#8ab8ff';og.fillText(tx,x,p[1]);og.globalAlpha=1}}

const mini=$('mini'),mg=mini.getContext('2d'),MC=['#4e6a2c','#2a5a6e','#9a8460','#b8a278','#6a4c34','#8a847c','#6a645a','#6a4a2c','#4a4430','#3e3a36','#b0a898','#c8c0b0','#8a847c'];
/* only the country round you is painted, and again once you near its edge */
const MW=128,base=document.createElement('canvas');base.width=base.height=MW;
const bg=base.getContext('2d'),miniImg=bg.createImageData(MW,MW),rgb=h=>[1,3,5].map(k=>parseInt(h.slice(k,k+2),16)),MCR=MC.map(rgb),TREEC=rgb('#26381e'),OUTC=rgb('#2a5a6e');
let miniX=-1e9,miniY=-1e9;
function paintMini(){miniX=P.x-MW/2;miniY=P.y-MW/2;const d=miniImg.data;
  for(let j=0;j<MW;j++)for(let i=0;i<MW;i++){const x=miniX+i,y=miniY+j,o=inb(x,y)?obj[id(x,y)]:null,c=!inb(x,y)?OUTC:o&&(o.t==='tree'||o.t==='deadtree')?TREEC:MCR[tl(x,y)],k=(j*MW+i)*4;d[k]=c[0];d[k+1]=c[1];d[k+2]=c[2];d[k+3]=255}
  bg.putImageData(miniImg,0,0)}
function drawMini(){mg.clearRect(0,0,80,80);mg.save();mg.beginPath();mg.arc(40,40,40,0,7);mg.clip();mg.translate(40,40);mg.rotate(yaw);mg.scale(2,2);mg.translate(-P.x-.5,-P.y-.5);mg.imageSmoothingEnabled=false;
  if(Math.abs(P.x-miniX-MW/2)>32||Math.abs(P.y-miniY-MW/2)>32)paintMini();mg.drawImage(base,miniX,miniY);
  if(P.y<WG.deepwildY+40){mg.strokeStyle='#c2452e';mg.lineWidth=.7;mg.beginPath();mg.moveTo(P.x-40,WG.deepwildY);mg.lineTo(P.x+40,WG.deepwildY);mg.stroke()}
  mg.fillStyle='#ff5a4a';for(const m of mons)if(!m.dead&&m.ag)mg.fillRect(m.x,m.y,1,1);mg.fillStyle='#ffd866';for(const n of npcList)mg.fillRect(n.i%W,(n.i/W)|0,1,1);if(storyTgt){mg.fillStyle='#ffb020';mg.beginPath();mg.arc(storyTgt[0]+.5,storyTgt[1]+.5,1.6,0,7);mg.fill()}mg.restore();
  mg.fillStyle='#fff';mg.beginPath();mg.arc(40,40,2.5,0,7);mg.fill()}

/* input: tap to act, drag to orbit, pinch or wheel to zoom */
const hint=$('hint');let hintT=0;
function setHint(t){hint.textContent=t;clearTimeout(hintT);hintT=setTimeout(()=>hint.textContent='',1800)}
function label(o){if(o.t==='tree')return`Chop ${TREE_N[o.k]||o.k}`;if(o.t==='rock')return`Mine ${ROCK_N[o.k]||o.k}`;if(o.t==='spot')return`Fish ${SPOT_N[o.k]||o.k}`;if(o.t==='npc')return`Talk to ${npcName(o)}`;
  if(o.t==='shrine')return`Use ${o.k} shrine`;
  return({fire:'Cook on fire',range:'Cook on range',furnace:'Smelt at furnace',anvil:'Use anvil',loom:'Weave at loom',altar:'Use arcane altar',flax:'Pick flax',flaxx:'Picked flax',chest:'Open bank chest',hearth:'The village hearth',well:'A village well',fountain:'A city fountain',stall:'A market stall',bench:'A bench',crates:'Crates',barrels:'Barrels',signpost:'A signpost',pavilion:'Grand Trade Exchange',brazier:'A brazier',board:'Exchange price board',lamp:'A lamppost',booth:'Broker booth',arch:'Exchange archway',archpost:'Exchange archway',stump:'Tree stump',rockx:'Empty rock',patch:'Farming patch'})[o.t]||'Examine'}
const ray=new THREE.Raycaster(),NDC=new THREE.Vector2();
function doMon(m){const d=MD[m.k];setHint(`Attack ${d.n} (level ${d.lvl})`);if(NET.online&&m.srv){P.act=null;P.path=[];NET.attack(m.srv);marks.push({x:m.x,y:m.y,t:performance.now(),c:'#ff5c5c'});return}fight(m)}
function tap(cx,cy,menu){if(sheet.classList.contains('open'))sheet.classList.remove('open');closeCtx();
  { // ground items are small: forgive aim — a tap near one on screen counts as a tap on it
    const rr=cv.getBoundingClientRect(),lx=cx-rr.left,ly=cy-rr.top;
    let bestG=null,bd=54;for(const[gid,g]of grounds){if(Math.abs(g.x-P.x)+Math.abs(g.y-P.y)>12)continue;const p=proj(g.x+.5,(g.y0??0)+.25,g.y+.5);if(!p)continue;const d=Math.hypot(p[0]-lx,p[1]-ly);if(d<bd){bd=d;bestG=gid}}
    if(bestG!==null){const g=grounds.get(bestG);if(menu)return openCtx({tx:g.x,ty:g.y},cx,cy);setHint('Take '+I[g.k].n.toLowerCase());if(cheb(P.x,P.y,g.x,g.y)<=1)takeGround(bestG);else{walkTo(g.x,g.y);pendingPick={x:g.x,y:g.y}}return}
  }
  const go=t=>t.rp&&!menu?duel(t.rp):!menu&&!t.m&&groundAt(t.tx,t.ty)!==null?(setHint('Take '+I[grounds.get(groundAt(t.tx,t.ty)).k].n.toLowerCase()),cheb(P.x,P.y,t.tx,t.ty)<=1?takeGround(groundAt(t.tx,t.ty)):(walkTo(t.tx,t.ty),pendingPick={x:t.tx,y:t.ty})):menu?openCtx(t,cx,cy):t.m?doMon(t.m):t.o?(setHint(label(t.o)),interact(t.tx,t.ty,t.o)):(setHint('Walk here'),walkTo(t.tx,t.ty));const r=cv.getBoundingClientRect();NDC.set((cx-r.left)/r.width*2-1,-((cy-r.top)/r.height)*2+1);ray.setFromCamera(NDC,camera);
  const near=(o,r=40)=>Math.abs(o.position.x-P.x)+Math.abs(o.position.z-P.y)<r*2;
  const close=[...stream.live.values()].filter(c=>c.g.visible&&Math.hypot(c.sph.center.x-camT.x,c.sph.center.z-camT.z)<60);
  const hits=ray.intersectObjects([...close.map(c=>c.terrain),...[...objMesh.values()].filter(o=>o.parent&&o.parent.visible&&near(o)),...mons.filter(m=>!m.dead&&m.near!==false).map(m=>m.r.g),...[...remotes.values()].map(r=>r.f.g)],true);
  const o3=ray.ray.origin,d3=ray.ray.direction;let pk=null,pd=hits.length?hits[0].distance:1e9;
  const boxAt=new THREE.Vector3();for(const c of close)for(const p of c.picks){if(ray.ray.intersectBox(p.box,boxAt)){const d=boxAt.distanceTo(o3);if(d<pd){pd=d;pk=p.i}}}
  for(let y=Math.max(0,P.y-30);y<Math.min(H,P.y+30);y++)for(let x=Math.max(0,P.x-30);x<Math.min(W,P.x+30);x++){const k=instKey(obj[id(x,y)],id(x,y));if(!k)continue;const tall=isTreeK(k)&&k!=='stump',rad=tall?.55:.5,ht=tall?3.6:.8,cx=x+.5,cz=y+.5;
    const dd=d3.x*d3.x+d3.z*d3.z,t=((cx-o3.x)*d3.x+(cz-o3.z)*d3.z)/dd;if(t<=0||t>=pd)continue;const qx=o3.x+d3.x*t-cx,qz=o3.z+d3.z*t-cz,qy=o3.y+d3.y*t-gh(x,y);if(qx*qx+qz*qz<rad*rad&&qy>-.2&&qy<ht){pd=t;pk=id(x,y)}}
  if(!hits.length&&pk==null)return;
  const rpOf=o=>{while(o){if(o.userData.rp)return o.userData.rp;o=o.parent}return null};const rh=hits.find(h=>rpOf(h.object)&&h.distance<=pd+2);if(rh){const rp=rpOf(rh.object);return go({rp,tx:rp.x,ty:rp.y})}
  const mh=hits.find(h=>h.object.userData.m&&h.distance<=pd+2);if(mh)return go({m:mh.object.userData.m,tx:mh.object.userData.m.x,ty:mh.object.userData.m.y});
  const h=pk!=null?null:hits[0];let i=pk!=null?pk:h.object.userData.i;
  let tx,ty;if(i!=null){tx=i%W;ty=(i/W)|0}else{tx=Math.floor(h.point.x);ty=Math.floor(h.point.z)}if(!inb(tx,ty))return;
  const m=mons.find(m=>!m.dead&&m.x===tx&&m.y===ty);if(m)return go({m,tx,ty});
  const dr=doorAt.get(id(tx,ty));if(dr&&!menu){doorWalk(dr);return}
  const o=obj[id(tx,ty)];go(o?{o,tx,ty}:{tx,ty})}
const ctxEl=$('ctx');function closeCtx(){ctxEl.classList.remove('open')}
const MEX={mudling:'A wobbling heap of living swamp mud.',thornwolf:'A lean wolf with thorny growths along its spine.',duskbear:'A huge bear whose fur glints with duskiron.',grub:'A pale, slimy grub the size of a dog.',warden:'An ancient stone guardian with a burning core.',
sheep:'A placid sheep with a thick woolly coat.',boar:'A sturdy woodland boar with sharp tusks.',weavespider:'A great spider that spins arcane silk.',basilisk:'A scaled basilisk. Its hide makes fine ranged armour.',rune_moth:'A huge moth with runes glowing on its wings.',wyvern:'A winged wyvern that spits from afar.',aether_wisp:'A drifting knot of aether and light.',shadow_stalker:'A lean predator that seems made of shadow.',wraith:'A cold, drifting wraith trailing pale silk.',gloomdrake:'A heavy drake with gloom-dark scales.',void_beast:'Something from the void, wearing a beast like a coat.'};
const OEX={hearth:'The great hearth of Hollowmere.',tree:'A sturdy tree. Good for logs.',rock:'A rock with ore veins running through it.',spot:'Fish are moving under the surface.',stump:'A tree stump. It will grow back.',rockx:'This rock has been mined out for now.',furnace:'A hot furnace for smelting ore.',anvil:'Used to forge metal bars into gear.',range:'A cooking range. Burns less food than a fire.',chest:'A bank chest.',fire:'A crackling fire.',well:'A stone well.',fountain:'A grand city fountain.',
flax:'Tall flax stems, ready to pick for linen thread.',flaxx:'The flax here has been picked clean for now.',loom:'A loom for weaving thread into cloth.',altar:'An arcane altar. Socket an elemental orb into a basic staff here.',shrine:'An elemental shrine. Charge a blank orb here.',patch:'A tilled farming patch. Plant seeds here and harvest the crop when it is ready. Your patches grow only for you.',stall:'A market stall, its awning striped in the settlement colours.',bench:'A bench facing the square.',crates:'Crates of goods waiting for a cart.',barrels:'Barrels of ale, salt fish and pickles.',signpost:'A signpost pointing along the roads.',pavilion:'The Grand Trade Exchange — the trading heart of the capital.',brazier:'A stone brazier, burning day and night.',board:'Pinned prices and notices from traders across the realm.',lamp:'An iron lamppost with a hanging lantern.',booth:'A broker booth of the Grand Trade Exchange, with a brass grille.',arch:'A stone archway into the Exchange court, hung with the capital\u2019s banner.',archpost:'A stone archway into the Exchange court.'};
function openCtx(t,cx,cy){const r=$('view').getBoundingClientRect(),o=[];
  const gid=groundAt(t.tx,t.ty);if(gid!==null){const g=grounds.get(gid);o.push([`Take <span class="ob">${esc(I[g.k].n)}</span>${g.q>1?' ×'+g.q:''}`,()=>{if(cheb(P.x,P.y,t.tx,t.ty)<=1)takeGround(gid);else{walkTo(t.tx,t.ty);pendingPick={x:t.tx,y:t.ty}}}],[`Examine <span class="ob">${esc(I[g.k].n)}</span>`,()=>msg(examine({id:g.k,n:g.q}))])}
  if(t.rp){o.push([`Attack <span class="np">${esc(t.rp.name)}</span>`,()=>duel(t.rp)]);if(NET.online)o.push([`Trade with <span class="np">${esc(t.rp.name)}</span>`,()=>{NET.trade('request',{target:t.rp.id})}])}
  else if(t.m){const d=MD[t.m.k];o.push([`Attack <span class="mo">${esc(d.n)}</span> (level ${d.lvl})`,()=>doMon(t.m)],[`Examine <span class="mo">${esc(d.n)}</span>`,()=>msg(MEX[t.m.k])])}
  else if(t.o){const nm=t.o.t==='npc'?`<span class="np">${esc(npcName(t.o))}</span>`:`<span class="ob">${esc(label(t.o))}</span>`;o.push([t.o.t==='npc'?`Talk to ${nm}`:nm,()=>{setHint(label(t.o));interact(t.tx,t.ty,t.o)}],[`Examine`,()=>msg(t.o.t==='npc'?`${npcName(t.o)}, a resident of ${t.o.home||'Hollowmere'}.`:OEX[t.o.t]||'Nothing interesting.')])}
  if(doorAt.has(id(t.tx,t.ty)))o.push([`Open the ${doorAt.get(id(t.tx,t.ty)).gate?'gate':'door'}`,()=>doorWalk(doorAt.get(id(t.tx,t.ty)))]);
  o.push(['Walk here',()=>walkTo(t.tx,t.ty)],['Cancel',()=>{}]);
  ctxEl.innerHTML='<div class="h">Choose option</div>'+o.map((x,i)=>`<button data-c="${i}">${x[0]}</button>`).join('');ctxEl.classList.add('open');
  const w=ctxEl.offsetWidth,h=ctxEl.offsetHeight;ctxEl.style.left=clamp(cx-r.left-w/2,4,r.width-w-4)+'px';ctxEl.style.top=clamp(cy-r.top-12,4,r.height-h-4)+'px';
  ctxEl.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{closeCtx();o[+b.dataset.c][1]()})}
const ptrs=new Map();let drag=false,pinch0=0,dist0=0,downX=0,downY=0;
let lpT=0,lpFired=false;cv.addEventListener('contextmenu',e=>{e.preventDefault();tap(e.clientX,e.clientY,true)});
cv.addEventListener('pointerdown',e=>{if(e.button===2)return;try{cv.setPointerCapture(e.pointerId)}catch(_){}ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});clearTimeout(lpT);lpFired=false;if(ptrs.size===1){drag=false;downX=e.clientX;downY=e.clientY;if(e.pointerType==='touch')lpT=setTimeout(()=>{if(!drag&&ptrs.size===1){lpFired=true;tap(downX,downY,true)}},480)}else if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch0=Math.hypot(a.x-b.x,a.y-b.y)||1;dist0=dist;drag=true}});
cv.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(ptrs.size===2){const[a,b]=[...ptrs.values()];dist=clamp(dist0*pinch0/(Math.hypot(a.x-b.x,a.y-b.y)||1),5,22)}else{if(Math.hypot(e.clientX-downX,e.clientY-downY)>9){drag=true;clearTimeout(lpT)}if(drag){yaw-=dx*.009;pitch=clamp(pitch+dy*.006,.22,1.35)}}});
const upH=e=>{clearTimeout(lpT);const had=ptrs.delete(e.pointerId);if(had&&e.type==='pointerup'&&!drag&&!lpFired&&ptrs.size===0)tap(e.clientX,e.clientY)};
cv.addEventListener('pointerup',upH);cv.addEventListener('pointercancel',upH);
cv.addEventListener('wheel',e=>{e.preventDefault();dist=clamp(dist*(1+e.deltaY*.001),5,22)},{passive:false});
addEventListener('keydown',e=>{if(e.key==='Escape'){if(dlg.classList.contains('open'))closeDlg();sheet.classList.remove('open')}if(dlg.classList.contains('open'))return;
  if(e.key==='ArrowLeft')yaw+=.12;if(e.key==='ArrowRight')yaw-=.12;if(e.key==='ArrowUp')pitch=clamp(pitch+.06,.22,1.35);if(e.key==='ArrowDown')pitch=clamp(pitch-.06,.22,1.35)});
syncObjs();
$('mini').onclick=e=>{const r=mini.getBoundingClientRect(),mx=(e.clientX-r.left)*80/r.width-40,my=(e.clientY-r.top)*80/r.height-40;
  const c=Math.cos(yaw),s=Math.sin(yaw),vx=(mx*c+my*s)/2,vy=(-mx*s+my*c)/2;
  const tx=Math.floor(P.x+.5+vx),ty=Math.floor(P.y+.5+vy);
  if(!inb(tx,ty)||(tx===P.x&&ty===P.y))return;
  setHint('Walk here');walkTo(tx,ty);marks.push({x:tx,y:ty,t:performance.now(),c:'#ffd84a'})};

/* ---------- boot ---------- */
async function start(d){let s=d&&d.sk?d:null;if(!s){try{s=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}}load(s);
  window.claude?.hot?.snapshot?.(snap);
  camT.set(P.x+.5,gh(P.x,P.y),P.y+.5);moveWater(P.x,P.y);
  await buildAround(NEARR,f=>loadSay(`Raising ${SETT.find(s=>Math.hypot(s.x-P.x,s.y-P.y)<s.r+12)?.name||'the land'}…`,f));
  if(!NET.online)monWake(true);
  $('load')?.remove();
  resize();render();msg(s?'Welcome back to Hollowmere.':'Welcome to Hollowmere! Drag to turn the camera, pinch to zoom. Tap Wren, the hooded guide, for tips, and open the Map tab to see the world.','lv');
  setInterval(save,15000);requestAnimationFrame(frame);track();if(!S.story.seen)setTimeout(intro,300)}
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data??{});

/* ---------- online play ---------- */
globalThis.HOLLOWMERE_DEBUG={remotes:()=>[...remotes.values()].map(r=>({name:r.name,x:r.x,y:r.y})),pos:()=>[P.x,P.y],online:()=>NET.online,hp:()=>S.hp,mons:()=>mons.map(m=>({k:m.k,x:m.x,y:m.y,hp:m.hp,srv:m.srv||0,dead:m.dead})),attackNearest:k=>{let b=null,bd=1e9;for(const m of mons)if(m.k===k&&m.srv&&!m.dead){const d=Math.max(Math.abs(m.x-P.x),Math.abs(m.y-P.y));if(d<bd){bd=d;b=m}}if(b)doMon(b);return b?b.srv:0},inv:()=>S.inv.filter(Boolean).map(x=>x.id+'x'+x.n),xp:k=>S.sk[k],icon:k=>icon(k),eq8:()=>[...S.eq8],skills:()=>SK.map(s=>s[0]),
  /* rings outward, a few hundred paces at most */
  nearest:t=>{let best=-1,bd=1e9;for(let r=0;r<=Math.min(bd,400);r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r?1:2*r||1){const x=P.x+i,y=P.y+j;if(!inb(x,y))continue;const o=obj[id(x,y)];if(o&&o.t===t&&(!o.k||o.k==='ash'||o.k==='oak'||t!=='tree')){const d=Math.abs(i)+Math.abs(j);if(d<bd){bd=d;best=id(x,y)}}}return best},
  use:i=>interact(i%W,(i/W)|0,obj[i])};
/* Dev-only camera rig for e2e/shots.mjs. Vite strips this whole block from the production build. */
if(import.meta.env.DEV)globalThis.HM_SHOT={W,H,dayMs:DAYMS,settlements:SETT,start:START,obj,tiles,houses:HOUSES,
  pose(o){cullNow=true;if(o.x!==undefined){P.x=P.px=o.x;P.y=P.py=o.y;P.path=[];rEx=null;camT.set(o.x+.5,gh(o.x+.5,o.y+.5),o.y+.5)}if(o.yaw!==undefined)yaw=o.yaw;if(o.pitch!==undefined)pitch=o.pitch;if(o.dist!==undefined)dist=o.dist;
    planStream(P.x,P.y);while(stream.pending())stream.work(1e9);moveWater(P.x,P.y);monWake(true);veil(false);miniX=-1e9},
  /* one step of a walk: no forced building, so the streamer works to its normal budget */
  /* change an object as the server would */
  set(i,o){setObj(i,o);syncObjs()},
  walk(x,y){P.x=P.px=x;P.y=P.py=y;P.path=[];rEx=null},
  /* one frame's streaming work without drawing, timed: what a phone's main thread pays on top of the picture */
  step(x,y){const t0=performance.now();P.x=P.px=Math.round(x);P.y=P.py=Math.round(y);frameN++;camT.set(x+.5,0,y+.5);streamFrame(x,y);syncObjs();return performance.now()-t0},
  deepwildY:WG.deepwildY,region:(x,y)=>WG.region[id(x,y)],
  stream:()=>({...stream.stats,live:stream.live.size,pending:stream.pending(),missing:stream.nearestMissing(),heights:heights.size(),mons:mons.length,veiled}),
  resetStats(){Object.assign(stream.stats,{built:0,dropped:0,maxStepMs:0,totalMs:0,maxChunkMs:0})},
  frame:t=>{renderer.info.autoReset=false;renderer.info.reset();frameN&=~1;frameN++;const t0=performance.now();frame(t);return performance.now()-t0-renderMs}, /* odd→even: count the dearer frame, with its shadow pass */ /* so info() counts every pass of the last frame */
  /* stand one of each named creature in a row in front of the player */
  lineup(kinds,gap=2){kinds.forEach((k,i)=>{const r=monModel({k}),x=P.x+(i-(kinds.length-1)/2)*gap,z=P.y-2;r.g.position.set(x+.5,gh(x+.5,z+.5),z+.5);scene.add(r.g)})},
  info:()=>({calls:renderer.info.render.calls,tris:renderer.info.render.triangles,geoms:renderer.info.memory.geometries,textures:renderer.info.memory.textures})};
/* Sound effects, synthesised with WebAudio (no audio files to host). Starts on the first tap or keypress, as browsers require. */
const SFX=(()=>{let ac=null,muted=false;try{muted=localStorage.getItem('hm_mute')==='1'}catch(e){}
  const ctx=()=>{if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(ac&&ac.state==='suspended')ac.resume();if(ac)try{startAudio()}catch(e){}return ac};
  const tone=(f,d,type='sine',v=.14,slide=0,delay=0)=>{if(muted)return;const c=ctx();if(!c)return;const t0=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t0);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide),t0+d);g.gain.setValueAtTime(v,t0);g.gain.exponentialRampToValueAtTime(.001,t0+d);o.connect(g);g.connect(c.destination);o.start(t0);o.stop(t0+d+.02)};
  const noise=(d=.08,v=.1,delay=0)=>{if(muted)return;const c=ctx();if(!c)return;const t0=c.currentTime+delay,len=Math.max(1,(c.sampleRate*d)|0),buf=c.createBuffer(1,len,c.sampleRate),ch=buf.getChannelData(0);for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*(1-i/len);const src=c.createBufferSource();src.buffer=buf;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=800;const g=c.createGain();g.gain.value=v;src.connect(f);f.connect(g);g.connect(c.destination);src.start(t0)};
  /* ---- quality pass 4: generative music + living ambience, all procedural (no audio files) ---- */
  let musicOn=true;try{musicOn=localStorage.getItem('hm_music')!=='0'}catch(e){}
  let mGain=null,wGain=null,echoIn=null,aStarted=false,nextChord=0,nextNote=0,chordIdx=0,birdAt=0,cricketAt=0;
  const mf=m=>440*Math.pow(2,(m-69)/12);
  const DAYCH=[[50,57,60,64],[55,59,62,65],[53,57,60,65],[48,55,59,64]];
  const NIGHTCH=[[50,57,60,65],[46,53,57,62],[45,52,57,64],[50,57,60,65]];
  const PENTA=[62,64,65,69,72,74];
  const nightF=()=>{const h=((Date.now()%DAYMS)+DAYMS)%DAYMS/DAYMS*24;return h<5.5||h>19?.9:h>17.5?.4:0};
  function padNote(c,f,at,dur,v){const o=c.createOscillator(),o2=c.createOscillator(),g=c.createGain(),fl=c.createBiquadFilter();o.type='triangle';o2.type='sine';o.frequency.value=f;o2.frequency.value=f*1.003;fl.type='lowpass';fl.frequency.value=900;g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+dur*.3);g.gain.setValueAtTime(v,at+dur*.7);g.gain.linearRampToValueAtTime(0,at+dur);o.connect(fl);o2.connect(fl);fl.connect(g);g.connect(mGain);o.start(at);o2.start(at);o.stop(at+dur+.05);o2.stop(at+dur+.05)}
  function pluck(c,f,at,v){const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(v,at);g.gain.exponentialRampToValueAtTime(.001,at+.9);o.connect(g);g.connect(mGain);if(echoIn)g.connect(echoIn);o.start(at);o.stop(at+1)}
  function startAudio(){if(aStarted)return;aStarted=true;const c=ac;if(!c)return;try{
    mGain=c.createGain();mGain.gain.value=muted||!musicOn?0:.9;mGain.connect(c.destination);
    const echo=c.createDelay(1);echo.delayTime.value=.29;const fb=c.createGain();fb.gain.value=.26;const wet=c.createGain();wet.gain.value=.2;echoIn=c.createGain();echoIn.connect(echo);echo.connect(fb);fb.connect(echo);echo.connect(wet);wet.connect(mGain);
    const len=2*c.sampleRate,buf=c.createBuffer(1,len,c.sampleRate),ch=buf.getChannelData(0);let last=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;ch[i]=last*3}
    const src=c.createBufferSource();src.buffer=buf;src.loop=true;const wf=c.createBiquadFilter();wf.type='lowpass';wf.frequency.value=420;wGain=c.createGain();wGain.gain.value=muted?0:.05;const lfo=c.createOscillator();lfo.frequency.value=.07;const lg=c.createGain();lg.gain.value=.02;lfo.connect(lg);lg.connect(wGain.gain);src.connect(wf);wf.connect(wGain);wGain.connect(c.destination);src.start();lfo.start();
    nextChord=c.currentTime+.1;nextNote=c.currentTime+.5;
    setInterval(()=>{if(muted)return;const cc=ac;if(!cc)return;const nf=nightF(),night=nf>.5,nowS=cc.currentTime;
      if(musicOn){while(nextChord<nowS+1.2){const chords=night?NIGHTCH:DAYCH,dur=night?11:8,ch=chords[chordIdx%chords.length];chordIdx++;for(const m of ch)padNote(cc,mf(m),nextChord,dur,m===ch[0]?.05:.032);nextChord+=dur}
        while(nextNote<nowS+1.2){if(Math.random()>.42)pluck(cc,mf(PENTA[(Math.random()*PENTA.length)|0]),nextNote,night?.028:.04);nextNote+=night?2.4:1.6}}
      if(nf<.5&&nowS>birdAt){birdAt=nowS+4+Math.random()*8;const n=2+((Math.random()*3)|0),base=2500+Math.random()*900;for(let i=0;i<n;i++)tone(base+Math.random()*300,.07,'sine',.014,-700,i*.13)}
      if(nf>.5&&nowS>cricketAt){cricketAt=nowS+2.5+Math.random()*3;for(let i=0;i<6;i++)tone(4300,.03,'sine',.007,0,i*.075)}
    },450)}catch(e){}}
  return{get muted(){return muted},toggle(){muted=!muted;try{localStorage.setItem('hm_mute',muted?'1':'0')}catch(e){}if(mGain)mGain.gain.value=muted||!musicOn?0:.9;if(wGain)wGain.gain.value=muted?0:.05;if(!muted)this.click();return muted},
    get musicOn(){return musicOn},toggleMusic(){musicOn=!musicOn;try{localStorage.setItem('hm_music',musicOn?'1':'0')}catch(e){}if(mGain)mGain.gain.value=muted||!musicOn?0:.9;if(musicOn)this.click();return musicOn},
    unlock(){ctx()},click(){tone(660,.05,'triangle',.05)},door(){noise(.14,.06);tone(95,.16,'triangle',.05,-30)},hit(){noise(.07,.16);tone(120,.08,'square',.07,-60)},miss(){noise(.12,.04)},hurt(){tone(90,.15,'sawtooth',.1,-40)},
    teleport(){noise(.35,.05);tone(280,.4,'sine',.07,640);tone(560,.35,'triangle',.04,420,.05)},sold(){tone(1320,.06,'square',.04);tone(1760,.1,'square',.04,0,.05);tone(1568,.14,'triangle',.05,0,.11)},
    splash(){noise(.18,.05)},quest(){tone(392,.14,'triangle',.07);tone(587,.2,'triangle',.07,0,.12)},error(){tone(140,.09,'square',.028,-30)},
    eat(){tone(300,.07,'sine',.09,-120);tone(240,.07,'sine',.08,-80,.08)},coin(){tone(1320,.06,'square',.04);tone(1760,.1,'square',.04,0,.05)},
    craft(){tone(880,.05,'triangle',.07);noise(.04,.05,0,.02)},level(){[523,659,784,1047].forEach((f,i)=>tone(f,.16,'triangle',.08,0,i*.07))},
    ach(){[784,988,1175,1568].forEach((f,i)=>tone(f,.18,'triangle',.08,0,i*.06))},die(){[392,330,262,196].forEach((f,i)=>tone(f,.22,'sawtooth',.06,0,i*.11))}}})();
addEventListener('pointerdown',()=>SFX.unlock(),{once:true});addEventListener('keydown',()=>SFX.unlock(),{once:true});
{const b=document.createElement('button');b.id='sfxbtn';b.title='Sound on or off';b.textContent=SFX.muted?'🔇':'🔊';b.onclick=()=>{b.textContent=SFX.toggle()?'🔇':'🔊'};const anchor=$('netst');if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(b,anchor.nextSibling)}
{const b=document.createElement('button');b.id='musicbtn';b.title='Music on or off';b.textContent='🎵';b.style.opacity=SFX.musicOn?'1':'.35';b.onclick=()=>{b.style.opacity=SFX.toggleMusic()?'1':'.35'};const anchor=$('sfxbtn');if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(b,anchor.nextSibling)}
{const b=document.createElement('button');b.id='adminbtn';b.title='Admin panel';b.textContent='Admin';b.style.display='none';b.onclick=()=>openAdmin();const anchor=$('netst');if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(b,anchor.nextSibling)}
/* online: the server owns items, skills, banks and world objects */
const ON_SRV=o=>['tree','rock','spot','flax','furnace','range','fire','chest','patch','pavilion','booth','board'].includes(o.t)||(o.t==='npc'&&(o.k==='banker'||o.k==='trader'||o.k==='broker'));
const srvObj=new Map();let pendingPick=null;
function objState(i,st){const o=obj[i];
  if(st==='depleted'){if(!srvObj.has(i))srvObj.set(i,o);const b=srvObj.get(i);setObj(i,b&&b.t==='tree'?{t:'stump'}:b&&b.t==='rock'?{t:'rockx'}:null)}
  else if(st==='ready'){if(srvObj.has(i)){setObj(i,srvObj.get(i));srvObj.delete(i)}}
  else if(st==='fire'){if(!srvObj.has(i))srvObj.set(i,o);setObj(i,{t:'fire'})}
  else if(st==='none'&&o&&o.t==='fire'){setObj(i,srvObj.has(i)?srvObj.get(i):null);srvObj.delete(i)}}
const grounds=new Map();
/* monsters online come from the server; the offline ones are put away and woken again on disconnect */
let offlineMons=false,myId=0,myName='',myBubble=null,myRole='player',admFind='',admTarget='',admSel=[];const movedNow=new Set(),srvMons=new Map();
function goOnlineMons(){if(offlineMons)return;offlineMons=true;mons.forEach(retire);mons.length=0}
function goOfflineMons(){if(!offlineMons)return;offlineMons=false;for(const m of mons)scene.remove(m.r.g);mons.length=0;srvMons.clear()}
function srvMonAdd(sid,kind,x,y,hp){if(srvMons.has(sid))return;const k=SRVK[kind]||kind;if(!MD[k])return;const m={k,x,y,px:x,py:y,sx:x,sy:y,hp,dead:0,resp:0,t:0,ag:0,hitT:0,srv:sid,rot:0};m.r=monModel(m);mons.push(m);srvMons.set(sid,m)}
function srvMonGone(sid){const m=srvMons.get(sid);if(!m)return;srvMons.delete(sid);const rm=()=>{scene.remove(m.r.g);const i=mons.indexOf(m);if(i>=0)mons.splice(i,1)};if(m.dead)setTimeout(rm,950);else rm()}
function groundAdd(gid,k,q,x,y){if(grounds.has(gid))return;ensureItem(k);const m=new THREE.Group();const s=new THREE.Mesh(Sp(.17,10,8),std(hex(I[k].c||'#9a8a70'),.7));s.scale.set(1.3,.75,1.3);s.position.y=.1;m.add(s);const ring=new THREE.Mesh(new THREE.RingGeometry(.2,.3,20).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffd24a,transparent:true,opacity:.55,depthWrite:false}));ring.position.y=.03;m.add(ring);const y0=hW(x+.5,y+.5)+.04;m.position.set(x+.5,y0,y+.5);scene.add(m);grounds.set(gid,{k,q,x,y,m,y0})}
function groundGone(gid){const g=grounds.get(gid);if(g){scene.remove(g.m);grounds.delete(gid)}}
function groundAt(x,y){for(const[gid,g]of grounds)if(g.x===x&&g.y===y)return gid;return null}
function takeGround(gid){if(NET.online)return NET.pickup(gid);const g=grounds.get(gid);if(!g)return;if(add(g.k,g.q)){groundGone(gid);msg(`You pick up the ${I[g.k].n.toLowerCase()}.`)}else msg('Your pack is full.','bad')}
let offGid=-1;
function dropOffline(i){const s=S.inv[i];if(!s)return;S.inv[i]=null;dirty=true;const gid=offGid--;groundAdd(gid,s.id,s.n,P.x,P.y);const g=grounds.get(gid);if(g)g.goneAt=performance.now()+90000;msg(`You drop the ${I[s.id].n.toLowerCase()}.`)}
const MODEN={wayfarer:'Wayfarer',lone_hearth:'Lone Hearth',emberbound:'Emberbound'};
function duel(rp){if(!S.danger){setHint(rp.name);msg(`You can only fight other players in the Deepwild.`);return walkTo(rp.x,rp.y)}setHint(`Attack ${rp.name}`);P.act=null;P.path=[];NET.attack(rp.id);marks.push({x:rp.x,y:rp.y,t:performance.now(),c:'#ff5c5c'})}
function onGame(p){
  if(p.t==='zone'){const entered=p.danger&&!S.danger;S.danger=p.danger;S.deepLevel=p.level;document.body.classList.toggle('deepwild',p.danger);if(entered)banner('The Deepwild','Danger',true);render();return}
  if(p.t==='mode'){S.mode=p.mode;render();return}
  if(p.t==='npcs'){for(const[sid,k,x,y,hp]of p.add)srvMonAdd(sid,k,x,y,hp);for(const[sid,x,y]of p.move){const m=srvMons.get(sid);if(m){m.px=m.x;m.py=m.y;m.x=x;m.y=y;movedNow.add(m)}}for(const sid of p.gone)srvMonGone(sid);return}
  if(p.t==='swings'){for(const[ak,aid]of p.list){if(ak!==1){const m=srvMons.get(aid);if(m)m.lungeT=performance.now()}}return}
  if(p.t==='hits'){const now=performance.now();for(const[kind,hid,dmg,left]of p.list){if(kind===0){const m=srvMons.get(hid);if(!m)continue;splat(m.x,m.y,dmg,0,now+190);m.hp=left;m.ag=1;m.hitT=now;if(left<=0){m.dead=1;m.deadAt=now}}else if(hid===myId){splat(P.x,P.y,dmg,1,now+190);P.hitT=now;S.hp=left;dirty=true}else{const r=remotes.get(hid);if(r)splat(r.x,r.y,dmg,1,now+190)}}return}
  if(p.t==='shots'){for(const[fromKind,fromId,toKind,toId,look]of p.list)spawnShot(fromKind,fromId,toKind,toId,look);return}
  if(p.t==='hp'){S.hp=p.hp;render();return}
  if(p.t==='died'){SFX.die();P.path=[];P.act=null;P.x=P.px=p.x;P.y=P.py=p.y;return}
  if(p.t==='items'){S.inv=Array(28).fill(null);for(const[sl,k,q]of p.inv){ensureItem(k);S.inv[sl]={id:k,n:q}}
    S.eq8=Array(8).fill(null);for(const[sl,k]of p.equip){ensureItem(k);if(sl>=0&&sl<8)S.eq8[sl]=k}syncEqMirror();
    S.tools={hatchet:-1,pick:-1};render();
    if(ctx==='bank')openBank();
    else if(ctx==='shopon')openShopOnline();
    else if(ctx==='listings'){if(!box.querySelector('input:focus'))openListings()}
    else if(ctx==='trade')openTrade();
    else if(ctx&&ctx.startsWith('station:')){const[,kind,shrine]=ctx.split(':');openStation(kind,shrine)}
    else if(ctx&&ctx.startsWith('packcraft:'))openPackCraft(ctx.slice(10))}
  else if(p.t==='bank'){S.bank=p.slots.map(([sl,k,q])=>{ensureItem(k);return{id:k,n:q,slot:sl}});openBank()}
  else if(p.t==='shop'){shopState={key:p.shop,name:p.name,stock:p.stock,buyRate:p.buyRate};openShopOnline()}
  else if(p.t==='listings'){if(typeof lastPending==='number'&&p.pending>lastPending)SFX.sold();lastPending=p.pending;listingsState=p;openListings()}
  else if(p.t==='achievements'){const prev=srvAch;srvAch=new Set(p.unlocked);srvRenown=p.renown;if(prev)for(const k of p.unlocked)if(!prev.has(k)){const a=(GD.achievements||[]).find(x=>x.key===k);if(a)banner(a.name,'Achievement unlocked',1)}render()}
  else if(p.t==='trade'){tradeState=p;if(p.state==='requested')openTradeRequest(p);else if(p.state==='open')openTrade();else{closeDlg();tradeState=null;if(p.state==='declined')msg(p.partner+' does not want to trade.','bad');else if(p.state==='cancelled')msg('The trade was cancelled.','bad')}}
  else if(p.t==='quests'){srvQuests=p;track()}
  else if(p.t==='patch')openPlant(p.objectId);
  else if(p.t==='patches'){patchState=new Map(p.list.map(([i,c,pa,ra])=>[i,{crop:c,plantedAt:pa,readyAt:ra}]));paintPatches()}
  else if(p.t==='skills'){for(const k in p.xp)S.sk[k]=p.xp[k];S.hp=p.hp;render()}
  else if(p.t==='xp'){S.sk[p.skill]=p.total;const d=document.createElement('div');d.textContent=`+${p.gained} ${SKN[p.skill]||p.skill}`;$('xpd').appendChild(d);setTimeout(()=>d.remove(),1600);render()}
  else if(p.t==='msg'){if(p.kind==='bad')SFX.error();if(p.text.startsWith('Achievement unlocked'))SFX.ach();else if(/^Your \w+ level is now/.test(p.text))SFX.level();else if(p.text.startsWith('You buy')||p.text.startsWith('You sell'))SFX.coin();else if(p.text.startsWith('Discovered '))SFX.level();msg(p.text,p.kind==='level'?'lv':p.kind==='game'?'':p.kind)}
  else if(p.t==='objects'){for(const[i,st]of p.changes)objState(i,st);syncObjs()}
  else if(p.t==='clevel'){const r=remotes.get(p.id);if(r)r.clvl=p.lvl}
  else if(p.t==='look'){const r=remotes.get(p.id);if(r&&p.id!==myId){r.look=p.look;const nf=figure(lookToFig(p.look));nf.g.position.copy(r.f.g.position);nf.g.rotation.copy(r.f.g.rotation);scene.remove(r.f.g);r.f=nf;nf.g.userData.rp=r;scene.add(nf.g)}}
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
const handlers={game:onGame,
  welcome(w){if(!worldOk(w))return;myId=w.playerId;myName=w.name;myRole=w.role||'player';const ab=$('adminbtn');if(ab)ab.style.display=(myRole==='admin'||myRole==='moderator')?'':'none';S.mode=w.mode||'wayfarer';S.danger=false;goOnlineMons();if(S.mode!=='wayfarer')msg(`You play as ${S.mode==='lone_hearth'?'a':'an'} ${MODEN[S.mode]}.`,'lv');NET.style(S.style||'attack');P.x=P.px=w.x;P.y=P.py=w.y;P.path=[];P.act=null;S.energy=w.energy/100;$('chatin').hidden=false;$('netst').textContent='Online';$('netst').className='on';const ls=$('lsrv');if(ls){ls.classList.add('on');ls.querySelector('b').textContent='Online'}msg(`Connected to the Hollowmere server as ${w.name}.`,'lv');if(w.look){myLook=w.look;setMyFigure(lookToFig(myLook))}else if(!lookAsked){lookAsked=true;setTimeout(()=>{if(NET.online)openCreate()},700)}closeLogin()},
  tick(t){const ox=P.x,oy=P.y;P.x=t.you[0];P.y=t.you[1];S.energy=t.you[2]/100;
    if(P.path.length){const here=id(P.x,P.y),k=P.path.indexOf(here);if(k>=0)P.path=P.path.slice(k+1);else if(P.x!==ox||P.y!==oy){}}
    if(P.x!==ox||P.y!==oy)face(P.x,P.y);
    if(pendingPick&&cheb(P.x,P.y,pendingPick.x,pendingPick.y)<=1){const g=groundAt(pendingPick.x,pendingPick.y);pendingPick=null;if(g!==null)NET.pickup(g)}
    for(const m of mons)if(!movedNow.has(m)){m.px=m.x;m.py=m.y}movedNow.clear();
    tick();P.px=ox;P.py=oy;remoteTick(t);lastTick=performance.now();syncObjs()},
  chat(from,ch,text){msg(`${ch==='global'?'[World] ':''}${from}: ${text}`,'chat');if(ch!=='system')setBubble(from,text)},
  error(code,m){if(code==='cannot_move'){P.path=[];P.act=null}msg(m,'bad')},
  closed(r){closeForum();$('netst').textContent=r==='reconnecting'?'Reconnecting…':'Offline';$('netst').className=r==='reconnecting'?'wait':'';const ab=$('adminbtn');if(ab)ab.style.display='none';myBubble=null;const ls=$('lsrv');if(ls){ls.classList.remove('on');ls.querySelector('b').textContent=r==='reconnecting'?'Reconnecting':'Offline'}if(r!=='reconnecting'){$('chatin').hidden=true;for(const i of[...remotes.keys()])remoteGone(i);for(const g of[...grounds.keys()])groundGone(g);for(const[i,o]of srvObj)obj[i]=o;srvObj.clear();goOfflineMons();S.danger=false;document.body.classList.remove('deepwild');syncObjs();try{load(JSON.parse(localStorage.getItem(KEY)||'null'))}catch(e){}render();msg(r==='logged_in_elsewhere'?'You logged in somewhere else.':'Disconnected from the server. You can keep playing offline.','bad')}}};
$('chatin').addEventListener('keydown',e=>{if(e.key!=='Enter')return;const v=e.target.value.trim();if(!v)return;if(v==='/give'&&NET.online&&(myRole==='admin'||myRole==='moderator')){e.target.value='';openAdmin('give');return}const g=v.startsWith('/g ');NET.chat(g?v.slice(3):v,g?'global':'local');e.target.value=''});
function closeLogin(){$('login').classList.remove('open')}
function openNews(){dialog(`<h2>Hollowmere News</h2><p><b style="color:var(--gold)">Hollowmere is live.</b> The realm is open: create an account, confirm your email, and your character saves on the server — log in on any device and carry on where you left off.</p><p class="muted">Latest changes: characters have been rebuilt with shaped bodies, woven cloth and proper faces, and the townsfolk now dress their roles — the captain wears mail with sword and shield, the smith has his apron, the trader carries a pack, and farmers have straw hats and pitchforks. You now face the way you walk and strides match the ground, chat appears above characters' heads, staff have an admin panel with an item catalogue, and the login screen and panels have this new wood-and-gold look.</p>`,null)}
const lnb=$('lnews');if(lnb)lnb.onclick=()=>openNews();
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
  try{const d=await NET.forumGet('/boards');b.innerHTML=d.boards.map(x=>`<button class="frow" data-b="${x.id}"><span class="ft">${esc(x.name)}</span><span>${esc(x.desc)}</span><span class="fm">${x.threads} thread${x.threads===1?'':'s'}${x.latest?` · latest “${esc(x.latest.title)}” by ${esc(x.latest.authorName)}`:''}</span></button>`).join('');
    b.querySelectorAll('[data-b]').forEach(el=>el.onclick=()=>forumThreads(el.dataset.b,d.boards.find(x=>x.id===el.dataset.b)))}catch(e){b.innerHTML=`<p class="fnote bad">${esc(e.message)}</p>`}}
async function forumThreads(boardId,board){$('ftitle').textContent=board?board.name:'Board';$('fback').hidden=false;$('fback').onclick=()=>forumBoards();const b=$('fbody');b.innerHTML='<p class="fnote">Loading…</p>';
  try{const url=`/threads?board=${encodeURIComponent(boardId)}&limit=${THREADS_PAGE}`,d=await NET.forumGet(url);
    const canStart=!board?.staffPost||(myRole==='admin'||myRole==='moderator');
    b.innerHTML=(NET.hasSession()&&canStart?`<input id="ftitle2" class="ftext" maxlength="80" placeholder="New thread title…">${fPostBox('Start thread')}`:board?.staffPost?'<p class="fnote">Announcements are posted by the Hollowmere team. You can still reply to them.</p>':fPostBox('Start thread'))+(d.threads.length?'<div id="flist" style="display:flex;flex-direction:column;gap:6px"></div>':'<p class="fnote">No threads yet. Start the first one.</p>');
    if(!NET.hasSession())fBindLogin();
    if(d.threads.length){const list=$('flist');list.onclick=e=>{const el=e.target.closest('[data-t]');if(el)forumThread(+el.dataset.t,boardId,board)};
      showMore(list,d.threads,!!d.more,THREADS_PAGE,t=>`<button class="frow" data-t="${t.id}"><span class="ft">${esc(t.title)}</span><span class="fm">by ${esc(t.author)} · ${t.posts} post${t.posts===1?'':'s'} · last ${fwhen(t.lastAt)}</span></button>`,async last=>{const p=await NET.forumGet(`${url}&before=${last.id}`);return{rows:p.threads,more:p.more}})}
    const pb=$('fpost');if(pb)pb.onclick=async()=>{const note=$('fnote');try{const r=await NET.forumPost('/threads',{board:boardId,title:$('ftitle2').value,body:$('ftext').value});forumThread(r.id,boardId,board)}catch(e){note.textContent=e.message;note.classList.add('bad')}}}
  catch(e){b.innerHTML=`<p class="fnote bad">${esc(e.message)}</p>`}}
/* toEnd follows every page, so that a reply just posted is on screen. */
async function forumThread(id,boardId,board,toEnd){$('fback').hidden=false;const b=$('fbody');b.innerHTML='<p class="fnote">Loading…</p>';
  try{const url=`/threads/${id}?limit=${toEnd?200:POSTS_PAGE}`,after=async last=>{const p=await NET.forumGet(`${url}&after=${last.id}`);return{rows:p.posts,more:p.more}},d=await NET.forumGet(url);$('ftitle').textContent=d.thread.title;
    while(toEnd&&d.more&&d.posts.length){const p=await after(d.posts[d.posts.length-1]);d.posts.push(...p.rows);d.more=!!p.more&&p.rows.length>0}
    b.innerHTML='<div id="flist" style="display:flex;flex-direction:column;gap:6px"></div>'+fPostBox('Reply');
    showMore($('flist'),d.posts,!!d.more,POSTS_PAGE,p=>`<div class="fpost"><div class="fh"><b>${esc(p.author)}</b><span>${fwhen(p.at)}</span></div><p>${esc(p.body)}</p></div>`,after,toEnd);
    if(toEnd)$('flist').lastElementChild?.scrollIntoView({block:'nearest'});
    if(!NET.hasSession())fBindLogin();
    const pb=$('fpost');if(pb)pb.onclick=async()=>{const note=$('fnote');try{await NET.forumPost(`/threads/${id}/posts`,{body:$('ftext').value});forumThread(id,boardId,board,true)}catch(e){note.textContent=e.message;note.classList.add('bad')}};
    $('fback').onclick=()=>forumThreads(boardId,board)}
  catch(e){b.innerHTML=`<p class="fnote bad">${esc(e.message)}</p>`}}
function loginView(view,note){const L=$('login');L.classList.add('open');const f=(id,label,type='text',ac='')=>`<label>${label}<input id="${id}" type="${type}" autocomplete="${ac}" required></label>`;
  const v={
    start:`<h2 class="logo">Hollowmere</h2><p>Play online with others, or keep playing on this device.</p><div class="lrow"><button id="go-login" class="sel">Log in</button><button id="go-reg">Create account</button></div><button id="go-off" class="steel">Play offline</button><p class="note"><a href="/">← Back to the Hollowmere site</a> — forum, highscores and news live there.</p>`,
    login:`<h2>Log in</h2>${f('le','Email','email','email')}${f('lp','Password','password','current-password')}<div class="lrow"><button id="do-login" class="sel">Log in</button><button id="go-start">Back</button></div><button id="go-forgot" class="lnk">Forgot password?</button>`,
    reg:`<h2>Create account</h2>${f('rn','Character name','text','username')}${f('re','Email','email','email')}${f('rp','Password (10+ characters)','password','new-password')}<label>How you play<select id="rm"><option value="wayfarer">Wayfarer: the standard way</option><option value="lone_hearth">Lone Hearth: only use what you gather and earn yourself</option><option value="emberbound">Emberbound: one life, then you carry on as a Wayfarer</option></select></label><div class="lrow"><button id="do-reg" class="sel">Create</button><button id="go-start">Back</button></div>`,
    forgot:`<h2>Reset password</h2>${f('fe','Email','email','email')}<div class="lrow"><button id="do-forgot" class="sel">Send link</button><button id="go-login">Back</button></div>`,
    reset:`<h2>Choose a new password</h2>${f('np','New password (10+ characters)','password','new-password')}<div class="lrow"><button id="do-reset" class="sel">Save</button></div>`}[view];
  L.querySelector('.lb').innerHTML=v+`<p class="note">${esc(note||'')}</p><p class="note"><a href="/terms.html" target="_blank" rel="noopener">Terms of Use</a> · <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a></p>`;
  const on=(id,fn)=>{const b=$(id);if(b)b.onclick=async()=>{const n=L.querySelector('.note');n.textContent='…';try{await fn()}catch(e){n.textContent=e.message}}};
  on('go-login',()=>loginView('login'));on('go-reg',()=>loginView('reg'));on('go-start',()=>loginView('start'));on('go-forgot',()=>loginView('forgot'));on('go-off',async()=>closeLogin());
  on('do-login',async()=>{await NET.login($('le').value,$('lp').value);NET.connect(handlers)});
  on('do-reg',async()=>{const r=await NET.register($('re').value,$('rp').value,$('rn').value,$('rm').value);loginView('login',r.message)});
  on('do-forgot',async()=>{const r=await NET.requestReset($('fe').value);loginView('login',r.message)});
  on('do-reset',async()=>{await NET.resetPassword(new URLSearchParams(location.search).get('token')||'',$('np').value);history.replaceState(null,'',location.pathname.replace(/reset$/,''));loginView('login','Password changed. Log in with your new password.')})}
$('netst').onclick=()=>{if(!NET.online)loginView('start');else if(confirmLogout())0};
function confirmLogout(){dialog('<h2>Log out?</h2><p>Your character is saved on the server.</p><div class="row"><button id="lo" class="sel">Log out</button></div>',()=>{$('lo').onclick=async()=>{await NET.logout();closeDlg();loginView('start','Logged out.')}})}
(async()=>{const q=new URLSearchParams(location.search),tok=q.get('token');
  if(tok&&location.pathname.endsWith('/verify')){try{await NET.verify(tok);loginView('login','Email confirmed. You can log in now.')}catch(e){loginView('login',e.message)}history.replaceState(null,'','/');return}
  if(tok&&location.pathname.endsWith('/reset'))return loginView('reset');
  if(await NET.resume())NET.connect(handlers);else loginView('start')})();
}
