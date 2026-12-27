import json
import math
import struct
import sys

model, inspection = sys.argv[1:]
with open(inspection) as source:
    pivots = {row["name"]: row for row in json.load(source)["objects"]}
with open(model, "rb") as source:
    data = source.read()
size = struct.unpack_from("<I", data, 12)[0]
document = json.loads(data[20:20 + size])
rest = data[20 + size:]
for node in document["nodes"]:
    row = pivots[node["name"]]
    x, y, z = row.get("location", (0.0, 0.0, 0.0))
    tilt, *others = row.get("rotation_euler", (0.0, 0.0, 0.0))
    if any(others):
        raise SystemExit(f"{node['name']} turns around more than X. Tilt pivots around X only.")
    if any((x, y, z)):
        node["translation"] = [x, z, -y]
    if tilt:
        node["rotation"] = [math.sin(tilt / 2), 0.0, 0.0, math.cos(tilt / 2)]
text = json.dumps(document, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
with open(model, "wb") as target:
    target.write(struct.pack("<4sIIII", b"glTF", 2, 20 + len(text) + len(rest), len(text), 0x4E4F534A) + text + rest)
