import { replanHollowmere } from './replan.js';
import { openSettlements } from './openup.js';
import { HOLLOWMERE_ANNEXES } from './hollowmere.js';
import { SANCTUM, WINGS, GODS, planSanctum } from './sanctum.js';
import { PALEHYTHE, PALEHYTHE_NAME, planPalehythe } from './palehythe.js';
import { CRUCIBLE, CRUCIBLE_NAME, planCrucible } from './crucible.js';
import { LONGNIGHT_BOUNDS, LONGNIGHT_NAME, planLongNight } from './longnight.js';
import { DROWNED, DROWNED_NAME, DROWNED_TOMBS, planDrowned, stairAt } from './drowned.js';
import { GALLOWS, GALLOWS_NAME, planGallows } from './gallows.js';
import { CONVOY, CONVOY_NAME, planConvoy } from './convoy.js';
import { FORGEWAR, FORGEWAR_NAME, planForgeWar } from './forgewar.js';
import { BASTION, BASTION_NAME, planBastion } from './bastion.js';
// Deterministic world generator for Hollowmere. The build runs it once and packs the result into
// world.bin (see codec.ts), which the server and the client both load; generate.d.ts is the contract.
// Everything here sticks to exactly-specified arithmetic (and our own sine) so that any machine
// that runs it builds the identical world.
export const WORLD_W = 2560, WORLD_H = 1920;
/** Land-cover regions, as stored in the world's `region` array. */
export const REGION = { PLAINS: 0, FOREST: 1, MARSH: 2, HIGHLANDS: 3, LAKES: 4, DEADWOOD: 5, ASHLANDS: 6, CRAGS: 7 };
/** Tiles to a cell of the coarse height grid carried by the world. */
export const LAND_STEP = 8;
/** The walled starter courtyard, south of Hollowmere: where a new arrival wakes (from the village centre), how far its walls stand from that spot, and where the gate is. */
export const COURT = { dx: 7, dy: 43, west: 11, east: 11, north: 14, south: 10, gateDx: -7, name: "Wayfarer's Reach" };

const TAU=6.283185307179586;
/** Sine from a polynomial: Math.sin may differ in its last bit between engines, this cannot. */
export function dsin(a){a=a-TAU*Math.floor(a/TAU+.5);if(a>TAU/4)a=TAU/2-a;else if(a<-TAU/4)a=-TAU/2-a;const q=a*a;return a*(1-q/6*(1-q/20*(1-q/42*(1-q/72))))}
export const dcos=a=>dsin(a+TAU/4);
export const dirNameFrom=(sx,sy)=>(x,y)=>{const a=Math.atan2(y-sy,x-sx),i=((Math.round(a/(Math.PI/4))%8)+8)%8;return['east','south-east','south','south-west','west','north-west','north','north-east'][i]};
const dist=(ax,ay,bx,by)=>Math.sqrt((ax-bx)*(ax-bx)+(ay-by)*(ay-by));
const hash=(x,y,s=0)=>{let h=(x*374761393+y*668265263+s*2246822519)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295};
/* value noise off a small precomputed lattice: the map is five million tiles, so lookups must be cheap */
const LAT=new Float32Array(65536);for(let j=0;j<256;j++)for(let i=0;i<256;i++)LAT[j<<8|i]=hash(i,j,9001);
const wv=(x,y,s)=>{const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),i0=(i+s*71)&255,j0=(j+s*113)&255,i1=(i0+1)&255,j1=(j0+1)&255,a=LAT[j0<<8|i0],b=LAT[j0<<8|i1],c=LAT[j1<<8|i0],d=LAT[j1<<8|i1];return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v};
const wf=(x,y,s)=>wv(x,y,s)*.55+wv(x*2.1,y*2.1,s+1)*.3+wv(x*4.3,y*4.3,s+2)*.15;

const DIRS8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
/* Tile cost for road building; negative is impassable. */
const COST=[1,7,.3,1.2,-1,-1,1.4,.3,2,-1,.25,.25,-1];

/** A* over a W by H grid. `step(from, to, dx, dy)` prices a move (negative forbids it). Buffers are reused. */
function makeAstar(){
  let size=0,g,from,seen,done,gen=0,hf=new Float32Array(1<<16),hk=new Int32Array(1<<16),n=0;
  const push=(f,k)=>{if(n===hf.length){const a=new Float32Array(n*2),b=new Int32Array(n*2);a.set(hf);b.set(hk);hf=a;hk=b}
    let i=n++;while(i>0){const p=(i-1)>>1;if(hf[p]<=f)break;hf[i]=hf[p];hk[i]=hk[p];i=p}hf[i]=f;hk[i]=k};
  const pop=()=>{const top=hk[0],f=hf[--n],k=hk[n];let i=0;for(;;){let m=i*2+1;if(m>=n)break;if(m+1<n&&hf[m+1]<hf[m])m++;if(hf[m]>=f)break;hf[i]=hf[m];hk[i]=hk[m];i=m}hf[i]=f;hk[i]=k;return top};
  return(W,H,sx,sy,tx,ty,step,weight)=>{
    if(W*H>size){size=W*H;g=new Float32Array(size);from=new Int32Array(size);seen=new Uint32Array(size);done=new Uint32Array(size)}
    const s=sy*W+sx,t=ty*W+tx;gen++;n=0;g[s]=0;seen[s]=gen;from[s]=s;push(0,s);
    while(n){const c=pop();if(done[c]===gen)continue;done[c]=gen;if(c===t){const p=[];for(let k=c;k!==s;k=from[k])p.push(k);p.push(s);return p.reverse()}
      const cx=c%W,cy=(c/W)|0;
      for(let d=0;d<8;d++){const dx=DIRS8[d][0],dy=DIRS8[d][1],nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const m=ny*W+nx;if(done[m]===gen)continue;
        const cost=step(c,m,dx,dy);if(cost<0)continue;const ng=g[c]+cost;
        if(seen[m]!==gen||ng<g[m]){seen[m]=gen;g[m]=ng;from[m]=c;const ax=nx>tx?nx-tx:tx-nx,ay=ny>ty?ny-ty:ty-ny;push(ng+((ax>ay?ax:ay)+.41*(ax<ay?ax:ay))*weight,m)}}}
    return null};
}

/** Every tile that can be walked to from (sx,sy) without cutting corners. */
function flood(W,H,tiles,obj,sx,sy){
  const N=W*H,reach=new Uint8Array(N),q=new Int32Array(N),open=new Uint8Array(N);
  for(let i=0;i<N;i++){const t=tiles[i];open[i]=t!==1&&t!==5&&t!==9&&t!==12&&t<14&&!obj[i]?1:0}
  let head=0,tail=0;const s=sy*W+sx;q[tail++]=s;reach[s]=1;
  const visit=m=>{if(!reach[m]&&open[m]){reach[m]=1;q[tail++]=m}};
  while(head<tail){const c=q[head++];/* four directions cover everything: a diagonal step needs both corners open */
    if(c%W<W-1)visit(c+1);if(c%W>0)visit(c-1);if(c+W<N)visit(c+W);if(c>=W)visit(c-W)}
  return reach}

/* ---------- the plan of Wyrdmere, in tiles of the full-size map ---------- */
const KINDN={city:'City',town:'Town',village:'Village'},RAD={village:9,town:13,city:17};
/* name, kind, place, and the material tier its own countryside yields */
const PLAN=[
  ['Hollowmere','village',1280,1190,1],
  ['Aldermere','city',2200,1400,5],['Kestrelgate','city',2180,740,5],['Varnholt','city',1560,1740,3],
  ['Brackenford','town',1560,780,2],['Duskwater','town',650,1200,3],['Embervale','town',800,790,4],['Stonereach','town',2060,1765,4],['Thistlecombe','town',1750,1310,3],
  ['Fernwick','village',420,1640,3],['Mossbank','village',310,850,3],['Reedholm','village',1080,1520,2],['Cinderlea','village',780,1720,4],['Owlbrook','village',1790,985,3],
  ['Larkhollow','village',1885,635,3],['Gorsefield','village',270,1340,4],['Pebblecross','village',1040,655,2],['Wyndle','village',1330,705,2]];
/* forests, marsh, highlands and lakes big enough to read on a map: [kind, x, y, rx, ry, name] */
const AREAS=[
  [1,520,985,300,235,'Thornwood'],[1,1530,650,330,125,'Kingswood'],[1,2225,1610,290,235,'Eastwood'],[1,1470,1500,185,135,'Bramble Holt'],[1,850,1360,160,120,'Hazel Deeps'],
  [2,650,1630,420,215,'The Sedgemire'],[3,2150,1055,330,300,'The Stonebacks'],[3,330,1150,190,170,'Cold Fells'],[4,1040,930,310,215,'The Meres'],
  [5,520,300,600,300,'Gallows Wood'],[6,1330,270,430,300,'The Ashen Flats'],[7,2090,285,560,310,'The Black Crags']];
const LABELS=[[0,1500,1150,'Greenmarch'],[0,1080,1270,'The Lowmead'],[0,1800,1640,'Southdowns']];
/* rivers, source to mouth: every one ends in the sea */
const RIVERS=[
  [[1180,120],[1095,330],[1150,520],[1090,760],[1070,930],[1000,1100],[950,1330],[1000,1600],[945,1919]],
  [[2200,230],[2050,400],[2085,620],[2030,860],[2070,1000],[2320,1180],[2559,1210]],
  [[1470,900],[1420,1060],[1450,1210],[1360,1400],[1345,1640],[1290,1919]],
  [[1070,930],[840,1020],[600,1085],[420,1120],[180,1065],[0,1030]],
  [[800,160],[610,300],[420,340],[230,420],[0,400]],
  [[1980,1200],[1900,1450],[1830,1620],[1840,1919]]];
/* [x, y, rx, ry] */
const LAKES=[[1060,925,105,62],[905,1015,55,42],[1205,860,60,38],[990,1060,30,24],[1900,360,55,32],[720,420,62,36],[2330,420,42,34],[1640,470,44,28],[640,1560,48,30],[560,1700,36,26]];
/* bites out of the coast: [x, y, radius] */
const BAYS=[[20,700,260],[2559,940,230],[1150,1919,190],[2420,1919,230],[0,1780,250],[1620,0,150],[0,120,210],[2559,180,200],[520,1919,130],[40,1520,120]];
/* the roads north, and how far up each gets before it is lost: [from, x, y] */
const NORTH=[['Mossbank',420,320],['Pebblecross',900,300],['Wyndle',1350,200],['Larkhollow',1900,330],['Kestrelgate',2350,300]];
const WARDEN_AT=[1420,412];
const TREES=['ash','oak','yew','ironwood','silverbark','ghostwood','starwood','celestial'];
const ROCKS=['tin','copper','iron','coal','cobalt','gold','gloomstone','void'];
/* the rock of each tier (1 is tin or copper; cobalt covers 4 and 5) */
const TIER_ROCK=['tin','iron','coal','cobalt','cobalt'];

const npcAt=(k,name,home,dx,dy)=>[{t:'npc',k,name},home,dx,dy],works=(k,home,dx,dy)=>[{t:'works',k},home,dx,dy];
/* the Deepwild begins at row 556: the far beacon stands a few steps south of it, seen from Thistlecombe (row 1310) */
const GATE_Y=560-1310;
/* [object, settlement, east, south] from its centre */
const WORKS=[
  npcAt('miller','Gam the Miller','Thistlecombe',-4,7),works('hopper','Thistlecombe',-6,8),works('crock','Thistlecombe',-9,9),works('cellar','Thistlecombe',-6,3),works('thistle_gap','Thistlecombe',-13,2),
  npcAt('courier','Sib the Courier','Fernwick',3,-4),works('fernwick_gap','Fernwick',9,-4),npcAt('tanner','Osgar the Tanner','Fernwick',-6,-4),works('tannery','Fernwick',-8,-4),
  npcAt('fletcher','Widow Anse','Fernwick',6,4),works('bench','Fernwick',7,6),works('brine_vat','Fernwick',-4,9),
  npcAt('spinner','Mother Tace','Larkhollow',-4,0),works('wheel','Larkhollow',-6,0),npcAt('shepherd','Hob the Shepherd','Larkhollow',4,4),works('larkhollow_stile','Larkhollow',9,4),
  works('kestrel_stile','Kestrelgate',0,-19),
  npcAt('mason','Berrin the Mason','Pebblecross',-4,-2),works('basin','Pebblecross',-6,-2),
  npcAt('boatman','Aud the Boatman','Reedholm',-6,-4),  npcAt('crofter','Widow Perrin','Mossbank',3,-4),  npcAt('watchman','Coll the Watchman','Kestrelgate',-7,3),  npcAt('slagger','Bettany Slag','Cinderlea',5,-4),  npcAt('orchardman','Old Fenwick','Aldermere',-7,4),  npcAt('trapper','Mag the Trapper','Reedholm',5,5),  npcAt('smuggler','Quiet Rell','Duskwater',-8,5),  npcAt('sawyer','Hew the Sawyer','Gorsefield',-4,3),
  works('reed_dugout','Reedholm',-10,-3),works('moss_dugout','Mossbank',6,-4),works('soil_bed','Mossbank',-5,4),works('kestrel_ladder','Kestrelgate',-19,0),works('bracken_ladder','Brackenford',0,18),works('east_anvil','Cinderlea',13,-4),works('orchard_gate','Aldermere',-19,2),works('orchard_far','Stonereach',0,-19),works('depot','Stonereach',-12,13),works('traps','Reedholm',7,8),works('dusk_crevice','Duskwater',-18,4),works('gorse_crevice','Gorsefield',5,-6),works('planer','Gorsefield',-6,4),works('kiln','Embervale',-6,8),
  npcAt('bogwife','Sunniva Bog','Mossbank',5,5),  npcAt('salter','Gudge the Salter','Duskwater',7,6),  npcAt('steelman','Osric Scrap','Varnholt',-6,8),  npcAt('rookkeeper','Nan Rook','Kestrelgate',7,4),  npcAt('potter','Ysolde the Potter','Aldermere',7,5),  npcAt('burner','Black Tam','Cinderlea',-5,-4),  npcAt('ostler','Garth the Ostler','Gorsefield',4,4),  npcAt('weaver','Blind Edda','Reedholm',-6,6),  npcAt('mason','Hulda the Mason','Stonereach',6,5),
  works('bog_cut','Mossbank',6,7),works('smokehouse','Duskwater',9,6),works('basin_recycle','Varnholt',-8,8),works('wall_walk','Kestrelgate',19,0),works('owl_stair','Owlbrook',0,-6),works('clay_pit','Aldermere',9,6),works('charcoal_kiln','Cinderlea',-7,-4),works('strongroom','Gorsefield',6,5),works('sedge_loom','Reedholm',-8,6),works('grinder','Stonereach',8,6),works('compost','Aldermere',-9,5),works('bellows','Embervale',7,7),works('beacon','Thistlecombe',7,-6),
    npcAt('apothecary','Mistress Yeld','Thistlecombe',5,6),works('basin_rack','Thistlecombe',7,7),npcAt('herbalist','Old Sorrel','Larkhollow',6,-4),
  works('gate_beacon','Thistlecombe',0,GATE_Y),
  /* what the medium and long quests open (game-data unlocks-tales.ts) */
  ...[['coal_truck','Cinderlea',6,6],['steam_hammer','Cinderlea',-7,5],['infernal_basin','Cinderlea',8,-6],['brewery','Thistlecombe',8,-8],['granite_basin','Stonereach',7,5],
    ['keep_net','Reedholm',6,7],['strongbox','Reedholm',-7,6],['reed_jetty','Reedholm',-8,-5],['mushroom_cave','Mossbank',6,-6],['seam','Embervale',6,6],['yew_stack','Varnholt',8,7],['sluice','Varnholt',-8,6],
    ['poacher_stash','Aldermere',7,-8],['herb_patch','Aldermere',-9,-6],['fletch_depot','Aldermere',9,6],['alder_mooring','Aldermere',-9,8],['silo','Gorsefield',6,5],['vial_rack','Fernwick',-10,3],
    ['freight_depot','Kestrelgate',8,6],['munitions','Kestrelgate',-8,6],['outpost_vault','Kestrelgate',-30,-188],['backroom_vault','Larkhollow',8,-6],['silk_loom','Larkhollow',-8,6],
    ['spirit_pier','Duskwater',7,7],['mooring_pier','Duskwater',-8,7]].map(([k,home,dx,dy])=>works(k,home,dx,dy))];
