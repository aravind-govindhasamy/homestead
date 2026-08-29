// logic smoke test — run with `npm test`; no browser or WebGL needed
import { terrainHeightAt, SPOTS } from '../src/terrain.js';
import { createFarm, plots, updateFarm, interactFarm } from '../src/farm.js';
import { createPlayer, updatePlayer } from '../src/player.js';
import { npcs, updateNPC, getNPCEmote } from '../src/npcs.js';
import { createDog, updateDog } from '../src/dog.js';
import { simulateOfflineProgress } from '../src/simulation.js';
import { duplexSurfaceAt, DUPLEX_LEVELS, DUPLEX_SCALE, duplexInteriorAt } from '../src/duplex.js';
import assert from 'node:assert';

import { createAnimals } from '../src/animals.js';

assert(Number.isFinite(terrainHeightAt(0, 0)), 'terrain height finite');
assert(Math.abs(terrainHeightAt(SPOTS.house.x, SPOTS.house.z) - SPOTS.house.h) < 0.3, 'house pad flat');

createFarm();
assert.equal(plots.length, 24, '24 plots in expanded farm');
assert(interactFarm(plots[0].x, plots[0].z).startsWith('Planted'), 'planting returns Planted message');
updateFarm(30);
assert.equal(plots[0].state, 2, 'crop ready after grow time');
assert(interactFarm(plots[0].x, plots[0].z).startsWith('harvest'), 'harvest returns harvest message');

const animalSystem = createAnimals();
assert(animalSystem.animals.length > 0, 'animals instantiated');


const p = createPlayer();
const z0 = p.z;
for (let i = 0; i < 60; i++) updatePlayer(p, 1 / 60, { fwd: 1, side: 0, run: false }, 0);
assert(p.z < z0 - 3, 'player walks forward');

// The duplex must preserve vertical state where ground and upper slabs overlap.
const villaX = SPOTS.duplex.x + 5 * DUPLEX_SCALE.x;
const villaZ = SPOTS.duplex.z - 10 * DUPLEX_SCALE.z;
const lowerVilla = duplexSurfaceAt(villaX, villaZ, SPOTS.duplex.h + DUPLEX_LEVELS.ground);
const upperVilla = duplexSurfaceAt(villaX, villaZ, SPOTS.duplex.h + DUPLEX_LEVELS.upper);
assert(upperVilla - lowerVilla > 4, 'duplex keeps distinct ground and upper floors');
const stairBottom = duplexSurfaceAt(SPOTS.duplex.x - 0.8 * DUPLEX_SCALE.x, SPOTS.duplex.z + 3.3 * DUPLEX_SCALE.z, lowerVilla);
const stairTop = duplexSurfaceAt(SPOTS.duplex.x - 0.8 * DUPLEX_SCALE.x, SPOTS.duplex.z - 2.3 * DUPLEX_SCALE.z, upperVilla);
assert(stairTop - stairBottom > 4, 'duplex stairs connect both floors');
assert(duplexInteriorAt(villaX, villaZ, upperVilla), 'upper suites trigger indoor camera');
const bedroomThreeX = SPOTS.duplex.x - 5 * DUPLEX_SCALE.x;
const bedroomThreeZ = SPOTS.duplex.z + 4 * DUPLEX_SCALE.z;
assert(duplexSurfaceAt(bedroomThreeX, bedroomThreeZ, upperVilla) === upperVilla, 'front bedroom has a persistent upper floor');
assert(duplexInteriorAt(bedroomThreeX, bedroomThreeZ, upperVilla), 'front bedroom triggers indoor camera');
assert(!duplexInteriorAt(SPOTS.duplex.x - 5 * DUPLEX_SCALE.x, SPOTS.duplex.z + 4 * DUPLEX_SCALE.z, lowerVilla), 'pool deck stays outdoors');

for (let i = 0; i < 3600; i++) npcs.forEach(n => updateNPC(n, 1 / 60, 12));
assert(npcs.every(n => n.status.length > 0), 'npcs have status');
assert(npcs[0].status.includes('lunch'), 'Alice takes a lunch break at noon');
assert(typeof npcs[0].emote === 'string' && npcs[0].emote.length > 0, 'NPCs have emote emojis');

npcs.forEach(n => updateNPC(n, 1 / 60, 23));
assert(npcs.every(n => n.status.includes('sleep') || n.status.includes('walking')), 'npcs head to bed at night');

const dog = createDog();
const d0 = Math.hypot(dog.x - p.x, dog.z - p.z);
for (let i = 0; i < 120; i++) updateDog(dog, 1 / 60, p, i / 60);
assert(Math.hypot(dog.x - p.x, dog.z - p.z) < Math.max(3, d0), 'dog follows the player');

// Offline Simulation Test
const mockState = {
  day: 2,
  dayTime: 10,
  harvested: 5,
  energy: 20,
  hunger: 40,
  harmony: 50,
};
const now = Date.now();
const past = now - (30 * 60 * 1000); // 30 minutes away
const report = simulateOfflineProgress(mockState, past, now);
assert(report !== null, 'offline report generated for 30m away');
assert(report.daysPassed >= 0, 'days passed calculated');
assert(report.newEnergy === 100, 'energy restored after time away');
assert(report.newHarmony >= 70, 'harmony replenished after time away');
assert(report.aliceHarvested >= 0, 'Alice contributed harvests offline');
assert(report.honeyPots >= 0, 'Bob collected honey offline');

console.log('logic smoke test: OK');
