"""V10: Modular 2-Part Triton Pi 5 Mount (Bridge Frame + Detachable Retro Pi 5 Case +2mm).

Design goals (all dimensions in mm; Z=0 is upper face of unchanged Triton Top Cover):
  - Part A (Bridge Frame): Reuses the 4 outer corner holes of Top Cover (157.8 x 41 mm, Ø2.4).
    High-clearance arched legs stay outside X=143.5 mm up to Z=20 mm so the right-side LCD driver
    HDMI & micro-USB power plugs have 122 mm inner clear span without colliding.
    Includes a right-side (+X) rounded cable pass-through wall (28 x 11.5 mm stadium slot at Z=28.5..40)
    so HDMI & power cables drop cleanly from Pi 5 (+X ports) to the LCD driver (+X plugs).
    All leg feet, diagonal shoulders, and junctions use smooth fillets (no sharp 90° transitions).
    Prints flat upside-down (top deck Z=43 on build plate).
  - Part B (Retro Pi 5 Case Base +2mm): Built directly from 'Retro Pi Case - Bottom (IO Pins).3mf'
    rotated -90° around Z (longitudinal 65 x 96.5 mm footprint, Pi USB-C/micro-HDMI facing +X right,
    microSD & power button facing -Y front). Outer walls & underside reinforced by +2 mm with ZERO
    intrusion into the inner Pi cavity or 4 PCB standoffs. Widened rounded microSD service window
    (24 x 11 x 10 mm, R2.5). Four flush external M3 bolt-down ears connect Part B to Part A's
    crossbeams via 4x M3x8 screws + underside recessed M3 hex nut traps (zero screws inside Pi cavity).
    Front-right ear (120, 4) stays flat at Z=47.5 mm (no gusset) below the +X port cutout floor (Z=50).
    Prints 100% flat right-side-up on build plate.
"""
from pathlib import Path
import json
import math
import numpy as np
import trimesh
import manifold3d as mf
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, Circle, FancyBboxPatch
from matplotlib.colors import to_rgb
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'Triton_Research/Pi5_Modular_V10'
OUT.mkdir(parents=True, exist_ok=True)
SOURCE = ROOT / 'Triton_Research/Pi5_Flat_Addon_V07/Retro Pi Case - Bottom (IO Pins).3mf'
COVER_STL = ROOT / 'TritonProject/Mechanical/TritonSTLs/Top Cover.stl'

# Key mechanical datums (mm, relative to Top Cover top face Z=0)
H_UNDERSIDE = 38.0                    # Clear underside below bridge deck
DECK_THICK = 5.0                      # Rigid crossbeam thickness (Z = 38..43)
Z_MATE = H_UNDERSIDE + DECK_THICK     # 43.0 mm flat mating plane between Part A & Part B
CASE_BACKING = 2.0                    # Added solid floor below original Retro case (Z = 43..45)
CASE_ORIG_Z0 = Z_MATE + CASE_BACKING  # 45.0 mm original Retro case floor datum
CASE_RIM_Z = CASE_ORIG_Z0 + 25.0      # 70.0 mm top rim of case

FEET = [[3.6, 4.0], [161.4, 4.0], [3.6, 45.0], [161.4, 45.0]]
M3_JOINTS = [[45.0, 4.0], [120.0, 4.0], [45.0, 45.0], [120.0, 45.0]]


def to_mesh(man):
    v = man.to_mesh()
    m = trimesh.Trimesh(
        vertices=np.array(v.vert_properties)[:, :3],
        faces=np.array(v.tri_verts),
        process=True,
    )
    m.fix_normals()
    return m


def box(lo, hi):
    lo, hi = np.asarray(lo, dtype=float), np.asarray(hi, dtype=float)
    m = trimesh.creation.box(extents=hi - lo)
    m.apply_translation((lo + hi) / 2.0)
    return m


def cylinder(x, y, z, h, r, sections=48):
    m = trimesh.creation.cylinder(radius=r, height=h, sections=sections)
    m.apply_translation([x, y, z + h / 2.0])
    return m


def hex_prism(x, y, z, h, across_flats=5.75):
    """Regular hexagon prism for recessed M3 hex nut trap."""
    r_circ = across_flats / math.sqrt(3.0)
    pts = [
        [x + r_circ * math.cos(math.radians(60 * k + 30)),
         y + r_circ * math.sin(math.radians(60 * k + 30))]
        for k in range(6)
    ]
    cs = mf.CrossSection([np.array(pts)])
    m = to_mesh(cs.extrude(h))
    m.apply_translation([0, 0, z])
    return m


def rect_cs(x0, y0, x1, y1):
    return mf.CrossSection([np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])])


def rounded_rect_cs(x0, y0, x1, y1, r, segs=36):
    r = min(r, (x1 - x0) / 2.0 - 0.05, (y1 - y0) / 2.0 - 0.05)
    return rect_cs(x0 + r, y0 + r, x1 - r, y1 - r).offset(r, circular_segments=segs)


def xz_extrude(cs, y0, width):
    """Extrude an XZ cross-section along +Y from y0 to y0+width."""
    m = to_mesh(cs.extrude(width))
    # Extrusion local (u, v, w) -> world (X=u, Y=y0+width-w, Z=v)
    T = np.array([
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 0.0, -1.0, y0 + width],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ])
    m.apply_transform(T)
    m.fix_normals()
    return m


def yz_extrude(cs, x0, thickness):
    """Extrude a YZ cross-section along +X from x0 to x0+thickness."""
    m = to_mesh(cs.extrude(thickness))
    # Extrusion local (u, v, w) -> world (X=x0+w, Y=u, Z=v)
    T = np.array([
        [0.0, 0.0, 1.0, x0],
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ])
    m.apply_transform(T)
    m.fix_normals()
    return m


