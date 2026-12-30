// ---------------------------------------------------------------- glowing lines (WebGL2)
// Everything is drawn in units: the screen is H = 1000 high and W wide. Each line is one instanced quad and the shader
// works out the distance to it, so lines and their glow are sharp at any size. Lines blend with MAX: joints don't flare.
let W = 1600, H = 1000, S = 1;                                  // S: device pixels per unit
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
canvas.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 1500));
const LMAX = 40000, LF = 10, LB = new Float32Array(LMAX * LF), TMAX = 60000, TB = new Float32Array(TMAX * 6);
let ln = 0, tn = 0, batches = [], M = null, GLOW = num('glow', 1, 0, 3), HOT = 0.55, FADE = 1;      // M: current transform, FADE: multiplies everything drawn
const U = {}; let progs = {}, vaoL, vaoT, vaoN, bufL, bufT, lightTex, lightFB, bakeTex, bakeFB, LW = 1, LH = 1;
const GLSL = `#version 300 es
precision highp float;
uniform vec2 res; uniform float px, time, glow, hot, bright; uniform vec4 v[6]; uniform sampler2D light, baked;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.3; a *= 0.5; } return s; }
`;
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, GLSL + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
  gl.linkProgram(p); const u = {}; for (const n of ['res', 'px', 'time', 'glow', 'hot', 'bright', 'v', 'light', 'baked', 'wide']) u[n] = gl.getUniformLocation(p, n);
  return { p, u };
}
const FULL = 'out vec2 uv; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0, 1); }';
// bg: body of "vec3 bg(vec2 p, vec2 q)", p in units from the top left, q = 0..1; bake: the same, drawn once per window size
function initLines(bg, bake) {
  if (!gl) { document.body.style.background = '#04060c'; return false; }
  progs.line = program(`layout(location=0) in vec4 s; layout(location=1) in vec2 wg; layout(location=2) in vec4 c; uniform float wide; out vec2 q; out vec4 col; flat out vec3 lw;
    void main() { vec2 d = s.zw - s.xy; float l = length(d); vec2 t = l > 0.0001 ? d / l : vec2(1, 0), n = vec2(-t.y, t.x); float g = wide > 0.0 ? wide : wg.y, r = wg.x + g + px;
      vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = vec2(mix(-r, l + r, k.x), mix(-r, r, k.y)); vec2 p = s.xy + t * q.x + n * q.y;
      col = c; lw = vec3(l, wg.x, g); gl_Position = vec4(p / res * 2.0 - 1.0, 0, 1); gl_Position.y *= -1.0; }`,
  `in vec2 q; in vec4 col; flat in vec3 lw; uniform float wide; out vec4 o;
    void main() { float d = length(vec2(max(0.0, max(-q.x, q.x - lw.x)), q.y)), w = max(lw.y, px * 0.55), thin = min(1.0, lw.y / (px * 0.55)); float h = max(0.0, 1.0 - max(0.0, d - w) / (lw.z + 0.001));
      if (wide > 0.0) { o = vec4(col.rgb * h * h * h * 0.2 * min(1.0, 0.03 + lw.x / 110.0) * min(1.0, 0.35 + lw.y * 0.25), 1); return; }
      float core = smoothstep(w + px * 0.6, w - px * 0.6, d) * thin; float m = max(col.r, max(col.g, col.b));
      o = vec4(mix(col.rgb, vec3(m), hot * core * col.a) * core + col.rgb * (h * h * h * 0.42 + h * h * h * h * h * h * 0.25) * glow * thin, 1); o.rgb *= bright; }`);
  progs.tri = program('layout(location=0) in vec2 s; layout(location=1) in vec4 c; out vec4 col; void main() { col = c; gl_Position = vec4(s / res * 2.0 - 1.0, 0, 1); gl_Position.y *= -1.0; }', 'in vec4 col; out vec4 o; void main() { o = vec4(col.rgb * bright, col.a); }');
  const page = body => program(FULL, `in vec2 uv; out vec4 o; vec3 bg(vec2 p, vec2 q) { ${body} } void main() { vec2 q = vec2(uv.x, 1.0 - uv.y); vec3 c = bg(q * res, q); o = vec4(c * bright + (h21(gl_FragCoord.xy * 0.731 + fract(time)) - 0.5) / 220.0, 1); }`);
  progs.bg = page(bg); if (bake) progs.bake = page(bake);
  vaoN = gl.createVertexArray();
  vaoL = gl.createVertexArray(); gl.bindVertexArray(vaoL); bufL = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufL); gl.bufferData(gl.ARRAY_BUFFER, LB.byteLength, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
  vaoT = gl.createVertexArray(); gl.bindVertexArray(vaoT); bufT = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufT); gl.bufferData(gl.ARRAY_BUFFER, TB.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
  return true;
}
function target(w, h) {
  const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return [t, f];
}
let VARS = new Float32Array(24);                                // v[0..5] in the background shader
function use(p) {
  gl.useProgram(p.p); const u = p.u; gl.uniform2f(u.res, W, H); gl.uniform1f(u.px, 1 / S); gl.uniform1f(u.time, world.t % 3600); gl.uniform1f(u.glow, GLOW); gl.uniform1f(u.hot, HOT); gl.uniform1f(u.bright, BRIGHT);
  if (u.v) gl.uniform4fv(u.v, VARS); if (u.light) gl.uniform1i(u.light, 0); if (u.baked) gl.uniform1i(u.baked, 1); if (u.wide) gl.uniform1f(u.wide, 0);
}
function sizeLines() {                                          // returns false when nothing changed
  if (!gl) return false;
  const dpr = window.devicePixelRatio || 1, w = max(1, round(innerWidth * dpr)), h = max(1, round(innerHeight * dpr));
  if (canvas.width === w && canvas.height === h && lightTex) return false;
  canvas.width = w; canvas.height = h; S = h / H; W = w / S;
  if (W < 620) { S = w / 620; W = 620; H = h / S; } else if (H !== 1000) { H = 1000; S = h / H; W = w / S; }        // very narrow windows
  for (const t of [lightTex, bakeTex]) if (t) gl.deleteTexture(t); for (const f of [lightFB, bakeFB]) if (f) gl.deleteFramebuffer(f);
  LW = max(8, round(w / 12)); LH = max(8, round(h / 12)); [lightTex, lightFB] = target(LW, LH);
  if (progs.bake) { [bakeTex, bakeFB] = target(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFB); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.bindVertexArray(vaoN); use(progs.bake); gl.uniform1f(progs.bake.u.bright, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  return true;
}
function begin() { ln = tn = 0; batches = []; M = null; FADE = 1; }
function batch(kind, at, n) { const b = batches[batches.length - 1]; if (b && b.kind === kind) b.n += n; else batches.push({ kind, at, n }); }
// c = [r, g, b], a = brightness, g = how far it glows
function line(x0, y0, x1, y1, w, c, a = 1, g = 14) {
  if (ln >= LMAX || (a *= FADE) <= 0.003) return;
  if (M) { const [m0, m1, m2, m3, m4, m5] = M, a0 = x0, a1 = x1; x0 = m0 * a0 + m2 * y0 + m4; y0 = m1 * a0 + m3 * y0 + m5; x1 = m0 * a1 + m2 * y1 + m4; y1 = m1 * a1 + m3 * y1 + m5; }
  const r = w + g; if ((x0 < -r && x1 < -r) || (x0 > W + r && x1 > W + r) || (y0 < -r && y1 < -r) || (y0 > H + r && y1 > H + r)) return;
  const i = ln * LF; LB[i] = x0; LB[i + 1] = y0; LB[i + 2] = x1; LB[i + 3] = y1; LB[i + 4] = w * 0.5; LB[i + 5] = g; LB[i + 6] = c[0] * a; LB[i + 7] = c[1] * a; LB[i + 8] = c[2] * a; LB[i + 9] = min(1, a);
  batch('l', ln++, 1);
}
const dot = (x, y, r, c, a = 1, g = 14) => line(x, y, x, y, r * 2, c, a, g);
function path(p, w, c, a = 1, g = 14, closed = false) { for (let i = 0; i + 3 < p.length; i += 2) line(p[i], p[i + 1], p[i + 2], p[i + 3], w, c, a, g); if (closed && p.length > 4) line(p[p.length - 2], p[p.length - 1], p[0], p[1], w, c, a, g); }
function tri(x0, y0, x1, y1, x2, y2, c, a = 1) {
  if (tn + 3 > TMAX) return; const A = a * (a < 1 ? FADE : 1);
  for (let [x, y] of [[x0, y0], [x1, y1], [x2, y2]]) { if (M) [x, y] = [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]; const i = tn++ * 6; TB[i] = x; TB[i + 1] = y; TB[i + 2] = c[0]; TB[i + 3] = c[1]; TB[i + 4] = c[2]; TB[i + 5] = A; }
  batch('t', tn - 3, 3);
}
function fill(p, c, a = 1) { for (let i = 2; i + 3 < p.length; i += 2) tri(p[0], p[1], p[i], p[i + 1], p[i + 2], p[i + 3], c, a); }     // a fan: convex shapes, or shapes that see all of themselves from p[0]
const box = (x, y, w, h, c, a = 1) => fill([x, y, x + w, y, x + w, y + h, x, y + h], c, a);
function at(x, y, sx, sy, rot, fn) {                            // draws fn moved, scaled and turned
  const o = M, k = cos(rot), q = sin(rot), n = [k * sx, q * sx, -q * sy, k * sy, x, y];
  M = o ? [o[0] * n[0] + o[2] * n[1], o[1] * n[0] + o[3] * n[1], o[0] * n[2] + o[2] * n[3], o[1] * n[2] + o[3] * n[3], o[0] * x + o[2] * y + o[4], o[1] * x + o[3] * y + o[5]] : n; fn(); M = o;
}
function circle(x, y, r, n = 0, a0 = 0, a1 = TAU, ry = r) { n = n || max(10, min(90, ceil(sqrt(r) * 4 * abs(a1 - a0) / TAU))); const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push(x + cos(a) * r, y + sin(a) * ry); } return p; }
const length = p => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };
function trim(p, a, b) {                                        // the part of a path between fractions a and b of its length
  const L = length(p), A = a * L, B = b * L, o = []; if (B <= A) return o; let l = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const d = hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), k0 = clamp((A - l) / (d || 1)), k1 = clamp((B - l) / (d || 1)); 
    if (l + d >= A && l <= B) { if (!o.length) o.push(lerp(p[i], p[i + 2], k0), lerp(p[i + 1], p[i + 3], k0)); o.push(lerp(p[i], p[i + 2], k1), lerp(p[i + 1], p[i + 3], k1)); }
    l += d;
  }
  return o;
}
function along(p, k) { let l = clamp(k) * length(p); for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], d = hypot(dx, dy); if (l <= d || i + 5 >= p.length) { const q = d ? min(1, l / d) : 0; return [p[i] + dx * q, p[i + 1] + dy * q, atan2(dy, dx)]; } l -= d; } return [p[0], p[1], 0]; }
function soften(p, n = 2, closed = false) {                     // rounds the corners
  for (; n > 0; n--) { const o = [], N = p.length / 2; if (!closed) o.push(p[0], p[1]); for (let i = 0; i < (closed ? N : N - 1); i++) { const j = (i + 1) % N, x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[j * 2], y1 = p[j * 2 + 1]; if (closed || i > 0) o.push(lerp(x0, x1, 0.25), lerp(y0, y1, 0.25)); if (closed || i < N - 2) o.push(lerp(x0, x1, 0.75), lerp(y0, y1, 0.75)); } if (!closed) o.push(p[p.length - 2], p[p.length - 1]); p = o; }
  if (closed) p = [...p, p[0], p[1]]; return p;
}
function present(withLight = false, wide = 150) {
  if (!gl) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, bufL); gl.bufferSubData(gl.ARRAY_BUFFER, 0, LB, 0, ln * LF); gl.bindBuffer(gl.ARRAY_BUFFER, bufT); if (tn) gl.bufferSubData(gl.ARRAY_BUFFER, 0, TB, 0, tn * 6);
  const lines = (from, n) => { gl.bindVertexArray(vaoL); gl.bindBuffer(gl.ARRAY_BUFFER, bufL); const o = from * LF * 4, st = LF * 4; gl.vertexAttribPointer(0, 4, gl.FLOAT, false, st, o); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, st, o + 16); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, st, o + 24); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };
  if (withLight) {                                              // the light the lines throw on what is behind them, small and soft
    gl.bindFramebuffer(gl.FRAMEBUFFER, lightFB); gl.viewport(0, 0, LW, LH); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
    use(progs.line); gl.uniform1f(progs.line.u.wide, wide); if (ln) lines(0, ln); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bakeTex || null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lightTex);
  gl.bindVertexArray(vaoN); use(progs.bg); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
  for (const b of batches) {
    if (b.kind === 'l') { use(progs.line); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); lines(b.at, b.n); }
    else { use(progs.tri); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vaoT); gl.drawArrays(gl.TRIANGLES, b.at, b.n); }
  }
}

