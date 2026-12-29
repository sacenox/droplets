import json
import math
import struct
import sys
from typing import NamedTuple

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

FPS = 24
CYCLE = 16
STRIDE = 0.2619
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
CLIMB_STRIDE = 0.1857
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
BUBBLE_CENTER = Vector((0.0, 0.0, 0.50))
BUBBLE_RADIUS = 0.714
BUBBLE_CLEARANCE = 0.08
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
BUILD_STEP_X = 0.20
BUILD_STEP_Z = 0.10
BUILD_RISER_X = 0.10
BUILD_LEAD = (5, 5.75, 10)
BUILD_TRAIL = (10, 10, 16)
BUILD_LIFT = 0.05
BUILD_STANCE = {"foot.L": Vector((-0.095, 0.022, 0.0)), "foot.R": Vector((-0.004, -0.006, 0.0))}
BUILD_PIVOT = 0.30
BUILD_ADVANCE = ((0, 0.0), (3.5, 0.0), (5.5, 0.006), (7.5, 0.04), (10, 0.11), (12, 0.165), (14, 0.193))
BUILD_RISE = ((0, 0.025), (3.5, 0.014), (5.5, 0.032), (7.5, 0.062), (10, 0.085), (12, 0.122), (14, 0.135))
BUILD_NOD = ((0, 4), (1.6, 0), (3.5, 21), (5.5, 7), (7.5, -1), (10, 7), (13, 8))
BUILD_SQUASH = ((0, 0.05), (1.6, -0.14), (3.5, 0.50), (5.5, 0.05), (7.5, -0.22), (10, 0.14), (12, -0.15), (14, 0.05))
BASHING = {"bash.right": 1, "bash.left": -1}
BASH_WALL_X = 0.28
BASH_BORE_Z = 0.50
BASH_BORE_RADIUS = 0.44
BASH_YAW = math.radians(60)
BASH_BELLY = Vector((0.0, 0.0, 0.42))
BASH_LEAD = Vector((-0.03, 0.075, 0.0))
BASH_TRAIL = Vector((-0.385, -0.10, 0.0))
BASH_LEAN = ((0, 52), (2.5, 46), (5, 42), (6.8, 52), (8.6, 67), (10, 63), (11.5, 47), (13.5, 49))
BASH_DRIVE = ((0, -0.125), (2.5, -0.185), (5, -0.215), (6.8, -0.14), (8.6, 0.015), (10, -0.02), (11.5, -0.135), (13.5, -0.125))
BASH_HEIGHT = ((0, 0.415), (5, 0.405), (6.8, 0.41), (8.6, 0.415), (10, 0.415), (11.5, 0.435), (13.5, 0.425))
BASH_HEEL = ((0, 30), (5, 18), (6.8, 34), (8.6, 54), (10, 48), (11.5, 22), (13.5, 24))
BASH_SQUASH = ((0, 0.02), (2.5, -0.18), (5, -0.36), (7, -0.40), (8.1, 0.10), (9, 0.50), (10.2, 0.12), (11.5, -0.22), (13.5, 0.06))
BASH_SCOOP = ((0, -4), (5, -10), (7, -11), (8.6, -10), (10, -4), (11.8, 4), (14, -1))
BASH_SCRAPE = ((0, 0), (4, -4), (7.4, -7), (9.4, 9), (11.2, -8), (13.4, 5))
BASH_ADVANCE = (0.42857, 16 * 34 / 52, 16.0)
BASH_SWING = {"foot.L": (13, 16), "foot.R": (10, 13)}
BASH_HOP = 0.055
BASH_CEILING = 0.98
MINING = {"mine.right": 1, "mine.left": -1}
MINE_SLOPE = math.atan2(1, 2)
MINE_POCKET_X = 0.08
MINE_POCKET_Z = 0.51
MINE_RADIUS = 0.49
MINE_YAW = math.radians(29)
MINE_LEAN = 40
MINE_BELLY = Vector((0.0, 0.0, 0.40))
MINE_SEAT = 0.04
MINE_FEET = {"foot.L": (1, 50, 0.050, 0.0), "foot.R": (-50, 18, -0.060, 0.5)}
MINE_REACH = 0.462
MINE_KICK = ((0, -0.045), (3, -0.125), (4.5, -0.075), (6, 0.0), (7.5, -0.006), (11, -0.018), (14, -0.038))
MINE_FLEX = ((0, 4), (3, 24), (6, 0), (8, 0), (12, 0))
MINE_DRIVE = ((0, -0.006), (3, -0.050), (6, 0.008))
MINE_SQUASH = ((0, 0.12), (1.5, -0.12), (3, -0.05), (4.5, -0.28), (6, 0.48))
MINE_WHIP = ((0, 3), (1.5, -4), (4, 7), (6, -3), (7, -9))
DIG = "dig"
DIG_SHAFT_RADIUS = 0.45
DIG_RIM_Z = 0.34
DIG_STANCE = 0.125
DIG_SPLAY = 8
DIG_COCK = 0.082
DIG_TOE = 22
DIG_SCRAPE = 0.025
DIG_BELLY = Vector((0.0, 0.0, 0.42))
DIG_PLUNGE = ((0, 0.020), (2, 0.066), (4, 0.006), (4.67, -0.010), (6.3, 0.012))
DIG_SQUASH = ((0, -0.04), (2, -0.25), (4, 0.20), (4.67, 0.40), (6.3, 0.08))
DIG_TWIST = ((0, -7), (2, -13), (4, 9), (4.8, 14), (6.5, 9))
DIG_ROLL = ((0, -1), (2, -6), (4, 6), (4.8, 8), (6.5, 3))
DIG_WHIP = ((0, 2), (2, 5), (4, -7), (5, -5), (6.5, 6))
DIG_NOD = ((0, 0), (2, -4), (4, 7), (5, 3), (6.5, -3))
FALL = "fall"
FALL_SQUASH = 0.57
FALL_PITCH = 6
FALL_STRETCH = 0.018
FALL_LIFT = 0.046
FALL_TUCK = 0.063
FALL_STANCE = 0.135
FALL_SPLAY = 24
FALL_KICK = Vector((0.030, 0.080, 0.050))
FALL_WIDTH = 0.96
SPLAT = "splat"
SPLAT_SQUASH = ((0, -0.54), (1, -0.45), (2, -0.05), (3, 1.35), (4, 2.45), (5, 2.82), (6, 2.92), (8, 2.97), (11, 3.0), (16, 3.02))
SPLAT_SINK = ((0, 0.0), (2, -0.01), (3, -0.065), (4, -0.108), (5, -0.122), (6, -0.126), (8, -0.128), (11, -0.129), (16, -0.130))
SPLAT_FLOP = ((0, 0.0), (2, 0.0), (3, 0.16), (4, 0.62), (5, 1.0), (6, 1.10), (7.5, 0.84), (9, 1.05), (11, 0.94), (13, 1.01), (15, 1.0))
SPLAT_ROLL = ((0, 0), (3, 0), (5, 2), (7, -5), (8.5, 4), (10, -2.5), (11.5, 1.2), (13, 0))
SPLAT_SPREAD = ((0, 0.0), (2, 0.05), (3, 0.42), (4, 0.80), (5, 1.0))
SPLAT_TOE = ((0, 20), (1, 12), (2, 0))
SPLAT_STANCE = 0.33
SPLAT_SLUMP = ((1, 0.0, -0.012), (15, 0.030, -0.026), (46, 0.045, -0.024))
SPLAT_SPLAY = 58
SPLAT_HEIGHT = 0.48
SPLAT_WIDTH = 1.30
EXITING = {"exit.right": 1, "exit.left": -1}
EXIT_CENTER = Vector((0.0, 0.0, 0.42))
EXIT_X = ((0, -0.84), (3, -0.84), (4, -0.98), (5, -1.06), (6, -1.07), (7, -1.0), (8, -0.67), (9, -0.31), (10, -0.05), (11, 0.0))
EXIT_Z = ((0, 0.0), (3, 0.0), (4, 0.66), (5, 1.42), (6, 2.08), (7, 2.50), (8, 2.68), (9, 2.71), (10, 2.56), (11, 2.06), (12, 1.52), (13, 1.07), (14, 0.73), (15, 0.51), (16, 0.42))
EXIT_YAW = ((0, 30), (6, 30), (12, 8), (16, 4))
EXIT_LEAN = ((0, 0), (3, 0), (4, 3), (6, 1), (8, 11), (9, 10), (10.5, 0))
EXIT_NOD = ((0, -11), (2, -13), (3, -12), (4, 0))
EXIT_BACK = ((0, -0.095), (2, -0.10), (3, -0.10), (4, 0.0))
EXIT_SINK = ((0, -0.004), (2, -0.034), (3, -0.024), (4, 0.0))
EXIT_SQUASH = ((0, 0.10), (2, 0.38), (2.6, 0.34), (4, -0.40), (6, -0.36), (8, -0.12), (9, -0.15), (10.5, -0.50), (13, -0.52), (14.5, -0.30), (16, -0.12))
EXIT_WHIP = ((0, -5), (2, -11), (3, -14), (4.5, 5), (6, 3), (8, -15), (9, -17), (10.5, -4), (12, 2), (13.5, -3), (15, 5), (16, 4))
EXIT_TUCK = ((0, 0.0), (3, 0.0), (4, -0.045), (5, -0.035), (7, 0.055), (9, 0.065), (10, 0.035), (11, -0.01), (14, -0.02), (16, 0.0))
EXIT_TOE = ((0, 0), (3, 0), (4, 46), (6, 30), (8, 8), (10, 22), (11.5, 36), (14, 26), (16, 14))
EXIT_KICK = ((0, 0.0), (3.5, 0.0), (5, 0.7), (7, 1.0), (9, 1.0), (10.5, 0.15), (13, 0.25), (16, 0.10))
SPAWN = "spawn"
SPAWN_SNAP = 9
SPAWN_CROWN = 0.056
SPAWN_DROP = -1.81
SPAWN_FLOOR = -0.91
SPAWN_CLING_FOOT = 0.905
SPAWN_HELD = (-0.90, -0.84)
SPAWN_SCALE = ((0, 0.18), (3, 0.42), (6, 0.62), (9, 0.718), (10, 1.0), (11, 1.0))
SPAWN_SQUASH = ((0, 0.15), (2, 0.05), (4, -0.25), (6, -0.62), (8, -0.90), (9, -0.96), (10, 0.46), (11, 0.40), (12, 0.14), (13.5, -0.34), (16, -0.54))
SPAWN_NECK = ((0, 0.0), (3, 0.02), (5, 0.05), (7, 0.075), (9, 0.09), (10, -0.01), (11, -0.03), (12.5, 0.02), (16, 0.03))
SPAWN_PINCH = ((0, 0.0), (2, 0.15), (6, 0.8), (9, 1.0), (10, 0.35), (11, 0.0))
SPAWN_REACH = (-0.23, 0.05, 1.0)
SPAWN_TWIST = (0, 0, 104)
SPAWN_UNCURL = (3.7, 11.3, 18.9)
SPAWN_STRAIGHT = ((0, 1.0), (9, 1.0), (10, 0.85), (11, 0.10), (12.5, 0.35), (16, 0.0))
SPAWN_WHIP = ((9, 0), (10, -2), (11, 13), (12.2, -10), (13.6, 6), (15, 0))
SPAWN_SWING = ((0, 0), (4, 0), (6, 2.0), (8, -1.6), (9, -0.8), (11, 0))
SPAWN_NOD = ((0, 0), (4, 0), (8, 5), (9, 4), (11, 8), (16, 6))
SPAWN_BUD = ((2.8, 0.0), (5, 0.62), (7, 1.0))
SPAWN_TUCK = Vector((-0.055, 0.040, 0.20))
SPAWN_DROOP = 34
SPAWN_SPLAY = 16
SPAWN_FLARE = (5, 24)
SPAWN_KICK = ((4, 0.0), (6, 0.8), (7.4, -1.0), (9, 1.0), (10.5, -0.6), (12, 0.0))
SPOUT_OUTER = ((0.0, 0.043), (0.0095, 0.062), (0.031, 0.069), (0.214, 0.081), (0.441, 0.136), (0.604, 0.274), (0.694, 0.398), (0.893, 0.533), (1.095, 0.571), (2.09, 0.571))
VIAL_SCALE = 0.48 / 0.42
VIAL_LIP = 2.16 * VIAL_SCALE
VIAL_OUTER = tuple((z * VIAL_SCALE, r * VIAL_SCALE) for z, r in ((0.0, 0.515), (0.03, 0.548), (0.075, 0.56), (1.69, 0.56), (1.80, 0.482), (2.04, 0.482), (2.05, 0.432), (2.13, 0.49), (2.16, 0.49)))
VIAL_INNER = tuple((z * VIAL_SCALE, r * VIAL_SCALE) for z, r in ((0.0, 0.50), (1.62, 0.50), (1.80, 0.38), (2.16, 0.38)))
VIAL_CLAMP = Vector((0.66, 0.21, 0.0)) * VIAL_SCALE
HOISTING = {"hoist.right": 1, "hoist.left": -1}
HOIST_DROP = Vector((0.0, 0.0, -0.40))
HOIST_ADVANCE = Vector((0.20, 0.0, 0.0))
HOIST_JOINTS = {"body": (Vector((0, 0, 0.2)), Vector((0, 0, 0.42))), "foot.L": (Vector((FOOT_X, 0, ANKLE_Z)),) * 2, "foot.R": (Vector((-FOOT_X, 0, ANKLE_Z)),) * 2}
HOIST_YAW = math.radians(44)
HOIST_ENTER = (0, 3)
HOIST_LEAVE = (11, 16)
HOIST_X = ((0, -0.33), (3, -0.355), (5, -0.31), (7, -0.17), (9, 0.03), (11, 0.12), (13, 0.145), (16, 0.20))
HOIST_Z = ((0, -0.09), (2.5, -0.135), (5, 0.10), (7, 0.30), (9, 0.38), (11, 0.375), (13, 0.40), (16, 0.42))
HOIST_LEAN = ((0, -21), (2.5, -17), (5, 14), (7, 36), (9, 22), (11, 9), (13, 3), (16, 6))
HOIST_SQUASH = ((0, 0.2), (2.5, 0.72), (5, -0.50), (7, -0.32), (9, 0.0), (11, 0.55), (13.5, -0.10), (16, -0.2))
HOIST_WHIP = (0.55, 0.8, 1.1)
HOIST_PLANT = 10
HOIST_LEAD = (4.5, HOIST_PLANT, 0.07, 0.07, 0.10)
HOIST_STEP = (0.5, 5.5, 0.09)
HOIST_BRACE = Vector((0.0, 0.0, 0.37))
HOIST_TRAIL = (7, 14.5, 0.04, 0.03, 0.0)
STAND = "stand"
MOVE_FLOOR = -0.012
MOVE_SEAM = 0.005


