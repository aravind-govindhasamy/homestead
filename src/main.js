import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { terrain, terrainHeightAt, sculptAt, SPOTS } from './terrain.js';
import {
  sky, sun, moon, hemi, updateDay, configureRenderer, buildScenery, updateEnvironment,
  CAMPFIRE, weather, getSeason, SEASONS,
} from './environment.js';
import { createHouse, groundAt, houseSurfaceAt } from './house.js';
import {
  createDuplex, duplexInteriorAt, updateDuplex, DUPLEX_SCALE, DUPLEX_LEVELS,
} from './duplex.js';
import { createFarm, updateFarm, interactFarm, plots } from './farm.js';
import { createAnimals, updateAnimals } from './animals.js';
import { createPlayer, updatePlayer } from './player.js';
import { createDog, updateDog } from './dog.js';
import {
  MODULE_DEFS, snap, moduleGroup, makeModuleMesh,
  placeModule, removeModuleByMesh, reglueModules,
} from './buildings.js';
import { npcs, updateNPC, getGreeting } from './npcs.js';
import { saveGame, loadGame } from './save.js';
import { initAudio, updateAudio, setMuted, playStep } from './audio.js';
import { simulateOfflineProgress, GAME_HOURS_PER_SEC } from './simulation.js';

// ---------- scene core ----------
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfd4e0, 90, 320);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
configureRenderer(renderer);
document.body.appendChild(renderer.domElement);

// Post-processing
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.55, 0.85);
const outputPass = new OutputPass();
const smaaPass = new SMAAPass(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio());

composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);
composer.addPass(smaaPass);

// Residences & structures
const house = createHouse();
const duplex = createDuplex();
const farm = createFarm();
const animalSystem = createAnimals();
const player = createPlayer();
const playerTorch = new THREE.PointLight(0xffc98a, 0, 7, 2);
playerTorch.position.set(0.4, 1.7, 0);
player.group.add(playerTorch);
const dog = createDog();


// Stone Garden Pathway connecting Main House to Duplex
const pathGroup = new THREE.Group();
const pathStoneMat = new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95 });
for (let p = 0; p <= 16; p++) {
  const px = 7.0 + p * 1.2;
  const pz = Math.sin(p * 0.4) * 1.5;
  const py = terrainHeightAt(px, pz);
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.55 + Math.random() * 0.15, 0.6, 0.08, 8), pathStoneMat);
  stone.position.set(px, py + 0.04, pz);
  stone.rotation.y = Math.random() * Math.PI;
  stone.receiveShadow = true;
  pathGroup.add(stone);
}

// fishing bobber: red/white float that bobs on the pond while casting
const bobber = new THREE.Mesh(
  new THREE.SphereGeometry(0.09, 8, 6),
  new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 0.4 })
);
bobber.visible = false;
scene.add(sky, sun, moon, hemi, terrain, moduleGroup, house, duplex, pathGroup, farm, animalSystem.group, buildScenery(),
  player.group, dog.group, bobber, ...npcs.map(n => n.group));


const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = Math.PI / 2.05;
controls.maxDistance = 180;
controls.enabled = false;

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// ---------- state ----------
let dayTime = 8; // hours, 0..24
let harvested = 0;
let day = 1;
let energy = 100;
let hunger = 100;
let harmony = 85; // Work-Life Harmony meter (0..100)
let quality = 'balanced'; // 'ultra' | 'balanced' | 'eco'
let cameraMode = 'smart'; // 'smart' (auto 1st person inside) | 'first' | 'third'
let isFirstPerson = false;
let mode = 'play';
let brushDir = 1;
let buildType = 'wall';
let camYaw = 0.6, camPitch = 0.25, camDist = 8;
let wasRaining = false;
let fishing = false, fishTimer = 0, fishCount = 0;
let farmSkill = 0, fishSkill = 0;
let stepTimer = 0;
let dayness = 0;
let gpEWasDown = false, gpRun = false, gpIndex = -1; // gamepad state
let lastNpcToast = -60, lastWildlifeMin = -1, lastFestSeason = -1, lastGiftDay = 0;
let lastDogFeed = -99;
let dailyHarvests = 0, dailyCatches = 0, dailyTalks = 0;
const npcGifts = [];
const particleBursts = [];
let muted = false;
const achievements = new Set();
const input = { fwd: 0, side: 0, run: false };
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let ghost = null;
let sculpting = false;
let dragging = false;
let isTabHidden = false;
let bgInterval = null;

// FPS tracking
let frameCount = 0, lastFpsUpdate = 0;

const $ = id => document.getElementById(id);
function toast(msg, duration = 1600) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.opacity = 1;
  el.style.color = '';
  clearTimeout(el._t);
  el._t = setTimeout(() => (el.style.opacity = 0), duration);
}
function achieve(id, msg) {
  if (achievements.has(id)) return;
  achievements.add(id);
  const el = $('toast');
  if (!el) return;
  el.textContent = `🏆 ${msg}`;
  el.style.opacity = 1;
  el.style.color = '#ffd700';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = 0; el.style.color = ''; }, 3800);
}

function addBurst(x, y, z, color) {
  if (quality === 'eco') return;
  const count = quality === 'ultra' ? 24 : 14;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pos.set([x, y, z], i * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size: 6, sizeAttenuation: false, transparent: true, depthWrite: false });
  const vel = Array.from({ length: count }, () => new THREE.Vector3((Math.random() - .5) * 5, Math.random() * 5 + 2, (Math.random() - .5) * 5));
  scene.add(new THREE.Points(geo, mat));
  particleBursts.push({ pts: scene.children[scene.children.length - 1], geo, mat, vel, life: 0 });
}

// start audio on first interaction
renderer.domElement.addEventListener('pointerdown', () => { if (!muted) initAudio(); }, { once: true });

// ---------- Quality & Performance Presets ----------
function applyQuality(newQuality) {
  quality = newQuality;
  const btn = $('quality-btn');
  if (btn) {
    const labels = { ultra: '💎 Ultra', balanced: '⚡ Balanced', eco: '🌱 Eco Saver' };
    btn.textContent = labels[quality] || '⚡ Balanced';
  }

  if (quality === 'ultra') {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    sun.shadow.mapSize.set(2048, 2048);
    bloomPass.enabled = true;
    smaaPass.enabled = true;
  } else if (quality === 'balanced') {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    renderer.shadowMap.enabled = true;
    sun.shadow.mapSize.set(1024, 1024);
    bloomPass.enabled = true;
    smaaPass.enabled = false;
  } else if (quality === 'eco') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    bloomPass.enabled = false;
    smaaPass.enabled = false;
  }
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
}

const QUALITY_ORDER = ['ultra', 'balanced', 'eco'];
$('quality-btn').onclick = () => {
  const nextIdx = (QUALITY_ORDER.indexOf(quality) + 1) % QUALITY_ORDER.length;
  applyQuality(QUALITY_ORDER[nextIdx]);
  toast(`Graphics mode: ${quality.toUpperCase()}`);
};

// ---------- Camera View Mode (First-Person vs Third-Person) ----------
function updateCameraViewButton() {
  const btn = $('cam-view-btn');
  if (!btn) return;
  const labels = {
    smart: '👁️ Smart FPV',
    first: '🎥 1st Person',
    third: '🔭 3rd Person',
  };
  btn.textContent = labels[cameraMode] || '👁️ Smart FPV';
}

