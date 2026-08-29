import { pos, refreshTerrain, SIZE } from './terrain.js';
import { MODULE_DEFS, modules, placeModule, clearModules } from './buildings.js';
import { npcs } from './npcs.js';
import { plots } from './farm.js';

// ponytail: localStorage only; swap for a backend/Firebase when cloud sync is real
const SAVE_KEY = 'homestead-save';
const VERSION = 5;
const HALF = SIZE / 2;

// localStorage is a trust boundary: another tab/extension can write anything here,
// so validate shape and clamp values before feeding it to the scene
function isValidSave(d) {
  return (
    d && typeof d === 'object' && (d.v === 3 || d.v === 4 || d.v === VERSION) &&
    Array.isArray(d.heights) && d.heights.length === pos.count &&
    d.heights.every(h => Number.isFinite(h) && Math.abs(h) <= 100) &&
    Array.isArray(d.modules) && d.modules.length <= 10000 &&
    d.modules.every(m => m && MODULE_DEFS[m.type] &&
      Number.isFinite(m.x) && Math.abs(m.x) <= HALF &&
      Number.isFinite(m.z) && Math.abs(m.z) <= HALF) &&
    Array.isArray(d.npcs) && d.npcs.length >= 2 &&
    d.npcs.every(s => s && Number.isFinite(s.x) && Number.isFinite(s.z)) &&
    Array.isArray(d.plots) && d.plots.length === plots.length &&
    d.plots.every(p => p && [0, 1, 2].includes(p.s) && Number.isFinite(p.t) && p.t >= 0 && p.t <= 10000) &&
    d.player && Number.isFinite(d.player.x) && Math.abs(d.player.x) <= HALF &&
    Number.isFinite(d.player.z) && Math.abs(d.player.z) <= HALF &&
    (d.player.y === undefined || (Number.isFinite(d.player.y) && Math.abs(d.player.y) <= 100)) &&
    Number.isInteger(d.harvested) && d.harvested >= 0 &&
    Number.isInteger(d.day) && d.day >= 1 && d.day <= 100000 &&
    Number.isFinite(d.energy) && d.energy >= 0 && d.energy <= 100 &&
    (d.hunger === undefined || (Number.isFinite(d.hunger) && d.hunger >= 0 && d.hunger <= 100)) &&
    (d.harmony === undefined || (Number.isFinite(d.harmony) && d.harmony >= 0 && d.harmony <= 100)) &&
    (d.farmSkill === undefined || (Number.isFinite(d.farmSkill) && d.farmSkill >= 0 && d.farmSkill <= 10)) &&
    (d.fishSkill === undefined || (Number.isFinite(d.fishSkill) && d.fishSkill >= 0 && d.fishSkill <= 10)) &&
    (d.fishCount === undefined || (Number.isInteger(d.fishCount) && d.fishCount >= 0)) &&
    (d.lastTimestamp === undefined || Number.isFinite(d.lastTimestamp)) &&
    (d.quality === undefined || ['ultra', 'balanced', 'eco'].includes(d.quality)) &&
    Number.isFinite(d.dayTime) && d.dayTime >= 0 && d.dayTime < 24
  );
}

export function saveGame(state) {
  const heights = Array.from({ length: pos.count }, (_, i) => Math.round(pos.getY(i) * 100) / 100);
  const data = {
    v: VERSION,
    heights,
    modules: modules.map(m => ({ type: m.type, x: m.x, z: m.z })),
    npcs: npcs.map(n => ({ x: n.x, z: n.z, rel: Math.round((n.rel || 0) * 10) / 10 })),
    plots: plots.map(p => ({ s: p.state, t: Math.round(p.t * 10) / 10 })),
    player: { x: state.player.x, y: state.player.y, z: state.player.z },
    harvested: state.harvested,
    day: state.day,
    energy: Math.round(state.energy),
    hunger: Math.round(state.hunger ?? 100),
    harmony: Math.round(state.harmony ?? 80),
    farmSkill: Math.round((state.farmSkill ?? 0) * 10) / 10,
    fishSkill: Math.round((state.fishSkill ?? 0) * 10) / 10,
    fishCount: state.fishCount ?? 0,
    dayTime: state.dayTime,
    lastTimestamp: Date.now(),
    quality: state.quality || 'balanced',
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

// returns saved state object or null if there is no valid save
export function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!isValidSave(data)) return null;

  data.heights.forEach((h, i) => pos.setY(i, h));
  refreshTerrain();
  clearModules();
  data.modules.forEach(m => placeModule(m.type, m.x, m.z));
  data.npcs.forEach((s, i) => {
    if (npcs[i]) {
      Object.assign(npcs[i], { x: s.x, z: s.z });
      if (s.rel !== undefined) npcs[i].rel = s.rel;
    }
  });
  data.plots.forEach((s, i) => {
    if (plots[i]) {
      Object.assign(plots[i], { state: s.s, t: s.t });
      if (s.s === 2) {
        if (plots[i].crop) plots[i].crop.visible = true;
        if (plots[i].fruit) plots[i].fruit.visible = true;
      }
    }
  });
  return {
    dayTime: data.dayTime,
    player: data.player,
    harvested: data.harvested,
    day: data.day,
    energy: data.energy,
    hunger: data.hunger ?? 100,
    harmony: data.harmony ?? 80,
    farmSkill: data.farmSkill ?? 0,
    fishSkill: data.fishSkill ?? 0,
    fishCount: data.fishCount ?? 0,
    lastTimestamp: data.lastTimestamp ?? null,
    quality: data.quality ?? 'balanced',
  };
}
