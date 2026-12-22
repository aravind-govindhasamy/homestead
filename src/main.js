import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { terrain, terrainHeightAt, sculptAt, SPOTS, WATER_LEVEL } from './terrain.js';
import { sky, sun, hemi, updateDay, buildScenery, updateEnvironment, weather, getSeason, SEASONS } from './environment.js';
import { groundAt, blocked, clearDistance, roomAt, inPlot, inSmallHouse, standIn, viewOf, home, HOME_Y } from './collide.js';
import { house, loadHome, showRooms, whenLoaded } from './home.js';
import { createHouse } from './house.js';
import { createFarm, updateFarm, plots } from './farm.js';
import { createAnimals, updateAnimals, animals } from './animals.js';
import { createPlayer, updatePlayer, settle, blobs, drawBlobs, START } from './player.js';
import { createDog, updateDog } from './dog.js';
import { npcs, updateNPC, CAMPFIRE } from './npcs.js';
import { LOOKS } from './batch.js';
import { lampGroup, updateLamps } from './lamps.js';
import { MODULE_DEFS, snap, moduleGroup, makeModuleMesh, placeModule, removeModuleByMesh, reglueModules } from './buildings.js';
import { saveGame, loadGame, QUALITIES } from './save.js';
import { initAudio, updateAudio, setMuted, playStep } from './audio.js';
import { simulateOfflineProgress, GAME_HOURS_PER_SEC } from './simulation.js';
import { findAction, isNight } from './interact.js';
import { createQuality, drawsInSoftware, LABEL } from './quality.js';
import { listen, readInput, release, look } from './input.js';

const $ = id => document.getElementById(id);
const PLAN_URL = 'https://homestead.budeglobal.in/projects/architecture/compact-duplex-lite/';

// ---------- scene ----------
const software = drawsInSoftware();
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: !software, powerPreference: 'high-performance' }); } catch (e) {
  $('loading-text').textContent = 'This game needs WebGL 2, which this browser could not start. Try an up-to-date Chrome, Edge, Firefox or Safari.'; throw e;
}
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.08;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xcfe6f5, 60, 260);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 900);

const cottage = createHouse(), player = createPlayer(), dog = createDog(), farm = createFarm(), herd = createAnimals();
const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshLambertMaterial({ color: 0xe0455e })); bobber.visible = false;
scene.add(sky, sun, sun.target, hemi, lampGroup, terrain, moduleGroup, cottage, house, farm, herd, buildScenery(), player.group, dog.group, blobs, bobber, ...npcs.map(n => n.group));
const quality = createQuality(renderer, scene, camera, software);
const controls = new OrbitControls(camera, renderer.domElement); controls.maxPolarAngle = Math.PI / 2.05; controls.maxDistance = 150; controls.enabled = false;
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); quality.resize(); });

// ---------- state ----------
const S = { dayTime: 8, day: 1, energy: 100, hunger: 100, harmony: 85, harvested: 0, fishCount: 0, farmSkill: 0, fishSkill: 0, fishing: false, last: {}, dog, hours: () => (S.day - 1) * 24 + S.dayTime };
let mode = 'play', view = 'smart', firstPerson = false, action = null, paused = false, dayness = 1, fishTimer = 0, stepTimer = 0, flash = 0, indoors = 0, tourAt = -1, showFps = false, talk = null;
const clamp = v => Math.max(0, Math.min(100, v));

let toastTimer;
function toast(msg, ms = 2400, gold = false) { const el = $('toast'); el.textContent = msg; el.classList.toggle('gold', gold); el.style.opacity = 1; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.style.opacity = 0; }, ms); }
const done = new Set(), achieve = (id, msg) => { if (!done.has(id)) { done.add(id); setTimeout(() => toast(`🏆 ${msg}`, 3600, true), 1800); } };

