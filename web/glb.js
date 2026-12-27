const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

const COMPONENT_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

export function composeTrs(t, q, s) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const [sx, sy, sz] = s;
  return new Float32Array([
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    t[0], t[1], t[2], 1,
  ]);
}

export function quatMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function quatAxisAngle(ax, ay, az, rad) {
  const h = rad * 0.5;
  const s = Math.sin(h);
  return [ax * s, ay * s, az * s, Math.cos(h)];
}

export function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

function createSolidTexture(gl, rgba, srgb) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

export function createFallbackTextures(gl) {
  return {
    whiteSrgb: createSolidTexture(gl, [255, 255, 255, 255], true),
    whiteLinear: createSolidTexture(gl, [255, 255, 255, 255], false),
    flatNormal: createSolidTexture(gl, [128, 128, 255, 255], false),
    blackSrgb: createSolidTexture(gl, [0, 0, 0, 255], true),
  };
}

function uploadBitmap(gl, bitmap, srgb, maxAniso, anisoExt) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  if (anisoExt) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
  return tex;
}

function accessorBytes(gltf, bin, index) {
  const acc = gltf.accessors[index];
  const view = gltf.bufferViews[acc.bufferView];
  const count = TYPE_COUNT[acc.type];
  const size = COMPONENT_SIZE[acc.componentType];
  const stride = view.byteStride ?? count * size;
  const start = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  return { acc, stride, start, count, size, bytes: new Uint8Array(bin.buffer, bin.byteOffset + start, Math.max(0, (acc.count - 1) * stride + count * size)) };
}

function uploadAttribute(gl, gltf, bin, index, location, components) {
  const { acc, stride, bytes } = accessorBytes(gltf, bin, index);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, components, acc.componentType, Boolean(acc.normalized), stride === components * COMPONENT_SIZE[acc.componentType] ? 0 : stride, 0);
}

