import { loadEngine, STEP_SECONDS } from './engine.js';
import { composeTrs, createFallbackTextures, loadGlb } from './glb.js';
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
const SPAWN_REST_X = -5.9;
const SPAWN_REST_Y = 1.6;
const VIAL_REST_X = 5.82;
const VIAL_REST_Y = -1.76;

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

function makeLampView(center, halfW, halfH, far) {
  const lightDir = [-21.5, 16.8, 20.0];
  const eye = [center[0] + lightDir[0], center[1] + lightDir[1], center[2] + lightDir[2]];
  return multiplyMat4(ortho(-halfW, halfW, -halfH, halfH, 1.0, far), lookAt(eye, center));
}

async function run() {
  const canvas = document.getElementById('view');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 unavailable.');

  const query = new URLSearchParams(window.location.search);
  const initialLevel = Math.max(0, (Number(query.get('level')) || 1) - 1);

  const fallbacks = createFallbackTextures(gl);
  const [loaded, engine] = await Promise.all([
    Promise.all(SCENE_ASSETS.map(url => loadGlb(gl, url, fallbacks))),
    loadEngine(gl, initialLevel),
  ]);

  const parts = loaded.flat();
  const byName = new Map();
  for (const part of parts) {
    const list = byName.get(part.name) ?? [];
    list.push(part);
    byName.set(part.name, list);
  }

  function offsetNode(name, dx, dy, scaleY = 1) {
    const list = byName.get(name);
    if (!list) return;
    for (const p of list) {
      const t = [p.restTranslation[0] + dx, p.restTranslation[1] + dy, p.restTranslation[2]];
      const s = [p.restScale[0], p.restScale[1] * scaleY, p.restScale[2]];
      composeTrs(t, p.restRotation, s, p.model);
    }
  }

  const spawnDx = engine.spawnX() - SPAWN_REST_X;
  const spawnDy = engine.spawnY() - SPAWN_REST_Y;
  for (const name of ['SpawnerBody', 'SpawnerGlass', 'SpawnerBlood', 'SpawnerDrop']) {
    offsetNode(name, spawnDx, spawnDy);
  }
  const exitDx = engine.exitX() - VIAL_REST_X;
  const exitDy = engine.exitY() - VIAL_REST_Y;
  offsetNode('ExitVialGlass', exitDx, exitDy);
  offsetNode('ExitVialCollar', exitDx, exitDy);

  const draw = createRenderer(gl, parts, engine.terrain, engine.droplets, null);
  const lampView = makeLampView([0, -1.5, 1.0], 17.5, 14.5, 85.0);
  const forward = norm(sub(HERO_TARGET, HERO_EYE));
  const viewMat = lookAt(HERO_EYE, HERO_TARGET);
  const lighting = {
    slotLight: { position: new Float32Array([0, 0, 0]), color: new Float32Array([0, 0, 0]) },
    drawerLights: { count: 0, positions: new Float32Array(12), colors: new Float32Array(12) },
    cabinetFocus: 0,
    lensTarget: 0,
  };

  let lastTime = performance.now();
  let unspent = 0;
  let lastSaved = -1;
  let lastHideDrop = null;

  function frame(now) {
    const dt = Math.min((now - lastTime) * 0.001, LONGEST_FRAME);
    lastTime = now;
    unspent += dt;

    let simMoved = false;
    while (unspent >= STEP_SECONDS) {
      engine.advance();
      unspent -= STEP_SECONDS;
      simMoved = true;
    }

    if (simMoved) {
      if (engine.syncTerrain() > 0) draw.invalidateStaticShadows();
      const saved = engine.savedCount();
      if (saved !== lastSaved) {
        lastSaved = saved;
        const fill = Math.max(0.08, Math.min(1.0, 0.08 + (saved / Math.max(1, engine.totalToSpawn())) * 0.92));
        offsetNode('ExitVialFill', exitDx, exitDy, fill);
        draw.invalidateStaticShadows();
      }
      const hideDrop = engine.hasSpawning();
      if (hideDrop !== lastHideDrop) {
        lastHideDrop = hideDrop;
        for (const d of byName.get('SpawnerDrop') ?? []) d.hidden = hideDrop;
        draw.invalidateStaticShadows();
      }
      draw.invalidateDynamicShadows();
    }

    engine.updatePoses(unspent / STEP_SECONDS);

    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const viewProj = multiplyMat4(perspective(width / height, HERO_SHIFT_Y, 0.8, 220.0, HERO_FOCAL), viewMat);
    draw({ viewProj, lampView, position: HERO_EYE, forward }, lighting);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

run().catch(err => {
  const problem = document.getElementById('problem');
  if (problem) {
    problem.textContent = err instanceof Error ? err.message : String(err);
    problem.hidden = false;
  }
  console.error(err);
});