// a small burst of dots; the same few meshes are used again and again
const bursts = Array.from({ length: 3 }, () => { const n = 16, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, transparent: true, depthWrite: false })); p.visible = false; p.frustumCulled = false; p.userData = { life: 9, vel: new Float32Array(n * 3) }; scene.add(p); return p; });
let nextBurst = 0;
function burst(color) { const b = bursts[nextBurst++ % 3], a = b.geometry.attributes.position; for (let i = 0; i < a.count; i++) { a.setXYZ(i, player.x, player.y + 0.7, player.z); b.userData.vel.set([(Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4], i * 3); } b.material.color.set(color); b.userData.life = 0; b.visible = true; }
function updateBursts(dt) { for (const b of bursts) { if (!b.visible) continue; const u = b.userData, a = b.geometry.attributes.position; u.life += dt; if (u.life > 1) { b.visible = false; continue; } for (let i = 0; i < a.count; i++) { u.vel[i * 3 + 1] -= 9.8 * dt; a.setXYZ(i, a.getX(i) + u.vel[i * 3] * dt, a.getY(i) + u.vel[i * 3 + 1] * dt, a.getZ(i) + u.vel[i * 3 + 2] * dt); } a.needsUpdate = true; b.material.opacity = 1 - u.life; } }

// what an action from interact.js may do
const G = {
  toast, burst,
  give: g => { for (const k in g) S[k] = clamp(S[k] + g[k]); },
  produce: n => { S.harvested += n; },
  harvested(c) {
    S.harvested++; const was = Math.floor(S.farmSkill); S.farmSkill = Math.min(10, S.farmSkill + 0.5); G.give({ energy: -3 }); burst(0xf3a712); toast(`Harvested ${c.name} ${c.emoji}`);
    if (S.harvested === 1) achieve('harvest', 'First harvest!'); const now = Math.floor(S.farmSkill); if (now > was) achieve(`farm${now}`, `Farming level ${now + 1}`);
  },
  talk(n, line) { if (n.status !== 'sleeping') { n.rel = Math.min(5, (n.rel || 0) + 0.3); G.give({ harmony: 6 }); if (n.rel >= 1) achieve(`friend${n.name}`, `${n.name} is your friend now`); } toast(line, 3600); },
  fish() { S.fishing = true; fishTimer = 2.5 + Math.random() * Math.max(2, 9 - S.fishSkill * 0.7); toast('You cast your line 🎣'); },
  sleep() { S.day++; S.dayTime = 6; Object.assign(S, { energy: 100, harmony: 100, hunger: clamp(S.hunger - 15) }); toast(`Good morning. Day ${S.day}`, 3000); save(); },
};
const act = () => { if (mode === 'play' && !paused && action) { initSound(); action.run(G); action = findAction(S, player); refresh(); } };

// ---------- saving ----------
const save = () => saveGame({ ...S, player, quality: quality.mode });
function restore(d) {
  for (const k of ['dayTime', 'day', 'energy', 'hunger', 'harmony', 'harvested', 'fishCount', 'farmSkill', 'fishSkill']) S[k] = d[k];
  const p = d.player && !blocked(d.player.x, d.player.z, d.player.y) ? d.player : { ...START, y: groundAt(START.x, START.z) };
  Object.assign(player, { x: p.x, y: p.y, z: p.z, drawY: undefined }); quality.set(d.quality); label();
}
function boot() {
  const d = loadGame();
  if (!d) { quality.set('auto'); return; }
  restore(d);
  const r = d.lastTimestamp && simulateOfflineProgress(S, d.lastTimestamp);
  if (r && r.elapsedRealSec >= 60) {
    Object.assign(S, { day: r.newDay, dayTime: r.newDayTime, energy: r.newEnergy, hunger: r.newHunger, harmony: r.newHarmony, harvested: r.newHarvested });
    $('away-time').textContent = `${r.timeAwayStr}, or ${r.elapsedGameHours} hours on the farm.`;
    const li = [r.cropsMatured && `${r.cropsMatured} beds are ready to harvest`, r.cropBaskets && `Selvi picked ${r.cropBaskets} baskets for you`, r.honeyPots && `Murugan filled ${r.honeyPots} jars of honey`, 'Biscuit slept on the verandah and is glad you are back'].filter(Boolean);
    $('away-list').replaceChildren(...li.map(t => Object.assign(document.createElement('li'), { textContent: t }))); openDialog($('away'));
  }
  if (d.upgraded) toast('Your farm has a new map and a new house. Your days, harvest and friends came with you.', 7000);
}
setInterval(() => { if (!document.hidden) save(); }, 20000);
addEventListener('pagehide', save);
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); release(); save(); return; }
  if (!hiddenAt || paused) return;
  // the crops and the clock kept going, for up to an hour
  const s = Math.min(3600, (Date.now() - hiddenAt) / 1000), h = S.dayTime + s * GAME_HOURS_PER_SEC; S.day += Math.floor(h / 24); S.dayTime = h % 24; updateFarm(s); hiddenAt = 0;
});

