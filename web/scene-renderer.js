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

function fluidDescriptor(name) {
  if (name === 'SourceVialBlood') return { kind: 0, radius: 0.92, density: 1.08, vessel: 0, overlay: false };
  if (name.startsWith('SpawnerBlood')) return { kind: 0, radius: 0.212, density: 0.88, vessel: 1, overlay: false };
  if (name.startsWith('ExitVialFill')) return { kind: 0, radius: 0.495, density: 0.98, vessel: 2, overlay: false };
  if (name.startsWith('SpawnerDrop')) return { kind: 1, radius: 0.060, density: 1.0, vessel: 1, overlay: false };
  if (name === 'SourceVialMeniscus') return { kind: 2, radius: 0.925, density: 1.08, vessel: 0, overlay: false };
  if (name.startsWith('SpawnerMeniscus')) return { kind: 2, radius: 0.215, density: 0.90, vessel: 1, overlay: false };
  if (name.startsWith('ExitVialMeniscus')) return { kind: 2, radius: 0.498, density: 0.98, vessel: 2, overlay: false };
  if (name.startsWith('SourceVialBubble')) return { kind: 3, radius: 0.115, density: 1.0, vessel: 0, overlay: true };
  if (name.startsWith('SpawnerBubble')) return { kind: 3, radius: 0.025, density: 1.0, vessel: 1, overlay: true };
  if (name.startsWith('ExitVialBubble')) return { kind: 3, radius: 0.054, density: 1.0, vessel: 2, overlay: true };
  if (name.startsWith('SourceVialRipple')) return { kind: 4, radius: 0.24, density: 1.0, vessel: 0, overlay: true };
  if (name.startsWith('ExitVialRipple')) return { kind: 4, radius: 0.32, density: 1.0, vessel: 2, overlay: true };
  return null;
}

function glassLayer(part) {
  if (part.name.startsWith('DrawerGlass')) return 0;
  if (part.name === 'TankGlass') return 1;
  if (part.name.startsWith('ExitVialGlass') || part.name.startsWith('SpawnerGlass') || part.name === 'SourceVialGlass') return 2;
  if (part.name === 'TankLid') return 3;
  if (part.name === 'TankGlassFront') return 4;
  if (part.name === 'LoupeLens') return 5;
  if (part.material.name === 'Game bubble') return 6;
  return 7;
}

function isInTankClipPart(name) {
  return name.startsWith('Trap')
    || (name.startsWith('Spawner') && name !== 'SpawnerManifold' && name !== 'SpawnerTube')
    || name.startsWith('ExitVial');
}

function projectUv(viewProj, m, lc, out) {
  const px = m[0] * lc[0] + m[4] * lc[1] + m[8] * lc[2] + m[12];
  const py = m[1] * lc[0] + m[5] * lc[1] + m[9] * lc[2] + m[13];
  const pz = m[2] * lc[0] + m[6] * lc[1] + m[10] * lc[2] + m[14];
  const x = viewProj[0] * px + viewProj[4] * py + viewProj[8] * pz + viewProj[12];
  const y = viewProj[1] * px + viewProj[5] * py + viewProj[9] * pz + viewProj[13];
  const w = viewProj[3] * px + viewProj[7] * py + viewProj[11] * pz + viewProj[15];
  const inv = Math.abs(w) > 1e-6 ? 1 / w : 1;
  out[0] = (x * inv) * 0.5 + 0.5;
  out[1] = (y * inv) * 0.5 + 0.5;
}

