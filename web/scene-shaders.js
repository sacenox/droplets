const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
`;

const COMMON = `
const float PI = 3.14159265359;
const vec3 KEY_DIR = normalize(vec3(-18.5, 19.5, 18.0));
const vec3 CABINET_KEY_DIR = normalize(vec3(-0.8, 11.5, 7.5));
const vec3 KEY_COLOR = vec3(1.0, 0.77, 0.48) * 3.15;
const vec3 FILL_DIR = normalize(vec3(14.0, 4.5, 32.0));
const vec3 FILL_COLOR = vec3(0.86, 0.82, 0.78) * 0.28;
const vec3 RIM_L_DIR = normalize(vec3(-19.0, 13.0, -9.0));
const vec3 RIM_R_DIR = normalize(vec3(15.0, 15.0, -12.0));
const vec3 RIM_COLOR = vec3(0.56, 0.72, 0.94) * 0.42;
const vec3 BULB_POS = vec3(-10.42, 5.15, -0.18);
const vec3 BULB_COLOR = vec3(1.0, 0.67, 0.30) * 8.6;
const float SCONCE_X[4] = float[4](-14.625, -4.875, 4.875, 14.625);
const float SCONCE_Y = 13.2;
const float SCONCE_Z = -51.1;
const vec3 SCONCE_COLOR = vec3(1.0, 0.72, 0.34) * 26.0;

float heroLampPool(vec3 world) {
  vec2 d = (world.xz - vec2(-1.4, 1.3)) / vec2(13.6, 10.6);
  float radial = exp(-dot(d, d) * 0.40);
  float leftBias = smoothstep(15.0, -10.5, world.x);
  return clamp(mix(0.28, 1.12, radial * (0.70 + 0.36 * leftBias)), 0.24, 1.14);
}

float bulbShadeCone(vec3 toBulb, float dist2) {
  vec3 fromBulb = -toBulb * inversesqrt(max(dist2, 1e-4));
  vec3 aim = normalize(vec3(0.56, -0.81, 0.16));
  float cone = smoothstep(-0.14, 0.56, dot(fromBulb, aim));
  return mix(1.0, cone, smoothstep(1.2, 3.2, dist2));
}

float sconceBeam(vec3 toSconce, float dist2) {
  vec3 fromS = -toSconce * inversesqrt(max(dist2, 1e-4));
  vec3 aim = normalize(vec3(0.0, -0.88, -0.47));
  float cone = smoothstep(0.04, 0.74, dot(fromS, aim));
  float xSpread = exp(-(toSconce.x * toSconce.x) * 0.017);
  return cone * (0.36 + 0.64 * xSpread);
}

vec3 envRadiance(vec3 d, float rough) {
  vec3 floorBounce = vec3(0.085, 0.056, 0.034);
  vec3 wallSlate = vec3(0.038, 0.068, 0.104);
  vec3 ceiling = vec3(0.026, 0.042, 0.064);
  vec3 col = mix(floorBounce, wallSlate, smoothstep(-0.35, 0.15, d.y));
  col = mix(col, ceiling, smoothstep(0.25, 0.85, d.y));
  float keyFocus = mix(46.0, 2.2, rough * rough);
  float fillFocus = mix(14.0, 1.5, rough * rough);
  col += KEY_COLOR * 0.42 * pow(max(dot(d, KEY_DIR), 0.0), keyFocus);
  col += FILL_COLOR * 0.40 * pow(max(dot(d, FILL_DIR), 0.0), fillFocus);
  col += RIM_COLOR * 0.40 * pow(max(dot(d, RIM_L_DIR), 0.0), mix(18.0, 2.0, rough));
  col += RIM_COLOR * 0.34 * pow(max(dot(d, RIM_R_DIR), 0.0), mix(18.0, 2.0, rough));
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
uniform sampler2D shadowsRaw;
uniform mat4 lampView;

float ignNoise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float litPenumbra(vec3 world, vec3 n, vec3 lightDir, float lightSize, float minTexels, float maxTexels) {
  float ndl = max(dot(n, lightDir), 0.0);
  float slope = 1.0 - ndl;
  vec3 p = (lampView * vec4(world + n * (0.009 + 0.026 * slope), 1.0)).xyz * 0.5 + 0.5;
  if (p.x <= 0.002 || p.x >= 0.998 || p.y <= 0.002 || p.y >= 0.998 || p.z >= 0.999 || p.z <= 0.001) return 1.0;

  float z = p.z - (0.00026 + 0.00042 * slope);
  float angle = ignNoise(gl_FragCoord.xy) * 6.2831853;
  float ca = cos(angle);
  float sa = sin(angle);
  mat2 rot = mat2(ca, -sa, sa, ca);

  float searchRadius = min(maxTexels * 0.66, 9.5) / 2048.0;
  float blockerSum = 0.0;
  float blockerCount = 0.0;
  float centerD = texture(shadowsRaw, p.xy).r;
  if (centerD < z) {
    blockerSum += centerD;
    blockerCount += 1.0;
  }
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 8.0) * searchRadius;
    float theta = fi * 2.3999632;
    vec2 off = rot * (vec2(cos(theta), sin(theta)) * r);
    float d = texture(shadowsRaw, clamp(p.xy + off, vec2(0.001), vec2(0.999))).r;
    if (d < z) {
      blockerSum += d;
      blockerCount += 1.0;
    }
  }
  if (blockerCount < 0.5) return 1.0;

  float avgBlocker = blockerSum / blockerCount;
  float dist = max(z - avgBlocker, 0.0);
  float penumbraTexels = clamp(minTexels + dist * lightSize, minTexels, maxTexels);
  float filterRadius = penumbraTexels / 2048.0;

  float sum = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 16.0) * filterRadius;
    float theta = fi * 2.3999632;
    vec2 off = rot * (vec2(cos(theta), sin(theta)) * r);
    sum += texture(shadows, vec3(clamp(p.xy + off, vec2(0.001), vec2(0.999)), z));
  }
  float shadow = sum / 16.0;
  vec2 edge = smoothstep(vec2(0.002), vec2(0.025), p.xy) * smoothstep(vec2(0.998), vec2(0.975), p.xy);
  return mix(1.0, shadow, edge.x * edge.y);
}

float lit(vec3 world, vec3 n, vec3 lightDir) {
  return litPenumbra(world, n, lightDir, 195.0, 1.25, 13.5);
}
`;

export const backdrop = {
  vertex: `${HEAD}
out vec2 uv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 1.0, 1.0);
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

const PBR_SHADE_HELPERS = `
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
`;

