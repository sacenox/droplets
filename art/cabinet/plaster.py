import math
import sys
from concurrent.futures import ThreadPoolExecutor

import bpy
import numpy as np
import openvdb

LOW_TRIANGLES = 4400
HALF = 1.6
FRONT = -1.7
DEPTH = 3.1
BOTTOM = -0.8
TOP = 1.0
LAMP = (0.0, 2.15, 0.6)

CAVES = (
    dict(
        bores=[(0.05, 0.22, 1.28, 0.56, 0.0, 1.5), (-0.95, 0.24, 0.24, 0.36, 0.8, 2.6), (-0.05, 0.3, 0.52, 0.46, 0.8, 2.9), (0.78, 0.28, 0.26, 0.34, 0.8, 2.7)],
        floor=[(-1.6, -0.12), (-0.6, -0.16), (0.1, -0.02), (0.6, -0.04), (1.6, -0.18)],
        columns=[(-0.62, 1.35, 0.1), (0.46, 1.4, 0.07)],
    ),
    dict(
        bores=[(0.0, 0.24, 1.24, 0.58, 0.0, 2.5), (-0.52, 0.16, 0.26, 0.28, 2.0, 3.0), (0.72, 0.42, 0.3, 0.24, 1.8, 2.9)],
        floor=[(-1.6, -0.2), (-0.5, -0.24), (-0.1, -0.16), (0.12, 0.02), (0.6, 0.06), (1.6, 0.1)],
        shelves=[(0.45, 1.3, 0.9, 2.2, -0.4, 0.1), (-1.4, -0.75, 1.1, 2.4, -0.4, 0.04)],
    ),
    dict(
        bores=[(0.0, 0.52, 1.24, 0.31, 0.0, 1.9), (0.1, 0.55, 0.62, 0.27, 1.2, 2.9), (1.0, 0.5, 0.2, 0.22, 1.0, 2.6), (-0.95, 0.5, 0.22, 0.2, 1.0, 2.6), (0.18, -0.12, 0.34, 0.2, 0.0, 2.2)],
        floor=[(-1.6, -0.3), (1.6, -0.3)],
        shelves=[(-1.4, -0.25, 0.25, 2.0, -0.6, 0.2), (0.55, 1.5, 0.25, 2.0, -0.6, 0.24), (-0.4, 0.7, 0.35, 2.0, 0.12, 0.27)],
    ),
    dict(
        bores=[(0.0, 0.25, 1.26, 0.6, 0.0, 2.4), (-0.92, 0.12, 0.2, 0.26, 1.4, 2.9), (0.58, 0.34, 0.32, 0.32, 1.9, 3.0), (1.06, 0.18, 0.15, 0.22, 1.2, 2.6)],
        floor=[(-1.6, -0.12), (-0.7, -0.2), (0.0, -0.24), (0.7, -0.16), (1.6, -0.08)],
        cones=[(-0.45, 1.5, 0.3, 0.16), (0.2, 1.9, 0.22, 0.14)],
    ),
    dict(
        bores=[(0.0, 0.26, 1.24, 0.56, 0.0, 2.4), (-0.98, 0.26, 0.22, 0.27, 1.2, 2.8), (0.66, 0.32, 0.27, 0.29, 1.9, 3.0)],
        floor=[(-1.6, 0.04), (-0.4, 0.0), (-0.22, -0.1), (0.0, -0.22), (0.8, -0.26), (1.6, -0.2)],
        shelves=[(-1.4, -0.35, 0.8, 2.4, -0.5, 0.04), (-1.4, -0.85, 1.4, 2.4, -0.4, 0.2)],
    ),
    dict(
        bores=[(0.02, 0.5, 1.2, 0.34, 0.0, 1.8), (-0.42, 0.5, 0.36, 0.28, 1.1, 2.9), (0.4, 0.52, 0.34, 0.26, 1.1, 2.9), (1.0, 0.46, 0.2, 0.24, 1.0, 2.5), (0.05, -0.12, 0.38, 0.2, 0.0, 2.3)],
        floor=[(-1.6, -0.3), (1.6, -0.3)],
        shelves=[(-1.5, -0.3, 0.2, 1.9, -0.6, 0.16), (0.45, 1.5, 0.2, 1.9, -0.6, 0.12), (-0.6, 0.8, 0.3, 1.9, 0.1, 0.24)],
        columns=[(0.0, 1.5, 0.07)],
    ),
    dict(
        bores=[(-0.05, 0.24, 1.22, 0.6, 0.0, 2.45), (0.56, 0.32, 0.34, 0.34, 1.9, 3.0), (-0.95, 0.4, 0.2, 0.2, 1.6, 2.9)],
        floor=[(-1.6, -0.22), (1.6, -0.22)],
        shelves=[(-0.35, 1.5, 0.9, 2.5, -0.5, -0.12), (0.0, 1.5, 1.2, 2.5, -0.5, 0.0), (0.95, 1.5, 0.6, 2.4, -0.5, 0.12), (-1.5, -0.8, 1.2, 2.5, -0.5, 0.1)],
    ),
    dict(
        bores=[(0.0, 0.22, 1.28, 0.58, 0.0, 1.4), (-0.32, 0.3, 0.78, 0.5, 0.7, 2.9), (0.94, 0.3, 0.25, 0.42, 0.7, 2.7)],
        floor=[(-1.6, -0.1), (-0.6, -0.2), (0.4, -0.16), (0.7, -0.02), (1.6, -0.1)],
        columns=[(0.58, 1.2, 0.1)],
        cones=[(-0.72, 0.75, 0.42, 0.13), (-0.46, 0.7, 0.36, 0.12), (-0.2, 1.6, 0.26, 0.12)],
    ),
    dict(
        bores=[(0.0, 0.22, 1.26, 0.56, 0.0, 1.6), (-0.85, 0.3, 0.3, 0.34, 0.8, 2.7), (0.05, 0.36, 0.44, 0.4, 0.9, 2.95), (0.86, 0.38, 0.26, 0.26, 0.9, 2.6)],
        floor=[(-1.6, -0.24), (-0.9, -0.22), (-0.45, -0.02), (0.2, 0.04), (0.7, -0.08), (1.6, -0.2)],
        columns=[(-0.42, 1.5, 0.08)],
        cones=[(0.95, 0.9, 0.2, 0.18)],
    ),
    dict(
        bores=[(0.0, 0.3, 1.24, 0.66, 0.0, 2.55), (0.45, -0.24, 0.3, 0.2, 0.0, 2.0), (-0.95, 0.44, 0.24, 0.24, 1.6, 2.9), (0.9, 0.3, 0.24, 0.28, 1.8, 2.9)],
        shafts=[(0.05, 1.05, 0.72, 0.55)],
        floor=[(-1.6, -0.36), (0.1, -0.34), (0.8, -0.38), (1.6, -0.3)],
        shelves=[(-1.5, -0.45, 0.35, 2.4, 0.3, 0.44), (-0.7, 0.35, 1.2, 2.4, -0.6, 0.12), (0.4, 1.5, 0.9, 2.4, -0.02, 0.14), (-1.5, -0.75, 0.3, 1.6, -0.6, -0.12), (-0.62, -0.1, 0.7, 1.6, -0.6, -0.1)],
    ),
    dict(
        bores=[(0.0, 0.22, 1.26, 0.56, 0.0, 1.5), (-0.95, 0.24, 0.23, 0.28, 0.8, 2.7), (-0.12, 0.34, 0.34, 0.34, 0.8, 2.95), (0.66, 0.38, 0.32, 0.3, 0.8, 2.8)],
        floor=[(-1.6, -0.1), (-0.8, -0.2), (0.1, -0.26), (0.6, -0.1), (1.6, 0.02)],
        shelves=[(-1.5, -0.6, 0.5, 1.8, -0.6, 0.02), (0.15, 1.5, 1.0, 1.8, -0.6, 0.06)],
        bridges=[(0.62, 0.62, 0.06)],
    ),
    dict(
        bores=[(0.0, 0.24, 1.26, 0.6, 0.0, 2.45), (-0.76, 0.28, 0.42, 0.38, 1.6, 3.0), (1.04, 0.24, 0.17, 0.3, 1.2, 2.7)],
        floor=[(-1.6, -0.14), (-0.5, -0.16), (0.1, -0.08), (0.5, -0.02), (1.6, -0.1)],
        columns=[(0.76, 1.1, 0.1)],
        shelves=[(0.15, 0.7, 1.4, 2.4, -0.4, 0.12)],
    ),
)


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k * 0.25


