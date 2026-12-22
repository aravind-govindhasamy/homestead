// logic test: run with `npm test`; no browser or WebGL needed
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };

const { terrainHeightAt, SPOTS, sculptAt } = await import('../src/terrain.js');
const C = await import('../src/collide.js');
const { createHouse } = await import('../src/house.js');
const { createFarm, plots, updateFarm, plant, harvest, nearestPlot, GROW_TIME } = await import('../src/farm.js');
const { createAnimals, animals, COOP } = await import('../src/animals.js');
const { buildScenery } = await import('../src/environment.js');
const { createPlayer, updatePlayer, START } = await import('../src/player.js');
const { npcs, updateNPC, getGreeting, TASK_POINTS, CAMPFIRE, BENCH } = await import('../src/npcs.js');
const { createDog, updateDog } = await import('../src/dog.js');
const { simulateOfflineProgress } = await import('../src/simulation.js');
const { saveGame, loadGame, SAVE_KEY, BACKUP_KEY } = await import('../src/save.js');
const { findAction, ACTIONS } = await import('../src/interact.js');
const { home, HOME_Y, groundAt, blocked, slide, standIn } = C;
createHouse(); createFarm(); createAnimals(); buildScenery();

// ---- land ----
assert(Math.abs(terrainHeightAt(0, 0) - SPOTS.house.h) < 0.3, 'house pad flat');
const before = terrainHeightAt(34, 0); sculptAt({ x: 34, z: 0 }, 1); assert.equal(terrainHeightAt(34, 0), before, 'land under the house is locked');

// ---- walk from the gate, by the player's own rules, and see what can be reached ----
const key = (x, z, y) => `${Math.round(x * 4)},${Math.round(z * 4)},${Math.round(y * 2)}`, seen = new Map(), queue = [[START.x, START.z, groundAt(START.x, START.z)]];
seen.set(key(...queue[0]), queue[0]);
for (let i = 0; i < queue.length; i++) { const [x, z, y] = queue[i]; for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) { const p = { x, z }, f = slide(p, dx, dz, y); if (Math.hypot(p.x - x - dx, p.z - z - dz) > 0.02 || Math.abs(p.x) > 67 || Math.abs(p.z) > 67) continue; const k = key(p.x, p.z, f); if (!seen.has(k)) { seen.set(k, 1); queue.push([p.x, p.z, f]); } } }
const reach = (x, z, r = 1) => queue.some(q => Math.hypot(q[0] - x, q[1] - z) < r);
const rooms = new Set(queue.map(([x, z, y]) => C.roomAt(x, z, y)?.id));
assert.deepEqual(home.rooms.filter(r => !rooms.has(r.id)).map(r => r.name), [], 'every room of the house can be walked to, on all three floors');
for (const [n, [x, z]] of Object.entries(TASK_POINTS)) assert(reach(x, z, 1.8), `neighbours' ${n} can be reached`);
for (const [n, x, z] of [['hen house', COOP.x, COOP.z + 2], ['well', SPOTS.farm.x + 6.5, SPOTS.farm.z - 9.4], ['mango trees', SPOTS.farm.x - 15.5, SPOTS.farm.z + 1], ['fire', CAMPFIRE.x, CAMPFIRE.z + 1], ['bench', BENCH.x + 0.8, BENCH.z], ['bed', -4.2, -2.2], ['kitchen', 3, -3], ['lamp', -5, 4.9], ['books', -1.6, 5], ['verandah', 2.6, 7.1]]) assert(reach(x, z, 1), `${n} can be reached`);
for (const a of plots) assert(reach(a.x, a.z), 'every bed can be reached');
for (const r of home.rooms) { const s = standIn(r.id); assert(s && !blocked(s.x, s.z, s.y), `tour can stand in ${r.name}`); }

// walls stop you, also at a run and at a low frame rate
const p = createPlayer(), run = { fwd: 1, side: 0, run: true };
Object.assign(p, { x: SPOTS.home.x - 5, z: SPOTS.home.z + 25, y: undefined }); p.y = groundAt(p.x, p.z);
for (let i = 0; i < 60; i++) updatePlayer(p, 0.1, run, 0);
assert(p.z > SPOTS.home.z + 21, 'the compound wall stops a runner');
Object.assign(p, START, { y: groundAt(START.x, START.z) }); for (let i = 0; i < 20; i++) updatePlayer(p, 0.1, run, 0);
assert(p.z < SPOTS.home.z + 20, 'the gate lets you through');

// ---- farm ----
assert.equal(plots.length, 24); const i0 = nearestPlot(plots[0].x, plots[0].z); plant(i0, 2); updateFarm(GROW_TIME / 2); assert.equal(plots[i0].state, 1); updateFarm(GROW_TIME); assert.equal(plots[i0].state, 2, 'crop ripens'); assert.equal(harvest(i0).name, 'brinjal'); assert.equal(plots[i0].state, 0);
assert(animals.length >= 12);

