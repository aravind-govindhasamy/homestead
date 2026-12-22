// Routes for the neighbours: one flood fill per destination over a 1 m grid, then walk downhill.
import { SIZE, SPOTS, terrainHeightAt, WATER_LEVEL } from './terrain.js';
import { inPlot, blocked } from './collide.js';
import { BRIDGES, onBridge } from './terrain.js';

const N = SIZE, at = v => Math.max(0, Math.min(N - 1, Math.floor(v + SIZE / 2)));
let open = null;
function grid() {
  if (open) return open;
  open = new Uint8Array(N * N);
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
    const x = i - SIZE / 2 + 0.5, z = k - SIZE / 2 + 0.5, h = terrainHeightAt(x, z);
    open[k * N + i] = !inPlot(x, z, 1) && (h > WATER_LEVEL + 0.1 || onBridge(x, z)) && !blocked(x, z, h, 0.45) ? 1 : 0;
  }
  return open;
}
const fields = new Map();
export function field(name, tx, tz) {
  if (fields.has(name)) return fields.get(name);
  const g = grid(), d = new Float32Array(N * N).fill(Infinity), q = [at(tz) * N + at(tx)];
  d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = c % N;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, n = c + di + dk * N;
      if (ni < 0 || ni >= N || n < 0 || n >= N * N || !g[n] || d[n] < Infinity) continue;
      d[n] = d[c] + 1; q.push(n);
    }
  }
  fields.set(name, d);
  return d;
}
// direction [dx, dz] from x, z towards the field's target; straight ahead when close
export function steer(d, x, z, tx, tz) {
  const far = Math.hypot(tx - x, tz - z);
  if (far < 1.6) return [(tx - x) / (far || 1), (tz - z) / (far || 1)];
  const i = at(x), k = at(z); let best = Infinity, bi = i, bk = k;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const ni = i + a, nk = k + b;
    if (ni < 0 || nk < 0 || ni >= N || nk >= N) continue;
    if (a && b && (d[k * N + ni] === Infinity || d[nk * N + i] === Infinity)) continue;   // no cutting corners
    const v = d[nk * N + ni] + (a && b ? 0.41 : 0);
    if (v < best) { best = v; bi = ni; bk = nk; }
  }
  if (best === Infinity) return [(tx - x) / far, (tz - z) / far];
  const dx = bi - SIZE / 2 + 0.5 - x, dz = bk - SIZE / 2 + 0.5 - z, l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}
