// The new player guide is written into guide.html (scripts/site-data.mjs keeps its facts current); only the shared header and the seasonal chapter need script.
import './shell.js';
import { fairOpen } from '@hollowmere/shared';

// the fair's chapter is only on the page while the fair is on
if (fairOpen(Date.now())) document.querySelectorAll<HTMLElement>('[data-fair]').forEach((e) => { e.hidden = false; });
