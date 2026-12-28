import { composeTrs } from './glb.js';

export const CABINET_SHIFT_Z = -36.0;
export const CABINET_COUNT = 120;

const ATLAS_COLS = 12;
const ATLAS_ROWS = 10;
const CELL_W = 160;
const CELL_H = 64;
const INST_STRIDE_FLOATS = 8;
const LADDER_DODGE_RADIUS = 5.2;
const LADDER_CLEAR_DIST = 6.2;
const STORAGE_KEY = 'droplets.progress.v1';
const ROMAN = ['I', 'II', 'III', 'IV'];
const LEVEL_TITLES = [
  'JUST DIG!',
  'ONLY FLOATERS',
];

function drawPartInstanced(gl, part, count) {
  if (count <= 0) return;
  gl.bindVertexArray(part.vao);
  if (part.indexType) gl.drawElementsInstanced(gl.TRIANGLES, part.count, part.indexType, 0, count);
  else gl.drawArraysInstanced(gl.TRIANGLES, 0, part.count, count);
}

function attachInstanceBuffer(gl, part, maxCount) {
  const data = new Float32Array(maxCount * INST_STRIDE_FLOATS);
  const vbo = gl.createBuffer();
  gl.bindVertexArray(part.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  const stride = INST_STRIDE_FLOATS * 4;
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 0);
  gl.vertexAttribDivisor(4, 1);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, 16);
  gl.vertexAttribDivisor(5, 1);
  gl.bindVertexArray(null);
  return { part, data, vbo, count: 0, dirty: true };
}

function uploadBatch(gl, batch) {
  if (!batch.dirty || batch.count <= 0) {
    batch.dirty = false;
    return;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, batch.vbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data.subarray(0, batch.count * INST_STRIDE_FLOATS));
  batch.dirty = false;
}

function createLabelAtlas(gl, drawers) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * CELL_W;
  canvas.height = ATLAS_ROWS * CELL_H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < drawers.length; i++) {
    const d = drawers[i];
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const x0 = col * CELL_W;
    const y0 = row * CELL_H;
    const cx = x0 + CELL_W * 0.5;
    const tier = ROMAN[d.bay - 1] ?? 'I';
    const localNum = String(((d.index - 1) % 30) + 1).padStart(2, '0');
    const title = LEVEL_TITLES[i] ?? null;

    ctx.fillStyle = 'rgba(18, 10, 5, 0.96)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (title) {
      ctx.font = '700 17px Georgia, "Times New Roman", serif';
      ctx.fillText(`${tier} · ${localNum}`, cx, y0 + 18);
      ctx.font = `700 ${title.length > 11 ? 18 : 22}px Georgia, "Times New Roman", serif`;
      ctx.fillText(title, cx, y0 + 44);
    } else {
      ctx.font = '700 30px Georgia, "Times New Roman", serif';
      ctx.fillText(`${tier} · ${localNum}`, cx, y0 + 34);
    }
  }

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const levels = 1 + Math.floor(Math.log2(Math.max(canvas.width, canvas.height)));
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl.SRGB8_ALPHA8, canvas.width, canvas.height);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
  if (anisoExt) {
    gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

function createStudioRoom(gl, wallZ, floorY) {
  const verts = [];
  const pushQuad = (a, b, c, d, n, surf) => {
    for (const p of [a, b, c, a, c, d]) {
      verts.push(p[0], p[1], p[2], n[0], n[1], n[2], surf);
    }
  };
  pushQuad([-95, floorY - 0.5, wallZ], [95, floorY - 0.5, wallZ], [95, 42, wallZ], [-95, 42, wallZ], [0, 0, 1], 0);
  pushQuad([-95, floorY, 45], [95, floorY, 45], [95, floorY, wallZ - 0.2], [-95, floorY, wallZ - 0.2], [0, 1, 0], 1);
  pushQuad([-95, floorY, wallZ + 0.14], [95, floorY, wallZ + 0.14], [95, floorY + 1.45, wallZ + 0.14], [-95, floorY + 1.45, wallZ + 0.14], [0, 0, 1], 1);
  pushQuad([-95, floorY + 1.45, wallZ + 0.14], [95, floorY + 1.45, wallZ + 0.14], [95, floorY + 1.45, wallZ], [-95, floorY + 1.45, wallZ], [0, 1, 0], 1);

  const arr = new Float32Array(verts);
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
  gl.bindVertexArray(null);
  return { vao, count: arr.length / 7 };
}

function loadSavedProgress(querySpec) {
  const map = new Map();
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      for (const [k, v] of Object.entries(parsed)) {
        const idx = Number(k);
        const ratio = Number(v);
        if (idx >= 1 && idx <= CABINET_COUNT && Number.isFinite(ratio) && ratio > 0) {
          map.set(idx, Math.max(0.25, Math.min(1.0, ratio)));
        }
      }
    }
  } catch {
  }
  if (querySpec) {
    for (const token of querySpec.split(',')) {
      const [idStr, ratioStr] = token.split(':');
      const idx = Number(idStr);
      const ratio = ratioStr !== undefined ? Number(ratioStr) : 1.0;
      if (idx >= 1 && idx <= CABINET_COUNT && Number.isFinite(ratio) && ratio > 0) {
        map.set(idx, Math.max(0.25, Math.min(1.0, ratio)));
      }
    }
  }
  return map;
}

