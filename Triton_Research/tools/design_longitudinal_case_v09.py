"""V09: rotate supplied Retro case longitudinally, open SD access, round bridge.

All distances are mm. Z=0 is the existing Triton cover TOP. The source 3MF
and earlier revisions are read only. This is a fit-check prototype, not a
reconstructed full headset assembly.
"""
from pathlib import Path
import json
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
OUT = ROOT/'Triton_Research/Pi5_Longitudinal_Case_V09'
OUT.mkdir(exist_ok=True)
SOURCE = ROOT/'Triton_Research/Pi5_Flat_Addon_V07/Retro Pi Case - Bottom (IO Pins).3mf'
STEM = 'triton_longitudinal_case_H35_V09_FITCHECK'
H = 35.
FEET = [[3.6,4.], [161.4,4.], [3.6,45.], [161.4,45.]]

def mesh(man):
    v = man.to_mesh()
    return trimesh.Trimesh(vertices=np.array(v.vert_properties)[:,:3],
                           faces=np.array(v.tri_verts), process=True)

def box(lo, hi):
    lo, hi = np.array(lo), np.array(hi)
    m = trimesh.creation.box(extents=hi-lo)
    m.apply_translation((lo+hi)/2)
    return m

def cylinder(x,y,z,h,r):
    m = trimesh.creation.cylinder(radius=r,height=h,sections=64)
    m.apply_translation([x,y,z+h/2])
    return m

def rect(x0,y0,x1,y1):
    return mf.CrossSection([np.array([[x0,y0],[x1,y0],[x1,y1],[x0,y1]])])

def rounded_rect(x0,y0,x1,y1,r):
    return rect(x0+r,y0+r,x1-r,y1-r).offset(r,circular_segments=48)

def xz_extrude(cs, y0, width):
    m = mesh(cs.extrude(width))
    # Extrusion local (u,v,w) -> world (x,y,z) = (u,-w+y0+width,v).
    T = np.array([[1,0,0,0],[0,0,-1,y0+width],[0,1,0,0],[0,0,0,1.]])
    m.apply_transform(T)
    return m

source = trimesh.load(SOURCE).to_geometry()
source.apply_translation(-source.bounds[0])
assert source.is_watertight
# Preserve the inner case. Add 2 mm to its four planar outer-wall skins.
strips = []
for axis in (0,1):
    for side in ('min','max'):
        low = np.array([-1.,-1.,-.5])
        high = source.bounds[1]+[1,1,.5]
        boundary = source.bounds[0 if side=='min' else 1,axis]
        if side == 'min':
            low[axis],high[axis],anchor = boundary-.1,boundary+.4,boundary+.4
        else:
            low[axis],high[axis],anchor = boundary-.4,boundary+.1,boundary-.4
        strip = trimesh.boolean.intersection([source,box(low,high)],engine='manifold')
        if strip is not None and len(strip.faces):
            strip.vertices[:,axis] = anchor+(strip.vertices[:,axis]-anchor)*6
            strip.fix_normals()
            strips.append(strip)
reinforced = trimesh.boolean.union([source]+strips,engine='manifold')
print('Case walls reinforced',reinforced.extents,flush=True)

# -90 degrees around Z: the source +Y side opening faces assembly +X/right.
# Source vented +X end (with existing SD notch) faces assembly -Y/front.
T = np.array([[0,1,0,52.],[ -1,0,0,73.75],[0,0,1,37.],[0,0,0,1.]])
def placed(m):
    m = m.copy();m.apply_transform(T);return m
case = placed(reinforced)

