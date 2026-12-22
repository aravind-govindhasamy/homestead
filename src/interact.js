// Everything the player can do, in one table. The first entry that fits is both the hint on screen and the action.
import { SPOTS, WATER_LEVEL } from './terrain.js';
import { roomAt } from './collide.js';
import { npcs, getGreeting, CAMPFIRE, BENCH } from './npcs.js';
import { plots, nearestPlot, plant, harvest, CROPS } from './farm.js';
import { COOP } from './animals.js';

const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
const pick = a => a[Math.floor(Math.random() * a.length)];
export const isNight = S => S.dayTime >= 20 || S.dayTime < 5;
const at = (x, z, r) => (S, p) => near(p, x, z, r);
const inHouse = (x, z, r) => (S, p) => near(p, SPOTS.house.x + x, SPOTS.house.z + z, r);
const room = (...ids) => (S, p) => ids.includes(p.room?.id);

export function meal(h) {
  return h < 11 ? ['idli and sambar 🍚', 45, 30] : h < 16 ? ['a banana-leaf lunch 🍛', 55, 25] : h < 21 ? ['dosai with chutney 🫓', 50, 25] : ['warm turmeric milk 🥛', 25, 12];
}
const cook = (S, G) => { const [name, food, energy] = meal(S.dayTime); G.give({ hunger: food, energy, harmony: 20 }); G.toast(`You cook ${name}`); };
const sleep = (S, G) => { if (isNight(S)) G.sleep(); else { G.give({ energy: 25, harmony: 15 }); G.toast('A short nap. You feel fresher 😌'); } };
const bedHint = S => isNight(S) ? '💤 Sleep until morning' : '🛏️ Take a nap';
const rest = (msg, energy = 15, harmony = 20) => (S, G) => { G.give({ energy, harmony }); G.toast(msg); };
const once = (key, hours) => S => S.hours() - (S.last[key] ?? -99) >= hours;
const mark = (S, key) => { S.last[key] = S.hours(); };
// something that needs time before it can be done again
const daily = (where, key, hours, hint, wait, run) => ({ where, hint: S => once(key, hours)(S) ? hint : wait, run: (S, G) => { if (!once(key, hours)(S)) return G.toast(wait); mark(S, key); run(S, G); } });

