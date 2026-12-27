import math
import sys
from concurrent.futures import ThreadPoolExecutor

import bpy
import numpy as np
import openvdb

LOW_TRIANGLES = 38000
LOWER = (-8.6, -3.3, -3.62)
UPPER = (8.7, 3.35, 3.55)
FRONT = 3.07
BACK = -3.13
LEFT = -8.33
RIGHT = 8.43
BOTTOM = -3.42
TOP = 3.33
TUNNELS = ((1.4, 1.65, 0.86, 0.66, 0.06), (-5.2, -1.1, 1.06, 0.76, 0.2))

CEILING = (
    (-8.6, 2.75), (-3.5, 2.72), (-3.1, 2.66), (-2.7, 2.74), (-2.3, 2.79), (-1.85, 2.66), (-1.4, 2.49), (-0.8, 2.37),
    (-0.2, 2.4), (0.4, 2.66), (0.85, 2.88), (1.4, 2.84), (1.95, 2.88), (2.35, 2.72), (2.9, 2.48), (3.5, 2.33), (4.1, 2.46),
    (4.7, 2.6), (5.4, 2.57), (6.0, 2.42), (6.5, 2.2), (6.9, 1.9), (8.6, 1.8),
)
UNDERSIDE = (
    (-8.6, -0.62), (-7.0, -0.6), (-6.4, -0.36), (-5.7, -0.17), (-4.8, -0.08), (-4.2, -0.2), (-3.5, -0.46), (-2.9, -0.44),
    (-2.2, -0.2), (-1.6, -0.22), (-0.8, -0.1), (-0.1, -0.2), (0.7, -0.42), (1.5, -0.44), (2.3, -0.36), (2.9, -0.42),
    (3.5, -0.26), (4.1, -0.3), (4.6, -0.24), (8.6, -0.2),
)
GROUND = (
    (-8.6, -1.9), (-6.6, -1.98), (-5.9, -2.06), (-5.0, -2.12), (-4.7, -2.3), (-4.4, -2.55), (-4.0, -2.63), (2.2, -2.66),
    (2.42, -2.5), (2.62, -1.86), (2.85, -1.76), (8.6, -1.74),
)


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k * 0.25


def smin(a, b, k):
    return -smax(-a, -b, k)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def spline(points, x, width=0.12):
    fine = np.linspace(-9, 9, 3601)
    xs, ys = zip(*points)
    reach = int(width * 600)
    kernel = np.exp(-np.linspace(-3, 3, 2 * reach + 1) ** 2)
    values = np.convolve(np.pad(np.interp(fine, xs, ys), reach, mode="edge"), kernel / kernel.sum(), mode="valid")
    return np.interp(x, fine, values).astype(np.float32)


RNG = np.random.default_rng(41)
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


def fbm(x, y, z, octaves, seed=0):
    total, amplitude = 0, 1.0
    for octave in range(octaves):
        total = total + amplitude * noise(x, y, z, seed + octave)
        x, y, z, amplitude = x * 2.03, y * 2.03, z * 2.03, amplitude * 0.5
    return total


def cells(x, y, z, seed=0):
    x, y, z = x + seed * 11.7, y + seed * 3.9, z + seed * 7.3
    i, j, k = (np.floor(t).astype(np.int32) for t in (x, y, z))
    x, y, z = x - i, y - j, z - k
    near = np.full(x.shape, 9.0, np.float32)
    second = near.copy()
    key = np.zeros(x.shape, np.float32)
    tilt = key.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                p = JITTER[lattice(i + a, j + b, k + c)]
                u, v, w = x - a - p[..., 0], y - b - p[..., 1], z - c - p[..., 2]
                d = u * u + v * v + w * w
                closer = d < near
                second = np.where(closer, near, np.minimum(second, d))
                key = np.where(closer, p[..., 3], key)
                lean = 6.2832 * p[..., 3]
                tilt = np.where(closer, u * np.cos(lean) + 0.6 * v * np.sin(3 * lean) + w * np.sin(lean), tilt)
                near = np.where(closer, d, near)
    return near, key, tilt * smoothstep(0.0, 0.32, second - near)


def knife(x, d, h, along, across, tilt, seed):
    c, s = math.cos(tilt), math.sin(tilt)
    u, v = c * x + s * h, c * h - s * x
    near, _, plane = cells(u * along, d * (along + across) * 0.5, v * across, seed)
    return 0.58 * (near - 0.36) + 0.32 * plane


def carve(x, d, h):
    wx = x + 0.55 * noise(x * 0.55, d * 0.55, h * 0.55, 20) + 0.1 * noise(x * 2.1, d * 2.1, h * 2.1, 23)
    wh = h + 0.55 * noise(x * 0.55, d * 0.55, h * 0.55, 21) + 0.1 * noise(x * 2.1, d * 2.1, h * 2.1, 24)
    broad = knife(wx, d, wh, 0.62, 0.95, 0.5, 1)
    small = knife(wx, d, wh, 0.95, 2.3, 0.62, 2)
    worked = smoothstep(-0.25, 0.35, noise(x * 0.5, d * 0.5, h * 0.5, 22))
    return 0.62 * broad + (0.35 + 0.65 * worked) * 0.36 * small


