// Every sound in the game, made in code (there are no audio files): the effects, the ambience of the
// place you are in and its music. Two buses, one for sound and one for music, each with its own switch and
// volume kept on this device. `place()` says where the player is: 'out', 'indoor', 'wild', 'sanct' or 'boss'.
import { makeVoices } from './voices.js';

export function makeSFX({ dayMs, place = () => 'out' }) {
const read=(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:v}catch(e){return d}};
const keep=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
let ac=null,muted=read('hm_mute','0')==='1',musicOn=read('hm_music','1')!=='0';
const level=k=>{const v=parseFloat(read(k,'1'));return v>=0&&v<=1?v:1};
let sVol=level('hm_vol_sound'),mVol=level('hm_vol_music');
let sfxOut=null,mGain=null,wGain=null,wFilter=null,echoIn=null,theme=null,now_='',noiseBuf=null;
const sOn=()=>muted?0:sVol,mOn=()=>muted||!musicOn?0:.9*mVol;
const apply=()=>{if(!ac)return;sfxOut.gain.value=sOn();mGain.gain.value=mOn()};
const ctx=()=>{if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();sfxOut=ac.createGain();mGain=ac.createGain();sfxOut.connect(ac.destination);mGain.connect(ac.destination);apply();start()}catch(e){}}if(ac&&ac.state!=='running')ac.resume?.()?.catch?.(()=>{});return ac};
/* effects are dropped, not queued, while a phone still has sound locked or the tab is in the background */
const live=()=>{if(muted||!sVol)return null;const c=ctx();return c&&c.state==='running'&&!document.hidden?c:null};
const tone=(f,d,type='sine',v=.14,slide=0,delay=0,out=null)=>{const c=live();if(!c)return;const t0=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t0);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide),t0+d);g.gain.setValueAtTime(v,t0);g.gain.exponentialRampToValueAtTime(.001,t0+d);o.connect(g);g.connect(out||bus||sfxOut);o.start(t0);o.stop(t0+d+.02)};
const noise=(d=.08,v=.1,delay=0)=>{const c=live();if(!c)return;const t0=c.currentTime+delay,len=Math.max(1,(c.sampleRate*d)|0),buf=c.createBuffer(1,len,c.sampleRate),ch=buf.getChannelData(0);for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*(1-i/len);const src=c.createBufferSource();src.buffer=buf;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=800;const g=c.createGain();g.gain.value=v;src.connect(f);f.connect(g);g.connect(bus||sfxOut);src.start(t0)};
/* filtered noise whose pitch moves: whooshes, roars, wingbeats. `rise` is the share of `d` spent swelling */
const air=(d,v,from,to,{type='bandpass',q=1,delay=0,rise=.15}={})=>{const c=live();if(!c)return;
  if(!noiseBuf){noiseBuf=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const ch=noiseBuf.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1}
  const t0=c.currentTime+delay,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();src.buffer=noiseBuf;src.loop=true;f.type=type;f.Q.value=q;
  f.frequency.setValueAtTime(from,t0);f.frequency.exponentialRampToValueAtTime(to,t0+d);g.gain.setValueAtTime(.0001,t0);g.gain.linearRampToValueAtTime(v,t0+d*rise);g.gain.exponentialRampToValueAtTime(.001,t0+d);
  src.connect(f);f.connect(g);g.connect(sfxOut);src.start(t0,Math.random());src.stop(t0+d+.02)};
/* work sounds and whips share a few places (voices.js). `play` runs with its own outlet, so that it can be cut. */
const voices=makeVoices();let bus=null;
const LENGTH={fall:1.45,crumble:.35};
const limited=(near,length,delay,play)=>{const c=live();if(!c)return;const own=c.createGain();
  if(!voices.claim(near,length,c.currentTime+delay,()=>own.disconnect()))return;
  own.connect(sfxOut);bus=own;try{play(c,own)}finally{bus=null}
  setTimeout(()=>own.disconnect(),(delay+length)*1000+200)};
