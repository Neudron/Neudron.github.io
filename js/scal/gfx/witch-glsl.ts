/* Fragment shaders for the witch part (S3). Every colour comes from uR[8] (RAMP.blood), snapped to whole world px.
   HEAD from js/exo/gfx/post.ts provides #version 300 es, vUV, vP, frag and bayer(). */

const HELPERS = `
uniform vec3 uR[8];
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rampStep(float v, float b) {
  float s = clamp(v, 0.0, 0.9999) * 7.0;
  float f = clamp((fract(s) - 0.58) / 0.42, 0.0, 1.0);
  return floor(s) + step(b, f);
}
vec3 ramp(float v, float b) {
  int i = int(clamp(rampStep(v, b), 0.0, 7.0));
  return uR[i];
}
vec3 rcol(int i) { return uR[clamp(i, 0, 7)]; }
`;

/* Forcefield ring at radius uA.z (normally 40). Quiet at rest (step 4-5, nearly empty inside); bright only on hurt/shield.
   uA: (cx, cy, r, shield01)
   uB: (time, hurt01, hurtAngle, modeFlags)  modeFlags: 0 normal, 1 introIgnite, 2 breakCrack, 3 desperationCorona
   uC: (lightPass, phaseParam, extra, alpha)
   uN: beam-noise.png (R=ray, G=streak, B=harsh) */
