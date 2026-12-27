const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
`;

const JOINT_FETCH = `
uniform highp sampler2D poses;
mat4x3 joint(float index) {
  int at = 1 + int(index) * 3;
  return transpose(mat3x4(
    texelFetch(poses, ivec2(at, gl_InstanceID), 0),
    texelFetch(poses, ivec2(at + 1, gl_InstanceID), 0),
    texelFetch(poses, ivec2(at + 2, gl_InstanceID), 0)));
}
`;

const POSE = `${JOINT_FETCH}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 squash;
layout(location=3) in vec3 swell;
layout(location=4) in vec4 joints;
layout(location=5) in vec4 weights;
layout(location=6) in float eye;
mat4x3 skin() {
  return joint(joints.x) * weights.x + joint(joints.y) * weights.y + joint(joints.z) * weights.z + joint(joints.w) * weights.w;
}
vec4 meta() { return texelFetch(poses, ivec2(0, gl_InstanceID), 0); }
vec3 shaped(vec4 m) { return position + squash * m.x + swell * max(m.w, 0.0); }
`;

const ROOM = `
uniform vec3 lamp;
const vec3 LAMP_COLOR = vec3(1.0, 0.86, 0.70) * 3.1;
const vec3 PLASTER = vec3(0.74, 0.70, 0.63);
vec3 room(vec3 d) {
  vec3 c = mix(vec3(0.30, 0.27, 0.23), vec3(0.050, 0.068, 0.105), smoothstep(-0.25, 0.35, d.y));
  vec3 side = normalize(cross(vec3(0, 1, 0), lamp));
  vec3 up = cross(lamp, side);
  vec2 p = vec2(dot(d, side), dot(d, up));
  float box = smoothstep(0.20, 0.15, abs(p.x)) * smoothstep(0.26, 0.21, abs(p.y)) * step(0.0, dot(d, lamp));
  vec3 fill = normalize(vec3(0.75, 0.25, 0.6));
  c += vec3(0.42, 0.50, 0.66) * smoothstep(0.90, 0.97, dot(d, fill));
  return c + LAMP_COLOR * 2.2 * box;
}
vec3 display(vec3 c) {
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;

const SHADOW = `
uniform sampler2DShadow shadows;
uniform mat4 lampView;
float lit(vec3 world, vec3 n) {
  vec3 p = (lampView * vec4(world + n * 0.03, 1.0)).xyz * 0.5 + 0.5;
  float sum = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++)
    sum += texture(shadows, vec3(p.xy + (vec2(x, y) - 0.5) * 1.3 / 2048.0, p.z - 0.0008));
  return sum / 16.0;
}
`;

export const dropletShadow = {
  vertex: `${HEAD}${POSE}uniform mat4 lampView; void main() { vec4 m = meta(); if (m.y < 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } gl_Position = lampView * vec4(skin() * vec4(shaped(m), 1.0), 1.0); }`,
  fragment: `${HEAD}void main() {}`,
};

export const stageShadow = {
  vertex: `${HEAD}layout(location=0) in vec3 position; uniform mat4 lampView; void main() { gl_Position = lampView * vec4(position, 1.0); }`,
  fragment: `${HEAD}void main() {}`,
};

export const brickShadow = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=2) in vec4 placement;
uniform mat4 lampView;
void main() {
  float s = mix(0.65, 1.0, placement.w);
  vec3 world = placement.xyz + vec3(position.x * s, position.y * s + (1.0 - placement.w) * 0.04, position.z * s);
  gl_Position = lampView * vec4(world, 1.0);
}`,
  fragment: `${HEAD}void main() {}`,
};

export const droplet = {
  vertex: `${HEAD}${POSE}
