import { composeTrs, createFallbackTextures, loadGlb, quatAxisAngle, quatMul } from './glb.js';
import { createRenderer } from './scene-renderer.js';

const ASSETS = [
  'models/environment-table.glb',
  'models/environment-tank.glb',
  'models/lamp.glb',
  'models/console.glb',
  'models/props-spawner.glb',
  'models/props-vial.glb',
  'models/props-loupe.glb',
  'models/cabinet.glb',
];

const STEP_SECONDS = 1 / 60;
const LONGEST_FRAME = 0.1;
const TERRAIN_FLOATS = 8;
const CHUNK_MAX_VERTS = 4096;
const CHUNK_MAX_INDICES = 16384;
const BACK_MAX_VERTS = 6144;
const BACK_MAX_INDICES = 32768;
const MAX_EVENTS = 32;
const MAX_CRUMBS = 180;
const CRUMB_BOX_VERTS = 24;
const CRUMB_BOX_INDICES = 36;

const HERO_FOCAL = 65.0;
const HERO_SENSOR = 36.0;
const HERO_SHIFT_Y = -0.2507;
const HERO_ASPECT = 16 / 9;
const HERO_TARGET = [0, 5.79, 0];
const HERO_EYE = [0, 11.8, 48.95];
const ORBIT_PIVOT = [-1.0, -1.2, 0.8];
const CABINET_FOCAL = 62.0;
const CABINET_EYE = [8.6, -0.42, 21.0];
const CABINET_TARGET = [8.6, -0.42, -14.6];
const CABINET_ORBIT_PIVOT = [8.6, -0.42, -15.5];
const CABINET_FRONT_Z = -14.6;
const CABINET_DRAWER_SLIDE = 2.8;
const CABINET_COMPLETED_INIT = [2, 4, 5, 7, 12];
const CABINET_COLS = 4;
const CABINET_ROWS = 3;
const CABINET_X0 = 1.11;
const CABINET_X1 = 16.09;
const CABINET_Y0 = -4.86;
const CABINET_Y1 = 3.06;
const DRAWER_NODES = ['DrawerBody', 'DrawerGlass', 'DrawerVialFill', 'DrawerBulb', 'DrawerPlaster'];
const CONSOLE_BUTTONS = ['ButtonPause', 'ButtonNuke', 'ButtonCabinet', 'ButtonFastForward', 'ButtonRestart', 'ButtonAudio'];
const CONSOLE_PICKABLES = [
  'Ampoule1', 'Ampoule2', 'Ampoule3', 'Ampoule4', 'Ampoule5', 'Ampoule6', 'Ampoule7', 'Ampoule8',
  'KnobRateDown', 'KnobRateUp',
  ...CONSOLE_BUTTONS,
];
const BUTTON_PRESS = [0, -0.078, -0.019];
const LIFT_HEIGHT = 0.72;
const DIGIT_STEP = (Math.PI * 2) / 10;
const LOUPE_HINGE = [-8.83, -1.85, 3.72];
const LOUPE_HERO = [-3.8, 1.05, 3.72];
const LOUPE_REST_LEN = Math.hypot(LOUPE_HERO[0] - LOUPE_HINGE[0], LOUPE_HERO[1] - LOUPE_HINGE[1]);
const LOUPE_REST_ANGLE = Math.atan2(LOUPE_HERO[1] - LOUPE_HINGE[1], LOUPE_HERO[0] - LOUPE_HINGE[0]);
const LOUPE_STAGES = ['LoupeArmStage1', 'LoupeArmStage2', 'LoupeArmStage3', 'LoupeArmStage4', 'LoupeArmStage5'];
const LOUPE_ROOM = [2.45, 2.35, 2.35, 2.35, 2.35, 1.244];
const LOUPE_ROOM_TOTAL = LOUPE_ROOM.reduce((a, b) => a + b, 0);
const LOUPE_SHORTEST = 4.75;
const LOUPE_MOUNT_MIN_Y = -2.9;
const LOUPE_MOUNT_MAX_Y = 2.55;
const TANK_HIT_X = 8.45;
const TANK_HIT_Y = 3.35;
const LOUPE_MIN_X = -7.55;
const LOUPE_MAX_X = 7.65;
const LOUPE_MIN_Y = -2.55;
const LOUPE_MAX_Y = 2.65;
const CARVE_PLANE_Z = 2.45;

const SLOT_TOOL = {
  1: 6,
  2: 7,
  3: 5,
  4: 8,
  5: 4,
  6: 2,
  7: 3,
  8: 1,
};

function isBrushSlot(slot) {
  return slot === 1 || slot === 2 || slot === 4;
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

function multiplyMat4(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function invertMat4(m) {
  const out = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) return null;
  det = 1 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

function unprojectPoint(inv, nx, ny, nz) {
  const x = inv[0] * nx + inv[4] * ny + inv[8] * nz + inv[12];
  const y = inv[1] * nx + inv[5] * ny + inv[9] * nz + inv[13];
  const z = inv[2] * nx + inv[6] * ny + inv[10] * nz + inv[14];
  const w = inv[3] * nx + inv[7] * ny + inv[11] * nz + inv[15];
  const invW = Math.abs(w) > 1e-8 ? 1 / w : 1;
  return [x * invW, y * invW, z * invW];
}

function mountTargetFor(lx, ly) {
  const dx = lx - LOUPE_HINGE[0];
  const dRest = Math.hypot(dx, ly - LOUPE_HINGE[1]);
  if (dRest >= LOUPE_SHORTEST) return LOUPE_HINGE[1];
  const needY = Math.sqrt(Math.max(0, LOUPE_SHORTEST * LOUPE_SHORTEST - dx * dx));
  if (ly < -0.45) return Math.max(LOUPE_HINGE[1], Math.min(LOUPE_MOUNT_MAX_Y, ly + needY));
  return Math.max(LOUPE_MOUNT_MIN_Y, Math.min(LOUPE_HINGE[1], ly - needY));
}

function lookAt(eye, target) {
  const z = norm(sub(eye, target));
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ]);
}