/* a throat: a buzzing note shaken by a slower one, muffled */
const growl=(f,to,d,v,{wob=28,cut=600,delay=0,type='sawtooth'}={})=>{const c=live();if(!c)return;const t0=c.currentTime+delay,o=c.createOscillator(),l=c.createOscillator(),lg=c.createGain(),fl=c.createBiquadFilter(),g=c.createGain();
  o.type=type;o.frequency.setValueAtTime(f,t0);o.frequency.exponentialRampToValueAtTime(Math.max(30,to),t0+d);l.frequency.value=wob;lg.gain.value=f*.18;l.connect(lg);lg.connect(o.frequency);fl.type='lowpass';fl.frequency.value=cut;
  g.gain.setValueAtTime(.0001,t0);g.gain.linearRampToValueAtTime(v,t0+d*.2);g.gain.exponentialRampToValueAtTime(.001,t0+d);o.connect(fl);fl.connect(g);g.connect(sfxOut);o.start(t0);l.start(t0);o.stop(t0+d+.02);l.stop(t0+d+.02)};

/* ---------- music and ambience ---------- */
const mf=m=>440*Math.pow(2,(m-69)/12);
const nightF=()=>{const h=((Date.now()%dayMs)+dayMs)%dayMs/dayMs*24;return h<5.5||h>19?.9:h>17.5?.4:0};
/* each place: two turns of chords (so it does not come round the same), seconds a chord, loudness, and the odd plucked note */
const THEMES={
  day:{turns:[[[50,57,60,64],[55,59,62,65],[53,57,60,65],[48,55,59,64]],[[50,57,62,65],[57,60,64,67],[46,53,58,62],[48,55,60,64]]],dur:8,v:1,notes:[62,64,65,69,72,74],every:1.6,pv:.04,skip:.55},
  night:{turns:[[[50,57,60,65],[46,53,57,62],[45,52,57,64],[50,57,60,65]],[[43,50,58,62],[45,52,57,60],[46,53,58,65],[45,52,56,61]]],dur:11,v:1,notes:[62,65,69,72],every:2.4,pv:.026,skip:.6},
  indoor:{turns:[[[48,55,60,64],[53,57,60,65],[50,57,60,65],[55,59,62,65]]],dur:9,v:.55,notes:[64,67,72],every:2.8,pv:.022,skip:.6},
  wild:{turns:[[[38,45,50,53],[37,44,49,52],[36,43,48,51],[38,44,50,53]],[[38,45,51,53],[34,41,50,53],[36,43,49,51],[33,40,48,52]]],dur:12,v:1.15,notes:[50,51,57],every:4.5,pv:.03,skip:.6},
  sanct:{turns:[[[40,47,52,53],[40,47,52,55],[38,45,50,51],[40,47,53,59]]],dur:13,v:1,notes:[76,77,83,88],every:5,pv:.02,skip:.55},
  boss:{turns:[[[38,45,50,53],[39,46,51,55],[38,45,50,53],[36,43,49,52]],[[38,45,50,56],[34,41,50,53],[39,46,51,54],[37,44,49,52]]],dur:2.4,v:1.25,drum:.6},
};
let nextChord=0,nextNote=0,nextDrum=0,chordIdx=0,ambAt=0;
function padNote(c,f,at,dur,v,out){const o=c.createOscillator(),o2=c.createOscillator(),g=c.createGain(),fl=c.createBiquadFilter();o.type='triangle';o2.type='sine';o.frequency.value=f;o2.frequency.value=f*1.003;fl.type='lowpass';fl.frequency.value=900;g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+dur*.3);g.gain.setValueAtTime(v,at+dur*.7);g.gain.linearRampToValueAtTime(0,at+dur);o.connect(fl);o2.connect(fl);fl.connect(g);g.connect(out);o.start(at);o2.start(at);o.stop(at+dur+.05);o2.stop(at+dur+.05)}
function pluck(c,f,at,v,out){const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(v,at);g.gain.exponentialRampToValueAtTime(.001,at+.9);o.connect(g);g.connect(out);if(echoIn)g.connect(echoIn);o.start(at);o.stop(at+1)}
function drum(c,at,v,out){const o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(96,at);o.frequency.exponentialRampToValueAtTime(42,at+.22);g.gain.setValueAtTime(v,at);g.gain.exponentialRampToValueAtTime(.001,at+.34);o.connect(g);g.connect(out);o.start(at);o.stop(at+.36)}
function mood(){const p=place();return THEMES[p]&&p!=='day'&&p!=='night'?p:nightF()>.5?'night':'day'}
function score(){const c=ac;if(!c||c.state!=='running'||muted)return;const t=c.currentTime,name=mood(),th=THEMES[name];
  if(name!==now_){ /* the old place fades out under the new one */
    if(theme){const old=theme;old.gain.setValueAtTime(old.gain.value,t);old.gain.linearRampToValueAtTime(0,t+1.6);setTimeout(()=>old.disconnect(),2200)}
    theme=c.createGain();theme.gain.setValueAtTime(0,t);theme.gain.linearRampToValueAtTime(th.v,t+1.6);theme.connect(mGain);now_=name;chordIdx=0;nextChord=t+.1;nextNote=t+1.5;nextDrum=t+.2;
    if(wGain){wGain.gain.setTargetAtTime(WIND[name],t,.8);wFilter.frequency.setTargetAtTime(name==='wild'?260:name==='sanct'?180:420,t,.8)}}
  if(musicOn&&mVol){
    if(nextChord<t)nextChord=t+.1;if(nextNote<t)nextNote=t+.5;if(nextDrum<t)nextDrum=t+.1;
    while(nextChord<t+1.2){const turn=th.turns[((chordIdx/(th.turns[0].length*2))|0)%th.turns.length],ch=turn[chordIdx%turn.length];chordIdx++;for(const m of ch)padNote(c,mf(m),nextChord,th.dur,m===ch[0]?.05:.032,theme);nextChord+=th.dur}
    while(th.notes&&nextNote<t+1.2){if(Math.random()>th.skip)pluck(c,mf(th.notes[(Math.random()*th.notes.length)|0]),nextNote,th.pv,theme);nextNote+=th.every}
    while(th.drum&&nextDrum<t+1.2){drum(c,nextDrum,.11,theme);nextDrum+=th.drum}}
  /* the sounds of the place: birds and crickets only out of doors, on this side of the line */
  if(t<ambAt)return;const r=Math.random;
  if(name==='day'&&nightF()<.5){ambAt=t+4+r()*8;const n=2+((r()*3)|0),base=2500+r()*900;for(let i=0;i<n;i++)tone(base+r()*300,.07,'sine',.014,-700,i*.13)}
  else if(name==='night'){ambAt=t+2.5+r()*3;for(let i=0;i<6;i++)tone(4300,.03,'sine',.007,0,i*.075)}
  else if(name==='wild'){ambAt=t+9+r()*14;if(r()<.5)growl(150+r()*40,82,1.6,.022,{wob:5,cut:420});else air(3,.05,180,520,{q:6,rise:.5})}
  else if(name==='sanct'){ambAt=t+3+r()*6;const f=900+r()*700;tone(f,.09,'sine',.022,-500);tone(f*.99,.3,'sine',.007,-450,.19)}
  else if(name==='indoor'){ambAt=t+1.5+r()*4;noise(.03,.035);noise(.02,.025,.09+r()*.2)}
  else ambAt=t+3}
