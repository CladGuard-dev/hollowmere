// Deterministic world generator for Hollowmere, shared by the server and the client.
// Ported from the original single-file game. The typed contract is in generate.d.ts.
export function generateWorld(W = 256, H = 192) {
const hash=(x,y,s=0)=>{let h=(x*374761393+y*668265263+s*2246822519)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295};
/* ---------- world: procedural continent with 18 settlements ---------- */
const tiles=new Uint8Array(W*H),obj=new Array(W*H).fill(null);
const id=(x,y)=>y*W+x,inb=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const setT=(x,y,t)=>{if(inb(x,y))tiles[id(x,y)]=t};
const tl=(x,y)=>inb(x,y)?tiles[id(x,y)]:1;
const rect=(x0,y0,x1,y1,t)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)setT(x,y,t)};
const put=(x,y,o)=>{if(inb(x,y))obj[id(x,y)]=o};
// 0 grass 1 water 2 path 3 sand 4 floor 5 wall 6 rocky 7 bridge 8 mud 9 boulder 10 road 11 paving 12 city wall
let rs=20261220;const rng=()=>{rs=rs+0x6D2B79F5|0;let t=Math.imul(rs^rs>>>15,1|rs);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const RI=(a,b)=>a+Math.floor(rng()*(b-a+1));
const wv=(x,y,s)=>{const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),a=hash(i,j,s),b=hash(i+1,j,s),c=hash(i,j+1,s),d=hash(i+1,j+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v};
const wf=(x,y,s)=>wv(x,y,s)*.55+wv(x*2.1,y*2.1,s+1)*.3+wv(x*4.3,y*4.3,s+2)*.15;
const land=new Float32Array(W*H);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const dx=(x-W/2)/(W/2),dy=(y-H/2)/(H/2),d=Math.sqrt(dx*dx+dy*dy)*.55+Math.max(Math.abs(dx),Math.abs(dy))*.45;
  const v=1-d*.88+(wf(x/34,y/34,3)-.5)*.6;land[id(x,y)]=v;let t=0;
  if(v<.12||x<3||y<3||x>W-4||y>H-4)t=1;
  else if(wf(x/16+40,y/16,9)>.7&&v>.32)t=1;
  else{const rk=wf(x/22+90,y/22,13),sw=wf(x/18+160,y/18,17);if(rk>.63)t=6;else if(sw>.67)t=hash(x,y,5)<.1?1:8}
  tiles[id(x,y)]=t}
for(let r=0;r<4;r++){let x=W/2+(rng()-.5)*W*.45,y=H/2+(rng()-.5)*H*.45,a=rng()*6.28;
  for(let s=0;s<500;s++){const out=Math.atan2(y-H/2,x-W/2),dx=Math.cos(a)*.86+Math.cos(out)*.14,dy=Math.sin(a)*.86+Math.sin(out)*.14;a=Math.atan2(dy,dx)+(wv(s*.06,r*9,21)-.5)*.5;
    x+=Math.cos(a);y+=Math.sin(a);const ix=Math.round(x),iy=Math.round(y);if(!inb(ix,iy))break;
    if(s>12&&land[id(ix,iy)]<.12)break;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)setT(ix+i,iy+j,1)}}
for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(tl(x,y)===1)continue;let sea=false;for(let j=-2;j<=2&&!sea;j++)for(let i=-2;i<=2;i++)if(inb(x+i,y+j)&&land[id(x+i,y+j)]<.12){sea=true;break}if(sea)setT(x,y,3)}

