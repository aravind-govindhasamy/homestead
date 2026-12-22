import * as THREE from 'three';
import { SPOTS, terrainHeightAt } from './terrain.js';
import { piece, fuse, bar, LOOKS } from './batch.js';
import { addSolid, groundAt } from './collide.js';

// Cows, goats, cats and hens. Each is a fused body plus the few parts that move.
const pill = (r, l, c, p, rot = [0, 0, 0], s = 1) => piece(new THREE.CapsuleGeometry(r, l, 5, 12), c, p, rot, s);
const ball = (r, c, p, s = 1) => piece(new THREE.SphereGeometry(r, 12, 9), c, p, [0, 0, 0], s);
const cone = (r, l, c, p, rot = [0, 0, 0]) => piece(new THREE.ConeGeometry(r, l, 7), c, p, rot);
const FLAT = [Math.PI / 2, 0, 0], both = f => [-1, 1].map(f), four = (x, z, f) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(f);

// native humped cattle, with painted horns
const cow = (coat, dark, horn, s = 1) => ({ scale: s,
  body: [pill(0.42, 1.0, coat, [0, 1.12, 0], FLAT, [0.95, 1, 1.05]), ball(0.26, coat, [0, 1.6, 0.52], [0.8, 1, 1]), pill(0.2, 0.45, coat, [0, 1.38, 0.86], [0.75, 0, 0]), piece(new THREE.SphereGeometry(0.2, 10, 8), coat, [0, 0.98, 0.72], [0, 0, 0], [0.4, 1.4, 1.2]), ball(0.17, 0xe3a59c, [0, 0.74, -0.32], [1, 0.8, 1.2]),
    four(0.23, 0.5, ([x, z]) => fuse(pill(0.085, 0.62, coat, [x, 0.44, z]), piece(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 8), dark, [x, 0.06, z])))],
  head: { at: [0, 1.62, 1.08], geo: [pill(0.165, 0.24, coat, [0, 0, 0.12], [1.15, 0, 0]), ball(0.13, dark, [0, -0.13, 0.36], [1, 0.8, 0.9]), both(k => cone(0.045, 0.42, horn, [k * 0.17, 0.3, -0.02], [0.1, 0, -k * 0.42])), both(k => piece(new THREE.SphereGeometry(0.12, 8, 6), coat, [k * 0.25, 0.05, 0], [0, 0, k * 0.35], [1.2, 0.35, 0.7])), both(k => ball(0.032, 0x16110e, [k * 0.135, 0.06, 0.2])), piece(new THREE.TorusGeometry(0.2, 0.022, 5, 14), 0xe0455e, [0, -0.1, -0.12], [0.6, 0, 0]), ball(0.05, 0xf2c14e, [0, -0.32, -0.04])] },
  tail: { at: [0, 1.4, -0.86], geo: [pill(0.025, 0.62, coat, [0, -0.35, 0]), ball(0.07, dark, [0, -0.74, 0], [1, 1.6, 1])] } });
const goat = (coat, ear) => ({ scale: 0.95,
  body: [pill(0.2, 0.46, coat, [0, 0.62, 0], FLAT, [0.95, 1, 1.05]), pill(0.09, 0.2, coat, [0, 0.82, 0.38], [0.6, 0, 0]), four(0.11, 0.24, ([x, z]) => pill(0.04, 0.36, coat, [x, 0.24, z])), cone(0.05, 0.16, coat, [0, 0.8, -0.42], [-0.7, 0, 0])],
  head: { at: [0, 0.98, 0.5], geo: [pill(0.09, 0.14, coat, [0, 0, 0.06], [1.2, 0, 0]), both(k => cone(0.026, 0.2, 0x5b4a3c, [k * 0.05, 0.16, -0.05], [-0.5, 0, -k * 0.15])), both(k => piece(new THREE.SphereGeometry(0.07, 8, 6), ear, [k * 0.12, -0.03, 0], [0, 0, k * 1.0], [1.2, 0.35, 0.6])), cone(0.03, 0.12, ear, [0, -0.14, 0.16], [Math.PI, 0, 0]), both(k => ball(0.018, 0x16110e, [k * 0.08, 0.04, 0.12]))] } });
