"""V12: Corrected Left/Right Orientation Modular 2-Part Triton Pi 5 Mount + Real LCD Driver Assembly.

Right-hand-rule verified against Top Cover.stl, LCD Driver Mount.stl, and User Photo 3:
  1. True Top Cover coordinate orientation (Z=0 at Top Cover upper face, viewed top-down from +Z):
       - Y = 0 mm  (trapezoidal V-notch): REAR / FOREHEAD (Head Press, TOP of Photo 3)
       - Y = 55 mm (flat straight edge):  FRONT / LCD SCREEN (FPC ribbon exits +Y, BOTTOM of Photo 3)
       - +X = LEFT side in Photo 3 (closed empty wing held by user hand, corner screws at X=161.4)
       - -X = RIGHT side in Photo 3 (where LCD driver's HDMI plug & micro-USB plug exit over (3.6, 45.0))
  2. Correct fastener clearance:
       - Top Cover.stl 4 outer holes are Ø2.70 mm through with Ø5.23 mm counterbore (M2.5);
         Part A feet use Ø2.90 mm clearance holes.
  3. Collision-free reinforced asymmetric bridge (Part A):
       - +X (Photo-3 Left): full-length 3.5 mm base runner (X=151.0..166.4, Y=-1..50) linking both +X corner feet,
         paired with widened 14 mm twin R4-filleted arched legs (Y=-1..13 & Y=36..50) and 17 mm top rail.
       - -X (Photo-3 Right, HDMI exit side): flat 3.5 mm under-plug base runner (X=-1.4..14.0, Y=-1..50)
         linking both -X screws strictly BELOW the HDMI plug (Z>=7.4 mm), combined with a heavy 17 mm wide
         Rear arch leg (Y=-1..16) leaving the entire bay (Y=16..50, Z=3.5..41) wide open below the top rail.
  4. Flush-back Pi 5 Case (Part B, +2 mm walls & floor, +90 deg Z rotation, Y=0..96.5):
       - USB-C power + 2x micro-HDMI ports face -X (X=50, same side as LCD HDMI/USB bay).
       - Clean Front (+Y=96.5) microSD slot (13.7 x 7.6 mm open through bottom floor Z_print=0..7.6, R0.6 top corners,
         preserving the Power button circle & diagonal louvers cleanly).
       - 4x USB-A + LAN face Rear (Y=0.0 flush, zero overhang behind forehead pad).
       - 4 flush external M3 bolt-down ears (-X cable-side ears kept flat at Z=50.5 below Pi 5 ports;
         +X solid-wall ears reinforced with 3 mm gussets).
  5. Includes real LCD Driver Mount.stl (3-hole aligned) + tilted PCB / FPC / -X HDMI & micro-USB
     3D reference hardware in assembly GLB, 3D renders, photo-matched blueprint, and collision checks.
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
OUT = ROOT / 'Triton_Research/Pi5_Modular_V12'
OUT.mkdir(parents=True, exist_ok=True)
SOURCE = ROOT / 'Triton_Research/Pi5_Flat_Addon_V07/Retro Pi Case - Bottom (IO Pins).3mf'
COVER_STL = ROOT / 'TritonProject/Mechanical/TritonSTLs/Top Cover.stl'
DRIVER_MOUNT_STL = ROOT / 'TritonProject/Mechanical/TritonSTLs/LCD Driver Mount.stl'

# Datums (mm; Z=0 = upper face of unchanged Top Cover.stl)
H_UNDERSIDE = 41.0
DECK_THICK = 5.0
Z_MATE = H_UNDERSIDE + DECK_THICK        # 46.0 mm flat mating plane
CASE_BACKING = 2.0
CASE_ORIG_Z0 = Z_MATE + CASE_BACKING     # 48.0 mm original Retro case floor datum
CASE_RIM_Z = CASE_ORIG_Z0 + 25.0         # 73.0 mm top rim of case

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


def cylinder(x, y, z, h, r, axis='z', sections=48):
    m = trimesh.creation.cylinder(radius=r, height=h, sections=sections)
    if axis == 'x':
        m.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2.0, [0, 1, 0]))
        m.apply_translation([x + h / 2.0, y, z])
    else:
        m.apply_translation([x, y, z + h / 2.0])
    return m


def hex_prism(x, y, z, h, across_flats=5.75):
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
    m = to_mesh(cs.extrude(width))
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
    m = to_mesh(cs.extrude(thickness))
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
# REFERENCE EXISTING TRITON HARDWARE (TOP COVER + LCD DRIVER MOUNT + PCB + -X PLUGS)
# ==============================================================================
cover_raw = trimesh.load_mesh(COVER_STL)
cover_world = cover_raw.copy()
cover_world.apply_translation([0.0, 0.0, -5.0])  # Top surface at Z=0

dm_raw = trimesh.load_mesh(DRIVER_MOUNT_STL)
# Exact 3-hole registration onto Top Cover holes (76.18, 37.5), (103.18, 26.5), (103.18, 48.5)
T_DM = np.array([
    [-1.0, 0.0, 0.0, 114.68],
    [0.0, -1.0, 0.0, 71.75],
    [0.0, 0.0, 1.0, 15.0],   # in Z=0 datum (Cover bottom Z=-4, top Z=0)
    [0.0, 0.0, 0.0, 1.0],
])
dm_world = dm_raw.copy()
dm_world.apply_transform(T_DM)

# Build tilted LCD Driver PCB + FPC + -X HDMI plug + -X micro-USB plug in local mount frame
# Tilted top plate: z(y) = 18.8629 - 0.2534 * y -> slope angle tilt = -atan(0.2534)
tilt_rad = -math.atan(0.2534)
TAB_OFFSET = 3.5  # 3.5 mm corner standoff tabs seen in user photos
T_PCB = np.eye(4)
R_x = trimesh.transformations.rotation_matrix(tilt_rad, [1, 0, 0])
T_PCB[:3, :3] = R_x[:3, :3]
# Shift along normal by +TAB_OFFSET above tilted top plate at Y=0:
T_PCB[:3, 3] = [83.7, -TAB_OFFSET * math.sin(tilt_rad), 18.8629 + TAB_OFFSET * math.cos(tilt_rad)]


def to_pcb_world(m):
    c = m.copy()
    c.apply_transform(T_PCB)
    return c


ref_pcb = to_pcb_world(box([-33.0, 0.0, 0.0], [33.0, 64.0, 1.6]))
ref_fpc = to_pcb_world(box([-15.0, 62.0, 0.6], [15.0, 82.0, 1.1]))
# HDMI port shell + black cable plug + strain boot exiting -X (Photo-3 Right) over Y_local=40..56
ref_hdmi_parts = [
    box([-36.0, 40.5, 1.6], [-24.0, 55.5, 8.2]),           # HDMI receptacle
    box([-68.0, 39.5, -0.5], [-36.0, 56.5, 10.5]),         # Molded black HDMI plug body
    cylinder(-90.0, 48.0, 5.0, 22.0, 4.2, axis='x'),       # Strain relief + cable trunk
]
ref_hdmi = to_pcb_world(trimesh.util.concatenate(ref_hdmi_parts))
# Micro-USB power receptacle + black plug exiting -X right behind HDMI (Y_local=27..35)
ref_usb_parts = [
    box([-34.0, 27.5, 1.6], [-26.0, 35.5, 5.2]),
    box([-58.0, 26.5, -0.2], [-34.0, 36.5, 8.2]),
    cylinder(-80.0, 31.5, 4.0, 22.0, 3.0, axis='x'),
]
ref_usb = to_pcb_world(trimesh.util.concatenate(ref_usb_parts))

# Conservative hardware keepout envelope around HDMI + micro-USB plugs on -X (Photo-3 Right) side
hdmi_usb_keepout = box([-14.0, 23.0, 6.0], [53.0, 56.0, 28.0])


# ==============================================================================
# PART A: ASYMMETRIC HIGH-CLEARANCE BRIDGE FRAME + -X CABLE WALL (Ø2.9mm M2.5 HOLES)
# ==============================================================================
foot_l = rect_cs(-1.4, -2.0, 17.5, 3.5)
lower_leg_l = mf.CrossSection([np.array([
    [10.0, 2.5], [17.5, 2.5], [21.5, 22.0], [14.0, 22.0]
])])
upper_diag_l = mf.CrossSection([np.array([
    [14.0, 21.0], [21.5, 21.0], [42.0, Z_MATE + 2.0], [33.5, Z_MATE + 2.0]
])])
deck_l = rect_cs(33.5, H_UNDERSIDE, 86.0, Z_MATE + 2.0)

left_raw = mf.CrossSection.compose([foot_l, lower_leg_l, upper_diag_l, deck_l])
left_cs = left_raw.offset(4.0, circular_segments=64).offset(-4.0, circular_segments=64)
left_cs = left_cs.offset(-1.2, circular_segments=40).offset(1.2, circular_segments=40)
left_cs = left_cs ^ rect_cs(-2.0, 0.0, 82.6, Z_MATE)

# +X (Photo-3 Left) profile is full arch X=82.4..166.4
right_cs = left_cs.mirror((1, 0)).translate((165.0, 0.0))

part_a_solids = []

# 1. Rear crossbeam Y=-1..9 uses full symmetric arch (-X + +X)
rear_arch = mf.CrossSection.compose([left_cs, right_cs])
rear_beam = xz_extrude(rear_arch, -1.0, 10.0)
rear_mask = to_mesh(rounded_rect_cs(-1.4, -1.0, 166.4, 9.0, 2.5).extrude(Z_MATE + 2.0))
rear_mask.apply_translation([0, 0, -1.0])
part_a_solids.append(trimesh.boolean.intersection([rear_beam, rear_mask], engine='manifold'))

# Extra width on Rear -X (HDMI side) Arch Pillar (Y=6..16, strictly behind Y>=23 HDMI/USB keepout!)
rear_hdmi_extra = xz_extrude(left_cs ^ rect_cs(-2.0, 0.0, 49.0, Z_MATE), 6.0, 10.0)
rh_mask = to_mesh(rounded_rect_cs(-1.4, 6.0, 49.0, 16.0, 2.5).extrude(Z_MATE + 2.0))
rh_mask.apply_translation([0, 0, -1.0])
part_a_solids.append(trimesh.boolean.intersection([rear_hdmi_extra, rh_mask], engine='manifold'))

# Widen both +X (Photo-3 Left) Arch Legs from 10 mm to 14 mm (Y=-1..13 & Y=36..50) for symmetric stiffness
rear_plusx_extra = xz_extrude(right_cs ^ rect_cs(116.0, 0.0, 167.0, Z_MATE), 6.0, 7.0)
rpx_mask = to_mesh(rounded_rect_cs(116.0, 6.0, 166.4, 13.0, 2.5).extrude(Z_MATE + 2.0))
rpx_mask.apply_translation([0, 0, -1.0])
part_a_solids.append(trimesh.boolean.intersection([rear_plusx_extra, rpx_mask], engine='manifold'))

front_plusx_extra = xz_extrude(right_cs ^ rect_cs(116.0, 0.0, 167.0, Z_MATE), 36.0, 7.0)
fpx_mask = to_mesh(rounded_rect_cs(116.0, 36.0, 166.4, 43.0, 2.5).extrude(Z_MATE + 2.0))
fpx_mask.apply_translation([0, 0, -1.0])
part_a_solids.append(trimesh.boolean.intersection([front_plusx_extra, fpx_mask], engine='manifold'))

# Front crossbeam Y=40..50: full +X Arch (Photo-3 Left) + top beam spanning to X=32.0 (open bay X<32 for -X HDMI/USB!)
front_left_deck = rect_cs(32.0, H_UNDERSIDE, 82.6, Z_MATE)
front_cs = mf.CrossSection.compose([front_left_deck, right_cs])
front_beam = xz_extrude(front_cs, 40.0, 10.0)
front_mask = to_mesh(rounded_rect_cs(32.0, 40.0, 166.4, 50.0, 2.5).extrude(Z_MATE + 2.0))
front_mask.apply_translation([0, 0, -1.0])
part_a_solids.append(trimesh.boolean.intersection([front_beam, front_mask], engine='manifold'))

# 2. Full-length 3.5 mm Base Runners on BOTH sides (-X under HDMI plug & +X linking both right/left feet)
hdmi_runner = to_mesh(rounded_rect_cs(-1.4, -1.0, 14.0, 50.0, 2.5).extrude(3.5))
plus_x_runner = to_mesh(rounded_rect_cs(151.0, -1.0, 166.4, 50.0, 2.5).extrude(3.5))
part_a_solids.extend([hdmi_runner, plus_x_runner])

# 3. Symmetrical 17 mm Longitudinal Top Rails (-X & +X)
part_a_solids.append(box([116.0, -1.0, H_UNDERSIDE], [133.0, 50.0, Z_MATE]))
part_a_solids.append(box([32.0, -1.0, H_UNDERSIDE], [49.0, 50.0, Z_MATE]))

# Rounded 12x12 local M3 joint bosses at Z=41..46
for mx, my in M3_JOINTS:
    boss = to_mesh(rounded_rect_cs(mx - 6.0, my - 6.0, mx + 6.0, my + 6.0, 2.5).extrude(DECK_THICK))
    boss.apply_translation([0, 0, H_UNDERSIDE])
    part_a_solids.append(boss)

part_a = trimesh.boolean.union(part_a_solids, engine='manifold')

# Subtract 4x M2.5 Triton foot holes (Ø2.90 mm clearance -> r = 1.45 mm)
triton_holes = [cylinder(x, y, -1.0, 7.0, 1.45) for x, y in FEET]
# Subtract 4x M3 through-holes (Ø3.30 mm) + underside M3 hex nut traps (Z=40.5..43.6)
m3_holes_a = [cylinder(x, y, H_UNDERSIDE - 1.0, DECK_THICK + 2.0, 1.65) for x, y in M3_JOINTS]
m3_nut_traps = [hex_prism(x, y, H_UNDERSIDE - 0.5, 3.1, across_flats=5.75) for x, y in M3_JOINTS]

part_a = trimesh.boolean.difference([part_a] + triton_holes + m3_holes_a + m3_nut_traps, engine='manifold')
part_a.fix_normals()
part_a.remove_unreferenced_vertices()
assert part_a.is_watertight and len(part_a.split()) == 1, (part_a.is_watertight, len(part_a.split()))
assert np.allclose(part_a.bounds[:, 2], [0.0, Z_MATE], atol=0.01), part_a.bounds
print(f'Part A OK: bounds={np.round(part_a.bounds,2).tolist()}, vol={part_a.volume/1000:.2f} cm3', flush=True)


# ==============================================================================
# PART B: FLUSH-BACK LONGITUDINAL RETRO PI 5 CASE (+90° Z, +2mm WALLS & FLOOR, 4x M3 EARS)
# ==============================================================================
source = trimesh.load(SOURCE).to_geometry()
source.apply_translation(-source.bounds[0])
assert source.is_watertight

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

# Rotate +90 deg around Z and flush Rear Y=0.0 mm (ZERO overhang behind forehead pad!)
# Source X [-2.0..94.5] -> World Y [0.0..96.5]; Source Y [-2.0..63.0] -> World X [115.0..50.0]
# USB-C/micro-HDMI (+Y_src) faces -X (Photo-3 Right, above cable wall!); microSD/Power (+X_src) faces Front +Y=96.5
T_CASE = np.array([
    [0.0, -1.0, 0.0, 113.0],
    [1.0, 0.0, 0.0, 2.0],
    [0.0, 0.0, 1.0, CASE_ORIG_Z0],
    [0.0, 0.0, 0.0, 1.0],
])


def place_src(m):
    c = m.copy()
    c.apply_transform(T_CASE)
    return c


case_world = place_src(reinforced)
case_floor = to_mesh(rounded_rect_cs(50.0, 0.0, 115.0, 96.5, 2.0).extrude(CASE_BACKING + 0.7))
case_floor.apply_translation([0, 0, Z_MATE])

# 4x Flush external M3 ears (-X cable-side ears kept flat at Z=50.5 below ports; +X solid-wall ears get 3 mm gussets)
ear_solids = []
EAR_H = 4.5
for mx, my in M3_JOINTS:
    if mx < 82.5:
        ear = to_mesh(rounded_rect_cs(mx - 6.0, my - 5.5, 52.5, my + 5.5, 3.0).extrude(EAR_H))
        ear.apply_translation([0, 0, Z_MATE])
        ear_solids.append(ear)
    else:
        ear = to_mesh(rounded_rect_cs(112.5, my - 5.5, mx + 6.0, my + 5.5, 3.0).extrude(EAR_H))
        ear.apply_translation([0, 0, Z_MATE])
        ear_solids.append(ear)
        gusset = xz_extrude(
            mf.CrossSection([np.array([[114.0, Z_MATE + EAR_H - 0.5], [117.0, Z_MATE + EAR_H - 0.5], [114.0, Z_MATE + EAR_H + 3.0]])]),
            my - 2.0, 4.0,
        )
        ear_solids.append(gusset)

part_b_raw = trimesh.boolean.union([case_world, case_floor] + ear_solids, engine='manifold')
m3_holes_b = [cylinder(x, y, Z_MATE - 1.0, EAR_H + 6.0, 1.7) for x, y in M3_JOINTS]

# Clean Front (+Y=96.5) microSD slot (13.7 x 7.6 mm, cut through bottom floor Z_src=-3.0..5.6 -> Z_print=0.0..7.6, R0.6 top corners)
# Stays clear of Power button hole (Y=37.80..42.30) and diagonal cooling louvers (Z>=7.0)
sd_cs = rounded_rect_cs(23.6, -3.0, 37.3, 5.6, 0.6)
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
print(f'Part B OK: bounds={np.round(part_b.bounds,2).tolist()}, vol={part_b.volume/1000:.2f} cm3', flush=True)


# ==============================================================================
# AUTOMATED HARDWARE COLLISION & GEOMETRY CHECKS
# ==============================================================================
def vol_intersect(a, b):
    hit = trimesh.boolean.intersection([a, b], engine='manifold')
    return 0.0 if hit is None or not len(hit.faces) else abs(float(hit.volume))


ab_vol = vol_intersect(part_a, part_b)
assert ab_vol < 0.01, f'Part A / Part B overlap: {ab_vol}'

dm_clash = vol_intersect(part_a, dm_world)
pcb_clash = vol_intersect(part_a, ref_pcb)
hdmi_mesh_clash = vol_intersect(part_a, ref_hdmi)
usb_mesh_clash = vol_intersect(part_a, ref_usb)
keepout_clash = vol_intersect(part_a, hdmi_usb_keepout)
assert dm_clash < 0.01, f'Driver Mount STL clash: {dm_clash}'
assert pcb_clash < 0.01, f'Driver PCB clash: {pcb_clash}'
assert hdmi_mesh_clash < 0.01, f'HDMI plug mesh clash: {hdmi_mesh_clash}'
assert usb_mesh_clash < 0.01, f'Micro-USB plug mesh clash: {usb_mesh_clash}'
assert keepout_clash < 0.01, f'HDMI/USB keepout clash: {keepout_clash}'

keepout = place_src(box([2.5, 4.5, 2.6], [90.0, 56.5, 25.01]))
added_b = trimesh.boolean.difference([part_b, place_src(source)], engine='manifold')
intr_vol = vol_intersect(added_b, keepout)
assert intr_vol < 0.005, f'Inner Pi 5 cavity intrusion: {intr_vol}'

post_hits = [vol_intersect(sd_world, place_src(box([px - 3, py - 3, 0], [px + 3, py + 3, 10])))
             for px, py in ((28.5, 6.0), (86.5, 6.0), (28.5, 55.0), (86.5, 55.0))]
assert max(post_hits) == 0.0, f'SD cut touched PCB post: {post_hits}'

sd_blocked = vol_intersect(part_b, place_src(box([85.0, 24.4, -1.8], [94.4, 36.5, 4.9])))
assert sd_blocked < 0.01, f'SD cutout blocked: {sd_blocked}'
btn_bridge = vol_intersect(part_b, place_src(box([91.0, 37.4, 5.5], [94.3, 37.75, 9.5])))
assert btn_bridge > 0.5, f'Power button column damaged: {btn_bridge}'

open_bay_clash = vol_intersect(part_a, box([15.0, 17.0, 4.0], [49.0, 50.0, 40.5]))
assert open_bay_clash < 0.01, f'Open bay obstructed under Z=41 beam: {open_bay_clash}'

for x, y in FEET:
    assert vol_intersect(part_a, cylinder(x, y, -0.5, 5.0, 1.40)) < 0.01, f'Foot hole blocked at {(x,y)}'
for x, y in M3_JOINTS:
    assert vol_intersect(part_a, cylinder(x, y, H_UNDERSIDE - 0.5, DECK_THICK + 1.0, 1.55)) < 0.01
    assert vol_intersect(part_b, cylinder(x, y, Z_MATE - 0.5, EAR_H + 1.0, 1.60)) < 0.01

print('ALL V12 HARDWARE COLLISION & GEOMETRY CHECKS PASSED!', flush=True)


# ==============================================================================
# EXPORT STLS, 3MFS, FULL REFERENCE GLB & JSON
# ==============================================================================
part_a_print = part_a.copy()
part_a_print.apply_transform(trimesh.transformations.rotation_matrix(math.pi, [1, 0, 0], [82.5, 24.5, Z_MATE / 2.0]))
part_a_print.apply_translation([0, 0, -part_a_print.bounds[0, 2]])

part_b_print = part_b.copy()
part_b_print.apply_translation([0, 0, -part_b_print.bounds[0, 2]])

exports = {}
for name, m in [
    ('V12_PartA_Bridge_Frame_ASSEMBLY', part_a),
    ('V12_PartA_Bridge_Frame_PRINT_UPSIDEDOWN', part_a_print),
    ('V12_PartB_Pi5_Case_Plus2mm_PRINT_FLAT', part_b_print),
]:
    m.export(OUT / f'{name}.stl')
    m.export(OUT / f'{name}.3mf')
    rt = trimesh.load(OUT / f'{name}.stl')
    assert rt.is_watertight and len(rt.split()) == 1
    exports[name] = {
        'watertight': True,
        'bodies': 1,
        'bounds_mm': np.round(rt.bounds, 2).tolist(),
        'extents_mm': np.round(rt.extents, 2).tolist(),
        'volume_cm3': round(float(rt.volume) / 1000.0, 2),
    }

scene = trimesh.Scene()
for name, m, rgba in [
    ('TRITON_TOP_COVER', cover_world, [175, 182, 190, 255]),
    ('TRITON_LCD_DRIVER_MOUNT', dm_world, [215, 220, 226, 255]),
    ('REF_LCD_DRIVER_PCB', ref_pcb, [24, 52, 38, 255]),
    ('REF_LCD_FPC_RIBBON', ref_fpc, [225, 225, 220, 255]),
    ('REF_HDMI_PLUG_CABLE', ref_hdmi, [36, 38, 42, 255]),
    ('REF_MICRO_USB_POWER_PLUG', ref_usb, [48, 50, 56, 255]),
    ('V12_PART_A_BRIDGE_FRAME', part_a, [20, 152, 168, 255]),
    ('V12_PART_B_PI5_CASE_PLUS2MM', part_b, [32, 108, 186, 255]),
]:
    c = m.copy()
    c.visual.face_colors = rgba
    scene.add_geometry(c, node_name=name)
scene.export(OUT / 'V12_Full_Assembly_With_Driver_PCB.glb')

report = {
    'revision': 'V12 — Mirrored Left/Right Orientation (-X HDMI Side Matches Photo 3 Right)',
    'units': 'mm',
    'datum': 'Z=0 upper face of Top Cover.stl; Y=0 Rear/Forehead; Y=55 Front/LCD; +X Photo-3 Left; -X Photo-3 Right (HDMI/USB)',
    'bridge_clear_underside_z_mm': H_UNDERSIDE,
    'mating_plane_z_mm': Z_MATE,
    'case_orig_floor_z_mm': CASE_ORIG_Z0,
    'case_top_rim_z_mm': CASE_RIM_Z,
    'triton_foot_holes_mm': {'centres': FEET, 'diameter_mm': 2.90, 'screw': 'M2.5 (Top Cover Ø2.70 with Ø5.23 counterbore)'},
    'modular_m3_joints_mm': {'centres': M3_JOINTS, 'partB_hole_mm': 3.4, 'partA_hole_mm': 3.3, 'hex_trap_af_mm': 5.75},
    'hdmi_side_open_bay_y_mm': [16.0, 50.0],
    'hdmi_side_base_runner_x_mm': [-1.4, 14.0],
    'hdmi_side_base_runner_z_mm': [0.0, 3.5],
    'plus_x_base_runner_x_mm': [151.0, 166.4],
    'plus_x_base_runner_z_mm': [0.0, 3.5],
    'plus_x_leg_y_spans_mm': [[-1.0, 13.0], [36.0, 50.0]],
    'partB_world_bounds_mm': {'x': [50.0, 115.0], 'y': [0.0, 96.5], 'z': [46.0, 73.0]},
    'partB_rotation_deg': 90,
    'microSD_window_mm': {'location': 'Front +Y=96.5 (open through bottom floor)', 'x_world': [75.7, 89.4], 'width': 13.7, 'height_from_case_bottom': 7.6, 'depth': 10.0, 'top_corner_r': 0.6},
    'checks': {
        'partA_partB_overlap_mm3': ab_vol,
        'driver_mount_stl_clash_mm3': dm_clash,
        'driver_pcb_clash_mm3': pcb_clash,
        'hdmi_plug_mesh_clash_mm3': hdmi_mesh_clash,
        'usb_plug_mesh_clash_mm3': usb_mesh_clash,
        'hdmi_usb_keepout_clash_mm3': keepout_clash,
        'inner_cavity_intrusion_mm3': intr_vol,
        'sd_cut_post_hits_mm3': post_hits,
        'sd_window_blocked_mm3': sd_blocked,
        'power_button_separator_mm3': round(btn_bridge, 2),
        'hdmi_side_underbeam_open_clash_mm3': open_bay_clash,
    },
    'exports': exports,
}
(OUT / 'V12_dimensions_and_checks.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')


# ==============================================================================
# RENDER 3D ASSEMBLY + EXPLODED VIEW & PHOTO-MATCHED DIMENSIONED BLUEPRINT
# ==============================================================================
TEAL = '#1498a8'
BLUE = '#206cba'
DARK = '#1e3547'
GRAY = '#9ba7b3'
LGRAY = '#cfd6dd'
PCB_DARK = '#243a2e'
PLUG_BLK = '#2c3038'
CORAL = '#d95b38'
AMBER = '#b86d14'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9})


def simplify_plot(m, tol=0.12):
    man = mf.Manifold(mf.Mesh(
        vert_properties=np.array(m.vertices, dtype=np.float32),
        tri_verts=np.array(m.faces, dtype=np.uint32),
    ))
    return to_mesh(man.as_original().simplify(tol))


def draw_mesh(ax, m, color, shift=(0, 0, 0), alpha=1.0, simp=0.12):
    sm = simplify_plot(m, tol=tol) if (tol := simp) and len(m.faces) > 6000 else m
    light = np.array([0.42, -0.58, 1.0])
    light /= np.linalg.norm(light)
    shade = 0.55 + 0.45 * np.maximum(0, sm.face_normals @ light)
    rgb = np.array(to_rgb(color))[None, :] * shade[:, None]
    rgba = np.column_stack([rgb, np.full(len(rgb), alpha)])
    ax.add_collection3d(Poly3DCollection(
        sm.triangles + np.array(shift),
        facecolors=rgba, edgecolor='none', linewidths=0, antialiaseds=False,
    ))


# --- Sheet 1: 3D Assembly with Real Driver Mount + Tilted PCB + -X HDMI + Exploded View ---
fig = plt.figure(figsize=(18, 11), facecolor='white')
gs = fig.add_gridspec(1, 2, left=0.03, right=0.97, top=0.86, bottom=0.10, wspace=0.04)

# Panel A: Front-Right Isometric relative to Photo 3 (+Y, -X) showing HDMI plug passing cleanly through open -X bay!
ax1 = fig.add_subplot(gs[0, 0], projection='3d')
draw_mesh(ax1, cover_world, GRAY, simp=0.08)
draw_mesh(ax1, dm_world, LGRAY, simp=0.08)
draw_mesh(ax1, ref_pcb, PCB_DARK, simp=0.0)
draw_mesh(ax1, ref_fpc, '#e4e7eb', simp=0.0)
draw_mesh(ax1, ref_hdmi, PLUG_BLK, simp=0.0)
draw_mesh(ax1, ref_usb, '#454a54', simp=0.0)
draw_mesh(ax1, part_a, TEAL, simp=0.08)
draw_mesh(ax1, part_b, BLUE, simp=0.14)
ax1.view_init(28, 128)  # Camera at (+Y, -X): Photo-3 Front & HDMI-Right side!
ax1.set_proj_type('ortho')
ax1.set(xlim=(-20, 175), ylim=(-10, 105), zlim=(-5, 78))
ax1.set_box_aspect((195, 115, 83), zoom=1.18)
ax1.axis('off')
ax1.set_title('A / LẮP ĐỦ MẠCH DRIVER + ĐẦU CẮM HDMI BÊN -X (PHẢI ẢNH THẬT)', loc='left', fontweight='bold', fontsize=11.5, color=DARK)
ax1.text2D(0.75, 0.14, 'Đầu HDMI + nguồn thoát bên -X\ntrong khoang mở (Y=16..50)\nKHÔNG cấn chân cầu!', transform=ax1.transAxes,
           color=CORAL, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#fff7f5', ec=CORAL, lw=0.8))
ax1.text2D(0.24, 0.14, 'Phía trước (+Y):\nBẹ FPC & Khe SD 13,7×7,6 xuyên đáy', transform=ax1.transAxes,
           color=DARK, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#f5f7f9', ec=GRAY, lw=0.8))

# Panel B: Exploded Rear-HDMI Isometric (-Y, -X) showing Rear -X Pillar, Cable Wall, + M3 mounting
ax2 = fig.add_subplot(gs[0, 1], projection='3d')
draw_mesh(ax2, cover_world, GRAY, simp=0.08)
draw_mesh(ax2, dm_world, LGRAY, simp=0.08)
draw_mesh(ax2, ref_pcb, PCB_DARK, simp=0.0)
draw_mesh(ax2, ref_fpc, '#e4e7eb', simp=0.0)
draw_mesh(ax2, ref_hdmi, PLUG_BLK, simp=0.0)
draw_mesh(ax2, ref_usb, '#454a54', simp=0.0)
draw_mesh(ax2, part_a, TEAL, simp=0.08)
draw_mesh(ax2, part_b, BLUE, (0, 0, 28.0), simp=0.14)
for mx, my in M3_JOINTS:
    ax2.plot([mx, mx], [my, my], [45.0, 73.0], ls='--', lw=1.2, color=AMBER)
ax2.view_init(30, -132)  # Rear (-Y) & HDMI side (-X) showing Rear -X pillar + cable wall + Part B!
ax2.set_proj_type('ortho')
ax2.set(xlim=(-20, 175), ylim=(-10, 105), zlim=(-5, 105))
ax2.set_box_aspect((195, 115, 110), zoom=1.15)
ax2.axis('off')
ax2.set_title('B / TÁCH NỔ TỪ PHÍA SAU & BÊN DÂY (-X) — KHOANG MỞ HOÀN TOÀN', loc='left', fontweight='bold', fontsize=11.5, color=DARK)
ax2.text2D(0.50, 0.90, 'PHẦN B: Vỏ Pi 5 (+2mm, xoay +90°, USB-C/HDMI quay về -X cùng bên dây màn hình)', transform=ax2.transAxes,
           color=BLUE, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#f2f7fd', ec=BLUE, lw=0.8))
ax2.text2D(0.50, 0.08, 'PHẦN A: 2 bên đều có thanh nối chân 3,5 mm dài suốt Y=-1..50 + vòm gia cường • Khoang -X mở trống dưới Z=41', transform=ax2.transAxes,
           color=TEAL, fontsize=9, fontweight='bold', ha='center', bbox=dict(boxstyle='round,pad=0.3', fc='#effbfc', ec=TEAL, lw=0.8))

fig.text(0.03, 0.94, 'TRITON V12 / GIA CƯỜNG ĐỒNG BỘ CHÂN +X & MỞ TRỐNG BÊN DÂY -X DƯỚI DẦM Z=41 mm', fontsize=16.6, fontweight='bold', color=DARK)
fig.text(0.03, 0.895, 'Y=0: Phía Trán (chữ V) • Y=55: Mép Trước (FPC) • +X Trái ảnh: Thanh nối chân 3,5 mm + vòm rộng 14 mm • -X Phải ảnh: Khoang mở rộng Z=3,5..41 mm & Cổng Pi 5', fontsize=10.0, color=TEAL)
fig.text(0.03, 0.045, 'Xám: Nắp Triton & Gá Driver gốc • Đen: Mạch LCD Driver + Cáp HDMI/USB (-X) + Bẹ FPC • Ngọc: Phần A (Khung cầu né HDMI) • Xanh dương: Phần B (Vỏ Pi 5 +2 mm)', fontsize=9.5, color=DARK)
fig.savefig(OUT / 'V12_3D_assembly_and_exploded.png', dpi=165)
plt.close(fig)


# --- Sheet 2: Photo-Matched 4-Panel Dimensioned Engineering Blueprint ---
def draw_dim(ax, p1, p2, text, offset=0.0, vertical=False, color=DARK, text_dx=1.8, text_dy=1.4, ha='center'):
    if vertical:
        x = p1[0] + offset
        ax.annotate('', (x, p1[1]), (x, p2[1]), arrowprops=dict(arrowstyle='<->', color=color, lw=0.85))
        ax.text(x + text_dx, (p1[1] + p2[1]) / 2.0, text, rotation=90, va='center', ha=ha, fontsize=8, color=color, fontweight='bold')
    else:
        y = p1[1] + offset
        ax.annotate('', (p1[0], y), (p2[0], y), arrowprops=dict(arrowstyle='<->', color=color, lw=0.85))
        ax.text((p1[0] + p2[0]) / 2.0, y + text_dy, text, ha=ha, va='bottom', fontsize=8, color=color, fontweight='bold')


fig = plt.figure(figsize=(18, 13.5), facecolor='white')
gs = fig.add_gridspec(2, 2, left=0.045, right=0.96, top=0.86, bottom=0.16, hspace=0.28, wspace=0.20)

# Panel 1: XZ Elevation (+X on LEFT, -X HDMI on RIGHT matching Photo 3!)
ax = fig.add_subplot(gs[0, 0])
ax.set_aspect('equal')
ax.add_patch(Rectangle((0, -4), 165, 4, fc='#d9e0e6', ec=GRAY, lw=0.9))
sec_dm = dm_world.section(plane_origin=[0, 40.0, 0], plane_normal=[0, 1, 0])
if sec_dm:
    for lp in sec_dm.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color=LGRAY, lw=1.2)
sec_a_front = part_a.section(plane_origin=[0, 45.0, 0], plane_normal=[0, 1, 0])
if sec_a_front:
    for lp in sec_a_front.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color=TEAL, lw=1.8)
sec_a_rear = part_a.section(plane_origin=[0, 4.0, 0], plane_normal=[0, 1, 0])
if sec_a_rear:
    for lp in sec_a_rear.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color='#56b8c4', lw=1.0, ls='--')
sec_b_front = part_b.section(plane_origin=[0, 45.0, 0], plane_normal=[0, 1, 0])
if sec_b_front:
    for lp in sec_b_front.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color=BLUE, lw=1.4)
# PCB & -X HDMI plug profile exiting RIGHT (-X direction on Photo-3 matched inverted X!)
ax.add_patch(Rectangle((50.7, 9), 66, 13, fc='#e8f0ec', ec=PCB_DARK, lw=1.0, ls='--'))
ax.add_patch(Rectangle((-7.3, 10), 58, 12, fc='#fde8e1', ec=CORAL, lw=1.1, ls='--'))
ax.text(83.7, 15.5, 'Bo LCD Driver nghiêng\n(cao 9,6..23,5 + tab 3,5)', ha='center', va='center', fontsize=7.6, color=PCB_DARK, fontweight='bold')
ax.text(20.0, 16, 'Đầu HDMI + USB (-X)\nthoát trên thanh 3,5', ha='center', va='center', fontsize=7.6, color=CORAL, fontweight='bold')
ax.annotate('Dưới dầm Z=41 mm\nmở trống hoàn toàn', xy=(26, 36), xytext=(10, 54), fontsize=7.8, color=TEAL, fontweight='bold', ha='center',
            arrowprops=dict(arrowstyle='->', color=TEAL, lw=0.9))
draw_dim(ax, (-10, 0), (-10, 41), '41 gầm', vertical=True, text_dx=-2.0, ha='left')
draw_dim(ax, (-25, 0), (-25, 73), '73 mép vỏ', vertical=True, text_dx=-2.0, ha='left')
draw_dim(ax, (32, -11), (-1.4, -11), 'Khoang mở bên dây -X (chỉ thanh đáy 3,5 mm dưới HDMI)')
ax.set(xlim=(182, -46), ylim=(-18, 84))  # Invert X so +X=LEFT, -X(HDMI)=RIGHT matching Photo 3!
ax.axis('off')
ax.set_title('1 / MẶT ĐỨNG XZ (KHỚP TRÁI-PHẢI ẢNH THẬT: +X TRÁI • -X HDMI PHẢI)', loc='left', fontweight='bold', fontsize=11, color=DARK)

# Panel 2: Photo-Matched Top Plan View (Y=0 Forehead TOP, Y=55..96.5 Front/FPC BOTTOM, +X LEFT, -X HDMI RIGHT!)
ax = fig.add_subplot(gs[0, 1])
ax.set_aspect('equal')
sec_cov = cover_world.section(plane_origin=[0, 0, -1.5], plane_normal=[0, 0, 1])
if sec_cov:
    for lp in sec_cov.discrete:
        ax.plot(lp[:, 0], lp[:, 1], color=GRAY, lw=1.2)
# LCD Driver Mount & PCB silhouette matching User Photo 3
ax.add_patch(Rectangle((47.7, -2.2), 72, 71.5, fc='#eef1f4', ec=LGRAY, lw=0.9))
ax.add_patch(Rectangle((50.7, 2.0), 66, 61.0, fc='#e1ece6', ec=PCB_DARK, lw=1.0, ls=':'))
ax.add_patch(Rectangle((68.7, 63.0), 30, 18.0, fc='#f0f2f5', ec=GRAY, lw=0.9))
ax.text(83.7, 73.0, 'Bẹ FPC màn hình', ha='center', va='center', fontsize=7.5, color=DARK)
# -X HDMI & USB plugs exiting Photo-3 RIGHT (X < 50.7)
ax.add_patch(Rectangle((-4.0, 26.5), 55, 10, fc='#f4e6e3', ec='#666', lw=0.8, ls='--'))
ax.add_patch(Rectangle((-9.0, 39.5), 60, 15, fc='#fde8e1', ec=CORAL, lw=1.1, ls='--'))
ax.text(9.0, 60.5, 'HDMI cắm (-X)', ha='center', va='center', fontsize=7.5, color=CORAL, fontweight='bold')
ax.text(23.0, 31.5, 'USB nguồn', ha='center', va='center', fontsize=7.0, color='#555')
# Part A footprints: Rear beam, Rear -X pillar, widened +X legs, Front deck + +X arch, BOTH Base Runners
ax.add_patch(FancyBboxPatch((-1.4, -1.0), 167.8, 10.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#dcf3f6', ec=TEAL, lw=1.0, alpha=0.85))
ax.add_patch(FancyBboxPatch((-1.4, 6.0), 50.4, 10.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#cceef2', ec=TEAL, lw=1.0, alpha=0.85))
ax.add_patch(FancyBboxPatch((116.0, 6.0), 50.4, 7.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#cceef2', ec=TEAL, lw=1.0, alpha=0.85))
ax.add_patch(FancyBboxPatch((116.0, 36.0), 50.4, 7.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#cceef2', ec=TEAL, lw=1.0, alpha=0.85))
ax.add_patch(FancyBboxPatch((32.0, 40.0), 134.4, 10.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#dcf3f6', ec=TEAL, lw=1.0, alpha=0.85))
ax.add_patch(FancyBboxPatch((-1.4, -1.0), 15.4, 51.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#b2e5ec', ec=TEAL, lw=1.1, alpha=0.8))
ax.add_patch(FancyBboxPatch((151.0, -1.0), 15.4, 51.0, boxstyle='round,pad=0,rounding_size=2.5', fc='#b2e5ec', ec=TEAL, lw=1.1, alpha=0.8))
# Part B longitudinal box flushed at Y=0..96.5 + 4 ears
ax.add_patch(FancyBboxPatch((50, 0), 65, 96.5, boxstyle='round,pad=0,rounding_size=2', fc='#e5f0fb', ec=BLUE, lw=1.4, alpha=0.82))
for mx, my in M3_JOINTS:
    ex = mx - 6 if mx < 82.5 else 115
    ax.add_patch(FancyBboxPatch((ex, my - 5.5), 11, 11, boxstyle='round,pad=0,rounding_size=2.5', fc='#cfe3f8', ec=BLUE, lw=1.0))
    ax.add_patch(Circle((mx, my), 1.7, fc='white', ec=BLUE, lw=1.0))
for fx, fy in FEET:
    ax.add_patch(Circle((fx, fy), 1.45, fc='white', ec=DARK, lw=1.1))
ax.add_patch(Rectangle((75.7, 86.5), 13.7, 10, fc='#fff2d6', ec=AMBER, lw=1.1))
ax.text(82.5, 91.5, 'SD 13,7 (+Y)', ha='center', va='center', fontsize=6.9, color=AMBER, fontweight='bold')
ax.text(82.5, 32, 'HỘP PI 5 DỌC\n65 × 96,5 mm\n(USB-C/HDMI quay -X)', ha='center', va='center', fontsize=8, color=BLUE, fontweight='bold')
ax.text(82.5, -10, '▲ PHÍA TRÁN / HEAD PRESS (Y=0) ▲', ha='center', va='bottom', fontsize=8.5, color=DARK, fontweight='bold')
ax.text(82.5, 103, '▼ PHÍA TRƯỚC / MÀN HÌNH & BẸ FPC (Y=55) ▼', ha='center', va='top', fontsize=8.5, color=DARK, fontweight='bold')
ax.set(xlim=(184, -18), ylim=(109, -18))  # INVERT BOTH X & Y TO MATCH PHOTO 3 TOP-DOWN 1:1!
ax.axis('off')
ax.set_title('2 / MẶT BẰNG KHỚP 1:1 ẢNH THỰC TẾ (TRÁI +X KHÔNG VƯỚNG • PHẢI -X RA DÂY HDMI)', loc='left', fontweight='bold', fontsize=11, color=DARK)

# Panel 3: -X Cable Side (Photo-3 Right) View showing Rear Pillar (Y=-1..16) & Open Under-Beam Bay (Z=3.5..41)
ax = fig.add_subplot(gs[1, 0])
ax.set_aspect('equal')
ax.add_patch(Rectangle((0, -4), 55, 4, fc='#d9e0e6', ec=GRAY, lw=0.9))
sec_a_pillar = part_a.section(plane_origin=[7.0, 0, 0], plane_normal=[1, 0, 0])
if sec_a_pillar:
    for lp in sec_a_pillar.discrete:
        ax.plot(lp[:, 1], lp[:, 2], color='#68c4cf', lw=1.2, ls='--')
sec_rail = part_a.section(plane_origin=[34.5, 0, 0], plane_normal=[1, 0, 0])
if sec_rail:
    for lp in sec_rail.discrete:
        ax.plot(lp[:, 1], lp[:, 2], color=TEAL, lw=2.0)
sec_b_l = part_b.section(plane_origin=[51.5, 0, 0], plane_normal=[1, 0, 0])
if sec_b_l:
    for lp in sec_b_l.discrete:
        ax.plot(lp[:, 1], lp[:, 2], color=BLUE, lw=1.3)
# Tilted PCB + HDMI plug + micro-USB plug in YZ (-X) projection
ax.add_patch(FancyBboxPatch((39.5, 9), 15.5, 13, boxstyle='round,pad=0,rounding_size=2', fc='#fde8e1', ec=CORAL, lw=1.1, ls='--'))
ax.add_patch(FancyBboxPatch((26.5, 13), 10.5, 11, boxstyle='round,pad=0,rounding_size=1.5', fc='#f4e6e3', ec='#666', lw=0.9, ls='--'))
ax.text(47.2, 15.5, 'HDMI\n(trên 3,5mm)', ha='center', va='center', fontsize=6.4, color=CORAL, fontweight='bold')
ax.text(31.7, 18.5, 'USB', ha='center', va='center', fontsize=7.0, color='#444', fontweight='bold')
ax.annotate('', xy=(33, 25), xytext=(28, 53),
            arrowprops=dict(arrowstyle='->', color=AMBER, lw=2.0, connectionstyle='arc3,rad=0.22'))
ax.text(62, 33, 'Khoang -X mở trống\n(Z=3,5..41 mm)\nđủ rộng cắm rút tay', fontsize=8, color=TEAL, fontweight='bold', va='center')
draw_dim(ax, (-2, -8), (16, -8), 'Trụ sau 17', color='#4aa6b2')
draw_dim(ax, (16, -15), (50, -15), 'Khoang mở 34 cho HDMI/USB (-X)', color=CORAL)
ax.set(xlim=(-8, 108), ylim=(-21, 78))
ax.axis('off')
ax.set_title('3 / NHÌN BÊN DÂY -X (PHẢI ẢNH) — TRỤ SAU (Y≤16) & KHOANG MỞ DƯỚI DẦM Z=41', loc='left', fontweight='bold', fontsize=11, color=DARK)

# Panel 4: Front End (Y=95.3) View showing microSD window & +X/-X Ear symmetry (with inverted X matching Panel 1 & 2)
ax = fig.add_subplot(gs[1, 1])
ax.set_aspect('equal')
sec_front_sd = part_b.section(plane_origin=[0, 95.3, 0], plane_normal=[0, 1, 0])
if sec_front_sd:
    for lp in sec_front_sd.discrete:
        ax.plot(lp[:, 0], lp[:, 2], color=BLUE, lw=1.5)
ax.add_patch(FancyBboxPatch((75.7, 46.0), 13.7, 7.6, boxstyle='round,pad=0,rounding_size=0.6', fc='#fff3d6', ec=AMBER, lw=1.2))
ax.text(82.5, 49.8, 'SD 13,7×7,6\n(xuyên đáy)', ha='center', va='center', fontsize=6.9, color=AMBER, fontweight='bold')
draw_dim(ax, (75.7, 39.5), (89.4, 39.5), '13,7 — khe microSD hở đáy cho ngón tay (giữ lỗ nút nguồn)', color=AMBER)
draw_dim(ax, (50, 77), (115, 77), '65 — thân vỏ Pi 5 +2 mm', color=BLUE)
draw_dim(ax, (42, 46), (42, 73), '27 cao Part B', vertical=True, color=BLUE, text_dx=-2.0, ha='left')
ax.text(82.5, 31, '• Part B xoay +90°: USB-C/micro-HDMI quay về -X cùng bên dây HDMI; microSD quay ra Trước (+Y=96,5)\n• Khe SD 13,7×7,6 cắt thông suốt đáy cho tay móc thẻ; lỗ nút nguồn tròn & nan tản nhiệt nguyên vẹn', ha='center', va='top', fontsize=8, color=DARK)
ax.set(xlim=(142, 24), ylim=(20, 84))  # Invert X consistently (+X left, -X right)
ax.axis('off')
ax.set_title('4 / ĐẦU TRƯỚC PART B (+Y=96,5) — KHE microSD 13,7×7,6 HỞ ĐÁY & NÚT NGUỒN', loc='left', fontweight='bold', fontsize=11, color=DARK)

fig.text(0.045, 0.945, 'BẢN VẼ KỸ THUẬT TRITON V12 — GIA CƯỜNG CHÂN +X ĐỒNG ĐỀU & BÊN -X MỞ TRỐNG DƯỚI DẦM Z=41 mm', fontsize=17.2, fontweight='bold', color=DARK)
fig.text(0.045, 0.90, 'Đơn vị: mm • Kiểm tra va chạm thật với LCD Driver Mount.stl + Bo mạch nghiêng + Đầu cắm HDMI/USB (-X): 0,00 mm³ giao cắt', fontsize=10.2, color=TEAL)
fig.text(0.045, 0.095, '• Phần A (Khung cầu gia cường): 4 lỗ Ø2,90 mm (M2.5); cả 2 bên đều có thanh nối chân 3,5 mm dài suốt Y=-1..50; bên +X vòm rộng 14 mm & dầm 17 mm; bên -X mở trống Z=3,5..41 mm.', fontsize=9.1, color=DARK)
fig.text(0.045, 0.068, '• Phần B (Vỏ Pi 5 +2 mm): 65×96,5×27 mm xoay +90° đặt sát Y=0; cổng USB-C/micro-HDMI hướng -X; khe microSD 13,7×7,6 mm cắt thông đáy dễ lấy thẻ, lỗ nút nguồn & nan tản nhiệt nguyên vẹn.', fontsize=9.1, color=DARK)
fig.text(0.045, 0.041, '• In 3D & Lắp ráp: In V12_PartA_PRINT_UPSIDEDOWN (úp mặt Z=46) & V12_PartB_PRINT_FLAT (đặt đáy phẳng); ghép 4 vít M3×8 + 4 tán chìm M3; bắt xuống nắp kính bằng 4 vít M2.5.', fontsize=9.1, color=AMBER)
fig.savefig(OUT / 'V12_dimensioned_blueprint.png', dpi=165)
plt.close(fig)

print('V12 renders & exports complete ->', OUT, flush=True)
