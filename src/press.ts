import { EDITION, renderPlate } from './sheets';

const N = EDITION.length;
const STEP = 1.8; // viewport heights of scroll per print
const q = new URLSearchParams(location.search);
const fixedP = q.has('p') ? parseFloat(q.get('p')!) : null;
const fixedLamp = q.get('m')?.split(',').map(Number);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = document.getElementById('press') as HTMLCanvasElement;
const run = document.getElementById('run')!;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false })!;
if (!gl) throw new Error('webgl2 unavailable');
// a lost GPU context comes back as a fresh page rather than a frozen one
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());

// ---------------------------------------------------------------- shaders
const VS = `#version 300 es
in vec2 p;
uniform vec2 uRes, uCenter, uHalf;
uniform float uAngle;
out vec2 vLocal; out vec2 vWorld;
void main(){
  vLocal = p * uHalf;
  float c = cos(uAngle), s = sin(uAngle);
  vec2 w = uCenter + vec2(c*vLocal.x - s*vLocal.y, s*vLocal.x + c*vLocal.y);
  vWorld = w;
  vec2 clip = w / uRes * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0., 1.);
}`;

const COMMON = `#version 300 es
precision highp float;
in vec2 vLocal; in vec2 vWorld; out vec4 o;
uniform vec2 uRes, uHalf, uLamp;
uniform float uLampH, uAngle;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+1.),f.x), f.y); }
float lampFall(vec2 w){ float R = 0.62*max(uRes.x,uRes.y); vec2 d = (w-uLamp)/R; return 1.0/(1.0+dot(d,d)*2.2); }
vec3 lampDir(vec2 w){ return normalize(vec3(uLamp - w, uLampH)); }
vec2 toWorld(vec2 v){ float c=cos(uAngle), s=sin(uAngle); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p)-b; return length(max(d,0.)) + min(max(d.x,d.y),0.); }
`;

const FS_TABLE = COMMON + `
void main(){
  float f = lampFall(vWorld);
  float n = noise(vWorld*0.9)*0.5 + noise(vWorld*0.13)*0.35 + noise(vWorld*0.02)*0.15;
  vec3 base = vec3(0.090,0.085,0.078) * (0.9 + 0.12*n);
  vec3 col = base + vec3(0.150,0.130,0.100) * f * f;
  vec2 uv = vWorld/uRes - 0.5;
  col *= 1.0 - dot(uv,uv)*0.55;
  o = vec4(col, 1.0);
}`;

const FS_SHADOW = COMMON + `
uniform vec2 uBox, uOff; uniform float uLift, uRound;
void main(){
  vec2 pl = vLocal;
  float d1 = sdBox(pl - uOff*0.35, uBox);
  float d2 = sdBox(pl - uOff, uBox);
  float b1 = 1.2 + uLift*10.0;
  float b2 = 10.0 + uLift*46.0;
  float a1 = (1.0 - smoothstep(-b1, b1, d1)) * (0.55 - uLift*0.25);
  float a2 = (1.0 - smoothstep(-b2*0.6, b2, d2)) * (0.32 + uLift*0.2);
  float a = 1.0 - (1.0-a1)*(1.0-a2);
  o = vec4(0.0, 0.0, 0.0, a * uRound);
}`;