function cycleCameraMode() {
  const modes = ['smart', 'first', 'third'];
  const nextIdx = (modes.indexOf(cameraMode) + 1) % modes.length;
  cameraMode = modes[nextIdx];
  updateCameraViewButton();
  const desc = {
    smart: 'Camera: Smart FPV (auto 1st-person indoors) 🏡',
    first: 'Camera: First-Person View 👁️',
    third: 'Camera: Third-Person Follow 🔭',
  };
  toast(desc[cameraMode]);
}

$('cam-view-btn').onclick = cycleCameraMode;

const VILLA_TOUR_STOPS = [
  { name: 'Grand entrance', x: 5.0, z: 10.0, level: 'ground', yaw: 0 },
  { name: 'Double-height living salon', x: 5.5, z: 5.8, level: 'ground', yaw: Math.PI },
  { name: 'Guest bedroom suite', x: -1.5, z: -2.0, level: 'ground', yaw: 1.5 },
  { name: 'Grand staircase', x: -0.8, z: 3.1, level: 'ground', yaw: Math.PI },
  { name: 'Upper gallery landing', x: -0.8, z: -2.6, level: 'upper', yaw: Math.PI },
  { name: 'Royal master suite', x: 2.0, z: -9.0, level: 'upper', yaw: -1.4 },
  { name: 'Bedroom three', x: -1.5, z: 4.0, level: 'upper', yaw: 1.4 },
  { name: 'VIP looping cinema', x: -5.2, z: -7.1, level: 'upper', yaw: 0 },
  { name: 'Sky lounge terrace', x: 5.2, z: 6.5, level: 'upper', yaw: 0 },
];
let villaTourIndex = -1;
$('villa-tour').onclick = () => {
  villaTourIndex = (villaTourIndex + 1) % VILLA_TOUR_STOPS.length;
  const stop = VILLA_TOUR_STOPS[villaTourIndex];
  player.x = SPOTS.duplex.x + stop.x * DUPLEX_SCALE.x;
  player.z = SPOTS.duplex.z + stop.z * DUPLEX_SCALE.z;
  player.y = SPOTS.duplex.h + DUPLEX_LEVELS[stop.level];
  camYaw = stop.yaw;
  camPitch = 0.12;
  camDist = 5.5;
  setMode('play');
  toast(`Villa tour: ${stop.name}`, 2200);
};

// ---------- modes ----------
const HINTS = {
  play: 'WASD move · Shift run · drag look · V toggle 1st/3rd person · E interact',
  orbit: 'Drag to orbit · scroll zoom · right-drag pan',
  sculpt: 'Left-drag to sculpt terrain · scroll zoom',
  build: 'Click to place · right-click to remove · scroll zoom',
};
function setMode(m) {
  mode = m;
  ['play', 'orbit', 'sculpt', 'build'].forEach(x => $('mode-' + x).classList.toggle('active', x === m));
  $('sculpt-opts').hidden = m !== 'sculpt';
  $('build-opts').hidden = m !== 'build';
  $('hint').textContent = HINTS[m];
  controls.enabled = m !== 'play';
  controls.enableRotate = m === 'orbit';
  controls.enablePan = m === 'orbit';
  if (m !== 'play') controls.target.set(player.x, terrainHeightAt(player.x, player.z) + 1, player.z);
  if (ghost) { scene.remove(ghost); ghost = null; }
  if (m === 'build') { ghost = makeModuleMesh(buildType, true); scene.add(ghost); }
}
$('mode-play').onclick = () => setMode('play');
$('mode-orbit').onclick = () => setMode('orbit');
$('mode-sculpt').onclick = () => setMode('sculpt');
$('mode-build').onclick = () => setMode('build');
$('brush-raise').onclick = () => { brushDir = 1; $('brush-raise').classList.add('active'); $('brush-lower').classList.remove('active'); };
$('brush-lower').onclick = () => { brushDir = -1; $('brush-lower').classList.add('active'); $('brush-raise').classList.remove('active'); };
for (const t of ['wall', 'floor', 'roof']) {
  $('mod-' + t).onclick = () => {
    buildType = t;
    ['wall', 'floor', 'roof'].forEach(x => $('mod-' + x).classList.toggle('active', x === t));
    if (ghost) { scene.remove(ghost); ghost = makeModuleMesh(t, true); scene.add(ghost); }
  };
}
$('mute').onclick = () => { muted = !muted; setMuted(muted); $('mute').textContent = muted ? '🔇' : '🔊'; };

function getCurrentSaveState() {
  return {
    dayTime,
    player,
    harvested,
    day,
    energy,
    hunger,
    harmony,
    farmSkill,
    fishSkill,
    fishCount,
    quality,
  };
}

$('save').onclick = () => {
  saveGame(getCurrentSaveState());
  toast('Game saved 💾');
};

$('load').onclick = () => {
  const s = loadGame();
  if (!s) { toast('No valid save found'); return; }
  applyLoadedState(s);
  toast('Game loaded 📂');
};

function applyLoadedState(s) {
  dayTime = s.dayTime;
  player.x = s.player.x; player.z = s.player.z;
  player.y = s.player.y;
  harvested = s.harvested;
  day = s.day;
  energy = s.energy;
  if (s.hunger !== undefined) hunger = s.hunger;
  if (s.harmony !== undefined) harmony = s.harmony;
  if (s.farmSkill !== undefined) farmSkill = s.farmSkill;
  if (s.fishSkill !== undefined) fishSkill = s.fishSkill;
  if (s.fishCount !== undefined) fishCount = s.fishCount;
  if (s.quality) applyQuality(s.quality);
}

// ---------- Initial Offline Catch-Up on Boot ----------
function initSaveAndOfflineProgression() {
  const s = loadGame();
  if (!s) {
    applyQuality('balanced');
    return;
  }
  applyLoadedState(s);

  if (s.lastTimestamp) {
    const report = simulateOfflineProgress(s, s.lastTimestamp, Date.now());
    if (report && report.elapsedRealSec >= 15) {
      day = report.newDay;
      dayTime = report.newDayTime;
      energy = report.newEnergy;
      hunger = report.newHunger;
      harmony = report.newHarmony;
      harvested = report.newHarvested;
      showOfflineModal(report);
    }
  }
}

function showOfflineModal(report) {
  const modal = $('offline-modal');
  if (!modal) return;
  $('offline-time').textContent = `Away for ${report.timeAwayStr} · ${report.daysPassed} in-game day${report.daysPassed !== 1 ? 's' : ''} passed`;
  
  const details = [];
  if (report.cropsMatured > 0) details.push(`🌾 ${report.cropsMatured} crops flourished and matured.`);
  if (report.aliceHarvested > 0) details.push(`👩‍🌾 Alice tended the farm and gathered ${report.aliceHarvested} harvest baskets.`);
  if (report.honeyPots > 0) details.push(`🍯 Bob cared for the hives and collected ${report.honeyPots} honey pots.`);
  if (report.charlieSurveys > 0) details.push(`📐 Charlie maintained the pads and surveyed the property.`);
  details.push(`🐕 Biscuit kept a loyal watch over your homestead.`);
  
  $('offline-details').innerHTML = details.map(d => `<div>• ${d}</div>`).join('');
  modal.style.display = 'block';
}

$('offline-close-btn').onclick = () => {
  $('offline-modal').style.display = 'none';
  toast('Welcome back! 🌿', 2000);
};

