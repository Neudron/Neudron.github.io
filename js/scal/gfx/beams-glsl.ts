/* The fragment shaders of the streams of fire. p = the snapped world px; everything works from it, so rotated things do not shimmer.
   uA = the two ends (or a box), uB = (hurt half, drawn half or k, time, seed), uC = (light pass, flag, flag, 0). Colours: uR[0..7] only. */
const HEAD = `uniform vec4 uA, uB, uC; uniform vec4 uR[8]; uniform sampler2D uN;
vec3 R(float i){ return uR[int(clamp(i, 0.0, 7.0))].rgb; }
/* flat steps, dithered only in the narrow strip below the next one */
float band(float l, float b){ return floor(l) + step(b, (fract(l) - 0.72) / 0.28); }
float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
void put(float i){ frag = vec4(R(i), 1.0); }
`;
/* along s, across c of the segment uA; L its length */
const SEG = `vec2 p = floor(vP) + 0.5, d = uA.zw - uA.xy; float L = max(length(d), 0.001); vec2 u = d / L;
  float s = dot(p - uA.xy, u), c = dot(p - uA.xy, vec2(-u.y, u.x)), a = abs(c), b = bayer(p), t = uB.z;
`;

export const RAY = HEAD + `void main(){
  ${SEG}
  float H = uB.x, w = uB.y, wall = uC.y;
  if (s < 0.0 || s > L) discard;
  float core = wall > 0.5 ? 0.0 : max(0.3 - 0.13 * s / L, 0.6 / max(w, 1.0));
  if (uC.x > 0.5) {
    if (wall > 0.5 || a > w * core) discard;
    put(3.0); return;
  }
  if (a > w) {
    /* a low glow, never above step 2 */
    float g = 1.0 - (a - w) / min(6.0, 2.0 + H * 0.4);
    if (g <= b * 0.7) discard;
    put(g > 0.62 && wall < 0.5 ? 2.0 : 1.0); return;
  }
  if (w < 2.0) { put(wall > 0.5 ? 4.0 : 6.0); return; }
  if (a > w - 1.0) { put(wall > 0.5 ? 2.0 : 3.0); return; }
  if (a > w - 2.0) { put(wall > 0.5 ? 4.0 : 5.0); return; }
  float sp = wall > 0.5 ? 0.45 : 1.0;
  float n1 = texture(uN, vec2(s / 900.0 - t * 1.7 * sp + uB.w, c / 110.0 + uB.w * 3.0)).r;
  float n2 = texture(uN, vec2(s / 520.0 - t * 2.6 * sp + uB.w * 7.0, c / max(w * 3.2, 24.0) + 0.5)).g;
  float q = a / w;
  if (q < core) { put(7.0); return; }
  float lv = 6.3 - (q - core) / (1.0 - core) * 1.5 + (n1 - 0.5) * 2.6 + n2 * 1.8 - wall * 2.0;
  put(clamp(band(lv, b), wall > 0.5 ? 2.0 : 4.0, wall > 0.5 ? 5.0 : 6.0));
}`;

/* uA.xy the source, uA.zw the way out; uB.x blade length, uB.y disc radius */
export const MOUTH = HEAD + `void main(){
  vec2 p = floor(vP) + 0.5, r = p - uA.xy; float t = uB.z, b = bayer(p), l = length(r);
  float x = dot(r, uA.zw), y = dot(r, vec2(-uA.w, uA.z));
  float e = (x + y) * 0.7071, f = (x - y) * 0.7071;
  float L = uB.x * (1.0 + 0.1 * floor(sin(t * 38.0) * 2.0) / 2.0), th = max(2.0, L * 0.16);
  float k1 = abs(e) < L ? abs(f) / (th * pow(1.0 - abs(e) / L, 1.4) + 0.01) : 9.0;
  float k2 = abs(f) < L ? abs(e) / (th * pow(1.0 - abs(f) / L, 1.4) + 0.01) : 9.0;
  float k = min(k1, k2), disc = l / max(uB.y, 1.0);
  if (uC.x > 0.5) { if (disc < 0.8 || k < 0.5) put(4.0); else discard; return; }
  if (disc < 0.6 || k < 0.35) { put(7.0); return; }
  if (disc < 1.0 || k < 0.8) { put(6.0); return; }
  if (k < 1.3) { put(5.0); return; }
  /* the seal spark: a thin turning ring with four gaps */
  float rr = max(uB.y * 2.1, 7.0);
  if (abs(l - floor(rr)) < 0.75 && fract(atan(r.y, r.x) * 0.63662 + t * 0.9) > 0.28) { put(5.0); return; }
  discard;
}`;