function perspective(aspect, shiftY, near, far, focal = HERO_FOCAL) {
  const baseX = focal / (HERO_SENSOR * 0.5);
  let sx = baseX;
  let sy = baseX * aspect;
  if (aspect > HERO_ASPECT) {
    sy = baseX * HERO_ASPECT;
    sx = sy / aspect;
  }
  const m = new Float32Array(16);
  m[0] = sx;
  m[5] = sy;
  m[9] = 2 * shiftY * (sy / sx);
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

function ortho(left, right, bottom, top, near, far) {
  const m = new Float32Array(16);
  m[0] = 2 / (right - left);
  m[5] = 2 / (top - bottom);
  m[10] = -2 / (far - near);
  m[12] = -(right + left) / (right - left);
  m[13] = -(top + bottom) / (top - bottom);
  m[14] = -(far + near) / (far - near);
  m[15] = 1;
  return m;
}

function makeLampView(center, halfW, halfH, far, lightDir = [-21.5, 16.8, 20.0]) {
  const dir = norm(lightDir);
  const eye = [center[0] + dir[0] * 35, center[1] + dir[1] * 35, center[2] + dir[2] * 35];
  return multiplyMat4(ortho(-halfW, halfW, -halfH, halfH, 2, far), lookAt(eye, center));
}

function isCabinetPart(name) {
  return name.startsWith('Cabinet') || name.startsWith('Drawer');
}

function createMeshSlot(gl) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  const stride = TERRAIN_FLOATS * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bindVertexArray(null);
  return { vao, vbo, ibo, count: 0 };
}

function uploadSlot(gl, slot, verts, idxs) {
  slot.count = idxs.length;
  if (idxs.length === 0) return;
  gl.bindVertexArray(slot.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, slot.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, slot.ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxs, gl.DYNAMIC_DRAW);
  gl.bindVertexArray(null);
}

