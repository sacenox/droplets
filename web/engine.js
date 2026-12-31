const MODEL_VERTICES = 8192;
const MODEL_INDICES = 32768;
const STAGE_VERTICES = 8192;
const STAGE_INDICES = 16384;
const PROBLEM_BYTES = 512;
const MOST_DROPLETS = 100;
const MODEL_FLOATS = 21;
const STAGE_FLOATS = 6;
const BURST_FLOATS = 10;
const ROW_FLOATS = 92;
const TERRAIN_FLOATS = 8;
const CHUNK_MAX_VERTS = 4096;
const CHUNK_MAX_INDICES = 16384;
const BACK_MAX_VERTS = 6144;
const BACK_MAX_INDICES = 32768;
const CRUMB_MAX_VERTS = 180 * 24;
const CRUMB_MAX_INDICES = 180 * 36;
const MAX_GLOWS = 6;
const INST_FLOATS = 8;
const ROOM_VERTS = 24;
const ROOM_FLOATS = 7;
const UNIFORM_FLOATS = 92;
const STR_BUF_BYTES = 2048;
const MAX_AUDIO_EVENTS = 32;
const AUDIO_EVENT_FLOATS = 4;
const READOUT_W = 256;
const READOUT_H = 128;
const READOUT_BYTES = READOUT_W * READOUT_H * 4;
const LABEL_ATLAS_W = 1920;
const LABEL_ATLAS_H = 640;
const LABEL_ATLAS_BYTES = LABEL_ATLAS_W * LABEL_ATLAS_H * 4;

export const FLAG_REDRAW = 1;
export const FLAG_STATIC_SHADOWS = 2;
export const FLAG_DYNAMIC_SHADOWS = 4;
export const FLAG_TERRAIN_SYNC = 8;
export const FLAG_READOUTS = 16;
export const FLAG_CABINET_BODY = 32;
export const FLAG_CABINET_GLASS = 64;
export const FLAG_CABINET_BULB = 128;
export const FLAG_CABINET_PLASTER = 256;
export const FLAG_CABINET_VIAL = 512;
export const FLAG_PROGRESS_SAVE = 1024;
export const FLAG_CRUMBS = 2048;
export const FLAG_TERRAIN_RESET = 4096;
export const FLAG_AUDIO = 8192;
export const FLAG_MINIMAP = 16384;
export const FLAG_MANUAL_PAGES = 32768;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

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

function attachInstanceBuffer(gl, part, maxCount) {
  const vbo = gl.createBuffer();
  gl.bindVertexArray(part.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, maxCount * INST_FLOATS * 4, gl.DYNAMIC_DRAW);
  const stride = INST_FLOATS * 4;
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 0);
  gl.vertexAttribDivisor(4, 1);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, 16);
  gl.vertexAttribDivisor(5, 1);
  gl.bindVertexArray(null);
  return { part, vbo, count: 0 };
}

function createPositionInstanceBatch(gl, part, maxCount) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, part.posAttr.buffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, part.posAttr.type, part.posAttr.normalized, part.posAttr.stride, 0);
  if (part.indexBuffer) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.indexBuffer);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, maxCount * INST_FLOATS * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, INST_FLOATS * 4, 0);
  gl.vertexAttribDivisor(4, 1);
  gl.bindVertexArray(null);
  return { part: { vao, count: part.count, indexType: part.indexType }, vbo, count: 0 };
}

function drawPartInstanced(gl, part, count) {
  if (count <= 0) return;
  gl.bindVertexArray(part.vao);
  if (part.indexType) gl.drawElementsInstanced(gl.TRIANGLES, part.count, part.indexType, 0, count);
  else gl.drawArraysInstanced(gl.TRIANGLES, 0, part.count, count);
}

