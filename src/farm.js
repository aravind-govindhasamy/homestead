import * as THREE from 'three';
import { SPOTS, terrainHeightAt } from './terrain.js';
import { piece, fuse, bar, LOOKS } from './batch.js';
import { swayMaterial, plantMany, MODELS } from './plants.js';
import { addSolid } from './collide.js';

// plantable beds: plant, wait, harvest
export const GROW_TIME = 25; // seconds to full growth
export const plots = [];     // {x, y, z, state: 0 empty | 1 growing | 2 ready, t, crop}

const ball = (r, c, x, y, z, s = 1) => piece(new THREE.IcosahedronGeometry(r, 1), c, [x, y, z], [0, 0, 0], s);
const bush = (c1, c2, h = 0.42) => [ball(0.2, c1, 0, h, 0), ball(0.15, c2, 0.13, h * 0.72, 0.08), ball(0.15, c2, -0.12, h * 0.75, -0.07), piece(new THREE.CylinderGeometry(0.02, 0.03, h, 5), 0x6d8a3a, [0, h / 2, 0])];
const around = (n, r, f) => Array.from({ length: n }, (_, i) => f(Math.cos(i / n * 6.283 + 0.4) * r, Math.sin(i / n * 6.283 + 0.4) * r, i));
const leaves = (n, len, w, c) => around(n, 0, (_, __, i) => piece(new THREE.SphereGeometry(1, 6, 4), c[i % c.length], [Math.cos(i / n * 6.283) * len * 0.35, len * 0.55, Math.sin(i / n * 6.283) * len * 0.35], [0, -i / n * 6.283, -0.95], [len * 0.55, 0.012, w]));
// plant: how it looks growing; fruit: what is added when it is ripe
export const CROPS = [
  { name: 'paddy', emoji: '🌾', plant: () => MODELS.paddy(), fruit: () => fuse(around(6, 0.16, (x, z, i) => piece(new THREE.CapsuleGeometry(0.018, 0.13, 3, 5), 0xe0b13c, [x, 0.44 - (i % 2) * 0.05, z], [z * 4, 0, -x * 4]))) },
  { name: 'tomato', emoji: '🍅', plant: () => fuse(bush(0x4c8a35, 0x5f9d40)), fruit: () => fuse(around(6, 0.2, (x, z, i) => ball(0.06, i % 3 ? 0xd8392b : 0xee7a33, x, 0.25 + (i % 3) * 0.09, z))) },
  { name: 'brinjal', emoji: '🍆', plant: () => fuse(bush(0x55803f, 0x6a9550)), fruit: () => fuse(around(4, 0.21, (x, z) => ball(0.06, 0x5b2a7a, x, 0.24, z, [1, 1.7, 1]))) },
  { name: 'chilli', emoji: '🌶️', plant: () => fuse(bush(0x3f8a33, 0x54a040, 0.36)), fruit: () => fuse(around(9, 0.2, (x, z, i) => piece(new THREE.ConeGeometry(0.02, 0.13, 5), i % 4 ? 0xd4242a : 0x5fae3a, [x, 0.22 + (i % 3) * 0.06, z], [Math.PI, 0, 0]))) },
  { name: 'turmeric', emoji: '🫚', plant: () => fuse(leaves(6, 0.62, 0.09, [0x5fa53d, 0x74b84b])), fruit: () => fuse(around(4, 0.1, (x, z) => ball(0.055, 0xe39a22, x, 0.05, z, [1.5, 0.8, 1])), ball(0.07, 0xf3e3c0, 0, 0.36, 0, [0.8, 1.8, 0.8])) },
  { name: 'marigold', emoji: '🌼', plant: () => fuse(bush(0x4f8c3b, 0x609f47, 0.3)), fruit: () => fuse(around(7, 0.17, (x, z, i) => ball(0.075, i % 2 ? 0xf59a1b : 0xf7c22c, x, 0.42 + (i % 3) * 0.04, z, [1, 0.7, 1]))) },
  { name: "lady's finger", emoji: '🌿', plant: () => fuse(piece(new THREE.CylinderGeometry(0.02, 0.03, 0.7, 5), 0x7d9a45, [0, 0.35, 0]), leaves(5, 0.5, 0.12, [0x4e9338, 0x64a746])), fruit: () => fuse(around(5, 0.09, (x, z, i) => piece(new THREE.ConeGeometry(0.022, 0.16, 6), 0x86bf4c, [x, 0.45 + (i % 3) * 0.08, z]))) },
];
const BED = 2.4, STEP = [-0.75, 0, 0.75];
const spots = STEP.flatMap(x => STEP.map(z => [x, z]));
const layers = [];   // per crop: [growing plants, ripe produce]
const _d = new THREE.Object3D();

