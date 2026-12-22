// Draws the Compact Duplex Lite that tools/bake-house.mjs exported: one file per floor.
import * as THREE from 'three';
import { SPOTS } from './terrain.js';
import { LOOKS } from './batch.js';
import { HOME_Y, home, inPlot, levelAt } from './collide.js';
import { addLamp } from './lamps.js';

const FIELDS = { col: [Uint8Array, 4], uv: [Float32Array, 2] };
const align = (buf, off, T, n) => off % T.BYTES_PER_ELEMENT ? new T(buf.slice(off, off + n * T.BYTES_PER_ELEMENT)) : new T(buf, off, n);

export async function readFloor(stream) {
  const buf = await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)).trim()), base = 4 + n;
  return { texs: head.texs, bins: head.bins.map(b => {
    const g = new THREE.BufferGeometry(), q = align(buf, base + b.pos, Uint16Array, b.nV * 4), p = new Float32Array(b.nV * 3), s = align(buf, base + b.nor, Int8Array, b.nV * 4), m = new Int8Array(b.nV * 3);
    for (let i = 0; i < b.nV; i++) for (let a = 0; a < 3; a++) { p[i * 3 + a] = q[i * 4 + a] / 65535 * b.size[a] + b.lo[a]; m[i * 3 + a] = s[i * 4 + a]; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(align(buf, base + b.col, FIELDS.col[0], b.nV * 4), 4, true));
    if (b.uv >= 0) g.setAttribute('uv', new THREE.BufferAttribute(align(buf, base + b.uv, Float32Array, b.nV * 2), 2));
    g.setIndex(new THREE.BufferAttribute(align(buf, base + b.idx, Uint32Array, b.nI), 1));
    return { part: b.part, kind: b.kind, geo: g };
  }) };
}

export const house = new THREE.Group();
house.position.set(SPOTS.home.x, HOME_Y, SPOTS.home.z);
const inside = [[], [], []];
let onLoad = () => {};
export const whenLoaded = f => { onLoad = f; };

const loader = new THREE.TextureLoader();
export async function loadHome(baseUrl, anisotropy = 1) {
  await Promise.all(home.levels.map(async (_, l) => {
    const r = await fetch(`${baseUrl}house/${l}.bin`);
    if (!r.ok) throw new Error(`house floor ${l}: HTTP ${r.status}`);
    const { bins, texs } = await readFloor(r.body);
    for (const b of bins) {
      let mat = LOOKS[b.kind];
      if (!mat) {
        const t = texs[b.kind.slice(3)], map = loader.load(t.url);
        map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
        if (t.repeat) map.repeat.fromArray(t.repeat);
        mat = new THREE.MeshLambertMaterial({ map, vertexColors: true });
      }
      const m = new THREE.Mesh(b.geo, mat);
      m.receiveShadow = true; m.castShadow = b.part !== 'in' && b.kind !== 'glass';
      m.matrixAutoUpdate = false; house.add(m);
      if (b.part === 'in') inside[l].push(m);
    }
    onLoad();
  }));
}

// Rooms are only drawn from close by, and only on floors that could be in view.
export function showRooms(x, z, y, lite) {
  const near = inPlot(x, z, lite ? 0 : 7), at = levelAt(y);
  inside.forEach((list, l) => { const on = near && Math.abs(l - at) <= (lite ? 0 : 1); if (list[0]?.visible !== on) list.forEach(m => { m.visible = on; }); });
}

// a lamp for every room, under its ceiling
for (const r of home.rooms) {
  const q = r.rects.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a));
  const y = r.annex || (r.outdoor && r.level === 0) ? 2.3 : home.levels[r.level].y + 2.4;
  addLamp(SPOTS.home.x + (q[0] + q[2]) / 2, HOME_Y + y, SPOTS.home.z + (q[1] + q[3]) / 2, { when: r.outdoor ? 'night' : 'indoor', reach: 9, power: 11 });
}
