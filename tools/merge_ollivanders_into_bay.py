"""Replace bay_ollivanders* nodes in public/models/bay.glb with the dedicated mid-poly export."""

from __future__ import annotations

import json
import os
import struct

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BAY = os.path.join(ROOT, "public", "models", "bay.glb")
OLLIE = os.path.join(ROOT, "public", "models", "bay-ollivanders.glb")
MANIFEST = os.path.join(ROOT, "src", "data", "bayManifest.ts")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=BAY)
    # Drop old ollivanders
    for ob in list(bpy.data.objects):
        if "ollivanders" in ob.name.lower() or ob.name.startswith("olli_pivot_counter_lid"):
            bpy.data.objects.remove(ob, do_unlink=True)
    before = {ob.name for ob in bpy.data.objects}
    bpy.ops.import_scene.gltf(filepath=OLLIE)
    new = [ob for ob in bpy.data.objects if ob.name not in before]
    print("merged", [ob.name for ob in new], flush=True)
    bpy.ops.export_scene.gltf(
        filepath=BAY,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_vertex_color="NAME",
        export_vertex_color_name="Color",
        export_all_vertex_colors=False,
    )
    # Patch glass alpha + bump cache string in manifest
    data = open(BAY, "rb").read()
    magic, version, _length = struct.unpack_from("<III", data, 0)
    jlen, jtype = struct.unpack_from("<I4s", data, 12)
    document = json.loads(data[20 : 20 + jlen])
    rest = data[20 + jlen :]
    for material in document.get("materials", []):
        name = material.get("name") or ""
        if "glass" in name.lower() or name == "bay_glass" or name.startswith("bay_quarry_"):
            material["alphaMode"] = "BLEND"
            material["doubleSided"] = True
    payload = json.dumps(document, separators=(",", ":")).encode()
    payload += b" " * ((4 - len(payload) % 4) % 4)
    total = 12 + 8 + len(payload) + len(rest)
    out = struct.pack("<III", magic, version, total)
    out += struct.pack("<I", len(payload)) + jtype + payload + rest
    open(BAY, "wb").write(out)
    print("wrote", BAY, flush=True)

    if os.path.isfile(MANIFEST):
        text = open(MANIFEST, encoding="utf-8").read()
        import re

        text = re.sub(
            r"export const BAY_FILE = '/models/bay\.glb\?v=[^']+'",
            "export const BAY_FILE = '/models/bay.glb?v=ollivanders-interior32b'",
            text,
        )
        # Update ollivanders size if present
        text = re.sub(
            r"(bay_ollivanders: \{ id: 'bay_ollivanders', node: '[^']+', size: )\[[^\]]+\]",
            r"\1[13.349, 15.68, 11.036]",
            text,
        )
        open(MANIFEST, "w", encoding="utf-8").write(text)
        print("manifest cache bumped", flush=True)


if __name__ == "__main__":
    main()
