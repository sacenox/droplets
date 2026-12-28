#!/usr/bin/env python3
import glob
import io
import json
import math
import os
import struct
import sys
from PIL import Image
import numpy as np

GLB_MAGIC = b"glTF"
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942

HERO_BASE_MATERIALS = {
    "Game table",
    "Game console chassis",
    "Game cabinet drawer",
    "Game cabinet plaster",
}

SMALL_PROP_FILES = {
    "props-vial.glb",
    "props-brick.glb",
}


def is_pot(n):
    return n > 0 and (n & (n - 1)) == 0


def mip_bytes(w, h):
    total = 0
    while True:
        total += w * h * 4
        if w == 1 and h == 1:
            break
        w = max(1, w // 2)
        h = max(1, h // 2)
    return total


def fit_pot(w, h, cap, max_pixels):
    scale = min(1.0, cap / max(w, h))
    iw = max(16.0, w * scale)
    ih = max(16.0, h * scale)
    tw = min(cap, max(16, 1 << round(math.log2(iw))))
    th = min(cap, max(16, 1 << round(math.log2(ih))))
    while tw * th > max_pixels and (tw > 16 or th > 16):
        if tw >= th and (tw / iw >= th / ih or th <= 16):
            tw //= 2
        else:
            th //= 2
    return tw, th


def resize_channel(arr_f32, tw, th):
    im = Image.fromarray(arr_f32, mode="F")
    return np.asarray(im.resize((tw, th), Image.Resampling.LANCZOS), dtype=np.float32)


def srgb_to_linear(u8):
    x = u8.astype(np.float32) * (1.0 / 255.0)
    return np.where(x <= 0.04045, x / 12.92, np.power((x + 0.055) / 1.055, 2.4))


def linear_to_srgb(lin):
    x = np.clip(lin, 0.0, 1.0)
    s = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1.0 / 2.4) - 0.055)
    return np.clip(np.round(s * 255.0), 0, 255).astype(np.uint8)


def resize_srgb_rgb(im, tw, th):
    arr = np.asarray(im.convert("RGB"), dtype=np.uint8)
    lin = srgb_to_linear(arr)
    out = np.stack([resize_channel(lin[..., c], tw, th) for c in range(3)], axis=-1)
    return Image.fromarray(linear_to_srgb(out), mode="RGB")


def resize_srgb_rgba(im, tw, th):
    arr = np.asarray(im.convert("RGBA"), dtype=np.uint8)
    alpha = arr[..., 3].astype(np.float32) * (1.0 / 255.0)
    lin = srgb_to_linear(arr[..., :3]) * alpha[..., None]
    out_a = np.clip(resize_channel(alpha, tw, th), 0.0, 1.0)
    out_pre = np.stack([resize_channel(lin[..., c], tw, th) for c in range(3)], axis=-1)
    safe_a = np.where(out_a > 1e-4, out_a, 1.0)[..., None]
    out_lin = np.where(out_a[..., None] > 1e-4, out_pre / safe_a, 0.0)
    rgb = linear_to_srgb(out_lin)
    a_u8 = np.clip(np.round(out_a * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb, a_u8]), mode="RGBA")


def resize_normal(im, tw, th):
    arr = np.asarray(im.convert("RGB"), dtype=np.float32) * (2.0 / 255.0) - 1.0
    nx = resize_channel(arr[..., 0], tw, th)
    ny = resize_channel(arr[..., 1], tw, th)
    nz = resize_channel(arr[..., 2], tw, th)
    length = np.sqrt(nx * nx + ny * ny + nz * nz)
    valid = length > 1e-6
    nx = np.where(valid, nx / np.where(valid, length, 1.0), 0.0)
    ny = np.where(valid, ny / np.where(valid, length, 1.0), 0.0)
    nz = np.where(valid, nz / np.where(valid, length, 1.0), 1.0)
    enc = np.stack([nx, ny, nz], axis=-1) * 0.5 + 0.5
    u8 = np.clip(np.round(enc * 255.0), 0, 255).astype(np.uint8)
    return Image.fromarray(u8, mode="RGB")