# Keep the wide bridge OUTSIDE the narrow, rotated case. This avoids pulling
# the diagonals inward toward the existing driver solely because of rotation.
# G0 profile uses the original wide bridge top span 34.25..130.75.
foot_l = rect(-1.4,0,16,3)
leg_l = mf.CrossSection([np.array([[9,2],[16,2],[45,37],[34.25,37]])])
beam_l = rect(34.25,H,82.5,39)
left_raw = mf.CrossSection.compose([foot_l,leg_l,beam_l])
# Closing adds true R3 tangent blends at re-entrant foot/leg/beam junctions.
# Opening then rounds exposed XZ convex corners R1.2, within 3 mm feet.
left_cs = left_raw.offset(3,circular_segments=72).offset(-3,circular_segments=72)
left_cs = left_cs.offset(-1.2,circular_segments=48).offset(1.2,circular_segments=48)
right_cs = left_cs.mirror((1,0)).translate((165,0))
profiles = mf.CrossSection.compose([left_cs,right_cs])
support = []
for y in (4.,45.):
    beam = xz_extrude(profiles,y-5,10.)
    # R2 XY corner mask rounds the four outside foot corners as well.
    mask = mesh(rounded_rect(-1.4,y-5,166.4,y+5,2).extrude(65))
    support.append(trimesh.boolean.intersection([beam,mask],engine='manifold'))

# The original case floor starts at Z37. Added external backing starts at35;
# 0.7 mm overlap fills original underside lettering, as in V08.
back = mesh(rounded_rect(50,-20.75,115,75.75,2).extrude(2.7))
back.apply_translation([0,0,H]);support.append(back)
bridge = trimesh.boolean.union(support,engine='manifold')
holes = [cylinder(x,y,-1,6,1.2) for x,y in FEET]
bridge = trimesh.boolean.difference([bridge]+holes,engine='manifold')
uncut = trimesh.boolean.union([bridge,case],engine='manifold')
print('Longitudinal bridge joined',flush=True)

# Existing source notch is centred Y=30.5, width13.5 (23.75..37.25).
# Expand that SAME notch, rather than guessing another end of the case.
# Local-source cut: 22 wide, goes 10 mm inward from new outer end, and from
# below added backing to 8 mm above original case bottom. R2 cutter corners.
sd_cs = rounded_rect(19.5,-3.,41.5,8.,2.)  # coordinates here are (source Y,Z)
sd = mesh(sd_cs.extrude(12.))
# Local (u=Y,v=Z,w=X-84.5) -> source XYZ.
sd.apply_transform(np.array([[0,0,1,84.5],[1,0,0,0],[0,1,0,0],[0,0,0,1.]]))
sd_world = placed(sd)
solid = trimesh.boolean.difference([uncut,sd_world],engine='manifold')
solid.fix_normals();solid.remove_unreferenced_vertices()
assert solid.is_watertight and len(solid.split())==1
assert np.allclose(solid.bounds[:,2],[0,62],atol=.001)

# Check that the bridge/reinforcement adds no material into the transformed
# protected inner cavity. The service cut only REMOVES material there.
keepout = placed(box([2.5,4.5,2.6],[90,56.5,25.01]))
source_at = placed(source)
added = trimesh.boolean.difference([solid,source_at],engine='manifold')
intrusion = trimesh.boolean.intersection([added,keepout],engine='manifold')
intrusion_vol = 0 if intrusion is None or not len(intrusion.faces) else abs(intrusion.volume)
print('Cavity added volume:',intrusion_vol,
      'bounds:',None if intrusion is None or not len(intrusion.faces) else intrusion.bounds.tolist(),flush=True)
assert intrusion_vol < .002,intrusion_vol  # float32 Boolean tolerance: 0.002 mm3
# Retain the four source PCB posts; service cut must not remove any of them.
posts = [placed(box([x-3,y-3,0],[x+3,y+3,10]))
         for x,y in ((28.5,6),(86.5,6),(28.5,55),(86.5,55))]
post_cut = []
for p in posts:
    hit = trimesh.boolean.intersection([sd_world,p],engine='manifold')
    post_cut.append(0 if hit is None or not len(hit.faces) else abs(hit.volume))
