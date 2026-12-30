// Loads every wallpaper headless (as the apps do: index.html + #options) and checks for JS errors,
// and that each settings block is valid and matches options the page actually reads.
// and that pages which react to the mouse do so without trouble.
// Run: node app/tests/wallpapers.test.mjs [--only load|mouse]      (needs Playwright)
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(join(process.execPath, '../../lib/node_modules/playwright'))); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;

let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok  ', msg); else { failures++; console.log('  FAIL', msg); } };

const dirs = readdirSync(ROOT).filter(d => d.startsWith('Wallpaper - ') && existsSync(join(ROOT, d, 'index.html'))).sort();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const d of ONLY === 'mouse' ? [] : dirs) {
  const file = join(ROOT, d, 'index.html');
  const html = readFileSync(file, 'utf8');
  const m = html.match(/<script type="application\/json" id="wallpaper-settings">([\s\S]*?)<\/script>/);
  console.log(`\n[${d}]`);
  ok(!!m, 'has a settings block');
  if (!m) continue;
  let man;
  try { man = JSON.parse(m[1]); ok(true, 'settings block is valid JSON'); } catch (e) { ok(false, 'settings JSON: ' + e.message); continue; }
  for (const p of man.params) {
    const used = html.includes(`params.get('${p.key}')`) || html.includes(`params.has('${p.key}')`) || html.includes(`num('${p.key}'`);
    ok(used, `option #${p.key} is read by the page`);
    if (p.type === 'select' && p.default !== '') ok(p.options.some(o => o[0] === String(p.default)), `#${p.key} default is one of its options`);
    if (p.type === 'range') ok(p.default >= p.min && p.default <= p.max, `#${p.key} default within range`);
  }
  // Build a non-default hash the way the settings page does (first option / max), then load both ways.
  const parts = [];
  for (const p of man.params) {
    if (p.group === 'testing' || p.type === 'action') continue;
    if (p.type === 'range') parts.push(`${p.key}=${p.min}`);
    else if (p.type === 'select') { const o = p.options.find(o => o[0] !== String(p.default)); if (o) parts.push(`${p.key}=${encodeURIComponent(o[0])}`); }
  }
  for (const hash of ['', '#offline&' + parts.join('&')]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Keep the live-data wallpapers off the network.
    await page.route(/^https?:\/\//, r => r.abort());
    await page.goto(pathToFileURL(file).href + hash);
    await page.waitForTimeout(d.includes('Earth') ? 6000 : 2500);
    ok(errors.length === 0, `loads without errors ${hash ? 'with options ' + hash.slice(0, 60) : '(defaults)'}` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
    await page.close();
  }
}
// "React to the mouse": pages that declare it must cope with the pointer anywhere, at any time, and show a reaction.
const MOUSE_CHECKS = {
  'Code Rain': [['', `part > 0.5 && heat.some(h => h > 0)`, `world.ripples.length > 0`, `part < 0.05`]],
  'Aquarium': ['', 'reef', 'kelp', 'deep', 'polar', 'mangrove'].map(e => [e && 'ecosystem=' + e, `visitors.length > 0 || !freeFish().length`, `world.food.length > 0`, `visitors.length === 0`]),
  'Noahs Ark': [['time=12:00&weather=clear', `!watchers().length || watchers().some(a => a.f === Math.sign(fromScreen(mouse.x, mouse.y)[0] - a.x))`, `world.items.some(i => i.mouse)`, `!mouse.on && !watchers().length`]],
  'Laser Lines': [['', `mouse.near > 0.5`, `land.rings.length > 0 && bits.length > 0`, `mouse.near < 0.05`]],
  'Neon Signs': [['', `mouse.near > 0.5`, `sparks.length > 0`, `mouse.near < 0.05`]],
  'Constellations': [['', `mouse.near > 0.5`, `streaks.length > 0 && bits.length > 0`, `mouse.near < 0.05`]],
  'Radar Room': [['', `mouse.near > 0.5`, `pings.length > 0`, `mouse.near < 0.05`]],
  'Circuit City': [['', `mouse.near > 0.5`, `bits.length > 0 && pulses.length > 0`, `mouse.near < 0.05`]],
  'Split-Flap Board': [['', `(mouseDown(mouse.x, mouse.y), moving.length > 0)`, `moving.length > 0`, `!mouse.on`]],
  'Old Terminal': [['', `mouse.near > 0.5`, `fx.tap < 0.3`, `mouse.near < 0.05`]],
  'Pin Wall': [['', `mouse.near > 0.5`, `rings.length > 0`, `mouse.near < 0.05`]],
};
console.log('\n[mouse]');
for (const d of ONLY === 'load' ? [] : dirs) {
  const name = d.replace('Wallpaper - ', ''), html = readFileSync(join(ROOT, d, 'index.html'), 'utf8');
  const declared = /^ "mouse": "/m.test(html);
  ok(declared === html.includes('window.wallpaperMouse') && declared === !!MOUSE_CHECKS[name], `${name}: ${declared ? 'declares and handles the mouse' : 'does not use the mouse'}`);
  await Promise.all((MOUSE_CHECKS[name] || []).map(async ([hash, rest, click, left]) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });     // the test drives the clock
    await page.goto(pathToFileURL(join(ROOT, d, 'index.html')).href + '#' + hash);
    const r = await page.evaluate(([rest, click, left]) => {
      const run = s => { for (let i = 0; i < s * 30; i++) update(1 / 30); }, is = c => !!(0, eval)(c);
      let fx = 0.28, fy = 0.72; const out = {};
      if (typeof PX !== 'undefined') { fx = PX / W; fy = PCY / H; } else if (typeof visitors !== 'undefined') { const e = freeFish()[0]; if (e) { fx = Math.min(0.9, Math.max(0.1, e.x / W)); fy = e.y / H; } }
      director.cool = 1e9; run(1);
      for (let i = 0; i < 20; i++) { wallpaperMouse('move', fx - 0.05 + i * 0.0025, fy); update(1 / 30); }
      run(1.5); out.rest = is(rest);
      wallpaperMouse('down', fx, fy); run(0.1); out.click = is(click); render(1 / 30);
      wallpaperMouse('leave', 0, 0); run(4); out.left = is(left);
      // a restless pointer over the edges, clicking all the time, with events going on and the window changing size
      director.cool = 0;
      for (let i = 0; i < 1500; i++) {
        if (i % 3 === 0) wallpaperMouse('move', Math.random(), Math.random());
        if (i % 11 === 0) wallpaperMouse('down', Math.random() < 0.2 ? 1 : Math.random(), Math.random() < 0.2 ? 0 : Math.random());
        if (i % 97 === 0) wallpaperMouse('leave', 0, 0);
        if (i % 700 === 0) resize();
        update(1 / 30); if (i % 60 === 0) render(1 / 30);
      }
      return out;
    }, [rest, click, left]);
    ok(r.rest && r.click && r.left && !errors.length, `${name} ${hash || '(defaults)'}: reacts to a resting pointer, a click and leaving, no errors ` + (errors.length ? errors.slice(0, 2).join(' | ') : JSON.stringify(r)));
    await page.close();
  }));
}
await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