// ---- neighbours keep their day ----
const day = (h, s) => { for (let i = 0; i < s * 10; i++) npcs.forEach(n => updateNPC(n, 0.1, h)); };
for (const h of [8, 9.5, 12.4, 14, 18, 20, 23.5]) { day(h, 90); for (const n of npcs) { assert(!n.status.startsWith('walking'), `${n.name} arrives by ${h}: ${n.status} at ${n.x.toFixed(1)}, ${n.z.toFixed(1)}`); assert(!blocked(n.x, n.z, n.y), `${n.name} is not inside something at ${h}`); assert(getGreeting(n).includes(n.name)); } }
const away = npcs.map(n => `${n.x.toFixed(1)},${n.z.toFixed(1)}`); assert.equal(new Set(away).size, 3, 'neighbours do not share one spot');

// ---- dog ----
const dog = createDog(), S = { dayTime: 12, day: 3, energy: 50, hunger: 50, harmony: 50, last: {}, dog, hours: () => 60 };
for (const id of ['hall', 'master_bed', 'roof_ne']) { const s = standIn(id); Object.assign(p, { x: s.x, y: s.y, z: s.z }); for (let i = 0; i < 200; i++) updateDog(dog, 0.05, p, i / 20); assert(Math.hypot(dog.x - p.x, dog.z - p.z) < 3 && Math.abs(dog.y - p.y) < 1, `dog follows to ${id}`); }

// ---- every action runs ----
const G = { toast: m => assert(typeof m === 'string' && m), burst() {}, give: g => { for (const k in g) S[k] += g[k]; }, produce() {}, harvested() {}, talk() {}, fish() {}, sleep() {} };
Object.assign(p, { x: plots[0].x, z: plots[0].z });
for (const a of ACTIONS) { assert(typeof a.hint === 'string' || typeof a.hint(S, p) === 'string'); a.run(S, G, p); }
dog.x = dog.z = 60; const s = standIn('kitchen'); Object.assign(p, { x: s.x, y: s.y, z: s.z }); assert.match(findAction(S, p).hint, /Cook/);
Object.assign(p, { x: SPOTS.pond.x + 10, z: SPOTS.pond.z - 3 }); p.y = groundAt(p.x, p.z); assert.match(findAction(S, p).hint, /Fish/);

// ---- saves ----
const state = { ...S, player: { x: 1, y: 2, z: 3 }, harvested: 9, fishCount: 2, farmSkill: 1.5, fishSkill: 0.4, quality: 'eco', dayTime: 7.25, day: 4, energy: 61, hunger: 44, harmony: 70 };
plant(5, 3); npcs[1].rel = 2.5; assert(saveGame(state)); npcs[1].rel = 0; harvest(5);
let d = loadGame(); assert.equal(d.harvested, 9); assert.equal(d.quality, 'eco'); assert.deepEqual(d.player, { x: 1, y: 2, z: 3 }); assert.equal(plots[5].state, 1); assert.equal(plots[5].crop, 3); assert.equal(npcs[1].rel, 2.5); assert(!store.has(BACKUP_KEY), 'a good save needs no backup');
const old = readFileSync(new URL('fixtures/save-v3.json', import.meta.url), 'utf8'), o = JSON.parse(old);   // made by the first version of the game
store.set(SAVE_KEY, old); d = loadGame(); assert(d?.upgraded && d.harvested === o.harvested && d.day === o.day && d.energy === o.energy, 'version 3 save comes across'); assert.equal(store.get(BACKUP_KEY), old, 'and is kept as a backup');
for (const v of [4, 5]) { store.set(SAVE_KEY, JSON.stringify({ ...o, v, harmony: 77 })); assert.equal(loadGame().harmony, 77, `version ${v}`); }
for (const bad of ['{', 'null', '[]', '{"v":6}', JSON.stringify({ ...o, v: 99 }), JSON.stringify({ ...o, energy: 1e9 }), JSON.stringify({ ...o, day: '<img>' })]) { store.set(SAVE_KEY, bad); assert.equal(loadGame(), null, `refused: ${bad.slice(0, 30)}`); assert.equal(store.get(BACKUP_KEY), bad, 'unreadable saves are backed up'); }

// ---- time away ----
const r = simulateOfflineProgress({ ...state }, Date.now() - 30 * 60000); assert(r.newEnergy === 100 && r.elapsedGameHours > 0 && r.cropBaskets >= 0);
console.log(`logic test OK: ${home.rooms.length} rooms, ${ACTIONS.length} actions, ${queue.length} steps walked`);
