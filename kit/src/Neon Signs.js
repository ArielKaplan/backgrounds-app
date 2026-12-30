/*META{"name": "Neon Signs", "tagline": "a back street at night where the signs do as they please",
"description": "A dark brick street lit only by its neon signs. They buzz, flicker, spell things wrong, and step out of their frames.",
"mouse": "Tubes near the pointer glow a little brighter. Click on a sign to switch it off and on.",
"kit": ["util", "lines", "figs"], "back": "#050409",
"params": [
 {"key": "color", "label": "Colors", "type": "select", "default": "mixed", "options": [["mixed", "Every color"], ["pinkblue", "Pink and blue"], ["warm", "Warm"], ["cool", "Cool"], ["red", "Red"], ["white", "White"]]},
 {"key": "wall", "label": "Wall", "type": "select", "default": "brick", "options": [["brick", "Red brick"], ["blue", "Blue brick"], ["tiles", "Tiles"], ["planks", "Planks"]]},
 "MSG", "EV",
 {"key": "signs", "label": "Signs", "type": "range", "min": 0.4, "max": 1.6, "step": 0.1, "default": 1, "help": "How many of them hang on the wall."},
 {"key": "flicker", "label": "Flicker", "type": "range", "min": 0, "max": 2, "step": 0.1, "default": 1, "help": "How often a tube stutters by itself."},
 {"key": "rain", "label": "Rain", "type": "select", "default": "auto", "options": [["auto", "Now and then"], ["on", "Always"], ["off", "Never"]]},
 {"key": "glow", "label": "Glow", "type": "range", "min": 0, "max": 2, "step": 0.1, "default": 1}, "BR"],
"options": ["#color=mixed       mixed pinkblue warm cool red white      #wall=brick  brick blue tiles planks", "#signs=1  #flicker=1  #rain=auto (auto on off)  #glow=1"],
"how": "How it works: every sign is a list of tubes (paths with a color). present(true) first draws all tubes into a tiny\n   picture of the light they throw; the wall and the wet street are lit by that picture. Dark tubes stay visible as grey glass."}*/
const WALL = params.get('wall') || 'brick', FLICKER = num('flicker', 1, 0, 4), MANY = num('signs', 1, 0.2, 2), RAIN = params.get('rain') || 'auto';
const C = { pink: [1, 0.18, 0.55], red: [1, 0.13, 0.1], orange: [1, 0.42, 0.08], gold: [1, 0.72, 0.2], green: [0.15, 1, 0.42], teal: [0.1, 0.95, 0.85], blue: [0.2, 0.45, 1], violet: [0.62, 0.25, 1], white: [0.95, 0.92, 0.85] };
const PALS = { pinkblue: ['pink', 'blue', 'violet', 'teal'], warm: ['red', 'orange', 'gold', 'pink'], cool: ['teal', 'blue', 'violet', 'green'], red: ['red'], white: ['white'] }[params.get('color')];
const NAMES = Object.keys(C), hue = n => C[PALS ? PALS[NAMES.indexOf(n) % PALS.length] : n];
const FLOOR = 0.83;                                              // where the street begins
HOT = 0.38;
const QUIP = bag(['OPEN LATE', 'COME IN', 'NICE HAT', 'YOU LOOK GREAT', 'NO DANCING (PLEASE DANCE)', 'WE HAVE PIE', 'BACK IN 5 MINUTES', 'TRY THE SOUP', 'SLEEP IS FREE', 'HELLO STRANGER', 'ALL NIGHT', 'LOST? SAME', 'WORLD\'S OKAYEST COFFEE', 'CATS WELCOME', 'NO PROBLEMS SOLD HERE', 'STAY A WHILE', 'WE NEVER CLOSE (MONDAYS)', 'LOOK BEHIND YOU', 'THIS SIGN IS ON', 'FREE AIR']);
const msg = () => message(QUIP);