const cat = (coat, mark) => ({ scale: 1,
  body: [pill(0.085, 0.22, coat, [0, 0.2, 0], FLAT), four(0.05, 0.12, ([x, z]) => pill(0.022, 0.1, mark, [x, 0.08, z])), ball(0.092, coat, [0, 0.31, 0.21]), both(k => cone(0.03, 0.07, mark, [k * 0.05, 0.4, 0.2])), both(k => ball(0.014, 0x16110e, [k * 0.035, 0.33, 0.295])), ball(0.012, 0xe3868c, [0, 0.3, 0.305])],
  tail: { at: [0, 0.24, -0.18], geo: [pill(0.02, 0.24, mark, [0, 0.13, -0.03], [-0.25, 0, 0])] } });
const hen = (coat, tail, s) => ({ scale: s,
  body: [ball(0.14, coat, [0, 0.24, 0], [0.85, 0.9, 1.15]), pill(0.055, 0.1, coat, [0, 0.37, 0.12], [0.35, 0, 0]), ball(0.062, coat, [0, 0.45, 0.16]), cone(0.02, 0.06, 0xf0a02c, [0, 0.44, 0.24], FLAT), piece(new THREE.BoxGeometry(0.02, 0.06, 0.09), 0xd4242a, [0, 0.515, 0.15]), ball(0.02, 0xd4242a, [0, 0.39, 0.21]), both(k => ball(0.01, 0x16110e, [k * 0.045, 0.46, 0.195])), [-0.4, 0, 0.4].map(k => piece(new THREE.BoxGeometry(0.02, 0.2, 0.09), tail, [k * 0.08, 0.36, -0.17], [-0.6, 0, k])), both(k => piece(new THREE.CylinderGeometry(0.009, 0.009, 0.13, 4), 0xf0a02c, [k * 0.05, 0.065, 0]))] });

export const animals = [];
function spawn(kind, look, x, z, turn, group, extra = {}) {
  const g = new THREE.Group(), add = (list, at = [0, 0, 0]) => { const m = new THREE.Mesh(fuse(list.flat()), LOOKS.solid); m.position.set(...at); g.add(m); return m; };
  add(look.body);
  const a = { kind, g, x, z, turn, phase: animals.length * 1.9, r: look.body && { cow: 0.95, goat: 0.42, cat: 0.2, hen: 0.17 }[kind] * look.scale, ...extra };
  if (look.head) a.head = add(look.head.geo, look.head.at);
  if (look.tail) a.tail = add(look.tail.geo, look.tail.at);
  g.scale.setScalar(look.scale); g.position.set(x, groundAt(x, z), z); g.rotation.y = turn;
  group.add(g); animals.push(a);
  if (kind === 'cow') addSolid([x - 0.7, g.position.y, z - 0.7, x + 0.7, g.position.y + 1.4, z + 0.7]);
  return a;
}

