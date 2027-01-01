/* A shader is built the first time something wearing it is drawn, and the frame waits while it is. So draw one of
   each behind the loading screen. Everything already in the scene, hidden or not (spells, sparks, weather, fires
   waiting their turn), is compiled where it is; `samples` stand in for what only arrives later (a town's people,
   a monster's body). Nothing here is ever seen. */
export function warmShaders({ THREE, renderer, scene, camera, at, draw, materials, instanced, tinted = [], extras = [] }) {
  const shape = new THREE.BufferGeometry();
  for (const [name, values] of [['position', [0, 0, 0, .01, 0, 0, 0, .01, 0]], ['normal', [0, 0, 1, 0, 0, 1, 0, 0, 1]], ['color', [1, 1, 1, 1, 1, 1, 1, 1, 1]], ['uv', [0, 0, 1, 0, 0, 1]]])
    shape.setAttribute(name, new THREE.Float32BufferAttribute(values, values.length / 3));
  const group = new THREE.Group(), made = [];
  for (const m of materials) group.add(new THREE.Mesh(shape, m));
  /* This three.js does not swap shaders when instances gain or lose a colour of their own: warmed the wrong way,
     a material stays wrong. So `tinted` lists those the game colours one by one (the grass), `instanced` the rest. */
  for (const [list, own] of [[instanced, false], [tinted, true]]) for (const m of list) {
    const im = new THREE.InstancedMesh(shape, m, 1);
    im.setMatrixAt(0, new THREE.Matrix4());
    if (own) im.setColorAt(0, new THREE.Color(1, 1, 1));
    made.push(im);
    group.add(im);
  }
  for (const o of extras) group.add(o);
  group.position.copy(at);
  group.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.add(group);
  try {
    renderer.compile(scene, camera);
    renderer.shadowMap.needsUpdate = true;
    draw(); // the shadow pass has shaders of its own, which only a real frame builds
    for (const p of renderer.info.programs) p.getUniforms(); // make the driver finish now, not at first sight
  } catch (e) {
    console.warn('shader warm-up skipped', e); // it is only a head start: the game runs without it
  } finally {
    renderer.setRenderTarget(null); // a draw that failed part way leaves its own target bound
    scene.remove(group);
    for (const im of made) im.dispose();
    shape.dispose();
    renderer.shadowMap.needsUpdate = true;
  }
}
