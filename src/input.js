// Keyboard, touch and gamepad, all ending up in one { fwd, side, run }.
const $ = id => document.getElementById(id);
const held = new Set(), stick = { id: null, x: 0, y: 0 };
const WALK = { KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyD: [0, 1], ArrowRight: [0, 1], KeyA: [0, -1], ArrowLeft: [0, -1] };
export const look = { yaw: 0, pitch: 0.2, dist: 6.5 };
export const turn = (dx, dy) => { look.yaw -= dx; look.pitch = Math.max(-1.3, Math.min(1.3, look.pitch - dy)); };
const pads = new Map();
let gamepad = null, before = {};

// on: { act, view, menu, looking() } ; looking() is false while another mode owns the mouse
export function listen(canvas, on) {
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) { if (e.code === 'KeyP') on.menu(); return; }
    if (e.code in WALK || e.code.startsWith('Shift')) { held.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
    else if (e.code === 'KeyE') on.act(); else if (e.code === 'KeyV') on.view(); else if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); on.menu(); }
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', release);
  canvas.addEventListener('pointerdown', e => {
    if (!on.looking() || e.button) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') { $('stick').hidden = false; if (stick.id === null && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.35) { stick.id = e.pointerId; Object.assign($('stick').style, { left: `${e.clientX - 58}px`, top: `${e.clientY - 58}px`, bottom: 'auto' }); stick.ox = e.clientX; stick.oy = e.clientY; return; } }
    pads.set(e.pointerId, [e.clientX, e.clientY]);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === stick.id) { const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, l = Math.max(44, Math.hypot(dx, dy)); stick.x = dx / l; stick.y = -dy / l; $('knob').style.transform = `translate(${stick.x * 44}px, ${-stick.y * 44}px)`; return; }
    const p = pads.get(e.pointerId); if (!p) return;
    const k = e.pointerType === 'touch' ? 0.0062 : 0.0048;
    if (pads.size > 1) { const o = [...pads].find(([id]) => id !== e.pointerId)[1], was = Math.hypot(p[0] - o[0], p[1] - o[1]), now = Math.hypot(e.clientX - o[0], e.clientY - o[1]); zoom((was - now) * 0.03); }
    else turn((e.clientX - p[0]) * k, (e.clientY - p[1]) * k);
    p[0] = e.clientX; p[1] = e.clientY;
  });
  const up = e => { pads.delete(e.pointerId); if (e.pointerId === stick.id) letGo(); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (on.looking()) zoom(e.deltaY * 0.008); }, { passive: true });
}
const zoom = d => { look.dist = Math.max(1.2, Math.min(16, look.dist + d)); };
const letGo = () => { stick.id = null; stick.x = stick.y = 0; $('knob').style.transform = ''; };
export function release() { held.clear(); pads.clear(); letGo(); }

export function readInput(dt, on) {
  let fwd = stick.y, side = stick.x, run = Math.hypot(stick.x, stick.y) > 0.97;
  for (const k of held) if (WALK[k]) { fwd += WALK[k][0]; side += WALK[k][1]; }
  if (held.has('ShiftLeft') || held.has('ShiftRight')) run = true;
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (gp) {
    const dead = v => Math.abs(v || 0) > 0.16 ? v : 0, b = i => !!gp.buttons[i]?.pressed, tap = i => b(i) && !before[i];
    fwd += -dead(gp.axes[1]) + b(12) - b(13); side += dead(gp.axes[0]) + b(15) - b(14);
    turn(dead(gp.axes[2]) * 2.3 * dt, dead(gp.axes[3]) * 1.7 * dt);
    run ||= b(5) || b(7);
    if (tap(0)) on.act(); if (tap(3)) on.view(); if (tap(9)) on.menu();
    before = Object.fromEntries([0, 3, 9].map(i => [i, b(i)]));
    if (gamepad !== gp.id) { gamepad = gp.id; on.pad?.(); }
  }
  return { fwd: Math.max(-1, Math.min(1, fwd)), side: Math.max(-1, Math.min(1, side)), run };
}