def smin(a, b, k):
    return -smax(-a, -b, k)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


RNG = np.random.default_rng(73)
PERM = np.tile(RNG.permutation(256), 4).astype(np.int32)
GRAD = RNG.normal(size=(256, 3)).astype(np.float32)
GRAD /= np.linalg.norm(GRAD, axis=1, keepdims=True)
JITTER = RNG.random((256, 4)).astype(np.float32)


def lattice(i, j, k):
    return PERM[PERM[PERM[i & 255] + (j & 255)] + (k & 255)]


def noise(x, y, z, seed=0):
    x, y, z = x + seed * 17.31, y + seed * 5.77, z + seed * 9.13
    fx, fy, fz = np.floor(x), np.floor(y), np.floor(z)
    i, j, k = fx.astype(np.int32), fy.astype(np.int32), fz.astype(np.int32)
    x, y, z = x - fx, y - fy, z - fz
    u, v, w = (t * t * t * (t * (t * 6 - 15) + 10) for t in (x, y, z))
    total = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                g = GRAD[lattice(i + a, j + b, k + c)]
                dot = g[..., 0] * (x - a) + g[..., 1] * (y - b) + g[..., 2] * (z - c)
                total = total + dot * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
    return total * 1.6


def facets(x, y, z, bulge, plane, seed=0):
    x, y, z = x + seed * 11.7, y + seed * 3.9, z + seed * 7.3
    i, j, k = (np.floor(t).astype(np.int32) for t in (x, y, z))
    x, y, z = x - i, y - j, z - k
    near = np.full(x.shape, 9.0, np.float32)
    second = near.copy()
    tilt = np.zeros(x.shape, np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                p = JITTER[lattice(i + a, j + b, k + c)]
                u, v, w = x - a - p[..., 0], y - b - p[..., 1], z - c - p[..., 2]
                d = u * u + v * v + w * w
                closer = d < near
                second = np.where(closer, near, np.minimum(second, d))
                lean = 6.2832 * p[..., 3]
                tilt = np.where(closer, u * np.cos(lean) + 0.6 * v * np.sin(3 * lean) + w * np.sin(lean), tilt)
                near = np.where(closer, d, near)
    return bulge * (near - 0.36) + plane * tilt * smoothstep(0.0, 0.2, second - near)


def carve(x, d, h, seed):
    wx = x + 0.16 * noise(x * 1.7, d * 1.7, h * 1.7, seed)
    wh = h + 0.16 * noise(x * 1.7, d * 1.7, h * 1.7, seed + 1)
    broad = facets(wx * 1.9, d * 1.9, wh * 2.4, 0.58, 0.32, seed)
    small = facets(wx * 4.2, d * 4.2, wh * 6.0, 0.25, 0.55, seed + 2)
    fine = facets(wx * 9.0, d * 9.0, wh * 12.0, 0.2, 0.6, seed + 4)
    return 0.26 * broad + 0.12 * small + 0.032 * fine


def bore(x, d, h, shape):
    cx, ch, a, b, near, far = shape
    depth = np.clip((d - near) / (far - near), 0, 1)
    if near == 0.0 and a > 1:
        ch, a, b = ch + 0.01, a * 1.06, b * 1.07
    swell = 1.0 - 0.3 * depth * depth
    ring = (np.sqrt(((x - cx * (1 - 0.08 * depth)) / (a * swell)) ** 2 + ((h - ch) / (b * swell)) ** 2) - 1) * min(a, b)
    return smax(ring, np.maximum(d - far, near - 0.3 - d), 0.35)


def field(cave, seed, x, d, h, detailed):
    ox, od, oh = x, d, h
    x = x + 0.09 * noise(ox * 1.6, od * 0.9, oh * 1.6, seed) + 0.035 * noise(ox * 4.5, od * 2, oh * 4.5, seed + 1)
    h = h + 0.07 * noise(ox * 1.8, od * 0.9, oh * 1.8, seed + 2) + 0.03 * noise(ox * 4.7, od * 2, oh * 4.7, seed + 3)
    cut = grain = chip = trowel = 0.0
    if detailed:
        cut = carve(ox, od, oh, seed) * (0.3 + 0.7 * smoothstep(0.05, 0.6, od))
        grain = 0.006 * noise(ox * 13, od * 13, oh * 13, 30) + 0.003 * noise(ox * 27, od * 27, oh * 27, 31)
        chip = 0.03 + 0.05 * np.abs(noise(ox * 3.1, od * 3.1, oh * 3.1, seed + 9)) + 0.02 * np.maximum(noise(ox * 8, od * 8, oh * 8, seed + 10), 0)
        trowel = 0.012 * noise(ox * 1.8 + oh, oh * 3.6, od * 0, seed + 12) + 0.008 * smoothstep(0.35, 0.5, noise(ox * 5, oh * 7, od * 0, seed + 13))

    cavity = np.full(x.shape, 9.0, np.float32)
    for shape in cave["bores"]:
        cavity = smin(cavity, bore(x, d, h, shape), 0.09)
    cavity = smin(cavity, np.sqrt(((ox - LAMP[0]) / 1.3) ** 2 + (od - LAMP[1]) ** 2 + (oh - LAMP[2]) ** 2) - 0.21, 0.12)
    for cx, cd, a, b in cave.get("shafts", ()):
        ring = (np.sqrt(((x - cx) / a) ** 2 + ((d - cd) / b) ** 2) - 1) * b
        cavity = smin(cavity, smax(ring, 0.2 - oh, 0.2), 0.1)
    xs, zs = zip(*cave["floor"])
    ground = np.interp(x, xs, zs).astype(np.float32) + 0.05 * np.clip(d, 0, 3) - 0.13
    cavity = smax(cavity + cut, ground + 0.16 * cut - oh, 0.07)

    solid = np.full(x.shape, 9.0, np.float32)
    for x0, x1, d0, d1, z0, z1 in cave.get("shelves", ()):
        inside = np.maximum(smax(x0 - x, x - x1, 0.15) + 0.1 * noise(od * 2.4, oh * 2.4, ox * 0, seed + 21), np.maximum(d0 - d + 0.24 * noise(ox * 2.2, oh * 1.6, od * 0, seed + 20), z0 - oh + 0.2 * (d0 + 0.4 - d).clip(0, 1)))
        solid = smin(solid, smax(inside + cut, oh - z1 + 0.2 * cut, 0.08), 0.08)
    for cx, cd, r in cave.get("columns", ()):
        flare = r + 0.42 * (oh - 0.24) ** 2
        solid = smin(solid, np.sqrt((x - cx) ** 2 + (0.8 * (d - cd)) ** 2) - flare + 0.8 * cut, 0.08)
    for cx, cd, tall, r in cave.get("cones", ()):
        spike = 0.9 * (np.sqrt((x - cx) ** 2 + (d - cd) ** 2) - r * np.clip((tall - 0.26 - oh) / tall, 0, 1.6) ** 0.8) + 0.4 * cut
        solid = smin(solid, smax(spike, oh - tall + 0.3, 0.04), 0.05)
    for cd, ch, r in cave.get("bridges", ()):
        arch = ch - 0.18 * (ox / 1.2) ** 2
        solid = smin(solid, np.sqrt((0.6 * (od - cd)) ** 2 + (h - arch) ** 2) - r - 0.05 * np.abs(ox) + 0.6 * cut, 0.06)
    cavity = smax(cavity, -solid + grain, 0.05) + grain

    face = -od + trowel + 0.3 * grain
    lid = oh - TOP + 0.03 + 0.2 * trowel + 0.3 * grain
    rock = smax(face, -cavity, 0.02)
    rock = smax(rock, (face - cavity) * 0.7071 + chip, 0.03)
    rock = smax(rock, lid, 0.02)
    rock = smax(rock, (face + lid) * 0.7071 + chip, 0.03)
    rock = smax(rock, (lid - cavity) * 0.7071 + 0.03, 0.06)
    return np.maximum(rock, np.maximum(np.maximum(np.abs(ox) - HALF, od - DEPTH), BOTTOM - oh))


def evaluate(cave, seed, x, d, h, detailed, size=16000):
    out = np.empty(x.shape, np.float32)

    def work(start):
        part = slice(start, start + size)
        out[part] = field(cave, seed, x[part], d[part], h[part], detailed)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(work, range(0, len(x), size)))
    return out


