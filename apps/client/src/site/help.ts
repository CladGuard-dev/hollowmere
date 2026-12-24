// The help page's message form. The server emails it on; see apps/server/src/site/support.ts.
import './shell.js';
import { $, api, problem } from './api.js';

const form = $<HTMLFormElement>('f-help');
const button = form.querySelector<HTMLButtonElement>('[type=submit]')!;
const note = form.querySelector<HTMLElement>('.note')!;
const say = (text: string, bad = false) => { note.className = bad ? 'note bad' : 'note'; note.textContent = text; };
form.onsubmit = async (e) => {
  e.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  say('Sending…');
  const body = Object.fromEntries(new FormData(form)) as Record<string, string>;
  try {
    await api('POST', '/support', body);
    $('sentto').textContent = body.email!;
    form.reset(); say('');
    form.hidden = true; $('sent').hidden = false; $('sent').focus();
  } catch (err) {
    // what they typed stays in the boxes
    say(problem(err), true);
  }
  button.disabled = false;
};
