import * as THREE from 'three';
import { SPOTS, terrainHeightAt } from './terrain.js';

export const DUPLEX_SCALE = Object.freeze({ x: 1.3, z: 1.25 });
export const DUPLEX_GRADE_LIFT = 0.4;
export const DUPLEX_LEVELS = Object.freeze({ ground: 1.45, upper: 5.85 });

const inUpperFloor = (dx, dz) => (
  // Full rear bedroom/cinema wing, the stair landing, and the east sky lounge.
  (Math.abs(dx) <= 10.7 && dz >= -15.7 && dz <= -2.0) ||
  (dx >= -2.5 && dx <= 1.2 && dz >= -3.0 && dz <= -1.55) ||
  (dx >= -10.7 && dx <= -0.1 && dz >= 0.25 && dz <= 8.5) ||
  (dx >= 0.1 && dx <= 10.7 && dz >= -2.0 && dz <= 9.45)
);

// True only in covered rooms. The pool, courtyard, terrace, drive, and garden
// deliberately stay in third person when Smart FPV is enabled.
export function duplexInteriorAt(x, z, y = -Infinity) {
  if (!SPOTS.duplex) return false;
  const dx = (x - SPOTS.duplex.x) / DUPLEX_SCALE.x;
  const dz = (z - SPOTS.duplex.z) / DUPLEX_SCALE.z;
  if (y > SPOTS.duplex.h + 3.2) {
    const rearSuites = Math.abs(dx) < 10.5 && dz > -15.6 && dz < -2.2;
    const bedroomThree = dx > -10.5 && dx < -0.6 && dz > 0.45 && dz < 8.2;
    return rearSuites || bedroomThree;
  }
  const insideShell = Math.abs(dx) < 10.5 && dz > -15.6 && dz < 8.35;
  const poolCourt = (dx < -0.5 && dz > 0.5) || (dx > 0.5 && dz > -6.5 && dz < 0.8);
  return insideShell && !poolCourt;
}

// Resolve a walkable villa surface using the avatar's current height. A plain
// x/z heightmap cannot represent two floors at the same coordinates; choosing
// the closest slab is what lets the player remain upstairs after leaving stairs.
export function duplexSurfaceAt(x, z, referenceY = SPOTS.duplex?.h + DUPLEX_LEVELS.ground) {
  if (!SPOTS.duplex) return -Infinity;
  const dx = (x - SPOTS.duplex.x) / DUPLEX_SCALE.x;
  const dz = (z - SPOTS.duplex.z) / DUPLEX_SCALE.z;
  const baseH = SPOTS.duplex.h;

  // Grand Villa Plot: 22m wide (dx: -11 to +11), 32m deep (dz: -16 to +16)
  const inPlot = Math.abs(dx) <= 11.2 && dz >= -16.2 && dz <= 16.2;
  if (!inPlot) return -Infinity;

  // 1. Car Parking Driveway (Front-West: dx: -10.5 to 0.5, dz: 8.0 to 16.0)
  if (dx >= -10.5 && dx <= 0.5 && dz >= 8.0 && dz <= 16.0) {
    return baseH + DUPLEX_GRADE_LIFT + 0.35; // Driveway level
  }

  // 2. Grand Entrance Steps (dx: 0.5 to 10.5, dz: 11.0 to 14.5)
  if (dx >= 0.5 && dx <= 10.5 && dz >= 11.0 && dz <= 14.5) {
    const stepT = (14.5 - dz) / 3.5;
    return baseH + DUPLEX_GRADE_LIFT + 0.35 + stepT * 0.7;
  }

  // 3. Grand staircase: low at the living room (south), high at the landing
  // (north). This matches the visible treads and joins the upper slab cleanly.
  if (dx >= -2.15 && dx <= 0.55 && dz >= -2.35 && dz <= 3.35) {
    const stairT = (3.35 - dz) / 5.7;
    return baseH + DUPLEX_LEVELS.ground + stairT * (DUPLEX_LEVELS.upper - DUPLEX_LEVELS.ground);
  }

  const ground = baseH + DUPLEX_LEVELS.ground;
  const upper = baseH + DUPLEX_LEVELS.upper;
  if (inUpperFloor(dx, dz)) {
    const midpoint = (ground + upper) / 2;
    return referenceY > midpoint ? upper : ground;
  }

  // 4. Ground floor default elevated plinth level across rooms and decks.
  return ground;
}

/**
 * Creates the Grand 2-Floor Luxury Architectural Villa:
 * 
 * GROUND FLOOR (Ceiling Height 4.2m):
 * - Elevated Plinth Podium (+1.05m above terrain) with wide marble entrance steps
 * - 3-Car Covered Portico & Driveway with 3 luxury vehicles
 * - Grand Double-Height Living Salon (9m x 8m, 8.5m void, curved velvet sectional sofa, 85" OLED TV, crystal chandelier)
 * - Central Sunlit Courtyard (8m x 7m, Open-to-sky lawn, reflection pool, patio suite, glass sliding walls)
 * - Gourmet Chef's Kitchen (8m x 6m, 3.6m marble waterfall island, induction stove, hood, double fridge)
 * - Banquet Dining Hall (8m x 5m, 10-seater walnut dining table, modern pendant chandeliers)
 * - Private Swimming Pool & Sun Deck (10m x 4m, crystal blue water, teak loungers, parasols)
 * - Grand Guest Suite with king bed, walk-in dressing room, and luxury ensuite bath
 * - Floating Marble Grand Staircase with glass balustrade & brass handrails
 * 
 * FIRST FLOOR (+4.8m Level, Ceiling Height 4.0m):
 * - Upper Gallery Mezzanine with glass railings overlooking living salon & courtyard
 * - Royal Master Bedroom Suite (9m x 8m, king canopy bed, lounge, dressing room, 5-piece luxury bath with soaking tub)
 * - VIP Private Cinema Hall (8m x 7m, 8 red velvet cinema recliners in 2 tiered rows, 160" projection screen)
 * - Bedroom 3 Suite with king bed, study desk, ensuite bath, and private rear balcony
 * - Huge Sky Lounge & Mini Terrace Deck (9m x 7m, teak outdoor deck, pergola beams, glass railings, outdoor lounge)
 * 
 * ROOF LEVEL (+9.2m):
 * - Cantilevered flat architectural roof with glass skylight and warm recessed spotlights
 */