assert max(post_cut)==0
# Test full SD opening via nonzero-volume probe set inside the cutter.
sd_probe = placed(box([84.6,20.,-1.9],[94.4,41.,5.5]))
hit = trimesh.boolean.intersection([solid,sd_probe],engine='manifold')
sd_blocked = 0 if hit is None or not len(hit.faces) else abs(hit.volume)
assert sd_blocked<.001
for x,y in FEET:
    probe = cylinder(x,y,-.5,4,1.15)
    hit = trimesh.boolean.intersection([solid,probe],engine='manifold')
    assert hit is None or not len(hit.faces) or abs(hit.volume)<.001

solid.export(OUT/(STEM+'.stl'))
solid.export(OUT/(STEM+'.3mf'))
cover = trimesh.load_mesh(ROOT/'TritonProject/Mechanical/TritonSTLs/Top Cover.stl')
scene = trimesh.Scene()
old = cover.copy();old.visual.face_colors=[149,159,169,255]
scene.add_geometry(old,node_name='UNCHANGED_TRITON_TOP_COVER_REFERENCE')
new = solid.copy();new.apply_translation([0,0,5]);new.visual.face_colors=[28,139,184,255]
scene.add_geometry(new,node_name='V09_LONGITUDINAL_CASE_FITCHECK')
scene.export(OUT/'V09_case_and_cover_assembly.glb')
# Export/reimport checks for the actual files delivered.
roundtrip = {}
for ext in ('stl','3mf'):
    m = trimesh.load(OUT/(STEM+'.'+ext))
    if isinstance(m,trimesh.Scene):m=m.to_geometry()
    roundtrip[ext] = {'watertight':bool(m.is_watertight),'bodies':len(m.split()),
                      'bounds_mm':m.bounds.tolist(),'volume_mm3':float(m.volume)}
    assert m.is_watertight and len(m.split())==1
    assert np.allclose(m.bounds,solid.bounds,atol=.001)

data = {
 'revision':'V09 longitudinal / microSD service opening / rounded bridge',
 'units':'mm','source_3mf':str(SOURCE),'source_case_mm':source.extents.tolist(),
 'source_to_addon_transform':T.tolist(),'rotation_z_deg':-90,
 'cover_datum':'Z0 = old top-cover upper face; add +5Z for original-cover STL assembly',
 'case_outer_xy_mm':[65,96.5],'case_xy_bounds_mm':[[50,-20.75],[115,75.75]],
 'fore_aft_overhang_from_cover_0_to_55_mm':[20.75,20.75],
 'case_bottom_backing_underside_z_mm':35,'original_case_bottom_z_mm':37,
 'case_rim_z_mm':62,'external_wall_addition_mm':2,'external_bottom_backing_mm':2,
 'underside_relief_fill_depth_mm':.7,'crossbeam_height_range_mm':[35,39],
 'crossbeam_outer_span_x_mm':[34.25,130.75],'crossbeam_width_y_mm':10,
 'foot_original_nominal_size_mm':[17.4,10,3],
 'foot_xy_outer_radius_mm':2,'bridge_xz_convex_radius_mm':1.2,
 'bridge_xz_concave_blend_radius_mm':3,
 'triton_foot_hole_centres_mm':FEET,'foot_holes_diameter_mm':2.4,
 'microSD_original_notch_source_y_mm':[23.75,37.25],
 'microSD_new_opening_width_mm':22,'microSD_height_from_new_underside_mm':10,
 'microSD_nominal_depth_from_new_outer_end_mm':10,
 'microSD_cutter_corner_radius_mm':2,
 'microSD_position_world_mm':{'centre_x':82.5,'front_end_y':-20.75,'top_z':45},
 'SD_opening_unblocked_probe_mm3':float(sd_blocked),'SD_cut_intersection_post_envelopes_mm3':post_cut,
 'protected_inner_cavity_added_volume_mm3':float(intrusion_vol),
 'protected_inner_cavity_float32_tolerance_mm3':.002,
 'watertight':bool(solid.is_watertight),'connected_bodies':len(solid.split()),
 'bounds_mm':solid.bounds.tolist(),'volume_mm3':float(solid.volume),'export_roundtrip':roundtrip,
 'limits':[
  'The service window expands the existing source SD notch. Actual Pi5 card/socket alignment and finger reach require physical fit check.',
  'The existing source case side I/O and cooler clearance are not fully validated for Pi5. The side opening faces +X/right.',
  '35mm is underside of backing/crossbeams, not a guaranteed 35mm empty cuboid: diagonal legs remain in the peripheral area.',
  'Actual LCD-driver/HDMI/power cable envelope and complete headset assembly transforms are not measured.',
  'Case projects 20.75mm beyond each Y end of the old cover: verify LCD tray, head press and straps.',
  'Foot holes are clearance2.4; thread and fastener length into existing headset not certified.',
  'Reinforcement follows planar outer skins; existing case geometry is retained except widened SD window and filled underside relief.'
 ]}
