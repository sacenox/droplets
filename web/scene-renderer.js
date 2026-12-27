import { transformPoint } from './glb.js';
import * as shaders from './scene-shaders.js';

const SHADOW_SIZE = 2048;
const MAX_GLOWS = 6;
const EMPTY_GLOWS = new Float32Array(MAX_GLOWS * 4);

function buildProgram(gl, name, uniformNames = [], samplers = null) {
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
  const loc = {};
  for (const u of uniformNames) loc[u.replace('[0]', '')] = gl.getUniformLocation(program, u);
  if (samplers) {
    gl.useProgram(program);
    for (const [u, unit] of Object.entries(samplers)) gl.uniform1i(gl.getUniformLocation(program, u), unit);
  }
  return { program, loc };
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

function projectBounds(viewProj, parts, w, h) {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (const part of parts) {
    const lo = part.localMin;
    const hi = part.localMax;
    for (let ix = 0; ix < 2; ix++) {
      const lx = ix ? hi[0] : lo[0];
      for (let iy = 0; iy < 2; iy++) {
        const ly = iy ? hi[1] : lo[1];
        for (let iz = 0; iz < 2; iz++) {
          const p = transformPoint(part.model, [lx, ly, iz ? hi[2] : lo[2]]);
          const cw = viewProj[3] * p[0] + viewProj[7] * p[1] + viewProj[11] * p[2] + viewProj[15];
          if (cw <= 0.001) return [0, 0, w, h];
          const inv = 1 / cw;
          const cx = ((viewProj[0] * p[0] + viewProj[4] * p[1] + viewProj[8] * p[2] + viewProj[12]) * inv * 0.5 + 0.5) * w;
          const cy = ((viewProj[1] * p[0] + viewProj[5] * p[1] + viewProj[9] * p[2] + viewProj[13]) * inv * 0.5 + 0.5) * h;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
        }
      }
    }
  }
  const pad = 4;
  return [
    Math.max(0, Math.floor(minX) - pad),
    Math.max(0, Math.floor(minY) - pad),
    Math.min(w, Math.ceil(maxX) + pad),
    Math.min(h, Math.ceil(maxY) + pad),
  ];
}

export function createRenderer(gl, parts, dynamicTerrain = null, dropletPass = null) {
  const programs = {
    backdrop: buildProgram(gl, 'backdrop'),
    pbrShadow: buildProgram(gl, 'pbrShadow', ['lampView', 'model']),
    pbr: buildProgram(
      gl,
      'pbr',
      [
        'view', 'lampView', 'camera', 'slotLightPos', 'slotLightColor', 'cabinetFocus',
        'drawerLightCount', 'drawerLightPos[0]', 'drawerLightColor[0]', 'model',
        'baseColorFactor', 'metallicFactor', 'roughnessFactor', 'emissiveFactor', 'normalScale', 'hasNormalMap',
      ],
      { baseMap: 0, mrMap: 1, normalMap: 2, emissiveMap: 3, shadows: 4 },
    ),
    plasterShadow: buildProgram(gl, 'plasterShadow', ['lampView']),
    plaster: buildProgram(
      gl,
      'plaster',
      ['view', 'lampView', 'camera', 'slotLightPos', 'slotLightColor', 'cabinetFocus', 'glows[0]'],
      { shadows: 4 },
    ),
    dropletShadow: buildProgram(gl, 'dropletShadow', ['lampView'], { poses: 5 }),
    droplet: buildProgram(gl, 'droplet', ['view', 'lampView', 'camera'], { shadows: 4, poses: 5 }),
    burst: buildProgram(gl, 'burst', ['view', 'camera'], { poses: 5 }),
    bubble: buildProgram(gl, 'bubble', ['view', 'camera'], { poses: 5 }),
    glass: buildProgram(
      gl,
      'glass',
      ['view', 'camera', 'slotLightPos', 'slotLightColor', 'model', 'baseColorFactor', 'roughnessFactor'],
      { baseMap: 0 },
    ),
    loupeLens: buildProgram(
      gl,
      'loupeLens',
      ['view', 'camera', 'slotLightPos', 'slotLightColor', 'resolution', 'model', 'lensCenterUv', 'roughnessFactor'],
      { sceneMap: 0, baseMap: 1 },
    ),
  };

  const materialIds = new Map();
  let nextMaterialId = 0;
  for (const part of parts) {
    if (!materialIds.has(part.material)) materialIds.set(part.material, nextMaterialId++);
  }

  const opaque = parts
    .filter(p => p.material.alphaMode !== 'BLEND')
    .sort((a, b) => {
      const ds = (a.material.doubleSided ? 1 : 0) - (b.material.doubleSided ? 1 : 0);
      return ds !== 0 ? ds : materialIds.get(a.material) - materialIds.get(b.material);
    });
  const shadowCasters = opaque.filter(
    p => p.name !== 'LampBulb' && p.name !== 'CabinetSconceBulb' && !p.name.startsWith('SlotBulb') && !p.name.startsWith('DrawerBulb'),
  );
  const staticShadowCasters = shadowCasters.filter(p => !p.name.startsWith('Loupe'));
  const dynamicShadowCasters = shadowCasters.filter(p => p.name.startsWith('Loupe'));
  const loupeLenses = parts.filter(p => p.name === 'LoupeLens');
  const transparent = parts.filter(p => p.material.alphaMode === 'BLEND' && p.name !== 'LoupeLens');
  const emptyVao = gl.createVertexArray();
  const samples = Math.min(2, gl.getParameter(gl.MAX_SAMPLES) || 1);

  const staticShadowDepth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, staticShadowDepth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  const staticShadowTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, staticShadowTarget);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, staticShadowDepth);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('Static shadow framebuffer setup failed.');
  }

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
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('Shadow framebuffer setup failed.');
  }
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
    if (samples > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGB8, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGB8, w, h);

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
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB8, w, h);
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

  let staticShadowDirty = true;
  let shadowDirty = true;

  function renderShadowMap(lampView) {
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    const pbrShadow = programs.pbrShadow;
    if (staticShadowDirty) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, staticShadowTarget);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(pbrShadow.program);
      gl.uniformMatrix4fv(pbrShadow.loc.lampView, false, lampView);
      const modelLoc = pbrShadow.loc.model;
      for (const part of staticShadowCasters) {
        if (part.hidden) continue;
        gl.uniformMatrix4fv(modelLoc, false, part.model);
        drawPart(gl, part);
      }
      if (dynamicTerrain && !dynamicTerrain.hidden) {
        const tp = programs.plasterShadow;
        gl.useProgram(tp.program);
        gl.uniformMatrix4fv(tp.loc.lampView, false, lampView);
        dynamicTerrain.draw(gl, true);
      }
      staticShadowDirty = false;
    }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, staticShadowTarget);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, shadowTarget);
    gl.blitFramebuffer(0, 0, SHADOW_SIZE, SHADOW_SIZE, 0, 0, SHADOW_SIZE, SHADOW_SIZE, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);

    let pbrBound = false;
    const dynModelLoc = pbrShadow.loc.model;
    for (const part of dynamicShadowCasters) {
      if (part.hidden) continue;
      if (!pbrBound) {
        gl.useProgram(pbrShadow.program);
        gl.uniformMatrix4fv(pbrShadow.loc.lampView, false, lampView);
        pbrBound = true;
      }
      gl.uniformMatrix4fv(dynModelLoc, false, part.model);
      drawPart(gl, part);
    }
    if (dropletPass && !dropletPass.hidden && dropletPass.count > 0) {
      const dp = programs.dropletShadow;
      gl.useProgram(dp.program);
      gl.uniformMatrix4fv(dp.loc.lampView, false, lampView);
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

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, shadows);

    const pbrProg = programs.pbr;
    const pbrLoc = pbrProg.loc;
    gl.useProgram(pbrProg.program);
    gl.uniformMatrix4fv(pbrLoc.view, false, camera.viewProj);
    gl.uniformMatrix4fv(pbrLoc.lampView, false, camera.lampView);
    gl.uniform3fv(pbrLoc.camera, camera.position);
    gl.uniform3fv(pbrLoc.slotLightPos, slotLight.position);
    gl.uniform3fv(pbrLoc.slotLightColor, slotLight.color);
    gl.uniform1f(pbrLoc.cabinetFocus, cabinetFocus);
    gl.uniform1i(pbrLoc.drawerLightCount, drawerLights.count);
    if (drawerLights.count > 0) {
      gl.uniform3fv(pbrLoc.drawerLightPos, drawerLights.positions);
      gl.uniform3fv(pbrLoc.drawerLightColor, drawerLights.colors);
    }

    let cullEnabled = true;
    let lastMat = null;
    let lastBaseMap = null;
    let lastMrMap = null;
    let lastNormalMap = null;
    let lastEmissiveMap = null;

    for (const part of opaque) {
      if (part.hidden) continue;
      const m = part.material;
      const wantCull = !m.doubleSided;
      if (wantCull !== cullEnabled) {
        if (wantCull) gl.enable(gl.CULL_FACE);
        else gl.disable(gl.CULL_FACE);
        cullEnabled = wantCull;
      }
      if (m !== lastMat) {
        if (m.baseMap !== lastBaseMap) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, m.baseMap);
          lastBaseMap = m.baseMap;
        }
        if (m.mrMap !== lastMrMap) {
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, m.mrMap);
          lastMrMap = m.mrMap;
        }
        if (m.normalMap !== lastNormalMap) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, m.normalMap);
          lastNormalMap = m.normalMap;
        }
        if (m.emissiveMap !== lastEmissiveMap) {
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, m.emissiveMap);
          lastEmissiveMap = m.emissiveMap;
        }
        gl.uniform4fv(pbrLoc.baseColorFactor, m.baseColor);
        gl.uniform1f(pbrLoc.metallicFactor, m.metallic);
        gl.uniform1f(pbrLoc.roughnessFactor, m.roughness);
        gl.uniform3fv(pbrLoc.emissiveFactor, m.emissive);
        gl.uniform1f(pbrLoc.normalScale, m.normalScale);
        gl.uniform1f(pbrLoc.hasNormalMap, m.hasNormalMap ? 1.0 : 0.0);
        lastMat = m;
      }
      gl.uniformMatrix4fv(pbrLoc.model, false, part.model);
      drawPart(gl, part);
    }

    if (!cullEnabled) gl.enable(gl.CULL_FACE);

    if (dynamicTerrain && !dynamicTerrain.hidden) {
      const tp = programs.plaster;
      gl.useProgram(tp.program);
      gl.uniformMatrix4fv(tp.loc.view, false, camera.viewProj);
      gl.uniformMatrix4fv(tp.loc.lampView, false, camera.lampView);
      gl.uniform3fv(tp.loc.camera, camera.position);
      gl.uniform3fv(tp.loc.slotLightPos, slotLight.position);
      gl.uniform3fv(tp.loc.slotLightColor, slotLight.color);
      gl.uniform1f(tp.loc.cabinetFocus, cabinetFocus);
      gl.uniform4fv(tp.loc.glows, glows);
      dynamicTerrain.draw(gl, false);
    }

    if (hasDroplets) {
      const dp = programs.droplet;
      gl.useProgram(dp.program);
      gl.uniformMatrix4fv(dp.loc.view, false, camera.viewProj);
      gl.uniformMatrix4fv(dp.loc.lampView, false, camera.lampView);
      gl.uniform3fv(dp.loc.camera, camera.position);
      dropletPass.drawDroplets(gl);

      if (dropletPass.hasBursts) {
        const bp = programs.burst;
        gl.useProgram(bp.program);
        gl.uniformMatrix4fv(bp.loc.view, false, camera.viewProj);
        gl.uniform3fv(bp.loc.camera, camera.position);
        dropletPass.drawBursts(gl);
      }
    }

    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(programs.backdrop.program);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);

    const glassProg = programs.glass;
    const glassLoc = glassProg.loc;

    function drawGlass(items) {
      if (items.length === 0) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(glassProg.program);
      gl.uniformMatrix4fv(glassLoc.view, false, camera.viewProj);
      gl.uniform3fv(glassLoc.camera, camera.position);
      gl.uniform3fv(glassLoc.slotLightPos, slotLight.position);
      gl.uniform3fv(glassLoc.slotLightColor, slotLight.color);
      gl.activeTexture(gl.TEXTURE0);
      let lastGlassMat = null;
      let lastGlassMap = null;
      for (const { part } of items) {
        const m = part.material;
        if (m !== lastGlassMat) {
          if (m.baseMap !== lastGlassMap) {
            gl.bindTexture(gl.TEXTURE_2D, m.baseMap);
            lastGlassMap = m.baseMap;
          }
          gl.uniform4fv(glassLoc.baseColorFactor, m.baseColor);
          gl.uniform1f(glassLoc.roughnessFactor, m.roughness);
          lastGlassMat = m;
        }
        gl.uniformMatrix4fv(glassLoc.model, false, part.model);
        drawPart(gl, part);
      }
    }

    function drawBubbles() {
      if (!hasDroplets || !dropletPass.hasBubbles) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.CULL_FACE);
      const bub = programs.bubble;
      gl.useProgram(bub.program);
      gl.uniformMatrix4fv(bub.loc.view, false, camera.viewProj);
      gl.uniform3fv(bub.loc.camera, camera.position);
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

      const [bx0, by0, bx1, by1] = projectBounds(camera.viewProj, visibleLenses, w, h);
      if (bx1 > bx0 && by1 > by0) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneFbo);
        gl.blitFramebuffer(bx0, by0, bx1, by1, bx0, by0, bx1, by1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      const lensProg = programs.loupeLens;
      const lensLoc = lensProg.loc;
      gl.useProgram(lensProg.program);
      gl.uniformMatrix4fv(lensLoc.view, false, camera.viewProj);
      gl.uniform3fv(lensLoc.camera, camera.position);
      gl.uniform3fv(lensLoc.slotLightPos, slotLight.position);
      gl.uniform3fv(lensLoc.slotLightColor, slotLight.color);
      gl.uniform2f(lensLoc.resolution, w, h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      for (const part of visibleLenses) {
        const centerWorld = transformPoint(part.model, part.localCenter);
        const centerUv = projectUv(camera.viewProj, centerWorld);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, part.material.baseMap);
        gl.uniformMatrix4fv(lensLoc.model, false, part.model);
        gl.uniform2f(lensLoc.lensCenterUv, centerUv[0], centerUv[1]);
        gl.uniform1f(lensLoc.roughnessFactor, part.material.roughness);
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
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  draw.invalidateStaticShadows = () => {
    staticShadowDirty = true;
    shadowDirty = true;
  };
  draw.invalidateDynamicShadows = () => {
    shadowDirty = true;
  };
  return draw;
}
