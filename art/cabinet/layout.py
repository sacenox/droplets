import json
import re
import struct
import sys

inspection, drawer_model, target = sys.argv[1:]
BAY_WIDTH = 8.75
NUMERALS = ("I", "II", "III", "IV")


def tidy(values):
    return [round(value, 4) + 0.0 for value in values]


def label_rectangle(path):
    with open(path, "rb") as source:
        data = source.read()
    size = struct.unpack_from("<I", data, 12)[0]
    document = json.loads(data[20:20 + size])
    start = 28 + size

    def read(index):
        accessor = document["accessors"][index]
        view = document["bufferViews"][accessor["bufferView"]]
        width = {"VEC2": 2, "VEC3": 3}[accessor["type"]]
        stride = view.get("byteStride", 4 * width)
        offset = start + view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        return [struct.unpack_from(f"<{width}f", data, offset + stride * i) for i in range(accessor["count"])]

    mesh = next(mesh for mesh in document["meshes"] for node in document["nodes"] if node["name"] == "DrawerBody" and document["meshes"][node["mesh"]] is mesh)
    attributes = mesh["primitives"][0]["attributes"]
    corners = [uv for (x, y, z), uv in zip(read(attributes["POSITION"]), read(attributes["TEXCOORD_0"])) if abs(z - 1.322) < 1e-3 and abs(abs(x + 0.79) - 0.317) < 1e-3 and abs(abs(y + 0.655) - 0.132) < 1e-3]
    u, v = zip(*corners)
    return tidy((min(u), min(v), max(u), max(v)))


with open(inspection) as source:
    objects = {row["name"]: row for row in json.load(source)["objects"]}
place = {name: row.get("location", (0.0, 0.0, 0.0)) for name, row in objects.items()}
variants = {int(match[1]): int(match[2]) for match in (re.fullmatch(r"Plaster (\d+) variant (\d+)", name) for name in place) if match}
rest = [place[f"Body {n}"] for n in range(1, 121)]
rail = place["CabinetLadder"]
sconce = place["CabinetSconceBulb"]
centers = [rest[30 * bay + 1][0] for bay in range(4)]


def offset(name):
    return tidy(a - b for a, b in zip(place[name], rest[0]))


layout = {
    "bounds": {"min": [-20.6, 15.4, -10.3], "max": [20.6, 18.8, 12.55], "frontY": 16.0, "wallY": 18.8, "floorZ": -10.3},
    "drawerSize": [2.79, 1.85, 2.6],
    "drawerSlide": 2.0,
    "drawerVialFillOffset": offset("Fill 1"),
    "drawerBulbOffset": offset("Bulb 1"),
    "drawerLabelUv": label_rectangle(drawer_model),
    "ladder": dict(zip(("restX", "minX", "maxX", "railY", "railZ"), tidy((rail[0], -18.0, 18.0, rail[1], rail[2])))),
    "bays": [
        {"id": bay + 1, "numeral": NUMERALS[bay], "x0": round(x - BAY_WIDTH / 2, 4), "x1": round(x + BAY_WIDTH / 2, 4), "centerX": round(x, 4), "sconceLightPos": tidy((x, sconce[1], sconce[2] - 0.35))}
        for bay, x in enumerate(centers)
    ],
    "drawers": [
        {"index": n + 1, "bay": n // 30 + 1, "col": n % 3 + 1, "row": n % 30 // 3 + 1, "pos": tidy(rest[n]), "plasterVariant": variants[n + 1]}
        for n in range(120)
    ],
}
with open(target, "w") as sink:
    json.dump(layout, sink, indent=2)
    sink.write("\n")