function saveProgress(map) {
  try {
    const obj = {};
    for (const [k, v] of map.entries()) obj[k] = Number(v.toFixed(3));
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
  }
}

function hitAabb(ray, lo, hi) {
  const [p0, p1] = ray;
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const dz = p1[2] - p0[2];
  const d = [dx, dy, dz];
  let tMin = 0;
  let tMax = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      if (p0[i] < lo[i] || p0[i] > hi[i]) return null;
    } else {
      const inv = 1 / d[i];
      let t0 = (lo[i] - p0[i]) * inv;
      let t1 = (hi[i] - p0[i]) * inv;
      if (t0 > t1) [t0, t1] = [t1, t0];
      tMin = Math.max(tMin, t0);
      tMax = Math.min(tMax, t1);
      if (tMin > tMax) return null;
    }
  }
  return tMin;
}

export function createCabinet(gl, layout, drawerParts, cabinetParts, queryCompleted = null) {
  for (const part of cabinetParts) {
    part.restTranslation[2] += CABINET_SHIFT_Z;
    composeTrs(part.restTranslation, part.restRotation, part.restScale, part.model);
  }

  const byName = new Map();
  for (const part of drawerParts) {
    if (!byName.has(part.name)) byName.set(part.name, part);
  }

  const bodyPart = byName.get('DrawerBody');
  const glassPart = byName.get('DrawerGlass');
  const vialPart = byName.get('DrawerVialFill');
  const bulbPart = byName.get('DrawerBulb');
  if (!bodyPart || !glassPart || !vialPart || !bulbPart) {
    throw new Error('Cabinet drawer GLB misses required modular parts.');
  }

  bulbPart.material.emissive = [0.004, 0.0027, 0.0010];
  vialPart.material.baseColor = [0.24, 0.004, 0.008, 1.0];
  vialPart.material.emissive = [0.16, 0.003, 0.006];
  vialPart.material.emissiveMap = bulbPart.material.emissiveMap;

  const drawers = layout.drawers.map(d => ({
    index: d.index,
    bay: d.bay,
    col: d.col,
    row: d.row,
    plasterVariant: d.plasterVariant,
    x: d.pos[0],
    y: d.pos[2],
    z: -d.pos[1] + CABINET_SHIFT_Z,
  }));

  const vialOff = [
    layout.drawerVialFillOffset[0],
    layout.drawerVialFillOffset[2],
    -layout.drawerVialFillOffset[1],
  ];
  const bulbOff = [
    layout.drawerBulbOffset[0],
    layout.drawerBulbOffset[2],
    -layout.drawerBulbOffset[1],
  ];

  const frontZ = -layout.bounds.frontY + CABINET_SHIFT_Z;
  const wallZ = -layout.bounds.wallY + CABINET_SHIFT_Z;
  const floorY = layout.bounds.floorZ;
  const slideDist = layout.drawerSlide;
  const drawerW = layout.drawerSize[0];
  const drawerH = layout.drawerSize[1];
  const halfW = drawerW * 0.5;
  const halfH = drawerH * 0.5;
  const labelRect = new Float32Array(layout.drawerLabelUv);
  const labelAtlas = createLabelAtlas(gl, drawers);
  const studioRoom = createStudioRoom(gl, wallZ - 0.06, floorY);

  const bodyBatch = attachInstanceBuffer(gl, bodyPart, CABINET_COUNT);
  bodyBatch.count = CABINET_COUNT;
  const glassBatch = attachInstanceBuffer(gl, glassPart, CABINET_COUNT);
  glassBatch.count = CABINET_COUNT;
  const bulbBatch = attachInstanceBuffer(gl, bulbPart, CABINET_COUNT);
  bulbBatch.count = CABINET_COUNT;
  const vialBatch = attachInstanceBuffer(gl, vialPart, CABINET_COUNT);

  const variantBuckets = Array.from({ length: 12 }, () => []);
  for (let i = 0; i < drawers.length; i++) {
    const v = Math.max(0, Math.min(11, drawers[i].plasterVariant - 1));
    variantBuckets[v].push(i);
  }
  const plasterBatches = variantBuckets.map((indices, v) => {
    const part = byName.get(`DrawerPlaster${v + 1}`);
    const batch = attachInstanceBuffer(gl, part, indices.length);
    batch.count = indices.length;
    batch.drawerIndices = indices;
    return batch;
  });

  const ladderParts = cabinetParts.filter(p => p.name === 'CabinetLadder');
  const sconceBulbs = cabinetParts.filter(p => p.name === 'CabinetSconceBulb');
  const ladderMinX = layout.ladder.minX;
  const ladderMaxX = layout.ladder.maxX;
  const ladderRestX = layout.ladder.restX;

  const completed = loadSavedProgress(queryCompleted);
  const slides = new Float32Array(CABINET_COUNT);
  const glows = new Float32Array(CABINET_COUNT);
  const drawerLights = {
    count: 0,
    positions: new Float32Array(4 * 3),
    colors: new Float32Array(4 * 3),
  };

  const state = {
    activeDrawer: 1,
    hoveredDrawer: 0,
    openDrawer: 0,
    hoverWorldX: null,
    ladderX: ladderRestX,
    ladderTargetX: ladderRestX,
    ladderVel: 0,
    sconcePower: -1,
    vialsDirty: true,
    initialized: false,
  };

  const bays = layout.bays.map(b => ({
    id: b.id,
    numeral: b.numeral,
    x0: b.x0,
    x1: b.x1,
    centerX: b.centerX,
  }));
  const rowCentersY = Array.from({ length: 10 }, (_, r) => drawers[r * 3].y);

  function writeDrawerInstance(batch, slot, x, y, z, scaleY, labelIdx, emissiveMult) {
    const o = slot * INST_STRIDE_FLOATS;
    batch.data[o] = x;
    batch.data[o + 1] = y;
    batch.data[o + 2] = z;
    batch.data[o + 3] = scaleY;
    batch.data[o + 4] = labelIdx;
    batch.data[o + 5] = emissiveMult;
    batch.data[o + 6] = 0;
    batch.data[o + 7] = 0;
    batch.dirty = true;
  }

  function computeLadderTarget() {
    const avoid = [];
    if (state.hoverWorldX !== null) avoid.push(state.hoverWorldX);
    if (state.openDrawer > 0) avoid.push(drawers[state.openDrawer - 1].x);
    if (avoid.length === 0) return state.ladderTargetX;

    const blocked = x => avoid.some(ax => Math.abs(x - ax) < LADDER_DODGE_RADIUS);
    if (!blocked(state.ladderTargetX)) return state.ladderTargetX;

    const candidates = [ladderMinX, ladderMaxX, -9.75, 0.0, 9.75];
    for (const ax of avoid) {
      const left = ax - LADDER_CLEAR_DIST;
      const right = ax + LADDER_CLEAR_DIST;
      if (left >= ladderMinX && left <= ladderMaxX) candidates.push(left);
      if (right >= ladderMinX && right <= ladderMaxX) candidates.push(right);
    }

    let best = null;
    let bestScore = Infinity;
    for (const c of candidates) {
      if (blocked(c)) continue;
      const dist = Math.abs(c - state.ladderX);
      const edgeBias = Math.abs(c) > 12 ? -0.8 : 0;
      const score = dist + edgeBias;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best !== null) return best;
    const primary = avoid[0];
    return primary >= 0 ? ladderMinX : ladderMaxX;
  }

  function setDrawerOpen(idx) {
    state.openDrawer = idx;
    if (idx > 0) state.ladderTargetX = computeLadderTarget();
  }

  function setActiveDrawer(idx) {
    state.activeDrawer = Math.max(1, Math.min(CABINET_COUNT, idx));
  }

  function markCompleted(idx, ratio) {
    if (idx < 1 || idx > CABINET_COUNT) return;
    const clamped = Math.max(0.25, Math.min(1.0, ratio));
    const prev = completed.get(idx) ?? 0;
    if (clamped > prev) {
      completed.set(idx, clamped);
      state.vialsDirty = true;
      saveProgress(completed);
    }
  }

  function hitFrontPlane(ray) {
    const [p0, p1] = ray;
    const dz = p1[2] - p0[2];
    if (Math.abs(dz) < 1e-6) return null;
    const t = (frontZ - p0[2]) / dz;
    if (t < 0 || t > 1) return null;
    return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
  }

  function pickDrawer(ray) {
    if (state.openDrawer > 0) {
      const d = drawers[state.openDrawer - 1];
      const dz = slides[state.openDrawer - 1] * slideDist;
      if (dz > 0.05) {
        const lo = [d.x - halfW, d.y - halfH, d.z - 1.3 + dz];
        const hi = [d.x + halfW, d.y + halfH, d.z + 1.75 + dz];
        if (hitAabb(ray, lo, hi) !== null) return state.openDrawer;
      }
    }
    const hit = hitFrontPlane(ray);
    if (!hit) return 0;
    const [wx, wy] = hit;
    let bayIdx = -1;
    for (let i = 0; i < bays.length; i++) {
      if (wx >= bays[i].x0 && wx <= bays[i].x1) {
        bayIdx = i;
        break;
      }
    }
    if (bayIdx < 0) return 0;
    const bay = bays[bayIdx];
    const col = Math.max(0, Math.min(2, Math.floor(((wx - bay.x0) / (bay.x1 - bay.x0)) * 3)));
    let bestRow = -1;
    let bestDy = halfH + 0.08;
    for (let r = 0; r < rowCentersY.length; r++) {
      const dy = Math.abs(wy - rowCentersY[r]);
      if (dy < bestDy) {
        bestDy = dy;
        bestRow = r;
      }
    }
    if (bestRow < 0) return 0;
    return bayIdx * 30 + bestRow * 3 + col + 1;
  }

  function pickBay(ray) {
    const hit = hitFrontPlane(ray);
    if (!hit) return 0;
    const [wx, wy] = hit;
    if (wy < 10.35 || wy > 11.65) return 0;
    for (let i = 0; i < bays.length; i++) {
      if (wx >= bays[i].x0 && wx <= bays[i].x1) return bays[i].id;
    }
    return 0;
  }

  function hitCabinetBounds(ray) {
    const hit = hitFrontPlane(ray);
    if (!hit) return false;
    return hit[0] >= -20.6 && hit[0] <= 20.6 && hit[1] >= floorY && hit[1] <= 12.6;
  }

  function setHover(ray, cabinetActive) {
    if (!cabinetActive || !ray) {
      const changed = state.hoveredDrawer !== 0 || state.hoverWorldX !== null;
      state.hoveredDrawer = 0;
      state.hoverWorldX = null;
      return changed;
    }
    const hit = hitFrontPlane(ray);
    const nextHoverX = hit && hit[0] >= -20.6 && hit[0] <= 20.6 && hit[1] >= floorY && hit[1] <= 12.6 ? hit[0] : null;
    const nextDrawer = pickDrawer(ray);
    const changed = nextDrawer !== state.hoveredDrawer || nextHoverX !== state.hoverWorldX;
    state.hoveredDrawer = nextDrawer;
    state.hoverWorldX = nextHoverX;
    if (nextHoverX !== null) {
      state.ladderTargetX = computeLadderTarget();
    }
    return changed;
  }

  const updateResult = { moving: false, shadowChanged: false, ladderMoved: false };

  function update(dt, cabinetFocus) {
    let moving = false;
    let shadowChanged = false;
    let ladderMoved = false;
    const slideBlend = Math.min(1, dt * 11);
    const glowBlend = Math.min(1, dt * 10);

    const targetSconce = 1.35 + cabinetFocus * 2.65;
    if (Math.abs(targetSconce - state.sconcePower) > 0.01) {
      state.sconcePower = targetSconce;
      for (const b of sconceBulbs) {
        b.material.emissive[0] = targetSconce;
        b.material.emissive[1] = targetSconce * 0.72;
        b.material.emissive[2] = targetSconce * 0.34;
      }
    }

    const ladderErr = state.ladderTargetX - state.ladderX;
    if (Math.abs(ladderErr) > 0.005 || Math.abs(state.ladderVel) > 0.005) {
      const stiffness = 62.0;
      const damping = 15.2;
      state.ladderVel += (ladderErr * stiffness - state.ladderVel * damping) * dt;
      state.ladderX += state.ladderVel * dt;
      if (state.ladderX < ladderMinX) {
        state.ladderX = ladderMinX;
        state.ladderVel = 0;
      } else if (state.ladderX > ladderMaxX) {
        state.ladderX = ladderMaxX;
        state.ladderVel = 0;
      }
      if (Math.abs(state.ladderTargetX - state.ladderX) < 0.006 && Math.abs(state.ladderVel) < 0.02) {
        state.ladderX = state.ladderTargetX;
        state.ladderVel = 0;
      } else {
        moving = true;
      }
      ladderMoved = true;
      const dx = state.ladderX - ladderRestX;
      for (const part of ladderParts) {
        composeTrs(
          [part.restTranslation[0] + dx, part.restTranslation[1], part.restTranslation[2]],
          part.restRotation,
          part.restScale,
          part.model,
        );
      }
    }

    let anySlideChanged = !state.initialized;
    let anyGlowChanged = !state.initialized;
    const showCabinetGlow = cabinetFocus > 0.02;

    for (let i = 0; i < CABINET_COUNT; i++) {
      const n = i + 1;
      const isOpen = state.openDrawer === n && cabinetFocus > 0.25;
      const isHovered = state.hoveredDrawer === n && cabinetFocus > 0.35;
      const isActive = state.activeDrawer === n;

      const slideTarget = isOpen ? 1 : 0;
      const prevSlide = slides[i];
      let nextSlide = prevSlide;
      if (prevSlide !== slideTarget) {
        const cand = prevSlide + (slideTarget - prevSlide) * slideBlend;
        if (Math.abs(cand - slideTarget) > 0.002) {
          nextSlide = cand;
          moving = true;
        } else {
          nextSlide = slideTarget;
        }
        slides[i] = nextSlide;
        anySlideChanged = true;
        shadowChanged = true;
      }

      const glowTarget = isOpen ? 1.25 : isHovered ? 0.95 : isActive ? (showCabinetGlow ? 0.78 : 0.42) : 0;
      const prevGlow = glows[i];
      let nextGlow = prevGlow;
      if (prevGlow !== glowTarget) {
        const cand = prevGlow + (glowTarget - prevGlow) * glowBlend;
        if (Math.abs(cand - glowTarget) > 0.002) {
          nextGlow = cand;
          moving = true;
        } else {
          nextGlow = glowTarget;
        }
        glows[i] = nextGlow;
        anyGlowChanged = true;
      }

      const d = drawers[i];
      const dz = nextSlide * slideDist;
      if (!state.initialized || nextSlide !== prevSlide) {
        writeDrawerInstance(bodyBatch, i, d.x, d.y, d.z + dz, 1.0, i, 1.0);
        writeDrawerInstance(glassBatch, i, d.x, d.y, d.z + dz, 1.0, -1.0, 0.0);
        if (completed.has(n)) state.vialsDirty = true;
      }
      if (!state.initialized || nextSlide !== prevSlide || nextGlow !== prevGlow) {
        const emMult = 1.0 + nextGlow * 2400.0;
        writeDrawerInstance(bulbBatch, i, d.x + bulbOff[0], d.y + bulbOff[1], d.z + bulbOff[2] + dz, 1.0, -1.0, emMult);
      }
    }

    if (anySlideChanged) {
      for (let v = 0; v < plasterBatches.length; v++) {
        const batch = plasterBatches[v];
        const list = batch.drawerIndices;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          const d = drawers[i];
          const dz = slides[i] * slideDist;
          writeDrawerInstance(batch, k, d.x, d.y, d.z + dz, 1.0, -1.0, 0.0);
        }
      }
    }

    if (state.vialsDirty) {
      state.vialsDirty = false;
      let count = 0;
      for (const [n, ratio] of completed.entries()) {
        const i = n - 1;
        const d = drawers[i];
        const dz = slides[i] * slideDist;
        writeDrawerInstance(vialBatch, count++, d.x + vialOff[0], d.y + vialOff[1], d.z + vialOff[2] + dz, ratio, -1.0, 1.0);
      }
      vialBatch.count = count;
    }

    if (anySlideChanged || anyGlowChanged) {
      let lightCount = 0;
      for (let i = 0; i < CABINET_COUNT && lightCount < 4; i++) {
        const g = glows[i];
        if (g <= 0.02) continue;
        const d = drawers[i];
        const dz = slides[i] * slideDist;
        const k = lightCount * 3;
        drawerLights.positions[k] = d.x + bulbOff[0];
        drawerLights.positions[k + 1] = d.y + bulbOff[1] - 0.14;
        drawerLights.positions[k + 2] = d.z + bulbOff[2] + dz + 0.18;
        drawerLights.colors[k] = g * 4.4;
        drawerLights.colors[k + 1] = g * 1.9;
        drawerLights.colors[k + 2] = g * 0.46;
        lightCount++;
      }
      drawerLights.count = lightCount;
    }

    state.initialized = true;
    updateResult.moving = moving;
    updateResult.shadowChanged = shadowChanged;
    updateResult.ladderMoved = ladderMoved;
    return updateResult;
  }

  function bindMaterial(glCtx, loc, m) {
    glCtx.activeTexture(glCtx.TEXTURE0);
    glCtx.bindTexture(glCtx.TEXTURE_2D, m.baseMap);
    glCtx.activeTexture(glCtx.TEXTURE1);
    glCtx.bindTexture(glCtx.TEXTURE_2D, m.mrMap);
    glCtx.activeTexture(glCtx.TEXTURE2);
    glCtx.bindTexture(glCtx.TEXTURE_2D, m.normalMap);
    glCtx.activeTexture(glCtx.TEXTURE3);
    glCtx.bindTexture(glCtx.TEXTURE_2D, m.emissiveMap);
    glCtx.uniform4fv(loc.baseColorFactor, m.baseColor);
    glCtx.uniform1f(loc.metallicFactor, m.metallic);
    glCtx.uniform1f(loc.roughnessFactor, m.roughness);
    glCtx.uniform3fv(loc.emissiveFactor, m.emissive);
    glCtx.uniform1f(loc.normalScale, m.normalScale);
    glCtx.uniform1f(loc.hasNormalMap, m.hasNormalMap ? 1.0 : 0.0);
  }

  const opaqueBatches = [bodyBatch, ...plasterBatches, vialBatch, bulbBatch];
  const shadowBatches = [bodyBatch, ...plasterBatches, vialBatch];

  function syncBuffers(glCtx) {
    for (let i = 0; i < opaqueBatches.length; i++) uploadBatch(glCtx, opaqueBatches[i]);
    uploadBatch(glCtx, glassBatch);
  }

  function drawShadows(glCtx, prog, lampView) {
    syncBuffers(glCtx);
    glCtx.useProgram(prog.program);
    glCtx.uniformMatrix4fv(prog.loc.lampView, false, lampView);
    for (let i = 0; i < shadowBatches.length; i++) {
      const b = shadowBatches[i];
      if (b.count > 0) drawPartInstanced(glCtx, b.part, b.count);
    }
  }

  function drawOpaque(glCtx, prog, camera, slotLight, cabinetFocus) {
    syncBuffers(glCtx);
    const loc = prog.loc;
    glCtx.useProgram(prog.program);
    glCtx.uniformMatrix4fv(loc.view, false, camera.viewProj);
    glCtx.uniformMatrix4fv(loc.lampView, false, camera.lampView);
    glCtx.uniform3fv(loc.camera, camera.position);
    glCtx.uniform3fv(loc.slotLightPos, slotLight.position);
    glCtx.uniform3fv(loc.slotLightColor, slotLight.color);
    glCtx.uniform1f(loc.cabinetFocus, cabinetFocus);
    glCtx.uniform1i(loc.drawerLightCount, drawerLights.count);
    if (drawerLights.count > 0) {
      glCtx.uniform3fv(loc.drawerLightPos, drawerLights.positions);
      glCtx.uniform3fv(loc.drawerLightColor, drawerLights.colors);
    }
    glCtx.uniform4fv(loc.labelRect, labelRect);
    glCtx.activeTexture(glCtx.TEXTURE6);
    glCtx.bindTexture(glCtx.TEXTURE_2D, labelAtlas);

    let lastMat = null;
    for (let i = 0; i < opaqueBatches.length; i++) {
      const b = opaqueBatches[i];
      if (b.count <= 0) continue;
      if (b.part.material !== lastMat) {
        bindMaterial(glCtx, loc, b.part.material);
        lastMat = b.part.material;
      }
      drawPartInstanced(glCtx, b.part, b.count);
    }
  }

  function drawGlass(glCtx, prog, camera, slotLight) {
    uploadBatch(glCtx, glassBatch);
    if (glassBatch.count <= 0) return;
    const loc = prog.loc;
    const m = glassBatch.part.material;
    glCtx.enable(glCtx.BLEND);
    glCtx.blendFunc(glCtx.SRC_ALPHA, glCtx.ONE_MINUS_SRC_ALPHA);
    glCtx.depthMask(false);
    glCtx.disable(glCtx.CULL_FACE);
    glCtx.useProgram(prog.program);
    glCtx.uniformMatrix4fv(loc.view, false, camera.viewProj);
    glCtx.uniform3fv(loc.camera, camera.position);
    glCtx.uniform3fv(loc.slotLightPos, slotLight.position);
    glCtx.uniform3fv(loc.slotLightColor, slotLight.color);
    glCtx.activeTexture(glCtx.TEXTURE0);
    glCtx.bindTexture(glCtx.TEXTURE_2D, m.baseMap);
    glCtx.uniform4fv(loc.baseColorFactor, m.baseColor);
    glCtx.uniform1f(loc.roughnessFactor, m.roughness);
    drawPartInstanced(glCtx, glassBatch.part, glassBatch.count);
  }

  function drawRoom(glCtx, prog, camera, cabinetFocus) {
    const loc = prog.loc;
    glCtx.useProgram(prog.program);
    glCtx.uniformMatrix4fv(loc.view, false, camera.viewProj);
    glCtx.uniformMatrix4fv(loc.lampView, false, camera.lampView);
    glCtx.uniform3fv(loc.camera, camera.position);
    glCtx.uniform1f(loc.cabinetFocus, cabinetFocus);
    glCtx.bindVertexArray(studioRoom.vao);
    glCtx.drawArrays(glCtx.TRIANGLES, 0, studioRoom.count);
  }

  return {
    bays,
    drawers,
    drawerLights,
    frontZ,
    wallZ,
    floorY,
    get activeDrawer() { return state.activeDrawer; },
    get hoveredDrawer() { return state.hoveredDrawer; },
    get openDrawer() { return state.openDrawer; },
    get ladderX() { return state.ladderX; },
    get completedCount() { return completed.size; },
    setDrawerOpen,
    setActiveDrawer,
    markCompleted,
    setHover,
    pickDrawer,
    pickBay,
    hitCabinetBounds,
    update,
    drawShadows,
    drawOpaque,
    drawGlass,
    drawRoom,
  };
}
