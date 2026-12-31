/* The Reports list in the staff panel. Every button calls a staff route that checks the role again. */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = (ts) => { const d = new Date(ts); return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

const CSS = `
.rlist{display:flex;flex-direction:column;gap:9px;margin-top:6px}
.rcard{background:#140d07;border:1px solid var(--brass2);border-left:4px solid var(--gold);border-radius:9px;padding:9px 11px;overflow-wrap:anywhere;font-size:14px}
.rcard.urgent{border-left-color:#c0392b}
.rcard.low{border-left-color:#8a7a55}
.rcard .rank{margin:5px 0 0;font-size:13px;color:#b7a27a}
.rcard .rank b{color:var(--ink2);text-transform:uppercase;letter-spacing:.05em;margin-right:6px}
.rcard.urgent .rank b{color:#ff8a80}
.rcard.done{border-left-color:#5a4a30;background:#0f0a06}
.rcard h4{margin:0 0 2px;font:700 15px Cinzel,serif;color:var(--ink2)}
.rcard .meta{font-size:12px;color:#b7a27a}
.rcard .why{margin:5px 0 0;font-weight:700;color:var(--gold)}
.rcard .note,.rcard .said{margin:5px 0 0;white-space:pre-wrap}
.rcard .said{background:#00000055;border-radius:7px;padding:6px 8px;font-size:13px}
.rcard .said b{display:block;font:700 11px Manrope;color:#b7a27a;letter-spacing:.05em;text-transform:uppercase}
.rcard .said time{color:#b7a27a;margin-right:6px}
.rcard .acts{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}
#box .rcard .acts button,#box .rtop button{min-height:44px;padding:6px 12px}
#box .rcard .acts button.arm{background:#7a241c;border-color:#e06a5a;color:#fff}
.rcard .err{color:#ff8a80;margin-top:6px}
.rtop{display:flex;align-items:center;justify-content:space-between;gap:8px}
.rtop h2{margin:0;flex:1}
#box .rtop .xbtn{width:44px;height:44px}`;

const BANS = [['1 day', 24], ['7 days', 168], ['30 days', 720]];

function card(r) {
  const open = !r.handledAt;
  const act = (name, label, extra = '') => `<button data-act="${name}" ${extra}>${label}</button>`;
  const acts = [];
  if (r.kind === 'post' && r.postExists) acts.push(act('view', 'View post'), act('delete', 'Delete post'));
  if (r.outranked && r.online) acts.push(act('kick', 'Kick'));
  if (r.outranked) acts.push(r.banned ? act('unban', 'Unban') : act('ban', 'Ban…'));
  if (open) acts.push(act('handle', 'Mark handled', 'class="sel"'));
  const said = (r.evidence || []).map((l) => `<div><time>${when(l.at)}</time>${l.channel === 'global' ? '[World] ' : l.channel === 'missive' ? '[Missive] ' : ''}${esc(l.text)}</div>`).join('');
  const state = [r.online ? 'online now' : '', r.banned ? 'banned' : '', r.kind === 'post' && !r.postExists ? 'post deleted' : ''].filter(Boolean).join(' · ');
  const rank = open && ['urgent', 'soon', 'low'].includes(r.urgency) ? r.urgency : null;
  return `<article class="rcard${open ? '' : ' done'}${rank ? ' ' + rank : ''}" data-id="${r.id}">
    <h4>${esc(r.targetName)}</h4>
    <div class="meta">${open ? '<b>Open</b>' : `Handled by ${esc(r.handledByName || 'staff')}, ${when(r.handledAt)}`} · ${r.kind === 'post' ? 'Forum post' : 'Player'}${state ? ' · ' + state : ''}</div>
    <div class="meta">Reported by ${esc(r.reporterName)}, ${when(r.createdAt)}</div>
    <p class="why">${esc(r.reason)}</p>
    ${rank ? `<p class="rank"><b>${rank}</b>AI: ${esc(r.urgencyWhy || '')}</p>` : ''}
    ${r.note ? `<p class="note">Note: ${esc(r.note)}</p>` : ''}
    ${r.excerpt != null ? `<div class="said"><b>The post as reported</b>${esc(r.excerpt)}</div>` : ''}
    <div class="said"><b>Recent chat by ${esc(r.targetName)}</b>${said || 'Nothing in the last few minutes.'}</div>
    <div class="acts">${acts.join('')}</div><div class="err" role="alert"></div></article>`;
}

/**
 * @param ui.dialog   the game's dialog(html, bind, wide)
 * @param ui.api      (method, path, body) => Promise of the reply
 * @param ui.viewPost (threadId, postId) opens the forum there
 * @param ui.changed  (openCount) refreshes the badge
 * @param ui.back     returns to the staff panel
 */
export function openStaffReports(ui) {
  if (!document.getElementById('rcard-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'rcard-css', textContent: CSS }));
  const rows = new Map();
  let cursor = null;
  ui.dialog(`<div class="rtop"><h2>Reports</h2><button id="rback">Back</button><button data-close class="xbtn" aria-label="Close">✕</button></div>
    <p class="muted" id="rsum" role="status">Loading…</p><div class="rlist" id="rlist"></div>
    <div class="row rtop"><button id="rmore" hidden>Show more</button></div>`, () => {
    const list = document.getElementById('rlist'), sum = document.getElementById('rsum'), more = document.getElementById('rmore');
    const summary = (n) => {
      sum.textContent = `${n} open report${n === 1 ? '' : 's'}.${rows.size ? '' : ' Nothing has been reported.'}`;
      ui.changed(n);
    };
    const load = async () => {
      more.disabled = true;
      try {
        const page = await ui.api('GET', '/admin/reports' + (cursor ? `?cursor=${cursor}` : ''));
        if (!list.isConnected) return;
        for (const r of page.reports) if (!rows.has(r.id)) { rows.set(r.id, r); list.insertAdjacentHTML('beforeend', card(r)); }
        cursor = page.next;
        more.hidden = !page.more;
        more.textContent = 'Show more';
        summary(page.open);
      } catch (e) {
        sum.textContent = e.message;
        more.hidden = false;
        more.textContent = 'Try again';
      }
      more.disabled = false;
    };
    more.onclick = load;
    document.getElementById('rback').onclick = ui.back;

    /** Applies a change to every listed report it touches and redraws those cards. */
    const redraw = (match, change) => {
      for (const r of rows.values()) if (match(r)) {
        Object.assign(r, change);
        const old = list.querySelector(`[data-id="${r.id}"]`);
        if (old) old.outerHTML = card(r);
      }
    };
    const run = async (r, button, name) => {
      const box = button.closest('.rcard'), err = box.querySelector('.err'), target = (x) => x.targetId === r.targetId;
      err.textContent = '';
      button.disabled = true;
      try {
        if (name === 'handle') {
          await ui.api('POST', `/admin/reports/${r.id}/handle`);
          redraw((x) => x.id === r.id, { handledAt: new Date().toISOString(), handledByName: ui.myName() });
          summary((await ui.api('GET', '/admin/reports/count')).open);
        } else if (name === 'delete') {
          await ui.api('POST', `/admin/forum/posts/${r.postId}/delete`);
          redraw((x) => x.postId === r.postId, { postExists: false });
        } else if (name === 'kick') {
          await ui.api('POST', '/admin/kick', { accountId: r.targetId });
          redraw(target, { online: false });
        } else if (name === 'unban') {
          await ui.api('POST', '/admin/unban', { accountId: r.targetId });
          redraw(target, { banned: false });
        } else {
          await ui.api('POST', '/admin/ban', { accountId: r.targetId, hours: +name.slice(4), reason: `Report ${r.id}: ${r.reason}`.slice(0, 200) });
          redraw(target, { banned: true, online: false });
        }
      } catch (e) {
        err.textContent = e.message;
        button.disabled = false;
      }
    };
    list.onclick = (e) => {
      const button = e.target.closest('[data-act]');
      if (!button) return;
      const box = button.closest('.rcard'), r = rows.get(+box.dataset.id), name = button.dataset.act;
      if (name === 'view') return ui.viewPost(r.threadId, r.postId);
      if (name === 'ban') { // choose how long; the choice is the confirmation
        button.parentElement.innerHTML = `${BANS.map(([label, h]) => `<button data-act="ban-${h}" class="arm">Ban ${label}</button>`).join('')}<button data-act="cancel">Cancel</button>`;
        return;
      }
      if (name === 'cancel') return void (box.outerHTML = card(r));
      // Deleting and kicking take a second tap.
      if ((name === 'delete' || name === 'kick') && !button.classList.contains('arm')) {
        button.classList.add('arm');
        button.textContent = name === 'delete' ? 'Tap again to delete' : 'Tap again to kick';
        return;
      }
      run(r, button, name);
    };
    load();
  }, true);
}
