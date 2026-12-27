import { composeTrs, createFallbackTextures, loadGlb, quatAxisAngle, quatMul } from './glb.js';
import { createRenderer } from './scene-renderer.js';

const ASSETS = [
  'models/environment-table.glb',
  'models/environment-tank.glb',
  'models/environment-clay.glb',
  'models/lamp.glb',
  'models/console.glb',
];

const HERO_FOCAL = 65.0;
const HERO_SENSOR = 36.0;
const HERO_SHIFT_Y = -0.2507;
const HERO_ASPECT = 16 / 9;
const HERO_TARGET = [0, 5.79, 0];
const HERO_EYE = [0, 11.8, 48.95];
const ORBIT_PIVOT = [-1.0, -1.2, 0.8];
const LIFT_HEIGHT = 0.72;
const DIGIT_STEP = (Math.PI * 2) / 10;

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

function perspective(aspect, shiftY, near, far) {
  const baseX = HERO_FOCAL / (HERO_SENSOR * 0.5);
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

function makeLampView() {
  const dir = norm([-21.5, 16.8, 20.0]);
  const center = [-1.5, -1.5, 1.0];
  const eye = [center[0] + dir[0] * 35, center[1] + dir[1] * 35, center[2] + dir[2] * 35];
  return multiplyMat4(ortho(-24, 24, -18, 18, 2, 85), lookAt(eye, center));
}

const canvas = document.getElementById('view');

try {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) throw new Error('This browser offers no WebGL2. Open the scene in a current Chrome, Firefox, or Safari.');

  const fallbacks = createFallbackTextures(gl);
  const loaded = await Promise.all(ASSETS.map(url => loadGlb(gl, url, fallbacks)));
  const parts = loaded.flat();
  const byName = new Map();
  for (const part of parts) {
    if (!byName.has(part.name)) byName.set(part.name, []);
    byName.get(part.name).push(part);
  }
  const draw = createRenderer(gl, parts);
  const lampView = makeLampView();

  const consoleState = {
    selected: 2,
    minRate: 50,
    rate: 61,
    lifts: new Float32Array(8),
    paused: false,
    nuked: false,
  };
  consoleState.lifts[1] = 1;

  const slotLight = { position: new Float32Array([-3.5, -4.75, 5.65]), color: new Float32Array([0, 0, 0]) };

  function setNode(name, offset, rotLocal) {
    const list = byName.get(name);
    if (!list) return;
    for (const p of list) {
      const r = rotLocal ? quatMul(p.restRotation, rotLocal) : p.restRotation;
      const t = offset
        ? [p.restTranslation[0] + offset[0], p.restTranslation[1] + offset[1], p.restTranslation[2] + offset[2]]
        : p.restTranslation;
      p.model = composeTrs(t, r, p.restScale);
    }
  }

  function applyConsole(dt) {
    let moving = false;
    setNode('CounterMinTens', null, quatAxisAngle(1, 0, 0, Math.floor(consoleState.minRate / 10) * DIGIT_STEP));
    setNode('CounterMinOnes', null, quatAxisAngle(1, 0, 0, (consoleState.minRate % 10) * DIGIT_STEP));
    setNode('CounterRateTens', null, quatAxisAngle(1, 0, 0, Math.floor(consoleState.rate / 10) * DIGIT_STEP));
    setNode('CounterRateOnes', null, quatAxisAngle(1, 0, 0, (consoleState.rate % 10) * DIGIT_STEP));
    setNode('ButtonPause', consoleState.paused ? [0, -0.08, -0.02] : null, null);
    setNode('ButtonNuke', consoleState.nuked ? [0, -0.08, -0.02] : null, null);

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

  const cameraState = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, custom: false };
  let dragging = null;
  let dirty = true;
  applyConsole(1);

  function resetCamera() {
    Object.assign(cameraState, { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, custom: false });
    dirty = true;
  }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: (e.button === 2 || e.shiftKey) ? 'pan' : 'orbit' };
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    if (!cameraState.custom) {
      cameraState.custom = true;
      cameraState.pitch = 0.122;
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
  canvas.addEventListener('pointerup', e => { if (dragging?.id === e.pointerId) dragging = null; });
  canvas.addEventListener('pointercancel', e => { if (dragging?.id === e.pointerId) dragging = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (!cameraState.custom) {
      cameraState.custom = true;
      cameraState.pitch = 0.122;
    }
    cameraState.zoom = Math.max(0.22, Math.min(2.2, cameraState.zoom * Math.exp(e.deltaY * 0.0012)));
    dirty = true;
  }, { passive: false });
  canvas.addEventListener('dblclick', resetCamera);
  window.addEventListener('keydown', e => {
    if (e.key === 'r' || e.key === 'R') resetCamera();
    else if (e.key >= '1' && e.key <= '8') {
      const slot = Number(e.key);
      consoleState.selected = consoleState.selected === slot ? 0 : slot;
      draw.invalidateShadows();
      dirty = true;
    } else if (e.key === '0') {
      consoleState.selected = 0;
      draw.invalidateShadows();
      dirty = true;
    } else if (e.key === '-' || e.key === '_') {
      consoleState.rate = Math.max(consoleState.minRate, consoleState.rate - 1);
      dirty = true;
    } else if (e.key === '=' || e.key === '+') {
      consoleState.rate = Math.min(99, consoleState.rate + 1);
      dirty = true;
    } else if (e.key === 'p' || e.key === 'P' || e.key === ' ') {
      consoleState.paused = !consoleState.paused;
      dirty = true;
    } else if (e.key === 'n' || e.key === 'N') {
      consoleState.nuked = !consoleState.nuked;
      dirty = true;
    }
  });
  window.addEventListener('resize', () => { dirty = true; });

  function computeCamera(aspect) {
    if (!cameraState.custom) {
      const proj = perspective(aspect, HERO_SHIFT_Y, 1.0, 220.0);
      const view = lookAt(HERO_EYE, HERO_TARGET);
      return { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(HERO_EYE) };
    }
    const dist = 49.3 * cameraState.zoom;
    const target = [ORBIT_PIVOT[0] + cameraState.panX, ORBIT_PIVOT[1] + cameraState.panY, ORBIT_PIVOT[2]];
    const cp = Math.cos(cameraState.pitch);
    const eye = [
      target[0] + dist * cp * Math.sin(cameraState.yaw),
      target[1] + dist * Math.sin(cameraState.pitch),
      target[2] + dist * cp * Math.cos(cameraState.yaw),
    ];
    const proj = perspective(aspect, 0, 1.0, 220.0);
    const view = lookAt(eye, target);
    return { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(eye) };
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      dirty = true;
    }
    if (applyConsole(dt)) {
      draw.invalidateShadows();
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      draw(computeCamera(width / height), slotLight);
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