def sculpt(cave, seed, voxel):
    lower = (-HALF - 3 * voxel, -3 * voxel, BOTTOM - 3 * voxel)
    upper = (HALF + 4 * voxel, DEPTH + 4 * voxel, TOP + 4 * voxel)
    axes = [np.arange(a, b, voxel, dtype=np.float32) for a, b in zip(lower, upper)]
    shape = tuple(len(axis) for axis in axes)
    coarse = [axis[::2] for axis in axes]
    x, d, h = (axis.ravel() for axis in np.meshgrid(*coarse, indexing="ij"))
    values = evaluate(cave, seed, x, d, h, False).reshape([len(axis) for axis in coarse])
    for side, count in enumerate(shape):
        values = values.repeat(2, axis=side).take(range(count), axis=side)
    values = values.ravel()
    x, d, h = (axis.ravel() for axis in np.meshgrid(*axes, indexing="ij"))
    band = np.flatnonzero(np.abs(values) < 0.24)
    values[band] = evaluate(cave, seed, x[band], d[band], h[band], True)
    grid = openvdb.FloatGrid(1.0)
    grid.copyFromArray(np.clip(values, -1, 1).reshape(shape))
    points, _, quads = grid.convertToPolygons(0.0, 0.0)
    return points * voxel + np.array(lower) + np.array((0.0, FRONT, 0.0)), quads