// ---------------------------------------------------------------- tubes and signs
const tube = (p, c, o = {}) => ({ p, c, on: 1, v: 1, buzz: rand(0, 99), ...o });               // on: wanted, v: what it glows right now
const word = (s, x, y, size, c, o = {}) => lettering(s, x, y, size, o.align ?? 0.5, o.soft ?? 2).map(p => tube(p, c, { ch: p.ch, ...o }));
const ring = (x, y, r, c, o, ry) => tube(circle(x, y, r, 0, 0, TAU, ry), c, o);
const frameTube = (w, h, r, c, o) => { const p = []; for (const [x, y, a] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) p.push(...circle(x, y, r, 6, a * Math.PI / 2, (a + 1) * Math.PI / 2)); p.push(p[0], p[1]); return tube(p, c, o); };
const arrow = (x0, y0, x1, y1, c, o) => { const a = atan2(y1 - y0, x1 - x0); return [tube([x0, y0, x1, y1], c, o), tube([x1 - cos(a - 0.6) * 22, y1 - sin(a - 0.6) * 22, x1, y1, x1 - cos(a + 0.6) * 22, y1 - sin(a + 0.6) * 22], c, o)]; };
// Every design: [name, width, height, make()] around 0,0. A tube with f: n belongs to frame n of the sign's own little animation.
const DESIGNS = {
  hotel: [150, 400, () => [frameTube(150, 400, 20, hue('blue')), ...[...'HOTEL'].flatMap((l, i) => word(l, 0, -168 + i * 70, 54, hue('red'), { id: l }))], 'tall'],
  diner: [330, 170, () => [...word('DINER', 0, -48, 84, hue('pink')), tube([-160, 56, 160, 56], hue('teal')), tube([-160, 70, 160, 70], hue('teal')), tube([-160, -66, 60, -66], hue('teal')), ...word('EAT', 116, -80, 24, hue('gold'), { soft: 1 })]],
  open: [280, 120, () => [frameTube(280, 120, 26, hue('blue')), ...word('OPEN', 0, -30, 62, hue('red'))]],
  coffee: [250, 260, () => [tube(soften([-70, -20, -62, 70, -30, 90, 30, 90, 62, 70, 70, -20], 2), hue('orange')), ring(0, -20, 70, hue('orange'), {}, 14), tube(soften([70, 0, 104, 0, 104, 48, 64, 52], 2), hue('orange')), ...[0, 1, 2].flatMap(f => [-26, 4, 34].map((x, i) => tube(soften([x, -44, x + (f - 1) * 14, -62, x - (f - 1) * 14, -82, x + (f - 1) * 8, -102], 2), hue('white'), { f }))), ...word('COFFEE', 0, 104, 34, hue('gold'))], '', 3, 0.5],
  bar: [200, 230, () => [tube([-60, -90, 60, -90, 0, -10, -60, -90], hue('teal')), tube([0, -10, 0, 56], hue('teal')), tube([-34, 58, 34, 58], hue('teal')), ring(26, -80, 12, hue('green')), tube([26, -80, 58, -120], hue('gold')), tube([-44, -72, 44, -72], hue('pink')), ...word('BAR', 0, 72, 44, hue('pink'))]],
  cat: [230, 210, () => [0, 1].flatMap(f => beast('cat', f * 0.5, 0, 1).map(p => tube((p.closed ? [...p, p[0], p[1]] : p).map((v, i) => i % 2 ? v * 215 + 95 : v * 215 - 95 + 0), hue('violet'), { f }))), '', 2, 0.9],
  music: [180, 200, () => [ring(-34, 60, 22, hue('teal'), {}, 16), ring(46, 42, 22, hue('teal'), {}, 16), tube([-13, 60, -13, -62, 67, -82, 67, 42], hue('teal')), tube([-13, -40, 67, -60], hue('teal'))]],
  arrow: [260, 120, () => [...[0, 1, 2, 3].flatMap(f => { const x = -100 + f * 56; return [tube([x, -30, x + 30, 0, x, 30], hue('gold'), { f, keep: 1 })]; }), frameTube(260, 100, 48, hue('red'))], '', 4, 0.22],
  pizza: [220, 240, () => [tube([-80, -70, 0, 90, 80, -70], hue('gold')), tube(soften([-84, -74, -50, -98, 50, -98, 84, -74], 2), hue('orange')), ring(-22, -40, 14, hue('red')), ring(26, -46, 14, hue('red')), ring(4, 6, 13, hue('red')), ...word('PIZZA', 0, 100, 30, hue('green'), { soft: 1 })]],
  bowl: [250, 250, () => [tube(soften([-20, -110, -34, -90, -22, -58, -40, -10, -36, 60, 0, 72, 36, 60, 40, -10, 22, -58, 34, -90, 20, -110, 0, -118], 2, true), hue('white')), tube([-23, -66, 23, -66], hue('red')), tube([-25, -56, 25, -56], hue('red')), ...[0, 1, 2].map(f => ring(-100 + f * 32, 44, 28, hue('blue'), { f })), ...word('BOWL', 0, 88, 34, hue('red'))], '', 3, 0.3],
  noodles: [250, 230, () => [tube(soften([-90, 0, -70, 70, -30, 88, 30, 88, 70, 70, 90, 0], 2), hue('red')), tube([-98, 0, 98, 0], hue('red')), ...[0, 1].flatMap(f => [0, 1, 2, 3].map(i => tube(soften([-54 + i * 26, 0, -48 + i * 26 + (f ? 8 : -8), -26, -54 + i * 26 - (f ? 8 : -8), -52, -30 + i * 20, -84], 2), hue('gold'), { f }))), tube([-70, -106, 40, -76], hue('orange')), tube([-60, -122, 44, -84], hue('orange'))], '', 2, 0.6],
  flamingo: [170, 300, () => [tube(soften([30, -120, 14, -138, -8, -126, -6, -98, 26, -66, 30, -36, -2, -14, -48, -20, -76, 6, -40, 24, 10, 20, 34, -12], 2), hue('pink')), tube([30, -120, 46, -108, 32, -106], hue('gold')), tube([-14, 24, -10, 80, -14, 136, 6, 136], hue('pink')), tube([4, 22, 30, 60, -8, 74], hue('pink'))], 'tall'],
  star: [220, 220, () => [0, 1, 2].map(f => { const p = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = (i % 2 ? 0.45 : 1) * (40 + f * 30); p.push(cos(a) * r, sin(a) * r); } return tube(p, hue(['gold', 'orange', 'red'][f]), { f, keep: 1 }); }), '', 3, 0.4],
  moon: [200, 200, () => [tube(circle(0, 0, 80, 40, 0.7, 5.3), hue('gold')), tube(circle(36, -8, 62, 34, 0.98, 5.12), hue('gold')), ...word('ZZZ', 60, -70, 30, hue('blue'), { soft: 0 })]],
  fish: [270, 170, () => [0, 1].flatMap(f => fish(f * 0.5 + 0.25).map(p => tube((p.closed ? [...p, p[0], p[1]] : p).map(v => v * 210), hue('teal'), { f })).concat([ring(-0 + 73, -10, 5, hue('white'), { f })])), '', 2, 0.45],
  heart: [200, 190, () => [0, 1].map(f => { const p = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, s = 66 + f * 26; p.push(sin(a) ** 3 * s, -(13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 16 * s); } return tube(p, hue(f ? 'red' : 'pink'), { f }); }), '', 2, 0.6],
  cactus: [180, 260, () => [tube(soften([-22, 100, -22, -80, 0, -104, 22, -80, 22, 100], 2), hue('green')), tube(soften([-22, 30, -66, 30, -66, -30], 2), hue('green')), tube(soften([22, 10, 64, 10, 64, -54], 2), hue('green')), tube([-70, 102, 70, 102], hue('orange')), ring(0, -114, 9, hue('pink'))], 'tall'],
  dice: [220, 160, () => [[-52, 0, 0.12], [52, -6, -0.16]].flatMap(([x, y, r], i) => { const R = (a, b) => [x + a * cos(r) - b * sin(r), y + a * sin(r) + b * cos(r)], q = [-40, -40, 40, -40, 40, 40, -40, 40, -40, -40], p = []; for (let j = 0; j < 10; j += 2) p.push(...R(q[j], q[j + 1])); return [tube(p, hue('red')), ...(i ? [[0, 0], [-20, -20], [20, 20]] : [[-20, -20], [20, 20], [20, -20], [-20, 20]]).map(([a, b]) => ring(...R(a, b), 6, hue('white')))]; })],
  rocket: [170, 290, () => [...rocket().map(p => tube((p.closed ? [...p, p[0], p[1]] : p).map((v, i) => i % 2 ? v * 230 + 20 : v * 230), hue('blue'))), ...[0, 1].map(f => tube(soften([-22, 74, -14, 104 + f * 16, 0, 122 + f * 26, 14, 104 + f * 16, 22, 74], 1), hue('orange'), { f }))], 'tall', 2, 0.15],
  taxi: [270, 130, () => [frameTube(270, 110, 12, hue('gold')), ...word('TAXI', -40, -26, 52, hue('gold')), ...arrow(50, 0, 112, 0, hue('red'))]],
  jazz: [300, 160, () => [...word('JAZZ', 0, -50, 82, hue('violet'), { soft: 2 }), tube(soften([-140, 60, -70, 44, 0, 66, 70, 44, 140, 62], 2), hue('pink'))]],
  motel: [330, 190, () => [...word('MOTEL', 0, -70, 70, hue('teal')), ...word('NO', -92, 36, 34, hue('red'), { on: 0, id: 'no' }), ...word('VACANCY', 34, 36, 34, hue('red')), tube([-150, 18, 150, 18], hue('gold'))]],
  icecream: [170, 280, () => [tube([-48, -8, 0, 122, 48, -8], hue('gold')), tube([-34, 28, 22, 60], hue('gold')), tube([34, 28, -22, 60], hue('gold')), tube(soften([-56, -8, -62, -58, -20, -74, 0, -70, 20, -74, 62, -58, 56, -8, -56, -8], 2), hue('pink')), tube(soften([-38, -68, -34, -112, 0, -126, 34, -112, 38, -68], 2), hue('teal')), ring(0, -138, 10, hue('red'))], 'tall'],
  books: [270, 150, () => [...word('BOOKS', 0, -56, 60, hue('green')), tube(soften([0, 40, -40, 22, -90, 32, -90, 62, -40, 52, 0, 70, 40, 52, 90, 62, 90, 32, 40, 22, 0, 40], 1), hue('white')), tube([0, 40, 0, 70], hue('white'))]],
};
let signs = [];
function makeSign(name, x, y, s = 1) {
  const D = DESIGNS[name], tubes = D[2]();
  return { name, x, y, s, w: D[0], h: D[1], tubes, frames: D[4] || 0, every: D[5] || 1, t: rand(0, 9), power: 1, to: 1, sway: 0, dx: 0, dy: 0, rot: 0, hum: rand(0, 99), stutter: 0, busy: 0, hidden: 0 };
}
function hang() {                                                // fills the wall with as many different signs as fit
  signs = []; const names = shuffle(Object.keys(DESIGNS)), top = H * 0.06, bottom = H * (FLOOR - 0.045), area = W * (bottom - top), want = clamp(round(area / 78000 * MANY), 2, 24), sc = clamp(W / 1500, 0.72, 1.12);
  const put = (n, x, y, s) => { const D = DESIGNS[n], w = D[0] * s + 46, h = D[1] * s + 42; if (x - w / 2 < 14 || x + w / 2 > W - 14 || y - h / 2 < top || y + h / 2 > bottom) return false; for (const o of signs) if (abs(o.x - x) < (o.w * o.s + w + 46) / 2 && abs(o.y - y) < (o.h * o.s + h + 42) / 2) return false; signs.push(makeSign(n, x, y, s)); return true; };
  let tries = 0; for (const n of names) { if (signs.length >= want) break; let best = null; for (let i = 0; i < 260; i++) { const s = sc * rand(0.8, 1.12), x = rand(0, W), y = rand(top, bottom), before = signs.length; if (put(n, x, y, s)) { const me = signs.pop(), near = signs.length ? min(...signs.map(o => hypot(o.x - x, o.y - y))) : 0, score = near * (signs.length > 3 ? -1 : 0.4) + rand(0, 90); if (!best || score > best[1]) best = [me, score]; if (i > 120) break; } } if (best) signs.push(best[0]); }
}
function lightTube(t, k, g = 28) {                               // one tube: grey glass when dark, glowing when lit
  if (k < 0.98) path(t.p, 5.5, GLASS, 0.9 * (1 - k), 1.5);
  if (k > 0.01) path(t.p, 5.5, t.c, k, g);
}
const GLASS = [0.105, 0.1, 0.125];
function drawSign(g, dt) {
  if (g.hidden) return; g.t += dt; g.power += (g.to - g.power) * (1 - Math.exp(-dt * 14));
  if (g.stutter > 0) g.stutter -= dt; else if (!g.busy && FLICKER && chance(dt * 0.012 * FLICKER)) g.stutter = rand(0.3, 1.3);
  const st = g.stutter > 0 ? (hash(floor(g.t * 22) + g.hum) > 0.45 ? 1 : 0.12) : 1, fr = g.frames ? floor(g.t / g.every) % g.frames : 0, near = mouse.near ? mouse.near * smooth(190, 40, hypot(mouse.x - g.x, mouse.y - g.y)) : 0;
  at(g.x + g.dx, g.y + g.dy, g.s, g.s, g.rot, () => {
    for (const t of g.tubes) {
      t.v += (t.on - t.v) * (1 - Math.exp(-dt * 22)); if (t.bad > 0) t.bad -= dt; const own = t.bad > 0 ? (hash(floor(g.t * 25) + t.buzz) > 0.5 ? 1 : 0.06) : 1;
      const f = t.f === undefined ? 1 : t.keep ? (t.f <= fr ? 1 : 0) : t.f === fr ? 1 : 0; if (t.f !== undefined && !f && !t.keep) { continue; }
      lightTube(t, clamp(t.v * f * g.power * st * own * (0.93 + 0.07 * sin(world.t * 31 + t.buzz)) * (1 + near * 0.25), 0, 1.3));
    }
  });
  if (!g.dx && !g.dy && !g.rot) at(g.x, g.y, g.s, g.s, 0, () => { line(g.w * 0.3, -g.h / 2 + 4, g.w * 0.3 + 8, -g.h / 2 - 26, 2.5, [0.03, 0.03, 0.04], 1, 1); });
}
const sign = (...names) => { const ok = signs.filter(s => !s.busy && !s.hidden && (!names.length || names.includes(s.name))); return ok.length ? pick(ok) : null; };
const claim = g => { if (g) g.busy = 1; return g; };
const free = g => { if (g) Object.assign(g, { busy: 0, to: 1, dx: 0, dy: 0, rot: 0, hidden: 0, stutter: 0 }); };
// A sign that is only there for an event: the ones it would overlap go dark meanwhile.
function* hush(x0, y0, x1, y1, T = 0.8) { const hit = signs.filter(g => g.x + g.w * g.s / 2 > x0 && g.x - g.w * g.s / 2 < x1 && g.y + g.h * g.s / 2 > y0 && g.y - g.h * g.s / 2 < y1); hit.forEach(g => { g.busy = 1; g.to = 0; }); world.hushed = hit; yield* wait(T); hit.forEach(g => g.hidden = 1); }
const unhush = () => { for (const g of world.hushed || []) { free(g); g.stutter = rand(0.2, 0.8); } world.hushed = null; };