const FS_SHEET = COMMON + `
uniform sampler2D uTex;
uniform vec2 uBox;            // half size of the sheet (css px)
uniform vec3 uStock, uInk1, uInk2;
uniform vec2 uMode;           // per ink: 0 transparent, 1 opaque, 2 metallic
uniform vec2 uPrinted;        // per ink: contact line in sheet uv.y; ink exists above it
uniform float uTexScale, uSeed, uBlind;
uniform vec4 uDimple;      // centre (sheet px from centre) and half size of the area under load
uniform float uDimpleD;    // how far the paper gives under the load (0 = flat)
float cover(vec2 uv, float lod, int ch){ vec4 t = textureLod(uTex, uv, lod); return ch==0 ? t.r : ch==1 ? t.g : t.b; }
void main(){
  vec2 uv = vLocal/(2.0*uBox) + 0.5;
  float e = min(uBox.x-abs(vLocal.x), uBox.y-abs(vLocal.y));
  float alpha = clamp(e + 0.5, 0.0, 1.0);
  vec2 g = (uv*2.0*uBox) + uSeed*311.0;   // per-sheet paper texture coords
  vec4 m = texture(uTex, uv);
  float on1 = step(uv.y, uPrinted.x), on2 = step(uv.y, uPrinted.y);
  float a1 = m.r*on1, a2 = m.g*on2;
  // relief: the forme bites into the paper wherever it pressed (inked or blind)
  float lod = log2(uTexScale) + 0.9;
  vec2 dx = vec2(1.1/(2.0*uBox.x), 0.0), dy = vec2(0.0, 1.1/(2.0*uBox.y));
  #define D(o) (uDimpleD > 0.0 ? uDimpleD * (1.0 - smoothstep(-40.0, 70.0, sdBox((uv + o - 0.5) * 2.0 * uBox - uDimple.xy, uDimple.zw))) : 0.0)
  #define H(o) (-D(o) - (textureLod(uTex, uv+o, lod).r*on1 + textureLod(uTex, uv+o, lod).g*on2*0.8 + textureLod(uTex, uv+o, lod).b*uBlind*1.75))
  float hx = H(dx) - H(-dx);
  float hy = H(dy) - H(-dy);
  // paper tooth
  float t1 = noise(g*vec2(0.9,0.35)), t2 = noise(g*0.45+7.0);
  float fx = noise(g*0.6+vec2(0.7,0.)) - noise(g*0.6-vec2(0.7,0.));
  float fy = noise(g*0.6+vec2(0.,0.7)) - noise(g*0.6-vec2(0.,0.7));
  vec3 nl = normalize(vec3(-hx*1.5 - fx*0.06, -hy*1.5 - fy*0.06, 1.0));
  vec3 n = vec3(toWorld(nl.xy), nl.z);
  vec3 L = lampDir(vWorld);
  float fall = lampFall(vWorld);
  float lz = L.z;
  float diff = max(dot(n, L), 0.0);
  float shade = 0.80 + 0.34*fall*lz + clamp(1.1*(diff - lz)*(0.35 + fall), -0.32, 0.3);
  // stock
  float mott = noise(g*0.012)*0.6 + noise(g*0.04)*0.4;
  vec3 col = uStock * (0.97 + 0.04*t1*t2 + 0.03*mott);
  // inks
  float dens = 0.9 + 0.035*(noise(g*0.05) + noise(g*vec2(0.11,0.07)+5.0) - 1.0) + 0.05*mott;
  float metal = 0.0;
  if (uMode.x < 0.5) col *= mix(vec3(1.0), uInk1, a1*dens); else col = mix(col, uInk1, a1*min(1.0, dens+0.08));
  if (uMode.y < 0.5) col *= mix(vec3(1.0), uInk2, a2*dens); else col = mix(col, uInk2, a2*min(1.0, dens+0.08));
  if (uMode.x > 1.5) metal += a1;
  if (uMode.y > 1.5) metal += a2;
  col *= shade;
  // metallic inks: dull until the light finds them
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 Hh = normalize(L + V);
  float spark = noise(g*1.7)*0.5 + noise(g*0.33)*0.5;
  vec3 nm = normalize(n + vec3((spark-0.5)*0.35, (noise(g*1.7+3.0)-0.5)*0.35, 0.0));
  float sp = pow(max(dot(nm, Hh), 0.0), 18.0) * fall;
  col = mix(col, col*0.62, metal*0.5) + metal * sp * vec3(1.05, 1.0, 0.92) * 0.85;
  // wet ink just behind each roller: a fading sheen
  float w1 = a1 * on1 * exp(-(uPrinted.x - uv.y)*9.0) * step(uPrinted.x, 1.2);
  float w2 = a2 * on2 * exp(-(uPrinted.y - uv.y)*9.0) * step(uPrinted.y, 1.2);
  col += (w1 + w2) * pow(max(dot(n, Hh), 0.0), 6.0) * 0.16;
  // paper edge: a hairline of thickness catching light
  col *= mix(0.86, 1.0, smoothstep(0.0, 1.5, e));
  col += smoothstep(1.6, 0.4, e) * 0.04 * fall;
  o = vec4(col, alpha);
}`;

