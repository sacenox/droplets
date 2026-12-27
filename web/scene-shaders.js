const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
`;

const COMMON = `
const float PI = 3.14159265359;
const vec3 KEY_DIR = normalize(vec3(-21.5, 16.8, 20.0));
const vec3 CABINET_KEY_DIR = normalize(vec3(-4.2, 10.5, 9.5));
const vec3 KEY_COLOR = vec3(1.0, 0.78, 0.50) * 2.95;
const vec3 FILL_DIR = normalize(vec3(13.0, 3.5, 34.0));
const vec3 FILL_COLOR = vec3(0.96, 0.84, 0.70) * 0.36;
const vec3 RIM_L_DIR = normalize(vec3(-19.0, 13.0, -9.0));
const vec3 RIM_R_DIR = normalize(vec3(15.0, 15.0, -12.0));
const vec3 RIM_COLOR = vec3(0.68, 0.80, 0.96) * 0.44;
const vec3 BULB_POS = vec3(-10.42, 5.15, -0.18);
const vec3 BULB_COLOR = vec3(1.0, 0.68, 0.32) * 7.2;
const vec3 SCONCE_POS = vec3(3.7, 4.45, -13.15);
const vec3 SCONCE_COLOR = vec3(1.0, 0.74, 0.38) * 14.5;

vec3 envRadiance(vec3 d, float rough) {
  vec3 floorBounce = vec3(0.085, 0.058, 0.036);
  vec3 wallSlate = vec3(0.045, 0.078, 0.112);
  vec3 ceiling = vec3(0.032, 0.048, 0.068);
  vec3 col = mix(floorBounce, wallSlate, smoothstep(-0.35, 0.15, d.y));
  col = mix(col, ceiling, smoothstep(0.25, 0.85, d.y));
  float keyFocus = mix(42.0, 2.2, rough * rough);
  float fillFocus = mix(14.0, 1.5, rough * rough);
  col += KEY_COLOR * 0.42 * pow(max(dot(d, KEY_DIR), 0.0), keyFocus);
  col += FILL_COLOR * 0.45 * pow(max(dot(d, FILL_DIR), 0.0), fillFocus);
  col += RIM_COLOR * 0.38 * pow(max(dot(d, RIM_L_DIR), 0.0), mix(18.0, 2.0, rough));
  col += RIM_COLOR * 0.32 * pow(max(dot(d, RIM_R_DIR), 0.0), mix(18.0, 2.0, rough));
  return col;
}