export const ACTIONS = [
  { where: S => S.fishing, hint: '🎣 Waiting for a bite…', run: (S, G) => G.toast('Patience… wait for the float to dip 🎣') },
  { where: (S, p) => npcs.some(n => near(p, n.x, n.z, nearestPlot(p.x, p.z, 1.3) >= 0 ? 0.9 : 2) && Math.abs(n.y - p.y) < 1.5), hint: (S, p) => `💬 Talk to ${closest(p).name}`, run: (S, G, p) => G.talk(closest(p), getGreeting(closest(p))) },
  // the farm
  { where: (S, p) => nearestPlot(p.x, p.z) >= 0, hint: (S, p) => { const q = plots[nearestPlot(p.x, p.z)]; return q.state === 0 ? '🌱 Plant this bed' : q.state === 2 ? `${CROPS[q.crop].emoji} Harvest the ${CROPS[q.crop].name}` : `👀 The ${CROPS[q.crop].name} is growing`; },
    run: (S, G, p) => { const i = nearestPlot(p.x, p.z), q = plots[i]; if (q.state === 1) return G.toast('Still growing…'); if (S.energy < 3) return G.toast('Too tired to work. Rest a while or eat something'); if (q.state === 0) { const c = plant(i, Math.floor(Math.random() * CROPS.length)); G.give({ energy: -2 }); G.toast(`Planted ${c.name} ${c.emoji}`); } else G.harvested(harvest(i)); } },
  daily(at(SPOTS.farm.x - 15.5, SPOTS.farm.z + 1, 6.5), 'mango', 6, '🥭 Pick mangoes', '🥭 No ripe mangoes just now', (S, G) => { G.give({ hunger: 30, energy: 15, harmony: 10 }); G.toast('Sweet ripe mangoes, straight from the tree 🥭'); G.burst(0xf0a02c); }),
  { where: at(SPOTS.farm.x + 6.5, SPOTS.farm.z - 11, 2.4), hint: '🪣 Draw water', run: rest('Cool, clear well water 💧', 10, 8) },
  // the animals
  daily(at(COOP.x, COOP.z, 3), 'eggs', 12, '🥚 Collect eggs', '🐔 The hens have not laid yet', (S, G) => { G.produce(1); G.give({ harmony: 8 }); G.toast('A few warm eggs from the nest box 🥚'); G.burst(0xfef3c7); }),
  daily((S, p) => near(p, SPOTS.pasture.x - 2.5, SPOTS.pasture.z + 1, 2.4) || near(p, SPOTS.pasture.x + 4, SPOTS.pasture.z - 1.5, 2.4), 'milk', 10, '🥛 Milk the cow', '🐄 Already milked. She is resting', (S, G) => { G.produce(1); G.give({ hunger: 15, energy: 10, harmony: 12 }); G.toast('A pail of fresh milk 🥛'); G.burst(0xffffff); }),
  { where: at(SPOTS.pasture.x - 5.7, SPOTS.pasture.z + 6, 3), hint: '🐐 Feed the goats', run: rest('The goats crowd round for leaves 🐐', 0, 15) },
  daily(at(SPOTS.hives.x, SPOTS.hives.z, 6.5), 'honey', 24, '🍯 Collect honey', '🐝 The bees are still filling the combs', (S, G) => { G.produce(2); G.give({ harmony: 15 }); G.toast('Two jars of golden honey 🍯'); G.burst(0xf59e0b); }),
  { where: (S, p) => near(p, 2.9, 7.9, 1.2) || near(p, SPOTS.home.x - 1.2, SPOTS.home.z + 0.9, 1.2), hint: '🐱 Stroke the cat', run: rest('Purrrr… 🐱', 0, 12) },
  // Compact Duplex Lite, room by room
  { where: room('kitchen'), hint: '🍳 Cook a meal', run: cook },
  { where: room('dining'), hint: '🍛 Sit down to eat', run: cook },
  { where: room('master_bed', 'bed2_bed', 'bed3_bed', 'worker_room'), hint: bedHint, run: sleep },
  { where: room('pooja'), hint: '🪔 Light the lamp', run: rest('You light the lamp and stand quietly for a minute 🪔', 10, 30) },
  { where: room('oonjal'), hint: '🪑 Swing on the oonjal', run: rest('Back and forth on the oonjal. The afternoon slows down 🌿', 20, 25) },
  { where: room('courtyard'), hint: '🌿 Sit in the courtyard', run: rest('Open sky above, cool stone below 🌿', 15, 25) },
  { where: room('hall', 'family', 'lounge'), hint: '🛋️ Rest on the sofa', run: rest('You put your feet up for a while 🛋️', 20, 15) },
  { where: room('game'), hint: '🎬 Watch a film', run: rest('A good film and a bowl of murukku 🎬', 15, 25) },
  { where: room('studio'), hint: '💻 Work on an idea', run: (S, G) => { if (S.energy < 12) return G.toast('Too tired to think. Rest first'); G.give({ energy: -8, harmony: 20 }); G.toast(pick(['You sketch a drip line for the far beds 💡', 'You sort out the plan for next week 📝', 'A sensor idea for the well finally makes sense 💡'])); } },
  { where: room('thinnai', 'sitout', 'balcony'), hint: '🌬️ Sit and enjoy the breeze', run: rest('You sit a while and watch the farm 🌾', 15, 20) },
  { where: room('roof_ne'), hint: '🧘 Do some yoga', run: rest('Slow breaths, a long stretch 🧘', 20, 30) },
  { where: room('roof_garden', 'kitchen_garden'), hint: '🌿 Tend the garden', run: rest('You water the pots and pinch out a few leaves 🌿', -3, 20) },
  { where: room('play_area'), hint: '🛝 Have a go on the swing', run: rest('Nobody is too old for a swing 😄', 5, 20) },
  { where: room('annex_store'), hint: '🔧 Fix something', run: rest('One less squeaky hinge in the world 🔧', -5, 20) },
  // the neighbours' house
  { where: inHouse(-4.2, -4, 2.8), hint: bedHint, run: sleep },
  { where: inHouse(4.2, -4.2, 3), hint: '🍳 Cook a meal', run: cook },
  { where: inHouse(4.2, 3.2, 2.5), hint: '☕ Have filter coffee', run: rest('Strong filter coffee in a steel tumbler ☕', 25, 15) },
  { where: inHouse(-5.2, 5.4, 1.4), hint: '🪔 Light the lamp', run: rest('You light the brass lamp 🪔', 10, 25) },
  { where: inHouse(-1.6, 5, 1.5), hint: '📖 Read a book', run: rest('A few quiet pages 📖', 5, 25) },
  { where: inHouse(-4.2, 3, 2.5), hint: '🛋️ Rest on the sofa', run: rest('You put your feet up for a while 🛋️', 20, 15) },
  { where: inHouse(2.6, 7.6, 1.8), hint: '🌿 Sit on the verandah', run: rest('You sit and watch the lane 🌿', 15, 20) },
  // outdoors
  { where: at(CAMPFIRE.x, CAMPFIRE.z, 3.6), hint: S => isNight(S) ? '⭐ Look at the stars' : '🔥 Rest by the fire', run: (S, G) => isNight(S) ? rest(pick(['Orion is climbing over the palms ⭐', 'Seven faint sisters: the Pleiades ⭐', 'A planet, bright and steady, low in the west ⭐']), 5, 20)(S, G) : rest('You sit on a log and catch your breath', 12, 12)(S, G) },
  { where: at(BENCH.x, BENCH.z, 1.8), hint: '🪷 Sit by the pond', run: rest('Dragonflies skim over the lotus leaves 🪷', 15, 25) },
  { where: (S, p) => near(p, SPOTS.pond.x, SPOTS.pond.z, SPOTS.pond.r + 2.5) && p.y > WATER_LEVEL - 0.6, hint: '🎣 Fish', run: (S, G) => G.fish() },
  daily((S, p) => near(p, S.dog.x, S.dog.z, 1.7), 'dog', 2, '🐕 Pet Biscuit', '🐕 Biscuit is happy', (S, G) => { G.give({ energy: 5, harmony: 15 }); G.toast('Biscuit leans against your leg 🐕'); }),
];
const closest = p => npcs.reduce((a, b) => Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a);

export function findAction(S, p) {
  p.room = roomAt(p.x, p.z, p.y);
  const a = ACTIONS.find(x => x.where(S, p));
  return a ? { hint: typeof a.hint === 'function' ? a.hint(S, p) : a.hint, run: G => a.run(S, G, p) } : null;
}