const FS_ROLLER = COMMON + `
uniform vec3 uInk; uniform float uSpin, uSheetHalfX;
void main(){
  float s = clamp(vLocal.y / uHalf.y, -1.0, 1.0);
  float steel = step(uSheetHalfX, abs(vLocal.x));
  vec3 nl = vec3(0.0, s, sqrt(max(0.0, 1.0 - s*s)));
  vec3 n = vec3(toWorld(nl.xy), nl.z);
  vec3 L = lampDir(vWorld);
  float fall = lampFall(vWorld);
  float diff = max(dot(n, L), 0.0);
  vec3 Hh = normalize(L + vec3(0,0,1));
  float film = noise(vec2(vLocal.x*0.08, (asin(s)*uHalf.y + uSpin)*0.35));
  float ridge = noise(vec2(vLocal.x*0.35, (asin(s)*uHalf.y + uSpin)*1.4));
  vec3 base = mix(uInk * (0.86 + 0.2*film + 0.06*ridge), vec3(0.40, 0.40, 0.42), steel);
  float spec = steel > 0.5 ? pow(max(dot(n,Hh),0.0), 60.0) * 0.8 : pow(max(dot(n,Hh),0.0), 10.0) * 0.12 * (0.6 + 0.8*ridge);
  vec3 col = base * (0.3 + 0.8*diff*(0.55+fall)) + spec * (0.5+fall);
  float edgeY = smoothstep(1.0, 0.92, abs(vLocal.y/uHalf.y));
  float edgeX = clamp(uHalf.x - abs(vLocal.x) + 0.5, 0.0, 1.0);
  o = vec4(col, edgeY*edgeX);
}`;

function program(fs: string) {
  const mk = (t: number, src: string) => {
    const s = gl.createShader(t)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(pr, 0, 'p');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link');
  const cache = new Map<string, WebGLUniformLocation | null>();
  const u = (n: string) => {
    if (!cache.has(n)) cache.set(n, gl.getUniformLocation(pr, n));
    return cache.get(n)!;
  };
  return { pr, u };
}
const P = { table: program(FS_TABLE), shadow: program(FS_SHADOW), sheet: program(FS_SHEET), roller: program(FS_ROLLER) };
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

type Prog = ReturnType<typeof program>;
function use(pg: Prog, cx: number, cy: number, hx: number, hy: number, angle: number) {
  gl.useProgram(pg.pr);
  gl.uniform2f(pg.u('uRes'), W, H);
  gl.uniform2f(pg.u('uCenter'), cx, cy);
  gl.uniform2f(pg.u('uHalf'), hx, hy);
  gl.uniform1f(pg.u('uAngle'), angle);
  gl.uniform2f(pg.u('uLamp'), lamp.x, lamp.y);
  gl.uniform1f(pg.u('uLampH'), lampH);
}
const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 6);

// ---------------------------------------------------------------- layout
let W = 0, H = 0, dpr = 1, texScale = 1;
let SW = 0, SH = 0; // sheet size
const REST = [
  { a: -0.006, x: -0.004, y: 0.005 },
  { a: 0.014, x: 0.007, y: -0.004 },
  { a: -0.017, x: -0.006, y: 0.002 },
  { a: 0.009, x: 0.004, y: 0.007 },
  { a: -0.012, x: -0.007, y: -0.005 },
  { a: 0.004, x: 0.002, y: 0.003 },
];
function rest(k: number) {
  const r = REST[((k % REST.length) + REST.length) % REST.length];
  return { x: W / 2 + r.x * W, y: H / 2 + r.y * H, a: r.a };
}