// put bed i's state on screen
export function showPlot(i) {
  const p = plots[i];
  layers.forEach((pair, c) => pair.forEach((mesh, ripe) => {
    const on = p.state && p.crop === c && (!ripe || p.state === 2);
    _d.scale.setScalar(on ? (p.state === 2 ? 1 : 0.18 + 0.82 * Math.min(1, p.t / GROW_TIME)) : 0);
    spots.forEach(([x, z], k) => { _d.position.set(p.x + x, p.y + 0.14, p.z + z); _d.rotation.y = i * 1.3 + k * 2.1; _d.updateMatrix(); mesh.setMatrixAt(i * 9 + k, _d.matrix); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = plots.some(q => q.state && q.crop === c && (!ripe || q.state === 2));
  }));
  p.shown = p.t;
}

let rotor;
export function createFarm() {
  const g = new THREE.Group(), F = SPOTS.farm, parts = [], y0 = (x, z) => terrainHeightAt(x, z);
  plots.length = layers.length = 0;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) plots.push({ x: F.x - 7.5 + c * 3, z: F.z - 5 + r * 3.2, y: y0(F.x - 7.5 + c * 3, F.z - 5 + r * 3.2), state: 0, t: 0, crop: 0 });
  for (const p of plots) { parts.push(piece(new THREE.BoxGeometry(BED, 0.3, BED), 0x74493a, [p.x, p.y, p.z])); for (const x of STEP) parts.push(piece(new THREE.CylinderGeometry(0.2, 0.26, BED - 0.15, 6), 0x8a5a45, [p.x + x, p.y + 0.1, p.z], [Math.PI / 2, 0, 0], [1, 1, 0.45])); }
  for (const c of CROPS) {
    const pair = [c.plant(), c.fruit()].map((geo, ripe) => { const m = new THREE.InstancedMesh(geo, swayMaterial(ripe ? 0 : 0.12), plots.length * 9); m.frustumCulled = false; m.receiveShadow = true; g.add(m); return m; });
    layers.push(pair);
  }
  plots.forEach((_, i) => showPlot(i));

  // fence, open on the east side where the lane comes in
  const W = [F.x - 10, F.x + 9.6], D = [F.z - 7.4, F.z + 7], wood = 0x8a6240, posts = [], rail = (x0, z0, x1, z1) => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.2), a = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i <= n; i++) posts.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]);
    for (let i = 0; i < n; i++) { const xa = x0 + (x1 - x0) * i / n, za = z0 + (z1 - z0) * i / n, xb = x0 + (x1 - x0) * (i + 1) / n, zb = z0 + (z1 - z0) * (i + 1) / n, ya = y0(xa, za), yb = y0(xb, zb);
      for (const h of [0.45, 0.85]) parts.push(bar([xa, ya + h, za], [xb, yb + h, zb], 0.035, wood)); }
    addSolid([Math.min(x0, x1) - 0.06, -3, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, 1.6, Math.max(z0, z1) + 0.06]);
  };
  rail(W[0], D[0], W[1], D[0]); rail(W[0], D[1], W[1], D[1]); rail(W[0], D[0], W[0], D[1]); rail(W[1], D[0], W[1], F.z - 5.4); rail(W[1], F.z - 2, W[1], D[1]);
  for (const [x, z] of posts) parts.push(piece(new THREE.CylinderGeometry(0.06, 0.075, 1.15, 6), 0x755034, [x, y0(x, z) + 0.5, z]));

  // mango trees
  const trees = [[-14, -6, 1], [-14, 2, 1.15], [-14, 10, 0.95], [-18.5, -2, 1.1], [-18.5, 6, 1.2]].map(([x, z, s], i) => [F.x + x, y0(F.x + x, F.z + z), F.z + z, s, i * 1.7]);
  g.add(plantMany('mango', trees, { bend: 0.0015 }));
  for (const [x, y, z] of trees) addSolid([x - 0.3, y, z - 0.3, x + 0.3, y + 3, z + 0.3]);

  // open well with a pulley
  const wx = F.x + 6.5, wz = F.z - 11, wy = y0(wx, wz);
  parts.push(piece(new THREE.CylinderGeometry(1.15, 1.2, 0.95, 18, 1, true), 0xd9cdb8, [wx, wy + 0.4, wz]), piece(new THREE.CylinderGeometry(0.95, 0.95, 0.95, 18, 1, true).scale(-1, 1, 1), 0x9a8f7e, [wx, wy + 0.4, wz]), piece(new THREE.RingGeometry(0.95, 1.15, 18), 0xb8573a, [wx, wy + 0.88, wz], [-Math.PI / 2, 0, 0]), piece(new THREE.CircleGeometry(0.95, 18), 0x1f4a5a, [wx, wy + 0.2, wz], [-Math.PI / 2, 0, 0]),
    ...[-1.05, 1.05].map(s => piece(new THREE.CylinderGeometry(0.07, 0.09, 2.3, 6), 0x755034, [wx + s, wy + 1.2, wz])), piece(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), 0x755034, [wx, wy + 2.3, wz], [0, 0, Math.PI / 2]), piece(new THREE.TorusGeometry(0.17, 0.035, 6, 14), 0x4b5563, [wx, wy + 2.08, wz]), piece(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), 0xcbb98f, [wx + 0.17, wy + 1.6, wz]), piece(new THREE.CylinderGeometry(0.14, 0.1, 0.22, 10), 0xb9c0c8, [wx + 0.17, wy + 1.05, wz]));
  addSolid([wx - 1.2, wy - 1, wz - 1.2, wx + 1.2, wy + 1.1, wz + 1.2]);

  // wind pump on a steel lattice
  const px = F.x + 12.5, pz = F.z + 7.5, py = y0(px, pz), H = 8, steel = 0x9aa5b1, foot = 1.1;
  const strut = (a, b, r = 0.035) => parts.push(bar(a, b, r, steel));
  const leg = (s, t) => [px + s[0] * foot * (1 - t * 0.86), py + H * t, pz + s[1] * foot * (1 - t * 0.86)], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  C.forEach((s, i) => { const n = C[(i + 1) % 4]; strut(leg(s, 0), leg(s, 1), 0.05); for (let k = 0; k < 4; k++) { strut(leg(s, k / 4), leg(n, (k + 1) / 4), 0.022); strut(leg(s, (k + 1) / 4), leg(n, (k + 1) / 4), 0.022); } });
  parts.push(piece(new THREE.BoxGeometry(0.08, 0.7, 1.1), 0x4169e1, [px, py + H + 0.1, pz - 1.3]), piece(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6), steel, [px, py + H + 0.1, pz - 0.2], [Math.PI / 2, 0, 0]));
  addSolid([px - foot, py - 1, pz - foot, px + foot, py + 2, pz + foot]);
  rotor = new THREE.Mesh(fuse(piece(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 10), 0x6b7280, [0, 0, 0], [Math.PI / 2, 0, 0]), Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.283; return piece(new THREE.BoxGeometry(0.24, 1.15, 0.015).rotateY(0.45), i % 2 ? 0xdfe5ea : 0xc7d0d8, [Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0], [0, 0, -a]); })), LOOKS.double);
  rotor.position.set(px, py + H + 0.1, pz + 0.8); g.add(rotor);

  // scarecrow
  const sx = F.x + 8.4, sz = F.z + 5.8, sy = y0(sx, sz);
  parts.push(piece(new THREE.CylinderGeometry(0.04, 0.05, 2, 6), 0x755034, [sx, sy + 1, sz]), piece(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), 0x755034, [sx, sy + 1.45, sz], [0, 0, Math.PI / 2]), piece(new THREE.CylinderGeometry(0.2, 0.34, 0.8, 8), 0xf4f1e6, [sx, sy + 1.2, sz]), piece(new THREE.SphereGeometry(0.2, 12, 9), 0x3a2a22, [sx, sy + 1.9, sz], [0, 0, 0], [1, 1.1, 1]),
    ...[-0.08, 0.08].map(e => piece(new THREE.SphereGeometry(0.045, 6, 5), 0xffffff, [sx + e, sy + 1.93, sz + 0.17])), piece(new THREE.ConeGeometry(0.4, 0.28, 12), 0xd9b56a, [sx, sy + 2.17, sz]));
  const still = new THREE.Mesh(fuse(parts), LOOKS.double);
  still.castShadow = still.receiveShadow = true;
  g.add(still);
  return g;
}

export function updateFarm(dt) {
  if (rotor) rotor.rotation.z -= dt * 1.4;
  plots.forEach((p, i) => {
    if (p.state !== 1) return;
    p.t += dt;
    if (p.t >= GROW_TIME) { p.state = 2; showPlot(i); } else if (Math.abs(p.t - (p.shown ?? -9)) > GROW_TIME / 40) showPlot(i);
  });
}

export function nearestPlot(x, z, reach = 1.9) {
  let best = -1, d0 = reach;
  plots.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < d0) { d0 = d; best = i; } });
  return best;
}
export function plant(i, crop) { Object.assign(plots[i], { state: 1, t: 0, crop }); showPlot(i); return CROPS[crop]; }
export function harvest(i) { const c = CROPS[plots[i].crop]; Object.assign(plots[i], { state: 0, t: 0 }); showPlot(i); return c; }
