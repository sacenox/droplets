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
const MAX_GLOWS = 6;

export const STEP_SECONDS = 1 / 60;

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
  let cachedCountsView = null;

  const glows = new Float32Array(MAX_GLOWS * 4);
  let activePoseRows = 0;
  let hasBursts = false;
  let hasBubbles = false;
  let posesDirty = false;

  const chunkCount = blood.droplets_terrain_chunk_count();
  const vertBufPtr = reserve(BACK_MAX_VERTS * TERRAIN_FLOATS * 4);
  const idxBufPtr = reserve(BACK_MAX_INDICES * 4);
  const countsPtr = reserve(8);

  function refreshViews() {
    if (cachedMemBuf === blood.memory.buffer) return;
    cachedMemBuf = blood.memory.buffer;
    cachedPoseView = new Float32Array(cachedMemBuf, poseBufPtr, poseFloats);
    cachedCountsView = new Uint32Array(cachedMemBuf, countsPtr, 2);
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

  rebuildBackwall();
  syncDirtyChunks();
  updatePoses(0);

  const terrain = {
    hidden: false,
    draw(glCtx) {
      if (terrainSlot.count > 0) {
        glCtx.bindVertexArray(terrainSlot.vao);
        glCtx.drawElements(glCtx.TRIANGLES, terrainSlot.count, glCtx.UNSIGNED_INT, 0);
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
    advance() {
      const dirtyChunks = blood.droplets_advance(gamePtr);
      if (dirtyChunks > 0) terrainSyncNeeded = true;
      return dirtyChunks;
    },
    syncTerrain() {
      if (!terrainSyncNeeded) return 0;
      terrainSyncNeeded = false;
      return syncDirtyChunks();
    },
    updatePoses,
    spawnX: () => blood.droplets_spawn_x(gamePtr),
    spawnY: () => blood.droplets_spawn_y(gamePtr),
    exitX: () => blood.droplets_exit_x(gamePtr),
    exitY: () => blood.droplets_exit_y(gamePtr),
    totalToSpawn: () => blood.droplets_total_to_spawn(gamePtr),
    savedCount: () => blood.droplets_saved_count(gamePtr),
    hasSpawning: () => blood.droplets_has_spawning(gamePtr) !== 0,
  };
}
