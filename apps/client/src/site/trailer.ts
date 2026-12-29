// The "Watch trailer" button under Play now, and the box it opens. Nothing of the film is fetched until it is asked for.
document.querySelector('.hero')!.insertAdjacentHTML('beforeend', '<p class="watch"><button class="btn small" type="button">Watch trailer</button></p>');
document.body.insertAdjacentHTML('beforeend', '<dialog class="trailerbox" id="trailer" aria-label="Cinematic trailer"><video controls playsinline preload="none" width="1280" height="720"></video><p>Cinematic footage, not gameplay.</p><button class="btn small" type="button">Close</button></dialog>');

const box = document.getElementById('trailer') as HTMLDialogElement;
const film = box.querySelector('video')!;
document.querySelector<HTMLButtonElement>('.watch button')!.onclick = () => {
  if (!box.showModal) { location.href = '/site/trailer.mp4'; return; } // an old browser plays the file itself
  if (!film.src) { film.poster = '/site/trailer-poster.webp'; film.src = '/site/trailer.mp4'; }
  box.showModal();
  void film.play().catch(() => {});
};
box.querySelector('button')!.onclick = () => box.close();
box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
box.addEventListener('close', () => film.pause());