uniform mat4 view;
out vec3 world;
out vec3 facing;
out vec3 localPos;
out float girth;
out float isEye;
out float heat;
out float crust;
void main() {
  vec4 m = meta();
  if (m.y < 0.0) {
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
  facing = mat3(skinMatrix) * bentNormal;
  localPos = position;
  float leg = 1.0 - smoothstep(0.10, 0.22, p.y);
  girth = mix(length(p.xz), 0.07, leg);
  isEye = eye;
  heat = clamp(m.w, 0.0, 1.2);
  crust = clamp(-m.w, 0.0, 1.0);
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${ROOM}${SHADOW}
uniform vec3 camera;
in vec3 world;
in vec3 facing;
in vec3 localPos;
in float girth;
in float isEye;
in float heat;
in float crust;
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
  return noise3(p) * 0.56 + noise3(p * 2.13 + 7.3) * 0.29 + noise3(p * 4.47 + 19.1) * 0.15;
}
float voronoiEdge(vec3 x) {
  vec3 n = floor(x), f = fract(x);
  vec3 mg = vec3(0.0), mr = vec3(0.0);
  float md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 r = g + hash3(n + g) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = mg + vec3(float(i), float(j), float(k));
    vec3 r = g + hash3(n + g) - f;
    vec3 diff = r - mr;
    if (dot(diff, diff) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(diff)));
  }
  return md;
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
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.024 + 0.56 * pow(1.0 - straight, 5.0);
  float light = lit(world, n);
  vec3 shine = room(reflect(-v, n)) * mix(0.55, 1.0, light);
  if (isEye > 0.5) {
    color = vec4(display(vec3(0.004) + shine * (0.03 + fresnel)), 1.0);
    return;
  }
  if (crust > 0.01) {
    vec3 p = localPos;
    vec3 w1 = vec3(fbm3(p * 6.0 + vec3(1.7, 9.2, 4.1)), fbm3(p * 6.0 + vec3(8.3, 2.8, 13.4)), fbm3(p * 6.0 + vec3(4.9, 11.5, 2.3))) - 0.5;
    vec3 w2 = vec3(noise3(p * 20.0 + 3.1), noise3(p * 20.0 + 11.7), noise3(p * 20.0 + 23.4)) - 0.5;
    vec3 q = p + w1 * 0.13 + w2 * 0.018;
    float dMajor = voronoiEdge(q * 4.4 + vec3(1.6, 0.9, 2.4));
    float dFine = voronoiEdge((p + w1 * 0.07) * 9.5 + vec3(9.2, 4.1, 6.5));
    float bulk = smoothstep(0.15, 0.30, p.y) * smoothstep(1.00, 0.78, p.y);
    float eyeDist = length(vec3(abs(p.x) - 0.19, p.y - 0.42, p.z - 0.32));
    float shy = smoothstep(0.11, 0.055, eyeDist) * 0.018 + smoothstep(0.18, 0.10, p.y) * 0.025;
    float width = (0.016 + 0.022 * (fbm3(p * 4.5 + 14.0) - 0.35)) * (0.45 + 0.55 * bulk) - shy;
    float majorCrack = smoothstep(width + 0.012, width - 0.004, dMajor) * smoothstep(0.0, 0.008, width);
    float majorSoft = smoothstep(width + 0.028, width - 0.004, dMajor) * smoothstep(0.0, 0.008, width);
    float finePatch = smoothstep(0.46, 0.72, fbm3(p * 5.4 + 27.0)) * smoothstep(0.14, 0.24, p.y);
    float fineCrack = smoothstep(0.020 * finePatch + 0.007, 0.002, dFine) * finePatch * 0.75;
    float split = max(majorCrack, fineCrack);
    float rim = smoothstep(width + 0.075, width + 0.010, dMajor) * (1.0 - majorCrack) * smoothstep(0.0, 0.008, width);
    float cloud = fbm3(p * 5.0 + 3.0);
    float dust = fbm3(p * 14.0 + 17.0);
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
    float sun = max(dot(bn, lamp), 0.0) * lit(world, bn);
    vec3 sky = mix(vec3(0.26, 0.23, 0.21), vec3(0.22, 0.24, 0.29), bn.y * 0.5 + 0.5);
    vec3 hVec = normalize(lamp + v);
    float matteSpec = pow(max(dot(bn, hVec), 0.0), 4.5) * 0.010 * sun * (1.0 - split);
    float dryRim = pow(1.0 - clamp(dot(bn, v), 0.0, 1.0), 3.0) * 0.012 * (1.0 - split);
    vec3 solid = albedo * (LAMP_COLOR * 0.38 * sun + sky * 1.15) * ao + LAMP_COLOR * matteSpec + vec3(0.15, 0.12, 0.10) * dryRim;
    color = vec4(display(solid), 1.0);
    return;
  }
  float glow = clamp(heat, 0.0, 1.0);
  float pulse = max(heat - 0.96, 0.0) * 3.0;
  vec3 through = refract(-v, n, 1.0 / 1.36);
  float depth = 0.16 + 2.0 * girth * straight;
  vec3 absorb = vec3(mix(5.2, 2.05, glow), mix(30.0, 28.0, glow), mix(25.0, 24.0, glow));
  float floorGlow = smoothstep(0.25, -0.75, through.y);
  vec3 behind = PLASTER * mix(vec3(0.55, 0.58, 0.62), LAMP_COLOR * 0.42, 0.35 + 0.65 * floorGlow);
  vec3 clear = behind * exp(-absorb * depth);
  float focus = pow(clamp(dot(-lamp, n) * 0.5 + 0.5, 0.0, 1.0), 3.0) * light;
  vec3 caustics = LAMP_COLOR * vec3(0.15, 0.002, 0.004) * focus * exp(-absorb.x * depth * 0.5);
  vec3 cloudy = vec3(0.026, 0.0003, 0.0010) * (LAMP_COLOR * light * clamp(dot(n, lamp) * 0.6 + 0.4, 0.0, 1.0) + 0.35);
  float shade = 0.52 + 0.48 * clamp(dot(n, lamp) * 0.5 + 0.5, 0.0, 1.0);
  float core = pow(straight, 1.45);
  vec3 furnace = vec3(0.78, 0.002, 0.007) * glow * shade * (0.14 + 0.86 * core + 0.24 * pulse);
  color = vec4(display((clear * 0.8 + caustics + cloudy + furnace) * (1.0 - fresnel) + shine * fresnel), 1.0);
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
    vec3 flatVel = vec3(velocity.x * 0.78, max(velocity.y * 0.24, 0.34), velocity.z * 0.42);
    float flight = min(t * 2.8, 0.65);
    vec3 outDir = normalize(vec3(velocity.x, 0.0, velocity.z * 0.7));
    vec3 pos = origin + vec3(0.0, 0.05, 0.0) + outDir * 0.34 + flatVel * flight + vec3(0.0, -4.6 * flight * flight, 0.0);
    float scale = radius * 0.68 * fade;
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
  float scale = radius * (1.0 - smoothstep(0.56, 0.92, t));
  vec3 start = normalize(velocity) * 0.26;
  vec3 pos = origin + vec3(0.0, 0.52, 0.0) + start + velocity * t + vec3(0.0, -5.2 * t * t, 0.0);
  float floorY = origin.y + scale * 0.45;
  float hit = step(pos.y, floorY);
  pos.y = max(pos.y, floorY);
  vec3 stretch = mix(vec3(1.0), vec3(1.35, 0.45, 1.35), hit);
  world = pos + position * stretch * scale;
  facing = normalize(normal / stretch);
  heat = 1.0 - smoothstep(0.12, 0.80, t);
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${ROOM}
uniform vec3 camera;
in vec3 world;
in vec3 facing;
in float heat;
out vec4 color;
void main() {
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.024 + 0.56 * pow(1.0 - straight, 5.0);
  vec3 shine = room(reflect(-v, n));
  float sun = clamp(dot(n, lamp) * 0.5 + 0.5, 0.0, 1.0);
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
void main() {
  vec4 meta = texelFetch(poses, ivec2(0, gl_InstanceID), 0);
  float radius = meta.y;
  if (radius <= 0.0 || radius > 1.5) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  float wobble = sin(meta.z * 6.2831853) * 0.014;
  vec3 stretch = vec3(1.0 - wobble * 0.5, 1.0 + wobble, 1.0 - wobble * 0.5);
  vec3 center = (joint(0.0) * vec4(0.0, 0.0, 0.0, 1.0)) + vec3(0.0, 0.48, 0.0);
  world = center + position * stretch * radius;
  facing = normalize(normal / stretch);
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${ROOM}
uniform vec3 camera;
in vec3 world;
in vec3 facing;
out vec4 color;
void main() {
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = pow(1.0 - straight, 3.0);
  float edge = pow(1.0 - straight, 5.4);
  vec3 refl = room(reflect(-v, n));
  vec3 reflSrgb = display(refl);
  float windowHit = smoothstep(0.60, 1.9, dot(refl, vec3(0.3, 0.5, 0.2)));
  float spec = pow(max(dot(reflect(-lamp, n), v), 0.0), 80.0);
  float fillSpec = pow(max(dot(reflect(-normalize(vec3(0.68, -0.35, 0.64)), n), v), 0.0), 32.0);
  if (!gl_FrontFacing) {
    float alpha = 0.012 + 0.16 * fresnel;
    vec3 rimCol = mix(vec3(0.46, 0.44, 0.41), reflSrgb, 0.55);
    vec3 glint = vec3(0.98, 0.96, 0.93) * (0.28 * fillSpec + 0.18 * spec + 0.12 * windowHit);
    color = vec4(rimCol * alpha + glint, alpha);
    return;
  }
  float alpha = clamp(0.02 + 0.34 * fresnel + 0.26 * edge + 0.14 * windowHit, 0.0, 0.85);
  vec3 contour = mix(vec3(0.32, 0.31, 0.29), vec3(0.92, 0.90, 0.86), smoothstep(-0.2, 0.75, dot(n, lamp)));
  vec3 coat = mix(contour, reflSrgb, 0.50 + 0.45 * windowHit);
  vec3 highlight = vec3(1.0, 0.98, 0.94) * (0.62 * spec + 0.24 * windowHit + 0.16 * fillSpec);
  color = vec4(coat * alpha + highlight, alpha);
}`,
};

export const stage = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 view;
out vec3 world;
out vec3 facing;
void main() { world = position; facing = normal; gl_Position = view * vec4(position, 1.0); }`,
  fragment: `${HEAD}${ROOM}${SHADOW}
uniform vec4 glows[6];
in vec3 world;
in vec3 facing;
out vec4 color;
float grain(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(0, 1, 57, 58) + dot(i, vec3(1, 57, 113));
  vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 113.0) * 43758.5453);
  vec4 z = mix(a, b, f.z);
  vec2 y = mix(z.xy, z.zw, f.y);
  return mix(y.x, y.y, f.x);
}
void main() {
  vec3 n = normalize(facing);
  float rough = grain(world * 3.0) * 0.6 + grain(world * 11.0) * 0.3 + grain(world * 37.0) * 0.1;
  vec3 plaster = PLASTER * (0.90 + 0.16 * rough);
  float sun = max(dot(n, lamp), 0.0) * lit(world, n);
  vec3 sky = mix(vec3(0.20, 0.185, 0.165), vec3(0.17, 0.20, 0.26), n.y * 0.5 + 0.5);
  vec3 ember = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float strength = glows[i].w;
    if (strength <= 0.0) continue;
    vec3 delta = glows[i].xyz - world;
    float d2 = dot(delta, delta);
    float side = max(dot(n, normalize(delta)), 0.0);
    ember += vec3(1.0, 0.045, 0.038) * strength * (0.58 * side / (0.28 + d2 * 1.45));
  }
  color = vec4(display(plaster * (LAMP_COLOR * 0.36 * sun + sky + ember)), 1.0);
}`,
};

export const brick = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 placement;
uniform mat4 view;
out vec3 world;
out vec3 facing;
out float shade;
void main() {
  float s = mix(0.65, 1.0, placement.w);
  world = placement.xyz + vec3(position.x * s, position.y * s + (1.0 - placement.w) * 0.04, position.z * s);
  facing = normal;
  shade = 0.96 + 0.08 * fract(sin(float(gl_InstanceID) * 19.37 + 1.7) * 43758.5453);
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${ROOM}${SHADOW}
uniform vec4 glows[6];
in vec3 world;
in vec3 facing;
in float shade;
out vec4 color;
float grain(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(0, 1, 57, 58) + dot(i, vec3(1, 57, 113));
  vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 113.0) * 43758.5453);
  vec4 z = mix(a, b, f.z);
  vec2 y = mix(z.xy, z.zw, f.y);
  return mix(y.x, y.y, f.x);
}
void main() {
  vec3 n = normalize(facing);
  float rough = grain(world * 5.0) * 0.55 + grain(world * 17.0) * 0.3 + grain(world * 47.0) * 0.15;
  vec3 plaster = vec3(0.80, 0.765, 0.70) * shade * (0.91 + 0.15 * rough);
  float sun = max(dot(n, lamp), 0.0) * lit(world, n);
  vec3 sky = mix(vec3(0.20, 0.185, 0.165), vec3(0.18, 0.21, 0.27), n.y * 0.5 + 0.5);
  vec3 ember = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float strength = glows[i].w;
    if (strength <= 0.0) continue;
    vec3 delta = glows[i].xyz - world;
    float d2 = dot(delta, delta);
    float side = max(dot(n, normalize(delta)), 0.0);
    ember += vec3(1.0, 0.045, 0.038) * strength * (0.58 * side / (0.28 + d2 * 1.45));
  }
  color = vec4(display(plaster * (LAMP_COLOR * 0.38 * sun + sky + ember)), 1.0);
}`,
};

export const vialCollar = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 view;
out vec3 world;
out vec3 facing;
void main() { world = position; facing = normal; gl_Position = view * vec4(position, 1.0); }`,
  fragment: `${HEAD}${ROOM}${SHADOW}
uniform vec3 camera;
in vec3 world;
in vec3 facing;
out vec4 color;
void main() {
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float light = lit(world, n);
  vec3 brass = vec3(0.62, 0.45, 0.21);
  vec3 patina = vec3(0.24, 0.17, 0.08);
  float ring = 0.5 + 0.5 * sin(world.y * 140.0);
  vec3 albedo = mix(patina, brass, 0.68 + 0.18 * ring);
  vec3 refl = room(reflect(-v, n)) * mix(0.45, 1.0, light);
  vec3 h = normalize(lamp + v);
  float spec = pow(max(dot(n, h), 0.0), 42.0) * light;
  float diff = max(dot(n, lamp), 0.0) * light;
  vec3 fresnel = mix(albedo, vec3(0.95, 0.84, 0.56), pow(1.0 - straight, 4.0));
  vec3 litCol = albedo * (LAMP_COLOR * 0.14 * diff + 0.10) + refl * fresnel * 0.52 + LAMP_COLOR * albedo * spec * 1.1;
  color = vec4(display(litCol), 1.0);
}`,
};

