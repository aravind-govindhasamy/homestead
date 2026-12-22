// Lamps are only positions. A small pool of real lights moves to the ones nearest the player, so any number costs the same.
import * as THREE from 'three';
const lamps = [], pool = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffc98a, 0, 9, 1.6); l.userData.lamp = null; return l; });
export const lampGroup = new THREE.Group(); lampGroup.add(...pool);
// when: 'night' or 'indoor' (always on, brighter at night); flicker for fire
export const addLamp = (x, y, z, { color = 0xffc98a, reach = 9, power = 9, when = 'night', flicker = false } = {}) => { const l = { x, y, z, color, reach, power, when, flicker }; lamps.push(l); return l; };
export function setLampCount(n) { pool.forEach((l, i) => { l.visible = i < n; }); }
export function updateLamps(dt, t, p, dayness) {
  const night = Math.max(0, Math.min(1, 1 - dayness * 4)), want = [];
  for (const l of lamps) {
    if (l.when === 'night' && night < 0.02) continue;
    const d = (l.x - p.x) ** 2 + ((l.y - p.y - 1.2) * 2.2) ** 2 + (l.z - p.z) ** 2;
    if (d < 32 * 32) want.push([d, l]);
  }
  want.sort((a, b) => a[0] - b[0]);
  const on = pool.filter(l => l.visible), top = want.slice(0, on.length).map(w => w[1]);
  for (const l of on) if (l.userData.lamp && !top.includes(l.userData.lamp)) { l.intensity -= dt * 30; if (l.intensity <= 0) { l.intensity = 0; l.userData.lamp = null; } }
  for (const lamp of top) if (!on.some(l => l.userData.lamp === lamp)) {
    const free = on.find(l => !l.userData.lamp); if (!free) break;
    free.userData.lamp = lamp; free.position.set(lamp.x, lamp.y, lamp.z); free.color.set(lamp.color); free.distance = lamp.reach;
  }
  for (const l of on) { const a = l.userData.lamp; if (!a || !top.includes(a)) continue;
    const goal = a.power * (a.when === 'indoor' ? 0.35 + 0.65 * night : night) * (a.flicker ? 1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23) * 0.07 : 1);
    l.intensity += (goal - l.intensity) * Math.min(1, dt * 6); }
}