// ---------- Tab Visibility & Low-Resource Background Mode ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    isTabHidden = true;
    saveGame(getCurrentSaveState());
    
    bgInterval = setInterval(() => {
      const bgDt = 1.0;
      dayTime = (dayTime + bgDt * GAME_HOURS_PER_SEC) % 24;
      updateFarm(bgDt);
    }, 1000);
  } else {
    isTabHidden = false;
    if (bgInterval) {
      clearInterval(bgInterval);
      bgInterval = null;
    }
  }
});

setInterval(() => {
  if (!isTabHidden) saveGame(getCurrentSaveState());
}, 20000);

window.addEventListener('beforeunload', () => {
  saveGame(getCurrentSaveState());
});

// ---------- input ----------
const KEYMAP = { KeyW: 'fwd+', KeyS: 'fwd-', KeyD: 'side+', KeyA: 'side-' };
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code in KEYMAP) {
    const k = KEYMAP[e.code];
    input[k.slice(0, -1)] += k.endsWith('+') ? 1 : -1;
  } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    input.run = true;
  } else if (e.code === 'KeyV' && mode === 'play') {
    cycleCameraMode();
  } else if (e.code === 'KeyE' && mode === 'play') {
    doEAction();
  }
});

function doEAction() {
  const isNight = dayTime >= 20 || dayTime < 5;
  const friend = npcs.find(n => Math.hypot(n.x - player.x, n.z - player.z) < 2.5);
  const nearDog = Math.hypot(player.x - dog.x, player.z - dog.z) < 2.2;
  const nearPond = Math.hypot(player.x - SPOTS.pond.x, player.z - SPOTS.pond.z) < SPOTS.pond.r + 3;
  
  // Main House Furniture Zones
  const nearKitchen = Math.hypot(player.x - (SPOTS.house.x + 4.2), player.z - (SPOTS.house.z - 4.5)) < 3.2;
  const nearDining = Math.hypot(player.x - (SPOTS.house.x + 4.2), player.z - (SPOTS.house.z + 3.2)) < 2.6;
  const nearLivingSofa = Math.hypot(player.x - (SPOTS.house.x - 3.8), player.z - (SPOTS.house.z + 3.0)) < 2.6;
  const nearBed = Math.hypot(player.x - (SPOTS.house.x - 4.2), player.z - (SPOTS.house.z - 4.0)) < 2.8;
  const nearPuja = Math.hypot(player.x - (SPOTS.house.x - 5.5), player.z - (SPOTS.house.z + 5.5)) < 2.2;
  const nearBookshelf = Math.hypot(player.x - (SPOTS.house.x - 2.4), player.z - (SPOTS.house.z + 5.0)) < 2.2;
  const nearVerandahBench = Math.hypot(player.x - (SPOTS.house.x + 2.6), player.z - (SPOTS.house.z + 7.8)) < 2.4;
  const nearPondBench = Math.hypot(player.x + 15, player.z + 10.6) < 3;

  // Grand Luxury Villa Zones
  const dupBase = SPOTS.duplex || { x: 30, z: 0 };
  const onVillaUpper = (player.y ?? groundAt(player.x, player.z)) > (dupBase.h ?? 0.1) + 3.2;
  const villaDistance = (lx, lz) => Math.hypot(
    player.x - (dupBase.x + lx * DUPLEX_SCALE.x),
    player.z - (dupBase.z + lz * DUPLEX_SCALE.z),
  );
  const nearVillaPool = villaDistance(-5.2, 4.2) < 5.5;
  const nearVillaCinema = villaDistance(-5.2, -11.0) < 5.5;
  const nearVillaTerrace = villaDistance(5.2, 5.5) < 5.5;
  const nearVillaMasterBed = villaDistance(5.5, -11.5) < 5.5;
  const nearVillaCourtyard = villaDistance(5.5, -2.8) < 5.0;
  const nearVillaKitchen = villaDistance(-4.5, -10.8) < 5.5;
  const nearVillaLiving = villaDistance(5.5, 4.2) < 5.5;
  const nearVillaCars = villaDistance(-5.2, 10.5) < 6.0;

  // Animal Pasture & Sanctuary Zones
  const pasture = SPOTS.pasture || { x: -36, z: -10 };
  const nearCow = Math.hypot(player.x - (pasture.x - 4), player.z - (pasture.z - 2)) < 3.8 || Math.hypot(player.x - (pasture.x + 3), player.z - (pasture.z + 1)) < 3.8;
  const nearHorse = Math.hypot(player.x - (pasture.x + 6), player.z - (pasture.z - 5)) < 4.2;
  const nearGoats = Math.hypot(player.x - (pasture.x - 5.5), player.z - (pasture.z + 5.5)) < 3.6;
  const nearCat = Math.hypot(player.x - 2.8, player.z - 8.2) < 2.5 || Math.hypot(player.x + 2.5, player.z - 4.5) < 2.5;
  const nearHenCoop = Math.hypot(player.x - (-14), player.z - 30) < 3.8;
  const nearForestHives = Math.hypot(player.x - SPOTS.hives.x, player.z - SPOTS.hives.z) < 7.0;
  const nearOrchard = Math.hypot(player.x - (SPOTS.farm.x - 15), player.z - (SPOTS.farm.z)) < 6.5;

  if (fishing) {
    toast('Patience… waiting for a bite 🎣');
  } else if (friend) {
    const relGain = harmony > 70 ? 0.6 : 0.4;
    friend.rel = Math.min(5, (friend.rel || 0) + relGain);
    dailyTalks++;
    harmony = Math.min(100, harmony + 8);
    if (friend.rel >= 1 && !achievements.has('friends')) achieve('friends', `Friends with ${friend.name}!`);
    toast(getGreeting(friend));
  } else if (nearVillaPool && !onVillaUpper) {
    energy = Math.min(100, energy + 35);
    harmony = Math.min(100, harmony + 35);
    toast('Swam in the crystal-blue private villa swimming pool! 🏊‍♂️✨');
    addBurst(player.x, groundAt(player.x, player.z) + 0.6, player.z, 0x38bdf8);
  } else if (nearVillaCinema && onVillaUpper) {
    energy = Math.min(100, energy + 25);
    harmony = Math.min(100, harmony + 35);
    toast('Reclined in the VIP Cinema Hall watching a 160" blockbuster movie! 🎬🍿');
  } else if (nearVillaTerrace && onVillaUpper) {
    energy = Math.min(100, energy + 20);
    harmony = Math.min(100, harmony + 30);
    toast('Unwound on the spacious Sky Lounge & Pergola Terrace! 🌿🌇');
  } else if (nearVillaMasterBed && onVillaUpper) {
    if (isNight) {
      toast('🌙 Goodnight in the royal master bedroom suite!', 2400);
      day++; dayTime = 6; energy = 100; harmony = 100; hunger = Math.min(100, hunger + 20);
    } else {
      energy = Math.min(100, energy + 25);
      harmony = Math.min(100, harmony + 25);
      toast('Rested in the grand royal canopy bed. 🛌✨');
    }
  } else if (nearVillaCourtyard && !onVillaUpper) {
    energy = Math.min(100, energy + 20);
    harmony = Math.min(100, harmony + 30);
    toast('Relaxed by the sunlit central courtyard & reflection pond. 🪷🌿');
  } else if (nearVillaKitchen && !onVillaUpper && hunger < 95) {
    hunger = Math.min(100, hunger + 50);
    energy = Math.min(100, energy + 30);
    harmony = Math.min(100, harmony + 35);
    toast('Prepared a 5-star gourmet feast on the marble waterfall island! 🍳🥘');
  } else if (nearVillaLiving && !onVillaUpper) {
    energy = Math.min(100, energy + 20);
    harmony = Math.min(100, harmony + 30);
    toast('Relaxed on the velvet curved sofa beneath the crystal chandelier. 🛋️✨');
  } else if (nearVillaCars && !onVillaUpper) {
    toast('Inspected the 3 luxury vehicles parked in the villa portico driveway. 🚗✨');
  } else if (nearCow) {

    energy = Math.min(100, energy + 30);
    harmony = Math.min(100, harmony + 25);
    hunger = Math.min(100, hunger + 20);
    toast('Milked Bella the dairy cow! Fresh creamy milk gathered 🥛🐄');
    addBurst(player.x, groundAt(player.x, player.z) + 0.6, player.z, 0xffffff);
  } else if (nearHorse) {
    energy = Math.min(100, energy + 25);
    harmony = Math.min(100, harmony + 35);
    toast('Brushed and rode Apollo the noble horse across the meadow! 🐎💨');
  } else if (nearGoats) {
    harmony = Math.min(100, harmony + 20);
    toast('Fed fresh clover to the playful mountain goats! 🐐🌿');
  } else if (nearCat) {
    harmony = Math.min(100, harmony + 18);
    toast('Gently stroked the cozy cat — *Purrrr* 🐱❤️');
  } else if (nearHenCoop) {
    harvested++;
    energy = Math.min(100, energy + 15);
    harmony = Math.min(100, harmony + 20);
    toast('Gathered warm, fresh golden eggs from the hen nesting box! 🥚🐔');
    addBurst(player.x, groundAt(player.x, player.z) + 0.6, player.z, 0xfef3c7);
  } else if (nearForestHives) {
    harvested += 2;
    energy = Math.min(100, energy + 20);
    harmony = Math.min(100, harmony + 40);
    toast('Harvested rich golden honeycomb deep in the pine forest apiary! 🍯🌲');
    addBurst(player.x, groundAt(player.x, player.z) + 0.6, player.z, 0xf59e0b);
  } else if (nearOrchard) {
    hunger = Math.min(100, hunger + 40);
    energy = Math.min(100, energy + 25);
    harmony = Math.min(100, harmony + 25);
    toast('Picked crisp ripe apples and juicy oranges straight from the orchard! 🍎🍊');
    addBurst(player.x, groundAt(player.x, player.z) + 0.6, player.z, 0xef4444);
  } else if (nearLivingSofa) {
    energy = Math.min(100, energy + 20);
    harmony = Math.min(100, harmony + 25);
    toast('Relaxed on the plush living room sofa by the warm fireplace. 🛋️✨');
  } else if (nearDining && hunger < 95) {
    hunger = Math.min(100, hunger + 35);
    harmony = Math.min(100, harmony + 25);
    toast('Enjoyed fresh fruit and fragrant herbal tea at the oak dining table. 🫖🍎');
  } else if (nearKitchen && hunger < 95) {
    const [mealName, hungerBonus, energyBonus] =
      dayTime < 10 ? ['a golden pancake breakfast 🥞', 45, 30] :
      dayTime < 16 ? ['a garden vegetable feast 🥗', 42, 25] :
      dayTime < 21 ? ['a gourmet three-course dinner 🍲', 55, 25] :
                     ['a midnight spiced milk & snack 🫙', 25, 12];
    hunger = Math.min(100, hunger + hungerBonus);
    energy = Math.min(100, energy + energyBonus);
    harmony = Math.min(100, harmony + 30);
    toast(`Cooked and savored ${mealName} in the gourmet kitchen! 🍳🌿`);
  } else if (nearBed) {
    if (isNight) {
      toast(`🌙 Goodnight in the master bed! A peaceful day concludes 🌿`, 2600);
      day++; dayTime = 6; energy = 100; harmony = 100; hunger = Math.min(100, hunger + 20);
    } else {
      energy = Math.min(100, energy + 25);
      harmony = Math.min(100, harmony + 20);
      toast('Took a rejuvenating afternoon power-nap on the king bed. 🛌💤');
    }
  } else if (nearPuja) {
    const quotes = [
      '🪔 You light the brass diya lamp. A tranquil aura envelops your spirit.',
      '🙏 A moment of pure mindfulness, silence, and profound gratitude.',
      '🪔 The holy flame dances gently — grounding your thoughts in the present.',
      '🌸 You place fresh flower petals before the altar.',
      '🙏 Spiritual serenity restored. +15 Energy, +30 Harmony',
    ];
    energy = Math.min(100, energy + 15);
    harmony = Math.min(100, harmony + 30);
    toast(quotes[Math.floor(Math.random() * quotes.length)]);
  } else if (nearBookshelf) {
    const books = [
      '📖 "The Architecture of Natural Harmony" — You gain peaceful insight.',
      '📖 "Tales of Ancient Forests & Stars" — An enchanting story warms your heart.',
      '📖 "The Art of Mindful Homesteading" — Your farming inspiration deepens.',
      '📖 "Medicinal Herbs & Wildflowers" — A fascinating read!'
    ];
    harmony = Math.min(100, harmony + 25);
    toast(books[Math.floor(Math.random() * books.length)]);
  } else if (nearVerandahBench) {
    energy = Math.min(100, energy + 20);
    harmony = Math.min(100, harmony + 25);
    toast('Sat on the traditional Charupadi bench, taking in the panoramic homestead view. 🌿🏡');
  } else if (!isNight && Math.hypot(player.x - CAMPFIRE.x, player.z - CAMPFIRE.z) < 4 && dayness < 0.45 && hunger < 90) {
    hunger = Math.min(100, hunger + 35);
    energy = Math.min(100, energy + 15);
    harmony = Math.min(100, harmony + 20);
    toast('Cooked at the campfire 🍲 — the smell draws everyone closer!');
  } else if (isNight && Math.hypot(player.x - CAMPFIRE.x, player.z - CAMPFIRE.z) < 5) {
    const stars = [
      '⭐ Orion stands tall, sword gleaming.',
      '⭐ The Big Dipper pours starlight over the homestead.',
      '⭐ Cassiopeia traces its W above the horizon.',
      '🌟 A shooting star streaks across the meadow!',
      '⭐ The Pleiades cluster shimmers in the east.',
      '🌟 Jupiter burns bright near the horizon tonight.',
    ];
    energy = Math.min(100, energy + 5);
    harmony = Math.min(100, harmony + 20);
    toast(stars[Math.floor(Math.random() * stars.length)], 2800);
  } else if (nearDog && (day - 1) * 24 + dayTime - lastDogFeed >= 2) {
    lastDogFeed = (day - 1) * 24 + dayTime;
    energy = Math.min(100, energy + 8);
    harmony = Math.min(100, harmony + 15);
    toast('Biscuit wags his tail and leans against you happily! 🐕❤️');
  } else if (nearPondBench) {
    energy = Math.min(100, energy + 18);
    hunger = Math.min(100, hunger + 5);
    harmony = Math.min(100, harmony + 25);
    toast('Sat by the tranquil pond. A wave of peaceful harmony washes over you. 🪷');
  } else if (nearPond) {
    fishing = true;
    fishTimer = Math.max(2.5, 13 - fishSkill * 1.1) * Math.random() + 2;
    harmony = Math.min(100, harmony + 5);
    toast('Casting line into the clear water… 🎣');
  } else if (isNight && Math.hypot(player.x, player.z) < 9) {
    toast('🌙 Goodnight! Entering rest…', 2000);
    day++; dayTime = 6; energy = 100; harmony = 100;
  } else if (energy < 3) {
    toast('Too exhausted… rest on the sofa, bed, or verandah bench 🌿');
  } else {
    const msg = interactFarm(player.x, player.z);
    if (msg && msg.startsWith('harvest:')) {
      harvested++; dailyHarvests++; energy -= 3;
      harmony = Math.max(10, Math.min(100, harmony - 1));
      toast(`Harvested ${msg.slice(8)}! 🎃`);
      addBurst(player.x, groundAt(player.x, player.z) + 0.5, player.z, 0xf3a712);
      if (harvested === 1) achieve('harvest', 'First Harvest!');
      const prevLevel = Math.floor(farmSkill);
      farmSkill = Math.min(10, farmSkill + 0.5);
      const levelUp = { 1: 'Farmer in Training! 🌱', 3: 'Getting the Hang of It 🌾', 5: 'Skilled Farmer! 🎃', 7: 'Expert Grower! 🌻', 10: 'Master of the Land! 👑' };
      if (Math.floor(farmSkill) > prevLevel && levelUp[Math.floor(farmSkill)]) achieve('farm' + Math.floor(farmSkill), levelUp[Math.floor(farmSkill)]);
    } else if (msg) {
      if (msg.startsWith('Planted')) energy -= 2;
      toast(msg);
    }
  }
}