const plate = document.createElement('canvas');
const pc = plate.getContext('2d')!;
const textures = new Map<number, WebGLTexture>();
const formes = new Map<number, { x0: number; y0: number; x1: number; y1: number } | null>();
function tex(k: number) {
  let t = textures.get(k);
  if (t) return t;
  plate.width = Math.round(SW * texScale);
  plate.height = Math.round(SH * texScale);
  pc.setTransform(1, 0, 0, 1, 0, 0);
  pc.fillStyle = '#000';
  pc.fillRect(0, 0, plate.width, plate.height);
  pc.setTransform(texScale, 0, 0, texScale, 0, 0);
  formes.set(k, renderPlate(pc, k, SW, SH));
  t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plate);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  textures.set(k, t);
  return t;
}
function evict(top: number) {
  const keep = (k: number) => (k >= top - 5 && k <= top + 1) || flying.some((f) => f.k === k);
  for (const [k, t] of textures) if (!keep(k)) { gl.deleteTexture(t); textures.delete(k); }
}

let MX = 0, MY = 0;
function resize() {
  const nd = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  if (w === W && h === H && nd === dpr) return;
  W = w; H = h; dpr = nd;
  texScale = Math.min(dpr, 1.75);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const portrait = W / H < 0.85;
  MX = portrait ? Math.max(14, W * 0.04) : Math.max(28, W * 0.042);
  MY = portrait ? Math.max(16, H * 0.026) : Math.max(28, H * 0.065);
  SW = Math.round(W - 2 * MX);
  SH = Math.round(H - 2 * MY);
  run.style.height = `${(1 + (N - 1) * STEP) * H}px`;
  for (const t of textures.values()) gl.deleteTexture(t);
  textures.clear();
  lampH = Math.min(W, H) * 0.42;
  bodyFor = NaN;
}

// ---------------------------------------------------------------- lamp, drag, throw
let lampH = 300;
const lamp = { x: 0, y: 0, tx: 0, ty: 0, set: false };
const body = { x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, lift: 0, vl: 0, grabbed: false, gx: 0, gy: 0, ax: 0, ay: 0, t: 0, id: -1 };
type Flyer = { k: number; x: number; y: number; a: number; vx: number; vy: number; va: number; lift: number };
const flying: Flyer[] = [];
let bodyFor = NaN; // which print the body currently is
let top = -1; // index of the print on top of the pile (-1: empty bed)
let draggable = false;
let intro = 0;
let p = 0; // smoothed scroll position, in prints