/* settlements */
const KINDN={city:'City',town:'Town',village:'Village'},RAD={village:9,town:13,city:17};
const NAMES={city:['Aldermere','Kestrelgate','Varnholt'],town:['Brackenford','Duskwater','Embervale','Stonereach','Thistlecombe'],village:['Hollowmere','Fernwick','Mossbank','Reedholm','Cinderlea','Owlbrook','Larkhollow','Gorsefield','Pebblecross','Wyndle']};
const FIRST=['Aldric','Bryn','Cora','Dellan','Edda','Fenna','Garrick','Hesper','Ivo','Jessa','Kael','Liora','Maddox','Nell','Orrin','Pella','Quill','Rowan','Sable','Tamsin','Ulric','Vesna','Wynn','Yara','Zeb','Marek','Elsbeth','Torven'];
const SETT=[];
function clearOk(x,y,c){if(x-c<4||y-c<4||x+c>W-5||y+c>H-5)return false;if(land[id(x,y)]<.3)return false;let w=0;for(let j=-c;j<=c;j++)for(let i=-c;i<=c;i++)if(tl(x+i,y+j)===1){if(land[id(x+i,y+j)]<.14)return false;w++}return w<=(2*c+1)**2*.04}
{let best=null,bd=1e9;for(let y=20;y<H-20;y++)for(let x=20;x<W-20;x++){const d=Math.hypot(x-W/2,y-H/2);if(d<bd&&clearOk(x,y,15)){bd=d;best=[x,y]}}if(!best)for(let y=20;y<H-20;y++)for(let x=20;x<W-20;x++){const d=Math.hypot(x-W/2,y-H/2);if(d<bd&&clearOk(x,y,11)){bd=d;best=[x,y]}}if(!best)best=[W>>1,H>>1];SETT.push({x:best[0],y:best[1],type:'village',rr:18})}
function placeSites(type,n,sp){
  const c=RAD[type]+2,cand=[];for(let y=18;y<H-18;y+=3)for(let x=18;x<W-18;x+=3)if(clearOk(x,y,c))cand.push([x,y,rng()]);
  cand.sort((a,b)=>a[2]-b[2]);let placed=0;
  for(let f=1;f>=.4&&placed<n;f-=.1)for(const[x,y]of cand){if(placed>=n)break;
    if(SETT.every(s=>Math.hypot(s.x-x,s.y-y)>=Math.max(sp*f,(s.rr||RAD[s.type])+RAD[type]+6))){SETT.push({x,y,type});placed++}}}
