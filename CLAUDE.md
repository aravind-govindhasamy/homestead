# Homestead

A 3D farm life game in the browser (Three.js + Vite, vanilla JS, no framework). It is published at `/play/` on the
BUDE MADE Homestead site, which builds it with `npm run play` in the `bude-made-3d-vault` repo.

## Commands

- `npm run dev`: dev server
- `npm run build`: production build to `dist/`
- `npm test`: logic test in node, about 10 s (land, walking to every room, farm, neighbours, dog, actions, saves)
- `npm run test:e2e`: builds nothing; opens `dist/` in the installed Chrome (keyboard, phone, an old save). Pictures go to `test/shots/`; look at them after a visual change
- `npm run perf [fast|built-in|none]`: frame rate and draw calls on each kind of graphics; fails above 250 draws or below the goals
- `npm run bake`: exports the house again from the plan in `../bude-made-3d-vault` into `public/house/` and `src/home-data.json`

## How it fits together

- `terrain.js`: height map, `SPOTS` (flat pads), river, lanes, ground colours by season
- `collide.js`: solid boxes and walkable tops, `slide`, `groundAt`, rooms of the house. No three.js. Anything you can bump into calls `addSolid`
- `nav.js`: routes for the neighbours over a 1 m grid
- `home.js`: draws the baked Compact Duplex Lite. Never edit its shape here; change the plan and bake again
- `house.js`: the neighbours' red-roofed house
- `batch.js`: `piece`, `fuse`, `bar`, `batch`: build things from coloured pieces and merge them into one mesh
- `plants.js`: instanced plants with wind in the shader; `lamps.js`: any number of lamps, four real lights
- `environment.js`: sky, sun, weather, water, scenery; `farm.js`, `animals.js`, `npcs.js`, `dog.js`, `player.js`
- `interact.js`: one table with every action. The first entry that fits is both the hint and the action
- `quality.js`: steps from bloom down to a mode for browsers without a graphics card; `input.js`: keys, touch, gamepad
- `save.js`: localStorage, version 6. Everything read is checked. A save it can't use is copied to `homestead-save-backup` first
- `main.js`: state, camera, menus, loop

## Rules

- Speed first: still things go through `fuse` or `batch`, repeated things are instanced, no new `PointLight` or one-off materials
- Shadows are redrawn only when the sun or the player has moved; moving things use the round `blobs` shadows
- The page has a strict Content-Security-Policy: no outside files, fonts or scripts
- Deliberate shortcuts are marked with `ponytail:` comments that name the upgrade
- Only `three` at run time, `vite` and `puppeteer-core` for development
