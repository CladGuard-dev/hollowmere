// The world map filling the screen. It borrows the Map tab's map while it is open, zoomed in to
// fill the screen, and hands it back as it was when closed.
export function makeBigMap({ map, small }) {
  const $ = (id) => document.getElementById(id);
  const box = $('bigmap');
  const isOpen = () => !box.hidden;
  let restore = null;
  function open() {
    box.hidden = false;
    map.mount($('bmap'), { in: $('bmi'), out: $('bmo'), me: $('bmm') });
    restore = map.fill();
    $('bmx').focus();
  }
  function close() {
    if (!isOpen()) return;
    box.hidden = true;
    restore();
    small(); // the Map tab may have been left while this was up
  }
  $('bmx').onclick = close;
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  addEventListener('resize', () => { if (isOpen()) map.draw(); });
  return { open, close, isOpen };
}
