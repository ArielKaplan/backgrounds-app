/*META{"name": "Laser Lines", "tagline": "a glowing vector world, like an arcade game nobody is playing",
"description": "A glowing wireframe world that keeps flying: hills, seas, cities, and lines that turn into animals, games and messages.",
"mouse": "The ground lifts gently under the pointer and nearby stars reach for it. Click for a shock wave.",
"kit": ["util", "lines", "figs"], "back": "#02030a",
"params": [
 {"key": "color", "label": "Colors", "type": "select", "default": "arcade", "options": [["arcade", "Arcade"], ["sunset", "Sunset"], ["ice", "Ice"], ["green", "Green screen"], ["amber", "Amber screen"], ["mono", "White"], ["random", "A different one each time"]]},
 {"key": "land", "label": "Landscape", "type": "select", "default": "auto", "options": [["auto", "Changes by itself"], ["hills", "Hills"], ["sea", "Sea"], ["city", "City"], ["ridges", "Ridges"], ["canyon", "Canyon"]]},
 "MSG", "EV",
 {"key": "fly", "label": "Flying speed", "type": "range", "min": 0, "max": 3, "step": 0.1, "default": 1},
 {"key": "line", "label": "Line thickness", "type": "range", "min": 0.5, "max": 2.5, "step": 0.1, "default": 1},
 {"key": "glow", "label": "Glow", "type": "range", "min": 0, "max": 2, "step": 0.1, "default": 1}, "BR"],
"options": ["#color=arcade      arcade sunset ice green amber mono random", "#land=auto         auto hills sea city ridges canyon", "#fly=1  #line=1  #glow=1"],
"how": "How it works: the land is a height function drawn as rows of lines from back to front, each row blacking out what is\n   behind it. Everything is drawn with line() / path() / sketch(); project() puts things into the landscape."}*/
const LAND = params.get('land') || 'auto', FLY = num('fly', 1, 0, 5), TH = num('line', 1, 0.3, 4);
const LOOKS = {        // land, far land, sky thing, and a few more for creatures and words
  arcade: { g: [0.1, 0.55, 1], f: [0.45, 0.15, 0.9], sun: [1, 0.3, 0.6], c: [[0.2, 1, 0.75], [1, 0.8, 0.25], [1, 0.35, 0.65], [0.4, 0.8, 1], [1, 0.5, 0.25]], sky: [0.05, 0.02, 0.13] },
  sunset: { g: [1, 0.28, 0.55], f: [0.55, 0.12, 0.75], sun: [1, 0.62, 0.2], c: [[1, 0.8, 0.35], [1, 0.45, 0.35], [0.95, 0.4, 0.85], [0.6, 0.6, 1]], sky: [0.13, 0.03, 0.1] },
  ice: { g: [0.3, 0.75, 1], f: [0.12, 0.3, 0.75], sun: [0.75, 0.95, 1], c: [[0.7, 1, 1], [0.45, 0.75, 1], [0.8, 0.8, 1], [0.4, 1, 0.9]], sky: [0.01, 0.05, 0.11] },
  green: { g: [0.12, 0.95, 0.35], f: [0.05, 0.4, 0.18], sun: [0.35, 1, 0.5], c: [[0.35, 1, 0.5]], sky: [0, 0.045, 0.02] },
  amber: { g: [1, 0.58, 0.08], f: [0.45, 0.22, 0.02], sun: [1, 0.72, 0.25], c: [[1, 0.72, 0.25]], sky: [0.05, 0.025, 0] },
  mono: { g: [0.7, 0.76, 0.85], f: [0.28, 0.31, 0.38], sun: [0.95, 0.97, 1], c: [[0.92, 0.95, 1]], sky: [0.025, 0.028, 0.04] },
};
const LOOK = LOOKS[params.get('color')] || (params.get('color') === 'random' ? LOOKS[pick(Object.keys(LOOKS))] : LOOKS.arcade);
const tint = i => LOOK.c[((i % LOOK.c.length) + LOOK.c.length) % LOOK.c.length], WHITE = mix(LOOK.c[0], [1, 1, 1], 0.7), BACK = LOOK.sky.map(v => v * 0.3);
const HOPE = bag(['HELLO', 'INSERT COIN', 'PLAYER ONE READY', 'NICE FLYING', 'STAY IN THE LINES', 'GO ANYWHERE', 'YOU ARE HERE', 'DRAW SOMETHING', 'WOW', 'LEVEL 2', 'BONUS NAP', 'HIGH SCORE: YOU', 'KEEP GOING', 'ALL LINES LEAD HOME', 'TAKE THE SCENIC ROUTE', 'GOOD DAY, HUMAN', 'NO STRAIGHT ANSWERS', 'SHARP TODAY', 'DRINK SOME WATER']);
const msg = () => message(HOPE);

// ---------------------------------------------------------------- the land
const HZ = 0.53, F = 700, CAM = 1.6, NEAR = 2.1, FAR = 27;
const land = { z: 0, from: 'hills', to: 'hills', k: 1, left: rand(70, 130), dim: 1, dimTo: 1, rings: [], speed: 1, speedTo: 1, lift: 0, mx: 0, mz: 5, sun: 0, sunTo: 1, thing: 'sun', shift: 0, flat: 0, flatTo: 0 };
const LANDS = ['hills', 'sea', 'city', 'ridges', 'canyon'];
land.from = land.to = LANDS.includes(LAND) ? LAND : pick(LANDS);
const nz = (x, z) => sin(x * 0.7 + sin(z * 0.31) * 2) * 0.5 + sin(z * 0.53 + x * 0.29) * 0.5 + sin(x * 1.9 - z * 0.83) * 0.25;
const RISE = {
  hills: (x, z) => { const s = smooth(2.5, 9, abs(x)); return s * (0.9 + nz(x, z) * 1.1 + smooth(8, 20, abs(x)) * 2.2) + 0.05 * nz(x * 2, z); },
  sea: (x, z, Z) => (sin(x * 0.8 + world.t * 0.9) * 0.16 + sin(z * 0.9 - x * 0.35 + world.t * 1.3) * 0.18 + sin(x * 1.7 + z * 1.3 - world.t * 1.7) * 0.07) * (0.6 + Z * 0.03),
  city: () => 0,
  ridges: (x, z) => { const e = Math.exp(-(x * x) / 42), n = abs(sin(x * 1.3 + z * 7.7) * 0.5 + sin(x * 2.9 + z * 3.1 + world.t * 0.7) * 0.35 + sin(x * 5.3 - z * 5.9 - world.t * 0.9) * 0.2); return e * n * 1.9 * smooth(3, 9.5, z - land.z); },
  canyon: (x, z) => { const Z = z - land.z, m = sin(z * 0.22) * 1.6 * smooth(2, 9, Z), d = abs(x - m); return (smooth(2, 3.1, d) * (1.3 + nz(x, z) * 0.35) + smooth(4.8, 5.8, d) * 1.2) * smooth(1, 7, Z) + 0.04 * nz(x * 3, z * 2); },
};
function rise(X, Z) {
  const z = Z + land.z, a = land.k < 1 ? RISE[land.from](X, z, Z) : 0; let h = lerp(a, RISE[land.to](X, z, Z), land.k); if (land.flat > 0.01) h *= 1 - land.flat * (1 - smooth(4.5, 11, Z)) * (land.to === 'sea' ? 0.4 : 1) * 0.92;
  for (const r of land.rings) { const d = hypot(X - r.x, Z - r.z) - r.r; if (abs(d) < 1.6) h += cos(d * 2) * r.a * (1 - abs(d) / 1.6); }
  if (land.lift > 0.01) h += land.lift * Math.exp(-((X - land.mx) ** 2 + (Z - land.mz) ** 2) / 1.6);
  return h;
}
const project = (X, h, Z) => [W / 2 + (X - land.shift) * F / Z, H * HZ + (CAM - h) * F / Z, F / Z];     // x, y and units per world unit
const block = (ix, iz) => { const h = hash(ix * 7.3 + iz * 13.7); return abs(ix) < 2 || h < 0.35 ? 0 : 0.5 + hash(ix * 3.1 + iz * 5.7) ** 2 * (2 + min(3, abs(ix) * 0.3)); };
function drawLand() {
  const base = floor(land.z), frac = land.z - base, city = land.to === 'city' ? land.k : land.from === 'city' ? 1 - land.k : 0, cols = 1 - (land.to === 'ridges' ? land.k : land.from === 'ridges' ? 1 - land.k : 0), dense = cols < 0.5;
  let prev = null; const step = dense ? 0.5 : 1;
  for (let zi = FAR; zi >= 2; zi -= step) {
    let Z = zi + 1 - frac; if (dense) { const f2 = (land.z * 2 % 1) / 2; Z = zi + 0.5 - f2; } if (Z < 1.4) continue; const fade = smooth(FAR + 0.5, 14, Z) * land.dim, half = ceil((W / 2 + 60) * Z / F + abs(land.shift)) + 1, sub = Z < 4 ? 4 : Z < 9 || dense ? 3 : 2, c = mix(LOOK.g, LOOK.f, smooth(5, 20, Z)), row = [], lw = clamp(5 / Z, 0.9, 1.7) * TH;
    for (let i = -half * sub; i <= half * sub; i++) { const X = i / sub, [x, y] = project(X, rise(X, Z), Z); row.push(x, y); }
    const yb = project(0, -3, Z)[1]; for (let i = 0; i + 3 < row.length; i += 2) { tri(row[i], row[i + 1] + 0.8, row[i + 2], row[i + 3] + 0.8, row[i + 2], yb, BACK); tri(row[i], row[i + 1] + 0.8, row[i + 2], yb, row[i], yb, BACK); }
    path(row, lw, c, 0.85 * fade, 8);
    if (prev && cols > 0.05) for (let X = -prev.half; X <= prev.half; X++) { const i = (X + half) * sub * 2, j = (X + prev.half) * prev.sub * 2; if (i >= 0 && i < row.length) line(prev.row[j], prev.row[j + 1], row[i], row[i + 1], lw, c, 0.5 * fade * cols, 7); }
    if (city > 0.01) for (let k = half; k >= -half; k--) for (const X of k ? [k, -k] : [0]) { const h = block(X, base + zi) * city; if (h > 0.02 && k <= half) tower(X, Z, h, c, fade, lw); if (!k) break; if (k < 0) break; }
    prev = { row, half, sub };
    world.placed = world.placed.filter(o => o.Z >= Z - step && o.Z > Z ? (o.fn(), false) : true);
  }
  for (const o of world.placed) o.fn(); world.placed = [];
}
function tower(X, Z, h, c, fade, lw) {
  const w = 0.32, z0 = Z, z1 = Z + 0.6; if (z0 < 1.6) return; const p = (x, y, z) => project(x, y, z), side = X > land.shift ? -w : w;
  const a = p(X - w, 0, z0), b = p(X + w, 0, z0), d = p(X + w, h, z0), e = p(X - w, h, z0), s0 = p(X + side, 0, z1), s1 = p(X + side, h, z1), q0 = side < 0 ? a : b, q1 = side < 0 ? e : d;
  fill([q0[0], q0[1], s0[0], s0[1], s1[0], s1[1], q1[0], q1[1]], BACK); path([q0[0], q0[1], s0[0], s0[1], s1[0], s1[1], q1[0], q1[1]], lw, c, 0.45 * fade, 6);
  fill([a[0], a[1], b[0], b[1], d[0], d[1], e[0], e[1]], BACK); path([a[0], a[1], b[0], b[1], d[0], d[1], e[0], e[1]], lw, c, 0.8 * fade, 8, true);
  if (h < CAM) { const t0 = p(X + w, h, z1), t1 = p(X - w, h, z1); path([d[0], d[1], t0[0], t0[1], t1[0], t1[1], e[0], e[1]], lw, c, 0.5 * fade, 6); }
  if (Z < 12) { const id = X * 31 + (Z + land.z | 0) * 17; for (let i = 0; i < 3; i++) for (let j = 0; j < h * 3 - 1; j++) if (hash(id + i * 5.1 + j * 9.7) > 0.6) { const u = p(X - w * 0.6 + i * w * 0.6, 0.25 + j / 3, z0); line(u[0] - 2, u[1], u[0] + 2, u[1], 14 / Z, tint(1), 0.5 * fade, 4); } }
}
world.placed = [];
const stand = (Z, fn) => { land.flatTo = 1; world.placed.push({ Z, fn }); };          // drawn at depth Z, so nearer hills cover it (and the hills make some room)