(OUT/'V09_dimensions_and_checks.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print('CAD checks passed; rendering actual mesh',flush=True)

BLUE='#1687b7';DARK='#233d50';GRAY='#8b99a6';AMBER='#996019'
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9})
def display_mesh(m):
    man = mf.Manifold(mf.Mesh(vert_properties=np.array(m.vertices,dtype=np.float32),
                              tri_verts=np.array(m.faces,dtype=np.uint32)))
    return mesh(man.as_original().simplify(.07))
def surface(ax,m,color,shift=(0,0,0)):
    m=display_mesh(m)
    v,f=trimesh.remesh.subdivide_to_size(m.vertices,m.faces,max_edge=8,max_iter=7)
    m=trimesh.Trimesh(vertices=v,faces=f,process=False)
    light=np.array([-.4,-.6,1.]);light/=np.linalg.norm(light)
    shade=.6+.4*np.maximum(0,m.face_normals@light)
    ax.add_collection3d(Poly3DCollection(m.triangles+np.array(shift),
        facecolors=np.array(to_rgb(color))[None,:]*shade[:,None],edgecolor='none',
        linewidths=0,antialiaseds=False))
def iso(ax,azim=-65):
    surface(ax,cover,GRAY);surface(ax,solid,BLUE,(0,0,5))
    ax.view_init(32,azim);ax.set_proj_type('ortho')
    ax.set(xlim=(-8,174),ylim=(-29,84),zlim=(-4,77))
    ax.set_box_aspect((182,113,81),zoom=1.1);ax.axis('off')
def dim(ax,a,b,label,vertical=False):
    ax.annotate('',a,b,arrowprops=dict(arrowstyle='<->',color=DARK,lw=.75))
    if vertical:ax.text(a[0]-1.5,(a[1]+b[1])/2,label,va='center',ha='right',rotation=90,fontsize=8,color=DARK)
    else:ax.text((a[0]+b[0])/2,a[1]+1.2,label,ha='center',fontsize=8,color=DARK)
def section(ax,m,origin,normal,axes=(0,1),color=BLUE,lw=.8):
    s=m.section(plane_origin=origin,plane_normal=normal)
    if s is not None:
        for loop in s.discrete:ax.plot(loop[:,axes[0]],loop[:,axes[1]],color=color,lw=lw)
def title(ax,s):ax.set_title(s,loc='left',fontsize=11,fontweight='bold',color=DARK,pad=12)

fig=plt.figure(figsize=(18,14),facecolor='white')
gs=fig.add_gridspec(2,2,left=.04,right=.96,top=.855,bottom=.205,hspace=.28,wspace=.22)
ax=fig.add_subplot(gs[0,0],projection='3d');iso(ax,-65)
title(ax,'A / CAD THỰC — HỘP CHẠY DỌC, KHUNG BẮC NGANG')
ax.text(82.5,-24,49,'Cửa microSD',color=AMBER,fontsize=9,ha='center')
ax=fig.add_subplot(gs[0,1]);ax.set_aspect('equal')
ax.add_patch(Rectangle((0,0),165,55,fc='#f0f3f5',ec=GRAY,lw=.8))
for y in (4,45):
    ax.add_patch(FancyBboxPatch((-1.4,y-5),167.8,10,boxstyle='round,pad=0,rounding_size=2',fc='#d8e9f1',ec=BLUE,lw=.6))
