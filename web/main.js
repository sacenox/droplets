import {
  FLAG_AUDIO,
  FLAG_CABINET_BODY,
  FLAG_CABINET_BULB,
  FLAG_CABINET_GLASS,
  FLAG_CABINET_PLASTER,
  FLAG_CABINET_VIAL,
  FLAG_CRUMBS,
  FLAG_DYNAMIC_SHADOWS,
  FLAG_MANUAL_PAGES,
  FLAG_MINIMAP,
  FLAG_PROGRESS_SAVE,
  FLAG_READOUTS,
  FLAG_REDRAW,
  FLAG_STATIC_SHADOWS,
  FLAG_TERRAIN_RESET,
  FLAG_TERRAIN_SYNC,
  loadEngine,
} from './engine.js';
import { createAudioPlayer } from './audio.js';
import { composeTrs, createFallbackTextures, loadGlb } from './glb.js';
import { createRenderer } from './scene-renderer.js';

const SCENE_ASSETS = [
  'models/environment-table.glb',
  'models/environment-tank.glb',
  'models/lamp.glb',
  'models/console.glb',
  'models/props-loupe.glb',
  'models/props-manifold.glb',
  'models/minimap.glb',
  'models/manual.glb',
];

function slotNames(prefix, count) {
  return Array.from({ length: count }, (_, i) => `${prefix}${i}`);
}

const NODE_NAMES = [
  'LoupeMount', 'LoupeArmOuter', 'LoupeArmStage1', 'LoupeArmStage2', 'LoupeArmStage3', 'LoupeArmStage4', 'LoupeArmStage5', 'LoupeRing', 'LoupeLens', 'LoupeArmInner',
  'CounterMinTens', 'CounterMinOnes', 'CounterRateTens', 'CounterRateOnes',
  'KnobRateDown', 'KnobRateUp',
  'ButtonPause', 'ButtonNuke', 'ButtonCabinet', 'ButtonFastForward', 'ButtonRestart', 'ButtonAudio',
  'Ampoule1', 'Ampoule2', 'Ampoule3', 'Ampoule4', 'Ampoule5', 'Ampoule6', 'Ampoule7', 'Ampoule8',
  'AmpouleInsert1', 'AmpouleInsert2', 'AmpouleInsert3', 'AmpouleInsert4', 'AmpouleInsert5', 'AmpouleInsert6', 'AmpouleInsert7', 'AmpouleInsert8',
  'SlotBulb1', 'SlotBulb2', 'SlotBulb3', 'SlotBulb4', 'SlotBulb5', 'SlotBulb6', 'SlotBulb7', 'SlotBulb8',
  'CabinetLadder',
  'SourceVialBlood', 'SourceVialMeniscus', 'SourceVialNeedle',
  ...slotNames('SourceVialBubble', 12),
  ...slotNames('SourceVialRipple', 3),
  ...slotNames('SpawnerClamp', 4),
  ...slotNames('SpawnerStem', 4),
  ...slotNames('SpawnerBody', 4),
  ...slotNames('SpawnerGlass', 4),
  ...slotNames('SpawnerBlood', 4),
  ...slotNames('SpawnerMeniscus', 4),
  ...slotNames('SpawnerDrop', 4),
  ...slotNames('SpawnerBubble', 16),
  ...slotNames('ExitVialGlass', 4),
  ...slotNames('ExitVialCollar', 4),
  ...slotNames('ExitVialFill', 4),
  ...slotNames('ExitVialMeniscus', 4),
  ...slotNames('ExitVialRipple', 8),
  ...slotNames('ExitVialBubble', 20),
  ...slotNames('TrapPins', 8),
  ...slotNames('TrapBurnerFrame', 8),
  ...slotNames('TrapBurnerCoils', 8),
  ...slotNames('TrapPressFrame', 6),
  ...slotNames('TrapPressHammer', 6),
  ...slotNames('TrapTroughLeft', 8),
  ...slotNames('TrapTroughMid', 8),
  ...slotNames('TrapTroughRight', 8),
  ...slotNames('TrapTroughLiquid', 8),
  'MinimapScreen', 'MinimapScrollLeft', 'MinimapScrollRight',
  'ManualBody', 'ManualPageLeft', 'ManualPageRight', 'ManualFlipLeafFront', 'ManualFlipLeafBack',
  'ManualKeyPrev', 'ManualKeyClose', 'ManualKeyNext',
];