addEventListener('keyup', e => {
  if (e.code in KEYMAP) {
    const k = KEYMAP[e.code];
    input[k.slice(0, -1)] -= k.endsWith('+') ? 1 : -1;
  } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.run = false;
});
addEventListener('blur', () => { input.fwd = 0; input.side = 0; input.run = false; });
addEventListener('gamepaddisconnected', e => {
  if (e.gamepad.index === gpIndex) { gpIndex = -1; $('gp-status').textContent = ''; toast('🎮 Controller disconnected', 1500); }
});

// Poll for gamepad
setInterval(() => {
  const pads = Array.from(navigator.getGamepads?.() ?? []).filter(Boolean);
  const found = pads[0] ?? null;
  if (found && gpIndex < 0) {
    gpIndex = found.index;
    toast(`🎮 Controller ready! Left stick: move · A: interact`, 3000);
    $('gp-status').textContent = '🎮';
  } else if (!found && gpIndex >= 0) {
    gpIndex = -1;
    $('gp-status').textContent = '';
  }
}, 500);

// Gamepad test/debug button
$('gp-test').onclick = () => {
  const panel = $('gp-debug');
  if (panel.style.display !== 'none') { panel.style.display = 'none'; return; }
  panel.style.display = 'block';
  const refresh = () => {
    if (panel.style.display === 'none') return;
    const pads = Array.from(navigator.getGamepads?.() ?? []).filter(Boolean);
    if (!pads.length) {
      panel.innerHTML = '❌ No gamepad detected.<br>Plug in controller &amp; press any button.';
    } else {
      panel.innerHTML = pads.map(p => {
        const axes = Array.from(p.axes).map((v, i) => `A${i}:${v.toFixed(2)}`).join(' ');
        const btns = Array.from(p.buttons).map((b, i) => b.pressed ? `<b>B${i}</b>` : `B${i}`).join(' ');
        return `<b>${p.id.slice(0, 28)}</b><br>Axes: ${axes}<br>Btns: ${btns}`;
      }).join('<hr>');
    }
    requestAnimationFrame(refresh);
  };
  refresh();
};

