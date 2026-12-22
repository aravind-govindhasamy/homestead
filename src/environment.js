import * as THREE from 'three';
import { SIZE, WATER_LEVEL, SPOTS, BRIDGES, terrainHeightAt, riverCenterX, laneDist, setTerrainSeason } from './terrain.js';
import { addSolid, addTop, inPlot } from './collide.js';
import { piece, fuse, bar, LOOKS } from './batch.js';
import { plantMany, windTime } from './plants.js';
import { addLamp } from './lamps.js';
import { CAMPFIRE, BENCH } from './npcs.js';

// ---------- sky, sun and moon ----------
const C = h => new THREE.Color(h), lerp3 = (out, a, b, c, dusk, day) => out.copy(a).lerp(b, dusk).lerp(c, day);
const SKY = { top: [C(0x0a1130), C(0x3a4f92), C(0x3b86dc)], low: [C(0x1b2547), C(0xf6a56a), C(0xcfe6f5)], cloud: [C(0x1a2344), C(0xf3b79a), C(0xffffff)] }, STORM = C(0x8c97a5);
const skyU = { top: { value: C(0) }, low: { value: C(0) }, glow: { value: C(0) }, dir: { value: new THREE.Vector3(0, 1, 0) }, disc: { value: 1 } };
export const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 top, low, glow, dir; uniform float disc; varying vec3 v;
    void main(){ vec3 d = normalize(v); float h = clamp(d.y, 0.0, 1.0), s = max(dot(d, dir), 0.0);
      vec3 c = mix(low, top, pow(h, 0.55)); c += glow * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.4); c += glow * smoothstep(0.9992, 0.9996, s) * disc * 2.0;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
sky.renderOrder = -10; sky.frustumCulled = false;

// one light does both jobs: sun by day, moon by night
export const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
const SPAN = 42;
Object.assign(sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 10, far: 190 });
export const hemi = new THREE.HemisphereLight(0xffffff, 0x9a7a58, 1);

export const SEASONS = ['Summer', 'Southwest Monsoon', 'Northeast Monsoon', 'Cool season'];
export const getSeason = day => (Math.floor((day - 1) / 30) + 3) % 4;   // day 1 is in the cool season
// ponytail: coin-flip weather, no fronts or forecast; add a pressure sim never
export const weather = { rain: 0, target: 0, timer: 60 };
const RAIN_CHANCE = [0.08, 0.3, 0.5, 0.12];

const sunDir = new THREE.Vector3(), lightDir = new THREE.Vector3(), drawnDir = new THREE.Vector3(), at = new THREE.Vector3(1e6, 0, 0);
const SUN = [C(0xff9a55), C(0xfff0d6)], MOON = C(0x9db4e8), day3 = [C(0x4a5c94), C(0xe8c3ae), C(0xd8ecff)];
let shadowAge = 9;
// indoors 0..1 lifts the fill light, because no daylight bounces off the walls here
export function updateDay(dt, hour, scene, renderer, p, indoors, flash) {
  const a = (hour - 6) / 24 * Math.PI * 2; sunDir.set(Math.cos(a), Math.sin(a), 0.42).normalize();
  const up = sunDir.y, day = THREE.MathUtils.smoothstep(up, 0, 0.32), dusk = THREE.MathUtils.smoothstep(up, -0.22, 0.02), rain = weather.rain, dark = 1 - rain * 0.45;
  lerp3(skyU.top.value, ...SKY.top, dusk, day).lerp(STORM, rain * 0.6 * dusk).multiplyScalar(dark);
  lerp3(skyU.low.value, ...SKY.low, dusk, day).lerp(STORM, rain * 0.6 * dusk).multiplyScalar(dark);
  skyU.glow.value.copy(SUN[0]).lerp(SUN[1], day).multiplyScalar(dusk * (1 - rain)); skyU.dir.value.copy(sunDir);
  clouds.material.color.copy(lerp3(_c, ...SKY.cloud, dusk, day)).lerp(STORM, rain * 0.7);
  const isSun = up > 0.015;
  lightDir.copy(sunDir); if (!isSun) lightDir.set(-sunDir.x, Math.max(0.35, -sunDir.y), 0.42).normalize();
  sun.color.copy(isSun ? _c.copy(SUN[0]).lerp(SUN[1], day) : MOON);
  sun.intensity = (isSun ? 3.1 * THREE.MathUtils.smoothstep(up, 0.015, 0.22) + 0.02 : 1.15 * THREE.MathUtils.smoothstep(-up, 0, 0.2) + 0.02) * (1 - rain * 0.65);
  lerp3(hemi.color, ...day3, dusk, day);
  hemi.intensity = (2.3 - 0.1 * dusk + 0.4 * day) * (1 - rain * 0.12) * (1 + indoors * 0.45) + flash * 4;
  scene.fog.color.copy(skyU.low.value).lerp(skyU.top.value, 0.12);
  const mist = Math.max(0, 1 - Math.abs(hour - 6.7) / 1.6);
  scene.fog.near = 60 - mist * 45 - rain * 25; scene.fog.far = 260 - mist * 90 - rain * 90;
  // Shadows only change when the sun has moved a little or the player has walked on, so the map is redrawn then and not every frame.
  shadowAge += dt;
  if (at.distanceTo(_v.set(p.x, p.y, p.z)) > 5 || (shadowAge > 1 && lightDir.angleTo(drawnDir) > 0.008)) { at.copy(_v); drawnDir.copy(lightDir); shadowAge = 0; renderer.shadowMap.needsUpdate = true; }
  sun.target.position.copy(at); sun.position.copy(at).addScaledVector(drawnDir, 95);
  return day;
}
const _c = C(0), _v = new THREE.Vector3();

