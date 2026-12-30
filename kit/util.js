// ---------------------------------------------------------------- options and small helpers
const params = new URLSearchParams(location.hash.slice(1));
const num = (k, d, a, b) => { const v = parseFloat(params.get(k)); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const EVENTS_MODE = params.get('events') || 'normal', FORCE = params.get('event'), DEBUG = params.has('debug');
const BRIGHT = num('bright', 1, 0.1, 2), TIME_SCALE = num('speed', 1, 0.05, 30), FPS = 30;
const OWN = (params.get('messages') || '').split('|').map(s => s.trim()).filter(Boolean), ONLY = params.has('only') && OWN.length > 0;
const TAU = Math.PI * 2, { sin, cos, abs, floor, round, ceil, min, max, hypot, atan2, sqrt } = Math;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => floor(rand(a, b + 1));
const pick = arr => arr[floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const inout = (t, T, a = 0.6, b = a) => smooth(0, a, t) * (1 - smooth(T - b, T, t));      // fades in, stays, fades out
const back = k => { k = clamp(k); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };   // overshoots a little
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = randi(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };
const wob = (x, s = 0) => sin(x + s) * 0.5 + sin(x * 2.3 + s * 1.7) * 0.3 + sin(x * 4.1 + s * 3.1) * 0.2;
function weighted(obj) {
  const e = Object.entries(obj); let r = Math.random() * e.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of e) if ((r -= w) < 0) return k;
  return e[0][0];
}
const bag = list => { let b = []; return () => { if (!b.length) b = shuffle([...list]); return b.pop(); }; };   // everything once before anything twice
const hsl = (h, s = 1, l = 0.55) => { const f = n => { const k = (n + (((h % 1) + 1) % 1) * 12) % 12; return l - s * min(l, 1 - l) * max(-1, min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const hex = (v, d) => { const m = /^#?([0-9a-f]{6})$/i.exec(v || ''); return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16) / 255) : d; };
const ownBag = bag(OWN);
const message = builtin => ONLY || (OWN.length && chance(0.45)) ? ownBag() : builtin();   // one of yours, or one of ours
const clock = () => { const d = new Date(); return { h: d.getHours(), m: d.getMinutes(), s: d.getSeconds(), text: d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toUpperCase().replace(/\s+/g, ' ') }; };

// ---------------------------------------------------------------- events
// An event is a generator; every frame it receives dt. over(3, fn) runs fn(k 0..1, seconds, dt) for 3 seconds.
const world = { t: 0 };
function* over(T, fn) { let t = 0; while (t < T) { const dt = yield; t += dt; fn(min(1, t / T), t, dt); } }
function* wait(T) { let t = 0; while (t < T) t += yield; }
const director = { cur: null, name: '', cool: FORCE ? 1.5 : EVENTS_MODE === 'calm' ? 25 : 7, last: [], idx: 0, common: {}, rare: {}, run: {}, calm() {}, fits: () => true };
const GAP = { calm: [70, 160], busy: [4, 10] }[EVENTS_MODE] || [14, 32];
function direct(dt) {
  const D = director;
  if (D.cur) {
    let r; try { r = D.cur.next(dt); } catch (e) { console.error('event ' + D.name, e); r = { done: true }; }
    if (r.done) { D.cur = null; D.name = ''; D.cool = FORCE ? 1.5 : rand(...GAP); D.calm(); }
  } else if ((FORCE || EVENTS_MODE !== 'off') && (D.cool -= dt) <= 0) {
    const all = Object.keys(D.run); let name, tries = 0;
    if (FORCE) name = FORCE === 'all' ? all[D.idx++ % all.length] : FORCE;
    else do name = weighted(chance(0.14) ? D.rare : D.common); while (tries++ < 200 && (D.last.includes(name) || !D.fits(name)));
    if (!D.run[name]) { D.cool = 1e9; return; }
    D.last.push(name); if (D.last.length > all.length * 0.5) D.last.shift();
    D.name = name; D.cur = D.run[name]();
    try { D.cur.next(0); } catch (e) { console.error('event ' + name, e); D.cur = null; D.calm(); }
  }
}

// ---------------------------------------------------------------- mouse
// The Backgrounds app calls wallpaperMouse('move' | 'down' | 'leave', x, y), x and y from 0 to 1, while its
// "React to the mouse" switch is on. In a browser, #mouse follows the real pointer instead.
const mouse = { on: false, fx: 0, fy: 0, x: 0, y: 0, still: 0, near: 0 };       // near: 0..1, eases in while the pointer is around
window.wallpaperMouse = (type, fx, fy) => {
  if (type === 'leave') { mouse.on = false; return; }
  if (!mouse.on || type === 'move') mouse.still = 0;
  Object.assign(mouse, { on: true, fx, fy, x: fx * W, y: fy * H });
  if (type === 'down') mouseDown(mouse.x, mouse.y);
};
if (params.has('mouse')) {
  for (const t of ['pointermove', 'pointerdown']) addEventListener(t, e => wallpaperMouse(t === 'pointerdown' ? 'down' : 'move', e.clientX / innerWidth, e.clientY / innerHeight));
  document.addEventListener('pointerleave', () => wallpaperMouse('leave', 0, 0));
}
function mouseEase(dt) { mouse.still += dt; mouse.near += ((mouse.on && mouse.still < 5 ? 1 : 0) - mouse.near) * (1 - Math.exp(-dt * 4)); if (!mouse.on && mouse.near < 0.01) mouse.near = 0; }

// ---------------------------------------------------------------- frame loop: 30 a second, simulated in small steps
let dbg = null, lastFrame = 0;
if (DEBUG) { dbg = document.createElement('div'); dbg.id = 'dbg'; document.body.append(dbg); }
function frame(now) {
  requestAnimationFrame(frame);
  if (now - lastFrame < 1000 / FPS - 2) return;
  let dt = min(0.1, (now - lastFrame) / 1000) * TIME_SCALE; lastFrame = now; const all = dt;
  while (dt > 0) { update(min(dt, 0.05)); dt -= 0.05; }
  render(all);
  if (dbg) dbg.textContent = director.name || '-';
}
function start() { resize(); addEventListener('resize', resize); requestAnimationFrame(frame); }
