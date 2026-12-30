/**
 * The bone dice and the leather cups of Liar's Bones, drawn here as SVG: yellowed, chipped and hand-cut,
 * with pips burnt into them and a skull where the one should be.
 */
export const DICE_SKINS = {
  bone: { hi: '#efe3c2', mid: '#cdb98c', lo: '#7d6a44', edge: '#3a2c14', pip: '#241608', ring: '#8a7148', crack: '#6a552e' },
  charred: { hi: '#8d7a62', mid: '#4e3f30', lo: '#1c140e', edge: '#0a0604', pip: '#f08a3a', ring: '#2a1408', crack: '#d0601c' },
  bog: { hi: '#6a5a48', mid: '#33291e', lo: '#120d08', edge: '#050302', pip: '#d8cba8', ring: '#0c0805', crack: '#7a6a50' },
  blood: { hi: '#b0473a', mid: '#761c16', lo: '#360806', edge: '#1a0302', pip: '#ecdcb6', ring: '#3a0705', crack: '#2a0403' },
  grave: { hi: '#b9bca4', mid: '#7d846c', lo: '#38402f', edge: '#141a10', pip: '#8dff9a', ring: '#132014', crack: '#2a3324' },
};

const PIPS = { 2: [[30, 30], [70, 70]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[30, 30], [70, 30], [30, 70], [70, 70]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[30, 26], [70, 26], [30, 50], [70, 50], [30, 74], [70, 74]] };

let uid = 0;

/**
 * One die. `n` varies the nicks and the lean so that no two look stamped out. `hit` rings it in gold (it counts
 * towards the claim), `dim` sinks it into shadow.
 */
export function die(face, skin = 'bone', { n = face, hit = false, dim = false, label = true } = {}) {
  const s = DICE_SKINS[skin] || DICE_SKINS.bone, g = `lbg${++uid}`;
  const j = (k, r) => ((Math.sin(n * 91.7 + k * 12.9898) * 43758.5453) % 1) * r;
  // a hand-cut square: no corner the same and no side quite straight
  const c = (k) => 2.2 + Math.abs(j(k, 3));
  const body = `M${16 + j(1, 3)} ${c(2)} Q50 ${1 + Math.abs(j(3, 3))} ${84 + j(4, 3)} ${c(5)} Q${98 - Math.abs(j(6, 2))} ${c(7)} ${97 - Math.abs(j(8, 3))} ${17 + j(9, 3)} Q${99 - Math.abs(j(10, 3))} 50 ${96 - Math.abs(j(11, 2))} ${83 + j(12, 3)} Q${97 - c(13)} ${98 - Math.abs(j(14, 2))} ${83 + j(15, 3)} ${97 - Math.abs(j(16, 2))} Q50 ${99 - Math.abs(j(17, 3))} ${17 + j(18, 3)} ${96 - Math.abs(j(19, 2))} Q${c(20)} ${97 - c(21)} ${c(22)} ${83 + j(23, 3)} Q${1 + Math.abs(j(24, 3))} 50 ${c(25)} ${17 + j(26, 3)} Q${c(27)} ${c(28)} ${16 + j(1, 3)} ${c(2)}Z`;
  const pip = ([x, y], k) => `<circle cx="${x + j(k + 30, 1.4)}" cy="${y + j(k + 40, 1.4)}" r="9.6" fill="${s.ring}" opacity=".55"/><circle cx="${x + j(k + 30, 1.4)}" cy="${y + j(k + 40, 1.4) + 0.8}" r="7.4" fill="${s.pip}"/>`;
  const skull = `<g fill="${s.pip}"><path d="M50 18C31 18 20 31 20 46c0 9 4 15 11 19v9c0 3 2 5 5 5h3v-8h5v8h12v-8h5v8h3c3 0 5-2 5-5v-9c7-4 11-10 11-19 0-15-11-28-30-28z"/></g><g fill="${s.mid}"><ellipse cx="37" cy="47" rx="8.5" ry="9.5"/><ellipse cx="63" cy="47" rx="8.5" ry="9.5"/><path d="M50 55l-5 10h10z"/></g>`;
  const crack = `<path d="M${70 + j(50, 14)} 4 l${-4 + j(51, 4)} 11 ${5 + j(52, 4)} 7 ${-3 + j(53, 3)} 9" fill="none" stroke="${s.crack}" stroke-width="1.6" opacity=".75"/>`;
  const speck = [0, 1, 2, 3, 4, 5, 6].map((k) => `<circle cx="${12 + Math.abs(j(k + 60, 76))}" cy="${12 + Math.abs(j(k + 70, 76))}" r="${0.6 + Math.abs(j(k + 80, 1.4))}" fill="${s.crack}" opacity=".5"/>`).join('');
  const name = label ? ` role="img" aria-label="${face === 1 ? 'skull' : face}"` : ' aria-hidden="true"';
  return `<svg class="lb-die${hit ? ' hit' : ''}${dim ? ' dim' : ''}" viewBox="-3 -3 106 112"${name} style="--lean:${j(90, 7).toFixed(1)}deg">
    <defs><radialGradient id="${g}" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="${s.hi}"/><stop offset=".6" stop-color="${s.mid}"/><stop offset="1" stop-color="${s.lo}"/></radialGradient></defs>
    <path d="${body}" transform="translate(0 6)" fill="${s.edge}"/>
    <path d="${body}" fill="url(#${g})" stroke="${s.edge}" stroke-width="2.4"/>
    ${speck}${crack}${face === 1 ? skull : PIPS[face].map(pip).join('')}
    ${hit ? `<path d="${body}" fill="none" stroke="#ffc45a" stroke-width="6"/>` : ''}
  </svg>`;
}

/** A leather cup, mouth down on the boards. */
export function cup(lifted = false) {
  const g = `lbc${++uid}`;
  return `<svg class="lb-cup${lifted ? ' up' : ''}" viewBox="0 0 60 66" aria-hidden="true">
    <defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#1c0f08"/><stop offset=".34" stop-color="#6a4020"/><stop offset=".55" stop-color="#533018"/><stop offset="1" stop-color="#140a05"/></linearGradient></defs>
    <ellipse cx="30" cy="60" rx="27" ry="5" fill="#000" opacity=".5"/>
    <path d="M14 6 Q30 1 46 6 L55 56 Q30 66 5 56 Z" fill="url(#${g})" stroke="#0a0503" stroke-width="1.6"/>
    <path d="M13 13 Q30 18 47 13 M8 46 Q30 55 52 46" fill="none" stroke="#1a0d05" stroke-width="4"/>
    <path d="M13 13 Q30 18 47 13 M8 46 Q30 55 52 46" fill="none" stroke="#c09a5a" stroke-width="1" stroke-dasharray="2 3" opacity=".8"/>
  </svg>`;
}