function start(){const c=ac;
  const echo=c.createDelay(1);echo.delayTime.value=.29;const fb=c.createGain();fb.gain.value=.26;const wet=c.createGain();wet.gain.value=.2;echoIn=c.createGain();echoIn.connect(echo);echo.connect(fb);fb.connect(echo);echo.connect(wet);wet.connect(mGain);
  const len=2*c.sampleRate,buf=c.createBuffer(1,len,c.sampleRate),ch=buf.getChannelData(0);let last=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;ch[i]=last*3}
  const src=c.createBufferSource();src.buffer=buf;src.loop=true;wFilter=c.createBiquadFilter();wFilter.type='lowpass';wFilter.frequency.value=420;wGain=c.createGain();wGain.gain.value=.05;const lfo=c.createOscillator();lfo.frequency.value=.07;const lg=c.createGain();lg.gain.value=.02;lfo.connect(lg);lg.connect(wGain.gain);src.connect(wFilter);wFilter.connect(wGain);wGain.connect(sfxOut) /* so the sound switch and slider silence the wind too */;src.start();lfo.start();
  setInterval(()=>{try{score()}catch(e){}},450)}
const WIND={day:.05,night:.05,indoor:.012,wild:.085,sanct:.03,boss:.04};

/* ---------- creatures: which voice each has ---------- */
const VOICES=[['drake',/wyvern|drake|wyrm|basilisk/],['skitter',/spider|grub|moth(?!er)|famine|loom|matriarch|riftfang|rift_maw/],['wet',/mud|leech|bog|spore|sprite|rot_mother/],['bird',/falcon|spire_echo/],
  ['spirit',/wraith|wisp|shadow|widow|sovereign|archmage|zealot|vaelen|caelor|aurelia/],['stone',/golem|warden|colossus|tyrant/],['human',/poacher|chancellor|knife|miller|regent|marshal/],['rodent',/rat/],['sheep',/sheep/]];
