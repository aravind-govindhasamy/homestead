// browser test on the built game: `npm run build && npm run test:e2e`. Fails on console errors; pictures go to test/shots/.
import assert from 'node:assert';
import { mkdirSync, readFileSync } from 'node:fs';
import { open, wait } from './browser.mjs';
const out = new URL('shots/', import.meta.url); mkdirSync(out, { recursive: true });
const shot = (g, n) => g.page.screenshot({ path: `${out.pathname.replace(/^\/(\w:)/, '$1')}${n}.png` });
const pos = g => g.page.evaluate(() => ({ x: homestead.player.x, y: homestead.player.y, z: homestead.player.z })), text = (g, id) => g.page.$eval(id, e => e.textContent), hidden = (g, id) => g.page.$eval(id, e => e.hidden);

async function computer() {
  const g = await open(); await wait(1200); await shot(g, 'day');
  const a = await pos(g); assert.match(await text(g, '#clock'), /^\d\d:\d\d$/); assert.match(await text(g, '#day-label'), /^Day 1 /);
  await g.page.keyboard.down('w'); await wait(1300); await g.page.keyboard.up('w'); const b = await pos(g); assert(b.z < a.z - 1.5, 'W walks through the gate');
  const yaw = await g.page.evaluate(() => homestead.look.yaw); await g.page.mouse.move(600, 300); await g.page.mouse.down(); await g.page.mouse.move(800, 300, { steps: 4 }); await g.page.mouse.up(); assert.notEqual(await g.page.evaluate(() => homestead.look.yaw), yaw, 'dragging turns the view');
  // plant and harvest with the E key
  await g.page.evaluate(() => { const p = homestead.plots[8]; homestead.goTo(p.x, p.z); homestead.setView('third'); }); await wait(500); assert.match(await text(g, '#act'), /Plant/);
  await g.page.keyboard.press('e'); await wait(500); assert.equal(await g.page.evaluate(() => homestead.plots[8].state), 1); await g.page.evaluate(() => homestead.plots.forEach((p, i) => { if (i !== 8 && i % 5) Object.assign(p, { state: 1, crop: i % 7, t: 24.5, shown: -99 }); else p.t = 24.5; })); await wait(1600); await shot(g, 'farm'); assert.match(await text(g, '#act'), /Harvest/); await g.page.keyboard.press('e'); assert.equal(await g.page.evaluate(() => homestead.S.harvested), 1);
  // the tour reaches all three floors
  await g.page.evaluate(() => homestead.setView('smart')); const floors = new Set();
  for (let i = 0; i < 17; i++) { await g.page.click(i ? '#tour-next' : '#tour-btn'); await wait(260); const info = await text(g, '#tour-info'); floors.add(info.split(' · ')[0]); if ([1, 2, 7, 11, 12].includes(i)) await shot(g, `room-${i}`); }
  assert.deepEqual([...floors], ['Ground floor', 'First floor', 'Roof terrace']); await g.page.click('#tour-end'); assert(await hidden(g, '#tour'));
  // menu pauses, modes show only their own tools
  await g.page.keyboard.press('p'); const t0 = await g.page.evaluate(() => homestead.S.dayTime); await wait(400); assert.equal(await g.page.evaluate(() => homestead.S.dayTime), t0, 'the menu pauses the game'); await shot(g, 'menu');
  await g.page.click('#mode-sculpt'); await wait(200); assert(!await hidden(g, '#sculpt-opts') && await hidden(g, '#build-opts'), 'only the sculpting tools show'); await g.page.click('#tools-done');
  await g.page.evaluate(() => { homestead.setTime(20.4); homestead.goTo(37.2, 28); homestead.look.yaw = 0; homestead.look.dist = 9; homestead.quality.set('ultra'); }); await wait(1500); await shot(g, 'night');
  await g.page.evaluate(() => { homestead.setTime(17.7); homestead.goTo(3.5, 20); homestead.look.yaw = 2.2; homestead.rain(1); }); await wait(900); await shot(g, 'rain');
  // save, reload, still there
  await g.page.evaluate(() => homestead.goTo(3, 15)); await wait(200); await g.page.keyboard.press('p'); await g.page.click('#save'); await g.page.reload({ waitUntil: 'load' }); await g.page.waitForFunction(() => window.homestead && document.getElementById('loading').classList.contains('gone')); const s = await g.page.evaluate(() => [homestead.S.harvested, homestead.player.x, homestead.quality.mode]); assert.equal(s[0], 1); assert(Math.abs(s[1] - 3) < 0.1); assert.equal(s[2], 'ultra');
  assert.deepEqual(g.errors, []); await g.close();
}
async function phone() {
  const g = await open({ width: 390, height: 844, touch: true }); await wait(1000);
  const a = await pos(g), cdp = await g.page.createCDPSession(), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 90, 650); await touch('touchMove', 90, 600); await wait(1200); await shot(g, 'phone'); await touch('touchEnd'); const b = await pos(g); assert(Math.hypot(b.x - a.x, b.z - a.z) > 1.5, 'the thumb stick walks');
  const yaw = await g.page.evaluate(() => homestead.look.yaw); await touch('touchStart', 300, 400); await touch('touchMove', 230, 400); await touch('touchEnd'); assert.notEqual(await g.page.evaluate(() => homestead.look.yaw), yaw, 'swiping looks round');
  await g.page.evaluate(() => { const p = homestead.plots[20]; homestead.goTo(p.x, p.z); }); await wait(500); await g.page.waitForFunction(() => /Plant/.test(document.getElementById('act').textContent)); await g.page.tap('#act'); await g.page.waitForFunction(() => homestead.plots[20].state === 1, { timeout: 5000 }).catch(async () => { throw new Error('the button does not act: ' + await g.page.evaluate(() => [document.getElementById('act').textContent, document.getElementById('toast').textContent, homestead.S.energy, document.activeElement.id].join(' | '))); });
  const boxes = await g.page.evaluate(() => ['hud', 'top-right', 'act'].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })); for (const r of boxes) assert(r[0] >= 0 && r[2] <= 390 && r[3] <= 844, 'nothing hangs off the screen'); for (let i = 0; i < 3; i++) for (let k = 0; k < i; k++) assert(boxes[i][0] >= boxes[k][2] || boxes[k][0] >= boxes[i][2] || boxes[i][1] >= boxes[k][3] || boxes[k][1] >= boxes[i][3], 'panels do not overlap');
  await g.page.tap('#tour-btn'); await wait(500); await shot(g, 'phone-tour'); assert.deepEqual(g.errors, []); await g.close();
}
async function oldSave() {
  const g = await open({ save: readFileSync(new URL('fixtures/save-v3.json', import.meta.url), 'utf8') }); await wait(500);
  assert.deepEqual(await g.page.evaluate(() => [homestead.S.harvested, !!localStorage.getItem('homestead-save-backup')]).then(r => [r[0] >= 17, r[1]]), [true, true], 'a save from the first game still opens, with a backup');
  assert.deepEqual(g.errors, []); await g.close();
}
const PARTS = { computer, phone, oldSave };   // all run at once; name one to run only that
const done = await Promise.allSettled((process.argv[2] ? [process.argv[2]] : Object.keys(PARTS)).map(async k => { await PARTS[k](); console.log(`browser test: ${k} OK`); }));
done.filter(d => d.reason).forEach(d => console.error('FAIL', d.reason));
process.exit(done.some(d => d.reason) ? 1 : 0);