// ---------------------------------------------------------------- things in the street
let drops = [], puffs = [], sparks = []; const rain = { a: 0, to: RAIN === 'on' ? 1 : 0, next: rand(60, 200) };
const spark = (x, y, n = 10, c = hue('gold'), v = 220) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), q = rand(0.2, 1) * v; sparks.push({ x, y, vx: cos(a) * q, vy: sin(a) * q - 60, c, t: 0, life: rand(0.4, 1.1) }); } };
function drawStreet(dt) {
  rain.a += (rain.to - rain.a) * (1 - Math.exp(-dt * 0.8)); if (RAIN === 'auto' && (rain.next -= dt) < 0) { rain.to = rain.to ? 0 : 1; rain.next = rain.to ? rand(50, 110) : rand(200, 480); }
  if (rain.a > 0.02) { const n = floor(150 * rain.a); for (let i = 0; i < n; i++) { const v = 0.9 + hash(i) * 0.6, y = (hash(i * 3.3) + world.t * v) % 1, x = (hash(i * 7.7) + floor(hash(i * 3.3) + world.t * v) * 0.37) % 1 * (W + 80) - y * 30, end = H * (FLOOR + 0.02 + hash(i * 1.7) * 0.15), yy = y * end; line(x, yy, x - 2.5, yy + 34, 0.9, [0.5, 0.58, 0.7], 0.2 * rain.a, 2); if (y > 0.94) { const r = (y - 0.94) / 0.06; path(circle(x - 3, end + 6, r * 15 + 1, 10, 0, TAU, r * 4 + 0.4), 0.8, [0.5, 0.58, 0.7], 0.3 * rain.a * (1 - r), 2); } } }
  sparks = sparks.filter(s => (s.t += dt) < s.life); for (const s of sparks) { s.vy += 620 * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.y > H * (FLOOR + 0.05) && s.vy > 0) s.vy *= -0.35; line(s.x, s.y, s.x - s.vx * 0.025, s.y - s.vy * 0.025, 2, s.c, 1 - s.t / s.life, 10); }
}
// People are dark shapes with a lit edge.
const LIMB = [0.012, 0.011, 0.018];
function someone(pose, p, x, y, s, dir = 1, rim = hue('teal'), extra) { const f = person(p, pose); at(x, y, s * dir, s, 0, () => { for (const q of f) { path(q, 9 * s / 120, rim, 0.3, 5, q.closed); } fill(circle(0.02, -0.876, 0.097, 26), LIMB); }); at(x, y - 1, s * dir, s, 0, () => { for (const q of f) for (let i = 0; i + 3 < q.length; i += 2) bar(q[i], q[i + 1], q[i + 2], q[i + 3], 0.034, LIMB); }); return f; }
function bar(x0, y0, x1, y1, w, c) { const a = atan2(y1 - y0, x1 - x0), nx = -sin(a) * w, ny = cos(a) * w; tri(x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, c); tri(x0 + nx, y0 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny, c); }
const show = (tubes, k = 1, g = 28) => { for (const t of tubes) lightTube(t, k, g); };
const creature = (kind, p, c, ...m) => { const f = FIG[kind](p, ...m), o = f.map(q => tube(q.closed ? [...q, q[0], q[1]] : q, c)); if (f.eye) o.push(ring(f.eye[0], f.eye[1], 0.012, c)); return o; };

