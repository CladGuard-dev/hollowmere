// Lighting and surface effects: ground mist, surface grain (normal and roughness maps), light through leaves
// and skin, water caustics, reflections and fresnel, contact shade under figures, and the low tier's lamp halos.
// Everything here is drawing only. THREE is the global r128 build.

/* ---------- ground mist ----------
   Added to three's own fog chunks, so every fogged material gets it. The numbers live in one array that all
   programs share by reference (three copies vectors when it clones uniforms, but not typed arrays). With the
   array left at zero the fog is exactly what it was. */
const MIST = new Float32Array(4); // thickness, height it lies at, time, sunward glow
const MSUN = new Float32Array(4); // direction to the sun or moon (world), unused
const MCOL = new Float32Array(3); // colour of that glow
const MAT = new Float32Array(2); // where the player stands: the mist is thin there

export function installFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float fogDepth;\n varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n fogDepth = - mvPosition.z;\n vFogW = mvPosition.xyz * mat3( viewMatrix ) + cameraPosition;\n#endif';
  C.fog_pars_fragment = C.fog_pars_fragment.replace('#ifdef USE_FOG', `#ifdef USE_FOG
    varying vec3 vFogW;
    uniform vec4 uMist, uMistSun;
    uniform vec3 uMistCol;
    uniform vec2 uMistAt;
    float mistHash(vec2 p){ return fract(sin(dot(mod(p, 289.), vec2(12.99, 78.23))) * 43758.5453); }
    float mistNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(mistHash(i), mistHash(i + vec2(1., 0.)), f.x), mix(mistHash(i + vec2(0., 1.)), mistHash(i + 1.), f.x), f.y); }`);
  C.fog_fragment = `#ifdef USE_FOG
    float fogFactor = smoothstep( fogNear, fogFar, fogDepth );
    if ( uMist.x > 0. ) {
      vec3 ray = vFogW - cameraPosition;
      float len = length( ray );
      float low = exp( - max( vFogW.y - uMist.y, 0. ) * 1.15 );
      vec2 drift = vFogW.xz * .16 + vec2( uMist.z * .045, uMist.z * .021 );
      float bank = mistNoise( drift * 1.3 );
      /* none close to, so your own feet and whatever you fight stay clear */
      float wisp = smoothstep( .28, .74, bank );
      float mist = ( 1. - exp( - max( len - 5., 0. ) * uMist.x * low * ( .08 + 2.1 * wisp ) ) ) * .76;
      mist *= .16 + .84 * smoothstep( 2.5, 9.5, distance( vFogW.xz, uMistAt ) );
      float toSun = pow( max( dot( ray / max( len, .001 ), uMistSun.xyz ), 0. ), 6. );
      vec3 air = fogColor * 1.3 + vec3( .014, .018, .024 ) + uMistCol * toSun * uMist.w;
      gl_FragColor.rgb = mix( gl_FragColor.rgb, air, mist );
    }
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif`;
  const add = (u) => Object.assign(u, { uMist: { value: MIST }, uMistSun: { value: MSUN }, uMistCol: { value: MCOL }, uMistAt: { value: MAT } });
  add(THREE.UniformsLib.fog);
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'points', 'sprite', 'dashed', 'toon', 'matcap']) if (THREE.ShaderLib[k]) add(THREE.ShaderLib[k].uniforms);
}

/** Sets the mist for this frame. `thick` 0 switches it off. */
export function setMist({ thick, top, time, sunDir, glow, colour, at }) {
  MAT[0] = at.x; MAT[1] = at.z;
  MIST[0] = thick; MIST[1] = top; MIST[2] = time % 3600; MIST[3] = glow;
  MSUN[0] = sunDir.x; MSUN[1] = sunDir.y; MSUN[2] = sunDir.z;
  MCOL[0] = colour.r; MCOL[1] = colour.g; MCOL[2] = colour.b;
}

/* ---------- shader chaining ---------- */
export function patch(mat, key, fn) {
  const prev = mat.onBeforeCompile, base = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${base}|${key}`;
  mat.onBeforeCompile = (s, r) => { prev.call(mat, s, r); fn(s); };
  mat.needsUpdate = true;
  return mat;
}
const worldVary = (s) => {
  s.vertexShader = 'varying vec3 vGfxW;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vGfxW = mvPosition.xyz * mat3( viewMatrix ) + cameraPosition;`);
  s.fragmentShader = 'varying vec3 vGfxW;\n' + s.fragmentShader;
};
const NOISE = `
float gxHash(vec2 p){ return fract(sin(dot(mod(p, 289.), vec2(41.3, 289.1))) * 43758.5453); }
float gxNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(gxHash(i), gxHash(i + vec2(1., 0.)), f.x), mix(gxHash(i + vec2(0., 1.)), gxHash(i + 1.), f.x), f.y); }
`;