// ---------- menus and modes ----------
function openDialog(d) { release(); paused = true; d.showModal(); }
for (const id of ['menu', 'away']) $(id).addEventListener('close', () => { paused = !!document.querySelector('dialog[open]'); });
const closeMenu = () => $('menu').close();
function menu() {
  if ($('menu').open) return closeMenu(); if (paused) return;
  $('people').replaceChildren(...npcs.map(n => Object.assign(document.createElement('li'), { textContent: `${n.emote} ${n.name}, ${n.role}: ${n.status} ${'♥'.repeat(Math.floor(n.rel || 0))}` })));
  openDialog($('menu'));
}
$('menu-btn').onclick = menu; $('resume').onclick = closeMenu; $('away-ok').onclick = () => $('away').close();
$('save').onclick = () => { toast(save() ? 'Saved' : 'This browser would not let the game save'); closeMenu(); };
$('load').onclick = () => { const d = loadGame(); if (d) restore(d); toast(d ? 'Back to your last save' : 'There is no save yet'); closeMenu(); };
let sound = true, heard = false;
const initSound = () => { if (!heard && sound) { heard = true; initAudio(); } };
addEventListener('pointerdown', initSound); addEventListener('keydown', initSound);
const label = () => { $('quality-btn').textContent = `Graphics: ${LABEL[quality.mode]}`; $('cam-btn').textContent = { smart: 'View: auto', first: 'View: eyes', third: 'View: behind' }[view]; $('mute').textContent = `Sound: ${sound ? 'on' : 'off'}`; $('fps-btn').textContent = showFps ? 'Hide FPS' : 'Show FPS'; $('fps').hidden = !showFps; };
$('mute').onclick = () => { sound = !sound; if (sound) initSound(); setMuted(!sound); label(); };
$('quality-btn').onclick = () => { quality.set(QUALITIES[(QUALITIES.indexOf(quality.mode) + 1) % QUALITIES.length]); label(); };
$('fps-btn').onclick = () => { showFps = !showFps; label(); };
const cycleView = () => { view = { smart: 'first', first: 'third', third: 'smart' }[view]; label(); };
$('cam-btn').onclick = cycleView;
// phones make no click while another finger is down, so the button answers to the touch itself
let touchedAt = 0;
$('act').addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { touchedAt = e.timeStamp; act(); } });
$('act').onclick = e => { if (e.timeStamp - touchedAt > 700) act(); };
$('slow').hidden = !software; $('slow-ok').onclick = () => { $('slow').hidden = true; };