# ==============================================================================
# PART A: MODULAR HIGH-CLEARANCE BRIDGE FRAME + CABLE PASS-THROUGH WALL
# ==============================================================================
# Build Left half XZ profile, fillet concave & convex junctions smoothly, then mirror to Right.
# Lower leg rises steeply near outer screw (X=14.0..21.5) up to Z=20 so inner span below Z=20
# remains wide open (X=21.5..143.5 = 122 mm clear tunnel) for LCD driver HDMI + USB plugs.
# Deck extends slightly past X=82.5 before filleting, then clips cleanly at X=82.6, Z=[0, 43]
# so left & right halves join smoothly with dead-flat top & bottom bed contact surfaces.
foot_l = rect_cs(-1.4, -2.0, 17.5, 3.5)
lower_leg_l = mf.CrossSection([np.array([
    [10.0, 2.5], [17.5, 2.5], [21.5, 20.0], [14.0, 20.0]
])])
upper_diag_l = mf.CrossSection([np.array([
    [14.0, 19.0], [21.5, 19.0], [42.0, Z_MATE + 2.0], [33.5, Z_MATE + 2.0]
])])
deck_l = rect_cs(33.5, H_UNDERSIDE, 86.0, Z_MATE + 2.0)

left_raw = mf.CrossSection.compose([foot_l, lower_leg_l, upper_diag_l, deck_l])
# R4 concave tangent blends at foot/leg/knee/deck junctions -> zero sharp stress corners
left_cs = left_raw.offset(4.0, circular_segments=64).offset(-4.0, circular_segments=64)
# R1.2 convex edge softening
left_cs = left_cs.offset(-1.2, circular_segments=40).offset(1.2, circular_segments=40)
# Trim flat at Z=0, Z=Z_MATE=43.0, and center seam X=82.6
left_cs = left_cs ^ rect_cs(-2.0, 0.0, 82.6, Z_MATE)
right_cs = left_cs.mirror((1, 0)).translate((165.0, 0.0))
arch_profile = mf.CrossSection.compose([left_cs, right_cs])

part_a_solids = []
for y_c in (4.0, 45.0):
    beam = xz_extrude(arch_profile, y_c - 5.0, 10.0)
    # Round the 4 outer XY foot corners with R2.5 plan mask
    mask = to_mesh(rounded_rect_cs(-1.4, y_c - 5.0, 166.4, y_c + 5.0, 2.5).extrude(Z_MATE + 2.0))
    mask.apply_translation([0, 0, -1.0])
    part_a_solids.append(trimesh.boolean.intersection([beam, mask], engine='manifold'))

# Left longitudinal tie-rail (X=34..39, Y=4..45, Z=38..43) for torsion rigidity
part_a_solids.append(box([34.0, 4.0, H_UNDERSIDE], [39.0, 45.0, Z_MATE]))

# Rounded 12x12 local M3 joint bosses around M3_JOINTS (Z=38..43)
for mx, my in M3_JOINTS:
    boss = to_mesh(rounded_rect_cs(mx - 6.0, my - 6.0, mx + 6.0, my + 6.0, 2.5).extrude(DECK_THICK))
    boss.apply_translation([0, 0, H_UNDERSIDE])
    part_a_solids.append(boss)

# Right-side (+X) Cable Pass-Through Wall ("vách nhỏ để dây đi xuống luồn qua được")
# X=[128..133], Y=[2..47], Z=[25.5..43.0]; rounded bottom R3, stadium slot Y=[10.5..38.5] x Z=[28.5..40.0] (28 x 11.5 mm, R3.5)
wall_outer = rounded_rect_cs(2.0, 25.5, 47.0, Z_MATE + 2.0, 3.0) ^ rect_cs(2.0, 25.5, 47.0, Z_MATE)
cable_slot = rounded_rect_cs(10.5, 28.5, 38.5, 40.0, 3.5)
cable_wall = yz_extrude(wall_outer - cable_slot, 128.0, 5.0)
part_a_solids.append(cable_wall)

part_a = trimesh.boolean.union(part_a_solids, engine='manifold')

# Subtract 4x Triton foot clearance holes (Ø2.4 mm)
triton_holes = [cylinder(x, y, -1.0, 7.0, 1.2) for x, y in FEET]
# Subtract 4x M3 through-holes (Ø3.3 mm) + underside recessed M3 hex nut traps (Z=37.5..40.6)
m3_holes_a = [cylinder(x, y, H_UNDERSIDE - 1.0, DECK_THICK + 2.0, 1.65) for x, y in M3_JOINTS]
m3_nut_traps = [hex_prism(x, y, H_UNDERSIDE - 0.5, 3.1, across_flats=5.75) for x, y in M3_JOINTS]

part_a = trimesh.boolean.difference([part_a] + triton_holes + m3_holes_a + m3_nut_traps, engine='manifold')
part_a.fix_normals()
part_a.remove_unreferenced_vertices()
assert part_a.is_watertight and len(part_a.split()) == 1, (part_a.is_watertight, len(part_a.split()))
assert np.allclose(part_a.bounds[:, 2], [0.0, Z_MATE], atol=0.01), part_a.bounds
print(f'Part A (Bridge Frame) OK: bounds={np.round(part_a.bounds,2).tolist()}, vol={part_a.volume:.1f} mm3', flush=True)


