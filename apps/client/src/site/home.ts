import './shell.js';
import { $, esc } from './api.js';
import { NEWS } from './news.js';

const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
$('newslist').innerHTML = NEWS.slice(0, 3).map((n) => `<article><img src="${n.image}" alt="${esc(n.alt)}" loading="lazy"><h3>${esc(n.title)}</h3><p class="dim">${esc(n.kind)} · <time datetime="${n.date}">${day(n.date)}</time></p><p>${esc(n.text)}</p></article>`).join('');