function pickTerrain(e) {
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObject(terrain)[0] || null;
}

renderer.domElement.addEventListener('pointerdown', e => {
  if (mode === 'play' && e.button === 0) dragging = true;
  else if (mode === 'sculpt' && e.button === 0) {
    sculpting = true;
    const hit = pickTerrain(e);
    if (hit) { sculptAt(hit.point, brushDir); reglueModules(); }
  } else if (mode === 'build') {
    if (e.button === 0) {
      const hit = pickTerrain(e);
      if (hit) placeModule(buildType, snap(hit.point.x), snap(hit.point.z));
    } else if (e.button === 2) {
      pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(moduleGroup.children)[0];
      if (hit) removeModuleByMesh(hit.object);
    }
  }
});
addEventListener('pointerup', () => { sculpting = false; dragging = false; });
renderer.domElement.addEventListener('pointermove', e => {
  if (mode === 'play' && dragging) {
    camYaw -= e.movementX * 0.0055;
    // In First-Person or Play: natural mouse look
    camPitch = Math.max(-1.35, Math.min(1.35, camPitch - e.movementY * 0.0045));
  } else if (mode === 'sculpt' && sculpting) {
    const hit = pickTerrain(e);
    if (hit) { sculptAt(hit.point, brushDir); reglueModules(); }
  } else if (mode === 'build' && ghost) {
    const hit = pickTerrain(e);
    if (hit) {
      const x = snap(hit.point.x), z = snap(hit.point.z);
      ghost.position.set(x, hit.point.y + MODULE_DEFS[buildType].yOff, z);
    }
  }
});
renderer.domElement.addEventListener('wheel', e => {
  if (mode === 'play') {
    camDist = Math.max(0.5, Math.min(18, camDist + e.deltaY * 0.01));
  }
});
renderer.domElement.addEventListener('contextmenu', e => { if (mode === 'build') e.preventDefault(); });

// ---------- Camera & First-Person Gaming Logic ----------
const camTarget = new THREE.Vector3();
function updateCamera() {
  const isIndoors = (houseSurfaceAt(player.x, player.z) > -Infinity) || duplexInteriorAt(player.x, player.z, player.y);
  
  // Decide whether camera should be First-Person:
  isFirstPerson = (cameraMode === 'first') || (cameraMode === 'smart' && isIndoors) || (camDist <= 1.8);
  
  const crosshair = $('fp-crosshair');
  if (isFirstPerson) {
    // Hide player model so it doesn't block the field of view
    player.group.visible = false;
    if (crosshair) crosshair.style.display = 'block';

    // Position camera right at eye height
    camera.position.set(player.x, groundAt(player.x, player.z, player.y) + 1.68, player.z);
    
    // Look in exact direction of yaw and pitch
    const cp = Math.cos(camPitch);
    const lookDir = new THREE.Vector3(
      -Math.sin(camYaw) * cp,
      Math.sin(camPitch),
      -Math.cos(camYaw) * cp
    );
    camera.lookAt(camera.position.clone().add(lookDir));
  } else {
    // Third-person follow camera
    player.group.visible = true;
    if (crosshair) crosshair.style.display = 'none';

    camTarget.set(player.x, groundAt(player.x, player.z, player.y) + 1.6, player.z);
    const cp = Math.cos(Math.max(0.08, camPitch));
    camera.position.set(
      camTarget.x + Math.sin(camYaw) * cp * camDist,
      camTarget.y + Math.sin(Math.max(0.08, camPitch)) * camDist,
      camTarget.z + Math.cos(camYaw) * cp * camDist
    );
    const floor = terrainHeightAt(camera.position.x, camera.position.z) + 0.5;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.lookAt(camTarget);
  }
}