/* rats come up behind the Thistlecombe tavern */
export const CELLAR_RATS={home:'Thistlecombe',at:[[-12,9],[-11,10],[-13,8],[-10,11],[-12,11],[-14,10]]};

export function generateWorld(W = WORLD_W, H = WORLD_H) {
const N=W*H,kx=W/WORLD_W,ky=H/WORLD_H,X=v=>Math.round(v*kx),Y=v=>Math.round(v*ky);
const deepwildY=Y(556);
const level=y=>y<deepwildY?1+Math.floor((deepwildY-1-y)/10):0;
const tiles=new Uint8Array(N),obj=new Array(N).fill(null);
const id=(x,y)=>y*W+x,inb=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const setT=(x,y,t)=>{if(inb(x,y))tiles[id(x,y)]=t};
const tl=(x,y)=>inb(x,y)?tiles[id(x,y)]:1;
const rect=(x0,y0,x1,y1,t)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)setT(x,y,t)};
const put=(x,y,o)=>{if(inb(x,y))obj[id(x,y)]=o};
// 0 grass 1 water 2 path 3 sand 4 floor 5 wall 6 rocky 7 bridge 8 mud 9 boulder 10 road 11 paving 12 city wall
let rs=20261220;const rng=()=>{rs=rs+0x6D2B79F5|0;let t=Math.imul(rs^rs>>>15,1|rs);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const RI=(a,b)=>a+Math.floor(rng()*(b-a+1));

/* ---------- the continent: sea, regions, hills, rivers and lakes ---------- */
const land=new Float32Array(N),region=new Uint8Array(N);
const areas=AREAS.map(([k,x,y,rx,ry,name])=>({k,x:X(x),y:Y(y),rx:rx*kx,ry:ry*ky,name}));
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const u=(x-W/2)/(W/2)+(wf(x/330,y/330,1)-.5)*.17,w=(y-H/2)/(H/2)+(wf(x/330,y/330,5)-.5)*.17;
  land[y*W+x]=1-Math.sqrt(Math.sqrt(u*u*u*u+w*w*w*w))*.985+(wf(x/190,y/190,3)-.5)*.36+(wf(x/34,y/34,6)-.5)*.1}
/* raise or sink a disc of the height field: f(falloff, old) */
const disc=(cx,cy,r,f)=>{for(let y=Math.max(0,cy-r);y<=Math.min(H-1,cy+r);y++)for(let x=Math.max(0,cx-r);x<=Math.min(W-1,cx+r);x++){const d=dist(x,y,cx,cy)+(wf(x/38,y/38,8)-.5)*r*.6;if(d<r)land[y*W+x]=f(1-d/r,land[y*W+x])}};
for(const[x,y,r]of BAYS)disc(X(x),Y(y),r,(k,v)=>v-Math.min(1,k*2)*.75);
for(const[,,px,py]of PLAN)disc(X(px),Y(py),110,(k,v)=>Math.max(v,.08+Math.min(.34,k*.6)));
for(let y=0;y<H;y++){const deep=y<deepwildY,b=deep?(deepwildY-y)/deepwildY:0;
for(let x=0;x<W;x++){const i=y*W+x,v=land[i];
  if(v<.12||x<3||y<3||x>W-4||y>H-4){tiles[i]=1;continue}
  const wx=x+(wf(x/120,y/120,11)-.5)*230,wy=y+(wf(x/120,y/120,23)-.5)*230;
  let k=deep?5:0,bd=deep?9:1;for(let a=0;a<areas.length;a++){const q=areas[a];if((q.k>4)!==deep)continue;const dx=(wx-q.x)/q.rx,dy=(wy-q.y)/q.ry,d=dx*dx+dy*dy;if(d<bd){bd=d;k=q.k}}
  region[i]=k;let t=0;
  if(k===2){if(wv(x/9,y/9,31)>.68&&wv(x/47,y/47,33)>.34)t=1;else if(wf(x/19,y/19,32)>.43)t=8}
  else if(k===3||k===7){const r=wf(x/62,y/62,13)-.5;
    if(r<.014&&r>-.014&&wv(x/21,y/21,14)<.55)t=9;else if(wf(x/28,y/28,15)>(k===7?.5-b*.12:.47))t=6;else if(k===7&&wv(x/17,y/17,16)>.73-b*.15)t=8}
  else if(k===6){/* bare ash pans cut with stony reefs */
    const q=wf(x/44,y/44,47);if(q>.43-b*.1)t=8;else if(q<.36)t=6;if(wv(x/6,y/6,45)>.91-b*.05)t=9}
  else if(deep){/* dead ground and bare stone take over the further north you go */
    if(wf(x/37,y/37,41)>.68-b*.22)t=8;else if(wf(x/21,y/21,43)>.71-b*.18)t=6;else if(wv(x/6,y/6,45)>.89-b*.06)t=9}
  else if(k===1){if(wf(x/24,y/24,9)>.66)t=8}
  else{if(k===4&&wf(x/34,y/34,51)>.69)t=1;else if(wf(x/33,y/33,13)>.71)t=6;else if(wf(x/27,y/27,17)>.74)t=8;else if(hash(x,y,52)<.0008)t=9}
  tiles[i]=t}}
for(const[cx,cy,rx,ry]of LAKES){const lx=X(cx),ly=Y(cy);for(let y=ly-ry*2;y<=ly+ry*2;y++)for(let x=lx-rx*2;x<=lx+rx*2;x++){if(!inb(x,y)||land[id(x,y)]<.12)continue;
  const dx=(x-lx)/rx,dy=(y-ly)/ry,d=dx*dx+dy*dy+(wf(x/31,y/31,61)-.5)*2.6+(wf(x/11,y/11,63)-.5)*.8;if(d<1)setT(x,y,1);else if(d<1.18&&tl(x,y)!==1)setT(x,y,hash(x,y,62)<.6?3:8)}}
/* a band of water along a wandering line, with a plank crossing every so often to keep the wilds walkable */
function stream(P,wind,r0,r1,every,seed){const line=[];let len=0,run=0;
  for(let i=1;i<P.length;i++)len+=dist(P[i-1][0],P[i-1][1],P[i][0],P[i][1]);
  /* the wander is added to x and y separately, so the water stays unbroken round every bend */
  const sway=(d,axis)=>(wv(d/85,seed*7.3+axis*19,21)-.5)*wind+(wv(d/24,seed*3.1+axis*29,24)-.5)*wind*.3;
  for(let i=1;i<P.length;i++){const[ax,ay]=P[i-1],[bx,by]=P[i],l=dist(ax,ay,bx,by);if(!l)continue;
    for(let s=0;s<l;s+=.6){const q=s/l,d=run+s,fade=Math.min(1,Math.min(d,len-d)/70);
      line.push([ax+(bx-ax)*q+sway(d,0)*fade,ay+(by-ay)*q+sway(d,1)*fade,d/len])}run+=l}
  for(const[px,py,f]of line){const rad=r0+f*(r1-r0),ri=Math.ceil(rad)+1;for(let j=-ri;j<=ri;j++)for(let i=-ri;i<=ri;i++){const x=Math.round(px)+i,y=Math.round(py)+j;if(!inb(x,y))continue;const d=dist(x,y,px,py);
    if(d<=rad)tiles[y*W+x]=1;else if(d<=rad+1.3&&tiles[y*W+x]!==1&&hash(x,y,22)<.3)tiles[y*W+x]=hash(x,y,23)<.5?3:8}}
  for(let k=every>>1;k<line.length-10;k+=every){const[px,py]=line[k],[qx,qy]=line[k+6],across=Math.abs(qx-px)>Math.abs(qy-py),x=Math.round(px),y=Math.round(py);
    let a=0,z=0;const at=d=>across?tl(x,y+d):tl(x+d,y);while(a<18&&at(-a)===1)a++;while(z<18&&at(z)===1)z++;if(a<18&&z<18&&at(0)===1)for(let d=-a;d<=z;d++)if(across)setT(x,y+d,7);else setT(x+d,y,7)}}
RIVERS.forEach((pts,r)=>stream(pts.map(([x,y])=>[X(x),Y(y)]),90,1.6,4.2,170,r+1));
/* brooks: short streams wandering downhill to the sea from all over the lowlands */
for(let n=0,tr=0;n<70&&tr<1500;tr++){let x=60+hash(tr,1,30)*(W-120),y=60+hash(tr,2,30)*(H-120);if(land[id(x|0,y|0)]<.3||PLAN.some(p=>dist(x,y,X(p[2]),Y(p[3]))<75))continue;
  let a=Math.floor(hash(tr,3,30)*8)*TAU/8;const pts=[[x,y]];
  for(let s=0;s<14;s++){a+=(hash(tr,s,31)-.5)*1.3;const nx=x+dcos(a)*22,ny=y+dsin(a)*22;if(!inb(nx|0,ny|0)||PLAN.some(p=>dist(nx,ny,X(p[2]),Y(p[3]))<60))break;x=nx;y=ny;pts.push([x,y]);if(tl(x|0,y|0)===1)break}
  if(pts.length<5)continue;n++;stream(pts,16,.6,1.3,46,100+n)}
/* beaches: a chamfer pass measures every tile's distance from the sea */
{const d=new Uint8Array(N).fill(9);for(let i=0;i<N;i++)if(land[i]<.12)d[i]=0;
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,m=Math.min(d[i-1],d[i-W],d[i-W-1],d[i-W+1])+1;if(m<d[i])d[i]=m}
  for(let y=H-2;y>0;y--)for(let x=W-2;x>0;x--){const i=y*W+x,m=Math.min(d[i+1],d[i+W],d[i+W+1],d[i+W-1])+1;if(m<d[i])d[i]=m}
  for(let i=0;i<N;i++)if(tiles[i]!==1&&d[i]<=(region[i]===3||region[i]===7?2:4))tiles[i]=3}

/* ---------- settlements ---------- */
const FIRST=['Aldric','Bryn','Cora','Dellan','Edda','Fenna','Garrick','Hesper','Ivo','Jessa','Kael','Liora','Maddox','Nell','Orrin','Pella','Quill','Rowan','Sable','Tamsin','Ulric','Vesna','Wynn','Yara','Zeb','Marek','Elsbeth','Torven'];
function clearOk(x,y,c){if(x-c<4||y-c<4||x+c>W-5||y+c>H-5)return false;if(land[id(x,y)]<.3)return false;let w=0;for(let j=-c;j<=c;j++)for(let i=-c;i<=c;i++)if(tl(x+i,y+j)===1){if(land[id(x+i,y+j)]<.14)return false;w++}return w<=(2*c+1)**2*.03}
/* each settlement takes the clear ground nearest its place on the plan */
const SETT=PLAN.map(([name,type,px,py,tier])=>{const tx=X(px),ty=Y(py),c=RAD[type]+2;let at=null;
  for(let r=0;r<=60&&!at;r+=3)for(let j=-r;j<=r&&!at;j+=3)for(let i=-r;i<=r;i+=3)if(Math.max(Math.abs(i),Math.abs(j))===r&&clearOk(tx+i,ty+j,c)){at=[tx+i,ty+j];break}
  if(!at)at=[tx,ty];const s={x:at[0],y:at[1],type,name,r:name==='Hollowmere'?18:RAD[type],tier};if(name==='Hollowmere')s.rr=18;if(name==='Varnholt')s.capital=true;return s});