function aim(x: number, y: number) {
  lamp.tx = x; lamp.ty = y;
  if (!lamp.set) { lamp.x = x; lamp.y = y; lamp.set = true; }
}
function overTop(x: number, y: number) {
  if (!draggable) return false;
  const dx = x - body.x, dy = y - body.y;
  const c = Math.cos(-body.a), s = Math.sin(-body.a);
  const lx = c * dx - s * dy, ly = s * dx + c * dy;
  return Math.abs(lx) < SW / 2 && Math.abs(ly) < SH / 2;
}
canvas.addEventListener('pointerdown', (e) => {
  aim(e.clientX, e.clientY);
  lastInput = performance.now();
  if (!overTop(e.clientX, e.clientY)) return;
  body.grabbed = true;
  body.id = e.pointerId;
  body.gx = e.clientX; body.gy = e.clientY;
  body.ax = body.x - e.clientX; body.ay = body.y - e.clientY;
  body.vx = body.vy = body.va = 0;
  body.t = e.timeStamp;
  trail.length = 0;
  trail.push({ x: body.x, y: body.y, a: body.a, t: e.timeStamp });
  canvas.setPointerCapture(e.pointerId);
  canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointermove', (e) => {
  aim(e.clientX, e.clientY);
  if (!body.grabbed || e.pointerId !== body.id) {
    canvas.style.cursor = overTop(e.clientX, e.clientY) ? 'grab' : 'default';
    return;
  }
  for (const ev of e.getCoalescedEvents?.() ?? [e]) towTo(ev.clientX, ev.clientY, ev.timeStamp);
});
// The sheet is towed by the grab point; friction at its middle makes it swing behind the hand.
function towTo(px: number, py: number, ts: number) {
  const dx = px - body.gx, dy = py - body.gy;
  if (!dx && !dy) return;
  const R0 = SW * 0.12;
  const cross = body.ax * dy - body.ay * dx;
  const dA = -cross / (body.ax * body.ax + body.ay * body.ay + R0 * R0) * 0.9;
  const c = Math.cos(dA), s = Math.sin(dA);
  const ax = c * body.ax - s * body.ay, ay = s * body.ax + c * body.ay;
  body.ax = ax; body.ay = ay;
  const nx = px + ax, ny = py + ay;
  const dt = Math.max(1, ts - body.t) / 1000;
  const k = Math.min(1, dt / 0.03);
  body.vx += ((nx - body.x) / dt - body.vx) * k;
  body.vy += ((ny - body.y) / dt - body.vy) * k;
  body.va += (dA / dt - body.va) * k;
  body.x = nx; body.y = ny; body.a += dA;
  body.gx = px; body.gy = py; body.t = ts;
  trail.push({ x: nx, y: ny, a: body.a, t: ts });
  while (trail.length > 2 && ts - trail[0].t > 90) trail.shift();
}
// release velocity: measured over the last ~80 ms of the hand, not smoothed from rest
const trail: { x: number; y: number; a: number; t: number }[] = [];
function release(e?: Event) {
  if (!body.grabbed) return;
  body.grabbed = false;
  canvas.style.cursor = 'grab';
  const now = performance.now();
  if (now - body.t > 90 || trail.length < 2) { body.vx = body.vy = body.va = 0; }
  else {
    const a = trail[0], b = trail[trail.length - 1];
    const span = Math.max(8, b.t - a.t) / 1000;
    body.vx = (b.x - a.x) / span; body.vy = (b.y - a.y) / span; body.va = (b.a - a.a) / span;
  }
  // a cancelled pointer means the browser took the gesture (a scroll): the sheet just settles back
  if (e?.type === 'pointercancel') { body.vx = body.vy = body.va = 0; return; }
  // dismiss on distance or on a deliberate throw; the bottom print stays on the bed
  if (top < 1) return;
  const r = rest(top);
  const dx = body.x - r.x, dy = body.y - r.y;
  const dist = Math.hypot(dx, dy);
  const sp = Math.hypot(body.vx, body.vy);
  const away = dx * body.vx + dy * body.vy >= 0;
  const far = dist > Math.min(SW, SH) * 0.45;
  const fling = sp > 750 && (away || dist < 30);
  if (far || fling) throwTop(dist, sp);
}
function throwTop(dist: number, sp: number) {
  const r = rest(top);
  let ux = sp > 150 ? body.vx / sp : (body.x - r.x) / Math.max(1, dist);
  let uy = sp > 150 ? body.vy / sp : (body.y - r.y) / Math.max(1, dist);
  const speed = Math.max(sp, 1700);
  flying.push({ k: top, x: body.x, y: body.y, a: body.a, vx: ux * speed, vy: uy * speed, va: body.va * 0.8 + (ux >= 0 ? 1 : -1) * 0.6, lift: Math.max(0.5, body.lift) });
  // the pile is the place in the edition: one print fewer, and the press is ready to pull it again
  const pe = top - 1;
  const sp2 = pe + (1 - intro);
  p = sp2;
  scrollTo({ top: sp2 * H * STEP, behavior: 'instant' as ScrollBehavior });
  lastInput = performance.now();
  bodyFor = NaN;
}
canvas.addEventListener('pointerup', (e) => release(e));
canvas.addEventListener('pointercancel', (e) => release(e));
addEventListener('blur', () => release());
let lastInput = performance.now();
addEventListener('scroll', () => { lastInput = performance.now(); }, { passive: true });