// ---------------------------------------------------------------- the sky
let stars = [];
const STAR_C = mix(LOOK.g, [1, 1, 1], 0.55);
function drawSky(dt) {
  for (const s of stars) {
    const a = s.a * (0.7 + 0.3 * sin(world.t * s.f + s.p)) * land.dim; dot(s.x * W, s.y * H, s.r, STAR_C, a, 3);
    if (mouse.near > 0.02) { const d = hypot(s.x * W - mouse.x, s.y * H - mouse.y); if (d < 130) line(s.x * W, s.y * H, mouse.x, mouse.y, 0.8, LOOK.g, 0.4 * mouse.near * (1 - d / 130), 4); }
  }
  const up = land.sun, x = W * 0.5 - land.shift * 14, y = H * HZ + 175 - up * 215, r = 150, a = land.dim;
  if (up > 0.01) {
    if (land.thing === 'sun') { for (let i = 0; i < 26; i++) { const v = -1 + (i + 0.5) / 13, yy = y + v * r, h = sqrt(1 - v * v) * r, gap = v > -0.1 ? 1 : 0.75; line(x - h, yy, x + h, yy, (5.5 - max(0, v) * 4.5) * gap, mix(LOOK.sun, tint(1), clamp(0.5 - v * 0.7)), 0.62 * a, 9); } }
    else if (land.thing === 'planet') { globe(x, y - 20, r * 0.62, world.t * 0.12, LOOK.sun, 0.7 * a, 0.35); for (const q of [1.45, 1.6, 1.85]) for (const [s, e] of [[0.12, Math.PI - 0.12], [Math.PI + 0.62, TAU - 0.62]]) at(x, y - 20, 1, 1, -0.22, () => path(circle(0, 0, r * 0.62 * q, 40, s, e, r * 0.16 * q), 1.6, tint(1), 0.7 * a, 8)); }
    else { path(circle(x, y - 10, r * 0.7, 60, 0.9, 5.4), 2.4, LOOK.sun, 0.9 * a, 16); path(circle(x + r * 0.3, y - 10, r * 0.56, 50, 1.2, 5.08), 2, LOOK.sun, 0.9 * a, 12); }
  }
}
function globe(x, y, r, spin, c, a = 1, tilt = 0.35, w = 1.6) {
  const P = (la, lo) => { const X = cos(la) * sin(lo), Y = sin(la), Z = cos(la) * cos(lo), y2 = Y * cos(tilt) - Z * sin(tilt), z2 = Y * sin(tilt) + Z * cos(tilt); return [x + X * r, y - y2 * r, z2]; };
  const go = f => { let p = []; for (let i = 0; i <= 30; i++) { const q = f(i / 30); if (q[2] > -0.02) p.push(q[0], q[1]); else { path(p, w, c, a * 0.75, 8); p = []; } } path(p, w, c, a * 0.75, 8); };
  for (let i = 0; i < 12; i++) go(k => P((k - 0.5) * Math.PI, i / 12 * TAU + spin)); for (let j = -2; j <= 2; j++) go(k => P(j * 0.5, k * TAU + 0.001)); path(circle(x, y, r), w * 1.3, c, a, 12);
}

// ---------------------------------------------------------------- sparks, bits of line that fly off
let bits = [];
const spark = (x, y, v, c, life = 0.8, len = 12, g = 0) => { const a = rand(0, TAU), q = rand(0.3, 1) * v; bits.push({ x, y, vx: cos(a) * q, vy: sin(a) * q, a: rand(0, TAU), va: rand(-6, 6), len, c, t: 0, life: life * rand(0.6, 1.3), g }); };
const burst = (x, y, n, v, c, life, len, g) => { for (let i = 0; i < n; i++) spark(x, y, v, c, life, len, g); };
function shatter(p, c, v = 60, life = 1.6, g = 60) { for (let i = 0; i + 3 < p.length; i += 2) { if (bits.length > 700) return; const x = (p[i] + p[i + 2]) / 2, y = (p[i + 1] + p[i + 3]) / 2; bits.push({ x, y, vx: rand(-v, v), vy: rand(-v, v * 0.5), a: atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]), va: rand(-3, 3), len: hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), c, t: 0, life: life * rand(0.6, 1.2), g }); } }
function drawBits(dt) { bits = bits.filter(b => (b.t += dt) < b.life); for (const b of bits) { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; const k = 1 - b.t / b.life, l = b.len / 2, dx = cos(b.a) * l, dy = sin(b.a) * l; line(b.x - dx, b.y - dy, b.x + dx, b.y + dy, 2 * TH, b.c, k, 8); } }
const draw = (kind, p, x, y, s, dir, c, a = 1, rot = 0, ...more) => { const f = FIG[kind](p, ...more); at(x, y, s * dir, s, rot, () => sketch(f, clamp(s / 75, 1.4, 2.6) * TH, c, a, 11)); return f; };
const skyY = () => H * rand(0.16, 0.34);