export const vialFill = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 view;
out vec3 world;
out vec3 facing;
void main() { world = position; facing = normal; gl_Position = view * vec4(position, 1.0); }`,
  fragment: `${HEAD}${ROOM}
uniform vec3 camera;
in vec3 world;
in vec3 facing;
out vec4 color;
void main() {
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.03 + 0.97 * pow(1.0 - straight, 4.0);
  vec3 shine = room(reflect(-v, n));
  float meniscus = smoothstep(0.55, 0.95, n.y);
  float sun = clamp(dot(n, lamp) * 0.5 + 0.5, 0.0, 1.0);
  vec3 red = mix(vec3(0.11, 0.0004, 0.0012), vec3(0.32, 0.0014, 0.0032), 0.25 + 0.55 * sun + 0.20 * meniscus);
  float rim = pow(1.0 - straight, 2.2);
  float alpha = gl_FrontFacing ? mix(0.72, 0.91, rim) : 0.34;
  vec3 outCol = display(red * (1.0 - fresnel * 0.65) + shine * fresnel * (0.42 + 0.58 * meniscus));
  color = vec4(outCol * alpha, alpha);
}`,
};

export const vialGlass = {
  vertex: `${HEAD}
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 view;
out vec3 world;
out vec3 facing;
void main() { world = position; facing = normal; gl_Position = view * vec4(position, 1.0); }`,
  fragment: `${HEAD}${ROOM}
