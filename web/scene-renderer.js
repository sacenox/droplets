import { transformPoint } from './glb.js';
import * as shaders from './scene-shaders.js';

const SHADOW_SIZE = 2048;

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
  const cache = new Map();
  return {
    program,
    at(uniform) {
      if (!cache.has(uniform)) cache.set(uniform, gl.getUniformLocation(program, uniform));
      return cache.get(uniform);
    },
  };
}

function drawPart(gl, part) {
  gl.bindVertexArray(part.vao);
  if (part.indexType) gl.drawElements(gl.TRIANGLES, part.count, part.indexType, 0);
  else gl.drawArrays(gl.TRIANGLES, 0, part.count);
}

function glassLayer(part) {
  if (part.material.name === 'Game bubble') return 0;
  if (part.name === 'TankGlass') return 1;
  if (part.name === 'ExitVialGlass' || part.name === 'SpawnerGlass') return 2;
  if (part.name === 'TankLid') return 3;
  if (part.name === 'TankGlassFront') return 4;
  if (part.name === 'LoupeLens') return 5;
  return 6;
}

export function createRenderer(gl, parts) {
  const programs = Object.fromEntries(['backdrop', 'pbrShadow', 'pbr', 'glass'].map(name => [name, buildProgram(gl, name)]));
  const opaque = parts.filter(p => p.material.alphaMode !== 'BLEND');
  const shadowCasters = opaque.filter(p => p.name !== 'LampBulb' && !p.name.startsWith('SlotBulb'));
  const transparent = parts.filter(p => p.material.alphaMode === 'BLEND');
  const emptyVao = gl.createVertexArray();

  const shadows = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadows);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const shadowTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadows, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  let shadowDirty = true;

  function renderShadowMap(lampView) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const prog = programs.pbrShadow;
    gl.useProgram(prog.program);
    gl.uniformMatrix4fv(prog.at('lampView'), false, lampView);
    const modelLoc = prog.at('model');
    for (const part of shadowCasters) {
      gl.uniformMatrix4fv(modelLoc, false, part.model);
      drawPart(gl, part);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shadowDirty = false;
  }

  function draw(camera, slotLight) {
    if (shadowDirty) renderShadowMap(camera.lampView);

    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clearColor(0.02, 0.035, 0.05, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.useProgram(programs.backdrop.program);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    const pbrProg = programs.pbr;
    gl.useProgram(pbrProg.program);
    gl.uniformMatrix4fv(pbrProg.at('view'), false, camera.viewProj);
    gl.uniformMatrix4fv(pbrProg.at('lampView'), false, camera.lampView);
    gl.uniform3fv(pbrProg.at('camera'), camera.position);
    gl.uniform3fv(pbrProg.at('slotLightPos'), slotLight.position);
    gl.uniform3fv(pbrProg.at('slotLightColor'), slotLight.color);
    gl.uniform1i(pbrProg.at('baseMap'), 0);
    gl.uniform1i(pbrProg.at('mrMap'), 1);
    gl.uniform1i(pbrProg.at('normalMap'), 2);
    gl.uniform1i(pbrProg.at('emissiveMap'), 3);
    gl.uniform1i(pbrProg.at('shadows'), 4);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, shadows);
    const pbrModelLoc = pbrProg.at('model');

    for (const part of opaque) {
      const m = part.material;
      if (m.doubleSided) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);
      gl.uniformMatrix4fv(pbrModelLoc, false, part.model);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, m.baseMap);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, m.mrMap);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, m.normalMap);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, m.emissiveMap);
      gl.uniform4fv(pbrProg.at('baseColorFactor'), m.baseColor);
      gl.uniform1f(pbrProg.at('metallicFactor'), m.metallic);
      gl.uniform1f(pbrProg.at('roughnessFactor'), m.roughness);
      gl.uniform3fv(pbrProg.at('emissiveFactor'), m.emissive);
      gl.uniform1f(pbrProg.at('normalScale'), m.normalScale);
      gl.uniform1f(pbrProg.at('hasNormalMap'), m.hasNormalMap ? 1.0 : 0.0);
      drawPart(gl, part);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    const glassProg = programs.glass;
    gl.useProgram(glassProg.program);
    gl.uniformMatrix4fv(glassProg.at('view'), false, camera.viewProj);
    gl.uniform3fv(glassProg.at('camera'), camera.position);
    gl.uniform3fv(glassProg.at('slotLightPos'), slotLight.position);
    gl.uniform3fv(glassProg.at('slotLightColor'), slotLight.color);
    gl.uniform1i(glassProg.at('baseMap'), 0);
    const glassModelLoc = glassProg.at('model');

    const cam = camera.position;
    const fwd = camera.forward;
    const sorted = transparent.map(part => {
      const c = transformPoint(part.model, part.localCenter);
      const depth = (c[0] - cam[0]) * fwd[0] + (c[1] - cam[1]) * fwd[1] + (c[2] - cam[2]) * fwd[2];
      return { part, depth, layer: glassLayer(part) };
    }).sort((a, b) => (Math.abs(b.depth - a.depth) > 0.12 ? b.depth - a.depth : a.layer - b.layer));

    for (const { part } of sorted) {
      const m = part.material;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, m.baseMap);
      gl.uniformMatrix4fv(glassModelLoc, false, part.model);
      gl.uniform4fv(glassProg.at('baseColorFactor'), m.baseColor);
      gl.uniform1f(glassProg.at('roughnessFactor'), m.roughness);
      drawPart(gl, part);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  draw.invalidateShadows = () => { shadowDirty = true; };
  return draw;
}