placeSites('city',3,70);placeSites('town',5,40);placeSites('village',9,28);
{const ct={city:0,town:0,village:0};SETT.forEach(s=>{s.name=NAMES[s.type][ct[s.type]++]||('Outpost '+ct[s.type]);s.r=s.rr||RAD[s.type]})}
{let cap=null,bd=1e9;for(const s of SETT){if(s.type!=='city')continue;const d=Math.hypot(s.x-W/2,s.y-H/2);if(d<bd){bd=d;cap=s}}if(cap)cap.capital=true}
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
  if(s.capital){ /* the Grand Trade Exchange: pavilion at the heart, ringed by stalls, braziers and lamps */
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

/* roads: minimum spanning tree plus extra links, carved with A* (bridges over water) */
const COST=[1,7,.3,1.2,-1,-1,1.4,.3,2,-1,.25,.25,-1];
function astar(sx,sy,tx,ty){const N=W*H,g=new Float32Array(N).fill(1e9),from=new Int32Array(N).fill(-1),cl=new Uint8Array(N),hp=[];
  const push=(f,k)=>{hp.push([f,k]);let i=hp.length-1;while(i>0){const p=(i-1)>>1;if(hp[p][0]<=hp[i][0])break;[hp[p],hp[i]]=[hp[i],hp[p]];i=p}};
  const pop=()=>{const top=hp[0],last=hp.pop();if(hp.length){hp[0]=last;let i=0;for(;;){const l=i*2+1,r=l+1;let m=i;if(l<hp.length&&hp[l][0]<hp[m][0])m=l;if(r<hp.length&&hp[r][0]<hp[m][0])m=r;if(m===i)break;[hp[m],hp[i]]=[hp[i],hp[m]];i=m}}return top};
  const s=id(sx,sy),t=id(tx,ty);g[s]=0;push(0,s);
  while(hp.length){const c=pop()[1];if(cl[c])continue;cl[c]=1;if(c===t)break;const cx=c%W,cy=(c/W)|0;
    for(const[dx,dy]of DIRS8){const nx=cx+dx,ny=cy+dy;if(nx<3||ny<3||nx>W-4||ny>H-4)continue;const n=id(nx,ny);if(cl[n])continue;let cost=COST[tiles[n]];if(cost<0)continue;
      if(tiles[n]===1&&land[n]<.12)cost=80;if(dx&&dy){if(COST[tiles[id(cx+dx,cy)]]<0||COST[tiles[id(cx,cy+dy)]]<0)continue;cost*=1.42}
      const ng=g[c]+cost+wv(nx/7,ny/7,71)*.5;if(ng<g[n]){g[n]=ng;from[n]=c;push(ng+Math.hypot(tx-nx,ty-ny)*.3,n)}}}
  const p=[];let k=t;if(from[k]<0)return p;while(k!==s){p.push(k);k=from[k]}p.push(s);return p.reverse()}
const DIRS8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function paint(x,y,t){const c=tl(x,y);if(c===4||c===5||c===12||c===11||c===10||!inb(x,y))return;if(c===1){setT(x,y,7);return}if(c===7)return;setT(x,y,t)}
function carve(a,b,main){const p=astar(a.x,a.y,b.x,b.y),t=main?10:2;let px=-1,py=-1;
  for(const k of p){const x=k%W,y=(k/W)|0;paint(x,y,t);if(main){paint(x+1,y,t);paint(x,y+1,t)}if(px>=0&&x!==px&&y!==py){paint(px,y,t);if(main)paint(px+1,y,t)}px=x;py=y}}
{const n=SETT.length,inT=[0],edges=new Set(),key=(a,b)=>a<b?a+'-'+b:b+'-'+a,D=(a,b)=>Math.hypot(SETT[a].x-SETT[b].x,SETT[a].y-SETT[b].y);
  while(inT.length<n){let best=null;for(const a of inT)for(let b=0;b<n;b++)if(!inT.includes(b)&&(!best||D(a,b)<best[2]))best=[a,b,D(a,b)];inT.push(best[1]);edges.add(key(best[0],best[1]))}
  SETT.forEach((s,a)=>{if(s.type==='village')return;const o=SETT.map((_,b)=>b).filter(b=>b!==a&&SETT[b].type!=='village').sort((p,q)=>D(a,p)-D(a,q));o.slice(0,s.type==='city'?2:1).forEach(b=>edges.add(key(a,b)))});
  const big=i=>SETT[i].type!=='village';
  [...edges].map(e=>e.split('-').map(Number)).sort((p,q)=>(big(q[0])&&big(q[1]))-(big(p[0])&&big(p[1]))).forEach(([a,b])=>carve(SETT[a],SETT[b],big(a)&&big(b)))}

/* resources */
const near=(x,y,pad)=>SETT.some(s=>Math.hypot(s.x-x,s.y-y)<s.r+pad);
const dS=(x,y)=>Math.hypot(x-START.x,y-START.y);
const isWay=t=>t===2||t===7||t===10||t===11;
const wayNear=(x,y)=>{for(const[dx,dy]of DIRS8)if(isWay(tl(x+dx,y+dy)))return true;return false};
function dirName(x,y){const a=Math.atan2(y-START.y,x-START.x),i=((Math.round(a/(Math.PI/4))%8)+8)%8;return['east','south-east','south','south-west','west','north-west','north','north-east'][i]}
let QUARRY=null,WARDEN=null;
{let best=null;for(let tr=0;tr<8000;tr++){const a=rng()*6.28,d=13+rng()*(7+tr/400),x=Math.round(START.x+Math.cos(a)*d),y=Math.round(START.y+Math.sin(a)*d);let ok=!near(x,y,4);for(let j=-4;j<=4&&ok;j++)for(let i=-4;i<=4;i++){const t=tl(x+i,y+j);if(t!==0&&t!==6&&t!==8){ok=false;break}}if(ok){best=[x,y];break}}
  if(best){QUARRY=best;const[x,y]=best;for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)if(i*i+j*j<=10)setT(x+i,y+j,6);for(const[i,j]of[[-2,-1],[1,-2],[2,1],[-1,2],[0,0],[-2,1]])put(x+i,y+j,{t:'rock',k:'rust'})}}
{let best=null,bd=0;for(let tr=0;tr<4000;tr++){const x=RI(12,W-13),y=RI(12,H-13),d=dS(x,y);if(d<=bd||near(x,y,14))continue;let ok=true;for(let j=-8;j<=8&&ok;j++)for(let i=-8;i<=8;i++){const t=tl(x+i,y+j);if(t===1||t===4||t===5||t===12||isWay(t)){ok=false;break}}if(ok){bd=d;best=[x,y]}}
  if(best){WARDEN=best;const[x,y]=best;for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){const d=Math.hypot(i,j);if(d<=7.6)setT(x+i,y+j,6);if(d>=6.4&&d<=7.6){const a=Math.atan2(START.y-y,START.x-x),b=Math.atan2(j,i);let df=Math.abs(a-b);if(df>Math.PI)df=Math.PI*2-df;if(df>.35)setT(x+i,y+j,9)}}
    for(const[i,j]of[[-3,-3],[3,-3],[-4,2],[4,1],[0,-4]])put(x+i,y+j,{t:'rock',k:'grey'});
    let tgt=null,td=1e9;SETT.forEach(s=>{const d=Math.hypot(s.x-x,s.y-y);if(d<td){td=d;tgt=s}});const a=Math.atan2(tgt.y-y,tgt.x-x);carve({x:Math.round(x+Math.cos(a)*7),y:Math.round(y+Math.sin(a)*7)},tgt,false)}}
