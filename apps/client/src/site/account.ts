// Sign in, sign up and account help. Everything here goes through the game server's own /auth routes;
// a session made here is the same refresh cookie the game resumes from.
import './shell.js';
import { mountCharter } from './account-charter.js';
import { account } from './account-member.js';
import { $, ApiError, api, logOut, onSession, problem, ready, session, setSession } from './api.js';

const VIEWS = { signin: 'Sign in', new: 'Create account', forgot: 'Forgot password', resend: 'Confirmation email' } as const;
type View = keyof typeof VIEWS;
const field = (id: string) => $<HTMLInputElement>(id);

const view = (): View => { const h = location.hash.slice(1); return h in VIEWS ? (h as View) : 'signin'; };
function show(moveFocus = false) {
  const v = view();
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((f) => { f.hidden = f.dataset.view !== v; });
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((a) => { a.toggleAttribute('aria-current', a.dataset.tab === v); });
  $('formtitle').textContent = VIEWS[v];
  if (moveFocus && !session.access) $('formtitle').focus({ preventScroll: false });
}
let known = false;
/** Which of the three faces of the page to wear: an emailed link to confirm, the sign-in forms or your account. */
function face() {
  if (!known) return;
  const asked = account.confirming();
  const inside = !!session.access;
  $('confirm').hidden = !asked; $('guest').hidden = asked || inside; $('member').hidden = asked || !inside;
  $('heading').textContent = asked ? 'Your account' : inside ? 'My account' : 'Join or sign in';
}
addEventListener('hashchange', (e) => {
  if (location.hash === '#main') return; // the skip link
  face();
  if (session.access || account.confirming()) return;
  // carry the address typed on one form to the next
  const from = document.querySelector<HTMLInputElement>(`#f-${new URL(e.oldURL).hash.slice(1) || 'signin'} input[type=email]`);
  const to = document.querySelector<HTMLInputElement>(`#f-${view()} input[type=email]`);
  if (from?.value && to && !to.value) to.value = from.value;
  forgetPasswords();
  show(true);
});

function say(form: HTMLElement, text: string, kind: 'bad' | 'good' | '' = 'bad') {
  const n = form.querySelector<HTMLElement>('.note')!;
  n.className = `note ${kind}`; n.textContent = text;
}
function forgetPasswords() {
  document.querySelectorAll<HTMLInputElement>('.pw input, #n-pass2').forEach((i) => { i.value = ''; i.type = 'password'; });
  document.querySelectorAll<HTMLElement>('.peek').forEach((b) => { b.textContent = 'Show'; b.setAttribute('aria-pressed', 'false'); });
}
document.querySelectorAll<HTMLButtonElement>('.peek').forEach((b) => {
  b.setAttribute('aria-label', 'Show password');
  b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    for (const id of b.getAttribute('aria-controls')!.split(' ')) field(id).type = on ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? 'Hide' : 'Show';
  };
});

/** Runs a form once at a time, and shows what the server says when it refuses. */
function onSubmit(id: string, run: (form: HTMLFormElement) => Promise<void>, failed?: (form: HTMLFormElement, e: unknown) => void) {
  const form = $<HTMLFormElement>(id), button = form.querySelector<HTMLButtonElement>('[type=submit]')!;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    say(form, 'One moment…', '');
    try { await run(form); }
    catch (err) { say(form, problem(err)); failed?.(form, err); }
    button.disabled = false;
  };
}

onSubmit('f-signin', async (form) => {
  const r = await api<{ accessToken: string }>('POST', '/auth/login', { email: field('s-email').value, password: field('s-pass').value });
  say(form, '', '');
  forgetPasswords();
  setSession(r.accessToken);
  $('hello').focus();
}, (form, e) => {
  if (e instanceof ApiError && e.code === 'bad_credentials') {
    const a = Object.assign(document.createElement('a'), { href: '#resend', textContent: 'Send the confirmation link again' });
    form.querySelector('.note')!.append(' ', a);
  }
});

/* the server names the field it did not like, as "password: ..." */
const FIELDS: Record<string, [string, string]> = { displayName: ['n-name', 'e-name'], email: ['n-email', 'e-email'], password: ['n-pass', 'e-pass'] };
function clearErrors() { for (const [i, e] of [...Object.values(FIELDS), ['n-pass2', 'e-pass2']]) { $(e!).textContent = ''; field(i!).removeAttribute('aria-invalid'); } }
function fieldError(key: string, text: string) {
  const [input, at] = FIELDS[key]!;
  $(at).textContent = text; field(input).setAttribute('aria-invalid', 'true');
}
onSubmit('f-new', async (form) => {
  clearErrors();
  if (field('n-pass').value !== field('n-pass2').value) {
    $('e-pass2').textContent = 'The two passwords are not the same.'; field('n-pass2').setAttribute('aria-invalid', 'true'); field('n-pass2').focus();
    say(form, 'The two passwords are not the same.');
    return;
  }
  const email = field('n-email').value;
  const r = await api<{ message: string }>('POST', '/auth/register', { email, password: field('n-pass').value, displayName: field('n-name').value, mode: form.querySelector<HTMLInputElement>('[name=mode]:checked')!.value, over13: field('n-age').checked });
  form.reset(); forgetPasswords(); say(form, '', '');
  location.hash = 'signin';
  field('s-email').value = email;
  // after the hash change has swapped the forms
  setTimeout(() => say($('f-signin'), r.message, 'good'));
}, (form, e) => {
  if (!(e instanceof ApiError)) return;
  if (e.code === 'name_taken') fieldError('displayName', e.message);
  else if (e.code === 'email_taken') fieldError('email', e.message);
  else if (e.code === 'invalid_input') {
    for (const part of e.message.split('; ')) { const [key, ...rest] = part.split(': '); if (FIELDS[key!]) fieldError(key!, rest.join(': ')); }
  }
  form.querySelector<HTMLInputElement>('[aria-invalid]')?.focus();
});

const reset = (email: string) => api<{ message: string }>('POST', '/auth/request-reset', { email });
onSubmit('f-forgot', async (form) => say(form, (await reset(field('g-email').value)).message, 'good'));
onSubmit('f-resend', async (form) => {
  await api('POST', '/auth/resend-verification', { email: field('r-email').value });
  say(form, 'If that address has an account still waiting to be confirmed, a new link is on its way.', 'good');
});

$('signout').onclick = async () => {
  await logOut();
  location.hash = 'signin';
  show(true);
};

account.start(face);
mountCharter($('charter-mount'));
void ready.then(() => {
  known = true;
  $('loading').hidden = true;
  onSession(() => { face(); void account.load(); });
  show();
});