// ---------------------------------------------------------------- an alphabet made of strokes (pairs of x 0..4, y 0..6)
const STROKES = { A: '0602204246 0444', B: '00063645443303 0030414233', C: '4130100105163645', D: '00062645412000', E: '40000646 0333', F: '400006 0333', G: '41301001051636454323', H: '0006 4046 0343', I: '2026', J: '4045361605', K: '0006 400346', L: '000646', M: '0600234046', N: '06004640', O: '100105163645413010', P: '06003041423303', Q: '100105163645413010 2446', R: '06003041423303 1346', S: '413010010213334445361605', T: '0040 2026', U: '000516364540', V: '002640', W: '0016233640', X: '0046 4006', Y: '002340 2326', Z: '00400646',
  0: '100105163645413010', 1: '112026', 2: '01103041420646', 3: '0110304142334445361605 1333', 4: '36300444', 5: '400003334445361605', 6: '4130100105163645443303', 7: '004016', 8: '103041423344453616050413020110 1333', 9: '0516364541301001021343',
  '.': '2626', ',': '2617', '!': '2024 2626', '?': '01103041422324 2626', "'": '2021', '-': '1333', ':': '2222 2525', '/': '0640', '&': '4611203104051644', '+': '1333 2224', '=': '1232 1434', '(': '30212536', ')': '10212516', '*': '2125 1234 1432', '#': '1016 3036 0242 0444', '%': '0640 0111 3545', '<': '311335', '>': '113315', '"': '1011 3031', '_': '0646', '\u00b0': '1020211110', '$': '413010010213334445361605 2026', '\u2665': '2603011021304143 26'.replace(' ', ''), '@': '342313143443413010010516364 5'.replace(' ', '') };
