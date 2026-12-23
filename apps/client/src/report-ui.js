/* The one report dialog, used by the game (inspect, long-press menu, chat, forum) and the website forum.
   The server decides everything: this only collects a reason and an optional note. */
import { REPORT_REASONS, REPORT_NOTE_MAX } from '@hollowmere/shared/reports';

const CSS = `
#rpt{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:12px;background:#000b}
#rpt .rb{width:min(420px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:14px;border-radius:14px;border:2px solid #7a5a24;background:linear-gradient(#2c1e11,#1a1008);color:#f1e6cc;font:15px/1.4 Manrope,system-ui,sans-serif;box-shadow:0 12px 40px #000c}
#rpt h2{margin:0 0 4px;font:700 19px Cinzel,Georgia,serif;color:#e8b04a;word-break:break-word}
#rpt p{margin:4px 0 10px}
#rpt .rq{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 10px;padding:0;border:0}
#rpt button{box-sizing:border-box;min-height:44px;margin:0;padding:6px 10px;border-radius:9px;border:1px solid #7a5a24;background:linear-gradient(#3a2818,#2a1c10);color:#f1e6cc;font:600 14px Manrope,system-ui,sans-serif;cursor:pointer}
#rpt button:focus-visible,#rpt textarea:focus-visible{outline:2px solid #e8b04a;outline-offset:2px}
#rpt button[aria-pressed=true]{background:linear-gradient(#c49a45,#8a6a30);border-color:#ffe9a8;color:#1d1208;font-weight:800}
#rpt button:disabled{opacity:.45;cursor:default}
#rpt label{display:block;font-size:13px;color:#b7a27a;margin-bottom:4px}
#rpt textarea{display:block;width:100%;box-sizing:border-box;min-height:62px;resize:vertical;padding:8px;border-radius:8px;border:1px solid #7a5a24;background:#0d0906;color:#fff;font:16px Manrope,system-ui,sans-serif}
#rpt .re{min-height:1.4em;margin:8px 0;color:#ff8a80;font-weight:600}
#rpt .ra{display:flex;gap:8px}#rpt .ra button{flex:1;font:700 15px Cinzel,Georgia,serif}`;

const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

let close = null;
export function closeReport() { close?.(); }

/**
 * @param title  who or what is being reported (shown as text, never as markup)
 * @param send   ({category, note}) => Promise; rejects with a plain message
 */
export function openReport({ title, send }) {
  closeReport();
  if (!document.getElementById('rpt-css')) document.head.append(el('style', { id: 'rpt-css', textContent: CSS }));
  const before = document.activeElement;
  let chosen = null, busy = false;
  const error = el('div', { className: 're' });
  error.setAttribute('role', 'alert');
  const note = el('textarea', { id: 'rpt-note', maxLength: REPORT_NOTE_MAX });
  const go = el('button', { type: 'button', textContent: 'Send', disabled: true });
  const cancel = el('button', { type: 'button', textContent: 'Cancel' });
  const reasons = el('div', { className: 'rq' }, ...REPORT_REASONS.map((r) => {
    const b = el('button', { type: 'button', textContent: r.label });
    b.dataset.reason = r.id;
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      chosen = r.id;
      for (const o of reasons.children) o.setAttribute('aria-pressed', String(o === b));
      go.disabled = busy;
      error.textContent = '';
    };
    return b;
  }));
  reasons.setAttribute('role', 'group');
  reasons.setAttribute('aria-label', 'Reason');
  const box = el('div', { className: 'rb' },
    el('h2', { id: 'rpt-title', textContent: title }),
    el('p', { textContent: 'What is wrong?' }),
    reasons,
    el('label', { htmlFor: 'rpt-note', textContent: 'Note (optional)' }),
    note, error,
    el('div', { className: 'ra' }, go, cancel));
  const root = el('div', { id: 'rpt' }, box);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'rpt-title');
  // Keys pressed here are not the game's (arrows turn the camera, Escape shuts other windows).
  root.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') closeReport(); };
  root.onclick = (e) => { if (e.target === root) closeReport(); };
  close = () => { close = null; root.remove(); before?.focus?.(); };
  cancel.onclick = closeReport;
  go.onclick = async () => {
    if (!chosen || busy) return;
    busy = go.disabled = true;
    error.textContent = '';
    try {
      await send({ category: chosen, note: note.value.trim() });
      const done = el('button', { type: 'button', textContent: 'Close' });
      done.onclick = closeReport;
      const thanks = el('p', { textContent: 'Thank you. Your report has been sent to the Wyrdmere team.' });
      thanks.setAttribute('role', 'status');
      box.replaceChildren(el('h2', { id: 'rpt-title', textContent: 'Report sent' }), thanks, el('div', { className: 'ra' }, done));
      done.focus();
    } catch (e) {
      // A dropped connection gives a browser's own wording, which is no use to anyone.
      error.textContent = e instanceof TypeError ? 'Could not reach the server. Try again in a moment.' : e.message;
      busy = false;
      go.disabled = false;
    }
  };
  document.body.append(root);
  reasons.firstElementChild.focus();
}
