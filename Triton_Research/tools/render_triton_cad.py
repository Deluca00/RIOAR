"""Render actual Triton STL geometry in the CAD's native assembly coordinates.

This does not reconstruct the purchased reflector; the repository has no
reflector mesh.  It only visualizes the printed parts supplied by the author.
"""
from pathlib import Path

import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
import trimesh
import numpy as np


ROOT = Path(__file__).resolve().parents[2]
STL = ROOT / "TritonProject" / "Mechanical" / "TritonSTLs"
OUT = ROOT / "Triton_Research" / "images"
OUT.mkdir(parents=True, exist_ok=True)


def add_mesh(ax, mesh, color, alpha=0.86):
    # STL files are already located in the common assembly coordinate frame.
    faces = mesh.vertices[mesh.faces]
    surface = Poly3DCollection(faces, facecolor=color, edgecolor=(0.04, 0.13, 0.17, 0.18), linewidth=.08, alpha=alpha)
    ax.add_collection3d(surface)


def bounds_equal(ax, meshes):
    all_vertices = __import__('numpy').vstack([m.vertices for m in meshes])
    low, high = all_vertices.min(axis=0), all_vertices.max(axis=0)
    centre = (low + high) / 2
    radius = max(high - low) / 2 * 1.12
    ax.set_xlim(centre[0] - radius, centre[0] + radius)
    ax.set_ylim(centre[1] - radius, centre[1] + radius)
    ax.set_zlim(centre[2] - radius, centre[2] + radius)
    ax.set_box_aspect((1, 1, 1))
    ax.set_axis_off()


def save_view(name, parts, elev, azim, title):
    meshes = [trimesh.load_mesh(STL / file, process=False) for file, _ in parts]
    fig = plt.figure(figsize=(10, 8), facecolor='white')
    ax = fig.add_subplot(111, projection='3d')
    for mesh, (_, color) in zip(meshes, parts):
        add_mesh(ax, mesh, color)
    bounds_equal(ax, meshes)
    ax.view_init(elev=elev, azim=azim)
    fig.suptitle(title, fontsize=14, fontweight='bold')
    fig.text(.5, .03, 'Geometry rendered from original Triton STL files; purchased reflector is intentionally not reconstructed.', ha='center', fontsize=8)
    fig.savefig(OUT / name, dpi=180, bbox_inches='tight')
    plt.close(fig)


def save_exploded_mount():
    """Exploded *visualization*: genuine meshes with annotated translation only."""
    files = [("Halo.stl", "#3b82f6", np.array([0, 0, 0])),
             ("Lens attacher part 1.stl", "#f59e0b", np.array([-28, 0, 20])),
             ("Lens attacher part 2.stl", "#f59e0b", np.array([28, 0, 20]))]
    meshes = []
    fig = plt.figure(figsize=(10, 8), facecolor='white')
    ax = fig.add_subplot(111, projection='3d')
    for file, color, shift in files:
        mesh = trimesh.load_mesh(STL / file, process=False).copy()
        mesh.apply_translation(shift)
        meshes.append(mesh)
        add_mesh(ax, mesh, color)
    bounds_equal(ax, meshes)
    ax.view_init(elev=20, azim=-62)
    fig.suptitle('Triton reflector-mount exploded visualization', fontsize=14, fontweight='bold')
    fig.text(.5, .03, 'Real STL meshes; orange lens-attachers translated only for explanation. Reflector mesh is not present in the repository.', ha='center', fontsize=8)
    fig.savefig(OUT / '05_reflector_mount_exploded.png', dpi=180, bbox_inches='tight')
    plt.close(fig)


def save_dimensioned_holder():
    """Orthographic bounding dimensions, not a claim about optical aperture."""
    files = [("Lens attacher part 1.stl", '#f59e0b'), ("Lens attacher part 2.stl", '#fb923c')]
    fig, axes = plt.subplots(1, 2, figsize=(12, 5), facecolor='white')
    for ax, (file, color) in zip(axes, files):
        mesh = trimesh.load_mesh(STL / file, process=False)
        vertices = mesh.vertices
        ax.triplot(vertices[:, 0], vertices[:, 1], mesh.faces, color=color, linewidth=.18)
        lo, hi = mesh.bounds
        ax.set_aspect('equal')
        ax.set_title(file, fontsize=11, fontweight='bold')
        ax.set_xlabel('X (mm)'); ax.set_ylabel('Y (mm)')
        ax.annotate('', (lo[0], hi[1] + 8), (hi[0], hi[1] + 8), arrowprops={'arrowstyle': '<->'})
        ax.text((lo[0] + hi[0]) / 2, hi[1] + 10, f'{hi[0] - lo[0]:.3f} mm', ha='center', fontsize=9)
        ax.annotate('', (hi[0] + 5, lo[1]), (hi[0] + 5, hi[1]), arrowprops={'arrowstyle': '<->'})
        ax.text(hi[0] + 7, (lo[1] + hi[1]) / 2, f'{hi[1] - lo[1]:.3f} mm', rotation=90, va='center', fontsize=9)
        ax.grid(alpha=.18)
    fig.suptitle('Triton lens-attacher bounds measured directly from supplied STL meshes', fontweight='bold')
    fig.text(.5, .01, 'These are printed-holder outer bounds, not reflector active-area dimensions.', ha='center', fontsize=8)
    fig.tight_layout(rect=(0, .05, 1, .92))
    fig.savefig(OUT / '06_lens_attacher_dimensions.png', dpi=180)
    plt.close(fig)


all_parts = [
    ("Halo.stl", "#3b82f6"),
    ("Lens attacher part 1.stl", "#f59e0b"),
    ("Lens attacher part 2.stl", "#f59e0b"),
    ("Display Trey.stl", "#10b981"),
    ("Display Bracket Left.stl", "#64748b"),
    ("Display Bracket Right.stl", "#64748b"),
    ("Top Cover.stl", "#94a3b8"),
    ("Rosen Bridge .stl", "#a855f7"),
]
reflector_mount = [
    ("Halo.stl", "#3b82f6"),
    ("Lens attacher part 1.stl", "#f59e0b"),
    ("Lens attacher part 2.stl", "#f59e0b"),
    ("Peg.stl", "#64748b"),
    ("Nut.stl", "#64748b"),
]

save_view("01_triton_original_assembly.png", all_parts, 23, -64, "Triton printed assembly geometry (partial CAD assembly)")
save_view("02_reflector_mount_assembly.png", reflector_mount, 19, -61, "Triton reflector mounting geometry: Halo + lens attachers")
save_view("03_reflector_mount_front.png", reflector_mount, 0, -90, "Triton reflector mounting geometry: front orthographic view")
save_view("04_reflector_mount_top.png", reflector_mount, 90, -90, "Triton reflector mounting geometry: top orthographic view")
save_exploded_mount()
save_dimensioned_holder()

