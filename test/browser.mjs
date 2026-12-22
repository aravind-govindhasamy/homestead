// Serves the built game and opens it in the installed Chrome or Edge. gpu: 'fast', 'built-in' or 'none'.
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';
import { existsSync } from 'node:fs';

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!CHROME) { console.error('no Chrome or Edge found'); process.exit(1); }
const GPU = { fast: ['--use-angle=d3d11', '--force_high_performance_gpu'], 'built-in': ['--use-angle=d3d11', '--force_low_power_gpu'], none: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };

export async function open({ gpu = 'fast', width = 1280, height = 720, touch = false, save } = {}) {
  const server = process.env.APP_URL ? null : await preview({ preview: { port: 0 }, logLevel: 'error' });
  const url = process.env.APP_URL || server.resolvedUrls.local[0];
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 120000, args: [...(process.platform === 'win32' ? GPU[gpu] : gpu === 'none' ? GPU.none : []), `--window-size=${width},${height}`, '--mute-audio'] });
  const page = await browser.newPage(), errors = [];
  await page.setViewport({ width, height, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  if (save) await page.evaluateOnNewDocument(s => { if (!localStorage.getItem('homestead-save')) localStorage.setItem('homestead-save', s); }, save);
  // count what is really sent to the graphics card
  await page.evaluateOnNewDocument(() => { const P = WebGL2RenderingContext.prototype; window.__draws = 0; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const f = P[k]; P[k] = function (...a) { window.__draws++; return f.apply(this, a); }; } });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('gone'), { timeout: 60000 });
  return { page, errors, name: () => page.evaluate(() => { const gl = homestead.renderer.getContext(); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); }), close: async () => { await browser.close(); await server?.close(); } };
}
export const wait = ms => new Promise(r => setTimeout(r, ms));