def resize_mr(im, tw, th):
    arr = np.asarray(im.convert("RGB"), dtype=np.float32)
    g = np.clip(np.round(resize_channel(arr[..., 1], tw, th)), 0, 255).astype(np.uint8)
    b = np.clip(np.round(resize_channel(arr[..., 2], tw, th)), 0, 255).astype(np.uint8)
    r = np.full_like(g, 255)
    return Image.fromarray(np.dstack([r, g, b]), mode="RGB")


def encode_image(im, mime, quality):
    buf = io.BytesIO()
    if mime == "image/jpeg":
        im.convert("RGB").save(buf, format="JPEG", quality=quality, subsampling=0, optimize=True)
    else:
        im.save(buf, format="PNG", optimize=True, compress_level=9)
    return buf.getvalue()


def image_roles(gltf):
    tex_to_img = [t.get("source") for t in gltf.get("textures", [])]
    roles = {}
    for mat in gltf.get("materials", []):
        name = mat.get("name", "")
        pbr = mat.get("pbrMetallicRoughness", {})
        for slot, ref in (
            ("base", pbr.get("baseColorTexture")),
            ("mr", pbr.get("metallicRoughnessTexture")),
            ("normal", mat.get("normalTexture")),
            ("emissive", mat.get("emissiveTexture")),
        ):
            if ref is not None:
                idx = tex_to_img[ref["index"]]
                roles.setdefault(idx, []).append((name, slot))
    return roles


def choose_target(filename, uses, w, h, has_alpha, orig_mime):
    slots = {slot for _, slot in uses}
    names = {name for name, _ in uses}

    if any(n.startswith("Display ") for n in names):
        return fit_pot(w, h, 512, 512 * 256), "base", "image/png", 90

    if "mr" in slots:
        cap = 256 if filename in SMALL_PROP_FILES else 512
        return fit_pot(w, h, cap, cap * cap), "mr", "image/png", 90

    if "emissive" in slots:
        cap = 256 if any("bulb" in n for n in names) else 512
        return fit_pot(w, h, cap, cap * cap), "emissive", "image/jpeg", 88

    if "normal" in slots:
        cap = 512 if filename in SMALL_PROP_FILES else 1024
        if any("bulb" in n for n in names):
            cap = 256
        return fit_pot(w, h, cap, cap * cap), "normal", "image/jpeg", 90

    if has_alpha:
        return fit_pot(w, h, 512, 512 * 512), "rgba", "image/png", 90

    if any("bulb" in n for n in names):
        return fit_pot(w, h, 256, 256 * 256), "base", "image/jpeg", 88

    if names & HERO_BASE_MATERIALS:
        return fit_pot(w, h, 2048, 2048 * 1024), "base", "image/jpeg", 90

    cap = 512 if filename in SMALL_PROP_FILES else 1024
    mime = "image/png" if orig_mime == "image/png" else "image/jpeg"
    return fit_pot(w, h, cap, cap * cap), "base", mime, 88