export const FIELD = `
uniform sampler2D uN;
uniform vec4 uA, uB, uC;
${HELPERS}
void main() {
  vec2 px = floor(vP) + 0.5;
  vec2 d = px - floor(uA.xy) - 0.5;
  float R = uA.z, shield = uA.w;
  float time = uB.x, hurt = uB.y, hAng = uB.z, mode = uB.w;
  float light = uC.x, param = uC.y, alpha = uC.w;
  float b = bayer(px);
  float dist = length(d);
  float ang = atan(d.y, d.x);
  float uAng = ang / 6.2831853 + 0.5;

  /* hurt ripple: wave leaves the side the blow came from */
  float dAng = abs(mod(ang - hAng + 3.14159265, 6.2831853) - 3.14159265);
  float ripple = hurt > 0.01 ? sin(dAng * 5.0 - (1.0 - hurt) * 26.0) * exp(-dAng * 1.1) * hurt * 3.0 : 0.0;
  float rad = dist - ripple;

  if (mode > 2.5) {
    /* Desperation: field shattered into a corona of flame tongues still hugging r = 40 */
    float n1 = texture(uN, vec2(uAng * 3.0 + time * 0.25, rad * 0.025 - time * 1.4)).r;
    float n2 = texture(uN, vec2(uAng * 6.0 - time * 0.18, rad * 0.04 - time * 2.1)).b;
    float tongue = (n1 * 0.65 + n2 * 0.35) * 14.0 + 2.5 * sin(ang * 9.0 + time * 5.0);
    float outer = R + tongue;
    float inner = R - 3.0;
    if (rad < inner || rad > outer) discard;
    float k = 1.0 - clamp((rad - inner) / max(outer - inner, 1.0), 0.0, 1.0);
    if (light > 0.5) {
      if (k < 0.72) discard;
      frag = vec4(rcol(6) * 0.48 * alpha, 1.0);
      return;
    }
    vec3 col = k > 0.88 ? rcol(6) : k > 0.64 ? rcol(5) : k > 0.38 ? rcol(4) : k > 0.16 ? rcol(3) : rcol(2);
    float edgeFade = step(b, alpha * smoothstep(0.0, 0.28, k));
    if (edgeFade < 0.5) discard;
    frag = vec4(col, 1.0);
    return;
  }

  /* Intro ignition: arc sweeps round from bottom-front and burns open */
  if (mode > 0.5 && mode < 1.5) {
    float nIgn = texture(uN, vec2(uAng * 2.0, time * 0.5)).r;
    float open = param * 1.25 - 0.1;
    if (step(abs(mod(ang - 1.5708 + 3.14159265, 6.2831853) - 3.14159265) / 3.14159265, open + (nIgn - 0.5) * 0.18) < 0.5) discard;
  }

  /* Break crack: jagged angular gaps pulse open and knit back */
  float crackGap = 0.0;
  if (mode > 1.5 && mode < 2.5) {
    float sector = abs(fract(uAng * 7.0 + sin(floor(rad * 0.25) * 2.1) * 0.08) - 0.5);
    float width = 0.24 * param;
    if (sector < width && rad > R - 9.0 && rad < R + 6.0) discard;
    if (sector < width + 0.06 && rad > R - 9.0 && rad < R + 6.0) crackGap = 1.0;
  }

  float energy = texture(uN, vec2(uAng * 2.0 - time * 0.25, rad * 0.03 + time * 0.4)).r;
  float streak = texture(uN, vec2(uAng * 4.0 + time * 0.35, rad * 0.05)).g;
  float isLit = max(hurt, shield);
  float rimW = mix(2.0, 3.0, shield);
  float dRim = abs(rad - (R - 1.0));
  float inFill = step(rad, R - 1.0);

  if (light > 0.5) {
    /* Only bloom when hurt or shield is up — never wash her pink at rest */
    if (isLit < 0.05 && crackGap < 0.5) discard;
    float hot = step(dRim, rimW * 0.5 + (shield > 0.5 ? 0.5 : 0.0));
    float glow = hot * (0.38 * shield + 0.45 * hurt + 0.25 * crackGap);
    if (glow < 0.05) discard;
    vec3 lc = (shield > 0.5 && dRim < 0.8) ? rcol(7) : (hurt > 0.3 && abs(ripple) > 0.5) ? rcol(7) : rcol(6);
    frag = vec4(lc * glow * alpha, 1.0);
    return;
  }

  if (rad > R + 1.0) discard;
  /* Crisp 2 px quiet ring at step 4-5; bright step 6-7 only on hurt or shield */
  if (dRim <= rimW * 0.5) {
    float hi = energy * 0.45 + streak * 0.35 + crackGap * 0.4;
    vec3 c;
    if (hurt > 0.15 && abs(ripple) > 0.45) c = rcol(7);
    else if (shield > 0.2) c = (hi > 0.65 || shield > 0.75) ? rcol(6) : rcol(5);
    else c = hi > 0.48 ? rcol(5) : rcol(4);
    if (alpha < 0.99 && step(b, alpha) < 0.5) discard;
    frag = vec4(c, 1.0);
    return;
  }
  /* Darker inner band right beneath the ring (steps 1-2) */
  float innerDist = (R - 1.0 - rimW * 0.5) - rad;
  float bandW = mix(4.0, 6.0, shield);
  if (innerDist >= 0.0 && innerDist < bandW) {
    float band = 1.0 - innerDist / bandW;
    float crawl = step(0.62, energy * 0.65 + streak * 0.45);
    vec3 c = crawl > 0.5 ? rcol(shield > 0.4 ? 4 : 3) : (band > 0.5 ? rcol(2) : rcol(1));
    if (step(b, alpha * (0.35 + 0.35 * band + 0.2 * shield)) < 0.5) discard;
    frag = vec4(c, 1.0);
    return;
  }
  /* Nearly empty inside (strictly behind her body, max step 2) */
  if (inFill > 0.5) {
    float fVal = 0.05 + 0.08 * shield + 0.12 * hurt;
    if (step(b, fVal * alpha) < 0.5) discard;
    frag = vec4((energy > 0.72 && isLit > 0.1) ? rcol(2) : rcol(1), 1.0);
    return;
  }
  discard;
}`;

/* Mantle: at most 9 quiet flame tongues (8-16 px long, steps 2-4) under her feet and behind her back.
   uA: (cx, cy, rage01, cast01)
   uB: (time, alpha, 0, 0) */