ax.add_patch(FancyBboxPatch((50,-20.75),65,96.5,boxstyle='round,pad=0,rounding_size=2',fc='white',ec=BLUE,lw=1.2))
section(ax,solid,[0,0,50],[0,0,1])
for x,y in FEET:ax.add_patch(Circle((x,y),1.2,fill=False,ec=DARK,lw=.8))
ax.add_patch(Rectangle((71.5,-20.75),22,10,fc='#fff0cf',ec=AMBER,lw=.9))
dim(ax,(50,84),(115,84),'65 — ngang hộp')
dim(ax,(123,-20.75),(123,75.75),'96,5 — dọc hộp',True)
dim(ax,(3.6,-34),(161.4,-34),'157,8 — tâm lỗ chân')
ax.annotate('Cửa bên hướng phải\nHDMI / nguồn: thử lắp',xy=(115,28),xytext=(133,44),
            fontsize=8,color=AMBER,arrowprops=dict(arrowstyle='->',color=AMBER))
ax.text(82.5,-24,'microSD / phía trước',ha='center',va='top',fontsize=8,color=AMBER)
ax.text(28,65,'Nắp cũ\n165 × 55',ha='center',fontsize=8,color=GRAY)
ax.set(xlim=(-10,190),ylim=(-43,96));ax.axis('off');title(ax,'B / NHÌN TỪ TRÊN — XOAY 90° TRONG MẶT PHẲNG')
ax=fig.add_subplot(gs[1,0]);ax.set_aspect('equal')
ax.add_patch(Rectangle((0,-4),165,4,fc=GRAY,ec='none'))
section(ax,solid,[0,4,0],[0,1,0],axes=(0,2),lw=1.)
ax.plot([50,115],[35,35],color=AMBER,lw=1.2)
dim(ax,(174,0),(174,35),'35 — dưới đáy mới',True)
dim(ax,(190,0),(190,62),'62 — mép trên vỏ',True)
ax.annotate('Nối lõm bo R3\nGóc biên XZ: R1,2',xy=(13,3),xytext=(0,48),
            fontsize=8,color=DARK,arrowprops=dict(arrowstyle='-',color=DARK))
ax.annotate('2 dầm ngang: dày 4 / rộng 10',xy=(124,37),xytext=(86,71),
            fontsize=8,color=DARK,arrowprops=dict(arrowstyle='-',color=DARK))
ax.text(82.5,11,'Driver bên dưới: đo cả đầu cắm + dây\nThanh chéo nằm ở vùng hai bên',ha='center',fontsize=8,color=AMBER)
ax.text(2,-10,'Bàn chân 17,4 × 10 × 3 • bo R2 theo mặt bằng • 4 lỗ Ø2,4',fontsize=8,color=DARK)
ax.set(xlim=(-10,200),ylim=(-16,79));ax.axis('off');title(ax,'C / MẶT CẮT QUA HÀNG CHÂN — CAO ĐỘ Z TỪ NẮP CŨ')
ax=fig.add_subplot(gs[1,1]);ax.set_aspect('equal')
section(ax,solid,[0,-19.75,0],[0,1,0],axes=(0,2),lw=.9)
ax.add_patch(FancyBboxPatch((71.5,34),22,11,boxstyle='round,pad=0,rounding_size=2',
                          fc='#fff0cf',ec=AMBER,lw=.8,zorder=0))
dim(ax,(71.5,29),(93.5,29),'22 — rộng cửa thao tác')
dim(ax,(122,35),(122,45),'10 — từ gầm mới',True)
ax.annotate('Khoét xuyên đáy thêm 2 mm\nvà đúng đầu có khe SD gốc',xy=(82.5,37),xytext=(41,15),
            fontsize=8,color=AMBER,arrowprops=dict(arrowstyle='->',color=AMBER))