// ---------------------------------------------------------------- events
function* title() {                // a laser writes a message
  const s = msg(), rows = wrap(s, 16), size = min(...rows.map(r => fit(r, 120, W * 0.74)), 330 / rows.length), c = tint(randi(0, 4)), P = rows.flatMap((r, i) => lettering(r, W / 2, H * 0.13 + i * size * 1.45, size)), Ls = P.map(length), all = Ls.reduce((a, b) => a + b, 0), T = clamp(all / 900, 1.8, 5);
  land.dimTo = 0.55; let sparkT = 0;
  yield* over(T, (k, t, dt) => { let l = all * k; for (let i = 0; i < P.length && l > 0; i++) { const q = min(1, l / Ls[i]); path(q < 1 ? trim(P[i], 0, q) : P[i], 3.2 * TH, c, 1, 18); if (q < 1 || l === Ls[i]) { const [x, y] = along(P[i], q); dot(x, y, 4, WHITE, 1, 40); line(W / 2, H * HZ, x, y, 1, c, 0.22, 10); if ((sparkT += dt) > 0.03) { sparkT = 0; spark(x, y, 90, c, 0.5, 6, 120); } } l -= Ls[i]; } });
  yield* over(5, (k, t) => P.forEach((p, i) => path(p, 3.2 * TH, c, 0.85 + 0.15 * sin(t * 3 + i * 0.3), 18)));
  if (chance(0.5)) for (const p of P) shatter(p.length > 6 ? p : trim(p, 0, 1), c, 70, 1.8, 90); else yield* over(1.2, k => P.forEach(p => path(trim(p, k / 2, 1 - k / 2), 3.2 * TH, c, 1, 18)));
  land.dimTo = 1; yield* wait(1.2);
}
function* crawl() {                // text that flies away over the horizon
  const rows = [...wrap(msg(), 18), '', ...pick([['A LONG TIME AGO', 'SOMEBODY LEFT THE', 'COMPUTER ON.', '', 'IT WENT FINE.'], ['PREVIOUSLY, ON', 'YOUR DESKTOP:', '', 'MOSTLY WINDOWS.'], ['MEANWHILE,', 'NOT FAR AWAY,', 'NOTHING HAPPENED', 'VERY SLOWLY.']])], c = tint(1); land.sunTo = 0; land.dimTo = 0.5;
  const T = 15 + rows.length; const P = rows.map((r, i) => lettering(r, 0, 0, 1).map(p => [p, i]));
  yield* over(T, (k, t) => world.front.push(() => { for (const row of P) for (const [p, i] of row) { const o = []; for (let j = 0; j < p.length; j += 2) { const v = 1.2 + t * 0.95 - i * 1.6 - p[j + 1]; if (v < 0) { o.length = 0; break; } const Z = 1 + v * 0.42; o.push(W / 2 + p[j] * 118 / Z * 1.05, H * 0.1 + 0.4 * H + 330 / Z * 1.25 - 40 * v / (v + 6) - 30); } if (o.length > 2) { const v = 1.2 + t * 0.95 - i * 1.6; path(o, clamp(5 / (1 + v * 0.42), 1, 4) * TH, c, smooth(24, 12, v) * smooth(0, 1.2, v), 10); } } }));
}
function* asteroids() {            // a small ship tidies up
  const c = tint(0), rc = tint(3), y0 = H * 0.05, y1 = H * 0.5; let ship = { x: W / 2, y: H * 0.28, vx: 0, vy: 0, a: 0, cool: 1 }, shots = [], score = 0, t = 0, out = 0; const rock = (x, y, r) => { const n = 9, a = rand(0, TAU), v = rand(25, 60) * 40 / (r + 15); return { x, y, r, vx: cos(a) * v, vy: sin(a) * v * 0.6, a: 0, va: rand(-1, 1), p: Array.from({ length: n * 2 }, (_, i) => { const q = floor(i / 2) / n * TAU, R = 0.75 + hash(i / 2 | 0) * 0 + rand(0, 0.35); return i % 2 ? sin(q) * R : cos(q) * R; }) }; };
  let rocks = Array.from({ length: 5 }, (_, i) => rock(i % 2 ? rand(40, W * 0.25) : rand(W * 0.75, W - 40), rand(y0, y1), rand(38, 60)));
  while (t < 34 && out < 3) {
    const dt = yield; t += dt; const A = smooth(0, 1, t) * (out ? 1 - smooth(1.8, 3, out) : 1);
    for (const r of rocks) { r.x = (r.x + r.vx * dt + W + 80) % (W + 160) - (r.x < -80 ? 0 : 0); if (r.x > W + 80) r.x = -80; if (r.x < -80) r.x = W + 80; r.y += r.vy * dt; if (r.y < y0 || r.y > y1) r.vy = abs(r.vy) * (r.y < y0 ? 1 : -1); r.a += r.va * dt; at(r.x, r.y, r.r, r.r, r.a, () => path(r.p, 2 * TH, rc, A, 10, true)); }
    if (rocks.length) { const g = rocks.reduce((a, b) => hypot(a.x - ship.x, a.y - ship.y) < hypot(b.x - ship.x, b.y - ship.y) ? a : b), d = hypot(g.x - ship.x, g.y - ship.y), want = atan2(g.y + g.vy * d / 420 - ship.y, g.x + g.vx * d / 420 - ship.x), da = ((want - ship.a + Math.PI * 3) % TAU) - Math.PI; ship.a += clamp(da, -3 * dt, 3 * dt); ship.cool -= dt;
      if (d < g.r + 70) { ship.vx -= cos(want) * 160 * dt; ship.vy -= sin(want) * 160 * dt; } else if (d > 260) { ship.vx += cos(ship.a) * 60 * dt; ship.vy += sin(ship.a) * 60 * dt; ship.fire = 1; }
      if (abs(da) < 0.12 && ship.cool < 0) { ship.cool = 0.42; shots.push({ x: ship.x + cos(ship.a) * 18, y: ship.y + sin(ship.a) * 18, vx: cos(ship.a) * 420, vy: sin(ship.a) * 420, t: 0 }); } } else { out += dt; ship.vx += cos(ship.a) * 300 * dt; ship.a *= 1 - dt * 2; ship.fire = 1; }
    ship.vx *= 1 - 0.5 * dt; ship.vy *= 1 - 0.6 * dt; ship.vy += ((H * 0.28 - ship.y) * 0.3) * dt; ship.x += ship.vx * dt; ship.y += ship.vy * dt; if (!out) ship.x = (ship.x + W) % W;
    for (const s of shots) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; line(s.x, s.y, s.x - s.vx * 0.03, s.y - s.vy * 0.03, 2.5, WHITE, 1, 16); for (const r of rocks) if (!r.hit && hypot(r.x - s.x, r.y - s.y) < r.r) { r.hit = 1; s.t = 9; score += r.r > 30 ? 20 : 100; burst(r.x, r.y, 10, 120, rc, 0.8, 14); } }
    shots = shots.filter(s => s.t < 1.3); rocks = rocks.flatMap(r => !r.hit ? [r] : r.r > 28 ? [rock(r.x, r.y, r.r * 0.55), rock(r.x, r.y, r.r * 0.55)] : []);
    at(ship.x, ship.y, 17, 17, ship.a, () => { path([1.2, 0, -0.9, 0.75, -0.5, 0, -0.9, -0.75], 2.2 * TH, c, A, 14, true); if (ship.fire && chance(0.7)) path([-0.6, 0.35, -1.7, 0, -0.6, -0.35], 1.8, tint(4), A, 12); }); ship.fire = 0;
    text(String(score).padStart(5, '0'), W * 0.06, H * 0.06, 26, 1.8, c, 0.9 * A, 0);
  }
}
function* lander() {               // one small step, one small parcel
  const c = tint(0), Z = 5.5, X = rand(-0.9, 0.9); let y = -60, v = 120, t = 0, x0 = rand(-260, 260), phase = 0, tl = 0; land.speedTo = 0; const parcel = pick(['PIZZA', 'A LETTER', 'YOUR PARCEL', 'FLOWERS', 'SPARE LINES']); let gone = 0;
  const craft = (x, y, s, burn, a) => at(x, y, s, s, sin(t * 1.7) * 0.05 * (phase ? 0 : 1), () => { path(soften([-0.35, -0.75, -0.2, -1.05, 0.2, -1.05, 0.35, -0.75, 0.35, -0.55, -0.35, -0.55], 1, true), 2.2 * TH, c, a, 12); path([-0.5, -0.55, 0.5, -0.55, 0.42, -0.3, -0.42, -0.3], 2.2 * TH, c, a, 12, true); path([-0.42, -0.35, -0.7, 0, -0.8, 0, -0.6, 0], 2 * TH, c, a, 10); path([0.42, -0.35, 0.7, 0, 0.8, 0, 0.6, 0], 2 * TH, c, a, 10); path(circle(0, -0.8, 0.11), 1.6, tint(1), a, 8); if (burn) path([-0.14, -0.28, rand(-0.08, 0.08), rand(0.05, 0.45) * burn + 0.05, 0.14, -0.28], 2, tint(4), a, 16); });
  while (tl < 13) {
    const dt = yield; t += dt; const [gx, gy] = project(X, rise(X, Z), Z), g = gy; let burn = 0;
    if (!phase) { const h = g - y, want = clamp(h * 0.5, 9, 150); burn = v > want ? 1 : chance(0.3) ? 0.4 : 0; v += (v > want ? -90 : 26) * dt; y += v * dt; x0 *= 1 - 0.5 * dt; if (y >= g) { y = g; phase = 1; land.rings.push({ x: X, z: Z, r: 0, a: 0.3 }); } text('ALT ' + String(max(0, round(h))).padStart(4, '0'), W * 0.72, H * 0.1, 24, 1.8, c, 0.9, 0); text('FUEL ' + max(3, round(64 - t * 5)), W * 0.72, H * 0.145, 24, 1.8, c, 0.9, 0); }
    else tl += dt;
    const yy = phase && tl > 9.5 ? y - 60 * (tl - 9.5) ** 2 * 2.2 : y; if (phase) y = g; if (tl > 9.5) burn = 1.6;
    const px = gx + 105, hop = k => { const u = clamp(k); return u; };
    stand(Z, () => { craft(gx + x0, yy, 88, burn, 1); if (tl > 1.2 && tl < 9.3) { const w = tl < 3.2 ? hop((tl - 1.2) / 2) : tl > 7.6 ? 1 - hop((tl - 7.6) / 1.5) : 1; draw('person', tl * 1.2, gx + 60 + w * 75, gy - abs(sin(tl * 4)) * (w > 0 && w < 1 ? 16 : 0), 62, tl > 7.6 ? -1 : 1, tint(1), 1, 0, w > 0 && w < 1 ? 'walk' : tl < 5 ? 'hold' : 'wave'); } if (tl > 3.4) { path([px + 62, gy, px + 62, gy - 30, px + 96, gy - 30, px + 96, gy], 2, tint(2), 1, 10, true); line(px + 79, gy - 30, px + 79, gy, 1.5, tint(2)); if (tl < 7.6) text(parcel, px + 79, gy - 66, 20, 1.6, tint(2), smooth(3.4, 4, tl)); } });
  }
  burst(...project(X, rise(X, Z), Z).slice(0, 2).map((v, i) => v + (i ? -20 : 180)), 16, 90, tint(2), 1.2, 10, 80); land.speedTo = 1; yield* wait(1);
}
const resample = (p, n) => { const L = length(p), o = []; for (let i = 0; i < n; i++) { const [x, y] = along(p, i / (n - 1)); o.push(x, y); } return o; };
const SHAPES = {
  square: () => [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, -0.5, -0.5], boat: () => [-0.7, 0.05, -0.05, 0.05, -0.05, -0.65, 0.42, 0.0, 0.7, 0.05, 0.42, 0.4, -0.42, 0.4, -0.7, 0.05], plane: () => [0.75, -0.1, -0.7, -0.45, -0.32, 0.0, -0.28, 0.42, -0.08, 0.12, 0.75, -0.1, -0.32, 0, 0.75, -0.1],
  crane: () => [-0.75, -0.2, -0.3, 0.15, -0.1, -0.55, 0.1, 0.1, 0.5, -0.35, 0.72, -0.18, 0.5, -0.22, 0.18, 0.3, -0.15, 0.3, -0.75, -0.2], heart: () => { const o = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU; o.push(sin(a) ** 3 * 0.6, -(13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 28); } return o; },
  star: () => { const o = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 0.28 : 0.68; o.push(cos(a) * r, sin(a) * r); } return o; }, house: () => [-0.45, 0.5, -0.45, -0.1, 0, -0.55, 0.22, -0.33, 0.22, -0.5, 0.34, -0.5, 0.34, -0.21, 0.45, -0.1, 0.45, 0.5, 0.12, 0.5, 0.12, 0.15, -0.12, 0.15, -0.12, 0.5, -0.45, 0.5],
  fish: () => fish(0)[0].map(v => v * 1.2), whale: () => whale(0)[0].map((v, i) => v * 0.8 + (i % 2 ? 0.1 : 0)), rabbit: () => { const r = rabbit(0)[0]; return r.map((v, i) => i % 2 ? v * 1.3 + 0.35 : v * 1.3); }, cup: () => [-0.4, -0.4, 0.35, -0.4, 0.35, -0.25, 0.62, -0.25, 0.62, 0.12, 0.34, 0.12, 0.28, 0.4, -0.32, 0.4, -0.4, -0.4], bulb: () => [...circle(0, -0.15, 0.4, 26, 2.1, 7.32), 0.18, 0.5, -0.18, 0.5, -0.2, 0.2],
  cat: () => [-0.32, 0.5, -0.38, 0.05, -0.14, -0.18, -0.24, -0.34, -0.22, -0.72, -0.08, -0.55, 0.1, -0.55, 0.24, -0.72, 0.26, -0.34, 0.16, -0.18, 0.26, 0.1, 0.28, 0.42, 0.58, 0.42, 0.64, 0.1, 0.74, 0.12, 0.7, 0.5, -0.32, 0.5],
};
function* origami() {              // one line folds itself into one thing after another
  const N = 120, names = ['square', ...shuffle(Object.keys(SHAPES).filter(n => n !== 'square')).slice(0, 6)], x = W * rand(0.35, 0.65), y = H * 0.29, s = 210; let cur = resample(SHAPES.square(), N), c = randi(0, 4), n = 0; land.sunTo = 0.25; land.dimTo = 0.7;
  yield* over(1.4, k => at(x, y, s, s, 0, () => path(trim(cur, 0, k), 3 * TH, tint(c), 1, 18)));
  for (const nm of names.slice(1)) {
    const to = resample(SHAPES[nm](), N), from = cur, c0 = tint(c), c1 = tint(++c);
    yield* over(1.5, k => { const p = from.map((v, i) => { const u = smooth(0, 1, clamp(k * 1.6 - (i / (2 * N)) * 0.6)); return lerp(v, to[i], u) + sin(k * Math.PI) * 0.05 * sin(i * 0.4 + k * 7); }); at(x, y, s, s, sin(k * Math.PI) * 0.35, () => path(p, 3 * TH, mix(c0, c1, k), 1, 18)); });
    const fly = nm === 'plane' || nm === 'crane'; yield* over(2.1, (k, t) => at(x + (fly ? sin(t * 2) * 26 : 0), y + sin(t * 2.4) * 9, s * (nm === 'heart' ? 1 + max(0, sin(t * 7)) * 0.08 : 1), s, fly ? cos(t * 2) * 0.12 : 0, () => path(to, 3 * TH, c1, 1, 18))); cur = to;
  }
  yield* over(1.6, k => at(x + k * k * W * 0.7, y - k * k * 260, s * (1 - k * 0.7), s * (1 - k * 0.7), -k * 0.6, () => path(cur, 3 * TH, tint(c), 1 - k, 18)));
}
const G = (1 + sqrt(5)) / 2, SOLID = {};
for (const [n, v, e] of [['tetra', [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 2.83], ['cube', [-1, 1].flatMap(a => [-1, 1].flatMap(b => [-1, 1].map(c => [a, b, c]))), 2], ['octa', [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], 1.42], ['icosa', [-1, 1].flatMap(a => [-G, G].flatMap(b => [[0, a, b], [a, b, 0], [b, 0, a]])), 2], ['dodeca', [...[-1, 1].flatMap(a => [-1, 1].flatMap(b => [-1, 1].map(c => [a, b, c]))), ...[-1, 1].flatMap(a => [-1, 1].flatMap(b => [[0, a / G, b * G], [a / G, b * G, 0], [b * G, 0, a / G]]))], 1.24]]) { const m = hypot(...v[0]), E = []; v.forEach((p, i) => v.forEach((q, j) => { if (i < j && abs(hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - e) < 0.05) E.push([i, j]); })); SOLID[n] = { v: v.map(p => p.map(x => x / m)), E }; }
function solid(n, x, y, r, ax, ay, c, a = 1, w = 2.2) { const P = SOLID[n].v.map(([X, Y, Z]) => { const x1 = X * cos(ay) + Z * sin(ay), z1 = -X * sin(ay) + Z * cos(ay), y1 = Y * cos(ax) - z1 * sin(ax), z2 = Y * sin(ax) + z1 * cos(ax), q = 3.2 / (3.2 + z2); return [x + x1 * r * q, y + y1 * r * q, z2]; }); for (const [i, j] of SOLID[n].E) line(P[i][0], P[i][1], P[j][0], P[j][1], w * TH, c, a * lerp(1, 0.4, clamp((P[i][2] + P[j][2]) / 4 + 0.5)), 13); return P; }
function* solids() {               // a family of solids goes for a bounce
  const names = shuffle(Object.keys(SOLID)), Z = 5, list = names.map((n, i) => ({ n, X: -8 - i * 1.7, ph: rand(0, 1), c: tint(i), r: [0.62, 0.55, 0.5, 0.42, 0.36][i] })); 
  yield* over(19, (k, t, dt) => { for (const o of list) { o.X += dt * 1.05; const b = (t * 0.9 + o.ph) % 1, h = 4 * b * (1 - b) * 1.25, sq = b < 0.06 || b > 0.94 ? 0.85 : 1; if (b < dt) if (abs(o.X) < 4) land.rings.push({ x: o.X, z: Z, r: 0, a: 0.16 }); const [x, y, s] = project(o.X, rise(o.X, Z) + h + o.r, Z); stand(Z, () => at(x, y, 1, sq, 0, () => solid(o.n, 0, 0, o.r * s, t * 1.3 + o.ph * 9, t * 1.9, o.c))); } });
}
function* gallop() {               // somebody runs by
  const kind = pick(['horse', 'deer', 'fox', 'lion', 'giraffe', 'dog', 'elephant', 'bull']), n = pick([1, 1, 2, 4]), dir = pick([-1, 1]), Z = 4.6, run = kind === 'elephant' ? 0.4 : 1, sp = kind === 'elephant' ? 0.95 : kind === 'giraffe' ? 1.4 : 1.9, size = { elephant: 1.7, giraffe: 1.35, horse: 1.45, bull: 1.35, lion: 1.4, deer: 1.4 }[kind] || 1.15, half = (W / 2) * Z / F + 1.6;
  const c0 = randi(0, 4); yield* over((half * 2 + n * 1.9) / sp, (k, t) => { for (let i = 0; i < n; i++) { const z = Z + (i % 2) * 0.8, X = -half - i * 1.9 + t * sp + sin(t * 0.7 + i) * 0.15; if (X < -half - 0.6) continue; const sc = size * (n > 1 && i === n - 1 ? 0.62 : 1), [x, y, s] = project(X * dir, rise(X * dir, z), z), p = t * (run === 1 ? 1.7 : 1.1) / sqrt(sc / 1.3) + i * 0.3; stand(z, () => draw(kind, p % 1, x, y, s * sc, dir, tint(c0 + i), 1, 0, run)); } });
}
function* breach() {               // a whale under the grid
  const Z = 6.5, dir = pick([-1, 1]), X0 = -2.6, c = tint(3); land.sunTo = 1; land.to !== 'sea' && LAND === 'auto' && shiftLand('sea'); yield* wait(2.5); for (let i = 0; i < 2; i++) { land.rings.push({ x: X0 * dir, z: Z, r: 0, a: 0.25 }); yield* wait(0.9); }
  for (let j = 0; j < 2; j++) { let up = false; yield* over(4.6, k => { const X = (X0 + k * 5.2) * dir, h = -1.3 + sin(k * Math.PI) * 3.1, rot = (-0.95 + k * 1.9), [x, y, s] = project(X, h, Z); stand(Z, () => { draw('whale', k * 2.3 % 1, x, y, s * 1.15, dir, c, 1, rot * dir); }); if (!up && k > 0.17) { up = true; land.rings.push({ x: X, z: Z, r: 0, a: 0.6 }); const g = project(X, 0, Z); for (let i = 0; i < 26; i++) bits.push({ x: g[0] + rand(-50, 50), y: g[1], vx: rand(-80, 80), vy: rand(-330, -90), a: 0, va: 4, len: 8, c, t: 0, life: 1.8, g: 330 }); } }); land.rings.push({ x: 2.4 * dir, z: Z, r: 0, a: 0.75 }); const g = project(2.4 * dir, 0, Z); for (let i = 0; i < 40; i++) bits.push({ x: g[0] + rand(-90, 90), y: g[1], vx: rand(-130, 130), vy: rand(-420, -90), a: 0, va: 4, len: 9, c, t: 0, life: 2, g: 360 }); yield* wait(1.6); if (chance(0.5)) break; }
  text('', 0, 0, 1, 1, c); yield* wait(1.5);
}
function* spirograph() {           // round and round
  const [R0, r0, d] = pick([[96, 60, 0.9], [105, 30, 1.3], [84, 45, 1.0], [90, 63, 0.75], [100, 28, 1.7], [96, 52, 1.1]]), gcd = (a, b) => b ? gcd(b, a % b) : a, turns = r0 / gcd(R0, r0), x = W / 2, y = H * 0.27, s = 215 / (R0 - r0 + d * r0), p = [], n = min(1400, turns * 90); for (let i = 0; i <= n; i++) { const a = i / n * turns * TAU, q = (R0 - r0) / r0 * a; p.push(((R0 - r0) * cos(a) + d * r0 * cos(q)) * s, ((R0 - r0) * sin(a) - d * r0 * sin(q)) * s); }
  land.sunTo = 0; land.dimTo = 0.6; const c0 = tint(0), c1 = tint(2), T = 9, show = (m, spin, a) => at(x, y, 1, 1, spin, () => { for (let i = 0; i < m; i++) line(p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], 1.8 * TH, mix(c0, c1, 0.5 + 0.5 * sin(i / n * TAU * 2)), a, 9); });
  yield* over(T, k => { const m = floor(smooth(0, 1, k) * n); show(m, 0, 1); const a = m / n * turns * TAU, q = [x + cos(a) * (R0 - r0) * s, y + sin(a) * (R0 - r0) * s], A = 0.35 * (1 - smooth(0.92, 1, k)); path(circle(x, y, R0 * s), 1.4, WHITE, A, 6); path(circle(q[0], q[1], r0 * s), 1.4, WHITE, A, 6); dot(x + p[m * 2], y + p[m * 2 + 1], 4, WHITE, 1, 30); line(q[0], q[1], x + p[m * 2], y + p[m * 2 + 1], 1.4, WHITE, A, 6); });
  yield* over(7, (k, t) => show(n, t * 0.25 + max(0, t - 5) ** 2 * 0.6, 1 - smooth(5.6, 7, t)));
}
function* tunnel() {               // down a tunnel, out the other side
  const T = 15, sides = pick([4, 5, 6, 8, 40]), N = 26, c0 = randi(0, 4); land.sunTo = 0;
  yield* over(T, (k, t) => world.front.push(() => { const a = inout(t, T, 1.4, 1.6); land.dimTo = 1 - a; const P = []; for (let i = N; i >= 0; i--) { const z = 0.5 + i - (t * 5) % 1, id = i + floor(t * 5), bx = sin((id) * 0.16) * 3 - sin(t * 5 * 0.16) * 3, by = cos(id * 0.11) * 2 - cos(t * 5 * 0.11) * 2, r = 620 / z, p = circle(W / 2 + bx * 260 / (z + 3) * min(1, z / 4), H * 0.45 + by * 200 / (z + 3) * min(1, z / 4), r, sides, id * 0.09, id * 0.09 + TAU); const q = smooth(N, 9, z) * a * smooth(0.4, 1.1, z); path(p, clamp(5 / z, 1, 3) * TH, tint(c0 + floor(id / 4)), q, 10); if (P.length && sides < 20) { const o = P[P.length - 1]; for (let s = 0; s < sides; s++) line(o[s * 2], o[s * 2 + 1], p[s * 2], p[s * 2 + 1], 1.2 * TH, LOOK.g, q * 0.5, 7); } P.push(p); } }));
  land.dimTo = 1; burst(W / 2, H * 0.45, 30, 500, WHITE, 1, 30);
}
function* saucer() {               // it only wanted to look at the cow
  const Z = 5, X = rand(-1.4, 1.4), c = tint(0), m = tint(1); let t = 0, mode = pick(['take', 'return', 'cowdrives']); const [gx] = project(X, 0, Z); land.speedTo = 0.15; let x = -120, y = H * 0.2;
  yield* over(20, (k, t) => { const gy = project(X, rise(X, Z), Z)[1], inn = smooth(0, 3, t), out = smooth(15.5, 18.5, t); x = lerp(-140, gx, inn) + out * out * W; y = H * (0.24 + 0.02 * sin(t * 2)) - out * 200 + sin(inn * Math.PI) * 60; const beam = inout(t - 4, 8.5, 0.5) * (t > 4 ? 1 : 0), lift = smooth(5.5, 9, t) - (mode === 'return' ? smooth(9.6, 12.2, t) : 0);
    stand(Z, () => { if (beam > 0.01) for (let i = 0; i <= 6; i++) { const u = i / 6 - 0.5; line(x + u * 60, y + 16, gx + u * 230, gy, 1.4, c, 0.5 * beam * (0.6 + 0.4 * sin(t * 9 + i)), 14); } if (beam > 0.01) for (let j = 0; j < 4; j++) { const u = (t * 0.7 + j / 4) % 1; path(circle(lerp(gx, x, u), lerp(gy, y + 16, u), lerp(115, 30, u), 24, 0, TAU, lerp(18, 5, u)), 1.4, c, 0.6 * beam, 8); }
      const cy = lerp(gy, y + 30, lift), s = 150 * (1 - 0.7 * smooth(0.7, 1, lift)); if (lift < 0.97 || mode === 'return') draw('bull', t * 0.5 % 1, gx - s * 0.45, cy, s, 1, m, 1, sin(t * 3) * 0.2 * lift, 0, lift > 0.02 ? 0.4 : 1); if (t > 5 && t < 6.3) text('MOO?', gx + 90, gy - 170, 26, 2, m); if (mode === 'return' && t > 12.6 && t < 15) text('MOO.', gx + 90, gy - 170, 26, 2, m); });
    at(x, y, 190, 190, (1 - inn) * 0.3 - out * 0.3, () => { const u = ufo(0); sketch(u, 2.4 * TH, c, 1, 14); u.lamps.forEach(([a, b], i) => dot(a, b, 4, tint(i), 0.4 + 0.6 * (floor(t * 6 + i) % 3 === 0), 16)); if (mode === 'cowdrives' && t > 9.8) at(0.02, -0.1, 0.17, 0.17, 0, () => { path(circle(0, -0.2, 0.55, 14), 1.8, m); path([-0.4, -0.6, -0.8, -1, -0.65, -0.35], 1.6, m); path([0.4, -0.6, 0.8, -1, 0.65, -0.35], 1.6, m); }); }); if (mode === 'cowdrives' && t > 10.5 && t < 14.5) text('MOO!', x + 120, y - 70, 30, 2.2, m);
  }); land.speedTo = 1;
}
function* flock() {                // birds, and the one at the back
  const n = randi(9, 17), dir = pick([-1, 1]), c = tint(randi(0, 4)), y0 = skyY(), late = n - 1; yield* over(17, (k, t) => { for (let i = 0; i < n; i++) { const r = ceil(i / 2), s = i % 2 ? 1 : -1, lag = i === late ? 330 - 250 * smooth(4, 12, t) : 0, x = -80 + t * (W + 900) / 16 - r * 62 - lag, y = y0 + r * s * 27 * (1 + 0.15 * sin(t + i)) + sin(t * 1.3 + i) * 7 + t * 4; draw('bird', (t * (i === late && lag > 90 ? 2.8 : 1.4) + i * 0.13) % 1, dir > 0 ? x : W - x, y, i === late ? 42 : 56, dir, c, 1, -0.05 * dir, smooth(0.4, 1, sin(t * 0.8 + i))); if (i === late && lag > 120 && t > 3 && t < 7) text('WAIT!', dir > 0 ? x : W - x, y - 60, 20, 1.7, c); } });
}
function* balloon() {              // up, up
  const Z = 6, dir = pick([-1, 1]), c = tint(2), c2 = tint(1), T = 24; const s0 = msg(); yield* over(T, (k, t) => { const x = W * 0.5 + dir * (t / T - 0.5) * W * 1.25, y = H * 0.55 - sin(k * Math.PI) * H * 0.27 + sin(t) * 8, r = 95; const spin = t * 0.5; at(x, y, 1, 1, sin(t * 0.8) * 0.04, () => { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + spin, q = sin(a), z = cos(a); if (z > -0.15) path(soften([0, -r * 1.05, q * r * 0.75, -r * 0.95, q * r, -r * 0.3, q * r * 0.72, r * 0.35, q * r * 0.2, r * 0.85], 2), 1.8 * TH, i % 2 ? c : c2, 0.9, 10); } path(circle(0, -10, r, 40, Math.PI * 0.92, Math.PI * 2.08, r * 1.07), 2.2 * TH, c, 1, 12); path([-15, r * 0.85, -13, r * 1.12, -13, r * 1.32, 13, r * 1.32, 13, r * 1.12, 15, r * 0.85], 1.8, c2); line(-13, r * 1.12, 13, r * 1.12, 1.8, c2); if (sin(t * 2.2) > 0.55) path([-4, r * 0.98, rand(-3, 3), r * 0.7, 4, r * 0.98], 1.8, tint(4), 1, 20); draw('person', t % 1, 0, r * 1.33, 40, dir, WHITE, 1, 0, k > 0.3 && k < 0.6 ? 'wave' : 'stand'); });
    const L = min(520, wide(s0) * 30 + 50), bx = x - dir * (r + 70); if (s0.length < 26) { const P = (u, v) => [bx - dir * u, y + v + sin(u * 0.02 - t * 3) * 9 * min(1, u / 60)]; const top = [], bot = []; for (let u = 0; u <= L; u += 16) { top.push(...P(u, -26)); bot.push(...P(u, 26)); } path(top, 1.6, c2, 0.8); path(bot, 1.6, c2, 0.8); line(top[0], top[1], bot[0], bot[1], 1.6, c2, 0.8); line(top[0], top[1] + 26, x - dir * 13, y + r * 1.15, 1, c2, 0.5, 5); for (const p of lettering(s0, 0, -14, 28)) path(p.map((v, i) => i % 2 ? P(L / 2 + (dir > 0 ? -1 : 1) * p[i - 1], v)[1] : bx - dir * (L / 2) + v), 2, WHITE, 1, 10); } });
}
function* launch() {               // three, two, one
  const Z = 6, X = rand(-1.6, 1.6), c = tint(3); land.speedTo = 0; let t = 0; yield* wait(1.5); const [x, y] = project(X, rise(X, Z), Z), s = 200; const rk = (yy, a = 1, sh = 0) => stand(Z, () => { at(x + rand(-sh, sh), yy - s * 0.34, s, s, 0, () => sketch(rocket(), 2.3 * TH, c, a, 13)); });
  yield* over(1.5, k => { stand(Z, () => { at(x, y - s * 0.34, s, s, 0, () => { for (const p of rocket()) path(trim(p.closed ? [...p, p[0], p[1]] : p, 0, k), 2.3 * TH, c, 1, 13); }); }); });
  for (const n of ['3', '2', '1']) yield* over(1, k => { rk(y); text(n, W / 2, H * 0.14 - k * 10, 130, 4 * TH, tint(1), 1 - k * k, 0.5, 24); });
  if (chance(0.3)) { yield* over(3.4, (k, t) => { rk(y, 1, t < 1 ? 2 : 0); if (t > 1) text(t < 2.2 ? 'HMM.' : 'KICK IT', W / 2, H * 0.17, 60, 3, tint(1)); if (t > 1.4) draw('person', t % 1, x - 70 - (1 - smooth(1.4, 2.4, t)) * 120, y, 64, 1, WHITE, 1, 0, t < 2.4 ? 'run' : 'point'); }); }
  land.rings.push({ x: X, z: Z, r: 0, a: 0.5 });
  yield* over(5, (k, t, dt) => { const yy = y - 26 * t ** 3; rk(yy, 1, 2); for (let i = 0; i < 4; i++) bits.push({ x: x + rand(-10, 10), y: yy, vx: rand(-60, 60) * (t < 1.4 ? 3 : 1), vy: rand(60, 220), a: rand(1, 2), va: 0, len: rand(8, 24), c: tint(pick([1, 4])), t: 0, life: 0.8, g: 0 }); land.shift = rand(-0.02, 0.02) * (1 - k); }); land.shift = 0; land.speedTo = 1;
}
function tankAt(X, Z, dir, c, aim, flower) { const [x, y, s] = project(X, rise(X, Z), Z); stand(Z, () => at(x, y, s * 0.5 * dir, s * 0.5, 0, () => { path([-1, -0.28, -0.8, 0, 0.8, 0, 1, -0.28, 0.75, -0.5, -0.75, -0.5], 2.2 * TH, c, 1, 12, true); for (let i = -2; i <= 2; i++) path(circle(i * 0.32, -0.15, 0.1, 10), 1.6, c, 0.8, 6); path([-0.5, -0.5, -0.35, -0.85, 0.3, -0.85, 0.5, -0.5], 2.2 * TH, c, 1, 12); line(0.35, -0.7, 0.35 + cos(aim) * 0.95, -0.7 - sin(aim) * 0.95, 4, c, 1, 12); if (flower > 0) { const a = 0.35 + cos(aim) * 0.95, b = -0.7 - sin(aim) * 0.95, u = 0.3 * flower; line(a, b, a + cos(aim) * u, b - sin(aim) * u, 1.8, tint(0)); for (let i = 0; i < 6; i++) path(circle(a + cos(aim) * u + cos(i * 1.05) * 0.11 * flower, b - sin(aim) * u + sin(i * 1.05) * 0.11 * flower, 0.07 * flower, 8), 1.6, tint(2)); } })); return [x + dir * s * 0.5 * (0.35 + cos(aim) * 0.95), y - s * 0.5 * (0.7 + sin(aim) * 0.95)]; }
function* tanks() {                // a battle nobody wants to win
  const Z = 5.4, a = tint(0), b = tint(4); land.speedTo = 0; let muz = [[0, 0], [0, 0]]; const base = (d, f0 = 0, f1 = 0) => { muz = [tankAt(-2.7 - d, Z, 1, a, 0.5, f0), tankAt(2.7 + d, Z, -1, b, 0.5, f1)]; }; yield* over(3, k => base((1 - smooth(0, 1, k)) * 4)); yield* wait(0);
  for (let i = 0; i < 3; i++) for (const who of [0, 1]) { const s = who ? -1 : 1, miss = pick([-0.75, 0.6, 1.2]) * s; let start = null; yield* over(1.8, k => { base(0); if (!start) { start = muz[who]; burst(...start, 8, 120, WHITE, 0.4, 8); } const e = project(-(-2.7) * s * 1 + miss, 0, Z), x = lerp(start[0], e[0], k), y = lerp(start[1], e[1], k) - sin(k * Math.PI) * 230, k2 = max(0, k - 0.05), x2 = lerp(start[0], e[0], k2), y2 = lerp(start[1], e[1], k2) - sin(k2 * Math.PI) * 230; line(x, y, x2, y2, 3.5, WHITE, 1, 20); }); const X = 2.7 * s + miss; land.rings.push({ x: X, z: Z, r: 0, a: 0.4 }); const e = project(X, 0, Z); burst(e[0], e[1], 22, 170, who ? b : a, 1, 14, 160); yield* over(0.5, () => base(0)); }
  yield* over(1.2, () => { base(0); text('...', W / 2, H * 0.4, 50, 3, WHITE); }); yield* over(3.6, k => { base(0, back(k * 3), back(k * 3 - 0.6)); }); yield* over(3, k => { base(smooth(0, 1, k) * 4.6, 1, 1); }); land.speedTo = 1;
}
function* pong() {                 // two bars and a ball
  const c = tint(0), x0 = W * 0.27, x1 = W * 0.73, y0 = H * 0.08, y1 = H * 0.47; land.sunTo = 0; land.dimTo = 0.6; let bx = W / 2, by = H * 0.27, vx = 300 * pick([-1, 1]), vy = 120, a = by, b = by, s = [0, 0], t = 0, hits = 0, end = 0;
  while (end < 3) { const dt = yield; t += dt; const A = smooth(0, 1, t) * (1 - smooth(2.2, 3, end)); if (!end) { bx += vx * dt; by += vy * dt; if (by < y0 || by > y1) vy = abs(vy) * (by < y0 ? 1 : -1); const slow = hits > 7 ? 60 : 330, tr = (p, on) => p + clamp((on ? by : (y0 + y1) / 2) - p, -slow * dt, slow * dt); a = tr(a, vx < 0); b = tr(b, vx > 0); for (const [px, py, d] of [[x0 + 14, a, 1], [x1 - 14, b, -1]]) if (vx * d < 0 && (bx - px) * d < 0 && (bx - px) * d > -30 && abs(by - py) < 56) { vx = -vx * 1.05; vy = (by - py) * 6 + rand(-40, 40); hits++; burst(bx, by, 6, 100, WHITE, 0.4, 6); } if (bx < x0 - 60 || bx > x1 + 60) { end = 0.001; s[bx < x0 ? 1 : 0]++; } } else { end += dt; bx += vx * dt * 1.4; by += (vy + end * 500) * dt; }
    path([x0, a - 42, x0 + 12, a - 42, x0 + 12, a + 42, x0, a + 42], 2.2 * TH, c, A, 12, true); path([x1, b - 42, x1 - 12, b - 42, x1 - 12, b + 42, x1, b + 42], 2.2 * TH, tint(2), A, 12, true); for (let y = y0; y < y1; y += 30) line(W / 2, y, W / 2, y + 14, 1.6, WHITE, 0.4 * A, 6); path([bx - 7, by - 7, bx + 7, by - 7, bx + 7, by + 7, bx - 7, by + 7], 2.4 * TH, WHITE, A, 16, true); text(String(s[0]), W / 2 - 60, H * 0.09, 50, 2.6, c, A); text(String(s[1]), W / 2 + 60, H * 0.09, 50, 2.6, tint(2), A); if (end > 0.7) text(end < 5 ? 'BALL?' : '', W / 2, H * 0.24, 46, 2.6, WHITE, A); }
}
function* lights() {               // a laser show with no audience, or is there
  const T = 17, n = 9; land.dimTo = 0.45; let beat = 0; yield* over(T, (k, t) => { const a = inout(t, T, 1), b = t * 2.1, mode = floor(b / 8) % 4; for (const [s, X] of [[0, W * 0.12], [1, W * 0.88], [2, W * 0.5]]) for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5, on = mode === 3 ? (floor(b * 2) + i) % 3 === 0 : 1, ang = -Math.PI / 2 + (mode === 0 ? u * 1.5 * sin(b * 0.8) : mode === 1 ? u * 0.5 + sin(b * 0.7 + s) * 0.7 : mode === 2 ? u * 2 * abs(sin(b * 1.57)) : u * 1.9); if (on) line(X, H * HZ + 6, X + cos(ang) * 1100, H * HZ + 6 + sin(ang) * 1100, 1.6 * TH, tint(s + floor(b / 4)), 0.75 * a, 16); } for (let i = 0; i < 9; i++) { const X = -3.2 + i * 0.8, Z = 4.4 + (i % 2) * 0.5, [x, y, s] = project(X, rise(X, Z), Z); stand(Z, () => draw('person', (b * 0.5 + i * 0.03) % 1, x, y, s * 0.72, i % 2 ? 1 : -1, tint(i), a, 0, mode === 2 ? 'cheer' : 'dance')); } });
}
function* pulse() {                // a heartbeat with other ideas
  const y = H * 0.3, c = tint(0), things = shuffle(['city', 'cat', 'hill', 'word', 'mountain', 'stairs', 'heart']).slice(0, 4); let p = [-20, 0], x = 0; const flat = l => { x += l; p.push(x, 0); }, beat = () => { for (const [a, b] of [[14, -12], [10, 0], [16, 0], [8, 18], [12, -120], [12, 52], [10, 0], [26, 0], [16, -22], [18, 0]]) { x += a; p.push(x, b); } };
  land.sunTo = 0; for (let i = 0; i < 3; i++) { flat(90); beat(); }
  for (const n of things) { flat(80); if (n === 'city') for (let i = 0; i < 7; i++) { const h = rand(40, 130), w = rand(24, 44); p.push(x, -h, x + w, -h); x += w; p.push(x, -20); x += 6; } else if (n === 'cat') { for (const [a, b] of [[0, -46], [10, -60], [2, -88], [14, -68], [18, -68], [14, -88], [2, -60], [8, -46], [70, -52], [26, -84], [10, -78], [-14, -44], [6, 0]]) { x += a; p.push(x, b); } } else if (n === 'stairs') { for (let i = 1; i < 7; i++) { p.push(x, -i * 18, x += 22, -i * 18); } for (let i = 1; i <= 8; i++) p.push(x += 9, -108 * (1 - (i / 8) ** 2)); } else if (n === 'heart') { const h = SHAPES.heart(), k = h.length / 4 | 0; for (let i = 0; i < h.length; i += 2) { const j = (i + k * 2) % (h.length - 2); p.push(x + 60 + h[j] * 100, -50 + h[j + 1] * 100); } x += 60; } else if (n === 'word') { const w = pick(['HI', 'YES', 'LIVE', 'WOW']); for (const ch of w) { for (const st of FONT[ch].st) for (let i = 0; i < st.length; i += 2) p.push(x + st[i] * 90, -90 + st[i + 1] * 90); x += FONT[ch].w * 90 + 26; } } else for (let i = 0; i <= 24; i++) { x += 9; p.push(x, -(n === 'hill' ? sin(i / 24 * Math.PI) * 90 : (1 - abs(i / 12 - 1)) * 120 * (i % 3 === 1 ? 0.85 : 1))); } p.push(x, 0); }
  flat(80); beat(); flat(W + 200); const v = 260, tail = W * 0.75, L = length(p), T = L / v; const q = resample(p, 2200); let i0 = 0;
  yield* over((L + tail) / 420, (k, t) => { const head = t * 420, at0 = max(0, head - tail), n = q.length / 2; const cx = along(p, head / L)[0] - W * 0.72; for (let i = max(0, floor(at0 / L * n)); i < min(n - 1, head / L * n); i++) { const f = 1 - (head - i / n * L) / tail; line(q[i * 2] - max(0, cx), y + q[i * 2 + 1], q[i * 2 + 2] - max(0, cx), y + q[i * 2 + 3], 2.8 * TH, c, f, 16); } if (head < L) { const e = along(p, head / L); dot(e[0] - max(0, cx), y + e[1], 4.5, WHITE, 1, 30); } });
}
function* linewalk() {             // somebody walking on a line that stops
  const c = tint(1), y = H * 0.4, s = 105; let L = 0, x = -60, t = 0; const gap = W * 0.5; let end = gap, pen = null; const ln0 = (a, b) => line(a, y, b, y, 3 * TH, c, 1, 16), man = (pose, dir = 1, yy = y) => draw('person', t * 1.1 % 1, x, yy - 1, s, dir, c, 1, 0, pose); land.sunTo = 0.2;
  yield* over(1, k => ln0(0, end * k)); while (x < end - 16) { const dt = yield; t += dt; x += 95 * dt; ln0(0, end); man('walk'); }
  yield* over(1, (k, tt, dt) => { t += dt; ln0(0, end); man('stand'); text('?', x + 10, y - s - 60, 36, 2.6, WHITE); }); yield* over(2.2, (k, tt, dt) => { t += dt * 2; ln0(0, end); man('cheer'); text(pick(['HEY!']), x + 70, y - s - 50 + sin(tt * 20) * 2, 30, 2.4, WHITE); });
  const make = pick(['bridge', 'bridge', 'stairs', 'bike']), pencil = (px, py) => at(px, py, 1, 1, -0.7, () => { path([0, 0, 22, -9, 150, -9, 150, 9, 22, 9], 2, WHITE, 1, 10, true); line(22, -9, 22, 9, 1.5, WHITE); line(130, -9, 130, 9, 1.5, WHITE); });
  if (make === 'bridge') { yield* over(2.6, (k, tt, dt) => { t += dt; const e = lerp(end, W + 60, smooth(0, 1, k)); ln0(0, e); pencil(e, y); man('stand'); }); while (x < W + 80) { const dt = yield; t += dt; x += 110 * dt; ln0(0, W + 60); man('walk'); if (x > W * 0.6 && x < W * 0.75) text(pick(['THANKS!']), x + 60, y - s - 50, 26, 2.2, WHITE); } }
  else if (make === 'stairs') { const st = [end, y]; for (let i = 1; i <= 8; i++) st.push(end + (i - 1) * 55, y - i * 26, end + i * 55, y - i * 26); st.push(W + 60, y - 208); yield* over(3, (k, tt, dt) => { t += dt; ln0(0, end); const p = trim(st, 0, k), l = p.length; path(p, 3 * TH, c, 1, 16); if (l) pencil(p[l - 2], p[l - 1]); man('stand'); }); while (x < W + 80) { const dt = yield; t += dt; x += 100 * dt; ln0(0, end); path(st, 3 * TH, c, 1, 16); const i = clamp(floor((x + 14 - end) / 55) + 1, 0, 8); man('walk', 1, y - i * 26); } }
  else { const bike = (bx, r) => { for (const o of [-34, 34]) { path(circle(bx + o, y - 26, 24), 2.4, WHITE, 1, 10); for (let i = 0; i < 4; i++) line(bx + o, y - 26, bx + o + cos(r + i * 1.57) * 24, y - 26 + sin(r + i * 1.57) * 24, 1.2, WHITE, 0.6, 5); } path([bx - 34, y - 26, bx - 10, y - 62, bx + 24, y - 62, bx + 34, y - 26], 2.4, WHITE); path([bx - 10, y - 62, bx, y - 26, bx + 24, y - 62, bx + 20, y - 78, bx + 34, y - 78], 2.4, WHITE); }; yield* over(2.6, (k, tt, dt) => { t += dt; ln0(0, lerp(end, W + 60, k)); if (k > 0.5) { FADE = (k - 0.5) * 2; bike(end + 60, 0); FADE = 1; } pencil(lerp(end, W + 60, k), y); man('stand'); }); while (x < end + 60) { const dt = yield; t += dt; x += 95 * dt; ln0(0, W + 60); bike(end + 60, 0); man('walk'); } let v = 0; while (x < W + 120) { const dt = yield; t += dt; v = min(330, v + 160 * dt); x += v * dt; ln0(0, W + 60); bike(x, x * 0.04); at(x - 14, y - 44, s, s, 0.12, () => sketch([[0, -0.1, 0.12, 0.05 + sin(x * 0.04) * 0.08, 0.1 + cos(x * 0.04) * 0.07, 0.28 + sin(x * 0.04) * 0.07], [0, -0.1, 0.04, -0.4], [0.04, -0.37, 0.2, -0.24, 0.38, -0.3], shut(circle(0.06, -0.52, 0.085, 14))], 2, c)); } }
}
function* hops() {                 // rabbits, in order of size
  const dir = pick([-1, 1]), n = randi(2, 5), Z = 4.4, half = (W / 2) * Z / F + 0.8; yield* over((half * 2 + n * 0.9) / 1.15, (k, t) => { for (let i = 0; i < n; i++) { const X = -half - i * 0.85 + t * 1.15 - (i === n - 1 && t > 5 ? min(0.4, (t - 5) * 0.2) : 0); if (X < -half - 0.4) continue; const [x, y, s] = project(X * dir, rise(X * dir, Z), Z); stand(Z, () => draw('rabbit', (t * 1.35 - i * 0.22 + 9) % 1, x, y, s * lerp(0.95, 0.42, i / max(1, n - 1)), dir, tint(i + 1))); } });
}
function* world3() {               // a small planet with traffic
  const x = W * 0.5, y = H * 0.28, r = 175; land.sunTo = 0; yield* over(17, (k, t) => { const a = inout(t, 17, 1.2), s = back(t / 1.4) * (1 - smooth(15.8, 17, t)); globe(x, y, r * s, t * 0.35, tint(3), a, 0.35, 1.7); const h = t * 0.95, ex = cos(h) * 1.32, ez = sin(h) * 1.32, px = x + ex * r * s, py = y + ez * r * 0.36 * s - sin(h * 1.0) * 0; if (ez > -0.35 || abs(ex) > 1.02) at(px, py, 26, 26, 0, () => { const d = -sin(h) > 0 ? 1 : -1; at(0, 0, d, 1, 0, () => path([1, 0, 0.2, -0.14, -0.1, -0.7, -0.3, -0.7, -0.15, -0.12, -0.8, -0.05, -1.05, -0.35, -1, 0.1, 1, 0], 1.8, tint(1), a, 10)); }); const tr = []; for (let i = 0; i < 24; i++) { const q = h - i * 0.045, X = cos(q) * 1.32, zz = sin(q) * 1.32; if (zz > -0.35 || abs(X) > 1.02) tr.push(x + X * r * s, y + zz * r * 0.36 * s); else { path(tr, 1, tint(1), 0.4 * a, 5); tr.length = 0; } } path(tr, 1, tint(1), 0.4 * a, 5); draw('person', t * 0.9 % 1, x, y - r * s - 1, 34 * s, 1, WHITE, a, 0, 'walk'); });
}
function* storm() {                // vector weather
  land.dimTo = 0.5; const c = tint(3), T = 15, drops = Array.from({ length: 90 }, () => [rand(0, 1.1), rand(0, 1), rand(0.8, 1.3)]); let next = 1.5, bolt = null, ba = 0; const cl = x => soften([x - 130, 0, x - 110, -34, x - 60, -40, x - 30, -76, x + 30, -76, x + 60, -44, x + 110, -40, x + 130, 0], 2, true);
  yield* over(T, (k, t, dt) => { const a = inout(t, T, 1.2); for (let i = 0; i < 6; i++) at((i + 0.5) / 6 * W + sin(t * 0.3 + i) * 30, H * (0.1 + 0.035 * (i % 2)), 1, 1, 0, () => { fill([0, -20, ...cl(0)], BACK); path(cl(0), 2 * TH, c, 0.9 * a, 12); }); for (const d of drops) { const y = (d[1] + t * d[2]) % 1, yy = H * 0.15 + y * H * 0.45, x = d[0] * W - y * 60; line(x, yy, x - 5, yy + 26, 1.4, c, 0.5 * a, 6); } if ((next -= dt) < 0) { next = rand(1.8, 4); ba = 1; const X = rand(-3, 3), Z = rand(5, 9), [ex, ey] = project(X, rise(X, Z), Z); bolt = []; const sx = ex + rand(-120, 120); for (let i = 0; i <= 12; i++) bolt.push(lerp(sx, ex, i / 12) + (i && i < 12 ? rand(-36, 36) : 0), lerp(H * 0.14, ey, i / 12)); land.rings.push({ x: X, z: Z, r: 0, a: 0.5 }); burst(ex, ey, 14, 150, WHITE, 0.8, 10, 200); } if (ba > 0) { ba -= dt * 1.7; const f = ba > 0.75 || (ba < 0.6 && ba > 0.4) ? 1 : max(0, ba) * 0.6; path(bolt, 4 * TH, WHITE, f, 40); land.dimTo = 0.5 + f * 0.7; } else land.dimTo = 0.5; });
}
function* insert() {               // nobody at the controls
  const c = tint(1); land.dimTo = 0.35; land.sunTo = 0; yield* over(4, (k, t) => { text('GAME OVER', W / 2, H * 0.24, 100, 4 * TH, tint(2), inout(t, 4, 0.5), 0.5, 22); }); let n = 9; for (; n >= 0; n--) { const paid = n === 3; yield* over(1, (k) => { text('CONTINUE?', W / 2, H * 0.17, 54, 3 * TH, c, 1); text(String(n), W / 2, H * 0.27, 130, 4.5 * TH, tint(2), 1 - k * 0.5, 0.5, 26); if (paid && k > 0.2) at(W / 2 + 160, lerp(H * 0.02, H * 0.42, k * k), 24 * abs(cos(k * 14)) + 2, 24, 0, () => path(circle(0, 0, 1), 2.4, c)); }); if (paid) break; }
  yield* over(2.6, (k, t) => text('THANK YOU', W / 2, H * 0.22, 90, 4 * TH, tint(0), floor(t * 5) % 2 ? 1 : 0.4, 0.5, 24)); land.speedTo = 3; land.dimTo = 1; yield* wait(2);
}
function* drake() {                // a dragon made of rings
  const c = tint(4), T = 24, N = 46, dir = pick([-1, 1]), P = u => [W * (0.5 + dir * 0.68 * sin(u * 0.36 - 1.7)), H * (0.27 + 0.13 * sin(u * 0.95) + 0.05 * sin(u * 2.1))]; let fire = 0; land.sunTo = 0.4;
  yield* over(T, (k, t, dt) => { const a = inout(t, T, 0.6, 1); let last = null; for (let i = N; i >= 0; i--) { const u = t * 0.62 - i * 0.045, [x, y] = P(u), [x2, y2] = P(u + 0.02), an = atan2(y2 - y, x2 - x), f = i / N, r = 30 * (f < 0.12 ? 0.75 + f * 2 : 1.08 * (1 - f) + 0.08), nx = -sin(an), ny = cos(an), p = [x + nx * r, y + ny * r, x - nx * r, y - ny * r], cc = mix(c, tint(2), f); at(x, y, 1, 1, an, () => path(circle(0, 0, r * 0.36, 16, 0, TAU, r), 1.7 * TH, cc, a, 8)); if (last) { line(last[0], last[1], p[0], p[1], 1.6, cc, a * 0.8, 6); line(last[2], last[3], p[2], p[3], 1.6, cc, a * 0.8, 6); const up = p[3] < p[1] ? 2 : 0; if (i % 3 === 0) path([last[up], last[up + 1], (last[up] + p[up]) / 2 - cos(an) * 10, min(last[up + 1], p[up + 1]) - 16 * (1 - f), p[up], p[up + 1]], 1.6, tint(1), a, 7); } last = p; if (i === 12 || i === 30) { const s = sin(t * 5 + i) * 14; path([p[0], p[1], p[0] - cos(an) * 20 + s, p[1] + 30, p[0] + 6 + s, p[1] + 38], 2, cc, a, 8); } }
    const u = t * 0.62, [x, y] = P(u), [x2, y2] = P(u + 0.03), an = atan2(y2 - y, x2 - x), fl = cos(an) < 0 ? -1 : 1; at(x, y, 44, 44 * fl, an, () => { path(soften([-0.6, -0.55, 0.2, -0.7, 0.7, -0.35, 1.5, -0.35, 1.6, -0.05, 0.8, 0.05], 2), 2.4 * TH, c, a, 14); path(soften([-0.6, 0.6, 0.3, 0.65, 1.3, 0.38, 1.35, 0.18, 0.8, 0.05], 2), 2.4 * TH, c, a, 14); path([0.1, -0.65, -0.7, -1.4, -0.3, -0.7], 2, tint(1), a); path([0.35, -0.62, -0.2, -1.3, 0.1, -0.7], 2, tint(1), a); dot(0.55, -0.32, 4, WHITE, a, 16); for (const s of [0, 1]) { const w = []; for (let i = 0; i < 9; i++) w.push(1.45 - i * 0.22, -0.15 + s * 0.2 + sin(i * 0.8 - t * 5) * 0.1 * i * 0.4 + i * (s ? 0.09 : -0.04)); path(w, 1.4, tint(1), a, 6); } });
    fire -= dt; if (fire < -4 && x > W * 0.2 && x < W * 0.8) fire = 1.4; if (fire > 0) for (let i = 0; i < 4; i++) { const q = an + rand(-0.25, 0.25), v = rand(350, 560); bits.push({ x: x + cos(an) * 66, y: y + sin(an) * 66, vx: cos(q) * v, vy: sin(q) * v, a: q, va: 0, len: rand(10, 26), c: tint(pick([1, 4])), t: 0, life: rand(0.4, 0.8), g: -120 }); } });
}
function* hugecat() {              // something behind the horizon wants the sun
  land.sunTo = 1; land.thing = 'sun'; land.speedTo = 0.3; const c = tint(0), side = pick([-1, 1]), X = W / 2 + side * 330; yield* wait(2.5); let bat = 0, hit = 0;
  yield* over(15, (k, t, dt) => { const up = smooth(0, 1.6, t) * 0.35 + smooth(3, 5, t) * 0.65 - smooth(12.4, 14.6, t), y = H * HZ + 230 - up * 345, look = -side, blink = t % 3.7 < 0.14; if (up <= 0) return; at(X, y, 180, 180, sin(t * 0.8) * 0.03, () => { const head = soften([-0.8, 0.9, -0.92, 0.2, -0.85, -0.3, -0.8, -0.95, -0.38, -0.62, 0.38, -0.62, 0.8, -0.95, 0.85, -0.3, 0.92, 0.2, 0.8, 0.9], 2); fill([0, 0.4, ...head], BACK); path(head, 3 * TH, c, 1, 18); for (const s of [-1, 1]) { path([s * 0.72, -0.72, s * 0.66, -0.45, s * 0.46, -0.56], 1.8, tint(2), 0.8); if (blink) line(s * 0.4 - 0.16, -0.05, s * 0.4 + 0.16, -0.05, 2.6, tint(1)); else { path(soften([s * 0.4 - 0.2, -0.05, s * 0.4, -0.24, s * 0.4 + 0.2, -0.05, s * 0.4, 0.12], 2, true), 2.4, tint(1), 1, 14); line(s * 0.4 + look * 0.07, -0.16, s * 0.4 + look * 0.07, 0.04, 7, tint(1), 1, 12); } for (let i = -1; i <= 1; i++) line(s * 0.3, 0.32 + i * 0.05, s * 1.25, 0.28 + i * 0.16, 1.4, c, 0.7, 6); } path([-0.07, 0.22, 0.07, 0.22, 0, 0.3], 2, tint(2), 1, 8, true); path(soften([-0.18, 0.42, -0.04, 0.44, 0, 0.3, 0.04, 0.44, 0.18, 0.42], 1), 2, c); });
    const b = t > 6 && t < 11 ? max(0, sin((t - 6) * Math.PI / 1.65)) ** 2 : 0; if (b > 0.02) { const px = lerp(X, W / 2 + side * 110, b), py = H * HZ - 40 - b * 60; const arm = [X + side * -60, H * HZ + 150, lerp(X, px, 0.6), py + 60, px, py]; path(arm, 46, BACK, 1, 0); path(soften([arm[0] - 24, arm[1], arm[2] - 26, arm[3], px - 28, py + 6, px - 20, py - 26, px + 20, py - 26, px + 28, py + 6, arm[2] + 26, arm[3], arm[0] + 24, arm[1]], 2), 2.8 * TH, c, 1, 14); if (b > 0.9 && !bat) { bat = 1; hit++; burst(W / 2 + side * 100, py, 12, 130, LOOK.sun, 0.7, 12); land.shift -= side * 0.0; world.knock = side; } } else bat = 0; if (hit) land.sunTo = 1 - hit * 0.3; });
  land.sunTo = 1; land.speedTo = 1; yield* wait(1);
}
function* rainbow() {              // a unicorn, obviously
  const dir = pick([-1, 1]), y0 = H * 0.5, R = W * 0.4, cols = [0, 0.08, 0.15, 0.38, 0.58, 0.78], own = LOOK.c.length > 1, P = k => [W / 2 - dir * cos(k * Math.PI) * R * 1.35, y0 - sin(k * Math.PI) * H * 0.29]; yield* over(12, (k, t) => { const h = smooth(0, 0.62, k) * 1.02, fade = 1 - smooth(0.82, 1, k); cols.forEach((q, i) => { const p = []; for (let j = 0; j <= 50; j++) { const u = j / 50 * h, [x, y] = P(u); p.push(x, y + i * 11); } path(p, 3, own ? hsl(q) : tint(i), fade * 0.9, 9); }); if (h < 1.01) { const [x, y] = P(h), [x2, y2] = P(h + 0.01); at(x, y, 150 * dir, 150, (atan2(y2 - y, (x2 - x) * dir)) * 1, () => sketch(beast('unicorn', t * 1.7 % 1, 1), 2.4 * TH, WHITE, 1, 14)); if (chance(0.6)) spark(x - dir * 40, y - 40, 60, own ? hsl(Math.random()) : tint(0), 1, 6, 40); } });
}

