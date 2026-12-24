// Tells the server when the game breaks in this browser: the error and where, never who.
const base = import.meta.env?.VITE_SERVER_URL ?? '';
const seen = new Set();

function tell(message, where) {
  if (!message || message === 'Script error.' || seen.size >= 5 || seen.has(message)) return;
  seen.add(message);
  fetch(`${base}/client-errors`, {
    method: 'POST', keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: String(message).slice(0, 300), where }),
  }).catch(() => {});
}

// only our own files: browser extensions break in their own ways
const ours = (url) => (url && url.startsWith(location.origin) ? `${url.slice(location.origin.length)}` : '');

addEventListener('error', (e) => {
  const file = ours(e.filename);
  if (file) tell(e.message, `${file}:${e.lineno}`);
});
addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  if (r instanceof Error) tell(`${r.name}: ${r.message}`, '');
});