def optimize_glb(path):
    filename = os.path.basename(path)
    with open(path, "rb") as f:
        data = f.read()

    magic, version, _ = struct.unpack_from("<4sII", data, 0)
    if magic != GLB_MAGIC or version != 2:
        raise ValueError(f"{path} holds unsupported GLB header.")

    jlen, jtype = struct.unpack_from("<II", data, 12)
    if jtype != JSON_CHUNK:
        raise ValueError(f"{path} misses JSON chunk.")
    gltf = json.loads(data[20 : 20 + jlen].decode("utf-8"))

    images = gltf.get("images", [])
    if not images:
        return len(data), len(data), 0, 0

    bin_off = 20 + jlen
    blen, btype = struct.unpack_from("<II", data, bin_off)
    if btype != BIN_CHUNK:
        raise ValueError(f"{path} misses BIN chunk.")
    bin_data = data[bin_off + 8 : bin_off + 8 + blen]

    roles = image_roles(gltf)
    bvs = gltf["bufferViews"]
    img_bv_set = {img["bufferView"] for img in images}

    before_vram = 0
    after_vram = 0
    new_blobs = {}
    changed = False

    for ii, img in enumerate(images):
        bv_idx = img["bufferView"]
        bv = bvs[bv_idx]
        off = bv.get("byteOffset", 0)
        raw = bin_data[off : off + bv["byteLength"]]
        im = Image.open(io.BytesIO(raw))
        w, h = im.size
        before_vram += mip_bytes(w, h)

        has_alpha = im.mode in ("RGBA", "LA") and int(np.asarray(im)[..., -1].min()) < 255
        orig_mime = img.get("mimeType", "image/png")
        (tw, th), kind, target_mime, quality = choose_target(
            filename, roles.get(ii, []), w, h, has_alpha, orig_mime
        )

        already_clean = (
            w == tw
            and h == th
            and is_pot(w)
            and is_pot(h)
            and orig_mime == target_mime
            and not (kind == "mr" and im.mode == "RGBA")
        )

        if already_clean:
            new_raw = raw
            after_vram += mip_bytes(w, h)
        else:
            changed = True
            if kind == "normal":
                out_im = resize_normal(im, tw, th)
            elif kind == "mr":
                out_im = resize_mr(im, tw, th)
            elif kind == "rgba":
                out_im = resize_srgb_rgba(im, tw, th)
            else:
                out_im = resize_srgb_rgb(im, tw, th)
            new_raw = encode_image(out_im, target_mime, quality)
            img["mimeType"] = target_mime
            after_vram += mip_bytes(tw, th)
        new_blobs[bv_idx] = new_raw

    if not changed:
        return len(data), len(data), before_vram, after_vram

    rebuilt = bytearray()
    for bv_idx, bv in enumerate(bvs):
        pad = (-len(rebuilt)) & 3
        if pad:
            rebuilt.extend(b"\x00" * pad)
        new_off = len(rebuilt)
        if bv_idx in img_bv_set:
            chunk = new_blobs[bv_idx]
        else:
            old_off = bv.get("byteOffset", 0)
            chunk = bin_data[old_off : old_off + bv["byteLength"]]
        rebuilt.extend(chunk)
        bv["byteOffset"] = new_off
        bv["byteLength"] = len(chunk)

    bin_pad = (-len(rebuilt)) & 3
    if bin_pad:
        rebuilt.extend(b"\x00" * bin_pad)
    gltf["buffers"][0]["byteLength"] = len(rebuilt)

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (-len(json_bytes)) & 3
    if json_pad:
        json_bytes += b" " * json_pad

    total_len = 12 + 8 + len(json_bytes) + 8 + len(rebuilt)
    out = bytearray()
    out.extend(struct.pack("<4sII", GLB_MAGIC, 2, total_len))
    out.extend(struct.pack("<II", len(json_bytes), JSON_CHUNK))
    out.extend(json_bytes)
    out.extend(struct.pack("<II", len(rebuilt), BIN_CHUNK))
    out.extend(rebuilt)

    tmp = f"{path}.tmp"
    with open(tmp, "wb") as f:
        f.write(out)
    os.replace(tmp, path)
    return len(data), len(out), before_vram, after_vram


def main():
    paths = sys.argv[1:] or sorted(glob.glob("web/models/*.glb"))
    total_d0 = total_d1 = total_v0 = total_v1 = 0
    for path in paths:
        d0, d1, v0, v1 = optimize_glb(path)
        total_d0 += d0
        total_d1 += d1
        total_v0 += v0
        total_v1 += v1
        print(
            f"{os.path.basename(path):24s} disk {d0/1e6:5.2f} -> {d1/1e6:5.2f} MB  "
            f"VRAM {v0/1e6:6.2f} -> {v1/1e6:6.2f} MB"
        )
    print(
        f"{'TOTAL':24s} disk {total_d0/1e6:5.2f} -> {total_d1/1e6:5.2f} MB  "
        f"VRAM {total_v0/1e6:6.2f} -> {total_v1/1e6:6.2f} MB"
    )


if __name__ == "__main__":
    main()