export function createDuplex() {
  const g = new THREE.Group();
  const base = SPOTS.duplex || { x: 30, z: 0, h: 0.1 };

  // ─── Luxury Materials Palette ─────────────────────────────────────
  const stuccoWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfcfcfc, roughness: 0.85 });
  const charcoalStoneMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.7 });
  const warmTeakMat = new THREE.MeshStandardMaterial({ color: 0x8a552b, roughness: 0.65 });
  const italianMarbleMat = new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.3, metalness: 0.05 });
  const darkMarbleMat = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.25, metalness: 0.2 });
  const woodParquetMat = new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.6 });
  const deckTeakMat = new THREE.MeshStandardMaterial({ color: 0x9e6333, roughness: 0.7 });
  const lawnGrassMat = new THREE.MeshStandardMaterial({ color: 0x488a38, roughness: 0.9 });
  const poolWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9, transparent: true, opacity: 0.85, roughness: 0.05, metalness: 0.7,
  });
  const drivewayPaverMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.15, metalness: 0.95 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.3, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xcbe4f9, transparent: true, opacity: 0.28, roughness: 0.04, metalness: 0.6,
  });

  // Soft furnishings & decor
  const sofaNavyMat = new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.9 });
  const sofaCreamMat = new THREE.MeshStandardMaterial({ color: 0xe2dcd2, roughness: 0.95 });
  const theatreVelvetMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.9 });
  const bedWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
  const bedNavyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.9 });
  const bedCharcoalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const rugGoldMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.95 });
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
  const screenImageMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const plantLeafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
  const potClayMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.9 });
  const carPaintMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.9 });

  const box = (mat, w, h, d, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (shadow) { m.castShadow = true; m.receiveShadow = true; }
    g.add(m);
    return m;
  };

  const addWindow = (cx, cy, cz, axis, w = 2.4, h = 1.8) => {
    const [gw, gd] = axis === 'x' ? [0.1, w] : [w, 0.1];
    const [fw, fd] = axis === 'x' ? [0.14, w + 0.2] : [w + 0.2, 0.14];
    box(glassMat, gw, h, gd, cx, cy, cz, false);
    box(charcoalStoneMat, fw, 0.1, fd, cx, cy + h / 2 + 0.05, cz);
    box(charcoalStoneMat, fw + 0.1, 0.12, fd + 0.1, cx, cy - h / 2 - 0.05, cz);
  };

  const doors = [];
  const addDoor = (cx, floorY, cz, closedRotation = 0, openDir = 1, width = 1.5) => {
    const pivot = new THREE.Group();
    pivot.position.set(cx, floorY, cz);
    pivot.rotation.y = closedRotation;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width, 2.75, 0.13), warmTeakMat);
    panel.position.set(width / 2, 1.375, 0);
    panel.castShadow = true;
    const inset = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 2.48, 0.025), charcoalStoneMat);
    inset.position.set(width / 2, 1.375, -0.078);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), brassMat);
    handle.position.set(width - 0.16, 1.35, -0.11);
    pivot.add(panel, inset, handle);
    g.add(pivot);
    doors.push({ pivot, closedRotation, openRotation: closedRotation + openDir * Math.PI * 0.48 });
    return pivot;
  };

  // ═════════════════════════════════════════════════════════════════
  // ─── 1. ELEVATED PODIUM FOUNDATION & DRIVEWAY ────────────────────
  // ═════════════════════════════════════════════════════════════════
  // A deep exposed plinth starts at the finished terrain grade and lifts the
  // whole residence clearly above it. It reads as a raised home, not a basement.
  box(stuccoWhiteMat, 22.0, 1.4, 32.0, 0, 0.3, 0);
  box(italianMarbleMat, 21.4, 0.1, 22.0, 0, 1.05, -3.8); // Interior Marble Floor
  box(drivewayPaverMat, 10.5, 0.35, 10.5, -5.2, 0.175, 10.5); // Driveway Level (+0.35m)

  // Grand Entrance Steps (+0.35m to +1.05m)
  for (let st = 0; st < 4; st++) {
    const sy = 0.35 + (st / 4) * 0.7;
    const sz = 14.5 - st * 0.9;
    box(italianMarbleMat, 8.5, 0.2, 1.0, 5.0, sy + 0.1, sz);
  }

  // 3 Luxury Parked Cars in Driveway
  const addCar = (cx, cz, color) => {
    const carG = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.4), carPaintMat(color));
    body.position.y = 0.65;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.65, 2.4), glassMat);
    cabin.position.set(0, 1.25, -0.2);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 2.2), carPaintMat(color));
    roof.position.set(0, 1.6, -0.2);
    carG.add(body, cabin, roof);
    for (const wx of [-1.0, 1.0]) {
      for (const wz of [-1.3, 1.3]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 14),
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 }));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.35, wz);
        carG.add(wheel);
      }
    }
    for (const hx of [-0.75, 0.75]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xffffff }));
      hl.position.set(hx, 0.72, 2.2);
      carG.add(hl);
    }
    carG.position.set(cx, 0.35, cz);
    g.add(carG);
  };
  addCar(-8.0, 10.5, 0xffffff); // Pearl White Luxury SUV
  addCar(-5.0, 10.5, 0x0f172a); // Midnight Slate Sedan
  addCar(-2.0, 10.5, 0x94a3b8); // Metallic Silver Coupe

  // ═════════════════════════════════════════════════════════════════
  // ─── 2. GROUND FLOOR GRAND LIVING & WINGS (H = 4.2m) ─────────────
  // ═════════════════════════════════════════════════════════════════
  const wallH = 4.2;
  const wallY = 1.05 + wallH / 2;

  // Exterior Boundary Walls
  box(stuccoWhiteMat, 21.6, wallH, 0.35, 0, wallY, -15.8); // Rear Wall (North)
  // West wall is split around a generous pedestrian garden entrance. The
  // homestead path arrives here, so visitors no longer meet a solid blank wall.
  box(stuccoWhiteMat, 0.35, wallH, 14.2, -10.8, wallY, -8.7);
  box(stuccoWhiteMat, 0.35, wallH, 14.2, -10.8, wallY,  8.7);
  box(stuccoWhiteMat, 0.35, 0.65, 3.2, -10.8, wallH + 0.72, 0);
  box(stuccoWhiteMat, 0.35, wallH, 31.6,  10.8, wallY, 0); // East Wall
  
  // Front Facade Walls (South at Z = 8.5)
  box(stuccoWhiteMat, 11.0, wallH, 0.35, -5.5, wallY, 8.5); // West Front Wall (Garage/Suite)
  box(stuccoWhiteMat, 3.8, wallH, 0.35, 8.8, wallY, 8.5); // East Front Wall (Living Salon)
  box(stuccoWhiteMat, 4.0, wallH - 3.4, 0.35, 5.0, wallY + 1.7, 8.5); // Lintel above main doors

  // Covered Entrance Portico (+1.05m level)
  box(deckTeakMat, 9.5, 0.25, 6.0, 5.0, 1.15, 11.5);
  box(warmTeakMat, 0.4, wallH, 0.4, 9.8, wallY, 14.2); // Portico Pillar
  box(warmTeakMat, 0.4, wallH, 0.4, 0.5, wallY, 14.2);
  box(stuccoWhiteMat, 9.8, 0.4, 6.4, 5.0, wallH + 1.1, 11.5); // Portico Roof
  // Grand double doors are visibly open, creating a legible route into the
  // salon instead of presenting the player with an opaque panel.
  const leftDoor = box(warmTeakMat, 1.45, 3.4, 0.14, 3.95, 2.75, 8.75);
  leftDoor.rotation.y = -Math.PI * 0.38;
  const rightDoor = box(warmTeakMat, 1.45, 3.4, 0.14, 6.05, 2.75, 8.75);
  rightDoor.rotation.y = Math.PI * 0.38;
  box(brassMat, 0.08, 1.2, 0.08, 4.55, 2.75, 8.55);
  box(brassMat, 0.08, 1.2, 0.08, 5.45, 2.75, 8.55);


  // Grand Double-Height Living Salon (Front-East: X: 0.5 to 10.5, Z: 1.0 to 8.2)
  // Large Curved Sectional Sofa
  box(sofaNavyMat, 5.2, 0.55, 1.2, 5.5, 1.35, 2.2); // Main Sofa
  box(sofaNavyMat, 5.2, 0.65, 0.35, 5.5, 1.85, 1.6); // Backrest
  box(sofaCreamMat, 1.2, 0.55, 2.6, 9.5, 1.35, 3.8); // Side Chaise
  box(sofaCreamMat, 0.35, 0.65, 2.6, 10.2, 1.85, 3.8);
  box(rugGoldMat, 5.8, 0.02, 5.0, 5.5, 1.1, 4.2, false); // Persian Silk Rug
  box(darkMarbleMat, 2.4, 0.42, 1.4, 5.5, 1.3, 4.2); // Marble Coffee Table
  // 85" Smart TV Media Wall Unit
  box(charcoalStoneMat, 5.4, 0.6, 0.5, 5.5, 1.4, 8.2);
  box(screenMat, 3.8, 2.0, 0.08, 5.5, 2.8, 8.25);
  box(screenImageMat, 3.7, 1.9, 0.02, 5.5, 2.8, 8.2, false);

  // Massive Crystal Chandelier in Double-Height Void
  box(brassMat, 0.1, 3.2, 0.1, 5.5, 6.2, 4.2);
  const chandelier = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.8, 1.4, 12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0.9, transparent: true, opacity: 0.6 }));
  chandelier.position.set(5.5, 5.4, 4.2);
  g.add(chandelier);

  // Central Sunlit Courtyard (Open to Sky: X: 0.5 to 10.5, Z: -6.5 to 0.8)
  box(lawnGrassMat, 9.4, 0.06, 7.0, 5.5, 1.08, -2.8, false); // Green Lawn
  // Reflection Pond in Courtyard
  box(darkMarbleMat, 4.2, 0.2, 2.8, 5.5, 1.15, -2.8);
  const reflWater = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.4), poolWaterMat);
  reflWater.rotation.x = -Math.PI / 2;
  reflWater.position.set(5.5, 1.26, -2.8);
  g.add(reflWater);
  // Teak Patio Seating in Courtyard
  box(deckTeakMat, 1.6, 0.45, 1.6, 2.4, 1.3, -2.8);
  for (const ox of [1.4, 3.4]) {
    for (const oz of [-3.8, -1.8]) {
      box(sofaCreamMat, 0.65, 0.5, 0.65, ox, 1.3, oz);
    }
  }
  // Floor-to-ceiling glass sliding walls enclosing courtyard
  box(glassMat, 0.08, wallH, 7.0, 0.5, wallY, -2.8, false);
  box(glassMat, 9.4, 0.08, wallH, 5.5, wallY, 0.8, false);
  box(glassMat, 9.4, 0.08, wallH, 5.5, wallY, -6.5, false);

  // Gourmet Chef's Open-Concept Kitchen (North-West: X: -10.5 to 0.5, Z: -15.2 to -7.5)
  box(charcoalStoneMat, 10.2, 0.9, 0.85, -5.0, 1.55, -15.2); // North Counter
  box(darkMarbleMat, 10.4, 0.1, 0.9, -5.0, 2.05, -15.2);
  box(charcoalStoneMat, 0.85, 0.9, 6.8, -10.2, 1.55, -11.5); // West Counter
  box(darkMarbleMat, 0.9, 0.1, 7.0, -10.2, 2.05, -11.5);
  // 3.6m Marble Waterfall Island
  box(darkMarbleMat, 4.2, 0.95, 1.4, -4.5, 1.55, -10.8);
  for (const bx of [-6.0, -4.8, -3.6, -2.4]) {
    box(warmTeakMat, 0.08, 0.7, 0.08, bx, 1.4, -9.4);
    box(sofaNavyMat, 0.45, 0.08, 0.45, bx, 1.8, -9.4);
  }
  // Double undermount sinks, induction stove, range hood, French-door fridge
  box(chromeMat, 1.2, 0.02, 0.6, -7.5, 2.06, -15.2, false);
  box(new THREE.MeshBasicMaterial({ color: 0x09090b }), 1.1, 0.02, 0.65, -3.2, 2.06, -15.2, false);
  box(chromeMat, 1.2, 0.55, 0.7, -3.2, 3.6, -15.2);
  box(chromeMat, 1.4, 2.4, 0.95, -9.8, 2.25, -8.2); // French-door Fridge

  // Banquet Dining Hall (North-East: X: 0.5 to 10.5, Z: -15.2 to -7.5)
  box(warmTeakMat, 4.8, 0.1, 2.2, 5.5, 1.9, -11.2); // 10-Seater Table
  for (const dx of [3.5, 7.5]) {
    for (const dz of [-12.0, -10.4]) {
      box(darkMarbleMat, 0.15, 0.85, 0.15, dx, 1.45, dz);
    }
  }
  // 10 Upholstered Dining Chairs
  for (const cx of [3.6, 4.6, 5.6, 6.6, 7.6]) {
    box(sofaCreamMat, 0.55, 0.5, 0.55, cx, 1.35, -12.5); // North
    box(sofaCreamMat, 0.55, 0.5, 0.55, cx, 1.35, -9.9); // South
  }
  // Modern Linear Dining Chandelier
  box(brassMat, 4.0, 0.06, 0.06, 5.5, 3.8, -11.2);
  for (const lx of [4.0, 5.0, 6.0, 7.0]) {
    const pLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.35, 10), brassMat);
    pLamp.position.set(lx, 3.2, -11.2);
    g.add(pLamp);
  }

  // Private Swimming Pool & Sun Deck (Side-West: X: -10.5 to -0.5, Z: 0.5 to 7.8)
  box(deckTeakMat, 9.8, 0.1, 7.0, -5.2, 1.1, 4.2); // Pool Deck
  // Swimming Pool Basin
  box(stuccoWhiteMat, 7.2, 1.4, 4.2, -5.2, 0.4, 4.2);
  const poolWater = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 3.8), poolWaterMat);
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(-5.2, 1.02, 4.2);
  g.add(poolWater);
  // Teak Sun Loungers & Parasols
  for (const lx of [-8.2, -2.2]) {
    box(deckTeakMat, 0.9, 0.35, 2.2, lx, 1.3, 1.5);
    box(sofaCreamMat, 0.85, 0.1, 2.1, lx, 1.52, 1.5);
    // Parasol
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), warmTeakMat);
    pole.position.set(lx, 2.5, 0.2);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.6, 8), stuccoWhiteMat);
    canopy.position.set(lx, 3.8, 0.2);
    g.add(pole, canopy);
  }

  // Grand Ground Floor Guest Suite (West: X: -10.5 to -0.5, Z: -6.5 to 0.0)
  // Split partition with a real, visible automatic teak door.
  box(stuccoWhiteMat, 0.3, wallH, 4.2, -0.5, wallY, -4.35);
  box(stuccoWhiteMat, 0.3, wallH, 0.7, -0.5, wallY, -0.35);
  box(stuccoWhiteMat, 0.3, 1.35, 1.6, -0.5, 4.575, -1.48);
  addDoor(-0.48, 1.05, -2.25, Math.PI / 2, -1);
  box(woodParquetMat, 9.6, 0.1, 6.2, -5.5, 1.1, -3.2);
  // King Bed
  box(warmTeakMat, 2.4, 0.45, 2.6, -5.5, 1.35, -4.5);
  box(charcoalStoneMat, 2.8, 1.6, 0.15, -5.5, 2.05, -5.8); // Headboard
  box(bedWhiteMat, 2.2, 0.45, 2.3, -5.5, 1.75, -4.4);
  box(bedNavyMat, 2.22, 0.15, 1.6, -5.5, 2.0, -3.8); // Navy Duvet
  // Pillows, nightstands, reading lamps, and a full wardrobe make the bed
  // immediately recognizable from the doorway.
  for (const bx of [-6.15, -4.85]) box(bedWhiteMat, 0.55, 0.16, 0.42, bx, 2.08, -5.05);
  for (const bx of [-7.0, -4.0]) {
    box(warmTeakMat, 0.62, 0.55, 0.58, bx, 1.38, -4.9);
    box(brassMat, 0.08, 0.38, 0.08, bx, 1.88, -4.9);
  }
  box(warmTeakMat, 2.2, 2.5, 0.62, -8.7, 2.3, -5.8);
  // Guest Ensuite Bathroom
  box(stuccoWhiteMat, 3.6, wallH, 0.25, -7.5, wallY, -0.5);
  box(stuccoWhiteMat, 1.2, 0.9, 0.6, -9.2, 1.55, -1.8); // Vanity
  box(glassMat, 0.08, 2.6, 1.8, -9.8, 2.4, -3.5, false); // Glass shower

  // Floating marble grand staircase. It rises northward into a broad landing,
  // matching duplexSurfaceAt so every visible tread is genuinely walkable.
  const stairSteps = 20;
  for (let st = 0; st < stairSteps; st++) {
    const t = st / (stairSteps - 1);
    const sy = 1.15 + t * 4.4;
    const sz = 3.25 - t * 5.5;
    box(italianMarbleMat, 2.55, 0.13, 0.4, -0.8, sy, sz);
    box(glassMat, 0.05, 1.05, 0.4, 0.5, sy + 0.58, sz, false);
    box(brassMat, 0.06, 0.06, 0.4, 0.5, sy + 1.12, sz, false);
  }
  box(italianMarbleMat, 3.7, 0.26, 1.55, -0.65, 5.45, -2.35);
  box(glassMat, 3.7, 1.05, 0.06, -0.65, 6.03, -1.57, false);
  for (const sz of [2.5, 1.1, -0.3, -1.7]) {
    const stepGlow = new THREE.PointLight(0xffd7a0, 0.55, 2.8, 2);
    stepGlow.position.set(-1.9, 1.9 + (2.5 - sz) * 0.8, sz);
    g.add(stepGlow);
  }

  // ═════════════════════════════════════════════════════════════════
  // ─── 3. FIRST FLOOR SUITES & VIP CINEMA (+4.8m Level) ───────────
  // ═════════════════════════════════════════════════════════════════
  const uf = 5.45; // First floor floor height
  const ufWallY = uf + wallH / 2;

  // First Floor Exterior Boundary Walls
  box(stuccoWhiteMat, 21.6, wallH, 0.35, 0, ufWallY, -15.8); // Rear Wall (North)
  box(stuccoWhiteMat, 0.35, wallH, 31.6, -10.8, ufWallY, 0); // West Wall
  box(stuccoWhiteMat, 0.35, wallH, 31.6,  10.8, ufWallY, 0); // East Wall
  box(stuccoWhiteMat, 10.5, wallH, 0.35, -5.5, ufWallY, 8.5); // Bedroom 3 Front Wall (South)

  // First Floor Floor Slab (with voids for double height living & courtyard)
  box(woodParquetMat, 10.2, 0.3, 14.5, -5.2, uf, -8.2); // West Wing (Cinema & Bed 3)
  box(woodParquetMat, 10.2, 0.3, 8.0, -5.2, uf, 4.25); // Bedroom 3 floor plate
  box(woodParquetMat, 10.2, 0.3, 8.5,   5.2, uf, -11.2); // East Wing (Master Suite)
  box(deckTeakMat, 10.2, 0.3, 9.5,      5.2, uf, 4.5); // Sky Lounge / Mini Terrace Deck
  // Bridge from the stair landing into both upper wings.
  box(woodParquetMat, 3.8, 0.3, 1.5, -0.65, uf, -2.3);


  // Mezzanine Gallery Glass Balustrades (Overlooking Living Salon & Courtyard)
  box(glassMat, 0.08, 1.15, 7.0, 0.5, uf + 0.65, -2.8, false); // Courtyard void railing
  box(glassMat, 9.5, 1.15, 0.08, 5.2, uf + 0.65, 0.2, false); // Living salon void railing
  box(brassMat, 0.08, 0.08, 7.0, 0.5, uf + 1.25, -2.8, false);
  box(brassMat, 9.5, 0.08, 0.08, 5.2, uf + 1.25, 0.2, false);

  // Huge Sky Lounge & Mini Terrace (First Floor Front-East: X: 0.5 to 10.5, Z: 0.5 to 9.5)
  box(glassMat, 9.8, 1.15, 0.08, 5.2, uf + 0.65, 9.5, false); // Front Glass Railing
  box(glassMat, 0.08, 1.15, 9.0, 10.5, uf + 0.65, 4.8, false); // East Glass Railing
  box(brassMat, 9.8, 0.08, 0.08, 5.2, uf + 1.25, 9.5, false);
  box(brassMat, 0.08, 0.08, 9.0, 10.5, uf + 1.25, 4.8, false);
  // Sky Lounge Outdoor Seating & Pergola Beams
  box(sofaCreamMat, 3.8, 0.55, 1.2, 5.2, uf + 0.35, 5.5);
  box(deckTeakMat, 2.0, 0.42, 1.0, 5.2, uf + 0.28, 7.2);
  for (const bx of [1.5, 5.2, 8.8]) {
    const pBeam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 9.0), warmTeakMat);
    pBeam.position.set(bx, uf + wallH - 0.2, 5.0);
    g.add(pBeam);
  }

  // Royal Master Bedroom Suite (First Floor Rear-East: X: 0.5 to 10.5, Z: -15.2 to -7.0)
  box(stuccoWhiteMat, 0.3, wallH, 6.4, 0.5, ufWallY, -12.1);
  box(stuccoWhiteMat, 0.3, wallH, 0.25, 0.5, ufWallY, -7.225);
  box(stuccoWhiteMat, 0.3, 1.35, 1.55, 0.5, uf + 3.525, -8.125);
  addDoor(0.48, uf, -8.9, Math.PI / 2, 1);
  // King Canopy Platform Bed
  box(warmTeakMat, 2.6, 0.45, 2.8, 5.5, uf + 0.35, -11.5);
  box(charcoalStoneMat, 3.0, 1.8, 0.2, 5.5, uf + 1.1, -13.0); // Padded Feature Wall
  box(bedWhiteMat, 2.4, 0.45, 2.5, 5.5, uf + 0.75, -11.4);
  box(bedCharcoalMat, 2.42, 0.15, 1.8, 5.5, uf + 1.0, -10.6); // Charcoal Duvet
  for (const bx of [4.82, 6.18]) box(bedWhiteMat, 0.58, 0.17, 0.46, bx, uf + 1.08, -12.05);
  for (const bx of [4.15, 6.85]) {
    box(warmTeakMat, 0.12, 3.15, 0.12, bx, uf + 1.58, -12.75);
    box(warmTeakMat, 0.12, 3.15, 0.12, bx, uf + 1.58, -10.25);
  }
  box(warmTeakMat, 2.85, 0.12, 0.12, 5.5, uf + 3.1, -12.75);
  box(warmTeakMat, 2.85, 0.12, 0.12, 5.5, uf + 3.1, -10.25);
  box(warmTeakMat, 2.5, 2.65, 0.65, 2.15, uf + 1.38, -14.4);
  // Master Ensuite Spa Bathroom & Freestanding Tub
  box(stuccoWhiteMat, 4.5, wallH, 0.25, 8.0, ufWallY, -7.2);
  box(chromeMat, 1.8, 0.65, 0.95, 8.2, uf + 0.45, -9.0); // Freestanding Soaking Tub
  box(darkMarbleMat, 2.0, 0.9, 0.6, 8.2, uf + 0.65, -14.2); // Double Vessel Sink Vanity
  box(glassMat, 0.08, 2.6, 1.8, 9.8, uf + 1.4, -11.5, false); // Rainfall shower screen

  // VIP Private Cinema Hall (First Floor Rear-West: X: -10.5 to -0.5, Z: -15.2 to -6.5)
  box(charcoalStoneMat, 8.05, wallH, 0.3, -6.075, ufWallY, -6.5);
  box(charcoalStoneMat, 1.35, 1.35, 0.3, -1.25, uf + 3.525, -6.5);
  addDoor(-2.0, uf, -6.48, 0, 1);
  box(charcoalStoneMat, 0.3, wallH, 8.7, -0.5, ufWallY, -10.8); // Acoustic East Wall
  // 160" Ultra-Wide Projection Cinema Screen (North Wall)
  box(screenMat, 6.8, 3.2, 0.1, -5.2, uf + 2.2, -15.4);
  const cinemaCanvas = document.createElement('canvas');
  cinemaCanvas.width = 640;
  cinemaCanvas.height = 320;
  const cinemaCtx = cinemaCanvas.getContext('2d');
  const cinemaTexture = new THREE.CanvasTexture(cinemaCanvas);
  cinemaTexture.colorSpace = THREE.SRGBColorSpace;
  cinemaTexture.minFilter = THREE.LinearFilter;
  const cinemaScreenMat = new THREE.MeshBasicMaterial({ map: cinemaTexture, toneMapped: false });
  box(cinemaScreenMat, 6.6, 3.0, 0.02, -5.2, uf + 2.2, -15.35, false);
  box(charcoalStoneMat, 5.5, 0.35, 0.4, -5.2, uf + 0.45, -15.3); // Soundbar Media Unit
  // 8 Plush Red Velvet Cinema Recliners (2 Tiered Stadium Rows)
  box(charcoalStoneMat, 7.8, 0.45, 3.2, -5.2, uf + 0.3, -8.5); // Tier 2 elevated platform
  for (let r = 0; r < 2; r++) {
    const rz = r === 0 ? -12.2 : -8.5;
    const ry = r === 0 ? uf + 0.55 : uf + 1.0;
    for (const sx of [-8.0, -5.8, -3.6, -1.4]) {
      box(theatreVelvetMat, 0.85, 0.65, 0.85, sx, ry, rz);
      box(theatreVelvetMat, 0.85, 0.75, 0.22, sx, ry + 0.5, rz - 0.38);
    }
  }

  // Bedroom 3 Suite (First Floor Front-West: X: -10.5 to -0.5, Z: 0.5 to 8.2)
  box(stuccoWhiteMat, 0.3, wallH, 2.85, -0.5, ufWallY, 1.875);
  box(stuccoWhiteMat, 0.3, wallH, 3.35, -0.5, ufWallY, 6.475);
  box(stuccoWhiteMat, 0.3, 1.35, 1.5, -0.5, uf + 3.525, 4.05);
  addDoor(-0.48, uf, 3.3, Math.PI / 2, -1);
  box(warmTeakMat, 2.4, 0.45, 2.6, -5.5, uf + 0.35, 4.2);
  box(charcoalStoneMat, 2.8, 1.55, 0.15, -5.5, uf + 1.05, 2.85);
  box(bedWhiteMat, 2.2, 0.45, 2.3, -5.5, uf + 0.75, 4.3);
  box(bedNavyMat, 2.22, 0.15, 1.6, -5.5, uf + 1.0, 4.9);
  for (const bx of [-6.15, -4.85]) box(bedWhiteMat, 0.55, 0.16, 0.42, bx, uf + 1.08, 3.38);
  box(warmTeakMat, 2.4, 2.5, 0.65, -9.0, uf + 1.3, 2.0);
  // Study Table with Computer & Reading Lamp
  box(warmTeakMat, 1.8, 0.8, 0.75, -8.8, uf + 0.6, 6.8);
  box(charcoalStoneMat, 0.45, 0.3, 0.35, -8.8, uf + 1.1, 6.8); // Laptop

  // Windows across Villa Facades
  addWindow(-10.8, 2.8, 4.2, 'x', 3.0, 2.2); // Ground floor pool window
  addWindow(-10.8, 2.8, -11.5, 'x', 3.0, 2.2); // Ground floor kitchen window
  addWindow( 10.8, 2.8, -11.2, 'x', 3.0, 2.2); // Ground floor dining window
  addWindow(-10.8, uf + 2.4, 4.2, 'x', 3.0, 2.2); // First floor bedroom 3 window
  addWindow( 10.8, uf + 2.4, -11.2, 'x', 3.0, 2.2); // First floor master bedroom window

  // Welcoming pedestrian garden gate where the homestead path meets the villa.
  // Two open slatted leaves make the intended entrance unmistakable.
  for (const gz of [-1.0, 1.0]) {
    const gate = box(warmTeakMat, 0.12, 2.0, 1.65, -10.95, 1.05, gz);
    gate.rotation.y = gz < 0 ? -0.62 : 0.62;
  }
  box(charcoalStoneMat, 0.65, 2.7, 0.65, -11.15, 1.35, -1.85);
  box(charcoalStoneMat, 0.65, 2.7, 0.65, -11.15, 1.35,  1.85);

  // Layered tropical planting softens the large architecture and gives the
  // route from the original homestead a garden arrival sequence.
  const addPlanter = (px, py, pz, scale = 1) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * scale, 0.28 * scale, 0.65 * scale, 12), potClayMat);
    pot.position.set(px, py + 0.33 * scale, pz);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52 * scale, 1), plantLeafMat);
    foliage.scale.set(1, 1.35, 1);
    foliage.position.set(px, py + 1.05 * scale, pz);
    pot.castShadow = foliage.castShadow = true;
    g.add(pot, foliage);
  };
  addPlanter(-10.25, 1.05, -1.85, 0.85);
  addPlanter(-10.25, 1.05,  1.85, 0.85);
  for (const pz of [-6.0, -3.8, 3.8, 6.0]) addPlanter(-11.55, 0.05, pz, 0.7);
  for (const px of [1.2, 3.2, 7.2, 9.2]) addPlanter(px, uf + 0.15, 8.9, 0.62);

  // Low, warm bollards continue the stone path safely after dark.
  for (const px of [-14.0, -12.4, -10.8, -9.2, -7.6]) {
    box(charcoalStoneMat, 0.18, 0.58, 0.18, px, 0.34, 0.72);
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd89a }),
    );
    glow.position.set(px, 0.68, 0.72);
    g.add(glow);
  }

  // Art and greenery make the circulation areas feel inhabited rather than
  // like empty floor plates.
  box(brassMat, 2.5, 1.45, 0.06, -7.4, 3.0, -15.55, false);
  box(new THREE.MeshStandardMaterial({ color: 0x256b73, roughness: 0.75 }), 2.2, 1.15, 0.07, -7.4, 3.0, -15.48, false);
  addPlanter(-2.8, 1.05, -7.4, 0.72);
  addPlanter( 9.7, 1.05, -6.9, 0.72);

  // ═════════════════════════════════════════════════════════════════
  // ─── 4. CANTILEVERED ROOF & SKYLIGHTS (+9.2m) ────────────────────
  // ═════════════════════════════════════════════════════════════════
  const roofY = uf + wallH + 0.2; // Roof height ~9.8m
  box(stuccoWhiteMat, 22.8, 0.45, 33.0, 0, roofY, 0); // Flat cantilevered roof slab
  // Open Glass Skylight over Central Courtyard & Staircase
  box(glassMat, 9.6, 0.1, 7.2, 5.5, roofY + 0.08, -2.8, false);
  box(charcoalStoneMat, 9.8, 0.25, 0.25, 5.5, roofY + 0.2, 0.8);
  box(charcoalStoneMat, 9.8, 0.25, 0.25, 5.5, roofY + 0.2, -6.4);

  // ═════════════════════════════════════════════════════════════════
  // ─── 5. DYNAMIC INTERIOR & POOL LIGHTING ─────────────────────────
  // ═════════════════════════════════════════════════════════════════
  const villaMainLight = new THREE.PointLight(0xffeedd, 0, 32, 1.8);
  villaMainLight.position.set(5.5, uf + 2.6, -2.8);
  g.add(villaMainLight);

  const livingSalonLight = new THREE.PointLight(0xffcaa0, 0, 24, 1.6);
  livingSalonLight.position.set(5.5, 3.8, 4.2);
  g.add(livingSalonLight);

  const cinemaLight = new THREE.PointLight(0xff3355, 0, 16, 1.4);
  cinemaLight.position.set(-5.2, uf + 2.8, -10.8);
  g.add(cinemaLight);

  const poolLight = new THREE.PointLight(0x38bdf8, 0, 14, 1.8);
  poolLight.position.set(-5.2, 1.5, 4.2);
  g.add(poolLight);

  const roomLights = [
    [-5.5, 3.7, -3.6],   // ground guest suite
    [-5.0, 3.7, -11.2],  // kitchen
    [ 5.5, 3.7, -11.2],  // dining
    [ 5.5, uf + 3.0, -11.2], // master suite
    [-5.5, uf + 3.0, 4.2],   // bedroom three
  ].map(([x, y, z]) => {
    const light = new THREE.PointLight(0xffddb0, 7, 20, 1.6);
    light.position.set(x, y, z);
    const fixture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.32, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffc16b, emissiveIntensity: 0.65 }),
    );
    fixture.position.set(x, y + 0.15, z);
    g.add(light, fixture);
    return light;
  });

  g.userData.light = villaMainLight;
  g.userData.livingLight = livingSalonLight;
  g.userData.cinemaLight = cinemaLight;
  g.userData.poolLight = poolLight;
  g.userData.roomLights = roomLights;
  g.userData.doors = doors;
  g.userData.cinema = { canvas: cinemaCanvas, ctx: cinemaCtx, texture: cinemaTexture, lastFrame: -1 };

  g.scale.set(DUPLEX_SCALE.x, 1, DUPLEX_SCALE.z);
  g.position.set(base.x, base.h + DUPLEX_GRADE_LIFT, base.z);
  return g;
}