// ---------------------------------------------------------------- mouse
function mouseDown(x, y) {
  if (y > H * HZ + 20) { const Z = clamp(CAM * F / (y - H * HZ), 2.2, 20); land.rings.push({ x: (x - W / 2) * Z / F, z: Z, r: 0, a: 0.4 }); } else land.rings.push({ x: (x - W / 2) * 9 / F, z: 9, r: 0, a: 0.3 });
  burst(x, y, 9, 80, tint(0), 0.5, 8);
}

// ---------------------------------------------------------------- director
const COMMON = { title: 12, crawl: 4, asteroids: 5, lander: 5, origami: 6, solids: 5, gallop: 7, breach: 4, spirograph: 5, tunnel: 4, saucer: 5, flock: 5, balloon: 5, launch: 5, tanks: 4, pong: 4, lights: 4, pulse: 5, linewalk: 6, hops: 5, globetrot: 4, storm: 4 };
const RARE = { insert: 3, dragon: 3, hugecat: 3, unicorn: 3 };
Object.assign(director, { common: COMMON, rare: RARE, run: { title, crawl, asteroids, lander, origami, solids, gallop, breach, spirograph, tunnel, saucer, flock, balloon, launch, tanks, pong, lights, pulse, linewalk, hops, globetrot: world3, storm, insert, dragon: drake, hugecat, unicorn: rainbow },
  calm() { Object.assign(land, { dimTo: 1, speedTo: 1, sunTo: 1, shift: 0, flatTo: 0 }); } });