export const MANTLE = `
uniform sampler2D uN;
uniform vec4 uA, uB, uC;
${HELPERS}
void main() {
  vec2 px = floor(vP) + 0.5;
  vec2 d = px - floor(uA.xy) - 0.5;
  float rage = uA.z, castK = uA.w;
  float time = uB.x, alpha = uB.y;
  float scale = 0.72 + 0.28 * max(rage, castK);
  float hit = 0.0;
  /* 9 discrete flame tongues rising from under her hem & behind shoulders */
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float bx = (fi - 4.0) * 4.5;
    float by = (i == 0 || i == 8) ? 2.0 : (i == 1 || i == 7) ? 10.0 : 18.0;
    float len = (8.0 + 7.0 * fract(sin(fi * 19.3) * 43.1)) * scale;
    float sway = sin(time * 4.2 + fi * 1.7) * 2.0;
    float up = by - d.y;
    if (up < 0.0 || up > len) continue;
    float t = up / len; /* 0 base, 1 tip */
    float cx = bx + sway * t * t;
    float hw = (1.0 - t) * (2.5 + 0.8 * fract(fi * 0.37));
    if (abs(d.x - cx) <= hw) hit = max(hit, 1.0 - t);
  }
  if (hit <= 0.0) discard;
  if (alpha < 0.99 && step(bayer(px), alpha) < 0.5) discard;
  /* Steps 2 to 4 only, quiet behind her body */
  vec3 col = (hit > 0.62 && castK > 0.2) ? rcol(4) : hit > 0.32 ? rcol(3) : rcol(2);
  frag = vec4(col, 1.0);
}`;

/* Sprite shader for her body (1:1 nearest) with:
   - crisp 1 px fire-side rim light
   - 1-2 px flight lean shear
   - white silhouette strobe (break)
   - hood burn-off dissolve (intro)
   - horizontal fold into a 1 px white vertical line (teleOut / teleIn)
   uA: (cellX, cellY, cellW, cellH) in texture UV 0..1
   uB: (time, leanPx, whiteStrobe, burnProgress)
   uC: (teleFold, tintMode, alpha, faceSign)  tintMode: 0 normal, 1..6 afterimage ramp index
   uD: (rectX, rectY, rectW, rectH) in world px */
export const BODY = `
uniform sampler2D uTex, uN;
uniform vec4 uA, uB, uC, uD;
${HELPERS}
void main() {
  vec2 px = floor(vP) + 0.5;
  vec2 rel = px - uD.xy; /* 0..cellW, 0..cellH */
  float time = uB.x, lean = uB.y, strobe = uB.z, burn = uB.w;
  float tele = uC.x, tint = uC.y, alpha = uC.z, face = uC.w;

  /* Tele fold: compress horizontally into a bright 1-2 px vertical line at center */
  if (tele > 0.01) {
    float halfSpan = max(0.5, (1.0 - tele) * uD.z * 0.5);
    float cx = uD.z * 0.5;
    float dx = rel.x - cx;
    if (abs(dx) > halfSpan) discard;
    if (tele > 0.86) {
      /* Final vertical line of white stretching slightly taller */
      frag = vec4(rcol(7), 1.0);
      return;
    }
    rel.x = cx + dx / max(1.0 - tele, 0.05);
  }

  /* Integer pixel lean: head leans 1..2 px into flight direction relative to hem */
  float ny = rel.y / uD.w;
  float shear = floor(lean * (1.0 - ny * 1.15) + 0.5);
  vec2 sp = floor(vec2(rel.x - shear, rel.y));
  if (sp.x < 0.0 || sp.y < 0.0 || sp.x >= uD.z || sp.y >= uD.w) discard;

  vec2 texel = uA.zw / vec2(uD.z, uD.w);
  vec2 uv = uA.xy + (sp + 0.5) * texel;
  vec4 s = texture(uTex, uv);

  /* Afterimage copy: flat ramp colour silhouette */
  if (tint > 0.5) {
    if (s.a < 0.5) discard;
    int idx = int(clamp(tint, 0.0, 7.0));
    if (step(bayer(px), alpha) < 0.5) discard;
    frag = vec4(uR[idx], 1.0);
    return;
  }

  /* Hood burn-off dissolve from top down with burning edge */
  if (burn > 0.001) {
    float bn = texture(uN, sp / 60.0 + vec2(0.0, time * 0.25)).r;
    float cut = (1.0 - ny) * 0.72 + bn * 0.35;
    if (cut < burn) discard;
    if (s.a > 0.5 && cut < burn + 0.09) {
      frag = vec4(cut < burn + 0.04 ? rcol(7) : rcol(5), 1.0);
      return;
    }
  }

  /* White strobe silhouette during break mode */
  if (strobe > 0.5 && s.a > 0.5) {
    frag = vec4(rcol(7), 1.0);
    return;
  }

  /* Tele flash near full fold */
  if (tele > 0.45 && s.a > 0.5) {
    vec3 c = tele > 0.65 ? rcol(7) : mix(s.rgb, rcol(7), 0.7);
    frag = vec4(c, 1.0);
    return;
  }

  /* 1 px dark outline of blood[0] so grey hair, dark robe & gold trim read sharply */
  if (s.a < 0.5) {
    float l = sp.x > 0.0 ? texture(uTex, uv - vec2(texel.x, 0.0)).a : 0.0;
    float r = sp.x < uD.z - 1.0 ? texture(uTex, uv + vec2(texel.x, 0.0)).a : 0.0;
    float u = sp.y > 0.0 ? texture(uTex, uv - vec2(0.0, texel.y)).a : 0.0;
    float d = sp.y < uD.w - 1.0 ? texture(uTex, uv + vec2(0.0, texel.y)).a : 0.0;
    if (max(max(l, r), max(u, d)) > 0.5) {
      if (alpha < 0.99 && step(bayer(px), alpha) < 0.5) discard;
      frag = vec4(rcol(0), 1.0);
      return;
    }
    discard;
  }

  /* Untouched 1:1 sheet pixels — never dither over her body when opaque */
  if (alpha < 0.99 && step(bayer(px), alpha) < 0.5) discard;
  frag = vec4(s.rgb, 1.0);
}`;