export async function loadGlb(gl, url, fallbacks) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Loading ${url} failed with status ${response.status}.`);
  const buffer = await response.arrayBuffer();
  const header = new DataView(buffer);
  if (header.getUint32(0, true) !== GLB_MAGIC) throw new Error(`${url} holds invalid GLB magic.`);

  let gltf = null;
  let bin = null;
  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const length = header.getUint32(offset, true);
    const kind = header.getUint32(offset + 4, true);
    const slice = new Uint8Array(buffer, offset + 8, length);
    if (kind === JSON_CHUNK) gltf = JSON.parse(new TextDecoder().decode(slice));
    else if (kind === BIN_CHUNK) bin = slice;
    offset += 8 + length;
  }
  if (!gltf || !bin) throw new Error(`${url} misses a JSON or BIN chunk.`);

  const srgbImages = new Set();
  for (const mat of gltf.materials ?? []) {
    const base = mat.pbrMetallicRoughness?.baseColorTexture?.index;
    const emissive = mat.emissiveTexture?.index;
    if (base !== undefined) srgbImages.add(gltf.textures[base].source);
    if (emissive !== undefined) srgbImages.add(gltf.textures[emissive].source);
  }

  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
  const maxAniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;

  const bitmaps = await Promise.all((gltf.images ?? []).map(async img => {
    const view = gltf.bufferViews[img.bufferView];
    const slice = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    return createImageBitmap(new Blob([slice], { type: img.mimeType ?? 'image/png' }), {
      imageOrientation: 'none',
      colorSpaceConversion: 'none',
    });
  }));

  const textures = bitmaps.map((bitmap, index) => {
    const tex = uploadBitmap(gl, bitmap, srgbImages.has(index), maxAniso, anisoExt);
    bitmap.close();
    return tex;
  });

  const texAt = ref => (ref === undefined ? null : textures[gltf.textures[ref.index].source]);

  const materials = (gltf.materials ?? []).map(mat => {
    const pbr = mat.pbrMetallicRoughness ?? {};
    const emissiveStrength = mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1.0;
    const emissiveFactor = mat.emissiveFactor ?? [0, 0, 0];
    return {
      name: mat.name ?? '',
      baseColor: pbr.baseColorFactor ?? [1, 1, 1, 1],
      metallic: pbr.metallicFactor ?? 1.0,
      roughness: pbr.roughnessFactor ?? 1.0,
      emissive: emissiveFactor.map(v => v * emissiveStrength),
      alphaMode: mat.alphaMode ?? 'OPAQUE',
      doubleSided: Boolean(mat.doubleSided),
      normalScale: mat.normalTexture?.scale ?? 1.0,
      hasNormalMap: Boolean(mat.normalTexture),
      baseMap: texAt(pbr.baseColorTexture) ?? fallbacks.whiteSrgb,
      mrMap: texAt(pbr.metallicRoughnessTexture) ?? fallbacks.whiteLinear,
      normalMap: texAt(mat.normalTexture) ?? fallbacks.flatNormal,
      emissiveMap: texAt(mat.emissiveTexture) ?? (emissiveFactor.some(v => v > 0) ? fallbacks.whiteSrgb : fallbacks.blackSrgb),
    };
  });

  const defaultMaterial = {
    name: 'default',
    baseColor: [0.8, 0.8, 0.8, 1],
    metallic: 0,
    roughness: 0.7,
    emissive: [0, 0, 0],
    alphaMode: 'OPAQUE',
    doubleSided: false,
    normalScale: 1,
    hasNormalMap: false,
    baseMap: fallbacks.whiteSrgb,
    mrMap: fallbacks.whiteLinear,
    normalMap: fallbacks.flatNormal,
    emissiveMap: fallbacks.blackSrgb,
  };

  const parts = [];
  for (const node of gltf.nodes ?? []) {
    if (node.mesh === undefined) continue;
    const restTranslation = node.translation ? node.translation.slice() : [0, 0, 0];
    const restRotation = node.rotation ? node.rotation.slice() : [0, 0, 0, 1];
    const restScale = node.scale ? node.scale.slice() : [1, 1, 1];
    const model = node.matrix ? new Float32Array(node.matrix) : composeTrs(restTranslation, restRotation, restScale);
    const mesh = gltf.meshes[node.mesh];
    for (const prim of mesh.primitives) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const posInfo = accessorBytes(gltf, bin, prim.attributes.POSITION);
      uploadAttribute(gl, gltf, bin, prim.attributes.POSITION, 0, 3);
      if (prim.attributes.NORMAL !== undefined) uploadAttribute(gl, gltf, bin, prim.attributes.NORMAL, 1, 3);
      else gl.vertexAttrib3f(1, 0, 1, 0);
      if (prim.attributes.TANGENT !== undefined) uploadAttribute(gl, gltf, bin, prim.attributes.TANGENT, 2, 4);
      else gl.vertexAttrib4f(2, 1, 0, 0, 1);
      if (prim.attributes.TEXCOORD_0 !== undefined) uploadAttribute(gl, gltf, bin, prim.attributes.TEXCOORD_0, 3, 2);
      else gl.vertexAttrib2f(3, 0, 0);

      let indexType = null;
      let count = posInfo.acc.count;
      if (prim.indices !== undefined) {
        const idxInfo = accessorBytes(gltf, bin, prim.indices);
        const indexBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxInfo.bytes, gl.STATIC_DRAW);
        indexType = idxInfo.acc.componentType;
        count = idxInfo.acc.count;
      }

      const min = posInfo.acc.min ?? [0, 0, 0];
      const max = posInfo.acc.max ?? [0, 0, 0];
      const localCenter = [(min[0] + max[0]) * 0.5, (min[1] + max[1]) * 0.5, (min[2] + max[2]) * 0.5];
      parts.push({
        name: node.name ?? '',
        vao,
        count,
        indexType,
        localMin: min,
        localMax: max,
        localCenter,
        restTranslation,
        restRotation,
        restScale,
        model,
        material: prim.material !== undefined ? materials[prim.material] : defaultMaterial,
      });
    }
  }
  gl.bindVertexArray(null);
  return parts;
}