function bindMaterial(gl, loc, m) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, m.baseMap);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, m.mrMap);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, m.normalMap);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, m.emissiveMap);
  gl.uniform4fv(loc.baseColorFactor, m.baseColor);
  gl.uniform1f(loc.metallicFactor, m.metallic);
  gl.uniform1f(loc.roughnessFactor, m.roughness);
  gl.uniform3fv(loc.emissiveFactor, m.emissive);
  gl.uniform1f(loc.normalScale, m.normalScale);
  gl.uniform1f(loc.hasMrMap, m.hasMrMap ? 1.0 : 0.0);
  gl.uniform1f(loc.hasNormalMap, m.hasNormalMap ? 1.0 : 0.0);
}

export async function loadEngine(gl, drawerParts, { initialLevel = 0, startCabinet = false, startManual = false, warmup = 0 } = {}) {
  const [code, modelFile, layoutFile, levelsFile] = await Promise.all([
    fetchBytes('droplets.wasm'),
    fetchBytes('models/droplet.glb'),
    fetchBytes('models/cabinet-layout.json'),
    fetchBytes('levels.bin'),
  ]);
  const { instance } = await WebAssembly.instantiate(code, {});
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();

  function reserve(bytes) {
    const at = blood.blood_alloc(bytes, 16) >>> 0;
    if (!at) throw new Error(`Reserving ${bytes} WASM bytes failed.`);
    return at;
  }
  const bytesAt = (at, length) => new Uint8Array(blood.memory.buffer, at, length);
  const floatsAt = (at, length) => new Float32Array(blood.memory.buffer, at, length);
  const wholesAt = (at, length) => new Uint32Array(blood.memory.buffer, at, length);

  const modelPtr = reserve(modelFile.byteLength);
  bytesAt(modelPtr, modelFile.byteLength).set(new Uint8Array(modelFile));
  const layoutPtr = reserve(layoutFile.byteLength);
  bytesAt(layoutPtr, layoutFile.byteLength).set(new Uint8Array(layoutFile));
  const levelsPtr = reserve(levelsFile.byteLength);
  bytesAt(levelsPtr, levelsFile.byteLength).set(new Uint8Array(levelsFile));
  const problemPtr = reserve(PROBLEM_BYTES);

  function check(length) {
    if (length > 0) throw new Error(decoder.decode(bytesAt(problemPtr, length)));
  }

  const scenePtr = reserve(blood.droplets_scene_bytes());
  check(blood.droplets_scene_start(
    scenePtr,
    modelPtr,
    modelFile.byteLength,
    layoutPtr,
    layoutFile.byteLength,
    levelsPtr,
    levelsFile.byteLength,
    initialLevel,
    startCabinet ? 1 : 0,
    startManual ? 1 : 0,
    warmup,
    problemPtr,
    PROBLEM_BYTES,
  ));
  blood.blood_free(layoutPtr, layoutFile.byteLength);
  blood.blood_free(levelsPtr, levelsFile.byteLength);

  function extractMesh(vertexFloats, indexCount, write) {
    const vertices = reserve(vertexFloats * 4);
    const indices = reserve(indexCount * 4);
    const used = write(vertices, vertexFloats, indices, indexCount);
    check(-used);
    const copy = { vertices: floatsAt(vertices, vertexFloats).slice(), indices: wholesAt(indices, used).slice() };
    blood.blood_free(vertices, vertexFloats * 4);
    blood.blood_free(indices, indexCount * 4);
    return copy;
  }

  const dropletMesh = uploadStaticMesh(
    gl,
    extractMesh(MODEL_VERTICES * MODEL_FLOATS, MODEL_INDICES, (...room) => blood.droplets_model(modelPtr, modelFile.byteLength, ...room, problemPtr, PROBLEM_BYTES)),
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
  blood.blood_free(modelPtr, modelFile.byteLength);

  const nodeCount = blood.droplets_node_count();
  const cabinetCount = blood.droplets_cabinet_count();
  const cabinetShiftZ = blood.droplets_cabinet_shift_z();
  const chunkCount = blood.droplets_terrain_chunk_count();
  const minimapDims = blood.droplets_minimap_dims();
  const minimapWidth = minimapDims >>> 16;
  const minimapHeight = minimapDims & 0xffff;
  const minimapBytes = minimapWidth * minimapHeight * 4;

  const poseFloats = MOST_DROPLETS * ROW_FLOATS;
  const poseBufPtr = reserve(poseFloats * 4);
  const vertBufPtr = reserve(BACK_MAX_VERTS * TERRAIN_FLOATS * 4);
  const idxBufPtr = reserve(BACK_MAX_INDICES * 4);
  const crumbVertPtr = reserve(CRUMB_MAX_VERTS * TERRAIN_FLOATS * 4);
  const crumbIdxPtr = reserve(CRUMB_MAX_INDICES * 4);
  const countsPtr = reserve(8);
  const uniformsPtr = reserve(UNIFORM_FLOATS * 4);
  const nodeModelsPtr = reserve(nodeCount * 16 * 4);
  const nodeHiddenPtr = reserve(nodeCount);
  const bulbEmissivePtr = reserve(16 * 4);
  const instPtr = reserve(cabinetCount * INST_FLOATS * 4);
  const roomPtr = reserve(ROOM_VERTS * ROOM_FLOATS * 4);
  const strPtr = reserve(STR_BUF_BYTES);
  const debugPtr = reserve(25 * 4);
  const audioEventsPtr = reserve(MAX_AUDIO_EVENTS * AUDIO_EVENT_FLOATS * 4);
  const minimapPtr = reserve(minimapBytes);
  const readoutRgbaPtr = reserve(READOUT_BYTES);

  const poseTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, poseTexture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW_FLOATS / 4, MOST_DROPLETS);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW_FLOATS / 4, MOST_DROPLETS, gl.RGBA, gl.FLOAT, new Float32Array(MOST_DROPLETS * ROW_FLOATS));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);

  const roomVertCount = blood.droplets_cabinet_room(scenePtr, roomPtr, ROOM_VERTS * ROOM_FLOATS);
  const roomVao = gl.createVertexArray();
  const roomVbo = gl.createBuffer();
  gl.bindVertexArray(roomVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, roomVbo);
  gl.bufferData(gl.ARRAY_BUFFER, floatsAt(roomPtr, roomVertCount * ROOM_FLOATS), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
  gl.bindVertexArray(null);

  const drawerByName = new Map();
  for (const part of drawerParts) {
    if (!drawerByName.has(part.name)) drawerByName.set(part.name, part);
  }
  const bodyPart = drawerByName.get('DrawerBody');
  const glassPart = drawerByName.get('DrawerGlass');
  const vialPart = drawerByName.get('DrawerVialFill');
  const bulbPart = drawerByName.get('DrawerBulb');
  if (!bodyPart || !glassPart || !vialPart || !bulbPart) {
    throw new Error('Cabinet drawer GLB misses required modular parts.');
  }
  bulbPart.material.emissive = [0.004, 0.0027, 0.0010];
  vialPart.material.baseColor = [0.24, 0.004, 0.008, 1.0];
  vialPart.material.emissive = [0.16, 0.003, 0.006];
  vialPart.material.emissiveMap = bulbPart.material.emissiveMap;

  const bodyBatch = attachInstanceBuffer(gl, bodyPart, cabinetCount);
  const openShadowBatch = createPositionInstanceBatch(gl, bodyPart, cabinetCount);
  const glassBatch = attachInstanceBuffer(gl, glassPart, cabinetCount);
  const bulbBatch = attachInstanceBuffer(gl, bulbPart, cabinetCount);
  const vialBatch = attachInstanceBuffer(gl, vialPart, cabinetCount);
  const plasterBatches = Array.from({ length: 12 }, (_, i) => {
    const part = drawerByName.get(`DrawerPlaster${i + 1}`);
    if (!part) throw new Error(`Cabinet drawer GLB misses DrawerPlaster${i + 1}.`);
    return attachInstanceBuffer(gl, part, cabinetCount);
  });
  const opaqueBatches = [bodyBatch, ...plasterBatches, vialBatch, bulbBatch];

  function uploadInstBatch(batch, count) {
    batch.count = count;
    if (count <= 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, floatsAt(instPtr, count * INST_FLOATS));
  }

  const terrainSlot = createTerrainSlot(gl);
  const crumbSlot = createTerrainSlot(gl);
  let backVerts = null;
  let backIdxs = null;
  const chunkVerts = new Array(chunkCount).fill(null);
  const chunkIdxs = new Array(chunkCount).fill(null);
  let mergedVerts = new Float32Array(0);
  let mergedIdxs = new Uint32Array(0);
  let terrainDirty = false;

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
    if (backIdxs) {
      mergedVerts.set(backVerts, vOff);
      for (let k = 0; k < backIdxs.length; k++) mergedIdxs[iOff + k] = backIdxs[k] + baseVert;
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
    blood.droplets_terrain_build_backwall(scenePtr, vertBufPtr, BACK_MAX_VERTS * TERRAIN_FLOATS, idxBufPtr, BACK_MAX_INDICES, countsPtr, 2);
    const counts = wholesAt(countsPtr, 2);
    if (counts[0] > 0 && counts[1] > 0) {
      backVerts = floatsAt(vertBufPtr, counts[0] * TERRAIN_FLOATS).slice();
      backIdxs = wholesAt(idxBufPtr, counts[1]).slice();
    } else {
      backVerts = null;
      backIdxs = null;
    }
    terrainDirty = true;
  }

  function syncTerrain() {
    const activeChunks = blood.droplets_terrain_active_chunks(scenePtr);
    let rebuilt = 0;
    for (let ch = 0; ch < activeChunks; ch++) {
      if (!blood.droplets_terrain_chunk_dirty(scenePtr, ch)) continue;
      blood.droplets_terrain_build_chunk(scenePtr, ch, vertBufPtr, CHUNK_MAX_VERTS * TERRAIN_FLOATS, idxBufPtr, CHUNK_MAX_INDICES, countsPtr, 2);
      const counts = wholesAt(countsPtr, 2);
      if (counts[0] > 0 && counts[1] > 0) {
        chunkVerts[ch] = floatsAt(vertBufPtr, counts[0] * TERRAIN_FLOATS).slice();
        chunkIdxs[ch] = wholesAt(idxBufPtr, counts[1]).slice();
      } else {
        chunkVerts[ch] = null;
        chunkIdxs[ch] = null;
      }
      rebuilt++;
    }
    if (rebuilt > 0 || terrainDirty) uploadMergedTerrain();
    return rebuilt;
  }

  function syncCrumbs() {
    blood.droplets_crumbs_mesh(scenePtr, crumbVertPtr, CRUMB_MAX_VERTS * TERRAIN_FLOATS, crumbIdxPtr, CRUMB_MAX_INDICES, countsPtr, 2);
    const counts = wholesAt(countsPtr, 2);
    crumbSlot.count = counts[1];
    if (counts[0] === 0 || counts[1] === 0) return;
    gl.bindVertexArray(crumbSlot.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, crumbSlot.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, floatsAt(crumbVertPtr, counts[0] * TERRAIN_FLOATS), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, crumbSlot.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, wholesAt(crumbIdxPtr, counts[1]), gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
  }

  const glows = new Float32Array(MAX_GLOWS * 4);
  let glowCount = 0;
  let activePoseRows = 0;
  let hasBursts = false;
  let hasBubbles = false;
  let posesDirty = false;

  function updatePoses() {
    activePoseRows = blood.droplets_scene_poses(scenePtr, poseBufPtr, poseFloats);
    glows.fill(0);
    glowCount = 0;
    hasBursts = false;
    hasBubbles = false;
    if (activePoseRows <= 0) {
      posesDirty = false;
      return 0;
    }
    const data = floatsAt(poseBufPtr, activePoseRows * ROW_FLOATS);
    let slot = 0;
    for (let i = 0; i < activePoseRows; i++) {
      const row = i * ROW_FLOATS;
      const shell = data[row + 1];
      const bubbleState = data[row + 5];
      if ((shell < 0 && -shell < 0.92) || (shell >= 2.0 && shell < 2.99)) hasBursts = true;
      else if ((shell > 0 && shell <= 1.5) || (shell === 0 && bubbleState > 0.001)) hasBubbles = true;
      if (slot >= MAX_GLOWS) continue;
      const swell = data[row + 3];
      let strength = 0;
      if (swell > 0.02) strength = swell;
      else if (swell < -1.02) strength = -swell - 1.0;
      else if (shell < 0 && -shell < 0.35) strength = (1 + shell / 0.35) * 1.45;
      if (strength <= 0) continue;
      glows[slot * 4] = data[row + 11];
      glows[slot * 4 + 1] = data[row + 15] + 0.22;
      glows[slot * 4 + 2] = data[row + 19];
      glows[slot * 4 + 3] = strength;
      slot++;
    }
    glowCount = slot;
    posesDirty = true;
    return activePoseRows;
  }

  const labelRect = new Float32Array(4);
  const drawerLights = { count: 0, positions: new Float32Array(12), colors: new Float32Array(12) };
  const slotLight = { position: new Float32Array(3), color: new Float32Array(3) };
  const hoverLight = { posSpread: new Float32Array(4), color: new Float32Array(3) };
  const camera = {
    viewProj: new Float32Array(16),
    lampView: new Float32Array(16),
    position: new Float32Array(3),
    forward: new Float32Array(3),
  };
  let labelAtlasTex = null;

  function syncCabinetInstances(flags) {
    if (flags & FLAG_CABINET_BODY) {
      uploadInstBatch(bodyBatch, blood.droplets_cabinet_body(scenePtr, instPtr, cabinetCount * INST_FLOATS));
      uploadInstBatch(openShadowBatch, blood.droplets_cabinet_open_shadow(scenePtr, instPtr, cabinetCount * INST_FLOATS));
    }
    if (flags & FLAG_CABINET_GLASS) {
      uploadInstBatch(glassBatch, blood.droplets_cabinet_glass(scenePtr, instPtr, cabinetCount * INST_FLOATS));
    }
    if (flags & FLAG_CABINET_BULB) {
      uploadInstBatch(bulbBatch, blood.droplets_cabinet_bulb(scenePtr, instPtr, cabinetCount * INST_FLOATS));
    }
    if (flags & FLAG_CABINET_VIAL) {
      uploadInstBatch(vialBatch, blood.droplets_cabinet_vial(scenePtr, instPtr, cabinetCount * INST_FLOATS));
    }
    if (flags & FLAG_CABINET_PLASTER) {
      for (let v = 0; v < 12; v++) {
        uploadInstBatch(plasterBatches[v], blood.droplets_cabinet_plaster(scenePtr, v + 1, instPtr, cabinetCount * INST_FLOATS));
      }
    }
  }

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
    get glowCount() { return glowCount; },
    get count() { return activePoseRows; },
    get hasBursts() { return hasBursts; },
    get hasBubbles() { return hasBubbles; },
    uploadPoses(glCtx) {
      if (activePoseRows <= 0 || !posesDirty) return;
      posesDirty = false;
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
        floatsAt(poseBufPtr, activePoseRows * ROW_FLOATS),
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

  const cabinetPass = {
    drawDepth(glCtx, prog, viewProj, cabinetFocus) {
      glCtx.useProgram(prog.program);
      glCtx.uniformMatrix4fv(prog.loc.lampView, false, viewProj);
      const count = cabinetFocus > 0.02 ? opaqueBatches.length : opaqueBatches.length - 1;
      for (let i = 0; i < count; i++) {
        const b = opaqueBatches[i];
        if (b.count > 0) drawPartInstanced(glCtx, b.part, b.count);
      }
    },
    drawDynamicShadows(glCtx, prog, lampView) {
      if (openShadowBatch.count <= 0) return;
      glCtx.useProgram(prog.program);
      glCtx.uniformMatrix4fv(prog.loc.lampView, false, lampView);
      drawPartInstanced(glCtx, openShadowBatch.part, openShadowBatch.count);
    },
    drawOpaque(glCtx, prog, cam, hLight, cabinetFocus) {
      const loc = prog.loc;
      glCtx.useProgram(prog.program);
      glCtx.uniformMatrix4fv(loc.view, false, cam.viewProj);
      glCtx.uniformMatrix4fv(loc.lampView, false, cam.lampView);
      glCtx.uniform3fv(loc.camera, cam.position);
      glCtx.uniform4fv(loc.hoverLightPos, hLight.posSpread);
      glCtx.uniform3fv(loc.hoverLightColor, hLight.color);
      glCtx.uniform1f(loc.cabinetFocus, cabinetFocus);
      glCtx.uniform1i(loc.drawerLightCount, drawerLights.count);
      if (drawerLights.count > 0) {
        glCtx.uniform3fv(loc.drawerLightPos, drawerLights.positions);
        glCtx.uniform3fv(loc.drawerLightColor, drawerLights.colors);
      }
      glCtx.uniform4fv(loc.labelRect, labelRect);
      glCtx.activeTexture(glCtx.TEXTURE6);
      glCtx.bindTexture(glCtx.TEXTURE_2D, labelAtlasTex);
      let lastMat = null;
      const count = cabinetFocus > 0.02 ? opaqueBatches.length : opaqueBatches.length - 1;
      for (let i = 0; i < count; i++) {
        const b = opaqueBatches[i];
        if (b.count <= 0) continue;
        if (b.part.material !== lastMat) {
          bindMaterial(glCtx, loc, b.part.material);
          lastMat = b.part.material;
        }
        drawPartInstanced(glCtx, b.part, b.count);
      }
    },
    drawGlass(glCtx, prog, cam, sLight) {
      if (glassBatch.count <= 0) return;
      const loc = prog.loc;
      const m = glassBatch.part.material;
      glCtx.enable(glCtx.BLEND);
      glCtx.blendFunc(glCtx.SRC_ALPHA, glCtx.ONE_MINUS_SRC_ALPHA);
      glCtx.depthMask(false);
      glCtx.enable(glCtx.CULL_FACE);
      glCtx.cullFace(glCtx.BACK);
      glCtx.useProgram(prog.program);
      glCtx.uniformMatrix4fv(loc.view, false, cam.viewProj);
      glCtx.uniform3fv(loc.camera, cam.position);
      glCtx.uniform3fv(loc.slotLightPos, sLight.position);
      glCtx.uniform3fv(loc.slotLightColor, sLight.color);
      glCtx.activeTexture(glCtx.TEXTURE0);
      glCtx.bindTexture(glCtx.TEXTURE_2D, m.baseMap);
      glCtx.uniform4fv(loc.baseColorFactor, m.baseColor);
      glCtx.uniform1f(loc.roughnessFactor, m.roughness);
      drawPartInstanced(glCtx, glassBatch.part, glassBatch.count);
    },
    drawRoom(glCtx, prog, cam, cabinetFocus) {
      const loc = prog.loc;
      glCtx.useProgram(prog.program);
      glCtx.uniformMatrix4fv(loc.view, false, cam.viewProj);
      glCtx.uniformMatrix4fv(loc.lampView, false, cam.lampView);
      glCtx.uniform3fv(loc.camera, cam.position);
      glCtx.uniform1f(loc.cabinetFocus, cabinetFocus);
      glCtx.bindVertexArray(roomVao);
      glCtx.drawArrays(glCtx.TRIANGLES, 0, roomVertCount);
    },
  };

  function resetTerrain() {
    chunkVerts.fill(null);
    chunkIdxs.fill(null);
    crumbSlot.count = 0;
    rebuildBackwall();
    syncTerrain();
  }

  return {
    terrain,
    droplets,
    cabinetPass,
    nodeCount,
    cabinetCount,
    cabinetShiftZ,
    minimapWidth,
    minimapHeight,
    resetTerrain,
    setLabelAtlas(tex) { labelAtlasTex = tex; },
    registerNode(id, part) {
      const t = part.restTranslation;
      const r = part.restRotation;
      const s = part.restScale;
      const lo = part.localMin;
      const hi = part.localMax;
      blood.droplets_scene_register_node(scenePtr, id, t[0], t[1], t[2], r[0], r[1], r[2], r[3], s[0], s[1], s[2], lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]);
    },
    registerSlotBulbX(slot, x) {
      blood.droplets_scene_register_slot_bulb_x(scenePtr, slot, x);
    },
    loadProgress(spec) {
      if (!spec) return;
      const encoded = encoder.encode(spec);
      const len = Math.min(encoded.length, STR_BUF_BYTES);
      bytesAt(strPtr, len).set(encoded.subarray(0, len));
      blood.droplets_scene_load_progress(scenePtr, strPtr, len);
    },
    saveProgress() {
      const len = blood.droplets_scene_save_progress(scenePtr, strPtr, STR_BUF_BYTES);
      return decoder.decode(bytesAt(strPtr, len));
    },
    step(dt, aspect) {
      return blood.droplets_scene_step(scenePtr, dt, aspect);
    },
    readFrameUniforms() {
      blood.droplets_scene_uniforms(scenePtr, uniformsPtr, UNIFORM_FLOATS);
      const u = floatsAt(uniformsPtr, UNIFORM_FLOATS);
      camera.viewProj.set(u.subarray(0, 16));
      camera.lampView.set(u.subarray(16, 32));
      camera.position.set(u.subarray(32, 35));
      camera.forward.set(u.subarray(35, 38));
      slotLight.position.set(u.subarray(40, 43));
      slotLight.color.set(u.subarray(43, 46));
      drawerLights.count = Math.round(u[46]);
      drawerLights.positions.set(u.subarray(47, 59));
      drawerLights.colors.set(u.subarray(59, 71));
      labelRect.set(u.subarray(72, 76));
      hoverLight.posSpread.set(u.subarray(80, 84));
      hoverLight.color.set(u.subarray(84, 87));
      return {
        camera,
        lighting: {
          slotLight,
          hoverLight,
          drawerLights,
          cabinetFocus: u[38],
          lensTarget: u[39],
          fluidClock: u[76],
          fluidEnergy: [u[77], u[78], u[79]],
          tankScrollX: u[88],
          tankClipX: [u[90], u[91]],
        },
        sconcePower: u[71],
        cursorHint: Math.round(u[87]),
      };
    },
    readNodes() {
      blood.droplets_scene_nodes(scenePtr, nodeModelsPtr, nodeCount * 16, nodeHiddenPtr, nodeCount, bulbEmissivePtr, 16);
      return {
        models: floatsAt(nodeModelsPtr, nodeCount * 16),
        hidden: bytesAt(nodeHiddenPtr, nodeCount),
        bulbEmissive: floatsAt(bulbEmissivePtr, 16),
      };
    },
    readMinimapRgba() {
      const len = blood.droplets_minimap_rgba(scenePtr, minimapPtr, minimapBytes);
      return len === minimapBytes ? bytesAt(minimapPtr, minimapBytes) : null;
    },
    manualPages() {
      return blood.droplets_manual_pages(scenePtr) >>> 0;
    },
    readout(which) {
      const packed = blood.droplets_scene_readout(scenePtr, which, strPtr, 16);
      const len = packed & 0xff;
      const tone = packed >>> 8;
      return { text: decoder.decode(bytesAt(strPtr, len)), tone };
    },
    readReadoutRgba(which) {
      const len = blood.droplets_readout_rgba(scenePtr, which, readoutRgbaPtr, READOUT_BYTES);
      return len === READOUT_BYTES ? bytesAt(readoutRgbaPtr, READOUT_BYTES) : null;
    },
    buildLabelAtlasRgba() {
      const atlasPtr = reserve(LABEL_ATLAS_BYTES);
      const len = blood.droplets_label_atlas_rgba(scenePtr, atlasPtr, LABEL_ATLAS_BYTES);
      const copy = len === LABEL_ATLAS_BYTES ? bytesAt(atlasPtr, LABEL_ATLAS_BYTES).slice() : null;
      blood.blood_free(atlasPtr, LABEL_ATLAS_BYTES);
      return copy;
    },
    drawerLabel(index) {
      const len = blood.droplets_cabinet_label(scenePtr, index, strPtr, 64);
      return decoder.decode(bytesAt(strPtr, len));
    },
    drainAudioEvents() {
      const count = blood.droplets_scene_audio_events(scenePtr, audioEventsPtr, MAX_AUDIO_EVENTS * AUDIO_EVENT_FLOATS);
      return { count, data: floatsAt(audioEventsPtr, count * AUDIO_EVENT_FLOATS) };
    },
    audioMuted() {
      return blood.droplets_scene_audio_muted(scenePtr) !== 0;
    },
    syncTerrain,
    syncCrumbs,
    syncCabinetInstances,
    updatePoses,
    pointerDown: (px, py, nx, ny, orbit) => blood.droplets_scene_pointer_down(scenePtr, px, py, nx, ny, orbit ? 1 : 0),
    pointerMove: (px, py, nx, ny) => blood.droplets_scene_pointer_move(scenePtr, px, py, nx, ny),
    pointerUp: (nx, ny, primary) => blood.droplets_scene_pointer_up(scenePtr, nx, ny, primary ? 1 : 0),
    pointerCancel: () => blood.droplets_scene_pointer_cancel(scenePtr),
    pointerLeave: () => blood.droplets_scene_pointer_leave(scenePtr),
    wheel: (dy, nx, ny) => blood.droplets_scene_wheel(scenePtr, dy, nx, ny),
    resetCamera: () => blood.droplets_scene_reset_camera(scenePtr),
    key: (code, down) => blood.droplets_scene_key(scenePtr, code, down ? 1 : 0),
    blur: () => blood.droplets_scene_blur(scenePtr),
    setCabinetView: active => blood.droplets_scene_set_cabinet(scenePtr, active ? 1 : 0),
    setManualView: active => blood.droplets_scene_set_manual(scenePtr, active ? 1 : 0),
    flipManual: dir => blood.droplets_scene_flip_manual(scenePtr, dir) !== 0,
    focusBay: bay => blood.droplets_scene_focus_bay(scenePtr, bay),
    openDrawer: n => blood.droplets_scene_open_drawer(scenePtr, n),
    markCompleted: (n, r) => blood.droplets_scene_mark_completed(scenePtr, n, r),
    debugState() {
      blood.droplets_scene_debug(scenePtr, debugPtr, 25);
      const d = floatsAt(debugPtr, 25);
      return {
        cabinetActive: d[0] !== 0,
        transition: d[1],
        activeDrawer: Math.round(d[2]),
        openDrawer: Math.round(d[3]),
        hoveredDrawer: Math.round(d[4]),
        ladderX: d[5],
        completedCount: Math.round(d[6]),
        cabZoom: d[7],
        cabPanX: d[8],
        cabPanY: d[9],
        frameCount: Math.round(d[10]),
        selected: Math.round(d[11]),
        heroZoom: d[12],
        heroPanX: d[13],
        heroPanY: d[14],
        heroYaw: d[15],
        heroPitch: d[16],
        hoveredNode: Math.round(d[17]),
        hoveredBay: Math.round(d[18]),
        cursorHint: Math.round(d[19]),
        tankScrollX: d[20],
        maxScrollX: d[21],
        manualActive: d[22] !== 0,
        manualTransition: d[23],
        manualSpread: Math.round(d[24]),
      };
    },
  };
}