class Step(NamedTuple):
    lift: float
    land: float
    hop: float
    stance: tuple = ()
    pitch: float = 14


class Move(NamedTuple):
    start: str
    end: str
    settle: tuple
    squash: tuple
    lean: tuple
    rise: tuple
    steps: dict
    tip: tuple = ((0, 0), (16, 0))
    twist: tuple = ((0, 0), (16, 0))
    drive: tuple = ((0, 0), (16, 0))
    floor: tuple = (0, 16)


MOVES = {
    "build.end": Move(
        "build.{side}", "walk.{side}", (9, 15.5),
        ((2, 0.42), (4.2, -0.38), (6, 0.30), (7.6, -0.26), (9.5, 0.20), (12, -0.05)),
        ((0, 0), (2, 4), (4.5, -9), (8.5, -8), (11.5, 2), (16, 0)),
        ((0, 0), (2, -0.014), (4.2, 0.034), (6, -0.008), (7.6, 0.026), (9.5, -0.008), (12, 0.0), (16, 0)),
        {"lead": (Step(10, 13, 0.045),), "trail": (Step(12.5, 15.5, 0.04),)},
        tip=((0, 0), (2, -8), (4.6, 20), (6, 13), (8.2, 21), (11, -9), (13, 3), (15, 0)),
        twist=((0, 0), (3.5, -34), (9, -34), (13, -4), (16, 0)),
    ),
    "turn": Move(
        "walk.{other}", "walk.{side}", (1.5, 12.5),
        ((3, 0.42), (7, -0.34), (10.5, 0.30), (13, 0.10)),
        ((0, 0), (3, 5), (8, -3), (11.5, 4), (14, -1), (16, 0)),
        ((0, 0), (3, -0.016), (7, 0.030), (10.5, -0.010), (13, 0.004), (16, 0)),
        {"foot.L": (Step(1, 5, 0.065, (0.13, 0.05, 0.0, 10, 0)), Step(9.5, 13.5, 0.05)), "foot.R": (Step(5, 9.5, 0.065),)},
        tip=((0, 0), (3, 11), (7, 17), (10.5, -19), (13, 7), (15, 0)),
    ),
    "land": Move(
        "fall", "walk.{side}", (4, 13),
        ((1, -0.30), (2, 0.75), (3, 1.35), (4, 1.20), (5, 0.70), (7, -0.34), (8.5, -0.28), (11, 0.24), (13, 0.10)),
        ((0, 0), (3, 7), (5, 8), (8, -6), (11, 3), (16, 0)),
        ((0, 0), (1, -0.02), (3, -0.030), (5, -0.012), (7.5, 0.045), (10.5, 0.0), (16, 0)),
        {"lead": (Step(0, 1.7, 0.0, (0.155, 0.0, 0.0, 14, 0), 0), Step(8.5, 12, 0.055)), "trail": (Step(0, 1.7, 0.0, (0.155, 0.0, 0.0, 14, 0), 0), Step(11.5, 15, 0.045))},
        tip=((0, 0), (2, -4), (4, 20), (7, -14), (10, 9), (13, -3), (15, 0)),
    ),
    "float.open": Move(
        "fall", "float.{side}", (3, 14),
        ((2, -0.62), (5, 0.45), (7.5, 0.30), (10, -0.18), (13, 0.02)),
        ((0, 0), (3, -5), (7, 6), (11, -3), (16, 0)),
        ((0, 0), (2.5, -0.045), (7, 0.055), (11, 0.018), (14, -0.006), (16, 0)),
        {"foot.L": (Step(1, 6, 0.0, (0.105, -0.055, 0.085, 14, 38), 0), Step(7, 15, 0.0, (), 0)), "foot.R": (Step(1.5, 6.5, 0.0, (0.105, -0.045, 0.075, 14, 32), 0), Step(7.5, 15.5, 0.0, (), 0))},
        tip=((0, 0), (3, 9), (6, -16), (9.5, 11), (13, -4), (15, 0)),
        floor=(),
    ),
    "climb.enter": Move(
        "walk.{side}", "climb.{side}", (0.5, 9.5),
        ((2.5, 0.42), (6.5, -0.38), (10.5, 0.40), (13, 0.12)),
        ((0, 0), (3.5, -13), (8, -9), (12, 3), (16, 0)),
        ((0, 0), (2.5, -0.020), (6.5, 0.075), (10.5, 0.020), (16, 0)),
        {"foot.L": (Step(1, 5.5, 0.09),), "foot.R": (Step(3.5, 7, 0.06, (0.25, -0.07, 0.0, -40, 0)), Step(10.5, 15, 0.05))},
        tip=((0, 0), (3, 9), (6.5, -11), (10, 13), (13, -4), (15, 0)),
        drive=((0, 0), (3.5, -0.10), (7, -0.075), (12, 0.0), (16, 0)),
        floor=(0, 11),
    ),
    "block.enter": Move(
        "walk.{side}", "block", (1, 10),
        ((2.5, -0.20), (4.5, -0.10), (6, 0.52), (8, -0.20), (9.5, -0.05), (11, 0.66), (13, 0.0), (14.5, 0.12)),
        ((0, 0), (3, 7), (6.5, -5), (11, 4), (13.5, -1), (16, 0)),
        ((0, 0), (3, 0.018), (6, -0.014), (8.5, 0.026), (11, -0.018), (13, 0.006), (16, 0)),
        {"lead": (Step(1.5, 5.8, 0.115),), "trail": (Step(6.5, 10.8, 0.115),)},
        tip=((0, 0), (3, -10), (6.5, 14), (9, -5), (11.5, 13), (13.5, -5), (15, 0)),
    ),
    "fall.enter": Move(
        "walk.{side}", "fall", (3, 15),
        ((2.5, 0.42), (6, -0.30), (10, -0.68), (13, -0.50)),
        ((0, 0), (3.5, 13), (7, 19), (11, 5), (14, -2), (16, 0)),
        ((0, 0), (3, 0.0), (7, 0.050), (11, 0.020), (16, 0)),
        {"foot.L": (Step(1, 5.5, 0.0, (0.13, -0.11, 0.115, 18, -14), 0), Step(5.5, 9.5, 0.0, (0.135, 0.045, 0.01, 22, 38), 0), Step(9.5, 15.5, 0.0, (), 0)), "foot.R": (Step(2, 7, 0.0, (0.135, 0.055, 0.02, 20, 40), 0), Step(7, 11, 0.0, (0.13, -0.095, 0.10, 20, -8), 0), Step(11, 16, 0.0, (), 0))},
        tip=((0, 0), (3.5, -15), (7, -11), (10, 13), (13, -5), (15, 0)),
        floor=(),
    ),
    "dig.enter": Move(
        STAND, "dig", (1, 13),
        ((2.5, 0.42), (5, -0.24), (7.2, 0.50), (9.5, 0.10), (12.5, -0.22)),
        ((0, 0), (3.5, 6), (7.5, -7), (11, -3), (16, 0)),
        ((0, 0), (2.5, -0.012), (5, 0.020), (7.2, -0.016), (12, 0.018), (16, 0)),
        {"foot.L": (Step(2, 4.5, 0.05, (0.125, -0.01, 0.0, 8, 0)), Step(10, 16, 0.02, (), 0)), "foot.R": (Step(3.8, 7, 0.10),)},
        tip=((0, 0), (3, -9), (5.5, 7), (8, -13), (11, 6), (13.5, -2), (15, 0)),
    ),
    "bash.enter": Move(
        "walk.{side}", "bash.{side}", (2, 13.5),
        ((3, 0.36), (7, -0.26), (10.5, 0.34), (13, -0.06)),
        ((0, 0), (4, -11), (8, -6), (11.5, 7), (14, 1), (16, 0)),
        ((0, 0), (3, -0.016), (7, 0.016), (10.5, -0.004), (16, 0)),
        {"foot.L": (Step(1, 5.5, 0.06),), "foot.R": (Step(6, 10.5, 0.06),)},
        tip=((0, 0), (3, 8), (7, -13), (11, 11), (13.5, -4), (15, 0)),
    ),
    "mine.enter": Move(
        "walk.{side}", "mine.{side}", (1.5, 13.5),
        ((3, 0.40), (7, -0.28), (10.5, 0.36), (13.5, 0.02)),
        ((0, 0), (3.5, 7), (8, -7), (12, 3), (14, 0), (16, 0)),
        ((0, 0), (3, -0.018), (7, 0.030), (10.5, 0.0), (16, 0)),
        {"foot.R": (Step(1, 5.5, 0.07),), "foot.L": (Step(6.5, 12.5, 0.07),)},
        tip=((0, 0), (3, -9), (7, 13), (10.5, -12), (13, 5), (15, 0)),
    ),
}
TRANSITIONS = {(base if base == "dig.enter" else f"{base}.{side}"): (base, heading) for base in MOVES for side, heading in (("right", 1), ("left", -1)) if base != "dig.enter" or heading > 0}
CLIPS = ("walk.right", *CLIMBING, *FLOATING, BOMB, BLOCK, *BUILDING, *BASHING, *MINING, DIG, FALL, SPLAT, *EXITING, SPAWN, *HOISTING, *TRANSITIONS, "walk.left")
FILM_START = {name: 32 * i for i, name in enumerate(CLIPS)}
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
    key.slider_min, key.slider_max = -1.5, 3.5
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
    for i, (rest, drag) in enumerate(((4, 108), (8, 198), (12, 306))):
        whip = 0.45 * (nod(0.9 * (i + 1)) - nod(0.9 * i))
        pose[f"tip{i + 1}"] = (tilt(travel, whip - rest - drag * speed(0.8 * (i + 1))), Vector())
    for name, swing in (("foot.L", BUILD_LEAD), ("foot.R", BUILD_TRAIL)):
        offset, pitch = build_foot(frame, swing)
        pose[name] = (tilt(travel, pitch), into @ (offset + BUILD_STANCE[name] - root))
    return pose, cyclic(BUILD_SQUASH, frame)


