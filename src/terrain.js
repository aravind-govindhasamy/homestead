import * as THREE from 'three';

// ponytail: inline value noise, no noise library; swap for simplex if terrain gets boring
export const SIZE = 140, SEGS = 160;
export const WATER_LEVEL = -0.75;

// areas flattened into the terrain so the houses, farm, pasture, pond and forest hives sit naturally
export const SPOTS = {
  house: { x: 0, z: 0, r: 11, h: 0.3 },
  home: { x: 34, z: 0, r: 27, h: 0.1 },   // Compact Duplex Lite and its whole plot, 31 × 43 m
  farm: { x: -24, z: 22, r: 18, h: 0.4 },
  pasture: { x: -36, z: -10, r: 16, h: 0.3 },
  pond: { x: -15, z: -25, r: 9, h: -2.2 },
  hives: { x: 44, z: -46, r: 14, h: 0.6 },
};


function noise2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = noise2(xi, yi), b = noise2(xi + 1, yi), c = noise2(xi, yi + 1), d = noise2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth = (a, b, t) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export function riverCenterX(z) {
  return -14.5 + 7.5 * smooth(5, 19, z) + Math.sin(z * 0.11);   // west of the neighbours' house, then east of the farm
}

function baseHeight(x, z) {
  let h = valueNoise(x * 0.025 + 10, z * 0.025 + 10) * 7 + valueNoise(x * 0.09, z * 0.09) * 1.6 - 3.2;
  
  if (h < 0.3) h = 0.3 + (h - 0.3) * 0.08;   // no dry hollows below the water line
  h += (0.3 - h) * smooth(54, 68, Math.max(Math.abs(x), Math.abs(z)));   // level with the plain outside the map

  // Flatten for standard circular pads
  for (const [name, s] of Object.entries(SPOTS)) {
    if (name === 'home') continue; // Handled with rectangular box below
    const w = smooth(1, 0.45, Math.hypot(x - s.x, z - s.z) / s.r);
    h = h + (s.h - h) * w;
  }

  // the home plot is dead flat out to 2.5 m past its compound wall, then eases into the land
  const past = Math.max(Math.abs(x - SPOTS.home.x) - 18.2, Math.abs(z - SPOTS.home.z) - 23.8);
  if (past < 7) h = h + (SPOTS.home.h - h) * smooth(7, 0, past);


  // Carve winding river bed
  const rx = riverCenterX(z);
  const distToRiver = Math.abs(x - rx);
  if (distToRiver < 5) h = Math.min(h, -0.6 - (1 - (distToRiver / 5) ** 2) * 1.12);
  else if (distToRiver < 8) h = Math.min(h, -0.6 + (h + 0.6) * smooth(5, 8, distToRiver));   // sloping banks

  return h;
}


export const terrainGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
terrainGeo.rotateX(-Math.PI / 2);
export const pos = terrainGeo.attributes.position;
for (let i = 0; i < pos.count; i++) pos.setY(i, baseHeight(pos.getX(i), pos.getZ(i)));
terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));

export const BRIDGES = [18, -12];
export const onBridge = (x, z) => BRIDGES.some(b => Math.abs(z - b) < 1.2 && Math.abs(x - riverCenterX(b)) < 5.2);

// red-earth lanes between the places people walk to, painted into the ground
export const LANES = [
  [[37.2, 23], [37, 27], [24, 28], [12, 22], [2, 14], [0, 10.6]], [[12, 22], [4, 19], [-4, 18.4], [-15, 18.4]],
  [[2, 14], [10, 4], [9, -10], [-3, -12], [-20, -12], [-23, -10]], [[-3, -12], [-3.4, -22]], [[9, -10], [13, -28], [30, -30], [38, -40]],
];
const segDist = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
export function laneDist(x, z) { let d = Infinity; for (const l of LANES) for (let i = 1; i < l.length; i++) d = Math.min(d, segDist(x, z, l[i - 1], l[i])); return d; }

// ground colours by season: [short grass, deep grass]
const GRASS = [[0xa9a85a, 0x8d9a4a], [0x74a848, 0x4f8a38], [0x6aa544, 0x46843a], [0x8fae52, 0x6a9443]].map(p => p.map(c => new THREE.Color(c)));
const wetSand = new THREE.Color(0xb98d5e), redSoil = new THREE.Color(0xb98058), laneSoil = new THREE.Color(0xb0714e), rock = new THREE.Color(0x9b8d7c);
let season = 0;
const lane = new Float32Array(pos.count), patch = new Float32Array(pos.count);
for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); lane[i] = laneDist(x, z); patch[i] = valueNoise(x * 0.16 + 40, z * 0.16 + 9); }
function recolorTerrain() {
  const col = terrainGeo.attributes.color, c = new THREE.Color(), [lo, hi] = GRASS[season];
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i);
    c.lerpColors(lo, hi, patch[i]);
    c.lerp(redSoil, smooth(0.66, 0.9, patch[i]) * 0.4);
    c.lerp(wetSand, 1 - smooth(-0.62, -0.2, h));
    c.lerp(rock, smooth(4.2, 6, h));
    c.lerp(laneSoil, smooth(2.1, 1.0, lane[i]) * 0.92);
    c.offsetHSL(0, 0, (noise2(i, 7) - 0.5) * 0.03);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}
export function setTerrainSeason(s) { if (s !== season) { season = s; recolorTerrain(); } }

export const baseHeights = Float32Array.from({ length: pos.count }, (_, i) => pos.getY(i));
export function refreshTerrain() {
  pos.needsUpdate = true;
  terrainGeo.computeVertexNormals();
  recolorTerrain();
}
refreshTerrain();

export const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
terrain.receiveShadow = true;

// height of the drawn surface: blends the four corners of the grid square
export function terrainHeightAt(x, z) {
  const gx = Math.max(0, Math.min(SEGS - 1e-4, (x / SIZE + 0.5) * SEGS)), gz = Math.max(0, Math.min(SEGS - 1e-4, (z / SIZE + 0.5) * SEGS));
  const i = Math.floor(gx), k = Math.floor(gz), u = gx - i, v = gz - k, o = k * (SEGS + 1) + i;
  return (pos.getY(o) * (1 - u) + pos.getY(o + 1) * u) * (1 - v) + (pos.getY(o + SEGS + 1) * (1 - u) + pos.getY(o + SEGS + 2) * u) * v;
}

// houses stand on their pads: the land under them can't be sculpted
const locked = (x, z) => (Math.abs(x - SPOTS.home.x) < 18.5 && Math.abs(z - SPOTS.home.z) < 24) || (Math.abs(x) < 8.5 && z > -8.5 && z < 11.5);
export function sculptAt(point, dir) {
  const radius = 5, strength = 3;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x - point.x, z - point.z);
    if (d < radius && !locked(x, z)) pos.setY(i, Math.max(-6, Math.min(14, pos.getY(i) + dir * strength * Math.cos((d / radius) * Math.PI * 0.5) ** 2 * 0.05)));
  }
  refreshTerrain();
}
