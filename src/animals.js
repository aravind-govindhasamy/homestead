import * as THREE from 'three';
import { SPOTS, terrainHeightAt } from './terrain.js';

/**
 * Living Farm Animal Sanctuary System:
 * - Dairy Cows 🐄 with black & white spots, grazing & tail swishing
 * - Noble Horse 🐎 with saddle, mane, and trotting paddock
 * - Mountain Goats 🐐 with horns & beard hopping on climbing ramps
 * - House & Porch Cats 🐈 prowling & lounging
 * - Flock of Hens 🐔, Rooster 🐓, and baby Chicks 🐥 with Hen Coop & fresh eggs
 * - Pasture Fencing, Hay Bales, and Water Troughs
 */

export function createAnimals() {
  const group = new THREE.Group();
  const pasture = SPOTS.pasture || { x: -36, z: -10, h: 0.3 };

  // ─── Materials ───────────────────────────────────────────────────
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const pinkMuzzleMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  const horseCoatMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.75 });
  const horseManeMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
  const saddleLeatherMat = new THREE.MeshStandardMaterial({ color: 0x271306, roughness: 0.6 });
  const goatMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 });
  const catGingerMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 });
  const catWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const henFeatherMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 });
  const henWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.9 });
  const roosterCombMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.8 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.8 });
  const eggMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
  const woodFenceMat = new THREE.MeshStandardMaterial({ color: 0x785338, roughness: 0.95 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 1.0 });

  const animalsList = [];

  // Helper box
  const box = (parent, mat, w, h, d, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (shadow) { m.castShadow = true; m.receiveShadow = true; }
    parent.add(m);
    return m;
  };

  // ═════════════════════════════════════════════════════════════════
  // ─── 1. PASTURE FENCING & STRUCTURES ─────────────────────────────
  // ═════════════════════════════════════════════════════════════════
  const fenceGroup = new THREE.Group();
  const fRadius = 14;
  const fPosts = 24;
  for (let i = 0; i < fPosts; i++) {
    const angle = (i / fPosts) * Math.PI * 2;
    const fx = pasture.x + Math.cos(angle) * fRadius;
    const fz = pasture.z + Math.sin(angle) * fRadius;
    const fy = terrainHeightAt(fx, fz);

    // Fence post
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.2, 6), woodFenceMat);
    post.position.set(fx, fy + 0.6, fz);
    post.castShadow = true;
    fenceGroup.add(post);

    // Horizontal rails
    const nextAngle = ((i + 1) / fPosts) * Math.PI * 2;
    const nfx = pasture.x + Math.cos(nextAngle) * fRadius;
    const nfz = pasture.z + Math.sin(nextAngle) * fRadius;
    const nfy = terrainHeightAt(nfx, nfz);
    
    // Gate gap
    if (i !== 0) {
      const midX = (fx + nfx) / 2, midZ = (fz + nfz) / 2, midY = (fy + nfy) / 2;
      const rDist = Math.hypot(nfx - fx, nfz - fz);
      const rAngle = Math.atan2(nfx - fx, nfz - fz);

      for (const rh of [0.4, 0.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, rDist), woodFenceMat);
        rail.position.set(midX, midY + rh, midZ);
        rail.rotation.y = rAngle;
        fenceGroup.add(rail);
      }
    }
  }
  group.add(fenceGroup);

  // Hay Bales in Pasture
  for (const [hx, hz, rot] of [[pasture.x - 6, pasture.z - 4, 0.4], [pasture.x - 7.5, pasture.z - 3.5, -0.6], [pasture.x + 8, pasture.z - 6, 0.9]]) {
    const hy = terrainHeightAt(hx, hz);
    const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.3, 12), hayMat);
    bale.rotation.z = Math.PI / 2;
    bale.rotation.y = rot;
    bale.position.set(hx, hy + 0.65, hz);
    bale.castShadow = true;
    group.add(bale);
  }

  // Water & Feed Trough
  {
    const tx = pasture.x + 2, tz = pasture.z + 4;
    const ty = terrainHeightAt(tx, tz);
    box(group, woodFenceMat, 2.4, 0.45, 0.8, tx, ty + 0.25, tz);
    const waterFill = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.8 }));
    waterFill.rotation.x = -Math.PI / 2;
    waterFill.position.set(tx, ty + 0.42, tz);
    group.add(waterFill);
  }

  // ═════════════════════════════════════════════════════════════════
  // ─── 2. DAIRY COWS (Bella & Daisy) 🐄 ─────────────────────────────
  // ═════════════════════════════════════════════════════════════════
  function createCow(cx, cz, baseAngle) {
    const cow = new THREE.Group();
    // Torso (Black and white patched)
    const body = box(cow, whiteMat, 1.3, 1.2, 2.3, 0, 1.2, 0);
    // Black patches
    box(body, blackMat, 1.32, 0.7, 0.9, 0, 0.15, 0.3, false);
    box(body, blackMat, 1.32, 0.5, 0.6, 0, -0.2, -0.6, false);

    // Udder & Teats
    box(cow, pinkMuzzleMat, 0.6, 0.35, 0.6, 0, 0.6, -0.4);

    // 4 Legs with hooves
    const legs = [];
    for (const lx of [-0.45, 0.45]) {
      for (const lz of [-0.8, 0.8]) {
        const leg = new THREE.Group();
        box(leg, whiteMat, 0.22, 0.9, 0.22, 0, -0.45, 0);
        box(leg, blackMat, 0.24, 0.18, 0.24, 0, -0.85, 0); // Hoof
        leg.position.set(lx, 0.9, lz);
        cow.add(leg);
        legs.push(leg);
      }
    }

    // Head and Neck Group
    const headG = new THREE.Group();
    headG.position.set(0, 1.5, 1.1);
    box(headG, whiteMat, 0.65, 0.75, 0.75, 0, 0.2, 0.3); // Head
    box(headG, blackMat, 0.66, 0.4, 0.4, 0, 0.35, 0.3, false); // Eye patch
    box(headG, pinkMuzzleMat, 0.55, 0.35, 0.4, 0, -0.05, 0.6); // Muzzle
    // Horns
    for (const hx of [-0.35, 0.35]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), hornMat);
      horn.position.set(hx, 0.65, 0.3);
      horn.rotation.z = hx < 0 ? 0.35 : -0.35;
      headG.add(horn);
    }
    // Ears
    for (const ex of [-0.42, 0.42]) {
      const ear = box(headG, pinkMuzzleMat, 0.25, 0.12, 0.1, ex, 0.45, 0.2);
      ear.rotation.z = ex < 0 ? -0.2 : 0.2;
    }
    cow.add(headG);

    // Swishing Tail
    const tailG = new THREE.Group();
    tailG.position.set(0, 1.6, -1.15);
    box(tailG, whiteMat, 0.08, 0.75, 0.08, 0, -0.35, 0);
    box(tailG, blackMat, 0.14, 0.25, 0.14, 0, -0.75, 0); // Tail tuft
    cow.add(tailG);

    cow.position.set(cx, terrainHeightAt(cx, cz), cz);
    cow.rotation.y = baseAngle;
    group.add(cow);

    animalsList.push({
      type: 'cow',
      group: cow,
      head: headG,
      tail: tailG,
      legs,
      baseX: cx,
      baseZ: cz,
      angle: baseAngle,
      timer: Math.random() * 10,
    });
  }
  createCow(pasture.x - 4, pasture.z - 2, 0.6);
  createCow(pasture.x + 3, pasture.z + 1, -1.2);

  // ═════════════════════════════════════════════════════════════════
  // ─── 3. NOBLE HORSE (Apollo) 🐎 ─────────────────────────────────
  // ═════════════════════════════════════════════════════════════════
  function createHorse(hx, hz) {
    const horse = new THREE.Group();
    // Torso
    const body = box(horse, horseCoatMat, 1.1, 1.3, 2.6, 0, 1.5, 0);
    // Saddle
    box(body, saddleLeatherMat, 1.15, 0.3, 1.1, 0, 0.68, -0.1);

    // Legs
    const legs = [];
    for (const lx of [-0.4, 0.4]) {
      for (const lz of [-0.9, 0.9]) {
        const leg = new THREE.Group();
        box(leg, horseCoatMat, 0.2, 1.2, 0.2, 0, -0.6, 0);
        box(leg, blackMat, 0.22, 0.2, 0.22, 0, -1.15, 0); // Hoof
        leg.position.set(lx, 1.2, lz);
        horse.add(leg);
        legs.push(leg);
      }
    }

    // Arched Neck & Head
    const neckG = new THREE.Group();
    neckG.position.set(0, 1.8, 1.2);
    box(neckG, horseCoatMat, 0.55, 1.1, 0.75, 0, 0.5, 0.3); // Neck
    box(neckG, horseManeMat, 0.15, 1.1, 0.2, 0, 0.55, 0.0); // Mane
    const head = box(neckG, horseCoatMat, 0.5, 0.6, 0.9, 0, 0.95, 0.65); // Head
    box(neckG, blackMat, 0.45, 0.35, 0.3, 0, 0.8, 1.05); // Muzzle
    // Ears
    for (const ex of [-0.2, 0.2]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), horseCoatMat);
      ear.position.set(ex, 1.35, 0.5);
      neckG.add(ear);
    }
    horse.add(neckG);

    // Flowing Tail
    const tailG = new THREE.Group();
    tailG.position.set(0, 2.0, -1.3);
    box(tailG, horseManeMat, 0.15, 1.1, 0.2, 0, -0.55, -0.1);
    horse.add(tailG);

    horse.position.set(hx, terrainHeightAt(hx, hz), hz);
    group.add(horse);

    animalsList.push({
      type: 'horse',
      group: horse,
      neck: neckG,
      tail: tailG,
      legs,
      baseX: hx,
      baseZ: hz,
      angle: 1.8,
      timer: 0,
    });
  }
  createHorse(pasture.x + 6, pasture.z - 5);

  // ═════════════════════════════════════════════════════════════════
  // ─── 4. PLAYFUL GOATS (Pip & Hazel) 🐐 ──────────────────────────
  // ═════════════════════════════════════════════════════════════════
  // Wooden Goat Climbing Play Platform
  {
    const gx = pasture.x - 6, gz = pasture.z + 6;
    const gy = terrainHeightAt(gx, gz);
    box(group, woodFenceMat, 3.2, 0.8, 2.2, gx, gy + 0.4, gz);
    box(group, woodFenceMat, 1.6, 0.8, 1.6, gx, gy + 1.2, gz); // 2nd Tier
    // Climbing ramp
    const ramp = box(group, woodFenceMat, 1.2, 0.1, 2.8, gx + 2.0, gy + 0.6, gz);
    ramp.rotation.z = -0.35;
  }

  function createGoat(gx, gz) {
    const goat = new THREE.Group();
    box(goat, goatMat, 0.75, 0.7, 1.3, 0, 0.8, 0); // Body
    // Legs
    for (const lx of [-0.25, 0.25]) {
      for (const lz of [-0.45, 0.45]) {
        box(goat, goatMat, 0.12, 0.65, 0.12, lx, 0.32, lz);
      }
    }
    // Head with Horns & Goatee
    const headG = new THREE.Group();
    headG.position.set(0, 1.1, 0.65);
    box(headG, goatMat, 0.38, 0.45, 0.5, 0, 0.15, 0.2);
    box(headG, whiteMat, 0.1, 0.22, 0.15, 0, -0.15, 0.35); // Goatee beard
    for (const hx of [-0.15, 0.15]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.32, 6), hornMat);
      horn.position.set(hx, 0.45, 0.1);
      horn.rotation.x = -0.4;
      horn.rotation.z = hx < 0 ? -0.2 : 0.2;
      headG.add(horn);
    }
    goat.add(headG);

    goat.position.set(gx, terrainHeightAt(gx, gz), gz);
    group.add(goat);

    animalsList.push({
      type: 'goat',
      group: goat,
      head: headG,
      baseX: gx,
      baseZ: gz,
      timer: Math.random() * 5,
    });
  }
  createGoat(pasture.x - 5.5, pasture.z + 5.5);
  createGoat(pasture.x - 3.5, pasture.z + 7.5);

  // ═════════════════════════════════════════════════════════════════
  // ─── 5. PORCH & HOUSE CATS (Milo & Cleo) 🐈 ─────────────────────
  // ═════════════════════════════════════════════════════════════════
  function createCat(cx, cz, mat, name) {
    const cat = new THREE.Group();
    box(cat, mat, 0.3, 0.25, 0.6, 0, 0.22, 0); // Body
    // Legs
    for (const lx of [-0.1, 0.1]) {
      for (const lz of [-0.2, 0.2]) {
        box(cat, mat, 0.08, 0.18, 0.08, lx, 0.09, lz);
      }
    }
    // Head with pointed ears
    const headG = new THREE.Group();
    headG.position.set(0, 0.32, 0.3);
    box(headG, mat, 0.26, 0.24, 0.26, 0, 0, 0);
    for (const ex of [-0.09, 0.09]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 4), mat);
      ear.position.set(ex, 0.16, 0.02);
      headG.add(ear);
    }
    cat.add(headG);

    // Curling Tail
    const tailG = new THREE.Group();
    tailG.position.set(0, 0.3, -0.3);
    const tailMesh = box(tailG, mat, 0.06, 0.38, 0.06, 0, 0.15, -0.1);
    tailMesh.rotation.x = -0.6;
    cat.add(tailG);

    cat.position.set(cx, terrainHeightAt(cx, cz), cz);
    group.add(cat);

    animalsList.push({
      type: 'cat',
      name,
      group: cat,
      tail: tailG,
      baseX: cx,
      baseZ: cz,
      timer: Math.random() * 6,
    });
  }
  createCat(2.8, 8.2, catGingerMat, 'Milo'); // On front porch
  createCat(-2.5, 4.5, catWhiteMat, 'Cleo'); // In living lounge

  // ═════════════════════════════════════════════════════════════════
  // ─── 6. HEN COOP, HENS, ROOSTER & CHICKS 🐔🐓🐥 ──────────────────
  // ═════════════════════════════════════════════════════════════════
  // Chicken Coop House
  const coopX = -14, coopZ = 30;
  const coopY = terrainHeightAt(coopX, coopZ);
  box(group, woodFenceMat, 3.6, 2.2, 2.8, coopX, coopY + 1.2, coopZ);
  const coopRoof = box(group, new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 }),
    4.0, 0.25, 3.2, coopX, coopY + 2.35, coopZ);
  coopRoof.rotation.z = 0.08;
  // Coop entry ramp
  const coopRamp = box(group, woodFenceMat, 0.8, 0.08, 1.8, coopX, coopY + 0.45, coopZ + 1.8);
  coopRamp.rotation.x = 0.4;
  // Nesting boxes with golden eggs
  for (let n = 0; n < 3; n++) {
    box(group, woodFenceMat, 0.6, 0.3, 0.5, coopX - 0.8 + n * 0.8, coopY + 0.6, coopZ - 0.9);
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eggMat);
    egg.position.set(coopX - 0.8 + n * 0.8, coopY + 0.8, coopZ - 0.9);
    group.add(egg);
  }

  // Rooster 🐓
  function createRooster(rx, rz) {
    const r = new THREE.Group();
    box(r, henFeatherMat, 0.35, 0.4, 0.5, 0, 0.38, 0); // Body
    box(r, roosterCombMat, 0.08, 0.16, 0.2, 0, 0.68, 0.25); // Comb
    box(r, beakMat, 0.08, 0.08, 0.15, 0, 0.55, 0.36); // Beak
    // Tail plumes
    const tail = box(r, new THREE.MeshStandardMaterial({ color: 0x1e3a5f }), 0.08, 0.4, 0.4, 0, 0.6, -0.35);
    tail.rotation.x = 0.6;
    for (const lx of [-0.1, 0.1]) box(r, beakMat, 0.04, 0.25, 0.04, lx, 0.12, 0);

    r.position.set(rx, terrainHeightAt(rx, rz), rz);
    group.add(r);
    animalsList.push({ type: 'rooster', group: r, timer: 0 });
  }
  createRooster(coopX + 1.6, coopZ + 1.2);

  // 4 Hens 🐔
  for (let hi = 0; hi < 4; hi++) {
    const hen = new THREE.Group();
    const hMat = hi % 2 === 0 ? henFeatherMat : henWhiteMat;
    box(hen, hMat, 0.32, 0.32, 0.45, 0, 0.28, 0);
    box(hen, roosterCombMat, 0.06, 0.1, 0.12, 0, 0.48, 0.2); // Small comb
    box(hen, beakMat, 0.06, 0.06, 0.12, 0, 0.4, 0.3); // Beak
    for (const lx of [-0.08, 0.08]) box(hen, beakMat, 0.04, 0.2, 0.04, lx, 0.1, 0);

    const hx = coopX + (Math.random() - 0.5) * 4.5;
    const hz = coopZ + 1.5 + Math.random() * 3.5;
    hen.position.set(hx, terrainHeightAt(hx, hz), hz);
    group.add(hen);
    animalsList.push({ type: 'hen', group: hen, baseX: hx, baseZ: hz, timer: Math.random() * 5 });
  }

  // 3 Baby Chicks 🐥
  for (let ci = 0; ci < 3; ci++) {
    const chick = new THREE.Group();
    box(chick, henWhiteMat, 0.16, 0.16, 0.2, 0, 0.12, 0);
    box(chick, beakMat, 0.04, 0.04, 0.06, 0, 0.16, 0.12);
    const cx = coopX - 1.2 + ci * 0.4;
    const cz = coopZ + 2.5;
    chick.position.set(cx, terrainHeightAt(cx, cz), cz);
    group.add(chick);
    animalsList.push({ type: 'chick', group: chick, timer: ci * 1.5 });
  }

  return {
    group,
    animals: animalsList,
  };
}