def toe_drop(degrees):
    angle = math.radians(degrees)
    along = max(0.098 * math.sin(angle), 1e-6)
    depth = 0.052 * math.cos(angle)
    down = min(depth / math.hypot(along, depth), 0.034 / 0.052)
    return 0.098 * math.sin(angle) * math.sqrt(1 - down * down) + depth * down


def bash_travel(frame):
    reach, start, end = BASH_ADVANCE
    return reach * min(max((frame - start) / (end - start), 0.0), 1.0)


def bash_step(name, frame):
    lift, land = BASH_SWING[name]
    t = min(max((frame - lift) / (land - lift), 0.0), 1.0)
    return Vector((BASH_ADVANCE[0] * smoothstep(0, 1, t) - bash_travel(frame), 0, BASH_HOP * math.sin(math.pi * t)))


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
        planted = into @ (stand + bash_step(name, frame)) + Vector((0, 0, toe_drop(pitch))) + front * (0.074 - 0.074 * math.cos(roll))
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
    lift = smoothstep(-2, 2, beat) * (1 - smoothstep(2.4, 4.67, beat))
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


def eased(keys, frame):
    frame = min(max(frame, keys[0][0]), keys[-1][0])
    i = min(max(n for n, (k, _) in enumerate(keys) if k <= frame), len(keys) - 2)
    slopes = [(b - a) / (end - start) for (start, a), (end, b) in zip(keys, keys[1:])]

    def tangent(n):
        if n in (0, len(keys) - 1) or slopes[n - 1] * slopes[n] <= 0:
            return 0.0
        return 2 * slopes[n - 1] * slopes[n] / (slopes[n - 1] + slopes[n])

    (start, a), (end, b) = keys[i:i + 2]
    span = end - start
    t = (frame - start) / span
    leave, arrive = tangent(i) * span, tangent(i + 1) * span
    return a + leave * t + (3 * (b - a) - 2 * leave - arrive) * t ** 2 + (2 * (a - b) + leave + arrive) * t ** 3


def tip_turn(index, squash, turn, shift=Vector()):
    joint = Vector((0, curl_at(TIP_JOINTS[index]), TIP_JOINTS[index]))
    pivot = squash_point(joint, 0.20 * squash) - joint
    return turn, pivot - turn @ pivot + shift


def fall_pose(phase):
    beat = math.tau * phase
    front = Vector((0, -1, 0))
    right = Vector((1, 0, 0))

    def wave(rate, delay=0.0):
        return math.sin(rate * beat - delay)

    squash = -FALL_SQUASH - 0.06 * wave(2, 0.6)
    pose = {
        "root": (Quaternion((0, 0, 1), math.radians(5 * wave(1, 0.4))), Vector((0.012 * wave(1), 0, FALL_LIFT + 0.010 * wave(2, 1.1)))),
        "body": (
            tilt(right, 5 * wave(1, 0.3) + 2 * wave(3, 0.9)) @ tilt(front, FALL_PITCH + 2 * wave(2, 0.5)),
            Vector((0, 0, 0.008 * wave(2, 2.0))),
        ),
    }
    for i, (lean, whip) in enumerate(((2, 3.0), (4, 6.5), (6, 12.0))):
        side = tilt(right, whip * wave(3, 1.0 + 0.8 * i) - 0.8 * lean * wave(1, 0.9))
        pose[f"tip{i + 1}"] = tip_turn(i, squash, side @ tilt(front, -lean + 0.45 * whip * wave(2, 1.4 + 0.7 * i)), Vector((0, 0, FALL_STRETCH)))
    for name, side, delay in (("foot.L", 1, 0.0), ("foot.R", -1, math.pi)):
        stroke, lift = wave(2, delay), wave(2, delay - math.pi / 2)
        turn = Quaternion((0, 0, 1), math.radians(side * FALL_SPLAY)) @ tilt(front, 20 - 14 * lift)
        reach = Vector((side * (FALL_STANCE - FOOT_X + FALL_KICK.x * lift), -0.012 - FALL_KICK.y * stroke, FALL_TUCK + FALL_KICK.z * lift))
        pose[name] = (turn, reach)
    return pose, squash


def splat_pose(progress):
    frame = progress * CYCLE
    front = Vector((0, -1, 0))
    right = Vector((1, 0, 0))
    squash = eased(SPLAT_SQUASH, frame)
    spread = eased(SPLAT_SPREAD, frame)
    pose = {
        "root": (Quaternion(), Vector()),
        "body": (tilt(right, eased(SPLAT_ROLL, frame)) @ tilt(front, 5 * (1 - spread)), Vector((0, 0, eased(SPLAT_SINK, frame)))),
    }
    side = Vector((0.96, -0.28, 0)).normalized()
    for i, (bend, slide, sink) in enumerate(SPLAT_SLUMP):
        flop = eased(SPLAT_FLOP, frame - 0.3 * i)
        pose[f"tip{i + 1}"] = tip_turn(i, squash, tilt(side, bend * flop), (side * slide + Vector((0, 0, sink))) * flop)
    for name, side in (("foot.L", 1), ("foot.R", -1)):
        turn = Quaternion((0, 0, 1), math.radians(side * SPLAT_SPLAY * spread))
        pose[name] = (turn @ tilt(front, eased(SPLAT_TOE, frame)), Vector((side * (SPLAT_STANCE - FOOT_X) * spread, -0.05 * spread, 0)))
    falling, falling_squash = fall_pose(0.0)
    hit = smoothstep(0, 2, frame)
    pose = {name: (falling[name][0].slerp(turn, hit), falling[name][1].lerp(offset, hit)) for name, (turn, offset) in pose.items()}
    return pose, falling_squash + (squash - falling_squash) * hit


def exit_pose(progress):
    frame = progress * CYCLE
    right = Vector((1, 0, 0))
    front = Vector((0, -1, 0))
    yaw = Quaternion((0, 0, 1), math.radians(eased(EXIT_YAW, frame)))
    travel = yaw.inverted() @ right
    turn = tilt(right, eased(EXIT_LEAN, frame)) @ yaw
    squash = eased(EXIT_SQUASH, frame)
    stand = Vector((eased(EXIT_X, frame), 0, eased(EXIT_Z, frame)))
    pose = {
        "root": (turn, stand + EXIT_CENTER - turn @ EXIT_CENTER),
        "body": (tilt(travel, eased(EXIT_NOD, frame)), travel * eased(EXIT_BACK, frame) + Vector((0, 0, eased(EXIT_SINK, frame)))),
    }
    for i, whip in enumerate((0.5, 1.0, 1.5)):
        pose[f"tip{i + 1}"] = tip_turn(i, squash, tilt(travel, whip * eased(EXIT_WHIP, frame - 0.5 * i)))
    kick = eased(EXIT_KICK, frame) * math.sin(math.tau * (frame - 3.5) / 5)
    for name, side in (("foot.L", 1), ("foot.R", -1)):
        swing = side * kick
        pose[name] = (tilt(front, eased(EXIT_TOE, frame) - 16 * swing), Vector((0, -0.045 * swing, eased(EXIT_TUCK, frame) + 0.022 * swing)))
    return pose, squash


def crown_of(pose, squash):
    point = squash_point(Vector((0, curl_at(BODY_TOP), BODY_TOP)), 0.20 * squash)
    joints = [(f"tip{i + 1}", Vector((0, curl_at(z), z))) for i, z in enumerate(TIP_JOINTS)]
    for name, joint in (*reversed(joints), ("body", Vector((0, 0, 0.2)))):
        turn, offset = pose[name]
        point = joint + offset + turn @ (point - joint)
    return point