const PBR_SURFACE_LIGHTING = `
  vec3 keyDir = normalize(mix(KEY_DIR, CABINET_KEY_DIR, cabinetFocus));
  float keyVis = litPenumbra(world, n, keyDir, mix(195.0, 150.0, cabinetFocus), 1.25, mix(13.5, 10.5, cabinetFocus));
  float inTank = step(abs(world.x), 8.6) * step(-3.6, world.y) * step(world.y, 3.45) * step(abs(world.z), 3.25);
  float cavityAo = mix(1.0, smoothstep(-2.9, 1.4, world.z) * 0.85 + 0.15, inTank) * localCavityAo;
  float backWall = smoothstep(-22.0, -44.0, world.z);
  float lampPool = mix(heroLampPool(world), 1.0, cabinetFocus);
  float heroKeyGain = mix(lampPool, 0.14, backWall);
  float keyAtten = mix(heroKeyGain, 0.24, cabinetFocus);
  float fillGain = mix(mix(0.88 * (0.55 + 0.45 * lampPool), 0.20, backWall), 0.48, cabinetFocus);
  float rimGain = mix(mix(1.0, 0.26, backWall), 0.42, cabinetFocus);
  float backDim = mix(mix(1.0, 0.34, backWall), 1.0, cabinetFocus);
  float tableBand = smoothstep(-5.30, -5.55, world.y) * smoothstep(-5.85, -5.62, world.y) * step(-12.0, world.z);
  float plinthBox = max(abs(world.x) - 9.45, abs(world.z) - 4.05);
  float consoleBox = max(abs(world.x) - 8.45, abs(world.z - 5.65) - 1.42);
  float tableContact = 1.0 - tableBand * (0.48 * (1.0 - smoothstep(0.0, 0.65, max(plinthBox, 0.0))) + 0.52 * (1.0 - smoothstep(0.0, 0.48, max(consoleBox, 0.0))));
  float shadeAo = mix(mix(0.42, 0.58, cabinetFocus), 1.0, keyVis) * cavityAo * backDim * tableContact;

  vec3 total = shadeLight(keyDir, KEY_COLOR * keyVis * keyAtten * localCavityAo, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(FILL_DIR, FILL_COLOR * mix(0.35, 1.0, cavityAo) * fillGain, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_L_DIR, RIM_COLOR * cavityAo * rimGain, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_R_DIR, RIM_COLOR * 0.85 * cavityAo * rimGain, n, v, albedo, f0, metal, rough, a2, ndv);

  if (world.z > -24.0) {
    vec3 toBulb = BULB_POS - world;
    float dist2 = dot(toBulb, toBulb);
    vec3 bulbDir = toBulb * inversesqrt(max(dist2, 1e-4));
    float cone = bulbShadeCone(toBulb, dist2);
    float atten = cone / (1.0 + 0.24 * dist2);
    float bulbVis = mix(1.0, keyVis * cavityAo, smoothstep(4.5, 11.5, dist2)) * (1.0 - cabinetFocus);
    total += shadeLight(bulbDir, BULB_COLOR * atten * bulbVis, n, v, albedo, f0, metal, rough, a2, ndv);
  }

  if (world.z < -26.0) {
    float sconceGain = mix(0.22, 1.72, cabinetFocus);
    for (int si = 0; si < 4; si++) {
      vec3 sp = vec3(SCONCE_X[si], SCONCE_Y, SCONCE_Z);
      vec3 toSconce = sp - world;
      float scDist2 = dot(toSconce, toSconce);
      if (scDist2 > 760.0) continue;
      vec3 scDir = toSconce * inversesqrt(max(scDist2, 1e-4));
      float scBeam = sconceBeam(toSconce, scDist2);
      float scAtten = scBeam / (5.8 + 0.095 * scDist2);
      total += shadeLight(scDir, SCONCE_COLOR * scAtten * sconceGain * mix(0.38, 1.0, localCavityAo) * mix(0.45, 1.0, keyVis), n, v, albedo, f0, metal, rough, a2, ndv);
    }
  }

  if (dot(slotLightColor, slotLightColor) > 0.001 && world.z > -16.0) {
    vec3 toSlot = slotLightPos - world;
    float sdist2 = dot(toSlot, toSlot);
    float satten = 1.0 / (0.10 + 1.15 * sdist2);
    vec3 sdir = toSlot * inversesqrt(max(sdist2, 1e-4));
    total += shadeLight(sdir, slotLightColor * 1.35 * satten, n, v, albedo, f0, metal, rough, a2, ndv);
    float wrapSlot = max(dot(n, sdir) * 0.5 + 0.5, 0.0);
    total += ((1.0 - metal) * albedo * 0.18 + metal * f0 * 0.26) * slotLightColor * satten * wrapSlot * exp(-sdist2 * 0.45);
  }

  if (dot(hoverLightColor, hoverLightColor) > 0.001) {
    vec3 toHover = hoverLightPos.xyz - world;
    float hdist2 = dot(toHover, toHover);
    float spread = max(hoverLightPos.w, 0.05);
    float hatten = exp(-hdist2 * spread * 0.42) / (0.10 + spread * hdist2);
    vec3 hdir = toHover * inversesqrt(max(hdist2, 1e-4));
    total += shadeLight(hdir, hoverLightColor * 1.45 * hatten, n, v, albedo, f0, metal, rough, a2, ndv);
    float wrapHover = max(dot(n, hdir) * 0.5 + 0.5, 0.0);
    total += ((1.0 - metal) * albedo * 0.16 + metal * f0 * 0.34) * hoverLightColor * hatten * wrapHover;
  }

  for (int i = 0; i < 4; i++) {
    if (i >= drawerLightCount) break;
    vec3 d = drawerLightPos[i] - world;
    float ax = abs(d.x);
    float dy = drawerLightPos[i].y - world.y;
    float az = abs(d.z);
    if (ax > 1.42 || dy < -0.45 || dy > 1.42 || az > 2.35) continue;
    float d2 = dot(d, d);
    float fade = smoothstep(1.42, 1.08, ax) * smoothstep(-0.45, -0.10, dy) * smoothstep(1.42, 1.02, dy) * smoothstep(2.35, 1.55, az);
    float datten = fade / (0.20 + 0.78 * d2);
    vec3 ddir = d * inversesqrt(max(d2, 1e-4));
    total += shadeLight(ddir, drawerLightColor[i] * 1.45 * datten, n, v, albedo, f0, metal, rough, a2, ndv);
    float wrap = max(dot(n, ddir) * 0.5 + 0.5, 0.0);
    total += (1.0 - metal) * albedo * drawerLightColor[i] * datten * wrap * 0.54;
    total += metal * f0 * drawerLightColor[i] * datten * 0.34;
  }

  vec3 r = reflect(-v, n);
  vec3 fEnv = fresnelRough(ndv, f0, rough);
  vec3 kdEnv = (1.0 - fEnv) * (1.0 - metal);
  vec3 floorIrr = mix(vec3(0.068, 0.050, 0.036), vec3(0.052, 0.048, 0.044), cabinetFocus);
  vec3 skyIrr = mix(vec3(0.072, 0.094, 0.128), vec3(0.058, 0.072, 0.094), cabinetFocus);
  vec3 irr = mix(floorIrr, skyIrr, n.y * 0.5 + 0.5);
  irr += KEY_COLOR * mix(0.055 * lampPool, 0.022, cabinetFocus) * max(dot(n, keyDir) * 0.5 + 0.5, 0.0);
  irr *= shadeAo;
  vec3 specEnv = envRadiance(r, rough) * fEnv * (1.0 - rough * 0.48) * mix(0.45, 1.0, cavityAo) * backDim * tableContact;
  total += kdEnv * albedo * irr + specEnv;
`;

export const pbrShadow = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
uniform mat4 lampView;
uniform mat4 model;
out float vWorldX;
void main() {
  vec4 w = model * vec4(position, 1.0);
  vWorldX = w.x;
  gl_Position = lampView * w;
}`,
  fragment: `${HEAD}
uniform vec2 clipX;
in float vWorldX;
void main() {
  if (vWorldX < clipX.x || vWorldX > clipX.y) discard;
}`,
};

export const pbrInstShadow = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=4) in vec4 instPosScale;
uniform mat4 lampView;
void main() {
  vec3 w = vec3(position.x, position.y * instPosScale.w, position.z) + instPosScale.xyz;
  gl_Position = lampView * vec4(w, 1.0);
}`,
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
uniform vec4 hoverLightPos;
uniform vec3 hoverLightColor;
uniform float cabinetFocus;
uniform int drawerLightCount;
uniform vec3 drawerLightPos[4];
uniform vec3 drawerLightColor[4];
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
uniform vec2 clipX;
in vec3 world;
in vec3 vNormal;
in vec4 vTangent;
in vec2 vUv;
out vec4 color;
${PBR_SHADE_HELPERS}
void main() {
  if (world.x < clipX.x || world.x > clipX.y) discard;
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
  float localCavityAo = 1.0;
${PBR_SURFACE_LIGHTING}
  if (dot(emissiveFactor, emissiveFactor) > 0.0) {
    total += texture(emissiveMap, vUv).rgb * emissiveFactor;
  }
  color = vec4(display(total), 1.0);
}`,
};

export const pbrInst = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 tangent;
layout(location=3) in vec2 texcoord;
layout(location=4) in vec4 instPosScale;
layout(location=5) in vec4 instMeta;
uniform mat4 view;
out vec3 world;
out vec3 vNormal;
out vec4 vTangent;
out vec2 vUv;
out vec4 vInstMeta;
out float vLocalZ;
void main() {
  vec3 w = vec3(position.x, position.y * instPosScale.w, position.z) + instPosScale.xyz;
  world = w;
  vNormal = normalize(vec3(normal.x, normal.y / max(instPosScale.w, 0.01), normal.z));
  vTangent = tangent;
  vUv = texcoord;
  vInstMeta = instMeta;
  vLocalZ = position.z;
  gl_Position = view * vec4(w, 1.0);
}`,
  fragment: `${HEAD}${COMMON}${SHADOW}
uniform vec3 camera;
uniform vec3 slotLightPos;
uniform vec3 slotLightColor;
uniform vec4 hoverLightPos;
uniform vec3 hoverLightColor;
uniform float cabinetFocus;
uniform int drawerLightCount;
uniform vec3 drawerLightPos[4];
uniform vec3 drawerLightColor[4];
uniform sampler2D baseMap;
uniform sampler2D mrMap;
uniform sampler2D normalMap;
uniform sampler2D emissiveMap;
uniform sampler2D labelAtlas;
uniform vec4 labelRect;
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
in vec4 vInstMeta;
in float vLocalZ;
out vec4 color;
${PBR_SHADE_HELPERS}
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
  if (vInstMeta.x >= 0.0 && vUv.x >= labelRect.x && vUv.x <= labelRect.z && vUv.y >= labelRect.y && vUv.y <= labelRect.w) {
    vec2 luv = clamp((vUv - labelRect.xy) / (labelRect.zw - labelRect.xy), vec2(0.008), vec2(0.992));
    float idx = floor(vInstMeta.x + 0.5);
    float col = mod(idx, 12.0);
    float row = floor(idx / 12.0);
    vec4 ink = texture(labelAtlas, (vec2(col, row) + luv) / vec2(12.0, 10.0));
    albedo = mix(albedo, ink.rgb, ink.a);
  }
  vec4 mr = texture(mrMap, vUv);
  float rough = clamp(mr.g * roughnessFactor, 0.04, 1.0);
  float metal = clamp(mr.b * metallicFactor, 0.0, 1.0);
  float a2 = rough * rough * rough * rough;
  vec3 f0 = mix(vec3(0.04), albedo, metal);
  float isDrawerPlaster = step(vInstMeta.x, -0.5) * step(vInstMeta.y, 0.5);
  float isDrawerBody = step(-0.5, vInstMeta.x);
  float plasterRecess = smoothstep(-1.15, 0.95, vLocalZ) * 0.72 + 0.28;
  float bodyRecess = smoothstep(-1.05, 1.10, vLocalZ) * 0.45 + 0.55;
  float localCavityAo = mix(1.0, plasterRecess, isDrawerPlaster) * mix(1.0, bodyRecess, isDrawerBody);
${PBR_SURFACE_LIGHTING}
  vec3 em = emissiveFactor * vInstMeta.y;
  if (dot(em, em) > 0.0) {
    total += texture(emissiveMap, vUv).rgb * em;
  }
  color = vec4(display(total), 1.0);
}`,
};