def tunnel(x, d, h):
    out = np.full(x.shape, 9.0, np.float32)
    for cx, ch, a, b, sink in TUNNELS:
        depth = np.clip(-0.1 - d, 0, 3)
        swell = 1.06 - 0.5 * smoothstep(0.0, 2.7, depth)
        warp = 0.07 * noise(x * 1.2, d * 0.8, h * 1.2, 3)
        ring = (np.sqrt(((x - cx - 0.16 * depth) / (a * swell)) ** 2 + ((h - ch + sink * depth) / (b * swell)) ** 2) - 1) * b + warp
        out = np.minimum(out, smax(smax(ring, -2.72 - d, 0.7), d - 2.4, 0.3))
    return out


def field(x, d, h, detailed):
    ox, od, oh = x, d, h
    if detailed:
        x = x + 0.07 * noise(ox * 1.3, od * 0.6, oh * 1.3, 40) + 0.035 * noise(ox * 3.7, od * 1.5, oh * 3.7, 41)
        h = h + 0.05 * noise(ox * 1.5, od * 0.6, oh * 1.5, 42) + 0.025 * noise(ox * 4.3, od * 1.5, oh * 4.3, 43)
        cut = carve(ox, od, oh)
        grain = 0.012 * fbm(ox * 4.0, od * 4.0, oh * 4.0, 3, 30)
        near, key, _ = cells(ox * 1.15, od * 1.15, oh * 1.15, 8)
        size = 0.001 + 0.0045 * np.clip(key - 0.4, 0, 1)
        pits = 0.05 * smoothstep(size, size * 0.2, near + 0.004 * noise(ox * 9, od * 9, oh * 9, 11)) * (key > 0.4)
        near, key, _ = cells(ox * 0.95 + 0.4 * noise(ox, od, oh, 6), od * 0.7, oh * 1.5, 5)
        chip = 0.012 + 0.16 * smoothstep(0.4, 1.0, key) * smoothstep(0.5, 0.1, near) + 0.045 * np.abs(noise(ox * 2.7, od * 2.7, oh * 2.7, 9))
        trowel = 0.034 * noise(ox * 0.7 + oh * 0.5, oh * 1.5, od * 0, 12) + 0.025 * smoothstep(0.5, 0.6, noise(ox * 1.3 + 0.5 * noise(ox * 3, oh * 3, od * 0, 18), oh * 2.3, od * 0, 13))
        flare = np.clip(0.02 + 0.3 * noise(ox * 0.8, od * 0.3, oh * 0.8, 50), 0, 0.22)
    else:
        cut = grain = pits = chip = trowel = flare = 0.0

    inward = FRONT - d
    ledge = 0.7 + 0.05 * noise(x * 0.5, d * 0.6, h * 0, 14)
    ceiling = spline(CEILING, x) + 0.05 * inward
    underside = spline(UNDERSIDE, x) + 0.02 * inward
    ground = spline(GROUND, x) + 0.04 * noise(x * 0.6, d * 0.7, h * 0, 15)

    left = smoothstep(-3.6, -7.4, x)
    upper_wall = -0.12 + 0.28 * noise(x * 0.4, h * 0.5, h * 0, 16) - 0.45 * smoothstep(4.2, 6.0, x)
    upper_wall = upper_wall * (1 - left) + left * (-1.35 - 0.12 * (h - 0.7)) + 0.3 * smoothstep(1.7, 0.7, h)
    lower_wall = -0.42 + 0.3 * noise(x * 0.42, h * 0.5, h * 0, 17) + 0.35 * smoothstep(-1.2, -2.6, h)
    upper_wall = upper_wall + 0.45 * np.exp(-((x - 1.4) / 1.7) ** 2)
    lower_wall = lower_wall + 2.3 * np.exp(-((x + 5.5) / 1.6) ** 2)
    east_edge = 7.12 - 0.13 * inward - 0.07 * (h - 0.4) ** 2
    west_edge = -7.0 + 0.16 * inward + 0.35 * (h + 1.25) ** 2
    tip = 5.05 - 0.12 * smoothstep(0.55, -0.25, h) - 0.05 * inward
    flank = -3.75 - 0.52 * inward + 0.32 * (h - 3.2)

    wall = cut + grain
    level = 0.09 * cut + 0.25 * grain
    soffit = 0.65 * cut + grain
    open_corner = smin(h - ceiling + soffit, x - flank + 0.8 * cut + grain, 0.5)
    up_wall = upper_wall + wall - d
    low_wall = lower_wall + wall - d
    east = x - east_edge + 0.8 * cut + grain
    west = west_edge - x + 0.8 * cut + grain
    top = ledge + level - oh
    base = ground + level - oh
    under = h - underside + soffit
    end = tip - x + 0.5 * cut + grain

    upper = smax(smax(smax(up_wall, open_corner, 0.8), top, 0.35), east, 0.9)
    lower = smax(smax(smax(low_wall, under, 0.7), base, 0.45), smax(east, west, 0.1), 0.9)
    shaft = smax(smax(smax(smax(low_wall, up_wall, 0.5), open_corner, 0.8), base, 0.45), smax(end, east, 0.1), 0.6)
    cavity = smin(smin(upper, lower, 0.03), shaft, 0.12)
    cavity = smin(cavity, tunnel(ox, od, oh) + 0.5 * cut + grain, 0.4)

    lid = oh - TOP + 0.03 * np.abs(noise(ox * 0.8, od * 1.3, oh * 0, 60)) + 0.25 * grain
    face = od - FRONT + pits + trowel + 0.25 * grain
    solid = smax(face, -cavity, 0.03)
    solid = smax(solid, (face - cavity) * 0.7071 + chip, 0.03)
    solid = smax(solid, 0.45 * face - 0.89 * cavity + flare, 0.08)
    solid = smax(solid, lid + 0.6 * pits, 0.03)
    solid = smax(solid, (face + lid) * 0.7071 + chip, 0.03)
    solid = smax(solid, (lid - cavity) * 0.7071 + chip, 0.03)
    side = np.maximum(LEFT - ox, ox - RIGHT)
    solid = smax(solid, (np.maximum(side, -9) + face) * 0.7071 + chip, 0.03)
    box = np.maximum(np.maximum(side + 0.3 * pits + 0.5 * trowel, BACK - od), BOTTOM - oh)
    return smax(solid, box, 0.04)