const START=SETT[0];
const HOUSES=[];
const ROOFC={village:[0x8a7650,0x7a6a48,0x6e6040],town:[0x8a4f3a,0x9a5a40,0x7a4634],city:[0x4a5262,0x3f4656,0x55505a]};
const fname=()=>FIRST[Math.floor(rng()*FIRST.length)];
const LOOKS=[0x5a4a3a,0x3a4a5a,0x6a3a3a,0x3a5a42,0x5a5a6a,0x7a6a4a,0x4a3a5a,0x2f4f4f];
const START_LAYOUT=[[-9,-8,-3,-3,'bank'],[3,-8,9,-3,'shop'],[-9,3,-3,8,'smithy'],[3,3,9,8,'elder'],[-17,-9,-12,-4,'inn'],[12,4,17,9,'house'],[-17,4,-12,9,'house'],[12,-9,17,-4,'house']];
function stampHouse(s,x0,y0,x1,y1,kind,force){const{x:cx,y:cy,type}=s,big=type!=='village',pv=big?11:2,r=s.r;
  if(!force){for(let y=y0-1;y<=y1+1;y++)for(let x=x0-1;x<=x1+1;x++)if(tl(x,y)!==0)return false}
  else for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(tl(x,y)===1||!inb(x,y))return false;
  if(kind==='smithy')rect(x0,y0,x1,y1,4);else{rect(x0,y0,x1,y1,5);rect(x0+1,y0+1,x1-1,y1-1,4)}
  const hx=(x0+x1)/2,hy=(y0+y1)/2,ddx=cx-hx,ddy=cy-hy;let dx,dy,sx,sy;
  if(Math.abs(ddx)>Math.abs(ddy)){sx=ddx>0?1:-1;sy=0;dx=ddx>0?x1:x0;dy=Math.round(hy)}else{sx=0;sy=ddy>0?1:-1;dy=ddy>0?y1:y0;dx=Math.round(hx)}
  setT(dx,dy,4);for(let k=1;k<=r+4;k++){const px=dx+sx*k,py=dy+sy*k,t=tl(px,py);if(t!==0&&t!==3&&t!==8&&t!==6)break;setT(px,py,pv)}
  const rc=ROOFC[type];HOUSES.push([x0,y0,x1,y1,s===START?[0x8a7650,0x6e6040,0x7a5a3a][HOUSES.length%3]:rc[Math.floor(rng()*rc.length)],kind]);
  const ins=[];for(let y=y0+1;y<y1;y++)for(let x=x0+1;x<x1;x++)if(Math.abs(x-dx)+Math.abs(y-dy)>1)ins.push([x,y]);ins.sort((a,b)=>(Math.abs(b[0]-dx)+Math.abs(b[1]-dy))-(Math.abs(a[0]-dx)+Math.abs(a[1]-dy)));
  const face=Math.atan2(dx-hx,dy-hy);const n=(k,ex)=>Object.assign({t:'npc',k,face,home:s.name},ex||{});const at=i=>ins[Math.min(i,ins.length-1)];
  if(kind==='bank'){put(...at(0),{t:'chest'});put(...at(1),{t:'chest'});put(...at(3),n('banker',s===START?null:{name:'Banker '+fname()}))}
  else if(kind==='shop')put(...at(2),n('trader',s===START?null:{name:fname()+' the Trader'}));
  else if(kind==='smithy'){put(...at(0),{t:'furnace'});put(...at(1),{t:'anvil'});put(...at(2),{t:'range'});if(s===START)put(...at(4),n('smith',{name:'Brannoc the Smith'}))}
  else if(kind==='elder')put(...at(1),n('elder'));
  else if(kind==='inn'){put(...at(2),n('inn',{name:s===START?'Hesta the Innkeeper':fname()+' the Innkeeper'}));put(...at(0),{t:'range'})}
  else if(rng()<.6)put(...at(Math.floor(rng()*ins.length)),n('villager',{name:fname(),look:LOOKS[Math.floor(rng()*LOOKS.length)]}));
  return true}
function buildSettlement(s){const{x:cx,y:cy,r,type}=s,big=type!=='village',st=big?10:2,pv=big?11:2;
  for(let j=-r-3;j<=r+3;j++)for(let i=-r-3;i<=r+3;i++)if(tl(cx+i,cy+j)!==1||(Math.abs(i)<=r+2&&Math.abs(j)<=r+2))setT(cx+i,cy+j,0);
  for(let i=-r;i<=r;i++)for(const w of big?[0,1]:[0]){setT(cx+i,cy+w,st);setT(cx+w,cy+i,st)}
  const pr=type==='city'?3:type==='town'?2:s===START?2:1;rect(cx-pr,cy-pr,cx+pr+(big?1:0),cy+pr+(big?1:0),pv);
  if(s.capital)for(let j=-10;j<=10;j++)for(let i=-10;i<=10;i++){if(i*i+j*j>100)continue;const t=tl(cx+i,cy+j);if(t===0||t===st||t===pv)setT(cx+i,cy+j,pv)}
  if(type==='city'){const R=r+2;for(let i=-R;i<=R+1;i++)for(const[a,b]of[[i,-R],[i,R+1],[-R,i],[R+1,i]]){const gx=Math.abs(a)<=2||a===3,gy=Math.abs(b)<=2||b===3;if((a===-R||a===R+1)&&gy)continue;if((b===-R||b===R+1)&&gx)continue;setT(cx+a,cy+b,12)}}
  if(s===START)for(const[a,b,c,d,k]of START_LAYOUT)stampHouse(s,cx+a,cy+b,cx+c,cy+d,k,true);
  else{const kinds=type==='city'?['bank','shop','smithy','inn']:type==='town'?['bank','shop','smithy','inn']:(rng()<.6?['shop','inn']:['inn']);
    const want=type==='city'?20:type==='town'?11:6;let made=0;
    for(let tr=0;tr<2500&&made<want;tr++){const w=RI(5,7),h=RI(5,6),x0=cx+RI(-r,r-w+1),y0=cy+RI(-r,r-h+1),x1=x0+w-1,y1=y0+h-1;
      if(Math.max(Math.abs(x0-cx),Math.abs(x1-cx),Math.abs(y0-cy),Math.abs(y1-cy))>r+1)continue;if(stampHouse(s,x0,y0,x1,y1,kinds[made]||'house'))made++}}
  if(type==='city'){if(!s.capital)put(cx+2,cy+2,{t:'fountain'})}else if(s===START){put(cx+2,cy+2,{t:'well'});put(cx-1,cy-1,{t:'hearth',lit:false})}else put(cx+(big?2:1),cy+(big?2:1),{t:'well'});
  if(s.capital){ /* the Exchange's fixed furniture goes down before any NPC or dressing, so nothing lands on its tiles */
    const free0=(x,y)=>(tl(x,y)===st||tl(x,y)===pv)&&!obj[id(x,y)];
    for(const[a,b]of[[5,0],[-5,0],[0,5],[0,-5]]){const x=cx+a,y=cy+b;if(free0(x,y))put(x,y,{t:'booth',home:s.name,face:Math.atan2(a,b)})}
    for(const[gx,gy,fc]of[[9,1,0],[-9,1,0],[1,9,Math.PI/2],[1,-9,Math.PI/2]]){const x=cx+gx,y=cy+gy;if(free0(x,y))put(x,y,{t:'arch',home:s.name,face:fc})}
    for(const[gx,gy]of[[9,-1],[-9,-1],[-1,9],[-1,-9]]){const x=cx+gx,y=cy+gy;if(free0(x,y))put(x,y,{t:'archpost',home:s.name})}
    const BRK=['Ada Vane','Tom Ashworth','Nell Barrow','Jack Merrit'];
    [[4,0],[-4,0],[0,4],[0,-4]].forEach(([a,b],bi)=>{const x=cx+a,y=cy+b;if(free0(x,y))put(x,y,{t:'npc',k:'broker',name:BRK[bi],home:s.name,face:Math.atan2(a,b)})});
  }
  if(type==='town')put(cx-2,cy-2,{t:'npc',k:'reeve',name:'Reeve '+fname(),home:s.name,face:.8});
  if(type==='city')put(cx-3,cy-2,{t:'npc',k:'captain',name:'Captain '+fname(),home:s.name,face:.8});
  for(let k=0;k<(s.capital?9:type==='city'?5:type==='town'?3:s===START?3:1);k++){for(let tr=0;tr<80;tr++){const x=cx+RI(-r,r),y=cy+RI(-r,r),t=tl(x,y);if((t===st||t===pv)&&!obj[id(x,y)]&&Math.abs(x-cx)+Math.abs(y-cy)>2){put(x,y,{t:'npc',k:'villager',name:fname(),look:LOOKS[Math.floor(rng()*LOOKS.length)],home:s.name,face:rng()*6.28});break}}}
  /* Market stalls and street dressing, placed last so the houses never move. Stalls ring the
     plaza off the cross streets; props scatter on streets and plaza, never beside a doorway. */
  const clear=(x,y)=>{const t=tl(x,y);if(t!==st&&t!==pv)return false;if(obj[id(x,y)])return false;
    for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const q=tl(x+a,y+b);if(q===4||q===5)return false}return true};
  const dress=(mk,n,band,cross)=>{let done=0;for(let tr=0;tr<160&&done<n;tr++){const x=cx+RI(-r,r),y=cy+RI(-r,r);if(!clear(x,y))continue;const md=Math.abs(x-cx)+Math.abs(y-cy);if(md<band)continue;if(!cross&&(x===cx||y===cy))continue;put(x,y,mk(x,y));done++}};
  dress((x,y)=>({t:'stall',home:s.name,face:Math.atan2(cx-x,cy-y)}),s.capital?0:type==='city'?4:type==='town'?3:(rng()<.6?1:0),3,false);
  dress(()=>({t:'signpost',home:s.name}),1,3,true);
  dress(()=>({t:'bench'}),type==='city'?3:type==='town'?2:1,2,true);
  dress(()=>({t:'crates'}),type==='city'?3:2,2,true);
  dress(()=>({t:'barrels'}),2,2,true);
  if(s.capital){ /* the Exchange: pavilion at the heart, ringed by stalls, braziers and lamps */
    put(cx,cy,{t:'pavilion',core:1,home:s.name});
    for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])put(cx+a,cy+b,{t:'pavilion',home:s.name});
    const free=(x,y)=>(tl(x,y)===st||tl(x,y)===pv)&&!obj[id(x,y)];
    for(const[a,b]of[[7,0],[-7,0],[0,7],[0,-7],[5,5],[5,-5],[-5,5],[-5,-5]]){const x=cx+a,y=cy+b;if(free(x,y))put(x,y,{t:'stall',home:s.name,face:Math.atan2(cx-x,cy-y),ex:1})}
    for(const[a,b]of[[4,4],[4,-4],[-4,4],[-4,-4]]){const x=cx+a,y=cy+b;if(free(x,y))put(x,y,{t:'brazier',home:s.name})}
    for(const[a,b]of[[9,0],[-9,0],[0,9],[0,-9]]){const x=cx+a,y=cy+b;if(free(x,y))put(x,y,{t:'lamp',home:s.name})}
    {const x=cx+3,y=cy+9;if(free(x,y))put(x,y,{t:'board',home:s.name,face:Math.atan2(cx-x,cy-y)})}
    for(const[a,b]of[[7,7],[-7,-7]]){const x=cx+a,y=cy+b;if(free(x,y))put(x,y,{t:'fountain'})}
  }
}
SETT.forEach(buildSettlement);
put(START.x+1,START.y-2,{t:'npc',k:'wren',face:Math.PI,home:START.name});
/* the Elderspire shrine (Renown rewards): the first open paving near the well that walls in no doorway */
{const open=(x,y)=>(tl(x,y)===0||tl(x,y)===2)&&!obj[id(x,y)];
  const spot=[[-2,2],[-3,2],[-2,3],[3,-2],[-3,-3],[4,2],[-4,1],[2,4]].map(([a,b])=>[START.x+a,START.y+b]).find(([x,y])=>{for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(!open(x+i,y+j))return false;return true});
  if(spot)put(spot[0],spot[1],{t:'elderspire'})}

/* ---------- roads: a coarse route over 8-tile cells first, then each stretch refined tile by tile ---------- */
const astar=makeAstar();
const C=8,CW=Math.ceil(W/C),CH=Math.ceil(H/C),ground=new Float32Array(CW*CH),paved=new Uint8Array(CW*CH);
for(let cy=0;cy<CH;cy++)for(let cx=0;cx<CW;cx++){let water=0,rock=0,sea=0;for(let j=1;j<C;j+=2)for(let i=1;i<C;i+=2){const x=cx*C+i,y=cy*C+j,t=tl(x,y);if(t===1){water++;if(!inb(x,y)||land[id(x,y)]<.12)sea++}else if(t===9)rock++}
  ground[cy*CW+cx]=sea>6?400:1+water*.9+rock*.5+wv(cx/3.5,cy/3.5,71)*1.6}
/* the tile to route through in a cell: an existing road if there is one, else open ground near its middle */
function waypoint(c){let x0=(c%CW)*C,y0=((c/CW)|0)*C;let best=null,bs=1e9;
  /* off a fresh route, wander: a road that bends reads as a road, a ruled line does not */
  if(!paved[c]){x0+=Math.round((wv(x0/61,y0/61,74)-.5)*34);y0+=Math.round((wv(x0/61,y0/61,75)-.5)*34)}
  for(let j=0;j<C;j++)for(let i=0;i<C;i++){const x=x0+i,y=y0+j,t=tl(x,y);if(x<4||y<4||x>W-5||y>H-5||COST[t]<0)continue;const q=(t===10?0:t===2?1:t===1?60:t===7?50:6)+Math.abs(i-4)*.3+Math.abs(j-4)*.3;if(q<bs){bs=q;best=[x,y]}}
  return best}
function fine(ax,ay,bx,by){
  for(const M of[14,48,200]){const x0=Math.max(3,Math.min(ax,bx)-M),y0=Math.max(3,Math.min(ay,by)-M),w=Math.min(W-4,Math.max(ax,bx)+M)-x0+1,h=Math.min(H-4,Math.max(ay,by)+M)-y0+1;
    const step=(c,m,dx,dy)=>{const x=x0+m%w,y=y0+((m/w)|0),g=y*W+x,t=tiles[g];let cost=COST[t];if(cost<0)return -1;if(t===1&&land[g]<.12)cost=80;
      if(dx&&dy){if(COST[tiles[g-dx]]<0||COST[tiles[g-dy*W]]<0)return -1;cost*=1.42}return cost+wv(x/11,y/11,73)*(cost<.5?.05:1.2)};
    const p=astar(w,h,ax-x0,ay-y0,bx-x0,by-y0,step,.7);
    if(p)return p.map(k=>(y0+((k/w)|0))*W+x0+k%w)}
  return []}