/** The ground: grit and blotches from noise that never repeats, and damp patches that catch the light. */
export function groundDetail(mat) {
  return patch(mat, 'ground', (s) => {
    worldVary(s);
    s.fragmentShader = NOISE + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gxBig = gxNoise(vGfxW.xz * .5), gxFine = gxNoise(vGfxW.xz * 4.2);
        diffuseColor.rgb *= .74 + .16 * gxBig + .26 * gxFine;
        float gxWet = smoothstep(.68, .92, gxBig) * (1. - smoothstep(.25, .9, vGfxW.y));
        diffuseColor.rgb *= 1. - .16 * gxWet;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor *= 1. - .14 * gxWet;`);
  });
}

/** Occlusion up a wall or a barrel: darkest where it meets the ground (towns stand level, at height nought). */
let footOn = true;
/** Off on the low tier, which keeps the shade painted on the ground (it costs nothing to draw). */
export const setFootShade = (on) => { footOn = on; };
export function footShade(mat) {
  const prev = mat.onBeforeCompile, base = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${base}|foot${footOn ? 1 : 0}`;
  mat.onBeforeCompile = (s, r) => {
    prev.call(mat, s, r);
    if (!footOn) return;
    worldVary(s);
    // after the normal is known, so that only what stands upright is shaded: paving and floors lie flat
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      diffuseColor.rgb *= mix(.42 + .58 * smoothstep(-.05, .95, vGfxW.y), 1., smoothstep(.45, .85, dot(normal, viewMatrix[1].xyz)));`);
  };
  return mat;
}

/** Light coming through thin things: it shows where you look towards the sun through a leaf or a blade. */
export function translucent(mat, strength) {
  return patch(mat, `sss${strength}`, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float back = pow(max(dot(geometry.viewDir, -directionalLights[0].direction), 0.), 2.);
        float wrap = max(dot(-geometry.normal, directionalLights[0].direction) * .5 + .5, 0.);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * (back * .8 + wrap * .2) * ${strength.toFixed(3)} * vec3(1., 1.05, .7); }
      #endif`);
  });
}

/* ---------- normal and roughness maps, read off the painted textures ---------- */
function fromTexture(tex, strength, rough) {
  const img = tex.image, n = img.width, px = img.getContext('2d').getImageData(0, 0, n, n).data;
  const h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  const make = (fill) => {
    const c = document.createElement('canvas'); c.width = c.height = n;
    const x = c.getContext('2d'), im = x.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4; fill(im.data, k, i, j); im.data[k + 3] = 255; }
    x.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.copy(tex.repeat); t.anisotropy = 4;
    return t;
  };
  const normal = make((d, k, i, j) => {
    const dx = (at(i - 1, j) - at(i + 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1);
    d[k] = (dx / l * 0.5 + 0.5) * 255; d[k + 1] = (dy / l * 0.5 + 0.5) * 255; d[k + 2] = (1 / l * 0.5 + 0.5) * 255;
  });
  // joints and hollows stay dull; the proud faces are worn smoother
  const roughness = make((d, k, i, j) => { d[k] = d[k + 1] = d[k + 2] = Math.max(0, Math.min(1, 1 - (at(i, j) - 0.5) * rough)) * 255; });
  return { normal, roughness };
}

/**
 * `list` is [material, texture, normal strength, roughness spread, ground]. Returns a switch for the quality tiers:
 * 0 none, 1 bumps on what stands up (walls, roofs, timber), 2 the ground as well, with the roughness maps.
 */
export function surfaceMaps(list) {
  let maps = null, on = 0;
  return (level) => {
    if (level === on) return;
    on = level;
    if (level && !maps) maps = list.map(([, tex, str, rough]) => fromTexture(tex, str, rough));
    list.forEach(([mat, , , , ground], i) => {
      mat.normalMap = level > (ground ? 1 : 0) ? maps[i].normal : null;
      mat.roughnessMap = level > 1 ? maps[i].roughness : null;
      mat.normalScale.set(1.9, 1.9);
      mat.needsUpdate = true;
    });
  };
}

/* ---------- lamplight ----------
   Windows, lamps and fires light what is near them: walls and people as much as the ground. Their reach is
   drawn into a small map of the country round the player, where the strongest source wins rather than all of
   them adding up (ground pools that multiplied one another ran past what a pixel can hold, and showed as
   multicoloured blobs). Red is strength, green the height of the source. */
