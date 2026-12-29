import './shell.js';
import { $, esc } from './api.js';
import { NEWS } from './news.js';

// The forum and highscores used to live on this page; old links to them go to their own pages now.
const moved = ({ '#forum': '/forum', '#highscores': '/scores' } as Record<string, string>)[location.hash];
if (moved) location.replace(moved);

const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const today = new Date().toISOString().slice(0, 10);
$('newslist').innerHTML = NEWS.filter((n) => !n.until || today <= n.until).slice(0, 6).map((n) => `<article><img src="${n.image}" alt="${esc(n.alt)}" loading="lazy"><h3>${esc(n.title)}</h3><p class="dim">${esc(n.kind)} · <time datetime="${n.date}">${day(n.date)}</time></p><p>${esc(n.text)}</p></article>`).join('');

// three posts to start with; the button brings the rest
const more = $('morenews');
more.hidden = $('newslist').children.length <= 3;
more.onclick = () => { $('newslist').classList.add('all'); more.hidden = true; };