function projectBounds(viewProj, parts, w, h, out) {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let pi = 0; pi < parts.length; pi++) {
    const part = parts[pi];
    const m = part.model;
    const lo = part.localMin;
    const hi = part.localMax;
    for (let ix = 0; ix < 2; ix++) {
      const lx = ix ? hi[0] : lo[0];
      for (let iy = 0; iy < 2; iy++) {
        const ly = iy ? hi[1] : lo[1];
        for (let iz = 0; iz < 2; iz++) {
          const lz = iz ? hi[2] : lo[2];
          const px = m[0] * lx + m[4] * ly + m[8] * lz + m[12];
          const py = m[1] * lx + m[5] * ly + m[9] * lz + m[13];
          const pz = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
          const cw = viewProj[3] * px + viewProj[7] * py + viewProj[11] * pz + viewProj[15];
          if (cw <= 0.001) {
            out[0] = 0;
            out[1] = 0;
            out[2] = w;
            out[3] = h;
            return;
          }
          const inv = 1 / cw;
          const cx = ((viewProj[0] * px + viewProj[4] * py + viewProj[8] * pz + viewProj[12]) * inv * 0.5 + 0.5) * w;
          const cy = ((viewProj[1] * px + viewProj[5] * py + viewProj[9] * pz + viewProj[13]) * inv * 0.5 + 0.5) * h;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
        }
      }
    }
  }
  const pad = 4;
  out[0] = Math.max(0, Math.floor(minX) - pad);
  out[1] = Math.max(0, Math.floor(minY) - pad);
  out[2] = Math.min(w, Math.ceil(maxX) + pad);
  out[3] = Math.min(h, Math.ceil(maxY) + pad);
}

function compareGlass(a, b) {
  return Math.abs(b.depth - a.depth) > 0.12 ? b.depth - a.depth : a.layer - b.layer;
}