# ==============================================================================
# PART B: DETACHABLE RETRO PI 5 CASE BASE (+2mm WALLS & FLOOR, LONGITUDINAL, SD CUT, 4x M3 EARS)
# ==============================================================================
source = trimesh.load(SOURCE).to_geometry()
source.apply_translation(-source.bounds[0])
assert source.is_watertight

# Reinforce all 4 planar exterior walls outward by +2 mm (preserving inner cavity & standoffs)
strips = []
for axis in (0, 1):
    for side in ('min', 'max'):
        low = np.array([-1.0, -1.0, -0.5])
        high = source.bounds[1] + [1.0, 1.0, 0.5]
        boundary = source.bounds[0 if side == 'min' else 1, axis]
        if side == 'min':
            low[axis], high[axis], anchor = boundary - 0.1, boundary + 0.4, boundary + 0.4
        else:
            low[axis], high[axis], anchor = boundary - 0.4, boundary + 0.1, boundary - 0.4
        strip = trimesh.boolean.intersection([source, box(low, high)], engine='manifold')
        if strip is not None and len(strip.faces):
            strip.vertices[:, axis] = anchor + (strip.vertices[:, axis] - anchor) * 6.0
            strip.fix_normals()
            strips.append(strip)
reinforced = trimesh.boolean.union([source] + strips, engine='manifold')
assert reinforced.is_watertight

# Rotate -90° around Z into longitudinal world frame at Z_MATE = 43.0 mm:
# Source X [0..92.5] -> World Y [73.75..-18.75] (+2mm walls -> [-20.75..75.75])
# Source Y [0..61.0] -> World X [52.0..113.0]  (+2mm walls -> [50.0..115.0])
# Source Z [0..25.0] -> World Z [45.0..70.0]   (+2mm solid floor -> [43.0..45.0])
T_CASE = np.array([
    [0.0, 1.0, 0.0, 52.0],
    [-1.0, 0.0, 0.0, 73.75],
    [0.0, 0.0, 1.0, CASE_ORIG_Z0],
    [0.0, 0.0, 0.0, 1.0],
])


def place_src(m):
    c = m.copy()
    c.apply_transform(T_CASE)
    return c


case_world = place_src(reinforced)

# Solid reinforced underside floor (+2 mm, plus 0.7 mm upward fill of decorative underside relief)
case_floor = to_mesh(rounded_rect_cs(50.0, -20.75, 115.0, 75.75, 2.0).extrude(CASE_BACKING + 0.7))
case_floor.apply_translation([0, 0, Z_MATE])

# 4x Flush external M3 bolt-down mounting ears on Part B (Z = 43.0..47.5 mm)
# Keep front-right ear (120, 4) flat without gusset rib so it stays strictly below the +X port cutout floor (Z>=50).
ear_solids = []
EAR_H = 4.5
for mx, my in M3_JOINTS:
    if mx < 82.5:
        ear = to_mesh(rounded_rect_cs(mx - 6.0, my - 5.5, 52.5, my + 5.5, 3.0).extrude(EAR_H))
        ear.apply_translation([0, 0, Z_MATE])
        ear_solids.append(ear)
        gusset = xz_extrude(
            mf.CrossSection([np.array([[47.5, Z_MATE + EAR_H - 0.5], [51.0, Z_MATE + EAR_H - 0.5], [51.0, Z_MATE + EAR_H + 3.0]])]),
            my - 2.0, 4.0,
        )
        ear_solids.append(gusset)
    else:
        ear = to_mesh(rounded_rect_cs(112.5, my - 5.5, mx + 6.0, my + 5.5, 3.0).extrude(EAR_H))
        ear.apply_translation([0, 0, Z_MATE])
        ear_solids.append(ear)
        if not (mx == 120.0 and my == 4.0):
            gusset = xz_extrude(
                mf.CrossSection([np.array([[114.0, Z_MATE + EAR_H - 0.5], [117.5, Z_MATE + EAR_H - 0.5], [114.0, Z_MATE + EAR_H + 3.0]])]),
                my - 2.0, 4.0,
            )
            ear_solids.append(gusset)

part_b_raw = trimesh.boolean.union([case_world, case_floor] + ear_solids, engine='manifold')

# Subtract 4x M3 clearance holes (Ø3.4 mm) through Part B's mounting ears
m3_holes_b = [cylinder(x, y, Z_MATE - 1.0, EAR_H + 6.0, 1.7) for x, y in M3_JOINTS]

# microSD service cutout on -Y front end (24 x 11 x 10 mm rounded R2.5 opening through +2 mm floor/wall)
sd_cs = rounded_rect_cs(18.5, -3.0, 42.5, 9.0, 2.5)
sd_cutter = to_mesh(sd_cs.extrude(12.5))
sd_cutter.apply_transform(np.array([
    [0.0, 0.0, 1.0, 84.5],
    [1.0, 0.0, 0.0, 0.0],
    [0.0, 1.0, 0.0, 0.0],
    [0.0, 0.0, 0.0, 1.0],
]))
sd_world = place_src(sd_cutter)

part_b = trimesh.boolean.difference([part_b_raw, sd_world] + m3_holes_b, engine='manifold')
part_b.fix_normals()
part_b.remove_unreferenced_vertices()
assert part_b.is_watertight and len(part_b.split()) == 1, (part_b.is_watertight, len(part_b.split()))
assert np.allclose(part_b.bounds[:, 2], [Z_MATE, CASE_RIM_Z], atol=0.02), part_b.bounds
print(f'Part B (Pi 5 Case +2mm) OK: bounds={np.round(part_b.bounds,2).tolist()}, vol={part_b.volume:.1f} mm3', flush=True)


