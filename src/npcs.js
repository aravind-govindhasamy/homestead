import * as THREE from 'three';
import { SPOTS } from './terrain.js';
import { groundAt, slide } from './collide.js';
import { field, steer } from './nav.js';
import { createCharacter, animateCharacter, settle, turnTo } from './player.js';

export const BENCH = { x: SPOTS.pond.x + 10.6, z: SPOTS.pond.z };
export const CAMPFIRE = { x: 10.5, z: 11.5 };
export const TASK_POINTS = {
  field: [SPOTS.farm.x + 1.5, SPOTS.farm.z - 3.4], shed: [SPOTS.pasture.x + 6, SPOTS.pasture.z + 3], hives: [SPOTS.hives.x, SPOTS.hives.z + 1.6],
  home: [0, 3.4], pond: [BENCH.x + 1, BENCH.z + 3], campfire: [CAMPFIRE.x, CAMPFIRE.z],
};
const PLACE = { field: 'the field', shed: 'the cow shed', hives: 'the hives', home: 'home', pond: 'the pond', campfire: 'the campfire' };

// daily schedule: [startHour, place, doing, emote]
export const npcs = [
  { name: 'Selvi', role: 'farmer', look: { top: 0xc8415f, bottom: 0x2f8f6b, trim: 0xf2c14e, wear: 'saree' },
    schedule: [[6, 'field', 'tending the crops', '🌾'], [12, 'home', 'having lunch at home', '🍛'], [13.5, 'field', 'tending the crops', '🌾'], [17, 'pond', 'resting by the pond', '🪷'], [19.5, 'campfire', 'sitting at the campfire', '🔥'], [21.5, 'home', 'sleeping', '💤']] },
  { name: 'Murugan', role: 'beekeeper', look: { top: 0xf4f1e6, bottom: 0xfbfaf4, trim: 0x2f7d4f, wear: 'veshti', skin: 0x7d5036 },
    schedule: [[6.5, 'shed', 'feeding the cows', '🐄'], [9, 'hives', 'checking the hives', '🍯'], [12, 'home', 'having lunch at home', '🍛'], [13.5, 'hives', 'checking the hives', '🍯'], [17.5, 'campfire', 'unwinding at the fire', '🔥'], [20.5, 'home', 'sleeping', '💤']] },
  { name: 'Karthik', role: 'builder', look: { top: 0xe0912f, bottom: 0x3d4a63, wear: 'trousers', skin: 0x8a5a3c, hat: 0xd9b56a },
    schedule: [[7, 'home', 'having breakfast', '☕'], [8.5, 'shed', 'mending the cow shed', '🔨'], [12.5, 'campfire', 'taking a lunch break', '🍛'], [13.5, 'field', 'measuring the land', '📐'], [17.5, 'pond', 'resting by the pond', '🪷'], [20.5, 'campfire', 'chatting by the fire', '🔥'], [22.5, 'home', 'sleeping', '💤']] },
].map((n, i) => ({ ...n, ...createCharacter(n.look), i, x: -1.6 + i * 1.6, z: 3.4, y: undefined, heading: 0, status: '', emote: '✨', rel: 0 }));

export const SAY = {
  'tending the crops': ['Water early, before the sun gets strong.', 'The marigolds keep some of the pests away.', 'Good soil first. Everything else follows.'],
  'feeding the cows': ['They know the sound of my bucket.', 'Fresh straw, clean water, and she is happy.'],
  'checking the hives': ['Walk slowly here and the bees will ignore you.', 'More flowers this season, so more honey.'],
  'having breakfast': ['Filter coffee first, then work.', 'Come in, there are hot idlis.'],
  'having lunch at home': ['Sit down, there is plenty of sambar.', 'Eat before you go back out in this heat.'],
  'taking a lunch break': ['Ten minutes in the shade, then back to it.'],
  'mending the cow shed': ['A new layer of palm thatch keeps it cool inside.', 'Measure twice. Wood is not cheap.'],
  'measuring the land': ['A level string line saves a lot of argument later.', 'Have you seen the courtyard in the new house? It lets the hot air out.'],
  'resting by the pond': ['The breeze is best at this hour.', 'I saw a kingfisher here yesterday.'],
  fire: ['Come and sit a while.', 'You can see so many stars from here.'],
};
export function getGreeting(n) {
  if (n.status === 'sleeping') return `${n.name} is fast asleep 💤`;
  if (n.status.startsWith('walking')) return `${n.name}: “On my way to ${n.status.slice(11)}. Walk with me!”`;
  const lines = SAY[n.status] || SAY.fire; n.line = ((n.line ?? -1) + 1) % lines.length;
  return `${n.name}: “${lines[n.line]}”`;
}

const block = (schedule, h) => { let cur = schedule[schedule.length - 1]; for (const b of schedule) if (h >= b[0]) cur = b; return cur; };
// spread people around a shared spot, so they don't stand inside each other
const SPREAD = [[-1.5, 0.4], [1.5, 0.4], [0, -1.6]];
export function updateNPC(n, dt, dayTime, player) {
  const [, place, doing, emote] = block(n.schedule, dayTime), base = TASK_POINTS[place], [tx, tz] = [base[0] + SPREAD[n.i][0], base[1] + SPREAD[n.i][1]];
  n.y ??= groundAt(n.x, n.z);
  const dx = tx - n.x, dz = tz - n.z, dist = Math.hypot(dx, dz), arrived = n.place === place && dist < 1.4;
  let speed = 0;
  if (dist > (arrived ? 1.4 : 0.35)) {
    const talking = player && Math.hypot(player.x - n.x, player.z - n.z) < 1.3;
    n.place = null; n.status = `walking to ${PLACE[place]}`; n.emote = '🚶';
    if (!talking) {
      speed = 2.6;
      const near = Math.hypot(base[0] - n.x, base[1] - n.z) < 2.6, [sx, sz] = near ? [dx / dist, dz / dist] : steer(field(place, ...base), n.x, n.z, ...base), ox = n.x, oz = n.z;
      n.y = slide(n, sx * speed * dt, sz * speed * dt, n.y);
      turnTo(n, Math.atan2(sx, sz), dt * 8);
      // close enough: something is standing on the exact spot
      if (Math.hypot(n.x - ox, n.z - oz) < speed * dt * 0.3) { n.stuck = (n.stuck || 0) + dt; if (n.stuck > 1 && near) n.place = place; if (n.stuck > 4) { [n.x, n.z] = base; n.y = groundAt(...base); n.stuck = 0; } } else n.stuck = 0;
    }
  } else { n.place = place; n.status = doing; n.emote = emote; if (player && Math.hypot(player.x - n.x, player.z - n.z) < 3) turnTo(n, Math.atan2(player.x - n.x, player.z - n.z), dt * 5); else if (place === 'campfire') turnTo(n, Math.atan2(-SPREAD[n.i][0], -SPREAD[n.i][1]), dt * 3); }
  n.y = groundAt(n.x, n.z, n.y);
  settle(n, dt);
  animateCharacter(n, dt, speed);
}
