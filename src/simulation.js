// Offline simulation and catch-up engine
import { plots } from './farm.js';
import { npcs } from './npcs.js';

export const GAME_HOURS_PER_SEC = 0.1; // 1 real sec = 0.1 game hour (4 min per in-game day)

/**
 * Calculates offline progress when reopening the tab or resuming after time away.
 * @param {Object} state - Current game state
 * @param {number} lastTimestamp - Unix epoch ms when game was last saved
 * @param {number} nowTimestamp - Current Unix epoch ms
 * @returns {Object|null} Simulation results including summary messages and updated state
 */
export function simulateOfflineProgress(state, lastTimestamp, nowTimestamp = Date.now()) {
  if (!lastTimestamp || lastTimestamp >= nowTimestamp) return null;

  const elapsedMs = nowTimestamp - lastTimestamp;
  const elapsedRealSec = elapsedMs / 1000;

  // Ignore negligible blips (< 10 seconds away)
  if (elapsedRealSec < 10) return null;

  // Calculate elapsed game hours (capped at 240 game hours = 10 full days max for sanity)
  const maxElapsedSec = 240 / GAME_HOURS_PER_SEC; // 2400 real seconds = 40 mins real-time cap for bulk simulation
  const effectiveRealSec = Math.min(elapsedRealSec, maxElapsedSec);
  const elapsedGameHours = effectiveRealSec * GAME_HOURS_PER_SEC;
  const daysPassed = Math.floor(elapsedGameHours / 24);
  const remainingHours = elapsedGameHours % 24;

  // 1. Advance in-game clock
  let newDay = state.day + daysPassed;
  let newDayTime = (state.dayTime + remainingHours);
  if (newDayTime >= 24) {
    newDay += Math.floor(newDayTime / 24);
    newDayTime = newDayTime % 24;
  }

  // 2. Advance Crop Growth
  let cropsMatured = 0;
  for (const p of plots) {
    if (p.state === 1) { // growing
      p.t += effectiveRealSec;
      if (p.t >= 25) {
        p.state = 2; // ready
        if (p.crop) p.crop.visible = true;
        if (p.fruit) p.fruit.visible = true;
        if (p.crop) p.crop.scale.setScalar(1);
        cropsMatured++;
      }
    }
  }

  // 3. Autonomous NPC Offline Productivity
  // Alice tends and harvests mature crops, planting seeds
  const aliceWorkHours = elapsedGameHours * 0.45; // Alice works ~45% of daylight hours
  const aliceHarvested = Math.min(15, Math.floor(aliceWorkHours * 0.4));
  
  // Bob collects honey from hives
  const bobWorkHours = elapsedGameHours * 0.4;
  const honeyPots = Math.min(10, Math.floor(bobWorkHours * 0.3));

  // Charlie tidies up and surveys
  const charlieSurveys = Math.min(8, Math.floor(elapsedGameHours * 0.25));

  // Update harvested counts
  const totalGifts = aliceHarvested + honeyPots;
  const newHarvested = (state.harvested || 0) + totalGifts;

  // 4. Player & Wellness Recovery
  // Resting offline fully restores player energy and boosts harmony
  const newEnergy = 100;
  const newHunger = Math.max(35, Math.min(100, (state.hunger ?? 100) + 20));
  const newHarmony = Math.min(100, Math.max(70, (state.harmony ?? 80) + 15));

  // Boost NPC friendships slightly from harmonious cohabitation
  for (const n of npcs) {
    n.rel = Math.min(5, (n.rel || 0) + 0.1 * Math.min(5, daysPassed + 1));
  }

  // Format real-world elapsed time string
  const timeAwayStr = formatTimeAway(elapsedRealSec);

  const report = {
    elapsedRealSec,
    timeAwayStr,
    elapsedGameHours: Math.round(elapsedGameHours * 10) / 10,
    daysPassed,
    cropsMatured,
    aliceHarvested,
    honeyPots,
    charlieSurveys,
    totalGifts,
    newDay,
    newDayTime,
    newEnergy,
    newHunger,
    newHarmony,
    newHarvested,
  };

  return report;
}

function formatTimeAway(seconds) {
  if (seconds < 60) return `${Math.floor(seconds)} seconds`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''}`;
  const hours = Math.floor(minutes / 60);
  const remMins = minutes % 60;
  if (hours < 24) return `${hours} hr${hours > 1 ? 's' : ''} ${remMins} min${remMins !== 1 ? 's' : ''}`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `${days} day${days > 1 ? 's' : ''} ${remHours} hr${remHours !== 1 ? 's' : ''}`;
}