// ---------------------------------------------------------------- events
function* stutter() {              // one sign has a bad moment
  const g = claim(sign()); if (!g) return; for (let i = 0; i < 3; i++) { g.stutter = rand(0.4, 0.9); yield* wait(rand(0.8, 1.4)); } g.to = 0; spark(g.x + rand(-40, 40), g.y, 14); yield* wait(rand(1.5, 3)); g.to = 1; g.stutter = 0.6; yield* wait(1); free(g);
}
const SLIPS = { hotel: [['HOT'], ['HO', 'HO']], diner: [['DIE'], ['DINER', 'DIN'], ['IN']], open: [['PEN'], ['OPE']], coffee: [['OFF'], ['COFFEE', 'FEE'], ['COFFEE', 'OFF']], pizza: [['IZ'], ['PIZZA', 'ZZA']], motel: [['MOTEL', 'ME'], ['MOE']], books: [['BOO'], ['BOO', 'OK'], ['OK']], bowl: [['BOWL', 'OWL'], ['BOW'], ['LOW']], taxi: [['TAXI', 'AXI'], ['TAX']], jazz: [['ZZ']], bar: [['BA'], ['BAR', 'BA', 'BA']] };
function* slip() {                 // some letters go out and it says something else
  const g = claim(sign(...Object.keys(SLIPS))); if (!g) return; const letters_ = g.tubes.filter(t => t.ch !== undefined && t.on), full = { hotel: 'HOTEL', diner: 'DINER', open: 'OPEN', coffee: 'COFFEE', pizza: 'PIZZA', motel: 'MOTEL', books: 'BOOKS', bowl: 'BOWL', taxi: 'TAXI', jazz: 'JAZZ', bar: 'BAR' }[g.name];
  const at0 = g.name === 'hotel' ? t => 'HOTEL'.indexOf(t.id) : t => t.ch, main = g.name === 'hotel' || g.name === 'motel' || g.name === 'diner' ? letters_.filter(t => g.name === 'hotel' || t.c === hue({ motel: 'teal', diner: 'pink' }[g.name])) : letters_;
  for (const w of pick(SLIPS[g.name])) { let i = 0; const keep = new Set(); for (const ch of w) { i = full.indexOf(ch, i); if (i < 0) break; keep.add(i++); } for (const t of main) { const on = keep.has(at0(t)) ? 1 : 0; if (on !== t.on || !on) t.bad = rand(0.2, 0.9); t.on = on; } spark(g.x, g.y - 20, 8); yield* wait(rand(3.2, 4.5)); }
  for (const t of main) { t.on = 1; t.bad = rand(0.2, 0.7); } yield* wait(1); free(g);
}
function* bill() {                 // a big sign with something to say
  const s = msg(), rows = wrap(s, 14), size = min(105, ...rows.map(r => fit(r, 105, W * 0.62)), H * 0.42 / (rows.length * 1.5)), w = max(...rows.map(r => wide(r) * size)) + 110, h = rows.length * size * 1.5 + 74, x = clamp(rand(W * 0.3, W * 0.7), w / 2 + 40, W - w / 2 - 40), y = H * 0.4, c = hue(pick(['pink', 'teal', 'gold', 'red', 'green'])), c2 = hue(pick(['blue', 'violet', 'orange']));
  yield* hush(x - w / 2 - 20, y - h / 2 - 20, x + w / 2 + 20, y + h / 2 + 20); const L = rows.flatMap((r, i) => word(r, x, y - h / 2 + 48 + i * size * 1.5, size, c)), F = frameTube(w, h, 34, c2); F.p = F.p.map((v, i) => v + (i % 2 ? y : x)); const n = L.length;
  yield* over(1, k => { path(trim(F.p, 0, k), 5, F.c, 1, 26); for (const t of L) lightTube(t, 0); });
  const T = 8, style = pick(['all', 'letters', 'letters', 'flicker']), bulbs = []; for (let i = 0; i < 44; i++) bulbs.push(along(F.p.map((v, j) => j % 2 ? y + (v - y) * (1 + 30 / h) : x + (v - x) * (1 + 30 / w)), i / 44));
  yield* over(T, (k, t) => { show([F]); L.forEach((q, i) => lightTube(q, (style === 'letters' ? smooth(i * 0.09, i * 0.09 + 0.1, t) : t > 0.4 && (style !== 'flicker' || t > 1.6 || hash(floor(t * 18)) > 0.5) ? 1 : 0) * (t > T - 0.5 ? hash(floor(t * 24)) > 0.5 : 1))); bulbs.forEach((b, i) => dot(b[0], b[1], 4, hue('gold'), (i + floor(t * 7)) % 3 ? 0.15 : 1, 16)); });
  unhush(); yield* wait(0.6);
}
function* prowl() {                // the cat leaves its sign
  let g = sign('cat'), own = !!g; if (!g) g = sign('moon', 'fish', 'flamingo') || sign(); claim(g); const cat = own; if (cat) { g.to = 0; g.stutter = 0.4; yield* wait(0.5); g.hidden = 1; } const c = hue('violet'), dir = g.x < W / 2 ? 1 : -1; let x = cat ? g.x : dir > 0 ? -80 : W + 80, y = cat ? g.y + 80 : H * 0.72; const y1 = H * (FLOOR + 0.075), s = 230, end = dir > 0 ? W + 160 : -160; let t = 0;
  if (cat) yield* over(1.1, (k, tt, dt) => { const yy = lerp(y, y1, k * k) - sin(k * Math.PI) * 60; at(x + dir * k * 110 - dir * s * 0.3, yy, s * dir, s, (k - 0.5) * 0.6 * dir, () => show(creature('cat', 0.2, c, 1))); }); x += cat ? dir * 110 : 0; let sat = 0;
  while ((end - x) * dir > 0) { const dt = yield; t += dt; const mid = abs(x - W / 2) < 6 && !sat; if (mid) { sat = 1; yield* over(3.6, (k, tt) => { at(x - dir * s * 0.3, y1, s * dir, s, 0, () => show(creature('cat', tt * 0.25 % 1, c, 0, 1))); if (tt > 1 && tt < 3) show(word('MEOW', x + dir * 60, y1 - 210, 34, hue('pink')), hash(floor(tt * 12)) > 0.2 ? 1 : 0.3); }); } x += dir * 128 * dt; at(x - dir * s * 0.3, y1, s * dir, s, 0, () => show(creature('cat', t * 0.95 % 1, c))); }
  yield* wait(1); if (cat) { g.hidden = 0; g.stutter = 0.8; } free(g);
}
function* swim() {                 // a fish that would rather not stay on its sign, with friends
  const n = randi(3, 6), dir = pick([-1, 1]), y0 = H * rand(0.25, 0.6), cs = shuffle(['teal', 'orange', 'pink', 'gold', 'blue', 'green']), g = claim(sign('fish')); if (g) { g.to = 0; yield* wait(0.5); g.hidden = 1; }
  yield* over(15, (k, t) => { for (let i = 0; i < n; i++) { const X = -160 - i * 210 + t * (W + 1700) / 15, y = y0 + sin(X / 190 + i) * 70 + (i % 2 ? 70 : -40), a = cos(X / 190 + i) * 0.32; const s = i ? 150 : 210; if (X > -200 && X < W + 200) at(dir > 0 ? X : W - X, y, s * dir, s, a * dir, () => show(creature('fish', t * 1.6 + i * 0.3, hue(cs[i % 6])))); if (chance(0.02)) puffs.push({ x: (dir > 0 ? X : W - X) + dir * 100, y, r: rand(4, 11), t: 0 }); } });
  if (g) { g.hidden = 0; free(g); }
}
function* repair() {               // the electrician
  const g = claim(sign('open', 'diner', 'bar', 'coffee', 'motel', 'books', 'jazz', 'taxi', 'heart', 'star')); if (!g) return; const y1 = H * (FLOOR + 0.06), dir = g.x > W / 2 ? 1 : -1, home = dir > 0 ? -60 : W + 60, foot = g.y + g.h * g.s / 2 + 8, lx = g.x - dir * 20; g.stutter = 60; let x = home, t = 0; const s = 150;
  const ladder = (X, top, k = 1) => { for (const o of [-22, 22]) bar(X + o, y1, X + o * 0.8, lerp(y1, top, k), 4, [0.09, 0.08, 0.07]); for (let y = y1 - 26; y > lerp(y1, top, k); y -= 30) bar(X - 21, y, X + 21, y, 3, [0.09, 0.08, 0.07]); };
  while (abs(x - lx) > 4) { const dt = yield; t += dt; x += Math.sign(lx - x) * 150 * dt; bar(x - 90, y1 - 86, x + 90, y1 - 82, 4, [0.1, 0.09, 0.08]); bar(x - 90, y1 - 98, x + 90, y1 - 94, 4, [0.1, 0.09, 0.08]); someone('walk', t * 1.1 % 1, x, y1, s, dir); }
  const top = foot - 30, stand_ = max(foot + 118, H * 0.25); yield* over(1.2, k => { ladder(lx, top, k); someone('stand', 0, lx - dir * 60, y1, s, dir); });
  yield* over(2.6, (k, tt) => { ladder(lx, top); someone('walk', tt * 1.3 % 1, lx, lerp(y1, stand_, k), s, dir); }); const good = chance(0.6);
  yield* over(3.4, (k, tt) => { ladder(lx, top); someone('hold', 0, lx, stand_, s, dir); if (chance(0.12)) spark(lx + dir * 40, stand_ - 70, 5, hue('gold'), 160); });
  g.stutter = 0; if (good) { g.to = 1; yield* over(2.2, (k, tt) => { ladder(lx, top); someone('cheer', tt % 1, lx, stand_, s, dir); }); } else { for (const o of signs) if (o !== g) { o.power0 = o.to; o.to = 0; } spark(lx + dir * 30, stand_ - 70, 26); yield* over(3.4, (k, tt) => { ladder(lx, top); someone('stand', 0, lx, stand_, s, dir); if (tt > 1) show(word('OOPS', lx - dir * 10, stand_ - 200, 44, hue('gold'))); }); for (const o of signs) if (o !== g) { o.to = o.power0 ?? 1; o.stutter = rand(0.2, 1); } }
  yield* over(1.8, (k, tt) => { ladder(lx, top); someone('walk', tt * 1.3 % 1, lx, lerp(stand_, y1, k), s, dir); }); x = lx; t = 0; while ((x - home) * dir > 0) { const dt = yield; t += dt; x -= dir * 190 * dt; bar(x - 90, y1 - 86, x + 90, y1 - 82, 4, [0.1, 0.09, 0.08]); bar(x - 90, y1 - 98, x + 90, y1 - 94, 4, [0.1, 0.09, 0.08]); someone('walk', t * 1.4 % 1, x, y1, s, -dir); } free(g);
}
function* blackout() {             // everything goes, and comes back one by one
  const order = shuffle([...signs]); order.forEach(g => { g.busy = 1; g.stutter = 0.5; }); yield* wait(0.5); order.forEach(g => { g.stutter = 0; g.to = 0; }); world.dark = 1; yield* wait(1.6);
  const E = Array.from({ length: 5 }, () => ({ x: rand(W * 0.1, W * 0.9), y: rand(H * 0.3, H * 0.86), t0: rand(0, 3), s: rand(0.7, 1.3) })); yield* over(5, (k, t) => { for (const e of E) { const o = smooth(0, 0.3, t - e.t0) * (1 - smooth(4.5, 4.8, t)) * ((t - e.t0) % 2.1 < 0.12 ? 0.05 : 1); for (const d of [-1, 1]) path(circle(e.x + d * 16 * e.s, e.y, 8 * e.s, 14, 0, TAU, 8 * e.s * o + 0.5), 2.5, hue('gold'), smooth(0, 0.3, t - e.t0), 10); } if (t > 2.6 && t < 4.4) show(word('HELLO?', W / 2, H * 0.42, 40, hue('white')), hash(floor(t * 15)) > 0.3 ? 0.9 : 0.3); }); world.dark = 0;
  for (const g of order) { g.to = 1; g.stutter = rand(0.2, 0.7); spark(g.x, g.y - g.h * g.s / 2, 4); yield* wait(rand(0.12, 0.45)); } order.forEach(free);
}
function* wave() {                 // they have been practicing
  const all = signs.filter(g => !g.busy); all.forEach(g => g.busy = 1); const T = 11; let mode = 0; yield* over(T, (k, t) => { mode = floor(t / 3.6); for (const g of all) { const u = g.x / W, v = g.y / H, on = mode === 0 ? sin(t * 5 - u * 7) > -0.25 : mode === 1 ? sin(t * 6 - hypot(u - 0.5, (v - 0.4) * 0.7) * 14) > -0.1 : floor(t * 4 + (all.indexOf(g) % 2)) % 2; g.to = on ? 1 : 0; g.dy = abs(sin(t * 3.14 * 1.1 + u * 5)) * -9; } }); all.forEach(free);
}
function* quarrel() {              // two signs disagree
  const y = H * 0.34, w = min(330, W * 0.32), xa = W * 0.27, xb = W * 0.73, set = pick([[['EAT', 'HERE'], ['NO, EAT', 'HERE'], ['BEST PIE'], ['BETTER PIE'], ['BEST-EST PIE'], ['THAT IS NOT', 'A WORD'], ['PIE?'], ['...PIE.']], [['OPEN'], ['MORE OPEN'], ['OPEN 24 HOURS'], ['OPEN 25 HOURS'], ['HOW?'], ['WE TRY', 'VERY HARD']], [['TURN LEFT'], ['TURN RIGHT'], ['LEFT!'], ['RIGHT!'], ['STRAIGHT ON?'], ['FINE'], ['FINE']], [['LOVE'], ['HATE'], ['HUG?'], ['...'], ['OK'], ['OK']]]); yield* hush(xa - w / 2 - 20, y - 120, xa + w / 2 + 20, y + 120, 0.1); const h0 = world.hushed; yield* hush(xb - w / 2 - 20, y - 120, xb + w / 2 + 20, y + 120); world.hushed = [...h0, ...world.hushed]; h0.forEach(g => g.hidden = 1);
  const mk = (x, c) => { const f = frameTube(w, 190, 28, c); f.p = f.p.map((v, i) => v + (i % 2 ? y : x)); return f; }, fa = mk(xa, hue('blue')), fb = mk(xb, hue('orange')), say = (rows, x, c) => rows.flatMap((r, i) => word(r, x, y - rows.length * 33 + 10 + i * 66, fit(r, 48, w - 60), c)); let A = [], B = [];
  for (let i = 0; i < set.length; i++) { const L = say(set[i], i % 2 ? xb : xa, hue(i % 2 ? 'gold' : 'pink')); if (i % 2) B = L; else A = L; yield* over(2.1, (k, t) => { const f = t < 0.4 && hash(floor(t * 25)) > 0.5 ? 0.1 : 1; show([fa, fb]); show(A, i % 2 ? 0.5 : f); show(B, i % 2 ? f : 0.5); }); } yield* over(1, k => { show([fa, fb], 1 - k); show(A, 1 - k); show(B, 1 - k); }); unhush();
}
function* wetnight() {             // a proper downpour
  const was = rain.to; rain.to = 1; yield* wait(5); const dir = pick([-1, 1]), s = 150, y = H * (FLOOR + 0.07), c = hue(pick(['red', 'gold', 'pink'])); let x = dir > 0 ? -90 : W + 90, t = 0; const dance = chance(0.6) ? W * rand(0.4, 0.6) : null; let done = 0;
  const umb = (X, Y, a) => at(X, Y, 1, 1, a, () => { fill([0, -58, ...circle(0, 0, 70, 20, Math.PI, TAU, 58)], LIMB); path(circle(0, 0, 70, 24, Math.PI, TAU, 58), 4, c, 1, 20); path([-70, 0, -47, -8, -23, 0, 0, -8, 23, 0, 47, -8, 70, 0], 3, c, 0.9, 12); });
  while (dir > 0 ? x < W + 100 : x > -100) { const dt = yield; t += dt; if (dance !== null && !done && (x - dance) * dir > 0) { done = 1; yield* over(6, (k, tt) => { const X = x + sin(tt * 2.2) * 60; someone('dance', tt * 0.9 % 1, X, y - abs(sin(tt * 5.6)) * 16, s, cos(tt * 2.2) > 0 ? 1 : -1, c); umb(X + 34 * sin(tt * 3), y - s * 1.12, sin(tt * 4.4) * 0.5); if (chance(0.2)) spark(X, y, 2, [0.5, 0.6, 0.75], 120); }); } x += dir * 105 * dt; someone('walk', t * 0.95 % 1, x, y, s, dir, c); bar(x + dir * 22, y - s * 0.62, x + dir * 14, y - s * 1.06, 2.4, [0.1, 0.1, 0.12]); umb(x + dir * 10, y - s * 1.02, 0.08 * dir); }
  yield* wait(1); if (RAIN !== 'on') rain.to = was && RAIN === 'auto' ? was : 0;
}
function* walkers() {              // people on their way home
  const n = randi(1, 4), dir = pick([-1, 1]), rim = hue(pick(['pink', 'teal', 'gold'])), list = Array.from({ length: n }, (_, i) => ({ d: i * rand(70, 130), s: rand(135, 165), v: 100, p: rand(0, 1) })), dog = chance(0.4), look = chance(0.5) ? W * rand(0.3, 0.7) : 1e9; let hold = 0, x = -80, t = 0, c = 0; yield* over(0.1, () => {});
  while (x < W + 700) { const dt = yield; t += dt; if (x > look && c < 3) { c += dt; hold = 1; } else hold = 0; if (!hold) x += 104 * dt; for (const w of list) { const X = x - w.d, px = dir > 0 ? X : W - X; someone(hold ? (w === list[0] ? 'point' : 'stand') : 'walk', (t * 0.95 + w.p) % 1, px, H * (FLOOR + 0.065) + w.p * 12, w.s, dir, rim); } if (dog) { const X = x + 95, px = dir > 0 ? X : W - X; at(px - dir * 30, H * (FLOOR + 0.07), 105 * dir, 105, 0, () => { const f = beast('dog', t * 1.6 % 1, 0, hold); fill(f[0].slice(), LIMB); for (const q of f) path(q, 3, rim, 0.4, 5, q.closed); }); line(px - dir * 20, H * (FLOOR + 0.07) - 50, px - dir * 82, H * (FLOOR + 0.065) - 70, 1.5, rim, 0.3, 3); } }
}
function* pour() {                 // somebody mixes a drink
  const x = W * rand(0.35, 0.65), y = H * 0.42, c = hue('teal'); yield* hush(x - 230, y - 260, x + 230, y + 220); const glass = [tube([-90, -40, 90, -40, 0, 80, -90, -40], c), tube([0, 80, 0, 180], c), tube([-55, 182, 55, 182], c)], shaker = [tube(soften([-34, 60, -44, -40, -26, -70, 26, -70, 44, -40, 34, 60, -34, 60], 1), hue('white')), tube([-40, -30, 40, -30], hue('white')), tube([-14, -72, -12, -92, 12, -92, 14, -72], hue('white'))]; const liq = hue(pick(['pink', 'orange', 'green']));
  const fillTo = k => { if (k <= 0) return; const h = 112 * k, w = 84 * k; for (let i = 0; i < 6; i++) { const u = (i + 1) / 6 * k; line(-84 * u, 74 - 112 * u, 84 * u, 74 - 112 * u, 3, liq, 0.9, 14); } }, draw = (k, sx, sy, sr, stream) => at(x, y, 1, 1, 0, () => { show(glass); fillTo(k); at(sx, sy, 1, 1, sr, () => show(shaker)); if (stream) path(soften([sx - 60, sy + 40, 6, -120 + 30, 0, 70 - 112 * k], 2), 5, liq, 1, 20); });
  yield* over(2.6, (k, t) => draw(0, 120 + sin(t * 26) * 9, -190 + cos(t * 26) * 14, 0.2, 0)); yield* over(0.7, k => draw(0, lerp(120, 92, k), lerp(-190, -170, k), lerp(0.2, -2.1, k), 0)); yield* over(2.6, k => draw(k, 92, -170, -2.1, 1)); yield* over(0.8, k => draw(1, lerp(92, 260, k), -170 - k * 60, lerp(-2.1, 0, k), 0));
  yield* over(5, (k, t) => at(x, y, 1, 1, 0, () => { show(glass); fillTo(1); const o = back(t / 0.5); show([ring(40, -48, 20 * o, hue('green')), tube([40, -48, 40 + 46 * o, -48 - 76 * o], hue('gold'))]); for (let i = 0; i < 5; i++) { const u = (t * 0.5 + i / 5) % 1; dot(-30 + i * 14, 60 - u * 100 - 0, 3, liq, (1 - u) * 0.9, 10); } if (t > 1.4) show(word('CHEERS', 0, -160, 54, hue('gold')), t < 1.9 && hash(floor(t * 24)) > 0.5 ? 0.1 : 1); })); unhush();
}
function* moth() {                 // drawn to the light, naturally
  const g = claim(sign()); if (!g) return; const n = randi(2, 5), M_ = Array.from({ length: n }, () => ({ x: rand(0, W), y: -40, p: rand(0, 9), r: rand(60, 150) })); yield* over(14, (k, t, dt) => { const target = k < 0.55 ? [g.x, g.y] : null; if (k > 0.5 && g.to) { g.to = 0; g.stutter = 0.5; } const o = signs.filter(s => s !== g && s.to && !s.hidden)[0]; for (const m of M_) { const [tx, ty] = target || (o ? [o.x, o.y] : [W / 2, -200]); const a = t * 2.4 + m.p; m.x += (tx + cos(a) * m.r + sin(a * 3.7) * 30 - m.x) * dt * 1.6; m.y += (ty + sin(a * 1.3) * m.r * 0.7 + cos(a * 5) * 24 - m.y) * dt * 1.6; if (k > 0.93) m.y -= dt * 600; at(m.x, m.y, 60, 60, sin(a * 2) * 0.5, () => { for (const p of butterfly(t * 7 + m.p)) path(p, 2, [0.75, 0.68, 0.55], 0.75, 6, p.closed); }); } }); free(g);
}
function* clocksign() {            // what time it is
  const x = W / 2, y = H * 0.38, r = min(210, H * 0.21); yield* hush(x - r - 40, y - r - 40, x + r + 40, y + r + 110); const c = hue('gold'), hands = hue('red'); yield* over(10, (k, t) => { const n = clock(), a = clamp(t * 2) * (1 - smooth(9.5, 10, t)), sec = n.s + (Date.now() % 1000) / 1000; show([ring(x, y, r, hue('blue')), ring(x, y, r + 16, hue('blue'))], a); for (let i = 0; i < 12; i++) { const q = i / 12 * TAU - Math.PI / 2, u = i % 3 ? 0.9 : 0.82; if (t > 0.6 + i * 0.05) show([tube([x + cos(q) * r * u, y + sin(q) * r * u, x + cos(q) * r * 0.95, y + sin(q) * r * 0.95], c)], a); } const spin = 1 - back((t - 1) / 1.6), hand = (f, l, w, cc) => { const q = f * TAU - Math.PI / 2 - spin * 9; path([x, y, x + cos(q) * r * l, y + sin(q) * r * l], w, cc, a, 22); }; hand((n.h % 12 + n.m / 60) / 12, 0.5, 8, hands); hand((n.m + sec / 60) / 60, 0.74, 6, hands); hand(floor(sec) / 60, 0.8, 2.5, hue('white')); if (t > 2.4) show(word(n.text, x, y + r + 40, 46, c), a); }); unhush();
}
function* rodeo() {                // howdy
  const x = W * rand(0.35, 0.65), y = H * 0.7, s = min(480, H * 0.48), c = hue('orange'), c2 = hue('teal'); yield* hush(x - 200, y - s - 60, x + 330, y + 20); const hat = tube(soften([-0.17, -0.94, -0.06, -0.96, -0.05, -1.09, 0, -1.05, 0.07, -1.09, 0.08, -0.96, 0.19, -0.94], 1), hue('gold'));
  yield* over(10, (k, t) => { const f = floor(t * 2.6) % 2, a = t < 0.7 ? (hash(floor(t * 22)) > 0.5 ? 1 : 0.1) : t > 9.5 ? (hash(floor(t * 22)) > 0.5 ? 1 : 0) : 1, tip = t > 4.6 && t < 6.6; const P = person(f * 0.5 + 0.25, tip ? 'stand' : 'wave').map(q => tube(q.closed ? [...q, q[0], q[1]] : q, c)); at(x, y, s, s, 0, () => { show(P, a); at(tip ? 0.1 : 0, tip ? -0.08 : 0, 1, 1, tip ? 0.2 : 0, () => show([hat], a)); show([tube([-0.02, -0.72, 0.03, -0.68, 0.08, -0.72], hue('red'))], a); }); if (t > 1.2) { const rows = tip ? ["MA'AM"] : ['HOWDY']; show(rows.flatMap(r => word(r, x + 250, y - s * 0.78, 64, c2)), a); } }); unhush();
}
function* jackpot() {              // three in a row
  const x = W / 2, y = H * 0.4, w = min(560, W * 0.8), names = ['7', 'BAR', 'heart', 'cherry', 'star', 'bell'], q = w / 3; yield* hush(x - w / 2 - 30, y - 150, x + w / 2 + 30, y + 150);
  const sym = (n, X, Y) => n === '7' ? word('7', X, Y - 45, 90, hue('red')) : n === 'BAR' ? word('BAR', X, Y - 20, 40, hue('gold')) : n === 'heart' ? [tube(circle(0, 0, 1, 40).map((v, i, A) => { const a = floor(i / 2) / 40 * TAU; return i % 2 ? Y - (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) * 2.7 : X + sin(a) ** 3 * 46; }), hue('pink'))] : n === 'cherry' ? [ring(X - 20, Y + 22, 18, hue('red')), ring(X + 24, Y + 28, 18, hue('red')), tube([X - 20, Y + 4, X + 6, Y - 44, X + 24, Y + 10], hue('green'))] : n === 'star' ? [tube(Array.from({ length: 22 }, (_, i) => { const a = floor(i / 2) / 10 * TAU - Math.PI / 2, r = floor(i / 2) % 2 ? 20 : 46; return i % 2 ? Y + sin(a) * r : X + cos(a) * r; }), hue('gold'))] : [tube(soften([X - 40, Y + 26, X - 28, Y + 10, X - 24, Y - 30, X, Y - 46, X + 24, Y - 30, X + 28, Y + 10, X + 40, Y + 26, X - 40, Y + 26], 1), hue('gold')), ring(X, Y + 36, 8, hue('gold'))];
  const win = chance(0.55), a = pick(names), fin = win ? [a, a, a] : [a, a, pick(names.filter(n => n !== a))], F = [frameTube(w, 210, 24, hue('violet')), ...[-0.5, 0.5].map(k => tube([k * q, -105, k * q, 105], hue('violet')))]; for (const f of F) f.p = f.p.map((v, i) => v + (i % 2 ? y : x));
  yield* over(5.6, (k, t) => { show(F); for (let i = 0; i < 3; i++) { const stop = 1.6 + i * 1.3, n = t > stop ? fin[i] : names[floor(t * 13 + i * 2) % 6]; show(sym(n, x + (i - 1) * q, y + (t > stop ? -14 * max(0, 1 - (t - stop) * 5) : 0)), t > stop ? 1 : 0.75); } });
  if (win) for (let i = 0; i < 20; i++) spark(x + rand(-w / 2, w / 2), y - 60, 4, hue('gold'), 340); yield* over(4, (k, t) => { const on = floor(t * 7) % 2; show(F, on || !win ? 1 : 0.2); for (let i = 0; i < 3; i++) show(sym(fin[i], x + (i - 1) * q, y), win ? (on ? 1 : 0.4) : 0.6); show(word(win ? 'JACKPOT' : 'SO CLOSE', x, y + 128, 60, hue(win ? 'gold' : 'blue'))); }); unhush();
}
function* arrows() {               // follow the arrows
  const y = H * 0.42, n = 7, turn = pick(['here', 'back', 'loop']); yield* hush(60, y - 110, W - 60, y + 110); const c = hue('gold'), A = Array.from({ length: n }, (_, i) => { const x = lerp(W * 0.1, W * 0.72, i / (n - 1)); return arrow(x, y, x + W * 0.07, y, c); });
  yield* over(9, (k, t) => { A.forEach((a, i) => show(a, t > i * 0.18 ? ((t * 5 - i) % n + n) % n < 2.2 ? 1 : 0.2 : 0)); if (t > 1.6) { const X = W * 0.87, f = t < 2.1 && hash(floor(t * 24)) > 0.5 ? 0.1 : 1; if (turn === 'here') { show([ring(X, y, 60, hue('red'))], f); show(word('HERE', X, y - 14, 34, hue('red')), f); } else if (turn === 'back') { show(word('WRONG', X, y - 50, 40, hue('red')), f); show(word('WAY', X, y + 6, 40, hue('red')), f); } else { show([tube(soften([X - 60, y, X + 50, y, X + 50, y - 80, X - 40, y - 80, X - 40, y - 40], 2), hue('red')), tube([X - 56, y - 56, X - 40, y - 34, X - 24, y - 56], hue('red'))], f); } } }); unhush();
}
function* juke() {                 // the wall turns into a jukebox
  const x = W / 2, y = H * 0.44, n = 13, w = min(620, W * 0.8); yield* hush(x - w / 2 - 20, y - 230, x + w / 2 + 20, y + 190); let ph = rand(0, 99); yield* over(13, (k, t) => { const a = inout(t, 13, 0.6), b = t * 2.05; for (let i = 0; i < n; i++) { const u = i / (n - 1), v = (0.35 + 0.65 * abs(wob(b * 2.6 + i * 1.7 + ph, i))) * (0.6 + 0.4 * (1 - (b % 1))) * a, X = x - w / 2 + u * w, lv = ceil(v * 9); for (let j = 0; j < 9; j++) show([tube([X - w / n * 0.33, y + 130 - j * 28, X + w / n * 0.33, y + 130 - j * 28], j < 5 ? hue('teal') : j < 7 ? hue('gold') : hue('pink'))], j < lv ? a : 0, 14); } for (const s of [-1, 1]) { const p = t * 1.3 % 1; at(x + s * (w / 2 - 40) * 0.7, y - 175 - abs(sin(b * Math.PI)) * 18, 1, 1, sin(b * Math.PI) * 0.2, () => show(DESIGNS.music[2]().map(q => ({ ...q, p: q.p.map(v => v * 0.5) })), a)); } someone('dance', b * 0.5 % 1, x - w * 0.62, H * (FLOOR + 0.07), 150, 1, hue('pink')); someone('dance', (b * 0.5 + 0.5) % 1, x - w * 0.62 + 100, H * (FLOOR + 0.07), 140, -1, hue('teal')); }); unhush();
}
function* swap() {                 // two signs change places while nobody looks
  const g = claim(sign()), o = signs.filter(s => s !== g && !s.busy && abs(s.w * s.s - g.w * g.s) < 90 && abs(s.h * s.s - g.h * g.s) < 90)[0]; if (!o) { free(g); return; } claim(o); const ax = g.x, ay = g.y, bx = o.x, by = o.y; g.stutter = o.stutter = 0.6; yield* wait(0.6); yield* over(3.2, k => { const e = smooth(0, 1, k), h = sin(k * Math.PI); g.dx = (bx - ax) * e; g.dy = (by - ay) * e - h * 90; o.dx = (ax - bx) * e; o.dy = (ay - by) * e + h * 60; g.rot = h * 0.15; o.rot = -h * 0.15; }); Object.assign(g, { x: bx, y: by }); Object.assign(o, { x: ax, y: ay }); free(g); free(o); yield* wait(1);
}
function* tumble() {               // a screw comes loose
  const g = claim(sign()); if (!g) return; let a = 0, v = 0; const px = -g.w * g.s * 0.45, py = -g.h * g.s * 0.45, hang_ = r => { g.rot = r; g.dx = px - (px * cos(r) - py * sin(r)); g.dy = py - (px * sin(r) + py * cos(r)); }; spark(g.x + g.w * g.s * 0.4, g.y - g.h * g.s * 0.4, 10); const rest = clamp(atan2(g.w, g.h) * 0.9, 0.25, 0.8);
  yield* over(5, (k, t, dt) => { v += (rest - a) * 60 * dt; v *= 1 - 1.6 * dt; a += v * dt; hang_(a); if (chance(0.03)) g.stutter = 0.2; }); yield* wait(1.5); const a1 = a; yield* over(0.5, k => hang_(a1 * (1 - back(k)))); g.stutter = 0.4; yield* wait(0.6); free(g);
}
function* nextdoor() {             // no vacancy
  const g = claim(sign('motel', 'hotel')); if (!g) return; const no = g.tubes.filter(t => t.id === 'no'); const y = H * (FLOOR + 0.07), dir = g.x > W / 2 ? 1 : -1; let x = dir > 0 ? -60 : W + 60, t = 0; const goal = clamp(g.x - dir * 150, 80, W - 80);
  while ((goal - x) * dir > 0) { const dt = yield; t += dt; x += dir * 105 * dt; someone('walk', t % 1, x, y, 150, dir); box(x - dir * 40 - 18, y - 62, 36, 46, [0.05, 0.04, 0.045]); } no.forEach(q => { q.on = 1; q.bad = 0.5; }); if (!no.length) g.to = 0;
  yield* over(3.4, (k, tt) => { someone(tt > 1.2 ? 'cheer' : 'stand', 0, x, y, 150, dir); box(x - dir * 40 - 18, y - 46, 36, 46, [0.05, 0.04, 0.045]); if (tt > 1) show(word('REALLY?', x, y - 250, 32, hue('white'))); }); no.forEach(q => { q.on = 0; q.bad = 0.6; }); g.to = 1; yield* over(1.4, () => { someone('stand', 0, x, y, 150, dir); box(x - dir * 40 - 18, y - 46, 36, 46, [0.05, 0.04, 0.045]); });
  while (abs(x - g.x) > 8) { const dt = yield; t += dt; x += Math.sign(g.x - x) * 130 * dt; someone('walk', t * 1.2 % 1, x, y, 150, dir); } yield* over(0.8, k => { FADE = 1 - k; someone('stand', 0, x, y, 150 * (1 - k * 0.2), dir); FADE = 1; }); free(g);
}
// rare
function* dragon() {               // it was only a restaurant sign
  yield* hush(-99, H * 0.1, W + 99, H * 0.7, 1.2); const N = 70, dir = pick([-1, 1]), P = u => [W * (0.5 + dir * 0.7 * sin(u * 0.4 - 1.75)), H * (0.4 + 0.17 * sin(u * 1.05) + 0.05 * sin(u * 2.3))], T = 19; let br = 0; yield* over(T, (k, t, dt) => { const a = inout(t, T, 0.6, 0.6), u = t * 0.78, top = [], bot = [], mid = []; for (let i = 0; i <= N; i++) { const q = u - i * 0.03, [x, y] = P(q), [x2, y2] = P(q + 0.01), an = atan2(y2 - y, x2 - x), r = 30 * (i < 8 ? 0.6 + i * 0.06 : 1.08 * (1 - i / N) + 0.05); top.push(x - sin(an) * r, y + cos(an) * r); bot.push(x + sin(an) * r, y - cos(an) * r); if (i % 3 === 0 && i > 2) path([x - sin(an) * r, y + cos(an) * r, x + cos(an) * 10, y + sin(an) * 10, x + sin(an) * r, y - cos(an) * r], 3, hue('gold'), a * (0.5 + 0.5 * sin(i * 0.5 - t * 8)), 12); if (i === 16 || i === 42) { const s = sin(t * 6 + i) * 16, up = cos(an) > 0 ? 1 : -1; path([x - sin(an) * r * up, y + cos(an) * r * up, x + s - 14, y + 58, x + s + 12, y + 70], 4.5, hue('red'), a, 18); } } path(top, 5, hue('red'), a, 24); path(bot, 5, hue('red'), a, 24);
    const [x, y] = P(u), [x2, y2] = P(u + 0.03), an = atan2(y2 - y, x2 - x), fl = cos(an) < 0 ? -1 : 1; at(x, y, 58, 58 * fl, an, () => { path(soften([-0.3, -0.5, 0.2, -0.7, 0.7, -0.35, 1.5, -0.4, 1.6, -0.05, 0.8, 0.05], 2), 5, hue('red'), a, 24); path(soften([-0.3, 0.5, 0.3, 0.65, 1.3, 0.4, 1.35, 0.2, 0.8, 0.05], 2), 5, hue('red'), a, 24); path([0.1, -0.65, -0.7, -1.4, -0.3, -0.7], 4, hue('gold'), a, 20); path(circle(0.55, -0.32, 0.1, 10), 4, hue('white'), a, 16); for (const s of [0, 1]) { const w = []; for (let i = 0; i < 9; i++) w.push(1.45 - i * 0.24, -0.15 + s * 0.2 + sin(i * 0.8 - t * 5) * 0.05 * i + i * (s ? 0.09 : -0.05)); path(w, 3, hue('gold'), a, 12); } });
    br -= dt; if (br < -3 && x > W * 0.2 && x < W * 0.8) br = 1.3; if (br > 0) for (let i = 0; i < 3; i++) { const q = an + rand(-0.3, 0.3); sparks.push({ x: x + cos(an) * 90, y: y + sin(an) * 90, vx: cos(q) * rand(300, 600), vy: sin(q) * rand(300, 600) - 150, c: hue(pick(['orange', 'gold', 'red'])), t: 0, life: rand(0.4, 0.9) }); } }); unhush();
}
function* parade() {               // the whole zoo off the signs
  const kinds = shuffle(['elephant', 'giraffe', 'horse', 'lion', 'cat', 'dog', 'rabbit', 'bear', 'swan']), cs = ['pink', 'gold', 'teal', 'orange', 'violet', 'green', 'red', 'blue', 'white'], y = H * (FLOOR + 0.075), T = 26; yield* over(T, (k, t) => kinds.forEach((n, i) => { const x = -200 - i * 300 + t * (W + 3000) / T, big = { elephant: 330, giraffe: 310, horse: 270, lion: 250, bear: 270, swan: 170 }[n] || 200; if (x > -350 && x < W + 350) at(x - big * 0.4, y - (n === 'swan' ? 330 : 0), big, big, 0, () => show(creature(n, (t * (n === 'elephant' ? 0.75 : 1.1) + i * 0.3) % 1, hue(cs[i])))); }));
}
function* love() {                 // two signs that have looked at each other for years
  const g = claim(sign('flamingo', 'cactus', 'rocket', 'moon', 'cat', 'fish', 'icecream')), o = claim(sign('flamingo', 'cactus', 'rocket', 'moon', 'cat', 'fish', 'icecream', 'star', 'music', 'coffee')); if (!g || !o || g === o) { free(g); free(o); return; } const mx = clamp((g.x + o.x) / 2, 260, W - 260), my = H * 0.42, l = g.x < o.x ? [g, o] : [o, g]; const others = signs.filter(s => s !== g && s !== o && !s.busy); others.forEach(s => { s.busy = 1; s.to = 0; }); const x0 = l.map(s => [s.x, s.y]); for (const s of others) s.fade = 1; yield* wait(1); others.forEach(s => s.hidden = 1);
  const go = (a, b, T) => over(T, k => l.forEach((s, i) => { const e = lerp(a, b, smooth(0, 1, k)), tx = mx + (i ? 1 : -1) * (s.w * s.s / 2 + 18); s.dx = (tx - x0[i][0]) * e; s.dy = (my - x0[i][1]) * e; })); yield* go(0, 1, 3); yield* over(5, (k, t) => { l.forEach((s, i) => s.rot = sin(t * 2.6) * 0.08 * (i ? -1 : 1)); for (let i = 0; i < 3; i++) { const u = (t * 0.35 + i / 3) % 1, p = []; for (let j = 0; j <= 30; j++) { const a = j / 30 * TAU, s = 12 + 26 * u; p.push(mx + sin(u * 6 + i) * 22 + sin(a) ** 3 * s, my - 130 - u * 170 - (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 16 * s); } path(p, 4, hue('pink'), sin(u * Math.PI) * smooth(0, 1, t), 20); } }); l.forEach(s => s.rot = 0); yield* go(1, 0, 3); others.forEach(s => { free(s); s.stutter = 0.4; }); free(g); free(o);
}
function* visitor() {              // is this the right place
  const y = H * (FLOOR + 0.07); let x = W * rand(0.35, 0.65); yield* over(17, (k, t) => { const inn = smooth(0, 2.4, t), out = smooth(14, 16.6, t), ux = lerp(-250, x, inn) + out * W, uy = H * 0.2 + sin(t * 2) * 10 - out * 120; at(ux, uy, 300, 300, (1 - inn) * 0.25 - out * 0.25, () => { const u = ufo(0); show(u.map(p => tube(p.closed ? [...p, p[0], p[1]] : p, hue('green')))); u.lamps.forEach(([a, b], i) => dot(a, b, 6, hue('gold'), (floor(t * 5) + i) % 3 ? 0.2 : 1, 18)); }); const beam = t > 3 && t < 13.6 ? min(1, (t - 3) * 2, (13.6 - t) * 2) : 0; if (beam) for (const s of [-1, 0, 1]) line(ux + s * 50, uy + 30, x + s * 90, y, 3, hue('green'), 0.35 * beam, 40); const d = smooth(3.4, 5.4, t) - smooth(11.6, 13.4, t); if (d > 0 && t < 13.4) { const py = lerp(uy + 60, y, d); at(x, py, 120, 120, 0, () => { show([tube(circle(0, -0.72, 0.17, 20, 0, TAU, 0.2), hue('green')), tube([0, -0.52, 0, -0.22], hue('green')), tube([-0.1, 0, 0, -0.22, 0.1, 0], hue('green')), tube(t > 6 && t < 11 ? [-0.2, -0.3, 0, -0.46, 0.22, -0.4] : [-0.18, -0.25, 0, -0.46, 0.18, -0.25], hue('green')), ring(-0.07, -0.72, 0.035, hue('gold')), ring(0.07, -0.72, 0.035, hue('gold'))]); }); if (t > 6.2 && t < 8.6) show(word('2 COFFEES PLEASE', x, y - 200, 30, hue('green'))); if (t > 9 && t < 11.4) show(word('TO GO', x, y - 200, 34, hue('green'))); if (t > 8.8) { at(x + 34, py - 62, 1, 1, 0, () => show([tube([-7, -10, -5, 10, 5, 10, 7, -10, -7, -10], hue('orange'))])); } } });
}

// ---------------------------------------------------------------- mouse
function mouseDown(x, y) {
  const g = signs.find(s => !s.busy && !s.hidden && abs(s.x - x) < s.w * s.s / 2 + 10 && abs(s.y - y) < s.h * s.s / 2 + 10);
  if (g) { g.to = g.to ? 0 : 1; g.back = g.to ? 0 : 6; g.stutter = 0.25; spark(x, y, 6); } else spark(x, y, 5, hue('teal'), 120);
}

// ---------------------------------------------------------------- director
const COMMON = { bill: 11, slip: 10, stutter: 6, prowl: 6, swim: 5, repair: 6, blackout: 4, wave: 5, quarrel: 6, wetnight: 5, walkers: 7, pour: 5, moth: 4, clocksign: 4, rodeo: 5, jackpot: 5, arrows: 4, juke: 5, swap: 4, tumble: 5, nextdoor: 4 };
const RARE = { dragon: 3, parade: 3, love: 3, visitor: 3 };
Object.assign(director, { common: COMMON, rare: RARE, run: { bill, slip, stutter, prowl, swim, repair, blackout, wave, quarrel, wetnight, walkers, pour, moth, clocksign, rodeo, jackpot, arrows, juke, swap, tumble, nextdoor, dragon, parade, love, visitor },
  fits: n => (W > 900 || !['quarrel', 'arrows'].includes(n)) && (n !== 'nextdoor' || sign('motel', 'hotel')),
  calm() { world.hushed = null; world.dark = 0; if (RAIN === 'off') rain.to = 0; for (const g of signs) { if (g.busy || g.hidden) free(g); g.busy = 0; for (const t of g.tubes) t.on = t.id === 'no' ? 0 : 1; } } });

// ---------------------------------------------------------------- frame
function resize() { VARS.set([FLOOR, 0, KIND, 0]); if (!sizeLines()) return; director.cur = null; director.name = ''; world.hushed = null; hang(); }
function update(dt) {
  begin(); world.t += dt; mouseEase(dt);
  for (const g of signs) { if (g.back > 0 && (g.back -= dt) <= 0) { g.to = 1; g.stutter = 0.3; } drawSign(g, dt); }
  direct(dt); drawStreet(dt);
  puffs = puffs.filter(p => (p.t += dt) < 2.4); for (const p of puffs) path(circle(p.x + sin(p.t * 4) * 6, p.y - p.t * 70, p.r, 14), 2.5, hue('white'), 0.7 * (1 - p.t / 2.4), 10);
}
const KIND = { brick: 0, blue: 1, tiles: 2, planks: 3 }[WALL] || 0;
function render() { VARS.set([FLOOR, rain.a, KIND, 0]); present(true, 230); }
const WALLS = `
  float kind = v[0].z, fl = v[0].x; vec3 c; float y = p.y;
  if (q.y < fl) {
    if (kind < 1.5) { vec2 b = vec2(p.x / 62.0, y / 25.0); float row = floor(b.y); b.x += mod(row, 2.0) * 0.5; vec2 id = vec2(floor(b.x), row), f = fract(b); float m = smoothstep(0.0, 0.05, min(f.x, 1.0 - f.x)) * smoothstep(0.0, 0.12, min(f.y, 1.0 - f.y));
      float n = h21(id), g = fbm(p * 0.09) * 0.5 + fbm(p * 0.4) * 0.5; vec3 br = mix(vec3(0.62, 0.3, 0.24), vec3(0.42, 0.2, 0.18), n); if (kind > 0.5) br = mix(vec3(0.3, 0.36, 0.5), vec3(0.2, 0.25, 0.38), n); if (n > 0.93) br *= 0.55; br *= 0.65 + 0.6 * g; float ed = smoothstep(0.0, 0.2, f.y) * 0.25 + 0.75; c = mix(vec3(0.2, 0.19, 0.2) * (0.6 + g * 0.5), br * ed, m); }
    else if (kind < 2.5) { vec2 b = p / 58.0, f = fract(b), id = floor(b); float m = smoothstep(0.0, 0.05, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))); float n = h21(id); c = mix(vec3(0.1), vec3(0.34, 0.42, 0.44) * (0.75 + 0.35 * n) * (0.8 + 0.3 * fbm(p * 0.05)) * (0.85 + 0.25 * f.x * (1.0 - f.y)), m); }
    else { float b = p.x / 74.0, id = floor(b), f = fract(b); float g = fbm(vec2(p.x * 0.16 + id * 9.0, y * 0.012 + h21(vec2(id, 2.0)) * 50.0)); c = vec3(0.4, 0.29, 0.21) * (0.35 + 0.95 * g) * (0.8 + 0.35 * h21(vec2(id, 7.0))) * smoothstep(0.0, 0.035, min(f, 1.0 - f)); }
    c *= 0.72 + 0.5 * fbm(p * 0.006 + 3.0); float st = smoothstep(0.55, 0.8, fbm(vec2(p.x * 0.03, y * 0.002 + 5.0))); c *= 1.0 - 0.35 * st; c *= 1.0 - 0.55 * smoothstep(fl - 0.05, fl, q.y);
  } else { float d = (q.y - fl) / (1.0 - fl); if (d < 0.1) { float jx = fract(p.x / 210.0); c = vec3(0.4, 0.4, 0.43) * (0.7 + 0.4 * fbm(p * 0.12)) * smoothstep(0.0, 0.02, min(jx, 1.0 - jx)) * (d < 0.06 ? 1.0 : 0.45); } else { float n = fbm(vec2(p.x * 0.02, d * 7.0)); float pud = smoothstep(0.35, 0.75, n); c = vec3(0.17, 0.17, 0.2) * (0.6 + 0.6 * vn(p * vec2(0.9, 1.7))); c = mix(c, vec3(0.05), pud); return vec3(c.r, c.g, 0.5 + 0.5 * pud); } }
  return c;`;
const LIGHT = `
  vec3 a = texture(baked, uv).rgb; float fl = v[0].x; vec2 g = vec2(uv.x, uv.y); vec3 amb = vec3(0.028, 0.03, 0.05);
  if (q.y < fl + (1.0 - fl) * 0.1) { vec3 l = texture(light, g).rgb; l += 0.5 * texture(light, g + vec2(0.012, 0.03)).rgb; return a * (amb + l * 1.5); }
  float d = (q.y - fl) / (1.0 - fl), pud = clamp((a.b - 0.5) * 2.0, 0.0, 1.0); vec3 al = vec3(a.r, a.g, a.g * 1.15);
  float rip = (vn(vec2(p.x * 0.05, d * 60.0 + time * (0.6 + 3.0 * v[0].y))) - 0.5) * (0.012 + 0.016 * v[0].y) + (vn(vec2(p.x * 0.35, d * 160.0)) - 0.5) * 0.006 * (1.0 - pud);
  float up = 1.0 - fl + (d * (1.0 - fl)) * 2.6; vec3 r = vec3(0.0); for (int i = -3; i <= 3; i++) { float f = float(i); r += texture(light, vec2(uv.x + rip + f * 0.0014, clamp(up + f * 0.028 * (0.4 + d), 0.0, 1.0))).rgb; } r /= 7.0;
  vec3 near = texture(light, vec2(uv.x, 1.0 - fl + 0.03)).rgb;
  return al * (amb * 1.3 + near * 0.8) + r * mix(0.6, 1.15, pud) * (1.0 - d * 0.4);`;
if (initLines(LIGHT, WALLS)) start();
