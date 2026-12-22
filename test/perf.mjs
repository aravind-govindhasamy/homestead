// speed test on the built game: `npm run build && npm run perf`, or one graphics option: `npm run perf fast`
import { open, wait } from './browser.mjs';
const RUNS = { fast: [1920, 1080, 55], 'built-in': [2560, 1440, 50], none: [1920, 1080, 10] }, MAX_DRAWS = 250;
const want = process.argv[2] ? [process.argv[2]] : Object.keys(RUNS); let bad = 0;
for (const gpu of want) {   // one after another: two at once would slow each other down
  const [width, height, goal] = RUNS[gpu], g = await open({ gpu, width, height });
  console.log(`\n${gpu}: ${await g.name()} ${width}x${height}, goal ${goal} FPS`);
  await wait(gpu === 'none' ? 2000 : 9000);   // let the automatic quality settle
  for (const [name, js, soft] of [['gate', 'homestead.goTo(37.2,26)', 0], ['farm', 'homestead.goTo(-15.5,18.4)', 0], ['living room', 'homestead.enter("family")', 0], ['night', 'homestead.setTime(21); homestead.goTo(6,15)', 0]]) {
    await g.page.evaluate(js); await wait(1500);
    const m = await g.page.evaluate(ms => new Promise(done => { let n = 0, t0 = performance.now(), d0 = window.__draws, worst = 0, last = t0; const f = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++; if (t - t0 > ms) done({ fps: n / (t - t0) * 1000, draws: (window.__draws - d0) / n, worst }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), 4000);
    const step = await g.page.evaluate(() => homestead.quality.step), ok = m.fps >= goal && m.draws <= MAX_DRAWS; bad += !ok;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(12)} ${m.fps.toFixed(1)} FPS, ${Math.round(m.draws)} draws, slowest frame ${Math.round(m.worst)} ms, quality step ${step}`);
  }
  if (g.errors.length) { bad++; console.log('  errors:', g.errors); }
  await g.close();
}
process.exit(bad ? 1 : 0);