function route(a,b){
  const ac=((a.y/C)|0)*CW+((a.x/C)|0),bc=((b.y/C)|0)*CW+((b.x/C)|0);
  const coarse=astar(CW,CH,ac%CW,(ac/CW)|0,bc%CW,(bc/CW)|0,(c,m,dx,dy)=>(paved[m]?.8:ground[m])*(dx&&dy?1.42:1),.6)||[ac,bc];
  const pts=[[a.x,a.y]];for(let i=4;i<coarse.length-2;i+=4){const p=waypoint(coarse[i]);if(p)pts.push(p)}pts.push([b.x,b.y]);
  const path=[],seen=new Map();
  for(let i=1;i<pts.length;i++)for(const k of fine(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1])){
    const at=seen.get(k);if(at!==undefined){while(path.length>at+1)seen.delete(path.pop())}else{seen.set(k,path.length);path.push(k)}}
  return path}
function paint(x,y,t){const c=tl(x,y);if(c===4||c===5||c===12||c===11||c===10||!inb(x,y))return;if(c===1){setT(x,y,7);return}if(c===7)return;setT(x,y,t)}
/* `style(x, y)` picks the surface for each stretch: [tile, two tiles wide], or null to leave a gap */
const joins=[];
function carve(a,b,style){const p=route(a,b);let px=-1,py=-1,on=true;
  for(const k of p){const x=k%W,y=(k/W)|0,st=style(x,y),was=tiles[k]===10||tiles[k]===2;
    if(was!==on){joins.push([x,y]);on=was}
    if(st){const[t,wide]=st;paint(x,y,t);if(wide){paint(x+1,y,t);paint(x,y+1,t)}if(px>=0&&x!==px&&y!==py){paint(px,y,t);if(wide)paint(px+1,y,t)}paved[((y/C)|0)*CW+((x/C)|0)]=1}
    else{/* the track is lost, but the way through stays open */
      if(tl(x,y)===1)setT(x,y,7);else if(tl(x,y)===9)setT(x,y,8);if(px>=0&&x!==px&&y!==py){if(tl(px,y)===1)setT(px,y,7);else if(tl(px,y)===9)setT(px,y,8)}}
    px=x;py=y}
  return p}
const MAIN=()=>[10,true],LANE=()=>[2,false];
const byName=n=>SETT.find(s=>s.name===n);
{const n=SETT.length,inT=[0],edges=new Set(),key=(a,b)=>a<b?a+'-'+b:b+'-'+a,D=(a,b)=>dist(SETT[a].x,SETT[a].y,SETT[b].x,SETT[b].y);
  while(inT.length<n){let best=null;for(const a of inT)for(let b=0;b<n;b++)if(!inT.includes(b)&&(!best||D(a,b)<best[2]))best=[a,b,D(a,b)];inT.push(best[1]);edges.add(key(best[0],best[1]))}
  SETT.forEach((s,a)=>{if(s.type==='village')return;const o=SETT.map((_,b)=>b).filter(b=>b!==a&&SETT[b].type!=='village').sort((p,q)=>D(a,p)-D(a,q));o.slice(0,s.type==='city'?2:1).forEach(b=>edges.add(key(a,b)))});
  /* more ways out than a bare tree of roads would give, above all from the first village */
  for(const[p,q]of[['Hollowmere','Brackenford'],['Hollowmere','Thistlecombe'],['Hollowmere','Duskwater'],['Stonereach','Varnholt'],['Embervale','Mossbank'],['Fernwick','Cinderlea']])edges.add(key(SETT.indexOf(byName(p)),SETT.indexOf(byName(q))));
  const big=i=>SETT[i].type!=='village';
  [...edges].map(e=>e.split('-').map(Number)).sort((p,q)=>(big(q[0])&&big(q[1]))-(big(p[0])&&big(p[1]))).forEach(([a,b])=>carve(SETT[a],SETT[b],(big(a)&&big(b))||!a||!b?MAIN:LANE))}
/* the north roads: paved to the line, a track beyond it, then lost in the dead ground */
const north=(x,y)=>{const d=deepwildY-y;if(d<30)return[10,true];if(d<150)return[2,false];return hash(x>>3,y>>3,90)>(d-150)/160?[2,false]:null};
for(const[n,x,y]of NORTH){const e={x:X(x),y:Y(y)};disc(e.x,e.y,8,(k,v)=>Math.max(v,.3));
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)setT(e.x+i,e.y+j,8);carve(byName(n),e,north)}

const sdf=new Float32Array(N).fill(1e9); /* distance beyond the nearest settlement's radius, near settlements only */
for(const s of SETT){const R=s.r+100;for(let y=Math.max(0,s.y-R);y<=Math.min(H-1,s.y+R);y++)for(let x=Math.max(0,s.x-R);x<=Math.min(W-1,s.x+R);x++){const d=dist(x,y,s.x,s.y)-s.r,i=id(x,y);if(d<sdf[i])sdf[i]=d}}
const near=(x,y,pad)=>inb(x,y)&&sdf[id(x,y)]<pad;
const dS=(x,y)=>dist(x,y,START.x,START.y);
const isWay=t=>t===2||t===7||t===10||t===11;
const wayNear=(x,y)=>{for(const[dx,dy]of DIRS8)if(isWay(tl(x+dx,y+dy)))return true;return false};
let QUARRY=null,WARDEN=null;
{let best=null;for(let tr=0;tr<8000;tr++){const a=rng()*6.28,d=13+rng()*(7+tr/400),x=Math.round(START.x+dcos(a)*d),y=Math.round(START.y+dsin(a)*d);let ok=!near(x,y,4);for(let j=-4;j<=4&&ok;j++)for(let i=-4;i<=4;i++){const t=tl(x+i,y+j);if(t!==0&&t!==6&&t!==8){ok=false;break}}if(ok){best=[x,y];break}}
  if(!best)best=[START.x,START.y-22];
  {QUARRY=best;const[x,y]=best;for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)if(i*i+j*j<=10)setT(x+i,y+j,6);for(const[i,j]of[[-2,-1],[1,-2],[2,1],[-1,2],[0,0],[-2,1]])put(x+i,y+j,{t:'rock',k:'rust'})}}
/* Warden's Hollow lies in the middle depths of the Deepwild, with its own trail in from the north road */
{const x=X(WARDEN_AT[0]),y=Y(WARDEN_AT[1]);WARDEN=[x,y];
  for(let j=-12;j<=12;j++)for(let i=-12;i<=12;i++)if(i*i+j*j<=144){const k=id(x+i,y+j);if(tiles[k]!==7)tiles[k]=8;land[k]=Math.max(land[k],.3)}
  const gx=-.45,gy=.893;
  for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){const d=Math.sqrt(i*i+j*j);if(d<=7.6)setT(x+i,y+j,6);if(d>=6.4&&d<=7.6&&(i*gx+j*gy)/d<.92)setT(x+i,y+j,9)}
  for(const[i,j]of[[-3,-3],[3,-3],[-4,2],[4,1],[0,-4]])put(x+i,y+j,{t:'rock',k:'grey'});
  carve({x:Math.round(x+gx*10),y:Math.round(y+gy*10)},byName('Wyndle'),LANE);
  for(let d=5;d<=10;d++){const px=Math.round(x+gx*d),py=Math.round(y+gy*d);paint(px,py,2);paint(px+1,py,2);paint(px,py+1,2)}}

/* ---------- the country between: something to find every few dozen paces ---------- */
const kept=new Uint8Array(N); /* tiles a feature has claimed, so nothing else grows over it */
const features=[];
function fits(x,y,r){if(x-r<5||y-r<5||x+r>W-6||y+r>H-6)return false;
  for(let j=-r-1;j<=r+1;j++)for(let i=-r-1;i<=r+1;i++){const k=(y+j)*W+x+i,t=tiles[k];if(t===1||t===4||t===5||t===12||isWay(t)||obj[k]||kept[k]||sdf[k]<10)return false}return true}
/* a ragged disc: f(x, y, distance 0..1, noise) for each tile */
const patch=(cx,cy,r,seed,f)=>{for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const d=Math.sqrt(i*i+j*j)/r+(hash(cx+i,cy+j,seed)-.5)*.35;if(d<=1){kept[id(cx+i,cy+j)]=1;f(cx+i,cy+j,d,hash(cx+i,cy+j,seed+1))}}};
const tree=(x,y)=>put(x,y,{t:'tree',k:'pine'}),dead=(x,y)=>put(x,y,{t:'deadtree'});
const FEATURE={
  pond:(x,y,r,deep)=>{/* two uneven lobes, so no two ponds are the same round dot */
    const lobe=(cx,cy,q)=>patch(cx,cy,q,111,(a,b,d,n)=>{const k=id(a,b);if(d<.64){tiles[k]=1;obj[k]=null}else if(tiles[k]!==1){tiles[k]=n<.35?3:n<.6?8:0;if(deep&&n>.9)dead(a,b);else if(!deep&&n>.84)tree(a,b)}});
    const a=hash(x,y,112)*TAU;lobe(x,y,r);lobe(Math.round(x+dcos(a)*r*.8),Math.round(y+dsin(a)*r*.6),2+(r>>1))},
  copse:(x,y,r)=>patch(x,y,r,113,(a,b,d,n)=>{setT(a,b,0);if(d>.25&&n<.42)tree(a,b)}),
  deadwood:(x,y,r)=>patch(x,y,r,115,(a,b,d,n)=>{setT(a,b,8);if(n<.3)dead(a,b)}),
  outcrop:(x,y,r)=>patch(x,y,r,117,(a,b,d,n)=>{setT(a,b,6);if(n<.09)put(a,b,{t:'rock',k:'rust'});else if(n>.9&&d<.6)setT(a,b,9)}),
  camp:(x,y,r,deep)=>{patch(x,y,r,119,(a,b,d,n)=>setT(a,b,d<.5?8:deep?8:0));put(x,y,{t:'campfire'});put(x+2,y-1,{t:'crates'});put(x-2,y+1,{t:'barrels'});if(deep)put(x+1,y+2,{t:'ruin'})},
  stones:(x,y,r,deep)=>{patch(x,y,r,121,(a,b)=>setT(a,b,deep?8:0));const q=r-1;for(const[i,j]of[[q,0],[-q,0],[0,q],[0,-q],[2,2],[-2,2],[2,-2],[-2,-2]])if(hash(x+i,y+j,122)<.85)put(x+i,y+j,{t:'standingstone'})},
  cairn:(x,y,r,deep)=>{patch(x,y,r,123,(a,b,d,n)=>{setT(a,b,deep?6:d<.4?3:0);if(!deep&&n<.07&&d>.5)put(a,b,{t:'flax'})});put(x,y,{t:'cairn'})},
  ruin:(x,y,r)=>{const w=r+2+Math.floor(hash(x,y,95)*3),h=r+1,x0=x-(w>>1),y0=y-(h>>1);patch(x,y,r,125,(a,b,d,n)=>{if(n<.3)setT(a,b,8)});
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){const k=id(x0+i,y0+j),edge=!i||!j||i===w-1||j===h-1,q=hash(x0+i,y0+j,96);kept[k]=1;if(edge){if(q<.56)put(x0+i,y0+j,{t:'ruin'})}else tiles[k]=q<.55?4:8}},
};
const COUNTRY={0:['pond','copse','copse','copse','outcrop','outcrop','camp','stones','cairn','ruin'],1:['pond','outcrop','camp','cairn','ruin','stones','cairn'],2:['pond','deadwood','cairn','ruin','copse'],
  3:['outcrop','pond','cairn','stones','outcrop','ruin','camp'],4:['pond','copse','camp','cairn','pond','stones'],5:['deadwood','ruin','pond','stones','outcrop','camp'],
  6:['ruin','deadwood','stones','outcrop','camp','pond'],7:['outcrop','outcrop','ruin','stones','pond','deadwood']};
const CELL=30;
for(let gy=0;gy<H;gy+=CELL)for(let gx=0;gx<W;gx+=CELL){
  for(let tr=0;tr<7;tr++){const x=gx+3+Math.floor(hash(gx,gy,130+tr)*(CELL-6)),y=gy+3+Math.floor(hash(gx,gy,140+tr)*(CELL-6));if(!inb(x,y))continue;
    const k=region[id(x,y)],deep=y<deepwildY,list=COUNTRY[k],kind=list[Math.floor(hash(gx,gy,150)*list.length)],r=3+Math.floor(hash(gx,gy,151)*(tr<4?4:2));
    if(Math.abs(y-deepwildY)<r+3||dist(x,y,WARDEN[0],WARDEN[1])<26||(QUARRY&&dist(x,y,QUARRY[0],QUARRY[1])<14)||dS(x,y)<34||!fits(x,y,kind==='pond'?r+5:r+1))continue;
    FEATURE[kind](x,y,r,deep);features.push([x,y,kind]);break}}
/* short lanes lead off the roads to some of them */
{let lanes=0;for(let f=0;f<features.length&&lanes<170;f++){const[x,y,kind]=features[f];if(y<deepwildY||(kind!=='ruin'&&kind!=='camp'&&kind!=='cairn'&&kind!=='stones')||hash(x,y,97)>.6)continue;
  let best=null,bd=60;for(let j=-56;j<=56;j+=2)for(let i=-56;i<=56;i+=2){const t=tl(x+i,y+j);if((t===10||t===2)&&Math.sqrt(i*i+j*j)<bd){bd=Math.sqrt(i*i+j*j);best=[x+i,y+j]}}
  if(!best||bd<10)continue;lanes++;
  for(const k of fine(best[0],best[1],x,y)){const a=k%W,b=(k/W)|0;if(dist(a,b,x,y)<3.5)break;if(!obj[k]){paint(a,b,2)}}}}