def select(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def add_mesh(name, points, quads):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], quads)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    select(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="VERT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh.vertices[int(np.argmin(np.asarray(points)[:, 2]))].select = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_linked()
    bpy.ops.mesh.select_all(action="INVERT")
    bpy.ops.mesh.delete(type="VERT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh.shade_smooth()
    return obj


def reduce(high, name):
    low = high.copy()
    low.data = high.data.copy()
    low.name = low.data.name = name
    bpy.context.collection.objects.link(low)
    select(low)
    modifier = low.modifiers.new("Reduce", "DECIMATE")
    modifier.ratio = LOW_TRIANGLES / (2 * len(high.data.polygons))
    modifier.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    relax_folds(low)
    low.data.shade_smooth()
    return low


def relax_folds(low, reach=0.06):
    mesh = low.data
    count = len(mesh.vertices)
    edges = np.empty(len(mesh.edges) * 2, np.int32)
    mesh.edges.foreach_get("vertices", edges)
    a, b = edges.reshape(-1, 2).T
    degree = np.bincount(edges, minlength=count)[:, None]
    corners = np.empty(len(mesh.polygons) * 3, np.int32)
    mesh.polygons.foreach_get("vertices", corners)
    corners = corners.reshape(-1, 3)
    points = np.empty(count * 3, np.float32)
    mesh.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3).astype(np.float64)
    origin = points.copy()
    x, y, z = origin.T
    inner = (np.abs(x) < HALF - 0.02) & (y > FRONT + 0.04) & (y < FRONT + DEPTH - 0.02) & (z > BOTTOM + 0.02)
    for _ in range(40):
        p = points[corners]
        cross = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        normals = np.zeros_like(points)
        for k in range(3):
            np.add.at(normals, corners[:, k], cross)
        normals /= np.linalg.norm(normals, axis=1, keepdims=True) + 1e-12
        cross /= np.linalg.norm(cross, axis=1, keepdims=True) + 1e-12
        folded = (normals[corners] * cross[:, None]).sum(2).min(1) < 0.3
        chosen = np.zeros(count, bool)
        chosen[corners[folded].ravel()] = True
        chosen &= inner
        if not chosen.any():
            break
        total = np.zeros_like(points)
        np.add.at(total, a, points[b])
        np.add.at(total, b, points[a])
        points[chosen] += 0.5 * (total / degree - points)[chosen]
        shift = points - origin
        length = np.linalg.norm(shift, axis=1, keepdims=True)
        points = origin + shift * np.minimum(1, reach / np.maximum(length, 1e-12))
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.update()


def charts(mesh):
    faces = len(mesh.polygons)
    normals = np.empty(faces * 3, np.float32)
    mesh.polygons.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    centers = np.empty(faces * 3, np.float32)
    mesh.polygons.foreach_get("center", centers)
    x, y, z = centers.reshape(-1, 3).T
    shared = {}
    for face in mesh.polygons:
        for key in face.edge_keys:
            shared.setdefault(key, []).append(face.index)
    links = {key: pair for key, pair in shared.items() if len(pair) == 2}
    a, b = np.array(list(links.values())).T
    plane = np.where(np.abs(x) > HALF - 0.02, 1, 0)
    plane = np.where(y > FRONT + DEPTH - 0.02, 2, plane)
    plane = np.where(z < BOTTOM + 0.02, 3, plane)
    plane = np.where((z > TOP - 0.12) & (normals[:, 2] > 0.7), 4, plane)
    smooth = normals.copy()
    for _ in range(4):
        total = smooth.copy()
        np.add.at(total, a, smooth[b])
        np.add.at(total, b, smooth[a])
        smooth = total / (np.linalg.norm(total, axis=1, keepdims=True) + 1e-9)
    label = np.argmax(np.concatenate([smooth * (1, 1.25, 1), -smooth * (1, 1.25, 1)], axis=1), axis=1) + 10
    label = np.where(plane > 0, plane, label)
    near = [[] for _ in range(faces)]
    for i, j in zip(a, b):
        near[i].append(j)
        near[j].append(i)
    for _ in range(6):
        seen = np.zeros(faces, bool)
        for start in range(faces):
            if seen[start] or label[start] < 10:
                continue
            piece, stack = [], [start]
            seen[start] = True
            while stack:
                face = stack.pop()
                piece.append(face)
                for other in near[face]:
                    if not seen[other] and label[other] == label[start]:
                        seen[other] = True
                        stack.append(other)
            if len(piece) < 24:
                around = [label[other] for face in piece for other in near[face] if label[other] != label[start] and label[other] >= 10]
                if around:
                    label[piece] = max(set(around), key=around.count)
    seams = {key for key, (i, j) in links.items() if label[i] != label[j]}
    return label, seams


def unwrap(low, index):
    select(low)
    mesh = low.data
    label, seams = charts(mesh)
    for edge in mesh.edges:
        edge.use_seam = tuple(edge.key) in seams
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.0)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    layer = mesh.uv_layers.active.data
    for face, member in zip(mesh.polygons, label):
        for loop in face.loop_indices:
            layer[loop].uv *= 0.05 if member < 4 else 0.5 if member == 4 else 1.0
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=0.005, rotate=True, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    layer = mesh.uv_layers.active.data
    uv = np.empty(len(layer) * 2, np.float32)
    layer.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2) * 0.988 + 0.006
    uv = (uv + (index % 4, index // 4)) / (4, 3)
    layer.foreach_set("uv", uv.astype(np.float32).ravel())
    mesh.uv_layers.active.name = "UVMap"


def main():
    number, output, voxel = sys.argv[sys.argv.index("--") + 1:]
    index = int(number) - 1
    bpy.ops.wm.read_factory_settings(use_empty=True)
    high = add_mesh(f"PlasterHigh{number}", *sculpt(CAVES[index], 100 + index * 7, float(voxel)))
    low = reduce(high, f"DrawerPlaster{number}")
    unwrap(low, index)
    print("cave", number, "high", 2 * len(high.data.polygons), "low", len(low.data.polygons))
    bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(output), compress=False)


main()
