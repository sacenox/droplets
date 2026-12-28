import { CABINET_SHIFT_Z, createCabinet } from './cabinet.js';
import { loadEngine, OUTCOME_LOST, OUTCOME_PLAYING, OUTCOME_WON, STEP_SECONDS } from './engine.js';
import { composeTrs, createFallbackTextures, loadGlb, quatAxisAngle, quatMul } from './glb.js';
import { createRenderer } from './scene-renderer.js';

const SCENE_ASSETS = [
  'models/environment-table.glb',
  'models/environment-tank.glb',
  'models/lamp.glb',
  'models/console.glb',
  'models/props-spawner.glb',
  'models/props-vial.glb',
  'models/props-loupe.glb',
];

const LONGEST_FRAME = 0.1;
const MAX_DPR = 1.5;
const HERO_SENSOR = 36.0;
const HERO_ASPECT = 16 / 9;

const HERO_FOCAL = 80.0;
const HERO_SHIFT_Y = -0.015;
const HERO_EYE = [0, 5.2, 76.0];
const HERO_TARGET = [0, 1.9, 0.0];
const HERO_ZOOM_MIN = 0.52;
const HERO_ZOOM_MAX = 1.15;

const CABINET_FOCAL = 27.8;
const CABINET_EYE_Z = -14.8;
const CABINET_CENTER_Y = 1.9;
const CABINET_FRONT_Z = -15.4 + CABINET_SHIFT_Z;
const CABINET_BASE_DIST = CABINET_EYE_Z - CABINET_FRONT_Z;
const CABINET_ZOOM_MIN = 0.24;
const CABINET_ZOOM_MAX = 1.0;
const CABINET_WALL_HALF_W = 20.6;
const CABINET_WALL_HALF_H = 12.4;
const TRANSITION_DURATION = 0.92;
const CRANE_ARC_Y = 8.4;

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
const PLAY_PLANE_Z = 2.15;
const SPAWN_REST_X = -5.9;
const SPAWN_REST_Y = 1.6;
const VIAL_REST_X = 5.82;
const VIAL_REST_Y = -1.76;
const PAN_LIMIT_X = 5.5;
const PAN_SPEED_X = 10.5;
const CABINET_PAN_SPEED = 18.0;
const NUKE_ARM_SECONDS = 0.65;
const WIN_ADVANCE_SECONDS = 2.4;
const LOSS_RETRY_SECONDS = 2.6;
const READOUT_W = 256;
const READOUT_H = 128;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smootherstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}
function damp(cur, target, rate, dt) {
  const next = cur + (target - cur) * Math.min(1, dt * rate);
  return Math.abs(next - target) < 0.0005 ? target : next;
}

function createReadoutDisplay(gl, partsList) {
  if (!partsList || partsList.length === 0) return { set() {} };
  const canvas2d = document.createElement('canvas');
  canvas2d.width = READOUT_W;
  canvas2d.height = READOUT_H;
  const ctx = canvas2d.getContext('2d');
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, READOUT_W, READOUT_H);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  for (const part of partsList) part.material.baseMap = tex;
  let lastText = null;
  let lastTone = null;
  return {
    set(text, tone = 'normal') {
      if (text === lastText && tone === lastTone) return false;
      lastText = text;
      lastTone = tone;
      const grad = ctx.createLinearGradient(0, 0, 0, READOUT_H);
      grad.addColorStop(0, '#1c1814');
      grad.addColorStop(1, '#0b0908');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, READOUT_W, READOUT_H);
      ctx.strokeStyle = '#3a3024';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, READOUT_W - 4, READOUT_H - 4);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(4, READOUT_H * 0.5 - 1, READOUT_W - 8, 2);
      ctx.fillStyle = tone === 'good' ? '#f5e29e' : tone === 'warn' ? '#e58864' : '#d9c9a3';
      ctx.font = `700 ${text.length > 3 ? 82 : 94}px "DejaVu Sans Condensed", "Liberation Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, READOUT_W * 0.5, READOUT_H * 0.53);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return true;
    },
  };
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

function perspective(aspect, shiftY, near, far, focal) {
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

async function loadJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Loading ${url} failed with status ${response.status}.`);
  return response.json();
}

const canvas = document.getElementById('view');
const params = new URLSearchParams(window.location.search);

