/** GLSL shared by the hall's materials, its sunbeams and its dust. World space: y up, the throne towards -z. */

/** Direction towards the moon. The same one lit the bake, so the beams meet the baked patches of light. */
export const SUN: [number, number, number] = [0.4974, 0.5173, -0.6964];

/**
 * 1 where the sun reaches a point in the hall, 0 in shadow: follows the ray to the wall it leaves through and checks
 * whether a window is there. Cheaper and sharper than a shadow map, because only the windows let light in.
 */
export const SUNLIT = /* glsl */ `
const vec3 SUN = vec3(${SUN.join(", ")});
float arch(vec2 p, float r, float spring, float sill, float soft) {
  float d = p.y > spring ? length(vec2(p.x, p.y - spring)) - r : max(abs(p.x) - r, sill - p.y);
  return 1.0 - smoothstep(-soft, soft, d);
}
float sunlit(vec3 p) {
  vec2 o = vec2(p.x, -p.z - 12.7);
  vec2 s = vec2(SUN.x, -SUN.z);
  float a = dot(s, s), b = dot(o, s), c = dot(o, o) - 49.0;
  float disc = b * b - a * c;
  if (disc > 0.0 && abs(p.x) < 7.0) {
    float t = (-b + sqrt(disc)) / a;
    vec2 h = o + s * t;
    if (t > 0.0 && h.y > 0.0) {
      float u = atan(h.x, h.y) * 7.0;
      float bay = clamp(floor(u / 4.398 + 0.5), -2.0, 2.0);
      return arch(vec2(u - bay * 4.398, p.y + SUN.y * t), 1.72, 6.55, 1.05, 0.12);
    }
  }
  float t = max(0.0, (7.0 - p.x) / SUN.x);
  vec3 h = p + SUN * t;
  float y = -h.z;
  float yc = y > 7.0 ? 9.5 : -18.2 + 5.6 * clamp(floor((y + 21.0) / 5.6), 0.0, 4.0);
  if (h.y > 10.3) return arch(vec2(y - yc, h.y), 1.6, 11.0, 10.4, 0.12);
  float inner = p.x > 7.0 ? 1.0 : arch(vec2(y - yc, h.y), 2.1, 6.72, 0.0, 0.12);
  t = max(0.0, (12.5 - p.x) / SUN.x);
  h = p + SUN * t;
  y = -h.z;
  yc = y > 7.0 ? 9.5 : -18.2 + 5.6 * clamp(floor((y + 21.0) / 5.6), 0.0, 4.0);
  return inner * arch(vec2(y - yc, h.y), 1.2, 6.2, 1.7, 0.1);
}`;

export const FULLSCREEN = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Marches from the camera to the first surface and gathers sunlight scattered by the hazy air. */
export const BEAMS = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uInverse;
uniform vec3 uEye;
uniform float uTime;
varying vec2 vUv;
${SUNLIT}
float haze(vec3 p) {
  p += vec3(uTime * 0.05, -uTime * 0.03, uTime * 0.04);
  float n = sin(p.x * 0.9 + sin(p.y * 1.3)) + sin(p.y * 1.1 + sin(p.z * 0.8 + 1.7)) + sin(p.z * 0.7 + sin(p.x * 1.2 + 4.0));
  n += 0.5 * (sin(p.x * 2.3 + p.z * 1.9) + sin(p.y * 2.7 - p.x * 1.6));
  return 0.8 + 0.2 * n;
}
void main() {
  float depth = texture2D(tDepth, vUv).x;
  vec4 far = uInverse * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 ray = far.xyz / far.w - uEye;
  float len = min(length(ray), 42.0);
  vec3 dir = normalize(ray);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float stride = len / float(STEPS);
  float gathered = 0.0;
  float shine = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = uEye + dir * stride * (float(i) + jitter);
    if (-p.z < 19.6) {
      gathered += sunlit(p) * max(0.0, haze(p));
      // The air above the hoard glows with its gold.
      shine += exp(-max(0.0, p.y - 0.8) * 0.55) * smoothstep(1.8, 5.5, abs(p.x)) * max(0.0, haze(p + 7.0));
    }
  }
  float g = 0.5;
  float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(dir, SUN), 1.5);
  gl_FragColor = vec4(gathered * stride * phase, len, shine * stride, 1.0);
}`;

/** Lays the beams and a cool haze over the picture. */
export const COMBINE = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBeams;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 beams = vec3(0.0);
  float total = 0.0;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    float w = exp(-0.3 * float(x * x + y * y));
    beams += texture2D(tBeams, vUv + vec2(x, y) * uTexel).xyz * w;
    total += w;
  }
  beams /= total;
  vec3 color = texture2D(tScene, vUv).rgb;
  float fog = 1.0 - exp(-beams.y * 0.0045);
  color = mix(color, vec3(0.022, 0.011, 0.045), fog) + vec3(0.46, 0.36, 1.0) * beams.x * 0.0036 + vec3(1.0, 0.50, 0.16) * beams.z * 0.0014;
  gl_FragColor = vec4(color, 1.0);
}`;

