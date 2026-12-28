import { loadEngine, OUTCOME_LOST, OUTCOME_PLAYING, OUTCOME_WON, STEP_SECONDS } from './engine.js';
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

const LONGEST_FRAME = 0.1;
const MAX_DPR = 1.5;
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
const CABINET_COLS = 4;
const CABINET_ROWS = 3;
const CABINET_X0 = 1.11;
const CABINET_X1 = 16.09;
const CABINET_Y0 = -4.86;
const CABINET_Y1 = 3.06;
const DRAWER_NODES = ['DrawerBody', 'DrawerGlass', 'DrawerVialFill', 'DrawerBulb', 'DrawerPlaster'];
const HERO_OCCLUDED_DRAWERS = new Set([5, 6, 7, 9, 10, 11]);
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
const PAN_SPEED_X = 9.0;
const NUKE_ARM_SECONDS = 0.65;
const WIN_ADVANCE_SECONDS = 2.4;
const LOSS_RETRY_SECONDS = 2.6;
const READOUT_W = 256;
const READOUT_H = 128;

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

const canvas = document.getElementById('view');
const params = new URLSearchParams(window.location.search);

try {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) throw new Error('This browser offers no WebGL2. Open the game in a current Chrome, Firefox, or Safari.');

  const rawLevel = Number(params.get('level') ?? 1);
  const initialLevel = Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) - 1 : 0;
  const fallbacks = createFallbackTextures(gl);
  const [loaded, engine] = await Promise.all([
    Promise.all(ASSETS.map(url => loadGlb(gl, url, fallbacks))),
    loadEngine(gl, initialLevel),
  ]);

  const parts = loaded.flat();
  const byName = new Map();
  for (const part of parts) {
    if (!byName.has(part.name)) byName.set(part.name, []);
    byName.get(part.name).push(part);
  }
  const draw = createRenderer(gl, parts, engine.terrain, engine.droplets);
  const heroLampView = makeLampView([-1.5, -1.5, -3.5], 28, 20, 95);
  const cabinetLampView = makeLampView([8.6, -0.9, -15.5], 14, 11, 70, [-4.2, 10.5, 9.5]);
  const foregroundParts = parts.filter(part => !isCabinetPart(part.name));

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
  const cabinetState = {
    active: initialCabinet,
    completed: new Set(),
    openDrawer: engine.level + 1,
    slides: new Float32Array(12),
    glows: new Float32Array(12),
  };
  if (initialCabinet) cabinetState.slides[cabinetState.openDrawer - 1] = 1;

  const slotLight = { position: new Float32Array([3.5, -4.75, 5.65]), color: new Float32Array([0, 0, 0]) };
  const drawerLights = {
    count: 0,
    positions: new Float32Array(12 * 3),
    colors: new Float32Array(12 * 3),
  };

  const scratchT = [0, 0, 0];
  const scratchS = [1, 1, 1];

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
    const hideDrop = cabinetState.active || cachedHasSpawning;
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
    if (Math.abs(nextMountY - targetMountY) > 0.002) {
      propState.mountY = nextMountY;
    } else {
      propState.mountY = targetMountY;
    }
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
    if (!cabinetState.active && engine.outcome() === OUTCOME_PLAYING && consoleState.selected > 0) {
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
  const scratchOffset = [0, 0, 0];

  function buttonTarget(name) {
    if (name === 'ButtonPause') return consoleState.paused ? 1 : 0;
    if (name === 'ButtonNuke') return consoleState.nuked ? 1 : consoleState.nukeArmed > 0 ? 0.45 : 0;
    if (name === 'ButtonCabinet') return cabinetState.active ? 1 : 0;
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

  let cabinetInitialized = false;
  let cabinetSettled = false;
  let lastCabinetFocus = null;
  let lastHeroCull = null;
  let lastCompletedSize = -1;
  const sconceBulbs = byName.get('CabinetSconceBulb') ?? null;
  const drawerNodeNames = Array.from({ length: 12 }, (_, i) => DRAWER_NODES.map(prefix => `${prefix}${i + 1}`));
  const drawerNodeLists = drawerNodeNames.map(names => names.map(name => byName.get(name) ?? null));
  const drawerBulbLists = Array.from({ length: 12 }, (_, i) => byName.get(`DrawerBulb${i + 1}`) ?? null);
  const cabinetStatus = { moving: false, shadowChanged: false };

  function applyCabinet(dt) {
    const focus = cabinetState.active;
    const heroCull = !focus && !cameraState.custom && Math.abs(cameraState.panX) < 1.0;
    const focusChanged = focus !== lastCabinetFocus;
    const heroCullChanged = heroCull !== lastHeroCull;
    const completedChanged = cabinetState.completed.size !== lastCompletedSize;
    if (cabinetInitialized && cabinetSettled && !focus && !focusChanged && !heroCullChanged && !completedChanged) {
      cabinetStatus.moving = false;
      cabinetStatus.shadowChanged = false;
      return cabinetStatus;
    }

    let moving = false;
    let shadowChanged = focusChanged || heroCullChanged;
    lastCabinetFocus = focus;
    lastHeroCull = heroCull;
    lastCompletedSize = cabinetState.completed.size;

    if (!cabinetInitialized || focusChanged) {
      engine.terrain.hidden = focus;
      engine.droplets.hidden = focus;
      for (let i = 0; i < foregroundParts.length; i++) foregroundParts[i].hidden = focus;
      if (sconceBulbs) {
        const s = focus ? 3.8 : 0.01;
        for (const b of sconceBulbs) {
          b.material.emissive[0] = s;
          b.material.emissive[1] = s * 0.72;
          b.material.emissive[2] = s * 0.36;
        }
      }
    }

    const slideBlend = Math.min(1, dt * 10);
    const glowBlend = Math.min(1, dt * 8);
    const visibilityDirty = !cabinetInitialized || focusChanged || heroCullChanged || completedChanged;
    let lightsDirty = !cabinetInitialized || focusChanged;
    let anyActiveDrawer = false;

    for (let i = 0; i < 12; i++) {
      const n = i + 1;
      const done = cabinetState.completed.has(n);
      const isOpen = focus && cabinetState.openDrawer === n;
      const slideTarget = isOpen ? 1 : 0;
      const prevSlide = cabinetState.slides[i];
      let nextSlide = prevSlide;
      if (prevSlide !== slideTarget) {
        const cand = prevSlide + (slideTarget - prevSlide) * slideBlend;
        if (Math.abs(cand - slideTarget) > 0.002) {
          nextSlide = cand;
          moving = true;
        } else {
          nextSlide = slideTarget;
        }
        cabinetState.slides[i] = nextSlide;
      }
      const slideChanged = nextSlide !== prevSlide;
      if (slideChanged) {
        shadowChanged = true;
        lightsDirty = true;
      }
      if (nextSlide > 0) anyActiveDrawer = true;

      const dz = nextSlide * CABINET_DRAWER_SLIDE;
      if (!cabinetInitialized || slideChanged) {
        let offset = null;
        if (dz > 0.0005) {
          scratchOffset[0] = 0;
          scratchOffset[1] = 0;
          scratchOffset[2] = dz;
          offset = scratchOffset;
        }
        const names = drawerNodeNames[i];
        for (let pIdx = 0; pIdx < names.length; pIdx++) {
          setNode(names[pIdx], offset, null, null);
        }
      }
      if (visibilityDirty) {
        const occluded = heroCull && HERO_OCCLUDED_DRAWERS.has(n);
        const lists = drawerNodeLists[i];
        for (let pIdx = 0; pIdx < DRAWER_NODES.length; pIdx++) {
          const list = lists[pIdx];
          if (!list) continue;
          const prefix = DRAWER_NODES[pIdx];
          const hide = occluded
            || (prefix === 'DrawerVialFill' && !done)
            || (prefix === 'DrawerBulb' && heroCull);
          for (const p of list) p.hidden = hide;
        }
      }

      const glowTarget = focus && (done || isOpen) ? (isOpen ? 1.15 : 0.9) : 0;
      const prevGlow = cabinetState.glows[i];
      let nextGlow = prevGlow;
      if (prevGlow !== glowTarget) {
        const cand = prevGlow + (glowTarget - prevGlow) * glowBlend;
        if (Math.abs(cand - glowTarget) > 0.002) {
          nextGlow = cand;
          moving = true;
        } else {
          nextGlow = glowTarget;
        }
        cabinetState.glows[i] = nextGlow;
      }
      if (nextGlow > 0) anyActiveDrawer = true;
      if (!cabinetInitialized || nextGlow !== prevGlow) {
        lightsDirty = true;
        const bulbs = drawerBulbLists[i];
        if (bulbs) {
          const strength = 0.004 + nextGlow * 8.5;
          for (const b of bulbs) {
            b.material.emissive[0] = strength;
            b.material.emissive[1] = strength * 0.68;
            b.material.emissive[2] = strength * 0.28;
          }
        }
      }
    }

    if (lightsDirty) {
      let lightCount = 0;
      for (let i = 0; i < 12; i++) {
        const g = cabinetState.glows[i];
        const bulbs = drawerBulbLists[i];
        if (bulbs && g > 0.01) {
          const b0 = bulbs[0];
          const dz = cabinetState.slides[i] * CABINET_DRAWER_SLIDE;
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
      drawerLights.count = lightCount;
    }

    cabinetInitialized = true;
    cabinetSettled = !focus && !moving && !anyActiveDrawer;
    cabinetStatus.moving = moving;
    cabinetStatus.shadowChanged = shadowChanged;
    return cabinetStatus;
  }

  const cameraState = { yaw: 0, pitch: 0.122, zoom: 1, panX: 0, panY: 0, custom: false };
  if (params.has('yaw') || params.has('pitch') || params.has('zoom') || params.has('panY')) {
    cameraState.custom = true;
    cameraState.yaw = Number(params.get('yaw') ?? 0) || 0;
    cameraState.pitch = Number(params.get('pitch') ?? 0.122) || 0.122;
    cameraState.zoom = Number(params.get('zoom') ?? 1) || 1;
    cameraState.panX = Number(params.get('panX') ?? 0) || 0;
    cameraState.panY = Number(params.get('panY') ?? 0) || 0;
  } else if (params.has('panX')) {
    const px = Number(params.get('panX') ?? 0) || 0;
    cameraState.panX = Math.max(-PAN_LIMIT_X, Math.min(PAN_LIMIT_X, px));
  }

  const panKeys = { left: false, right: false };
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
  applyCabinet(1);

  function resetCamera() {
    Object.assign(cameraState, { yaw: 0, pitch: 0.122, zoom: 1, panX: 0, panY: 0, custom: false });
    propState.loupeLocked = false;
    propState.loupeTarget = LOUPE_HERO.slice();
    dirty = true;
  }

  function setCabinetView(active) {
    if (cabinetState.active === active) return;
    cabinetState.active = active;
    if (active) cabinetState.openDrawer = engine.level + 1;
    propsDirty = true;
    Object.assign(cameraState, { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, custom: false });
    draw.invalidateStaticShadows();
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
      if (engine.level + 1 < engine.levelCount) {
        resetGame(engine.level + 1);
      } else {
        cabinetState.openDrawer = engine.level + 1;
        setCabinetView(true);
      }
    } else if (lastOutcome === OUTCOME_LOST) {
      resetGame(engine.level);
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
    return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
  }

  function tankHitAt(clientX, clientY) {
    if (cabinetState.active) return null;
    const ray = pointerRay(clientX, clientY);
    if (!ray) return null;
    const hit = hitPlaneZ(ray, PLAY_PLANE_Z);
    if (!hit) return null;
    const [wx, wy] = hit;
    if (Math.abs(wx) <= TANK_HIT_X && wy >= -3.4 && wy <= TANK_HIT_Y) return hit;
    return null;
  }

  function aimLoupeFromPointer(clientX, clientY) {
    if (cabinetState.active) return;
    propState.playHover = tankHitAt(clientX, clientY);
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

  function stepRate(delta) {
    consoleState.rate = engine.setRate(consoleState.rate + delta);
    if (delta < 0) consoleState.knobDownTarget -= 0.55;
    else consoleState.knobUpTarget += 0.55;
    dirty = true;
  }

  function resetGame(level = engine.level) {
    engine.reset(level);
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
    if (cabinetState.active) {
      const hit = hitPlaneZ(ray, CABINET_FRONT_Z);
      if (!hit) return;
      const [wx, wy] = hit;
      if (wx < CABINET_X0 || wx > CABINET_X1 || wy < CABINET_Y0 || wy > CABINET_Y1) return;
      const col = Math.min(CABINET_COLS - 1, Math.floor(((wx - CABINET_X0) / (CABINET_X1 - CABINET_X0)) * CABINET_COLS));
      const row = Math.min(CABINET_ROWS - 1, Math.floor(((CABINET_Y1 - wy) / (CABINET_Y1 - CABINET_Y0)) * CABINET_ROWS));
      const drawer = row * CABINET_COLS + col + 1;
      const targetLevel = (drawer - 1) % engine.levelCount;
      if (cabinetState.openDrawer === drawer) {
        resetGame(targetLevel);
        setCabinetView(false);
      } else {
        cabinetState.openDrawer = drawer;
        resetGame(targetLevel);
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
        resetGame(engine.level);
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
    const cabHit = hitPlaneZ(ray, CABINET_FRONT_Z);
    if (cabHit && cabHit[0] >= 0.35 && cabHit[0] <= 16.85 && cabHit[1] >= -5.45 && cabHit[1] <= 4.1) {
      setCabinetView(true);
    }
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    let mode;
    if (cabinetState.active) {
      mode = (e.button === 2 || e.button === 1 || e.shiftKey) ? 'pan' : 'orbit';
    } else if (e.shiftKey) {
      mode = 'orbit';
    } else {
      mode = 'panX';
    }
    dragging = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      mode,
    };
  });

  canvas.addEventListener('pointermove', e => {
    if (!propState.loupeLocked && !dragging) aimLoupeFromPointer(e.clientX, e.clientY);
    if (!dragging || e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    if (!dragging.moved && Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY) < 5) return;
    dragging.moved = true;
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    if (dragging.mode === 'panX' && !cameraState.custom) {
      cameraState.panX = Math.max(-PAN_LIMIT_X, Math.min(PAN_LIMIT_X, cameraState.panX - dx * 0.024));
      dirty = true;
      return;
    }
    if (!cameraState.custom) {
      cameraState.custom = true;
      cameraState.pitch = cabinetState.active ? 0 : 0.122;
    }
    if (dragging.mode === 'orbit') {
      cameraState.yaw -= dx * 0.006;
      cameraState.pitch = Math.max(-0.35, Math.min(1.15, cameraState.pitch + dy * 0.006));
    } else {
      cameraState.panX -= dx * 0.03 * cameraState.zoom;
      if (dragging.mode === 'pan') cameraState.panY += dy * 0.03 * cameraState.zoom;
    }
    dirty = true;
  });

  canvas.addEventListener('pointerleave', () => {
    propState.playHover = null;
    if (!propState.loupeLocked && !dragging) {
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
    if (!cameraState.custom) {
      cameraState.custom = true;
      cameraState.pitch = cabinetState.active ? 0 : 0.122;
    }
    cameraState.zoom = Math.max(0.22, Math.min(2.2, cameraState.zoom * Math.exp(e.deltaY * 0.0012)));
    dirty = true;
  }, { passive: false });
  canvas.addEventListener('dblclick', resetCamera);

  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      panKeys.left = true;
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      panKeys.right = true;
      return;
    }
    if (e.key === 'r' || e.key === 'R') resetCamera();
    else if (e.key === 'c' || e.key === 'C') setCabinetView(!cabinetState.active);
    else if (e.key === 'Escape' && cabinetState.active) setCabinetView(false);
    else if (e.key === 'Enter' && cabinetState.active) setCabinetView(false);
    else if (e.key === 'Enter' && lastOutcome !== OUTCOME_PLAYING) advanceAfterEnd();
    else if (e.key >= '1' && e.key <= '8') {
      selectSkill(Number(e.key));
    } else if (e.key === '-' || e.key === '_') {
      stepRate(-5);
    } else if (e.key === '=' || e.key === '+') {
      stepRate(5);
    } else if (e.key === '[') {
      resetGame(engine.level - 1);
    } else if (e.key === ']') {
      resetGame(engine.level + 1);
    } else if (e.key === 'p' || e.key === 'P' || e.key === ' ') {
      if (lastOutcome !== OUTCOME_PLAYING) {
        advanceAfterEnd();
      } else {
        consoleState.paused = !consoleState.paused;
        dirty = true;
      }
    } else if (e.key === 'n' || e.key === 'N') {
      triggerNuke();
    } else if (e.key === 'f' || e.key === 'F') {
      consoleState.fastForward = !consoleState.fastForward;
      dirty = true;
    } else if (e.key === 'm' || e.key === 'M') {
      consoleState.muted = !consoleState.muted;
      dirty = true;
    } else if (e.key === 'Backspace') {
      resetGame(engine.level);
    } else if (e.key === 'l' || e.key === 'L') {
      propState.loupeLocked = !propState.loupeLocked;
      dirty = true;
    }
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') panKeys.left = false;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') panKeys.right = false;
  });
  window.addEventListener('blur', () => {
    panKeys.left = false;
    panKeys.right = false;
  });
  window.addEventListener('resize', () => { dirty = true; });

  let cachedCamera = null;
  let cachedCamAspect = NaN;
  let cachedCamCabinet = null;
  let cachedCamCustom = null;
  let cachedCamYaw = NaN;
  let cachedCamPitch = NaN;
  let cachedCamZoom = NaN;
  let cachedCamPanX = NaN;
  let cachedCamPanY = NaN;

  function computeCamera(aspect) {
    if (
      cachedCamera
      && aspect === cachedCamAspect
      && cabinetState.active === cachedCamCabinet
      && cameraState.custom === cachedCamCustom
      && cameraState.panX === cachedCamPanX
      && (!cameraState.custom || (
        cameraState.yaw === cachedCamYaw
        && cameraState.pitch === cachedCamPitch
        && cameraState.zoom === cachedCamZoom
        && cameraState.panY === cachedCamPanY
      ))
    ) {
      return cachedCamera;
    }
    cachedCamAspect = aspect;
    cachedCamCabinet = cabinetState.active;
    cachedCamCustom = cameraState.custom;
    cachedCamYaw = cameraState.yaw;
    cachedCamPitch = cameraState.pitch;
    cachedCamZoom = cameraState.zoom;
    cachedCamPanX = cameraState.panX;
    cachedCamPanY = cameraState.panY;

    const lampView = cabinetState.active ? cabinetLampView : heroLampView;
    if (!cameraState.custom) {
      if (cabinetState.active) {
        const proj = perspective(aspect, 0, 1.0, 220.0, CABINET_FOCAL);
        const view = lookAt(CABINET_EYE, CABINET_TARGET);
        cachedCamera = { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(CABINET_EYE), forward: norm(sub(CABINET_TARGET, CABINET_EYE)) };
        return cachedCamera;
      }
      const eye = [HERO_EYE[0] + cameraState.panX, HERO_EYE[1], HERO_EYE[2]];
      const target = [HERO_TARGET[0] + cameraState.panX, HERO_TARGET[1], HERO_TARGET[2]];
      const proj = perspective(aspect, HERO_SHIFT_Y, 1.0, 220.0, HERO_FOCAL);
      const view = lookAt(eye, target);
      cachedCamera = { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(eye), forward: norm(sub(target, eye)) };
      return cachedCamera;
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
    cachedCamera = { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(eye), forward: norm(sub(target, eye)) };
    return cachedCamera;
  }

  let last = performance.now();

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

    if (!cabinetState.active) {
      const panDir = (panKeys.right ? 1 : 0) - (panKeys.left ? 1 : 0);
      if (panDir !== 0) {
        const nextPan = Math.max(-PAN_LIMIT_X, Math.min(PAN_LIMIT_X, cameraState.panX + panDir * PAN_SPEED_X * dt));
        if (nextPan !== cameraState.panX) {
          cameraState.panX = nextPan;
          dirty = true;
        }
      }
    }

    let simMoved = false;
    let terrainRebuilt = 0;
    let crumbsMoving = false;
    if (!consoleState.paused && !cabinetState.active) {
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
          cabinetState.completed.add(engine.level + 1);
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
    const currentCabinet = applyCabinet(dt);

    if (terrainRebuilt > 0 || consoleStatus.moving || currentProps.staticChanged || currentCabinet.shadowChanged) {
      draw.invalidateStaticShadows();
      dirty = true;
    }
    if (simMoved || currentProps.loupeMoved) {
      draw.invalidateDynamicShadows();
      dirty = true;
    }
    if (
      consoleStatus.readoutChanged
      || currentProps.lensChanged
      || currentCabinet.moving
      || crumbsMoving
      || (!consoleState.paused && engine.droplets.count > 0)
    ) {
      dirty = true;
    }

    if (dirty) {
      dirty = false;
      draw(computeCamera(width / height), {
        slotLight,
        drawerLights,
        cabinetFocus: cabinetState.active ? 1 : 0,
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