ax.text(82.5,68,'Sâu vào 10 mm từ mép ngoài • bo cửa R2\nGiữ nguyên 4 trụ bắt bo trong file nguồn',ha='center',fontsize=9,color=DARK)
ax.set(xlim=(38,128),ylim=(7,76));ax.axis('off');title(ax,'D / CỬA microSD — NHÌN TỪ ĐẦU HỘP')
fig.text(.04,.955,'TRITON V09 / HỘP PI DỌC + CHÂN BO + CỬA microSD',fontsize=20,fontweight='bold',color=DARK)
fig.text(.04,.911,'Dựng từ 3MF đã cung cấp • Bốn lỗ nắp cũ giữ nguyên • Thành ngoài +2 mm, đáy ngoài +2 mm • Đơn vị: mm',fontsize=10,color=BLUE)
fig.text(.04,.16,'Bao hộp 65 × 96,5; gầm 35; mép vỏ Z62. Bốn tâm chân: (3,6;4), (161,4;4), (3,6;45), (161,4;45).',fontsize=10,color=DARK)
fig.text(.04,.131,'Cửa SD mở rộng khe gốc 13,5 → 22; xuyên cả lớp đáy mới. Kiểm tra CAD: 1 khối kín; cửa/lỗ không bị bịt; không cắt trụ.',fontsize=9,color=DARK)
fig.text(.04,.102,'Hộp nhô 20,75 mm ở mỗi đầu nắp; chưa đối chiếu lắp toàn headset. 35 mm là cao gầm đáy, không phải toàn vùng dưới khung trống.',fontsize=9,color=AMBER)
fig.text(.04,.073,'MẪU THỬ LẮP: cần thử với Pi 5 thật để xác nhận khe thẻ, đầu cắm và tản nhiệt; vị trí cửa bên kế thừa mẫu Retro.',fontsize=9,color=AMBER)
fig.text(.04,.044,'Gá chân M2/Ø2,4 chỉ là lỗ thoáng; chiều dài vít và ren trong bộ kính phải đối chiếu thực tế. Không dùng số đo từ ảnh phối cảnh.',fontsize=9,color=AMBER)
fig.savefig(OUT/'V09_dimensioned_design.png',dpi=165)
fig.savefig(OUT/'V09_dimensioned_design.svg');plt.close(fig)

fig=plt.figure(figsize=(15,9),facecolor='white')
for i,azim in enumerate((-65,120),1):
    ax=fig.add_subplot(1,2,i,projection='3d');iso(ax,azim)
    ax.set_box_aspect((182,113,81),zoom=1.25)
    title(ax,'Đầu có cửa microSD' if i==1 else 'Mặt sau / cửa bên')
fig.suptitle('V09 / XOAY HỘP DỌC KÍNH — BỐN CHÂN GIỮ NGUYÊN',fontsize=17,fontweight='bold',color=DARK,y=.96)
fig.text(.5,.89,'Hộp 65 × 96,5 • Gầm 35 • Thành và đáy ngoài +2 • Chân R2 / nối lõm R3 • Cửa SD 22 × 10',ha='center',fontsize=10,color=BLUE)
fig.text(.5,.09,'Xanh: chi tiết mới cần in. Xám: nắp Triton hiện tại, không in lại.',ha='center',fontsize=10,color=DARK)
fig.text(.5,.055,'CAD thử lắp; chưa xác nhận giao thoa với toàn bộ kính và Pi 5 thật.',ha='center',fontsize=9,color=AMBER)
fig.savefig(OUT/'V09_3D_preview.png',dpi=160);plt.close(fig)
print(json.dumps({k:data[k] for k in ['bounds_mm','volume_mm3','watertight','connected_bodies','protected_inner_cavity_added_volume_mm3','SD_opening_unblocked_probe_mm3']},indent=2),flush=True)
