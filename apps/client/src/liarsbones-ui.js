/**
 * Liar's Bones on screen: the table in Hesta's inn, the dice panel and the match card. The server rolls and
 * judges; this only shows what it is told and asks for what the player presses. The wooden buttons and the
 * match card are the ones every minigame shares (minigame-ui.js).
 */
import { BONES_PRIZES, BONES_REGULARS, BONES_SKULL, BONES_TURN_S, bonesRaises } from '@hollowmere/shared';
import { cup, die } from './liarsbones-art.js';
import { showResult, veil as cruVeil } from './minigame-ui.js';

/* the card's seal: a skull die, burnt into wax */
const SEAL = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#6a1c10" stroke="#3a0c06" stroke-width="6"/><rect x="24" y="24" width="52" height="52" rx="10" fill="#dcc590" transform="rotate(-8 50 50)"/><g transform="rotate(-8 50 50)" fill="#3a0c06"><path d="M50 31c-10 0-17 7-17 16 0 5 3 9 7 11v7h5v-4h3v4h4v-4h3v4h5v-7c4-2 7-6 7-11 0-9-7-16-17-16z"/></g><circle cx="43" cy="47" r="4.5" fill="#dcc590"/><circle cx="57" cy="47" r="4.5" fill="#dcc590"/></svg>')}`;
const WORD = { 2: ['two', 'twos'], 3: ['three', 'threes'], 4: ['four', 'fours'], 5: ['five', 'fives'], 6: ['six', 'sixes'] };
const faces = (q, f) => `${q} ${WORD[f][q === 1 ? 0 : 1]}`;

