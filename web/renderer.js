import * as shaders from './shaders.js';
import { BURST_FLOATS, HEADER_FLOATS, MODEL_FLOATS, ROW_FLOATS, STAGE_FLOATS } from './engine.js';

const SHADOW_SIZE = 2048;
const MAX_GLOWS = 6;

function buildProgram(gl, name) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, shaders[name].vertex], [gl.FRAGMENT_SHADER, shaders[name].fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`Shader ${name} failed: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Shader ${name} failed: ${gl.getProgramInfoLog(program)}`);
  return { program, at: uniform => gl.getUniformLocation(program, uniform) };
}

function uploadMesh(gl, { vertices, indices }, stride, sizes) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  let offset = 0;
  sizes.forEach((size, location) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4);
    offset += size;
  });
  return { array, count: indices.length };
}

export function createRenderer(canvas, engine) {
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) throw new Error('This browser offers no WebGL2. Open the game in a current Chrome, Firefox, or Safari.');
  const programs = Object.fromEntries(['dropletShadow', 'stageShadow', 'brickShadow', 'droplet', 'stage', 'brick', 'bubble', 'burst', 'vialCollar', 'vialFill', 'vialGlass'].map(name => [name, buildProgram(gl, name)]));
  const model = uploadMesh(gl, engine.model, MODEL_FLOATS, [3, 3, 3, 3, 4, 4, 1]);
  const stage = uploadMesh(gl, engine.stage, STAGE_FLOATS, [3, 3]);
  const brick = uploadMesh(gl, engine.brick, STAGE_FLOATS, [3, 3]);
  const vialCollar = uploadMesh(gl, engine.vialCollar, STAGE_FLOATS, [3, 3]);
  const vialFill = uploadMesh(gl, engine.vialFill, STAGE_FLOATS, [3, 3]);
  const vialGlass = uploadMesh(gl, engine.vialGlass, STAGE_FLOATS, [3, 3]);
  const brickPlacements = gl.createBuffer();
  gl.bindVertexArray(brick.array);
  gl.bindBuffer(gl.ARRAY_BUFFER, brickPlacements);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(2, 1);
  const bubble = uploadMesh(gl, engine.bubble, STAGE_FLOATS, [3, 3]);
  const burst = uploadMesh(gl, engine.burst, BURST_FLOATS, [3, 3, 3, 1]);
  const glows = new Float32Array(MAX_GLOWS * 4);

  const poses = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, poses);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const shadows = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadows);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shadowTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadows, 0);

  function collectGlows(numbers, rows) {
    glows.fill(0);
    let slot = 0;
    for (let i = 0; i < rows && slot < MAX_GLOWS; i++) {
      const row = HEADER_FLOATS + i * ROW_FLOATS;
      const shell = numbers[row + 1];
      const swell = numbers[row + 3];
      let strength = 0;
      if (swell > 0.02) strength = swell;
      else if (shell < 0 && -shell < 0.35) strength = (1 + shell / 0.35) * 1.45;
      if (strength <= 0) continue;
      glows[slot * 4] = numbers[row + 7];
      glows[slot * 4 + 1] = numbers[row + 11] + 0.52;
      glows[slot * 4 + 2] = numbers[row + 15];
      glows[slot * 4 + 3] = strength;
      slot++;
    }
  }

  function use(name, numbers) {
    const { program, at } = programs[name];
    gl.useProgram(program);
    gl.uniformMatrix4fv(at('view'), false, numbers.subarray(0, 16));
    gl.uniformMatrix4fv(at('lampView'), false, numbers.subarray(16, 32));
    gl.uniform3fv(at('camera'), numbers.subarray(32, 35));
    gl.uniform3fv(at('lamp'), numbers.subarray(36, 39));
    gl.uniform1i(at('poses'), 0);
    gl.uniform1i(at('shadows'), 1);
    const glowsAt = at('glows');
    if (glowsAt) gl.uniform4fv(glowsAt, glows);
  }

  function drawScene(stageProgram, brickProgram, collarProgram, dropletProgram, numbers, rows, brickCount) {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    use(stageProgram, numbers);
    gl.bindVertexArray(stage.array);
    gl.drawElements(gl.TRIANGLES, stage.count, gl.UNSIGNED_INT, 0);
    if (brickCount > 0) {
      use(brickProgram, numbers);
      gl.bindVertexArray(brick.array);
      gl.drawElementsInstanced(gl.TRIANGLES, brick.count, gl.UNSIGNED_INT, 0, brickCount);
    }
    use(collarProgram, numbers);
    gl.bindVertexArray(vialCollar.array);
    gl.drawElements(gl.TRIANGLES, vialCollar.count, gl.UNSIGNED_INT, 0);
    use(dropletProgram, numbers);
    gl.bindVertexArray(model.array);
    gl.drawElementsInstanced(gl.TRIANGLES, model.count, gl.UNSIGNED_INT, 0, rows);
  }

  function drawBursts(numbers, rows) {
    use('burst', numbers);
    gl.bindVertexArray(burst.array);
    gl.drawElementsInstanced(gl.TRIANGLES, burst.count, gl.UNSIGNED_INT, 0, rows);
  }

  function drawTranslucent(numbers, rows) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    use('vialFill', numbers);
    gl.bindVertexArray(vialFill.array);
    gl.cullFace(gl.FRONT);
    gl.drawElements(gl.TRIANGLES, vialFill.count, gl.UNSIGNED_INT, 0);
    gl.cullFace(gl.BACK);
    gl.drawElements(gl.TRIANGLES, vialFill.count, gl.UNSIGNED_INT, 0);
    use('vialGlass', numbers);
    gl.bindVertexArray(vialGlass.array);
    gl.cullFace(gl.FRONT);
    gl.drawElements(gl.TRIANGLES, vialGlass.count, gl.UNSIGNED_INT, 0);
    gl.cullFace(gl.BACK);
    gl.drawElements(gl.TRIANGLES, vialGlass.count, gl.UNSIGNED_INT, 0);
    use('bubble', numbers);
    gl.bindVertexArray(bubble.array);
    gl.cullFace(gl.FRONT);
    gl.drawElementsInstanced(gl.TRIANGLES, bubble.count, gl.UNSIGNED_INT, 0, rows);
    gl.cullFace(gl.BACK);
    gl.drawElementsInstanced(gl.TRIANGLES, bubble.count, gl.UNSIGNED_INT, 0, rows);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.clearColor(0.03, 0.04, 0.06, 1);

  return function draw({ rows, numbers, brickCount, bricks }) {
    collectGlows(numbers, rows);
    if (brickCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, brickPlacements);
      gl.bufferData(gl.ARRAY_BUFFER, bricks, gl.DYNAMIC_DRAW);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, poses);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ROW_FLOATS / 4, rows, 0, gl.RGBA, gl.FLOAT, numbers.subarray(HEADER_FLOATS));
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    drawScene('stageShadow', 'brickShadow', 'stageShadow', 'dropletShadow', numbers, rows, brickCount);
    gl.bindTexture(gl.TEXTURE_2D, shadows);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    drawScene('stage', 'brick', 'vialCollar', 'droplet', numbers, rows, brickCount);
    drawBursts(numbers, rows);
    drawTranslucent(numbers, rows);
  };
}