const KEY_MAP = {
  ArrowLeft: 1, a: 1, A: 1,
  ArrowRight: 2, d: 2, D: 2,
  ArrowUp: 3, w: 3, W: 3,
  ArrowDown: 4, s: 4, S: 4,
  r: 5, R: 5,
  c: 6, C: 6, Tab: 6,
  Escape: 7,
  Enter: 8,
  1: 11, 2: 12, 3: 13, 4: 14, 5: 15, 6: 16, 7: 17, 8: 18,
  '-': 20, _: 20,
  '=': 21, '+': 21,
  '[': 22, ']': 23,
  p: 24, P: 24, ' ': 24,
  n: 25, N: 25,
  f: 26, F: 26,
  m: 27, M: 27,
  Backspace: 28,
  l: 29, L: 29,
  q: 30, Q: 30,
  e: 31, E: 31,
  h: 32, H: 32,
};

const MAX_DPR = 1.5;
const STORAGE_KEY = 'droplets.progress.v1';
const ATLAS_COLS = 12;
const ATLAS_ROWS = 10;
const CELL_W = 160;
const CELL_H = 64;
const READOUT_W = 256;
const READOUT_H = 128;
const MANUAL_PAGE_COUNT = 8;

async function loadManualTextures(gl) {
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
  const maxAniso = anisoExt ? Math.min(4, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
  return Promise.all(Array.from({ length: MANUAL_PAGE_COUNT }, async (_, i) => {
    const res = await fetch(`textures/manual/page-${i + 1}.jpg`);
    if (!res.ok) throw new Error(`Loading textures/manual/page-${i + 1}.jpg failed with status ${res.status}.`);
    const bitmap = await createImageBitmap(await res.blob());
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const levels = 1 + Math.floor(Math.log2(Math.max(bitmap.width, bitmap.height)));
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.SRGB8_ALPHA8, bitmap.width, bitmap.height);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (anisoExt) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    gl.bindTexture(gl.TEXTURE_2D, null);
    bitmap.close();
    return tex;
  }));
}

function createManualDisplay(pageSlots, textures) {
  for (let s = 0; s < pageSlots.length; s++) {
    const parts = pageSlots[s];
    if (!parts) continue;
    for (let k = 0; k < parts.length; k++) {
      parts[k].material.baseColor = [0.76, 0.74, 0.70, 1.0];
      parts[k].material.roughness = 0.92;
    }
  }
  let lastPacked = -1;
  return {
    apply(packed) {
      if (packed === lastPacked) return;
      lastPacked = packed;
      for (let s = 0; s < 4; s++) {
        const idx = (packed >>> (s * 8)) & 0xff;
        const tex = textures[idx];
        const parts = pageSlots[s];
        if (!tex || !parts) continue;
        for (let k = 0; k < parts.length; k++) parts[k].material.baseMap = tex;
      }
    },
  };
}

