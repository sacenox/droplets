const MODEL_VERTICES = 8192;
const MODEL_INDICES = 32768;
const STAGE_VERTICES = 8192;
const STAGE_INDICES = 16384;
const MOST_BRICKS = 32;
const PROBLEM_BYTES = 512;

export const MODEL_FLOATS = 21;
export const STAGE_FLOATS = 6;
export const BURST_FLOATS = 10;
export const HEADER_FLOATS = 40;
export const ROW_FLOATS = 88;
export const STEP_SECONDS = 1 / 60;

async function fetchBytes(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Loading ${path} failed with status ${response.status}. Run scripts/build.sh.`);
  return response.arrayBuffer();
}

export async function loadEngine(count) {
  const [code, modelFile] = await Promise.all([fetchBytes('droplets.wasm'), fetchBytes('models/droplet.glb')]);
  const { instance } = await WebAssembly.instantiate(code, {});
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();

  function reserve(bytes) {
    const at = blood.blood_alloc(bytes, 16) >>> 0;
    if (!at) throw new Error(`The game could not reserve ${bytes} bytes. Close other tabs and reload.`);
    return at;
  }
  const floats = (at, length) => new Float32Array(blood.memory.buffer, at, length);
  const wholes = (at, length) => new Uint32Array(blood.memory.buffer, at, length);

  const modelSize = modelFile.byteLength;
  const model = reserve(modelSize);
  new Uint8Array(blood.memory.buffer, model, modelSize).set(new Uint8Array(modelFile));
  const problem = reserve(PROBLEM_BYTES);
  function check(length) {
    if (length > 0) throw new Error(new TextDecoder().decode(new Uint8Array(blood.memory.buffer, problem, length)));
  }

  const game = reserve(blood.droplets_game_bytes());
  check(blood.droplets_start(game, model, modelSize, count, problem, PROBLEM_BYTES));
  const frameFloats = HEADER_FLOATS + ROW_FLOATS * count;
  const frame = reserve(frameFloats * 4);
  const brickFloats = MOST_BRICKS * 4;
  const bricks = reserve(brickFloats * 4);

  function mesh(vertexFloats, indexCount, write) {
    const vertices = reserve(vertexFloats * 4);
    const indices = reserve(indexCount * 4);
    const used = write(vertices, vertexFloats, indices, indexCount);
    check(-used);
    const copy = { vertices: floats(vertices, vertexFloats).slice(), indices: wholes(indices, used).slice() };
    blood.blood_free(vertices, vertexFloats * 4);
    blood.blood_free(indices, indexCount * 4);
    return copy;
  }

  return {
    model: mesh(MODEL_VERTICES * MODEL_FLOATS, MODEL_INDICES, (...room) => blood.droplets_model(model, modelSize, ...room, problem, PROBLEM_BYTES)),
    stage: mesh(STAGE_VERTICES * STAGE_FLOATS, STAGE_INDICES, (...room) => blood.droplets_stage(...room)),
    bubble: mesh(STAGE_VERTICES * STAGE_FLOATS, STAGE_INDICES, (...room) => blood.droplets_bubble(...room)),
    burst: mesh(STAGE_VERTICES * BURST_FLOATS, STAGE_INDICES, (...room) => blood.droplets_burst(...room)),
    brick: mesh(STAGE_VERTICES * STAGE_FLOATS, STAGE_INDICES, (...room) => blood.droplets_brick(...room)),
    vialCollar: mesh(STAGE_VERTICES * STAGE_FLOATS, STAGE_INDICES, (...room) => blood.droplets_vial_collar(...room)),
    vialFill: mesh(STAGE_VERTICES * STAGE_FLOATS, STAGE_INDICES, (...room) => blood.droplets_vial_fill(...room)),
    vialGlass: mesh(STAGE_VERTICES * STAGE_FLOATS, STAGE_INDICES, (...room) => blood.droplets_vial_glass(...room)),
    advance: () => blood.droplets_advance(game),
    frame(aspect, view, ahead) {
      const rows = blood.droplets_frame(game, aspect, view.x, view.y, view.z, view.yaw, view.pitch, view.height, ahead, frame, frameFloats);
      const brickCount = blood.droplets_bricks(game, ahead, bricks, brickFloats);
      return { rows, numbers: floats(frame, frameFloats), brickCount, bricks: floats(bricks, brickCount * 4) };
    },
  };
}
