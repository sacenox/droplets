import { transformPoint } from './glb.js';
import * as shaders from './scene-shaders.js';

const SHADOW_SIZE = 2048;
const MAX_GLOWS = 6;
const EMPTY_GLOWS = new Float32Array(MAX_GLOWS * 4);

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
  if (part.name.startsWith('DrawerGlass')) return 0;
  if (part.name === 'TankGlass') return 1;
  if (part.name === 'ExitVialGlass' || part.name === 'SpawnerGlass') return 2;
  if (part.name === 'TankLid') return 3;
  if (part.name === 'TankGlassFront') return 4;
  if (part.name === 'LoupeLens') return 5;
  if (part.material.name === 'Game bubble') return 6;
  return 7;
}

function projectUv(viewProj, point) {
  const x = viewProj[0] * point[0] + viewProj[4] * point[1] + viewProj[8] * point[2] + viewProj[12];
  const y = viewProj[1] * point[0] + viewProj[5] * point[1] + viewProj[9] * point[2] + viewProj[13];
  const w = viewProj[3] * point[0] + viewProj[7] * point[1] + viewProj[11] * point[2] + viewProj[15];
  const inv = Math.abs(w) > 1e-6 ? 1 / w : 1;
  return [(x * inv) * 0.5 + 0.5, (y * inv) * 0.5 + 0.5];
}