// ---------- Overhead Nametags & Emotes ----------
const npcTags = [];
const overheadContainer = $('overhead-container');
if (overheadContainer) {
  npcs.forEach(n => {
    const tag = document.createElement('div');
    tag.className = 'npc-tag';
    tag.innerHTML = `<span class="npc-emote">${n.emote || '✨'}</span> <span>${n.name}</span>`;
    overheadContainer.appendChild(tag);
    npcTags.push({ n, el: tag });
  });
}

const _npcVec = new THREE.Vector3();
function updateOverheadTags() {
  if (!overheadContainer || quality === 'eco') {
    if (overheadContainer) overheadContainer.style.display = quality === 'eco' ? 'none' : 'block';
    return;
  }
  overheadContainer.style.display = 'block';

  for (const { n, el } of npcTags) {
    _npcVec.set(n.x, groundAt(n.x, n.z) + 2.2, n.z);
    const dist = camera.position.distanceTo(_npcVec);
    if (dist > 40 || (isFirstPerson && dist > 8)) {
      el.style.opacity = '0';
      continue;
    }
    _npcVec.project(camera);
    if (_npcVec.z > 1) { // Behind camera
      el.style.opacity = '0';
      continue;
    }
    const sx = (_npcVec.x * 0.5 + 0.5) * innerWidth;
    const sy = (-_npcVec.y * 0.5 + 0.5) * innerHeight;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.style.opacity = '1';
    el.querySelector('.npc-emote').textContent = n.emote || '✨';
  }
}