const SPAN = 128, TEXELS = 256;
const lampData = new Uint8Array(TEXELS * TEXELS * 4);
const lampTex = new THREE.DataTexture(lampData, TEXELS, TEXELS, THREE.RGBAFormat);
lampTex.magFilter = lampTex.minFilter = THREE.LinearFilter;
export const lampU = { uLampMap: { value: lampTex }, uLampAt: { value: new THREE.Vector2() }, uLampK: { value: 0 } };

/** `sources` is a list of [x, z, reach, height]; the map is centred on (cx, cz). */
export function drawLamps(cx, cz, sources) {
  const ox = Math.floor(cx) - SPAN / 2, oz = Math.floor(cz) - SPAN / 2, per = TEXELS / SPAN;
  lampData.fill(0);
  for (const [x, z, r, y] of sources) {
    const u = (x - ox) * per, v = (z - oz) * per, R = r * per, high = Math.max(0, Math.min(255, (y + 8) * 8));
    for (let j = Math.max(0, Math.floor(v - R)); j <= Math.min(TEXELS - 1, Math.ceil(v + R)); j++) {
      for (let i = Math.max(0, Math.floor(u - R)); i <= Math.min(TEXELS - 1, Math.ceil(u + R)); i++) {
        const d = Math.hypot(i + 0.5 - u, j + 0.5 - v) / R;
        if (d >= 1) continue;
        const k = (j * TEXELS + i) * 4, s = Math.round(255 * Math.pow(1 - d, 1.5));
        if (s > lampData[k]) { lampData[k] = s; lampData[k + 1] = high; }
      }
    }
  }
  lampU.uLampAt.value.set(ox, oz);
  lampTex.needsUpdate = true;
}

