import * as THREE from 'three';
import { SPOTS, terrainHeightAt } from './terrain.js';

// plantable plots: E to plant, crops grow over time, E again to harvest
const GROW_TIME = 25; // seconds to full growth
export const plots = []; // {x, z, state: 0 empty | 1 growing | 2 ready, t, stemM, fruitM, cropName}

const CROPS = [
  { name: 'pumpkin 🎃', stem: 0x4f8f2f, fruit: 0xe07a10 },
  { name: 'tomato 🍅', stem: 0x3d7a2f, fruit: 0xcc3320 },
  { name: 'wheat 🌾', stem: 0xd4a820, fruit: 0xf0d060 },
  { name: 'carrot 🥕', stem: 0x50902a, fruit: 0xff7420 },
  { name: 'cabbage 🥬', stem: 0x22c55e, fruit: 0x86efac },
  { name: 'corn 🌽', stem: 0x65a30d, fruit: 0xfacc15 },
  { name: 'sunflower 🌻', stem: 0x15803d, fruit: 0xfbbf24 },
];

let windmillBlades = null;

export function createFarm() {
  const g = new THREE.Group();
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x422a1d, roughness: 1 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x784a28, roughness: 0.9 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.95 });
  const leavesMat = new THREE.MeshStandardMaterial({ color: 0x2d6a2e, roughness: 0.8 });
  const appleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });

  // ═════════════════════════════════════════════════════════════════
  // ─── 1. EXPANDED CROP FIELDS (4 Rows x 6 Cols = 24 Plots) ─────────
  // ═════════════════════════════════════════════════════════════════
  plots.length = 0; // Reset
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      const x = SPOTS.farm.x - 7.5 + c * 3.0;
      const z = SPOTS.farm.z - 5.0 + r * 3.2;
      const y = terrainHeightAt(x, z);

      // Raised tilled soil bed
      const soil = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 2.4), soilMat);
      soil.position.set(x, y + 0.12, z);
      soil.receiveShadow = true;
      g.add(soil);

      const stemM = new THREE.MeshStandardMaterial({ color: 0x4f8f2f, roughness: 0.8 });
      const fruitM = new THREE.MeshStandardMaterial({ color: 0xd9772f, roughness: 0.6 });
      const crop = new THREE.Group();
      
      const stem = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.0, 7), stemM);
      stem.position.y = 0.5;
      stem.castShadow = true;

      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), fruitM);
      fruit.position.set(0.32, 0.25, 0.22);
      fruit.castShadow = true;
      fruit.visible = false;

      crop.add(stem, fruit);
      crop.position.set(x, y + 0.26, z);
      crop.visible = false;
      g.add(crop);

      plots.push({ x, z, state: 0, t: 0, crop, fruit, stemM, fruitM, cropName: '' });
    }
  }

  // ═════════════════════════════════════════════════════════════════
  // ─── 2. FRUIT ORCHARD (Apple 🍎 & Orange 🍊 Trees) ───────────────
  // ═════════════════════════════════════════════════════════════════
  const orchardTrees = [
    { x: SPOTS.farm.x - 14, z: SPOTS.farm.z - 6, type: 'apple' },
    { x: SPOTS.farm.x - 14, z: SPOTS.farm.z + 2, type: 'orange' },
    { x: SPOTS.farm.x - 14, z: SPOTS.farm.z + 10, type: 'apple' },
    { x: SPOTS.farm.x - 18, z: SPOTS.farm.z - 2, type: 'orange' },
    { x: SPOTS.farm.x - 18, z: SPOTS.farm.z + 6, type: 'apple' },
  ];

  for (const ot of orchardTrees) {
    const oy = terrainHeightAt(ot.x, ot.z);
    const treeG = new THREE.Group();
    // Trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.8, 8), woodMat);
    trunk.position.set(ot.x, oy + 1.4, ot.z);
    trunk.castShadow = true;
    treeG.add(trunk);
    // Foliage canopy
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 1), leavesMat);
    canopy.position.set(ot.x, oy + 3.2, ot.z);
    canopy.castShadow = true;
    treeG.add(canopy);
    // Hanging fruits
    const fMat = ot.type === 'apple' ? appleMat : orangeMat;
    for (let f = 0; f < 8; f++) {
      const fa = (f / 8) * Math.PI * 2;
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), fMat);
      fruit.position.set(
        ot.x + Math.cos(fa) * 1.3,
        oy + 2.6 + Math.sin(f * 2) * 0.4,
        ot.z + Math.sin(fa) * 1.3
      );
      fruit.castShadow = true;
      treeG.add(fruit);
    }
    g.add(treeG);
  }

  // ═════════════════════════════════════════════════════════════════
  // ─── 3. RUSTIC WINDMILL & SCARECROW ──────────────────────────────
  // ═════════════════════════════════════════════════════════════════
  // Windmill Tower
  const wx = SPOTS.farm.x + 12, wz = SPOTS.farm.z - 8;
  const wy = terrainHeightAt(wx, wz);
  const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.6, 9.0, 10), stoneMat);
  wmTower.position.set(wx, wy + 4.5, wz);
  wmTower.castShadow = true;
  g.add(wmTower);

  const wmRoof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.5, 10),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 }));
  wmRoof.position.set(wx, wy + 10.2, wz);
  g.add(wmRoof);

  // Rotating Windmill Blades
  windmillBlades = new THREE.Group();
  windmillBlades.position.set(wx, wy + 8.2, wz + 2.0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 8), woodMat);
  hub.rotation.x = Math.PI / 2;
  windmillBlades.add(hub);

  for (let b = 0; b < 4; b++) {
    const bAngle = (b / 4) * Math.PI * 2;
    const bladeG = new THREE.Group();
    bladeG.rotation.z = bAngle;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.4, 0.08), woodMat);
    spar.position.y = 2.2;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 3.8),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9, side: THREE.DoubleSide }));
    cloth.position.set(0.4, 2.2, 0.02);
    bladeG.add(spar, cloth);
    windmillBlades.add(bladeG);
  }
  g.add(windmillBlades);

  // Traditional Scarecrow
  const scX = SPOTS.farm.x, scZ = SPOTS.farm.z;
  const scY = terrainHeightAt(scX, scZ);
  const scG = new THREE.Group();
  // Pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), woodMat);
  pole.position.set(0, 1.3, 0);
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), woodMat);
  cross.rotation.z = Math.PI / 2;
  cross.position.set(0, 1.8, 0);
  // Shirt (Plaid blue)
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.9 }));
  shirt.position.set(0, 1.7, 0);
  // Pumpkin Head
  const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe07a10, roughness: 0.7 }));
  pHead.position.set(0, 2.35, 0);
  // Straw Hat
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.9 }));
  hatBrim.position.set(0, 2.6, 0);
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.3, 10),
    new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.9 }));
  hatCrown.position.set(0, 2.76, 0);

  scG.add(pole, cross, shirt, pHead, hatBrim, hatCrown);
  scG.position.set(scX, scY, scZ);
  g.add(scG);

  return g;
}

