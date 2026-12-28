const MODEL_VERTICES = 8192;
const MODEL_INDICES = 32768;
const STAGE_VERTICES = 8192;
const STAGE_INDICES = 16384;
const PROBLEM_BYTES = 512;
const MOST_DROPLETS = 100;
const MODEL_FLOATS = 21;
const STAGE_FLOATS = 6;
const BURST_FLOATS = 10;
const ROW_FLOATS = 88;
const TERRAIN_FLOATS = 8;
const CHUNK_MAX_VERTS = 4096;
const CHUNK_MAX_INDICES = 16384;
const BACK_MAX_VERTS = 6144;
const BACK_MAX_INDICES = 32768;
const MAX_EVENTS = 32;
const MAX_CRUMBS = 180;
const CRUMB_BOX_VERTS = 24;
const CRUMB_BOX_INDICES = 36;
const MAX_GLOWS = 6;

export const STEP_SECONDS = 1 / 60;
export const OUTCOME_PLAYING = 0;
export const OUTCOME_WON = 1;
export const OUTCOME_LOST = 2;

const BOX_FACES = [
  { n: [0, 0, 1], c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { n: [0, 0, -1], c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
  { n: [0, 1, 0], c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
  { n: [0, -1, 0], c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  { n: [1, 0, 0], c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
];

async function fetchBytes(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Loading ${path} failed with status ${response.status}. Run scripts/build.sh.`);
  return response.arrayBuffer();
}

function uploadStaticMesh(gl, { vertices, indices }, stride, sizes) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  let offset = 0;
  sizes.forEach((size, location) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4);
    offset += size;
  });
  gl.bindVertexArray(null);
  return { vao, count: indices.length };
}

function createTerrainSlot(gl) {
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
  return { vao, vbo, ibo, count: 0, vboCap: 0, iboCap: 0 };
}

export async function loadEngine(gl, initialLevel = 0) {
  const [code, modelFile] = await Promise.all([fetchBytes('droplets.wasm'), fetchBytes('models/droplet.glb')]);
  const { instance } = await WebAssembly.instantiate(code, {});
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();

  function reserve(bytes) {
    const at = blood.blood_alloc(bytes, 16) >>> 0;
    if (!at) throw new Error(`Reserving ${bytes} WASM bytes failed.`);
    return at;
  }
  const floats = (at, length) => new Float32Array(blood.memory.buffer, at, length);
  const wholes = (at, length) => new Uint32Array(blood.memory.buffer, at, length);

  const modelSize = modelFile.byteLength;
  const modelPtr = reserve(modelSize);
  new Uint8Array(blood.memory.buffer, modelPtr, modelSize).set(new Uint8Array(modelFile));
  const problemPtr = reserve(PROBLEM_BYTES);
  function check(length) {
    if (length > 0) throw new Error(new TextDecoder().decode(new Uint8Array(blood.memory.buffer, problemPtr, length)));
  }

  const levelCount = blood.droplets_level_count();
  let currentLevel = ((initialLevel % levelCount) + levelCount) % levelCount;
  const gamePtr = reserve(blood.droplets_game_bytes());
  check(blood.droplets_start(gamePtr, modelPtr, modelSize, currentLevel, problemPtr, PROBLEM_BYTES));

  function extractMesh(vertexFloats, indexCount, write) {
    const vertices = reserve(vertexFloats * 4);
    const indices = reserve(indexCount * 4);
    const used = write(vertices, vertexFloats, indices, indexCount);
    check(-used);
    const copy = { vertices: floats(vertices, vertexFloats).slice(), indices: wholes(indices, used).slice() };
    blood.blood_free(vertices, vertexFloats * 4);
    blood.blood_free(indices, indexCount * 4);
    return copy;
  }

  const dropletMesh = uploadStaticMesh(
    gl,
    extractMesh(MODEL_VERTICES * MODEL_FLOATS, MODEL_INDICES, (...room) => blood.droplets_model(modelPtr, modelSize, ...room, problemPtr, PROBLEM_BYTES)),
    MODEL_FLOATS,
    [3, 3, 3, 3, 4, 4, 1],
  );
  const bubbleMesh = uploadStaticMesh(
    gl,
    extractMesh(STAGE_VERTICES * STAGE_FLOATS, STAGE_INDICES, (...room) => blood.droplets_bubble(...room)),
    STAGE_FLOATS,
    [3, 3],
  );
  const burstMesh = uploadStaticMesh(
    gl,
    extractMesh(STAGE_VERTICES * BURST_FLOATS, STAGE_INDICES, (...room) => blood.droplets_burst(...room)),
    BURST_FLOATS,
    [3, 3, 3, 1],
  );
  blood.blood_free(modelPtr, modelSize);

  const poseFloats = MOST_DROPLETS * ROW_FLOATS;
  const poseBufPtr = reserve(poseFloats * 4);
  const poseTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, poseTexture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW_FLOATS / 4, MOST_DROPLETS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);

  let cachedMemBuf = null;
  let cachedPoseView = null;
  let cachedEventsView = null;
  let cachedCountsView = null;
  let cachedPickView = null;

  const glows = new Float32Array(MAX_GLOWS * 4);
  let activePoseRows = 0;
  let hasBursts = false;
  let hasBubbles = false;
  let posesDirty = false;

  const chunkCount = blood.droplets_terrain_chunk_count();
  const vertBufPtr = reserve(BACK_MAX_VERTS * TERRAIN_FLOATS * 4);
  const idxBufPtr = reserve(BACK_MAX_INDICES * 4);
  const countsPtr = reserve(8);
  const eventsPtr = reserve(MAX_EVENTS * 4 * 4);
  const pickPtr = reserve(8);
  const pickResult = { state: 0, x: 0, y: 0 };

  function refreshViews() {
    if (cachedMemBuf === blood.memory.buffer) return;
    cachedMemBuf = blood.memory.buffer;
    cachedPoseView = new Float32Array(cachedMemBuf, poseBufPtr, poseFloats);
    cachedEventsView = new Float32Array(cachedMemBuf, eventsPtr, MAX_EVENTS * 4);
    cachedCountsView = new Uint32Array(cachedMemBuf, countsPtr, 2);
    cachedPickView = new Float32Array(cachedMemBuf, pickPtr, 2);
  }

  function updatePoses(ahead) {
    activePoseRows = blood.droplets_poses(gamePtr, ahead, poseBufPtr, poseFloats);
    glows.fill(0);
    hasBursts = false;
    hasBubbles = false;
    if (activePoseRows <= 0) {
      posesDirty = false;
      return 0;
    }
    refreshViews();
    const data = cachedPoseView;
    let slot = 0;
    for (let i = 0; i < activePoseRows; i++) {
      const row = i * ROW_FLOATS;
      const shell = data[row + 1];
      if ((shell < 0 && -shell < 0.92) || (shell >= 2.0 && shell < 2.99)) hasBursts = true;
      else if (shell > 0 && shell <= 1.5) hasBubbles = true;
      if (slot >= MAX_GLOWS) continue;
      const swell = data[row + 3];
      let strength = 0;
      if (swell > 0.02) strength = swell;
      else if (shell < 0 && -shell < 0.35) strength = (1 + shell / 0.35) * 1.45;
      if (strength <= 0) continue;
      glows[slot * 4] = data[row + 7];
      glows[slot * 4 + 1] = data[row + 11] + 0.52;
      glows[slot * 4 + 2] = data[row + 15];
      glows[slot * 4 + 3] = strength;
      slot++;
    }
    posesDirty = true;
    return activePoseRows;
  }

  const terrainSlot = createTerrainSlot(gl);
  let backVerts = null;
  let backIdxs = null;
  const chunkVerts = new Array(chunkCount).fill(null);
  const chunkIdxs = new Array(chunkCount).fill(null);
  let mergedVerts = new Float32Array(0);
  let mergedIdxs = new Uint32Array(0);
  let terrainDirty = false;
  let terrainSyncNeeded = false;
  let levelMeta = null;

  function refreshLevelMeta() {
    levelMeta = {
      spawnX: blood.droplets_spawn_x(gamePtr),
      spawnY: blood.droplets_spawn_y(gamePtr),
      exitX: blood.droplets_exit_x(gamePtr),
      exitY: blood.droplets_exit_y(gamePtr),
      totalToSpawn: blood.droplets_total_to_spawn(gamePtr),
      saveTarget: blood.droplets_save_target(gamePtr),
      minRate: blood.droplets_min_rate(gamePtr),
    };
  }
  const crumbSlot = createTerrainSlot(gl);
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
    const n = blood.droplets_terrain_events(gamePtr, eventsPtr, MAX_EVENTS * 4);
    if (n <= 0) return false;
    refreshViews();
    const ev = cachedEventsView;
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

  function uploadMergedTerrain() {
    terrainDirty = false;
    let totalFloats = backVerts ? backVerts.length : 0;
    let totalIndices = backIdxs ? backIdxs.length : 0;
    for (let ch = 0; ch < chunkCount; ch++) {
      if (!chunkIdxs[ch]) continue;
      totalFloats += chunkVerts[ch].length;
      totalIndices += chunkIdxs[ch].length;
    }
    terrainSlot.count = totalIndices;
    if (totalIndices === 0) return;

    if (mergedVerts.length < totalFloats) {
      mergedVerts = new Float32Array(Math.max(totalFloats, Math.ceil(mergedVerts.length * 1.5)));
    }
    if (mergedIdxs.length < totalIndices) {
      mergedIdxs = new Uint32Array(Math.max(totalIndices, Math.ceil(mergedIdxs.length * 1.5)));
    }

    let vOff = 0;
    let iOff = 0;
    let baseVert = 0;
    if (backIdxs) {
      mergedVerts.set(backVerts, 0);
      mergedIdxs.set(backIdxs, 0);
      vOff = backVerts.length;
      iOff = backIdxs.length;
      baseVert = backVerts.length / TERRAIN_FLOATS;
    }
    for (let ch = 0; ch < chunkCount; ch++) {
      const idxs = chunkIdxs[ch];
      if (!idxs) continue;
      const verts = chunkVerts[ch];
      mergedVerts.set(verts, vOff);
      for (let k = 0; k < idxs.length; k++) mergedIdxs[iOff + k] = idxs[k] + baseVert;
      vOff += verts.length;
      baseVert += verts.length / TERRAIN_FLOATS;
      iOff += idxs.length;
    }

    gl.bindVertexArray(terrainSlot.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, terrainSlot.vbo);
    if (totalFloats > terrainSlot.vboCap) {
      terrainSlot.vboCap = mergedVerts.length;
      gl.bufferData(gl.ARRAY_BUFFER, mergedVerts, gl.DYNAMIC_DRAW);
    } else {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mergedVerts.subarray(0, totalFloats));
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrainSlot.ibo);
    if (totalIndices > terrainSlot.iboCap) {
      terrainSlot.iboCap = mergedIdxs.length;
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mergedIdxs, gl.DYNAMIC_DRAW);
    } else {
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, mergedIdxs.subarray(0, totalIndices));
    }
    gl.bindVertexArray(null);
  }

  function rebuildBackwall() {
    blood.droplets_terrain_build_backwall(gamePtr, vertBufPtr, BACK_MAX_VERTS * TERRAIN_FLOATS, idxBufPtr, BACK_MAX_INDICES, countsPtr, 2);
    refreshViews();
    const counts = cachedCountsView;
    if (counts[0] > 0 && counts[1] > 0) {
      backVerts = floats(vertBufPtr, counts[0] * TERRAIN_FLOATS).slice();
      backIdxs = wholes(idxBufPtr, counts[1]).slice();
    } else {
      backVerts = null;
      backIdxs = null;
    }
    terrainDirty = true;
  }

  function syncDirtyChunks() {
    let rebuilt = 0;
    for (let ch = 0; ch < chunkCount; ch++) {
      if (!blood.droplets_terrain_chunk_dirty(gamePtr, ch)) continue;
      blood.droplets_terrain_build_chunk(gamePtr, ch, vertBufPtr, CHUNK_MAX_VERTS * TERRAIN_FLOATS, idxBufPtr, CHUNK_MAX_INDICES, countsPtr, 2);
      refreshViews();
      const counts = cachedCountsView;
      if (counts[0] > 0 && counts[1] > 0) {
        chunkVerts[ch] = floats(vertBufPtr, counts[0] * TERRAIN_FLOATS).slice();
        chunkIdxs[ch] = wholes(idxBufPtr, counts[1]).slice();
      } else {
        chunkVerts[ch] = null;
        chunkIdxs[ch] = null;
      }
      rebuilt++;
    }
    if (rebuilt > 0 || terrainDirty) uploadMergedTerrain();
    return rebuilt;
  }

  function reset(level) {
    currentLevel = ((level % levelCount) + levelCount) % levelCount;
    crumbs.length = 0;
    crumbSlot.count = 0;
    chunkVerts.fill(null);
    chunkIdxs.fill(null);
    terrainSyncNeeded = false;
    blood.droplets_reset(gamePtr, currentLevel);
    refreshLevelMeta();
    rebuildBackwall();
    syncDirtyChunks();
    updatePoses(0);
  }

  refreshLevelMeta();
  rebuildBackwall();
  syncDirtyChunks();
  updatePoses(0);

  const terrain = {
    hidden: false,
    draw(glCtx, shadowPass) {
      if (terrainSlot.count > 0) {
        glCtx.bindVertexArray(terrainSlot.vao);
        glCtx.drawElements(glCtx.TRIANGLES, terrainSlot.count, glCtx.UNSIGNED_INT, 0);
      }
      if (!shadowPass && crumbSlot.count > 0) {
        glCtx.bindVertexArray(crumbSlot.vao);
        glCtx.drawElements(glCtx.TRIANGLES, crumbSlot.count, glCtx.UNSIGNED_INT, 0);
      }
    },
  };

  const droplets = {
    hidden: false,
    glows,
    get count() { return activePoseRows; },
    get hasBursts() { return hasBursts; },
    get hasBubbles() { return hasBubbles; },
    uploadPoses(glCtx) {
      if (activePoseRows <= 0 || !posesDirty) return;
      posesDirty = false;
      refreshViews();
      glCtx.activeTexture(glCtx.TEXTURE5);
      glCtx.bindTexture(glCtx.TEXTURE_2D, poseTexture);
      glCtx.texSubImage2D(
        glCtx.TEXTURE_2D,
        0,
        0,
        0,
        ROW_FLOATS / 4,
        activePoseRows,
        glCtx.RGBA,
        glCtx.FLOAT,
        cachedPoseView.subarray(0, activePoseRows * ROW_FLOATS),
      );
    },
    drawDroplets(glCtx) {
      if (activePoseRows <= 0) return;
      glCtx.bindVertexArray(dropletMesh.vao);
      glCtx.drawElementsInstanced(glCtx.TRIANGLES, dropletMesh.count, glCtx.UNSIGNED_INT, 0, activePoseRows);
    },
    drawBursts(glCtx) {
      if (activePoseRows <= 0) return;
      glCtx.bindVertexArray(burstMesh.vao);
      glCtx.drawElementsInstanced(glCtx.TRIANGLES, burstMesh.count, glCtx.UNSIGNED_INT, 0, activePoseRows);
    },
    drawBubbles(glCtx) {
      if (activePoseRows <= 0) return;
      glCtx.bindVertexArray(bubbleMesh.vao);
      glCtx.cullFace(glCtx.FRONT);
      glCtx.drawElementsInstanced(glCtx.TRIANGLES, bubbleMesh.count, glCtx.UNSIGNED_INT, 0, activePoseRows);
      glCtx.cullFace(glCtx.BACK);
      glCtx.drawElementsInstanced(glCtx.TRIANGLES, bubbleMesh.count, glCtx.UNSIGNED_INT, 0, activePoseRows);
    },
  };

  return {
    terrain,
    droplets,
    levelCount,
    get level() { return currentLevel; },
    reset,
    advance() {
      const dirtyChunks = blood.droplets_advance(gamePtr);
      if (dirtyChunks > 0) terrainSyncNeeded = true;
      drainEvents();
      return dirtyChunks;
    },
    syncTerrain() {
      if (!terrainSyncNeeded) return 0;
      terrainSyncNeeded = false;
      return syncDirtyChunks();
    },
    updatePoses,
    stepCrumbs,
    assignSkill(slot, wx, wy) {
      return blood.droplets_assign_skill(gamePtr, slot, wx, wy);
    },
    pickDroplet(slot, wx, wy) {
      const state = blood.droplets_pick(gamePtr, slot, wx, wy, pickPtr, 2);
      refreshViews();
      pickResult.state = state;
      pickResult.x = cachedPickView[0];
      pickResult.y = cachedPickView[1];
      return pickResult;
    },
    outcome() {
      return blood.droplets_outcome(gamePtr);
    },
    lostCount() {
      return blood.droplets_lost_count(gamePtr);
    },
    nuke() {
      blood.droplets_nuke(gamePtr);
    },
    setRate(rate) {
      return blood.droplets_set_rate(gamePtr, rate);
    },
    spawnX() {
      return levelMeta.spawnX;
    },
    spawnY() {
      return levelMeta.spawnY;
    },
    exitX() {
      return levelMeta.exitX;
    },
    exitY() {
      return levelMeta.exitY;
    },
    totalToSpawn() {
      return levelMeta.totalToSpawn;
    },
    saveTarget() {
      return levelMeta.saveTarget;
    },
    minRate() {
      return levelMeta.minRate;
    },
    releaseRate() {
      return blood.droplets_release_rate(gamePtr);
    },
    timeRemaining() {
      return blood.droplets_time_remaining(gamePtr);
    },
    skillCount(slot) {
      return blood.droplets_skill_count(gamePtr, slot);
    },
    activeCount() {
      return blood.droplets_active_count(gamePtr);
    },
    savedCount() {
      return blood.droplets_saved_count(gamePtr);
    },
    hasSpawning() {
      return blood.droplets_has_spawning(gamePtr) !== 0;
    },
    solidPct() {
      return blood.droplets_terrain_solid_pct(gamePtr);
    },
  };
}
