import { createFallbackTextures, loadGlb } from './glb.js';
import { createRenderer } from './scene-renderer.js';

const ASSETS = [
  'models/environment-table.glb',
  'models/environment-tank.glb',
  'models/environment-clay.glb',
  'models/lamp.glb',
];

const HERO_FOCAL = 65.0;
const HERO_SENSOR = 36.0;
const HERO_SHIFT_Y = -0.2507;
const HERO_ASPECT = 16 / 9;
const HERO_TARGET = [0, 5.79, 0];
const HERO_EYE = [0, 11.8, 48.95];
const ORBIT_PIVOT = [-1.5, -0.5, 0];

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
  const center = [-2.0, -1.0, 0.0];
  const eye = [center[0] + dir[0] * 35, center[1] + dir[1] * 35, center[2] + dir[2] * 35];
  return multiplyMat4(ortho(-24, 24, -18, 18, 2, 85), lookAt(eye, center));
}

const canvas = document.getElementById('view');

try {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) throw new Error('This browser offers no WebGL2. Open the scene in a current Chrome, Firefox, or Safari.');

  const fallbacks = createFallbackTextures(gl);
  const loaded = await Promise.all(ASSETS.map(url => loadGlb(gl, url, fallbacks)));
  const draw = createRenderer(gl, loaded.flat());
  const lampView = makeLampView();

  const state = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, custom: false };
  let dragging = null;
  let dirty = true;

  function resetCamera() {
    Object.assign(state, { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0, custom: false });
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
    if (!state.custom) {
      state.custom = true;
      state.pitch = 0.122;
    }
    if (dragging.mode === 'orbit') {
      state.yaw -= dx * 0.006;
      state.pitch = Math.max(-0.35, Math.min(1.15, state.pitch + dy * 0.006));
    } else {
      state.panX -= dx * 0.03 * state.zoom;
      state.panY += dy * 0.03 * state.zoom;
    }
    dirty = true;
  });
  canvas.addEventListener('pointerup', e => { if (dragging?.id === e.pointerId) dragging = null; });
  canvas.addEventListener('pointercancel', e => { if (dragging?.id === e.pointerId) dragging = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (!state.custom) {
      state.custom = true;
      state.pitch = 0.122;
    }
    state.zoom = Math.max(0.25, Math.min(2.2, state.zoom * Math.exp(e.deltaY * 0.0012)));
    dirty = true;
  }, { passive: false });
  canvas.addEventListener('dblclick', resetCamera);
  window.addEventListener('keydown', e => { if (e.key === 'r' || e.key === 'R') resetCamera(); });
  window.addEventListener('resize', () => { dirty = true; });

  function computeCamera(aspect) {
    if (!state.custom) {
      const proj = perspective(aspect, HERO_SHIFT_Y, 1.0, 220.0);
      const view = lookAt(HERO_EYE, HERO_TARGET);
      return { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(HERO_EYE) };
    }
    const dist = 49.3 * state.zoom;
    const target = [ORBIT_PIVOT[0] + state.panX, ORBIT_PIVOT[1] + state.panY, ORBIT_PIVOT[2]];
    const cp = Math.cos(state.pitch);
    const eye = [
      target[0] + dist * cp * Math.sin(state.yaw),
      target[1] + dist * Math.sin(state.pitch),
      target[2] + dist * cp * Math.cos(state.yaw),
    ];
    const proj = perspective(aspect, 0, 1.0, 220.0);
    const view = lookAt(eye, target);
    return { viewProj: multiplyMat4(proj, view), lampView, position: new Float32Array(eye) };
  }

  function frame() {
    const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      draw(computeCamera(width / height));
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