export function createRenderer(gl, parts, dynamicTerrain = null, dropletPass = null) {
  const programs = Object.fromEntries([
    'backdrop', 'pbrShadow', 'pbr', 'plasterShadow', 'plaster',
    'dropletShadow', 'droplet', 'burst', 'bubble', 'glass', 'loupeLens', 'present',
  ].map(name => [name, buildProgram(gl, name)]));
  const opaque = parts.filter(p => p.material.alphaMode !== 'BLEND');
  const shadowCasters = opaque.filter(p => p.name !== 'LampBulb' && p.name !== 'CabinetSconceBulb' && !p.name.startsWith('SlotBulb') && !p.name.startsWith('DrawerBulb'));
  const loupeLenses = parts.filter(p => p.name === 'LoupeLens');
  const transparent = parts.filter(p => p.material.alphaMode === 'BLEND' && p.name !== 'LoupeLens');
  const emptyVao = gl.createVertexArray();
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 1);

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

  let targetW = 0;
  let targetH = 0;
  let msaaFbo = null;
  let msaaColor = null;
  let msaaDepth = null;
  let sceneFbo = null;
  let sceneTex = null;

  function ensureTargets(w, h) {
    if (w === targetW && h === targetH && msaaFbo && sceneFbo) return;
    if (msaaFbo) gl.deleteFramebuffer(msaaFbo);
    if (msaaColor) gl.deleteRenderbuffer(msaaColor);
    if (msaaDepth) gl.deleteRenderbuffer(msaaDepth);
    if (sceneFbo) gl.deleteFramebuffer(sceneFbo);
    if (sceneTex) gl.deleteTexture(sceneTex);

    msaaColor = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, msaaColor);
    if (samples > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);

    msaaDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, msaaDepth);
    if (samples > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);

    msaaFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaaColor);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaaDepth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('Scene MSAA framebuffer setup failed.');
    }

    sceneTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    sceneFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('Scene resolve framebuffer setup failed.');
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    targetW = w;
    targetH = h;
  }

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
      if (part.hidden) continue;
      gl.uniformMatrix4fv(modelLoc, false, part.model);
      drawPart(gl, part);
    }
    if (dynamicTerrain && !dynamicTerrain.hidden) {
      const tp = programs.plasterShadow;
      gl.useProgram(tp.program);
      gl.uniformMatrix4fv(tp.at('lampView'), false, lampView);
      dynamicTerrain.draw(gl, true);
    }
    if (dropletPass && !dropletPass.hidden && dropletPass.count > 0) {
      const dp = programs.dropletShadow;
      gl.useProgram(dp.program);
      gl.uniformMatrix4fv(dp.at('lampView'), false, lampView);
      gl.uniform1i(dp.at('poses'), 5);
      dropletPass.bindPoses(gl, 5);
      dropletPass.drawDroplets(gl);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shadowDirty = false;
  }

  function draw(camera, lighting) {
    const { slotLight, drawerLights, cabinetFocus } = lighting;
    const w = gl.canvas.width;
    const h = gl.canvas.height;
    ensureTargets(w, h);
    const hasDroplets = Boolean(dropletPass && !dropletPass.hidden && dropletPass.count > 0);
    if (hasDroplets) dropletPass.uploadPoses(gl);
    const glows = hasDroplets ? dropletPass.glows : EMPTY_GLOWS;
    if (shadowDirty) renderShadowMap(camera.lampView);

    gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
    gl.viewport(0, 0, w, h);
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
    gl.uniform1f(pbrProg.at('cabinetFocus'), cabinetFocus);
    gl.uniform1i(pbrProg.at('drawerLightCount'), drawerLights.count);
    if (drawerLights.count > 0) {
      gl.uniform3fv(pbrProg.at('drawerLightPos[0]'), drawerLights.positions);
      gl.uniform3fv(pbrProg.at('drawerLightColor[0]'), drawerLights.colors);
    }
    gl.uniform1i(pbrProg.at('baseMap'), 0);
    gl.uniform1i(pbrProg.at('mrMap'), 1);
    gl.uniform1i(pbrProg.at('normalMap'), 2);
    gl.uniform1i(pbrProg.at('emissiveMap'), 3);
    gl.uniform1i(pbrProg.at('shadows'), 4);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, shadows);
    const pbrModelLoc = pbrProg.at('model');

    for (const part of opaque) {
      if (part.hidden) continue;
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

    if (dynamicTerrain && !dynamicTerrain.hidden) {
      const tp = programs.plaster;
      gl.useProgram(tp.program);
      gl.enable(gl.CULL_FACE);
      gl.uniformMatrix4fv(tp.at('view'), false, camera.viewProj);
      gl.uniformMatrix4fv(tp.at('lampView'), false, camera.lampView);
      gl.uniform3fv(tp.at('camera'), camera.position);
      gl.uniform3fv(tp.at('slotLightPos'), slotLight.position);
      gl.uniform3fv(tp.at('slotLightColor'), slotLight.color);
      gl.uniform1f(tp.at('cabinetFocus'), cabinetFocus);
      gl.uniform4fv(tp.at('glows[0]'), glows);
      gl.uniform1i(tp.at('shadows'), 4);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, shadows);
      dynamicTerrain.draw(gl, false);
    }

    if (hasDroplets) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      dropletPass.bindPoses(gl, 5);
      const dp = programs.droplet;
      gl.useProgram(dp.program);
      gl.uniformMatrix4fv(dp.at('view'), false, camera.viewProj);
      gl.uniformMatrix4fv(dp.at('lampView'), false, camera.lampView);
      gl.uniform3fv(dp.at('camera'), camera.position);
      gl.uniform1i(dp.at('shadows'), 4);
      gl.uniform1i(dp.at('poses'), 5);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, shadows);
      dropletPass.drawDroplets(gl);

      const bp = programs.burst;
      gl.useProgram(bp.program);
      gl.uniformMatrix4fv(bp.at('view'), false, camera.viewProj);
      gl.uniform3fv(bp.at('camera'), camera.position);
      gl.uniform1i(bp.at('poses'), 5);
      dropletPass.drawBursts(gl);
    }

    const glassProg = programs.glass;
    const glassModelLoc = glassProg.at('model');

    function drawGlass(items) {
      if (items.length === 0) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(glassProg.program);
      gl.uniformMatrix4fv(glassProg.at('view'), false, camera.viewProj);
      gl.uniform3fv(glassProg.at('camera'), camera.position);
      gl.uniform3fv(glassProg.at('slotLightPos'), slotLight.position);
      gl.uniform3fv(glassProg.at('slotLightColor'), slotLight.color);
      gl.uniform1i(glassProg.at('baseMap'), 0);
      for (const { part } of items) {
        const m = part.material;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, m.baseMap);
        gl.uniformMatrix4fv(glassModelLoc, false, part.model);
        gl.uniform4fv(glassProg.at('baseColorFactor'), m.baseColor);
        gl.uniform1f(glassProg.at('roughnessFactor'), m.roughness);
        drawPart(gl, part);
      }
    }

    function drawBubbles() {
      if (!hasDroplets) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.CULL_FACE);
      dropletPass.bindPoses(gl, 5);
      const bub = programs.bubble;
      gl.useProgram(bub.program);
      gl.uniformMatrix4fv(bub.at('view'), false, camera.viewProj);
      gl.uniform3fv(bub.at('camera'), camera.position);
      gl.uniform1i(bub.at('poses'), 5);
      dropletPass.drawBubbles(gl);
      gl.cullFace(gl.BACK);
      gl.disable(gl.CULL_FACE);
    }

    const cam = camera.position;
    const fwd = camera.forward;
    const sorted = transparent.filter(part => !part.hidden).map(part => {
      const c = transformPoint(part.model, part.localCenter);
      const depth = (c[0] - cam[0]) * fwd[0] + (c[1] - cam[1]) * fwd[1] + (c[2] - cam[2]) * fwd[2];
      return { part, depth, layer: glassLayer(part) };
    }).sort((a, b) => (Math.abs(b.depth - a.depth) > 0.12 ? b.depth - a.depth : a.layer - b.layer));

    const visibleLenses = loupeLenses.filter(part => !part.hidden);
    if (visibleLenses.length > 0) {
      const frontHemisphere = fwd[2] < 0;
      const tankInterior = [];
      const tankFront = [];
      const afterLens = [];
      for (const item of sorted) {
        if (item.part.name.startsWith('Ampoule') === frontHemisphere) afterLens.push(item);
        else if (item.part.name === 'TankGlassFront') tankFront.push(item);
        else tankInterior.push(item);
      }
      drawGlass(tankInterior);
      drawBubbles();
      drawGlass(tankFront);

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneFbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

      gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      const lensProg = programs.loupeLens;
      gl.useProgram(lensProg.program);
      gl.uniformMatrix4fv(lensProg.at('view'), false, camera.viewProj);
      gl.uniform3fv(lensProg.at('camera'), camera.position);
      gl.uniform3fv(lensProg.at('slotLightPos'), slotLight.position);
      gl.uniform3fv(lensProg.at('slotLightColor'), slotLight.color);
      gl.uniform2f(lensProg.at('resolution'), w, h);
      gl.uniform1i(lensProg.at('sceneMap'), 0);
      gl.uniform1i(lensProg.at('baseMap'), 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      const lensModelLoc = lensProg.at('model');
      const lensCenterLoc = lensProg.at('lensCenterUv');
      for (const part of visibleLenses) {
        const centerWorld = transformPoint(part.model, part.localCenter);
        const centerUv = projectUv(camera.viewProj, centerWorld);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, part.material.baseMap);
        gl.uniformMatrix4fv(lensModelLoc, false, part.model);
        gl.uniform2f(lensCenterLoc, centerUv[0], centerUv[1]);
        gl.uniform1f(lensProg.at('roughnessFactor'), part.material.roughness);
        drawPart(gl, part);
      }
      drawGlass(afterLens);
    } else {
      const tankInterior = sorted.filter(item => item.part.name !== 'TankGlassFront');
      const tankFront = sorted.filter(item => item.part.name === 'TankGlassFront');
      drawGlass(tankInterior);
      drawBubbles();
      drawGlass(tankFront);
    }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneFbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    const presentProg = programs.present;
    gl.useProgram(presentProg.program);
    gl.uniform1i(presentProg.at('sourceMap'), 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  draw.invalidateShadows = () => { shadowDirty = true; };
  return draw;
}
