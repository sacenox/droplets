import math
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

FPS = 24
CYCLE = 16
STRIDE = 0.26
LIFT = 0.075
BODY_BOTTOM = 0.12
BODY_TOP = 1.0
BODY_RADIUS = 0.40
TAPER = 1.35
FOOT_X = 0.105
ANKLE_Z = 0.07
TIP_JOINTS = (0.47, 0.64, 0.81)
FACING = {"walk.right": 1, "walk.left": -1}
FACING_YAW = math.radians(40)
CLIMB_STRIDE = 0.18
CLIMBING = {"climb.right": 1, "climb.left": -1}
CLIMB_YAW = math.radians(48)
CLIMB_LEAN = 21
CLIMB_CENTER = Vector((-0.325, 0.0, 0.295))
CLIMB_PEEL = 0.12
CLIMB_SPLAY = 14
CLIMB_SPREAD = 0.135
SOLE = Vector((0.111, -0.040, 0.0))
FLOATING = {"float.right": 1, "float.left": -1}
FLOAT_YAW = math.radians(27)
FLOAT_DROOP = 42
FLOAT_SPLAY = 12
FLOAT_HIP = Vector((0.0, 0.0, 0.09))
BUBBLE_CENTER = Vector((0.0, 0.0, 0.48))
BUBBLE_RADIUS = 0.72
BUBBLE_CLEARANCE = 0.10
BOMB = "bomb"
BOMB_STANCE = 0.145
BOMB_SPLAY = 12
BOMB_WIDTH = (1.32, 1.65)
SWELL_WIDTH = 0.43
BLOCK = "block"
BLOCK_STANCE = 0.15
BLOCK_SPLAY = 10
BLOCK_WIDTH = (0.95, 1.15)
BUILDING = {"build.right": 1, "build.left": -1}
BUILD_STEP_X = 0.36
BUILD_STEP_Z = 0.20
BUILD_RISER_X = 0.21
BUILD_LEAD = (5, 5.75, 10)
BUILD_TRAIL = (10, 10, 16)
BUILD_LIFT = 0.05
BUILD_PIVOT = 0.30
BUILD_ADVANCE = ((0, 0.0), (3, 0.0), (5, 0.0), (7, 0.045), (10, 0.175), (12, 0.285), (14, 0.345))
BUILD_RISE = ((0, 0.03), (3, 0.016), (5, 0.04), (7, 0.085), (10, 0.13), (12, 0.205), (14, 0.24))
BUILD_NOD = ((0, 4), (3, 21), (5, 7), (7, -1), (10, 7), (13, 9))
BUILD_SQUASH = ((0, 0.05), (3, 0.50), (5, 0.05), (7, -0.20), (10, 0.12), (12, -0.15), (14, 0.05))
BASHING = {"bash.right": 1, "bash.left": -1}
BASH_WALL_X = 0.28
BASH_BORE_Z = 0.46
BASH_BORE_RADIUS = 0.27
BASH_YAW = math.radians(60)
BASH_BELLY = Vector((0.0, 0.0, 0.42))
BASH_LEAD = Vector((-0.03, 0.075, 0.0))
BASH_TRAIL = Vector((-0.385, -0.10, 0.0))
BASH_LEAN = ((0, 67), (2, 59), (4, 55), (6, 64), (8, 75), (10, 75), (13, 72))
BASH_DRIVE = ((0, -0.125), (2, -0.185), (4, -0.21), (6, -0.13), (8, 0.0), (10, -0.01), (13, -0.075))
BASH_HEIGHT = ((0, 0.40), (4, 0.385), (6, 0.39), (8, 0.415), (10, 0.415), (13, 0.405))
BASH_HEEL = ((0, 34), (4, 22), (6, 36), (8, 54), (10, 52), (13, 42))
BASH_SQUASH = ((0, 0.02), (2, -0.20), (4, -0.35), (6, -0.40), (8, 0.25), (9, 0.50), (11, 0.10), (13, -0.10))
BASH_SCOOP = ((0, -4), (4, -9), (6, -9), (8, -10), (9.5, -7), (11.5, 1), (14, -2))
BASH_SCRAPE = ((0, 0), (4, -4), (7, -7), (9, 9), (11, -9), (13, 5))
MINING = {"mine.right": 1, "mine.left": -1}
MINE_SLOPE = math.radians(45)
MINE_POCKET_X = 0.18
MINE_POCKET_Z = 0.35
MINE_RADIUS = 0.36
MINE_YAW = math.radians(29)
MINE_LEAN = 43
MINE_BELLY = Vector((0.0, 0.0, 0.40))
MINE_SEAT = -0.165
MINE_FEET = {"foot.L": (28, 50, 0.050, 0.0), "foot.R": (-27, 18, -0.060, 0.5)}
MINE_REACH = 0.328
MINE_KICK = ((0, -0.045), (3, -0.125), (4.5, -0.075), (6, 0.0), (8, 0.0), (11, -0.012), (14, -0.035))
MINE_FLEX = ((0, 4), (3, 24), (6, 0), (8, 0), (12, 0))
MINE_DRIVE = ((0, -0.006), (3, -0.050), (6, 0.008))
MINE_SQUASH = ((0, 0.12), (1.5, -0.12), (3, -0.05), (4.5, -0.28), (6, 0.48))
MINE_WHIP = ((0, 3), (1.5, -4), (4, 7), (6, -3), (7, -9))
DIG = "dig"
DIG_SHAFT_RADIUS = 0.38
DIG_RIM_Z = 0.34
DIG_STANCE = 0.115
DIG_SPLAY = 8
DIG_COCK = 0.082
DIG_TOE = 22
DIG_SCRAPE = 0.025
DIG_BELLY = Vector((0.0, 0.0, 0.42))
DIG_PLUNGE = ((0, 0.022), (2, 0.062), (4, -0.004), (5, -0.008), (6.5, 0.014))
DIG_SQUASH = ((0, -0.02), (2, -0.23), (4, 0.30), (5, 0.36), (6.5, 0.06))
DIG_TWIST = ((0, -5), (2, -11), (4, 9), (5, 13), (6.5, 9))
DIG_ROLL = ((0, -1), (2, -5), (4, 6), (5, 7), (6.5, 3))
DIG_WHIP = ((0, 2), (2, 5), (4, -7), (5, -5), (6.5, 6))
DIG_NOD = ((0, 0), (2, -4), (4, 7), (5, 3), (6.5, -3))
FILM_START = {"climb.right": 32, "climb.left": 64, "float.right": 96, "float.left": 128, BOMB: 160, BLOCK: 192, "build.right": 224, "build.left": 256, "bash.right": 288, "bash.left": 320, "mine.right": 352, "mine.left": 384, DIG: 416}
TRIANGLES = {"film": 40000, "game": 2600}
VOXEL = 0.011


def smoothstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def tube(name, rings, segments=48):
    verts, faces = [], []
    for center, radius_x, radius_y in rings:
        for k in range(segments):
            a = math.tau * k / segments
            verts.append(center + Vector((radius_x * math.cos(a), radius_y * math.sin(a), 0)))
    for i in range(len(rings) - 1):
        for k in range(segments):
            a, b = i * segments + k, i * segments + (k + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    last = (len(rings) - 1) * segments
    faces.append(tuple(reversed(range(segments))))
    faces.append(tuple(range(last, last + segments)))
    return add_object(name, verts, faces)


def add_object(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def ellipsoid(name, center, radii, rotation=None, segments=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1)
    obj = bpy.context.object
    obj.name = obj.data.name = name
    turn = (rotation or Quaternion()).to_matrix().to_4x4()
    obj.data.transform(Matrix.Translation(center) @ turn @ Matrix.Diagonal((*radii, 1)))
    return obj


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def curl_at(z):
    return 0.11 * max(((z - BODY_BOTTOM) / (BODY_TOP - BODY_BOTTOM) - 0.4) / 0.6, 0) ** 2


def teardrop():
    rings = []
    count = 72
    for i in range(1, count):
        angle = math.pi * (1 - i / count)
        height = (1 + math.cos(angle)) / 2
        radius = BODY_RADIUS * math.sin(angle) * math.sin(angle / 2) ** TAPER
        z = BODY_BOTTOM + (BODY_TOP - BODY_BOTTOM) * height
        radius += 0.034 * math.sin(angle) ** 0.5 * height ** 6
        rings.append((Vector((0, curl_at(z), z)), radius, radius))
    return tube("Body", rings)


def leg(side):
    x = side * FOOT_X
    shin = tube("Shin", [
        (Vector((x, 0, 0.05)), 0.050, 0.050),
        (Vector((x, 0, 0.10)), 0.047, 0.047),
        (Vector((x * 0.97, 0, 0.17)), 0.060, 0.060),
        (Vector((x * 0.92, 0, 0.25)), 0.085, 0.085),
    ])
    foot = ellipsoid("Foot", Vector((x * 1.06, -0.040, 0.034)), (0.062, 0.098, 0.052))
    return [shin, foot]


def body_mesh(triangles):
    parts = [teardrop(), *leg(1), *leg(-1)]
    select(parts)
    bpy.ops.object.join()
    body = bpy.context.object
    body.data.remesh_voxel_size = VOXEL
    bpy.ops.object.voxel_remesh()
    smooth = body.modifiers.new("Smooth", "SMOOTH")
    smooth.factor, smooth.iterations = 0.5, 14
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    for v in body.data.vertices:
        v.co.z = max(v.co.z, 0.0)
    body.data.calc_loop_triangles()
    reduce = body.modifiers.new("Reduce", "DECIMATE")
    reduce.ratio = min(1.0, triangles / len(body.data.loop_triangles))
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    body.data.shade_smooth()
    return body


def eye_mesh(body, detail):
    eyes = []
    for side in (1, -1):
        angle = math.radians(30) * side
        outward = Vector((math.sin(angle), -math.cos(angle), 0.0))
        hit, location, normal, _ = body.ray_cast(outward + Vector((0, 0, 0.43)), -outward)
        if not hit:
            raise RuntimeError(f"Eye placement missed the body at side {side}. Check BODY_RADIUS.")
        turn = Vector((0, 0, 1)).rotation_difference(normal)
        eyes.append(ellipsoid("Eyes", location - normal * 0.006, (0.047, 0.047, 0.026), turn, *detail))
    select(eyes)
    bpy.ops.object.join()
    eyes[0].data.shade_smooth()
    return eyes[0]


def rig():
    data = bpy.data.armatures.new("Droplet")
    obj = bpy.data.objects.new("Droplet", data)
    bpy.context.collection.objects.link(obj)
    select([obj])
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(name, head, length, parent):
        b = data.edit_bones.new(name)
        b.head, b.tail = head, Vector(head) + Vector((0, 0, length))
        b.align_roll((0, -1, 0))
        b.parent = data.edit_bones[parent] if parent else None

    bone("root", (0, 0, 0), 0.1, None)
    bone("body", (0, 0, 0.2), TIP_JOINTS[0] - 0.2, "root")
    parent = "body"
    for i, z in enumerate(TIP_JOINTS):
        end = TIP_JOINTS[i + 1] if i + 1 < len(TIP_JOINTS) else BODY_TOP
        bone(f"tip{i + 1}", (0, curl_at(z), z), end - z, parent)
        parent = f"tip{i + 1}"
    for name, side in (("foot.L", 1), ("foot.R", -1)):
        bone(name, (side * FOOT_X, 0, ANKLE_Z), 0.06, "root")
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def body_weights(co):
    foot = 0.0
    side = 1 if co.x > 0 else -1
    if co.z < 0.24:
        reach = math.hypot(co.x - side * FOOT_X, max(co.y, 0) + min(co.y + 0.05, 0))
        near = 1 - smoothstep(0.07, 0.15, reach) if co.z > 0.10 else 1.0
        foot = (1 - smoothstep(0.075, 0.215, co.z)) * near
    bends = [smoothstep(z - 0.12, z + 0.12, co.z) for z in TIP_JOINTS]
    chain = [1 - bends[0], bends[0] * (1 - bends[1]), bends[0] * bends[1] * (1 - bends[2]), bends[0] * bends[1] * bends[2]]
    weights = {name: w * (1 - foot) for name, w in zip(("body", "tip1", "tip2", "tip3"), chain)}
    weights["foot.L" if side > 0 else "foot.R"] = foot
    return weights


def squash_point(co, amount):
    free = smoothstep(0.10, 0.26, co.z)
    wide = 1 + amount * 0.62 * free * (1 - smoothstep(0.55, 0.95, co.z))
    return Vector((co.x * wide, co.y * wide, co.z - (co.z - 0.12) * amount * free))


def swell_point(co):
    dome = 1 - 0.06 * ((co.z - 0.46) / 0.26) ** 2 if co.z < 0.72 else 0.94
    neck = 0.26 * smoothstep(0.70, 0.88, co.z) * (1 - smoothstep(0.90, 1.02, co.z))
    wide = 1 + SWELL_WIDTH * smoothstep(0.09, 0.22, co.z) * dome * (1 - smoothstep(0.67, 0.90, co.z)) - neck
    axis = curl_at(co.z)
    lift = 0.055 * smoothstep(0.10, 0.28, co.z) + 0.085 * smoothstep(0.24, 0.74, co.z) + 0.05 * smoothstep(0.72, 1.0, co.z)
    return Vector((co.x * wide, axis + (co.y - axis) * wide, co.z + lift))


def swell_eyes(eyes):
    shift = {}
    for side in (1, -1):
        bead = [v.co for v in eyes.data.vertices if v.co.x * side > 0]
        anchor = sum(bead, Vector()) / len(bead)
        shift[side] = swell_point(anchor) - anchor
    return lambda co: co + shift[1 if co.x > 0 else -1]


def bind(obj, armature, weights_at, swell_at):
    obj.parent = armature
    obj.modifiers.new("Armature", "ARMATURE").object = armature
    groups = {b.name: obj.vertex_groups.new(name=b.name) for b in armature.data.bones if b.name != "root"}
    for v in obj.data.vertices:
        for name, weight in weights_at(v.co).items():
            if weight > 0.001:
                groups[name].add([v.index], weight, "REPLACE")
    obj.shape_key_add(name="Basis")
    key = obj.shape_key_add(name="Squash")
    key.slider_min = -1
    for v, point in zip(obj.data.vertices, key.data):
        point.co = squash_point(v.co, 0.20)
    key = obj.shape_key_add(name="Swell")
    key.slider_min, key.slider_max = 0.0, 1.5
    for v, point in zip(obj.data.vertices, key.data):
        point.co = swell_at(v.co)


def tilt(direction, degrees):
    return Quaternion(Vector((-direction.y, direction.x, 0)), math.radians(degrees))


def foot_path(phase):
    if phase < 0.5:
        return STRIDE * (0.5 - phase / 0.5), 0.0, 0.0
    swing = (phase - 0.5) / 0.5
    reach = STRIDE * (-0.5 + smoothstep(0, 1, swing))
    return reach, LIFT * math.sin(math.pi * swing) ** 1.2, 26 * math.sin(math.tau * swing)


def walk_pose(phase, heading):
    yaw = Quaternion((0, 0, 1), heading * FACING_YAW)
    travel = yaw.inverted() @ Vector((heading, 0, 0))
    across = Vector((-travel.y, travel.x, 0))
    beat = 2 * math.tau * phase
    sway = math.sin(math.tau * phase)
    left_side = 1 if across.x > 0 else -1

    def lag(delay):
        return math.sin(beat - delay)

    pose = {
        "root": (yaw, Vector()),
        "body": (
            tilt(travel, 5 + 2 * lag(0.6)) @ tilt(across, 3.5 * sway * left_side),
            Vector((0, 0, -0.020 * math.cos(beat - 0.35))) + across * (0.018 * sway * left_side),
        ),
    }
    for i, (rest, swing) in enumerate(((5, 4), (9, 7), (13, 11))):
        bend = tilt(travel, -rest + swing * lag(1.5 + 0.75 * i))
        side = tilt(across, -(3 + 3 * i) * math.sin(math.tau * phase - 0.9 - 0.45 * i) * left_side)
        pose[f"tip{i + 1}"] = (bend @ side, Vector())
    for name, offset in (("foot.L", 0.0), ("foot.R", 0.5)):
        reach, lift, pitch = foot_path((phase + offset) % 1)
        pose[name] = (tilt(travel, pitch), travel * reach + Vector((0, 0, lift)))
    return pose, 0.27 * math.cos(beat - 0.45)


def climb_foot(phase):
    if phase < 0.5:
        return CLIMB_STRIDE * (0.5 - phase / 0.5), 0.0, 0.0
    swing = (phase - 0.5) / 0.5
    reach = CLIMB_STRIDE * (-0.5 + smoothstep(0, 1, swing) ** 1.8)
    return reach, CLIMB_PEEL * math.sin(math.pi * swing), 60 * math.sin(math.pi * swing)


def climb_pose(phase):
    beat = 2 * math.tau * phase
    sway = math.sin(math.tau * phase)
    away = Vector((-1, 0, 0))
    turn = tilt(away, CLIMB_LEAN) @ Quaternion((0, 0, 1), CLIMB_YAW)
    into = turn.inverted()
    root = CLIMB_CENTER - turn @ Vector((0, 0, 0.4))
    back = Vector((0, 1, 0))
    across = Vector((1, 0, 0))

    def lag(delay):
        return math.sin(beat - delay)

    pose = {
        "root": (turn, root),
        "body": (
            Quaternion((0, 0, 1), math.radians(5 * sway)) @ tilt(back, 2.5 * lag(0.6)) @ tilt(across, 4 * sway),
            into @ Vector((0.006 * math.cos(beat - 0.35), 0.014 * sway, -0.024 * math.cos(beat - 0.35))),
        ),
    }
    for i, (rest, swing) in enumerate(((-4, 3), (-1, 5), (8, 9))):
        bend = tilt(back, rest + swing * lag(1.5 + 0.75 * i))
        side = tilt(across, -(3 + 3 * i) * math.sin(math.tau * phase - 0.9 - 0.45 * i))
        pose[f"tip{i + 1}"] = (bend @ side, Vector())
    flat = Quaternion((1, 0, 0), math.radians(CLIMB_SPLAY)) @ Matrix(((0, 0, -1), (1, 0, 0), (0, -1, 0))).to_quaternion()
    for name, side, offset in (("foot.L", 1, 0.0), ("foot.R", -1, 0.5)):
        reach, peel, pitch = climb_foot((phase + offset) % 1)
        sole = Vector((side * SOLE.x, SOLE.y, SOLE.z))
        ankle = Vector((side * FOOT_X, 0, ANKLE_Z))
        facing = flat @ tilt(Vector((0, -1, 0)), pitch)
        planted = Vector((-peel, side * CLIMB_SPREAD, reach)) + facing @ (ankle - sole)
        pose[name] = (into @ facing, into @ (planted - root) - ankle)
    return pose, 0.25 * math.cos(beat - 0.45)


def float_pose(phase):
    beat = math.tau * phase
    yaw = Quaternion((0, 0, 1), FLOAT_YAW)
    right = yaw.inverted() @ Vector((1, 0, 0))
    front = Vector((0, -1, 0))

    def lag(delay):
        return math.sin(beat - delay)

    pose = {
        "root": (yaw, Vector((0.035 * lag(0), 0, 0.018 * lag(math.pi / 2)))),
        "body": (tilt(right, 6 * lag(0.7)) @ tilt(front, 1.5 * lag(1.6)), Vector((0, 0, 0.008 * lag(2.2)))),
    }
    for i, (rest, swing) in enumerate(((3, 2.5), (6, 4.5), (9, 7))):
        pose[f"tip{i + 1}"] = (tilt(right, -rest + swing * lag(1.4 + 0.6 * i)) @ tilt(front, 0.4 * swing * lag(2.2 + 0.6 * i)), Vector())
    for name, side, delay in (("foot.L", 1, 0.5), ("foot.R", -1, 0.5 + math.pi)):
        kick = lag(delay)
        splay = Quaternion((0, 0, 1), math.radians(side * FLOAT_SPLAY))
        turn = splay @ tilt(front, FLOAT_DROOP - 7 * lag(delay + 0.5))
        pose[name] = (turn, FLOAT_HIP - turn @ FLOAT_HIP + Vector((0, -0.018 * kick, -0.056 + 0.006 * kick)))
    return pose, 0.08 * lag(1.1)


def bomb_pose(progress):
    frame = progress * CYCLE
    fill = smoothstep(1, 9.5, frame)
    strain = smoothstep(8, 11, frame)
    throb = strain * math.cos(math.tau * (frame - 10) / 3)
    fear = 0.12 + 0.63 * smoothstep(2, 10, frame) + 0.25 * smoothstep(10, 16, frame)
    crouch = 1 - smoothstep(1, 7, frame)
    swell = fill + 0.005 * strain + 0.05 * throb
    front = Vector((0, -1, 0))
    right = Vector((1, 0, 0))

    def shake(period, delay=0.0):
        return fear * math.cos(math.tau * (frame - delay) / period)

    pose = {
        "root": (Quaternion(), Vector()),
        "body": (
            Quaternion((0, 0, 1), math.radians(3.5 * shake(2))) @ tilt(right, 3 * shake(2.3)) @ tilt(front, 1.6 * shake(2.7) + 3 * crouch),
            Vector((0.008 * shake(2.3), 0, 0.010 * throb - 0.012 * crouch)),
        ),
    }
    for i, (lean, whip) in enumerate(((4, 2), (11, 4), (19, 9))):
        delay = 0.35 * (i + 1)
        turn = tilt(right, lean - whip * shake(2.3, delay)) @ tilt(front, 0.7 * whip * shake(2.7, delay))
        joint = Vector((0, curl_at(TIP_JOINTS[i]), TIP_JOINTS[i]))
        pivot = swell * (swell_point(joint) - joint)
        pose[f"tip{i + 1}"] = (turn, pivot - turn @ pivot)
    for name, side in (("foot.L", 1), ("foot.R", -1)):
        pose[name] = (Quaternion((0, 0, 1), math.radians(side * BOMB_SPLAY)), Vector((side * (BOMB_STANCE - FOOT_X), 0, 0)))
    return pose, 0.30 * crouch - 0.05 * throb, swell


def block_pose(phase):
    beat = math.tau * phase
    front = Vector((0, -1, 0))
    right = Vector((1, 0, 0))

    def brace(delay):
        swing = math.sin(beat - delay)
        return swing * (1.5 - 0.5 * swing * swing)

    pose = {
        "root": (Quaternion(), Vector()),
        "body": (
            Quaternion((0, 0, 1), math.radians(4.5 * brace(0.35))) @ tilt(right, 3 * brace(0)) @ tilt(front, 1.5),
            Vector((0.010 * brace(0), 0, 0)),
        ),
    }
    for i, (lean, drag) in enumerate(((3, 0.5), (8, 0.8), (17, 1.1))):
        pose[f"tip{i + 1}"] = (tilt(right, -lean - drag * brace(0.35 + 0.1 * i)), Vector())
    for name, side in (("foot.L", 1), ("foot.R", -1)):
        pose[name] = (Quaternion((0, 0, 1), math.radians(side * BLOCK_SPLAY)), Vector((side * (BLOCK_STANCE - FOOT_X), 0, 0)))
    return pose, 0.085 - 0.02 * math.cos(2 * beat)


def cyclic(keys, frame, advance=0.0):
    cycle, frame = divmod(frame, CYCLE)
    points = [(k + CYCLE * turn, v + advance * turn) for turn in (-1, 0, 1, 2) for k, v in keys]
    i = max(n for n, (k, _) in enumerate(points) if k <= frame)
    before, (start, a), (end, b), after = points[i - 1:i + 3]
    span = end - start
    t = (frame - start) / span
    leave = (b - before[1]) / (end - before[0]) * span
    arrive = (after[1] - a) / (after[0] - start) * span
    curve = a + leave * t + (3 * (b - a) - 2 * leave - arrive) * t ** 2 + (2 * (a - b) + leave + arrive) * t ** 3
    return curve + advance * cycle


def build_foot(frame, swing):
    lift, push, land = swing
    t = min(max((frame - lift) / (land - lift), 0.0), 1.0)
    reach = BUILD_STEP_X * smoothstep(push, land, frame)
    height = BUILD_STEP_Z * smoothstep(0, 0.45, t) + BUILD_LIFT * math.sin(math.pi * t)
    return Vector((reach, 0, height)), -18 * math.sin(math.pi * t) ** 2


def build_pose(progress):
    frame = progress * CYCLE
    yaw = Quaternion((0, 0, 1), FACING_YAW)
    into = yaw.inverted()
    travel = into @ Vector((1, 0, 0))

    def nod(delay):
        return cyclic(BUILD_NOD, frame - delay)

    def speed(delay):
        return cyclic(BUILD_ADVANCE, frame - delay + 0.5, BUILD_STEP_X) - cyclic(BUILD_ADVANCE, frame - delay - 0.5, BUILD_STEP_X)

    root = Vector((cyclic(BUILD_ADVANCE, frame, BUILD_STEP_X), 0, BUILD_STEP_Z * progress))
    lean = nod(0)
    crouch = Vector((0, 0, cyclic(BUILD_RISE, frame, BUILD_STEP_Z) - root.z))
    pose = {
        "root": (yaw, root),
        "body": (tilt(travel, lean), crouch - travel * (BUILD_PIVOT * math.sin(math.radians(lean)))),
    }
    for i, (rest, drag) in enumerate(((4, 60), (8, 110), (12, 170))):
        whip = 0.45 * (nod(0.9 * (i + 1)) - nod(0.9 * i))
        pose[f"tip{i + 1}"] = (tilt(travel, whip - rest - drag * speed(0.8 * (i + 1))), Vector())
    for name, swing in (("foot.L", BUILD_LEAD), ("foot.R", BUILD_TRAIL)):
        offset, pitch = build_foot(frame, swing)
        pose[name] = (tilt(travel, pitch), into @ (offset - root))
    return pose, cyclic(BUILD_SQUASH, frame)


def toe_drop(degrees):
    angle = math.radians(degrees)
    along = max(0.098 * math.sin(angle), 1e-6)
    depth = 0.052 * math.cos(angle)
    down = min(depth / math.hypot(along, depth), 0.034 / 0.052)
    return 0.098 * math.sin(angle) * math.sqrt(1 - down * down) + depth * down


def bash_pose(phase):
    frame = phase * CYCLE
    yaw = Quaternion((0, 0, 1), BASH_YAW)
    into = yaw.inverted()
    travel = into @ Vector((1, 0, 0))
    across = into @ Vector((0, 1, 0))
    lean = tilt(travel, cyclic(BASH_LEAN, frame))
    belly = into @ Vector((cyclic(BASH_DRIVE, frame), 0, cyclic(BASH_HEIGHT, frame)))
    joint = Vector((0, 0, 0.2))
    pose = {
        "root": (yaw, Vector()),
        "body": (lean, belly - joint - lean @ (BASH_BELLY - joint)),
    }
    for i, (scoop, scrape) in enumerate(((0.6, 0.5), (1.0, 0.9), (1.4, 1.4))):
        delay = 0.35 * i
        bend = tilt(travel, -scoop * cyclic(BASH_SCOOP, frame - delay))
        side = tilt(across, scrape * cyclic(BASH_SCRAPE, frame - delay))
        pose[f"tip{i + 1}"] = (bend @ side, Vector())
    front = Vector((0, -1, 0))
    heel = cyclic(BASH_HEEL, frame)
    for name, side, stand, pitch in (("foot.L", 1, BASH_LEAD, 0.0), ("foot.R", -1, BASH_TRAIL, heel)):
        ankle = Vector((side * FOOT_X, 0, ANKLE_Z))
        middle = Vector((side * FOOT_X * 1.06, -0.040, 0.034))
        turn = tilt(front, pitch)
        roll = math.radians(pitch)
        planted = into @ stand + Vector((0, 0, toe_drop(pitch))) + front * (0.074 - 0.074 * math.cos(roll))
        pose[name] = (turn, planted + turn @ (ankle - middle) - ankle)
    return pose, cyclic(BASH_SQUASH, frame)


def slope_axes():
    return Vector((math.cos(MINE_SLOPE), 0, -math.sin(MINE_SLOPE))), Vector((math.sin(MINE_SLOPE), 0, math.cos(MINE_SLOPE)))


def mine_pose(phase):
    frame = phase * CYCLE
    along, normal = slope_axes()
    pocket = Vector((MINE_POCKET_X, 0, MINE_POCKET_Z))
    turn = tilt(Vector((-1, 0, 0)), MINE_LEAN) @ Quaternion((0, 0, 1), MINE_YAW)
    into = turn.inverted()
    root = pocket + along * MINE_SEAT - turn @ MINE_BELLY
    hang = into @ -normal
    across = into @ Vector((0, -1, 0))
    sway = math.sin(math.tau * (phase - 0.05))

    def stomp(keys, delay=0.0):
        return cyclic([(k + beat, v) for beat in (0, CYCLE // 2) for k, v in keys], frame - delay)

    lean = Quaternion((0, 0, 1), math.radians(4 * sway)) @ tilt(hang, 2.5 * sway)
    joint = Vector((0, 0, 0.2))
    belly = MINE_BELLY + into @ (along * stomp(MINE_DRIVE))
    pose = {"root": (turn, root), "body": (lean, belly - joint - lean @ (MINE_BELLY - joint))}
    for i, (rest, whip) in enumerate(((-5, 0.5), (1, 0.8), (23, 1.2))):
        delay = 0.5 * i
        bend = tilt(hang, rest + whip * stomp(MINE_WHIP, delay))
        side = tilt(across, (2 + 2 * i) * math.sin(math.tau * (phase - 0.12 - 0.04 * i)))
        pose[f"tip{i + 1}"] = (bend @ side, Vector())
    for name, (splay, toe, depth, offset) in MINE_FEET.items():
        side = 1 if name == "foot.L" else -1
        angle, flare = math.radians(splay), math.radians(toe)
        beat = frame - offset * CYCLE
        press = along * math.cos(angle) + normal * math.sin(angle)
        rise = normal * math.cos(angle) - along * math.sin(angle)
        point = Vector((0, -1, 0)) * math.cos(flare) + rise * math.sin(flare)
        facing = Matrix((point.cross(press), -point, -press)).transposed().to_quaternion()
        facing = facing @ tilt(Vector((0, -1, 0)), -cyclic(MINE_FLEX, beat))
        middle = Vector((side * FOOT_X * 1.06, -0.040, 0.034))
        ankle = Vector((side * FOOT_X, 0, ANKLE_Z))
        planted = pocket + press * (MINE_REACH - middle.z) + Vector((0, depth, 0)) + along * cyclic(MINE_KICK, beat)
        pose[name] = (into @ facing, into @ (planted + facing @ (ankle - middle) - root) - ankle)
    return pose, stomp(MINE_SQUASH)


def dig_foot(frame):
    beat = (frame + 6) % CYCLE - 6
    lift = smoothstep(-2, 2, beat) * (1 - smoothstep(2, 4, beat))
    drag = smoothstep(3, 8, beat) if beat > 2 else 1 - smoothstep(-2, 2, beat)
    return lift, drag


def dig_pose(phase):
    frame = phase * CYCLE
    front = Vector((0, -1, 0))
    right = Vector((1, 0, 0))

    def stomp(keys, delay=0.0):
        return cyclic([(k + beat, v) for beat in (0, CYCLE // 2) for k, v in keys], frame - delay)

    def churn(keys, delay=0.0):
        return cyclic([(k + beat, v * side) for beat, side in ((0, 1), (CYCLE // 2, -1)) for k, v in keys], frame - delay)

    roll = churn(DIG_ROLL)
    turn = Quaternion((0, 0, 1), math.radians(churn(DIG_TWIST))) @ tilt(right, roll) @ tilt(front, -4)
    joint = Vector((0, 0, 0.2))
    belly = DIG_BELLY + Vector((0.0016 * roll, 0, stomp(DIG_PLUNGE)))
    pose = {"root": (Quaternion(), Vector()), "body": (turn, belly - joint - turn @ (DIG_BELLY - joint))}
    for i, (lean, whip) in enumerate(((4, 0.4), (12, 0.8), (24, 1.3))):
        delay = 0.5 * (i + 1)
        side = tilt(right, whip * churn(DIG_WHIP, delay) - lean)
        pose[f"tip{i + 1}"] = (side @ tilt(front, whip * stomp(DIG_NOD, delay)), Vector())
    for name, side, offset in (("foot.L", 1, 0), ("foot.R", -1, CYCLE // 2)):
        lift, drag = dig_foot(frame - offset)
        splay = Quaternion((0, 0, 1), math.radians(side * DIG_SPLAY))
        reach = Vector((side * (DIG_STANCE - FOOT_X), DIG_SCRAPE * (2 * drag - 1), DIG_COCK * lift))
        pose[name] = (splay @ tilt(front, DIG_TOE * lift), reach)
    return pose, stomp(DIG_SQUASH)


def mirrored(pose):
    swap = {"foot.L": "foot.R", "foot.R": "foot.L"}
    return {
        swap.get(name, name): (Quaternion((q.w, q.x, -q.y, -q.z)), Vector((-offset.x, offset.y, offset.z)))
        for name, (q, offset) in pose.items()
    }


def clip_pose(name, progress):
    if name == BOMB:
        return bomb_pose(progress)
    if name in BUILDING:
        pose, squash = build_pose(progress)
        return (pose if BUILDING[name] > 0 else mirrored(pose)), squash, 0.0
    phase = progress % 1
    if name == BLOCK:
        return *block_pose(phase), 0.0
    if name == DIG:
        return *dig_pose(phase), 0.0
    if name in FACING:
        return *walk_pose(phase, FACING[name]), 0.0
    headings, posing = next(x for x in ((CLIMBING, climb_pose), (FLOATING, float_pose), (BASHING, bash_pose), (MINING, mine_pose)) if name in x[0])
    pose, squash = posing(phase)
    return (pose if headings[name] > 0 else mirrored(pose)), squash, 0.0


def owners(armature, meshes):
    return armature, *(m.data.shape_keys for m in meshes)


def play(armature, meshes, name):
    for owner in owners(armature, meshes):
        action = bpy.data.actions[name]
        owner.animation_data.action = action
        owner.animation_data.action_slot = next(x for x in action.slots if x.target_id_type == owner.id_type and x.name_display == owner.name)


def animate(armature, meshes, starts):
    clips = (*FACING, *CLIMBING, *FLOATING, BOMB, BLOCK, *BUILDING, *BASHING, *MINING, DIG)
    for name in clips:
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        for owner in owners(armature, meshes):
            owner.animation_data_create().action = action
        for frame in range(CYCLE + 1):
            pose, squash, swell = clip_pose(name, frame / CYCLE)
            for bone_name, (rotation, offset) in pose.items():
                bone = armature.pose.bones[bone_name]
                rest = bone.bone.matrix_local.to_3x3()
                bone.rotation_mode = "QUATERNION"
                bone.rotation_quaternion = (rest.inverted() @ rotation.to_matrix() @ rest).to_quaternion()
                bone.location = rest.inverted() @ offset
                bone.keyframe_insert("rotation_quaternion", frame=frame)
                bone.keyframe_insert("location", frame=frame)
            for mesh in meshes:
                for shape, value in (("Squash", squash), ("Swell", swell)):
                    key = mesh.data.shape_keys.key_blocks[shape]
                    key.value = value
                    key.keyframe_insert("value", frame=frame)
    for owner in owners(armature, meshes):
        slot = owner.animation_data.action_slot
        for name in clips:
            track = owner.animation_data.nla_tracks.new()
            track.name = name
            strip = track.strips.new(name, starts.get(name, 0), bpy.data.actions[name])
            strip.action_slot = next(x for x in strip.action.slots if x.identifier == slot.identifier)
            if name in starts:
                strip.extrapolation = "NOTHING"
        owner.animation_data.action_extrapolation = "NOTHING"
    play(armature, meshes, "walk.right")


def posed(obj):
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    return [obj.matrix_world @ v.co for v in mesh.vertices]


def slide(body, side, travel, first=0, frames=CYCLE // 2):
    soles = [v.index for v in body.data.vertices if v.co.z < 0.004 and v.co.x * side > 0]
    worst = 0.0
    start = None
    for frame in range(first, first + frames + 1):
        bpy.context.scene.frame_set(frame)
        points = posed(body)
        points = [points[i] + travel * frame for i in soles]
        start = start or points
        worst = max(worst, max((p - q).length for p, q in zip(points, start)))
    return len(soles), worst


def wall_contact(meshes, heading):
    deepest = -math.inf
    loosest = 0.0
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        reach = max(p.x * heading for mesh in meshes for p in posed(mesh))
        deepest = max(deepest, reach)
        loosest = min(loosest, reach)
    return deepest, loosest


def check_climb(armature, meshes):
    speed = Vector((0, 0, 2 * CLIMB_STRIDE / CYCLE))
    for name, heading in CLIMBING.items():
        play(armature, meshes, name)
        worst = max(slide(meshes[0], heading, speed)[1], slide(meshes[0], -heading, speed, CYCLE // 2)[1])
        deepest, loosest = wall_contact(meshes, heading)
        print(f"{name}: planted foot slides {worst:.4f}, deepest wall reach {deepest:.4f}, widest gap {-loosest:.4f}")
        if worst > 0.01:
            raise RuntimeError(f"{name} planted foot slides {worst:.4f} units. Match climb_foot to CLIMB_STRIDE.")
        if deepest > 0.015:
            raise RuntimeError(f"{name} reaches {deepest:.4f} units into the wall. Move CLIMB_CENTER away from x = 0.")
        if loosest < -0.01:
            raise RuntimeError(f"{name} floats {-loosest:.4f} units off the wall. Plant climb_foot on x = 0.")
    play(armature, meshes, "walk.right")


def check_float(armature, meshes):
    for name in FLOATING:
        play(armature, meshes, name)
        tightest = math.inf
        for frame in range(CYCLE + 1):
            bpy.context.scene.frame_set(frame)
            center = armature.matrix_world @ armature.pose.bones["root"].head + BUBBLE_CENTER
            reach = max((p - center).length for mesh in meshes for p in posed(mesh))
            tightest = min(tightest, BUBBLE_RADIUS - reach)
        print(f"{name}: minimum bubble clearance {tightest:.4f}")
        if tightest < BUBBLE_CLEARANCE:
            raise RuntimeError(f"{name} comes within {tightest:.4f} units of the bubble. Reduce the swing in float_pose.")
    play(armature, meshes, "walk.right")


def eye_contact(body, eyes):
    tree = BVHTree.FromPolygons(posed(body), [p.vertices for p in body.data.polygons])
    points = posed(eyes)
    proud, sunk = [], []
    for side in (1, -1):
        heights = []
        for v, p in zip(eyes.data.vertices, points):
            if v.co.x * side > 0:
                surface, normal, _, _ = tree.find_nearest(p)
                heights.append((p - surface).dot(normal))
        proud.append(max(heights))
        sunk.append(min(heights))
    return min(proud), max(sunk)


def check_bomb(armature, meshes):
    body, eyes = meshes
    play(armature, meshes, BOMB)
    worst = max(slide(body, side, Vector(), frames=CYCLE)[1] for side in (1, -1))
    soles = [v.index for v in body.data.vertices if v.co.z < 0.004]
    rest = [v.co.x for v in body.data.vertices]
    lowest, widths, contacts = [], [], []
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        points = posed(body)
        lowest.append(min(points[i].z for i in soles))
        if frame >= 10:
            across = [p.x for p in points]
            widths.append((max(across) - min(across)) / (max(rest) - min(rest)))
            contacts.append(eye_contact(body, eyes))
    peak = max(widths)
    proud, sunk = min(c[0] for c in contacts), max(c[1] for c in contacts)
    print(f"bomb: peak swell width {peak:.3f}x, planted feet slide {worst:.4f}, sole height {min(lowest):.4f} to {max(lowest):.4f}")
    print(f"bomb: eye beads stand {proud:.4f} proud of the belly, bead backs sit {-sunk:.4f} under the skin")
    if worst > 0.01:
        raise RuntimeError(f"bomb planted foot slides {worst:.4f} units. Hold both feet still in bomb_pose.")
    if min(lowest) < -0.008 or max(lowest) > 0.012:
        raise RuntimeError(f"bomb soles span {min(lowest):.4f} to {max(lowest):.4f}. Plant both feet on z = 0 in bomb_pose.")
    if not BOMB_WIDTH[0] <= peak < BOMB_WIDTH[1]:
        raise RuntimeError(f"bomb swells to {peak:.3f}x rest width. Tune SWELL_WIDTH into {BOMB_WIDTH}.")
    if proud < 0.01:
        raise RuntimeError(f"bomb eye stands only {proud:.4f} units proud of the belly. Raise the shift in swell_eyes.")
    if sunk > 0.0:
        raise RuntimeError(f"bomb eye floats {sunk:.4f} units off the belly. Lower the shift in swell_eyes.")
    play(armature, meshes, "walk.right")


def check_block(armature, meshes):
    body = meshes[0]
    play(armature, meshes, BLOCK)
    worst = max(slide(body, side, Vector(), frames=CYCLE)[1] for side in (1, -1))
    soles = [v.index for v in body.data.vertices if v.co.z < 0.004]
    rest = [v.co.x for v in body.data.vertices]
    lowest, widths, shapes = [], [], []
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        points = posed(body)
        lowest.append(min(points[i].z for i in soles))
        across = [p.x for p in points]
        widths.append((max(across) - min(across)) / (max(rest) - min(rest)))
        shapes.append(points + posed(meshes[1]))
    seam = max((p - q).length for p, q in zip(shapes[0], shapes[-1]))
    print(f"block: planted feet slide {worst:.4f}, sole height {min(lowest):.4f} to {max(lowest):.4f}, width {min(widths):.3f}x to {max(widths):.3f}x, loop delta {seam:.6f}")
    if worst > 0.01:
        raise RuntimeError(f"block planted foot slides {worst:.4f} units. Hold both feet still in block_pose.")
    if min(lowest) < -0.008 or max(lowest) > 0.012:
        raise RuntimeError(f"block soles span {min(lowest):.4f} to {max(lowest):.4f}. Plant both feet on z = 0 in block_pose.")
    if min(widths) < BLOCK_WIDTH[0] or max(widths) > BLOCK_WIDTH[1]:
        raise RuntimeError(f"block spans {min(widths):.3f}x to {max(widths):.3f}x rest width. Keep Swell at 0 and tune Squash into {BLOCK_WIDTH}.")
    if seam >= 0.001:
        raise RuntimeError(f"block jumps {seam:.6f} units between frame 0 and frame {CYCLE}. Make block_pose periodic.")
    play(armature, meshes, "walk.right")


def check_build(armature, meshes):
    body = meshes[0]
    for name, heading in BUILDING.items():
        play(armature, meshes, name)
        soles = {side: [v.index for v in body.data.vertices if v.co.z < 0.004 and v.co.x * side > 0] for side in (1, -1)}
        stands = (("trail", -heading, 0, 10, 0.0), ("lead", heading, 0, 5, 0.0), ("lead", heading, 10, 6, BUILD_STEP_Z))
        worst = {(foot, first): slide(body, side, Vector(), first, frames)[1] for foot, side, first, frames, _ in stands}
        heights = {0.0: [], BUILD_STEP_Z: []}
        shapes, floor, tread = [], math.inf, math.inf
        for frame in range(CYCLE + 1):
            bpy.context.scene.frame_set(frame)
            points = posed(body)
            shapes.append(points + posed(meshes[1]))
            for _, side, first, frames, step in stands:
                if first <= frame <= first + frames:
                    heights[step] += [points[i].z for i in soles[side]]
            floor = min(floor, min(p.z for p in points))
            tread = min(tread, min((p.z for p in points if p.x * heading > BUILD_RISER_X + 0.015), default=math.inf))
        stride = Vector((heading * BUILD_STEP_X, 0, BUILD_STEP_Z))
        seam = max((p + stride - q).length for p, q in zip(shapes[0], shapes[-1]))
        low, high = heights[0.0], heights[BUILD_STEP_Z]
        clip = max(BUILD_STEP_Z - tread, 0.0)
        print(
            f"{name}: planted feet slide trail {worst['trail', 0]:.4f}, lead {worst['lead', 0]:.4f} then {worst['lead', 10]:.4f}, "
            f"sole height {min(low):.4f} to {max(low):.4f} on step 0 and {min(high):.4f} to {max(high):.4f} on step 1, "
            f"lowest point {floor:.4f}, deepest riser clip {clip:.4f}, step seam delta {seam:.6f}"
        )
        if seam >= 0.001:
            raise RuntimeError(f"{name} jumps {seam:.6f} units between frame {CYCLE} and the next step. Make build_pose advance by one step per cycle.")
        if max(worst.values()) >= 0.01:
            raise RuntimeError(f"{name} planted foot slides {max(worst.values()):.4f} units. Hold build_foot still outside BUILD_LEAD and BUILD_TRAIL.")
        for step, reached in heights.items():
            if min(reached) < step - 0.008 or max(reached) > step + 0.012:
                raise RuntimeError(f"{name} soles span {min(reached):.4f} to {max(reached):.4f} on the step at {step:.2f}. Plant build_foot on the step top.")
        if floor < -0.012:
            raise RuntimeError(f"{name} sinks to {floor:.4f} below step 0. Raise build_foot or BUILD_RISE.")
        if tread < BUILD_STEP_Z - 0.015:
            raise RuntimeError(f"{name} cuts {clip:.4f} units into the next brick. Raise BUILD_LIFT or BUILD_RISE.")
    play(armature, meshes, "walk.right")


def check_bash(armature, meshes):
    body = meshes[0]
    for name, heading in BASHING.items():
        play(armature, meshes, name)
        lead = [v.index for v in body.data.vertices if v.co.z < 0.004 and v.co.x * heading > 0]
        trail = [v.index for v in body.data.vertices if v.co.z < 0.10 and v.co.x * heading < 0]
        worst = slide(body, heading, Vector(), frames=CYCLE)[1]
        soles, toes, reaches, shapes = [], [], [], []
        floor, clearance = math.inf, math.inf
        for frame in range(CYCLE + 1):
            bpy.context.scene.frame_set(frame)
            points = posed(body)
            soles += [points[i].z for i in lead]
            toes.append(min(points[i].z for i in trail))
            points += posed(meshes[1])
            shapes.append(points)
            floor = min(floor, min(p.z for p in points))
            reaches.append(max(p.x * heading for p in points))
            inside = [math.hypot(p.y, p.z - BASH_BORE_Z) for p in points if p.x * heading > BASH_WALL_X + 0.01]
            clearance = min(clearance, BASH_BORE_RADIUS - max(inside, default=0.0))
        seam = max((p - q).length for p, q in zip(shapes[0], shapes[-1]))
        peak = max(reaches)
        stroke = peak - min(reaches)
        print(
            f"{name}: loop seam delta {seam:.6f}, front foot slides {worst:.4f}, front sole {min(soles):.4f} to {max(soles):.4f}, "
            f"back toe {min(toes):.4f} to {max(toes):.4f}, lowest point {floor:.4f}, "
            f"peak reach {peak:.4f} at frame {reaches.index(peak)}, stroke {stroke:.4f}, tightest bore clearance {clearance:.4f}"
        )
        if seam >= 0.001:
            raise RuntimeError(f"{name} jumps {seam:.6f} units between frame 0 and frame {CYCLE}. Make bash_pose periodic.")
        if worst >= 0.01:
            raise RuntimeError(f"{name} front foot slides {worst:.4f} units. Hold the BASH_LEAD foot still in bash_pose.")
        if min(soles) < -0.008 or max(soles) > 0.012:
            raise RuntimeError(f"{name} front sole spans {min(soles):.4f} to {max(soles):.4f}. Plant BASH_LEAD on z = 0.")
        if min(toes) < -0.012 or max(toes) > 0.025:
            raise RuntimeError(f"{name} back toe spans {min(toes):.4f} to {max(toes):.4f}. Match toe_drop to the foot in leg.")
        if floor < -0.012:
            raise RuntimeError(f"{name} sinks to {floor:.4f} below the floor. Raise BASH_HEIGHT.")
        if peak < BASH_WALL_X + 0.18:
            raise RuntimeError(f"{name} reaches only {peak:.4f}. Push BASH_DRIVE past the wall at {BASH_WALL_X}.")
        if stroke < 0.10:
            raise RuntimeError(f"{name} strokes only {stroke:.4f} units. Widen the range of BASH_DRIVE.")
        if clearance < 0.01:
            raise RuntimeError(f"{name} leaves {clearance:.4f} units inside the bore. Center the neck on BASH_BORE_Z with BASH_HEIGHT and BASH_SCOOP.")
    play(armature, meshes, "walk.right")


def trough_distance(point, heading):
    along, _ = slope_axes()
    v = Vector((point.x * heading - MINE_POCKET_X, max(point.y, 0.0), point.z - MINE_POCKET_Z))
    return (v - along * min(v.dot(along), 0.0)).length


def check_mine(armature, meshes):
    along, _ = slope_axes()
    for name, heading in MINING.items():
        play(armature, meshes, name)
        shapes, reaches, travels = [], [], {"foot.L": [], "foot.R": [], "body": []}
        clearance, floor = (math.inf, 0), math.inf

        def depth(p):
            return Vector((p.x * heading - MINE_POCKET_X, p.y, p.z - MINE_POCKET_Z)).dot(along)

        for frame in range(CYCLE + 1):
            bpy.context.scene.frame_set(frame)
            points = [p for mesh in meshes for p in posed(mesh)]
            shapes.append(points)
            clearance = min(clearance, (MINE_RADIUS - max(trough_distance(p, heading) for p in points), frame))
            floor = min(floor, min(p.z for p in points))
            reaches.append(max(depth(p) for p in points))
            for bone, depths in travels.items():
                depths.append(depth(armature.matrix_world @ armature.pose.bones[bone].head))
        seam = max((p - q).length for p, q in zip(shapes[0], shapes[-1]))
        peak = max(reaches)
        stroke = {bone: max(depths) - min(depths) for bone, depths in travels.items()}
        print(
            f"{name}: loop seam delta {seam:.6f}, tightest trough clearance {clearance[0]:.4f} at frame {clearance[1]}, "
            f"peak pocket reach {peak:.4f} at frame {reaches.index(peak)}, foot strokes left {stroke['foot.L']:.4f} right {stroke['foot.R']:.4f}, "
            f"belly travel {stroke['body']:.4f}, lowest point {floor:.4f}"
        )
        if seam >= 0.001:
            raise RuntimeError(f"{name} jumps {seam:.6f} units between frame 0 and frame {CYCLE}. Make mine_pose periodic.")
        if clearance[0] < 0.008:
            raise RuntimeError(f"{name} leaves {clearance[0]:.4f} units inside the trough at frame {clearance[1]}. Lower MINE_REACH or MINE_SQUASH.")
        if peak < MINE_RADIUS - 0.07:
            raise RuntimeError(f"{name} reaches only {peak:.4f} into the pocket. Raise MINE_REACH.")
        if min(stroke["foot.L"], stroke["foot.R"]) < 0.07:
            raise RuntimeError(f"{name} feet stroke only {stroke['foot.L']:.4f} and {stroke['foot.R']:.4f} units. Widen the range of MINE_KICK.")
        if stroke["body"] < 0.035:
            raise RuntimeError(f"{name} belly travels only {stroke['body']:.4f} units. Widen the range of MINE_DRIVE.")
    play(armature, meshes, "walk.right")


def check_dig(armature, meshes):
    body, eyes = meshes
    play(armature, meshes, DIG)
    shapes, tips, eye_low = [], [], []
    heights = {"foot.L": [], "foot.R": [], "body": []}
    floor, clearance = (math.inf, 0), (math.inf, 0)
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        beads = posed(eyes)
        points = posed(body) + beads
        shapes.append(points)
        floor = min(floor, (min(p.z for p in points), frame))
        clearance = min(clearance, (DIG_SHAFT_RADIUS - max(math.hypot(p.x, p.y) for p in points if p.z < DIG_RIM_Z + 0.02), frame))
        eye_low.append(min(p.z for p in beads))
        tips.append(armature.matrix_world @ armature.pose.bones["tip3"].tail)
        for bone, reached in heights.items():
            reached.append((armature.matrix_world @ armature.pose.bones[bone].head).z)
    seam = max((p - q).length for p, q in zip(shapes[0], shapes[-1]))
    stroke = {bone: max(reached) - min(reached) for bone, reached in heights.items()}
    whip = Vector([max(p[axis] for p in tips) - min(p[axis] for p in tips) for axis in range(3)]).length
    print(
        f"dig: loop seam delta {seam:.6f}, lowest point {floor[0]:.4f} at frame {floor[1]}, tightest shaft clearance {clearance[0]:.4f} at frame {clearance[1]}, "
        f"lowest eye {min(eye_low):.4f} at frame {eye_low.index(min(eye_low))}, foot strokes left {stroke['foot.L']:.4f} right {stroke['foot.R']:.4f}, "
        f"body travel {stroke['body']:.4f}, tip travel {whip:.4f}"
    )
    if seam >= 0.001:
        raise RuntimeError(f"dig jumps {seam:.6f} units between frame 0 and frame {CYCLE}. Make dig_pose periodic.")
    if floor[0] < -0.012 or floor[0] > 0.015:
        raise RuntimeError(f"dig reaches down to {floor[0]:.4f} at frame {floor[1]}. Stomp dig_foot onto z = 0.")
    if clearance[0] < 0.008:
        raise RuntimeError(f"dig leaves {clearance[0]:.4f} units inside the shaft at frame {clearance[1]}. Lower DIG_ROLL or DIG_SQUASH.")
    if min(eye_low) < DIG_RIM_Z + 0.005:
        raise RuntimeError(f"dig eyes sink to {min(eye_low):.4f} at frame {eye_low.index(min(eye_low))}. Raise DIG_PLUNGE above the rim at {DIG_RIM_Z}.")
    if min(stroke["foot.L"], stroke["foot.R"]) < 0.07:
        raise RuntimeError(f"dig feet stroke only {stroke['foot.L']:.4f} and {stroke['foot.R']:.4f} units. Raise DIG_COCK.")
    if stroke["body"] < 0.04:
        raise RuntimeError(f"dig body plunges only {stroke['body']:.4f} units. Widen the range of DIG_PLUNGE.")
    if whip < 0.06:
        raise RuntimeError(f"dig tip travels only {whip:.4f} units. Widen the range of DIG_WHIP.")
    play(armature, meshes, "walk.right")


def main():
    detail, path = sys.argv[sys.argv.index("--") + 1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 0, CYCLE
    body = body_mesh(TRIANGLES[detail])
    eyes = eye_mesh(body, (32, 20) if detail == "film" else (12, 8))
    for obj, name, color in ((body, "Blood", (0.42, 0.004, 0.012, 1)), (eyes, "Eye", (0.004, 0.003, 0.004, 1))):
        material = bpy.data.materials.new(name)
        material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = color
        obj.data.materials.clear()
        obj.data.materials.append(material)
    armature = rig()
    bind(body, armature, body_weights, swell_point)
    bind(eyes, armature, lambda co: {"body": 1.0}, swell_eyes(eyes))
    meshes = [body, eyes]
    animate(armature, meshes, FILM_START if detail == "film" else {})
    soles, worst = slide(body, 1, Vector((2 * STRIDE / CYCLE, 0, 0)))
    print(f"droplet {detail}: {len(body.data.polygons)} faces, {soles} sole points, planted foot slides {worst:.4f}")
    if worst > 0.01:
        raise RuntimeError(f"Planted foot slides {worst:.4f} units. Match foot_path to STRIDE.")
    check_climb(armature, meshes)
    check_float(armature, meshes)
    check_bomb(armature, meshes)
    check_block(armature, meshes)
    check_build(armature, meshes)
    check_bash(armature, meshes)
    check_mine(armature, meshes)
    check_dig(armature, meshes)
    scene.frame_set(0)
    if path.endswith(".glb"):
        for owner in owners(armature, meshes):
            owner.animation_data.action = None
        bpy.ops.export_scene.gltf(
            filepath=path, export_animation_mode="NLA_TRACKS", export_try_sparse_sk=False,
            export_morph_normal=False, export_force_sampling=True, export_optimize_animation_size=False,
        )
    else:
        bpy.ops.wm.save_as_mainfile(filepath=path)


main()