const CSS = `
#lb-veil{position:fixed;inset:0;z-index:9;display:none;justify-content:center;color:#eadfc8;font:600 14px/1.35 Manrope,system-ui,sans-serif;
  background:#0a0604 radial-gradient(ellipse at 50% 38%,#6a3a1855,#0000 62%)}
#lb-veil.open{display:flex}
#lb-end{z-index:10}
#lb-room{display:flex;flex-direction:column;width:min(480px,100%);height:100%;box-sizing:border-box;padding:max(8px,env(safe-area-inset-top)) 10px max(8px,env(safe-area-inset-bottom))}
#lb-head{display:flex;align-items:center;gap:8px}
#lb-head h2{flex:1;margin:0;font:700 19px/1.1 Cinzel,serif;color:#f0cf8e}
#lb-head h2 small{display:block;font:600 11.5px Manrope,system-ui,sans-serif;color:#a8987c;letter-spacing:.04em}
#lb-head h2 small.lb-kind{font-weight:800;letter-spacing:.22em;color:#c99452}
#lb-head button{min-height:40px}
#lb-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;margin-top:8px}
.lb-scroll{overflow:auto;flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}
/* the boards: old oak, stained and scored */
.lb-board{border-radius:14px;border:2px solid #5a3c1c;box-shadow:0 0 0 2px #000,inset 0 0 40px #000b;
  background:repeating-linear-gradient(90deg,#0000 0 58px,#0007 58px 60px),repeating-linear-gradient(1deg,#2e1d10 0 7px,#281809 7px 13px,#321f11 13px 22px)}
.lb-rivals{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.lb-rivals.two{grid-template-columns:repeat(2,1fr)}
.lb-seat{position:relative;min-width:0;padding:5px 3px 6px;text-align:center;border-radius:10px;border:1px solid #4a3218;background:linear-gradient(#21160d,#140d07)}
.lb-seat.turn{border-color:#ffc45a;box-shadow:0 0 0 1px #000,0 0 14px #ffa83a88}
.lb-seat.out{opacity:.42}
.lb-seat b{display:block;font:700 12.5px/1.2 Cinzel,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f2e4c6}
.lb-seat em{display:block;font:800 9.5px/1.4 Manrope,system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#a8987c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lb-seat.house em{color:#c99452}
.lb-cup{display:block;width:40px;height:44px;margin:0 auto 2px}
.lb-seat.turn .lb-cup{animation:lb-shake 1.4s ease-in-out infinite}
@keyframes lb-shake{0%,60%,100%{transform:rotate(0)}70%{transform:rotate(-9deg)}80%{transform:rotate(8deg)}90%{transform:rotate(-5deg)}}
.lb-left{display:flex;justify-content:center;gap:3px;margin-top:3px;height:9px}
.lb-left i{width:9px;height:9px;border-radius:2px;background:linear-gradient(135deg,#e6d8b4,#8a744c);box-shadow:0 1px 0 #000}
.lb-left i.lost{background:#000a;box-shadow:inset 0 0 0 1px #4a3a22}
.lb-mid{background-image:radial-gradient(ellipse at 50% 45%,#ffa03a24,#0000 65%),repeating-linear-gradient(90deg,#0000 0 58px,#0007 58px 60px),repeating-linear-gradient(1deg,#2e1d10 0 7px,#281809 7px 13px,#321f11 13px 22px);flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;padding:8px 10px;text-align:center}
.lb-mid>div{margin:auto 0}
.lb-over{font:800 10.5px Manrope,system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#b89a68}
.lb-claim{display:flex;align-items:center;justify-content:center;gap:12px;margin:4px 0;font:700 46px/1 Cinzel,serif;color:#ffe2a8;text-shadow:0 3px 8px #000}
.lb-claim span{font-size:26px;color:#a8875a}
.lb-claim .lb-die{width:66px;height:70px}
.lb-log{margin:6px 0 0;padding:0;list-style:none;font:italic 600 12.5px/1.5 Manrope,system-ui,sans-serif;color:#b8a688}
.lb-log li:last-child{color:#f0dcb4}
.lb-die{display:block;transform:rotate(var(--lean));filter:drop-shadow(0 3px 3px #000a)}
.lb-die.dim{opacity:.3;filter:grayscale(.6)}
.lb-mine{display:flex;justify-content:center;gap:8px;padding:8px 4px;min-height:62px}
.lb-mine .lb-die{width:min(58px,15vw);height:min(62px,16vw);animation:lb-tumble .45s cubic-bezier(.2,.9,.3,1.2)}
@keyframes lb-tumble{from{transform:translateY(-18px) rotate(-70deg);opacity:0}}
.lb-time{height:5px;border-radius:3px;background:#000a;overflow:hidden}
.lb-time i{display:block;height:100%;background:linear-gradient(90deg,#8a2a14,#e09a3a);transform-origin:left;animation:lb-run linear forwards}
@keyframes lb-run{to{transform:scaleX(0)}}
.lb-ctl{display:flex;flex-direction:column;gap:6px}
.lb-row{display:flex;gap:6px}
.lb-qty{display:flex;align-items:center;justify-content:space-between;gap:4px;flex:0 0 132px}
.lb-qty button{width:44px;height:52px;font-size:22px}
.lb-qty b{font:700 26px Cinzel,serif;color:#ffe2a8;font-variant-numeric:tabular-nums}
.lb-faces{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;flex:1}
.lb-faces button{height:52px;padding:2px;border-radius:9px;border:2px solid #4a3218;background:#150d07}
.lb-faces button .lb-die{width:100%;height:100%;transform:none}
.lb-faces button.on{border-color:#ffc45a;box-shadow:0 0 10px #ffa83a99;background:#3a2410}
.lb-faces button:disabled{opacity:.3}
.lb-row>.cru-btn{flex:1;min-height:50px;font-size:15px}
.lb-row>.cru-btn.red{flex:0 0 132px}
.lb-cups{display:flex;flex-direction:column;gap:4px;margin:6px 0}
.lb-cups div{display:flex;align-items:center;gap:5px;text-align:left}
.lb-cups span{flex:0 1 128px;min-width:0;font:700 11.5px Cinzel,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lb-cups .lb-die{width:30px;height:33px}
.lb-cups div.lose span{color:#ff8a6a}
.lb-verdict{margin:2px 0;font:700 17px/1.3 Cinzel,serif;color:#ffd08a}
.lb-verdict.lie{color:#ff8a6a}
.lb-note{padding:10px 12px;border-radius:12px;border:1px solid #4a3218;background:#170f09}
.lb-note p{margin:4px 0}
.lb-note h3{margin:0 0 6px;font:700 14px Cinzel,serif;color:#d9b878}
.lb-prize{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #33230f}
.lb-prize>span{flex:1;min-width:0}.lb-prize small{display:block;color:#a8987c;font-size:12px}
.lb-prize .lb-die{flex:none;width:34px;height:37px}
.lb-prize .cru-btn{flex:none;min-width:82px}
.lb-foot{display:flex;gap:8px}.lb-foot .cru-btn{flex:1;min-height:52px;font-size:15px}
#lb-chip{position:absolute;display:none;left:10px;z-index:4;min-height:44px;padding:6px 14px;white-space:nowrap}
#lb-chip.on{display:block}
#lb-chip.mine{animation:lb-pulse 1s ease-in-out infinite}
@keyframes lb-pulse{50%{box-shadow:0 0 18px #ffb04a}}
@media(max-height:720px){
  .lb-cup{width:28px;height:31px}
  .lb-claim{font-size:34px}.lb-claim .lb-die{width:48px;height:51px}
  .lb-mine{padding:4px;min-height:46px}.lb-mine .lb-die{width:44px;height:47px}
  .lb-faces button,.lb-qty button{height:46px}
  .lb-row>.cru-btn{min-height:44px}
  .lb-cups .lb-die{width:24px;height:26px}
}
`;