const FONT = {}; for (const k in STROKES) { const st = STROKES[k].split(' ').map(s => [...s].map(Number)); let a = 9, b = 0; for (const s of st) for (let i = 0; i < s.length; i += 2) { a = min(a, s[i]); b = max(b, s[i]); } FONT[k] = { st: st.map(s => s.map((v, i) => i % 2 ? v / 6 : (v - a) / 6)), w: (b - a) / 6 }; }
const letters = s => [...String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u00df/g, 'ss').toUpperCase()];
const wide = s => { let x = 0; for (const c of letters(s)) x += (FONT[c] ? FONT[c].w : 0.33) + 0.26; return max(0, x - 0.26); };       // width of a text of size 1
// Strokes of a text as paths; y is the top. align 0 left, 0.5 centre, 1 right.
function lettering(s, x, y, size, align = 0.5, round = 0) {
  const out = []; let cx = x - wide(s) * size * align, i = 0;
  for (const c of letters(s)) { const g = FONT[c]; if (g) for (const st of g.st) { let p = st.map((v, k) => k % 2 ? y + v * size : cx + v * size); if (round && p.length > 4) p = soften(p, round, p[0] === p[p.length - 2] && p[1] === p[p.length - 1] && !!(p.length -= 2)); p.ch = i; out.push(p); } cx += ((g ? g.w : 0.33) + 0.26) * size; i++; }
  return out;
}
function text(s, x, y, size, w, c, a = 1, align = 0.5, g = 12) { for (const p of lettering(s, x, y, size, align)) path(p, w, c, a, g); }
function wrap(s, most) { const out = ['']; for (const w of String(s).split(/\s+/)) { const l = out[out.length - 1]; if (l && (l + ' ' + w).length > most) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; } return out; }
const fit = (s, size, room) => min(size, room / max(0.5, wide(s)));                 // text size that fits in `room`
