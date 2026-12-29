"""Extract the farm meshes from the supplied Village Assets FBX, for Cocos Creator."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
import ufbx

HERE = Path(__file__).resolve().parent

EXCLUDE = ("Grave", "Coffin", "Tomb", "Obelisk", "Plane")
ALIASES = {
    "Sphere.003": "Silo",
    "Fence.054": "Fence2",
    "Hay_Cart.009": "Hay_Cart2",
}


def convert(node, texture):
    mesh = node.mesh
    transform = np.array(node.geometry_to_world) * 0.01  # centimeters to world units
    normal_matrix = np.linalg.inv(transform[:3]).T
    positions = np.array(list(mesh.vertices)) @ transform[:3] + transform[3]
    positions -= base(positions)
    positions = positions[list(mesh.vertex_indices)]
    normal, uv = mesh.vertex_normal, mesh.vertex_uv
    normals = np.array(list(normal.values))[list(normal.indices)] @ normal_matrix
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
    uv_coords = np.array(list(uv.values))[list(uv.indices)]
    # The FBX uses a small ramp atlas with repeat wrapping. Sample the ramp at
    # each corner before welding so sharp color boundaries are preserved.
    x = np.floor(uv_coords[:, 0] * texture.shape[1]).astype(int) % texture.shape[1]
    y = np.floor((1.0 - uv_coords[:, 1]) * texture.shape[0]).astype(int) % texture.shape[0]
    colors = texture[y, x]
    return np.column_stack((positions, normals, colors)).reshape(-1, 3, 9)


def base(positions):
    center = (positions.min(axis=0) + positions.max(axis=0)) / 2
    center[1] = positions[:, 1].min()
    return center


def connected_parts(triangles):
    """Split disconnected submeshes, including edges split by hard normals."""
    _, groups = np.unique(triangles[:, :, :3].round(6).reshape(-1, 3),
                          axis=0, return_inverse=True)
    links = np.arange(groups.max() + 1)
    for a, b, c in groups.reshape(-1, 3):
        while links[a] != a:
            a = links[a]
        for v in (b, c):
            while links[v] != v:
                v = links[v]
            links[v] = a
    while not np.array_equal(links, links[links]):
        links = links[links]
    part = links[groups[::3]]
    items = [triangles[part == i] for i in np.unique(part)]
    return sorted(items, key=lambda item: item[:, :, 0].min())


def pack(triangles, origin=None):
    triangles = triangles.copy()
    p = triangles[:, :, :3]
    p -= base(p.reshape(-1, 3)) if origin is None else origin
    p[:] = p.round(4)
    n = triangles[:, :, 3:6]
    n[:] = n.round(3)
    face = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    flip = np.sum(face * n.mean(axis=1), axis=1) < 0
    triangles[flip] = triangles[flip, ::-1]
    rows = triangles[np.linalg.norm(face, axis=1) > 1e-9].reshape(-1, 9)
    vertices, indices = np.unique(rows, axis=0, return_inverse=True)
    assert len(vertices) < 65535

    def compact(x):
        return [int(v) if v.is_integer() else float(v) for v in x.ravel()]

    return {
        "size": compact(np.ptp(vertices[:, :3], axis=0).round(4)),
        "p": compact(vertices[:, :3]),
        "n": compact(vertices[:, 3:6]),
        "c": vertices[:, 6:9].astype(int).reshape(-1).tolist(),
        "i": indices.reshape(-1).tolist(),
    }


def harvest(name, triangles, result):
    soil, *pieces = connected_parts(triangles)
    assert len(soil) == 224
    if name == "Farm_Wheat":
        # There are 130 individual stalks in the unmodified, single square plot.
        # Keep one stalk per cell to retain the silhouette at a mobile budget.
        cells = {}
        for stalk in pieces:
            x, z = stalk[:, :, :3].mean(axis=(0, 1))[[0, 2]]
            key = int((x + 0.4) * 10), int((z + 0.4) * 10)
            if key not in cells or cells[key][:, :, 1].max() < stalk[:, :, 1].max():
                cells[key] = stalk
        pieces = list(cells.values())
        plant = max(pieces, key=lambda stalk: stalk[:, :, 1].max())
    else:
        # Separate a single vegetable and all of its leaves from the 3x2 plot.
        plant = np.concatenate([part for part in pieces
                                if part[:, :, 0].mean() < -0.15 and part[:, :, 2].mean() < 0])
    result[name.removeprefix("Farm_")] = pack(plant)
    result[name] = pack(np.concatenate([soil, *pieces]))
    if "Farm_Soil" not in result:
        result["Farm_Soil"] = pack(soil)


def extract(fbx, output):
    texture_path = fbx.with_suffix(".fbm") / "Gradients.png"
    texture = np.asarray(Image.open(texture_path).convert("RGB"))
    scene = ufbx.load_memory(fbx.read_bytes())
    nodes = list(scene.nodes)
    result = {}
    for node in nodes[1:]:
        # This particular file includes two coincident versions of each object:
        # use the pre-triangulated copy to preserve the original tessellation.
        if node.name.startswith(EXCLUDE) or node.mesh.max_face_triangles != 1:
            continue
        name = ALIASES.get(node.name, node.name.split(".")[0].replace(" ", "_"))
        assert name not in result, f"Duplicate object {node.name}"
        triangles = convert(node, texture)
        if name == "Windmill":
            parts = connected_parts(triangles)
            blades = np.concatenate([part for part in parts if part[:, :, 2].min() > 1.2])
            tower = np.concatenate([part for part in parts if part[:, :, 2].min() <= 1.2])
            pivot = np.array([.031, 3.89, 1.27])
            result[name] = pack(tower)
            result["Windmill_Blades"] = pack(blades, base(tower[:, :, :3].reshape(-1, 3)) + pivot)
        elif name.startswith("Farm_"):
            harvest(name, triangles, result)
        else:
            result[name] = pack(triangles)
    for name, asset in result.items():
        print(f"{name:22} {len(asset['i']) // 3:5} tris    {asset['size']}")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fbx", type=Path, help="Path to Village Assets.fbx with its sibling .fbm directory")
    parser.add_argument("--output", type=Path, default=HERE.parent / "models/source/village.json")
    args = parser.parse_args()
    extract(args.fbx, args.output)