/* uA.xy the hit point, uA.zw the normal off the wall; uB.x reach along the wall, uB.y flame height */
export const SPLASH = HEAD + `void main(){
  vec2 p = floor(vP) + 0.5, r = p - uA.xy; float W = uB.x, H = uB.y, t = uB.z, b = bayer(p);
  float s = dot(r, vec2(-uA.w, uA.z)), v = dot(r, uA.zw), m = abs(s);
  if (v < 0.0) discard;
  float n = texture(uN, vec2(m / 130.0 - t * 1.6, v / 70.0 - t * 0.5 + uB.w + step(0.0, s) * 0.37)).b;
  float env = max(1.0 - m / W, 0.0), h = H * env * (0.25 + n * n * 2.2);
  if (v < h) {
    float q = v / max(h, 0.5);
    if (uC.x > 0.5) { if (q < 0.3 && m < W * 0.45) put(4.0); else discard; return; }
    put(q < 0.22 && m < W * 0.5 ? 7.0 : clamp(band(6.9 - q * 3.6, b), 3.0, 6.0)); return;
  }
  if (uC.x > 0.5) discard;
  for (int i = 0; i < 8; i++) {
    float j = float(i), ph = fract(t * 1.5 + j * 0.137 + uB.w), side = i < 4 ? 1.0 : -1.0;
    vec2 q = vec2(side * W * (0.25 + ph * (0.7 + 0.5 * hash(j))), sin(ph * 3.1416) * H * (0.5 + hash(j + 9.0)));
    vec2 o = abs(vec2(s, v) - floor(q));
    if (max(o.x, o.y) < (ph < 0.6 ? 1.0 : 0.6)) { put(ph < 0.45 ? 6.0 : 4.0); return; }
  }
  discard;
}`;

/* uB.x = hurt half, uB.y = drawn half */
export const GIANT = HEAD + `void main(){
  ${SEG}
  float w = uB.y, side = step(0.0, c);
  if (s < 0.0 || s > L) discard;
  if (s < w) a = length(vec2(c, w - s));
  if (uC.x > 0.5) { if (a < w - rim) put(a < w * 0.5 ? 2.0 : 3.0); else discard; return; }
  float n = texture(uN, vec2((s - a * 1.7) / 280.0 - t * 1.5, a / 170.0 + side * 0.37)).b;
  float n2 = texture(uN, vec2((s - a * 2.2) / 210.0 - t * 2.4, a / 120.0 + side * 0.61)).b;
  if (a > w) {
    float tg = (n * n * 20.0 + n2 * n2 * 14.0) * clamp(w / 30.0, 0.35, 1.0) + 2.0, q = (a - w) / tg;
    if (q < 1.0) { put(q < 0.4 ? 3.0 : q < 0.75 ? 2.0 : 1.0); return; }
    if (1.0 - (a - w - tg) / 14.0 <= b) discard;
    put(1.0); return;
  }
  float rim = clamp(w * 0.34, 3.0, 15.0), depth = w - a;
  if (depth < 2.0) { put(5.0); return; }
  float torn = depth + (n - 0.5) * rim * 1.3 + (n2 - 0.5) * rim * 0.7;
  if (torn < rim * 0.45) { put(5.0); return; }
  if (torn < rim * 0.95) { put(6.0); return; }
  /* plasma: faint clouds rushing along it */
  float cl = texture(uN, vec2(s / 620.0 - t * 1.25, c / 190.0)).b + texture(uN, vec2(s / 300.0 - t * 2.1, c / 90.0 + 0.3)).r * 0.35;
  float m = torn < rim * 1.3 ? 0.4 : cl < 0.34 ? 0.34 : cl < 0.55 ? 0.17 : 0.0;
  frag = vec4(mix(R(7.0), R(6.0), m), 1.0);
}`;

