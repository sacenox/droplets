import json
import struct
import sys

model, *inspections = sys.argv[1:]
pivots = {}
for inspection in inspections:
    with open(inspection) as source:
        pivots.update((row["name"], row.get("location", (0.0, 0.0, 0.0))) for row in json.load(source)["objects"])
with open(model, "rb") as source:
    data = source.read()
size = struct.unpack_from("<I", data, 12)[0]
document = json.loads(data[20:20 + size])
rest = data[20 + size:]
for node in document["nodes"]:
    x, y, z = pivots.get(node["name"], (0.0, 0.0, 0.0))
    node["translation"] = [x, z, -y]
start = 8
packed = bytearray()
places = {}
views = []
order = []
for view in document["bufferViews"]:
    offset = start + view.get("byteOffset", 0)
    piece = rest[offset:offset + view["byteLength"]]
    key = (piece, view.get("target"), view.get("byteStride"))
    if key not in places:
        places[key] = len(views)
        views.append({**view, "byteOffset": len(packed)})
        packed += piece + b"\0" * (-len(piece) % 4)
    order.append(places[key])
document["bufferViews"] = views
document["buffers"][0]["byteLength"] = len(packed)
for item in document["accessors"] + document["images"]:
    item["bufferView"] = order[item["bufferView"]]
rest = struct.pack("<I4s", len(packed), b"BIN\0") + packed
text = json.dumps(document, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
with open(model, "wb") as target:
    target.write(struct.pack("<4sIIII", b"glTF", 2, 20 + len(text) + len(rest), len(text), 0x4E4F534A) + text + rest)