export const glassInst = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=3) in vec2 texcoord;
layout(location=4) in vec4 instPosScale;
uniform mat4 view;
out vec3 world;
out vec3 vNormal;
out vec2 vUv;
void main() {
  vec3 w = position + instPosScale.xyz;
  world = w;
  vNormal = normal;
  vUv = texcoord;
  gl_Position = view * vec4(w, 1.0);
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

  vec3 hKey = normalize(v + CABINET_KEY_DIR);
  vec3 hRim = normalize(v + RIM_R_DIR);
  float specKey = pow(max(dot(n, hKey), 0.0), mix(260.0, 48.0, roughnessFactor)) * 0.55;
  float specRim = pow(max(dot(n, hRim), 0.0), mix(180.0, 32.0, roughnessFactor)) * 0.35;
  vec3 highlight = KEY_COLOR * specKey + RIM_COLOR * specRim;

  for (int si = 0; si < 4; si++) {
    vec3 toS = vec3(SCONCE_X[si], SCONCE_Y, SCONCE_Z) - world;
    float d2 = dot(toS, toS);
    if (d2 > 540.0) continue;
    vec3 hS = normalize(v + toS * inversesqrt(max(d2, 1e-4)));
    float scBeam = sconceBeam(toS, d2);
    highlight += SCONCE_COLOR * (scBeam / (10.0 + 0.16 * d2)) * pow(max(dot(n, hS), 0.0), 120.0) * 0.65;
  }

  vec4 sampled = texture(baseMap, vUv) * baseColorFactor;
  float baseAlpha = sampled.a;
  float etched = smoothstep(0.22, 0.62, baseAlpha);
  vec3 glassTint = mix(vec3(0.85, 1.02, 0.90), vec3(1.0), etched);
  vec3 tint = sampled.rgb * glassTint * (0.45 + 0.65 * max(dot(n, KEY_DIR), 0.0));
  vec3 litGlass = mix(tint, refl * 0.95, clamp(fresnel * 1.35 * (1.0 - etched * 0.65), 0.0, 0.82)) + highlight * (0.8 - etched * 0.45);
  float veilAlpha = clamp(baseAlpha * 0.48 + fresnel * (1.0 - baseAlpha * 0.45) * 0.42 + min(length(highlight) * 0.12, 0.36), 0.0, 0.88);
  float outAlpha = mix(veilAlpha, clamp(baseAlpha + fresnel * 0.2, 0.0, 0.92), etched);
  color = vec4(display(litGlass), outAlpha);
}`,
};

export const studioRoom = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float surfaceId;
uniform mat4 view;
out vec3 world;
out vec3 vNormal;
out float vSurface;
void main() {
  world = position;
  vNormal = normal;
  vSurface = surfaceId;
  gl_Position = view * vec4(position, 1.0);
}`,
  fragment: `${HEAD}${COMMON}${SHADOW}
uniform vec3 camera;
uniform float cabinetFocus;
in vec3 world;
in vec3 vNormal;
in float vSurface;
out vec4 color;

float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float fbmRoom(vec2 p) {
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise2(p); p = rot * p * 2.03 + vec2(11.3, 7.1); a *= 0.5; }
  return v;
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(camera - world);
  vec3 albedo;
  float rough;
  if (vSurface < 0.5) {
    float m = fbmRoom(world.xy * 0.055 + vec2(3.7, 1.9));
    float fine = fbmRoom(world.xy * 0.42);
    albedo = mix(vec3(0.020, 0.040, 0.066), vec3(0.036, 0.068, 0.106), smoothstep(0.22, 0.82, m));
    albedo *= 0.94 + 0.12 * fine;
    rough = 0.94;
  } else {
    float plankZ = world.z / 2.4;
    float plankIdx = floor(plankZ);
    float seam = smoothstep(0.04, 0.0, min(fract(plankZ), 1.0 - fract(plankZ)));
    float grain = fbmRoom(vec2(world.x * 0.12 + hash2(vec2(plankIdx, 3.1)) * 17.0, world.z * 1.4));
    albedo = mix(vec3(0.012, 0.007, 0.005), vec3(0.052, 0.030, 0.020), smoothstep(0.28, 0.74, grain));
    albedo *= 1.0 - seam * 0.55;
    rough = 0.58;
  }

  vec3 keyDir = normalize(mix(KEY_DIR, CABINET_KEY_DIR, cabinetFocus));
  float rawVis = litPenumbra(world, n, keyDir, 150.0, 2.0, 12.0);
  float keyVis = mix(1.0, rawVis, smoothstep(0.35, 0.65, cabinetFocus));
  float ndl = max(dot(n, keyDir), 0.0);

  float cabDropAo = 1.0;
  if (vSurface < 0.5) {
    float sideDist = max(abs(world.x) - 20.6, 0.0);
    float topDist = max(world.y - 12.6, 0.0);
    float sideShadow = exp(-(sideDist * sideDist) * 0.14) * smoothstep(13.2, 11.2, world.y) * smoothstep(-10.8, -9.5, world.y);
    float topShadow = exp(-(topDist * topDist) * 0.55) * smoothstep(21.4, 20.0, abs(world.x));
    float wallVignette = smoothstep(46.0, 14.0, length((world.xy - vec2(0.0, 5.0)) * vec2(0.85, 1.15)));
    cabDropAo = (1.0 - 0.52 * max(sideShadow, topShadow * 0.65)) * (0.58 + 0.42 * wallVignette);
  } else {
    float baseGap = max(abs(world.x) - 20.8, abs(world.z - (-52.4)) - 2.6);
    cabDropAo = 1.0 - 0.62 * exp(-max(baseGap, 0.0) * 0.72);
  }

  vec3 total = (albedo / PI) * KEY_COLOR * ndl * keyVis * mix(0.14, 0.22, cabinetFocus) * cabDropAo;
  total += (albedo / PI) * FILL_COLOR * max(dot(n, FILL_DIR), 0.0) * mix(0.28, 0.52, cabinetFocus) * cabDropAo;

  float sconceGain = mix(0.32, 1.65, cabinetFocus);
  for (int si = 0; si < 4; si++) {
    vec3 sp = vec3(SCONCE_X[si], SCONCE_Y, SCONCE_Z);
    vec3 toS = sp - world;
    float d2 = dot(toS, toS);
    if (d2 > 960.0) continue;
    vec3 sd = toS * inversesqrt(max(d2, 1e-4));
    float sNdl = max(dot(n, sd), 0.0);
    if (vSurface < 0.5) {
      vec2 wallOff = (world.xy - vec2(SCONCE_X[si], SCONCE_Y - 0.2)) / vec2(6.2, 5.4);
      float wallHalo = exp(-dot(wallOff, wallOff) * 1.15);
      vec2 wideOff = (world.xy - vec2(SCONCE_X[si], SCONCE_Y + 0.5)) / vec2(11.5, 9.5);
      float wideGlow = exp(-dot(wideOff, wideOff) * 0.85);
      float atten = (0.85 * wallHalo + 0.35 * wideGlow) / (3.2 + 0.055 * d2);
      total += (albedo / PI) * SCONCE_COLOR * (0.45 + 0.55 * sNdl) * atten * sconceGain;
    } else {
      float scBeam = sconceBeam(toS, d2);
      float atten = scBeam / (7.5 + 0.095 * d2);
      total += (albedo / PI) * SCONCE_COLOR * sNdl * atten * sconceGain * cabDropAo;
    }
  }

  if (vSurface < 0.5 && cabinetFocus < 0.99) {
    vec2 lampWallOff = (world.xy - vec2(-18.0, 11.5)) / vec2(22.0, 17.0);
    float lampWash = exp(-dot(lampWallOff, lampWallOff) * 0.95) * (1.0 - cabinetFocus);
    total += albedo * vec3(0.55, 0.38, 0.20) * lampWash;
  }

  vec3 wallAmb = mix(vec3(0.11, 0.16, 0.22), vec3(0.16, 0.24, 0.33), cabinetFocus);
  vec3 floorAmb = vec3(0.055, 0.048, 0.042);
  vec3 amb = vSurface < 0.5 ? wallAmb : floorAmb;
  total += albedo * amb * mix(0.62, 1.0, keyVis) * cabDropAo;
  vec3 hKey = normalize(v + keyDir);
  float spec = pow(max(dot(n, hKey), 0.0), mix(36.0, 6.0, rough)) * (1.0 - rough) * 0.14;
  total += KEY_COLOR * spec * keyVis * cabDropAo;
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
uniform vec4 hoverLightPos;
uniform vec3 hoverLightColor;
uniform sampler2D baseMap;
uniform vec4 baseColorFactor;
uniform float roughnessFactor;
uniform vec2 clipX;
in vec3 world;
in vec3 vNormal;
in vec2 vUv;
out vec4 color;
void main() {
  if (world.x < clipX.x || world.x > clipX.y) discard;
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
  highlight += BULB_COLOR * (bulbShadeCone(toBulb, dist2) / (1.0 + 0.08 * dist2)) * pow(max(dot(n, hBulb), 0.0), 140.0) * 0.28;

  if (dot(slotLightColor, slotLightColor) > 0.001) {
    vec3 toSlot = slotLightPos - world;
    float sdist2 = dot(toSlot, toSlot);
    vec3 hSlot = normalize(v + toSlot * inversesqrt(max(sdist2, 1e-4)));
    highlight += slotLightColor * (1.0 / (0.16 + 0.95 * sdist2)) * (pow(max(dot(n, hSlot), 0.0), 80.0) * 0.48 + fresnel * 0.24);
  }

  if (dot(hoverLightColor, hoverLightColor) > 0.001) {
    vec3 toHover = hoverLightPos.xyz - world;
    float hdist2 = dot(toHover, toHover);
    float spread = max(hoverLightPos.w, 0.05);
    vec3 hHover = normalize(v + toHover * inversesqrt(max(hdist2, 1e-4)));
    highlight += hoverLightColor * (exp(-hdist2 * spread * 0.35) / (0.16 + spread * hdist2)) * (pow(max(dot(n, hHover), 0.0), 70.0) * 0.55 + fresnel * 0.28);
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
uniform float lensTarget;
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
  vec2 lp = vLocalPos.xy / 1.325;
  float crossLine = min(abs(lp.x), abs(lp.y));
  float tickBand = smoothstep(0.56, 0.62, r) * (1.0 - smoothstep(0.84, 0.89, r));
  float ticks = (1.0 - smoothstep(0.011, 0.024, crossLine)) * tickBand;
  float ringArc = (1.0 - smoothstep(0.011, 0.024, abs(r - 0.72))) * smoothstep(0.18, 0.34, crossLine);
  float reticle = clamp(ticks + ringArc * 0.55, 0.0, 1.0);
  float lockVis = smoothstep(0.55, 0.95, lensTarget);
  vec3 reticleCol = mix(vec3(0.42, 0.34, 0.22), vec3(1.18, 0.84, 0.30), lockVis);
  float reticleAlpha = reticle * mix(0.05, mix(0.22, 0.62, lockVis), step(0.1, lensTarget));
  vec3 outLinear = mix(base, base * 0.88 + softSurface, rimBlend) + softSurface * 0.28 + reticleCol * reticleAlpha;
  color = vec4(toSrgb(outLinear), 1.0);
}`,
};