/* uA = (x, top, x, floor), uB = (half, rise k, time, seed), uC.y = fade */
export const PILLAR = HEAD + `
float zig(float y, float key, float amp){
  float g = y / 16.0, i = floor(g);
  return mix(hash(i * 3.1 + key) - 0.5, hash((i + 1.0) * 3.1 + key) - 0.5, fract(g)) * 2.0 * amp;
}
void main(){
  vec2 p = floor(vP) + 0.5; float H = uB.x, k = uB.y, t = uB.z, fade = uC.y, b = bayer(p);
  float x = p.x - uA.x, up = uA.w - p.y, tall = max(uA.w - uA.y, 1.0), v = up / tall, rise = tall * k;
  if (up < -5.0) discard;
  float a = abs(x), foot = smoothstep(0.0, 56.0, up);
  float w = H * mix(0.38, 1.0, foot) * fade;
  float n = texture(uN, vec2(p.y / 260.0 + t * 1.5 + uB.w, x / (H * 5.0) + 0.5 + 0.08 * sin(up / 37.0 - t * 5.0))).g;
  float n2 = texture(uN, vec2(x / 90.0 + uB.w, p.y / 190.0 + t * 1.1)).b;
  float edgeT = k < 0.999 ? a * 0.85 : pow(min(a / max(w, 1.0), 1.0), 2.0) * 18.0;
  float top = rise - (k < 0.999 ? 34.0 : 22.0) * n2 - edgeT;
  /* the belly is loose flame: it passes the hurt edge, never above step 3 */
  float belly = H * 1.15 * exp(-pow((v - 0.27) / 0.19, 2.0)) * fade + (n2 - 0.4) * 7.0 + sin(up / 11.0 - t * 17.0) * 1.5;
  /* the pool of light at the foot, and brick chips */
  if (up < 4.0) {
    float q = a / (H * 2.6 * fade + 0.01);
    if (uC.x > 0.5) { if (q < 0.35 && up > -2.0 && fade > 0.35) put(3.0); else discard; return; }
    if (up < 0.0) {
      if (q + b * 0.35 < 1.0) { put(q < 0.28 ? 4.0 : q < 0.58 ? 3.0 : 2.0); return; }
      discard;
    }
  }
  for (int i = 0; i < 6 && uC.x < 0.5; i++) {
    float j = float(i), ph = fract(t * 1.7 + hash(j + uB.w)), side = i < 3 ? 1.0 : -1.0;
    vec2 q = vec2(side * (H * (0.55 + ph * (0.9 + hash(j)))), sin(ph * 3.1416) * (10.0 + 18.0 * hash(j + 4.0)));
    vec2 o = abs(vec2(x, up) - floor(q));
    if (max(o.x, o.y) < 1.0) { put(ph < 0.4 ? 5.0 : 3.0); return; }
  }
  if (up > top) discard;
  /* one continuous lightning path from foot to top, 1..2 px wide, plus one fork */
  float key = floor(t * 15.0);
  float amp = max(w * 0.52 - 1.0, 0.0) * mix(0.25, 1.0, foot);
  float o = zig(up, key * 7.3 + uB.w * 19.0, amp);
  float o2 = zig(up + 2.0, key * 7.3 + uB.w * 19.0, amp);
  float li = abs(x - o) / sqrt(1.0 + pow((o2 - o) * 0.5, 2.0));
  float f0 = (0.18 + 0.58 * hash(key + 13.0 + uB.w)) * rise, qf = up - f0;
  float fLen = 36.0 + 28.0 * hash(key + 29.0 + uB.w);
  if (qf > 0.0 && qf < fLen) {
    float side = hash(key + 41.0 + uB.w) < 0.5 ? -1.0 : 1.0;
    float ox = zig(f0, key * 7.3 + uB.w * 19.0, amp) + side * qf * 0.45 + zig(up, key + 7.0, 2.5);
    li = min(li, abs(x - clamp(ox, -w + 1.5, w - 1.5)) * 0.9 + 0.25);
  }
  if (a > w) {
    float q = (a - w) / max(belly, 1.0);
    if (uC.x > 0.5) discard;
    if (q < 1.0) { put(n > 0.52 || q < 0.18 ? 3.0 : q < 0.62 ? 2.0 : 1.0); return; }
    if (1.0 - (a - w - max(belly, 0.0)) / 5.0 <= b) discard;
    put(1.0); return;
  }
  /* light pass: only the lightning and a 3 px heart */
  if (uC.x > 0.5) {
    if (fade <= 0.35) discard;
    if (li < 1.1) put(4.0);
    else if (a < 1.5) put(3.0);
    else discard;
    return;
  }
  float cut = floor((1.0 - fade) * 3.0 + b);
  if (li < 0.65 && fade > 0.35) { put(7.0); return; }
  if (li < 1.25) { put(6.0 - cut); return; }
  if (a > w - 1.5) { put(5.0 - cut); return; }
  float fold = texture(uN, vec2(p.y / 320.0 + t * 1.2, x / (H * 2.8) + 0.14 * sin(up / 48.0 - t * 3.2))).r;
  float lv = 2.6 + n * 1.6 + (fold - 0.52) * 2.4;
  put(clamp(band(lv, b), 2.0, 5.0) - cut);
}`;