let brush = 1, build = 'wall', ghost = null, sculpting = false;
const TIPS = { orbit: 'Drag to turn, right-drag to move, scroll to zoom.', sculpt: 'Drag on the ground to raise or lower it.', build: 'Tap the ground to place a piece.' };
function setGhost(on) { if (ghost) scene.remove(ghost); ghost = on ? makeModuleMesh(build, true) : null; if (ghost) { ghost.visible = false; scene.add(ghost); } }
function setMode(m) {
  mode = m; release(); $('tools').hidden = m === 'play'; $('tools-text').textContent = TIPS[m] || ''; $('sculpt-opts').hidden = m !== 'sculpt'; $('build-opts').hidden = m !== 'build';
  controls.enabled = m !== 'play'; controls.enableRotate = controls.enablePan = m === 'orbit'; player.group.visible = true; S.fishing = false; endTour();
  if (m !== 'play') { controls.target.set(player.x, player.y + 1, player.z); camera.position.set(player.x + Math.sin(look.yaw) * 24, player.y + 20, player.z + Math.cos(look.yaw) * 24); $('dot').hidden = $('act').hidden = true; }
  setGhost(m === 'build' && build !== 'remove');
}
for (const m of ['orbit', 'sculpt', 'build']) $(`mode-${m}`).onclick = () => { setMode(m); closeMenu(); };
$('tools-done').onclick = () => setMode('play');
const choose = (ids, id) => ids.forEach(x => $(x).classList.toggle('active', x === id));
$('brush-raise').onclick = () => { brush = 1; choose(['brush-raise', 'brush-lower'], 'brush-raise'); };
$('brush-lower').onclick = () => { brush = -1; choose(['brush-raise', 'brush-lower'], 'brush-lower'); };
for (const t of ['wall', 'floor', 'roof', 'remove']) $(`mod-${t}`).onclick = () => { build = t; choose(['mod-wall', 'mod-floor', 'mod-roof', 'mod-remove'], `mod-${t}`); setGhost(t !== 'remove'); };

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), canvas = renderer.domElement;
const aim = (e, what) => { ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ptr, camera); return ray.intersectObjects(what, false)[0]; };
const sculpt = e => { const hit = aim(e, [terrain]); if (hit) { sculptAt(hit.point, brush); reglueModules(); } };
canvas.addEventListener('pointerdown', e => {
  if (mode === 'sculpt' && !e.button) { sculpting = true; sculpt(e); }
  if (mode === 'build') {
    if (e.button === 2 || build === 'remove') { const hit = aim(e, moduleGroup.children); if (hit) removeModuleByMesh(hit.object); }
    else if (!e.button) { const hit = aim(e, [terrain]); if (hit && !inPlot(hit.point.x, hit.point.z, 1)) placeModule(build, snap(hit.point.x), snap(hit.point.z)); else if (hit) toast('The new house is already finished. Build out on the land'); }
  }
});
addEventListener('pointerup', () => { sculpting = false; });
canvas.addEventListener('pointermove', e => { if (sculpting) sculpt(e); else if (ghost) { const hit = aim(e, [terrain]); ghost.visible = !!hit; if (hit) ghost.position.set(snap(hit.point.x), terrainHeightAt(snap(hit.point.x), snap(hit.point.z)) + MODULE_DEFS[build].yOff, snap(hit.point.z)); } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const on = { act, view: () => mode === 'play' && cycleView(), menu, looking: () => mode === 'play' && !paused, pad: () => toast('Gamepad ready') };
listen(canvas, on);

// ---------- house tour ----------
const TOUR = ['sitout', 'hall', 'family', 'courtyard', 'oonjal', 'pooja', 'dining', 'kitchen', 'bed3_bed', 'bed2_bed', 'lounge', 'master_bed', 'studio', 'game', 'balcony', 'roof_garden', 'roof_ne'];
function endTour() { $('tour').hidden = true; tourAt = -1; }
function tour(step) {
  if (mode !== 'play') setMode('play');
  tourAt = (tourAt + step + TOUR.length) % TOUR.length;
  const s = viewOf(TOUR[tourAt]), r = s.room; Object.assign(player, { x: s.x, y: s.y, z: s.z, drawY: undefined }); look.yaw = s.yaw;
  look.pitch = -0.14; player.heading = look.yaw + Math.PI;
  $('tour-name').textContent = r.name;
  $('tour-info').replaceChildren(`${home.levels[r.level].name} · ${[r.size, r.area].filter(Boolean).join(' · ')} · `, Object.assign(document.createElement('a'), { href: PLAN_URL, target: '_blank', rel: 'noopener', textContent: 'See the full plan' }));
  $('tour').hidden = false;
}
$('tour-btn').onclick = () => tour(1); $('tour-next').onclick = () => tour(1); $('tour-prev').onclick = () => tour(-1); $('tour-end').onclick = endTour;

// ---------- camera ----------
const eye = new THREE.Vector3();
function updateCamera(dt) {
  const covered = player.room && !(player.room.outdoor && player.room.level === 0) || inSmallHouse(player.x, player.z);
  indoors += ((player.room && !player.room.outdoor || inSmallHouse(player.x, player.z) ? 1 : 0) - indoors) * Math.min(1, dt * 4);
  firstPerson = view === 'first' || tourAt >= 0 || (view === 'smart' && covered) || look.dist <= 1.5;
  player.group.visible = !firstPerson; $('dot').hidden = !firstPerson || tourAt >= 0;
  const y = player.drawY ?? player.y, cp = Math.cos(look.pitch), dx = -Math.sin(look.yaw) * cp, dy = Math.sin(look.pitch), dz = -Math.cos(look.yaw) * cp;
  if (firstPerson) { camera.position.set(player.x, y + 1.55, player.z); camera.lookAt(eye.copy(camera.position).add(_d.set(dx, dy, dz))); return; }
  const pitch = Math.max(0.05, 0.12 + look.pitch * 0.85), c = Math.cos(pitch), bx = Math.sin(look.yaw) * c, by = Math.sin(pitch), bz = Math.cos(look.yaw) * c;
  eye.set(player.x, y + 1.45, player.z);
  const d = clearDistance(eye.x, eye.y, eye.z, bx, by, bz, look.dist); camD += (d - camD) * (d < camD ? 1 : Math.min(1, dt * 5));
  camera.position.set(eye.x + bx * camD, eye.y + by * camD, eye.z + bz * camD);
  camera.position.y = Math.max(camera.position.y, terrainHeightAt(camera.position.x, camera.position.z) + 0.4); camera.lookAt(eye);
}
const _d = new THREE.Vector3(); let camD = look.dist;

// ---------- screen text, five times a second ----------
const tags = npcs.map(n => { const el = Object.assign(document.createElement('div'), { className: 'tag', hidden: true }); $('tags').append(el); return { n, el, text: '' }; });
function updateTags() {
  for (const g of tags) {
    const { n, el } = g, d = Math.hypot(n.x - camera.position.x, n.z - camera.position.z); let show = d < 22 && mode === 'play' && !paused;
    if (show) { _d.set(n.x, n.group.position.y + 2, n.z).project(camera); show = _d.z < 1; }
    if (el.hidden === show) el.hidden = !show; if (!show) continue;
    const text = `${n.emote} ${n.name}`; if (text !== g.text) el.textContent = g.text = text;
    el.style.transform = `translate(${(_d.x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - _d.y * 0.5) * innerHeight}px) translate(-50%, -100%)`;
  }
}
const shown = {}, put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
const MOONS = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'], TOUCH = matchMedia('(pointer: coarse)').matches;
function refresh() {
  const two = v => String(Math.floor(v)).padStart(2, '0');
  put('clock', `${two(S.dayTime)}:${two(S.dayTime % 1 * 60)}`);
  put('day-label', `Day ${S.day} ${isNight(S) ? MOONS[S.day % 8] : weather.rain > 0.3 ? '🌧️' : '☀️'}`);
  const r = player.room;
  put('place', r ? r.name : inPlot(player.x, player.z) ? 'New house' : inSmallHouse(player.x, player.z) ? 'Neighbours’ house' : SEASONS[getSeason(S.day)]);
  put('tally', `🧺 ${S.harvested}   🐟 ${S.fishCount}   🌾 Level ${Math.floor(S.farmSkill) + 1}`);
  for (const k of ['energy', 'hunger', 'harmony']) { const v = Math.round(S[k]); if (shown[k] !== v) { shown[k] = v; $(k).firstChild.style.transform = `scaleX(${v / 100})`; $(k).setAttribute('aria-valuenow', v); } }
  if (showFps) put('fps', `${Math.round(quality.fps)} FPS`);
  const hint = mode === 'play' ? action?.hint || '' : '';
  if (shown.act !== hint) { shown.act = hint; $('act').hidden = !hint; $('act').replaceChildren(...(TOUCH ? [] : [Object.assign(document.createElement('kbd'), { textContent: 'E' })]), hint); }
  else if ($('act').hidden === !!hint) $('act').hidden = !hint;
}

// ---------- loop ----------
const FEST = [[3, 'Pongal! Sugarcane and sweet rice for everyone 🎋'], [0, 'Tamil New Year! Mango and neem flowers at every door 🥭'], [1, 'Aadi Perukku! The river is full 🌊'], [2, 'Karthigai Deepam! Lamps on every step 🪔']];
function newDay() {
  const f = FEST.find(([s]) => s === getSeason(S.day));
  toast((S.day - 1) % 30 === 14 ? f[1] : `Day ${S.day}. ${weather.target ? 'It looks like rain' : 'A clear day ahead'}`, 3200);
  if (S.day === 8) achieve('week', 'One week on the homestead');
}
let last = performance.now(), t = 0, slow = 0, wasRaining = false;
function tick(now) {
  requestAnimationFrame(tick);
  const real = Math.max(0, now - last) / 1000; last = now;
  if (document.hidden) return;
  quality.frame(real);
  const dt = paused ? 0 : Math.min(real, 0.1); t += dt;
  if (!paused) simulate(dt);
  if (mode === 'play') updateCamera(dt); else controls.update();
  dayness = updateDay(dt, S.dayTime, scene, renderer, player, mode === 'play' ? indoors : 0, flash);
  updateEnvironment(dt, t, dayness, S.day, player, indoors > 0.5 && firstPerson);
  updateLamps(dt, t, player, dayness);
  LOOKS.glass.emissive.setHex(0xffb35c); LOOKS.glass.emissiveIntensity = Math.max(0, 1 - dayness * 4) * (1 - indoors) * 1.6;   // lamplight in the windows
  showRooms(player.x, player.z, player.y, quality.lite);
  drawBlobs([...(firstPerson ? [] : [[player.x, player.y, player.z, 0.42]]), [dog.x, dog.y, dog.z, 0.36], ...npcs.map(n => [n.x, n.y, n.z, 0.42]), ...animals.map(a => [a.g.position.x, a.g.position.y, a.g.position.z, a.r])]);
  quality.render();
  updateTags();
  if ((slow += real) > 0.2) { slow = 0; if (mode === 'play') action = findAction(S, player); refresh(); }
}
function simulate(dt) {
  const was = S.dayTime; S.dayTime = (was + dt * GAME_HOURS_PER_SEC) % 24; if (S.dayTime < was) { S.day++; newDay(); }
  const inp = readInput(dt, on); let speed = 0;
  if (mode === 'play') {
    speed = updatePlayer(player, dt, { ...inp, run: inp.run && S.energy > 5 }, look.yaw);
    if (speed && tourAt >= 0) endTour();
    if (speed && S.fishing) { S.fishing = false; toast('You reel in your line'); }
    if (speed && (stepTimer -= dt) <= 0) { playStep(); stepTimer = speed > 5 ? 0.27 : 0.44; }
  } else { player.y = groundAt(player.x, player.z, player.y); settle(player, dt); }
  updateDog(dog, dt, player, t); updateAnimals(dt, t, player);
  for (const n of npcs) updateNPC(n, dt, S.dayTime, player);
  updateFarm(dt * (1 + weather.rain) * (1 + S.farmSkill * 0.08) * (S.harmony > 70 ? 1.25 : 1));
  updateBursts(dt);
  const fire = Math.hypot(player.x - CAMPFIRE.x, player.z - CAMPFIRE.z) < 4;
  flash = updateAudio(dt, t, dayness, weather.rain, fire) ? 1 : Math.max(0, flash - dt * 5);
  if (weather.target && !wasRaining) { wasRaining = true; toast('Rain is coming. The crops will love it 🌧️'); } else if (!weather.target) wasRaining = false;
  const ease = S.harmony > 70 ? 0.65 : 1;
  S.energy = clamp(S.energy + dt * (speed > 5 ? -1.6 * ease : speed ? -0.45 * ease : fire ? 4 : 1.2));
  S.harmony = clamp(S.harmony - dt * 0.05); S.hunger = clamp(S.hunger - dt * 0.09);
  bobber.visible = S.fishing;
  if (S.fishing) {
    const pull = Math.max(0, 1 - fishTimer / 2); const a = Math.atan2(player.z - SPOTS.pond.z, player.x - SPOTS.pond.x); bobber.position.set(SPOTS.pond.x + Math.cos(a) * 4.5, WATER_LEVEL + 0.03 + Math.sin(t * (2.5 + pull * 9)) * (0.03 + pull * 0.09), SPOTS.pond.z + Math.sin(a) * 4.5);
    if ((fishTimer -= dt) <= 0) { S.fishing = false; S.fishCount++; S.fishSkill = Math.min(10, S.fishSkill + 0.4); G.give({ energy: 5, harmony: 10 }); toast(`You caught ${['a rohu', 'a catla', 'a tilapia', 'a murrel'][S.fishCount % 4]} 🐟`); if (S.fishCount === 1) achieve('fish', 'First catch!'); }
  }
}

boot(); label(); findAction(S, player);
whenLoaded(() => { renderer.shadowMap.needsUpdate = true; });
const ready = () => $('loading').classList.add('gone');
loadHome(import.meta.env.BASE_URL, software ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy())).catch(e => { console.error(e); toast('The new house did not load. Check your connection and refresh the page', 8000); }).finally(ready);
requestAnimationFrame(tick);

// for tests
window.homestead = { S, player, look, npcs, dog, plots, quality, camera, scene, renderer, HOME_Y, setTime: h => { S.dayTime = h; }, setMode, setView: v => { view = v; label(); }, goTo: (x, z) => { Object.assign(player, { x, z, y: groundAt(x, z), drawY: undefined }); }, enter: id => { const s = standIn(id); Object.assign(player, { x: s.x, y: s.y, z: s.z, drawY: undefined }); }, roomAt, rain: v => { weather.target = weather.rain = v; weather.timer = 60; } };