vec3 display(vec3 c) {
  c *= vec3(1.05, 0.97, 0.86) * 0.94;
  c = max(c, vec3(0.0));
  vec3 a = c * (2.51 * c + 0.03);
  vec3 b = c * (2.43 * c + 0.59) + 0.14;
  c = clamp(a / b, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;

const SHADOW = `
uniform sampler2DShadow shadows;
uniform mat4 lampView;
float lit(vec3 world, vec3 n, vec3 lightDir) {
  float slope = 1.0 - max(dot(n, lightDir), 0.0);
  vec3 p = (lampView * vec4(world + n * (0.025 + 0.045 * slope), 1.0)).xyz * 0.5 + 0.5;
  if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0 || p.z >= 1.0) return 1.0;
  float sum = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++)
    sum += texture(shadows, vec3(p.xy + (vec2(x, y) - 0.5) * 2.2 / 2048.0, p.z - 0.0007));
  return sum / 16.0;
}
`;

export const backdrop = {
  vertex: `${HEAD}
out vec2 uv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.9999, 1.0);
}`,
  fragment: `${HEAD}${COMMON}
in vec2 uv;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  float m = fbm(uv * vec2(6.0, 3.4));
  vec3 wall = mix(vec3(0.011, 0.022, 0.034), vec3(0.021, 0.040, 0.058), smoothstep(0.28, 0.76, m));
  float lampFalloff = exp(-dot((uv - vec2(0.10, 0.90)) * vec2(1.4, 1.1), (uv - vec2(0.10, 0.90)) * vec2(1.4, 1.1)) * 1.8);
  wall += vec3(0.014, 0.015, 0.013) * lampFalloff;
  wall *= mix(0.55, 1.0, smoothstep(0.0, 0.65, uv.y));
  color = vec4(display(wall), 1.0);
}`,
};

export const pbrShadow = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
uniform mat4 lampView;
uniform mat4 model;
void main() { gl_Position = lampView * model * vec4(position, 1.0); }`,
  fragment: `${HEAD}void main() {}`,
};

export const pbr = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 tangent;
layout(location=3) in vec2 texcoord;
uniform mat4 view;
uniform mat4 model;
out vec3 world;
out vec3 vNormal;
out vec4 vTangent;
out vec2 vUv;
void main() {
  vec4 w = model * vec4(position, 1.0);
  world = w.xyz;
  mat3 m3 = mat3(model);
  vNormal = m3 * normal;
  vTangent = vec4(m3 * tangent.xyz, tangent.w);
  vUv = texcoord;
  gl_Position = view * w;
}`,
  fragment: `${HEAD}${COMMON}${SHADOW}
uniform vec3 camera;
uniform vec3 slotLightPos;
uniform vec3 slotLightColor;
uniform float cabinetFocus;
uniform int drawerLightCount;
uniform vec3 drawerLightPos[12];
uniform vec3 drawerLightColor[12];
uniform sampler2D baseMap;
uniform sampler2D mrMap;
uniform sampler2D normalMap;
uniform sampler2D emissiveMap;
uniform vec4 baseColorFactor;
uniform float metallicFactor;
uniform float roughnessFactor;
uniform vec3 emissiveFactor;
uniform float normalScale;
uniform float hasNormalMap;
in vec3 world;
in vec3 vNormal;
in vec4 vTangent;
in vec2 vUv;
out vec4 color;

float dGgx(float ndh, float a2) {
  float d = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 1e-6);
}

float gSmith(float ndv, float ndl, float r) {
  float k = (r + 1.0) * (r + 1.0) * 0.125;
  float gv = ndv / (ndv * (1.0 - k) + k);
  float gl = ndl / (ndl * (1.0 - k) + k);
  return gv * gl;
}

vec3 fresnelSchlick(float cosTheta, vec3 f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 fresnelRough(float cosTheta, vec3 f0, float rough) {
  return f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 shadeLight(vec3 l, vec3 radiance, vec3 n, vec3 v, vec3 albedo, vec3 f0, float metal, float rough, float a2, float ndv) {
  float ndl = max(dot(n, l), 0.0);
  if (ndl <= 0.0) return vec3(0.0);
  vec3 h = normalize(v + l);
  float ndh = max(dot(n, h), 0.0);
  float vdh = max(dot(v, h), 0.0);
  vec3 f = fresnelSchlick(vdh, f0);
  float d = dGgx(ndh, a2);
  float g = gSmith(ndv, ndl, rough);
  vec3 spec = (d * g * f) / max(4.0 * ndv * ndl, 1e-4);
  vec3 kd = (1.0 - f) * (1.0 - metal);
  return (kd * albedo / PI + spec) * radiance * ndl;
}

void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  if (hasNormalMap > 0.5) {
    vec3 t = normalize(vTangent.xyz - n * dot(n, vTangent.xyz));
    vec3 b = cross(n, t) * vTangent.w;
    vec3 mapN = texture(normalMap, vUv).xyz * 2.0 - 1.0;
    mapN.xy *= normalScale;
    n = normalize(mat3(t, b, n) * mapN);
  }
  vec3 v = normalize(camera - world);
  float ndv = max(dot(n, v), 0.001);

  vec3 albedo = texture(baseMap, vUv).rgb * baseColorFactor.rgb;
  vec4 mr = texture(mrMap, vUv);
  float rough = clamp(mr.g * roughnessFactor, 0.04, 1.0);
  float metal = clamp(mr.b * metallicFactor, 0.0, 1.0);
  float a2 = rough * rough * rough * rough;
  vec3 f0 = mix(vec3(0.04), albedo, metal);

  vec3 keyDir = normalize(mix(KEY_DIR, CABINET_KEY_DIR, cabinetFocus));
  float keyVis = lit(world, n, keyDir);
  float inTank = step(abs(world.x), 8.6) * step(-3.6, world.y) * step(world.y, 3.45) * step(abs(world.z), 3.25);
  float cavityAo = mix(1.0, smoothstep(-2.9, 1.4, world.z) * 0.85 + 0.15, inTank);
  float backWall = smoothstep(-9.0, -13.5, world.z);
  float keyAtten = mix(mix(1.0, 0.28, backWall), 0.36, cabinetFocus);
  float shadeAo = mix(mix(0.42, 0.64, cabinetFocus), 1.0, keyVis) * cavityAo * mix(mix(1.0, 0.62, backWall), 1.0, cabinetFocus);

  vec3 total = shadeLight(keyDir, KEY_COLOR * keyVis * keyAtten, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(FILL_DIR, FILL_COLOR * mix(0.45, 1.0, cavityAo) * mix(mix(1.0, 0.45, backWall), 1.65, cabinetFocus), n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_L_DIR, RIM_COLOR * cavityAo * mix(1.0, 0.45, cabinetFocus), n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_R_DIR, RIM_COLOR * 0.85 * cavityAo * mix(1.0, 0.45, cabinetFocus), n, v, albedo, f0, metal, rough, a2, ndv);

  vec3 toBulb = BULB_POS - world;
  float dist2 = dot(toBulb, toBulb);
  vec3 bulbDir = toBulb * inversesqrt(max(dist2, 1e-4));
  float atten = 1.0 / (1.0 + 0.34 * dist2);
  float bulbVis = mix(1.0, keyVis * cavityAo, smoothstep(5.0, 12.0, dist2)) * (1.0 - cabinetFocus);
  total += shadeLight(bulbDir, BULB_COLOR * atten * bulbVis, n, v, albedo, f0, metal, rough, a2, ndv);

  if (cabinetFocus > 0.5) {
    vec3 toSconce = SCONCE_POS - world;
    float scDist2 = dot(toSconce, toSconce);
    vec3 scDir = toSconce * inversesqrt(max(scDist2, 1e-4));
    float scCone = smoothstep(-0.08, 0.28, scDir.y);
    float scAtten = scCone / (5.0 + 0.20 * scDist2);
    total += shadeLight(scDir, SCONCE_COLOR * scAtten * mix(0.28, 1.0, keyVis) * cabinetFocus, n, v, albedo, f0, metal, rough, a2, ndv);
  }

  if (dot(slotLightColor, slotLightColor) > 0.001) {
    vec3 toSlot = slotLightPos - world;
    float sdist2 = dot(toSlot, toSlot);
    float satten = 1.0 / (0.12 + 1.35 * sdist2);
    vec3 sdir = toSlot * inversesqrt(max(sdist2, 1e-4));
    total += shadeLight(sdir, slotLightColor * satten, n, v, albedo, f0, metal, rough, a2, ndv);
  }

  for (int i = 0; i < 12; i++) {
    if (i >= drawerLightCount) break;
    vec3 d = drawerLightPos[i] - world;
    float ax = abs(d.x);
    float dy = drawerLightPos[i].y - world.y;
    float az = abs(d.z);
    if (ax > 1.82 || dy < -0.45 || dy > 2.35 || az > 2.6) continue;
    float d2 = dot(d, d);
    float fade = smoothstep(1.82, 1.48, ax) * smoothstep(2.35, 1.92, dy) * smoothstep(2.6, 2.1, az);
    float datten = fade / (0.28 + 0.95 * d2);
    vec3 ddir = d * inversesqrt(max(d2, 1e-4));
    total += shadeLight(ddir, drawerLightColor[i] * datten, n, v, albedo, f0, metal, rough, a2, ndv);
    float wrap = max(dot(n, ddir) * 0.5 + 0.5, 0.0);
    total += (1.0 - metal) * albedo * drawerLightColor[i] * datten * wrap * 0.28;
    total += metal * f0 * drawerLightColor[i] * datten * 0.24;
  }

  vec3 r = reflect(-v, n);
  vec3 fEnv = fresnelRough(ndv, f0, rough);
  vec3 kdEnv = (1.0 - fEnv) * (1.0 - metal);
  vec3 floorIrr = mix(vec3(0.075, 0.058, 0.044), vec3(0.115, 0.105, 0.092), cabinetFocus);
  vec3 skyIrr = mix(vec3(0.095, 0.115, 0.145), vec3(0.135, 0.135, 0.140), cabinetFocus);
  vec3 irr = mix(floorIrr, skyIrr, n.y * 0.5 + 0.5);
  irr += KEY_COLOR * 0.06 * max(dot(n, keyDir) * 0.5 + 0.5, 0.0);
  irr *= shadeAo;
  vec3 specEnv = envRadiance(r, rough) * fEnv * (1.0 - rough * 0.48) * mix(0.55, 1.0, cavityAo);
  total += kdEnv * albedo * irr + specEnv;

  total += texture(emissiveMap, vUv).rgb * emissiveFactor;
  color = vec4(display(total), 1.0);
}`,
};

export const glass = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=3) in vec2 texcoord;
uniform mat4 view;
uniform mat4 model;
out vec3 world;
out vec3 vNormal;
out vec2 vUv;
void main() {
  vec4 w = model * vec4(position, 1.0);
  world = w.xyz;
  vNormal = mat3(model) * normal;
  vUv = texcoord;
  gl_Position = view * w;
}`,
  fragment: `${HEAD}${COMMON}