// ---------- main loop ----------
const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  if (isTabHidden) return;

  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  frameCount++;

  // FPS calculation
  if (t - lastFpsUpdate > 0.5) {
    const fps = Math.round(frameCount / (t - lastFpsUpdate));
    $('fps-badge').textContent = `${fps} FPS`;
    frameCount = 0;
    lastFpsUpdate = t;
  }

  const prevTime = dayTime;
  dayTime = (dayTime + dt * GAME_HOURS_PER_SEC) % 24;
  if (dayTime < prevTime) {
    day++;
    const forecast = weather.target > 0 ? '🌧️ Rain in the forecast.' : (Math.random() < 0.2 ? '⛅ Partly cloudy.' : '☀️ Clear skies ahead!');
    toast(`Day ${day} begins — ${forecast}`, 2500);
    // milestones
    const dayMilestones = { 7: 'One week on the homestead! 🌱', 30: 'First full month! 🌕', 100: 'Hundred days! 🏆' };
    if (dayMilestones[day]) setTimeout(() => achieve('day' + day, dayMilestones[day]), 2800);
    // seasonal festivals
    const curSeason = getSeason(day), dayOfSeason = (day - 1) % 30;
    if (dayOfSeason === 14 && curSeason !== lastFestSeason) {
      lastFestSeason = curSeason;
      const fests = ['🌸 Spring Bloom Festival!', '☀️ Midsummer Solstice!', '🍂 Harvest Festival!', '❄️ Winter Solstice!'];
      setTimeout(() => achieve('fest' + curSeason, fests[curSeason]), 3200);
    }
  }

  dayness = updateDay(dayTime, scene);
  const { sawStar } = updateEnvironment(dt, t, dayness, day);
  if (sawStar) {
    const wishes = ['🌠 A shooting star! Make a wish…', '🌠 A streak across the heavens!', '🌠 Quick — wish upon a star!'];
    toast(wishes[Math.floor(Math.random() * 3)], 2200);
  }

  const lampOn = dayness < 0.25;
  house.userData.light.intensity = lampOn ? 2.2 : 0;
  house.userData.lampShade.material.emissiveIntensity = lampOn ? 1.6 : 0.15;
  duplex.userData.light.intensity = lampOn ? 2.2 : 0;
  duplex.userData.livingLight.intensity = lampOn ? 1.8 : 0;
  duplex.userData.cinemaLight.intensity = lampOn ? 0.9 : 0.2;
  duplex.userData.poolLight.intensity = lampOn ? 1.8 : 0.15;
  for (const light of duplex.userData.roomLights) light.intensity = lampOn ? 14 : 7;
  playerTorch.intensity = dayness < 0.2 ? 1.4 : 0;

  if (weather.target === 1 && !wasRaining && weather.rain > 0.1) {
    wasRaining = true;
    toast('Rain is rolling in — the crops will love this ☔');
  } else if (weather.target === 0 && weather.rain < 0.1) wasRaining = false;

  // ── Gamepad ────────────────────────────────────────────────────────
  const gpads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = gpIndex >= 0 ? gpads[gpIndex] : Array.from(gpads).find(Boolean) ?? null;
  if (!gp) { gpRun = false; }
  if (gp) {
    const dead = v => Math.abs(v) > 0.15 ? v : 0;
    const lx = dead(gp.axes[0]), ly = dead(gp.axes[1]);
    if (lx || ly) { input.fwd = -ly; input.side = lx; }
    else if (!lx && !ly) { input.fwd = 0; input.side = 0; }
    camYaw -= dead(gp.axes[2]) * 2.0 * dt;
    camPitch = Math.max(-1.3, Math.min(1.3, camPitch - dead(gp.axes[3]) * 1.5 * dt));
    gpRun = gp.buttons[5]?.pressed || gp.buttons[7]?.pressed || false;
    const gpEDown = gp.buttons[0]?.pressed;
    if (gpEDown && !gpEWasDown && mode === 'play') doEAction();
    gpEWasDown = gpEDown;
    const dup = gp.buttons[12]?.pressed, ddown = gp.buttons[13]?.pressed;
    const dleft = gp.buttons[14]?.pressed, dright = gp.buttons[15]?.pressed;
    if (dup || ddown || dleft || dright) {
      input.fwd = dup ? 1 : ddown ? -1 : 0;
      input.side = dright ? 1 : dleft ? -1 : 0;
    }
  }

  let speed = 0;
  if (mode === 'play') {
    const canRun = energy > 5;
    speed = updatePlayer(player, dt, { ...input, run: (input.run || gpRun) && canRun }, camYaw);
    if (speed > 0.5) {
      stepTimer -= dt;
      if (stepTimer <= 0) { playStep(); stepTimer = input.run ? 0.27 : 0.44; }
    } else stepTimer = 0;
  } else {
    player.y = groundAt(player.x, player.z, player.y);
    player.group.position.set(player.x, player.y, player.z);
  }

  updateDog(dog, dt, player, t);
  updateAnimals(animalSystem, dt, t);
  updateDuplex(duplex, dt, t, player);
  for (const n of npcs) {
    const prev = n.status;
    updateNPC(n, dt, dayTime);
    if (n.status !== prev && !n.status.startsWith('walk') && t - lastNpcToast > 55) {
      toast(`${n.name} is ${n.status}`);
      lastNpcToast = t;
    }
  }

  // Farm growth with Harmony & Rain multiplier
  const harmonyBonus = harmony > 70 ? 1.25 : 1.0;
  updateFarm(dt * (1 + weather.rain) * (1 + farmSkill * 0.08) * harmonyBonus);

  // Work-Life Balance calculations
  const nearFire = Math.hypot(player.x - CAMPFIRE.x, player.z - CAMPFIRE.z) < 4;
  const thunder = updateAudio(dt, t, dayness, weather.rain, nearFire);
  if (thunder) { scene.fog.color.set(0xffffff); setTimeout(() => {}, 80); }
  const nearFriend = npcs.some(n => Math.hypot(n.x - player.x, n.z - player.z) < 4);

  // Energy & Harmony drains / gains
  const staminaCostMult = harmony > 70 ? 0.65 : 1.0;
  if (speed > 5) {
    energy -= 3.2 * staminaCostMult * dt;
    harmony = Math.max(10, harmony - 0.4 * dt);
  } else if (speed > 0.1) {
    energy -= 1.1 * staminaCostMult * dt;
  } else {
    energy += (nearFire ? 6.5 : 2.5) * dt;
    if (nearFire || nearFriend) harmony = Math.min(100, harmony + 1.2 * dt);
  }
  energy = Math.max(0, Math.min(100, energy));

  // Fishing bobber logic
  bobber.visible = fishing;
  if (fishing) {
    const urgency = Math.max(0, 1 - fishTimer / 3);
    bobber.position.set(SPOTS.pond.x + 1.5, -0.75 + Math.sin(t * (2.5 + urgency * 8)) * (0.06 + urgency * 0.12), SPOTS.pond.z + 1.5);
    fishTimer -= dt;
    if (fishTimer <= 0) {
      fishing = false; fishCount++; dailyCatches++;
      const catches = ['a trout 🐟', 'a sunfish 🐠', 'a golden perch 🐡', 'a bass 🐟'];
      toast(`Caught ${catches[(fishCount - 1) % 4]}! 🎣 Total: ${fishCount}`);
      energy = Math.min(100, energy + 8);
      harmony = Math.min(100, harmony + 12);
      if (fishCount === 1) achieve('fish', 'First Catch! 🎣');
      const prevFishLevel = Math.floor(fishSkill);
      fishSkill = Math.min(10, fishSkill + 0.4);
      const fishLevels = { 1: 'Learning the Waters 🎣', 3: 'Patient Fisher 🐟', 6: 'Skilled Angler! 🐠', 10: 'Master Angler! 🏆' };
      if (Math.floor(fishSkill) > prevFishLevel && fishLevels[Math.floor(fishSkill)]) achieve('fish' + Math.floor(fishSkill), fishLevels[Math.floor(fishSkill)]);
    }
  }

  hunger -= 0.16 * dt;
  hunger = Math.max(0, Math.min(100, hunger));
  const wellFed = hunger > 50;

  const mood = harmony >= 75 && energy > 60 ? '🌟'
    : energy > 65 && wellFed ? (nearFriend || nearFire ? '😄' : '🙂')
    : energy > 65 ? '😊'
    : energy > 35 ? (wellFed ? '🙂' : '😐')
    : energy > 12 ? '😐' : '😫';

  // Particle bursts
  for (let i = particleBursts.length - 1; i >= 0; i--) {
    const b = particleBursts[i];
    b.life += dt;
    if (b.life > 1.2) { scene.remove(b.pts); b.geo.dispose(); b.mat.dispose(); particleBursts.splice(i, 1); continue; }
    const pp = b.pts.geometry.attributes.position;
    for (let j = 0; j < b.vel.length; j++) {
      b.vel[j].y -= 9.8 * dt;
      pp.setXYZ(j, pp.getX(j) + b.vel[j].x * dt, pp.getY(j) + b.vel[j].y * dt, pp.getZ(j) + b.vel[j].z * dt);
    }
    pp.needsUpdate = true;
    b.mat.opacity = Math.max(0, 1 - b.life * 1.3);
  }

  // NPC gifts
  if (day > lastGiftDay) {
    lastGiftDay = day;
    if (Math.random() < 0.45) {
      const isAlice = Math.random() < 0.5;
      npcGifts.push({ x: isAlice ? SPOTS.farm.x : SPOTS.hives.x, z: isAlice ? SPOTS.farm.z : SPOTS.hives.z, name: isAlice ? 'crops from Alice 🌾' : 'honey from Bob 🍯', claimed: false });
    }
  }
  for (const gift of npcGifts.filter(g => !g.claimed)) {
    if (Math.hypot(player.x - gift.x, player.z - gift.z) < 3.5) {
      gift.claimed = true; harvested++;
      toast(`Found ${gift.name}! 🎁`);
      addBurst(gift.x, terrainHeightAt(gift.x, gift.z) + 0.4, gift.z, 0xffd700);
    }
  }

  // Wildlife
  const curMin = Math.floor(t / 60);
  if (curMin !== lastWildlifeMin && Math.random() < 0.25 && dayness > 0.15 && t > 20) {
    lastWildlifeMin = curMin;
    const wildlife = [
      '🦌 A deer grazes gracefully at the meadow’s edge.',
      '🐇 A rabbit hops happily past the farm fence.',
      '🦊 A curious fox trots by near the woods.',
      '🦅 A hawk soars in graceful spirals overhead.',
      '🦔 A hedgehog snuffles peacefully through the garden.',
    ];
    toast(wildlife[Math.floor(Math.random() * wildlife.length)], 2400);
  }

  // Contextual E-key hint
  if (mode === 'play') {
    const isNightHint = dayTime >= 20 || dayTime < 5;
    let eCtx = null;
    const dupBase = SPOTS.duplex || { x: 28, z: -2 };
    const onVillaUpperHint = (player.y ?? groundAt(player.x, player.z)) > (dupBase.h ?? 0.1) + 3.2;
    const villaHintDistance = (lx, lz) => Math.hypot(
      player.x - (dupBase.x + lx * DUPLEX_SCALE.x),
      player.z - (dupBase.z + lz * DUPLEX_SCALE.z),
    );
    const pasture = SPOTS.pasture || { x: -36, z: -10 };

    if (fishing) eCtx = '🎣 Waiting…';
    else if (npcs.some(n => Math.hypot(n.x - player.x, n.z - player.z) < 2.5)) eCtx = '💬 Chat & Bond';
    else if (Math.hypot(player.x - dog.x, player.z - dog.z) < 2.2) {
      const h = (day - 1) * 24 + dayTime - lastDogFeed;
      eCtx = h >= 2 ? '🐕 Feed & Pet Biscuit' : '🐕 Biscuit is happy';
    }
    // Animals & Sanctuary Hints
    else if (Math.hypot(player.x - (pasture.x - 4), player.z - (pasture.z - 2)) < 3.8 || Math.hypot(player.x - (pasture.x + 3), player.z - (pasture.z + 1)) < 3.8) eCtx = '🥛 Milk cow';
    else if (Math.hypot(player.x - (pasture.x + 6), player.z - (pasture.z - 5)) < 4.2) eCtx = '🐎 Ride Apollo';
    else if (Math.hypot(player.x - (pasture.x - 5.5), player.z - (pasture.z + 5.5)) < 3.6) eCtx = '🐐 Feed goats';
    else if (Math.hypot(player.x - 2.8, player.z - 8.2) < 2.5 || Math.hypot(player.x + 2.5, player.z - 4.5) < 2.5) eCtx = '🐱 Pet cat';
    else if (Math.hypot(player.x - (-14), player.z - 30) < 3.8) eCtx = '🥚 Gather eggs';
    else if (Math.hypot(player.x - SPOTS.hives.x, player.z - SPOTS.hives.z) < 7.0) eCtx = '🍯 Harvest wild honey';
    else if (Math.hypot(player.x - (SPOTS.farm.x - 15), player.z - (SPOTS.farm.z)) < 6.5) eCtx = '🍎 Pick orchard fruit';

    else if (npcGifts.some(g => !g.claimed && Math.hypot(player.x - g.x, player.z - g.z) < 3.5)) eCtx = '🎁 Collect gift';
    
    // Grand Luxury Villa Hints
    else if (!onVillaUpperHint && villaHintDistance(-5.2, 4.2) < 5.5) eCtx = '🏊‍♂️ Swim in pool';
    else if (onVillaUpperHint && villaHintDistance(-5.2, -11.0) < 5.5) eCtx = '🎬 VIP Cinema Hall';
    else if (onVillaUpperHint && villaHintDistance(5.2, 5.5) < 5.5) eCtx = '🌇 Sky Lounge Terrace';
    else if (onVillaUpperHint && villaHintDistance(5.5, -11.5) < 5.5) eCtx = isNightHint ? '💤 Sleep in master suite' : '🛌 Rest in master suite';
    else if (!onVillaUpperHint && villaHintDistance(5.5, -2.8) < 5.0) eCtx = '🪷 Courtyard reflection pool';
    else if (!onVillaUpperHint && villaHintDistance(-4.5, -10.8) < 5.5 && hunger < 95) eCtx = '🍳 Gourmet kitchen island';
    else if (!onVillaUpperHint && villaHintDistance(5.5, 4.2) < 5.5) eCtx = '🛋️ Grand Living Salon';
    else if (!onVillaUpperHint && villaHintDistance(-5.2, 10.5) < 6.0) eCtx = '🚗 Luxury cars in portico';


    // Main House Hints
    else if (Math.hypot(player.x - (SPOTS.house.x - 3.8), player.z - (SPOTS.house.z + 3.0)) < 2.6) eCtx = '🛋️ Relax on sofa';
    else if (Math.hypot(player.x - (SPOTS.house.x - 4.2), player.z - (SPOTS.house.z - 4.0)) < 2.8) eCtx = isNightHint ? '💤 Sleep in bed' : '🛌 Rest on bed';
    else if (Math.hypot(player.x - (SPOTS.house.x + 4.2), player.z - (SPOTS.house.z + 3.2)) < 2.6) eCtx = '🫖 Dine & Drink tea';
    else if (Math.hypot(player.x - (SPOTS.house.x + 4.2), player.z - (SPOTS.house.z - 4.5)) < 3.2 && hunger < 95) eCtx = '🍳 Cook in kitchen';
    else if (Math.hypot(player.x - (SPOTS.house.x - 5.5), player.z - (SPOTS.house.z + 5.5)) < 2.2) eCtx = '🪔 Pray at altar';
    else if (Math.hypot(player.x - (SPOTS.house.x - 2.4), player.z - (SPOTS.house.z + 5.0)) < 2.2) eCtx = '📖 Read book';
    else if (Math.hypot(player.x - (SPOTS.house.x + 2.6), player.z - (SPOTS.house.z + 7.8)) < 2.4) eCtx = '🌿 Sit on verandah';
    else if (!isNightHint && Math.hypot(player.x - CAMPFIRE.x, player.z - CAMPFIRE.z) < 4 && dayness < 0.45 && hunger < 90) eCtx = '🍲 Cook at fire';
    else if (isNightHint && Math.hypot(player.x - CAMPFIRE.x, player.z - CAMPFIRE.z) < 5) eCtx = '⭐ Gaze at stars';
    else if (Math.hypot(player.x + 15, player.z + 10.6) < 3) eCtx = '🪷 Sit by pond';
    else if (Math.hypot(player.x - SPOTS.pond.x, player.z - SPOTS.pond.z) < SPOTS.pond.r + 3) eCtx = '🎣 Fish';
    else if (isNightHint && Math.hypot(player.x, player.z) < 9) eCtx = '💤 Sleep';
    else {
      const np = plots.reduce((b, p) => Math.hypot(p.x-player.x,p.z-player.z) < Math.hypot(b.x-player.x,b.z-player.z) ? p : b, plots[0]);
      if (Math.hypot(np.x - player.x, np.z - player.z) < 2.4) eCtx = np.state === 0 ? '🌱 Plant' : np.state === 2 ? '🎃 Harvest' : '👀 Growing…';
    }
    const eEl = $('e-hint');
    eEl.textContent = eCtx ? `[E] ${eCtx}` : '';
    eEl.style.opacity = eCtx ? '1' : '0';
  }


  // Update HUD
  const hh = String(Math.floor(dayTime)).padStart(2, '0');
  const mm = String(Math.floor((dayTime % 1) * 60)).padStart(2, '0');
  $('clock').textContent = `${hh}:${mm}`;
  $('day-label').childNodes[0].textContent = `Day ${day} · `;
  const moonPhases = '🌑🌒🌓🌔🌕🌖🌗🌘';
  const curSeasonIdx = getSeason(day);
  $('season-label').textContent = `${SEASONS[curSeasonIdx]} ${moonPhases[day % 8]}`;
  const vdx = player.x - SPOTS.duplex.x, vdz = player.z - SPOTS.duplex.z;
  const atVilla = Math.abs(vdx) < 17 && vdz > -23 && vdz < 23;
  const villaUpper = (player.y ?? -Infinity) > SPOTS.duplex.h + 3.2;
  $('location-label').textContent = atVilla
    ? `Grand Villa · ${villaUpper ? 'Upper floor' : 'Ground level'}`
    : (houseSurfaceAt(player.x, player.z) > -Infinity ? 'Garden House · Ground level' : 'Homestead grounds');
  const seasonAccents = ['#ff85a1', '#6fcf5f', '#f3a712', '#7ec8e3'];
  document.documentElement.style.setProperty('--accent', seasonAccents[curSeasonIdx]);
  $('mood').textContent = mood;
  $('energy-fill').style.width = `${energy}%`;
  $('hunger-fill').style.width = `${hunger}%`;
  $('harmony-fill').style.width = `${harmony}%`;
  $('harvest').textContent = harvested;
  $('fish-count').textContent = fishCount;
  $('farm-level').textContent = `Lv.${Math.floor(farmSkill) + 1}`;
  $('npc-status').textContent =
    npcs.map(n => {
      const rel = n.rel || 0;
      const heart = rel >= 4 ? '💖' : rel >= 2 ? '❤️' : rel >= 1 ? '🤍' : '  ';
      return `${n.emote || '✨'} ${n.name} ${heart} (${n.role}): ${n.status}`;
    }).join('\n') + '\n🐕 Biscuit: right beside you';

  if (mode === 'play') updateCamera();
  else controls.update();

  updateOverheadTags();

  if (quality === 'eco') {
    renderer.render(scene, camera);
  } else {
    composer.render();
  }
}

setMode('play');
initSaveAndOfflineProgression();
updateCameraViewButton();
tick();

// dev/testing hook
window.homestead = {
  setTime: h => { dayTime = h; },
  getState: () => ({ dayTime, day, energy, hunger, harmony, quality, cameraMode, isFirstPerson }),
  setQuality: q => applyQuality(q),
  setCameraMode: m => { cameraMode = m; updateCameraViewButton(); },
};