/* Cast seal ornament behind her: 1 px lines at step 4, runes at step 5. No bloom wash.
   uA: (cx, cy, r, k)
   uB: (time, rot, atlasOX, atlasOY)
   uC: (atlasW, atlasH, lightPass, alpha) */
export const SEAL = `
uniform sampler2D uS;
uniform vec4 uA, uB, uC;
${HELPERS}
void main() {
  vec2 px = floor(vP) + 0.5;
  vec2 d = px - floor(uA.xy) - 0.5;
  float R = uA.z, k = uA.w;
  float rot = uB.y, ox = uB.z, oy = uB.w;
  float aw = uC.x, ah = uC.y, alpha = uC.w;

  /* Inverse-rotate world px to atlas space so rotated glyphs stay pixel-crisp */
  float cs = cos(-rot), sn = sin(-rot);
  vec2 l = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  float dist = length(l);
  float openR = R * clamp(k, 0.0, 1.0);
  if (dist > openR + 2.0) discard;

  vec2 cellPx = vec2(ox, oy) + vec2(R, R) + l;
  if (cellPx.x < ox || cellPx.y < oy || cellPx.x >= ox + R * 2.0 + 1.0 || cellPx.y >= oy + R * 2.0 + 1.0) discard;
  vec2 m = texture(uS, cellPx / vec2(aw, ah)).rg;
  float ring = step(abs(dist - openR + 1.0), 0.5);
  float ink = max(max(m.r, m.g), ring);
  if (ink < 0.5) discard;

  /* Ornament only: runes at step 5, 1 px lines & ring at step 4 */
  vec3 c = m.r > 0.5 ? rcol(5) : rcol(4);
  if (alpha < 0.99 && step(bayer(px), alpha) < 0.5) discard;
  frag = vec4(c, 1.0);
}`;

/* Torn wake trail when she dashes.
   uA: (x0, y0, x1, y1) tail -> head
   uB: (time, halfW, alpha, lightPass) */