// ---------- seeded scatter: the land looks the same on every visit ----------
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const rand = (a, b) => a + rnd() * (b - a);
const taken = [];
const open = (x, z, pad) => !inPlot(x, z, 3) && laneDist(x, z) > 1.5 + pad && terrainHeightAt(x, z) > WATER_LEVEL + 0.55 && Math.abs(x) < SIZE / 2 - 3 && Math.abs(z) < SIZE / 2 - 3;
const clear = (x, z, pad) => open(x, z, pad) && ['house', 'farm', 'pasture', 'pond', 'hives'].every(k => Math.hypot(x - SPOTS[k].x, z - SPOTS[k].z) > SPOTS[k].r * 0.96 + pad) && Math.hypot(x - CAMPFIRE.x, z - CAMPFIRE.z) > 4;
function scatter(n, gap, sizes, ok = clear) {
  const out = [];
  for (let tries = n * 40; out.length < n && tries--;) {
    const x = rand(-SIZE / 2, SIZE / 2), z = rand(-SIZE / 2, SIZE / 2);
    if (!ok(x, z, gap > 1 ? 1 : 0) || gap && taken.some(t => Math.hypot(t[0] - x, t[1] - z) < gap)) continue;
    if (gap) taken.push([x, z]);
    out.push([x, terrainHeightAt(x, z), z, rand(...sizes), rand(0, 6.28)]);
  }
  return out;
}
const solidTrunks = (list, r) => list.forEach(([x, y, z, s]) => addSolid([x - r * s, y - 1, z - r * s, x + r * s, y + 3, z + r * s]));

let grass, outside, shrubs, water, clouds, stars, flies, bees, flutter, birds, rain, flames;
const PLAIN = [0x9ba152, 0x629940, 0x58943f, 0x7da04a];
const GRASS_TINT = [0xb7ad5c, 0x7fb04c, 0x74aa48, 0x9ab457];
export const setDetail = k => { grass.count = Math.floor(grass.userData.all * k); grass.visible = k > 0; flutter.visible = k > 0; };