for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){const t=tl(x,y);if(obj[id(x,y)])continue;
  if(t===0&&!near(x,y,3)&&!wayNear(x,y)){const f=wf(x/20+300,y/20,31),n=hash(x,y,3);if((f>.55&&n>.4)||n>.975)put(x,y,{t:'tree',k:wf(x/26+500,y/26,41)>.58&&dS(x,y)>26?'ash':'pine'})}
  else if(t===6&&!near(x,y,2)&&!wayNear(x,y)&&!(WARDEN&&Math.hypot(x-WARDEN[0],y-WARDEN[1])<8)){const n=hash(x,y,5);if(n>.88)put(x,y,{t:'rock',k:dS(x,y)>95&&hash(x,y,6)>.55?'dusk':dS(x,y)>55&&hash(x,y,6)>.4?'grey':'rust'});else if(n<.035)setT(x,y,9)}
  else if(t===1){let lnd=0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const q=tl(x+dx,y+dy);if(q!==1&&q!==7&&q!==9)lnd++}if(lnd&&land[id(x,y)]>.12&&hash(x,y,7)>.9&&!near(x,y,1))put(x,y,{t:'spot',k:dS(x,y)<45?'minnow':hash(x,y,8)>.45?'pike':'minnow'})}}
{const spots=[];for(let y=START.y-26;y<=START.y+26;y++)for(let x=START.x-26;x<=START.x+26;x++){if(tl(x,y)!==1)continue;const o=obj[id(x,y)];if(o)continue;let lnd=0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const q=tl(x+dx,y+dy);if(q!==1&&q!==7)lnd++}if(lnd)spots.push([x,y,dS(x,y)])}
  spots.sort((a,b)=>a[2]-b[2]);let made=0;
  if(spots.length<2){let px=null;for(let tr=0;tr<500&&!px;tr++){const a=rng()*6.28,x=Math.round(START.x+Math.cos(a)*15),y=Math.round(START.y+Math.sin(a)*15);let ok=!near(x,y,3);for(let j=-3;j<=3&&ok;j++)for(let i=-3;i<=3;i++)if(isWay(tl(x+i,y+j))||obj[id(x+i,y+j)]){ok=false;break}if(ok)px=[x,y]}
    if(px){for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){const d=Math.hypot(i,j);if(d<=2.4){setT(px[0]+i,px[1]+j,1);obj[id(px[0]+i,px[1]+j)]=null}else if(d<=3.3&&tl(px[0]+i,px[1]+j)===0)setT(px[0]+i,px[1]+j,3)}put(px[0]+2,px[1],{t:'spot',k:'minnow'});put(px[0]-2,px[1],{t:'spot',k:'minnow'});made=2}}
  for(const[x,y]of spots){if(made>=3)break;if(spots.length>=2&&!obj[id(x,y)]){put(x,y,{t:'spot',k:'minnow'});made++}}
  let trees=0;for(let y=START.y-18;y<=START.y+18;y++)for(let x=START.x-18;x<=START.x+18;x++)if(obj[id(x,y)]?.t==='tree')trees++;
  if(trees<10)for(let tr=0;tr<400&&trees<16;tr++){const a=rng()*6.28,d=10+rng()*8,x=Math.round(START.x+Math.cos(a)*d),y=Math.round(START.y+Math.sin(a)*d);if(tl(x,y)===0&&!obj[id(x,y)]&&!wayNear(x,y)&&!near(x,y,2)){put(x,y,{t:'tree',k:'pine'});trees++}}}



