"""Emit reproducible direct mesh bounds for the supplied Triton STLs."""
from pathlib import Path
import csv
import trimesh

ROOT = Path(__file__).resolve().parents[2]
STL = ROOT / "TritonProject" / "Mechanical" / "TritonSTLs"
OUT = ROOT / "Triton_Research" / "mesh_bounds_direct.csv"

with OUT.open('w', newline='', encoding='utf-8') as handle:
    writer = csv.writer(handle)
    writer.writerow(['source_file', 'faces', 'min_x_mm', 'min_y_mm', 'min_z_mm', 'max_x_mm', 'max_y_mm', 'max_z_mm', 'extent_x_mm', 'extent_y_mm', 'extent_z_mm'])
    for path in sorted(STL.glob('*.stl')):
        mesh = trimesh.load_mesh(path, process=False)
        lo, hi = mesh.bounds
        ext = mesh.extents
        writer.writerow([path.name, len(mesh.faces), *[f'{v:.3f}' for v in lo], *[f'{v:.3f}' for v in hi], *[f'{v:.3f}' for v in ext]])
print(OUT)