export function lamplit(mat) {
  return patch(mat, 'lamp', (s) => {
    Object.assign(s.uniforms, lampU);
    // its own name for the world position: other patches on the same material declare theirs
    s.vertexShader = 'varying vec3 vLampW;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vLampW = mvPosition.xyz * mat3( viewMatrix ) + cameraPosition;`);
    s.fragmentShader = 'uniform sampler2D uLampMap;\nuniform vec2 uLampAt;\nuniform float uLampK;\nvarying vec3 vLampW;\n' + s.fragmentShader
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      if (uLampK > 0.) {
        vec2 lm = texture2D(uLampMap, (vLampW.xz - uLampAt) / ${SPAN}.).rg;
        float warm = lm.r * (1. - smoothstep(1.6, 4.2, vLampW.y - (lm.g * 31.875 - 8.))) * uLampK;
        totalEmissiveRadiance += (diffuseColor.rgb * 1.25 + .012) * vec3(1., .5, .17) * warm;
      }`);
  });
}

/* ---------- water: caustics, fresnel and, on the top tier, a true reflection ---------- */
export const waterU = {
  uCaustic: { value: 1 }, uSkyRefl: { value: new THREE.Color(0, 0, 0) },
  uRefl: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat) }, uReflOn: { value: 0 }, uReflMat: { value: new THREE.Matrix4() },
};
waterU.uRefl.value.needsUpdate = true;

/** Chained after the game's own water shader, which provides vW (tile position near the player), uTime and sd. */
export function waterDetail(mat) {
  return patch(mat, 'water2', (s) => {
    Object.assign(s.uniforms, waterU);
    s.vertexShader = 'uniform mat4 uReflMat;\nvarying vec4 vReflAt;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vReflAt = uReflMat * modelMatrix * vec4(transformed, 1.);`);
    s.fragmentShader = 'uniform float uCaustic, uReflOn;\nuniform vec3 uSkyRefl;\nuniform sampler2D uRefl;\nvarying vec4 vReflAt;\n' + s.fragmentShader
      .replace('diffuseColor.rgb+=foam*diffuseColor.rgb*1.8;', `diffuseColor.rgb+=foam*diffuseColor.rgb*1.8;
        /* caustics: two warped wave nets, bright where their ridges cross, only over the shallows */
        float cShallow = 1. - smoothstep(.2, .62, sd);
        if (cShallow > 0.) {
          vec2 cp = vW * 2.9;
          cp += vec2(sin(cp.y * .9 + uTime * .8), cos(cp.x * .8 - uTime * .7)) * .9;
          float cA = 1. - abs(sin(cp.x + uTime * .5) + sin(cp.y - uTime * .4)) * .5;
          float cB = 1. - abs(sin((cp.x + cp.y) * .73 - uTime * .6) + sin((cp.x - cp.y) * .81 + uTime * .3)) * .5;
          float net = pow(max(cA * cB, 0.), 9.);
          diffuseColor.rgb += vec3(.065, .14, .118) * net * cShallow * uCaustic;
        }
        { /* a bright lip where the water meets the land, breaking as it moves */
          float lip = (1. - smoothstep(.02, .11, abs(sd - .13 - wob * .03))) * (.72 + .28 * sin(uTime * 2. + vW.x * 5. - vW.y * 4.));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.11, .16, .17) * (.25 + .75 * uCaustic), lip * .6);
        }`)
      .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `
        { float fres = .02 + .6 * pow(max(1. - max(dot(geometry.viewDir, geometry.normal), 0.), 0.), 4.);
          vec3 mirrored = uSkyRefl * .6;
          if (uReflOn > .5) {
            vec2 wob = (geometry.normal.xz) * .035;
            vec4 seen = texture2D(uRefl, vReflAt.xy / vReflAt.w + wob);
            mirrored = mix(uSkyRefl, seen.rgb * .9, seen.a);
            fres = mix(min(1., fres * 2. + .2), .68, seen.a); /* what stands over the water shows clearly */
          }
          outgoingLight = mix(outgoingLight, mirrored, clamp(fres, 0., .72)); }
        gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
  });
}

/**
 * Draws the world again from under the water into a small picture, for the water to show. It costs a second
 * look at the scene, so only the top tier asks for it, and only when water is near.
 */
export function makeReflector(renderer, scene, camera, level) {
  let target = null;
  const eye = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3(), rot = new THREE.Matrix4(), clear = new THREE.Color();
  return {
    /** `hidden` are objects left out of the reflection (the water itself, grass, small effects). */
    render(hidden) {
      if (!target) target = new THREE.WebGLRenderTarget(512, 512, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType });
      camera.updateMatrixWorld();
      pos.setFromMatrixPosition(camera.matrixWorld);
      if (pos.y <= level) return false;
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(pos);
      up.set(0, 1, 0).applyMatrix4(rot);
      pos.y = 2 * level - pos.y; look.y = 2 * level - look.y; up.y = -up.y;
      eye.position.copy(pos); eye.up.copy(up); eye.lookAt(look);
      eye.near = camera.near; eye.far = camera.far; eye.updateMatrixWorld();
      eye.projectionMatrix.copy(camera.projectionMatrix);
      waterU.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      // bend the near plane down onto the water, so nothing under the surface is drawn into the picture
      plane.setFromNormalAndCoplanarPoint(up.set(0, 1, 0), look.set(0, level, 0)).applyMatrix4(eye.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const m = eye.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w;
      const was = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.needsUpdate, bg = scene.background;
      renderer.getClearColor(clear);
      const shown = hidden.filter((o) => o.visible);
      for (const o of shown) o.visible = false;
      renderer.shadowMap.needsUpdate = false;
      scene.background = null; // where nothing stands, the water shows the sky colour instead
      renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear();
      renderer.render(scene, eye);
      renderer.setRenderTarget(was); renderer.setClearColor(clear, alpha);
      scene.background = bg; renderer.shadowMap.needsUpdate = shadows;
      for (const o of shown) o.visible = true;
      waterU.uRefl.value = target.texture;
      return true;
    },
  };
}

/* ---------- contact shade: the dark that gathers where a body meets the ground ---------- */
export function makeContacts(scene, max = 48) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,.76)'); g.addColorStop(0.55, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, fog: false });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, max);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = -0.5;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), s = new THREE.Vector3(), still = new THREE.Quaternion();
  let n = 0;
  return {
    mesh,
    begin() { n = 0; },
    add(px, py, pz, size) { if (n < max) mesh.setMatrixAt(n++, m.compose(at.set(px, py + 0.04, pz), still, s.set(size, 1, size))); },
    end() { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; },
  };
}

/* ---------- halos: what the low tier shows in place of bloom ---------- */
export function makeHalos(scene, max = 40, size = 1.7) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(0.25, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.PointsMaterial({ size, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.visible = false;
  scene.add(points);
  let n = 0;
  return {
    points,
    begin() { n = 0; },
    add(px, py, pz, r, g2, b) { if (n < max) { pos.set([px, py, pz], n * 3); col.set([r, g2, b], n * 3); n++; } },
    end() { geo.setDrawRange(0, n); points.visible = n > 0; geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; },
  };
}