export function updateFarm(dt) {
  // Rotate Windmill Blades
  if (windmillBlades) {
    windmillBlades.rotation.z += dt * 0.6;
  }

  for (const p of plots) {
    if (p.state === 1) {
      p.t += dt;
      const k = Math.min(1, p.t / GROW_TIME);
      p.crop.visible = true;
      p.crop.scale.setScalar(0.2 + 0.8 * k);
      if (k >= 1) { p.state = 2; p.fruit.visible = true; }
    } else if (p.state === 0) {
      p.crop.visible = false;
      p.fruit.visible = false;
    }
  }
}

// returns a message when something happened, else null
export function interactFarm(px, pz) {
  let best = null, bestD = 2.6;
  for (const p of plots) {
    const d = Math.hypot(p.x - px, p.z - pz);
    if (d < bestD) { best = p; bestD = d; }
  }
  if (!best) return null;
  if (best.state === 0) {
    const c = CROPS[Math.floor(Math.random() * CROPS.length)];
    best.stemM.color.setHex(c.stem);
    best.fruitM.color.setHex(c.fruit);
    best.cropName = c.name;
    best.state = 1; best.t = 0;
    return `Planted ${c.name} 🌱`;
  }
  if (best.state === 2) { best.state = 0; best.t = 0; return 'harvest:' + best.cropName; }
  return 'Still growing…';
}