/* ---------- material tiers: every wood, ore and fishing tier gets a home ----------
   Tiers rise with distance from Hollowmere, so the far Deepwild holds the rarest materials. */
const TREES=['ash','oak','yew','ironwood','silverbark','ghostwood','starwood','celestial'];
const clampT=t=>Math.max(1,Math.min(8,t));
const TREE_BANDS=[0,30,46,62,80,98,118,138];
/* higher woods are rarer: past its band a tree may still grow as the wood below it */
const treeTier=(x,y)=>{const d=dS(x,y);let t=1;TREE_BANDS.forEach((b,i)=>{if(d>=b)t=i+1});
  for(let k=t;k>1;k--){const keep=k<=3?.85:k<=5?.55:.4;if(hash(x,y,61+k)<keep)break;t--}return clampT(t)};
const ROCKS=[[0,'tin'],[0,'copper'],[45,'iron'],[58,'coal'],[80,'cobalt'],[100,'gold'],[116,'gloomstone'],[134,'void']];
const rockKind=(x,y)=>{const d=dS(x,y),h=hash(x,y,62);if(d<45)return h<.5?'tin':'copper';
  const ok=ROCKS.filter(([m])=>d>=m);const top=ok.slice(-3);return top[Math.min(top.length-1,Math.floor(h*top.length))][1]};
const spotKind=(x,y)=>{const d=dS(x,y),h=hash(x,y,63);if(d>110&&h>.5)return 'voideel';if(d>60&&h>.55)return 'tunny';if(d>=45&&h>.3)return 'pike';return 'minnow'};
for(let i=0;i<W*H;i++){const o=obj[i];if(!o)continue;const x=i%W,y=(i/W)|0;
  if(o.t==='tree')o.k=TREES[treeTier(x,y)-1];
  else if(o.t==='rock')o.k=QUARRY&&Math.hypot(x-QUARRY[0],y-QUARRY[1])<5?(hash(x,y,64)<.5?'tin':'copper'):rockKind(x,y);
  else if(o.t==='spot'&&dS(x,y)>18)o.k=spotKind(x,y)}