def evaluate(x, d, h, detailed, size=250000):
    out = np.empty(x.shape, np.float32)

    def work(start):
        part = slice(start, start + size)
        out[part] = field(x[part], d[part], h[part], detailed)

    with ThreadPoolExecutor(20) as pool:
        list(pool.map(work, range(0, len(x), size)))
    return out


def sculpt(voxel):
    axes = [np.arange(a, b, voxel, dtype=np.float32) for a, b in zip(LOWER, UPPER)]
    shape = tuple(len(axis) for axis in axes)
    x, y, z = (axis.ravel() for axis in np.meshgrid(*axes, indexing="ij"))
    values = evaluate(x, -y, z, False)
    band = np.flatnonzero(np.abs(values) < 0.42)
    print("voxels", len(values), "band", len(band))
    values[band] = evaluate(x[band], -y[band], z[band], True)
    grid = openvdb.FloatGrid(1.0)
    grid.copyFromArray(np.clip(values, -1, 1).reshape(shape))
    points, triangles, quads = grid.convertToPolygons(0.0, 0.0)
    points = points * voxel + np.array(LOWER)
    return points, quads


def add_mesh(name, points, quads):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], quads)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    keep_largest(obj)
    mesh.shade_smooth()
    return obj


def keep_largest(obj):
    mesh = obj.data
    select(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="VERT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    x = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", x)
    mesh.vertices[int(np.argmin(x[2::3]))].select = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_linked()
    bpy.ops.mesh.select_all(action="INVERT")
    bpy.ops.mesh.delete(type="VERT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def select(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def reduce(high):
    low = high.copy()
    low.data = high.data.copy()
    low.name = low.data.name = "Clay"
    bpy.context.collection.objects.link(low)
    select(low)
    modifier = low.modifiers.new("Reduce", "DECIMATE")
    modifier.ratio = LOW_TRIANGLES / (2 * len(high.data.polygons))
    modifier.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    relax_folds(low)
    low.data.shade_smooth()
    return low


def relax_folds(low, reach=0.12):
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
    inner = (x > LEFT + 0.08) & (x < RIGHT - 0.08) & (z < TOP - 0.06) & (y < -BACK - 0.08) & (z > BOTTOM + 0.08)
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
    print("folded", folded.sum(), "moved", (length > 0).sum())
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.update()


def unwrap(low):
    select(low)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.0, area_weight=0.4)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh = low.data
    layer = mesh.uv_layers.active.data
    for face in mesh.polygons:
        x, y, z = face.center
        hidden = y > -BACK - 0.03 or z < BOTTOM + 0.03
        side = x < LEFT + 0.03 or x > RIGHT - 0.03
        if hidden or side:
            for loop in face.loop_indices:
                layer[loop].uv *= 0.06 if hidden else 0.4
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=0.0015, rotate=True, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh.uv_layers.active.name = "UVMap"


def main():
    output, voxel = sys.argv[sys.argv.index("--") + 1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    high = add_mesh("ClayHigh", *sculpt(float(voxel)))
    low = reduce(high)
    unwrap(low)
    print("high", len(high.data.polygons) * 2, "low", len(low.data.polygons))
    bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(output), compress=False)


main()
