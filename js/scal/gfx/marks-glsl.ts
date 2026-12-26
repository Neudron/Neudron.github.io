/* The two shaders of the marks: every warning and gravity thing is one "shape" quad, every seal one "seal" quad.
   World px = target px, so floor(vP) + 0.5 is the whole of the snapping. vP world, vA/vB/vC the thing's numbers. */
export const VERT = `#version 300 es
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC;
out vec2 vP; flat out vec4 vA; flat out vec4 vB; flat out vec4 vC;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
void main(){
  vP = aPosition; vA = aA; vB = aB; vC = aC;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
}`;
const HEAD = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vA; flat in vec4 vB; flat in vec4 vC;
out vec4 frag;
uniform vec3 uRamp[48];
uniform float uT, uFlash;
const float TAU = 6.28318530718;
float bayer(vec2 p){ ivec2 q = ivec2(mod(floor(p), 4.0));
  const float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[q.y * 4 + q.x] + 0.5) / 16.0; }
float hash(float n){ return fract(sin(n * 91.7 + 3.1) * 43758.5); }
void ink(int ramp, int step_, float a){ frag = vec4(uRamp[ramp * 8 + step_] * a, a); }
`;

/* vB = (half or side, k or alpha, type, safe or cold) */
export const SHAPE = HEAD + `
/* the warning's three stages: hairline, hot, about to fire */
int stage(float k){ return k < 0.45 ? 0 : k < 0.8 ? 1 : 2; }
/* blinks twice in the last fifth */
bool blink(float k){ return uFlash > 0.5 && k >= 0.8 && mod(floor((k - 0.8) / 0.05 + 1e-4), 2.0) < 0.5; }
int hot(float k, bool safe){ return safe ? 4 + stage(k) : k < 0.45 ? 4 : k < 0.8 ? 5 : 7; }