const BOX_FACES = [
  { n: [0, 0, 1], c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { n: [0, 0, -1], c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
  { n: [0, 1, 0], c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
  { n: [0, -1, 0], c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  { n: [1, 0, 0], c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
];

async function createDynamicTerrain(gl, initialPreset) {
  const response = await fetch('droplets.wasm');
  if (!response.ok) throw new Error(`Loading droplets.wasm failed with status ${response.status}. Run scripts/build.sh.`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();

  function reserve(bytes) {
    const at = blood.blood_alloc(bytes, 16) >>> 0;
    if (!at) throw new Error(`Reserving ${bytes} WASM bytes failed.`);
    return at;
  }

  const terrainPtr = reserve(blood.droplets_terrain_bytes());
  const chunkCount = blood.droplets_terrain_chunk_count();
  const vertBufPtr = reserve(BACK_MAX_VERTS * TERRAIN_FLOATS * 4);
  const idxBufPtr = reserve(BACK_MAX_INDICES * 4);
  const countsPtr = reserve(8);
  const eventsPtr = reserve(MAX_EVENTS * 4 * 4);

  const backSlot = createMeshSlot(gl);
  const chunkSlots = Array.from({ length: chunkCount }, () => createMeshSlot(gl));
  const crumbSlot = createMeshSlot(gl);
  const crumbVerts = new Float32Array(MAX_CRUMBS * CRUMB_BOX_VERTS * TERRAIN_FLOATS);
  const crumbIdxs = new Uint32Array(MAX_CRUMBS * CRUMB_BOX_INDICES);
  for (let i = 0; i < MAX_CRUMBS; i++) {
    for (let f = 0; f < 6; f++) {
      const vb = i * CRUMB_BOX_VERTS + f * 4;
      const ib = i * CRUMB_BOX_INDICES + f * 6;
      crumbIdxs[ib] = vb;
      crumbIdxs[ib + 1] = vb + 1;
      crumbIdxs[ib + 2] = vb + 2;
      crumbIdxs[ib + 3] = vb;
      crumbIdxs[ib + 4] = vb + 2;
      crumbIdxs[ib + 5] = vb + 3;
    }
  }
  gl.bindVertexArray(crumbSlot.vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, crumbSlot.ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, crumbIdxs, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const crumbs = [];
  let rngState = 1337;
  function rand() {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  function spawnCrumbs(wx, wy, wz, power) {
    const count = Math.min(18, Math.max(3, Math.round(power * 7)));
    for (let i = 0; i < count; i++) {
      if (crumbs.length >= MAX_CRUMBS) crumbs.shift();
      const angle = rand() * Math.PI * 2;
      const speed = (0.6 + rand() * 2.1) * Math.min(1.6, 0.7 + power * 0.45);
      crumbs.push({
        x: wx + (rand() - 0.5) * 0.28,
        y: wy + (rand() - 0.5) * 0.24,
        z: Math.min(2.96, wz + (rand() - 0.35) * 0.42),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.65 + 0.7 + rand() * 0.9,
        vz: (rand() - 0.45) * 0.7,
        size: 0.032 + rand() * 0.044,
        rot: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 9.0,
        life: 0.75 + rand() * 0.85,
        age: 0,
      });
    }
  }

  function drainEvents() {
    const n = blood.droplets_terrain_events(terrainPtr, eventsPtr, MAX_EVENTS * 4);
    if (n <= 0) return false;
    const ev = new Float32Array(blood.memory.buffer, eventsPtr, n * 4);
    for (let i = 0; i < n; i++) {
      spawnCrumbs(ev[i * 4], ev[i * 4 + 1], ev[i * 4 + 2], ev[i * 4 + 3]);
    }
    return true;
  }

  function stepCrumbs(dt) {
    if (crumbs.length === 0) {
      crumbSlot.count = 0;
      return false;
    }
    let write = 0;
    for (let i = 0; i < crumbs.length; i++) {
      const p = crumbs[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(-0.4, Math.min(3.0, p.z + p.vz * dt));
      p.rot += p.spin * dt;
      if (p.y < -3.32) {
        p.y = -3.32;
        p.vy = -p.vy * 0.22;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
      crumbs[write++] = p;
    }
    crumbs.length = write;

    let off = 0;
    for (let i = 0; i < crumbs.length; i++) {
      const p = crumbs[i];
      const fade = 1 - Math.max(0, (p.age - p.life * 0.65) / (p.life * 0.35));
      const s = p.size * fade;
      const ca = Math.cos(p.rot);
      const sa = Math.sin(p.rot);
      for (let f = 0; f < 6; f++) {
        const face = BOX_FACES[f];
        const nx = face.n[0] * ca - face.n[1] * sa;
        const ny = face.n[0] * sa + face.n[1] * ca;
        const nz = face.n[2];
        for (let k = 0; k < 4; k++) {
          const c = face.c[k];
          const lx = c[0] * s;
          const ly = c[1] * s * 0.78;
          const lz = c[2] * s * 0.85;
          crumbVerts[off++] = p.x + lx * ca - ly * sa;
          crumbVerts[off++] = p.y + lx * sa + ly * ca;
          crumbVerts[off++] = p.z + lz;
          crumbVerts[off++] = nx;
          crumbVerts[off++] = ny;
          crumbVerts[off++] = nz;
          crumbVerts[off++] = 0.96;
          crumbVerts[off++] = 1.0;
        }
      }
    }
    crumbSlot.count = crumbs.length * CRUMB_BOX_INDICES;
    if (crumbs.length > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, crumbSlot.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, crumbVerts.subarray(0, off), gl.DYNAMIC_DRAW);
    }
    return true;
  }

  function rebuildBackwall() {
    blood.droplets_terrain_build_backwall(terrainPtr, vertBufPtr, BACK_MAX_VERTS * TERRAIN_FLOATS, idxBufPtr, BACK_MAX_INDICES, countsPtr, 2);
    const counts = new Uint32Array(blood.memory.buffer, countsPtr, 2);
    const vcount = counts[0];
    const icount = counts[1];
    const verts = new Float32Array(blood.memory.buffer, vertBufPtr, vcount * TERRAIN_FLOATS);
    const idxs = new Uint32Array(blood.memory.buffer, idxBufPtr, icount);
    uploadSlot(gl, backSlot, verts, idxs);
  }

  function syncDirtyChunks() {
    let rebuilt = 0;
    for (let ch = 0; ch < chunkCount; ch++) {
      if (!blood.droplets_terrain_chunk_dirty(terrainPtr, ch)) continue;
      blood.droplets_terrain_build_chunk(terrainPtr, ch, vertBufPtr, CHUNK_MAX_VERTS * TERRAIN_FLOATS, idxBufPtr, CHUNK_MAX_INDICES, countsPtr, 2);
      const counts = new Uint32Array(blood.memory.buffer, countsPtr, 2);
      const vcount = counts[0];
      const icount = counts[1];
      const verts = new Float32Array(blood.memory.buffer, vertBufPtr, vcount * TERRAIN_FLOATS);
      const idxs = new Uint32Array(blood.memory.buffer, idxBufPtr, icount);
      uploadSlot(gl, chunkSlots[ch], verts, idxs);
      rebuilt++;
    }
    return rebuilt;
  }

  let currentPreset = ((initialPreset % 3) + 3) % 3;

  function initPreset(preset) {
    currentPreset = ((preset % 3) + 3) % 3;
    crumbs.length = 0;
    crumbSlot.count = 0;
    blood.droplets_terrain_init(terrainPtr, currentPreset);
    rebuildBackwall();
    syncDirtyChunks();
  }

  initPreset(currentPreset);

  return {
    hidden: false,
    get preset() { return currentPreset; },
    initPreset,
    advance() {
      blood.droplets_terrain_advance(terrainPtr);
      drainEvents();
      return syncDirtyChunks();
    },
    spawnTool(kind, wx, wy, dir = 1) {
      const hit = blood.droplets_terrain_spawn_tool(terrainPtr, kind, wx, wy, dir);
      drainEvents();
      const rebuilt = syncDirtyChunks();
      return hit + rebuilt;
    },
    nuke() {
      blood.droplets_terrain_nuke(terrainPtr);
    },
    solidPct() {
      return blood.droplets_terrain_solid_pct(terrainPtr);
    },
    activeCount() {
      return blood.droplets_terrain_active_count(terrainPtr);
    },
    stepCrumbs,
    draw(glCtx, shadowPass) {
      if (backSlot.count > 0) {
        glCtx.bindVertexArray(backSlot.vao);
        glCtx.drawElements(glCtx.TRIANGLES, backSlot.count, glCtx.UNSIGNED_INT, 0);
      }
      for (let i = 0; i < chunkSlots.length; i++) {
        const slot = chunkSlots[i];
        if (slot.count === 0) continue;
        glCtx.bindVertexArray(slot.vao);
        glCtx.drawElements(glCtx.TRIANGLES, slot.count, glCtx.UNSIGNED_INT, 0);
      }
      if (!shadowPass && crumbSlot.count > 0) {
        glCtx.bindVertexArray(crumbSlot.vao);
        glCtx.drawElements(glCtx.TRIANGLES, crumbSlot.count, glCtx.UNSIGNED_INT, 0);
      }
      glCtx.bindVertexArray(null);
    },
  };
}

const canvas = document.getElementById('view');
const params = new URLSearchParams(window.location.search);

try {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) throw new Error('This browser offers no WebGL2. Open the scene in a current Chrome, Firefox, or Safari.');

  const initialPreset = Number(params.get('preset') ?? 0) || 0;
  const fallbacks = createFallbackTextures(gl);
  const [loaded, terrain] = await Promise.all([
    Promise.all(ASSETS.map(url => loadGlb(gl, url, fallbacks))),
    createDynamicTerrain(gl, initialPreset),
  ]);

  const parts = loaded.flat();
  const byName = new Map();
  for (const part of parts) {
    if (!byName.has(part.name)) byName.set(part.name, []);
    byName.get(part.name).push(part);
  }
  const draw = createRenderer(gl, parts, terrain);
  const heroLampView = makeLampView([-1.5, -1.5, -3.5], 28, 20, 95);
  const cabinetLampView = makeLampView([8.6, -0.9, -15.5], 14, 11, 70, [-4.2, 10.5, 9.5]);
  const foregroundParts = parts.filter(part => !isCabinetPart(part.name));

  const consoleState = {
    selected: 8,
    lifts: new Float32Array(8),
    paused: false,
    nuked: false,
    fastForward: false,
    muted: false,
    restartPulse: 0,
    knobDownAngle: 0,
    knobDownTarget: 0,
    knobUpAngle: 0,
    knobUpTarget: 0,
    presses: {
      ButtonPause: 0,
      ButtonNuke: 0,
      ButtonCabinet: 0,
      ButtonFastForward: 0,
      ButtonRestart: 0,
      ButtonAudio: 0,
    },
  };
  consoleState.lifts[7] = 1;

  const propState = {
    vialFill: 0.55,
    loupeLocked: false,
    loupePos: LOUPE_HERO.slice(),
    loupeTarget: LOUPE_HERO.slice(),
    mountY: LOUPE_HINGE[1],
    dropPhase: 0,
    dropping: false,
  };

  const cabinetState = {
    active: false,
    completed: new Set(CABINET_COMPLETED_INIT),
    openDrawer: 10,
    slides: new Float32Array(12),
    glows: new Float32Array(12),
  };

  const slotLight = { position: new Float32Array([3.5, -4.75, 5.65]), color: new Float32Array([0, 0, 0]) };
  const drawerLights = {
    count: 0,
    positions: new Float32Array(12 * 3),
    colors: new Float32Array(12 * 3),
  };

  function setNode(name, offset, rotLocal, scaleLocal) {
    const list = byName.get(name);
    if (!list) return;
    for (const p of list) {
      const r = rotLocal ? quatMul(p.restRotation, rotLocal) : p.restRotation;
      const t = offset
        ? [p.restTranslation[0] + offset[0], p.restTranslation[1] + offset[1], p.restTranslation[2] + offset[2]]
        : p.restTranslation;
      const s = scaleLocal
        ? [p.restScale[0] * scaleLocal[0], p.restScale[1] * scaleLocal[1], p.restScale[2] * scaleLocal[2]]
        : p.restScale;
      p.model = composeTrs(t, r, s);
    }
  }

  function applyProps(dt) {
    let moving = false;
    setNode('ExitVialFill', null, null, [1, Math.max(0.02, propState.vialFill), 1]);
    const lx = propState.loupePos[0] + (propState.loupeTarget[0] - propState.loupePos[0]) * Math.min(1, dt * 14);
    const ly = propState.loupePos[1] + (propState.loupeTarget[1] - propState.loupePos[1]) * Math.min(1, dt * 14);
    if (Math.hypot(lx - propState.loupeTarget[0], ly - propState.loupeTarget[1]) > 0.002) {
      propState.loupePos[0] = lx;
      propState.loupePos[1] = ly;
      moving = true;
    } else {
      propState.loupePos[0] = propState.loupeTarget[0];
      propState.loupePos[1] = propState.loupeTarget[1];
    }
    const targetMountY = mountTargetFor(propState.loupePos[0], propState.loupePos[1]);
    const nextMountY = propState.mountY + (targetMountY - propState.mountY) * Math.min(1, dt * 12);
    if (Math.abs(nextMountY - targetMountY) > 0.002) {
      propState.mountY = nextMountY;
      moving = true;
    } else {
      propState.mountY = targetMountY;
    }
    const dx = propState.loupePos[0] - LOUPE_HINGE[0];
    const dy = propState.loupePos[1] - propState.mountY;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const deltaAngle = Math.atan2(dy, dx) - LOUPE_REST_ANGLE;
    const armRot = quatAxisAngle(0, 0, 1, deltaAngle);
    const loupeOffset = [propState.loupePos[0] - LOUPE_HERO[0], propState.loupePos[1] - LOUPE_HERO[1], 0];
    const mountOffsetY = propState.mountY - LOUPE_HINGE[1];
    const grow = Math.max(0, length - LOUPE_REST_LEN);
    let slide = Math.min(0, length - LOUPE_SHORTEST);
    setNode('LoupeMount', [0, mountOffsetY, 0], null, null);
    setNode('LoupeArmOuter', [ux * slide, mountOffsetY + uy * slide, 0], armRot, null);
    for (let i = 0; i < LOUPE_STAGES.length; i++) {
      slide += grow * LOUPE_ROOM[i] / LOUPE_ROOM_TOTAL;
      setNode(LOUPE_STAGES[i], [ux * slide, mountOffsetY + uy * slide, 0], armRot, null);
    }
    setNode('LoupeRing', loupeOffset, null, null);
    setNode('LoupeLens', loupeOffset, null, null);
    setNode('LoupeArmInner', loupeOffset, armRot, null);
    setNode('SpawnerDrop', null, null, null);
    return moving;
  }

  function applyConsole(dt) {
    let moving = false;
    const presetNum = terrain.preset + 1;
    const solidPct = terrain.solidPct();
    setNode('CounterMinTens', null, quatAxisAngle(1, 0, 0, Math.floor(presetNum / 10) * DIGIT_STEP));
    setNode('CounterMinOnes', null, quatAxisAngle(1, 0, 0, (presetNum % 10) * DIGIT_STEP));
    setNode('CounterRateTens', null, quatAxisAngle(1, 0, 0, Math.floor(solidPct / 10) * DIGIT_STEP));
    setNode('CounterRateOnes', null, quatAxisAngle(1, 0, 0, (solidPct % 10) * DIGIT_STEP));

    for (const [name, angleKey, targetKey] of [
      ['KnobRateDown', 'knobDownAngle', 'knobDownTarget'],
      ['KnobRateUp', 'knobUpAngle', 'knobUpTarget'],
    ]) {
      const next = consoleState[angleKey] + (consoleState[targetKey] - consoleState[angleKey]) * Math.min(1, dt * 16);
      if (Math.abs(next - consoleState[targetKey]) > 0.002) {
        consoleState[angleKey] = next;
        moving = true;
      } else {
        consoleState[angleKey] = consoleState[targetKey];
      }
      setNode(name, null, quatAxisAngle(0, 1, 0, consoleState[angleKey]));
    }

    if (consoleState.restartPulse > 0) {
      consoleState.restartPulse = Math.max(0, consoleState.restartPulse - dt);
      moving = true;
    }

    const buttonTargets = {
      ButtonPause: consoleState.paused ? 1 : 0,
      ButtonNuke: consoleState.nuked ? 1 : 0,
      ButtonCabinet: cabinetState.active ? 1 : 0,
      ButtonFastForward: consoleState.fastForward ? 1 : 0,
      ButtonRestart: consoleState.restartPulse > 0 ? 1 : 0,
      ButtonAudio: consoleState.muted ? 1 : 0,
    };
    for (const name of CONSOLE_BUTTONS) {
      const target = buttonTargets[name];
      const cur = consoleState.presses[name];
      const next = cur + (target - cur) * Math.min(1, dt * 18);
      if (Math.abs(next - target) > 0.002) {
        consoleState.presses[name] = next;
        moving = true;
      } else {
        consoleState.presses[name] = target;
      }
      const p = consoleState.presses[name];
      setNode(name, p > 0.001 ? [BUTTON_PRESS[0] * p, BUTTON_PRESS[1] * p, BUTTON_PRESS[2] * p] : null, null);
    }

    let maxGlow = 0;
    let glowX = -3.5;
    for (let i = 0; i < 8; i++) {
      const target = consoleState.selected === i + 1 ? 1 : 0;
      const cur = consoleState.lifts[i];
      const next = cur + (target - cur) * Math.min(1, dt * 10);
      if (Math.abs(next - target) > 0.002) {
        consoleState.lifts[i] = next;
        moving = true;
      } else {
        consoleState.lifts[i] = target;
      }
      const lift = consoleState.lifts[i];
      const dy = [0, lift * LIFT_HEIGHT, 0];
      setNode(`Ampoule${i + 1}`, dy, null);
      setNode(`AmpouleInsert${i + 1}`, dy, null);
      const bulbs = byName.get(`SlotBulb${i + 1}`);
      if (bulbs) {
        const strength = 0.04 + lift * 8.5;
        for (const b of bulbs) b.material.emissive = [strength, strength * 0.72, strength * 0.34];
        if (lift > maxGlow) {
          maxGlow = lift;
          glowX = bulbs[0].restTranslation[0];
        }
      }
    }
    slotLight.position.set([glowX, -4.72, 5.65]);
    slotLight.color.set([maxGlow * 4.5, maxGlow * 2.5, maxGlow * 0.85]);
    return moving;
  }

  function applyCabinet(dt) {
    let moving = false;
    const focus = cabinetState.active;
    terrain.hidden = focus;
    for (const part of foregroundParts) part.hidden = focus;
    const sconceBulbs = byName.get('CabinetSconceBulb');
    if (sconceBulbs) {
      const s = focus ? 3.8 : 0.01;
      for (const b of sconceBulbs) b.material.emissive = [s, s * 0.72, s * 0.36];
    }
    let lightCount = 0;
    for (let i = 0; i < 12; i++) {
      const n = i + 1;
      const done = cabinetState.completed.has(n);
      const isOpen = focus && cabinetState.openDrawer === n;
      const slideTarget = isOpen ? 1 : 0;
      const nextSlide = cabinetState.slides[i] + (slideTarget - cabinetState.slides[i]) * Math.min(1, dt * 10);
      if (Math.abs(nextSlide - slideTarget) > 0.002) {
        cabinetState.slides[i] = nextSlide;
        moving = true;
      } else {
        cabinetState.slides[i] = slideTarget;
      }
      const dz = cabinetState.slides[i] * CABINET_DRAWER_SLIDE;
      const offset = dz > 0.0005 ? [0, 0, dz] : null;
      for (const prefix of DRAWER_NODES) setNode(`${prefix}${n}`, offset, null, null);
      const fills = byName.get(`DrawerVialFill${n}`);
      if (fills) {
        for (const f of fills) f.hidden = !done;
      }
      const glowTarget = focus && (done || isOpen) ? (isOpen ? 1.15 : 0.9) : 0;
      const nextGlow = cabinetState.glows[i] + (glowTarget - cabinetState.glows[i]) * Math.min(1, dt * 8);
      if (Math.abs(nextGlow - glowTarget) > 0.002) {
        cabinetState.glows[i] = nextGlow;
        moving = true;
      } else {
        cabinetState.glows[i] = glowTarget;
      }
      const g = cabinetState.glows[i];
      const bulbs = byName.get(`DrawerBulb${n}`);
      if (bulbs) {
        const strength = 0.004 + g * 8.5;
        for (const b of bulbs) b.material.emissive = [strength, strength * 0.68, strength * 0.28];
        if (g > 0.01) {
          const b0 = bulbs[0];
          const k = lightCount * 3;
          drawerLights.positions[k] = b0.restTranslation[0];
          drawerLights.positions[k + 1] = b0.restTranslation[1] - 0.19;
          drawerLights.positions[k + 2] = b0.restTranslation[2] + dz;
          drawerLights.colors[k] = g * 3.8;
          drawerLights.colors[k + 1] = g * 1.65;
          drawerLights.colors[k + 2] = g * 0.42;
          lightCount++;
        }
      }
    }
    drawerLights.count = lightCount;
    return moving;
  }

  const cameraState = { yaw: 0, pitch: 0.122, zoom: 1, panX: 0, panY: 0, custom: false };
  if (params.has('yaw') || params.has('pitch') || params.has('zoom') || params.has('panX') || params.has('panY')) {
    cameraState.custom = true;
    cameraState.yaw = Number(params.get('yaw') ?? 0) || 0;
    cameraState.pitch = Number(params.get('pitch') ?? 0.122) || 0.122;
    cameraState.zoom = Number(params.get('zoom') ?? 1) || 1;
    cameraState.panX = Number(params.get('panX') ?? 0) || 0;
    cameraState.panY = Number(params.get('panY') ?? 0) || 0;
  }

  let dragging = null;
  let dirty = true;
  applyConsole(1);
  applyProps(1);
  applyCabinet(1);

  function triggerDemoSequence() {
    terrain.spawnTool(1, 3.3, 0.72, 1);
    terrain.spawnTool(4, 0.7, -2.62, 1);
    terrain.spawnTool(3, -3.4, 0.55, 1);
    terrain.spawnTool(5, -0.6, 0.55, 1);
    terrain.spawnTool(2, -5.6, -1.65, -1);
    draw.invalidateShadows();
    dirty = true;
  }

  if (params.get('demo') === '1') {
    triggerDemoSequence();
    const warmup = Number(params.get('steps') ?? 0) || 0;
    for (let i = 0; i < warmup; i++) {
      terrain.advance();
      terrain.stepCrumbs(STEP_SECONDS);
    }
    draw.invalidateShadows();
  }

  function resetCamera() {
    Object.assign(cameraState, { yaw: 0, pitch: 0.122, zoom: 1, panX: 0, panY: 0, custom: false });
    propState.loupeLocked = false;
    propState.loupeTarget = LOUPE_HERO.slice();
    dirty = true;
  }

  function setCabinetView(active) {
    if (cabinetState.active === active) return;
    cabinetState.active = active;
    Object.assign(cameraState, { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, custom: false });
    draw.invalidateShadows();
    dirty = true;
  }

  function pointerRay(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((clientY - rect.top) / rect.height) * 2;
    const camera = computeCamera(rect.width / rect.height);
    const inv = invertMat4(camera.viewProj);
    if (!inv) return null;
    return [unprojectPoint(inv, nx, ny, -1), unprojectPoint(inv, nx, ny, 1)];
  }

  function hitPlaneZ(ray, planeZ) {
    const [p0, p1] = ray;
    const dz = p1[2] - p0[2];
    if (Math.abs(dz) < 1e-6) return null;
    const t = (planeZ - p0[2]) / dz;
    return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
  }

  function tankHitAt(clientX, clientY) {
    if (cabinetState.active) return null;
    const ray = pointerRay(clientX, clientY);
    if (!ray) return null;
    const hit = hitPlaneZ(ray, CARVE_PLANE_Z);
    if (!hit) return null;
    const [wx, wy] = hit;
    if (Math.abs(wx) <= TANK_HIT_X && wy >= -3.4 && wy <= TANK_HIT_Y) return hit;
    return null;
  }

  function aimLoupeFromPointer(clientX, clientY) {
    if (cabinetState.active) return;
    const ray = pointerRay(clientX, clientY);
    if (!ray) return;
    const hit = hitPlaneZ(ray, LOUPE_HERO[2]);
    if (!hit) return;
    const [wx, wy] = hit;
    if (Math.abs(wx) <= 8.65 && Math.abs(wy) <= 3.35) {
      propState.loupeTarget[0] = Math.max(LOUPE_MIN_X, Math.min(LOUPE_MAX_X, wx));
      propState.loupeTarget[1] = Math.max(LOUPE_MIN_Y, Math.min(LOUPE_MAX_Y, wy));
      dirty = true;
    }
  }

  function stepPreset(delta) {
    terrain.initPreset(terrain.preset + delta);
    consoleState.nuked = false;
    if (delta < 0) consoleState.knobDownTarget -= 0.55;
    else consoleState.knobUpTarget += 0.55;
    draw.invalidateShadows();
    dirty = true;
  }

  function resetTerrain() {
    terrain.initPreset(terrain.preset);
    consoleState.paused = false;
    consoleState.nuked = false;
    consoleState.fastForward = false;
    consoleState.restartPulse = 0.18;
    draw.invalidateShadows();
    dirty = true;
  }

  function hitLocalBox(ray, part) {
    const inv = invertMat4(part.model);
    if (!inv) return null;
    const p0 = unprojectPoint(inv, ray[0][0], ray[0][1], ray[0][2]);
    const p1 = unprojectPoint(inv, ray[1][0], ray[1][1], ray[1][2]);
    const dir = sub(p1, p0);
    let tMin = 0;
    let tMax = 1;
    for (let i = 0; i < 3; i++) {
      const lo = part.localMin[i];
      const hi = part.localMax[i];
      if (Math.abs(dir[i]) < 1e-8) {
        if (p0[i] < lo || p0[i] > hi) return null;
      } else {
        const invD = 1 / dir[i];
        let t0 = (lo - p0[i]) * invD;
        let t1 = (hi - p0[i]) * invD;
        if (t0 > t1) [t0, t1] = [t1, t0];
        tMin = Math.max(tMin, t0);
        tMax = Math.min(tMax, t1);
        if (tMin > tMax) return null;
      }
    }
    return tMin;
  }

  function pickConsole(ray) {
    let bestName = null;
    let bestT = Infinity;
    for (const name of CONSOLE_PICKABLES) {
      const list = byName.get(name);
      if (!list) continue;
      for (const part of list) {
        if (part.hidden) continue;
        const t = hitLocalBox(ray, part);
        if (t !== null && t < bestT) {
          bestT = t;
          bestName = name;
        }
      }
    }
    return bestName;
  }

  function applySelectedToolAt(wx, wy, shiftKey) {
    const tool = SLOT_TOOL[consoleState.selected];
    if (!tool) return;
    terrain.spawnTool(tool, wx, wy, shiftKey ? -1 : 1);
    draw.invalidateShadows();
    dirty = true;
  }

  function handleSceneClick(clientX, clientY, shiftKey) {
    const ray = pointerRay(clientX, clientY);
    if (!ray) return;
    if (cabinetState.active) {
      const hit = hitPlaneZ(ray, CABINET_FRONT_Z);
      if (!hit) return;
      const [wx, wy] = hit;
      if (wx < CABINET_X0 || wx > CABINET_X1 || wy < CABINET_Y0 || wy > CABINET_Y1) return;
      const col = Math.min(CABINET_COLS - 1, Math.floor(((wx - CABINET_X0) / (CABINET_X1 - CABINET_X0)) * CABINET_COLS));
      const row = Math.min(CABINET_ROWS - 1, Math.floor(((CABINET_Y1 - wy) / (CABINET_Y1 - CABINET_Y0)) * CABINET_ROWS));
      const drawer = row * CABINET_COLS + col + 1;
      cabinetState.openDrawer = cabinetState.openDrawer === drawer ? 0 : drawer;
      terrain.initPreset((drawer - 1) % 3);
      draw.invalidateShadows();
      dirty = true;
      return;
    }
    const picked = pickConsole(ray);
    if (picked) {
      if (picked.startsWith('Ampoule')) {
        const slot = Number(picked.slice(7));
        consoleState.selected = slot;
        draw.invalidateShadows();
        dirty = true;
      } else if (picked === 'KnobRateDown') {
        stepPreset(-1);
      } else if (picked === 'KnobRateUp') {
        stepPreset(1);
      } else if (picked === 'ButtonPause') {
        consoleState.paused = !consoleState.paused;
        dirty = true;
      } else if (picked === 'ButtonNuke') {
        consoleState.nuked = true;
        terrain.nuke();
        dirty = true;
      } else if (picked === 'ButtonCabinet') {
        setCabinetView(true);
      } else if (picked === 'ButtonFastForward') {
        consoleState.fastForward = !consoleState.fastForward;
        dirty = true;
      } else if (picked === 'ButtonRestart') {
        resetTerrain();
      } else if (picked === 'ButtonAudio') {
        consoleState.muted = !consoleState.muted;
        dirty = true;
      }
      return;
    }
    const tankHit = tankHitAt(clientX, clientY);
    if (tankHit) {
      applySelectedToolAt(tankHit[0], tankHit[1], shiftKey);
      return;
    }
    const cabHit = hitPlaneZ(ray, CABINET_FRONT_Z);
    if (cabHit && cabHit[0] >= 0.35 && cabHit[0] <= 16.85 && cabHit[1] >= -5.45 && cabHit[1] <= 4.1) {
      setCabinetView(true);
    }
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const overTank = e.button === 0 && !e.altKey && tankHitAt(e.clientX, e.clientY);
    if (overTank && isBrushSlot(consoleState.selected)) {
      applySelectedToolAt(overTank[0], overTank[1], e.shiftKey);
      dragging = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moved: true, mode: 'paint' };
      return;
    }
    dragging = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      mode: (e.button === 2 || e.button === 1 || e.shiftKey) ? 'pan' : 'orbit',
    };
  });

  canvas.addEventListener('pointermove', e => {
    if (!propState.loupeLocked && (!dragging || dragging.mode === 'paint')) aimLoupeFromPointer(e.clientX, e.clientY);
    if (!dragging || e.pointerId !== dragging.id) return;
    if (dragging.mode === 'paint') {
      const hit = tankHitAt(e.clientX, e.clientY);
      if (hit) applySelectedToolAt(hit[0], hit[1], e.shiftKey);
      return;
    }
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    if (!dragging.moved && Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY) < 5) return;
    dragging.moved = true;
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    if (!cameraState.custom) {
      cameraState.custom = true;
      cameraState.pitch = cabinetState.active ? 0 : 0.122;
    }
    if (dragging.mode === 'orbit') {
      cameraState.yaw -= dx * 0.006;
      cameraState.pitch = Math.max(-0.35, Math.min(1.15, cameraState.pitch + dy * 0.006));
    } else {
      cameraState.panX -= dx * 0.03 * cameraState.zoom;
      cameraState.panY += dy * 0.03 * cameraState.zoom;
    }
    dirty = true;
  });

  canvas.addEventListener('pointerleave', () => {
    if (!propState.loupeLocked && !dragging) {
      propState.loupeTarget = LOUPE_HERO.slice();
      dirty = true;
    }
  });

  canvas.addEventListener('pointerup', e => {
    if (dragging?.id !== e.pointerId) return;
    const wasClick = !dragging.moved && e.button === 0 && dragging.mode !== 'paint';
    dragging = null;
    if (wasClick) handleSceneClick(e.clientX, e.clientY, e.shiftKey);
  });

  canvas.addEventListener('pointercancel', e => { if (dragging?.id === e.pointerId) dragging = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (!cameraState.custom) {
      cameraState.custom = true;
      cameraState.pitch = cabinetState.active ? 0 : 0.122;
    }
    cameraState.zoom = Math.max(0.22, Math.min(2.2, cameraState.zoom * Math.exp(e.deltaY * 0.0012)));
    dirty = true;
  }, { passive: false });
  canvas.addEventListener('dblclick', resetCamera);

  window.addEventListener('keydown', e => {
    if (e.key === 'r' || e.key === 'R') resetCamera();
    else if (e.key === 'c' || e.key === 'C') setCabinetView(!cabinetState.active);
    else if (e.key === 'Escape' && cabinetState.active) setCabinetView(false);
    else if (e.key >= '1' && e.key <= '8') {
      consoleState.selected = Number(e.key);
      draw.invalidateShadows();
      dirty = true;
    } else if (e.key === '-' || e.key === '_') {
      stepPreset(-1);
    } else if (e.key === '=' || e.key === '+') {
      stepPreset(1);
    } else if (e.key === 'p' || e.key === 'P' || e.key === ' ') {
      consoleState.paused = !consoleState.paused;
      dirty = true;
    } else if (e.key === 'n' || e.key === 'N') {
      consoleState.nuked = true;
      terrain.nuke();
      dirty = true;
    } else if (e.key === 'f' || e.key === 'F') {
      consoleState.fastForward = !consoleState.fastForward;
      dirty = true;
    } else if (e.key === 'm' || e.key === 'M') {
      consoleState.muted = !consoleState.muted;
      dirty = true;
    } else if (e.key === 'Backspace') {
      resetTerrain();
    } else if (e.key === 'd' || e.key === 'D') {
      triggerDemoSequence();
    } else if (e.key === 'l' || e.key === 'L') {
      propState.loupeLocked = !propState.loupeLocked;
      dirty = true;
    }
  });
  window.addEventListener('resize', () => { dirty = true; });

  function computeCamera(aspect) {
    const lampView = cabinetState.active ? cabinetLampView : heroLampView;
    if (!cameraState.custom) {
      if (cabinetState.active) {
        const proj = perspective(aspect, 0, 1.0, 220.0, CABINET_FOCAL);
        const view = lookAt(CABINET_EYE, CABINET_TARGET);
        return { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(CABINET_EYE), forward: norm(sub(CABINET_TARGET, CABINET_EYE)) };
      }
      const proj = perspective(aspect, HERO_SHIFT_Y, 1.0, 220.0, HERO_FOCAL);
      const view = lookAt(HERO_EYE, HERO_TARGET);
      return { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(HERO_EYE), forward: norm(sub(HERO_TARGET, HERO_EYE)) };
    }
    const baseDist = cabinetState.active ? 36.5 : 49.3;
    const pivot = cabinetState.active ? CABINET_ORBIT_PIVOT : ORBIT_PIVOT;
    const dist = baseDist * cameraState.zoom;
    const target = [pivot[0] + cameraState.panX, pivot[1] + cameraState.panY, pivot[2]];
    const cp = Math.cos(cameraState.pitch);
    const eye = [
      target[0] + dist * cp * Math.sin(cameraState.yaw),
      target[1] + dist * Math.sin(cameraState.pitch),
      target[2] + dist * cp * Math.cos(cameraState.yaw),
    ];
    const proj = perspective(aspect, 0, 1.0, 220.0, cabinetState.active ? CABINET_FOCAL : HERO_FOCAL);
    const view = lookAt(eye, target);
    return { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(eye), forward: norm(sub(target, eye)) };
  }

  let last = performance.now();
  let unspent = 0;

  function frame(now) {
    const dt = Math.min(LONGEST_FRAME, Math.max(0.001, (now - last) / 1000));
    last = now;
    const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      dirty = true;
    }

    let terrainChanged = false;
    if (!consoleState.paused) {
      unspent += dt * (consoleState.fastForward ? 3 : 1);
      while (unspent >= STEP_SECONDS) {
        unspent -= STEP_SECONDS;
        if (terrain.advance() > 0) terrainChanged = true;
      }
    }
    const crumbsMoving = terrain.stepCrumbs(dt);
    const consoleMoved = applyConsole(dt);
    const propsMoved = applyProps(dt);
    const cabinetMoved = applyCabinet(dt);

    if (terrainChanged || consoleMoved || propsMoved || cabinetMoved) {
      draw.invalidateShadows();
      dirty = true;
    }
    if (crumbsMoving) dirty = true;

    if (dirty) {
      dirty = false;
      draw(computeCamera(width / height), {
        slotLight,
        drawerLights,
        cabinetFocus: cabinetState.active ? 1 : 0,
      });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch (error) {
  const problem = document.getElementById('problem');
  problem.textContent = error.message;
  problem.hidden = false;
  throw error;
}