uniform vec3 camera;
in vec3 world;
in vec3 facing;
out vec4 color;
void main() {
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = pow(1.0 - straight, 2.8);
  float edge = pow(1.0 - straight, 5.0);
  vec3 refl = room(reflect(-v, n));
  vec3 reflSrgb = display(refl);
  float windowHit = smoothstep(0.55, 1.8, dot(refl, vec3(0.3, 0.5, 0.2)));
  float spec = pow(max(dot(reflect(-lamp, n), v), 0.0), 96.0);
  float fillSpec = pow(max(dot(reflect(-normalize(vec3(0.68, -0.35, 0.64)), n), v), 0.0), 36.0);
  if (!gl_FrontFacing) {
    float alpha = 0.025 + 0.18 * fresnel;
    vec3 rimCol = mix(vec3(0.45, 0.44, 0.41), reflSrgb, 0.55);
    vec3 glint = vec3(0.98, 0.96, 0.93) * (0.24 * fillSpec + 0.16 * spec + 0.10 * windowHit);
    color = vec4(rimCol * alpha + glint, alpha);
    return;
  }
  float alpha = clamp(0.03 + 0.36 * fresnel + 0.28 * edge + 0.15 * windowHit, 0.0, 0.86);
  vec3 contour = mix(vec3(0.30, 0.30, 0.28), vec3(0.92, 0.90, 0.86), smoothstep(-0.2, 0.75, dot(n, lamp)));
  vec3 coat = mix(contour, reflSrgb, 0.50 + 0.45 * windowHit);
  vec3 highlight = vec3(1.0, 0.98, 0.94) * (0.68 * spec + 0.26 * windowHit + 0.18 * fillSpec);
  color = vec4(coat * alpha + highlight, alpha);
}`,
};