export const COOP = { x: SPOTS.farm.x + 5, z: SPOTS.farm.z + 11.5 };
export function createAnimals() {
  const g = new THREE.Group(), parts = [], P = SPOTS.pasture, h = terrainHeightAt, wood = 0x7a5535; animals.length = 0;
  const post = (x, z, hgt, r = 0.07) => parts.push(piece(new THREE.CylinderGeometry(r, r * 1.15, hgt + 0.3, 7), wood, [x, h(x, z) + hgt / 2 - 0.15, z]));
  // split-rail ring, open to the lane on the east
  const R = 13.4, N = 26, pt = i => { const a = (i + 0.5) / N * Math.PI * 2, x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R; return [x, h(x, z), z]; };
  for (let i = 0; i < N; i++) { const a = pt(i), b = pt(i + 1); post(a[0], a[2], 1.15); if (i === N - 1) continue; for (const y of [0.45, 0.9]) parts.push(bar([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], 0.04, 0x8a6240));
    for (let k = 0; k <= 5; k++) { const x = a[0] + (b[0] - a[0]) * k / 5, z = a[2] + (b[2] - a[2]) * k / 5; addSolid([x - 0.3, -3, z - 0.3, x + 0.3, a[1] + 1.2, z + 0.3]); } }
  // cow shed under a palm-thatch roof
  const sx = P.x - 4, sz = P.z - 5.5, sy = h(sx, sz), W = 4.2, D = 2.4;
  for (const x of [-W, 0, W]) for (const z of [-D, D]) { post(sx + x, sz + z, 2.3, 0.1); addSolid([sx + x - 0.12, sy - 1, sz + z - 0.12, sx + x + 0.12, sy + 2.3, sz + z + 0.12]); }
  const slope = Math.atan2(1.5, D + 0.8), L = Math.hypot(1.5, D + 0.8);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const t = (k + 0.5) / 5; parts.push(piece(new THREE.BoxGeometry(W * 2 + 1.2 + k % 2 * 0.12, 0.1, L / 5 + 0.22), k % 2 ? 0xb8955a : 0xa7844c, [sx, sy + 2.2 + 1.5 * (1 - t) + 0.08 * (5 - k) / 5, sz + s * (D + 0.8) * t], [s * slope, 0, 0])); }
  parts.push(bar([sx - W - 0.7, sy + 3.8, sz], [sx + W + 0.7, sy + 3.8, sz], 0.13, 0x8f6f3f, 7), piece(new THREE.BoxGeometry(W * 2, 0.45, 0.6), 0xb8573a, [sx, sy + 0.25, sz - D + 0.1]), piece(new THREE.BoxGeometry(W * 2 - 0.2, 0.06, 0.45), 0xd9b56a, [sx, sy + 0.47, sz - D + 0.1]));
  addSolid([sx - W, sy, sz - D - 0.2, sx + W, sy + 0.5, sz - D + 0.4]);
  // straw stack and water trough
  const hx = P.x + 5.5, hz = P.z - 7, hy = h(hx, hz);
  parts.push(piece(new THREE.CylinderGeometry(1.5, 1.7, 1.7, 14), 0xdcb65c, [hx, hy + 0.8, hz]), piece(new THREE.ConeGeometry(1.75, 1.5, 14), 0xcfa64c, [hx, hy + 2.35, hz]), piece(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 5), wood, [hx, hy + 3.2, hz])); addSolid([hx - 1.4, hy - 1, hz - 1.4, hx + 1.4, hy + 3, hz + 1.4]);
  const tx = P.x + 2.5, tz = P.z + 5.5, ty = h(tx, tz); parts.push(piece(new THREE.BoxGeometry(2.4, 0.6, 0.9), 0xc4b8a5, [tx, ty + 0.25, tz]), piece(new THREE.BoxGeometry(2.1, 0.02, 0.6), 0x4b9db8, [tx, ty + 0.555, tz])); addSolid([tx - 1.2, ty - 1, tz - 0.45, tx + 1.2, ty + 0.56, tz + 0.45]);
  // hen house on legs
  const { x: cx, z: cz } = COOP, cy = h(cx, cz);
  parts.push(piece(new THREE.BoxGeometry(2.4, 1.2, 1.7), 0xa9784a, [cx, cy + 1.05, cz]), ...four(1.05, 0.7, ([x, z]) => piece(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 6), wood, [cx + x, cy + 0.25, cz + z])), piece(new THREE.BoxGeometry(0.5, 0.6, 0.03), 0x2a1c12, [cx, cy + 0.85, cz + 0.86]), piece(new THREE.BoxGeometry(0.45, 0.05, 1.2), wood, [cx, cy + 0.28, cz + 1.35], [0.5, 0, 0]),
    ...both(s => piece(new THREE.BoxGeometry(2.9, 0.08, 1.25), 0xb3472e, [cx, cy + 1.95, cz + s * 0.52], [s * 0.55, 0, 0])), piece(new THREE.BoxGeometry(0.8, 0.35, 0.5), 0xc79a63, [cx + 1.5, cy + 0.75, cz]), ...[-0.2, 0, 0.2].map(e => ball(0.055, 0xf7ecd2, [cx + 1.5 + e, cy + 0.96, cz], [0.85, 1.1, 0.85])));
  addSolid([cx - 1.2, cy - 1, cz - 0.85, cx + 1.8, cy + 1.6, cz + 0.85]);
  const still = new THREE.Mesh(fuse(parts), LOOKS.solid); still.castShadow = still.receiveShadow = true; g.add(still);

  spawn('cow', cow(0xf1ebe0, 0x4a3c34, 0x4169e1), P.x - 2.5, P.z + 1, 0.6, g, { name: 'Lakshmi' });
  spawn('cow', cow(0xa5673c, 0x3a2418, 0xe0455e, 0.95), P.x + 4, P.z - 1.5, -1.2, g, { name: 'Gomathi' });
  spawn('goat', goat(0x5b3b28, 0x3a2418), P.x - 7, P.z + 5, 0.4, g, { roam: 1 }); spawn('goat', goat(0xe9e0d2, 0xb08a66), P.x - 4.5, P.z + 7.2, 2, g, { roam: 1 });
  spawn('cat', cat(0xd98b3f, 0xb5682a), 2.9, 7.9, 0.4, g); spawn('cat', cat(0xf3efe8, 0x5a4a40), SPOTS.home.x - 1.2, SPOTS.home.z + 0.9, -0.5, g);
  const flock = [[0xa85a2a, 0x3a2418, 1], [0xefe3cf, 0xcab89a, 1], [0x8a4a26, 0x2a1c12, 1], [0xc98a4a, 0x6a3c20, 0.95], [0x9c3f1f, 0x1f4a3f, 1.3], [0xf7d768, 0xf7d768, 0.45], [0xf7d768, 0xf7d768, 0.45], [0xf7d768, 0xf7d768, 0.45]];
  flock.forEach(([c, t, s], i) => spawn('hen', hen(c, t, s), COOP.x - 2.5 + (i * 1.7) % 5.5, COOP.z + 2 + (i * 1.3) % 2.8, i, g, { roam: s < 0.6 ? 0.5 : 0.9 }));
  return g;
}

