// Plants of a Tamil Nadu farm as instanced low-poly models. Leaves sway in the vertex shader, so wind costs no CPU time.
import * as THREE from 'three';
import { piece, fuse } from './batch.js';

export const windTime = { value: 0 };
export function swayMaterial(bend, double = true) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: double ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    s.uniforms.uWind = windTime;
    s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = uWind * 1.5 + instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27, bn = ${bend.toFixed(5)} * position.y * position.y;
        transformed.x += bn * (sin(ph) + 0.4 * sin(ph * 2.3)); transformed.z += bn * 0.6 * cos(ph * 0.8);
      #endif`).replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        if (min(color.r, min(color.g, color.b)) < 0.98) vColor = color;   // only white parts take the plant's own colour
      #endif`);
    // leaves let light through: both sides are lit like the top
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => `sway${bend}`;
  return m;
}

// a leaf blade that arches out and droops: length, half width, rise, droop
function blade(len, w, rise, droop, color, yaw, y0, seg = 5) {
  const pos = [], at = t => [t * len, rise * Math.sin(t * Math.PI * 0.55) - droop * t * t], half = t => w * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) + 0.02;
  for (let i = 0; i < seg; i++) {
    const [a, b] = [i / seg, (i + 1) / seg], [xa, ya] = at(a), [xb, yb] = at(b), wa = half(a), wb = half(b), d = 0.35;
    for (const s of [-1, 1]) {
      const A = [xa, ya, 0], B = [xb, yb, 0], C = [xb, yb - wb * d, s * wb], D = [xa, ya - wa * d, s * wa];
      pos.push(...(s > 0 ? [A, D, C, A, C, B] : [A, C, D, A, B, C]).flat());
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return piece(g, color, [0, y0, 0], [0, yaw, 0]);
}
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const blob = (r, color, x, y, z, sy = 0.8) => piece(new THREE.IcosahedronGeometry(r, 1), color, [x, y, z], [x, y, z], [1, sy, 1]);

export const MODELS = {
  coconut: () => {
    const H = 8, lean = t => 0.9 * t * t, parts = [];
    for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6; parts.push(piece(new THREE.CylinderGeometry(0.17 - 0.05 * b, 0.19 - 0.05 * a, H / 6 + 0.06, 7), i % 2 ? 0x8f7657 : 0x7d6649, [(lean(a) + lean(b)) / 2, H * (a + b) / 2, 0], [0, 0, -(lean(b) - lean(a)) / (H / 6)])); }
    const crown = range(12, i => blade(3.1 - (i % 3) * 0.25, 0.42, 1.1 - (i % 3) * 0.55, 1.9 + (i % 3) * 0.5, [0x5f8f32, 0x4f7f2c, 0x739a3a][i % 3], i / 12 * Math.PI * 2 + (i % 3) * 0.2, 0));
    crown.push(...range(6, i => piece(new THREE.IcosahedronGeometry(0.17, 1), i % 2 ? 0x7e9a3b : 0xa07a3a, [Math.cos(i) * 0.28, -0.28, Math.sin(i) * 0.28])));
    crown.forEach(g => g.translate(lean(1), H, 0));
    return fuse(parts, crown);
  },
  banana: () => fuse(piece(new THREE.CylinderGeometry(0.11, 0.17, 1.9, 7), 0x9aa85a, [0, 0.95, 0]),
    range(8, i => blade(1.9 - (i % 2) * 0.3, 0.34, 1.2 - (i % 3) * 0.3, 1.0 + (i % 3) * 0.4, [0x79b13e, 0x669c35, 0x8cbf4c][i % 3], i / 8 * Math.PI * 2, 1.85)),
    piece(new THREE.ConeGeometry(0.12, 0.35, 6), 0x7a2a48, [0.42, 1.55, 0.1], [Math.PI, 0, 0])),
  neem: () => fuse(piece(new THREE.CylinderGeometry(0.16, 0.3, 2.6, 7), 0x7a5a3e, [0, 1.3, 0]), piece(new THREE.CylinderGeometry(0.08, 0.14, 1.5, 5), 0x7a5a3e, [0.5, 2.6, 0.1], [0, 0, -0.8]), piece(new THREE.CylinderGeometry(0.08, 0.14, 1.5, 5), 0x7a5a3e, [-0.45, 2.7, -0.2], [0.2, 0, 0.7]),
    blob(1.5, 0x5d8f36, 0, 4.1, 0), blob(1.15, 0x6fa040, 1.25, 3.5, 0.3), blob(1.1, 0x54832f, -1.2, 3.6, -0.4), blob(1.0, 0x679a3b, 0.1, 3.5, 1.2), blob(1.0, 0x4f7d2d, 0.1, 3.4, -1.25)),
  mango: () => fuse(piece(new THREE.CylinderGeometry(0.24, 0.38, 1.8, 7), 0x6b4a34, [0, 0.9, 0]),
    blob(1.9, 0x3f7430, 0, 3.0, 0, 0.75), blob(1.2, 0x4b8236, 1.4, 2.6, 0.5), blob(1.2, 0x376a2b, -1.3, 2.7, 0.4), blob(1.15, 0x457b33, 0, 2.6, -1.4),
    range(9, i => piece(new THREE.IcosahedronGeometry(0.13, 0), 0xf0a02c, [Math.cos(i * 2.4) * 1.75, 2.1 + (i % 3) * 0.35, Math.sin(i * 2.4) * 1.75], [0, 0, 0], [1, 1.35, 1]))),
  grass: () => fuse(range(8, i => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.022, 0, 0, 0.022, 0, 0, 0.05 + i * 0.012, 0.2 + (i * 5 % 8) * 0.026, 0.03], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return piece(g, 0xffffff, [Math.cos(i * 2.4) * 0.03 * Math.sqrt(i) * 1.6, 0, Math.sin(i * 2.4) * 0.03 * Math.sqrt(i) * 1.6], [0, i * 1.6, 0]); })),
  shrub: () => fuse(blob(0.55, 0x4d8a3a, 0, 0.42, 0), blob(0.4, 0x5f9c43, 0.42, 0.34, 0.1), blob(0.38, 0x43792f, -0.36, 0.32, -0.15), range(9, i => piece(new THREE.IcosahedronGeometry(0.075, 0), 0xffffff, [Math.cos(i * 2.4) * 0.52, 0.45 + (i % 3) * 0.16, Math.sin(i * 2.4) * 0.5]))),
  paddy: () => fuse(range(7, i => blade(0.34, 0.018, 0.55, 0.12, [0x86b83a, 0x9cc548, 0xc9b84a][i % 3], i / 7 * 6.283, 0, 3))),
  rock: () => piece(new THREE.DodecahedronGeometry(0.6), 0x9b8d7c, [0, 0.12, 0], [0, 0, 0], [1, 0.6, 1]),
};

const _d = new THREE.Object3D(), _col = new THREE.Color();
// spots: [x, y, z, scale, turn, colour?]
export function plantMany(model, spots, { bend = 0, cast = true, tilt = 0 } = {}) {
  const m = new THREE.InstancedMesh(MODELS[model](), swayMaterial(bend), spots.length);
  spots.forEach(([x, y, z, s = 1, ry = 0, c], i) => {
    _d.position.set(x, y, z); _d.rotation.set(tilt ? Math.sin(i * 7.1) * tilt : 0, ry, tilt ? Math.cos(i * 3.7) * tilt : 0); _d.scale.setScalar(s); _d.updateMatrix();
    m.setMatrixAt(i, _d.matrix); if (c !== undefined) m.setColorAt(i, _col.set(c));
  });
  m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere();
  return m;
}