/* make sure every tier exists somewhere sensible, in its distance band */
const freeLand=(x,y)=>inb(x,y)&&[0,6,8,3].includes(tl(x,y))&&!obj[id(x,y)]&&!near(x,y,2)&&!wayNear(x,y);
const ensure=(test,count,minD,maxD,make,seed)=>{let have=0;for(let i=0;i<W*H;i++)if(obj[i]&&test(obj[i]))have++;
  for(let tr=0;have<count&&tr<20000;tr++){const a=hash(tr,seed,65)*6.283,d=minD+hash(tr,seed,66)*(maxD-minD),x=Math.round(START.x+Math.cos(a)*d),y=Math.round(START.y+Math.sin(a)*d);
    if(freeLand(x,y)){make(x,y);have++}}};
TREES.forEach((k,i)=>ensure(o=>o.t==='tree'&&o.k===k,12,Math.max(8,i*17+14),i*17+40,(x,y)=>put(x,y,{t:'tree',k}),100+i));
ROCKS.forEach(([m,k],i)=>ensure(o=>o.t==='rock'&&o.k===k,8,Math.max(12,m+4),m+30,(x,y)=>{setT(x,y,6);put(x,y,{t:'rock',k})},200+i));
/* fishing: deep-water tiers on the coast further out */
for(const[k,minD,maxD]of[['tunny',62,105],['voideel',112,160]]){let have=0;for(let i=0;i<W*H;i++)if(obj[i]?.t==='spot'&&obj[i].k===k)have++;
  for(let i=0;i<W*H&&have<6;i++){const x=i%W,y=(i/W)|0;if(tl(x,y)!==1||obj[i]||dS(x,y)<minD||dS(x,y)>maxD||hash(x,y,67)<.97)continue;
    if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>[0,3,6,8].includes(tl(x+dx,y+dy)))){put(x,y,{t:'spot',k});have++}}}
/* crafting: flax patches by villages, looms in towns and cities, arcane altars in cities and Hollowmere */
const nearCentre=(s,pad,make)=>{for(let r=2;r<s.r+pad;r++)for(let a=0;a<24;a++){const x=Math.round(s.x+Math.cos(a/24*6.283)*r),y=Math.round(s.y+Math.sin(a/24*6.283)*r);
  if(inb(x,y)&&[0,2,10,11,3].includes(tl(x,y))&&!obj[id(x,y)]&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>!obj[id(x+dx,y+dy)]&&![1,5,9,12].includes(tl(x+dx,y+dy)))){make(x,y);return true}}return false};
for(const s of SETT){
  if(s.type!=='village'||s===START)nearCentre(s,0,(x,y)=>put(x,y,{t:'loom'}));
  if(s.type==='city'||s===START)nearCentre(s,0,(x,y)=>put(x,y,{t:'altar'}));
  for(let i=0;i<4;i++)nearCentre(s,2,(x,y)=>put(x,y,{t:'patch'}));
  let flax=0;for(let tr=0;tr<400&&flax<(s===START?6:4);tr++){const a=hash(tr,s.x,68)*6.283,d=s.r+2+hash(tr,s.y,69)*6,x=Math.round(s.x+Math.cos(a)*d),y=Math.round(s.y+Math.sin(a)*d);
    if(inb(x,y)&&tl(x,y)===0&&!obj[id(x,y)]&&!wayNear(x,y)){put(x,y,{t:'flax'});flax++}}}
/* four elemental shrines out in the wild, one per direction, to charge blank orbs */
const SHRINES=[];[['air',-Math.PI/2],['fire',0],['earth',Math.PI/2],['water',Math.PI]].forEach(([k,ang],i)=>{
  for(let tr=0;tr<4000;tr++){const a=ang+(hash(tr,i,70)-.5)*1.2,d=48+hash(tr,i,71)*30,x=Math.round(START.x+Math.cos(a)*d),y=Math.round(START.y+Math.sin(a)*d);
    if(freeLand(x,y)&&freeLand(x+1,y)&&freeLand(x,y+1)){put(x,y,{t:'shrine',k});SHRINES.push([x,y,k]);break}}});
return { W, H, tiles, obj, land, settlements: SETT, start: START, houses: HOUSES, quarry: QUARRY, warden: WARDEN, shrines: SHRINES, dirName };
}