// ---------------------------------------------------------------- drawing
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const outQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const inOut = (t: number) => t * t * (3 - 2 * t);

// Shadow quads are sized from the blur and offset they actually draw, so no shadow is ever clipped.
function shadowQuad(cx: number, cy: number, a: number, hx: number, hy: number, lift: number, ox: number, oy: number, alpha: number) {
  const reach = 10 + lift * 46 + Math.max(Math.abs(ox), Math.abs(oy)) + 8;
  const c = Math.cos(-a), s = Math.sin(-a);
  use(P.shadow, cx, cy, hx + reach, hy + reach, a);
  gl.uniform2f(P.shadow.u('uBox'), hx, hy);
  gl.uniform2f(P.shadow.u('uOff'), c * ox - s * oy, s * ox + c * oy);
  gl.uniform1f(P.shadow.u('uLift'), lift);
  gl.uniform1f(P.shadow.u('uRound'), alpha);
  quad();
}
function drawShadow(cx: number, cy: number, a: number, lift: number, alpha = 1, grow = 1) {
  shadowQuad(cx, cy, a, (SW / 2) * grow, (SH / 2) * grow, lift, 3 + lift * 26, 6 + lift * 44, alpha);
}
function drawSheet(k: number, cx: number, cy: number, a: number, scale: number, pr1: number, pr2: number, blind: number, give = 0) {
  const spec = EDITION[k];
  use(P.sheet, cx, cy, (SW / 2) * scale + 1, (SH / 2) * scale + 1, a);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex(k));
  gl.uniform1i(P.sheet.u('uTex'), 0);
  gl.uniform2f(P.sheet.u('uBox'), (SW / 2) * scale, (SH / 2) * scale);
  gl.uniform3fv(P.sheet.u('uStock'), spec.stock);
  gl.uniform3fv(P.sheet.u('uInk1'), spec.inks[0].color);
  gl.uniform3fv(P.sheet.u('uInk2'), spec.inks[1].color);
  gl.uniform2f(P.sheet.u('uMode'), spec.inks[0].mode, spec.inks[1].mode);
  gl.uniform2f(P.sheet.u('uPrinted'), pr1, pr2);
  gl.uniform1f(P.sheet.u('uBlind'), blind);
  gl.uniform1f(P.sheet.u('uTexScale'), texScale);
  gl.uniform1f(P.sheet.u('uSeed'), k + 1);
  gl.uniform1f(P.sheet.u('uDimpleD'), give);
  if (give > 0) {
    const fb = formes.get(k);
    if (fb) gl.uniform4f(P.sheet.u('uDimple'), (fb.x0 + fb.x1) / 2 - SW / 2, (fb.y0 + fb.y1) / 2 - SH / 2, (fb.x1 - fb.x0) / 2, (fb.y1 - fb.y0) / 2);
  }
  quad();
}
// a finished print on the pile
const drawDone = (k: number, x: number, y: number, a: number, scale = 1) => drawSheet(k, x, y, a, scale, 2, 2, 1);