/* ---------- the line: warning posts on the safe side, either side of every road ---------- */
const SIGNS=[];
{const y=deepwildY,free=x=>{const t=tl(x,y);return(t===0||t===3||t===6||t===8)&&!obj[id(x,y)]};
  const post=x=>{put(x,y,{t:'wildsign'});SIGNS.push([x,y])};
  for(let x=4;x<W-4;x++)if(isWay(tl(x,y))&&!isWay(tl(x-1,y))){let a=x-1;while(a>x-5&&!free(a))a--;if(free(a))post(a);let b=x;while(isWay(tl(b,y)))b++;let c=b;while(c<b+4&&!free(c))c++;if(free(c))post(c)}
  const road=SIGNS.map(s=>s[0]);let last=-99;
  for(let x=5;x<W-5;x++){if(obj[id(x,y)]?.t==='wildsign'){last=x;continue}
    if(!free(x)||wayNear(x,y))continue;if(x-last>=28+Math.floor(hash(x,7,91)*5)&&!road.some(r=>r>x&&r-x<14)){post(x);last=x}}}
/* fingerposts where roads meet */
{const posts=[];for(const[x,y]of joins){if(y<deepwildY+4||near(x,y,8)||posts.some(p=>dist(x,y,p[0],p[1])<60))continue;
  let done=false;for(let r=1;r<=4&&!done;r++)for(const[dx,dy]of DIRS8){const a=x+dx*r,b=y+dy*r;if([0,3,6,8].includes(tl(a,b))&&!obj[id(a,b)]&&wayNear(a,b)){let t=SETT[0];for(const s of SETT)if(dist(a,b,s.x,s.y)<dist(a,b,t.x,t.y))t=s;put(a,b,{t:'signpost',home:t.name});posts.push([a,b]);done=true;break}}}}

/* ---------- what grows and lies on the ground ---------- */
for(let y=3;y<H-3;y++){const deep=y<deepwildY,b=deep?(deepwildY-y)/deepwildY:0,line=y>=deepwildY-1&&y<=deepwildY+1;
for(let x=3;x<W-3;x++){const i=y*W+x,t=tiles[i],k=region[i];if(obj[i]||kept[i])continue;
  if(t===0||(t===8&&(deep||k===2))){
    if(line||sdf[i]<4||wayNear(x,y))continue;const n=hash(x,y,3);let live=0,gone=0;
    if(k===1)live=wf(x/21,y/21,31)>.36?.36:.04;
    else if(k===2){live=.014;gone=.018}
    else if(k===3)live=wf(x/30,y/30,33)>.62?.11:.006;
    else if(k===5){live=.01*(1-b);gone=wf(x/21,y/21,35)>.4?.3:.03}
    else if(k===6){live=.002*(1-b);gone=wf(x/24,y/24,36)>.7?.045:.003}
    else if(k===7){live=.008;gone=.012}
    else live=wf(x/28,y/28,31)>.67?.22:.003;
    if(sdf[i]<8){live*=.35;gone*=.35}
    if(n<live)tree(x,y);else if(n<live+gone)dead(x,y)}
  else if(t===6){if(sdf[i]<2||wayNear(x,y)||dist(x,y,WARDEN[0],WARDEN[1])<10)continue;const n=hash(x,y,5);if(n>.972)put(x,y,{t:'rock',k:'rust'});else if(n<.012)tiles[i]=9}
  else if(t===1&&land[i]>.12&&hash(x,y,7)>.982&&sdf[i]>=1){const q=c=>c!==1&&c!==7&&c!==9;if(q(tiles[i+1])||q(tiles[i-1])||q(tiles[i+W])||q(tiles[i-W]))put(x,y,{t:'spot',k:'minnow'})}}}
/* the start of the game: minnows and trees a few steps from Hollowmere */
{let minnows=0;for(let y=START.y-26;y<=START.y+26;y++)for(let x=START.x-26;x<=START.x+26;x++)if(obj[id(x,y)]?.t==='spot')minnows++;
  if(minnows<3){let px=null;for(let tr=0;tr<900&&!px;tr++){const a=rng()*6.28,d=22+rng()*(6+tr/60),x=Math.round(START.x+dcos(a)*d),y=Math.round(START.y+dsin(a)*d);let ok=!near(x,y,3);for(let j=-4;j<=4&&ok;j++)for(let i=-4;i<=4;i++)if(isWay(tl(x+i,y+j))||(QUARRY&&dist(x+i,y+j,QUARRY[0],QUARRY[1])<6)){ok=false;break}if(ok)px=[x,y]}
    if(px){for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const d=Math.sqrt(i*i+j*j),k=id(px[0]+i,px[1]+j);if(d<=2.6){tiles[k]=1;obj[k]=null}else if(d<=3.7){tiles[k]=3;obj[k]=null}}for(const[i,j]of[[2,0],[-2,0],[0,2],[0,-2]])put(px[0]+i,px[1]+j,{t:'spot',k:'minnow'})}}
  let trees=0;for(let y=START.y-18;y<=START.y+18;y++)for(let x=START.x-18;x<=START.x+18;x++)if(obj[id(x,y)]?.t==='tree')trees++;
  if(trees<16)for(let tr=0;tr<600&&trees<22;tr++){const a=rng()*6.28,d=10+rng()*14,x=Math.round(START.x+dcos(a)*d),y=Math.round(START.y+dsin(a)*d);if(tl(x,y)===0&&!obj[id(x,y)]&&!wayNear(x,y)&&!near(x,y,2)){put(x,y,{t:'tree',k:'pine'});trees++}}}

/* ---------- material tiers: every wood, ore and fishing tier gets a home ----------
   In safe lands each settlement's countryside has a tier of its own (1 to 5); the rarest (6 to 8)
   need the Deepwild, and the deeper you go the better it pays. */
const home=new Uint8Array(1+(W>>4)*(1+(H>>4))+W); /* nearest settlement, per 16-tile cell */
const HW=(W>>4)+1;for(let cy=0;cy<=H>>4;cy++)for(let cx=0;cx<=W>>4;cx++){let b=0;SETT.forEach((s,n)=>{if(dist(cx*16+8,cy*16+8,s.x,s.y)<dist(cx*16+8,cy*16+8,SETT[b].x,SETT[b].y))b=n});home[cy*HW+cx]=b}
const localTier=(x,y)=>{const d=dS(x,y);if(d<62)return 1;const wx=x+(wv(x/70,y/70,81)-.5)*90,wy=y+(wv(x/70,y/70,82)-.5)*90;
  const s=SETT[home[Math.max(0,Math.min(H>>4,wy>>4))*HW+Math.max(0,Math.min(W>>4,wx>>4))]];return d<210?Math.min(3,Math.max(s.tier,d<130?2:3)):s.tier};
/* which three tiers a Deepwild level offers, then mostly the lowest of them */
const deepTier=(L,h)=>4+(L<14?0:L<28?1:2)+(h<.5?0:h<.82?1:2);
/* higher materials are rarer: much of a district still yields the tiers below its own */
const mixed=(x,y,s)=>{let t=localTier(x,y);const h=hash(x,y,s);if(t>1&&h<.45)t--;if(t>1&&h<.18)t--;return t};
const treeTier=(x,y)=>{const L=level(y);return L?deepTier(L,hash(x,y,61)):mixed(x,y,63)};
const rockKind=(x,y)=>{const L=level(y),h=hash(x,y,62);if(L)return ROCKS[deepTier(L,h)-1];const t=mixed(x,y,64);return t===1?(h<.5?'tin':'copper'):TIER_ROCK[t-1]};
const spotKind=(x,y)=>{const L=level(y),h=hash(x,y,66);if(L)return L>=16&&h>.35?'voideel':h>.5?'tunny':'pike';
  const t=localTier(x,y);if(t>=4&&h>.45)return 'tunny';if(t>=2&&h>.35)return 'pike';return 'minnow'};
for(let i=0;i<N;i++){const o=obj[i];if(!o||(o.t!=='tree'&&o.t!=='rock'&&o.t!=='spot'))continue;const x=i%W,y=(i/W)|0;
  if(o.t==='tree')o.k=TREES[treeTier(x,y)-1];
  else if(o.t==='rock')o.k=dist(x,y,QUARRY[0],QUARRY[1])<5?(hash(x,y,64)<.5?'tin':'copper'):dist(x,y,WARDEN[0],WARDEN[1])<9?'gloomstone':rockKind(x,y);
  else if(dS(x,y)>40)o.k=spotKind(x,y)}
/* guaranteed stands: every tier in fair numbers, and each settlement's own close by */
let reach=flood(W,H,tiles,obj,START.x,START.y+2);
const freeLand=(x,y)=>{if(!inb(x,y))return false;const i=id(x,y),t=tiles[i];return(t===0||t===6||t===8||t===3)&&!obj[i]&&reach[i]===1&&!(sdf[i]<2)&&!wayNear(x,y)&&y!==deepwildY};
/* a stand of `n` around a spot `pick` chooses; returns how many were planted */
function stand(t,k,n,pick,seed){let made=0;
  for(let tr=0;made<n&&tr<600;tr++){const at=pick(tr,seed);if(!at||!freeLand(at[0],at[1]))continue;
    for(let j=0;j<40&&made<n;j++){const x=at[0]+Math.floor(hash(j,tr,seed+1)*9)-4,y=at[1]+Math.floor(hash(j,tr,seed+2)*9)-4;
      if(freeLand(x,y)&&level(y)>0===level(at[1])>0){if(t==='rock')tiles[id(x,y)]=6;put(x,y,{t,k});made++}}}
  return made}
const around=(cx,cy,min,max)=>(tr,seed)=>{const a=hash(tr,seed,65)*TAU,d=min+hash(tr,seed,66)*(max-min);return[Math.round(cx+dcos(a)*d),Math.round(cy+dsin(a)*d)]};
/* Hollowmere's next steps, a short walk out */
[['tree','ash',14,26,48],['rock','copper',6,24,50],['rock','tin',6,24,50],['tree','oak',18,80,130],['rock','iron',10,80,140],['tree','yew',12,140,190],['rock','coal',10,140,190]].forEach(([t,k,n,min,max],j)=>
  stand(t,k,n,around(START.x,START.y,min,max),300+j*3));
SETT.forEach((s,i)=>{if(s===START)return;const t=s.tier,at=around(s.x,s.y,s.r+10,s.r+50),seed=400+i*20;
  stand('tree',TREES[t-1],16,at,seed);stand('tree',TREES[Math.max(0,t-2)],10,at,seed+3);
  stand('rock',TIER_ROCK[t-1],10,at,seed+6);stand('rock',TIER_ROCK[Math.max(0,t-2)],6,at,seed+9);stand('rock','tin',4,at,seed+12)});
/* fishing: every settlement has water with its own catch within a short walk, or a pond is dug */
const fishKind=t=>t===1?'minnow':t<4?'pike':'tunny';
SETT.forEach((s,i)=>{const R=s.r+60,shore=[];
  for(let y=Math.max(4,s.y-R);y<=Math.min(H-5,s.y+R);y++)for(let x=Math.max(4,s.x-R);x<=Math.min(W-5,s.x+R);x++){const k=id(x,y);if(tiles[k]===1&&land[k]>.12&&(!obj[k]||obj[k].t==='spot')&&(reach[k+1]||reach[k-1]||reach[k+W]||reach[k-W])&&sdf[k]>1&&dist(x,y,s.x,s.y)<=R)shore.push(k)}
  if(shore.length<6){for(let tr=0;tr<400;tr++){const at=around(s.x,s.y,s.r+22,s.r+45)(tr,500+i);if(!fits(at[0],at[1],6))continue;let open=true;for(let j=-7;j<=7&&open;j++)for(let a=-7;a<=7;a++)if(obj[id(at[0]+a,at[1]+j)]){open=false;break}if(!open)continue;
      patch(at[0],at[1],5,131,(a,b,d)=>setT(a,b,d<.6?1:3));for(const[dx,dy]of[[2,0],[-2,0],[0,2],[0,-2],[1,2],[-1,-2]]){const k=id(at[0]+dx,at[1]+dy);if(tiles[k]===1){obj[k]={t:'spot',k:fishKind(s.tier)};reach[k]=0}}break}}
  else{const kind=s===START?'minnow':fishKind(s.tier);for(let n=0;n<7&&n<shore.length;n++){const k=shore[Math.floor(hash(n,i,69)*shore.length)];obj[k]={t:'spot',k:kind}}}
  if(s===START&&!shore.length)return});
/* and the whole world holds every tier in numbers */
{const have=new Map(),shore=[];for(let i=0;i<N;i++){const o=obj[i];if(o){if(o.k&&(reach[i+1]||reach[i-1]||reach[i+W]||reach[i-W])){const key=o.t+o.k;have.set(key,(have.get(key)||0)+1)}}
    else if(tiles[i]===1&&land[i]>.12&&(reach[i+1]||reach[i-1]||reach[i+W]||reach[i-W]))shore.push(i)}
  const anywhere=ok=>(tr,seed)=>{const x=8+Math.floor(hash(tr,seed,65)*(W-16)),y=8+Math.floor(hash(tr,seed,66)*(H-16));return ok(x,y)?[x,y]:null};
  const fill=(t,k,count,ok,seed)=>{for(let c=0;(have.get(t+k)||0)<count&&c<200;c++){const made=stand(t,k,8,anywhere(ok),seed+c*3);have.set(t+k,(have.get(t+k)||0)+made);if(!made)break}};
  const safe=t=>(x,y)=>y>deepwildY&&localTier(x,y)>=t,wild=(lo,hi)=>(x,y)=>level(y)>=lo&&level(y)<=hi;
  const DEEP=[[1,20],[18,38],[30,56]];
  TREES.forEach((k,i)=>fill('tree',k,300,i<5?safe(i+1):wild(...DEEP[i-5]),1000+i*700));
  ROCKS.forEach((k,i)=>fill('rock',k,200,i<5?safe(i<2?1:Math.min(i,4)):wild(...DEEP[i-5]),8000+i*700));
  [['minnow',150,(x,y)=>y>deepwildY],['pike',140,(x,y)=>y>deepwildY&&localTier(x,y)>=2],['tunny',100,(x,y)=>y>deepwildY?localTier(x,y)>=4:level(y)<20],['voideel',90,(x,y)=>level(y)>=16],
  /* the two added later come last and take only empty shore, so nothing placed before them moves */
  ['gravecarp',90,(x,y)=>y>deepwildY&&localTier(x,y)>=3],['sturgeon',80,(x,y)=>y>deepwildY?localTier(x,y)>=4:level(y)<20]].forEach(([k,count,ok],j)=>{
    let n=have.get('spot'+k)||0;for(let tr=0;n<count&&tr<20000&&shore.length;tr++){const i=shore[Math.floor(hash(tr,j,68)*shore.length)];if(!obj[i]&&ok(i%W,(i/W)|0)){obj[i]={t:'spot',k};n++}}})}