export const plasterShadow = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
uniform mat4 lampView;
uniform float tankScrollX;
out float vWorldX;
void main() {
  vec3 w = vec3(position.x - tankScrollX, position.y, position.z);
  vWorldX = w.x;
  gl_Position = lampView * vec4(w, 1.0);
}`,
  fragment: `${HEAD}
uniform vec2 tankClipX;
in float vWorldX;
void main() {
  if (vWorldX < tankClipX.x || vWorldX > tankClipX.y) discard;
}`,
};

export const plaster = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 aoMat;
uniform mat4 view;
uniform float tankScrollX;
out vec3 world;
out vec3 texPos;
out vec3 vNormal;
out vec2 vAoMat;
void main() {
  texPos = position;
  world = vec3(position.x - tankScrollX, position.y, position.z);
  vNormal = normal;
  vAoMat = aoMat;
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${COMMON}${SHADOW}
uniform vec3 camera;
uniform vec3 slotLightPos;
uniform vec3 slotLightColor;
uniform float cabinetFocus;
uniform vec2 tankClipX;
uniform vec4 glows[6];
in vec3 world;
in vec3 texPos;
in vec3 vNormal;
in vec2 vAoMat;
out vec4 color;

vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

vec4 hash4(vec4 p) {
  p = fract((p + 19.19) * 0.1031);
  p *= p + 33.33;
  return fract((p + p) * p);
}

float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(0.0, 1.0, 57.0, 58.0) + dot(i, vec3(1.0, 57.0, 113.0));
  vec4 z = mix(hash4(h), hash4(h + 113.0), f.z);
  vec2 y = mix(z.xy, z.zw, f.y);
  return mix(y.x, y.y, f.x);
}

float fbm2(vec3 p) {
  return noise3(p) * 0.65 + noise3(p * 2.07 + vec3(7.3, 1.9, 4.1)) * 0.35;
}

vec2 voronoiFacet(vec3 x) {
  vec3 n = floor(x - 0.5);
  vec3 f = x - n;
  float d1 = 8.0;
  float d2 = 8.0;
  vec3 bestR = vec3(0.0);
  float bestKey = 0.0;
  for (int k = 0; k <= 1; k++) for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 h = hash3(n + g);
    vec3 r = g + (0.2 + 0.6 * h) - f;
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
  if (world.x < tankClipX.x || world.x > tankClipX.y) discard;
  vec3 geomN = normalize(vNormal);
  if (!gl_FrontFacing) geomN = -geomN;
  float matId = vAoMat.y;
  float bakedAo = clamp(vAoMat.x, 0.12, 1.0);

  vec3 albedo;
  float rough;
  float metal = 0.0;
  vec3 n = geomN;

  if (matId > 3.5) {
    float dirSign = matId < 4.5 ? -1.0 : 1.0;
    float cloud = fbm2(texPos * 0.55);
    float chalk = fbm2(texPos * 3.8 + vec3(4.1, 2.3, 8.7));
    float tone = clamp((cloud + chalk * 0.62 - 0.48) * 1.45, 0.0, 1.0);
    vec3 basePlaster = mix(vec3(0.68, 0.63, 0.55), vec3(0.84, 0.79, 0.72), tone);

    vec2 uv = fract(texPos.xy * vec2(1.9, 1.9)) - 0.5;
    float ax = uv.x * dirSign;
    float ay = abs(uv.y);
    float chevDist = abs(ax + ay * 0.85 - 0.08);
    float inY = 1.0 - smoothstep(0.28, 0.34, ay);
    float brassInlay = (1.0 - smoothstep(0.055, 0.085, chevDist)) * inY;
    float groove = (1.0 - smoothstep(0.085, 0.135, chevDist)) * inY * (1.0 - brassInlay);
    float frontMask = smoothstep(0.65, 0.92, geomN.z);
    brassInlay *= frontMask;
    groove *= frontMask;

    float pat = fbm2(texPos * 6.0);
    vec3 agedBrass = mix(vec3(0.46, 0.34, 0.15), vec3(0.66, 0.51, 0.24), pat);
    albedo = mix(basePlaster * (1.0 - groove * 0.38), agedBrass, brassInlay);
    rough = mix(mix(0.88, 0.94, chalk), clamp(0.30 + pat * 0.18, 0.20, 0.52), brassInlay);
    metal = brassInlay * 0.86;
    float h = chalk * 0.35 + brassInlay * 0.45 - groove * 0.55;
    n = bumpNormal(world, geomN, h, 0.028);
  } else if (matId > 2.5) {
    vec2 plate = fract(texPos.xy * 2.2);
    float seam = smoothstep(0.06, 0.0, min(min(plate.x, 1.0 - plate.x), min(plate.y, 1.0 - plate.y)));
    vec2 rv = abs(plate - 0.5);
    float rivetDist = length(rv - vec2(0.36, 0.36));
    float rivet = smoothstep(0.075, 0.03, rivetDist);
    float wear = fbm2(texPos * 3.5);
    albedo = mix(vec3(0.11, 0.115, 0.125), vec3(0.24, 0.23, 0.21), smoothstep(0.3, 0.78, wear));
    albedo = mix(albedo, vec3(0.34, 0.29, 0.22), rivet * 0.55);
    albedo *= 1.0 - seam * 0.45;
    rough = clamp(0.46 - rivet * 0.12 + (wear - 0.5) * 0.22, 0.22, 0.72);
    metal = 0.86;
    float h = rivet * 0.38 - seam * 0.55 + (noise3(texPos * 24.0) - 0.5) * 0.08;
    n = bumpNormal(world, geomN, h, 0.025);
  } else if (matId > 1.5) {
    float grain = fbm2(texPos * 8.5);
    float fine = noise3(texPos * 34.0);
    float stepIdx = floor((texPos.y + 3.40) / 0.042 + 0.02);
    float blockHash = fract(sin(stepIdx * 19.37 + 3.1) * 43758.5453);
    float rowEdge = smoothstep(0.12, 0.0, min(fract((texPos.y + 3.40) / 0.042), 1.0 - fract((texPos.y + 3.40) / 0.042)));
    albedo = mix(vec3(0.75, 0.705, 0.635), vec3(0.87, 0.825, 0.755), smoothstep(0.25, 0.78, grain));
    albedo *= (0.95 + 0.07 * blockHash) * (1.0 - rowEdge * 0.16);
    rough = 0.87 + 0.06 * fine;
    float h = (grain - 0.5) * 0.28 + (fine - 0.5) * 0.12 - rowEdge * 0.35;
    n = bumpNormal(world, geomN, h, 0.016);
  } else {
    float fresh = clamp(matId, 0.0, 1.0);
    float cloud = fbm2(texPos * 0.55);
    float chalk = fbm2(texPos * 3.8 + vec3(4.1, 2.3, 8.7));
    float grain = noise3(texPos * 19.0);
    float micro = noise3(texPos * 46.0);
    float tone = clamp((cloud + chalk * 0.62 - 0.48) * 1.45, 0.0, 1.0);
    albedo = mix(vec3(0.70, 0.652, 0.575), vec3(0.86, 0.815, 0.742), tone);

    float isFrontFace = smoothstep(2.90, 3.02, texPos.z) * smoothstep(0.75, 0.96, geomN.z);
    float isFlatFloor = smoothstep(0.55, 0.92, geomN.y);
    float carveMask = (1.0 - isFrontFace) * (1.0 - 0.82 * isFlatFloor);

    float knifeH = 0.0;
    if (carveMask > 0.01) {
      vec3 warp = texPos + vec3(noise3(texPos * 0.58 + 3.0) - 0.5, noise3(texPos * 0.58 + 11.0) - 0.5, 0.0) * 0.45;
      vec2 broadKnife = voronoiFacet(vec3(warp.x * 0.72 + warp.y * 0.36, warp.y * 1.05 - warp.x * 0.36, warp.z * 0.75));
      float fineRidge = abs(noise3(vec3(warp.x * 2.1 + warp.y * 1.1, warp.y * 2.9 - warp.x * 0.9, warp.z * 1.8)) - 0.5) * 2.0;
      knifeH = (broadKnife.x * 0.76 + (fineRidge - 0.45) * 0.24) * carveMask;
      float knifeCrease = clamp(broadKnife.y * 0.62 + (1.0 - fineRidge) * 0.22, 0.0, 1.0) * carveMask;
      albedo *= 1.0 - knifeCrease * 0.095;
    }

    float sparse = noise3(texPos * 1.55 + vec3(13.2, 5.4, 9.1));
    float poreSize = smoothstep(0.56, 0.80, sparse) * 0.11;
    float pore = 0.0;
    if (poreSize > 0.015) {
      vec3 px = texPos * 2.8;
      float cell = length(0.15 + 0.70 * hash3(floor(px)) - fract(px));
      pore = smoothstep(poreSize, max(poreSize - 0.055, 0.001), cell);
      albedo = mix(albedo, vec3(0.52, 0.46, 0.39), pore * 0.22);
    }

    vec3 sweep = vec3(texPos.x * 0.65 + texPos.y * 0.38, texPos.y * 1.15 - texPos.x * 0.28, texPos.z * 2.4);
    float strokes = noise3(sweep * 1.65);
    float chisel = 0.5;
    if (fresh > 0.001) {
      chisel = fbm2(texPos * 8.5 + vec3(21.0, 7.0, 3.0));
      albedo = mix(albedo, albedo * vec3(1.05, 1.045, 1.035) + vec3(0.020, 0.018, 0.014), fresh * (0.45 + 0.55 * chisel));
    }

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
  float keyVis = litPenumbra(world, geomN, keyDir, 200.0, 1.25, 14.0);
  float lampPool = mix(heroLampPool(world), 1.0, cabinetFocus);
  float cavityZ = smoothstep(-2.85, 1.65, world.z) * 0.84 + 0.16;
  float frameAo = (smoothstep(-3.62, -3.12, world.y) * 0.18 + 0.82) * (smoothstep(8.62, 8.05, abs(world.x)) * 0.16 + 0.84);
  float cavityAo = cavityZ * mix(0.42, 1.0, bakedAo) * frameAo;
  float shadeAo = mix(0.46, 1.0, keyVis) * cavityAo;

  vec3 total = shadeLight(keyDir, KEY_COLOR * keyVis * lampPool, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(FILL_DIR, FILL_COLOR * mix(0.42, 1.0, cavityAo) * (0.55 + 0.45 * lampPool), n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_L_DIR, RIM_COLOR * cavityAo, n, v, albedo, f0, metal, rough, a2, ndv);
  total += shadeLight(RIM_R_DIR, RIM_COLOR * 0.85 * cavityAo, n, v, albedo, f0, metal, rough, a2, ndv);

  vec3 toBulb = BULB_POS - world;
  float dist2 = dot(toBulb, toBulb);
  vec3 bulbDir = toBulb * inversesqrt(max(dist2, 1e-4));
  float atten = bulbShadeCone(toBulb, dist2) / (1.0 + 0.24 * dist2);
  float bulbVis = mix(1.0, keyVis * cavityAo, smoothstep(4.5, 11.5, dist2)) * (1.0 - cabinetFocus);
  total += shadeLight(bulbDir, BULB_COLOR * atten * bulbVis, n, v, albedo, f0, metal, rough, a2, ndv);

  if (dot(slotLightColor, slotLightColor) > 0.001) {
    vec3 toSlot = slotLightPos - world;
    float sdist2 = dot(toSlot, toSlot);
    float satten = 1.0 / (0.12 + 1.15 * sdist2);
    vec3 sdir = toSlot * inversesqrt(max(sdist2, 1e-4));
    total += shadeLight(sdir, slotLightColor * 1.25 * satten, n, v, albedo, f0, metal, rough, a2, ndv);
  }

  vec3 r = reflect(-v, n);
  vec3 fEnv = fresnelRough(ndv, f0, rough);
  vec3 kdEnv = (1.0 - fEnv) * (1.0 - metal);
  vec3 floorIrr = vec3(0.072, 0.056, 0.042);
  vec3 skyIrr = vec3(0.064, 0.086, 0.118);
  vec3 irr = mix(floorIrr, skyIrr, n.y * 0.5 + 0.5);
  irr += KEY_COLOR * 0.058 * lampPool * max(dot(n, keyDir) * 0.5 + 0.5, 0.0);
  float overhangBounce = smoothstep(-0.2, 0.85, -n.y) * 0.65 + 0.35;
  vec3 plasterBounce = vec3(0.115, 0.088, 0.058) * lampPool * overhangBounce * mix(0.65, 1.0, bakedAo) * cavityZ * frameAo;
  irr = irr * shadeAo + plasterBounce * (1.0 - metal) * mix(0.85, 0.40, keyVis);
  vec3 specEnv = envRadiance(r, rough) * fEnv * (1.0 - rough * 0.48) * mix(0.50, 1.0, cavityAo);
  total += kdEnv * albedo * irr + specEnv;

  vec3 ember = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float strength = glows[i].w;
    if (strength <= 0.0) continue;
    vec3 delta = glows[i].xyz - world;
    float d2 = dot(delta, delta);
    float side = max(dot(n, normalize(delta)), 0.0);
    ember += vec3(1.0, 0.045, 0.038) * strength * (0.62 * side / (0.28 + d2 * 1.45));
  }
  total += (1.0 - metal) * albedo * ember;

  color = vec4(display(total), 1.0);
}`,
};

