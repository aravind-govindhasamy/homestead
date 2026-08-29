import * as THREE from 'three';
import { SPOTS, terrainHeightAt } from './terrain.js';

import { duplexSurfaceAt } from './duplex.js';

// Walkable surface height for the house and verandah
export function houseSurfaceAt(x, z) {
  const hx = x - SPOTS.house.x, hz = z - SPOTS.house.z;
  // Main interior floor: 13.2m x 13.2m
  if (Math.abs(hx) <= 6.5 && hz >= -6.5 && hz <= 6.5) return SPOTS.house.h + 0.35;
  // Front sitout verandah: 9.2m wide, extends from z=6.5 to z=9.3
  if (Math.abs(hx) <= 4.6 && hz > 6.5 && hz <= 9.3) return SPOTS.house.h + 0.18;
  return -Infinity;
}

export const groundAt = (x, z, referenceY) => Math.max(
  terrainHeightAt(x, z),
  houseSurfaceAt(x, z),
  duplexSurfaceAt(x, z, referenceY),
);


/**
 * Creates a master-crafted luxury homestead mansion:
 * - Grand living room with sofa, coffee table, stone fireplace, library bookshelf
 * - Master bedroom suite with king bed, duvet, nightstands, wardrobe, vanity
 * - Chef's country kitchen with L-counter, granite tops, sink, stove, fridge, spice racks, kitchen island
 * - Elegant dining room with 4-seater oak table, chairs, table runner, fruit bowl, chandelier
 * - Central sunlit courtyard (Nadumuttam) with Tulsi pedestal and open skylight
 * - Mindfulness & Puja sanctuary with tiered brass lamps and meditation cushion
 * - Front sitout verandah with traditional Charupadi bench, pillars, and planters
 * - High vaulted cathedral ceilings with exposed timber rafters and terracotta hip roof
 */
