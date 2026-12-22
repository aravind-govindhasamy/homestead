import * as THREE from 'three';
import { groundAt, slide } from './collide.js';
import { piece, fuse, LOOKS } from './batch.js';
import { turnTo } from './player.js';

// Biscuit: follows the player, wags constantly, sits when you stand still
export function createDog() {
  const g = new THREE.Group(), fur = 0xc08a52, dark = 0x7c5836;
  const add = (geo, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, LOOKS.solid); m.position.set(x, y, z); g.add(m); return m; };
  add(fuse(piece(new THREE.CapsuleGeometry(0.15, 0.4, 5, 12), fur, [0, 0.42, 0], [Math.PI / 2, 0, 0]), piece(new THREE.CapsuleGeometry(0.1, 0.12, 4, 8), fur, [0, 0.55, 0.3], [0.7, 0, 0]),
    piece(new THREE.SphereGeometry(0.14, 12, 9), fur, [0, 0.67, 0.39]), piece(new THREE.CapsuleGeometry(0.06, 0.08, 4, 8), dark, [0, 0.63, 0.54], [Math.PI / 2, 0, 0]), piece(new THREE.SphereGeometry(0.026, 6, 5), 0x16110e, [0, 0.65, 0.635]),
    [-1, 1].map(s => piece(new THREE.ConeGeometry(0.055, 0.15, 5), dark, [s * 0.09, 0.82, 0.36], [0, 0, -s * 0.2])), [-1, 1].map(s => piece(new THREE.SphereGeometry(0.02, 6, 5), 0x16110e, [s * 0.06, 0.7, 0.515])),
    piece(new THREE.TorusGeometry(0.115, 0.018, 5, 12), 0x4169e1, [0, 0.56, 0.31], [1.0, 0, 0])));
  const tail = add(piece(new THREE.CapsuleGeometry(0.03, 0.24, 4, 6), dark, [0, 0.15, 0]), 0, 0.5, -0.33); tail.rotation.x = -0.7;
  const pair = pts => fuse(pts.map(([x, z]) => piece(new THREE.CapsuleGeometry(0.042, 0.25, 3, 7), fur, [x, -0.16, z])));
  const front = add(pair([[-0.09, 0], [0.09, 0]]), 0, 0.36, 0.2), back = add(pair([[-0.09, 0], [0.09, 0]]), 0, 0.36, -0.2);
  return { group: g, tail, front, back, x: 0, z: 0, y: undefined, heading: 0, phase: 0, idle: 0 };
}

export function updateDog(dog, dt, p, t) {
  const s = Math.sin(p.heading), c = Math.cos(p.heading), hx = p.x - s * 1.1 + c * 0.8, hz = p.z - c * 1.1 - s * 0.8;
  let dx = hx - dog.x, dz = hz - dog.z, dist = Math.hypot(dx, dz), speed = 0;
  // left behind, or on another floor: catch up out of sight
  if (dog.y === undefined || Math.hypot(p.x - dog.x, p.z - dog.z) > 12 || Math.abs(p.y - dog.y) > 1.5 && (dog.lost = (dog.lost || 0) + dt) > 1.5) { dog.x = p.x; dog.z = p.z; dog.y = p.y; dog.lost = 0; dist = 0; }
  if (Math.abs(p.y - dog.y) <= 1.5) dog.lost = 0;
  if (dist > (dog.idle > 0.3 ? 0.9 : 0.35)) {
    speed = Math.min(9, dist * 2.6);
    dog.y = slide(dog, dx / dist * speed * dt, dz / dist * speed * dt, dog.y, 0.16, 0.7);
    turnTo(dog, Math.atan2(dx, dz), dt * 10); dog.idle = 0;
  } else dog.idle += dt;
  dog.y = groundAt(dog.x, dog.z, dog.y);
  const sit = dog.idle > 2 ? 1 : 0; dog.sit = (dog.sit || 0) + (sit - (dog.sit || 0)) * Math.min(1, dt * 6);
  dog.drawY = dog.drawY === undefined || Math.abs(dog.drawY - dog.y) > 1 ? dog.y : dog.drawY + (dog.y - dog.drawY) * Math.min(1, dt * 14);
  dog.group.position.set(dog.x, dog.drawY - dog.sit * 0.05, dog.z); dog.group.rotation.set(-0.38 * dog.sit, dog.heading, 0, 'YXZ');
  dog.tail.rotation.z = Math.sin(t * (speed > 0.5 ? 15 : 8)) * 0.6;
  dog.phase += dt * speed * 3.2;
  const a = speed > 0.3 ? Math.sin(dog.phase) * 0.7 : 0; dog.front.rotation.x = a + dog.sit * 0.38; dog.back.rotation.x = -a - dog.sit * 0.9;
}