function shiftLand(to) { if (land.k < 1 || to === land.to) return; land.from = land.to; land.to = to; land.k = 0; land.left = rand(100, 180); }

// ---------------------------------------------------------------- frame
function resize() { if (!sizeLines()) return; stars = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random() ** 1.3 * HZ, r: rand(0.6, 1.5), a: rand(0.25, 0.9), f: rand(0.5, 2.5), p: rand(0, TAU) })); }
let sunHid = 0;
function update(dt) {
  begin(); world.t += dt; world.placed = []; world.front = [];
  const e = 1 - Math.exp(-dt * 2.2); land.dim += (land.dimTo - land.dim) * e; land.speed += (land.speedTo - land.speed) * e; land.flat += (land.flatTo - land.flat) * e; land.sun += (land.sunTo - land.sun) * (1 - Math.exp(-dt * 0.9));
  land.z += dt * 0.55 * FLY * land.speed; if (land.k < 1) land.k = min(1, land.k + dt / 5);
  if (LAND === 'auto' && (land.left -= dt) < 0 && !director.cur) shiftLand(pick(LANDS.filter(l => l !== land.to)));
  if (land.sun < 0.03 && land.sunTo === 0 && !sunHid) { sunHid = 1; land.thing = pick(['sun', 'planet', 'moon']); } else if (land.sun > 0.5) sunHid = 0;
  for (const r of land.rings) { r.r += dt * 4.5; r.a *= Math.exp(-dt * 0.9); } land.rings = land.rings.filter(r => r.a > 0.02 && r.r < 26);
  mouseEase(dt); const over = mouse.y > H * HZ + 30; if (over) { land.mz = clamp(CAM * F / (mouse.y - H * HZ), 2.4, 14); land.mx = (mouse.x - W / 2) * land.mz / F; } land.lift += ((over ? 0.55 * mouse.near : 0) - land.lift) * (1 - Math.exp(-dt * 5));
  drawSky(dt); direct(dt); if (land.dim > 0.02) drawLand(); for (const f of world.front) f(); drawBits(dt);              // events draw on the sky; stand() puts things into the land, which covers what is behind it
}
function render() { VARS.set([...LOOK.sky, 0, HZ + 0.04, land.sun * land.dim]); present(); }
if (initLines(`vec3 a = v[0].rgb; float y = p.y / res.y; vec3 c = y < v[1].x ? a * (0.12 + 0.9 * pow(y / v[1].x, 3.0)) : a * 0.3; float d = length((p - vec2(res.x * 0.5, res.y * v[1].x)) / vec2(res.x * 0.7, res.y * 0.35)); return (y < v[1].x ? c + a * 0.8 * exp(-d * d * 2.5) * v[1].y : c);`)) start();
