// npm run bake [path to bude-made-3d-vault]: takes the furnished Compact Duplex Lite from the vault's own 3D viewer and
// writes it for the game: public/house/<level>.bin (merged, indexed, quantised, gzipped) and src/home-data.json
// (solid boxes, walkable tops, rooms). Metres, origin at the centre of the plot, ground at y = 0. Re-run when the plan changes.
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), vault = resolve(process.argv[2] || resolve(root, '../bude-made-3d-vault')), PLAN = 'compact-duplex-lite';
const P = await import(pathToFileURL(resolve(vault, `projects/architecture/${PLAN}/plan.js`)));
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium-browser'].find(existsSync);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer((q, s) => {
  let f = resolve(vault, '.' + decodeURIComponent(q.url.split('?')[0]));
  if (q.url.split('?')[0].endsWith('/')) f = resolve(f, 'index.html');
  if (!f.startsWith(vault + sep) || !existsSync(f)) { s.writeHead(404).end(); return; }
  s.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--enable-unsafe-swiftshader', '--window-size=900,600'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('viewer:', String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/architecture/viewer/?plan=${PLAN}`);
  await page.waitForFunction('window.villa', { timeout: 60000 });
  const out = await page.evaluate(({ PLOT, BLOCK, C }) => {
    const v = window.villa, FT = 0.3048, r3 = x => Math.round(x * 1000) / 1000;
    const V3 = v.sun.position.constructor, M4 = v.scene.matrixWorld.constructor, B3 = v.levels[0].obstacles[0].constructor;
    // plan feet → viewer world: the viewer draws x − centre and y − centre (its wx and wz)
    const [cx, cy] = [(PLOT[0] + PLOT[2]) / 2, (PLOT[1] + PLOT[3]) / 2];
    const toX = x => (x - C[0]) * FT, toZ = y => (y - C[1]) * FT;
    const dx = toX(cx), dz = toZ(cy);
    const gx = x => toX(x) - dx, gz = y => toZ(y) - dz;
    const inBlock = (x, z) => { const xs = [gx(BLOCK[0]), gx(BLOCK[2])].sort((a, b) => a - b), zs = [gz(BLOCK[1]), gz(BLOCK[3])].sort((a, b) => a - b); return x > xs[0] - 0.3 && x < xs[1] + 0.3 && z > zs[0] - 0.3 && z < zs[1] + 0.3; };
    const texs = [], texId = new Map();
    const tex = map => {
      if (!texId.has(map)) {
        const s = Math.min(1, 512 / Math.max(map.image.width, map.image.height)), c = document.createElement('canvas');
        c.width = Math.round(map.image.width * s); c.height = Math.round(map.image.height * s);
        c.getContext('2d').drawImage(map.image, 0, 0, c.width, c.height);
        texId.set(map, texs.length); texs.push({ url: c.toDataURL('image/webp', 0.8), repeat: map.wrapS === 1000 });
      }
      return texId.get(map);
    };
    const visible = m => { for (let x = m; x; x = x.parent) if (!x.visible) return false; return true; };
    return v.asBuilt(() => {
      const levels = v.levels.map((L, li) => {
        const bins = {}, solids = [], tops = [], skipped = {};
        const bin = (part, kind) => (bins[`${part}|${kind}`] ??= { pos: [], nor: [], col: [], uv: [], idx: [], seen: new Map() });
        const p = [new V3(), new V3(), new V3()], n = [new V3(), new V3(), new V3()];
        const put = (mesh, part0) => {
          if (!mesh.isMesh || !visible(mesh) || mesh.userData.keep) return;
          const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, ix = g.index, total = ix ? ix.count : P.count;
          const mats = [mesh.material].flat(), groups = Array.isArray(mesh.material) ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
          for (let inst = 0; inst < (mesh.isInstancedMesh ? mesh.count : 1); inst++) {
            const m = mesh.matrixWorld.clone();
            if (mesh.isInstancedMesh) { const im = new M4(); mesh.getMatrixAt(inst, im); m.multiply(im); }
            const flip = m.determinant() < 0;
            for (const gr of groups) {
              let mat = mats[gr.materialIndex]; if (!mat) continue;
              // the viewer paints the cut tops of walls solid black: use the plaster colour next to them
              if (part0 === 'wall' && mat.isMeshBasicMaterial) mat = mats.find(x => !x.isMeshBasicMaterial) || mat;
              if (mat.visible === false || mat.opacity < 0.12) continue;
              const glass = mat.transparent && mat.opacity < 0.75 && !mat.map;
              const kind = glass ? 'glass' : mat.map && mat.map.image ? `tex${tex(mat.map)}` : mat.side === 2 ? 'double' : 'solid';
              const c = mat.color, rgb = [c.r, c.g, c.b].map(x => Math.round(Math.min(1, x) * 255));
              const rep = mat.map ? [mat.map.repeat.x, mat.map.repeat.y, mat.map.offset.x, mat.map.offset.y] : [1, 1, 0, 0];
              const end = Math.min(gr.start + gr.count, total);
              for (let i = gr.start; i + 2 < end; i += 3) {
                const tri = [0, 1, 2].map(k => ix ? ix.getX(i + k) : i + k); if (flip) tri.reverse();
                tri.forEach((q, k) => {
                  p[k].fromBufferAttribute(P, q).applyMatrix4(m).multiplyScalar(FT); p[k].x -= dx; p[k].z -= dz;
                  n[k].fromBufferAttribute(N, q).transformDirection(m);
                });
                const mx = (p[0].x + p[1].x + p[2].x) / 3, mz = (p[0].z + p[1].z + p[2].z) / 3;
                const part = li === 0 && !inBlock(mx, mz) ? 'yard' : part0 === 'in' ? 'in' : 'shell', b = bin(part, kind), id = [];
                tri.forEach((q, k) => {
                  const uv = kind.startsWith('tex') ? [U.getX(q) * rep[0] + rep[2], U.getY(q) * rep[1] + rep[3]] : null;
                  const key = [Math.round(p[k].x * 1000), Math.round(p[k].y * 1000), Math.round(p[k].z * 1000), Math.round(n[k].x * 40), Math.round(n[k].y * 40), Math.round(n[k].z * 40), ...rgb, ...(uv ? uv.map(x => Math.round(x * 500)) : [])].join();
                  let at = b.seen.get(key);
                  if (at === undefined) { at = b.seen.size; b.seen.set(key, at); b.pos.push(p[k].x, p[k].y, p[k].z); b.nor.push(n[k].x, n[k].y, n[k].z); b.col.push(...rgb); if (uv) b.uv.push(...uv); }
                  id.push(at);
                });
                if (id[0] !== id[1] && id[1] !== id[2] && id[0] !== id[2]) b.idx.push(...id);
              }
            }
          }
        };
        const each = (g, part) => g.traverse(m => put(m, part));
        for (const [g, part] of [[L.floors, 'shell'], [L.walls, 'wall'], [L.openings, 'shell'], [L.arch, 'shell'], [L.stairs, 'shell'], [L.furniture, 'in'], [L.household, 'in'], [L.art, 'in']]) { g.visible = true; each(g, part); }
        if (li === 0) { each(v.g.base, 'shell'); each(v.g.site, 'shell'); }

        const box = (b, list) => { const a = [b.min.x * FT - dx, b.min.y * FT, b.min.z * FT - dz, b.max.x * FT - dx, b.max.y * FT, b.max.z * FT - dz].map(r3); if (a.every(Number.isFinite)) list.push(a); };
        const boxes = (g, list, ok = () => true) => g.traverse(m => { if (m.isMesh && visible(m) && !m.userData.keep && !m.userData.rug && ok(m)) box(new B3().setFromObject(m), list); });
        boxes(L.walls, solids);
        const at = L.furniture.getWorldPosition(new V3());
        const things = []; for (const b of L.obstacles) box(b.clone().translate(at), things);
        for (const m of v.floorMeshes) if (m.parent === L.floors && !m.userData.keep) box(new B3().setFromObject(m), tops);
        return { bins: Object.fromEntries(Object.entries(bins).map(([k, b]) => [k, { pos: b.pos, nor: b.nor, col: b.col, uv: b.uv, idx: b.idx }])), solids, things, tops };
      });
      return { levels, texs, map: { x: [gx(0), gx(1) - gx(0)], z: [gz(0), gz(1) - gz(0)] } };
    });
  }, { PLOT: P.PLOT, BLOCK: P.BLOCK, C: P.SITE.center });

  mkdirSync(resolve(root, 'public/house'), { recursive: true });
  let bytes = 0;
  const used = lv => [...new Set(Object.keys(lv.bins).filter(k => k.includes('|tex')).map(k => +k.split('|tex')[1]))];
  out.levels.forEach((lv, li) => {
    const head = { bins: [], texs: {} }, bufs = []; let off = 0, tris = 0;
    const add = b => { const at = off; bufs.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return at; };
    const raw = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    for (const [k, b] of Object.entries(lv.bins)) {
      const nV = b.pos.length / 3; if (!b.idx.length) continue; tris += b.idx.length / 3;
      const lo = [0, 1, 2].map(a => { let m = Infinity; for (let i = a; i < b.pos.length; i += 3) m = Math.min(m, b.pos[i]); return m; }), hi = [0, 1, 2].map(a => { let m = -Infinity; for (let i = a; i < b.pos.length; i += 3) m = Math.max(m, b.pos[i]); return m; });
      const size = lo.map((l, a) => Math.max(1e-6, hi[a] - l)), pos = new Uint16Array(nV * 4), nor = new Int8Array(nV * 4), col = new Uint8Array(nV * 4);
      for (let i = 0; i < nV; i++) for (let a = 0; a < 3; a++) { pos[i * 4 + a] = Math.round((b.pos[i * 3 + a] - lo[a]) / size[a] * 65535); nor[i * 4 + a] = Math.round(b.nor[i * 3 + a] * 127); col[i * 4 + a] = b.col[i * 3 + a]; }
      const [part, kind] = k.split('|');
      head.bins.push({ part, kind, nV, nI: b.idx.length, lo, size, pos: add(raw(pos)), nor: add(raw(nor)), col: add(raw(col)), uv: b.uv.length ? add(raw(Float32Array.from(b.uv))) : -1, idx: add(raw(Uint32Array.from(b.idx))) });
    }
    for (const t of used(lv)) head.texs[t] = out.texs[t];
    let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]);
    const len = Buffer.alloc(4); len.writeUInt32LE(j.length);
    const gz = gzipSync(Buffer.concat([len, j, ...bufs]), { level: 9 });
    writeFileSync(resolve(root, `public/house/${li}.bin`), gz); bytes += gz.length;
    console.log(`level ${li}: ${tris} triangles, ${head.bins.length} meshes, ${Object.keys(head.texs).length} textures, ${(gz.length / 1024).toFixed(0)} KB, ${lv.solids.length} solids, ${lv.tops.length} tops`);
  });
  const { x: mx, z: mz } = out.map, X = x => +(mx[0] + mx[1] * x).toFixed(3), Z = y => +(mz[0] + mz[1] * y).toFixed(3), rect = ([a, b, c, d]) => [Math.min(X(a), X(c)), Math.min(Z(b), Z(d)), Math.max(X(a), X(c)), Math.max(Z(b), Z(d))];
  // what the viewer merges into larger meshes comes from the plan: plinths, steps, stairs, railings, parapets, compound wall
  const F = 0.3048, solid = (li, r, y0, y1) => { const [a, b, c, d] = rect(r); out.levels[li].solids.push([a, y0 * F, b, c, y1 * F, d].map(v => +v.toFixed(3))); };
  const top = (li, r, y) => { const [a, b, c, d] = rect(r); out.levels[li].tops.push([a, y * F, b, c, y * F, d].map(v => +v.toFixed(3))); };
  const strip = (s, t) => s.axis === 'h' ? [s.a, s.c - t / 2, s.b, s.c + t / 2] : [s.c - t / 2, s.a, s.c + t / 2, s.b];
  for (const r of P.SITE.plinths) { solid(0, r, 0, P.FFL); top(0, r, P.FFL); }
  for (const s of P.SITE.steps) { solid(0, s.slice(0, 4), 0, P.FFL / 2); top(0, s.slice(0, 4), P.FFL / 2); }
  // car ramps [x, y, width, 90 = runs out along +x]: walkable slices from the plinth down to the yard over 7.5 ft
  for (const [x, y, w] of P.SITE.ramps.filter(q => q[3] === 90)) for (let i = 0; i < 15; i++) top(0, [x + i * 0.5, y - w / 2, x + (i + 1) * 0.5, y + w / 2], P.FFL * (1 - (i + 0.5) / 15));
  for (const s of P.compoundWalls()) solid(0, strip(s, P.T_EXT), 0, 6);
  for (const L of P.LEVELS.slice(1)) for (const s of P.parapets(L.id)) solid(L.id, strip(s, P.T_INT), L.ffl, L.ffl + P.PARAPET_H);
  for (const s of P.RAILS) solid(s.level, strip(s, P.T_INT), P.LEVELS[s.level].ffl, P.LEVELS[s.level].ffl + P.RAIL_H);
  P.STAIR.rooms.forEach((_, st) => {
    const plan = P.stairPlan(st), b = P.LEVELS[st].ffl;
    for (const f of plan.flights) for (let i = 0; i < P.STAIR.treads; i++) {
      const [x0, y0, x1, y1] = f.rect, k = P.STAIR.tread * i, [a, c] = f.dir[0] > 0 ? [x0 + k, x0 + k + P.STAIR.tread] : [x1 - k - P.STAIR.tread, x1 - k];
      top(st, [a, y0, c, y1], b + f.h0 + (i + 1) * P.STAIR.riser);
    }
    for (const l of plan.landings) top(st, l.rect, b + l.h);
    for (const w of plan.walls) solid(st, w.rect, b, b + w.h);
  });
  // doorways stay usable: trim furniture back from a walking strip through every door
  const horizontal = d => P.wallRuns(d.level).some(w => w.axis === 'h' && Math.abs(w.c - d.y) < 0.3 && d.x > w.a - 0.1 && d.x < w.b + 0.1);
  for (const d of P.DOORS) {
    const h = horizontal(d), W = d.w / 2, D = 2.6, [x0, z0, x1, z1] = rect(h ? [d.x - W, d.y - D, d.x + W, d.y + D] : [d.x - D, d.y - W, d.x + D, d.y + W]);
    const lv = out.levels[d.level], cut = [];
    for (const b of lv.things) {
      if (b[3] <= x0 || b[0] >= x1 || b[5] <= z0 || b[2] >= z1) { cut.push(b); continue; }
      const parts = [[b[0], b[1], b[2], x0, b[4], b[5]], [x1, b[1], b[2], b[3], b[4], b[5]], [b[0], b[1], b[2], b[3], b[4], z0], [b[0], b[1], z1, b[3], b[4], b[5]]].filter(q => q[3] - q[0] > 0.15 && q[5] - q[2] > 0.15);
      parts.sort((p, q) => (q[3] - q[0]) * (q[5] - q[2]) - (p[3] - p[0]) * (p[5] - p[2])); if (parts[0]) cut.push(parts[0]);
    }
    lv.things = cut;
  }
  for (const lv of out.levels) lv.solids.push(...lv.things);
  const data = {
    plan: PLAN, levels: P.LEVELS.map(L => ({ id: L.id, name: L.name, y: +(L.ffl * 0.3048).toFixed(3) })), block: rect(P.BLOCK), plot: rect(P.PLOT), gate: [X((P.GATE.a + P.GATE.b) / 2), Z(P.PLOT[3])],
    rooms: P.ROOMS.filter(r => !r.void).map(r => ({ id: r.id, name: r.name, level: r.level, outdoor: !!r.outdoor, annex: !!r.annex, rects: r.rects.map(rect), size: r.rects.length === 1 && !r.outdoor ? (s => `${P.ftIn(s.w)} × ${P.ftIn(s.d)}`)(P.roomSize(r)) : '', area: `${P.sqft(P.roomArea(r))} sq.ft` })),
    doors: P.DOORS.map(d => ({ level: d.level, x: X(d.x), z: Z(d.y), type: d.type, name: d.name })), furniture: P.FURNITURE.filter(f => ['bed', 'sofa', 'counter', 'diningTable', 'oonjal', 'altar', 'bookshelf', 'tulsi', 'carport', 'swing'].includes(f.t)).map(f => ({ t: f.t, level: f.level, x: X(f.x), z: Z(f.y) })),
    solids: out.levels.map(l => l.solids), tops: out.levels.map(l => l.tops),
  };
  writeFileSync(resolve(root, 'src/home-data.json'), JSON.stringify(data));
  console.log(`total ${(bytes / 1048576).toFixed(2)} MB; home-data.json ${(JSON.stringify(data).length / 1024).toFixed(0)} KB; plot ${data.plot.join(', ')}; gate ${data.gate}`);
} finally { await browser.close(); server.close(); }