export const WAKE = `
uniform sampler2D uN;
uniform vec4 uA, uB;
${HELPERS}
void main() {
  vec2 px = floor(vP) + 0.5;
  vec2 seg = uA.zw - uA.xy;
  float len = length(seg);
  if (len < 1.0) discard;
  vec2 dir = seg / len;
  vec2 rel = px - uA.xy;
  float along = dot(rel, dir);
  if (along < 0.0 || along > len) discard;
  float across = dot(rel, vec2(-dir.y, dir.x));
  float t = along / len; /* 0 tail, 1 head */
  float hw = uB.y * pow(t, 0.75);
  float ad = abs(across) / max(hw, 1.0);
  if (ad > 1.0) discard;

  float time = uB.x, alpha = uB.z, light = uB.w;
  float n = texture(uN, vec2(along * 0.012 - time * 2.2, across * 0.045)).g;
  float tear = texture(uN, vec2(along * 0.022 - time * 3.4, across * 0.075 + 0.3)).r;
  float cut = ad + (1.0 - t) * 0.62 + (tear - 0.5) * 0.55;
  if (cut > 0.86 && n < 0.6) discard;
  if (light > 0.5) {
    if (ad > 0.45 || t < 0.45) discard;
    frag = vec4(rcol(5) * 0.45 * t * alpha, 1.0);
    return;
  }
  vec3 c = (ad < 0.25 && n > 0.45 && t > 0.62) ? rcol(6) : n > 0.5 ? rcol(4) : rcol(2);
  if (step(bayer(px), alpha * t * t) < 0.5) discard;
  frag = vec4(c, 1.0);
}`;

/* Burning title card shader (Infernum SCalIntroLetterShader idea):
   uT: text mask canvas (alpha > 0.5 = letter pixel)
   uA: (rectX, rectY, rectW, rectH)
   uB: (time, ageTicks, igniteProgress, blowProgress)
   uC: (lightPass, 0, 0, 0) */
export const TITLE = `
uniform sampler2D uT, uN;
uniform vec4 uA, uB, uC;
${HELPERS}
void main() {
  vec2 px = floor(vP) + 0.5;
  vec2 rel = px - uA.xy;
  vec2 uv = rel / uA.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;

  float time = uB.x, ignite = uB.z, blow = uB.w;
  float light = uC.x;
  float b = bayer(px);

  /* Blow away left-to-right into drifting embers */
  vec2 sampleUv = uv;
  if (blow > 0.0) {
    float erode = uv.x + (texture(uN, uv * vec2(4.0, 2.0)).r - 0.5) * 0.25;
    float drift = max(0.0, blow * 1.4 - erode);
    sampleUv.x -= drift * 0.06;
    sampleUv.y += drift * 0.04 * sin(time * 8.0 + px.x * 0.15);
    if (sampleUv.x < 0.0 || sampleUv.y < 0.0 || sampleUv.x > 1.0 || sampleUv.y > 1.0) discard;
    if (drift > 0.18 + texture(uN, uv * vec2(8.0, 4.0) - vec2(time * 0.6, 0.0)).b * 0.22) discard;
  }

  float mask = texture(uT, sampleUv).a;
  if (mask < 0.5) discard;

  /* Ignite left to right */
  float front = ignite * 1.18;
  if (uv.x > front) discard;
  float ignEdge = clamp((front - uv.x) / 0.12, 0.0, 1.0);

  /* SCalIntroLetterShader shimmer: red/orange/white wave pulsing upward */
  float n = texture(uN, vec2(uv.x * 3.5 - time * 0.25, uv.y * 2.2 + time * 0.55)).r;
  float wave = (sin(time * 9.0 + uv.x * 18.0 + 1.57) * 0.5 + 0.5) * 0.45;
  wave += (sin(time * -13.0 - uv.y * 7.1 + 1.57)) * 0.3;
  float bright = clamp(wave * 0.55 + n * 0.55 + (1.0 - ignEdge) * 0.65, 0.0, 1.0);
  /* Slight taper at bottom of letters */
  float taper = uv.y > 0.8 ? (1.0 - uv.y) / 0.2 : 1.0;
  bright *= (0.45 + 0.55 * taper);

  if (light > 0.5) {
    if (bright < 0.62 && ignEdge > 0.85) discard;
    frag = vec4(rcol(ignEdge < 0.5 ? 7 : 5) * 0.55, 1.0);
    return;
  }

  vec3 col;
  if (ignEdge < 0.35) col = rcol(7);
  else if (bright > 0.78) col = rcol(7);
  else if (bright > 0.58) col = rcol(6);
  else if (bright > 0.38) col = rcol(5);
  else if (bright > 0.20) col = rcol(4);
  else col = rcol(3);

  float fadeOut = 1.0 - smoothstep(0.75, 1.0, blow);
  if (step(b, fadeOut) < 0.5) discard;
  frag = vec4(col, 1.0);
}`;
