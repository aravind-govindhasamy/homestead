// Offline simulation and catch-up engine
import { plots, showPlot, GROW_TIME } from './farm.js';
import { npcs } from './npcs.js';

export const GAME_HOURS_PER_SEC = 0.04; // one game day takes 10 minutes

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
  const maxElapsedSec = 240 / GAME_HOURS_PER_SEC;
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
  plots.forEach((p, i) => {
    if (p.state !== 1) return;
    p.t += effectiveRealSec;
    if (p.t >= GROW_TIME) { p.state = 2; cropsMatured++; }
    showPlot(i);
  });

  // 3. Autonomous NPC Offline Productivity
  // Selvi tends and harvests mature crops, planting seeds
  const selviHours = elapsedGameHours * 0.45; // Selvi works ~45% of daylight hours
  const cropBaskets = Math.min(15, Math.floor(selviHours * 0.4));
  
  // Murugan collects honey from hives
  const muruganHours = elapsedGameHours * 0.4;
  const honeyPots = Math.min(10, Math.floor(muruganHours * 0.3));

  // Update harvested counts
  const totalGifts = cropBaskets + honeyPots;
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
    cropBaskets,
    honeyPots,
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
