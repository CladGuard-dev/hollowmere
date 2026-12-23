// The bones a work pose writes to, as plain objects (tests run after three-stub.js).
const { Vector3: V, Quaternion: Q } = globalThis.THREE;
const rotation = () => ({ x: 0, y: 0, z: 0, order: 'XYZ', set(x, y, z, order) { this.x = x; this.y = y; this.z = z; if (order) this.order = order; } });
export function rig() {
  const arm = () => ({ sh: { position: new V(), quaternion: new Q(), rotation: rotation() }, el: { rotation: { x: 0 } } });
  const leg = (s) => ({ x: s * 0.095, hip: { rotation: rotation() }, knee: { rotation: { x: 0 } } });
  return { female: false, arms: [arm(), arm()], legs: [leg(-1), leg(1)], torso: { rotation: { y: 0 } }, head: { rotation: rotation() }, cape: null, base: new V(), g: { position: new V(), rotation: rotation() } };
}
