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
vec3 shaped(vec4 m) { return position + squash * m.x + swell * m.w; }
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

export const droplet = {
  vertex: `${HEAD}${POSE}
uniform mat4 view;
out vec3 world;
out vec3 facing;
out float girth;
out float isEye;
out float heat;
void main() {
  vec4 m = meta();
  if (m.y < 0.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  mat4x3 skinMatrix = skin();
  vec3 p = shaped(m);
  world = skinMatrix * vec4(p, 1.0);
  facing = mat3(skinMatrix) * normal;
  float leg = 1.0 - smoothstep(0.10, 0.22, p.y);
  girth = mix(length(p.xz), 0.07, leg);
  isEye = eye;
  heat = clamp(m.w, 0.0, 1.2);
  gl_Position = view * vec4(world, 1.0);
}`,
  fragment: `${HEAD}${ROOM}${SHADOW}
uniform vec3 camera;
in vec3 world;
in vec3 facing;
in float girth;
in float isEye;
in float heat;
out vec4 color;
void main() {
  vec3 n = normalize(facing);
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.024 + 0.976 * pow(1.0 - straight, 5.0);
  float light = lit(world, n);
  vec3 shine = room(reflect(-v, n)) * mix(0.55, 1.0, light);
  if (isEye > 0.5) {
    color = vec4(display(vec3(0.004) + shine * (0.03 + fresnel)), 1.0);
    return;
  }
  float glow = clamp(heat, 0.0, 1.0);
  float pulse = max(heat - 0.96, 0.0) * 3.0;
  vec3 through = refract(-v, n, 1.0 / 1.36);
  float depth = 0.045 + 2.0 * girth * straight;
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
  if (m.y >= 0.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  float t = -m.y;
  if (t >= 0.92) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec3 origin = joint(0.0) * vec4(0.0, 0.0, 0.0, 1.0);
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
  vec3 v = normalize(camera - world);
  float straight = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = 0.024 + 0.976 * pow(1.0 - straight, 5.0);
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
  if (radius <= 0.0) {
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
