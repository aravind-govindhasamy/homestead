import * as THREE from 'three';
import { SIZE, SPOTS } from './terrain.js';
import { groundAt, slide, inPlot, inSmallHouse, roomAt } from './collide.js';
import { piece, fuse, LOOKS } from './batch.js';

const P = THREE;
const ball = (r, c, x, y, z, s = 1) => piece(new P.SphereGeometry(r, 14, 11), c, [x, y, z], [0, 0, 0], s);
const pill = (r, len, c, x, y, z) => piece(new P.CapsuleGeometry(r, len, 4, 10), c, [x, y, z]);

// Low-poly people. wear: 'saree', 'veshti' or 'trousers'. One mesh for the body and one for each limb.
export function createCharacter({ top, bottom, skin = 0x9a6644, hair = 0x1f1714, wear = 'trousers', trim = 0xf2c14e, hat }) {
  const g = new P.Group(), body = [
    piece(new P.CapsuleGeometry(0.25, 0.34, 6, 14), top, [0, 1.17, 0], [0, 0, 0], [1.08, 1, 0.8]),
    pill(0.085, 0.08, skin, 0, 1.55, 0), ball(0.23, skin, 0, 1.79, 0.01, [0.95, 1.05, 0.98]),
    piece(new P.SphereGeometry(0.245, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, [0, 1.83, -0.02], [-0.28, 0, 0]),
    ball(0.028, 0x1a1412, -0.085, 1.81, 0.215), ball(0.028, 0x1a1412, 0.085, 1.81, 0.215), ball(0.032, skin, 0, 1.755, 0.235),
    piece(new P.TorusGeometry(0.05, 0.011, 5, 8, Math.PI), 0x6b3428, [0, 1.71, 0.205], [0, 0, Math.PI]),
    ball(0.05, skin, -0.225, 1.79, 0), ball(0.05, skin, 0.225, 1.79, 0),
  ];
  if (wear === 'saree') body.push(piece(new P.CylinderGeometry(0.24, 0.36, 0.84, 16), bottom, [0, 0.54, 0]), piece(new P.CylinderGeometry(0.365, 0.37, 0.07, 16), trim, [0, 0.14, 0]),
    piece(new P.BoxGeometry(0.17, 0.86, 0.04), bottom, [0.02, 1.2, 0.2], [0.05, 0, 0.55]), piece(new P.BoxGeometry(0.2, 0.95, 0.04), bottom, [0.16, 1.02, -0.2], [-0.05, 0, 0]),
    ball(0.11, hair, 0, 1.76, -0.24), ball(0.05, 0xffffff, 0, 1.86, -0.27), ball(0.013, 0xb3202a, 0, 1.86, 0.235));
  if (wear === 'veshti') body.push(piece(new P.CylinderGeometry(0.25, 0.29, 0.62, 16), bottom, [0, 0.68, 0]), piece(new P.CylinderGeometry(0.293, 0.296, 0.05, 16), trim, [0, 0.4, 0]), piece(new P.BoxGeometry(0.36, 0.03, 0.02), hair, [0, 1.735, 0.225], [0, 0, 0], [0.4, 1, 1]));
  if (wear === 'trousers') body.push(piece(new P.CapsuleGeometry(0.22, 0.1, 5, 12), bottom, [0, 0.86, 0], [0, 0, 0], [1.1, 1, 0.85]));
  if (hat) body.push(piece(new P.CylinderGeometry(0.42, 0.44, 0.03, 18), hat, [0, 1.96, 0]), piece(new P.CylinderGeometry(0.19, 0.24, 0.17, 14), hat, [0, 2.05, 0]));
  const add = (geo, x = 0, y = 0) => { const m = new P.Mesh(geo, LOOKS.solid); m.position.set(x, y, 0); g.add(m); return m; };
  add(fuse(body));
  const leg = () => fuse(pill(0.1, 0.52, wear === 'trousers' ? bottom : skin, 0, -0.38, 0), piece(new P.CapsuleGeometry(0.075, 0.12, 4, 8), 0x4a3324, [0, -0.735, 0.06], [Math.PI / 2, 0, 0]));
  const arm = () => fuse(pill(0.085, 0.14, top, 0, -0.1, 0), pill(0.066, 0.34, skin, 0, -0.33, 0), ball(0.078, skin, 0, -0.56, 0));
  const legL = add(leg(), -0.13, 0.81), legR = add(leg(), 0.13, 0.81), armL = add(arm(), -0.31, 1.42), armR = add(arm(), 0.31, 1.42);
  g.scale.setScalar(0.86);
  return { group: g, legL, legR, armL, armR, phase: 0, stride: wear === 'trousers' ? 0.7 : 0.42 };
}

// swing limbs while moving, settle when idle
export function animateCharacter(ch, dt, speed) {
  const k = Math.min(1, dt * 12);
  ch.phase += dt * (3 + speed * 1.7) * (speed > 0.1 ? 1 : 0);
  const s = speed > 0.1 ? Math.sin(ch.phase) * ch.stride : 0;
  for (const [l, a] of [[ch.legL, s], [ch.legR, -s], [ch.armL, -s * 0.8], [ch.armR, s * 0.8]]) l.rotation.x += (a - l.rotation.x) * k;
}
export function turnTo(o, target, k) { let d = (target - o.heading) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; o.heading += d * Math.min(1, k); }

export const START = { x: SPOTS.home.x + 3.2, z: SPOTS.home.z + 26 };
export function createPlayer() {
  const ch = createCharacter({ top: 0x4169e1, bottom: 0x33415c, hair: 0x1c1512 });
  return { ...ch, ...START, y: groundAt(START.x, START.z), drawY: undefined, heading: Math.PI };
}

const BOUND = SIZE / 2 - 3;
export function updatePlayer(p, dt, input, camYaw) {
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
  const mx = fx * input.fwd - fz * input.side, mz = fz * input.fwd + fx * input.side, len = Math.hypot(mx, mz);
  let speed = 0;
  if (len > 0.05) {
    const room = inPlot(p.x, p.z) && roomAt(p.x, p.z, p.y);
    speed = (room && !(room.outdoor && room.level === 0) || inSmallHouse(p.x, p.z) ? (input.run ? 4.6 : 2.7) : (input.run ? 8.2 : 4)) * Math.min(1, len);
    p.y = slide(p, mx / len * speed * dt, mz / len * speed * dt, p.y);
    p.x = Math.max(-BOUND, Math.min(BOUND, p.x)); p.z = Math.max(-BOUND, Math.min(BOUND, p.z));
    turnTo(p, Math.atan2(mx, mz), dt * 12);
  }
  p.y = groundAt(p.x, p.z, p.y);
  settle(p, dt);
  animateCharacter(p, dt, speed);
  return speed;
}
// the drawn height eases, so stairs feel like a slope
export function settle(p, dt) {
  if (p.drawY === undefined || Math.abs(p.drawY - p.y) > 1.2) p.drawY = p.y;
  p.drawY += (p.y - p.drawY) * Math.min(1, dt * 14);
  p.group.position.set(p.x, p.drawY, p.z); p.group.rotation.y = p.heading ?? p.group.rotation.y;
}

// ---- soft round shadows under everything that moves, in one draw call ----
const disc = new P.CircleGeometry(1, 18); disc.rotateX(-Math.PI / 2);
disc.setAttribute('color', new P.Float32BufferAttribute(Array.from({ length: disc.attributes.position.count }, (_, i) => [0, 0, 0, i ? 0 : 0.55]).flat(), 4));
export const blobs = new P.InstancedMesh(disc, new P.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 32);
blobs.frustumCulled = false; blobs.count = 0;
const _m = new P.Matrix4(), _v = new P.Vector3(), _q = new P.Quaternion(), _s = new P.Vector3();
export function drawBlobs(list) {
  let n = 0;
  for (const [x, y, z, r] of list) if (n < 32) blobs.setMatrixAt(n++, _m.compose(_v.set(x, y + 0.03, z), _q, _s.set(r, 1, r)));
  blobs.count = n; blobs.instanceMatrix.needsUpdate = true;
}