# ==============================================================================
# AUTOMATED ENGINEERING VERIFICATION CHECKS
# ==============================================================================
# 1. Zero collision / overlap between Part A and Part B (they kiss strictly at Z=Z_MATE=43.0)
ab_overlap = trimesh.boolean.intersection([part_a, part_b], engine='manifold')
ab_vol = 0.0 if ab_overlap is None or not len(ab_overlap.faces) else abs(ab_overlap.volume)
assert ab_vol < 0.01, f'Part A and Part B overlap: {ab_vol} mm3'

# 2. Zero intrusion into protected Pi 5 inner PCB cavity
keepout = place_src(box([2.5, 4.5, 2.6], [90.0, 56.5, 25.01]))
source_world = place_src(source)
added_b = trimesh.boolean.difference([part_b, source_world], engine='manifold')
intr = trimesh.boolean.intersection([added_b, keepout], engine='manifold')
intr_vol = 0.0 if intr is None or not len(intr.faces) else abs(intr.volume)
assert intr_vol < 0.005, f'Inner Pi 5 cavity intrusion: {intr_vol} mm3'

# 3. All 4 source PCB standoffs untouched by SD cutout
post_hits = []
for px, py in ((28.5, 6.0), (86.5, 6.0), (28.5, 55.0), (86.5, 55.0)):
    pbox = place_src(box([px - 3, py - 3, 0], [px + 3, py + 3, 10]))
    h = trimesh.boolean.intersection([sd_world, pbox], engine='manifold')
    post_hits.append(0.0 if h is None or not len(h.faces) else abs(h.volume))
assert max(post_hits) == 0.0, f'SD cut touched PCB post: {post_hits}'

# 4. SD cutout unblocked probe
sd_probe = place_src(box([84.6, 19.5, -1.8], [94.4, 41.5, 6.2]))
sd_hit = trimesh.boolean.intersection([part_b, sd_probe], engine='manifold')
sd_blocked = 0.0 if sd_hit is None or not len(sd_hit.faces) else abs(sd_hit.volume)
assert sd_blocked < 0.01, f'SD window blocked: {sd_blocked}'

# 5. All 4 Triton corner holes & 4 M3 mating holes completely clear
for x, y in FEET:
    h = trimesh.boolean.intersection([part_a, cylinder(x, y, -0.5, 5.0, 1.15)], engine='manifold')
    assert h is None or not len(h.faces) or abs(h.volume) < 0.01, f'Foot hole blocked at {(x,y)}'
for x, y in M3_JOINTS:
    ha = trimesh.boolean.intersection([part_a, cylinder(x, y, H_UNDERSIDE - 0.5, DECK_THICK + 1.0, 1.55)], engine='manifold')
    hb = trimesh.boolean.intersection([part_b, cylinder(x, y, Z_MATE - 0.5, EAR_H + 1.0, 1.6)], engine='manifold')
    assert ha is None or not len(ha.faces) or abs(ha.volume) < 0.01, f'Part A M3 hole blocked at {(x,y)}'
    assert hb is None or not len(hb.faces) or abs(hb.volume) < 0.01, f'Part B M3 hole blocked at {(x,y)}'

# 6. Simulated Right-Side LCD Driver HDMI + micro-USB Plug Keepout Envelope Check
hdmi_plug_keepout = box([112.0, 10.5, 4.0], [175.0, 39.5, 24.0])
driver_board_keepout = box([42.0, 8.0, 0.5], [122.0, 48.0, 22.0])
hdmi_hit = trimesh.boolean.intersection([part_a, hdmi_plug_keepout], engine='manifold')
drv_hit = trimesh.boolean.intersection([part_a, driver_board_keepout], engine='manifold')
hdmi_clash_vol = 0.0 if hdmi_hit is None or not len(hdmi_hit.faces) else abs(hdmi_hit.volume)
drv_clash_vol = 0.0 if drv_hit is None or not len(drv_hit.faces) else abs(drv_hit.volume)
assert hdmi_clash_vol < 0.01, f'HDMI plug keepout clash: {hdmi_clash_vol} mm3'
assert drv_clash_vol < 0.01, f'Driver board keepout clash: {drv_clash_vol} mm3'

# 7. Cable pass-through window unblocked probe (25 x 9 mm core inside 28 x 11.5 mm slot)
cable_probe = box([127.0, 12.0, 29.5], [134.0, 37.0, 38.5])
cable_hit = trimesh.boolean.intersection([part_a, cable_probe], engine='manifold')
cable_blocked = 0.0 if cable_hit is None or not len(cable_hit.faces) else abs(cable_hit.volume)
assert cable_blocked < 0.01, f'Cable pass-through blocked: {cable_blocked}'

print('ALL GEOMETRIC & CLEARANCE CHECKS PASSED!', flush=True)


# ==============================================================================
# EXPORT PRINT-READY STL & 3MF FILES + COLOR-CODED ASSEMBLY GLB
# ==============================================================================
part_a_print = part_a.copy()
part_a_print.apply_transform(trimesh.transformations.rotation_matrix(math.pi, [1, 0, 0], [82.5, 24.5, Z_MATE / 2.0]))
part_a_print.apply_translation([0, 0, -part_a_print.bounds[0, 2]])

part_b_print = part_b.copy()
part_b_print.apply_translation([0, 0, -part_b_print.bounds[0, 2]])