uniform vec3 camera;
uniform vec3 slotLightPos;
uniform vec3 slotLightColor;
uniform sampler2D baseMap;
uniform vec4 baseColorFactor;
uniform float roughnessFactor;
in vec3 world;
in vec3 vNormal;
in vec2 vUv;
out vec4 color;
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndv, 4.5);
  vec3 refl = envRadiance(reflect(-v, n), max(roughnessFactor, 0.04));

  vec3 hKey = normalize(v + KEY_DIR);
  vec3 hRim = normalize(v + RIM_R_DIR);
  float specKey = pow(max(dot(n, hKey), 0.0), mix(260.0, 48.0, roughnessFactor)) * 1.4;
  float specRim = pow(max(dot(n, hRim), 0.0), mix(180.0, 32.0, roughnessFactor)) * 0.55;
  vec3 highlight = KEY_COLOR * specKey + RIM_COLOR * specRim;

  vec3 toBulb = BULB_POS - world;
  float dist2 = dot(toBulb, toBulb);
  vec3 hBulb = normalize(v + toBulb * inversesqrt(max(dist2, 1e-4)));
  highlight += BULB_COLOR * (1.0 / (1.0 + 0.08 * dist2)) * pow(max(dot(n, hBulb), 0.0), 140.0) * 0.25;

  if (dot(slotLightColor, slotLightColor) > 0.001) {
    vec3 toSlot = slotLightPos - world;
    float sdist2 = dot(toSlot, toSlot);
    vec3 hSlot = normalize(v + toSlot * inversesqrt(max(sdist2, 1e-4)));
    highlight += slotLightColor * (1.0 / (0.2 + 1.2 * sdist2)) * (pow(max(dot(n, hSlot), 0.0), 90.0) * 0.35 + fresnel * 0.16);
  }

  vec4 sampled = texture(baseMap, vUv) * baseColorFactor;
  float baseAlpha = sampled.a;
  float etched = smoothstep(0.22, 0.62, baseAlpha);
  vec3 glassTint = mix(vec3(0.85, 1.02, 0.90), vec3(1.0), etched);
  vec3 tint = sampled.rgb * glassTint * (0.45 + 0.65 * max(dot(n, KEY_DIR), 0.0));
  vec3 litGlass = mix(tint, refl * 0.95, clamp(fresnel * 1.45 * (1.0 - etched * 0.65), 0.0, 0.85)) + highlight * (0.85 - etched * 0.45);
  float veilAlpha = clamp(baseAlpha * 0.55 + fresnel * (1.0 - baseAlpha * 0.45) * 0.48 + min(length(highlight) * 0.14, 0.42), 0.0, 0.92);
  float outAlpha = mix(veilAlpha, clamp(baseAlpha + fresnel * 0.22, 0.0, 0.94), etched);
  color = vec4(display(litGlass), outAlpha);
}`,
};

export const loupeLens = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=3) in vec2 texcoord;
uniform mat4 view;
uniform mat4 model;
out vec3 world;
out vec3 vNormal;
out vec3 vLocalPos;
out vec2 vUv;
void main() {
  vec4 w = model * vec4(position, 1.0);
  world = w.xyz;
  vNormal = mat3(model) * normal;
  vLocalPos = position;
  vUv = texcoord;
  gl_Position = view * w;
}`,
  fragment: `${HEAD}${COMMON}
uniform vec3 camera;
uniform vec3 slotLightPos;
uniform vec3 slotLightColor;
uniform vec2 resolution;
uniform vec2 lensCenterUv;
uniform sampler2D sceneMap;
uniform sampler2D baseMap;
uniform float roughnessFactor;
in vec3 world;
in vec3 vNormal;
in vec3 vLocalPos;
in vec2 vUv;
out vec4 color;

vec3 toLinear(vec3 s) {
  return mix(s / 12.92, pow((s + 0.055) / 1.055, vec3(2.4)), step(0.04045, s));
}

vec3 toSrgb(vec3 l) {
  l = clamp(l, 0.0, 1.0);
  return mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l));
}

void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndv, 4.2);

  float r = clamp(length(vLocalPos.xy) / 1.325, 0.0, 1.0);
  vec2 screenUv = gl_FragCoord.xy / resolution;
  vec2 delta = screenUv - lensCenterUv;
  float edgeWarp = mix(1.0, 0.72, smoothstep(0.52, 1.0, r) * r);
  vec2 sampleOffset = (delta / 1.75) * edgeWarp;
  float disp = 0.014 * r * r;
  vec2 uvR = clamp(lensCenterUv + sampleOffset * (1.0 + disp), vec2(0.001), vec2(0.999));
  vec2 uvG = clamp(lensCenterUv + sampleOffset, vec2(0.001), vec2(0.999));
  vec2 uvB = clamp(lensCenterUv + sampleOffset * (1.0 - disp), vec2(0.001), vec2(0.999));
  vec3 srgbScene = vec3(
    texture(sceneMap, uvR).r,
    texture(sceneMap, uvG).g,
    texture(sceneMap, uvB).b
  );

  vec3 glassTrans = mix(vec3(0.995, 1.0, 0.99), vec3(0.84, 0.91, 0.87), smoothstep(0.86, 1.0, r));
  vec3 base = toLinear(srgbScene) * glassTrans;

  vec3 hKey = normalize(v + KEY_DIR);
  vec3 hRim = normalize(v + RIM_R_DIR);
  float specKey = pow(max(dot(n, hKey), 0.0), mix(240.0, 48.0, roughnessFactor)) * 1.05;
  float specRim = pow(max(dot(n, hRim), 0.0), mix(160.0, 32.0, roughnessFactor)) * 0.35;
  vec3 glint = KEY_COLOR * specKey + RIM_COLOR * specRim;

  vec3 toBulb = BULB_POS - world;
  float dist2 = dot(toBulb, toBulb);
  vec3 hBulb = normalize(v + toBulb * inversesqrt(max(dist2, 1e-4)));
  glint += BULB_COLOR * (1.0 / (1.0 + 0.08 * dist2)) * pow(max(dot(n, hBulb), 0.0), 140.0) * 0.2;

  if (dot(slotLightColor, slotLightColor) > 0.001) {
    vec3 toSlot = slotLightPos - world;
    float sdist2 = dot(toSlot, toSlot);
    vec3 hSlot = normalize(v + toSlot * inversesqrt(max(sdist2, 1e-4)));
    glint += slotLightColor * (1.0 / (0.2 + 1.2 * sdist2)) * (pow(max(dot(n, hSlot), 0.0), 90.0) * 0.24 + fresnel * 0.1);
  }

  vec3 refl = envRadiance(reflect(-v, n), max(roughnessFactor, 0.03));
  vec4 veil = texture(baseMap, vUv);
  float bevelRim = smoothstep(0.88, 0.99, r);
  float rimBlend = clamp(fresnel * 0.25 + bevelRim * 0.36 + veil.a * 0.18, 0.0, 0.52);
  vec3 surface = refl * (fresnel * 0.55 + bevelRim * 0.28) + glint * 0.42 + veil.rgb * veil.a * 0.26;
  vec3 softSurface = surface / (1.0 + surface * 0.9);
  vec3 outLinear = mix(base, base * 0.88 + softSurface, rimBlend) + softSurface * 0.28;
  color = vec4(toSrgb(outLinear), 1.0);
}`,
};