export function createLiarsBonesUI({ THREE, net, view, esc, streamer, onOpen, sfx, me: player, spot }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'lb-css').textContent = CSS;
  const card = cruVeil('lb-end'); // also puts the shared panel styles on the page
  const veil = make(document.body, 'div', 'lb-veil');
  veil.setAttribute('role', 'dialog');
  veil.setAttribute('aria-modal', 'true');
  veil.setAttribute('aria-label', "Liar's Bones");
  const room = make(veil, 'div', 'lb-room');
  const chip = make(view, 'button', 'lb-chip', 'cru-btn on');

  let s = null;                 // the last 'bones' packet
  let page = 'table';           // or 'rules' | 'prizes' | 'leave'
  let q = 1, f = 2, pickedFor = ''; // the claim being made up
  let regulars = 3;
  let shownResult = '';
  let beside = false;           // standing within reach of the table, in the inn

  const open = () => { veil.classList.add('open'); chip.classList.remove('on'); onOpen(); };
  const shut = () => { veil.classList.remove('open'); page = 'table'; drawChip(); };
  const seated = () => s && s.me >= 0 && s.phase !== 'idle';
  const nameOf = (seat, i) => (i === s.me ? 'You' : streamer() && !seat.regular ? 'A player' : seat.name);
  /* the log carries names: your own reads as "You", and streamer mode hides other players' here too */
  const line = (text) => s.seats.reduce((t, seat, i) => {
    if (i === s.me) return t.split(`${seat.name} loses`).join('You lose').split(`${seat.name} takes`).join('You take').split(seat.name).join('You');
    return streamer() && !seat.regular ? t.split(seat.name).join('A player') : t;
  }, text);
  const titleOf = (id) => (id === 'none' ? '' : BONES_PRIZES.find((p) => p.id === id)?.name ?? '');
  const inPlay = () => s.seats.reduce((n, x) => n + x.count, 0);

  /** Starts the picker at the smallest raise on the face last chosen. */
  function settlePick() {
    const key = s.bid ? `${s.bid.q}x${s.bid.f}` : 'open';
    if (key === pickedFor) return;
    pickedFor = key;
    if (!s.bid) { q = Math.max(1, Math.floor(inPlay() / 4)); f = s.mine.find((d) => d !== BONES_SKULL) ?? 2; return; }
    f = s.bid.f < 6 ? s.bid.f + 1 : s.bid.f;
    q = s.bid.f < 6 ? s.bid.q : s.bid.q + 1;
  }
  const minQ = (face) => (!s.bid ? 1 : face > s.bid.f ? s.bid.q : s.bid.q + 1);

  const seatCard = (seat, i) => {
    const turn = s.phase === 'turn' && s.turn === i;
    const tag = seat.gone ? 'Left the table' : seat.regular ? 'Regular · the house' : titleOf(seat.title) || 'Player';
    const pips = Array.from({ length: 5 }, (_, k) => `<i class="${k < seat.count ? '' : 'lost'}"></i>`).join('');
    const about = seat.regular ? BONES_REGULARS.find((r) => r.name === seat.name)?.line ?? '' : '';
    return `<div class="lb-seat${turn ? ' turn' : ''}${seat.count ? '' : ' out'}${seat.regular ? ' house' : ''}" title="${esc(about)}">
      ${cup()}<b>${esc(nameOf(seat, i))}</b><em>${esc(tag)}</em><div class="lb-left" aria-label="${seat.count} dice">${pips}</div></div>`;
  };

  function claimHtml() {
    if (!s.bid) {
      return `<div class="lb-over">${s.turn === s.me ? 'You open' : `${esc(nameOf(s.seats[s.turn], s.turn))} opens`}</div>
        <div class="lb-verdict">The cups are down.</div>`;
    }
    const by = nameOf(s.seats[s.bid.seat], s.bid.seat);
    return `<div class="lb-over">${esc(by)} ${by === 'You' ? 'claim' : 'claims'} there are at least</div>
      <div class="lb-claim" aria-label="${faces(s.bid.q, s.bid.f)}">${s.bid.q}<span>×</span>${die(s.bid.f, s.seats[s.bid.seat].dice, { label: false })}</div>
      <div class="lb-over">among all ${inPlay()} dice · skulls count</div>`;
  }

  function revealHtml() {
    const r = s.reveal;
    const lie = r.count < r.q;
    const rows = s.seats.map((seat, i) => {
      if (!r.cups[i]?.length) return '';
      return `<div class="${i === r.loser ? 'lose' : ''}"><span>${esc(nameOf(seat, i))}</span>${r.cups[i].map((d, k) => die(d, seat.dice, { n: i * 7 + k + d, hit: d === r.f || d === BONES_SKULL, dim: d !== r.f && d !== BONES_SKULL })).join('')}</div>`;
    }).join('');
    const loser = nameOf(s.seats[r.loser], r.loser);
    return `<div class="lb-over">Claimed ${faces(r.q, r.f)}</div><div class="lb-cups">${rows}</div>
      <div class="lb-verdict${lie ? ' lie' : ''}">${r.count} on the table. ${lie ? 'It was a lie.' : 'It was true.'}<br>${esc(loser)} ${loser === 'You' ? 'lose' : 'loses'} a die.</div>`;
  }

  function gameHtml() {
    const rivals = s.seats.map((seat, i) => [seat, i]).filter(([, i]) => i !== s.me);
    // in turn order, starting with the seat after yours
    rivals.sort(([, a], [, b]) => ((a - s.me + s.seats.length) % s.seats.length) - ((b - s.me + s.seats.length) % s.seats.length));
    const me = s.seats[s.me];
    const mine = s.phase === 'turn' && s.turn === s.me;
    const revealing = !!s.reveal && s.phase !== 'turn';
    const log = s.log.slice(-3).map((x) => `<li>${esc(line(x))}</li>`).join('');
    let ctl;
    if (s.result) {
      ctl = `<div class="lb-foot"><button class="cru-btn" data-go="leave-now">Leave the table</button><button class="cru-btn on" data-go="again">Sit again</button></div>`;
    } else if (mine) {
      settlePick();
      const can = bonesRaises({ q, f }, s.bid) && q <= inPlay();
      const pick = [2, 3, 4, 5, 6].map((n) => `<button class="${n === f ? 'on' : ''}" data-face="${n}" aria-label="${WORD[n][1]}" aria-pressed="${n === f}"${minQ(n) > inPlay() ? ' disabled' : ''}>${die(n, me.dice, { label: false })}</button>`).join('');
      ctl = `<div class="lb-ctl"><div class="lb-row">
          <div class="lb-qty"><button class="cru-btn" data-step="-1" aria-label="Fewer"${q <= minQ(f) ? ' disabled' : ''}>−</button><b>${q}</b><button class="cru-btn" data-step="1" aria-label="More"${q >= inPlay() ? ' disabled' : ''}>+</button></div>
          <div class="lb-faces">${pick}</div></div>
        <div class="lb-row">${s.bid ? '<button class="cru-btn red" data-go="call">Liar!</button>' : ''}<button class="cru-btn on" data-go="bid"${can ? '' : ' disabled'}>Claim ${faces(q, f)}</button></div></div>`;
    } else {
      const words = s.phase === 'reveal' ? 'The cups are up.' : `${nameOf(s.seats[s.turn], s.turn)} is thinking…`;
      ctl = `<div class="lb-ctl"><div class="lb-note" style="text-align:center">${esc(me.count ? words : 'You are out of dice. Watch it through, or leave.')}</div></div>`;
    }
    return `<div class="lb-rivals${rivals.length === 2 || rivals.length === 4 ? ' two' : ''}">${rivals.map(([seat, i]) => seatCard(seat, i)).join('')}</div>
      <div class="lb-board lb-mid" aria-live="polite"><div>${revealing && s.reveal ? revealHtml() : s.result ? '<div class="lb-verdict">The game is done.</div>' : claimHtml()}${revealing && s.reveal ? '' : `<ul class="lb-log">${log}</ul>`}</div></div>
      ${s.phase === 'turn' ? `<div class="lb-time"><i style="animation-duration:${BONES_TURN_S}s;animation-delay:-${Math.max(0, BONES_TURN_S - s.secs)}s"></i></div>` : ''}
      ${me.count && !s.result && !revealing ? `<div class="lb-board"><div class="lb-mine" aria-label="Your dice">${s.mine.map((d, k) => die(d, me.dice, { n: k * 3 + d, hit: !!s.bid && (d === s.bid.f || d === BONES_SKULL) })).join('')}</div></div>` : ''}
      ${ctl}`;
  }

  /* the match card every minigame shows, over the table */
  function showCard() {
    const r = s.result;
    showResult(card, {
      seal: SEAL, over: 'Chronicle of the bone table',
      headline: r.won ? 'VICTORY' : 'OUT OF DICE', title: r.won ? 'The table is yours' : `Rank #${r.place}`, of: "at Hesta's inn, Hollowmere",
      rows: [['Place', `${r.place} of ${r.total}`], ['Challenges won', r.caught], ['Bone points', `+${r.points}`], ['All your points', s.points]],
      button: 'Back to the table',
    });
  }

  function lobbyHtml() {
    const sat = s.phase === 'gather' && s.me >= 0;
    const list = s.seats.map((seat, i) => `<div class="lb-prize">${cup()}<span><b>${esc(nameOf(seat, i))}</b><small>${esc(titleOf(seat.title) || 'Player')}</small></span></div>`).join('');
    const most = Math.min(6 - s.seats.length, BONES_REGULARS.length);
    const least = s.seats.length < 2 ? 1 : 0;
    regulars = Math.max(least, Math.min(most, regulars));
    if (sat) {
      return `<div class="lb-scroll"><div class="lb-note"><h3>At the table</h3>${list}
          <p>${s.secs ? `The bones are dealt in <b data-secs>${s.secs}</b> seconds, or as soon as one of you says.` : 'Nobody else yet. Deal in the regulars, or wait for company.'}</p></div>
        <div class="lb-note"><h3>Regulars to fill the seats</h3><p>House players run by the game.</p>
          <div class="lb-qty" style="flex:none;justify-content:center;gap:18px"><button class="cru-btn" data-reg="-1" aria-label="Fewer regulars"${regulars <= least ? ' disabled' : ''}>−</button><b>${regulars}</b><button class="cru-btn" data-reg="1" aria-label="More regulars"${regulars >= most ? ' disabled' : ''}>+</button></div></div></div>
        <div class="lb-foot"><button class="cru-btn" data-go="leave-now">Stand up</button><button class="cru-btn on" data-go="deal">Deal the bones</button></div>`;
    }
    return `<div class="lb-scroll">
        <div class="lb-board lb-note" style="text-align:center"><div class="lb-mine">${[1, 5, 3].map((d, k) => die(d, s.dice, { n: k + d })).join('')}</div>
          <p><i>"Five bones under a cup. Say what's on the table, or call the last one a liar. Nothing changes hands but pride."</i></p></div>
        ${s.waiting ? `<div class="lb-note"><h3>Waiting to be dealt in</h3>${list}</div>` : ''}
        <div class="lb-note">${rulesHtml()}</div></div>
      <div class="lb-foot"><button class="cru-btn" data-page="prizes">Prizes</button><button class="cru-btn on" data-go="sit">Take a seat</button></div>`;
  }

  const rulesHtml = () => `<h3>How it is played</h3>
    <p>Everyone has five dice and sees only their own.</p>
    <p>In turn, claim how many dice on the <b>whole table</b> show a number, such as "four fives". <b>Skulls count as any number.</b></p>
    <p>The next player raises the claim (more dice, or the same count of a higher number) or calls <b>Liar!</b></p>
    <p>All cups lift. Whoever was wrong loses a die. The last one holding dice wins.</p>
    <p>No coins or items are ever staked. Winning earns bone points, which only unlock looks.</p>`;

  function prizesHtml() {
    const rows = (kind) => BONES_PRIZES.filter((p) => p.kind === kind).map((p) => {
      const have = s.points >= p.points, on = s[kind] === p.id;
      return `<div class="lb-prize">${kind === 'dice' ? die(5, p.id, { label: false }) : ''}<span><b>${esc(p.name)}</b><small>${esc(p.line)}</small></span>
        <button class="cru-btn${on ? ' on' : ''}" data-wear="${p.id}"${!have || on ? ' disabled' : ''}>${on ? 'Using' : have ? 'Use' : `${p.points} pts`}</button></div>`;
    }).join('');
    return `<div class="lb-scroll"><div class="lb-note"><h3>Your bone points: ${s.points} · games won: ${s.wins}</h3>
        <p>Points unlock these as you go. They are never spent, traded or sold.</p></div>
        <div class="lb-note"><h3>Dice</h3>${rows('dice')}</div><div class="lb-note"><h3>Table titles</h3>${rows('title')}</div></div>
      <div class="lb-foot"><button class="cru-btn" data-page="table">Back</button></div>`;
  }

  function draw() {
    if (!s || !veil.classList.contains('open')) return;
    const playing = seated() && s.phase !== 'gather';
    let body;
    if (page === 'prizes') body = prizesHtml();
    else if (page === 'rules') body = `<div class="lb-scroll"><div class="lb-note">${rulesHtml()}</div></div><div class="lb-foot"><button class="cru-btn" data-page="table">Back</button></div>`;
    else if (page === 'leave') {
      body = `<div class="lb-scroll"><div class="lb-note"><h3>Leave the table?</h3><p>Your dice go with you, and this game earns you nothing.</p></div></div>
        <div class="lb-foot"><button class="cru-btn" data-page="table">Play on</button><button class="cru-btn red" data-go="leave-now">Leave</button></div>`;
    } else body = playing ? gameHtml() : lobbyHtml();
    const head = `<div id="lb-head"><h2>Liar's Bones${playing ? '' : '<small class="lb-kind">MINIGAME</small>'}<small>Hesta's inn · nothing is staked</small></h2>
      ${playing ? '<button class="cru-btn" data-page="rules">Rules</button>' : ''}
      ${playing && !s.result && s.seats[s.me].count ? '<button class="cru-btn" data-page="leave">Leave</button>' : ''}
      <button class="cru-btn" data-go="hide" aria-label="Close">✕</button></div>`;
    const old = room.querySelector('.lb-scroll');
    const at = old && old.dataset.page === `${page}${s.phase}` ? old.scrollTop : 0;
    room.innerHTML = `${head}<div id="lb-body">${body}</div>`;
    const now = room.querySelector('.lb-scroll');
    if (now) { now.dataset.page = `${page}${s.phase}`; now.scrollTop = at; }
  }

  /* one button over the world: to sit down when you are by the table, or to go back to your game. It stands on
     the left, clear of the emote buttons, which can cover the table itself. */
  function drawChip() {
    const back = seated() && !s.result;
    const on = !veil.classList.contains('open') && (back || beside);
    chip.classList.toggle('on', !!on);
    if (!on) return;
    const mine = back && s.phase === 'turn' && s.turn === s.me;
    chip.classList.toggle('mine', !!mine);
    chip.textContent = mine ? 'Your turn at the bones' : back ? 'Back to the dice table' : "Play Liar's Bones";
    const chat = view.querySelector('#chat');
    chip.style.bottom = `${(chat?.offsetHeight ?? 0) + 18}px`;
  }
  chip.onclick = () => {
    if (seated()) { open(); draw(); } else table();
  };
  function table() {
    open();
    net.bones('open');
    draw();
  }

  /* the sounds of the table, through the game's own sound switch and volume */
  function hear(before, p) {
    if (p.me < 0) return;
    if (p.phase === 'turn' && !p.bid && before?.phase !== 'turn') sfx.boneShake();
    else if (p.phase === 'reveal' && before?.phase === 'turn') { sfx.boneLiar(); sfx.boneLift(0.55); }
  }

  veil.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.page) page = d.page;
    else if (d.wear) return net.bones('wear', { arg: d.wear });
    else if (d.step) q += Number(d.step);
    else if (d.face) { f = Number(d.face); q = Math.max(minQ(f), Math.min(q, inPlay())); }
    else if (d.reg) regulars += Number(d.reg);
    else if (d.go === 'hide') return shut();
    else if (d.go === 'bid') { b.disabled = true; return net.bones('bid', { n: q, f }); }
    else if (d.go === 'call') { b.disabled = true; return net.bones('call'); }
    else if (d.go === 'sit') return net.bones('sit');
    else if (d.go === 'again') return net.bones('sit');
    else if (d.go === 'deal') return net.bones('deal', { n: regulars });
    else if (d.go === 'leave-now') { page = 'table'; net.bones('leave'); if (s.phase !== 'gather') shut(); return; }
    draw();
  });
  // the gathering table counts itself down: only the number changes, so no button moves from under a finger
  setInterval(() => {
    const el = room.querySelector('[data-secs]');
    if (el && s?.phase === 'gather' && s.secs > 0) el.textContent = --s.secs;
  }, 1000);

  /* ----- the table in the room ----- */

  const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  const solid = (c, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color: lin(c), roughness: rough, metalness: metal });
  let painted = null;
  function sign() {
    if (painted) return painted;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    painted = new THREE.CanvasTexture(c);
    const paint = () => {
      x.clearRect(0, 0, 256, 64);
      x.font = '700 30px Cinzel, Georgia, serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineWidth = 6;
      x.strokeStyle = '#140a04';
      x.strokeText("Liar's Bones", 128, 32);
      x.fillStyle = '#ffd98a';
      x.fillText("Liar's Bones", 128, 32);
      painted.needsUpdate = true;
    };
    paint();
    document.fonts?.ready.then(paint);
    return painted;
  }

  function thing(g) {
    const part = (geo, mat, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = true;
      g.add(m);
      return m;
    };
    const Cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
    const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const oak = solid('#4a3018'), dark = solid('#2a1a0c'), leather = solid('#5a3418', 0.7), bone = solid('#d8c9a0', 0.6), iron = solid('#232326', 0.4, 0.75), ink = solid('#1a1006');
    part(Cyl(0.46, 0.46, 0.07, 14), oak, 0, 0.56, 0);
    part(Cyl(0.475, 0.475, 0.035, 14), iron, 0, 0.535, 0);
    part(Cyl(0.36, 0.36, 0.012, 20), solid('#5a1610', 0.8), 0, 0.6, 0);
    part(Cyl(0.09, 0.14, 0.5, 8), dark, 0, 0.27, 0);
    part(Cyl(0.24, 0.28, 0.07, 10), dark, 0, 0.035, 0);
    for (const a of [0.5, 2.6, 4.7]) part(Cyl(0.065, 0.085, 0.17, 9), leather, Math.cos(a) * 0.29, 0.68, Math.sin(a) * 0.29);
    for (const [x, z, t] of [[0.02, -0.03, 0.4], [0.12, 0.08, 1.2], [-0.09, 0.07, 2.1], [-0.02, 0.16, 0.9]]) {
      part(Box(0.075, 0.075, 0.075), bone, x, 0.632, z, t);
      part(Box(0.022, 0.004, 0.022), ink, x, 0.672, z, t);
    }
    // a guttering tallow stub
    part(Cyl(0.035, 0.045, 0.11, 7), bone, -0.2, 0.65, -0.14);
    part(new THREE.ConeGeometry(0.022, 0.075, 6), new THREE.MeshBasicMaterial({ color: lin('#ffb040').multiplyScalar(3.5) }), -0.2, 0.745, -0.14);
    for (const a of [1.6, 3.7, 5.8]) {
      const x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62;
      part(Cyl(0.14, 0.12, 0.06, 9), oak, x, 0.34, z);
      part(Cyl(0.04, 0.06, 0.32, 6), dark, x, 0.16, z);
    }
    const name = new THREE.Sprite(new THREE.SpriteMaterial({ map: sign(), transparent: true, depthWrite: false, toneMapped: false }));
    name.position.set(0, 1.35, 0);
    name.scale.set(1.5, 0.375, 1);
    name.raycast = () => {};
    name.userData.dyn = true;
    g.add(name);
  }

  return {
    thing,
    get state() { return s; },
    get open() { return veil.classList.contains('open'); },
    /** A press on the dice table, once beside it. */
    tap: table,
    /** Each frame: offers a seat while you stand by the table. */
    frame() {
      const p = player();
      const near = net.online && Math.max(Math.abs(p.x - spot[0]), Math.abs(p.y - spot[1])) <= 2;
      if (near !== beside) { beside = near; drawChip(); }
    },
    /** True if the packet was the dice table's. */
    packet(p) {
      if (p.t !== 'bones') return false;
      const before = s;
      s = p;
      hear(before, p);
      // a finished game is left on the table until you say otherwise; if it is cleared away, show the room
      const key = p.result ? `${p.result.place}/${p.result.points}` : '';
      const fresh = !!key && key !== shownResult;
      if (fresh) page = 'table';
      shownResult = key;
      if (before && before.me >= 0 && p.me < 0 && page === 'leave') page = 'table';
      if (p.open) open();
      draw();
      drawChip();
      // the last cups stay up for a moment before the card covers them
      if (fresh) setTimeout(() => { if (s?.result && veil.classList.contains('open')) showCard(); }, 2500);
      if (!key) card.classList.remove('open');
      return true;
    },
    reset() {
      s = null;
      beside = false;
      pickedFor = '';
      page = 'table';
      veil.classList.remove('open');
      card.classList.remove('open');
      chip.classList.remove('on');
    },
  };
}