/* crafting: flax patches by villages, looms in towns and cities, arcane altars in cities and Hollowmere */
const nearCentre=(s,pad,make)=>{for(let r=2;r<s.r+pad;r++)for(let a=0;a<24;a++){const x=Math.round(s.x+dcos(a/24*TAU)*r),y=Math.round(s.y+dsin(a/24*TAU)*r);
  if(inb(x,y)&&[0,2,10,11,3].includes(tl(x,y))&&!obj[id(x,y)]&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>!obj[id(x+dx,y+dy)]&&![1,5,9,12].includes(tl(x+dx,y+dy)))){make(x,y);return true}}return false};
for(const s of SETT){
  if(s.type!=='village'||s===START)nearCentre(s,0,(x,y)=>put(x,y,{t:'loom'}));
  if(s.type==='city'||s===START)nearCentre(s,0,(x,y)=>put(x,y,{t:'altar'}));
  for(let i=0;i<4;i++)nearCentre(s,2,(x,y)=>put(x,y,{t:'patch'}));
  let flax=0;for(let tr=0;tr<400&&flax<(s===START?6:4);tr++){const a=hash(tr,s.x,68)*TAU,d=s.r+2+hash(tr,s.y,69)*6,x=Math.round(s.x+dcos(a)*d),y=Math.round(s.y+dsin(a)*d);
    if(inb(x,y)&&tl(x,y)===0&&!obj[id(x,y)]&&!wayNear(x,y)){put(x,y,{t:'flax'});flax++}}}
/* four elemental shrines out in the safe wilds, one per direction, to charge blank orbs */
const SHRINES=[];[['air',-TAU/4],['fire',0],['earth',TAU/4],['water',TAU/2]].forEach(([k,ang],i)=>{
  for(let tr=0;tr<6000;tr++){const a=ang+(hash(tr,i,70)-.5)*1.1,d=330+hash(tr,i,71)*220,x=Math.round(START.x+dcos(a)*d),y=Math.round(START.y+dsin(a)*d);
    if(y>deepwildY+8&&freeLand(x,y)&&freeLand(x+1,y)&&freeLand(x,y+1)){put(x,y,{t:'shrine',k});SHRINES.push([x,y,k]);break}}});
/* ---------- clear the streets ---------- */
/* The dressing above scatters along the streets themselves, so settle it once everything else is down:
   done last, and without the random stream, so that nothing else in the world moves. */
{const road=t=>t===2||t===10||t===7,front=new Set(),sides=[[1,0],[0,1],[-1,0],[0,-1]];
  /* the two tiles outside each door, and the tiles either side of the step */
  for(const[x0,y0,x1,y1]of HOUSES){const inside=(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){if((x!==x0&&x!==x1&&y!==y0&&y!==y1)||tl(x,y)!==4||![[x-1,y],[x+1,y],[x,y-1],[x,y+1]].some(([a,b])=>tl(a,b)===5))continue;
      const out=sides.find(([a,b])=>!inside(x+a,y+b));if(!out)continue;const[nx,ny]=out;
      for(const[k,w]of[[1,-1],[1,0],[1,1],[2,0]])front.add(id(x+nx*k+ny*w,y+ny*k+nx*w))}}
  const open=(x,y)=>inb(x,y)&&![1,5,9,12].includes(tl(x,y))&&!obj[id(x,y)];
  /* true if blocking this tile cannot shut anywhere off: the open tiles round it still meet each other */
  const spare=(x,y)=>{const ring=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]].map(([a,b])=>open(x+a,y+b));
    let groups=0;for(let k=0;k<8;k+=2)if(ring[k]&&!(ring[(k+6)%8]&&ring[(k+7)%8]))groups++;return groups<=1};
  const verge=(x,y)=>[0,3,8,11].includes(tl(x,y))&&open(x,y)&&!front.has(id(x,y))&&spare(x,y);
  const byWall=(x,y)=>sides.some(([a,b])=>tl(x+a,y+b)===5); /* a real wall: the smithy stands open */
  const byWay=(x,y)=>sides.some(([a,b])=>road(tl(x+a,y+b)));
  const alone=(x,y)=>DIRS8.every(([a,b])=>!obj[id(x+a,y+b)]);
  for(const s of SETT){const moves=[];
    for(let y=s.y-s.r-3;y<=s.y+s.r+3;y++)for(let x=s.x-s.r-3;x<=s.x+s.r+3;x++){const o=obj[id(x,y)];if(!o)continue;
      /* goods and seats belong against a wall wherever they were put; the rest only need to leave the road or a door */
      const goods=o.t==='crates'||o.t==='barrels'||o.t==='bench';
      /* a villager planted on a doorstep shuts the whole house, trader and all */
      const inDoorway=o.t==='npc'&&o.k==='villager'&&front.has(id(x,y))&&!spare(x,y);
      if(goods||inDoorway||(['signpost','stall','loom','altar','patch'].includes(o.t)&&(road(tl(x,y))||front.has(id(x,y))))||(o.t==='stall'&&!alone(x,y)))moves.push([x,y,o,goods])}
    for(const[x,y,o,goods]of moves){
      const fit=(a,b)=>verge(a,b)&&(goods?byWall(a,b):o.t==='stall'?alone(a,b)&&!byWall(a,b):o.t==='signpost'?byWay(a,b):
        /* room to tap them: nothing tall beside a station, and only other beds beside a bed */
        o.t==='patch'?DIRS8.every(([i,j])=>[undefined,'patch','flax'].includes(obj[id(a+i,b+j)]?.t)):alone(a,b));
      let to=null;
      for(let r=1;r<=s.r+3&&!to;r++)for(let j=-r;j<=r&&!to;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r?1:2*r)
        if(Math.hypot(x+i-s.x,y+j-s.y)<=s.r+3&&fit(x+i,y+j)){to=[x+i,y+j];break}
      if(!to)continue;
      obj[id(x,y)]=null;obj[id(...to)]=o.t==='stall'?{...o,face:Math.atan2(s.x-to[0],s.y-to[1])}:o}}}
/* ---------- the Revel Hall ---------- */
/* Hollowmere's drop party hall, on open ground south east of the village. Laid down after everything else
   and without the random stream, so nothing already in the world moves. Inside is 16 by 12; the layout
   below is given in inner tiles, with the stage along the north wall and the door in the west wall. */
{const x0=START.x+15,y0=START.y+13,x1=x0+17,y1=y0+13,doorY=y0+7;
  for(let y=y0-1;y<=y1+1;y++)for(let x=x0-1;x<=x1+1;x++)if(![0,3,8].includes(tl(x,y))||obj[id(x,y)])throw new Error('The ground for the Revel Hall is taken at '+x+','+y);
  rect(x0,y0,x1,y1,5);rect(x0+1,y0+1,x1-1,y1-1,4);setT(x0,doorY,4);
  HOUSES.push([x0,y0,x1,y1,0x6a2a28,'hall']);
  const at=(i,j,o)=>put(x0+1+i,y0+1+j,o),fit=(k,face)=>face===undefined?{t:'revel',k}:{t:'revel',k,face};
  for(let j=0;j<2;j++)for(let i=3;i<=12;i++)at(i,j,fit('stage'));
  for(const[i,name]of[[5,'Lisbet Quill'],[7,'Oddo Thrum'],[10,'Wenna Reed']])at(i,1,{t:'npc',k:'bard',name,face:0,home:'Hollowmere'});
  for(const j of[1,2,3,8,9,10])at(0,j,fit('table',TAU/4));
  for(const j of[2,3,4,5,7,8,9,10])at(15,j,fit('table',-TAU/4));
  for(const i of[3,4,5,6,9,10,11,12])at(i,11,fit('table',TAU/2));
  for(const[i,j]of[[0,0],[1,0],[14,0],[15,0],[15,11],[0,11],[1,11]])at(i,j,fit('keg'));
  at(5,2,fit('chest'));at(10,2,fit('lever'));
  at(2,4,{t:'npc',k:'barnaby',name:'Master Barnaby',face:-TAU/4,home:'Hollowmere'});
  /* a short gravel way from the door back to the road */
  for(let x=x0-1;x>x0-20;x--){const t=tl(x,doorY);if(![0,3,8].includes(t)||obj[id(x,doorY)])break;setT(x,doorY,2)}}
/* ---------- Warden Masters ---------- */
/* Each stands on open street a few steps from their settlement's middle. No random draw, so nothing else moves. */
for(const[home,master,who]of[['Thistlecombe','garrick','Warden Garrick'],['Kestrelgate','maren','Warden Maren'],['Mossbank','orin','Warden Orin'],['Pebblecross','vex','Warden Vex'],['Stonereach','high_warden','The High Warden']]){const s=SETT.find(o=>o.name===home);
  const free=(x,y)=>(tl(x,y)===2||tl(x,y)===11||tl(x,y)===10)&&!obj[id(x,y)]&&DIRS8.every(([a,b])=>!obj[id(x+a,y+b)]);
  let done=false;for(let d=3;d<=s.r&&!done;d++)for(let j=-d;j<=d&&!done;j++)for(let i=-d;i<=d&&!done;i++){if(Math.max(Math.abs(i),Math.abs(j))!==d||!free(s.x+i,s.y+j))continue;put(s.x+i,s.y+j,{t:'npc',k:'warden',master,name:who,home,face:Math.atan2(-i,-j)});done=true}}
/* ---------- herbs ---------- */
/* Wild herbs for Draughtcraft, growing in open ground beyond each settlement by its tier. Laid last and without the
   random stream, and only where every tile round is empty, so nothing moves and nothing is shut in. */
{const HERB=['marshwort','yarrow','nettle','bloodroot','nightcap','wightsbane'];
  const clear=(x,y)=>[0,3,8].includes(tl(x,y))&&DIRS8.every(([a,b])=>inb(x+a,y+b)&&!obj[id(x+a,y+b)]&&![1,2,5,7,9,10,11,12].includes(tl(x+a,y+b)))&&!obj[id(x,y)];
  const grow=(k,n,cx,cy,min,max,seed)=>{for(let tr=0,made=0;tr<900&&made<n;tr++){const a=hash(tr,seed,81)*TAU,d=min+hash(tr,seed,82)*(max-min),x=Math.round(cx+dcos(a)*d),y=Math.round(cy+dsin(a)*d);
    if(y>deepwildY+2&&clear(x,y)){put(x,y,{t:'herb',k});made++}}};
  grow('marshwort',10,START.x,START.y,14,34,1);grow('yarrow',6,START.x,START.y,30,70,2);grow('nettle',5,START.x,START.y,90,150,3);
  SETT.forEach((s,i)=>{if(s===START)return;const t=Math.max(1,Math.min(5,s.tier));
    grow(HERB[t-1],6,s.x,s.y,s.r+10,s.r+44,10+i*3);grow(HERB[t],5,s.x,s.y,s.r+16,s.r+56,11+i*3)})}
/* ---------- the Shattered Sanctum ---------- */
/* Also without the random stream. The dungeon sits on open sea, where nothing else stands; its three
   breaches take the first clear patch of ground outside their town. */
{const plan=planSanctum(),{x0,y0,w,h}=SANCTUM;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for the Sanctum is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x]}
  for(const t of plan.things)put(t.x,t.y,t.god?{t:'sanct',k:t.k,home:t.god}:{t:'sanct',k:t.k});
  for(const god of GODS){const s=SETT.find(t=>t.name===WINGS[god].town);let done=false;
    const clear=(x,y)=>{for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(![0,3,6,8].includes(tl(x+i,y+j))||obj[id(x+i,y+j)])return false;return true};
    for(let r=s.r+5;r<s.r+60&&!done;r++)for(let j=-r;j<=r&&!done;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r?1:2*r){
      const x=s.x+i,y=s.y+j;if(!inb(x,y)||y<=deepwildY||!clear(x,y))continue;put(x,y,{t:'sanct',k:'breach',home:god,name:s.name});done=true;break}
    if(!done)throw new Error('No ground for the '+s.name+' breach')}}