def cling_pose(frame):
    front = Vector((0, -1, 0))
    right = Vector((1, 0, 0))
    squash = eased(SPAWN_SQUASH, frame)
    neck, straight, pinch = eased(SPAWN_NECK, frame), eased(SPAWN_STRAIGHT, frame), eased(SPAWN_PINCH, frame)
    swing, nod = eased(SPAWN_SWING, frame), eased(SPAWN_NOD, frame)
    pose = {"body": (tilt(front, nod), Vector())}
    before = tilt(front, nod * straight)
    for i, (uncurl, twist, reach, whip) in enumerate(zip(SPAWN_UNCURL, SPAWN_TWIST, SPAWN_REACH, (0.4, 0.8, 1.4))):
        after = Quaternion((0, 0, 1), math.radians(twist * pinch)) @ tilt(front, uncurl * straight)
        side = tilt(right, whip * eased(SPAWN_WHIP, frame - 0.3 * i))
        pose[f"tip{i + 1}"] = tip_turn(i, squash, side @ before.inverted() @ after, Vector((0, 0, neck * reach)))
        before = after
    bud, kick = eased(SPAWN_BUD, frame), eased(SPAWN_KICK, frame)
    for name, side in (("foot.L", 1), ("foot.R", -1)):
        stroke = side * kick
        flare = SPAWN_FLARE[0] + SPAWN_FLARE[1] * (1 + stroke) / 2
        turn = tilt(right, -side * flare * bud) @ Quaternion((0, 0, 1), math.radians(side * SPAWN_SPLAY * bud)) @ tilt(front, (SPAWN_DROOP - 20 * stroke) * bud)
        dangle = FLOAT_HIP - turn @ FLOAT_HIP + Vector((0, -0.030 * stroke, -0.036 + 0.020 * stroke))
        tuck = Vector((side * SPAWN_TUCK.x, SPAWN_TUCK.y, SPAWN_TUCK.z))
        pose[name] = (turn, tuck.lerp(dangle, bud))
    turn = tilt(right, swing)
    pose["root"] = (turn, Vector((0, 0, SPAWN_CROWN)) - eased(SPAWN_SCALE, frame) * (turn @ crown_of(pose, squash)))
    return pose, squash


def spawn_pose(progress):
    frame = progress * CYCLE
    pose, squash = cling_pose(frame)
    if frame <= SPAWN_SNAP:
        return pose, squash
    drop = (frame - SPAWN_SNAP) / (CYCLE - SPAWN_SNAP)
    blend = smoothstep(11, CYCLE, frame)
    falling, falling_squash = fall_pose(progress % 1)
    held = cling_pose(SPAWN_SNAP)[0]["root"][1]
    pose["root"] = (pose["root"][0], held)
    pose = {name: (turn.slerp(falling[name][0], blend), offset.lerp(falling[name][1], blend)) for name, (turn, offset) in pose.items()}
    pose["root"][1].z = held.z + (SPAWN_DROP + falling["root"][1].z - held.z) * (0.2 * drop + 0.8 * drop ** 2)
    return pose, squash + (falling_squash - squash) * blend


def hoist_place(pose, shift):
    turn, root = pose["root"]
    return {
        name: (turn @ pose[name][0], root + shift + turn @ (joint + pose[name][1] + pose[name][0] @ (anchor - joint)))
        for name, (joint, anchor) in HOIST_JOINTS.items()
    }


def rooted(turn, root, placed):
    into = turn.inverted()
    pose = {"root": (turn, root)}
    for name, (joint, anchor) in HOIST_JOINTS.items():
        local = into @ placed[name][0]
        pose[name] = (local, into @ (placed[name][1] - root) - joint - local @ (anchor - joint))
    return pose


def hoist_reach(start, end, frame, swing):
    lift, land, peel, hop, flare = swing
    t = min(max((frame - lift) / (land - lift), 0.0), 1.0)
    (facing, a), (level, b) = start, end
    over, up = smoothstep(0.25, 0.95, t), smoothstep(0.0, 0.60, t)
    arc = Vector((-peel * math.sin(math.pi * min(t / 0.7, 1.0)) ** 2, flare * math.sin(math.pi * t) ** 2, hop * math.sin(math.pi * t) ** 2))
    return facing.slerp(level, smoothstep(0.1, 0.7, t)), Vector((a.x + (b.x - a.x) * over, a.y + (b.y - a.y) * over, a.z + (b.z - a.z) * up)) + arc


def hoist_pose(progress):
    frame = progress * CYCLE
    right = Vector((1, 0, 0))
    climb, climb_squash = climb_pose(progress % 1)
    walk, walk_squash = walk_pose((progress + 0.25) % 1, 1)
    climbed = HOIST_DROP + Vector((0, 0, 2 * CLIMB_STRIDE * progress))
    walked = HOIST_ADVANCE + Vector((2 * STRIDE * (progress - 1), 0, 0))
    wall, ledge = hoist_place(climb, climbed), hoist_place(walk, walked)
    grip = hoist_place(climb_pose(0.0)[0], HOIST_DROP)
    stand = hoist_place(walk_pose(0.25, 1)[0], HOIST_ADVANCE)
    enter, leave = smoothstep(*HOIST_ENTER, frame), smoothstep(*HOIST_LEAVE, frame)

    def lean(delay):
        return eased(HOIST_LEAN, frame - delay)

    facing = tilt(right, lean(0)) @ Quaternion((0, 0, 1), HOIST_YAW)
    facing = wall["body"][0].slerp(facing, enter).slerp(ledge["body"][0], leave)
    belly = Vector((eased(HOIST_X, frame), 0, eased(HOIST_Z, frame)))
    belly = wall["body"][1].lerp(belly, enter).lerp(ledge["body"][1], leave)
    squash = climb_squash + (eased(HOIST_SQUASH, frame) - climb_squash) * enter
    squash += (walk_squash - squash) * leave
    lift, land, peel = HOIST_STEP
    step = min(max((frame - lift) / (land - lift), 0.0), 1.0)
    sole, ankle = grip["foot.R"]
    flex = tilt(right, -35 * math.sin(math.pi * step) ** 2)
    brace = (flex @ sole, ankle + HOIST_BRACE * smoothstep(0, 1, step) - right * (peel * math.sin(math.pi * step) ** 2))
    placed = {
        "body": (facing, belly),
        "foot.L": hoist_reach(grip["foot.L"], stand["foot.L"], frame, HOIST_LEAD),
        "foot.R": hoist_reach(brace, ledge["foot.R"], frame, HOIST_TRAIL),
    }
    settle = smoothstep(0, CYCLE, frame)
    turn = climb["root"][0].slerp(walk["root"][0], settle)
    root = (climb["root"][1] + climbed).lerp(walk["root"][1] + walked, settle)
    pose = rooted(turn, root, placed)
    travel = facing.inverted() @ right
    travel = Vector((travel.x, travel.y, 0)).normalized()
    loose = smoothstep(0, 3, frame) * (1 - smoothstep(13, CYCLE, frame))
    for i, whip in enumerate(HOIST_WHIP):
        drag = whip * loose * (lean(0.9 * (i + 1)) - lean(0.9 * i))
        tip = f"tip{i + 1}"
        pose[tip] = (tilt(travel, drag) @ climb[tip][0].slerp(walk[tip][0], settle), Vector())
    return pose, squash


def mirrored(pose):
    swap = {"foot.L": "foot.R", "foot.R": "foot.L"}
    return {
        swap.get(name, name): (Quaternion((q.w, q.x, -q.y, -q.z)), Vector((-offset.x, offset.y, offset.z)))
        for name, (q, offset) in pose.items()
    }


def move_source(name, heading):
    if name == STAND:
        (right, squash), (left, _) = walk_pose(0.0, 1), walk_pose(0.0, -1)
        pose = {bone: (turn.slerp(left[bone][0], 0.5), offset.lerp(left[bone][1], 0.5)) for bone, (turn, offset) in right.items()}
    else:
        side, other = ("right", "left") if heading > 0 else ("left", "right")
        pose, squash, _ = clip_pose(name.format(side=side, other=other), 0.0)
    return (pose if heading > 0 else mirrored(pose)), squash


def move_steps(move, start, end):
    gait = end if move.end.startswith("walk") else start
    lead = max(("foot.L", "foot.R"), key=lambda name: gait[name][1].x)
    return {name: move.steps.get(name) or move.steps["lead" if name == lead else "trail"] for name in ("foot.L", "foot.R")}, lead


def move_foot(frame, place, end, steps, side, ahead):
    front = Vector((0, -1, 0))
    for step in steps:
        goal = end
        if step.stance:
            x, y, z, splay, droop = step.stance
            goal = Quaternion((0, 0, 1), math.radians(side * splay)) @ tilt(front, droop), Vector((side * x, y * ahead, z + ANKLE_Z))
        if frame <= step.lift:
            break
        if frame >= step.land:
            place = goal
            continue
        t = (frame - step.lift) / (step.land - step.lift)
        over = smoothstep(0, 1, t)
        turn = place[0].slerp(goal[0], over) @ tilt(front, step.pitch * math.sin(math.tau * t))
        return turn, place[1].lerp(goal[1], over) + Vector((0, 0, step.hop * math.sin(math.pi * t) ** 1.2))
    return place


def move_pose(name, progress):
    base, heading = TRANSITIONS[name]
    move = MOVES[base]
    frame = progress * CYCLE
    right = Vector((1, 0, 0))
    (start, start_squash), (end, end_squash) = move_source(move.start, heading), move_source(move.end, heading)
    before, after = hoist_place(start, Vector()), hoist_place(end, Vector())
    settle = smoothstep(*move.settle, frame)
    steps, lead = move_steps(move, before, after)

    def lean(delay):
        return eased(move.lean, frame - delay)

    facing = Quaternion((0, 0, 1), math.radians(eased(move.twist, frame))) @ before["body"][0].slerp(after["body"][0], settle)
    facing = tilt(right, lean(0)) @ facing
    belly = before["body"][1].lerp(after["body"][1], settle) + Vector((eased(move.drive, frame), 0, eased(move.rise, frame)))
    placed = {"body": (facing, belly)}
    for foot, side in (("foot.L", 1), ("foot.R", -1)):
        ahead = (-1 if lead == "foot.L" else 1) if base == "turn" else 1
        placed[foot] = move_foot(frame, before[foot], after[foot], steps[foot], side, ahead)
    squash = eased(((0, start_squash), *move.squash, (CYCLE, end_squash)), frame)
    turn = start["root"][0].slerp(end["root"][0], settle)
    pose = rooted(turn, start["root"][1].lerp(end["root"][1], settle), placed)
    travel = facing.inverted() @ right
    travel = Vector((travel.x, travel.y, 0)).normalized()
    loose = smoothstep(0, 3, frame) * (1 - smoothstep(13, CYCLE, frame))
    for i, (drag, flick) in enumerate(zip(HOIST_WHIP, (0.45, 0.7, 1.0))):
        bone = f"tip{i + 1}"
        slack = [offset - tip_turn(i, press, spin)[1] for (spin, offset), press in ((start[bone], start_squash), (end[bone], end_squash))]
        whip = drag * loose * (lean(0.9 * (i + 1)) - lean(0.9 * i)) + flick * eased(move.tip, frame - 0.4 * i)
        spin = tilt(travel, whip) @ start[bone][0].slerp(end[bone][0], settle)
        pose[bone] = tip_turn(i, squash, spin, slack[0].lerp(slack[1], settle))
    return pose, squash