/* uB.x = half, uB.w = seed, uC.y = fade */
export const BOLT = HEAD + `
float off(float s, float key, float amp, float L){
  float g = s / 9.0, i = floor(g);
  return mix(hash(i * 1.31 + key) - 0.5, hash((i + 1.0) * 1.31 + key) - 0.5, fract(g)) * 2.0 * amp * clamp(min(s, L - s) / 12.0, 0.0, 1.0);
}
void main(){
  ${SEG}
  float H = uB.x, fade = uC.y, key = floor(t * 20.0) * 3.7 + uB.w, core = max(0.8, H * 0.2), amp = max(H - core - 1.5, 0.0);
  if (s < 0.0 || s > L) discard;
  float o = off(s, key, amp, L), o2 = off(s + 1.0, key, amp, L), dist = abs(c - o) / sqrt(1.0 + (o2 - o) * (o2 - o));
  if (fade < 0.6) {
    /* the afterimage */
    if (dist < core + 0.5 && b < fade * 2.6) { put(3.0); return; }
    discard;
  }
  if (uC.x > 0.5) { if (dist < core) put(3.0); else discard; return; }
  if (dist < core) { put(7.0); return; }
  if (dist < core + 1.0) { put(6.0); return; }
  if (dist < core + 2.2 && a <= H) { put(5.0); return; }
  for (int i = 0; i < 3; i++) {
    float j = float(i), s0 = hash(key + j * 17.0) * max(L - 30.0, 0.0), len = 16.0 + 24.0 * hash(key + j * 5.0), q = s - s0;
    if (q < 0.0 || q > len) continue;
    float side = hash(key + j * 11.0) < 0.5 ? -1.0 : 1.0;
    float y = off(s0, key, amp, L) + side * q * 0.65 + (hash(floor(q / 5.0) + key + j) - 0.5) * 4.0;
    if (abs(c - y) < (q < len * 0.4 ? 1.2 : 0.75)) { put(q < len * 0.4 ? 4.0 : 3.0); return; }
  }
  if (a <= H && dist < core + 5.0 && b < 0.75) { put(2.0); return; }
  discard;
}`;

/* the rend: uB.x = half, uB.y = its life 0..1 */
export const CUT = HEAD + `void main(){
  ${SEG}
  float H = uB.x, k = uB.y;
  if (s < 0.0 || s > L) discard;
  float prof = pow(max(sin(3.14159 * s / L), 0.0), 0.9);
  float open = k < 0.08 ? k / 0.08 : max(1.0 - (k - 0.08) / 0.62, 0.0), w = H * open * prof;
  if (w > 1.2 && a <= w) {
    float q = a / w;
    bool heart = a < min(w * 0.15, 1.6) && k > 0.08 && prof > 0.25;
    if (uC.x > 0.5) { if (!heart && q < 0.72) put(4.0); else discard; return; }
    put(heart ? 0.0 : q < 0.74 ? 7.0 : q < 0.90 ? 5.0 : 4.0); return;
  }
  if (uC.x > 0.5) discard;
  if (w > 1.2 && a <= w + 1.5) { put(4.0); return; }
  if (w > 1.2 && a <= w + 4.0 && b < 0.45) { put(2.0); return; }
  if (w <= 1.2 && a < (k < 0.7 ? 1.2 : 0.75) && prof > 0.12 + max(k - 0.7, 0.0)) { put(k < 0.55 ? 5.0 : k < 0.85 ? 4.0 : 3.0); return; }
  discard;
}`;