const family=k=>VOICES.find(([,re])=>re.test(k))?.[0]??'beast';
const CRY={ /* (loudness, pitch: lower for bosses, length) */
  beast:(v,p,l)=>growl(130*p,75*p,.34*l,.09*v,{wob:31,cut:700}),
  drake:(v,p,l)=>{growl(190*p,70*p,.55*l,.075*v,{wob:22,cut:900});air(.5*l,.06*v,1400*p,300*p)},
  skitter:(v,p,l)=>{for(let i=0;i<5*l;i++)air(.025,.09*v,2600*p,1800*p,{q:5,delay:i*.04})},
  wet:(v,p,l)=>{air(.22*l,.1*v,700*p,180*p,{q:7});tone(150*p,.16*l,'sine',.05*v,-80)},
  bird:(v,p,l)=>{tone(1500*p,.2*l,'sawtooth',.022*v,-800);tone(1700*p,.14*l,'sawtooth',.016*v,-900,.13)},
  spirit:(v,p,l)=>{tone(420*p,.6*l,'sine',.04*v,-180);tone(433*p,.6*l,'sine',.035*v,-200);air(.6*l,.03*v,900*p,2200*p,{q:9,rise:.6})},
  stone:(v,p,l)=>{air(.45*l,.16*v,260*p,80*p,{type:'lowpass'});tone(62*p,.4*l,'sine',.12*v,-20)},
  human:(v,p,l)=>growl(120*p,85*p,.18*l,.07*v,{wob:11,cut:950}),
  rodent:(v,p)=>{tone(1900*p,.05,'square',.016*v,-500);tone(2100*p,.05,'square',.012*v,-600,.07)},
  sheep:(v,p,l)=>growl(330*p,290*p,.4*l,.04*v,{wob:9,cut:1400}),
};
const RELEASE={ /* what leaves a bow or a staff */
  arrow:(v,d)=>{tone(196,.11,'triangle',.11*v,-90,d);air(.16,.07*v,2600,900,{delay:d+.02})},
  bolt:(v,d)=>{noise(.04,.16*v,d);tone(128,.1,'square',.05*v,-60,d);air(.12,.06*v,1900,800,{delay:d+.03})},
  fire:(v,d)=>{air(.42,.12*v,240,1500,{type:'lowpass',delay:d,rise:.5});tone(90,.3,'sawtooth',.035*v,50,d)},
  water:(v,d)=>{for(let i=0;i<3;i++)tone(720-i*150,.11,'sine',.05*v,-260,d+i*.05);air(.3,.05*v,1200,400,{q:3,delay:d})},
  air:(v,d)=>{air(.38,.1*v,500,3200,{q:4,delay:d,rise:.55})},
  earth:(v,d)=>{air(.3,.15*v,420,90,{type:'lowpass',delay:d});tone(74,.28,'sine',.11*v,-26,d)},
  magic:(v,d)=>{tone(294,.3,'sine',.045*v,190,d);tone(441,.3,'sine',.028*v,250,d+.02);air(.24,.03*v,1800,3600,{q:8,delay:d})},
};
let lastShot=0,lastCry=0,lastWarn=0;