export function updateAnimals(dt, t, p) {
  for (const a of animals) {
    if (Math.abs(a.x - p.x) > 55 || Math.abs(a.z - p.z) > 55) continue;
    const w = t + a.phase;
    if (a.head) a.head.rotation.set(0.2 + Math.sin(w * 0.35) * 0.3, Math.sin(w * 0.6) * 0.25, 0);
    if (a.tail) a.tail.rotation.set(a.kind === 'cat' ? Math.sin(w * 1.5) * 0.25 : 0.12, 0, Math.sin(w * 2.2) * 0.35);
    if (a.roam) {   // wander round a small loop, pausing to peck or graze
      const walk = Math.sin(w * 0.5) > -0.2;
      if (walk) { a.go = (a.go || 0) + dt * (a.kind === 'hen' ? 0.55 : 0.3); const x = a.x + Math.cos(a.go) * a.roam, z = a.z + Math.sin(a.go * 1.0) * a.roam; a.g.position.set(x, groundAt(x, z) + Math.abs(Math.sin(w * 9)) * 0.02, z); a.g.rotation.set(0, -a.go, 0, 'YXZ'); }
      else a.g.rotation.x = a.kind === 'hen' && Math.sin(w * 7) > 0 ? 0.5 : 0;
    }
  }
}