files_out = {}
for name, m in [
    ('V10_PartA_Bridge_Frame_ASSEMBLY', part_a),
    ('V10_PartA_Bridge_Frame_PRINT_UPSIDEDOWN', part_a_print),
    ('V10_PartB_Pi5_Case_Plus2mm_PRINT_FLAT', part_b_print),
]:
    m.export(OUT / f'{name}.stl')
    m.export(OUT / f'{name}.3mf')
    rt = trimesh.load(OUT / f'{name}.stl')
    assert rt.is_watertight and len(rt.split()) == 1
    files_out[name] = {
        'watertight': True,
        'bodies': 1,
        'bounds_mm': np.round(rt.bounds, 2).tolist(),
        'extents_mm': np.round(rt.extents, 2).tolist(),
        'volume_cm3': round(float(rt.volume) / 1000.0, 2),
    }

cover = trimesh.load_mesh(COVER_STL)
scene = trimesh.Scene()
c_ref = cover.copy(); c_ref.visual.face_colors = [148, 158, 168, 255]
a_ref = part_a.copy(); a_ref.apply_translation([0, 0, 5.0]); a_ref.visual.face_colors = [20, 152, 168, 255]
b_ref = part_b.copy(); b_ref.apply_translation([0, 0, 5.0]); b_ref.visual.face_colors = [32, 108, 186, 255]
h_ref = hdmi_plug_keepout.copy(); h_ref.apply_translation([0, 0, 5.0]); h_ref.visual.face_colors = [225, 92, 60, 110]
scene.add_geometry(c_ref, node_name='TRITON_TOP_COVER_EXISTING')
scene.add_geometry(a_ref, node_name='V10_PART_A_BRIDGE_FRAME')
scene.add_geometry(b_ref, node_name='V10_PART_B_PI5_CASE_PLUS2MM')
scene.add_geometry(h_ref, node_name='REF_HDMI_USB_PLUG_CLEARANCE_ZONE')
scene.export(OUT / 'V10_Full_Assembly_With_Cover.glb')

report = {
    'revision': 'V10 — Modular 2-Part Longitudinal Pi 5 Mount + High-Clearance HDMI Arch + Cable Wall',
    'units': 'mm',
    'datum': 'Z=0 is upper face of unchanged Triton Top Cover',
    'bridge_clear_underside_z_mm': H_UNDERSIDE,
    'mating_plane_z_mm': Z_MATE,
    'case_orig_floor_z_mm': CASE_ORIG_Z0,
    'case_top_rim_z_mm': CASE_RIM_Z,
    'lower_arch_inner_clear_x_mm': [21.5, 143.5],
    'right_hdmi_window_y_mm': [9.0, 40.0],
    'right_cable_wall_x_mm': [128.0, 133.0],
    'right_cable_slot_yz_mm': {'y': [10.5, 38.5], 'z': [28.5, 40.0], 'size_mm': [28.0, 11.5]},
    'microSD_window_mm': {'width': 24.0, 'height_from_case_bottom': 11.0, 'depth': 10.0, 'corner_r': 2.5},
    'triton_cover_holes_mm': FEET,
    'modular_m3_joint_centres_mm': M3_JOINTS,
    'fasteners_needed': [
        '4x M2/M2.5 (existing/longer Triton Top Cover corner screws)',
        '4x M3x8 mm pan/socket head screws (Part B -> Part A)',
        '4x M3 standard hex nuts (dropped into Part A underside hex traps)',
    ],
    'checks': {
        'partA_partB_overlap_mm3': ab_vol,
        'inner_cavity_intrusion_mm3': intr_vol,
        'sd_cut_post_hits_mm3': post_hits,
        'sd_window_blocked_mm3': sd_blocked,
        'hdmi_plug_keepout_clash_mm3': hdmi_clash_vol,
        'driver_board_keepout_clash_mm3': drv_clash_vol,
        'cable_slot_blocked_mm3': cable_blocked,
    },
    'exports': files_out,
}
(OUT / 'V10_dimensions_and_checks.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')


# ==============================================================================
# RENDER 3D EXPLODED / ASSEMBLED PREVIEW + DIMENSIONED ENGINEERING BLUEPRINT
# ==============================================================================
TEAL = '#1498a8'
BLUE = '#206cba'
DARK = '#1e3547'
GRAY = '#91a0ad'
CORAL = '#d95b38'
AMBER = '#b86d14'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9})


def simplify_for_plot(m, tol=0.12):
    man = mf.Manifold(mf.Mesh(
        vert_properties=np.array(m.vertices, dtype=np.float32),
        tri_verts=np.array(m.faces, dtype=np.uint32),
    ))
    return to_mesh(man.as_original().simplify(tol))


def draw_mesh(ax, m, color, shift=(0, 0, 0), alpha=1.0, simp=0.12):
    sm = simplify_for_plot(m, tol=simp) if len(m.faces) > 8000 else m
    light = np.array([-0.42, -0.58, 1.0])
    light /= np.linalg.norm(light)
    shade = 0.56 + 0.44 * np.maximum(0, sm.face_normals @ light)
    rgb = np.array(to_rgb(color))[None, :] * shade[:, None]
    rgba = np.column_stack([rgb, np.full(len(rgb), alpha)])
    ax.add_collection3d(Poly3DCollection(
        sm.triangles + np.array(shift),
        facecolors=rgba, edgecolor='none', linewidths=0, antialiaseds=False,
    ))


# --- Sheet 1: 3D Assembled + Exploded Modular Views ---
fig = plt.figure(figsize=(18, 11), facecolor='white')
gs = fig.add_gridspec(1, 2, left=0.03, right=0.97, top=0.86, bottom=0.10, wspace=0.05)