/* ---------- Wayfarer's Reach ---------- */
const oldTiles=tiles.slice(),oldObj=obj.slice();
/* The starter courtyard. Like the hall it is laid last and draws no random numbers, so nothing else moves.
   Every offset is from the spot a new arrival wakes beside. */
{const C=COURT,sx=START.x+C.dx,sy=START.y+C.dy,x0=sx-C.west,x1=sx+C.east,y0=sy-C.north,y1=sy+C.south;
  for(let y=y0-1;y<=y1+1;y++)for(let x=x0-1;x<=x1+1;x++){const o=obj[id(x,y)];if(o&&(o.t==='npc'||o.t==='patch'||o.t==='chest'))throw new Error('The ground for the courtyard is taken at '+x+','+y)}
  for(let y=y0-1;y<=y1+1;y++)for(let x=x0-1;x<=x1+1;x++){obj[id(x,y)]=null;setT(x,y,x<x0||x>x1||y<y0||y>y1?0:x===x0||x===x1||y===y0||y===y1?12:0)}
  const at=(i,j,o)=>put(sx+i,sy+j,o),ground=(i0,j0,i1,j1,t)=>rect(sx+i0,sy+j0,sx+i1,sy+j1,t);
  /* paving from the guide to the gate, and beaten earth at each station */
  ground(-1,-4,1,2,11);ground(2,0,4,0,11);ground(-6,0,-2,0,11);ground(0,3,0,5,11);ground(0,5,2,5,11);ground(-4,-3,-2,-3,11);ground(-2,-2,-2,-2,11);ground(-8,-12,0,-12,11);ground(-7,-13,-7,-13,11);ground(0,-5,0,-5,11);ground(0,-11,0,-6,8);ground(-2,-10,2,-7,8);
  ground(-9,-4,-5,3,6);ground(3,0,4,2,8);
  /* the spring */
  for(let j=3;j<=8;j++)for(let i=4;i<=9;i++)if((i-6.5)*(i-6.5)/9+(j-5.5)*(j-5.5)/7.5<=1)setT(sx+i,sy+j,1);
  for(const[i,j]of[[4,5],[5,4],[6,3]])at(i,j,{t:'spot',k:'minnow'});
  at(0,0,{t:'npc',k:'wren',face:0,home:C.name});
  for(const[i,j]of[[5,0],[7,-1],[8,1]])at(i,j,{t:'tree',k:'ash'});
  at(3,2,{t:'range',k:'pit'});
  for(const[i,j]of[[-7,0],[-7,2],[-8,1]])at(i,j,{t:'rock',k:'tin'});
  at(-7,-3,{t:'furnace'});at(-5,-3,{t:'anvil'});
  /* the rat pen, open on its south side */
  for(let i=-3;i<=3;i++){at(i,-11,{t:'fence',k:'x'});if(i)at(i,-6,{t:'fence',k:'x'})}
  for(let j=-10;j<=-7;j++){at(-3,j,{t:'fence',k:'y'});at(3,j,{t:'fence',k:'y'})}
  at(-5,-13,{t:'chest'});
  at(2,-9,{t:'dummy'});at(6,1,{t:'logpile',face:.5});at(8,-3,{t:'logpile',face:-.9});
  setT(sx+C.gateDx,y0,11);at(C.gateDx,-C.north,{t:'gate'});
  for(const[i,j]of[[-10,-13],[10,-13],[-10,9],[10,9],[-5,-10],[5,-10]])at(i,j,{t:'brazier',home:C.name});
  for(const[i,j]of[[9,-13],[10,-12],[-10,6]])at(i,j,{t:'barrels'});
  for(const[i,j]of[[8,-13],[-10,7]])at(i,j,{t:'crates'});
  for(const[i,j]of[[-9,-8],[9,-6],[-8,8],[2,9]])at(i,j,{t:'deadtree'});
  /* the way out: from the gate to the nearest road to the west */
  const gx=sx+C.gateDx;setT(gx,y0-1,2);
  for(let x=gx-1;x>gx-24;x--){const t=tl(x,y0-1);if(t===10||t===2||!([0,3,8,6].includes(t))||obj[id(x,y0-1)])break;setT(x,y0-1,2)}}
/* ---------- the people and workplaces of the short quests ---------- */
/* each takes the open ground nearest its spot: every neighbour clear, so nothing is ever walled off. No rng. */
for(const[o,home,dx,dy]of WORKS){const s=byName(home);if(!s)continue;
  const open=(x,y)=>inb(x,y)&&![1,4,5,9,12].includes(tl(x,y))&&!obj[id(x,y)];
  let done=false;for(let r=0;r<=24&&!done;r++)for(let j=-r;j<=r&&!done;j++)for(let i=-r;i<=r;i++){
    if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;const x=s.x+dx+i,y=s.y+dy+j;
    if(!open(x,y)||!reach[id(x,y)]||DIRS8.some(([a,b])=>!open(x+a,y+b)))continue;
    put(x,y,{...o,home,face:Math.atan2(s.x-x,s.y-y)});done=true;break}}
reach=flood(W,H,tiles,obj,START.x,START.y+2);
/* what the courtyard was laid over, so that wild creatures can still be placed as if it were not there */
const oldReach=flood(W,H,oldTiles,oldObj,START.x,START.y+2),beforeCourt=[];
for(let i=0;i<W*H;i++)if(tiles[i]!==oldTiles[i]||obj[i]!==oldObj[i]||reach[i]!==oldReach[i])beforeCourt.push([i,oldTiles[i],oldObj[i]||null,oldReach[i]]);
/* ---------- the ground round each quest boss ---------- */
/* Trees within LAIR_CLEAR tiles of a lair are felled, so the boss can be seen and tapped. These are the tiles the
   bosses stand on (world/src/lairs.ts), from their settlement's middle; a test checks the two agree. The felled
   trees go in beforeCourt, so creatures are still placed as if they stood and none of them moves. */
{const LAIR_GROUND=[['Pebblecross',-51,36],['Thistlecombe',44,-40],['Stonereach',45,23],['Varnholt',-44,34],['Cinderlea',41,-34],['Reedholm',-40,-34],['Aldermere',50,33],['Gorsefield',-36,-38],['Fernwick',40,32],['Larkhollow',-39,39],['Kestrelgate',47,-37],['Thistlecombe',-46,-36],['Duskwater',-34,44],['Kestrelgate',-60,-250],['Kestrelgate',85,-306],['Mossbank',-43,32]],LAIR_CLEAR=8;
  const felled=[],was=reach;
  for(const[home,dx,dy]of LAIR_GROUND){const s=byName(home);if(!s)continue;const cx=s.x+dx,cy=s.y+dy;
    for(let j=-LAIR_CLEAR;j<=LAIR_CLEAR;j++)for(let i=-LAIR_CLEAR;i<=LAIR_CLEAR;i++){const x=cx+i,y=cy+j;if(i*i+j*j>LAIR_CLEAR*LAIR_CLEAR||!inb(x,y))continue;const o=obj[id(x,y)];
      if(o&&(o.t==='tree'||o.t==='deadtree')){felled.push([id(x,y),o]);obj[id(x,y)]=null}}}
  reach=flood(W,H,tiles,obj,START.x,START.y+2);
  const kept=new Set(beforeCourt.map(b=>b[0])),gone=new Map(felled);
  for(let i=0;i<W*H;i++)if(!kept.has(i)&&(gone.has(i)||reach[i]!==was[i]))beforeCourt.push([i,tiles[i],gone.get(i)||obj[i]||null,was[i]])}