/** After tone mapping: a little more contrast, violet in the shadows, a soft vignette and grain against banding. */
export const GRADE = /* glsl */ `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  // A light sharpening, limited so edges don't get halos.
  vec2 px = 1.0 / vec2(textureSize(tDiffuse, 0));
  vec3 around = (texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb) * 0.25;
  c = max(vec3(0.0), c + clamp((c - around) * 0.55, -0.06, 0.06));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.68);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.2);
  c += mix(vec3(0.000, -0.003, 0.012), vec3(0.008, 0.002, -0.006), smoothstep(0.1, 0.65, l));
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.75;
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

/** An equirectangular picture of the surroundings, stored as the fourth root of its light. */
export const PANORAMA_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
export const PANORAMA = /* glsl */ `
uniform sampler2D tMap;
uniform float uMax;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = texture2D(tMap, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5)).rgb;
  c *= c;
  c *= c * uMax;
#ifdef NIGHT
  // Stars and the moon are drawn here, because a panorama is too coarse for them.
  vec2 sky = vec2(atan(d.z, d.x) * 70.0, asin(clamp(d.y, -1.0, 1.0)) * 90.0);
  vec2 cell = floor(sky);
  vec3 dice = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
  float near = length(fract(sky) - 0.25 - 0.5 * dice.xy);
  c += vec3(0.85, 0.82, 1.0) * smoothstep(0.11, 0.0, near) * pow(dice.z, 7.0) * 3.0 * smoothstep(0.02, 0.25, d.y);
  float moon = dot(d, normalize(vec3(0.4974, 0.5173, -0.6964)));
  c += vec3(0.95, 0.92, 1.0) * 5.0 * smoothstep(0.99925, 0.9994, moon) + vec3(0.30, 0.20, 0.80) * pow(max(0.0, moon), 60.0) * 0.5;
#endif
  gl_FragColor = vec4(c, 1.0);
}`;

export const FLAME_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  // Upright, turned to the camera around the vertical axis only.
  vec4 center = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 to = normalize(vec3(cameraPosition.x - center.x, 0.0, cameraPosition.z - center.z));
  vec3 side = vec3(to.z, 0.0, -to.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(center.xyz + side * position.x + vec3(0.0, position.y, 0.0), 1.0);
}`;
export const FLAME = /* glsl */ `
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 9.1) * 0.15; }
void main() {
  vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
  float t = uTime * 1.5 + uSeed;
  p.x += (fbm(vec2(p.x * 1.6 + uSeed, p.y * 2.0 - t)) - 0.5) * 1.1 * p.y;
  float width = 0.62 * pow(1.0 - p.y, 0.75) * smoothstep(-0.05, 0.16, p.y);
  float tongues = fbm(vec2(p.x * 3.4 + uSeed, p.y * 2.4 - t * 1.7));
  float body = smoothstep(0.0, 0.55, width - abs(p.x) + (tongues - 0.55) * 0.75 * (0.35 + p.y));
  vec3 color = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.52, 0.12), smoothstep(0.15, 0.6, body));
  color = mix(color, vec3(1.0, 0.86, 0.52), smoothstep(0.55, 1.0, body) * (1.0 - p.y * 0.7));
  gl_FragColor = vec4(color * body * 5.0, body);
}`;

/** Dust: hardly visible in the shade, glittering inside the sunbeams. */
export const DUST_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uScale;
attribute float aSeed;
varying float vLight;
${SUNLIT}
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.11 + aSeed * 40.0) * 0.7;
  p.z += cos(uTime * 0.09 + aSeed * 63.0) * 0.7;
  p.y = mod(p.y + uTime * (0.03 + 0.05 * aSeed), 9.0);
  vec4 view = viewMatrix * vec4(p, 1.0);
  vLight = (0.05 + sunlit(p)) * (0.45 + 0.55 * sin(uTime * (0.6 + aSeed) + aSeed * 90.0)) * smoothstep(0.8, 2.5, -view.z);
  gl_PointSize = clamp(uScale * (0.010 + 0.014 * aSeed) / -view.z, 1.0, 9.0);
  gl_Position = projectionMatrix * view;
}`;
export const DUST = /* glsl */ `
varying float vLight;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vec3(0.72, 0.64, 1.0) * max(0.0, vLight) * smoothstep(0.5, 0.05, d) * 1.1, 1.0);
}`;

/** Candle flames: small upright drops of light. */
export const CANDLE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uScale;
varying float vFlicker;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  float seed = dot(position, vec3(12.7, 7.1, 3.3));
  vFlicker = 0.86 + 0.09 * sin(uTime * 11.0 + seed) + 0.05 * sin(uTime * 23.0 + seed * 2.0);
  gl_PointSize = min(uScale * 0.34 * vFlicker / -view.z, 90.0);
  gl_Position = projectionMatrix * view;
}`;
export const CANDLE = /* glsl */ `
varying float vFlicker;
void main() {
  vec2 p = (gl_PointCoord - vec2(0.5, 0.56)) * 2.0;
  float pinch = mix(0.13, 0.03, clamp(-p.y * 2.2, 0.0, 1.0));
  float flame = smoothstep(1.0, 0.2, length(vec2(p.x / pinch, p.y / 0.36)));
  float glow = pow(max(0.0, 1.0 - length(p)), 3.0) * 0.22;
  gl_FragColor = vec4((vec3(1.0, 0.72, 0.34) * flame * 3.5 + vec3(1.0, 0.45, 0.14) * glow) * vFlicker, 1.0);
}`;