ax1 = fig.add_subplot(gs[0, 0], projection='3d')
draw_mesh(ax1, cover, GRAY, simp=0.08)
draw_mesh(ax1, part_a, TEAL, (0, 0, 5.0), simp=0.08)
draw_mesh(ax1, part_b, BLUE, (0, 0, 5.0), simp=0.14)
draw_mesh(ax1, hdmi_plug_keepout, CORAL, (0, 0, 5.0), alpha=0.28, simp=0.05)
ax1.view_init(26, -54)
ax1.set_proj_type('ortho')
ax1.set(xlim=(-10, 180), ylim=(-30, 82), zlim=(-2, 84))
ax1.set_box_aspect((190, 112, 86), zoom=1.18)
ax1.axis('off')
ax1.set_title('A / LẮP HOÀN CHỈNH (PHẢI: HẦM HDMI + VÁCH LUỒN DÂY)', loc='left', fontweight='bold', fontsize=11.5, color=DARK)
ax1.text2D(0.76, 0.14, 'Vùng cắm HDMI & nguồn Driver\n(hầm R4 rộng, không cấn)', transform=ax1.transAxes, color=CORAL, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#fff7f5', ec=CORAL, lw=0.8))
ax1.text2D(0.24, 0.14, 'Mặt trước (-Y):\nCửa microSD 24×11 mm + nút nguồn', transform=ax1.transAxes, color=AMBER, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#fffaf0', ec=AMBER, lw=0.8))

ax2 = fig.add_subplot(gs[0, 1], projection='3d')
draw_mesh(ax2, cover, GRAY, simp=0.08)
draw_mesh(ax2, part_a, TEAL, (0, 0, 5.0), simp=0.08)
draw_mesh(ax2, part_b, BLUE, (0, 0, 32.0), simp=0.14)
for mx, my in M3_JOINTS:
    ax2.plot([mx, mx], [my, my], [48.0, 75.0], ls='--', lw=1.2, color=AMBER)
ax2.view_init(28, -128)
ax2.set_proj_type('ortho')
ax2.set(xlim=(-10, 178), ylim=(-30, 82), zlim=(-2, 112))
ax2.set_box_aspect((188, 112, 114), zoom=1.15)
ax2.axis('off')
ax2.set_title('B / TÁCH 2 PHẦN RỜI — DỄ IN 3D & BẮT 4 VÍT M3×8', loc='left', fontweight='bold', fontsize=11.5, color=DARK)
ax2.text2D(0.50, 0.90, 'PHẦN B: Đế vỏ Pi 5 (+2mm, nằm dọc) — In phẳng đáy xuống bàn (0 support)', transform=ax2.transAxes, color=BLUE, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#f2f7fd', ec=BLUE, lw=0.8))
ax2.text2D(0.50, 0.08, 'PHẦN A: Khung chân cầu R4 + Vách luồn dây — Lật úp Z=43 xuống bàn in siêu sạch', transform=ax2.transAxes, color=TEAL, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#effbfc', ec=TEAL, lw=0.8))

fig.text(0.03, 0.94, 'TRITON V10 / BỘ GÁ PI 5 TÁCH 2 PHẦN — NẰM DỌC, HẦM HDMI RỘNG & VÁCH LUỒN DÂY', fontsize=17.5, fontweight='bold', color=DARK)
fig.text(0.03, 0.895, 'Tái sử dụng 4 lỗ nắp cũ • Không in lại vỏ kính Triton • Gầm 38 mm • Vách dẫn cáp bên phải • Lỗ microSD 24×11 mm • Bo chân R4', fontsize=10.5, color=TEAL)
fig.text(0.03, 0.045, 'Xám: Nắp Triton hiện tại (giữ nguyên)  •  Xanh ngọc: Phần A (Khung chân cầu)  •  Xanh dương: Phần B (Đế Retro Pi 5 +2 mm)  •  Đỏ mờ: Vùng bao đầu cắm HDMI + nguồn mạch màn hình', fontsize=9.5, color=DARK)
fig.savefig(OUT / 'V10_3D_exploded_and_assembled.png', dpi=165)
plt.close(fig)


# --- Sheet 2: Dimensioned 4-Panel Engineering Blueprint ---
def draw_dim(ax, p1, p2, text, offset=0.0, vertical=False, color=DARK):
    if vertical:
        x = p1[0] + offset
        ax.annotate('', (x, p1[1]), (x, p2[1]), arrowprops=dict(arrowstyle='<->', color=color, lw=0.85))
        ax.text(x + 1.8, (p1[1] + p2[1]) / 2.0, text, rotation=90, va='center', ha='left', fontsize=8, color=color, fontweight='bold')
    else:
        y = p1[1] + offset
        ax.annotate('', (p1[0], y), (p2[0], y), arrowprops=dict(arrowstyle='<->', color=color, lw=0.85))
        ax.text((p1[0] + p2[0]) / 2.0, y + 1.4, text, ha='center', va='bottom', fontsize=8, color=color, fontweight='bold')


fig = plt.figure(figsize=(18, 13.5), facecolor='white')
gs = fig.add_gridspec(2, 2, left=0.045, right=0.96, top=0.86, bottom=0.16, hspace=0.28, wspace=0.20)

# Panel 1: Front Elevation (XZ Slice)
ax = fig.add_subplot(gs[0, 0])
ax.set_aspect('equal')
ax.add_patch(Rectangle((0, -4), 165, 4, fc='#d9e0e6', ec=GRAY, lw=0.9))
sec_a = part_a.section(plane_origin=[0, 4.0, 0], plane_normal=[0, 1, 0])
if sec_a:
    for lp in sec_a.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color=TEAL, lw=1.6)
sec_b = part_b.section(plane_origin=[0, 4.0, 0], plane_normal=[0, 1, 0])
if sec_b:
    for lp in sec_b.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color=BLUE, lw=1.4)
ax.add_patch(Rectangle((42, 0.5), 80, 21.5, fc='#fff2e6', ec=AMBER, lw=0.9, ls='--'))
ax.add_patch(Rectangle((115, 4), 55, 20, fc='#fde8e1', ec=CORAL, lw=1.0, ls='--'))
ax.text(82, 11, 'Mạch LCD Driver\n(dưới gầm)', ha='center', va='center', fontsize=8, color=AMBER)
ax.text(142, 14, 'Đầu cắm HDMI\n& nguồn (+X)', ha='center', va='center', fontsize=7.5, color=CORAL, fontweight='bold')
ax.add_patch(Rectangle((128, 25.5), 5, 17.5, fc='#d7f3f6', ec=TEAL, lw=0.9))
ax.add_patch(Rectangle((128, 28.5), 5, 11.5, fc='white', ec=TEAL, lw=0.7, ls=':'))
ax.annotate('Vách luồn dây\n(khe 28×11,5)', xy=(133, 34), xytext=(143, 52), fontsize=7.8, color=TEAL, fontweight='bold',
            arrowprops=dict(arrowstyle='->', color=TEAL, lw=0.9))
ax.annotate('Mặt ghép phẳng Z=43\n4 vít M3×8 + tán chìm', xy=(120, 43), xytext=(126, 68), fontsize=7.8, color=BLUE, fontweight='bold',
            arrowprops=dict(arrowstyle='->', color=BLUE, lw=0.9))
draw_dim(ax, (172, 0), (172, 38), '38 gầm', vertical=True)
draw_dim(ax, (186, 0), (186, 70), '70 mép vỏ', vertical=True)
draw_dim(ax, (21.5, -10), (143.5, -10), '122 mm thông thoáng dưới Z=20 (không cấn HDMI)')
ax.set(xlim=(-12, 205), ylim=(-18, 82))
ax.axis('off')
ax.set_title('1 / MẶT ĐỨNG XZ — VÒM CHÂN BO R4 & HẦM CẮM HDMI', loc='left', fontweight='bold', fontsize=11, color=DARK)

# Panel 2: Top Plan View (XY)
ax = fig.add_subplot(gs[0, 1])
ax.set_aspect('equal')
sec_cov = cover.section(plane_origin=[0, 0, 3.0], plane_normal=[0, 0, 1])
if sec_cov:
    for lp in sec_cov.discrete:
        ax.plot(lp[:, 0], lp[:, 1], color=GRAY, lw=0.9)
for y0 in (-1.0, 40.0):
    ax.add_patch(FancyBboxPatch((-1.4, y0), 167.8, 10.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#e0f5f7', ec=TEAL, lw=1.0))
ax.add_patch(Rectangle((34, 4), 5, 41, fc='#e0f5f7', ec=TEAL, lw=0.9))
ax.add_patch(Rectangle((128, 4), 5, 41, fc='#bcebf0', ec=TEAL, lw=1.2))
ax.add_patch(Rectangle((115, 10.5), 55, 29, fc='#fde8e1', ec=CORAL, lw=0.9, ls='--'))
ax.text(146, 25, 'Cửa ra HDMI\n& nguồn\n(31 mm rộng)', ha='center', va='center', fontsize=7.5, color=CORAL, fontweight='bold')
ax.add_patch(FancyBboxPatch((50, -20.75), 65, 96.5, boxstyle='round,pad=0,rounding_size=2', fc='#e5f0fb', ec=BLUE, lw=1.4, alpha=0.88))
for mx, my in M3_JOINTS:
    ex = mx - 6 if mx < 82.5 else 115
    ax.add_patch(FancyBboxPatch((ex, my - 5.5), 11, 11, boxstyle='round,pad=0,rounding_size=2.5', fc='#cfe3f8', ec=BLUE, lw=1.0))
    ax.add_patch(Circle((mx, my), 1.7, fc='white', ec=BLUE, lw=1.0))
for fx, fy in FEET:
    ax.add_patch(Circle((fx, fy), 1.4, fc='white', ec=DARK, lw=1.0))
ax.add_patch(Rectangle((70.5, -20.75), 24, 10, fc='#fff2d6', ec=AMBER, lw=1.1))
ax.text(82.5, -15.75, 'SD 24×10', ha='center', va='center', fontsize=7.5, color=AMBER, fontweight='bold')
ax.text(82.5, 28, 'HỘP PI 5 NẰM DỌC\n65 × 96,5 mm\n(Cổng USB-C/mHDMI → +X)', ha='center', va='center', fontsize=8.2, color=BLUE, fontweight='bold')
draw_dim(ax, (3.6, 82), (161.4, 82), '157,8 — 4 lỗ nắp cũ giữ nguyên')
draw_dim(ax, (50, -29), (115, -29), '65 — rộng hộp')
draw_dim(ax, (20, -20.75), (20, 75.75), '96,5 — dài hộp', offset=-28, vertical=True)
ax.set(xlim=(-16, 178), ylim=(-36, 94))
ax.axis('off')
ax.set_title('2 / MẶT BẰNG XY — BỐ TRÍ DỌC, 4 TAI VÍT M3 & CỬA CÁP', loc='left', fontweight='bold', fontsize=11, color=DARK)

# Panel 3: Right Side Elevation (YZ)
ax = fig.add_subplot(gs[1, 0])
ax.set_aspect('equal')
ax.add_patch(Rectangle((0, -4), 55, 4, fc='#d9e0e6', ec=GRAY, lw=0.9))
sec_wall = part_a.section(plane_origin=[130.5, 0, 0], plane_normal=[1, 0, 0])
if sec_wall:
    for lp in sec_wall.discrete:
        ax.plot(lp[:, 1], lp[:, 2], color=TEAL, lw=1.8)
sec_b_r = part_b.section(plane_origin=[113.5, 0, 0], plane_normal=[1, 0, 0])
if sec_b_r:
    for lp in sec_b_r.discrete:
        ax.plot(lp[:, 1], lp[:, 2], color=BLUE, lw=1.2)
ax.add_patch(FancyBboxPatch((11, 5), 28, 16.5, boxstyle='round,pad=0,rounding_size=2', fc='#fde8e1', ec=CORAL, lw=1.0, ls='--'))
ax.text(25, 13.2, 'Đầu cắm HDMI + USB\ncủa mạch màn hình\n(Y=11..39, Z=5..22)', ha='center', va='center', fontsize=7.5, color=CORAL, fontweight='bold')
ax.annotate('', xy=(25, 22.5), xytext=(22, 52),
            arrowprops=dict(arrowstyle='->', color=AMBER, lw=2.0, connectionstyle='arc3,rad=-0.22'))
ax.annotate('Khe luồn dây\n28 × 11,5 mm', xy=(38.5, 34), xytext=(52, 34), fontsize=8, color=TEAL, fontweight='bold', va='center',
            arrowprops=dict(arrowstyle='->', color=TEAL, lw=0.9))
draw_dim(ax, (10.5, 23.2), (38.5, 23.2), '28', color=TEAL)
draw_dim(ax, (-16, 25.5), (-16, 43), 'Vách 17,5 (Z=25,5..43)', vertical=True, color=TEAL)
ax.set(xlim=(-32, 92), ylim=(-10, 78))
ax.axis('off')
ax.set_title('3 / NHÌN TỪ BÊN PHẢI (+X) — VÁCH LUỒN CÁP & ĐẦU CẮM HDMI', loc='left', fontweight='bold', fontsize=11, color=DARK)

# Panel 4: Front End View (-Y microSD)
ax = fig.add_subplot(gs[1, 1])
ax.set_aspect('equal')
sec_front = part_b.section(plane_origin=[0, -19.5, 0], plane_normal=[0, 1, 0])
if sec_front:
    for lp in sec_front.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color=BLUE, lw=1.5)
ax.add_patch(FancyBboxPatch((70.5, 43.0), 24.0, 11.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#fff3d6', ec=AMBER, lw=1.2))
ax.text(82.5, 48.5, 'Cửa microSD\n24 × 11 mm\n(bo R2,5)', ha='center', va='center', fontsize=8, color=AMBER, fontweight='bold')
draw_dim(ax, (70.5, 37.0), (94.5, 37.0), '24 — rộng khe ngón tay', color=AMBER)
draw_dim(ax, (50, 74), (115, 74), '65 — bao ngoài sau +2 mm mỗi vách', color=BLUE)
draw_dim(ax, (122, 43), (122, 70), '27 cao Part B', vertical=True, color=BLUE)
ax.text(82.5, 29, '• 4 trụ bắt bo Pi 5 giữ nguyên 100% (không bị cắt bởi cửa SD)\n• Khoét xuyên cả lớp đáy gia cường +2 mm để bấm/nhổ thẻ dễ dàng', ha='center', va='top', fontsize=8, color=DARK)
ax.set(xlim=(38, 134), ylim=(20, 82))
ax.axis('off')
ax.set_title('4 / ĐẦU TRƯỚC PART B (-Y) — KHOÉT LỖ THẺ NHỚ microSD', loc='left', fontweight='bold', fontsize=11, color=DARK)

fig.text(0.045, 0.945, 'BẢN VẼ KỸ THUẬT TRITON V10 — BỘ GÁ PI 5 RỜI 2 PHẦN (IN 3D DỄ LẮP)', fontsize=18.5, fontweight='bold', color=DARK)
fig.text(0.045, 0.90, 'Đơn vị: mm  •  Mốc Z=0 tại mặt trên Nắp Triton cũ  •  Kiểm tra va chạm CAD tự động: 0,00 mm³ giao cắt', fontsize=10.5, color=TEAL)
fig.text(0.045, 0.095, '• Phần A (Khung chân cầu): 4 lỗ Ø2,4 đúng tâm 157,8 × 41; chân bo R4/R2,5; vòm mở rộng 122 mm dưới Z=20 chống cấn đầu cắm HDMI; vách luồn dây bên +X có khe 28 × 11,5 mm.', fontsize=9.2, color=DARK)
fig.text(0.045, 0.068, '• Phần B (Đế vỏ Retro Pi 5 +2 mm): 65 × 96,5 × 27 mm nằm dọc; khoét cửa microSD 24 × 11 × 10 mm; 4 tai vít M3 ngoài thân (không khoan vào lòng mạch Pi 5).', fontsize=9.2, color=DARK)
fig.text(0.045, 0.041, '• Lắp ghép & In 3D: Dùng 4 vít M3×8 + 4 tán lục giác M3 chìm dưới dầm Phần A. In Phần A lật úp mặt Z=43 xuống bàn; in Phần B đặt phẳng đáy xuống bàn (0 support trong lòng).', fontsize=9.2, color=AMBER)
fig.savefig(OUT / 'V10_dimensioned_blueprint.png', dpi=165)
plt.close(fig)

print('V10 renders & exports complete ->', OUT, flush=True)
