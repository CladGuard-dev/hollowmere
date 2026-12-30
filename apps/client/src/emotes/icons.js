// The pictures on the Emotes tab: your own character, caught in the middle of each emote and drawn by the
// game's renderer into a small offscreen target. One picture a turn, so opening the tab never stalls play.
import { newPose, poseEmote, releasePose } from './pose.js';

const SIZE = 120, SS = 2;
/** Where in each emote the picture is taken, and how the figure is turned for it. */
const MOMENT = { TIP_HAT: [0.5, 0.35], HEARTH_WAVE: [0.4, 0], SHRUG_BOG: [0.5, 0], COIN_FLIP: [0.236, 1.2], CHECK_LEDGER: [0.55, -0.55], WHET_BLADE: [0.5, -0.2], BREW_TOAST: [0.6, -0.25], LANTERN_SWEEP: [0.6, -0.15], CHALK_MARK: [0.76, -0.45], FERRY_SALUTE: [0.5, -0.3], SCATTER_ASH: [0.55, 0.4], WARDEN_SALUTE: [0.5, -0.3], RELIC_KNEEL: [0.55, -0.85], CHRONICLE_FLOURISH: [0.8, 0.5], SOLSTICE_JINGLE: [0.52, 0] };

/** [across, up, half the width seen] */
const CLOSE = { COIN_FLIP: [0.43, 1.41, 0.21], CHALK_MARK: [-0.17, 1.05, 0.34] };

export function makeEmoteIcons({ renderer, figure, done }) {
  const made = new Map();
  let studio = null, key = '', queue = [], timer = 0, maker = null;

  function makeStudio() {
    const target = new THREE.WebGLRenderTarget(SIZE * SS, SIZE * SS);
    target.texture.encoding = THREE.sRGBEncoding;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xd0c8c0, 0x4a3828, 1.15));
    for (const [c, s, x, y, z] of [[0xffe2bc, 1.4, -0.5, 0.8, 0.9], [0x8aa8d8, 0.9, 0.9, 0.3, -0.5]]) { const l = new THREE.DirectionalLight(c, s); l.position.set(x, y, z); scene.add(l); }
    const cam = new THREE.OrthographicCamera(-0.55, 0.55, 0.55, -0.55, 0.1, 20);
    const big = document.createElement('canvas'), small = document.createElement('canvas');
    big.width = big.height = SIZE * SS; small.width = small.height = SIZE;
    return { target, scene, cam, big, small, pix: new Uint8Array(SIZE * SS * SIZE * SS * 4), mat: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide }) };
  }

  function shoot(id) {
    const s = studio ||= makeStudio();
    const { f } = maker ||= { f: figure() };
    const [t, turn] = MOMENT[id];
    f.g.position.set(0, 0, 0); f.g.rotation.set(0, 0, 0);
    f.base?.set(0, 0, 0);
    for (let i = 0; i < 2; i++) { f.legs[i].hip.rotation.set(0, 0, 0); f.legs[i].knee.rotation.x = 0; f.arms[i].sh.rotation.set(0, 0, i ? 0.07 : -0.07); f.arms[i].el.rotation.x = -0.25; }
    f.head.rotation.set(0, 0, 0);
    const st = newPose(id, !f.hatted);
    poseEmote(f, st, t, id === 'HEARTH_WAVE' ? 0.15 : id === 'SOLSTICE_JINGLE' ? 0.1 : t * 2.5);
    f.g.rotation.y += turn;
    // coin, sigil and tally at their best; the figure's own head and shoulders fill the frame
    // the coin and the chalk are shown close up, as in the picture: the hand and what it is doing
    const close = CLOSE[id], low = id === 'RELIC_KNEEL' ? 0.34 : id === 'CHRONICLE_FLOURISH' ? 0.06 : 0;
    const [cx, cy, half] = close ?? [0, 1.45 - low, 0.55];
    s.cam.left = s.cam.bottom = -half; s.cam.right = s.cam.top = half; s.cam.updateProjectionMatrix();
    s.cam.position.set(cx, cy + 0.5, 4);
    s.cam.lookAt(cx, cy, 0);
    const meshes = [];
    f.g.traverse((c) => { if (c.isMesh && c.material?.vertexColors) { meshes.push([c, c.material]); c.material = s.mat; } });
    s.scene.add(f.g);
    const was = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), colour = renderer.getClearColor(new THREE.Color());
    try {
      renderer.setRenderTarget(s.target); renderer.setClearColor(0, 0); renderer.clear();
      renderer.render(s.scene, s.cam);
      renderer.readRenderTargetPixels(s.target, 0, 0, SIZE * SS, SIZE * SS, s.pix);
    } finally {
      renderer.setRenderTarget(was); renderer.setClearColor(colour, alpha); s.scene.remove(f.g);
      for (const [c, m] of meshes) c.material = m;
      releasePose(f, st);
    }
    const img = s.big.getContext('2d').createImageData(SIZE * SS, SIZE * SS), row = SIZE * SS * 4;
    for (let y = 0; y < SIZE * SS; y++) img.data.set(s.pix.subarray((SIZE * SS - 1 - y) * row, (SIZE * SS - y) * row), y * row);
    s.big.getContext('2d').putImageData(img, 0, 0);
    const g = s.small.getContext('2d');
    g.clearRect(0, 0, SIZE, SIZE);
    g.drawImage(s.big, 0, 0, SIZE, SIZE);
    return s.small.toDataURL();
  }

  function next() {
    timer = 0;
    const id = queue.shift();
    if (!id) return;
    try { made.set(id, shoot(id)); done(id, made.get(id)); } catch (e) { console.error('emote picture', id, e); }
    if (queue.length) timer = setTimeout(next, 30);
  }

  return {
    /** The picture if it is made; otherwise '' and it is on its way. `look` names the character it shows. */
    get(id, look) {
      if (look !== key) { key = look; made.clear(); queue = []; maker?.f.release(); maker = null; }
      if (made.has(id)) return made.get(id);
      if (!queue.includes(id)) queue.push(id);
      if (!timer) timer = setTimeout(next, 30);
      return '';
    },
  };
}
