import math
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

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
FILM_START = {"climb.right": 32, "climb.left": 64, "float.right": 96, "float.left": 128}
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


def teardrop():
    rings = []
    count = 72
    for i in range(1, count):
        angle = math.pi * (1 - i / count)
        height = (1 + math.cos(angle)) / 2
        radius = BODY_RADIUS * math.sin(angle) * math.sin(angle / 2) ** TAPER
        curl = 0.11 * max((height - 0.4) / 0.6, 0) ** 2
        z = BODY_BOTTOM + (BODY_TOP - BODY_BOTTOM) * height
        radius += 0.034 * math.sin(angle) ** 0.5 * height ** 6
        rings.append((Vector((0, curl, z)), radius, radius))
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
        curl = 0.11 * max(((z - BODY_BOTTOM) / (BODY_TOP - BODY_BOTTOM) - 0.4) / 0.6, 0) ** 2
        bone(f"tip{i + 1}", (0, curl, z), end - z, parent)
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


def bind(obj, armature, weights_at):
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


def mirrored(pose):
    swap = {"foot.L": "foot.R", "foot.R": "foot.L"}
    return {
        swap.get(name, name): (Quaternion((q.w, q.x, -q.y, -q.z)), Vector((-offset.x, offset.y, offset.z)))
        for name, (q, offset) in pose.items()
    }


def clip_pose(name, phase):
    if name in FACING:
        return walk_pose(phase, FACING[name])
    headings, posing = (CLIMBING, climb_pose) if name in CLIMBING else (FLOATING, float_pose)
    pose, squash = posing(phase)
    return (pose if headings[name] > 0 else mirrored(pose)), squash


def owners(armature, meshes):
    return armature, *(m.data.shape_keys for m in meshes)


def play(armature, meshes, name):
    for owner in owners(armature, meshes):
        action = bpy.data.actions[name]
        owner.animation_data.action = action
        owner.animation_data.action_slot = next(x for x in action.slots if x.target_id_type == owner.id_type and x.name_display == owner.name)


def animate(armature, meshes, starts):
    clips = (*FACING, *CLIMBING, *FLOATING)
    for name in clips:
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        for owner in owners(armature, meshes):
            owner.animation_data_create().action = action
        for frame in range(CYCLE + 1):
            pose, squash = clip_pose(name, frame / CYCLE % 1)
            for bone_name, (rotation, offset) in pose.items():
                bone = armature.pose.bones[bone_name]
                rest = bone.bone.matrix_local.to_3x3()
                bone.rotation_mode = "QUATERNION"
                bone.rotation_quaternion = (rest.inverted() @ rotation.to_matrix() @ rest).to_quaternion()
                bone.location = rest.inverted() @ offset
                bone.keyframe_insert("rotation_quaternion", frame=frame)
                bone.keyframe_insert("location", frame=frame)
            for mesh in meshes:
                key = mesh.data.shape_keys.key_blocks["Squash"]
                key.value = squash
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


def slide(body, side, travel, first=0):
    soles = [v.index for v in body.data.vertices if v.co.z < 0.004 and v.co.x * side > 0]
    worst = 0.0
    start = None
    for frame in range(first, first + CYCLE // 2 + 1):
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
    bind(body, armature, body_weights)
    bind(eyes, armature, lambda co: {"body": 1.0})
    meshes = [body, eyes]
    animate(armature, meshes, FILM_START if detail == "film" else {})
    soles, worst = slide(body, 1, Vector((2 * STRIDE / CYCLE, 0, 0)))
    print(f"droplet {detail}: {len(body.data.polygons)} faces, {soles} sole points, planted foot slides {worst:.4f}")
    if worst > 0.01:
        raise RuntimeError(f"Planted foot slides {worst:.4f} units. Match foot_path to STRIDE.")
    check_climb(armature, meshes)
    check_float(armature, meshes)
    scene.frame_set(0)
    if path.endswith(".glb"):
        bpy.ops.export_scene.gltf(
            filepath=path, export_animation_mode="NLA_TRACKS", export_try_sparse_sk=False,
            export_morph_normal=False, export_force_sampling=True, export_optimize_animation_size=False,
        )
    else:
        bpy.ops.wm.save_as_mainfile(filepath=path)


main()
