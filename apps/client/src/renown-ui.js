// What Renown unlocks, shown under the quests in the journal, and the Elderspire shrine's dialog. The server
// decides every reward; this only shows them and asks. game.js hands in what only it knows (see `host`).
import { MILESTONES, RENOWN_AT, STANDING, blockSlots, lampXp } from '@hollowmere/shared';

export function makeRenown(host) {
  const { esc } = host;
  let perks = null; // what the server last said; null until it does

  function html() {
    if (!host.online() || !perks) return '';
    const have = host.renown();
    const rows = MILESTONES.map((m) => {
      // the first is the gate itself, which some are already past whatever their Renown
      const got = m.at === RENOWN_AT.gate ? perks.trusted : have >= m.at;
      // The first step is whatever the gate asks for today.
      let text = m.text, at = `${m.at} Renown`;
      if (m.at === RENOWN_AT.gate && perks.gate.total) at = `${perks.gate.renown} Renown and total level ${perks.gate.total}`;
      let extra = '';
      if (m.at === RENOWN_AT.hearth && got) extra = `<small>Home: ${esc(perks.home ?? 'Hollowmere')} · ${blockSlots(have)} contract block ${blockSlots(have) > 1 ? 'slots' : 'slot'}</small><button type="button" data-home>Make this place home</button>`;
      if (m.at === RENOWN_AT.lamp && got) extra = `<small>${perks.lampReady ? `The lamp is lit: ${lampXp(have)} XP waits at the shrine.` : 'Taken this week. Lit again on Monday.'}</small>`;
      return `<li class="dd-mile${got ? ' got' : ''}"><i aria-hidden="true">${got ? '✓' : '○'}</i><span><b>${esc(m.name)}</b><small>${esc(at)}</small><em>${esc(text)}</em>${extra}</span></li>`;
    }).join('');
    return `<h3 class="dd-group">Renown rewards</h3><ul class="dd-miles">${rows}</ul>`;
  }

  function bind(root) {
    const b = root.querySelector('[data-home]');
    if (b) b.onclick = () => host.send('home');
  }

  function shrine() {
    if (!host.online() || !perks) return host.msg('The Elderspire shrine only answers in the online world.', 'bad');
    const have = host.renown(), ready = perks.lampReady;
    const lamp = have < RENOWN_AT.lamp ? `It answers to ${RENOWN_AT.lamp} Renown. You have ${have}.` : ready ? `The lamp burns for you: ${lampXp(have)} XP to your weakest skill.` : 'The lamp is cold. It is lit again on Monday.';
    const cape = have >= RENOWN_AT.cape ? '<button data-cape>Take the Chronicle Cape</button>' : '';
    host.dialog(`<h2>Elderspire shrine</h2><p>A black spire of old stone, with a single iron lamp.</p><p class="muted">${esc(lamp)}</p><div class="row">${ready ? `<button data-lamp class="sel">Take the lamp's gift</button>` : ''}${cape}</div>`, (box) => {
      const l = box.querySelector('[data-lamp]');
      if (l) l.onclick = () => { host.send('lamp'); host.close(); };
      const c = box.querySelector('[data-cape]');
      if (c) c.onclick = () => { host.send('cape'); host.close(); };
    });
  }

  /** What a new account must reach today; the first rule until the server says otherwise. */
  const gate = () => perks?.gate ?? { renown: STANDING.renown, total: STANDING.totalLevel };

  return { html, bind, shrine, gate, packet(p) { perks = p; }, reset() { perks = null; } };
}
