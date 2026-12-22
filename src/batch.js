// Fewer draw calls: still parts are merged into one mesh per look, with their colours stored per vertex.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LOOKS = {
  solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
  double: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const lookOf = m => m.isMeshBasicMaterial || (m.emissive && m.emissiveIntensity > 0.4 && m.emissive.getHex()) ? 'glow'
  : m.transparent && m.opacity < 0.9 ? 'glass' : m.side === THREE.DoubleSide ? 'double' : 'solid';

// one painted piece: geometry + colour, placed
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
export function piece(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
  if (!g.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(_m.compose(new THREE.Vector3(...pos), _q.setFromEuler(_e.set(...rot)), Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale)));
  return tint(g, color);
}
export function tint(g, color) {
  _c.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([_c.r, _c.g, _c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.clearGroups();
  return g;
}
export const fuse = (...pieces) => mergeGeometries(pieces.flat());

// Merge every mesh under root. `moving` lists groups that keep their own transform (a leg, a windmill's blades).
export function batch(root, moving = []) {
  root.updateMatrixWorld(true);
  const keep = new Set([root, ...moving]), bins = new Map();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || keep.has(o)) return;
    let host = o; while (!keep.has(host)) host = host.parent;
    const look = lookOf(o.material), k = `${host.uuid}|${look}|${o.castShadow}`;
    if (!bins.has(k)) bins.set(k, { host, look, cast: o.castShadow, meshes: [] });
    bins.get(k).meshes.push(o);
  });
  for (const { host, look, cast, meshes } of bins.values()) {
    const inv = host.matrixWorld.clone().invert();
    const geo = mergeGeometries(meshes.map(o => {
      const m = o.material, g = piece(o.geometry, look === 'glow' && m.emissive ? m.emissive : m.color);
      const w = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      g.applyMatrix4(w);
      if (w.determinant() < 0) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) { const t = [a.getX(i), a.getY(i), a.getZ(i)]; a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, ...t); } }
      return g;
    }));
    meshes.forEach(o => { o.removeFromParent(); });
    const mesh = new THREE.Mesh(geo, LOOKS[look]);
    mesh.castShadow = cast && look !== 'glass' && look !== 'glow'; mesh.receiveShadow = look !== 'glow';
    host.add(mesh);
  }
  // drop the groups that are now empty
  const empty = []; root.traverse(o => { if (o.isGroup && !keep.has(o) && !o.children.length) empty.push(o); }); empty.forEach(o => o.removeFromParent());
  return root;
}

// a round bar from a to b
const _up = new THREE.Vector3(0, 1, 0);
export function bar(a, b, r, color, sides = 5) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r, r, va.distanceTo(vb), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, vb.clone().sub(va).normalize()));
  return piece(g, color, va.add(vb).multiplyScalar(0.5).toArray());
}