/**
 * Updates animations and behaviors for the animal kingdom:
 * - Cows chewing cud & swishing tails
 * - Horse trotting & tossing mane
 * - Goats turning & hopping
 * - Cats stretching & curling tails
 * - Hens pecking for corn
 */
export function updateAnimals(animalSystem, dt, t) {
  if (!animalSystem || !animalSystem.animals) return;

  for (const a of animalSystem.animals) {
    a.timer += dt;

    if (a.type === 'cow') {
      // Chewing & head bobbing
      a.head.rotation.x = Math.sin(t * 1.8 + a.timer) * 0.12 + 0.15;
      a.head.rotation.y = Math.sin(t * 0.6 + a.timer) * 0.18;
      // Tail swishing
      a.tail.rotation.z = Math.sin(t * 2.5 + a.timer) * 0.35;
    } else if (a.type === 'horse') {
      // Horse pacing/trotting around paddock
      const paceAngle = t * 0.25;
      a.group.position.x = a.baseX + Math.cos(paceAngle) * 3.5;
      a.group.position.z = a.baseZ + Math.sin(paceAngle) * 2.5;
      a.group.position.y = terrainHeightAt(a.group.position.x, a.group.position.z);
      a.group.rotation.y = -paceAngle + Math.PI / 2;

      // Leg trot swing
      const legSwing = Math.sin(t * 5.0) * 0.35;
      a.legs[0].rotation.x = legSwing;
      a.legs[1].rotation.x = -legSwing;
      a.legs[2].rotation.x = -legSwing;
      a.legs[3].rotation.x = legSwing;
      // Tail flick
      a.tail.rotation.z = Math.sin(t * 3.2) * 0.25;
    } else if (a.type === 'goat') {
      a.head.rotation.y = Math.sin(t * 1.2 + a.timer) * 0.3;
      a.head.rotation.x = Math.sin(t * 2.0) * 0.1;
    } else if (a.type === 'cat') {
      a.tail.rotation.y = Math.sin(t * 2.2 + a.timer) * 0.45;
      a.tail.rotation.z = Math.sin(t * 1.5) * 0.2;
    } else if (a.type === 'hen' || a.type === 'rooster') {
      // Pecking ground for grains
      if (Math.sin(t * 3.5 + a.timer) > 0.4) {
        a.group.rotation.x = 0.45; // Pecking down
      } else {
        a.group.rotation.x = 0.0;
      }
    } else if (a.type === 'chick') {
      a.group.position.y = terrainHeightAt(a.group.position.x, a.group.position.z) + Math.abs(Math.sin(t * 6.0 + a.timer)) * 0.08;
    }
  }
}