const waterMaterial = () => {
  const m = new THREE.MeshPhongMaterial({ color: 0x2f7f8f, specular: 0xbfd8e8, shininess: 90, transparent: true, opacity: 0.84 });
  m.onBeforeCompile = s => {
    s.uniforms.uT = windTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform float uT;').replace('#include <normal_fragment_maps>', `
      vec2 w = vec2(cos(vW.x * 1.7 + uT * 1.1) + 0.6 * cos(vW.x * 3.1 - vW.y * 2.3 + uT * 1.9), cos(vW.y * 1.9 - uT * 0.9) + 0.6 * cos(vW.y * 3.7 + vW.x * 1.3 - uT * 1.6)) * 0.07;
      normal = normalize((viewMatrix * vec4(normalize(vec3(w.x, 1.0, w.y)), 0.0)).xyz);
      diffuseColor.rgb += 0.035 * smoothstep(0.5, 1.6, sin(vW.x * 0.9 + vW.y * 0.4 + uT * 0.7) * sin(vW.y * 2.3 - vW.x * 0.7 - uT * 1.3) + sin(vW.y * 0.6 + uT * 0.4));`);
  };
  return m;
};
const dots = (n, size, color, f) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => f(i)).flat(), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false })); p.frustumCulled = false; return p; };

export function buildScenery() {
  const g = new THREE.Group(), parts = [], h = terrainHeightAt, wood = 0x7a5535;
  // --- plants ---
  const palms = scatter(46, 4.5, [0.8, 1.25]), neems = scatter(26, 6, [0.9, 1.5]), mangoes = scatter(12, 7, [0.9, 1.3]);
  // palms along the pond and the lanes, where people really plant them
  for (const [x, z] of [[-26, -30], [-24, -34], [-4.6, -33], [-5, -19.5], [8, 26], [16, 29.5], [28, 31], [-1.5, 25], [9, 16.5], [14.5, 14]]) if (open(x, z, 0.4)) palms.push([x, h(x, z), z, 0.95 + (x * 7 % 3) * 0.08, x]);
  const bananas = [...scatter(16, 2.2, [0.9, 1.3]), ...[[-8.5, -4], [-8.7, -1.6], [-8.5, 1], [9.4, -5.5], [9.8, -3.2]].map(([x, z], i) => [x, h(x, z), z, 1 + i % 3 * 0.12, i])].filter(b => h(b[0], b[2]) > WATER_LEVEL + 0.4);
  solidTrunks(palms, 0.18); solidTrunks(neems, 0.26); solidTrunks(mangoes, 0.32); solidTrunks(bananas, 0.13);
  g.add(plantMany('coconut', palms, { bend: 0.004 }), plantMany('neem', neems, { bend: 0.002 }), plantMany('mango', mangoes, { bend: 0.0015 }), plantMany('banana', bananas, { bend: 0.012 }));
  const bloom = [0xe0455e, 0xf7c22c, 0xf4f1ea, 0xe86aa6, 0xf08a2c];
  shrubs = plantMany('shrub', scatter(80, 1.6, [0.6, 1.2]).map((s, i) => [...s, bloom[i % 5]]), { bend: 0.03 });
  grass = plantMany('grass', scatter(14000, 0, [0.7, 1.4], (x, z) => open(x, z, 0.1) && Math.hypot(x, z) > 9 && !(Math.abs(x - SPOTS.farm.x) < 9.5 && Math.abs(z - SPOTS.farm.z) < 7)).map(s => [...s, 0xffffff]), { bend: 0.22, cast: false, tilt: 0.12 });
  grass.userData.all = grass.count; grass.frustumCulled = false;
  g.add(shrubs, grass, plantMany('rock', scatter(34, 2, [0.4, 1.3])));

  // --- water ---
  const river = new THREE.PlaneGeometry(9, 140, 1, 90).rotateX(-Math.PI / 2), rp = river.attributes.position;
  for (let i = 0; i < rp.count; i++) rp.setXYZ(i, rp.getX(i) + riverCenterX(rp.getZ(i)), WATER_LEVEL, rp.getZ(i));
  water = new THREE.Mesh(fuse(piece(river, 0xffffff), piece(new THREE.CircleGeometry(SPOTS.pond.r - 0.2, 40), 0xffffff, [SPOTS.pond.x, WATER_LEVEL + 0.004, SPOTS.pond.z], [-Math.PI / 2, 0, 0])), waterMaterial());
  water.receiveShadow = true; g.add(water);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 2.6 + (i % 5) * 0.9, x = SPOTS.pond.x + Math.cos(a) * r, z = SPOTS.pond.z + Math.sin(a) * r; if (Math.abs(x - riverCenterX(z)) < 3) continue;
    parts.push(piece(new THREE.CircleGeometry(0.34 + (i % 3) * 0.08, 12, 0.3, 5.7), i % 2 ? 0x4b8a45 : 0x5d9d4f, [x, WATER_LEVEL + 0.03, z], [-Math.PI / 2, 0, a]));
    if (i % 3 === 0) for (let k = 0; k < 6; k++) parts.push(piece(new THREE.ConeGeometry(0.06, 0.24, 5), k % 2 ? 0xf5a9c4 : 0xe880ab, [x + Math.cos(k * 1.05) * 0.08, WATER_LEVEL + 0.14, z + Math.sin(k * 1.05) * 0.08], [Math.sin(k * 1.05) * 0.5, 0, -Math.cos(k * 1.05) * 0.5])); }
  // --- plank bridges, with banks you can walk up from ---
  for (const bz of BRIDGES) {
    const bx = riverCenterX(bz), L = 5.2, ya = Math.max(h(bx - L, bz), WATER_LEVEL + 0.3), yb = Math.max(h(bx + L, bz), WATER_LEVEL + 0.3), y = t => ya + (yb - ya) * t + Math.sin(t * Math.PI) * 0.55, n = 26;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = bx - L + t * L * 2; parts.push(piece(new THREE.BoxGeometry(L * 2 / n - 0.03, 0.09, 2.3), i % 2 ? 0x8a6240 : 0x7d5838, [x, y(t), bz])); addTop([x - L / n - 0.02, y(t) - 0.1, bz - 1.2, x + L / n + 0.02, y(t) + 0.045, bz + 1.2]); }
    for (const s of [-1.12, 1.12]) { for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6, X = t => bx - L + t * L * 2; parts.push(bar([X(t0), y(t0) + 0.85, bz + s], [X(t1), y(t1) + 0.85, bz + s], 0.045, wood)); parts.push(bar([X(t0 + 0.08), y(t0) - 0.3, bz + s], [X(t0 + 0.08), y(t0) + 0.92, bz + s], 0.05, wood)); }
      addSolid([bx - L + 0.5, -3, bz + s - 0.06, bx + L - 0.5, Math.max(ya, yb) + 1.4, bz + s + 0.06]); }
  }
  // --- stone bench by the pond ---
  const by = h(BENCH.x, BENCH.z); parts.push(piece(new THREE.BoxGeometry(0.6, 0.14, 2.2), 0xb9ab97, [BENCH.x, by + 0.46, BENCH.z]), ...[-0.8, 0.8].map(s => piece(new THREE.BoxGeometry(0.5, 0.62, 0.3), 0xa39684, [BENCH.x, by + 0.12, BENCH.z + s])));
  addSolid([BENCH.x - 0.3, by - 1, BENCH.z - 1.1, BENCH.x + 0.3, by + 0.53, BENCH.z + 1.1]);
  // --- campfire with log seats ---
  const fy = h(CAMPFIRE.x, CAMPFIRE.z);
  for (let i = 0; i < 9; i++) parts.push(piece(new THREE.DodecahedronGeometry(0.17), i % 2 ? 0x8b8379 : 0x9d948a, [CAMPFIRE.x + Math.cos(i * 0.7) * 0.55, fy + 0.08, CAMPFIRE.z + Math.sin(i * 0.7) * 0.55]));
  for (const r of [0.4, 1.5, 2.6]) parts.push(bar([CAMPFIRE.x - Math.cos(r) * 0.4, fy + 0.1, CAMPFIRE.z - Math.sin(r) * 0.4], [CAMPFIRE.x + Math.cos(r) * 0.4, fy + 0.18, CAMPFIRE.z + Math.sin(r) * 0.4], 0.07, 0x4a3324));
  for (const [dx, dz] of [[-2.3, 0.9], [2.3, 0.9], [0, -2.5]]) { const x = CAMPFIRE.x + dx, z = CAMPFIRE.z + dz; parts.push(piece(new THREE.CylinderGeometry(0.24, 0.27, 0.4, 10), 0x8a6240, [x, h(x, z) + 0.2, z])); addSolid([x - 0.22, fy - 1, z - 0.22, x + 0.22, h(x, z) + 0.42, z + 0.22]); }
  addSolid([CAMPFIRE.x - 0.5, fy - 1, CAMPFIRE.z - 0.5, CAMPFIRE.x + 0.5, fy + 0.7, CAMPFIRE.z + 0.5]);
  // --- fires and lane lamps share one mesh of flames ---
  const burn = [[CAMPFIRE.x, fy + 0.5, CAMPFIRE.z, 1]];
  addLamp(CAMPFIRE.x, fy + 1, CAMPFIRE.z, { color: 0xff9a4d, reach: 15, power: 26, flicker: true });
  for (const [x, z] of [[1.9, 13], [5.5, 20.5], [16.5, 23.6], [28, 26.4], [35, 24.5], [-13.5, 20.4], [8.3, 1.5], [7.4, -11], [-24.5, -11.4], [35.5, -40]]) {
    const y = h(x, z); parts.push(piece(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 6), wood, [x, y + 0.75, z]), piece(new THREE.CylinderGeometry(0.13, 0.05, 0.12, 8), 0xb8573a, [x, y + 1.54, z]));
    burn.push([x, y + 1.7, z, 0.36]); addLamp(x, y + 1.9, z, { color: 0xffa658, reach: 11, power: 13, flicker: true }); addSolid([x - 0.06, y - 1, z - 0.06, x + 0.06, y + 1.5, z + 0.06]);
  }
  flames = new THREE.InstancedMesh(fuse(piece(new THREE.ConeGeometry(0.28, 0.85, 8), 0xff7a1f), piece(new THREE.ConeGeometry(0.15, 0.5, 7), 0xffd76a, [0, -0.08, 0.09])), LOOKS.glow, burn.length); flames.userData.at = burn; flames.frustumCulled = false; g.add(flames);
  // --- bee boxes ---
  const boxes = ['#f3ead2', '#4169e1', '#f2c14e', '#5fa37a'];
  for (let i = 0; i < 8; i++) { const x = SPOTS.hives.x - 4.8 + (i % 4) * 3.2, z = SPOTS.hives.z - 3 + (i >> 2) * 4.5, y = h(x, z);
    parts.push(...[-0.3, 0.3].flatMap(a => [-0.3, 0.3].map(b => piece(new THREE.BoxGeometry(0.07, 0.4, 0.07), wood, [x + a, y + 0.2, z + b]))), piece(new THREE.BoxGeometry(0.8, 0.45, 0.8), boxes[i % 4], [x, y + 0.6, z]), piece(new THREE.BoxGeometry(0.76, 0.36, 0.76), 0xf3ead2, [x, y + 1, z]), piece(new THREE.BoxGeometry(0.92, 0.07, 0.92), 0xaab4be, [x, y + 1.21, z]), piece(new THREE.BoxGeometry(0.4, 0.04, 0.02), 0x2a211b, [x, y + 0.45, z + 0.41])); addSolid([x - 0.45, y - 1, z - 0.45, x + 0.45, y + 1.3, z + 0.45]); }
  // --- kolam on the ground outside the gate ---
  const kx = SPOTS.home.x + 3.2, kz = SPOTS.home.z + 23.1, ky = h(kx, kz) + 0.03, ring = (x, z, r, c = 0xfffaf0) => parts.push(piece(new THREE.RingGeometry(r - 0.028, r + 0.028, 22), c, [kx + x, ky, kz + z], [-Math.PI / 2, 0, 0]));
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ring(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.3); ring(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.17, k % 2 ? 0xe0455e : 0xf2c14e); parts.push(piece(new THREE.CircleGeometry(0.04, 8), 0xfffaf0, [kx + Math.cos(a) * 0.98, ky + 0.004, kz + Math.sin(a) * 0.98], [-Math.PI / 2, 0, 0])); }
  ring(0, 0, 0.2); ring(0, 0, 1.24);
  const still = new THREE.Mesh(fuse(parts), LOOKS.double); still.castShadow = still.receiveShadow = true; g.add(still);

  // --- the plain outside the map ---
  const E = SIZE / 2, far = 300, plain = [[0, E + far / 2, far * 3, far], [0, -E - far / 2, far * 3, far], [E + far / 2, 0, far, SIZE], [-E - far / 2, 0, far, SIZE]].map(([x, z, w, d]) => piece(new THREE.PlaneGeometry(w, d), 0xffffff, [x, 0.28, z], [-Math.PI / 2, 0, 0]));
  outside = new THREE.Mesh(fuse(plain), new THREE.MeshLambertMaterial()); g.add(outside);

  // --- clouds, stars ---
  const puffs = []; for (let i = 0; i < 16; i++) { const a = rand(0, 6.28), d = rand(110, 250), y = rand(62, 105); for (let k = 0; k < 5; k++) puffs.push(piece(new THREE.IcosahedronGeometry(rand(6, 11), 2), 0xffffff, [Math.cos(a) * d + (k - 2) * 8, y + rand(-1, 2), Math.sin(a) * d + rand(-5, 5)], [0, 0, 0], [1.25, 0.5, 1])); }
  clouds = new THREE.Mesh(fuse(puffs), new THREE.MeshLambertMaterial({ fog: false, emissive: 0xffffff, emissiveIntensity: 0.12 })); g.add(clouds);
  stars = dots(700, 1.7, 0xe6edff, () => { const a = rand(0, 6.28), e = Math.asin(rand(0.06, 1)); return [Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400, Math.sin(a) * Math.cos(e) * 400]; }); stars.renderOrder = -9;
  // --- small life ---
  flies = dots(44, 3, 0xd8ff8a, () => { const x = SPOTS.pond.x + rand(-13, 13), z = SPOTS.pond.z + rand(-13, 13); return [x, Math.max(h(x, z), WATER_LEVEL) + rand(0.4, 2), z]; }); flies.userData.base = flies.geometry.attributes.position.array.slice();
  bees = dots(26, 2.5, 0x4a3413, () => [0, 0, 0]); bees.material.fog = true;
  const wing = (s, c) => { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.07, s * 0.14, 0.05, -0.1, s * 0.12, 0.05, 0.08, 0, 0, -0.07, s * 0.12, 0.05, 0.08, 0, 0, 0.07], 3)); return piece(t, c); };
  flutter = new THREE.InstancedMesh(fuse(wing(1, 0xffffff), wing(-1, 0xffffff)), LOOKS.double, 14); flutter.frustumCulled = false; for (let i = 0; i < 14; i++) flutter.setColorAt(i, C([0xf7c22c, 0xf0894a, 0xffffff, 0x7fb4f0][i % 4]));
  flutter.userData.at = scatter(14, 0, [2, 5]);
  const v = new THREE.BufferGeometry(); v.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.18, 0.8, 0.18, -0.12, 0, 0, 0.12, -0.8, 0.18, -0.12, 0, 0, -0.18], 3));
  birds = new THREE.InstancedMesh(piece(v, 0x33302e), LOOKS.double, 9); birds.frustumCulled = false;
  g.add(stars, flies, bees, flutter, birds);

  // --- rain: streaks in a box that travels with the camera, all moved by the graphics card ---
  const N = 1100, rg = new THREE.BufferGeometry(), rv = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = rnd(), y = rnd(), z = rnd(); rv.set([x, y, z, x, y + 2, z], i * 6); }   // +2 marks the upper end
  rg.setAttribute('position', new THREE.BufferAttribute(rv, 3));
  rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: windTime, uA: { value: 0 } },
    vertexShader: `uniform float uT; void main(){ float up = step(1.5, position.y), y = position.y - up * 2.0; vec3 c = floor(cameraPosition / 26.0) * 26.0;
      vec3 p = vec3(position.x * 26.0, mod(y * 16.0 - uT * 19.0, 16.0), position.z * 26.0); p.xz = mod(p.xz - cameraPosition.xz, 26.0) - 13.0 + cameraPosition.xz; p.y += cameraPosition.y - 7.0 + up * 0.5; p.x += up * 0.05;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'uniform float uA; void main(){ gl_FragColor = vec4(0.75, 0.83, 0.92, uA * 0.42); }' }));
  rain.frustumCulled = false; g.add(rain);
  return g;
}