const JOINT_FETCH = `
uniform highp sampler2D poses;
mat4x3 joint(float index) {
  int at = 2 + int(index) * 3;
  return transpose(mat3x4(
    texelFetch(poses, ivec2(at, gl_InstanceID), 0),
    texelFetch(poses, ivec2(at + 1, gl_InstanceID), 0),
    texelFetch(poses, ivec2(at + 2, gl_InstanceID), 0)));
}
vec4 dropletState() { return texelFetch(poses, ivec2(1, gl_InstanceID), 0); }
`;

const DROPLET_POSE = `${JOINT_FETCH}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 squash;
layout(location=3) in vec3 swell;
layout(location=4) in vec4 joints;
layout(location=5) in vec4 weights;
layout(location=6) in float partKind;
mat4x3 skin() {
  return joint(joints.x) * weights.x + joint(joints.y) * weights.y + joint(joints.z) * weights.z + joint(joints.w) * weights.w;
}
vec4 meta() { return texelFetch(poses, ivec2(0, gl_InstanceID), 0); }
vec3 shaped(vec4 m) { return position + squash * m.x + swell * max(m.w, 0.0); }
`;

export const dropletShadow = {
  vertex: `${HEAD}${DROPLET_POSE}
uniform mat4 lampView;
out float vWorldX;
void main() {
  vec4 m = meta();
  vec4 st = dropletState();
  if (m.y < 0.0 || (partKind > 1.5 && st.x < 0.5)) {
    vWorldX = 0.0;
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec3 w = skin() * vec4(shaped(m), 1.0);
  vWorldX = w.x;
  gl_Position = lampView * vec4(w, 1.0);
}`,
  fragment: `${HEAD}
uniform vec2 tankClipX;
in float vWorldX;
void main() {
  if (vWorldX < tankClipX.x || vWorldX > tankClipX.y) discard;
}`,
};