export function createHouse() {
  const g = new THREE.Group();

  // ─── Materials Palette ───────────────────────────────────────────
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf4eee2, roughness: 0.85 });
  const innerWallMat = new THREE.MeshStandardMaterial({ color: 0xfaede0, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb3441e, roughness: 0.9, side: THREE.DoubleSide });
  const teakMat = new THREE.MeshStandardMaterial({ color: 0x3d200a, roughness: 0.75 });
  const oakMat = new THREE.MeshStandardMaterial({ color: 0xa87c4f, roughness: 0.65 });
  const floorWoodMat = new THREE.MeshStandardMaterial({ color: 0x6e4524, roughness: 0.6 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb5ab9a, roughness: 0.95 });
  const kitchenTileMat = new THREE.MeshStandardMaterial({ color: 0xdbd3c5, roughness: 0.7 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x1f2326, roughness: 0.25, metalness: 0.3 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.35, metalness: 0.75 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.2, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xcae4f7, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.4,
  });

  // Soft furnishings
  const sofaFabricMat = new THREE.MeshStandardMaterial({ color: 0x566d5e, roughness: 0.95 }); // Sage linen
  const cushionOchreMat = new THREE.MeshStandardMaterial({ color: 0xd9822b, roughness: 0.9 });
  const cushionCreamMat = new THREE.MeshStandardMaterial({ color: 0xf5eedc, roughness: 0.9 });
  const bedDuvetMat = new THREE.MeshStandardMaterial({ color: 0x3b5745, roughness: 0.9 }); // Forest green duvet
  const bedSheetMat = new THREE.MeshStandardMaterial({ color: 0xf5f3ee, roughness: 0.9 });
  const rugLivingMat = new THREE.MeshStandardMaterial({ color: 0x822f35, roughness: 0.98 }); // Bohemian crimson
  const rugBedMat = new THREE.MeshStandardMaterial({ color: 0xd4c2a5, roughness: 0.98 });
  const plantLeafMat = new THREE.MeshStandardMaterial({ color: 0x2e6b2c, roughness: 0.85 });
  const potClayMat = new THREE.MeshStandardMaterial({ color: 0xad532b, roughness: 0.9 });

  // Helper function to create aligned boxes
  const box = (mat, w, h, d, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (shadow) { m.castShadow = true; m.receiveShadow = true; }
    g.add(m);
    return m;
  };

  // Window helper: 4-pane glass window with teak trim
  const addWindow = (cx, cy, cz, axis, w = 1.6, h = 1.2) => {
    const [gw, gd] = axis === 'x' ? [0.08, w] : [w, 0.08];
    const [fw, fd] = axis === 'x' ? [0.12, w + 0.2] : [w + 0.2, 0.12];
    box(glassMat, gw, h, gd, cx, cy, cz, false);
    box(teakMat, fw, 0.1, fd, cx, cy + h / 2 + 0.04, cz); // top sill
    box(teakMat, fw + 0.1, 0.12, fd + 0.1, cx, cy - h / 2 - 0.04, cz); // bottom wide sill
    if (axis === 'x') {
      box(teakMat, 0.12, h, 0.09, cx, cy, cz - w / 2);
      box(teakMat, 0.12, h, 0.09, cx, cy, cz + w / 2);
      box(teakMat, 0.1, h, 0.04, cx, cy, cz); // center mullion
      box(teakMat, 0.1, 0.04, gd, cx, cy, cz); // center transom
    } else {
      box(teakMat, 0.09, h, 0.12, cx - w / 2, cy, cz);
      box(teakMat, 0.09, h, 0.12, cx + w / 2, cy, cz);
      box(teakMat, 0.04, h, 0.1, cx, cy, cz); // center mullion
      box(teakMat, gw, 0.04, 0.1, cx, cy, cz); // center transom
    }
  };

  // ─── 1. Foundation & Floors ──────────────────────────────────────
  box(stoneMat, 13.8, 0.45, 13.8, 0, -0.1, 0); // Raised stone plinth
  box(floorWoodMat, 12.8, 0.08, 12.8, 0, 0.17, 0); // Main hardwood flooring
  box(kitchenTileMat, 5.2, 0.09, 5.6, 3.8, 0.18, -3.4); // Kitchen tiled flooring
  box(stoneMat, 3.6, 0.06, 3.6, 0, 0.16, 0); // Courtyard stone border

  // ─── 2. Exterior Perimeter Walls (Height = 3.6m for airy feeling) ──
  const wallH = 3.6;
  const wallY = wallH / 2 + 0.15;
  box(wallMat, 13.0, wallH, 0.35, 0, wallY, -6.4); // Back Wall (North)
  box(wallMat, 0.35, wallH, 13.0, -6.4, wallY, 0); // Left Wall (West)
  box(wallMat, 0.35, wallH, 13.0,  6.4, wallY, 0); // Right Wall (East)
  
  // Front Wall (South) with grand double doorway
  box(wallMat, 4.4, wallH, 0.35, -4.2, wallY, 6.4);
  box(wallMat, 4.4, wallH, 0.35,  4.2, wallY, 6.4);
  box(wallMat, 4.2, 0.8, 0.35, 0, 3.35, 6.4); // Wall above entrance door
  
  // Teak Entrance Door Frame & Carved Double Doors
  box(teakMat, 2.4, 2.7, 0.4, 0, 1.4, 6.4);
  box(teakMat, 0.96, 2.5, 0.08, -0.52, 1.3, 6.42); // Left Door
  box(teakMat, 0.96, 2.5, 0.08,  0.52, 1.3, 6.42); // Right Door
  // Brass Door Handles & Knockers
  box(brassMat, 0.06, 0.25, 0.12, -0.15, 1.3, 6.5);
  box(brassMat, 0.06, 0.25, 0.12,  0.15, 1.3, 6.5);

  // Exterior Windows with garden views
  addWindow(-6.4, 1.9, -3.8, 'x', 1.8, 1.4); // Bedroom West window
  addWindow(-6.4, 1.9,  3.2, 'x', 1.8, 1.4); // Living room West window
  addWindow( 6.4, 1.9, -3.8, 'x', 1.8, 1.4); // Kitchen East window
  addWindow( 6.4, 1.9,  3.2, 'x', 1.8, 1.4); // Dining East window
  addWindow(-3.2, 1.9, -6.4, 'z', 1.8, 1.4); // Bedroom North window
  addWindow( 3.2, 1.9, -6.4, 'z', 1.8, 1.4); // Kitchen North window

  // ─── 3. Interior Partition Walls & Doorways ─────────────────────
  // Bedroom West partition (X = -1.8, Z = -6.4 to -0.6)
  box(innerWallMat, 0.25, wallH, 4.4, -1.8, wallY, -4.2);
  box(innerWallMat, 0.25, 1.0, 1.4, -1.8, 3.25, -1.3); // Bedroom doorway header
  box(teakMat, 0.3, 2.6, 0.08, -1.8, 1.35, -0.6); // Door frame trim

  // Kitchen East partition (X = +1.8, Z = -6.4 to -0.6)
  box(innerWallMat, 0.25, wallH, 4.4, 1.8, wallY, -4.2);
  box(innerWallMat, 0.25, 1.0, 1.4, 1.8, 3.25, -1.3); // Kitchen doorway header

  // ─── 4. Central Sunlit Courtyard (Nadumuttam) ────────────────────
  // Low carved stone parapet around courtyard
  box(stoneMat, 3.8, 0.45, 0.2, 0, 0.4, -1.8);
  box(stoneMat, 3.8, 0.45, 0.2, 0, 0.4,  1.8);
  box(stoneMat, 0.2, 0.45, 3.8, -1.8, 0.4, 0);
  box(stoneMat, 0.2, 0.45, 3.8,  1.8, 0.4, 0);

  // 4 Carved Teak Courtyard Pillars
  for (const cx of [-1.7, 1.7]) {
    for (const cz of [-1.7, 1.7]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, wallH, 8), teakMat);
      col.position.set(cx, wallY, cz);
      col.castShadow = true;
      g.add(col);
      // Carved Capital on top
      box(teakMat, 0.42, 0.18, 0.42, cx, wallH + 0.05, cz);
    }
  }

  // Central Ornate Tulsi / Flowering Bonsai Pedestal
  box(stoneMat, 0.85, 0.65, 0.85, 0, 0.5, 0); // Pedestal base
  box(potClayMat, 0.6, 0.35, 0.6, 0, 0.95, 0); // Planter pot
  const tulsiBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 1), plantLeafMat);
  tulsiBush.position.set(0, 1.35, 0);
  tulsiBush.scale.set(1.1, 1.4, 1.1);
  g.add(tulsiBush);

  // Hanging Brass Diya Lamp in Courtyard
  const brassChain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 6), brassMat);
  brassChain.position.set(0, 2.9, 0);
  g.add(brassChain);
  const hangingDiya = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.12, 8), brassMat);
  hangingDiya.rotation.x = Math.PI;
  hangingDiya.position.set(0, 2.3, 0);
  g.add(hangingDiya);

  // ─── 5. Living Room / Great Hall (South-West: X: -6 to -2, Z: 0 to 6) ─
  // Patterned Crimson Area Rug
  box(rugLivingMat, 3.8, 0.02, 3.6, -4.2, 0.22, 3.2, false);

  // L-Shaped Sectional Sofa (Sage Linen)
  box(sofaFabricMat, 3.0, 0.42, 1.1, -4.2, 0.45, 4.2); // Main sofa seat
  box(sofaFabricMat, 3.0, 0.55, 0.3, -4.2, 0.85, 4.7); // Main sofa backrest
  box(sofaFabricMat, 0.3, 0.35, 1.1, -5.7, 0.65, 4.2); // Left armrest
  box(sofaFabricMat, 1.1, 0.42, 1.6, -5.2, 0.45, 2.85); // Chaise lounge extension
  box(sofaFabricMat, 0.3, 0.55, 1.6, -5.75, 0.85, 2.85); // Chaise backrest
  
  // Decorative Throw Pillows
  box(cushionOchreMat, 0.38, 0.38, 0.16, -3.2, 0.82, 4.5);
  box(cushionCreamMat, 0.38, 0.38, 0.16, -4.2, 0.82, 4.5);
  box(cushionOchreMat, 0.38, 0.38, 0.16, -5.2, 0.82, 3.6);

  // Solid Teak Coffee Table + Tea Set
  box(oakMat, 1.6, 0.38, 0.9, -3.8, 0.4, 2.8); // Table top
  for (const tx of [-4.4, -3.2]) {
    for (const tz of [2.45, 3.15]) {
      box(teakMat, 0.08, 0.36, 0.08, tx, 0.21, tz);
    }
  }
  // Ceramic Teapot & Cups on Coffee Table
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.3 }));
  teapot.position.set(-3.8, 0.7, 2.8);
  g.add(teapot);
  const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0x9fb8ad, roughness: 0.4 }));
  cup1.position.set(-3.5, 0.64, 2.7);
  g.add(cup1);
  const cup2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0x9fb8ad, roughness: 0.4 }));
  cup2.position.set(-4.1, 0.64, 2.9);
  g.add(cup2);

  // Stone Fireplace & Hearth on West Wall
  box(stoneMat, 0.7, 1.6, 2.0, -6.1, 0.95, 1.4); // Fireplace masonry body
  box(graniteMat, 1.0, 0.12, 2.4, -5.9, 0.22, 1.4); // Hearth stone base
  box(teakMat, 0.9, 0.14, 2.2, -6.0, 1.78, 1.4); // Wooden mantelpiece shelf
  // Fireplace Fire Cavity & Glowing Logs
  box(new THREE.MeshBasicMaterial({ color: 0x111111 }), 0.5, 0.8, 1.2, -6.0, 0.65, 1.4, false);
  const fireLog = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6), teakMat);
  fireLog.rotation.z = Math.PI / 2;
  fireLog.position.set(-5.9, 0.36, 1.4);
  g.add(fireLog);
  const fireFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 6),
    new THREE.MeshBasicMaterial({ color: 0xff6a00 }));
  fireFlame.position.set(-5.9, 0.55, 1.4);
  g.add(fireFlame);
  // Mantel clock & brass candlesticks
  box(oakMat, 0.16, 0.25, 0.35, -5.9, 1.95, 1.4);
  box(brassMat, 0.08, 0.28, 0.08, -5.9, 1.98, 0.75);
  box(brassMat, 0.08, 0.28, 0.08, -5.9, 1.98, 2.05);

  // Grand Floor-to-Ceiling Bookshelf & Library
  box(teakMat, 0.45, 2.8, 2.2, -2.4, 1.55, 5.0); // Bookshelf frame
  for (const sy of [0.65, 1.2, 1.75, 2.3]) {
    box(teakMat, 0.42, 0.06, 2.15, -2.4, sy, 5.0); // Shelves
  }
  // Books on shelves (various colorful spines)
  const bookColors = [0x8b2635, 0x224870, 0x2e6b35, 0xcca43b, 0x5e3023, 0x3d5a80];
  for (let i = 0; i < 8; i++) {
    const bMat = new THREE.MeshStandardMaterial({ color: bookColors[i % bookColors.length], roughness: 0.8 });
    box(bMat, 0.26, 0.32, 0.08, -2.4, 0.85, 4.2 + i * 0.18);
    box(bMat, 0.26, 0.36, 0.09, -2.4, 1.4, 4.3 + i * 0.17);
    box(bMat, 0.26, 0.3, 0.07, -2.4, 1.95, 4.1 + i * 0.2);
  }
  // Trailing Pothos plant on top shelf
  const plantPot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.18, 8), potClayMat);
  plantPot.position.set(-2.4, 2.45, 5.8);
  g.add(plantPot);
  const plantLeaves = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), plantLeafMat);
  plantLeaves.scale.set(1.2, 0.8, 1.2);
  plantLeaves.position.set(-2.4, 2.62, 5.8);
  g.add(plantLeaves);

  // ─── 6. Master Bedroom Suite (North-West: X: -6 to -2, Z: -6 to 0) ──
  // Bedside Runner Rug
  box(rugBedMat, 2.8, 0.02, 2.6, -4.2, 0.22, -3.8, false);

  // King-Size Teak Platform Bed
  box(teakMat, 2.2, 0.35, 2.4, -4.2, 0.35, -4.0); // Bed frame
  box(teakMat, 2.2, 1.3, 0.15, -4.2, 0.85, -5.2); // Headboard
  box(bedSheetMat, 1.95, 0.35, 2.1, -4.2, 0.65, -3.9); // Mattress
  box(bedDuvetMat, 1.98, 0.12, 1.4, -4.2, 0.85, -3.4); // Folded Forest Green Duvet
  // 4 Pillows
  box(bedSheetMat, 0.65, 0.16, 0.45, -4.8, 0.9, -4.7);
  box(bedSheetMat, 0.65, 0.16, 0.45, -3.6, 0.9, -4.7);
  box(cushionOchreMat, 0.45, 0.14, 0.35, -4.8, 0.98, -4.4);
  box(cushionOchreMat, 0.45, 0.14, 0.35, -3.6, 0.98, -4.4);

  // Matching Nightstands with Bedside Lamps
  for (const nx of [-5.6, -2.8]) {
    box(teakMat, 0.55, 0.55, 0.55, nx, 0.45, -4.8); // Table
    // Lamp base + shade
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 8), brassMat);
    lBase.position.set(nx, 0.82, -4.8);
    g.add(lBase);
    const lShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff2d6, emissive: 0xffd28a, emissiveIntensity: 0.6 }));
    lShade.position.set(nx, 1.02, -4.8);
    g.add(lShade);
  }

  // Bedroom Wardrobe / Armoire
  box(teakMat, 1.6, 2.4, 0.65, -5.8, 1.35, -1.6);
  box(brassMat, 0.04, 0.22, 0.04, -5.45, 1.35, -1.8); // Handle 1
  box(brassMat, 0.04, 0.22, 0.04, -5.45, 1.35, -1.4); // Handle 2

  // Vanity Dressing Table with Mirror
  box(oakMat, 1.2, 0.75, 0.5, -2.4, 0.55, -2.8); // Desk
  box(stoneMat, 0.08, 0.85, 0.85, -2.15, 1.45, -2.8); // Round mirror backing
  const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16),
    new THREE.MeshStandardMaterial({ color: 0xddeeff, roughness: 0.05, metalness: 0.9 }));
  mirror.rotation.y = -Math.PI / 2;
  mirror.position.set(-2.1, 1.45, -2.8);
  g.add(mirror);

  // ─── 7. Chef's Country Kitchen (North-East: X: +2 to +6, Z: -6 to 0) ─
  // L-Shaped Kitchen Counter & Cabinets
  box(teakMat, 3.8, 0.85, 0.75, 4.2, 0.6, -5.8); // North Counter Base
  box(graniteMat, 3.9, 0.08, 0.8, 4.2, 1.06, -5.8); // Granite Top
  box(teakMat, 0.75, 0.85, 3.2, 5.8, 0.6, -3.8); // East Counter Base
  box(graniteMat, 0.8, 0.08, 3.3, 5.8, 1.06, -3.8); // Granite Top

  // Kitchen Sink & Tall Gooseneck Faucet
  box(chromeMat, 0.9, 0.02, 0.5, 3.6, 1.07, -5.8, false);
  const faucet = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 16, Math.PI), chromeMat);
  faucet.position.set(3.6, 1.22, -6.0);
  faucet.rotation.z = Math.PI;
  g.add(faucet);

  // 4-Burner Cooktop & Stainless Range Hood
  box(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 }), 0.8, 0.03, 0.55, 5.0, 1.07, -5.8, false);
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0xb86532, metalness: 0.7, roughness: 0.3 })); // Copper Kettle
  kettle.position.set(5.0, 1.2, -5.8);
  g.add(kettle);
  // Stainless Range Hood Chimney
  box(chromeMat, 0.9, 0.45, 0.6, 5.0, 2.4, -5.8);
  box(chromeMat, 0.35, 1.2, 0.35, 5.0, 3.0, -5.8);

  // Refrigerator Unit (Stainless Steel Double-Door)
  box(chromeMat, 0.9, 2.2, 0.8, 2.4, 1.25, -5.8);
  box(brassMat, 0.04, 0.6, 0.04, 2.82, 1.4, -5.38); // Fridge handle

  // Floating Wooden Kitchen Shelves with Spice Jars
  box(oakMat, 2.8, 0.06, 0.28, 4.4, 1.85, -6.15);
  box(oakMat, 2.8, 0.06, 0.28, 4.4, 2.35, -6.15);
  for (let j = 0; j < 6; j++) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6),
      new THREE.MeshStandardMaterial({ color: 0xe0d6c3, roughness: 0.4 }));
    jar.position.set(3.4 + j * 0.35, 1.95, -6.15);
    g.add(jar);
  }

  // Kitchen Prep Island & Bar Stools
  box(teakMat, 2.0, 0.85, 0.9, 3.8, 0.6, -2.6);
  box(graniteMat, 2.1, 0.08, 1.0, 3.8, 1.06, -2.6);
  for (const bx of [3.2, 4.4]) {
    // Bar stool
    box(teakMat, 0.06, 0.65, 0.06, bx, 0.5, -1.8);
    box(oakMat, 0.38, 0.06, 0.38, bx, 0.85, -1.8);
  }

  // ─── 8. Dining & Tea Room (South-East: X: +2 to +6, Z: 0 to 6) ─────
  // Dining Room Table (Solid Oak)
  box(oakMat, 2.6, 0.08, 1.4, 4.2, 0.82, 3.2); // Table top
  for (const dx of [3.1, 5.3]) {
    for (const dz of [2.65, 3.75]) {
      box(teakMat, 0.1, 0.78, 0.1, dx, 0.43, dz); // Legs
    }
  }
  // Table Runner & Porcelain Fruit Bowl with Wildflowers
  box(bedSheetMat, 2.4, 0.02, 0.45, 4.2, 0.86, 3.2, false);
  const fruitBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.2 }));
  fruitBowl.position.set(4.2, 0.92, 3.2);
  g.add(fruitBowl);
  // Apples and Oranges inside fruit bowl
  const apple = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xcc292b, roughness: 0.5 }));
  apple.position.set(4.15, 0.98, 3.2);
  g.add(apple);
  const orange = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xe87a17, roughness: 0.6 }));
  orange.position.set(4.28, 0.98, 3.24);
  g.add(orange);

  // 4 Sculpted Dining Chairs
  const addChair = (cx, cz, rotY) => {
    const chG = new THREE.Group();
    const chSeat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.48), oakMat);
    chSeat.position.y = 0.48;
    const chBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.5, 0.05), teakMat);
    chBack.position.set(0, 0.75, -0.21);
    chG.add(chSeat, chBack);
    for (const lx of [-0.2, 0.2]) {
      for (const lz of [-0.2, 0.2]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.48, 6), teakMat);
        leg.position.set(lx, 0.24, lz);
        chG.add(leg);
      }
    }
    chG.position.set(cx, 0.17, cz);
    chG.rotation.y = rotY;
    g.add(chG);
  };
  addChair(4.2, 2.2, 0); // North chair
  addChair(4.2, 4.2, Math.PI); // South chair
  addChair(2.4, 3.2, Math.PI / 2); // West chair
  addChair(6.0, 3.2, -Math.PI / 2); // East chair

  // Hanging Dining 3-Pendant Brass Light Fixture
  for (const px of [3.6, 4.2, 4.8]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.4, 6), teakMat);
    cord.position.set(px, 2.7, 3.2);
    g.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.18, 10), brassMat);
    shade.position.set(px, 1.95, 3.2);
    g.add(shade);
  }

  // ─── 9. Mindfulness & Puja Sanctuary (Alcove) ────────────────────
  box(teakMat, 1.1, 0.85, 0.6, -5.8, 0.6, 5.6); // Puja Altar Cabinet
  // Tiered Brass Nilavilakku Oil Lamp
  const pStand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.65, 8), brassMat);
  pStand.position.set(-5.8, 1.35, 5.6);
  g.add(pStand);
  const pBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.08, 10), brassMat);
  pBowl.position.set(-5.8, 1.7, 5.6);
  g.add(pBowl);
  // Dancing Orange Flame
  const pFlame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 6),
    new THREE.MeshBasicMaterial({ color: 0xff7a00 }));
  pFlame.position.set(-5.8, 1.82, 5.6);
  g.add(pFlame);

  // Meditation Floor Zafu Cushion
  const zafu = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.14, 12), cushionOchreMat);
  zafu.position.set(-5.0, 0.26, 5.6);
  g.add(zafu);

  // ─── 10. Front Sitout / Verandah (South: Z: 6.5 to 9.3) ──────────
  box(stoneMat, 9.4, 0.22, 2.8, 0, 0.09, 7.85); // Verandah Stone Floor
  // Sitout Entry Steps (2 Wide Risers)
  box(stoneMat, 4.2, 0.16, 0.7, 0, 0.02, 9.55);
  box(stoneMat, 3.8, 0.16, 0.7, 0, -0.12, 10.15);

  // 6 Carved Verandah Pillars with Decorative Capitals & Lintel
  for (const vx of [-4.2, -2.5, -0.9, 0.9, 2.5, 4.2]) {
    const vCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, wallH, 8), teakMat);
    vCol.position.set(vx, wallY, 9.0);
    vCol.castShadow = true;
    g.add(vCol);
    box(teakMat, 0.38, 0.16, 0.38, vx, wallH + 0.04, 9.0); // Capital
  }
  box(teakMat, 9.2, 0.24, 0.24, 0, wallH + 0.12, 9.0); // Top Lintel Beam

  // Traditional Built-in Charupadi Recliner Bench on Verandah
  box(teakMat, 3.2, 0.45, 0.65, 2.6, 0.42, 7.8); // Bench seat
  box(teakMat, 3.2, 0.55, 0.12, 2.6, 0.85, 8.1); // Angled backrest
  box(cushionCreamMat, 3.0, 0.06, 0.55, 2.6, 0.68, 7.8, false); // Long bench cushion

  // Terracotta Planters with Lush Jasmine & Ferns on Verandah
  for (const px of [-3.6, -1.8, 1.8, 3.6]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.45, 8), potClayMat);
    pot.position.set(px, 0.42, 8.8);
    g.add(pot);
    const fern = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), plantLeafMat);
    fern.position.set(px, 0.78, 8.8);
    fern.scale.set(1.2, 0.9, 1.2);
    g.add(fern);
  }

  // ─── 11. Vaulted Cathedral Ceiling & Exposed Timber Trusses ──────
  // Exposed Heavy Timber Tie Beams
  for (const bz of [-4.2, -1.8, 1.8, 4.2]) {
    box(teakMat, 13.2, 0.26, 0.26, 0, wallH + 0.05, bz);
  }
  for (const bx of [-4.2, 0, 4.2]) {
    box(teakMat, 0.26, 0.26, 13.2, bx, wallH + 0.05, 0);
  }

  // ─── 12. Terracotta Pitched Hip Roof ─────────────────────────────
  // Custom quad faces for the grand traditional roof
  const addRoofFace = (a, b, c, d) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(
      new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roofMat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  const eY = wallH + 0.2; // Eave height
  const rY = eY + 2.2;   // Ridge peak height (Total ~6.0m)
  
  // Outer eave corners (with generous 0.8m overhang, extends forward over verandah)
  const cSW = [-7.4, eY,  9.8];
  const cSE = [ 7.4, eY,  9.8];
  const cNW = [-7.4, eY, -7.4];
  const cNE = [ 7.4, eY, -7.4];

  // Ridge line coordinates
  const rS1 = [-3.0, rY,  3.2];
  const rS2 = [ 3.0, rY,  3.2];
  const rN1 = [-3.0, rY, -3.2];
  const rN2 = [ 3.0, rY, -3.2];

  // Sloping Roof Panels
  addRoofFace(cSW, cSE, rS2, rS1); // South slope (covers verandah)
  addRoofFace(cNE, cNW, rN1, rN2); // North slope
  addRoofFace(cNW, cSW, rS1, rN1); // West slope
  addRoofFace(cSE, cNE, rN2, rS2); // East slope

  // Central Open Skylight Lantern Frame above Courtyard
  box(glassMat, 3.4, 0.08, 3.4, 0, rY + 0.1, 0, false);
  box(teakMat, 3.6, 0.22, 0.22, 0, rY + 0.15, -1.7);
  box(teakMat, 3.6, 0.22, 0.22, 0, rY + 0.15,  1.7);
  box(teakMat, 0.22, 0.22, 3.6, -1.7, rY + 0.15, 0);
  box(teakMat, 0.22, 0.22, 3.6,  1.7, rY + 0.15, 0);

  // Ornamental Brass Finial atop Ridge
  const finial1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 0.7, 8), brassMat);
  finial1.position.set(0, rY + 0.5, 0);
  g.add(finial1);
  const finial2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), brassMat);
  finial2.position.set(0, rY + 0.95, 0);
  g.add(finial2);

  // ─── 13. Dynamic Interior Warm Lighting ──────────────────────────
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.38, 0.35, 10),
    new THREE.MeshStandardMaterial({ color: 0xffebc2, emissive: 0xffbe6b, emissiveIntensity: 0.25 }));
  lampShade.position.set(0, 2.9, 0);
  g.add(lampShade);

  const mainLight = new THREE.PointLight(0xffcaa0, 0, 22, 1.8);
  mainLight.position.set(0, 2.8, 0);
  mainLight.castShadow = true;
  mainLight.shadow.bias = -0.002;
  g.add(mainLight);

  g.userData.lampShade = lampShade;
  g.userData.light = mainLight;

  g.position.set(SPOTS.house.x, SPOTS.house.h, SPOTS.house.z);
  return g;
}