export const present = {
  vertex: `${HEAD}
out vec2 uv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`,
  fragment: `${HEAD}
uniform sampler2D sourceMap;
in vec2 uv;
out vec4 color;
void main() {
  color = vec4(texture(sourceMap, uv).rgb, 1.0);
}`,
};

export const plasterShadow = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
uniform mat4 lampView;
void main() { gl_Position = lampView * vec4(position, 1.0); }`,
  fragment: `${HEAD}void main() {}`,
};

export const plaster = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 aoMat;
uniform mat4 view;
out vec3 world;
out vec3 vNormal;
out vec2 vAoMat;
void main() {
  world = position;
  vNormal = normal;
  vAoMat = aoMat;
  gl_Position = view * vec4(position, 1.0);
}`,
  fragment: `${HEAD}${COMMON}${SHADOW}
uniform vec3 camera;
uniform vec3 slotLightPos;
uniform vec3 slotLightColor;
uniform float cabinetFocus;
in vec3 world;
in vec3 vNormal;
in vec2 vAoMat;
out vec4 color;

vec3 hash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}

float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(0, 1, 57, 58) + dot(i, vec3(1, 57, 113));
  vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 113.0) * 43758.5453);
  vec4 z = mix(a, b, f.z);
  vec2 y = mix(z.xy, z.zw, f.y);
  return mix(y.x, y.y, f.x);
}

float fbm3(vec3 p) {
  return noise3(p) * 0.54 + noise3(p * 2.07 + vec3(7.3, 1.9, 4.1)) * 0.29 + noise3(p * 4.31 + vec3(19.1, 11.7, 8.3)) * 0.17;
}

float voronoiF1(vec3 x) {
  vec3 n = floor(x), f = fract(x);
  float md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 r = g + hash3(n + g) - f;
    md = min(md, dot(r, r));
  }
  return sqrt(md);
}

vec2 voronoiFacet(vec3 x) {
  vec3 n = floor(x), f = fract(x);
  float d1 = 8.0;
  float d2 = 8.0;
  vec3 bestR = vec3(0.0);
  float bestKey = 0.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 h = hash3(n + g);
    vec3 r = g + h - f;
    float d = dot(r, r);
    if (d < d1) {
      d2 = d1;
      d1 = d;
      bestR = r;
      bestKey = h.x;
    } else if (d < d2) {
      d2 = d;
    }
  }
  float angle = 6.28318 * bestKey;
  float plane = bestR.x * cos(angle) + bestR.y * sin(angle) + 0.45 * bestR.z * sin(angle * 3.0);
  float seam = smoothstep(0.0, 0.32, d2 - d1);
  return vec2(0.55 * (d1 - 0.36) + 0.38 * plane * seam, 1.0 - seam);
}

vec3 bumpNormal(vec3 pos, vec3 n, float h, float strength) {
  vec3 dpdx = dFdx(pos), dpdy = dFdy(pos);
  float dhdx = dFdx(h), dhdy = dFdy(h);
  vec3 r1 = cross(dpdy, n), r2 = cross(n, dpdx);
  float det = dot(dpdx, r1);
  if (abs(det) < 1e-8) return n;
  vec3 grad = sign(det) * (dhdx * r1 + dhdy * r2);
  return normalize(abs(det) * n - strength * grad);
}

float dGgx(float ndh, float a2) {
  float d = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 1e-6);
}

float gSmith(float ndv, float ndl, float r) {
  float k = (r + 1.0) * (r + 1.0) * 0.125;
  float gv = ndv / (ndv * (1.0 - k) + k);
  float gl = ndl / (ndl * (1.0 - k) + k);
  return gv * gl;
}

vec3 fresnelSchlick(float cosTheta, vec3 f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 fresnelRough(float cosTheta, vec3 f0, float rough) {
  return f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 shadeLight(vec3 l, vec3 radiance, vec3 n, vec3 v, vec3 albedo, vec3 f0, float metal, float rough, float a2, float ndv) {
  float ndl = max(dot(n, l), 0.0);
  if (ndl <= 0.0) return vec3(0.0);
  vec3 h = normalize(v + l);
  float ndh = max(dot(n, h), 0.0);
  float vdh = max(dot(v, h), 0.0);
  vec3 f = fresnelSchlick(vdh, f0);
  float d = dGgx(ndh, a2);
  float g = gSmith(ndv, ndl, rough);
  vec3 spec = (d * g * f) / max(4.0 * ndv * ndl, 1e-4);
  vec3 kd = (1.0 - f) * (1.0 - metal);
  return (kd * albedo / PI + spec) * radiance * ndl;
}

void main() {
  vec3 geomN = normalize(vNormal);
  if (!gl_FrontFacing) geomN = -geomN;
  float matId = vAoMat.y;
  float bakedAo = clamp(vAoMat.x, 0.12, 1.0);

  vec3 albedo;
  float rough;
  float metal = 0.0;
  vec3 n = geomN;

  if (matId > 2.5) {
    vec2 plate = fract(world.xy * 1.85);
    float seam = smoothstep(0.06, 0.0, min(min(plate.x, 1.0 - plate.x), min(plate.y, 1.0 - plate.y)));
    vec2 rv = abs(plate - 0.5);
    float rivetDist = length(rv - vec2(0.36, 0.36));
    float rivet = smoothstep(0.075, 0.03, rivetDist);
    float wear = fbm3(world * 3.5);
    albedo = mix(vec3(0.11, 0.115, 0.125), vec3(0.24, 0.23, 0.21), smoothstep(0.3, 0.78, wear));
    albedo = mix(albedo, vec3(0.34, 0.29, 0.22), rivet * 0.55);
    albedo *= 1.0 - seam * 0.45;
    rough = clamp(0.46 - rivet * 0.12 + (wear - 0.5) * 0.22, 0.22, 0.72);
    metal = 0.86;
    float h = rivet * 0.38 - seam * 0.55 + (noise3(world * 24.0) - 0.5) * 0.08;
    n = bumpNormal(world, geomN, h, 0.025);
  } else if (matId > 1.5) {
    float grain = fbm3(world * 8.5);
    float fine = noise3(world * 34.0);
    float stepIdx = floor((world.y + 3.42) / 0.15 + 0.02);
    float blockHash = fract(sin(stepIdx * 19.37 + 3.1) * 43758.5453);
    float rowEdge = smoothstep(0.08, 0.0, min(fract((world.y + 3.42) / 0.15), 1.0 - fract((world.y + 3.42) / 0.15)));
    albedo = mix(vec3(0.75, 0.705, 0.635), vec3(0.87, 0.825, 0.755), smoothstep(0.25, 0.78, grain));
    albedo *= (0.95 + 0.07 * blockHash) * (1.0 - rowEdge * 0.16);
    rough = 0.87 + 0.06 * fine;
    float h = (grain - 0.5) * 0.28 + (fine - 0.5) * 0.12 - rowEdge * 0.35;
    n = bumpNormal(world, geomN, h, 0.016);
  } else {
    float fresh = clamp(matId, 0.0, 1.0);
    float cloud = fbm3(world * 0.55);
    float chalk = fbm3(world * 3.8 + vec3(4.1, 2.3, 8.7));
    float grain = noise3(world * 19.0);
    float micro = noise3(world * 46.0);
    float tone = clamp((cloud + chalk * 0.62 - 0.48) * 1.45, 0.0, 1.0);
    albedo = mix(vec3(0.70, 0.652, 0.575), vec3(0.86, 0.815, 0.742), tone);

    float isFrontFace = smoothstep(2.90, 3.02, world.z) * smoothstep(0.75, 0.96, geomN.z);
    float isFlatFloor = smoothstep(0.55, 0.92, geomN.y);
    float carveMask = (1.0 - isFrontFace) * (1.0 - 0.82 * isFlatFloor);

    vec3 warp = world + vec3(fbm3(world * 0.58 + 3.0) - 0.5, fbm3(world * 0.58 + 11.0) - 0.5, 0.0) * 0.45;
    vec2 broadKnife = voronoiFacet(vec3(warp.x * 0.72 + warp.y * 0.36, warp.y * 1.05 - warp.x * 0.36, warp.z * 0.75));
    vec2 fineKnife = voronoiFacet(vec3(warp.x * 1.45 + warp.y * 0.78, warp.y * 2.15 - warp.x * 0.65, warp.z * 1.25));
    float knifeH = (broadKnife.x * 0.72 + fineKnife.x * 0.34) * carveMask;
    float knifeCrease = clamp(broadKnife.y * 0.55 + fineKnife.y * 0.35, 0.0, 1.0) * carveMask;
    albedo *= 1.0 - knifeCrease * 0.095;

    float sparse = noise3(world * 1.55 + vec3(13.2, 5.4, 9.1));
    float poreSize = smoothstep(0.56, 0.80, sparse) * 0.11;
    float cell = voronoiF1(world * 2.8);
    float pore = smoothstep(poreSize, max(poreSize - 0.055, 0.001), cell) * step(0.015, poreSize);
    albedo = mix(albedo, vec3(0.52, 0.46, 0.39), pore * 0.22);

    vec3 sweep = vec3(world.x * 0.65 + world.y * 0.38, world.y * 1.15 - world.x * 0.28, world.z * 2.4);
    float strokes = fbm3(sweep * 1.65);
    float chisel = fbm3(world * 8.5 + vec3(21.0, 7.0, 3.0));
    albedo = mix(albedo, albedo * vec3(1.05, 1.045, 1.035) + vec3(0.020, 0.018, 0.014), fresh * (0.45 + 0.55 * chisel));

    rough = mix(0.88, 0.94, chalk);
    float height = chalk * 0.42 + grain * 0.14 + micro * 0.06 + strokes * 0.16 + knifeH * 1.35 - pore * 0.55 + fresh * (chisel - 0.5) * 0.45;
    float bumpStrength = mix(0.036, 0.012, isFlatFloor) * mix(1.0, 0.55, isFrontFace) * (1.0 + fresh * 0.40);
    n = bumpNormal(world, geomN, height, bumpStrength);
  }

  vec3 v = normalize(camera - world);
  float ndv = max(dot(n, v), 0.001);
  float a2 = rough * rough * rough * rough;
  vec3 f0 = mix(vec3(0.032), albedo, metal);

  vec3 keyDir = normalize(mix(KEY_DIR, CABINET_KEY_DIR, cabinetFocus));
  float keyVis = lit(world, geomN, keyDir);
  float cavityZ = smoothstep(-2.85, 1.65, world.z) * 0.84 + 0.16;
  float cavityAo = cavityZ * mix(0.42, 1.0, bakedAo);
  float shadeAo = mix(0.44, 1.0, keyVis) * cavityAo;

  vec3 total = shadeLight(keyDir, KEY_COLOR * keyVis, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(FILL_DIR, FILL_COLOR * mix(0.42, 1.0, cavityAo), n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_L_DIR, RIM_COLOR * cavityAo, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_R_DIR, RIM_COLOR * 0.85 * cavityAo, n, v, albedo, f0, metal, rough, a2, ndv);

  vec3 toBulb = BULB_POS - world;
  float dist2 = dot(toBulb, toBulb);
  vec3 bulbDir = toBulb * inversesqrt(max(dist2, 1e-4));
  float atten = 1.0 / (1.0 + 0.34 * dist2);
  float bulbVis = mix(1.0, keyVis * cavityAo, smoothstep(5.0, 12.0, dist2)) * (1.0 - cabinetFocus);
  total += shadeLight(bulbDir, BULB_COLOR * atten * bulbVis, n, v, albedo, f0, metal, rough, a2, ndv);

  if (dot(slotLightColor, slotLightColor) > 0.001) {
    vec3 toSlot = slotLightPos - world;
    float sdist2 = dot(toSlot, toSlot);
    float satten = 1.0 / (0.12 + 1.35 * sdist2);
    vec3 sdir = toSlot * inversesqrt(max(sdist2, 1e-4));
    total += shadeLight(sdir, slotLightColor * satten, n, v, albedo, f0, metal, rough, a2, ndv);
  }

  vec3 r = reflect(-v, n);
  vec3 fEnv = fresnelRough(ndv, f0, rough);
  vec3 kdEnv = (1.0 - fEnv) * (1.0 - metal);
  vec3 floorIrr = vec3(0.082, 0.064, 0.048);
  vec3 skyIrr = vec3(0.098, 0.118, 0.148);
  vec3 irr = mix(floorIrr, skyIrr, n.y * 0.5 + 0.5);
  irr += KEY_COLOR * 0.065 * max(dot(n, keyDir) * 0.5 + 0.5, 0.0);
  irr *= shadeAo;
  vec3 specEnv = envRadiance(r, rough) * fEnv * (1.0 - rough * 0.48) * mix(0.55, 1.0, cavityAo);
  total += kdEnv * albedo * irr + specEnv;

  color = vec4(display(total), 1.0);
}`,
};
