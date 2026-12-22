// Picks how much to draw. "auto" watches the frame rate and moves up or down these steps.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { sun, setDetail } from './environment.js';
import { setLampCount } from './lamps.js';

//             pixels   shadow map  room lamps  grass
const STEPS = [
  { ratio: 2,    shadow: 2048, lamps: 4, grass: 1, bloom: true },
  { ratio: 1.5,  shadow: 2048, lamps: 4, grass: 1 },
  { ratio: 1,    shadow: 2048, lamps: 4, grass: 1 },
  { ratio: 0.8,  shadow: 1024, lamps: 4, grass: 0.6 },
  { ratio: 0.62, shadow: 1024, lamps: 2, grass: 0.35 },
  { ratio: 0.4,  shadow: 0,    lamps: 0, grass: 0 },
];
export const LITE = 5, FIXED = { ultra: 0, balanced: 2, eco: 4, lite: LITE };
export const LABEL = { auto: 'automatic', ultra: 'best', balanced: 'balanced', eco: 'light', lite: 'simplest' };

// true when the browser draws without a graphics card
export function drawsInSoftware() {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
  const x = gl.getExtension('WEBGL_debug_renderer_info'), name = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software|basic render/i.test(name);
}

export function createQuality(renderer, scene, camera, software) {
  let step = -1, composer = null, mode = 'auto', best = 1, frames = 0, time = 0, good = 0;
  function apply(n) {
    if (n === step) return;
    step = n; const s = STEPS[n];
    renderer.setPixelRatio(Math.min(devicePixelRatio, s.ratio));
    sun.castShadow = s.shadow > 0;
    if (s.shadow && sun.shadow.mapSize.x !== s.shadow) { sun.shadow.mapSize.set(s.shadow, s.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    renderer.shadowMap.needsUpdate = true;
    setLampCount(s.lamps); setDetail(s.grass);
    if (s.bloom && !composer) {
      composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
      composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.5, 0.92)); composer.addPass(new OutputPass());
    }
    resize();
  }
  function resize() { renderer.setSize(innerWidth, innerHeight); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); } }
  const reset = () => { frames = time = good = 0; };
  return {
    resize,
    get lite() { return step === LITE; }, get step() { return step; }, get mode() { return mode; }, fps: 0,
    set(m) { mode = m; best = 1; reset(); apply(m === 'auto' ? (software ? LITE : 2) : FIXED[m]); },
    render() { if (STEPS[step].bloom) composer.render(); else renderer.render(scene, camera); },
    // called with the real time of every frame
    frame(dt) {
      if (dt > 0.5) return reset();   // the tab was asleep
      frames++; time += dt;
      if (time < 1.5) return;
      const fps = this.fps = frames / time; frames = time = 0;
      if (mode !== 'auto' || software) return;
      if (fps < 48 && step < STEPS.length - 1) { best = Math.max(best, Math.min(step + 1, LITE - 1)); good = 0; apply(fps < 20 ? Math.min(LITE, step + 2) : step + 1); }
      else if (fps > 57 && step > best && STEPS[step].ratio < devicePixelRatio + 0.3) { if (++good >= 6) { good = 0; apply(step - 1); } }   // steady for 9 s: try one step better
      else good = 0;
    },
  };
}