// an inked roller crossing the sheet; its contact line is at sheet-uv y = c
function drawRoller(cx: number, cy: number, a: number, c: number, ink: [number, number, number]) {
  const thick = Math.max(14, Math.min(34, SH * 0.04));
  const ly = (c - 0.5) * SH;
  const ca = Math.cos(a), sa = Math.sin(a);
  const rx = cx - sa * ly, ry = cy + ca * ly;
  shadowQuad(rx - sa * thick * 0.8, ry + ca * thick * 0.8, a, SW / 2 + SW * 0.03, thick * 0.6, 0.35, 0, 0, 0.9);
  use(P.roller, rx, ry, SW / 2 + SW * 0.035, thick, a);
  gl.uniform3fv(P.roller.u('uInk'), ink);
  gl.uniform1f(P.roller.u('uSpin'), c * SH);
  gl.uniform1f(P.roller.u('uSheetHalfX'), SW / 2 + 2);
  quad();
}
// ---------------------------------------------------------------- frame
let last = performance.now();
let introStart = -1;
function frame(now: number) {
  resize();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!lamp.set) {
    lamp.x = lamp.tx = fixedLamp ? fixedLamp[0] * W : W * 0.4;
    lamp.y = lamp.ty = fixedLamp ? fixedLamp[1] * H : H * 0.3;
  }
  lamp.x += (lamp.tx - lamp.x) * (1 - Math.exp(-dt * 18));
  lamp.y += (lamp.ty - lamp.y) * (1 - Math.exp(-dt * 18));

  // on arrival the press pulls the first print by itself, then hands the press to the scroll
  if (introStart < 0) introStart = now;
  intro = fixedP !== null || reduce ? 1 : clamp01((now - introStart - 500) / 3600);
  const target = scrollY / (H * STEP);
  p += (target - p) * (reduce ? 1 : 1 - Math.exp(-dt * 10));
  if (Math.abs(target - p) < 1e-4) p = target;
  const pe = Math.min(N - 1, Math.max(-1, fixedP ?? p - (1 - intro)));
  let i = Math.floor(pe);
  let t = pe - i;
  if (i >= N - 1) { i = N - 1; t = 0; }
  if (reduce) t = t > 0.5 ? 0.999 : 0;
  const j = i + 1;
  const spec = j < N ? EDITION[j] : null;
  // the press cycle for the incoming print: hold · feed · its passes, each one a visible act
  // Each step of scroll: the last print rests (0-0.14), the next is fed (0.14-0.34), its passes run
  // (0.36-0.84), and it rests on the pile (to 1.0). Scroll drives all of it directly; nothing auto-completes.
  const feed = clamp01((t - 0.14) / 0.2);
  const n = spec ? spec.passes.length : 1;
  const seg = 0.48 / n;
  const pass = (k: number) => clamp01((t - 0.36 - k * seg) / (seg * 0.9));
  // once its last pass is done, the new print is simply the top of the pile
  const landed = spec !== null && t >= 0.36 + (n - 0.1) * seg;
  const busy = !landed && t > 0.14;
  top = landed ? j : i;
  evict(top);

  if (bodyFor !== top) {
    if (body.grabbed) release();
    if (top >= 0) {
      const r = rest(top);
      Object.assign(body, { x: r.x, y: r.y, a: r.a, vx: 0, vy: 0, va: 0, lift: 0, vl: 0 });
    }
    bodyFor = top;
  }
  // any print that is lying still on top of the pile is yours to pick up
  draggable = top >= 0 && !busy && intro >= 1;
  if (!draggable && body.grabbed) release();
  if (top >= 0) {
    const r = rest(top);
    if (!body.grabbed) {
      const k = 120, c = 2 * 0.72 * Math.sqrt(k);
      body.vx += (-k * (body.x - r.x) - c * body.vx) * dt;
      body.vy += (-k * (body.y - r.y) - c * body.vy) * dt;
      body.va += (-k * (body.a - r.a) - c * body.va) * dt;
      body.x += body.vx * dt; body.y += body.vy * dt; body.a += body.va * dt;
    }
    const lk = 700, lc = 2 * 0.85 * Math.sqrt(lk);
    body.vl += (-lk * (body.lift - (body.grabbed ? 1 : 0)) - lc * body.vl) * dt;
    body.lift += body.vl * dt;
  }
  for (const f of flying) {
    f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt;
    const drag = Math.exp(-dt * 0.9);
    f.vx *= drag; f.vy *= drag; f.va *= Math.exp(-dt * 1.4);
    f.lift += (0.55 - f.lift) * (1 - Math.exp(-dt * 6));
  }
  const R = Math.hypot(SW, SH) / 2;
  for (let q = flying.length - 1; q >= 0; q--) {
    const f = flying[q];
    if (f.x < -R || f.x > W + R || f.y < -R || f.y > H + R || Math.hypot(f.vx, f.vy) < 40) flying.splice(q, 1);
  }

  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  use(P.table, W / 2, H / 2, W / 2, H / 2, 0);
  quad();

  // the pile: earlier prints, motionless
  const lo = Math.max(0, top - 4);
  for (let k = lo; k < top; k++) {
    const r = rest(k);
    drawShadow(r.x, r.y, r.a, 0, k === lo ? 1 : 0.55);
    drawDone(k, r.x, r.y, r.a);
  }
  if (top >= 0) {
    const L = Math.max(0, body.lift);
    drawShadow(body.x, body.y, body.a, L);
    drawDone(top, body.x, body.y, body.a, 1 + L * 0.012);
  }
  for (const f of flying) {
    drawShadow(f.x, f.y, f.a, f.lift);
    drawDone(f.k, f.x, f.y, f.a, 1 + f.lift * 0.012);
  }

  if (spec && !landed) {
    const r = rest(j);
    // when nothing has happened for a while, the feeder nudges the next sheet into view
    let peekPx = 0;
    const idle = (now - lastInput) / 1000;
    if (feed <= 0 && intro >= 1 && !body.grabbed && fixedP === null && !reduce && idle > 3.2) {
      const ph = (idle - 3.2) % 6;
      peekPx = ph < 1.4 ? Math.sin((Math.PI * ph) / 1.4) * Math.min(46, H * 0.05) : 0;
    }
    if (feed > 0 || peekPx > 0.5) {
      const e = outQuart(feed);
      const yOff = feed > 0 ? (1 - e) * (r.y + SH / 2 + 8) : r.y + SH / 2 - peekPx;
      const y = r.y - yOff;
      const a = r.a + (feed > 0 ? (1 - e) * 0.03 : 0.03);
      const lift = feed > 0 ? (1 - inOut(feed)) * 0.9 : 0.9;
      let pr1 = -1, pr2 = -1, blind = 0;
      let give = 0, bite = 0;
      const rollers: [number, [number, number, number]][] = [];
      spec.passes.forEach((ps, k) => {
        const rr = pass(k);
        if (ps.kind === 'roll') {
          const c = rr >= 1 ? 2 : rr > 0 ? -0.1 + 1.2 * (0.2 * rr + 0.8 * inOut(rr)) : -1;
          if (ps.ch === 0) pr1 = c; else pr2 = c;
          if (rr > 0 && rr < 1) rollers.push([c, spec.inks[ps.ch].color]);
        } else if (rr > 0) {
          // Pressure shown through the paper alone: the sheet gives around the word as the load builds
          // (0-0.35), the type bites and deepens (0.35-0.6), then the paper springs back flat and only
          // the letters keep their dent (0.6-0.85).
          const k1 = inOut(clamp01(rr / 0.35)), k2 = inOut(clamp01((rr - 0.35) / 0.25)), k3 = inOut(clamp01((rr - 0.6) / 0.25));
          give = rr < 1 ? (rr < 0.6 ? k1 : 1 - k3) * 2.6 : 0;
          blind = rr < 0.35 ? 0 : rr < 0.6 ? 1.3 * k2 : 1.3 - 0.3 * k3;
          bite = rr > 0.35 && rr < 0.6 ? Math.sin(k2 * Math.PI) : 0;
        }
      });
      const squash = 1 - 0.005 * bite;
      drawShadow(r.x, y, a, lift);
      if (give > 0) tex(j);
      drawSheet(j, r.x, y, a, (1 + lift * 0.012) * squash, pr1, pr2, blind, give);
      for (const [c, ink] of rollers) drawRoller(r.x, y, a, c, ink);
    }
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