const _o = new THREE.Object3D();
let lastSeason = -1;
export function updateEnvironment(dt, t, day, dayNo, p, indoors) {
  const season = getSeason(dayNo);
  if (season !== lastSeason) { lastSeason = season; setTerrainSeason(season); grass.material.color.set(GRASS_TINT[season]); outside.material.color.set(PLAIN[season]); }
  if ((weather.timer -= dt) <= 0) { weather.target = weather.target ? 0 : Math.random() < RAIN_CHANCE[season] ? 1 : 0; weather.timer = weather.target ? 40 + Math.random() * 40 : 70 + Math.random() * 90; }
  weather.rain += (weather.target - weather.rain) * Math.min(1, dt * 0.35);
  if (weather.rain < 0.004 && !weather.target) weather.rain = 0;
  windTime.value = t;
  sky.position.set(p.x, 0, p.z);
  rain.visible = weather.rain > 0.03 && !indoors; rain.material.uniforms.uA.value = weather.rain;
  clouds.rotation.y = t * 0.0025;
  const night = Math.max(0, 1 - day * 4), fair = weather.rain < 0.5;
  stars.visible = night > 0.05; stars.material.opacity = night * (1 - weather.rain); stars.position.set(p.x, 0, p.z); stars.rotation.y = t * 0.001;

  flames.visible = day < 0.4;
  if (flames.visible) { flames.userData.at.forEach(([x, y, z, s], i) => { const f = 1 + Math.sin(t * 11 + i) * 0.12 + Math.sin(t * 23 + i * 2) * 0.07; _o.position.set(x, y, z); _o.rotation.set(0, t * 2 + i, 0); _o.scale.set(s * f, s * f * (1 + Math.sin(t * 7 + i) * 0.14), s * f); _o.updateMatrix(); flames.setMatrixAt(i, _o.matrix); }); flames.instanceMatrix.needsUpdate = true; }

  const near = (s, r) => Math.hypot(p.x - s.x, p.z - s.z) < r;
  flies.visible = night > 0.1 && near(SPOTS.pond, 45);
  if (flies.visible) { const a = flies.geometry.attributes.position, b = flies.userData.base; for (let i = 0; i < a.count; i++) a.setXYZ(i, b[i * 3] + Math.sin(t * 0.7 + i) * 1.2, b[i * 3 + 1] + Math.sin(t * 1.3 + i * 2) * 0.35, b[i * 3 + 2] + Math.cos(t * 0.5 + i) * 1.2); a.needsUpdate = true; flies.material.opacity = night * (0.6 + Math.sin(t * 3) * 0.3); }
  bees.visible = day > 0.2 && fair && near(SPOTS.hives, 28);
  if (bees.visible) { const a = bees.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const w = 1.4 + i % 5 * 0.5, r = 0.7 + i % 4 * 0.35, x = SPOTS.hives.x - 4.8 + (i % 4) * 3.2, z = SPOTS.hives.z - 3 + (i % 2) * 4.5; a.setXYZ(i, x + Math.cos(t * w + i) * r, SPOTS.hives.h + 1 + Math.sin(t * 2.3 + i) * 0.5, z + Math.sin(t * w * 1.2 + i) * r); } a.needsUpdate = true; bees.material.opacity = 1; }
  const out = day > 0.25 && fair, place = (m, i) => { _o.scale.setScalar(out ? 1 : 0); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix); };
  flutter.userData.at.forEach(([cx, , cz, r], i) => { const a = t * (0.25 + i % 4 * 0.08) + i * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a * 1.3) * r; _o.position.set(x, terrainHeightAt(x, z) + 0.9 + Math.sin(t * 3 + i) * 0.3, z); _o.rotation.set(0, -a, Math.sin(t * 16 + i) * 0.7); place(flutter, i); });
  flutter.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < 9; i++) { const a = t * (0.13 + i * 0.004) + i * 0.16 + (i > 4 ? 3 : 0), r = 34 + i % 3 * 6; _o.position.set(Math.cos(a) * r, 24 + i % 4 * 1.6 + Math.sin(t * 0.5 + i) * 2, Math.sin(a) * r); _o.rotation.set(0, -a, Math.sin(t * 7 + i) * 0.35 * (Math.sin(t * 0.7 + i) > 0 ? 1 : 0.15)); place(birds, i); }
  birds.instanceMatrix.needsUpdate = true;
}