function createMinimapDisplay(gl, partsList, width, height) {
  if (!partsList || partsList.length === 0) return { upload() {} };
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  for (const part of partsList) {
    part.material.baseMap = tex;
    part.material.emissiveMap = tex;
    part.material.emissive = [0.56, 0.52, 0.45];
  }
  return {
    upload(rgba) {
      if (!rgba) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      gl.bindTexture(gl.TEXTURE_2D, null);
    },
  };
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
    set(text, tone) {
      if (text === lastText && tone === lastTone) return;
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
      ctx.fillStyle = tone === 1 ? '#f5e29e' : tone === 2 ? '#e58864' : '#d9c9a3';
      ctx.font = `700 ${text.length > 3 ? 78 : text.length === 3 ? 84 : 94}px "DejaVu Sans Condensed", "Liberation Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, READOUT_W * 0.5, READOUT_H * 0.53);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
      gl.bindTexture(gl.TEXTURE_2D, null);
    },
  };
}

function createLabelAtlas(gl, engine) {
  const canvas2d = document.createElement('canvas');
  canvas2d.width = ATLAS_COLS * CELL_W;
  canvas2d.height = ATLAS_ROWS * CELL_H;
  const ctx = canvas2d.getContext('2d');
  ctx.clearRect(0, 0, canvas2d.width, canvas2d.height);
  ctx.fillStyle = 'rgba(18, 10, 5, 0.96)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < engine.cabinetCount; i++) {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const x0 = col * CELL_W;
    const y0 = row * CELL_H;
    const cx = x0 + CELL_W * 0.5;
    const parts = engine.drawerLabel(i).split('\n');
    if (parts.length > 1) {
      ctx.font = '700 17px Georgia, "Times New Roman", serif';
      ctx.fillText(parts[0], cx, y0 + 18);
      ctx.font = `700 ${parts[1].length > 14 ? 15 : parts[1].length > 11 ? 18 : 22}px Georgia, "Times New Roman", serif`;
      ctx.fillText(parts[1], cx, y0 + 44, CELL_W - 14);
    } else {
      ctx.font = '700 30px Georgia, "Times New Roman", serif';
      ctx.fillText(parts[0], cx, y0 + 34);
    }
  }

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const levels = 1 + Math.floor(Math.log2(Math.max(canvas2d.width, canvas2d.height)));
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl.SRGB8_ALPHA8, canvas2d.width, canvas2d.height);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
  if (anisoExt) {
    gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

function readStoredProgress() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return '';
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw);
      return Object.entries(parsed).map(([k, v]) => `${k}:${v}`).join(',');
    }
    return raw;
  } catch {
    return '';
  }
}

function writeStoredProgress(spec) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, spec);
  } catch {
  }
}

async function run() {
  const canvas = document.getElementById('view');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This browser offers no WebGL2. Open the game in a current Chrome, Firefox, or Safari.');

  const params = new URLSearchParams(window.location.search);
  const rawLevel = Number(params.get('level') ?? 1);
  const initialLevel = Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) - 1 : 0;
  const startCabinet = params.get('view') === 'cabinet';
  const startManual = params.get('view') === 'manual';
  const warmup = Math.max(0, Number(params.get('warmup') ?? 0) || 0);
  const wantIntro = params.get('intro') === '1'
    || (params.get('intro') !== '0' && !params.has('level') && !params.has('view') && !params.has('warmup'));

  const introEl = document.getElementById('intro');
  const introControls = document.getElementById('intro-controls');
  const introMuteBtn = document.getElementById('intro-mute');
  const introMuteLabel = introMuteBtn?.querySelector('span');
  const introSkipBtn = document.getElementById('intro-skip');
  let introActive = false;
  let introDismissed = false;
  let onIntroGesture = null;
  function syncIntroMute() {
    if (!introEl || !introMuteBtn) return;
    const muted = introEl.muted;
    introMuteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    if (introMuteLabel) introMuteLabel.textContent = muted ? 'Unmute' : 'Mute';
  }
  function toggleIntroMute() {
    if (!introEl) return;
    if (onIntroGesture) onIntroGesture();
    introEl.muted = !introEl.muted;
    if (!introEl.muted) introEl.play().catch(() => {});
    syncIntroMute();
  }
  function dismissIntro() {
    if (introDismissed) return;
    introDismissed = true;
    introActive = false;
    if (onIntroGesture) onIntroGesture();
    if (introControls) {
      introControls.classList.add('done');
      introControls.addEventListener('transitionend', () => introControls.remove(), { once: true });
      setTimeout(() => introControls.remove(), 550);
    }
    if (!introEl) return;
    introEl.pause();
    introEl.classList.add('done');
    introEl.addEventListener('transitionend', () => introEl.remove(), { once: true });
    setTimeout(() => introEl.remove(), 550);
  }
  if (wantIntro && introEl) {
    introActive = true;
    introEl.src = 'intro.mp4';
    introEl.hidden = false;
    if (introControls) introControls.hidden = false;
    introEl.addEventListener('ended', dismissIntro, { once: true });
    introEl.addEventListener('error', dismissIntro, { once: true });
    introEl.addEventListener('volumechange', syncIntroMute);
    introEl.addEventListener('click', () => {
      if (onIntroGesture) onIntroGesture();
      if (introEl.muted) {
        introEl.muted = false;
        introEl.play().catch(() => {});
        syncIntroMute();
        return;
      }
      dismissIntro();
    });
    introMuteBtn?.addEventListener('click', e => {
      e.stopPropagation();
      toggleIntroMute();
    });
    introSkipBtn?.addEventListener('click', e => {
      e.stopPropagation();
      dismissIntro();
    });
    syncIntroMute();
    introEl.play().then(syncIntroMute).catch(() => {
      if (introDismissed) return;
      introEl.muted = true;
      syncIntroMute();
      introEl.play().catch(() => dismissIntro());
    });
  } else {
    introEl?.remove();
    introControls?.remove();
  }

  const fallbacks = createFallbackTextures(gl);
  const [sceneLoaded, sourceParts, spawnerParts, vialParts, cabinetParts, drawerParts, trapPinsParts, trapBurnerParts, trapPressParts, trapTroughParts, manualTextures] = await Promise.all([
    Promise.all(SCENE_ASSETS.map(url => loadGlb(gl, url, fallbacks))),
    loadGlb(gl, 'models/props-source.glb', fallbacks),
    loadGlb(gl, 'models/props-spawner.glb', fallbacks),
    loadGlb(gl, 'models/props-vial.glb', fallbacks),
    loadGlb(gl, 'models/cabinet.glb', fallbacks),
    loadGlb(gl, 'models/cabinet-drawer.glb', fallbacks),
    loadGlb(gl, 'models/traps-pins.glb', fallbacks),
    loadGlb(gl, 'models/traps-burner.glb', fallbacks),
    loadGlb(gl, 'models/traps-press.glb', fallbacks),
    loadGlb(gl, 'models/traps-trough.glb', fallbacks),
    loadManualTextures(gl),
  ]);

  function cloneSlots(templateParts, matchName, prefix, count, cloneMaterial, startHidden) {
    const out = [];
    const matched = templateParts.filter(p => p.name === matchName);
    for (let i = 0; i < count; i++) {
      for (const src of matched) {
        const mat = cloneMaterial ? { ...src.material, emissive: src.material.emissive.slice(), baseEmissive: src.material.emissive.slice() } : src.material;
        out.push({
          ...src,
          name: `${prefix}${i}`,
          model: new Float32Array(src.model),
          restTranslation: src.restTranslation.slice(),
          restRotation: src.restRotation.slice(),
          restScale: src.restScale.slice(),
          localMin: src.localMin.slice(),
          localMax: src.localMax.slice(),
          localCenter: src.localCenter.slice(),
          material: mat,
          hidden: startHidden,
        });
      }
    }
    return out;
  }

  const fluidParts = [
    ...sourceParts.filter(p => p.name !== 'SourceVialBubble' && p.name !== 'SourceVialRipple'),
    ...cloneSlots(sourceParts, 'SourceVialBubble', 'SourceVialBubble', 12, false, false),
    ...cloneSlots(sourceParts, 'SourceVialRipple', 'SourceVialRipple', 3, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerClamp', 'SpawnerClamp', 4, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerStem', 'SpawnerStem', 4, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerBody', 'SpawnerBody', 4, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerGlass', 'SpawnerGlass', 4, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerBlood', 'SpawnerBlood', 4, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerMeniscus', 'SpawnerMeniscus', 4, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerDrop', 'SpawnerDrop', 4, false, true),
    ...cloneSlots(spawnerParts, 'SpawnerBubble', 'SpawnerBubble', 16, false, true),
    ...cloneSlots(vialParts, 'ExitVialGlass', 'ExitVialGlass', 4, false, true),
    ...cloneSlots(vialParts, 'ExitVialCollar', 'ExitVialCollar', 4, false, true),
    ...cloneSlots(vialParts, 'ExitVialFill', 'ExitVialFill', 4, false, true),
    ...cloneSlots(vialParts, 'ExitVialMeniscus', 'ExitVialMeniscus', 4, false, true),
    ...cloneSlots(vialParts, 'ExitVialRipple', 'ExitVialRipple', 8, false, true),
    ...cloneSlots(vialParts, 'ExitVialBubble', 'ExitVialBubble', 20, false, true),
  ];

  const trapParts = [
    ...cloneSlots(trapPinsParts, 'TrapPins', 'TrapPins', 8, false, true),
    ...cloneSlots(trapBurnerParts, 'TrapBurnerFrame', 'TrapBurnerFrame', 8, false, true),
    ...cloneSlots(trapBurnerParts, 'TrapBurnerCoils', 'TrapBurnerCoils', 8, true, true),
    ...cloneSlots(trapPressParts, 'TrapPressFrame', 'TrapPressFrame', 6, false, true),
    ...cloneSlots(trapPressParts, 'TrapPressHammer', 'TrapPressHammer', 6, false, true),
    ...cloneSlots(trapTroughParts, 'TrapTroughLeft', 'TrapTroughLeft', 8, false, true),
    ...cloneSlots(trapTroughParts, 'TrapTroughMid', 'TrapTroughMid', 8, false, true),
    ...cloneSlots(trapTroughParts, 'TrapTroughRight', 'TrapTroughRight', 8, false, true),
    ...cloneSlots(trapTroughParts, 'TrapTroughLiquid', 'TrapTroughLiquid', 8, false, true),
  ];

  const engine = await loadEngine(gl, drawerParts, { initialLevel, startCabinet, startManual, warmup });
  for (const part of cabinetParts) {
    part.restTranslation[2] += engine.cabinetShiftZ;
    composeTrs(part.restTranslation, part.restRotation, part.restScale, part.model);
  }

  const parts = [...sceneLoaded.flat(), ...fluidParts, ...cabinetParts, ...trapParts];
  const byName = new Map();
  for (const part of parts) {
    const list = byName.get(part.name) ?? [];
    list.push(part);
    byName.set(part.name, list);
  }

  const nodePartLists = NODE_NAMES.map((name, id) => {
    const list = byName.get(name) ?? [];
    if (list.length > 0) {
      const lo = list[0].localMin.slice();
      const hi = list[0].localMax.slice();
      for (let k = 1; k < list.length; k++) {
        for (let a = 0; a < 3; a++) {
          if (list[k].localMin[a] < lo[a]) lo[a] = list[k].localMin[a];
          if (list[k].localMax[a] > hi[a]) hi[a] = list[k].localMax[a];
        }
      }
      engine.registerNode(id, { ...list[0], localMin: lo, localMax: hi });
    }
    return list;
  });
  const slotBulbLists = Array.from({ length: 8 }, (_, i) => {
    const list = byName.get(`SlotBulb${i + 1}`) ?? [];
    if (list.length > 0) engine.registerSlotBulbX(i + 1, list[0].restTranslation[0]);
    return list;
  });
  const burnerCoilLists = Array.from({ length: 8 }, (_, i) => byName.get(`TrapBurnerCoils${i}`) ?? []);
  const sconceBulbs = byName.get('CabinetSconceBulb') ?? [];

  engine.loadProgress(readStoredProgress());
  const queryCompleted = params.get('completed');
  if (queryCompleted) engine.loadProgress(queryCompleted);
  engine.setLabelAtlas(createLabelAtlas(gl, engine));

  const readouts = [
    createReadoutDisplay(gl, byName.get('ReadoutOut')),
    createReadoutDisplay(gl, byName.get('ReadoutIn')),
    createReadoutDisplay(gl, byName.get('ReadoutTime')),
  ];
  const minimapDisplay = createMinimapDisplay(gl, byName.get('MinimapScreen'), engine.minimapWidth, engine.minimapHeight);
  const manualDisplay = createManualDisplay(
    [
      byName.get('ManualPageLeft'),
      byName.get('ManualPageRight'),
      byName.get('ManualFlipLeafFront'),
      byName.get('ManualFlipLeafBack'),
    ],
    manualTextures,
  );
  manualDisplay.apply(engine.manualPages());

  const audio = createAudioPlayer();
  onIntroGesture = () => audio.unlock();
  const draw = createRenderer(gl, parts, engine.terrain, engine.droplets, engine.cabinetPass);

  function toNdc(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return [((clientX - rect.left) / w) * 2 - 1, 1 - ((clientY - rect.top) / h) * 2];
  }

  let capturedPointer = null;
  canvas.addEventListener('pointerdown', e => {
    audio.unlock();
    capturedPointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    const [nx, ny] = toNdc(e.clientX, e.clientY);
    engine.pointerDown(e.clientX, e.clientY, nx, ny, e.shiftKey || e.button === 1 || e.button === 2);
  });
  canvas.addEventListener('pointermove', e => {
    if (capturedPointer !== null && e.pointerId !== capturedPointer) return;
    const [nx, ny] = toNdc(e.clientX, e.clientY);
    engine.pointerMove(e.clientX, e.clientY, nx, ny);
  });
  canvas.addEventListener('pointerup', e => {
    if (capturedPointer !== e.pointerId) return;
    capturedPointer = null;
    const [nx, ny] = toNdc(e.clientX, e.clientY);
    engine.pointerUp(nx, ny, e.button === 0);
  });
  canvas.addEventListener('pointercancel', e => {
    if (capturedPointer !== e.pointerId) return;
    capturedPointer = null;
    engine.pointerCancel();
  });
  canvas.addEventListener('pointerleave', () => engine.pointerLeave());
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const [nx, ny] = toNdc(e.clientX, e.clientY);
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
    const pinch = e.ctrlKey ? 3.5 : 1;
    engine.wheel(e.deltaY * unit * pinch, nx, ny);
  }, { passive: false });

  window.addEventListener('keydown', e => {
    if (introActive) {
      audio.unlock();
      e.preventDefault();
      if ((e.key === 'm' || e.key === 'M') && introEl) {
        toggleIntroMute();
        return;
      }
      dismissIntro();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = KEY_MAP[e.key];
    if (!code) return;
    audio.unlock();
    if (e.key === 'Tab') e.preventDefault();
    engine.key(code, true);
  });
  window.addEventListener('keyup', e => {
    const code = KEY_MAP[e.key];
    if (code) engine.key(code, false);
  });
  window.addEventListener('blur', () => {
    capturedPointer = null;
    engine.blur();
  });

  window.__droplets = {
    get state() { return engine.debugState(); },
    get audio() { return audio.stats(); },
    setCabinetView: active => engine.setCabinetView(active),
    setManualView: active => engine.setManualView(active),
    flipManual: dir => engine.flipManual(dir),
    focusBay: bay => engine.focusBay(bay),
    resetCamera: () => engine.resetCamera(),
    openDrawer: n => engine.openDrawer(n),
    markCompleted: (n, r) => engine.markCompleted(n, r),
  };

  let last = performance.now();
  let lastSconce = -1;
  let lastMuted = null;
  let lastCursor = -1;
  let revealed = false;

  function hideLoader() {
    const loader = document.getElementById('loader');
    if (!loader || loader.classList.contains('done')) return;
    loader.classList.add('done');
    loader.addEventListener('transitionend', () => loader.remove(), { once: true });
    setTimeout(() => loader.remove(), 450);
  }

  function frame(now) {
    const rawDt = (now - last) * 0.001;
    last = now;

    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    let resized = false;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      resized = true;
    }

    if (introActive && revealed && !resized) {
      requestAnimationFrame(frame);
      return;
    }

    const dt = introActive ? 0 : rawDt;
    const flags = engine.step(dt, width / height);
    const muted = engine.audioMuted();
    if (muted !== lastMuted) {
      lastMuted = muted;
      audio.setMuted(muted);
    }
    if (flags & FLAG_AUDIO) {
      const ev = engine.drainAudioEvents();
      audio.playEvents(ev.data, ev.count);
    }
    if (flags & FLAG_TERRAIN_RESET) engine.resetTerrain();
    else if (flags & FLAG_TERRAIN_SYNC) engine.syncTerrain();
    if (flags & FLAG_CRUMBS) engine.syncCrumbs();
    if (flags & FLAG_READOUTS) {
      for (let i = 0; i < 3; i++) {
        const r = engine.readout(i);
        readouts[i].set(r.text, r.tone);
      }
    }
    if (flags & FLAG_MINIMAP) {
      minimapDisplay.upload(engine.readMinimapRgba());
    }
    if (flags & FLAG_MANUAL_PAGES) {
      manualDisplay.apply(engine.manualPages());
    }
    engine.syncCabinetInstances(flags);
    if (flags & FLAG_PROGRESS_SAVE) writeStoredProgress(engine.saveProgress());
    if (flags & FLAG_STATIC_SHADOWS) draw.invalidateStaticShadows();
    if (flags & FLAG_DYNAMIC_SHADOWS) draw.invalidateDynamicShadows();

    if (resized || (flags & FLAG_REDRAW)) {
      engine.updatePoses();
      const { models, hidden, bulbEmissive } = engine.readNodes();
      for (let id = 0; id < nodePartLists.length; id++) {
        const list = nodePartLists[id];
        if (list.length === 0) continue;
        const mOff = id * 16;
        const isHidden = hidden[id] !== 0;
        for (let k = 0; k < list.length; k++) {
          list[k].model.set(models.subarray(mOff, mOff + 16));
          list[k].hidden = isHidden;
        }
      }
      for (let i = 0; i < 8; i++) {
        const strength = bulbEmissive[i];
        const bulbs = slotBulbLists[i];
        for (let k = 0; k < bulbs.length; k++) {
          bulbs[k].material.emissive[0] = strength;
          bulbs[k].material.emissive[1] = strength * 0.72;
          bulbs[k].material.emissive[2] = strength * 0.34;
        }
      }
      for (let i = 0; i < 8; i++) {
        const gain = bulbEmissive[8 + i];
        const coils = burnerCoilLists[i];
        for (let k = 0; k < coils.length; k++) {
          const base = coils[k].material.baseEmissive;
          coils[k].material.emissive[0] = base[0] * gain;
          coils[k].material.emissive[1] = base[1] * gain;
          coils[k].material.emissive[2] = base[2] * gain;
        }
      }
      const { camera, lighting, sconcePower, cursorHint } = engine.readFrameUniforms();
      if (cursorHint !== lastCursor) {
        lastCursor = cursorHint;
        canvas.style.cursor = cursorHint === 3 ? 'none' : cursorHint === 2 ? 'grabbing' : cursorHint === 1 ? 'pointer' : '';
      }
      if (Math.abs(sconcePower - lastSconce) > 0.01) {
        lastSconce = sconcePower;
        for (let k = 0; k < sconceBulbs.length; k++) {
          sconceBulbs[k].material.emissive[0] = sconcePower;
          sconceBulbs[k].material.emissive[1] = sconcePower * 0.72;
          sconceBulbs[k].material.emissive[2] = sconcePower * 0.34;
        }
      }
      draw(camera, lighting);
      if (!revealed) {
        revealed = true;
        hideLoader();
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

run().catch(err => {
  document.getElementById('loader')?.remove();
  const intro = document.getElementById('intro');
  if (intro) {
    intro.pause();
    intro.remove();
  }
  document.getElementById('intro-controls')?.remove();
  const problem = document.getElementById('problem');
  if (problem) {
    problem.textContent = err instanceof Error ? err.message : String(err);
    problem.hidden = false;
  }
  console.error(err);
});