export const droplet = {
  vertex: `${HEAD}${DROPLET_POSE}
uniform mat4 view;
out vec3 world;
out vec3 facing;
out vec3 localPos;
out float girth;
out float vPart;
out float heat;
out float crust;
out float vDust;
out float vFuse;
out float vPhase;
void main() {
  vec4 m = meta();
  vec4 st = dropletState();
  if (m.y < 0.0 || (partKind > 1.5 && st.x < 0.5)) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  mat4x3 skinMatrix = skin();
  vec3 p = shaped(m);
  world = skinMatrix * vec4(p, 1.0);
  float free = smoothstep(0.10, 0.26, position.y);
  float sx = max(1.0 + 0.124 * m.x * free * (1.0 - smoothstep(0.55, 0.95, position.y)), 0.35);
  float sy = max(1.0 - 0.14 * m.x * free, 0.45);
  vec3 bentNormal = normalize(vec3(normal.x / sx, normal.y / sy, normal.z / sx));
  facing = mat3(skinMatrix) * (partKind > 1.5 ? normal : bentNormal);
  localPos = position;
  float leg = 1.0 - smoothstep(0.10, 0.22, p.y);
  girth = mix(length(p.xz), 0.07, leg);
  vPart = partKind;
  heat = m.w >= 0.0 ? clamp(m.w, 0.0, 1.2) : clamp(-m.w - 1.0, 0.0, 1.0);
  crust = clamp(-m.w, 0.0, 1.0);
  vDust = st.z;
  vFuse = st.w;
  vPhase = m.z;
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${COMMON}${SHADOW}
uniform vec3 camera;
uniform vec2 tankClipX;
in vec3 world;
in vec3 facing;
in vec3 localPos;
in float girth;
in float vPart;
in float heat;
in float crust;
in float vDust;
in float vFuse;
in float vPhase;
out vec4 color;

vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
vec4 hash4(vec4 p) {
  p = fract((p + 19.19) * 0.1031);
  p *= p + 33.33;
  return fract((p + p) * p);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(0.0, 1.0, 57.0, 58.0) + dot(i, vec3(1.0, 57.0, 113.0));
  vec4 z = mix(hash4(h), hash4(h + 113.0), f.z);
  vec2 y = mix(z.xy, z.zw, f.y);
  return mix(y.x, y.y, f.x);
}
float fbm2(vec3 p) {
  return noise3(p) * 0.66 + noise3(p * 2.13 + 7.3) * 0.34;
}
float voronoiEdge(vec3 x) {
  vec3 n = floor(x - 0.5);
  vec3 f = x - n;
  float d1 = 8.0, d2 = 8.0;
  vec3 r1 = vec3(0.0), r2 = vec3(0.0);
  for (int k = 0; k <= 1; k++) for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 r = g + (0.15 + 0.70 * hash3(n + g)) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; }
    else if (d < d2) { d2 = d; r2 = r; }
  }
  vec3 diff = r2 - r1;
  float len = length(diff);
  return len > 0.0001 ? dot(0.5 * (r1 + r2), diff / len) : 0.0;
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

void main() {
  if (world.x < tankClipX.x || world.x > tankClipX.y) discard;
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);

  if (vPart > 1.5) {
    float cloud = fbm2(localPos * 12.0 + vec3(2.3, 5.1, 1.7));
    float speck = noise3(localPos * 46.0 + vec3(7.1, 3.4, 9.2));
    float tone = clamp((cloud + 0.45 * speck - 0.42) / 0.52, 0.0, 1.0);
    vec3 brass = mix(vec3(0.32, 0.225, 0.095), vec3(0.68, 0.51, 0.24), tone);
    float rad = length(localPos.xz);
    float rim = smoothstep(0.362, 0.390, rad);
    float innerGroove = smoothstep(0.348, 0.368, rad);
    brass = mix(vec3(0.14, 0.095, 0.040), brass, innerGroove);
    brass = mix(brass, vec3(0.88, 0.70, 0.36), rim * 0.78);
    float rough = clamp(mix(0.42, 0.24, tone) - rim * 0.08, 0.16, 0.48);
    vec3 bn = bumpNormal(world, n, (speck - 0.5) * 0.30 + (cloud - 0.5) * 0.38, 0.005);
    float ndv = clamp(dot(bn, v), 0.001, 1.0);
    vec3 f0 = brass;
    vec3 f = f0 + (1.0 - f0) * pow(1.0 - ndv, 4.2);
    float bLit = lit(world, bn, KEY_DIR);
    float bLamp = heroLampPool(world);
    vec3 toB = BULB_POS - world;
    float bd2 = dot(toB, toB);
    vec3 bRad = BULB_COLOR * (bulbShadeCone(toB, bd2) / (1.0 + 0.14 * bd2));
    vec3 hK = normalize(v + KEY_DIR);
    vec3 hB = normalize(v + toB * inversesqrt(max(bd2, 1e-4)));
    vec3 hF = normalize(v + FILL_DIR);
    vec3 hR = normalize(v + RIM_R_DIR);
    float shin = mix(58.0, 18.0, rough);
    vec3 warmEnv = mix(envRadiance(reflect(-v, bn), rough), vec3(0.44, 0.38, 0.28), 0.34);
    vec3 spec = warmEnv * f * mix(0.85, 1.35, bLit);
    spec += KEY_COLOR * bLamp * f * pow(max(dot(bn, hK), 0.0), shin) * 1.55 * mix(0.45, 1.0, bLit);
    spec += bRad * f * pow(max(dot(bn, hB), 0.0), shin * 1.1) * 0.65 * mix(0.45, 1.0, bLit);
    spec += FILL_COLOR * f * pow(max(dot(bn, hF), 0.0), shin * 0.5) * 0.85;
    spec += RIM_COLOR * f * pow(max(dot(bn, hR), 0.0), shin * 0.6) * 0.68;
    vec3 diff = brass * 0.34 * (KEY_COLOR * max(dot(bn, KEY_DIR), 0.0) * bLit + FILL_COLOR * max(dot(bn, FILL_DIR), 0.0) + vec3(0.54, 0.48, 0.39));
    color = vec4(display(diff + spec), 1.0);
    return;
  }

  if (vPart <= 0.5 && crust > 0.01) {
    vec3 p = localPos;
    vec3 w1 = vec3(noise3(p * 6.0 + vec3(1.7, 9.2, 4.1)), noise3(p * 6.0 + vec3(8.3, 2.8, 13.4)), noise3(p * 6.0 + vec3(4.9, 11.5, 2.3))) - 0.5;
    vec3 q = p + w1 * 0.13;
    float dMajor = voronoiEdge(q * 4.4 + vec3(1.6, 0.9, 2.4));
    float bulk = smoothstep(0.15, 0.30, p.y) * smoothstep(1.00, 0.78, p.y);
    float eyeDist = length(vec3(abs(p.x) - 0.19, p.y - 0.42, p.z - 0.32));
    float shy = smoothstep(0.11, 0.055, eyeDist) * 0.018 + smoothstep(0.18, 0.10, p.y) * 0.025;
    float width = (0.016 + 0.022 * (noise3(p * 4.5 + 14.0) - 0.35)) * (0.45 + 0.55 * bulk) - shy;
    float majorCrack = smoothstep(width + 0.012, width - 0.004, dMajor) * smoothstep(0.0, 0.008, width);
    float majorSoft = smoothstep(width + 0.028, width - 0.004, dMajor) * smoothstep(0.0, 0.008, width);
    float finePatch = smoothstep(0.46, 0.72, noise3(p * 5.4 + 27.0)) * smoothstep(0.14, 0.24, p.y);
    float fineCrack = 0.0;
    if (finePatch > 0.05) {
      float dFine = voronoiEdge((p + w1 * 0.07) * 9.5 + vec3(9.2, 4.1, 6.5));
      fineCrack = smoothstep(0.020 * finePatch + 0.007, 0.002, dFine) * finePatch * 0.75;
    }
    float split = max(majorCrack, fineCrack);
    float rim = smoothstep(width + 0.075, width + 0.010, dMajor) * (1.0 - majorCrack) * smoothstep(0.0, 0.008, width);
    float cloud = fbm2(p * 5.0 + 3.0);
    float dust = fbm2(p * 14.0 + 17.0);
    float grit = noise3(p * 44.0);
    float height = rim * 0.22 - majorSoft * 0.95 - fineCrack * 0.35 + (dust - 0.5) * 0.24 + (grit - 0.5) * 0.14;
    vec3 bn = bumpNormal(world, n, height, 0.018);
    vec3 darkCrust = vec3(0.036, 0.013, 0.011);
    vec3 midCrust = vec3(0.082, 0.024, 0.019);
    vec3 warmDust = vec3(0.132, 0.050, 0.038);
    vec3 albedo = mix(darkCrust, midCrust, smoothstep(0.28, 0.72, cloud));
    albedo = mix(albedo, warmDust, smoothstep(0.48, 0.76, dust) * 0.38 + rim * 0.14);
    albedo = mix(albedo, vec3(0.005, 0.002, 0.002), split);
    float ao = mix(1.0, 0.24, split) * mix(0.84, 1.0, smoothstep(0.0, 0.14, p.y));
    float sun = max(dot(bn, KEY_DIR), 0.0) * lit(world, bn, KEY_DIR);
    vec3 sky = mix(vec3(0.24, 0.21, 0.19), vec3(0.20, 0.22, 0.27), bn.y * 0.5 + 0.5);
    vec3 hVec = normalize(KEY_DIR + v);
    float matteSpec = pow(max(dot(bn, hVec), 0.0), 4.5) * 0.010 * sun * (1.0 - split);
    float dryRim = pow(1.0 - clamp(dot(bn, v), 0.0, 1.0), 3.0) * 0.012 * (1.0 - split);
    vec3 solid = albedo * (KEY_COLOR * 0.42 * sun + FILL_COLOR * max(dot(bn, FILL_DIR), 0.0) + sky * 1.1) * ao + KEY_COLOR * matteSpec + vec3(0.15, 0.12, 0.10) * dryRim;
    vec3 crackGlow = vec3(1.15, 0.06, 0.03) * heat * (split * 1.85 + rim * 0.45);
    color = vec4(display(solid + crackGlow), 1.0);
    return;
  }

  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.028 + 0.62 * pow(1.0 - straight, 5.0);
  float light = lit(world, n, KEY_DIR);
  float lampPool = heroLampPool(world);
  vec3 toBulb = BULB_POS - world;
  float bDist2 = dot(toBulb, toBulb);
  vec3 hBulb = normalize(v + toBulb * inversesqrt(max(bDist2, 1e-4)));
  vec3 bulbRad = BULB_COLOR * (bulbShadeCone(toBulb, bDist2) / (1.0 + 0.14 * bDist2));
  vec3 hKey = normalize(v + KEY_DIR);
  vec3 hFill = normalize(v + FILL_DIR);
  vec3 shine = envRadiance(reflect(-v, n), 0.06) * mix(0.65, 1.15, light);
  shine += KEY_COLOR * lampPool * pow(max(dot(n, hKey), 0.0), 140.0) * 1.45 * mix(0.4, 1.0, light);
  shine += bulbRad * pow(max(dot(n, hBulb), 0.0), 160.0) * 0.45 * mix(0.45, 1.0, light);
  shine += FILL_COLOR * pow(max(dot(n, hFill), 0.0), 54.0) * 0.85;
  shine += RIM_COLOR * pow(max(dot(n, normalize(v + RIM_R_DIR)), 0.0), 64.0) * 0.65;

  if (vPart > 0.5) {
    color = vec4(display(vec3(0.004) + shine * (0.04 + fresnel)), 1.0);
    return;
  }

  float glow = clamp(heat, 0.0, 1.0);
  float pulse = max(heat - 0.96, 0.0) * 3.0;
  vec3 through = refract(-v, n, 1.0 / 1.36);
  float depth = 0.16 + 2.0 * girth * straight;
  vec3 absorb = vec3(mix(4.6, 1.65, glow), mix(28.0, 22.0, glow), mix(24.0, 20.0, glow));
  float floorGlow = smoothstep(0.25, -0.75, through.y);
  vec3 plasterBounce = vec3(0.76, 0.71, 0.64);
  vec3 behind = plasterBounce * mix(vec3(0.62, 0.64, 0.68), KEY_COLOR * 0.46, 0.38 + 0.62 * floorGlow);
  vec3 clear = behind * exp(-absorb * depth);
  float focus = pow(clamp(dot(-KEY_DIR, n) * 0.5 + 0.5, 0.0, 1.0), 2.8) * mix(0.45, 1.0, light);
  vec3 caustics = KEY_COLOR * vec3(0.18, 0.003, 0.005) * focus * exp(-absorb.x * depth * 0.5);
  vec3 cloudy = vec3(0.032, 0.0005, 0.0012) * (KEY_COLOR * mix(0.35, 1.0, light) * clamp(dot(n, KEY_DIR) * 0.6 + 0.4, 0.0, 1.0) + 0.45);
  float shade = 0.52 + 0.48 * clamp(dot(n, KEY_DIR) * 0.5 + 0.5, 0.0, 1.0);
  float core = pow(straight, 1.45);
  float fuseBubbles = vFuse > 0.01 ? smoothstep(0.64, 0.88, noise3(vec3(localPos.x * 26.0, localPos.y * 26.0 - vFuse * 20.0 - vPhase * 5.0, localPos.z * 26.0))) * vFuse : 0.0;
  vec3 emberCol = mix(vec3(0.92, 0.03, 0.008), vec3(1.48, 0.34, 0.03), core * clamp(glow * 1.15, 0.0, 1.0));
  vec3 furnace = emberCol * glow * shade * (0.16 + 0.84 * core + 0.24 * pulse + fuseBubbles * core * 0.70);
  vec3 bloodCol = (clear * 0.88 + caustics + cloudy + furnace) * (1.0 - fresnel) + shine * fresnel;
  if (vDust > 0.01) {
    float footBand = 1.0 - smoothstep(0.05, 0.25, localPos.y);
    float bodyCloud = fbm2(localPos * 12.5 + vec3(3.7, 1.9, 6.2));
    float fineGrit = noise3(localPos * 48.0 + vec3(11.4, 4.8, 2.1));
    float powderTex = bodyCloud * 0.62 + fineGrit * 0.38;
    float upperVeil = smoothstep(0.28, 0.78, powderTex) * smoothstep(0.14, 0.55, localPos.y) * 0.64;
    float builderMask = footBand * smoothstep(0.24, 0.66, powderTex) * 0.76;
    float carverMask = clamp(footBand * 0.78 + upperVeil + (fineGrit - 0.5) * 0.10, 0.0, 0.68);
    float powder = mix(builderMask, carverMask, smoothstep(0.55, 0.85, vDust)) * smoothstep(0.01, 0.25, vDust);
    vec3 chalkAlbedo = mix(vec3(0.70, 0.66, 0.59), vec3(0.84, 0.80, 0.73), fineGrit);
    vec3 chalkSky = mix(vec3(0.24, 0.21, 0.19), vec3(0.22, 0.24, 0.28), n.y * 0.5 + 0.5);
    vec3 chalkLit = chalkAlbedo * (KEY_COLOR * 0.52 * max(dot(n, KEY_DIR), 0.0) * light + FILL_COLOR * max(dot(n, FILL_DIR), 0.0) + chalkSky * 1.08);
    bloodCol = mix(bloodCol, chalkLit, powder);
  }
  color = vec4(display(bloodCol), 1.0);
}`,
};