/* The people the quests speak of by name, and one name apiece for everyone who trades or commands.
   Placed last and without the dice, and listed in beforeCourt, so no creature or resource moves. */
{const CAST=[['orrin','Orrin One-Leg','Reedholm',0x4a3a2a],['nameless','The Nameless','Fernwick',0x2a2a30],['widow','Widow Hale','Pebblecross',0x2a2630],['gammer','Gammer Sefa','Pebblecross',0x5a4a5a],
    ['loomwife','Ansa the Weaver','Larkhollow',0x6a3a3a],['seamstress','Bet the Seamstress','Larkhollow',0x3a4a5a],['clerk','Perrot the Clerk','Larkhollow',0x3a3a3a],
    ['keeperwidow','Widow Maud','Aldermere',0x3a3a4a],['falconheir','Jory Hawke','Aldermere',0x5a4a2a],['turnedpoacher','Rook the Poacher','Aldermere',0x3a5a42],
    ['mourner','Nessa Tull','Duskwater',0x2f4f4f],['forager','Goodman Tibb','Mossbank',0x3a5a42],['engineer','Wat the Engineer','Cinderlea',0x5a4a3a],['powderman','Hodge the Powderman','Stonereach',0x3a3430],
    ['carter','Dob the Carter','Kestrelgate',0x7a6a4a],['scout','Ilsa the Scout','Kestrelgate',0x3a4a3a]];
  const taken=(x,y)=>!inb(x,y)||!!obj[id(x,y)];
  for(const[k,name,home]of CAST){const s=byName(home);let at=null;
    for(let d=3;d<=s.r&&!at;d++)for(let j=-d;j<=d&&!at;j++)for(let i=-d;i<=d;i++){if(Math.max(Math.abs(i),Math.abs(j))!==d)continue;const x=s.x+i,y=s.y+j,t=tl(x,y);
      if((t===2||t===10||t===11)&&!taken(x,y)&&reach[id(x,y)]&&DIRS8.every(([a,b])=>!taken(x+a,y+b)&&[0,2,10,11].includes(tl(x+a,y+b)))){at=[x,y];break}}
    if(!at)throw new Error(`no room for ${name} in ${home}`);
    const i=id(at[0],at[1]);obj[i]={t:'npc',k,name,home,face:Math.atan2(s.x-at[0],s.y-at[1])};beforeCourt.push([i,tiles[i],null,reach[i]])}
  /* the dice gave some names out twice: the first to hold one keeps it, the rest get one of these */
  const spare=['Osric','Mabel','Corwin','Ysolde','Bertram','Agnes','Leofric','Hawise','Godwin','Isolt','Percival','Maud','Ewart','Clemence','Aldous','Sibyl','Wystan','Annot','Emric','Rohese','Baldwin','Elowen','Cuthbert','Idony','Lambert','Avice','Ranulf','Petra','Oswin','Ermina','Jocelin','Thora','Warin','Ailith','Gervase','Muriel','Hamon','Sunna','Anselm','Linnet'];
  const titled=/^(Banker |Reeve |Captain )?(\w+)( the (Innkeeper|Trader))?$/,used=new Set(['Orrin','Garrick','Maren','Orin','Vex','Brannoc','Hesta','Wren','Mabry']);
  const spareName=()=>{const n=spare.find(n=>!used.has(n)&&!(n==='Maud'));if(!n)throw new Error('out of spare names');used.add(n);return n};
  const posts=[],folk=[];
  for(let i=0;i<W*H;i++){const o=obj[i];if(!o||o.t!=='npc'||!o.name)continue;
    if(['inn','trader','banker','reeve','captain'].includes(o.k))posts.push(o);else if(o.k==='villager')folk.push(o)}
  const order=o=>SETT.findIndex(s=>s.name===o.home)*10+['inn','trader','banker','reeve','captain'].indexOf(o.k);
  for(const o of posts.sort((a,b)=>order(a)-order(b))){const m=titled.exec(o.name);if(!m||m[2]==='Hesta')continue;
    const name=used.has(m[2])?spareName():(used.add(m[2]),m[2]);o.name=(m[1]||'')+name+(m[3]||'')}
  for(const o of folk)if(o.name==='Orrin'||o.name==='Garrick')o.name=o.name==='Orrin'?'Torven':'Marek';
}
/* ---------- Palehythe ---------- */
/* Last of all, and without the random stream: the island goes on open sea, unreached on foot, and the jetty
   for it takes the nearest open shore to Fernwick that faces the water. */
{const plan=planPalehythe(),{x0,y0,w,h}=PALEHYTHE;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+PALEHYTHE_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(const{x,y,...o}of plan.things)put(x,y,o);
  const f=byName('Fernwick'),shore=(x,y)=>{if(!inb(x,y)||!reach[id(x,y)]||obj[id(x,y)]||![0,3,6,8].includes(tl(x,y))||DIRS8.some(([a,b])=>obj[id(x+a,y+b)]))return false;
    for(let i=1;i<=14;i++)if(tl(x-i,y)!==1||obj[id(x-i,y)]||inPale(x-i,y))return false;return true};
  const inPale=(x,y)=>x>=x0&&x<x0+w&&y>=y0&&y<y0+h;
  let at=null;for(let r=1;r<300&&!at;r++)for(let j=-r;j<=r&&!at;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r?1:2*r){if(shore(f.x+i,f.y+j)){at=[f.x+i,f.y+j];break}}
  if(!at)throw new Error('No shore near Fernwick for the Palehythe boat');
  /* three boards out, and the boat at the end of them */
  for(let i=1;i<=3;i++){const k=id(at[0]-i,at[1]);beforeCourt.push([k,tiles[k],null,reach[k]]);tiles[k]=7}
  const k=id(at[0]-4,at[1]);beforeCourt.push([k,tiles[k],null,reach[k]]);obj[k]={t:'hythe',k:'out',home:'Fernwick'};
}
/* ---------- the Ashen Crucible ---------- */
/* The arena's island, on open sea, and the staging camp on the Mossbank shore. Without the dice. */
{const plan=planCrucible(),{x0,y0,w,h}=CRUCIBLE;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+CRUCIBLE_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(const{x,y,...o}of plan.things)put(x,y,o);
  const m=byName('Mossbank'),open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)];
  const clear=(x,y)=>open(x,y)&&DIRS8.every(([a,b])=>open(x+a,y+b));
  const sea=(x,y)=>inb(x,y)&&tl(x,y)===1&&!obj[id(x,y)];
  const keep=(x,y,o,t)=>{const k=id(x,y);beforeCourt.push([k,tiles[k],null,reach[k]]);if(t!==undefined)tiles[k]=t;if(o)obj[k]=o};
  let at=null;
  for(let r=m.r+2;r<260&&!at;r++)for(let j=-r;j<=r&&!at;j++)for(let i=-r;i<=r&&!at;i+=Math.abs(j)===r?1:2*r){const x=m.x+i,y=m.y+j;if(!clear(x,y))continue;
    for(const[dx,dy]of[[-1,0],[0,1],[0,-1],[1,0]]){let ok=true;for(let n=2;n<=7&&ok;n++)for(const q of[-1,0,1])if(!sea(x+dx*n+dy*q,y+dy*n+dx*q))ok=false;if(ok){at=[x,y,dx,dy];break}}}
  if(!at)throw new Error('No shore near Mossbank for the staging camp');
  const[x,y,dx,dy]=at,face=Math.atan2(-dx,-dy);
  /* three boards out, the black-oak skiff at their end, the Marshal at their foot and a fire either side */
  for(let n=2;n<=4;n++)keep(x+dx*n,y+dy*n,null,7);
  if(tl(x+dx,y+dy)===1)keep(x+dx,y+dy,null,7);
  keep(x+dx*5,y+dy*5,{t:'cru',k:'skiff',face:Math.atan2(dx,dy),home:'Mossbank'});
  keep(x,y,{t:'npc',k:'cael',name:'Marshal Cael',home:'Mossbank',face});
  for(const q of[-1,1])if(open(x+dy*q,y+dx*q))keep(x+dy*q,y+dx*q,{t:'brazier',k:'soft',home:'Mossbank'});
}
/* ---------- the Long Night ---------- */
/* The chapels out on open sea, and the Sexton's plot just outside Hollowmere. Without the dice. */
{const plan=planLongNight(),{x:x0,y:y0,w,h}=LONGNIGHT_BOUNDS;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+LONGNIGHT_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(const{x,y,...o}of plan.things)put(x,y,o);
  const m=byName('Hollowmere'),open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)];
  const clear=(x,y)=>{for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(!open(x+i,y+j))return false;return true};
  const keep=(x,y,o)=>{const k=id(x,y);beforeCourt.push([k,tiles[k],null,reach[k]]);obj[k]=o};
  let at=null;
  for(let r=m.r+3;r<120&&!at;r++)for(let j=r;j>=-r&&!at;j--)for(let i=-r;i<=r&&!at;i+=Math.abs(j)===r?1:2*r)if(clear(m.x+i,m.y+j))at=[m.x+i,m.y+j];
  if(!at)throw new Error('No ground near Hollowmere for the Sexton');
  const[x,y]=at;
  keep(x,y,{t:'npc',k:'sexton',name:'Sexton Morrow',home:'Hollowmere',face:0});
  keep(x-2,y,{t:'brazier',k:'soft',home:'Hollowmere'});
  for(const[i,j,n]of[[1,-1,0],[2,0,1],[2,-2,2],[-1,-2,0],[0,-2,1]])keep(x+i,y+j,{t:'vigil',k:'grave',n,face:(n-1)*.14});
}
/* ---------- the Drowned Vault ---------- */
/* Its tombs on open sea, and the way down near Reedholm. Without the dice. */
{const plan=planDrowned(),{x0,y0,w,h}=DROWNED;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+DROWNED_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(let n=0;n<DROWNED_TOMBS;n++){const s=stairAt(n);put(s.x,s.y,{t:'vault',k:'stair'})}
  const m=byName('Reedholm'),open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)];
  const clear=(x,y)=>{for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(!open(x+i,y+j))return false;return true};
  const keep=(x,y,o)=>{const k=id(x,y);beforeCourt.push([k,tiles[k],null,reach[k]]);obj[k]=o};
  let at=null;for(let r=m.r+3;r<200&&!at;r++)for(let j=-r;j<=r&&!at;j++)for(let i=-r;i<=r&&!at;i+=Math.abs(j)===r?1:2*r)if(clear(m.x+i,m.y+j))at=[m.x+i,m.y+j];
  if(!at)throw new Error('No ground near Reedholm for the way down');
  const[x,y]=at;
  keep(x,y-1,{t:'vault',k:'mouth',home:'Reedholm'});
  keep(x+1,y,{t:'npc',k:'vey',name:'Tide-Reeve Vey',home:'Reedholm',face:0});
  keep(x-2,y,{t:'brazier',k:'soft',home:'Reedholm'});keep(x+2,y-1,{t:'brazier',k:'soft',home:'Reedholm'});
  reach=flood(W,H,tiles,obj,START.x,START.y+2);
}
/* ---------- Gallows Run ---------- */
/* The race moor, on open sea, and its Steward on open ground by Fernwick. Without the dice. */
{const plan=planGallows(),{x0,y0,w,h}=GALLOWS;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+GALLOWS_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(const{x,y,...o}of plan.things)put(x,y,o);
  const f=byName('Fernwick'),open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)];
  const clear=(x,y)=>{for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(!open(x+i,y+j))return false;return true};
  let at=null;for(let r=f.r+3;r<200&&!at;r++)for(let j=-r;j<=r&&!at;j++)for(let i=-r;i<=r&&!at;i+=Math.abs(j)===r?1:2*r)if(clear(f.x+i,f.y+j))at=[f.x+i,f.y+j];
  if(!at)throw new Error('No room by Fernwick for the Gallows Steward');
  const[x,y]=at,keep=(x,y,o)=>{const k=id(x,y);beforeCourt.push([k,tiles[k],null,reach[k]]);obj[k]=o};
  keep(x,y,{t:'npc',k:'crane',name:'Hob Crane',home:'Fernwick',face:0});
  keep(x-2,y-1,{t:'gal',k:'gibbet',home:'Fernwick'});
  keep(x+2,y,{t:'brazier',k:'soft',home:'Fernwick'});
}
/* ---------- the Black Convoy ---------- */
/* The night road, on open sea, and the wagonmaster's yard just outside Hollowmere. Without the dice. */
{const plan=planConvoy(),{x0,y0,w,h}=CONVOY;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+CONVOY_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(const{x,y,...o}of plan.things)put(x,y,o);
  const m=byName('Hollowmere'),open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)];
  const room=(x,y)=>{for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)if(!open(x+i,y+j))return false;return true};
  const keep=(x,y,o)=>{const k=id(x,y);beforeCourt.push([k,tiles[k],null,reach[k]]);obj[k]=o};
  let at=null;for(let r=m.r+3;r<200&&!at;r++)for(let j=-r;j<=r&&!at;j++)for(let i=-r;i<=r&&!at;i+=Math.abs(j)===r?1:2*r)if(room(m.x+i,m.y+j))at=[m.x+i,m.y+j];
  if(!at)throw new Error('No open ground near Hollowmere for the wagon yard');
  const[x,y]=at;
  keep(x,y,{t:'npc',k:'hesk',name:'Wagonmaster Hesk',home:'Hollowmere',face:0});
  keep(x+2,y-1,{t:'cvy',k:'wagon',home:'Hollowmere'});
  keep(x-2,y,{t:'brazier',k:'soft',home:'Hollowmere'});
}
/* ---------- the Forge War ---------- */
/* Its island on open sea to the east, and the muster on open ground south of Hollowmere. Without the dice. */
{const plan=planForgeWar(),{x0,y0,w,h}=FORGEWAR;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+FORGEWAR_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(const{x,y,...o}of plan.things)put(x,y,o);
  const m=byName('Hollowmere'),open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)];
  const clear=(x,y)=>{for(let j=-3;j<=3;j++)for(let i=-4;i<=4;i++)if(!open(x+i,y+j))return false;return true};
  let at=null;
  for(let r=m.r+6;r<90&&!at;r++)for(let i=0;i<=r&&!at;i++)for(const q of[1,-1])if(clear(m.x+i*q,m.y+r)){at=[m.x+i*q,m.y+r];break}
  if(!at)throw new Error('No open ground for the muster south of Hollowmere');
  const[x,y]=at,keep=(x,y,o)=>{const k=id(x,y);beforeCourt.push([k,tiles[k],null,reach[k]]);obj[k]=o};
  keep(x,y,{t:'npc',k:'ulla',name:'Forgemaster Ulla',home:'Hollowmere'});
  for(const q of[-3,3]){keep(x+q,y,{t:'brazier',k:'soft',home:'Hollowmere'});keep(x+q,y-2,{t:'fw',k:'banner',s:q<0?0:1,home:'Hollowmere'})}
  keep(x,y-2,{t:'fw',k:'engine',home:'Hollowmere'});
}
/* ---------- the Bastion ---------- */
/* Its yards on open sea, side by side. Without the dice. */
for(let yard=0;yard<BASTION.yards;yard++){const plan=planBastion(yard),{y0,w,h}=BASTION,x0=BASTION.x0+yard*BASTION.stride;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=id(x0+x,y0+y);if(tiles[i]!==1||obj[i])throw new Error('The sea for '+BASTION_NAME+' is taken at '+(x0+x)+','+(y0+y));tiles[i]=plan.tiles[y*w+x];region[i]=REGION.DEADWOOD}
  for(const{x,y,...o}of plan.things)put(x,y,o);
}
/* ---------- ferries and wagons ---------- */
/* Where the lines call (living.ts). Laid after everything, without the dice, and listed in beforeCourt, so
   nothing already in the world moves. A ferry gets three boards out to open water; a wagon waits on open ground. */
{const open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)]&&DIRS8.every(([a,b])=>!obj[id(x+a,y+b)]);
  const sea=(x,y)=>inb(x,y)&&tl(x,y)===1&&!obj[id(x,y)];
  const keep=(k,o,t)=>{beforeCourt.push([k,tiles[k],null,reach[k]]);if(t!==undefined)tiles[k]=t;if(o)obj[k]=o};
  const nearest=(cx,cy,f)=>{for(let r=0;r<200;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r?1:2*r||1){const at=f(cx+i,cy+j);if(at)return at}return null};
  for(const home of['Fernwick','Reedholm','Cinderlea','Varnholt']){const s=byName(home);
    const at=nearest(s.x,s.y,(x,y)=>{if(!open(x,y))return null;for(const[dx,dy]of[[-1,0],[1,0],[0,-1],[0,1]]){let ok=true;for(let n=1;n<=8&&ok;n++)for(const q of[-1,0,1])if(!sea(x+dx*n+dy*q,y+dy*n+dx*q))ok=false;if(ok)return[x,y,dx,dy]}return null});
    if(!at)throw new Error('No shore for the ferry at '+home);
    const[x,y,dx,dy]=at;for(let n=1;n<=3;n++)keep(id(x+dx*n,y+dy*n),null,7);
    keep(id(x+dx*4,y+dy*4),{t:'transit',k:'ferry',home,face:Math.atan2(dx,dy)})}
  for(const home of['Hollowmere','Brackenford','Kestrelgate','Thistlecombe','Aldermere','Embervale','Duskwater']){const s=byName(home);
    const at=nearest(s.x,s.y,(x,y)=>Math.max(Math.abs(x-s.x),Math.abs(y-s.y))>=6&&open(x,y)&&DIRS8.every(([a,b])=>open(x+a,y+b)||[2,10,11].includes(tl(x+a,y+b))&&!obj[id(x+a,y+b)])?[x,y]:null);
    if(!at)throw new Error('No room for the wagon at '+home);
    keep(id(at[0],at[1]),{t:'transit',k:'wagon',home,face:Math.atan2(s.x-at[0],s.y-at[1])})}
  reach=flood(W,H,tiles,obj,START.x,START.y+2);
  /* Hidden patches in the Deepwild's dark: there for anyone, seen and picked only by one carrying a light.
     Laid without the dice, well apart, where every tile round is empty. */
  const hidden=[];
  for(let tr=0;tr<6000&&hidden.length<36;tr++){const x=4+Math.floor(hash(tr,7,91)*(W-8)),y=4+Math.floor(hash(tr,7,92)*(deepwildY-8));
    if(!open(x,y)||DIRS8.some(([a,b])=>![0,3,6,8].includes(tl(x+a,y+b)))||hidden.some(([a,b])=>Math.max(Math.abs(a-x),Math.abs(b-y))<20))continue;
    hidden.push([x,y]);keep(id(x,y),{t:'herb',k:hidden.length%2?'nightcap':'wightsbane',veiled:true})}
  reach=flood(W,H,tiles,obj,START.x,START.y+2);
}
/* ---------- Liar's Bones ---------- */
/* The dice table, on open floor inside Hesta's inn (START_LAYOUT). Without the dice, and listed in beforeCourt. */
{const i=id(START.x-14,START.y-7);if(tiles[i]!==4||obj[i])throw new Error('No floor for the dice table in the inn');
  beforeCourt.push([i,tiles[i],null,reach[i]]);obj[i]={t:'bones',home:'Hollowmere'};reach=flood(W,H,tiles,obj,START.x,START.y+2)}
/* ---------- Hollowmere, opened out ---------- */
reach=replanHollowmere({W,START,tiles,obj,reach,houses:HOUSES,beforeCourt,flood:()=>flood(W,H,tiles,obj,START.x,START.y+2)});
/* Castellan Brannoc, who lets defenders into the Bastion, on open ground just outside Hollowmere. After
   everything, without the dice, so that nothing already in the world moves. */
{const m=byName('Hollowmere'),open=(x,y)=>inb(x,y)&&[0,3,6,8].includes(tl(x,y))&&!obj[id(x,y)]&&reach[id(x,y)];
  const clear=(x,y)=>{for(let j=-2;j<=2;j++)for(let i=-3;i<=3;i++)if(!open(x+i,y+j))return false;return true};
  let at=null;for(let r=m.r+4;r<160&&!at;r++)for(let j=-r;j<=r&&!at;j++)for(let i=r;i>=-r&&!at;i-=Math.abs(j)===r?1:2*r)if(clear(m.x+i,m.y+j))at=[m.x+i,m.y+j];
  if(!at)throw new Error('No open ground near Hollowmere for the Castellan');
  const[x,y]=at,keep=(x,y,o)=>{const k=id(x,y);beforeCourt.push([k,tiles[k],null,reach[k]]);obj[k]=o};
  keep(x,y,{t:'npc',k:'brannoc',name:'Castellan Brannoc',home:'Hollowmere',face:0});
  for(const q of[-2,2])keep(x+q,y,{t:'brazier',k:'soft',home:'Hollowmere'});
  reach=flood(W,H,tiles,obj,START.x,START.y+2);
}
/* ---------- the other places, opened out the same way ---------- */
/* what is built against their houses: [x0, y0, x1, y1, the house's x0 and y0, what it is] */
const annexes=HOLLOWMERE_ANNEXES.map(([x0,y0,x1,y1,n,kind])=>[START.x+x0,START.y+y0,START.x+x1,START.y+y1,HOUSES[n][0],HOUSES[n][1],kind]);
reach=openSettlements({W,H,tiles,obj,settlements:SETT.slice(1),houses:HOUSES,annexes,beforeCourt,reach,keep:CELLAR_RATS.at.map(([dx,dy])=>{const s=byName(CELLAR_RATS.home);return[s.x+dx,s.y+dy]}),flood:()=>flood(W,H,tiles,obj,START.x,START.y+2)});
const regions=[...areas.map(a=>({kind:a.k,name:a.name,x:a.x,y:a.y})),...LABELS.map(([kind,x,y,name])=>({kind,name,x:X(x),y:Y(y)}))];
const lw=Math.ceil(W/LAND_STEP),lh=Math.ceil(H/LAND_STEP),coarse=new Float32Array(lw*lh);
for(let y=0;y<lh;y++)for(let x=0;x<lw;x++)coarse[y*lw+x]=Math.round(Math.max(0,Math.min(1,land[id(Math.min(W-1,x*LAND_STEP),Math.min(H-1,y*LAND_STEP))]))*255)/255;
return { W, H, tiles, obj, land: coarse, landStep: LAND_STEP, region, regions, reach, deepwildY, wildSigns: SIGNS, settlements: SETT, start: START, houses: HOUSES, annexes, quarry: QUARRY, warden: WARDEN, shrines: SHRINES, beforeCourt, dirName: dirNameFrom(START.x, START.y) };
}