def clip_pose(name, progress):
    if name in TRANSITIONS:
        pose, squash = move_pose(name, progress)
        return (pose if TRANSITIONS[name][1] > 0 else mirrored(pose)), squash, 0.0
    if name == BOMB:
        return bomb_pose(progress)
    if name in BUILDING:
        pose, squash = build_pose(progress)
        return (pose if BUILDING[name] > 0 else mirrored(pose)), squash, 0.0
    if name == SPLAT:
        return *splat_pose(progress), 0.0
    if name in EXITING:
        pose, squash = exit_pose(progress)
        return (pose if EXITING[name] > 0 else mirrored(pose)), squash, 0.0
    if name == SPAWN:
        return *spawn_pose(progress), 0.0
    if name in HOISTING:
        pose, squash = hoist_pose(progress)
        return (pose if HOISTING[name] > 0 else mirrored(pose)), squash, 0.0
    phase = progress % 1
    if name == FALL:
        return *fall_pose(phase), 0.0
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
    for bone in armature.pose.bones:
        bone.scale = (1, 1, 1)
    for owner in owners(armature, meshes):
        action = bpy.data.actions[name]
        owner.animation_data.use_nla = False
        owner.animation_data.action = action
        owner.animation_data.action_slot = next(x for x in action.slots if x.target_id_type == owner.id_type and x.name_display == owner.name)


def animate(armature, meshes, starts):
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    for name in CLIPS:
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
            if name == SPAWN:
                root = armature.pose.bones["root"]
                root.scale = [eased(SPAWN_SCALE, frame)] * 3
                root.keyframe_insert("scale", frame=frame)
            for mesh in meshes:
                for shape, value in (("Squash", squash), ("Swell", swell)):
                    key = mesh.data.shape_keys.key_blocks[shape]
                    key.value = value
                    key.keyframe_insert("value", frame=frame)
    for owner in owners(armature, meshes):
        slot = owner.animation_data.action_slot
        for name in CLIPS:
            track = owner.animation_data.nla_tracks.new()
            track.name = name
            strip = track.strips.new(name, starts.get(name, 0), bpy.data.actions[name])
            strip.action_slot = next(x for x in strip.action.slots if x.identifier == slot.identifier)
            if starts:
                strip.extrapolation = "NOTHING"
        owner.animation_data.action_extrapolation = "NOTHING"
    play(armature, meshes, "walk.right")


def posed(obj):
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    place = obj.matrix_world
    return [place @ v.co for v in mesh.vertices]


def still(frame):
    return Vector()


