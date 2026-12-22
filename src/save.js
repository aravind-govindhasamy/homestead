import { pos, refreshTerrain, baseHeights, SIZE } from './terrain.js';
import { MODULE_DEFS, modules, placeModule, clearModules } from './buildings.js';
import { npcs } from './npcs.js';
import { plots, CROPS, showPlot } from './farm.js';

// ponytail: localStorage only; swap for a backend when cloud sync is real
export const SAVE_KEY = 'homestead-save', BACKUP_KEY = 'homestead-save-backup';
const VERSION = 6, HALF = SIZE / 2;
export const QUALITIES = ['auto', 'ultra', 'balanced', 'eco', 'lite'];

// localStorage is a trust boundary: another tab or extension can write anything here, so check shape and range
const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
const opt = (v, f) => v === undefined || f(v);
const list = (v, max, f) => Array.isArray(v) && v.length <= max && v.every(f);
const progress = d => d && typeof d === 'object' && Number.isInteger(d.harvested) && num(d.harvested, 0, 1e9) && Number.isInteger(d.day) && num(d.day, 1, 1e5) &&
  num(d.energy, 0, 100) && opt(d.hunger, v => num(v, 0, 100)) && opt(d.harmony, v => num(v, 0, 100)) && opt(d.farmSkill, v => num(v, 0, 10)) && opt(d.fishSkill, v => num(v, 0, 10)) &&
  opt(d.fishCount, v => Number.isInteger(v) && num(v, 0, 1e9)) && opt(d.lastTimestamp, Number.isFinite) && num(d.dayTime, 0, 23.99999);
const isV6 = d => progress(d) && d.v === VERSION &&
  list(d.land, baseHeights.length, e => Array.isArray(e) && Number.isInteger(e[0]) && num(e[0], 0, baseHeights.length - 1) && num(e[1], -100, 100)) &&
  list(d.modules, 10000, m => m && Object.hasOwn(MODULE_DEFS, m.type) && num(m.x, -HALF, HALF) && num(m.z, -HALF, HALF)) &&
  list(d.npcs, 50, n => n && num(n.rel, 0, 5)) && list(d.plots, plots.length, p => p && [0, 1, 2].includes(p.s) && num(p.t, 0, 1e4) && Number.isInteger(p.c) && num(p.c, 0, CROPS.length - 1)) &&
  d.player && num(d.player.x, -HALF, HALF) && num(d.player.z, -HALF, HALF) && num(d.player.y, -20, 100) && opt(d.quality, q => QUALITIES.includes(q));

// Saves from the first game (versions 3 to 5) stood on a different map: progress and friendships come across, places don't.
export function upgrade(d) {
  if (!progress(d) || ![3, 4, 5].includes(d.v)) return null;
  const { harvested, day, energy, hunger, harmony, farmSkill, fishSkill, fishCount, dayTime, lastTimestamp } = d;
  return { v: VERSION, upgraded: true, harvested, day, energy, hunger, harmony, farmSkill, fishSkill, fishCount, dayTime, lastTimestamp, land: [], modules: [], plots: [], player: null,
    npcs: (Array.isArray(d.npcs) ? d.npcs : []).slice(0, npcs.length).map(n => ({ rel: num(n?.rel, 0, 5) ? n.rel : 0 })) };
}

export function saveGame(s) {
  const land = [];
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - baseHeights[i]) > 0.005) land.push([i, Math.round(pos.getY(i) * 100) / 100]);
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  const data = {
    v: VERSION, land, modules: modules.map(m => ({ type: m.type, x: m.x, z: m.z })), npcs: npcs.map(n => ({ rel: r1(n.rel || 0) })),
    plots: plots.map(p => ({ s: p.state, t: r1(p.t), c: p.crop })), player: { x: r2(s.player.x), y: r2(s.player.y), z: r2(s.player.z) },
    harvested: s.harvested, day: s.day, energy: r1(s.energy), hunger: r1(s.hunger ?? 100), harmony: r1(s.harmony ?? 80), farmSkill: r1(s.farmSkill ?? 0), fishSkill: r1(s.fishSkill ?? 0),
    fishCount: s.fishCount ?? 0, dayTime: s.dayTime % 24, lastTimestamp: Date.now(), quality: s.quality || 'auto',
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch { return false; }   // storage full or blocked
}

// The saved state, or null. Anything this version can't read, or has to convert, is copied to the backup key first,
// because the next autosave writes over the original.
export function loadGame() {
  let raw = null; try { raw = localStorage.getItem(SAVE_KEY); } catch { return null; }
  if (!raw) return null;
  let d = null; try { d = JSON.parse(raw); } catch { /* handled below */ }
  if (!isV6(d)) {
    try { localStorage.setItem(BACKUP_KEY, raw); } catch { /* no room for a copy */ }
    d = upgrade(d);
    if (!d) return null;
  }
  for (let i = 0; i < pos.count; i++) pos.setY(i, baseHeights[i]);
  for (const [i, h] of d.land) pos.setY(i, h);
  refreshTerrain();
  clearModules();
  d.modules.forEach(m => placeModule(m.type, m.x, m.z));
  d.npcs.forEach((n, i) => { if (npcs[i]) npcs[i].rel = n.rel; });
  plots.forEach((p, i) => { const s = d.plots[i]; Object.assign(p, s ? { state: s.s, t: s.t, crop: s.c } : { state: 0, t: 0 }); showPlot(i); });
  return { ...d, hunger: d.hunger ?? 100, harmony: d.harmony ?? 80, farmSkill: d.farmSkill ?? 0, fishSkill: d.fishSkill ?? 0, fishCount: d.fishCount ?? 0, lastTimestamp: d.lastTimestamp ?? null, quality: d.quality ?? 'auto' };
}