return{get muted(){return muted},toggle(){muted=!muted;keep('hm_mute',muted?'1':'0');apply();if(!muted)this.click();return muted},
  get musicOn(){return musicOn},toggleMusic(){musicOn=!musicOn;keep('hm_music',musicOn?'1':'0');apply();now_='';if(musicOn)this.click();return musicOn},
  get soundVolume(){return sVol},get musicVolume(){return mVol},
  setVolume(which,v){v=Math.max(0,Math.min(1,+v||0));if(which==='music'){mVol=v;keep('hm_vol_music',String(v))}else{sVol=v;keep('hm_vol_sound',String(v))}apply()},
  unlock(){ctx();return ac?.state==='running'},
  crackle(){noise(.05,.14);noise(.09,.1,.05);tone(520,.08,'square',.05,-300)},bus(){return ac?{ac,out:sfxOut}:null},
  /* Liar's Bones: bone dice rattled in a leather cup, the cups coming up, and a fist on the boards for "Liar!" */
  boneShake(){for(let i=0;i<14;i++)air(.028,.028+Math.random()*.02,2600+Math.random()*1400,1500,{q:5,delay:i*.045+Math.random()*.02});air(.6,.012,500,300,{q:1,rise:.4})},
  boneLift(delay=0){air(.22,.035,260,900,{q:1.4,delay,rise:.6});for(let i=0;i<3;i++)air(.03,.03,2400,1500,{q:5,delay:delay+.2+i*.06});tone(170,.09,'triangle',.05,-60,delay+.18)},
  boneLiar(){tone(92,.32,'sine',.13,-40);air(.09,.09,900,200,{q:1});tone(208,.3,'sawtooth',.028,-70,.06);tone(147,.45,'sawtooth',.03,-50,.16)},
  click(){tone(660,.05,'triangle',.05)},door(){noise(.14,.06);tone(95,.16,'triangle',.05,-30)},hit(){noise(.07,.16);tone(120,.08,'square',.07,-60)},miss(){noise(.12,.04)},hurt(){tone(90,.15,'sawtooth',.1,-40)},
    horn(){tone(146,1.1,'sawtooth',.09,8);tone(220,1.2,'sawtooth',.06,6,.12);tone(146,.9,'triangle',.08,0,1.1)},wildIn(){tone(73,1.1,'sawtooth',.06,-18);tone(110,.9,'triangle',.05,-30,.08);noise(.6,.025);tone(52,1.2,'sine',.12,-10,.02)},wildOut(){tone(392,.3,'sine',.04);tone(523,.45,'sine',.035,0,.14)},
    teleport(){noise(.35,.05);tone(280,.4,'sine',.07,640);tone(560,.35,'triangle',.04,420,.05)},sold(){tone(1320,.06,'square',.04);tone(1760,.1,'square',.04,0,.05);tone(1568,.14,'triangle',.05,0,.11)},
    splash(){noise(.18,.05)},
    /* a rare find: two struck notes and a high one over them */
    rare(){tone(659,.5,'sine',.09);tone(988,.6,'sine',.08,0,.09);tone(1319,.9,'triangle',.05,0,.18)},
    /* an arrow, a bolt or a spell setting off; `v` falls with distance, `delay` (ms) waits for the draw */
    shot(look,v=1,delay=0){const t=performance.now();if(v<=0||t-lastShot<90)return;lastShot=t;(RELEASE[look]||RELEASE.magic)(v,delay/1000)},
    /* a great blow is coming: two low horn notes, unlike anything else in the game */
    warn(){const t=performance.now();if(t-lastWarn<900)return;lastWarn=t;growl(147,142,.28,.13,{wob:6,cut:900});growl(104,98,.6,.16,{wob:6,cut:700,delay:.24});tone(52,.7,'sine',.14,-10,.24)},
    /* a creature attacking, or (`dead`) falling */
    voice(kind,v=1,dead=false,boss=false){const t=performance.now();if(v<=0||(!dead&&t-lastCry<900))return;lastCry=t;CRY[family(kind)](v*(boss?1.35:1),(boss?.68:1)*(dead?.8:.95+Math.random()*.12),(boss?1.5:1)*(dead?1.5:1))},
    /* a footfall on 'grass', 'stone' or 'wood', kept very quiet */
    step(ground,run){const v=run?1.25:1,j=.85+Math.random()*.3;if(ground==='wood'){tone(105*j,.06,'sine',.03*v,-40);air(.05,.025*v,500*j,200,{type:'lowpass'})}else if(ground==='stone')air(.045,.035*v,1700*j,900,{q:1.4});else air(.075,.028*v,700*j,250,{type:'lowpass'})},
    equip(){air(.09,.06,3200,1600,{q:2});tone(1180,.06,'triangle',.03,-240,.03);tone(1570,.05,'triangle',.022,-300,.07)},
    drop(){air(.1,.07,600,160,{type:'lowpass'});tone(120,.08,'sine',.05,-40)},
    /* work: the bite of an axe, the ring of a pick, and the rest; `v` falls away with distance */
    work(kind,v=1){if(muted||v<=0)return;limited(v,LENGTH[kind]??.2,0,()=>{const j=.92+Math.random()*.16;
      if(kind==='woodcutting'){noise(.09,.2*v);tone(150*j,.12,'square',.065*v,-90);tone(640*j,.035,'triangle',.05*v,-320)}
      else if(kind==='mining'){tone(1850*j,.1,'triangle',.06*v,-420);tone(2750*j,.05,'sine',.035*v,-300,.004);noise(.06,.11*v)}
      else if(kind==='forging'){tone(1180*j,.16,'square',.035*v,-120);tone(2360*j,.1,'triangle',.04*v,-200,.005);noise(.05,.09*v)}
      else if(kind==='fishing')noise(.2,.05*v);else if(kind==='crafting')noise(.05,.035*v);
      else if(kind==='smithing')noise(.14,.045*v);else if(kind==='firemaking')noise(.035,.05*v);
      else if(kind==='fall'){noise(.3,.05*v);noise(.45,.15*v,.95);tone(70,.4,'sine',.14*v,-25,.97)}
      else if(kind==='crumble'){noise(.32,.15*v);tone(95,.22,'triangle',.08*v,-45)}})},
    /* a whip: the air parting as the lash goes over, then the snap */
    crack(at=0,near=1){limited(near,.1,at,(c,out)=>{noise(.22,.035,Math.max(0,at-.2));const t0=c.currentTime+at,len=(c.sampleRate*.07)|0,buf=c.createBuffer(1,len,c.sampleRate),ch=buf.getChannelData(0);for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*(1-i/len)**6;const src=c.createBufferSource();src.buffer=buf;const f=c.createBiquadFilter();f.type='highpass';f.frequency.value=1500;const g=c.createGain();g.gain.value=.34;src.connect(f);f.connect(g);g.connect(out);src.start(t0);tone(2400,.035,'triangle',.05,-2000,at)})},quest(){tone(392,.14,'triangle',.07);tone(587,.2,'triangle',.07,0,.12)},error(){tone(140,.09,'square',.028,-30)},
    eat(){tone(300,.07,'sine',.09,-120);tone(240,.07,'sine',.08,-80,.08)},coin(){tone(1320,.06,'square',.04);tone(1760,.1,'square',.04,0,.05)},
    craft(){tone(880,.05,'triangle',.07);noise(.04,.05,0,.02)},level(){[523,659,784,1047].forEach((f,i)=>tone(f,.16,'triangle',.08,0,i*.07))},
    ach(){[784,988,1175,1568].forEach((f,i)=>tone(f,.18,'triangle',.08,0,i*.06))},die(){[392,330,262,196].forEach((f,i)=>tone(f,.22,'sawtooth',.06,0,i*.11))}};
}