/* lava and ceiling: uA = (x0, surface y, x1, far y), uB.y = warning k, uB.w = lit, uC.y = 1 hangs from above */
export const CRUST = HEAD + `void main(){
  vec2 p = floor(vP) + 0.5; float k = uB.y, t = uB.z, lit = uB.w, b = bayer(p), flip = uC.y;
  float v = flip > 0.5 ? uA.y - p.y : p.y - uA.y;
  if (p.x < uA.x || p.x > uA.z) discard;
  if (v < 0.0) {
    /* outside the surface: licks and drips, loose and dim */
    if (uC.x > 0.5 || lit < 0.5) discard;
    float n = texture(uN, vec2(p.x / 70.0, t * 0.9 + p.x / 410.0)).b;
    if (-v < n * n * 9.0) { put(-v < 2.0 ? 3.0 : 2.0); return; }
    float cell = floor(p.x / 34.0), ph = fract(t * (0.5 + 0.4 * hash(cell)) + hash(cell + 3.0));
    float dx = abs(p.x - (cell * 34.0 + 6.0 + floor(22.0 * hash(cell + 7.0)) + 0.5));
    float dy = -v - (flip > 0.5 ? ph * ph * 30.0 : sin(ph * 3.1416) * 14.0);
    if (dx < 1.0 && dy > -2.0 && dy < 1.5) { put(3.0); return; }
    discard;
  }
  float pulse = lit > 0.5 ? 1.0 : 1.0 - fract(k * k * 5.0);
  if (v < 3.0) {
    float dash = step(0.3, fract((p.x + (flip > 0.5 ? 1.0 : -1.0) * floor(t * 30.0)) / 23.0));
    if (uC.x > 0.5) { if (lit > 0.5 && v < 1.0) put(4.0); else discard; return; }
    if (lit > 0.5) { put(v < 1.0 ? (dash > 0.5 ? 7.0 : 6.0) : v < 2.0 ? 6.0 : 5.0); return; }
    if (v < 1.0 && fract(p.x / 12.0) < 0.3 + 0.7 * k) { put(k > 0.7 ? 5.0 : 4.0); return; }
  }
  if (uC.x > 0.5) discard;
  /* dark plates with glowing seams */
  vec2 q = vec2((p.x + floor(t * 5.0)) / 17.0, v / 9.0), id = floor(q); float f1 = 9.0, f2 = 9.0; vec2 near = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = id + vec2(x, y), o = g + vec2(hash(g.x * 7.0 + g.y * 113.0), hash(g.x * 31.0 + g.y * 17.0)) * 0.8 + 0.1 - q;
    float l = length(o * vec2(17.0, 9.0));
    if (l < f1) { f2 = f1; f1 = l; near = o; } else if (l < f2) f2 = l;
  }
  float seam = f2 - f1, heat = texture(uN, vec2(p.x / 240.0 + t * 0.07, v / 120.0 - t * 0.22)).b;
  if (lit < 0.5) {
    if (seam < 2.2) { put(clamp(band(1.0 + k * 2.0 + pulse * 1.8 - v / 40.0, b), 1.0, 4.0)); return; }
    if (b < k * 0.8) { put(1.0); return; }
    discard;
  }
  /* a slow bubble */
  float cell = floor(p.x / 46.0), ph = fract(t * 0.55 + hash(cell));
  float br = length(vec2(p.x - (cell * 46.0 + 10.0 + floor(26.0 * hash(cell + 2.0))), v - 5.0));
  if (br < ph * 5.0 && br > ph * 5.0 - 1.3 && ph < 0.85) { put(6.0); return; }
  float deep = smoothstep(10.0, 90.0, v) * 2.0;
  if (seam < 2.2) { put(clamp(band(3.6 + heat * 2.6 - deep - v / 30.0 * step(v, 30.0), b), 2.0, 6.0)); return; }
  put(seam < 3.6 && near.y > 0.0 ? max(3.0 - deep, 1.0) : max(2.0 - deep, 1.0));
}`;

/* uA = the hole (x, y, w, h) */
export const VEIL = HEAD + `void main(){
  vec2 p = floor(vP) + 0.5; float t = uB.z, b = bayer(p);
  vec2 q = max(max(uA.xy - p, p - uA.xy - uA.zw), 0.0);
  float d = max(q.x, q.y);
  if (d <= 0.0) discard;
  if (uC.x > 0.5) { if (d <= 1.0) put(4.0); else discard; return; }
  if (d <= 1.0) { put(5.0); return; }
  if (d <= 2.0) { put(4.0); return; }
  float wave = sin(p.x / 130.0 + t * 0.7) * 0.05;
  float n = texture(uN, vec2(p.x / 900.0 - t * 0.1, p.y / 300.0 + wave)).g;
  float n2 = texture(uN, vec2(p.x / 640.0 - t * 0.17, p.y / 170.0 + wave * 2.0 + 0.4)).g;
  float lv = 2.0 + max(n, n2 * 0.8) * 3.0;
  put(clamp(band(lv, b), 2.0, 4.0));
}`;