export const burst = {
  vertex: `${HEAD}${JOINT_FETCH}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 velocity;
layout(location=3) in float radius;
uniform mat4 view;
out vec3 world;
out vec3 facing;
out float heat;
void main() {
  vec4 m = texelFetch(poses, ivec2(0, gl_InstanceID), 0);
  if (m.y >= 0.0 && m.y < 2.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec3 origin = joint(0.0) * vec4(0.0, 0.0, 0.0, 1.0);
  if (m.y >= 2.0) {
    float t = m.y - 2.0;
    float fade = 1.0 - smoothstep(0.84, 0.99, t);
    if (fade <= 0.001) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    const float DROP_S = 0.42;
    vec3 flatVel = vec3(velocity.x * 0.78, max(velocity.y * 0.24, 0.34), velocity.z * 0.42) * DROP_S;
    float flight = min(t * 2.8, 0.65);
    vec3 outDir = normalize(vec3(velocity.x, 0.0, velocity.z * 0.7));
    vec3 pos = origin + vec3(0.0, 0.05 * DROP_S, 0.0) + outDir * (0.34 * DROP_S) + flatVel * flight + vec3(0.0, -4.6 * DROP_S * flight * flight, 0.0);
    float scale = radius * 0.68 * DROP_S * fade;
    float floorY = origin.y + scale * 0.35;
    float hit = step(pos.y, floorY);
    pos.y = max(pos.y, floorY);
    vec3 stretch = mix(vec3(1.0), vec3(1.38, 0.40, 1.38), hit);
    world = pos + position * stretch * scale;
    facing = normalize(normal / stretch);
    heat = 0.0;
    gl_Position = view * vec4(world, 1.0);
    return;
  }
  float t = -m.y;
  if (t >= 0.92) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  const float DROP_S = 0.42;
  float scale = radius * DROP_S * (1.0 - smoothstep(0.56, 0.92, t));
  vec3 start = normalize(velocity) * (0.26 * DROP_S);
  vec3 pos = origin + vec3(0.0, 0.52 * DROP_S, 0.0) + start + velocity * (DROP_S * t) + vec3(0.0, -5.2 * DROP_S * t * t, 0.0);
  float floorY = origin.y + scale * 0.45;
  float hit = step(pos.y, floorY);
  pos.y = max(pos.y, floorY);
  vec3 stretch = mix(vec3(1.0), vec3(1.35, 0.45, 1.35), hit);
  world = pos + position * stretch * scale;
  facing = normalize(normal / stretch);
  heat = 1.0 - smoothstep(0.12, 0.80, t);
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${COMMON}
uniform vec3 camera;
uniform vec2 tankClipX;
in vec3 world;
in vec3 facing;
in float heat;
out vec4 color;
void main() {
  if (world.x < tankClipX.x || world.x > tankClipX.y) discard;
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.024 + 0.56 * pow(1.0 - straight, 5.0);
  vec3 shine = envRadiance(reflect(-v, n), 0.06) + KEY_COLOR * pow(max(dot(n, normalize(v + KEY_DIR)), 0.0), 120.0);
  float sun = clamp(dot(n, KEY_DIR) * 0.5 + 0.5, 0.0, 1.0);
  vec3 core = vec3(0.32, 0.002, 0.006) * (0.45 + 0.85 * sun) + vec3(0.76, 0.003, 0.009) * heat * (0.25 + 0.75 * pow(straight, 1.3));
  color = vec4(display(core * (1.0 - fresnel) + shine * fresnel), 1.0);
}`,
};

export const bubble = {
  vertex: `${HEAD}${JOINT_FETCH}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 view;
out vec3 world;
out vec3 facing;
out float isTip;
void main() {
  vec4 meta = texelFetch(poses, ivec2(0, gl_InstanceID), 0);
  vec4 st = dropletState();
  float radius = 0.0;
  vec3 tipAnchor = vec3(0.0, 0.90 - 0.156 * meta.x + 0.165 * max(meta.w, 0.0), 0.18);
  vec3 tipCenter = joint(4.0) * vec4(tipAnchor, 1.0);
  vec3 fullCenter = (joint(0.0) * vec4(0.0, 0.0, 0.0, 1.0)) + vec3(0.0, 0.2436, 0.0);
  vec3 center = fullCenter;
  isTip = 0.0;
  if (meta.y > 0.0 && meta.y <= 1.5) {
    radius = meta.y;
    float openMix = clamp(st.y, 0.0, 1.0);
    center = mix(tipCenter, fullCenter, openMix);
    isTip = 1.0 - openMix;
  } else if (meta.y == 0.0 && st.y > 0.001) {
    radius = st.y;
    center = tipCenter;
    isTip = 1.0;
  } else {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  float wobble = sin(meta.z * 6.2831853) * mix(0.014, 0.022, isTip);
  vec3 stretch = vec3(1.0 - wobble * 0.5, 1.0 + wobble, 1.0 - wobble * 0.5);
  world = center + position * stretch * radius;
  facing = normalize(normal / stretch);
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${COMMON}
uniform vec3 camera;
uniform vec2 tankClipX;
in vec3 world;
in vec3 facing;
in float isTip;
out vec4 color;
void main() {
  if (world.x < tankClipX.x || world.x > tankClipX.y) discard;
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = pow(1.0 - straight, 3.0);
  float edge = pow(1.0 - straight, 5.4);
  vec3 refl = envRadiance(reflect(-v, n), 0.04);
  vec3 reflSrgb = display(refl);
  float windowHit = smoothstep(0.45, 1.5, dot(refl, vec3(0.3, 0.5, 0.2)));
  float spec = pow(max(dot(reflect(-KEY_DIR, n), v), 0.0), 80.0);
  float fillSpec = pow(max(dot(reflect(-FILL_DIR, n), v), 0.0), 32.0);
  float rimBoost = mix(1.0, 1.32, isTip);
  if (!gl_FrontFacing) {
    float alpha = (0.012 + 0.16 * fresnel) * rimBoost;
    vec3 rimCol = mix(vec3(0.46, 0.44, 0.41), reflSrgb, 0.55);
    vec3 glint = vec3(0.98, 0.96, 0.93) * (0.28 * fillSpec + 0.18 * spec + 0.12 * windowHit);
    color = vec4(rimCol * alpha + glint, alpha);
    return;
  }
  float alpha = clamp((0.02 + 0.34 * fresnel + 0.26 * edge + 0.14 * windowHit) * rimBoost, 0.0, 0.90);
  vec3 contour = mix(vec3(0.28, 0.27, 0.26), vec3(0.92, 0.90, 0.86), smoothstep(-0.2, 0.75, dot(n, KEY_DIR)));
  contour = mix(contour, vec3(0.18, 0.18, 0.19), edge * isTip * 0.72);
  vec3 coat = mix(contour, reflSrgb, mix(0.50 + 0.45 * windowHit, 0.36 + 0.34 * windowHit, isTip * edge));
  vec3 highlight = vec3(1.0, 0.98, 0.94) * (0.68 * spec + 0.26 * windowHit + 0.18 * fillSpec);
  color = vec4(coat * alpha + highlight, alpha);
}`,
};

export const bloodFluid = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 view;
uniform mat4 model;
out vec3 world;
out vec3 vNormal;
out vec3 vLocalPos;
out vec3 vScale;
void main() {
  vec4 w = model * vec4(position, 1.0);
  world = w.xyz;
  mat3 m3 = mat3(model);
  vScale = vec3(length(m3[0]), length(m3[1]), length(m3[2]));
  vNormal = transpose(inverse(m3)) * normal;
  vLocalPos = position;
  gl_Position = view * w;
}`,
  fragment: `${HEAD}${COMMON}${SHADOW}
uniform vec3 camera;
uniform vec4 fluidParams;
uniform float fluidClock;
uniform vec2 clipX;
in vec3 world;
in vec3 vNormal;
in vec3 vLocalPos;
in vec3 vScale;
out vec4 color;