def slide(body, side, travel, first=0, frames=CYCLE // 2):
    soles = [v.index for v in body.data.vertices if v.co.z < 0.004 and v.co.x * side > 0]
    worst = 0.0
    start = None
    for frame in range(first, first + frames + 1):
        bpy.context.scene.frame_set(frame)
        points = posed(body)
        points = [points[i] + travel(frame) for i in soles]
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


def check_walk(armature, meshes):
    body = meshes[0]
    for name, heading in FACING.items():
        play(armature, meshes, name)

        def speed(frame):
            return Vector((heading * 2 * STRIDE * frame / CYCLE, 0, 0))

        worst = max(slide(body, 1, speed)[1], slide(body, -1, speed, CYCLE // 2)[1])
        floor = math.inf
        for frame in range(CYCLE + 1):
            bpy.context.scene.frame_set(frame)
            floor = min(floor, min(p.z for p in posed(body)))
        print(f"{name}: planted feet slide {worst:.4f} over a {2 * STRIDE:.5f} stride, lowest point {floor:.4f}")
        if worst > 0.01:
            raise RuntimeError(f"{name} planted foot slides {worst:.4f} units. Match foot_path to STRIDE.")
        if floor < -0.012:
            raise RuntimeError(f"{name} sinks to {floor:.4f} below the floor. Raise LIFT or lower the pitch in foot_path.")


def check_climb(armature, meshes):
    def speed(frame):
        return Vector((0, 0, 2 * CLIMB_STRIDE * frame / CYCLE))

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
            drift = armature.matrix_world @ armature.pose.bones["root"].head
            points = [p for mesh in meshes for p in posed(mesh)]
            tightest = min(tightest, BUBBLE_RADIUS - max((p - center).length for p in points for center in (BUBBLE_CENTER, BUBBLE_CENTER + drift)))
        print(f"{name}: minimum bubble clearance {tightest:.4f}")
        if tightest < BUBBLE_CLEARANCE:
            raise RuntimeError(f"{name} comes within {tightest:.4f} units of the bubble. Reduce the swing in float_pose.")
    play(armature, meshes, "walk.right")


def eye_contact(body, eyes):
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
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
    worst = max(slide(body, side, still, frames=CYCLE)[1] for side in (1, -1))
    soles = [v.index for v in body.data.vertices if v.co.z < 0.004]
    rest = [v.co.x for v in body.data.vertices]
    lowest, widths, contacts, swells = [], [], [], []
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        swells.append(swell_of(meshes))
        points = posed(body)
        lowest.append(min(points[i].z for i in soles))
        if frame >= 10:
            across = [p.x for p in points]
            widths.append((max(across) - min(across)) / (max(rest) - min(rest)))
            contacts.append(eye_contact(body, eyes))
    peak = max(widths)
    proud, sunk = min(c[0] for c in contacts), max(c[1] for c in contacts)
    print(f"bomb: peak swell width {peak:.3f}x, planted feet slide {worst:.4f}, sole height {min(lowest):.4f} to {max(lowest):.4f}")
    print(f"bomb: eye beads stand {proud:.4f} proud of the belly, bead backs sit {-sunk:.4f} under the skin, swell {swells[0]:.3f} at frame 0 and at least {min(swells[10:]):.3f} from frame 10")
    if swells[0] >= 0.05 or min(swells[10:]) < 0.95:
        raise RuntimeError(f"bomb swells from {swells[0]:.3f} to {min(swells[10:]):.3f}. Start fill at 0 and hold it from frame 10 in bomb_pose.")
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
    worst = max(slide(body, side, still, frames=CYCLE)[1] for side in (1, -1))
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
        if swell_of(meshes) > 0.0:
            raise RuntimeError(f"block swells to {swell_of(meshes):.4f} at frame {frame}. Return 0.0 swell for {BLOCK} in clip_pose.")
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
        worst = {(foot, first): slide(body, side, still, first, frames)[1] for foot, side, first, frames, _ in stands}
        heights = {0.0: [], BUILD_STEP_Z: []}
        shapes, presses, floor, tread = [], [], math.inf, math.inf
        for frame in range(CYCLE + 1):
            bpy.context.scene.frame_set(frame)
            points = posed(body)
            shapes.append(points + posed(meshes[1]))
            presses.append(body.data.shape_keys.key_blocks["Squash"].value)
            for _, side, first, frames, step in stands:
                if first <= frame <= first + frames:
                    heights[step] += [points[i].z for i in soles[side]]
            floor = min(floor, min(p.z for p in points))
        for step in range(4 * CYCLE + 1):
            frame, part = divmod(step, 4)
            bpy.context.scene.frame_set(frame, subframe=part / 4)
            tread = min(tread, min((p.z for p in posed(body) if p.x * heading > BUILD_RISER_X + 0.015), default=math.inf))
        beat = presses.index(max(presses))
        stride = Vector((heading * BUILD_STEP_X, 0, BUILD_STEP_Z))
        seam = max((p + stride - q).length for p, q in zip(shapes[0], shapes[-1]))
        low, high = heights[0.0], heights[BUILD_STEP_Z]
        clip = max(BUILD_STEP_Z - tread, 0.0)
        print(
            f"{name}: planted feet slide trail {worst['trail', 0]:.4f}, lead {worst['lead', 0]:.4f} then {worst['lead', 10]:.4f}, "
            f"sole height {min(low):.4f} to {max(low):.4f} on step 0 and {min(high):.4f} to {max(high):.4f} on step 1, "
            f"lowest point {floor:.4f}, deepest riser clip {clip:.4f}, step seam delta {seam:.6f}, brick lands at frame {beat}"
        )
        if beat not in (3, 4):
            raise RuntimeError(f"{name} lays its brick at frame {beat}. Peak BUILD_SQUASH at frame 3.5.")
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

        def scurry(frame):
            return Vector((heading * bash_travel(frame), 0, 0))

        worst = slide(body, heading, scurry, frames=BASH_SWING["foot.L"][0])[1]
        soles, toes, reaches, shapes = [], [], [], []
        floor, clearance, crown = math.inf, math.inf, 0.0
        for frame in range(CYCLE + 1):
            bpy.context.scene.frame_set(frame)
            points = posed(body)
            if frame <= BASH_SWING["foot.L"][0]:
                soles += [points[i].z for i in lead]
            if not BASH_SWING["foot.R"][0] < frame < BASH_SWING["foot.R"][1]:
                toes.append(min(points[i].z for i in trail))
            crown = max(crown, max(p.z for p in points))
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
            f"peak reach {peak:.4f} at frame {reaches.index(peak)}, stroke {stroke:.4f}, tightest bore clearance {clearance:.4f}, crown {crown:.4f}"
        )
        if reaches.index(peak) not in (8, 9):
            raise RuntimeError(f"{name} thrusts deepest at frame {reaches.index(peak)}. Peak BASH_DRIVE and BASH_LEAN at frame 8.6.")
        if crown > BASH_CEILING:
            raise RuntimeError(f"{name} crown reaches {crown:.4f} in a tunnel 1.0 tall. Raise BASH_LEAN or lower BASH_HEIGHT.")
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
        kicks = sorted(travels[bone].index(max(travels[bone])) for bone in ("foot.L", "foot.R"))
        print(
            f"{name}: kicks peak at frames {kicks}, loop seam delta {seam:.6f}, tightest trough clearance {clearance[0]:.4f} at frame {clearance[1]}, "
            f"peak pocket reach {peak:.4f} at frame {reaches.index(peak)}, foot strokes left {stroke['foot.L']:.4f} right {stroke['foot.R']:.4f}, "
            f"belly travel {stroke['body']:.4f}, lowest point {floor:.4f}"
        )
        if seam >= 0.001:
            raise RuntimeError(f"{name} jumps {seam:.6f} units between frame 0 and frame {CYCLE}. Make mine_pose periodic.")
        if kicks != [6, 14]:
            raise RuntimeError(f"{name} kicks peak at frames {kicks}. Peak MINE_KICK at frame 6 and offset the other foot by half a cycle.")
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
    shapes, tips, eye_low, presses = [], [], [], []
    heights = {"foot.L": [], "foot.R": [], "body": []}
    floor, clearance = (math.inf, 0), (math.inf, 0)
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        beads = posed(eyes)
        presses.append(body.data.shape_keys.key_blocks["Squash"].value)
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
    beats = [half + presses[half:half + 8].index(max(presses[half:half + 8])) for half in (0, 8)]
    print(
        f"dig: stomps land at frames {beats}, loop seam delta {seam:.6f}, lowest point {floor[0]:.4f} at frame {floor[1]}, tightest shaft clearance {clearance[0]:.4f} at frame {clearance[1]}, "
        f"lowest eye {min(eye_low):.4f} at frame {eye_low.index(min(eye_low))}, foot strokes left {stroke['foot.L']:.4f} right {stroke['foot.R']:.4f}, "
        f"body travel {stroke['body']:.4f}, tip travel {whip:.4f}"
    )
    if seam >= 0.001:
        raise RuntimeError(f"dig jumps {seam:.6f} units between frame 0 and frame {CYCLE}. Make dig_pose periodic.")
    if beats != [5, 13]:
        raise RuntimeError(f"dig stomps land at frames {beats}. Peak DIG_SQUASH at frame 4.67.")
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


def travel_of(points):
    return Vector([max(p[axis] for p in points) - min(p[axis] for p in points) for axis in range(3)]).length


def width_of(points):
    return max(p.x for p in points) - min(p.x for p in points)


def swell_of(meshes):
    return max(abs(mesh.data.shape_keys.key_blocks["Swell"].value) for mesh in meshes)


def check_fall(armature, meshes):
    body, eyes = meshes
    play(armature, meshes, FALL)
    belly = [v.index for v in body.data.vertices if 0.30 < v.co.z < 0.60]
    rest = width_of([body.data.vertices[i].co for i in belly])
    shapes, tops, widths, tails, swells, presses = [], [], [], [], [], []
    ankles = {"foot.L": [], "foot.R": []}
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        points = posed(body)
        shapes.append(points + posed(eyes))
        tops.append(max(p.z for p in points))
        widths.append(width_of([points[i] for i in belly]) / rest)
        tails.append(armature.matrix_world @ armature.pose.bones["tip3"].tail)
        swells.append(swell_of(meshes))
        presses.append(body.data.shape_keys.key_blocks["Squash"].value)
        for bone, reached in ankles.items():
            reached.append(armature.matrix_world @ armature.pose.bones[bone].head)
    seam = max((p - q).length for p, q in zip(shapes[0], shapes[-1]))
    kicks = {bone: travel_of(reached) for bone, reached in ankles.items()}
    flutter, tail = travel_of(tails), min(p.z for p in tails)
    print(
        f"fall: loop seam delta {seam:.6f}, peak height {max(tops):.4f}, belly width {min(widths):.3f}x to {max(widths):.3f}x, "
        f"foot travel left {kicks['foot.L']:.4f} right {kicks['foot.R']:.4f}, tip travel {flutter:.4f}, lowest tip tail {tail:.4f}, peak swell {max(swells):.4f}"
    )
    if max(presses) >= -0.45:
        raise RuntimeError(f"fall relaxes to Squash {max(presses):.3f}. Raise FALL_SQUASH.")
    if max(swells) > 0.0:
        raise RuntimeError(f"fall swells to {max(swells):.4f}. Return 0.0 swell for {FALL} in clip_pose.")
    if seam >= 0.001:
        raise RuntimeError(f"fall jumps {seam:.6f} units between frame 0 and frame {CYCLE}. Make fall_pose periodic.")
    if max(tops) <= 1.08:
        raise RuntimeError(f"fall peaks at only {max(tops):.4f} units tall. Raise FALL_SQUASH or FALL_STRETCH.")
    if max(widths) >= FALL_WIDTH:
        raise RuntimeError(f"fall belly spans {max(widths):.3f}x rest width. Raise FALL_SQUASH to get under {FALL_WIDTH}x.")
    if min(kicks.values()) <= 0.12:
        raise RuntimeError(f"fall feet travel only {min(kicks.values()):.4f} units. Widen FALL_KICK.")
    if flutter <= 0.08:
        raise RuntimeError(f"fall tip travels only {flutter:.4f} units. Raise the whip in fall_pose.")
    if tail <= 0.95:
        raise RuntimeError(f"fall tip tail drops to {tail:.4f}. Raise FALL_STRETCH or lower the whip in fall_pose.")
    play(armature, meshes, "walk.right")


def check_splat(armature, meshes):
    body, eyes = meshes
    play(armature, meshes, SPLAT)
    rest = width_of([v.co for v in body.data.vertices])
    tops, widths, lowest, contacts, swells, squashes = [], [], [], [], [], []
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        points = posed(body)
        tops.append(max(p.z for p in points))
        widths.append(width_of(points) / rest)
        lowest.append(min(p.z for p in points + posed(eyes)))
        contacts.append(eye_contact(body, eyes))
        swells.append(swell_of(meshes))
        squashes.append(body.data.shape_keys.key_blocks["Squash"].value)
    settled, floor = max(tops[12:]), lowest[3:]
    proud, sunk = min(c[0] for c in contacts[12:]), max(c[1] for c in contacts[12:])
    print(
        f"splat: height {tops[0]:.4f} at frame 0 to {settled:.4f} settled, peak width {max(widths):.3f}x, settled width {widths[-1]:.3f}x, "
        f"lowest point {min(floor):.4f} to {max(floor):.4f} from frame 3, Squash {min(squashes):.2f} to {max(squashes):.2f}, peak swell {max(swells):.4f}"
    )
    print(f"splat: settled eye beads stand {proud:.4f} proud of the belly, bead backs sit {-sunk:.4f} under the skin")
    if max(swells) > 0.0:
        raise RuntimeError(f"splat swells to {max(swells):.4f}. Return 0.0 swell for {SPLAT} in clip_pose.")
    if tops[0] <= 0.95:
        raise RuntimeError(f"splat arrives only {tops[0]:.4f} units tall. Lower the first SPLAT_SQUASH key.")
    if settled >= SPLAT_HEIGHT:
        raise RuntimeError(f"splat settles {settled:.4f} units tall. Raise SPLAT_SQUASH or SPLAT_FLOP to get under {SPLAT_HEIGHT}.")
    if squashes[0] >= -0.45 or squashes[-1] <= 2.5:
        raise RuntimeError(f"splat runs from Squash {squashes[0]:.3f} to {squashes[-1]:.3f}. Tune the ends of SPLAT_SQUASH.")
    if any(b < a - 0.0001 for a, b in zip(squashes, squashes[1:])):
        raise RuntimeError(f"splat crunch reverses: {squashes}. Raise SPLAT_SQUASH on every frame.")
    if max(widths) < SPLAT_WIDTH:
        raise RuntimeError(f"splat spreads to only {max(widths):.3f}x rest width. Raise SPLAT_SQUASH or SPLAT_STANCE to reach {SPLAT_WIDTH}x.")
    if min(floor) < -0.015 or max(floor) > 0.020:
        raise RuntimeError(f"splat's lowest point spans {min(floor):.4f} to {max(floor):.4f} from frame 3. Rest SPLAT_SINK on z = 0.")
    if proud < 0.008:
        raise RuntimeError(f"splat eye stands only {proud:.4f} units proud of the belly. Reduce the tip1 bend in splat_pose.")
    if sunk > 0.002:
        raise RuntimeError(f"splat eye floats {sunk:.4f} units off the belly. Reduce the tip1 bend in splat_pose.")
    play(armature, meshes, "walk.right")


def radius_at(profile, z):
    i = next((n for n in range(len(profile) - 1) if z <= profile[n + 1][0]), len(profile) - 2)
    (low, a), (high, b) = profile[i:i + 2]
    return a + (b - a) * (z - low) / (high - low)


def vial_gap(p, heading):
    r = math.hypot(p.x, p.y)
    if p.z > VIAL_LIP:
        return p.z - VIAL_LIP if 0.38 * VIAL_SCALE <= r <= 0.56 * VIAL_SCALE else math.inf
    outside = r - radius_at(VIAL_OUTER, max(p.z, 0.0))
    if -p.x * heading > 0 and abs(p.y) < VIAL_CLAMP.y and 1.81 * VIAL_SCALE <= p.z <= 2.03 * VIAL_SCALE and outside > 0:
        outside = -p.x * heading - VIAL_CLAMP.x
    return max(outside, radius_at(VIAL_INNER, max(p.z, 0.0)) - r)


def check_exit(armature, meshes):
    body = meshes[0]
    soles = [v.index for v in body.data.vertices if v.co.z < 0.004]
    for name, heading in EXITING.items():
        play(armature, meshes, name)
        stand, nearest, neck, swells = [], -math.inf, 0.0, []
        tightest = (math.inf, 0)
        for step in range(4 * CYCLE + 1):
            frame, part = divmod(step, 4)
            bpy.context.scene.frame_set(frame, subframe=part / 4)
            skin = posed(body)
            points = skin + posed(meshes[1])
            swells.append(swell_of(meshes))
            tightest = min(tightest, (min(vial_gap(p, heading) for p in points), step / 4))
            if step <= 8:
                stand += [skin[i].z for i in soles]
                nearest = max(nearest, max(p.x * heading for p in points if p.z < VIAL_LIP))
            if frame >= 11:
                neck = max(neck, max((math.hypot(p.x, p.y) for p in points if 1.80 * VIAL_SCALE <= p.z <= VIAL_LIP), default=0.0))
        reach = max(math.hypot(p.x, p.y) for p in points)
        low, high = min(p.z for p in points), max(p.z for p in points)
        print(
            f"{name}: soles {min(stand):.4f} to {max(stand):.4f} through frame 2, nearest approach {nearest:.4f}, "
            f"tightest vial gap {tightest[0]:.4f} at frame {tightest[1]:.2f}, widest in neck {neck:.4f}, "
            f"settles within radius {reach:.4f} from {low:.4f} to {high:.4f}, peak swell {max(swells):.4f}"
        )
        if max(swells) > 0.0:
            raise RuntimeError(f"{name} swells to {max(swells):.4f}. Return 0.0 swell for EXITING in clip_pose.")
        if min(stand) < -0.012 or max(stand) > 0.015:
            raise RuntimeError(f"{name} soles span {min(stand):.4f} to {max(stand):.4f} before the leap. Hold EXIT_Z at 0 through frame 3.")
        if nearest >= -0.60:
            raise RuntimeError(f"{name} stands {nearest:.4f} from the vial axis. Move the first EXIT_X keys away from the glass.")
        if tightest[0] <= 0.0:
            raise RuntimeError(f"{name} cuts {-tightest[0]:.4f} units into the vial at frame {tightest[1]:.2f}. Raise EXIT_Z or delay EXIT_X there.")
        if neck >= 0.36 * VIAL_SCALE:
            raise RuntimeError(f"{name} spans radius {neck:.4f} inside the neck. Lower EXIT_SQUASH or EXIT_WHIP from frame 11.")
        if reach >= 0.49 * VIAL_SCALE or low < 0.15 * VIAL_SCALE or high > 1.55 * VIAL_SCALE:
            raise RuntimeError(f"{name} settles within radius {reach:.4f} from {low:.4f} to {high:.4f}. Center the last EXIT_X and EXIT_Z keys in the vial.")
    play(armature, meshes, "walk.right")


def check_spawn(armature, meshes):
    body, eyes = meshes
    play(armature, meshes, SPAWN)
    root = armature.pose.bones["root"]
    rest = width_of([v.co for v in body.data.vertices])
    tops, lowest, heights, widths, roots, scales, squashes, swells, overhangs, contacts = [], [], [], [], [], [], [], [], [], []
    for frame in range(CYCLE + 1):
        bpy.context.scene.frame_set(frame)
        points = posed(body)
        tops.append(max(p.z for p in points))
        beads = posed(eyes)
        lowest.append(min(p.z for p in points + beads))
        widths.append(width_of(points) / rest)
        roots.append((armature.matrix_world @ root.head).z)
        scales.append(tuple(root.matrix.to_scale()))
        heights.append((tops[-1] - min(p.z for p in points)) / scales[-1][0])
        squashes.append(body.data.shape_keys.key_blocks["Squash"].value)
        swells.append(swell_of(meshes))
        overhangs.append(max((math.hypot(p.x, p.y) - radius_at(SPOUT_OUTER, p.z) for p in points + beads if p.z > 0.02), default=-math.inf))
        if frame >= 7:
            contacts.append(eye_contact(body, eyes))
    skew = max(max(s) - min(s) for s in scales)
    recoil = max(squashes[10:14]) - min(squashes[7:10])
    proud, sunk = min(c[0] for c in contacts), max(c[1] for c in contacts)
    print(
        f"spawn: bead {widths[0]:.3f}x wide at frame 0, crown {min(tops[:10]):.4f} to {max(tops[:10]):.4f} through frame {SPAWN_SNAP}, "
        f"spout clearance {-max(overhangs):.4f}, stretched height {min(heights[7:10]):.4f} to {max(heights[7:10]):.4f} at unit scale, "
        f"scale {scales[0][0]:.3f} to {scales[-1][0]:.3f}, peak swell {max(swells):.4f}"
    )
    print(
        f"spawn: crown {tops[10]:.4f} at frame 10 and {tops[11]:.4f} at frame 11, Squash {min(squashes[7:10]):.2f} to {max(squashes[10:14]):.2f} recoils {recoil:.2f}, "
        f"frame {CYCLE} root {roots[-1]:.4f}, crown {tops[-1]:.4f}, Squash {squashes[-1]:.3f}, eye beads stand {proud:.4f} proud, bead backs sit {-sunk:.4f} under the skin"
    )
    for frame in range(SPAWN_SNAP, SPAWN_SNAP + 3):
        print(f"spawn: frame {frame} lowest vertex {lowest[frame]:.6f}, root.z {roots[frame]:.6f}, scale {scales[frame][0]:.4f}")
    if abs(lowest[SPAWN_SNAP] + SPAWN_CLING_FOOT) > 0.005:
        raise RuntimeError(f"spawn hangs its feet at {lowest[SPAWN_SNAP]:.4f} on frame {SPAWN_SNAP}. Tune SPAWN_SCALE to {-SPAWN_CLING_FOOT}.")
    if min(lowest[:SPAWN_SNAP + 1]) < SPAWN_FLOOR:
        raise RuntimeError(f"spawn sinks to {min(lowest[:SPAWN_SNAP + 1]):.4f} while clinging. Lower SPAWN_SCALE or SPAWN_NECK to stay above {SPAWN_FLOOR}.")
    if not SPAWN_HELD[0] <= roots[SPAWN_SNAP] <= SPAWN_HELD[1]:
        raise RuntimeError(f"spawn holds root {roots[SPAWN_SNAP]:.4f} at frame {SPAWN_SNAP}. Tune SPAWN_SCALE into {SPAWN_HELD}.")
    if max(swells) > 0.0:
        raise RuntimeError(f"spawn swells to {max(swells):.4f}. Return 0.0 swell for {SPAWN} in clip_pose.")
    if skew > 0.0001:
        raise RuntimeError(f"spawn root scale skews by {skew:.5f}. Key one uniform SPAWN_SCALE value on all axes.")
    if widths[0] > 0.32:
        raise RuntimeError(f"spawn bead spans {widths[0]:.3f}x rest width at frame 0. Lower the first SPAWN_SCALE key.")
    if min(tops[:SPAWN_SNAP + 1]) < -0.02 or max(tops[:SPAWN_SNAP + 1]) > 0.06:
        raise RuntimeError(f"spawn crown spans {min(tops[:10]):.4f} to {max(tops[:10]):.4f} while clinging. Move SPAWN_CROWN into the spout.")
    if max(overhangs) > 0.0:
        raise RuntimeError(f"spawn cuts {max(overhangs):.4f} units through the spout at frame {overhangs.index(max(overhangs))}. Lower SPAWN_CROWN or raise SPAWN_STRAIGHT.")
    if min(s[0] for s in scales[SPAWN_SNAP + 2:]) < 0.99:
        raise RuntimeError(f"spawn scale drops to {min(s[0] for s in scales[SPAWN_SNAP + 2:]):.3f} from frame {SPAWN_SNAP + 2}. End SPAWN_SCALE at 1.0 on frame {SPAWN_SNAP + 2}.")
    if min(heights[7:10]) < 1.18:
        raise RuntimeError(f"spawn stretches only {min(heights[7:10]):.4f} units tall at unit scale. Lower SPAWN_SQUASH or raise SPAWN_NECK.")
    if tops[11] >= -0.05:
        raise RuntimeError(f"spawn crown sits at {tops[11]:.4f} on frame 11. Snap SPAWN_NECK and SPAWN_SQUASH faster.")
    if recoil < 0.50:
        raise RuntimeError(f"spawn recoils only {recoil:.3f} Squash. Raise the SPAWN_SQUASH keys after frame {SPAWN_SNAP}.")
    if any(b >= a for a, b in zip(roots, roots[1:])):
        raise RuntimeError(f"spawn root climbs: {[round(z, 3) for z in roots]}. Lower the root on every frame.")
    landed = posed(body) + posed(eyes)
    play(armature, meshes, FALL)
    bpy.context.scene.frame_set(0)
    seam = max((p - q - Vector((0, 0, SPAWN_DROP))).length for p, q in zip(landed, posed(body) + posed(eyes), strict=True))
    print(f"spawn: fall seam delta {seam:.6f}")
    if seam > 0.005:
        raise RuntimeError(f"spawn misses fall frame 0 by {seam:.4f} units. Reach full blend at frame {CYCLE} in spawn_pose.")
    if abs(scales[-1][0] - 1.0) > 0.0001 or roots[-1] > -1.65 or tops[-1] > -0.45 or squashes[-1] > -0.45:
        raise RuntimeError(f"spawn ends at root {roots[-1]:.4f}, crown {tops[-1]:.4f}, Squash {squashes[-1]:.3f}. Lower SPAWN_DROP.")
    if proud < 0.008:
        raise RuntimeError(f"spawn eye stands only {proud:.4f} units proud of the belly. Reduce the tip1 bend in cling_pose.")
    if sunk > 0.002:
        raise RuntimeError(f"spawn eye floats {sunk:.4f} units off the belly. Reduce the tip1 bend in cling_pose.")
    play(armature, meshes, "walk.right")


def shot(armature, meshes, clip, frame):
    play(armature, meshes, clip)
    bpy.context.scene.frame_set(frame)
    bones = [armature.matrix_world @ bone.matrix for bone in armature.pose.bones]
    return [p for mesh in meshes for p in posed(mesh)], bones, meshes[0].data.shape_keys.key_blocks["Squash"].value


def seam_delta(reached, target, shift):
    (points, bones, squash), (targets, joints, press) = reached, target
    skin = max((p - q - shift).length for p, q in zip(points, targets, strict=True))
    frames = max(abs(a[i][k] - b[i][k] - (shift[i] if k == 3 else 0.0)) for a, b in zip(bones, joints, strict=True) for i in range(3) for k in range(4))
    return max(skin, frames, abs(squash - press))


def planted_spans(steps):
    rests = zip((0, *(step.land for step in steps)), (*(step.lift for step in steps), CYCLE))
    return [(math.ceil(first), math.floor(last)) for first, last in rests if math.floor(last) > math.ceil(first)]


def check_moves(armature, meshes):
    body, eyes = meshes
    for name, (base, heading) in TRANSITIONS.items():
        move = MOVES[base]
        side, other = ("right", "left") if heading > 0 else ("left", "right")
        ends = [(clip.format(side=side, other=other), frame) for clip, frame in ((move.start, 0), (move.end, CYCLE)) if clip != STAND]
        seams = {clip: seam_delta(shot(armature, meshes, name, frame), shot(armature, meshes, clip, 0), Vector()) for clip, frame in ends}
        play(armature, meshes, name)
        slides = 0.0
        if move.floor:
            steps, _ = move_steps(move, *(hoist_place(move_source(clip, heading)[0], Vector()) for clip in (move.start, move.end)))
            for foot, taken in steps.items():
                for first, last in planted_spans(taken):
                    if last <= move.floor[1]:
                        slides = max(slides, slide(body, heading if foot == "foot.L" else -heading, still, first, last - first)[1])
        low, contacts, swells, reaches, tops, bubbles, presses = (math.inf, 0), [], [], [], [], [], []
        for step in range(2 * CYCLE + 1):
            frame, part = divmod(step, 2)
            bpy.context.scene.frame_set(frame, subframe=part / 2)
            points = posed(body) + posed(eyes)
            if move.floor and move.floor[0] <= step / 2 <= move.floor[1]:
                low = min(low, (min(p.z for p in points), step / 2))
            contacts.append(eye_contact(body, eyes))
            swells.append(swell_of(meshes))
            reaches.append(max(p.x * heading for p in points))
            tops.append(max(p.z for p in points))
            bubbles.append(BUBBLE_RADIUS - max((p - BUBBLE_CENTER).length for p in points))
            presses.append(body.data.shape_keys.key_blocks["Squash"].value)
        proud, sunk = min(c[0] for c in contacts), max(c[1] for c in contacts)
        print(
            f"{name}: " + ", ".join(f"{clip} seam delta {delta:.6f}" for clip, delta in seams.items()) + f", planted feet slide {slides:.4f}, "
            f"lowest point {low[0]:.4f} at frame {low[1]}, crown {min(tops):.4f} to {max(tops):.4f}, Squash {min(presses):.2f} to {max(presses):.2f}, "
            f"eye beads stand {proud:.4f} proud, bead backs sit {-sunk:.4f} under the skin"
        )
        if max(seams.values()) > MOVE_SEAM:
            raise RuntimeError(f"{name} jumps at a seam: {seams}. Return every MOVES key to 0 at frames 0 and {CYCLE}.")
        if slides > 0.01:
            raise RuntimeError(f"{name} planted foot slides {slides:.4f} units. Hold move_foot still between steps.")
        if low[0] < MOVE_FLOOR:
            raise RuntimeError(f"{name} sinks to {low[0]:.4f} at frame {low[1]}. Raise the rise keys or the step hop.")
        if proud < 0.008:
            raise RuntimeError(f"{name} eye stands only {proud:.4f} units proud of the belly. Reduce the tip keys.")
        if sunk > 0.002:
            raise RuntimeError(f"{name} eye floats {sunk:.4f} units off the belly. Reduce the tip keys.")
        if max(swells) > 0.0:
            raise RuntimeError(f"{name} swells to {max(swells):.4f}. Return 0.0 swell for TRANSITIONS in clip_pose.")
        if base == "climb.enter":
            print(f"{name}: wall reach {reaches[0]:.4f} at frame 0, {max(reaches[14:]):.4f} from frame 7")
            if max(reaches[14:]) > 0.015:
                raise RuntimeError(f"{name} reaches {max(reaches[14:]):.4f} into the wall from frame 7. Lower the drive keys.")
        if base == "float.open":
            print(f"{name}: bubble clearance {min(bubbles):.4f}, {min(bubbles[20:]):.4f} from frame 10")
            if min(bubbles) < 0.0 or min(bubbles[20:]) < BUBBLE_CLEARANCE:
                raise RuntimeError(f"{name} leaves {min(bubbles):.4f} inside the bubble. Lower the rise keys.")
        if base == "land" and max(presses[4:11]) < 1.0:
            raise RuntimeError(f"{name} absorbs only {max(presses[4:11]):.3f} Squash. Raise the squash keys at frames 2 to 5.")
    play(armature, meshes, "walk.right")


def check_hoist(armature, meshes):
    body, eyes = meshes
    for name, heading in HOISTING.items():
        side = "right" if heading > 0 else "left"
        advance = Vector((heading * HOIST_ADVANCE.x, 0, 0))
        seams = {}
        for frame, clip, source, shift in ((0, f"climb.{side}", 0, HOIST_DROP), (CYCLE, f"walk.{side}", 4 if heading > 0 else 12, advance)):
            seams[clip] = seam_delta(shot(armature, meshes, name, frame), shot(armature, meshes, clip, source), shift)
        play(armature, meshes, name)
        worst = max(slide(body, heading, still, HOIST_PLANT, CYCLE - HOIST_PLANT)[1], slide(body, heading, still, 0, 4)[1])
        soles = [v.index for v in body.data.vertices if v.co.z < 0.004 and v.co.x * heading > 0]
        cut, planted, contacts, swells = (-math.inf, 0), [], [], []
        for step in range(4 * CYCLE + 1):
            frame, part = divmod(step, 4)
            bpy.context.scene.frame_set(frame, subframe=part / 4)
            skin = posed(body)
            cut = max(cut, (max(min(p.x * heading, -p.z) for p in skin + posed(eyes)), step / 4))
            contacts.append(eye_contact(body, eyes))
            swells.append(swell_of(meshes))
            if frame >= HOIST_PLANT:
                planted += [skin[i] for i in soles]
        proud, sunk = min(c[0] for c in contacts), max(c[1] for c in contacts)
        low, high, edge = min(p.z for p in planted), max(p.z for p in planted), min(p.x * heading for p in planted)
        print(
            f"{name}: " + ", ".join(f"{clip} seam delta {delta:.6f}" for clip, delta in seams.items()) + f", planted lead foot slides {worst:.4f}, "
            f"lead sole {low:.4f} to {high:.4f} and {edge:.4f} past the lip from frame {HOIST_PLANT}, deepest plaster clip {cut[0]:.4f} at frame {cut[1]:.2f}, "
            f"eye beads stand {proud:.4f} proud, bead backs sit {-sunk:.4f} under the skin, peak swell {max(swells):.4f}"
        )
        if max(seams.values()) > 0.002:
            raise RuntimeError(f"{name} jumps {max(seams.values()):.4f} units at a seam: {seams}. Match hoist_pose to climb_pose and walk_pose at frames 0 and {CYCLE}.")
        if cut[0] > 0.015:
            raise RuntimeError(f"{name} cuts {cut[0]:.4f} units into the ledge at frame {cut[1]:.2f}. Move HOIST_X, HOIST_Z, or the foot swing away from the corner.")
        if worst > 0.01:
            raise RuntimeError(f"{name} planted lead foot slides {worst:.4f} units. Hold HOIST_LEAD still outside its swing.")
        if low < -0.008 or high > 0.012 or edge <= 0.0:
            raise RuntimeError(f"{name} lead sole spans {low:.4f} to {high:.4f}, {edge:.4f} past the lip. Plant HOIST_LEAD on the ledge top.")
        if proud < 0.008:
            raise RuntimeError(f"{name} eye stands only {proud:.4f} units proud of the belly. Reduce HOIST_WHIP.")
        if sunk > 0.002:
            raise RuntimeError(f"{name} eye floats {sunk:.4f} units off the belly. Reduce HOIST_WHIP.")
        if max(swells) > 0.0:
            raise RuntimeError(f"{name} swells to {max(swells):.4f}. Return 0.0 swell for HOISTING in clip_pose.")
    play(armature, meshes, "walk.right")


def drop_rest_scale(path):
    with open(path, "rb") as file:
        data = file.read()
    size = struct.unpack_from("<I", data, 12)[0]
    gltf, binary = json.loads(data[20:20 + size]), data[28 + size:]
    for clip in gltf["animations"]:
        clip["channels"] = [x for x in clip["channels"] if x["target"]["path"] != "scale" or (clip["name"], gltf["nodes"][x["target"]["node"]]["name"]) == (SPAWN, "root")]
        clip["samplers"] = [clip["samplers"][x["sampler"]] for x in clip["channels"]]
        for i, channel in enumerate(clip["channels"]):
            channel["sampler"] = i
    shapes = [part for mesh in gltf["meshes"] for x in mesh["primitives"] for part in (x["attributes"], *x["targets"])]
    uses = [(part, key) for part in shapes for key in part]
    uses += [(x, "indices") for mesh in gltf["meshes"] for x in mesh["primitives"]]
    uses += [(skin, "inverseBindMatrices") for skin in gltf["skins"]]
    uses += [(x, key) for clip in gltf["animations"] for x in clip["samplers"] for key in ("input", "output")]
    kept = sorted({part[key] for part, key in uses})
    for part, key in uses:
        part[key] = kept.index(part[key])
    accessors, views, packed = [], [], b""
    for i, accessor in enumerate(gltf["accessors"][n] for n in kept):
        view = gltf["bufferViews"][accessor["bufferView"]]
        start = view.get("byteOffset", 0)
        views.append({**view, "byteOffset": len(packed)})
        accessors.append({**accessor, "bufferView": i})
        packed += binary[start:start + view["byteLength"]]
        packed += bytes(-len(packed) % 4)
    gltf.update(accessors=accessors, bufferViews=views, buffers=[{"byteLength": len(packed)}])
    text = json.dumps(gltf, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as file:
        file.write(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(text) + len(packed), len(text), b"JSON") + text + struct.pack("<I4s", len(packed), b"BIN\0") + packed)


def check_export(path, meshes):
    with open(path, "rb") as file:
        data = file.read()
    size = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20:20 + size])
    names = sorted(mesh["name"] for mesh in gltf["meshes"])
    if names != sorted(mesh.data.name for mesh in meshes):
        raise RuntimeError(f"{path} holds meshes {names}. Export only Body and Eyes.")
    clips = {clip["name"]: clip for clip in gltf["animations"]}
    missing = {*CLIPS} ^ {*clips}
    if missing:
        raise RuntimeError(f"{path} mismatches clips {sorted(missing)}. Export one NLA track per clip in animate.")

    def floats(index, width):
        accessor = gltf["accessors"][index]
        view = gltf["bufferViews"][accessor["bufferView"]]
        offset = 28 + size + view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        return struct.unpack_from(f"<{accessor['count'] * width}f", data, offset)

    def outputs(name, target):
        return [(gltf["nodes"][x["target"]["node"]]["name"], clips[name]["samplers"][x["sampler"]]["output"]) for x in clips[name]["channels"] if x["target"]["path"] == target]

    for name in (SPLAT, SPAWN):
        tracks = outputs(name, "weights")
        if len(tracks) != len(meshes):
            raise RuntimeError(f"{path} holds {len(tracks)} {name} weight tracks for {len(meshes)} meshes. Key Squash on both meshes.")
        authored = [clip_pose(name, frame / CYCLE)[1] for frame in range(CYCLE + 1)]
        for _, output in tracks:
            weights = floats(output, 1)
            squash, swell = weights[0::2], weights[1::2]
            drift = max(abs(a - b) for a, b in zip(squash, authored, strict=True))
            print(f"export: {name} Squash {min(squash):.3f} to {max(squash):.3f}, drift from authored keys {drift:.6f}, peak swell {max(map(abs, swell)):.4f}")
            if drift > 0.001:
                raise RuntimeError(f"{path} drifts {drift:.4f} from the authored {name} Squash. Widen the Squash slider range in bind.")
            if any(swell):
                raise RuntimeError(f"{path} exports nonzero {name} Swell. Return 0.0 swell for {name} in clip_pose.")
    scaled = {name: [bone for bone, _ in outputs(name, "scale")] for name in clips}
    if any(bones for name, bones in scaled.items() if name != SPAWN) or scaled[SPAWN] != ["root"]:
        raise RuntimeError(f"{path} scales {({name: bones for name, bones in scaled.items() if bones})}. Key scale only on the {SPAWN} root.")
    scale = floats(outputs(SPAWN, "scale")[0][1], 3)
    drift = max(abs(scale[3 * frame + axis] - eased(SPAWN_SCALE, frame)) for frame in range(CYCLE + 1) for axis in range(3))
    print(f"export: {len(clips)} clips, spawn root scale {min(scale):.3f} to {max(scale):.3f}, drift from authored keys {drift:.6f}")
    if len(scale) != 3 * (CYCLE + 1) or drift > 0.001:
        raise RuntimeError(f"{path} drifts {drift:.4f} from SPAWN_SCALE over {len(scale) // 3} keys. Key every frame of the root scale.")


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
    print(f"droplet {detail}: {len(body.data.polygons)} body faces, {len(eyes.data.polygons)} eye faces, {len(CLIPS)} clips")
    check_walk(armature, meshes)
    check_climb(armature, meshes)
    check_float(armature, meshes)
    check_bomb(armature, meshes)
    check_block(armature, meshes)
    check_build(armature, meshes)
    check_bash(armature, meshes)
    check_mine(armature, meshes)
    check_dig(armature, meshes)
    check_fall(armature, meshes)
    check_splat(armature, meshes)
    check_exit(armature, meshes)
    check_spawn(armature, meshes)
    check_hoist(armature, meshes)
    check_moves(armature, meshes)
    for owner in owners(armature, meshes):
        owner.animation_data.use_nla = True
    scene.frame_set(0)
    if path.endswith(".glb"):
        for owner in owners(armature, meshes):
            owner.animation_data.action = None
        bpy.ops.export_scene.gltf(
            filepath=path, export_animation_mode="NLA_TRACKS", export_try_sparse_sk=False,
            export_morph_normal=False, export_force_sampling=True, export_optimize_animation_size=False,
        )
        drop_rest_scale(path)
        check_export(path, meshes)
    else:
        bpy.ops.wm.save_as_mainfile(filepath=path)


main()
