# Homestead

A farm life game in the browser, set around a real BUDE MADE house plan, the
[Compact Duplex Lite](https://homestead.budeglobal.in/projects/architecture/compact-duplex-lite/).
Walk through all three floors, grow crops, look after the animals and get to know the neighbours.
Built with [Three.js](https://threejs.org/) and [Vite](https://vite.dev/).

Play it: https://homestead.budeglobal.in/play/

## Run it

Needs Node 20.19 or newer.

```sh
npm install
npm run dev
npm run build
npm test
npm run test:e2e   # after a build; needs Chrome or Edge
npm run perf       # after a build
```

## Controls

| | Keyboard and mouse | Phone | Gamepad |
|---|---|---|---|
| Walk | W A S D or arrows | left thumb | left stick |
| Run | Shift | push the stick all the way | right bumper |
| Look | drag, scroll to zoom | swipe, pinch to zoom | right stick |
| Do something | E | blue button | A |
| Change view | V | View button | Y |
| Menu | Esc or P | Menu button | Start |

If the game is slow, check that graphics acceleration is on in the browser's settings. Without it the game
falls back to a simple mode.

The code is described in [CLAUDE.md](CLAUDE.md).

## License

[MIT](LICENSE). The Inter and Poppins fonts are under the SIL Open Font License (see `public/fonts/`).