export function createRenderer(gl, parts, dynamicTerrain = null, dropletPass = null, cabinetPass = null) {
  const programs = {
    backdrop: buildProgram(gl, 'backdrop'),
    studioRoom: buildProgram(gl, 'studioRoom', ['view', 'lampView', 'camera', 'cabinetFocus'], { shadows: 4, shadowsRaw: 7 }),
    pbrShadow: buildProgram(gl, 'pbrShadow', ['lampView', 'model', 'clipX']),
    pbrInstShadow: buildProgram(gl, 'pbrInstShadow', ['lampView']),
    pbr: buildProgram(
      gl,
      'pbr',
      [
        'view', 'lampView', 'camera', 'slotLightPos', 'slotLightColor', 'hoverLightPos', 'hoverLightColor', 'cabinetFocus',
        'drawerLightCount', 'drawerLightPos[0]', 'drawerLightColor[0]', 'model', 'clipX',
        'baseColorFactor', 'metallicFactor', 'roughnessFactor', 'emissiveFactor', 'normalScale', 'hasNormalMap',
      ],
      { baseMap: 0, mrMap: 1, normalMap: 2, emissiveMap: 3, shadows: 4, shadowsRaw: 7 },
    ),
    pbrInst: buildProgram(
      gl,
      'pbrInst',
      [
        'view', 'lampView', 'camera', 'slotLightPos', 'slotLightColor', 'hoverLightPos', 'hoverLightColor', 'cabinetFocus',
        'drawerLightCount', 'drawerLightPos[0]', 'drawerLightColor[0]', 'labelRect',
        'baseColorFactor', 'metallicFactor', 'roughnessFactor', 'emissiveFactor', 'normalScale', 'hasNormalMap',
      ],
      { baseMap: 0, mrMap: 1, normalMap: 2, emissiveMap: 3, shadows: 4, labelAtlas: 6, shadowsRaw: 7 },
    ),
    plasterShadow: buildProgram(gl, 'plasterShadow', ['lampView', 'tankScrollX', 'tankClipX']),
    plaster: buildProgram(
      gl,
      'plaster',
      ['view', 'lampView', 'camera', 'slotLightPos', 'slotLightColor', 'cabinetFocus', 'tankScrollX', 'tankClipX', 'glows[0]'],
      { shadows: 4, shadowsRaw: 7 },
    ),
    dropletShadow: buildProgram(gl, 'dropletShadow', ['lampView', 'tankClipX'], { poses: 5 }),
    droplet: buildProgram(gl, 'droplet', ['view', 'lampView', 'camera', 'tankClipX'], { shadows: 4, poses: 5, shadowsRaw: 7 }),
    burst: buildProgram(gl, 'burst', ['view', 'camera', 'tankClipX'], { poses: 5 }),
    bubble: buildProgram(gl, 'bubble', ['view', 'camera', 'tankClipX'], { poses: 5 }),
    bloodFluid: buildProgram(gl, 'bloodFluid', ['view', 'lampView', 'camera', 'model', 'fluidParams', 'fluidClock', 'clipX'], { shadows: 4, shadowsRaw: 7 }),
    glass: buildProgram(
      gl,
      'glass',
      ['view', 'camera', 'slotLightPos', 'slotLightColor', 'hoverLightPos', 'hoverLightColor', 'model', 'baseColorFactor', 'roughnessFactor', 'clipX'],
      { baseMap: 0 },
    ),
    glassInst: buildProgram(
      gl,
      'glassInst',
      ['view', 'camera', 'slotLightPos', 'slotLightColor', 'baseColorFactor', 'roughnessFactor'],
      { baseMap: 0 },
    ),
    loupeLens: buildProgram(
      gl,
      'loupeLens',
      ['view', 'camera', 'slotLightPos', 'slotLightColor', 'resolution', 'model', 'lensCenterUv', 'lensTarget', 'roughnessFactor'],
      { sceneMap: 0, baseMap: 1 },
    ),
  };

  const materialIds = new Map();
  let nextMaterialId = 0;
  for (const part of parts) {
    part.clipInTank = isInTankClipPart(part.name);
    if (!materialIds.has(part.material)) materialIds.set(part.material, nextMaterialId++);
  }

  const fluidOpaque = [];
  const fluidOverlay = [];
  const nonFluidOpaque = [];
  for (const part of parts) {
    if (part.material.alphaMode === 'BLEND') continue;
    const desc = fluidDescriptor(part.name);
    if (desc) {
      if (desc.overlay) fluidOverlay.push({ part, desc });
      else fluidOpaque.push({ part, desc });
    } else {
      nonFluidOpaque.push(part);
    }
  }
  const opaque = nonFluidOpaque.sort((a, b) => {
    const ds = (a.material.doubleSided ? 1 : 0) - (b.material.doubleSided ? 1 : 0);
    return ds !== 0 ? ds : materialIds.get(a.material) - materialIds.get(b.material);
  });
  const allSolid = [...opaque, ...fluidOpaque.map(f => f.part)];
  const shadowCasters = allSolid.filter(
    p => p.name !== 'LampBulb'
      && p.name !== 'CabinetSconceBulb'
      && !p.name.startsWith('SlotBulb')
      && !p.name.startsWith('DrawerBulb')
      && !p.name.startsWith('TrapBurnerCoils')
      && !p.name.startsWith('TrapTroughLiquid')
      && p.name !== 'SourceVialNeedle'
      && p.name !== 'SourceVialMeniscus'
      && !p.name.startsWith('SpawnerMeniscus')
      && !p.name.startsWith('SpawnerDrop')
      && !p.name.startsWith('ExitVialMeniscus'),
  );
  const staticShadowCasters = shadowCasters.filter(
    p => !p.name.startsWith('Loupe') && p.name !== 'CabinetLadder' && !p.name.startsWith('TrapPressHammer') && !p.name.startsWith('ExitVialFill') && !p.name.startsWith('ManualFlipLeaf'),
  );
  const dynamicShadowCasters = shadowCasters.filter(
    p => p.name.startsWith('Loupe') || p.name === 'CabinetLadder' || p.name.startsWith('TrapPressHammer') || p.name.startsWith('ExitVialFill') || p.name.startsWith('ManualFlipLeaf'),
  );
  const loupeLenses = parts.filter(p => p.name === 'LoupeLens');
  const transparentItems = parts
    .filter(p => p.material.alphaMode === 'BLEND' && p.name !== 'LoupeLens')
    .map(part => ({
      part,
      layer: glassLayer(part),
      isAmpoule: part.name.startsWith('Ampoule'),
      isTankFront: part.name === 'TankGlassFront',
      depth: 0,
    }));
  const sortedItems = [];
  const visibleLenses = [];
  const tankInterior = [];
  const tankFront = [];
  const afterLens = [];
  const lensBounds = [0, 0, 0, 0];
  const lensUv = [0, 0];
  const msaaAttachments = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT];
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
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const shadowCompareSampler = gl.createSampler();
  gl.samplerParameteri(shadowCompareSampler, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.samplerParameteri(shadowCompareSampler, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.samplerParameteri(shadowCompareSampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.samplerParameteri(shadowCompareSampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.samplerParameteri(shadowCompareSampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(shadowCompareSampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const shadowRawSampler = gl.createSampler();
  gl.samplerParameteri(shadowRawSampler, gl.TEXTURE_COMPARE_MODE, gl.NONE);
  gl.samplerParameteri(shadowRawSampler, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.samplerParameteri(shadowRawSampler, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.samplerParameteri(shadowRawSampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(shadowRawSampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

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

  function renderShadowMap(lampView, tankScrollX, tankClipX) {
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE7);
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
      const clipLoc = pbrShadow.loc.clipX;
      for (const part of staticShadowCasters) {
        if (part.hidden) continue;
        if (part.clipInTank) gl.uniform2f(clipLoc, tankClipX[0], tankClipX[1]);
        else gl.uniform2f(clipLoc, -1000.0, 1000.0);
        gl.uniformMatrix4fv(modelLoc, false, part.model);
        drawPart(gl, part);
      }
      if (cabinetPass) cabinetPass.drawShadows(gl, programs.pbrInstShadow, lampView);
      if (dynamicTerrain && !dynamicTerrain.hidden) {
        const tp = programs.plasterShadow;
        gl.useProgram(tp.program);
        gl.uniformMatrix4fv(tp.loc.lampView, false, lampView);
        gl.uniform1f(tp.loc.tankScrollX, tankScrollX);
        gl.uniform2f(tp.loc.tankClipX, tankClipX[0], tankClipX[1]);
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
    const dynClipLoc = pbrShadow.loc.clipX;
    for (const part of dynamicShadowCasters) {
      if (part.hidden) continue;
      if (!pbrBound) {
        gl.useProgram(pbrShadow.program);
        gl.uniformMatrix4fv(pbrShadow.loc.lampView, false, lampView);
        pbrBound = true;
      }
      if (part.clipInTank) gl.uniform2f(dynClipLoc, tankClipX[0], tankClipX[1]);
      else gl.uniform2f(dynClipLoc, -1000.0, 1000.0);
      gl.uniformMatrix4fv(dynModelLoc, false, part.model);
      drawPart(gl, part);
    }
    if (dropletPass && !dropletPass.hidden && dropletPass.count > 0) {
      const dp = programs.dropletShadow;
      gl.useProgram(dp.program);
      gl.uniformMatrix4fv(dp.loc.lampView, false, lampView);
      gl.uniform2f(dp.loc.tankClipX, tankClipX[0], tankClipX[1]);
      dropletPass.drawDroplets(gl);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shadowDirty = false;
  }

  function draw(camera, lighting) {
    const {
      slotLight, hoverLight, drawerLights, cabinetFocus,
      lensTarget = 0, fluidClock = 0, fluidEnergy = [0, 0, 0],
      tankScrollX = 0, tankClipX = [-8.64, 8.64],
    } = lighting;
    const w = gl.canvas.width;
    const h = gl.canvas.height;
    ensureTargets(w, h);
    const hasDroplets = Boolean(dropletPass && !dropletPass.hidden && dropletPass.count > 0);
    if (hasDroplets) dropletPass.uploadPoses(gl);
    const glows = hasDroplets ? dropletPass.glows : EMPTY_GLOWS;
    if (shadowDirty) renderShadowMap(camera.lampView, tankScrollX, tankClipX);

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
    gl.bindSampler(4, shadowCompareSampler);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, shadows);
    gl.bindSampler(7, shadowRawSampler);

    const pbrProg = programs.pbr;
    const pbrLoc = pbrProg.loc;
    gl.useProgram(pbrProg.program);
    gl.uniformMatrix4fv(pbrLoc.view, false, camera.viewProj);
    gl.uniformMatrix4fv(pbrLoc.lampView, false, camera.lampView);
    gl.uniform3fv(pbrLoc.camera, camera.position);
    gl.uniform3fv(pbrLoc.slotLightPos, slotLight.position);
    gl.uniform3fv(pbrLoc.slotLightColor, slotLight.color);
    gl.uniform4fv(pbrLoc.hoverLightPos, hoverLight.posSpread);
    gl.uniform3fv(pbrLoc.hoverLightColor, hoverLight.color);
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
      if (part.clipInTank) gl.uniform2f(pbrLoc.clipX, tankClipX[0], tankClipX[1]);
      else gl.uniform2f(pbrLoc.clipX, -1000.0, 1000.0);
      gl.uniformMatrix4fv(pbrLoc.model, false, part.model);
      drawPart(gl, part);
    }

    if (!cullEnabled) gl.enable(gl.CULL_FACE);

    if (cabinetPass) {
      cabinetPass.drawOpaque(gl, programs.pbrInst, camera, slotLight, hoverLight, cabinetFocus);
      cabinetPass.drawRoom(gl, programs.studioRoom, camera, cabinetFocus);
    }

    if (dynamicTerrain && !dynamicTerrain.hidden) {
      const tp = programs.plaster;
      gl.useProgram(tp.program);
      gl.uniformMatrix4fv(tp.loc.view, false, camera.viewProj);
      gl.uniformMatrix4fv(tp.loc.lampView, false, camera.lampView);
      gl.uniform3fv(tp.loc.camera, camera.position);
      gl.uniform3fv(tp.loc.slotLightPos, slotLight.position);
      gl.uniform3fv(tp.loc.slotLightColor, slotLight.color);
      gl.uniform1f(tp.loc.cabinetFocus, cabinetFocus);
      gl.uniform1f(tp.loc.tankScrollX, tankScrollX);
      gl.uniform2f(tp.loc.tankClipX, tankClipX[0], tankClipX[1]);
      gl.uniform4fv(tp.loc.glows, glows);
      dynamicTerrain.draw(gl, false);
    }

    if (hasDroplets) {
      const dp = programs.droplet;
      gl.useProgram(dp.program);
      gl.uniformMatrix4fv(dp.loc.view, false, camera.viewProj);
      gl.uniformMatrix4fv(dp.loc.lampView, false, camera.lampView);
      gl.uniform3fv(dp.loc.camera, camera.position);
      gl.uniform2f(dp.loc.tankClipX, tankClipX[0], tankClipX[1]);
      dropletPass.drawDroplets(gl);

      if (dropletPass.hasBursts) {
        const bp = programs.burst;
        gl.useProgram(bp.program);
        gl.uniformMatrix4fv(bp.loc.view, false, camera.viewProj);
        gl.uniform3fv(bp.loc.camera, camera.position);
        gl.uniform2f(bp.loc.tankClipX, tankClipX[0], tankClipX[1]);
        dropletPass.drawBursts(gl);
      }
    }

    const fluidProg = programs.bloodFluid;
    const fluidLoc = fluidProg.loc;
    if (fluidOpaque.length > 0) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.useProgram(fluidProg.program);
      gl.uniformMatrix4fv(fluidLoc.view, false, camera.viewProj);
      gl.uniformMatrix4fv(fluidLoc.lampView, false, camera.lampView);
      gl.uniform3fv(fluidLoc.camera, camera.position);
      gl.uniform1f(fluidLoc.fluidClock, fluidClock);
      for (let i = 0; i < fluidOpaque.length; i++) {
        const { part, desc } = fluidOpaque[i];
        if (part.hidden) continue;
        if (part.clipInTank) gl.uniform2f(fluidLoc.clipX, tankClipX[0], tankClipX[1]);
        else gl.uniform2f(fluidLoc.clipX, -1000.0, 1000.0);
        gl.uniformMatrix4fv(fluidLoc.model, false, part.model);
        gl.uniform4f(fluidLoc.fluidParams, desc.kind, desc.radius, desc.density, fluidEnergy[desc.vessel] ?? 0);
        drawPart(gl, part);
      }
    }

    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(programs.backdrop.program);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);

    if (fluidOverlay.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.useProgram(fluidProg.program);
      gl.uniformMatrix4fv(fluidLoc.view, false, camera.viewProj);
      gl.uniformMatrix4fv(fluidLoc.lampView, false, camera.lampView);
      gl.uniform3fv(fluidLoc.camera, camera.position);
      gl.uniform1f(fluidLoc.fluidClock, fluidClock);
      for (let i = 0; i < fluidOverlay.length; i++) {
        const { part, desc } = fluidOverlay[i];
        if (part.hidden) continue;
        if (part.clipInTank) gl.uniform2f(fluidLoc.clipX, tankClipX[0], tankClipX[1]);
        else gl.uniform2f(fluidLoc.clipX, -1000.0, 1000.0);
        gl.uniformMatrix4fv(fluidLoc.model, false, part.model);
        gl.uniform4f(fluidLoc.fluidParams, desc.kind, desc.radius, desc.density, fluidEnergy[desc.vessel] ?? 0);
        drawPart(gl, part);
      }
      gl.disable(gl.CULL_FACE);
    }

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
      gl.uniform4fv(glassLoc.hoverLightPos, hoverLight.posSpread);
      gl.uniform3fv(glassLoc.hoverLightColor, hoverLight.color);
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
        if (part.clipInTank) gl.uniform2f(glassLoc.clipX, tankClipX[0], tankClipX[1]);
        else gl.uniform2f(glassLoc.clipX, -1000.0, 1000.0);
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
      gl.uniform2f(bub.loc.tankClipX, tankClipX[0], tankClipX[1]);
      dropletPass.drawBubbles(gl);
      gl.cullFace(gl.BACK);
      gl.disable(gl.CULL_FACE);
    }

    const cam = camera.position;
    const fwd = camera.forward;
    sortedItems.length = 0;
    for (let i = 0; i < transparentItems.length; i++) {
      const item = transparentItems[i];
      const part = item.part;
      if (part.hidden) continue;
      const m = part.model;
      const lc = part.localCenter;
      const cx = m[0] * lc[0] + m[4] * lc[1] + m[8] * lc[2] + m[12];
      const cy = m[1] * lc[0] + m[5] * lc[1] + m[9] * lc[2] + m[13];
      const cz = m[2] * lc[0] + m[6] * lc[1] + m[10] * lc[2] + m[14];
      item.depth = (cx - cam[0]) * fwd[0] + (cy - cam[1]) * fwd[1] + (cz - cam[2]) * fwd[2];
      sortedItems.push(item);
    }
    sortedItems.sort(compareGlass);

    visibleLenses.length = 0;
    for (let i = 0; i < loupeLenses.length; i++) {
      if (!loupeLenses[i].hidden) visibleLenses.push(loupeLenses[i]);
    }
    tankInterior.length = 0;
    tankFront.length = 0;
    afterLens.length = 0;

    if (visibleLenses.length > 0) {
      const frontHemisphere = fwd[2] < 0;
      for (let i = 0; i < sortedItems.length; i++) {
        const item = sortedItems[i];
        if (item.isAmpoule === frontHemisphere) afterLens.push(item);
        else if (item.isTankFront) tankFront.push(item);
        else tankInterior.push(item);
      }
      if (cabinetPass) cabinetPass.drawGlass(gl, programs.glassInst, camera, slotLight);
      drawGlass(tankInterior);
      drawBubbles();
      drawGlass(tankFront);

      projectBounds(camera.viewProj, visibleLenses, w, h, lensBounds);
      if (lensBounds[2] > lensBounds[0] && lensBounds[3] > lensBounds[1]) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneFbo);
        gl.blitFramebuffer(lensBounds[0], lensBounds[1], lensBounds[2], lensBounds[3], lensBounds[0], lensBounds[1], lensBounds[2], lensBounds[3], gl.COLOR_BUFFER_BIT, gl.NEAREST);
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
      gl.uniform1f(lensLoc.lensTarget, lensTarget);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      for (let i = 0; i < visibleLenses.length; i++) {
        const part = visibleLenses[i];
        projectUv(camera.viewProj, part.model, part.localCenter, lensUv);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, part.material.baseMap);
        gl.uniformMatrix4fv(lensLoc.model, false, part.model);
        gl.uniform2f(lensLoc.lensCenterUv, lensUv[0], lensUv[1]);
        gl.uniform1f(lensLoc.roughnessFactor, part.material.roughness);
        drawPart(gl, part);
      }
      drawGlass(afterLens);
    } else {
      for (let i = 0; i < sortedItems.length; i++) {
        const item = sortedItems[i];
        if (item.isTankFront) tankFront.push(item);
        else tankInterior.push(item);
      }
      if (cabinetPass) cabinetPass.drawGlass(gl, programs.glassInst, camera, slotLight);
      drawGlass(tankInterior);
      drawBubbles();
      drawGlass(tankFront);
    }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, msaaAttachments);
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