const doorWorld = new THREE.Vector3();

// Automatic room doors and an original animated cinema ident keep the home
// feeling alive without depending on a remote video or copyrighted media.
export function updateDuplex(villa, dt, time, player) {
  for (const door of villa.userData.doors || []) {
    door.pivot.getWorldPosition(doorWorld);
    const near = Math.hypot(player.x - doorWorld.x, player.z - doorWorld.z) < 3.2;
    const target = near ? door.openRotation : door.closedRotation;
    door.pivot.rotation.y += (target - door.pivot.rotation.y) * Math.min(1, dt * 5.5);
  }

  const cinema = villa.userData.cinema;
  if (!cinema || time - cinema.lastFrame < 1 / 24) return;
  cinema.lastFrame = time;
  const { ctx, canvas, texture } = cinema;
  const w = canvas.width, h = canvas.height;
  const loop = (time % 18) / 18;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#07162f');
  sky.addColorStop(0.55, '#315b8f');
  sky.addColorStop(1, '#f09a68');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 56; i++) {
    const sx = (i * 97 + loop * 80) % w;
    const sy = 18 + ((i * 47) % 145);
    const pulse = 0.45 + Math.sin(time * 2.4 + i) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#fff8dc';
    ctx.fillRect(sx, sy, i % 7 === 0 ? 3 : 2, i % 7 === 0 ? 3 : 2);
  }
  ctx.globalAlpha = 1;

  const orbX = 80 + loop * (w - 160);
  const orbY = 112 - Math.sin(loop * Math.PI) * 70;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#ffdca0';
  ctx.shadowColor = '#ffb866';
  ctx.shadowBlur = 28;
  ctx.fill();
  ctx.shadowBlur = 0;

  const hill = (baseY, amplitude, speed, color) => {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) {
      const y = baseY + Math.sin(x * 0.018 + time * speed) * amplitude + Math.sin(x * 0.043) * amplitude * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  hill(205, 24, 0.16, '#183c46');
  hill(244, 19, 0.28, '#0b2529');

  ctx.fillStyle = '#081317';
  ctx.beginPath();
  ctx.moveTo(210, h); ctx.lineTo(294, 220); ctx.lineTo(430, 220); ctx.lineTo(510, h); ctx.closePath();
  ctx.fill();
  const carX = 245 + ((time * 52) % 210);
  ctx.fillStyle = '#f3b562';
  ctx.fillRect(carX, 264, 38, 10);
  ctx.fillStyle = '#d9f2ff';
  ctx.fillRect(carX + 25, 266, 8, 3);

  const titleAlpha = Math.max(0, 1 - Math.abs(loop - 0.5) * 3.1);
  ctx.globalAlpha = titleAlpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff7e8';
  ctx.font = '700 30px sans-serif';
  ctx.fillText('HOMESTEAD PICTURES', w / 2, 54);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#ffd59a';
  ctx.fillText('A quiet road home', w / 2, 80);
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.fillRect(32, h - 18, w - 64, 4);
  ctx.fillStyle = '#ffd18b';
  ctx.fillRect(32, h - 18, (w - 64) * loop, 4);
  texture.needsUpdate = true;
}