/* A = ends, C = (arc before, arc total, dotted) */
void lane(vec2 p){
  vec2 a = floor(vA.xy) + 0.5, b = floor(vA.zw) + 0.5; float L = length(b - a); if (L < 1.0) discard;
  vec2 d = (b - a) / L; float u = dot(p - a, d), v = dot(p - a, vec2(-d.y, d.x)), major = max(abs(d.x), abs(d.y));
  float half_ = vB.x, k = vB.y; bool safe = vB.w > 0.5, dotted = vC.z > 0.5, wide = half_ >= 3.0;
  int st = stage(k), rp = safe ? 4 : 0;
  float grown = vC.y * clamp(k / 0.45, 0.0, 1.0), s = vC.x + u;
  if (u < 0.0 || u > L || s > max(grown, 2.0)) discard;
  float m = v / major;                                 /* offset along the minor axis: a clean one px staircase */
  bool mid = m >= -0.5 && m < 0.5;
  bool edge = wide && abs(abs(m) - (half_ - 0.5) / major) < 0.5;
  if (safe) {
    bool end_ = u < 2.0 || u > L - 2.0;
    if (wide) {
      if (edge && (mod(s, 12.0) < 6.0 || u < 8.0 || u > L - 8.0)) { ink(rp, hot(k, true), 1.0); return; }
      if (end_ && abs(v) <= half_ && abs(v) > half_ - 7.0) { ink(rp, hot(k, true), 1.0); return; }
    } else if (mid && mod(s, 12.0) < 6.0) { ink(rp, hot(k, true), 1.0); return; }
    discard;
  }
  if (dotted) { if (mid && mod(s, st == 2 ? 3.0 : 5.0) < 2.0) { ink(0, hot(k, false), 1.0); return; } discard; }
  float run = mod(u + abs(v) - uT * 70.0, 28.0);       /* chevrons going where the fire will go (wide lanes only) */
  if (!wide) {
    if (mid) {
      if (st > 0 && mod(s - uT * 70.0, 28.0) < 6.0) { ink(0, st == 2 ? 7 : 6, 1.0); return; }
      ink(0, hot(k, false), 1.0); return;
    }
    discard;
  }
  if (st > 0 && run < 2.0 && abs(v) <= min(3.5, half_ - 1.0)) { ink(0, st == 2 ? 6 : 5, 1.0); return; }
  if (st == 2 && edge) { ink(0, 7, 1.0); return; }
  if (st < 2 && mid) { ink(0, hot(k, false), 1.0); return; }
  float in_ = half_ - abs(v);
  if (st > 0 && in_ > 0.0 && (in_ > 3.0 || bayer(p) < in_ / 3.0)) { ink(0, blink(k) ? 3 : 2, blink(k) ? 0.68 : 0.6); return; }
  discard;
}
/* A = (x, y, r) */
void ring(vec2 p){
  vec2 q = p - (floor(vA.xy) + 0.5); float r = floor(vA.z + 0.5), d = length(q), k = vB.y; bool safe = vB.w > 0.5;
  int rp = safe ? 4 : 0;
  bool rim = d > r - 0.5 && d <= r + 0.5;
  if (safe && mod(atan(q.y, q.x) * r, 12.0) > 6.0) rim = false;
  /* four hooks closing on it */
  vec2 ap = abs(q); float along = (ap.x + ap.y) * 0.7071, across = (ap.x - ap.y) * 0.7071;
  float o = floor(r + r * 0.55 * (1.0 - k)) + 2.0, l = min(10.0, 4.0 + r * 0.12);
  bool hook = !safe && ((along >= o && along < o + l && abs(across) < 0.8) || (along >= o && along < o + 1.5 && across > -0.8 && across < 5.0));
  if (rim || hook) { ink(rp, hot(k, safe), 1.0); return; }
  if (safe) {                                          /* small corner brackets on the four sides */
    float mn = min(ap.x, ap.y), mx = max(ap.x, ap.y);
    if ((mx > r + 3.0 && mx <= r + 5.0 && mn < 6.0) || (mx > r && mx <= r + 5.0 && mn >= 4.0 && mn < 6.0)) { ink(rp, hot(k, true), 1.0); return; }
    discard;
  }
  float depth = r - d, rise = min(r, 46.0) * clamp(k, 0.0, 1.0);   /* a big one fills only along its rim: the box stays black */
  if (k > 0.2 && depth > 0.0 && depth < rise && (rise - depth > 3.0 || bayer(p) < (rise - depth) / 3.0)) { ink(0, blink(k) ? 3 : 2, blink(k) ? 0.68 : 0.6); return; }
  discard;
}
/* A = (x, y, w, h) */
void box(vec2 p){
  vec2 q = p - floor(vA.xy), s = floor(vA.zw + 0.5); float k = vB.y; bool safe = vB.w > 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > s.x || q.y > s.y) discard;
  vec2 e2 = min(q, s - q); float e = min(e2.x, e2.y);
  if (safe) {
    if (e2.x < 8.0 && e2.y < 8.0 && e < 2.0) { ink(4, hot(k, true), 1.0); return; }
    if (e < 1.0 && mod(q.x + q.y, 12.0) < 6.0) { ink(4, hot(k, true), 1.0); return; }
    discard;
  }
  if (e < 1.0) { ink(0, hot(k, false), 1.0); return; }
  float rise = min(s.x, s.y) * 0.5 * clamp(k, 0.0, 1.0);
  if (k > 0.2 && e < rise && (rise - e > 3.0 || bayer(p) < (rise - e) / 3.0 || k > 0.97)) { ink(0, blink(k) ? 3 : 2, blink(k) ? 0.68 : 0.6); return; }
  discard;
}
/* A = (x, y, r), C = (a0, a1) */
void fan(vec2 p){
  vec2 q = p - (floor(vA.xy) + 0.5); float r = vA.z, d = length(q), k = vB.y; bool safe = vB.w > 0.5;
  float mid = (vC.x + vC.y) * 0.5, h = abs(vC.y - vC.x) * 0.5;
  float rel = abs(mod(atan(q.y, q.x) - mid + 3.14159265, TAU) - 3.14159265);
  if (d > r + 0.5 || d < 1.0 || (rel > h && d * sin(min(rel - h, 1.57)) > 0.5)) discard;
  float side = d * sin(clamp(h - rel, -1.57, 1.57));   /* distance to the nearer straight edge */
  bool edge = abs(side) < 0.6 || (d > r - 0.5 && rel <= h);
  if (safe) { if (edge && (mod(d, 12.0) < 6.0 || d > r - 8.0)) { ink(4, hot(k, true), 1.0); return; } discard; }
  if (edge) { ink(0, hot(k, false), 1.0); return; }
  float depth = min(r - d, side), rise = min(r, 46.0) * clamp(k, 0.0, 1.0) * (r > 160.0 ? 0.5 : 1.0);
  if (k > 0.2 && rel <= h && depth < rise && (rise - depth > 3.0 || bayer(p) < (rise - depth) / 3.0)) { ink(0, blink(k) ? 3 : 2, blink(k) ? 0.68 : 0.6); return; }
  discard;
}
/* A = ends; a burnt cut: glows, cools, closes. vB.w = only its glow (the light layer) */
void scar(vec2 p){
  vec2 a = vA.xy, b = vA.zw; float L = length(b - a); if (L < 1.0) discard;
  vec2 d = (b - a) / L; float u = dot(p - a, d), v = dot(p - a, vec2(-d.y, d.x)), k = vB.y;
  if (u < 0.0 || u > L) discard;
  float taper = min(1.0, min(u, L - u) / min(24.0, L * 0.3));
  float cell = floor(u / 5.0), jag = mix(hash(cell), hash(cell + 1.0), fract(u / 5.0)) * 3.0 - 1.5;
  float w = (0.6 + 2.6 * taper) * (1.0 - smoothstep(0.6, 1.0, k)), x = abs(v - jag);
  int heat = k < 0.12 ? 6 : k < 0.3 ? 5 : k < 0.5 ? 4 : k < 0.7 ? 3 : 1;
  if (vB.w > 0.5) { if (x < w * 0.35 && k < 0.3) { ink(0, heat - 2, 1.0); return; } discard; }
  if (x < w * 0.45) { ink(0, heat, 1.0); return; }
  if (x < w + 0.3) { ink(0, x < w * 0.75 ? max(1, heat - 3) : 1, 0.9); return; }
  discard;
}
/* A = (x, y, w): a slab of her brick, cold on top, crumbs under */
void ledge(vec2 p){
  vec2 q = floor(p - floor(vA.xy + 0.5)); float w = floor(vA.z + 0.5);
  if (q.x < 0.0 || q.x >= w || q.y < 0.0) discard;
  if (q.y < 8.0) {
    if (q.y == 7.0 || q.x == 0.0 || q.x == w - 1.0) { ink(0, 0, 1.0); return; }
    if (q.y == 0.0) { ink(4, 6, 1.0); return; }
    if (q.y == 1.0) { ink(4, 4, 1.0); return; }
    bool low = q.y > 4.0; float bx = mod(q.x + (low ? 6.0 : 0.0), 14.0);
    if (q.y == 4.0 || bx < 1.0) { ink(0, 1, 1.0); return; }
    ink(0, q.y == 2.0 || q.y == 5.0 ? 4 : 3, 1.0); return;
  }
  float c = floor(q.x / 11.0), h = hash(c + vA.x), x = q.x - c * 11.0 - floor(h * 7.0);
  if (x >= 0.0 && x < 3.0 && q.y - 8.0 < (x == 1.0 ? 1.0 + floor(h * 5.0) : floor(h * 3.0))) { ink(0, q.y < 10.0 ? 3 : 2, 1.0); return; }
  discard;
}
/* A = (x, floor y, w): the blue soul's floor, and motes falling to it */
void blue(vec2 p){
  vec2 q = floor(p - floor(vA.xy)); float w = vA.z;
  if (q.x < 0.0 || q.x >= w || q.y >= 0.0) discard;
  if (q.y >= -2.0) { ink(4, q.y == -2.0 ? 6 : 4, 1.0); return; }
  if (q.y == -3.0) { ink(4, 2, 1.0); return; }
  if (q.y > -12.0 && bayer(p) < (12.0 + q.y) / 24.0) { ink(4, 2, 0.5); return; }
  float c = floor(q.x / 34.0), h = hash(c * 7.3 + 1.1);
  if (h > 0.35) {
    float x = q.x - c * 34.0 - floor(hash(c * 3.7 + 5.0) * 28.0);
    float top = -40.0 - 20.0 * hash(c + 3.0);
    float ph = fract(uT * (0.4 + 0.45 * hash(c + 9.0)) + h * 11.0), y = floor(top + (-top - 3.0) * ph * ph);
    if (x == 0.0 && q.y >= y - 2.0 && q.y <= y) { ink(4, q.y == y ? 5 : 3, 1.0); return; }
  }
  discard;
}
/* A = (x, y0, y1, half), B = (side, alpha, type, cold). alpha under 1 = it waits at the edge */
void bone(vec2 p){
  bool cold = vB.w > 0.5, waits = vB.y < 0.999; float side = vB.x, w = floor(vA.w + 0.5), y0 = floor(vA.y + 0.5), y1 = floor(vA.z + 0.5);
  int rp = cold ? 4 : 0;
  float x = floor(vA.x + 0.5);
  if (waits && uT > 0.0) x += floor(sin(uT * 43.0 + vA.x) * 1.4 + 0.5);
  vec2 q = p - vec2(x, y0); float H = y1 - y0, ax = abs(q.x), y = min(q.y, H - q.y);
  /* two knobs at each end that reach exactly the hurt width, a shaft between */
  float R = floor(w * 0.62 + 0.5);
  float in_ = max(R - length(vec2(ax - (w - R), y - R)), min(w - 2.5 - ax, y - R));
  if (in_ > 0.0) {
    int body = waits ? (vB.y > 0.45 ? 5 : 4) : 7;
    if (in_ <= 1.0) ink(rp, waits ? 3 : (cold ? 3 : 4), 1.0);
    else if (q.x > w - 5.0 && y > R) ink(rp, body - 1, 1.0);
    else ink(rp, body, 1.0);
    return;
  }
  if (in_ > -1.0) { ink(rp, cold ? 1 : 0, 1.0); return; }
  float u = q.x * side, dy = q.y - floor(H * 0.5);
  if (side == 0.0) discard;
  if (waits) {                                         /* chevrons: which way it will go */
    for (int i = 0; i < 3; i++) {
      float c = w + 8.0 + float(i) * 9.0 - floor(abs(dy) * 0.7);
      if (abs(dy) <= 6.0 && u >= c && u < c + 2.0) { bool on = uT == 0.0 || mod(floor(uT * 9.0) - float(i), 3.0) < 1.5; ink(rp, on ? 6 : 4, 1.0); return; }
    }
  } else if (u < -w - 2.0 && u > -w - 34.0) {          /* a wake of dust */
    float cx = floor((-u + floor(uT * 90.0)) / 6.0), cy = floor((q.y - 2.0) / 7.0), h = hash(cx * 13.0 + cy);
    float far = (-u - w) / 34.0;
    if (q.y > 1.0 && q.y < H - 1.0 && h > 0.55 + 0.4 * far && mod(-u + floor(uT * 90.0), 6.0) < (far < 0.5 ? 4.0 : 2.0) && mod(q.y - 2.0, 7.0) < 2.0) { ink(rp, far < 0.4 ? 4 : 3, 1.0); return; }
  }
  discard;
}
/* A = (x, y, open, hot), C = (look x, look y, only the glow) */
void eye(vec2 p){
  vec2 q = p - (floor(vA.xy) + 0.5); float k = clamp(vA.z, 0.0, 1.0), h = clamp(vA.w, 0.0, 1.0);
  vec2 ic = floor(vC.xy * vec2(4.0, 2.0) + 0.5);
  float H = floor(k * 7.0 + 0.5), lid = H * (1.0 - pow(abs(q.x) / 13.0, 2.0));
  bool open_ = H > 0.0 && abs(q.x) < 13.0 && abs(q.y) <= lid;
  if (vC.z > 0.5) { if (open_ && h > 0.0 && length(q - ic) < 4.5 * h) { ink(0, length(q - ic) < 2.5 * h ? 6 : 4, 1.0); return; } discard; }
  float e = length(q / vec2(19.0, 12.0));
  if (e > 1.0) {                                       /* four cracks into the wall */
    vec2 a = abs(q); if (e < 1.5 && abs(a.y - floor(a.x * 0.6)) < 1.0 && a.x > 12.0) { ink(0, 2, 1.0); return; } discard; }
  if (open_) {
    float d = length((q - ic) * vec2(1.0, 0.9));
    if (abs(q.x - ic.x) < 1.0 && abs(q.y - ic.y) <= 4.0 && h < 0.95) { ink(0, h > 0.5 ? 4 : 0, 1.0); return; }
    if (d < 5.0) { ink(0, h > 0.8 ? 7 : h > 0.3 ? 6 : d < 3.0 ? 6 : 5, 1.0); return; }
    if (abs(q.y) > lid - 1.0) { ink(0, 5, 1.0); return; }
    ink(0, h > 0.8 ? 5 : abs(q.x) > 8.0 || abs(q.y) > lid - 2.0 ? 2 : 3, 1.0); return;
  }
  if (abs(q.x) < 14.0 && abs(q.y - floor(q.x * q.x / 60.0) + 1.0) < 0.6) { ink(0, 4, 1.0); return; }
  if (e > 0.88) { ink(0, 0, 1.0); return; }
  if (e > 0.68) { ink(0, q.y < -3.0 ? 4 : q.y > 3.0 ? 2 : 3, 1.0); return; }
  if (abs(q.x) < 15.0 && abs(q.y) <= H + 2.0 - floor(q.x * q.x / 40.0)) { ink(0, 1, 1.0); return; }
  ink(0, abs(q.y - floor(q.x * q.x / 60.0) - 3.0) < 0.6 ? 3 : 2, 1.0);
}
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
/* A = (x, y, r), B = (turn, k, type, ramp): the hexagram that closes, a flame on each point */
void hex(vec2 p){
  vec2 c = floor(vA.xy) + 0.5, q = p - c; float r = floor(vA.z + 0.5), k = vB.y, d = length(q); int rp = int(vB.w);
  float open_ = clamp(k / 0.2, 0.0, 1.0);
  for (int i = 0; i < 6; i++) {
    float a = vB.x + float(i) * TAU / 6.0, b = a + TAU / 3.0;
    vec2 v = vec2(cos(a), sin(a)), tip = floor(c + v * (r - 4.0)) + 0.5;
    vec2 f = p - tip; float H = 9.0 + floor(3.0 * sin(floor(uT * 12.0) * 2.3 + float(i) * 1.7) + 0.5);
    float wob = f.y < -3.0 ? floor(sin(f.y * 0.6 + uT * 14.0 + float(i)) * 1.3 + 0.5) : 0.0;
    float fw = f.y > 0.0 ? sqrt(max(0.0, 16.0 - f.y * f.y)) : 4.0 * (1.0 + f.y / H);
    if (open_ >= 1.0 && f.y > -H && abs(f.x - wob) < fw) { float in_ = fw - abs(f.x - wob); ink(rp, in_ > 2.2 && f.y > -3.0 ? 7 : in_ > 1.2 ? 5 : 4, 1.0); return; }
    if (seg(p, floor(c + v * r * open_) + 0.5, floor(c + vec2(cos(b), sin(b)) * r * open_) + 0.5) < 0.6) { ink(rp, k < 0.45 ? 4 : 5, 1.0); return; }
  }
  if (d > r - 0.5 && d <= r + 0.5) { ink(rp, k < 0.8 ? 4 : 6, 1.0); return; }
  discard;
}
/* A = (x, y, r), B = (0, k, type, ramp): the torn dark mouth of a portal */
void mouth(vec2 p){
  vec2 q = p - (floor(vA.xy) + 0.5); float d = length(q), a = atan(q.y, q.x), k = vB.y; int rp = int(vB.w);
  float R = vA.z * 0.8 * clamp(k / 0.25, 0.0, 1.0) * (1.0 - smoothstep(0.85, 1.0, k));
  float tear = R * (1.0 + 0.09 * sin(a * 7.0 + uT * 3.0) + 0.07 * sin(a * 13.0 - uT * 5.0) + 0.05 * sin(a * 23.0 + uT * 2.0));
  if (d > tear + 2.0 || R < 2.0) discard;
  if (d > tear) { ink(rp, 4, 1.0); return; }
  if (d > tear - 3.0) { ink(rp, 2, 1.0); return; }
  float arm = fract(a * 3.0 / TAU + d / 26.0 - uT * 0.7);
  if (arm < 0.22 && bayer(p) < d / R) { ink(rp, d > R * 0.6 ? 2 : 1, 1.0); return; }
  ink(0, 0, 1.0);
}
void main(){
  vec2 p = floor(vP) + 0.5;
  int t = int(vB.z);
  if (t == 1) lane(p); else if (t == 2) ring(p); else if (t == 3) box(p); else if (t == 4) fan(p); else if (t == 5) scar(p);
  else if (t == 6) ledge(p); else if (t == 7) blue(p); else if (t == 8) bone(p); else if (t == 9) eye(p); else if (t == 10) hex(p);
  else if (t == 11) mouth(p); else discard;
}`;

/* A = (x, y, baked radius, turn), B = (k, kind, atlas x, atlas y), C = (turn of the inner figure, ramp).
   The rims are true circles; runes (red) and the figure (green) come from the atlas, turned in 64 steps. */
export const SEAL = HEAD + `
uniform sampler2D uAtlas;
float tap(vec2 q, float a, float R, int ch){
  a = floor(a / TAU * 64.0 + 0.5) * TAU / 64.0;
  float c = cos(a), s = sin(a), v = 0.0;
  /* four taps a pixel: a turned one px stroke never breaks */
  for (int i = 0; i < 4; i++) {
    vec2 o = q + vec2(float(i % 2), float(i / 2)) * 0.56 - 0.28;
    vec2 t = floor(vec2(c * o.x + s * o.y, -s * o.x + c * o.y) + 0.5);
    if (abs(t.x) > R || abs(t.y) > R) continue;
    vec4 x = texelFetch(uAtlas, ivec2(vB.zw + R + t), 0);
    v += ch == 0 ? x.r : x.g;
  }
  return v;
}
void main(){
  vec2 p = floor(vP) + 0.5, q = p - (floor(vA.xy) + 0.5);
  float R = vA.z, k = vB.x; int kind = int(vB.y), rp = int(vC.y);
  float open_ = clamp(k / 0.22, 0.0, 1.0), br = clamp((k - 0.86) / 0.14, 0.0, 1.0);
  if (br > 0.0) {                                      /* it breaks into ten shards that drift out and thin away */
    float a = atan(q.y, q.x), s = floor(a / TAU * 10.0), mid = (s + 0.5) * TAU / 10.0;
    vec2 off = floor(vec2(cos(mid), sin(mid)) * br * (8.0 + 8.0 * hash(s)) + 0.5);
    q -= off;
    if (floor(atan(q.y, q.x) / TAU * 10.0) != s || bayer(p) < br * br) discard;
  }
  float d = length(q), turn = fract((atan(q.y, q.x) - vA.w) / TAU);
  if (turn > open_ * 1.001) discard;
  bool tip = open_ < 1.0 && turn > open_ - 0.06;
  int line = tip ? 6 : 4, gap = R < 30.0 ? 6 : R < 50.0 ? 12 : R < 80.0 ? 15 : 17;
  float r0 = R - float(gap);
  bool outer = d > R - 0.5 && d <= R + 0.5, inner = d > r0 - 0.5 && d <= r0 + 0.5;
  if (kind == 2) {                                     /* a portal's rims are broken and turn against each other */
    outer = d > R - 1.5 && d <= R + 0.5 && fract(turn * 5.0) < 0.72;
    inner = d > r0 - 0.5 && d <= r0 + 0.5 && fract((atan(q.y, q.x) - vC.x) / TAU * 7.0) < 0.6;
  }
  if (outer) { ink(rp, tip ? 6 : 5, 1.0); return; }
  if (inner) { ink(rp, line, 1.0); return; }
  if (R > 50.0 && kind != 2 && d > R - 3.5 && d <= R - 2.5) { ink(rp, 3, 1.0); return; }
  if (d > r0 && d < R) { if (tap(q, vA.w, R, 0) >= 1.5) { ink(rp, tip ? 7 : 5, 1.0); return; } }
  else if (d < r0 && tap(q, vC.x, R, 1) >= 1.5) { ink(rp, line, 1.0); return; }
  /* a faint ground, so it reads as one disc */
  if (d < R && bayer(p) < 0.5) { ink(rp, d > r0 ? 2 : 1, 0.55); return; }
  discard;
}`;