try {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) throw new Error('This browser offers no WebGL2. Open the game in a current Chrome, Firefox, or Safari.');

  const rawLevel = Number(params.get('level') ?? 1);
  const initialLevel = Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) - 1 : 0;
  const fallbacks = createFallbackTextures(gl);
  const [sceneLoaded, cabinetParts, drawerParts, cabinetLayout, engine] = await Promise.all([
    Promise.all(SCENE_ASSETS.map(url => loadGlb(gl, url, fallbacks))),
    loadGlb(gl, 'models/cabinet.glb', fallbacks),
    loadGlb(gl, 'models/cabinet-drawer.glb', fallbacks),
    loadJson('models/cabinet-layout.json'),
    loadEngine(gl, initialLevel),
  ]);

  const cabinet = createCabinet(gl, cabinetLayout, drawerParts, cabinetParts, params.get('completed'));
  cabinet.setActiveDrawer(engine.level + 1);
  const openParam = Number(params.get('open') ?? 0);
  if (Number.isFinite(openParam) && openParam >= 1 && openParam <= 120) {
    cabinet.setDrawerOpen(Math.floor(openParam));
  }

  const parts = [...sceneLoaded.flat(), ...cabinetParts];
  const byName = new Map();
  for (const part of parts) {
    if (!byName.has(part.name)) byName.set(part.name, []);
    byName.get(part.name).push(part);
  }
  const draw = createRenderer(gl, parts, engine.terrain, engine.droplets, cabinet);
  const heroLampView = makeLampView([-1.5, -1.5, -3.5], 28, 20, 95);
  const cabinetLampView = makeLampView([0.0, 1.5, CABINET_FRONT_Z - 1.5], 25, 16, 95, [-4.2, 10.5, 9.5]);

  function defaultSkillSlot() {
    for (let slot = 1; slot <= 8; slot++) {
      if (engine.skillCount(slot) > 0) return slot;
    }
    return 0;
  }

  const consoleState = {
    selected: defaultSkillSlot(),
    minRate: engine.minRate(),
    rate: engine.releaseRate(),
    lifts: new Float32Array(8),
    skillCounts: new Uint32Array(8),
    paused: false,
    nuked: false,
    nukeArmed: 0,
    spendPulse: 0,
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
  if (consoleState.selected > 0) consoleState.lifts[consoleState.selected - 1] = 1;

  function selectSkill(slot) {
    if (slot < 1 || slot > 8) return false;
    if (engine.skillCount(slot) === 0) return false;
    if (consoleState.selected !== slot) {
      consoleState.selected = slot;
      draw.invalidateStaticShadows();
      dirty = true;
    }
    return true;
  }

  function reconcileSelectedSkill() {
    if (consoleState.selected > 0 && engine.skillCount(consoleState.selected) === 0) {
      consoleState.selected = defaultSkillSlot();
      draw.invalidateStaticShadows();
    }
  }

  const readoutOut = createReadoutDisplay(gl, byName.get('ReadoutOut'));
  const readoutIn = createReadoutDisplay(gl, byName.get('ReadoutIn'));
  const readoutTime = createReadoutDisplay(gl, byName.get('ReadoutTime'));

  const propState = {
    loupeLocked: false,
    loupePos: LOUPE_HERO.slice(),
    loupeTarget: LOUPE_HERO.slice(),
    playHover: null,
    lensTarget: 0,
    mountY: LOUPE_HINGE[1],
  };

  const initialCabinet = params.get('view') === 'cabinet';
  const cameraState = {
    cabinetActive: initialCabinet,
    transition: initialCabinet ? 1 : 0,
    heroPanX: 0,
    heroPanXTarget: 0,
    heroZoom: 1,
    heroZoomTarget: 1,
    heroYaw: 0,
    heroYawTarget: 0,
    heroPitch: 0,
    heroPitchTarget: 0,
    cabPanX: 0,
    cabPanXTarget: 0,
    cabPanY: 0,
    cabPanYTarget: 0,
    cabZoom: 1,
    cabZoomTarget: 1,
    cabYaw: 0,
    cabYawTarget: 0,
    cabPitch: 0,
    cabPitchTarget: 0,
    focusedBay: 0,
    shadowMode: initialCabinet ? 1 : 0,
  };

  if (params.has('panX')) {
    const px = Number(params.get('panX') ?? 0) || 0;
    if (initialCabinet) {
      cameraState.cabPanX = px;
      cameraState.cabPanXTarget = px;
    } else {
      const clamped = clamp(px, -PAN_LIMIT_X, PAN_LIMIT_X);
      cameraState.heroPanX = clamped;
      cameraState.heroPanXTarget = clamped;
    }
  }
  if (params.has('panY') && initialCabinet) {
    const py = Number(params.get('panY') ?? 0) || 0;
    cameraState.cabPanY = py;
    cameraState.cabPanYTarget = py;
  }
  if (params.has('zoom')) {
    const z = Number(params.get('zoom') ?? 1) || 1;
    if (initialCabinet) {
      const cz = clamp(z, CABINET_ZOOM_MIN, CABINET_ZOOM_MAX);
      cameraState.cabZoom = cz;
      cameraState.cabZoomTarget = cz;
    } else {
      const hz = clamp(z, HERO_ZOOM_MIN, HERO_ZOOM_MAX);
      cameraState.heroZoom = hz;
      cameraState.heroZoomTarget = hz;
    }
  }
  if (params.has('bay') && initialCabinet) {
    const bayId = Number(params.get('bay') ?? 0);
    if (bayId >= 1 && bayId <= 4) {
      const b = cabinet.bays[bayId - 1];
      cameraState.focusedBay = bayId;
      cameraState.cabZoom = 0.44;
      cameraState.cabZoomTarget = 0.44;
      cameraState.cabPanX = b.centerX;
      cameraState.cabPanXTarget = b.centerX;
      cameraState.cabPanY = 2.8;
      cameraState.cabPanYTarget = 2.8;
    }
  }

  const slotLight = { position: new Float32Array([3.5, -4.75, 5.65]), color: new Float32Array([0, 0, 0]) };
  const scratchT = [0, 0, 0];
  const scratchS = [1, 1, 1];
  const scratchOffset = [0, 0, 0];

  function setNode(name, offset, rotLocal, scaleLocal) {
    const list = byName.get(name);
    if (!list) return;
    for (const p of list) {
      const r = rotLocal ? quatMul(p.restRotation, rotLocal) : p.restRotation;
      let t = p.restTranslation;
      if (offset) {
        scratchT[0] = t[0] + offset[0];
        scratchT[1] = t[1] + offset[1];
        scratchT[2] = t[2] + offset[2];
        t = scratchT;
      }
      let s = p.restScale;
      if (scaleLocal) {
        scratchS[0] = s[0] * scaleLocal[0];
        scratchS[1] = s[1] * scaleLocal[1];
        scratchS[2] = s[2] * scaleLocal[2];
        s = scratchS;
      }
      composeTrs(t, r, s, p.model);
    }
  }

  let lastSpawnX = NaN;
  let lastSpawnY = NaN;
  let lastExitX = NaN;
  let lastExitY = NaN;
  let lastVialFill = NaN;
  let lastHideDrop = null;
  let loupeInitialized = false;
  let propsDirty = true;
  let cachedSaved = 0;
  let cachedHasSpawning = false;
  const propsStatus = { loupeMoved: false, staticChanged: false, lensChanged: false };

  function applyProps(dt, simMoved) {
    let staticChanged = false;
    if (simMoved || propsDirty) {
      propsDirty = false;
      cachedSaved = engine.savedCount();
      cachedHasSpawning = engine.hasSpawning();
    }
    const spawnX = engine.spawnX();
    const spawnY = engine.spawnY();
    if (spawnX !== lastSpawnX || spawnY !== lastSpawnY) {
      lastSpawnX = spawnX;
      lastSpawnY = spawnY;
      const spawnOffset = [spawnX - SPAWN_REST_X, spawnY - SPAWN_REST_Y, 0];
      setNode('SpawnerBody', spawnOffset, null, null);
      setNode('SpawnerGlass', spawnOffset, null, null);
      setNode('SpawnerBlood', spawnOffset, null, null);
      setNode('SpawnerDrop', spawnOffset, null, null);
      staticChanged = true;
    }
    const total = Math.max(1, engine.totalToSpawn());
    const vialFill = Math.max(0.08, Math.min(1.0, 0.08 + (cachedSaved / total) * 0.92));
    const exitX = engine.exitX();
    const exitY = engine.exitY();
    if (exitX !== lastExitX || exitY !== lastExitY || vialFill !== lastVialFill) {
      lastExitX = exitX;
      lastExitY = exitY;
      lastVialFill = vialFill;
      const vialOffset = [exitX - VIAL_REST_X, exitY - VIAL_REST_Y, 0];
      setNode('ExitVialGlass', vialOffset, null, null);
      setNode('ExitVialCollar', vialOffset, null, null);
      setNode('ExitVialFill', vialOffset, null, [1, vialFill, 1]);
      staticChanged = true;
    }
    const hideDrop = cachedHasSpawning;
    if (hideDrop !== lastHideDrop) {
      lastHideDrop = hideDrop;
      const drops = byName.get('SpawnerDrop');
      if (drops) {
        for (const d of drops) d.hidden = hideDrop;
      }
      staticChanged = true;
    }

    const prevX = propState.loupePos[0];
    const prevY = propState.loupePos[1];
    const prevMount = propState.mountY;
    const lx = propState.loupePos[0] + (propState.loupeTarget[0] - propState.loupePos[0]) * Math.min(1, dt * 14);
    const ly = propState.loupePos[1] + (propState.loupeTarget[1] - propState.loupePos[1]) * Math.min(1, dt * 14);
    if (Math.hypot(lx - propState.loupeTarget[0], ly - propState.loupeTarget[1]) > 0.002) {
      propState.loupePos[0] = lx;
      propState.loupePos[1] = ly;
    } else {
      propState.loupePos[0] = propState.loupeTarget[0];
      propState.loupePos[1] = propState.loupeTarget[1];
    }
    const targetMountY = mountTargetFor(propState.loupePos[0], propState.loupePos[1]);
    const nextMountY = propState.mountY + (targetMountY - propState.mountY) * Math.min(1, dt * 12);
    propState.mountY = Math.abs(nextMountY - targetMountY) > 0.002 ? nextMountY : targetMountY;

    const loupeMoved = !loupeInitialized
      || propState.loupePos[0] !== prevX
      || propState.loupePos[1] !== prevY
      || propState.mountY !== prevMount;
    if (loupeMoved) {
      loupeInitialized = true;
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
    }

    let targetLens = 0;
    if (!cameraState.cabinetActive && cameraState.transition < 0.05 && engine.outcome() === OUTCOME_PLAYING && consoleState.selected > 0) {
      const hover = propState.playHover ?? (propState.loupeLocked ? propState.loupePos : null);
      if (hover) {
        const picked = engine.pickDroplet(consoleState.selected, hover[0], hover[1]);
        targetLens = picked.state === 1 ? 1 : picked.state === 2 ? 0.5 : 0;
      }
    }
    const prevLens = propState.lensTarget;
    if (prevLens !== targetLens) {
      const cand = prevLens + (targetLens - prevLens) * Math.min(1, dt * 16);
      propState.lensTarget = Math.abs(cand - targetLens) > 0.004 ? cand : targetLens;
    }

    propsStatus.loupeMoved = loupeMoved;
    propsStatus.staticChanged = staticChanged;
    propsStatus.lensChanged = propState.lensTarget !== prevLens;
    return propsStatus;
  }

  let consoleInitialized = false;
  let lastMinRate = -1;
  let lastRate = -1;
  const knobSpecs = [
    ['KnobRateDown', 'knobDownAngle', 'knobDownTarget'],
    ['KnobRateUp', 'knobUpAngle', 'knobUpTarget'],
  ];
  const ampouleNames = Array.from({ length: 8 }, (_, i) => `Ampoule${i + 1}`);
  const ampouleInsertNames = Array.from({ length: 8 }, (_, i) => `AmpouleInsert${i + 1}`);
  const slotBulbLists = Array.from({ length: 8 }, (_, i) => byName.get(`SlotBulb${i + 1}`) ?? null);

  function buttonTarget(name) {
    if (name === 'ButtonPause') return consoleState.paused ? 1 : 0;
    if (name === 'ButtonNuke') return consoleState.nuked ? 1 : consoleState.nukeArmed > 0 ? 0.45 : 0;
    if (name === 'ButtonCabinet') return cameraState.cabinetActive ? 1 : 0;
    if (name === 'ButtonFastForward') return consoleState.fastForward ? 1 : 0;
    if (name === 'ButtonRestart') return consoleState.restartPulse > 0 ? 1 : 0;
    return consoleState.muted ? 1 : 0;
  }

  function applyConsole(dt) {
    let moving = false;
    let readoutChanged = false;
    if (consoleState.nukeArmed > 0) {
      consoleState.nukeArmed = Math.max(0, consoleState.nukeArmed - dt);
      moving = true;
    }
    if (consoleState.spendPulse > 0) {
      consoleState.spendPulse = Math.max(0, consoleState.spendPulse - dt * 7);
      moving = true;
    }

    const active = engine.activeCount();
    const saved = engine.savedCount();
    const outcome = engine.outcome();
    const timeSec = Math.ceil(engine.timeRemaining() / 60);
    const outText = String(Math.min(99, active)).padStart(2, '0');
    const outTone = consoleState.nukeArmed > 0 ? 'warn' : 'normal';
    const inText = outcome === OUTCOME_WON ? 'OK' : outcome === OUTCOME_LOST ? 'NO' : String(Math.min(99, saved)).padStart(2, '0');
    const inTone = outcome === OUTCOME_WON || saved >= engine.saveTarget() ? 'good' : outcome === OUTCOME_LOST ? 'warn' : 'normal';
    const timeText = `${Math.floor(timeSec / 60)}:${String(timeSec % 60).padStart(2, '0')}`;
    const timeTone = outcome === OUTCOME_LOST || timeSec <= 30 ? 'warn' : 'normal';
    if (readoutOut.set(outText, outTone)) readoutChanged = true;
    if (readoutIn.set(inText, inTone)) readoutChanged = true;
    if (readoutTime.set(timeText, timeTone)) readoutChanged = true;

    if (consoleState.minRate !== lastMinRate || consoleState.rate !== lastRate) {
      lastMinRate = consoleState.minRate;
      lastRate = consoleState.rate;
      setNode('CounterMinTens', null, quatAxisAngle(1, 0, 0, Math.floor(consoleState.minRate / 10) * DIGIT_STEP));
      setNode('CounterMinOnes', null, quatAxisAngle(1, 0, 0, (consoleState.minRate % 10) * DIGIT_STEP));
      setNode('CounterRateTens', null, quatAxisAngle(1, 0, 0, Math.floor(consoleState.rate / 10) * DIGIT_STEP));
      setNode('CounterRateOnes', null, quatAxisAngle(1, 0, 0, (consoleState.rate % 10) * DIGIT_STEP));
      moving = true;
    }

    const knobBlend = Math.min(1, dt * 16);
    for (let i = 0; i < knobSpecs.length; i++) {
      const [name, angleKey, targetKey] = knobSpecs[i];
      const prev = consoleState[angleKey];
      const target = consoleState[targetKey];
      let next = prev;
      if (prev !== target) {
        const cand = prev + (target - prev) * knobBlend;
        if (Math.abs(cand - target) > 0.002) {
          next = cand;
          moving = true;
        } else {
          next = target;
        }
        consoleState[angleKey] = next;
      }
      if (!consoleInitialized || next !== prev) {
        setNode(name, null, quatAxisAngle(0, 1, 0, next));
      }
    }

    if (consoleState.restartPulse > 0) {
      consoleState.restartPulse = Math.max(0, consoleState.restartPulse - dt);
      moving = true;
    }

    const btnBlend = Math.min(1, dt * 18);
    for (let i = 0; i < CONSOLE_BUTTONS.length; i++) {
      const name = CONSOLE_BUTTONS[i];
      const target = buttonTarget(name);
      const prev = consoleState.presses[name];
      let next = prev;
      if (prev !== target) {
        const cand = prev + (target - prev) * btnBlend;
        if (Math.abs(cand - target) > 0.002) {
          next = cand;
          moving = true;
        } else {
          next = target;
        }
        consoleState.presses[name] = next;
      }
      if (!consoleInitialized || next !== prev) {
        if (next > 0.001) {
          scratchOffset[0] = BUTTON_PRESS[0] * next;
          scratchOffset[1] = BUTTON_PRESS[1] * next;
          scratchOffset[2] = BUTTON_PRESS[2] * next;
          setNode(name, scratchOffset, null);
        } else {
          setNode(name, null, null);
        }
      }
    }

    const liftBlend = Math.min(1, dt * 10);
    let liftsChanged = !consoleInitialized || consoleState.spendPulse > 0;
    for (let i = 0; i < 8; i++) {
      const count = engine.skillCount(i + 1);
      const countChanged = count !== consoleState.skillCounts[i];
      if (countChanged) consoleState.skillCounts[i] = count;
      const isSelected = consoleState.selected === i + 1 && count > 0;
      const target = isSelected ? 1 : 0;
      const prev = consoleState.lifts[i];
      let next = prev;
      if (prev !== target) {
        const cand = prev + (target - prev) * liftBlend;
        if (Math.abs(cand - target) > 0.002) {
          next = cand;
          moving = true;
        } else {
          next = target;
        }
        consoleState.lifts[i] = next;
      }
      if (!consoleInitialized || next !== prev || countChanged || (isSelected && consoleState.spendPulse > 0)) {
        liftsChanged = true;
        const dip = isSelected && consoleState.spendPulse > 0 ? Math.sin(consoleState.spendPulse * Math.PI) * 0.16 : 0;
        scratchOffset[0] = 0;
        scratchOffset[1] = Math.max(0, next * LIFT_HEIGHT - dip);
        scratchOffset[2] = 0;
        setNode(ampouleNames[i], scratchOffset, null);
        setNode(ampouleInsertNames[i], scratchOffset, null);
        const bulbs = slotBulbLists[i];
        if (bulbs) {
          const pulse = isSelected ? consoleState.spendPulse * 2.2 : 0;
          const strength = count === 0 ? 0.0 : 0.42 + next * 8.1 + pulse;
          for (const b of bulbs) {
            b.material.emissive[0] = strength;
            b.material.emissive[1] = strength * 0.72;
            b.material.emissive[2] = strength * 0.34;
          }
        }
      }
    }
    if (liftsChanged) {
      let maxGlow = 0;
      let glowX = -3.5;
      for (let i = 0; i < 8; i++) {
        const lift = consoleState.lifts[i];
        const bulbs = slotBulbLists[i];
        if (bulbs && lift > maxGlow) {
          maxGlow = lift;
          glowX = bulbs[0].restTranslation[0];
        }
      }
      slotLight.position[0] = glowX;
      slotLight.position[1] = -4.72;
      slotLight.position[2] = 5.65;
      slotLight.color[0] = maxGlow * 4.5;
      slotLight.color[1] = maxGlow * 2.5;
      slotLight.color[2] = maxGlow * 0.85;
    }
    consoleInitialized = true;
    return { moving, readoutChanged };
  }

  const moveKeys = { left: false, right: false, up: false, down: false };
  let dragging = null;
  let dirty = true;
  let lastOutcome = OUTCOME_PLAYING;
  let levelEndTimer = 0;
  let unspent = 0;

  const warmup = Number(params.get('warmup') ?? 0) || 0;
  for (let i = 0; i < warmup; i++) {
    engine.advance();
    engine.stepCrumbs(STEP_SECONDS);
  }
  engine.syncTerrain();
  engine.updatePoses(0);
  lastOutcome = engine.outcome();
  applyConsole(1);
  applyProps(1, true);
  cabinet.update(1, cameraState.transition);

  function clampCabinetPanTargets() {
    const z = cameraState.cabZoomTarget;
    const maxPanX = Math.max(0, CABINET_WALL_HALF_W * (1 - z * 0.88));
    const maxPanY = Math.max(0, CABINET_WALL_HALF_H * (1 - z * 0.88));
    cameraState.cabPanXTarget = clamp(cameraState.cabPanXTarget, -maxPanX, maxPanX);
    cameraState.cabPanYTarget = clamp(cameraState.cabPanYTarget, -maxPanY, maxPanY);
  }

  function resetCamera() {
    if (cameraState.cabinetActive) {
      cameraState.focusedBay = 0;
      cameraState.cabZoomTarget = 1;
      cameraState.cabPanXTarget = 0;
      cameraState.cabPanYTarget = 0;
      cameraState.cabYawTarget = 0;
      cameraState.cabPitchTarget = 0;
    } else {
      cameraState.heroPanXTarget = 0;
      cameraState.heroZoomTarget = 1;
      cameraState.heroYawTarget = 0;
      cameraState.heroPitchTarget = 0;
      propState.loupeLocked = false;
      propState.loupeTarget = LOUPE_HERO.slice();
    }
    dirty = true;
  }

  function focusBay(bayId) {
    if (!cameraState.cabinetActive) return;
    if (cameraState.focusedBay === bayId && cameraState.cabZoomTarget < 0.7) {
      resetCamera();
      return;
    }
    const bay = cabinet.bays[bayId - 1];
    if (!bay) return;
    cameraState.focusedBay = bayId;
    cameraState.cabZoomTarget = 0.44;
    cameraState.cabPanXTarget = bay.centerX;
    cameraState.cabPanYTarget = 2.8;
    cameraState.cabYawTarget = 0;
    cameraState.cabPitchTarget = 0;
    clampCabinetPanTargets();
    dirty = true;
  }

  function setCabinetView(active) {
    if (cameraState.cabinetActive === active) return;
    cameraState.cabinetActive = active;
    if (active) {
      cabinet.setDrawerOpen(cabinet.activeDrawer);
      cameraState.focusedBay = 0;
      cameraState.cabZoomTarget = 1;
      cameraState.cabPanXTarget = 0;
      cameraState.cabPanYTarget = 0;
      cameraState.cabYawTarget = 0;
      cameraState.cabPitchTarget = 0;
      propState.playHover = null;
      propState.loupeTarget = LOUPE_HERO.slice();
    } else {
      cabinet.setHover(null, false);
      cameraState.heroYawTarget = 0;
      cameraState.heroPitchTarget = 0;
    }
    propsDirty = true;
    dirty = true;
  }

  function triggerNuke() {
    if (consoleState.nuked || engine.outcome() !== OUTCOME_PLAYING) return;
    if (consoleState.nukeArmed > 0) {
      consoleState.nukeArmed = 0;
      consoleState.nuked = true;
      engine.nuke();
      dirty = true;
    } else {
      consoleState.nukeArmed = NUKE_ARM_SECONDS;
      dirty = true;
    }
  }

  function advanceAfterEnd() {
    if (lastOutcome === OUTCOME_WON) {
      const nextDrawer = Math.min(120, cabinet.activeDrawer + 1);
      if (engine.level + 1 < engine.levelCount) {
        resetGame(engine.level + 1, nextDrawer);
      } else {
        cabinet.setDrawerOpen(cabinet.activeDrawer);
        setCabinetView(true);
      }
    } else if (lastOutcome === OUTCOME_LOST) {
      resetGame(engine.level, cabinet.activeDrawer);
    }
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
    if (t < 0 || t > 1) return null;
    return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
  }

  function tankHitAt(clientX, clientY) {
    if (cameraState.cabinetActive || cameraState.transition > 0.1) return null;
    const ray = pointerRay(clientX, clientY);
    if (!ray) return null;
    const hit = hitPlaneZ(ray, PLAY_PLANE_Z);
    if (!hit) return null;
    const [wx, wy] = hit;
    if (Math.abs(wx) <= TANK_HIT_X && wy >= -3.4 && wy <= TANK_HIT_Y) return hit;
    return null;
  }

  function aimLoupeFromPointer(clientX, clientY) {
    if (cameraState.cabinetActive || cameraState.transition > 0.1) return;
    propState.playHover = tankHitAt(clientX, clientY);
    const ray = pointerRay(clientX, clientY);
    if (!ray) return;
    const hit = hitPlaneZ(ray, LOUPE_HERO[2]);
    if (!hit) return;
    const [wx, wy] = hit;
    if (Math.abs(wx) <= 8.65 && Math.abs(wy) <= 3.35) {
      propState.loupeTarget[0] = clamp(wx, LOUPE_MIN_X, LOUPE_MAX_X);
      propState.loupeTarget[1] = clamp(wy, LOUPE_MIN_Y, LOUPE_MAX_Y);
      dirty = true;
    }
  }

  function stepRate(delta) {
    consoleState.rate = engine.setRate(consoleState.rate + delta);
    if (delta < 0) consoleState.knobDownTarget -= 0.55;
    else consoleState.knobUpTarget += 0.55;
    dirty = true;
  }

  function resetGame(level = engine.level, drawerIndex = null) {
    engine.reset(level);
    cabinet.setActiveDrawer(drawerIndex ?? (engine.level + 1));
    consoleState.minRate = engine.minRate();
    consoleState.rate = engine.releaseRate();
    consoleState.selected = defaultSkillSlot();
    consoleState.paused = false;
    consoleState.nuked = false;
    consoleState.nukeArmed = 0;
    consoleState.spendPulse = 0;
    consoleState.fastForward = false;
    consoleState.restartPulse = 0.18;
    lastOutcome = OUTCOME_PLAYING;
    levelEndTimer = 0;
    unspent = 0;
    propsDirty = true;
    draw.invalidateStaticShadows();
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

  function handleSceneClick(clientX, clientY) {
    const ray = pointerRay(clientX, clientY);
    if (!ray) return;

    if (cameraState.cabinetActive) {
      const bayId = cabinet.pickBay(ray);
      if (bayId > 0) {
        focusBay(bayId);
        return;
      }
      const drawer = cabinet.pickDrawer(ray);
      if (drawer <= 0) return;
      const targetLevel = (drawer - 1) % engine.levelCount;
      if (cabinet.openDrawer === drawer) {
        resetGame(targetLevel, drawer);
        setCabinetView(false);
      } else {
        cabinet.setDrawerOpen(drawer);
        resetGame(targetLevel, drawer);
      }
      return;
    }

    const picked = pickConsole(ray);
    if (picked !== 'ButtonNuke' && consoleState.nukeArmed > 0) {
      consoleState.nukeArmed = 0;
      dirty = true;
    }
    if (picked) {
      if (picked.startsWith('Ampoule')) {
        selectSkill(Number(picked.slice(7)));
      } else if (picked === 'KnobRateDown') {
        stepRate(-5);
      } else if (picked === 'KnobRateUp') {
        stepRate(5);
      } else if (picked === 'ButtonPause') {
        consoleState.paused = !consoleState.paused;
        dirty = true;
      } else if (picked === 'ButtonNuke') {
        triggerNuke();
      } else if (picked === 'ButtonCabinet') {
        setCabinetView(true);
      } else if (picked === 'ButtonFastForward') {
        consoleState.fastForward = !consoleState.fastForward;
        dirty = true;
      } else if (picked === 'ButtonRestart') {
        resetGame(engine.level, cabinet.activeDrawer);
      } else if (picked === 'ButtonAudio') {
        consoleState.muted = !consoleState.muted;
        dirty = true;
      }
      return;
    }

    const tankHit = tankHitAt(clientX, clientY);
    if (tankHit) {
      if (lastOutcome !== OUTCOME_PLAYING) {
        advanceAfterEnd();
        return;
      }
      if (consoleState.selected > 0 && engine.assignSkill(consoleState.selected, tankHit[0], tankHit[1])) {
        consoleState.spendPulse = 1.0;
        reconcileSelectedSkill();
        engine.updatePoses(unspent / STEP_SECONDS);
        propsDirty = true;
        draw.invalidateStaticShadows();
        draw.invalidateDynamicShadows();
        dirty = true;
      }
      return;
    }

    if (cabinet.hitCabinetBounds(ray)) {
      const drawer = cabinet.pickDrawer(ray);
      if (drawer > 0) cabinet.setDrawerOpen(drawer);
      setCabinetView(true);
    }
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const orbitMode = e.shiftKey || e.button === 1;
    dragging = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      mode: orbitMode ? 'orbit' : 'pan',
    };
  });

  canvas.addEventListener('pointermove', e => {
    if (!dragging) {
      if (cameraState.cabinetActive && cameraState.transition > 0.65) {
        const ray = pointerRay(e.clientX, e.clientY);
        if (cabinet.setHover(ray, true)) dirty = true;
      } else if (!propState.loupeLocked) {
        aimLoupeFromPointer(e.clientX, e.clientY);
      }
      return;
    }
    if (e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    if (!dragging.moved && Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY) < 5) return;
    dragging.moved = true;
    dragging.x = e.clientX;
    dragging.y = e.clientY;

    if (cameraState.cabinetActive) {
      if (dragging.mode === 'orbit') {
        cameraState.cabYawTarget = clamp(cameraState.cabYawTarget - dx * 0.0045, -0.45, 0.45);
        cameraState.cabPitchTarget = clamp(cameraState.cabPitchTarget + dy * 0.0045, -0.32, 0.32);
      } else {
        const scale = 0.042 * cameraState.cabZoomTarget;
        cameraState.cabPanXTarget -= dx * scale;
        cameraState.cabPanYTarget += dy * scale;
        cameraState.focusedBay = 0;
        clampCabinetPanTargets();
      }
    } else if (dragging.mode === 'orbit') {
      cameraState.heroYawTarget = clamp(cameraState.heroYawTarget - dx * 0.005, -0.55, 0.55);
      cameraState.heroPitchTarget = clamp(cameraState.heroPitchTarget + dy * 0.005, -0.25, 0.45);
    } else {
      cameraState.heroPanXTarget = clamp(cameraState.heroPanXTarget - dx * 0.022 * cameraState.heroZoomTarget, -PAN_LIMIT_X, PAN_LIMIT_X);
    }
    dirty = true;
  });

  canvas.addEventListener('pointerleave', () => {
    propState.playHover = null;
    if (cameraState.cabinetActive) {
      if (cabinet.setHover(null, false)) dirty = true;
    } else if (!propState.loupeLocked && !dragging) {
      propState.loupeTarget = LOUPE_HERO.slice();
      dirty = true;
    }
  });

  canvas.addEventListener('pointerup', e => {
    if (dragging?.id !== e.pointerId) return;
    const wasClick = !dragging.moved && e.button === 0;
    dragging = null;
    if (wasClick) handleSceneClick(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointercancel', e => { if (dragging?.id === e.pointerId) dragging = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = Math.exp(e.deltaY * 0.0011);
    if (cameraState.cabinetActive) {
      const prevZoom = cameraState.cabZoomTarget;
      const nextZoom = clamp(prevZoom * factor, CABINET_ZOOM_MIN, CABINET_ZOOM_MAX);
      if (nextZoom !== prevZoom) {
        const ray = pointerRay(e.clientX, e.clientY);
        const hit = ray ? hitPlaneZ(ray, CABINET_FRONT_Z) : null;
        if (hit && nextZoom < prevZoom) {
          const pull = 1 - nextZoom / prevZoom;
          cameraState.cabPanXTarget = lerp(cameraState.cabPanXTarget, hit[0], pull * 0.85);
          cameraState.cabPanYTarget = lerp(cameraState.cabPanYTarget, hit[1] - CABINET_CENTER_Y, pull * 0.85);
        }
        cameraState.cabZoomTarget = nextZoom;
        cameraState.focusedBay = 0;
        clampCabinetPanTargets();
        dirty = true;
      }
    } else {
      const nextZoom = clamp(cameraState.heroZoomTarget * factor, HERO_ZOOM_MIN, HERO_ZOOM_MAX);
      if (nextZoom !== cameraState.heroZoomTarget) {
        cameraState.heroZoomTarget = nextZoom;
        dirty = true;
      }
    }
  }, { passive: false });

  canvas.addEventListener('dblclick', resetCamera);

  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { moveKeys.left = true; return; }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { moveKeys.right = true; return; }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { moveKeys.up = true; return; }
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { moveKeys.down = true; return; }

    if (e.key === 'r' || e.key === 'R') resetCamera();
    else if (e.key === 'c' || e.key === 'C' || e.key === 'Tab') {
      e.preventDefault();
      setCabinetView(!cameraState.cabinetActive);
    } else if (e.key === 'Escape' && cameraState.cabinetActive) {
      if (cameraState.cabZoomTarget < 0.92 || Math.abs(cameraState.cabYawTarget) > 0.02) {
        resetCamera();
      } else {
        setCabinetView(false);
      }
    } else if (e.key === 'Enter' && cameraState.cabinetActive) {
      setCabinetView(false);
    } else if (e.key === 'Enter' && lastOutcome !== OUTCOME_PLAYING) {
      advanceAfterEnd();
    } else if (cameraState.cabinetActive && e.key >= '1' && e.key <= '4') {
      focusBay(Number(e.key));
    } else if (!cameraState.cabinetActive && e.key >= '1' && e.key <= '8') {
      selectSkill(Number(e.key));
    } else if (e.key === '-' || e.key === '_') {
      stepRate(-5);
    } else if (e.key === '=' || e.key === '+') {
      stepRate(5);
    } else if (e.key === '[') {
      const prev = ((cabinet.activeDrawer - 2 + 120) % 120) + 1;
      resetGame((prev - 1) % engine.levelCount, prev);
      if (cameraState.cabinetActive) cabinet.setDrawerOpen(prev);
    } else if (e.key === ']') {
      const next = (cabinet.activeDrawer % 120) + 1;
      resetGame((next - 1) % engine.levelCount, next);
      if (cameraState.cabinetActive) cabinet.setDrawerOpen(next);
    } else if (e.key === 'p' || e.key === 'P' || e.key === ' ') {
      if (cameraState.cabinetActive) return;
      if (lastOutcome !== OUTCOME_PLAYING) {
        advanceAfterEnd();
      } else {
        consoleState.paused = !consoleState.paused;
        dirty = true;
      }
    } else if (e.key === 'n' || e.key === 'N') {
      if (!cameraState.cabinetActive) triggerNuke();
    } else if (e.key === 'f' || e.key === 'F') {
      consoleState.fastForward = !consoleState.fastForward;
      dirty = true;
    } else if (e.key === 'm' || e.key === 'M') {
      consoleState.muted = !consoleState.muted;
      dirty = true;
    } else if (e.key === 'Backspace') {
      resetGame(engine.level, cabinet.activeDrawer);
    } else if (e.key === 'l' || e.key === 'L') {
      propState.loupeLocked = !propState.loupeLocked;
      dirty = true;
    }
  });

  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveKeys.left = false;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveKeys.right = false;
    else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') moveKeys.up = false;
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') moveKeys.down = false;
  });
  window.addEventListener('blur', () => {
    moveKeys.left = false;
    moveKeys.right = false;
    moveKeys.up = false;
    moveKeys.down = false;
  });
  window.addEventListener('resize', () => { dirty = true; });

  function computeHeroPose() {
    const baseTarget = [HERO_TARGET[0] + cameraState.heroPanX, HERO_TARGET[1], HERO_TARGET[2]];
    const baseVec = sub(HERO_EYE, HERO_TARGET);
    const baseDist = Math.hypot(baseVec[0], baseVec[1], baseVec[2]);
    const basePitch = Math.asin(baseVec[1] / baseDist);
    const dist = baseDist * cameraState.heroZoom;
    const pitch = clamp(basePitch + cameraState.heroPitch, -0.22, 0.72);
    const yaw = cameraState.heroYaw;
    const cp = Math.cos(pitch);
    const eye = [
      baseTarget[0] + dist * cp * Math.sin(yaw),
      baseTarget[1] + dist * Math.sin(pitch),
      baseTarget[2] + dist * cp * Math.cos(yaw),
    ];
    return { eye, target: baseTarget, focal: HERO_FOCAL, shiftY: HERO_SHIFT_Y };
  }

  function computeCabinetPose() {
    const target = [cameraState.cabPanX, CABINET_CENTER_Y + cameraState.cabPanY, CABINET_FRONT_Z];
    const dist = CABINET_BASE_DIST * cameraState.cabZoom;
    const cp = Math.cos(cameraState.cabPitch);
    const eye = [
      target[0] + dist * cp * Math.sin(cameraState.cabYaw),
      target[1] + dist * Math.sin(cameraState.cabPitch),
      target[2] + dist * cp * Math.cos(cameraState.cabYaw),
    ];
    return { eye, target, focal: CABINET_FOCAL, shiftY: 0 };
  }

  function computeCamera(aspect) {
    const s = smootherstep(cameraState.transition);
    const hero = computeHeroPose();
    const cab = computeCabinetPose();
    const arcY = Math.sin(s * Math.PI) * CRANE_ARC_Y;
    const eye = [
      lerp(hero.eye[0], cab.eye[0], s),
      lerp(hero.eye[1], cab.eye[1], s) + arcY,
      lerp(hero.eye[2], cab.eye[2], s),
    ];
    const target = [
      lerp(hero.target[0], cab.target[0], s),
      lerp(hero.target[1], cab.target[1], s),
      lerp(hero.target[2], cab.target[2], s),
    ];
    const focal = lerp(hero.focal, cab.focal, s);
    const shiftY = lerp(hero.shiftY, cab.shiftY, s);
    const proj = perspective(aspect, shiftY, 1.0, 260.0, focal);
    const view = lookAt(eye, target);
    const lampView = cameraState.shadowMode === 1 ? cabinetLampView : heroLampView;
    return {
      viewProj: multiplyMat4(proj, view),
      lampView,
      position: new Float32Array(eye),
      forward: norm(sub(target, eye)),
    };
  }

  function stepCamera(dt) {
    let moved = false;

    const transTarget = cameraState.cabinetActive ? 1 : 0;
    if (cameraState.transition !== transTarget) {
      const step = dt / TRANSITION_DURATION;
      if (cameraState.transition < transTarget) {
        cameraState.transition = Math.min(transTarget, cameraState.transition + step);
      } else {
        cameraState.transition = Math.max(transTarget, cameraState.transition - step);
      }
      moved = true;
    }

    const nextShadowMode = cameraState.transition >= 0.5 ? 1 : 0;
    if (nextShadowMode !== cameraState.shadowMode) {
      cameraState.shadowMode = nextShadowMode;
      draw.invalidateStaticShadows();
      moved = true;
    }

    const panXDir = (moveKeys.right ? 1 : 0) - (moveKeys.left ? 1 : 0);
    const panYDir = (moveKeys.up ? 1 : 0) - (moveKeys.down ? 1 : 0);
    if (cameraState.cabinetActive) {
      if (panXDir !== 0 || panYDir !== 0) {
        const speed = CABINET_PAN_SPEED * Math.max(0.35, cameraState.cabZoomTarget) * dt;
        cameraState.cabPanXTarget += panXDir * speed;
        cameraState.cabPanYTarget += panYDir * speed;
        cameraState.focusedBay = 0;
        clampCabinetPanTargets();
      }
    } else if (panXDir !== 0) {
      cameraState.heroPanXTarget = clamp(cameraState.heroPanXTarget + panXDir * PAN_SPEED_X * dt, -PAN_LIMIT_X, PAN_LIMIT_X);
    }

    const fields = [
      ['heroPanX', 'heroPanXTarget', 12],
      ['heroZoom', 'heroZoomTarget', 11],
      ['heroYaw', 'heroYawTarget', 12],
      ['heroPitch', 'heroPitchTarget', 12],
      ['cabPanX', 'cabPanXTarget', 11],
      ['cabPanY', 'cabPanYTarget', 11],
      ['cabZoom', 'cabZoomTarget', 10],
      ['cabYaw', 'cabYawTarget', 12],
      ['cabPitch', 'cabPitchTarget', 12],
    ];
    for (let i = 0; i < fields.length; i++) {
      const [curKey, tgtKey, rate] = fields[i];
      const prev = cameraState[curKey];
      const next = damp(prev, cameraState[tgtKey], rate, dt);
      if (next !== prev) {
        cameraState[curKey] = next;
        moved = true;
      }
    }
    return moved;
  }

  let last = performance.now();
  let frameCount = 0;

  window.__droplets = {
    get state() {
      return {
        cabinetActive: cameraState.cabinetActive,
        transition: cameraState.transition,
        activeDrawer: cabinet.activeDrawer,
        openDrawer: cabinet.openDrawer,
        hoveredDrawer: cabinet.hoveredDrawer,
        ladderX: cabinet.ladderX,
        completedCount: cabinet.completedCount,
        cabZoom: cameraState.cabZoom,
        cabPanX: cameraState.cabPanX,
        cabPanY: cameraState.cabPanY,
        frameCount,
      };
    },
    setCabinetView,
    focusBay,
    resetCamera,
    openDrawer(n) { cabinet.setDrawerOpen(n); dirty = true; },
    markCompleted(n, r) { cabinet.markCompleted(n, r); dirty = true; },
  };

  function frame(now) {
    const dt = Math.min(LONGEST_FRAME, Math.max(0.001, (now - last) / 1000));
    last = now;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      dirty = true;
    }

    const camMoved = stepCamera(dt);
    const focusSmooth = smootherstep(cameraState.transition);

    let simMoved = false;
    let terrainRebuilt = 0;
    let crumbsMoving = false;
    if (!consoleState.paused && !cameraState.cabinetActive && cameraState.transition < 0.05) {
      unspent += dt * (consoleState.fastForward ? 3 : 1);
      while (unspent >= STEP_SECONDS) {
        unspent -= STEP_SECONDS;
        engine.advance();
        simMoved = true;
      }
      terrainRebuilt = engine.syncTerrain();
      engine.updatePoses(unspent / STEP_SECONDS);
      crumbsMoving = engine.stepCrumbs(dt);

      const outcome = engine.outcome();
      if (outcome !== lastOutcome) {
        lastOutcome = outcome;
        levelEndTimer = 0;
        if (outcome === OUTCOME_WON) {
          const ratio = engine.savedCount() / Math.max(1, engine.totalToSpawn());
          cabinet.markCompleted(cabinet.activeDrawer, ratio);
        } else if (outcome === OUTCOME_LOST) {
          consoleState.restartPulse = 0.35;
        }
        dirty = true;
      }
      if (outcome !== OUTCOME_PLAYING) {
        levelEndTimer += dt;
        const limit = outcome === OUTCOME_WON ? WIN_ADVANCE_SECONDS : LOSS_RETRY_SECONDS;
        if (levelEndTimer >= limit) {
          advanceAfterEnd();
        }
      }
    }

    const consoleStatus = applyConsole(dt);
    const currentProps = applyProps(dt, simMoved);
    const currentCabinet = cabinet.update(dt, focusSmooth);

    if (terrainRebuilt > 0 || consoleStatus.moving || currentProps.staticChanged || currentCabinet.shadowChanged) {
      draw.invalidateStaticShadows();
      dirty = true;
    }
    if (simMoved || currentProps.loupeMoved || currentCabinet.ladderMoved) {
      draw.invalidateDynamicShadows();
      dirty = true;
    }
    if (
      camMoved
      || consoleStatus.readoutChanged
      || currentProps.lensChanged
      || currentCabinet.moving
      || crumbsMoving
      || (!consoleState.paused && !cameraState.cabinetActive && engine.droplets.count > 0)
    ) {
      dirty = true;
    }

    if (dirty) {
      dirty = false;
      frameCount++;
      draw(computeCamera(width / height), {
        slotLight,
        drawerLights: cabinet.drawerLights,
        cabinetFocus: focusSmooth,
        lensTarget: propState.lensTarget,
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
