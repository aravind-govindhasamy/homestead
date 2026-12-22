// Solid boxes and walkable tops for the player, the dog and the neighbours. No three.js here, so node tests can run it.
import { terrainHeightAt, SPOTS } from './terrain.js';
import home from './home-data.json' with { type: 'json' };

export const STEP_UP = 0.36, RADIUS = 0.22, CELL = 2;
const solidGrid = new Map(), topGrid = new Map();
const cells = function* (b) { for (let i = Math.floor((b[0] - 0.5) / CELL); i <= Math.floor((b[3] + 0.5) / CELL); i++) for (let k = Math.floor((b[2] - 0.5) / CELL); k <= Math.floor((b[5] + 0.5) / CELL); k++) yield i * 1000 + k; };
const put = (grid, b) => { for (const c of cells(b)) { if (!grid.has(c)) grid.set(c, []); grid.get(c).push(b); } };
const near = (grid, x, z) => grid.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) || [];
// boxes are [x0, y0, z0, x1, y1, z1] in world metres
export const addSolid = b => put(solidGrid, b);
export const addTop = b => put(topGrid, b);

// the Compact Duplex Lite, baked from its plan
export const HOME_Y = SPOTS.home.h + 0.12;
const shift = b => [b[0] + SPOTS.home.x, b[1] + HOME_Y, b[2] + SPOTS.home.z, b[3] + SPOTS.home.x, b[4] + HOME_Y, b[5] + SPOTS.home.z];
home.solids.flat().forEach(b => addSolid(shift(b)));
home.tops.flat().forEach(b => addTop(shift(b)));
addTop(shift([home.plot[0], 0, home.plot[1], home.plot[2], 0, home.plot[3]]));

// The highest surface you can stand on at x, z without climbing more than one step from referenceY.
export function groundAt(x, z, referenceY = terrainHeightAt(x, z) + 0.7) {
  let y = terrainHeightAt(x, z);
  for (const b of near(topGrid, x, z)) if (b[4] > y && b[4] <= referenceY + STEP_UP && x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5]) y = b[4];
  return y;
}

const blocks = (b, feet, height) => b[4] > feet + STEP_UP && b[1] < feet + height;
export function blocked(x, z, feet, r = RADIUS, height = 1.6) {
  return near(solidGrid, x, z).some(b => blocks(b, feet, height) && x > b[0] - r && x < b[3] + r && z > b[2] - r && z < b[5] + r);
}

// Move by dx, dz and slide along whatever is in the way. Short sub-steps, so a run can't jump a thin wall.
export function slide(p, dx, dz, feet, r = RADIUS, height = 1.6) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1)), fromStuck = blocked(p.x, p.z, feet, r, height);
  for (let i = 0; i < n; i++) {
    const x = p.x + dx / n, z = p.z + dz / n;
    if (!blocked(x, p.z, feet, r, height) || fromStuck) p.x = x;
    if (!blocked(p.x, z, feet, r, height) || fromStuck) p.z = z;
    feet = groundAt(p.x, p.z, feet);
  }
  return feet;
}

// How far a camera can back away from (x, y, z) before a wall or slab gets in the way.
export function clearDistance(x, y, z, dx, dy, dz, max) {
  for (let d = 0.2; d < max; d += 0.15) {
    const px = x + dx * d, py = y + dy * d, pz = z + dz * d;
    if (near(solidGrid, px, pz).some(b => px > b[0] - 0.12 && px < b[3] + 0.12 && pz > b[2] - 0.12 && pz < b[5] + 0.12 && py > b[1] - 0.1 && py < b[4] + 0.1)) return Math.max(0.2, d - 0.25);
    for (const b of near(topGrid, px, pz)) if (b[4] > HOME_Y + 2 && Math.abs(py - (b[4] - 0.15)) < 0.25 && px > b[0] && px < b[3] && pz > b[2] && pz < b[5]) return Math.max(0.2, d - 0.25);
  }
  return max;
}

// ---- the house's rooms ----
const inRect = (r, x, z, m = 0) => x >= r[0] - m && x <= r[2] + m && z >= r[1] - m && z <= r[3] + m;
export function levelAt(y) { let l = 0; home.levels.forEach((L, i) => { if (y - HOME_Y > L.y - 1) l = i; }); return l; }
export function roomAt(x, z, y) {
  const lx = x - SPOTS.home.x, lz = z - SPOTS.home.z;
  if (!inRect(home.plot, lx, lz)) return null;
  const l = levelAt(y);
  return home.rooms.find(r => r.level === l && r.rects.some(q => inRect(q, lx, lz))) || null;
}
export const inPlot = (x, z, m = 0) => inRect(home.plot, x - SPOTS.home.x, z - SPOTS.home.z, m);
export const inSmallHouse = (x, z) => Math.abs(x - SPOTS.house.x) < 6.5 && Math.abs(z - SPOTS.house.z) < 6.5;

// A free spot to stand in a room, the clearest one nearest its middle.
export function standIn(id) {
  const room = home.rooms.find(r => r.id === id), y = HOME_Y + (room.outdoor && room.level === 0 && !['sitout', 'thinnai', 'courtyard'].includes(id) ? 0 : home.levels[room.level].y);
  let best = null, score = -Infinity;
  for (const r of room.rects) for (let x = r[0] + 0.4; x < r[2] - 0.3; x += 0.25) for (let z = r[1] + 0.4; z < r[3] - 0.3; z += 0.25) {
    const wx = x + SPOTS.home.x, wz = z + SPOTS.home.z, g = groundAt(wx, wz, y + 0.1);
    if (Math.abs(g - y) > 0.4 || blocked(wx, wz, g)) continue;
    let open = 0; for (const c of [0.4, 0.8, 1.2]) if (!blocked(wx, wz, g, c)) open = c;
    const s = open * 3 - Math.hypot(x - (r[0] + r[2]) / 2, z - (r[1] + r[3]) / 2);
    if (s > score) { score = s; best = { x: wx, y: g, z: wz, room }; }
  }
  return best;
}
// The spot in a room with the best view of it: well back from the middle, with nothing in between.
export function viewOf(id) {
  const s = standIn(id), q = s.room.rects.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a));
  const cx = (q[0] + q[2]) / 2 + SPOTS.home.x, cz = (q[1] + q[3]) / 2 + SPOTS.home.z; let best = { ...s, yaw: Math.atan2(s.x - cx, s.z - cz) }, score = -1;
  for (let x = q[0] + 0.45; x < q[2] - 0.4; x += 0.25) for (let z = q[1] + 0.45; z < q[3] - 0.4; z += 0.25) {
    const wx = x + SPOTS.home.x, wz = z + SPOTS.home.z, y = groundAt(wx, wz, s.y + 0.1), d = Math.hypot(wx - cx, wz - cz);
    if (d < 0.8 || Math.abs(y - s.y) > 0.4 || blocked(wx, wz, y, 0.32)) continue;
    const a = Math.atan2(cx - wx, cz - wz), clear = t => Math.min(4, clearDistance(wx, y + 1.5, wz, Math.sin(a + t), 0, Math.cos(a + t), 4)), v = Math.min(d, 4) + clear(0) + clear(0.55) * 0.8 + clear(-0.55) * 0.8;
    if (v > score) { score = v; best = { ...s, x: wx, y, z: wz, yaw: Math.atan2(wx - cx, wz - cz) }; }
  }
  return best;
}
export { home };