void main() {
  if (world.x < clipX.x || world.x > clipX.y) discard;
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float kind = fluidParams.x;
  float radius = max(fluidParams.y, 0.01);
  float density = fluidParams.z;
  float energy = fluidParams.w;

  vec3 toBulb = BULB_POS - world;
  float bulbDist2 = dot(toBulb, toBulb);
  vec3 bulbDir = toBulb * inversesqrt(max(bulbDist2, 1e-4));
  vec3 bulbRad = BULB_COLOR * (bulbShadeCone(toBulb, bulbDist2) / (1.0 + 0.12 * bulbDist2));

  if (kind > 3.5) {
    float edgeFade = smoothstep(0.0, 0.0022, vLocalPos.y);
    float lifeFade = clamp(vScale.y, 0.0, 1.0);
    float slope = clamp(1.0 - abs(n.y), 0.0, 1.0);
    float straight = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = 0.04 + 0.72 * pow(1.0 - straight, 4.0);
    vec3 hKey = normalize(v + KEY_DIR);
    vec3 hBulb = normalize(v + bulbDir);
    vec3 hRim = normalize(v + RIM_R_DIR);
    vec3 refl = envRadiance(reflect(-v, n), 0.04);
    vec3 spec = KEY_COLOR * pow(max(dot(n, hKey), 0.0), 170.0) * 1.9
      + bulbRad * pow(max(dot(n, hBulb), 0.0), 120.0) * 0.95
      + RIM_COLOR * pow(max(dot(n, hRim), 0.0), 70.0) * 0.75;
    vec3 rubyCrest = vec3(0.55, 0.008, 0.016) * (0.5 + 0.8 * max(dot(n, KEY_DIR), 0.0));
    vec3 col = mix(rubyCrest, refl * 1.15, fresnel) + spec;
    float specBoost = min(length(spec) * 0.36, 0.55);
    float alpha = clamp((0.14 + slope * 2.5 + specBoost) * edgeFade * lifeFade, 0.0, 0.86);
    color = vec4(display(col), alpha);
    return;
  }

  if (kind > 2.5) {
    float straight = clamp(dot(n, v), 0.0, 1.0);
    float rim = pow(1.0 - straight, 2.2);
    float thinRim = pow(1.0 - straight, 4.2);
    vec3 hKey = normalize(v + KEY_DIR);
    vec3 hBulb = normalize(v + bulbDir);
    vec3 hFill = normalize(v + FILL_DIR);
    vec3 hRim = normalize(v + RIM_R_DIR);
    float keySpec = pow(max(dot(n, hKey), 0.0), 210.0) * 2.3;
    float bulbSpec = pow(max(dot(n, hBulb), 0.0), 140.0) * 1.15;
    float fillSpec = pow(max(dot(n, hFill), 0.0), 64.0) * 0.55;
    float rimSpec = pow(max(dot(n, hRim), 0.0), 80.0) * 0.65;
    vec3 glint = KEY_COLOR * keySpec + bulbRad * bulbSpec + FILL_COLOR * fillSpec + RIM_COLOR * rimSpec;
    vec3 refl = envRadiance(reflect(-v, n), 0.035);
    float causticArc = pow(clamp(dot(-KEY_DIR, n) * 0.58 + 0.42, 0.0, 1.0), 2.5) * (0.32 + 0.68 * rim);
    float bulbArc = pow(clamp(dot(-bulbDir, n) * 0.55 + 0.45, 0.0, 1.0), 2.4) * (0.25 + 0.75 * rim);
    vec3 interior = vec3(0.055, 0.001, 0.0025);
    vec3 rubyRim = vec3(0.76, 0.014, 0.020) * (0.32 * rim + 0.68 * thinRim);
    vec3 causticGlow = vec3(1.15, 0.038, 0.032) * (causticArc * 0.78 + bulbArc * 0.35);
    vec3 col = interior + rubyRim + causticGlow + refl * (0.14 + 0.55 * thinRim) + glint;
    float glintAlpha = min(length(glint) * 0.38, 0.68);
    float alpha = clamp(0.22 + 0.66 * rim + 0.38 * causticArc + glintAlpha, 0.0, 0.96);
    color = vec4(display(col), alpha);
    return;
  }

  float radial = clamp(length(vLocalPos.xz) / radius, 0.0, 1.0);
  if (kind > 1.5) {
    float wave = sin(radial * 20.0 - fluidClock * 3.6) * (0.007 + 0.022 * energy) * (1.0 - radial * 0.65);
    vec2 radDir = length(vLocalPos.xz) > 1e-4 ? normalize(vLocalPos.xz) : vec2(1.0, 0.0);
    n = normalize(n + vec3(radDir.x * wave, 0.0, radDir.y * wave));
  } else if (kind < 0.5) {
    float rippleN = sin(world.y * 6.5 - fluidClock * 1.4 + world.x * 4.0) * (0.005 + 0.008 * energy);
    n = normalize(n + vec3(rippleN, rippleN * 0.5, -rippleN));
  }

  float straight = clamp(dot(n, v), 0.0, 1.0);
  float light = lit(world, n, KEY_DIR);
  vec3 hKey = normalize(v + KEY_DIR);
  vec3 hBulb = normalize(v + bulbDir);
  vec3 hFill = normalize(v + FILL_DIR);
  vec3 hRim = normalize(v + RIM_R_DIR);

  float fresnel = (kind > 1.5 ? 0.036 : 0.028) + (kind > 1.5 ? 0.72 : 0.64) * pow(1.0 - straight, 5.0);
  vec3 shine = envRadiance(reflect(-v, n), 0.045) * mix(0.68, 1.18, light);
  shine += KEY_COLOR * pow(max(dot(n, hKey), 0.0), 175.0) * 1.60 * mix(0.45, 1.0, light);
  if (kind < 0.5) {
    vec3 nFlat = normalize(vec3(n.x, n.y * 0.35, n.z));
    vec3 hFlat = normalize(vec3(hKey.x, hKey.y * 0.35, hKey.z));
    shine += KEY_COLOR * pow(max(dot(nFlat, hFlat), 0.0), 92.0) * 0.62 * mix(0.40, 1.0, light);
  }
  shine += bulbRad * pow(max(dot(n, hBulb), 0.0), 130.0) * 0.78;
  shine += FILL_COLOR * pow(max(dot(n, hFill), 0.0), 54.0) * 0.85;
  shine += RIM_COLOR * pow(max(dot(n, hRim), 0.0), 70.0) * 0.70;

  float inTank = step(abs(world.x), 8.6) * step(-3.6, world.y) * step(world.y, 3.45) * step(abs(world.z), 3.25);
  vec3 behindBase = mix(vec3(0.66, 0.52, 0.38), vec3(0.80, 0.74, 0.66), inTank);
  vec3 through = refract(-v, n, 1.0 / 1.36);
  float floorGlow = smoothstep(0.28, -0.72, through.y);
  vec3 behind = behindBase * mix(vec3(0.62, 0.64, 0.68), KEY_COLOR * 0.50 + bulbRad * 0.34, 0.40 + 0.60 * floorGlow);

  vec3 absorb = vec3(4.55, 28.0, 24.0);
  float depth;
  if (kind > 1.5) {
    float capillaryLip = smoothstep(0.76, 0.99, radial) * smoothstep(-0.004, 0.026, vLocalPos.y);
    float centerDepth = 0.68 + 0.72 * density * straight;
    depth = mix(centerDepth, 0.34, capillaryLip * 0.78);
  } else if (kind > 0.5) {
    float girth = length(vLocalPos.xz) * vScale.x;
    depth = 0.16 + 5.2 * girth * straight;
  } else {
    float chord = 0.24 + (0.62 + 0.95 * straight * straight) * density;
    float lowerCurve = smoothstep(-0.08, -0.82, n.y) * 0.44;
    float litEdge = smoothstep(0.55, 0.05, straight) * (0.20 + 0.22 * max(dot(n, KEY_DIR), 0.0));
    depth = max(0.20, chord * (1.0 - lowerCurve) * (1.0 - litEdge));
  }

  vec3 clear = behind * exp(-absorb * depth);
  float keyFocus = pow(clamp(dot(-KEY_DIR, n) * 0.5 + 0.5, 0.0, 1.0), 2.6) * mix(0.45, 1.0, light);
  float bulbFocus = pow(clamp(dot(-bulbDir, n) * 0.5 + 0.5, 0.0, 1.0), 2.4);
  float rimGlow = pow(1.0 - straight, 2.4);
  float swirl = 0.5 + 0.5 * sin(world.y * 5.2 - fluidClock * 1.15 + sin(world.x * 3.8 + world.z * 3.5 + fluidClock * 0.65));
  vec3 caustics = (KEY_COLOR * (0.20 * keyFocus + 0.10 * rimGlow * mix(0.45, 1.0, light)) + bulbRad * (0.16 * bulbFocus + 0.08 * rimGlow))
    * vec3(0.20, 0.0025, 0.005) * exp(-absorb.x * depth * 0.50) * (0.90 + (0.14 + 0.14 * energy) * swirl);

  if (kind > 1.5) {
    float lipGlint = smoothstep(0.84, 0.995, radial) * smoothstep(0.0, 0.032, vLocalPos.y);
    float dirLit = pow(max(dot(n, KEY_DIR) * 0.5 + 0.5, 0.0), 1.8);
    caustics += vec3(0.18, 0.003, 0.006) * lipGlint * dirLit;
  }

  vec3 cloudy = vec3(0.022, 0.0004, 0.0010) * (KEY_COLOR * mix(0.32, 1.0, light) * clamp(dot(n, KEY_DIR) * 0.6 + 0.4, 0.0, 1.0) + bulbRad * 0.22 + 0.40);
  color = vec4(display((clear * 0.88 + caustics + cloudy) * (1.0 - fresnel) + shine * fresnel), 1.0);
}`,
};
