"""Integrate supplied 3MF bottom case with Triton four-foot bridge.

External reinforcement uses stretched outer-skin strips, not scaling the whole
case. Inner posts/cavity remain unchanged. Added backing is below original
case floor. Source files are read only; result is a review prototype.
"""
from pathlib import Path
import json
import numpy as np
import trimesh
import manifold3d as mf
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle,Circle,Polygon
from matplotlib.colors import to_rgb
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'Triton_Research/Pi5_Retro_Case_V08';OUT.mkdir(exist_ok=True)
SOURCE=ROOT/'Triton_Research/Pi5_Flat_Addon_V07/Retro Pi Case - Bottom (IO Pins).3mf'
source=trimesh.load(SOURCE).to_geometry()
source.apply_translation(-source.bounds[0])
assert source.is_watertight
source.export(OUT/'retro_case_original_normalized_REFERENCE.stl')
print('Source normalized:',source.extents,flush=True)

def box(lo,hi):
    lo=np.asarray(lo);hi=np.asarray(hi)
    m=trimesh.creation.box(extents=hi-lo);m.apply_translation((lo+hi)/2);return m
def cyl(x,y,z,h,r):
    m=trimesh.creation.cylinder(radius=r,height=h,sections=40);m.apply_translation([x,y,z+h/2]);return m
def prism(points,y0,y1):
    n=len(points);v=[[x,y,z] for y in (y0,y1) for x,z in points];f=[]
    for i in range(1,n-1):f.extend([[0,i+1,i],[n,n+i,n+i+1]])
    for i in range(n):
        j=(i+1)%n;f.extend([[i,j,n+j],[i,n+j,n+i]])
    m=trimesh.Trimesh(vertices=v,faces=f);m.fix_normals();return m

extra=2.;skin=.4;strips=[]
for axis in (0,1):
    for side in ('min','max'):
        low=np.array([-1.,-1.,-.5]);high=source.bounds[1]+[1,1,.5]
        boundary=source.bounds[0 if side=='min' else 1,axis]
        if side=='min':low[axis]=boundary-.1;high[axis]=boundary+skin;anchor=boundary+skin
        else:low[axis]=boundary-skin;high[axis]=boundary+.1;anchor=boundary-skin
        strip=trimesh.boolean.intersection([source,box(low,high)],engine='manifold')
        if strip is None or len(strip.faces)==0:continue
        strip.vertices[:,axis]=anchor+(strip.vertices[:,axis]-anchor)*((skin+extra)/skin)
        strip.fix_normals();strips.append(strip)
reinforced=trimesh.boolean.union([source]+strips,engine='manifold')
assert reinforced.is_watertight
print('External reinforcement:',reinforced.extents,flush=True)
# No new material is allowed in the inner envelope. Boolean difference is
# evaluated before moving the case into the assembly coordinate system.
added=trimesh.boolean.difference([reinforced,source],engine='manifold')
keepout=box([2.5,4.5,2.6],[90.,56.5,25.01])
intrusion=trimesh.boolean.intersection([added,keepout],engine='manifold')
inner_intrusion=0. if intrusion is None or not len(intrusion.faces) else abs(intrusion.volume)
print('Protected cavity added volume',inner_intrusion,flush=True)
assert inner_intrusion<1e-4,inner_intrusion
reinforced.export(OUT/'retro_case_external_walls_plus2_REFERENCE.stl')

H=35.;backing=2.;case_origin=np.array([36.25,-3.,H+backing])
case=reinforced.copy();case.apply_translation(case_origin)
base_low=np.array([34.25,-5.,H]);base_high=np.array([130.75,60.,H+backing])
# Fill the 0.65 mm underside lettering relief while backing the case. This
# avoids sealing decorative voids inside the new floor; PCB cavity is higher.
support=[box(base_low,base_high+[0,0,.7])]
feet=[[3.6,4.],[161.4,4.],[3.6,45.],[161.4,45.]]
for y in (4.,45.):
    support += [box([-1.4,y-5,0],[16,y+5,3]),box([149,y-5,0],[166.4,y+5,3]),
                prism([(9,2),(16,2),(45,H+1),(34.25,H+1)],y-5,y+5),
                prism([(149,2),(156,2),(130.75,H+1),(120,H+1)],y-5,y+5)]
bridge=trimesh.boolean.union(support,engine='manifold')
bridge=trimesh.boolean.difference([bridge]+[cyl(x,y,-1,5,1.2) for x,y in feet],engine='manifold')
solid=trimesh.boolean.union([bridge,case],engine='manifold')
solid.fix_normals();solid.remove_unreferenced_vertices()
print('Result closed',solid.is_watertight,'pieces',len(solid.split()),flush=True)
assert solid.is_watertight and len(solid.split())==1
assert abs(solid.bounds[0,2])<1e-5
assert abs(solid.bounds[1,2]-62)<1e-4
# Backing is outside/below the original case, so cavity and mounting details
# above the source floor are unchanged by the bridge integration.
upper_check=keepout.copy();upper_check.apply_translation(case_origin)
source_at=source.copy();source_at.apply_translation(case_origin)
union_new_inside=trimesh.boolean.difference([solid,source_at],engine='manifold')
intr=trimesh.boolean.intersection([union_new_inside,upper_check],engine='manifold')
inner_added=0 if intr is None or len(intr.faces)==0 else abs(intr.volume)
assert inner_added<1e-3,inner_added  # float32 Boolean round-off, under 0.001 mm3
solid.export(OUT/'triton_retro_case_plus2_bridge_V08_PROTOTYPE.stl')
cover=trimesh.load_mesh(ROOT/'TritonProject/Mechanical/TritonSTLs/Top Cover.stl')
scene=trimesh.Scene();a=cover.copy();a.visual.face_colors=[140,152,163,255]
scene.add_geometry(a,node_name='ORIGINAL_TRITON_COVER_REFERENCE')
b=solid.copy();b.apply_translation([0,0,5]);b.visual.face_colors=[25,143,193,255]
scene.add_geometry(b,node_name='V08_CASE_PLUS2_WITH_FOUR_FEET_PROTOTYPE')
scene.export(OUT/'V08_case_and_cover_assembly.glb')
try:
    solid.export(OUT/'triton_retro_case_plus2_bridge_V08_PROTOTYPE.3mf')
    three_mf=True
except (ValueError,KeyError,NotImplementedError):three_mf=False

data={'source':str(SOURCE),'source_case_mm':source.extents.tolist(),'source_units':'millimeter',
 'source_build_transform_applied':True,'reinforcement_method':'outer 0.4 mm skin strips extended 2 mm outward along X/Y; no global scaling',
 'protected_inner_box_preserved':bool(inner_added<1e-3),'new_inner_material_volume_mm3':float(inner_added),
 'cavity_boolean_volume_tolerance_mm3':.001,
 'protected_inner_box_source_mm':keepout.bounds.tolist(),
 'reinforced_case_outer_mm':reinforced.extents.tolist(),'bottom_added_backing_mm':backing,
 'underside_relief_fill_depth_mm':.7,
 'bridge_clear_underside_height_mm':H,'case_original_floor_bottom_height_mm':H+backing,
 'case_rim_height_from_cover_top_mm':62,'base_xy_bounds':[base_low[:2].tolist(),base_high[:2].tolist()],
 'four_triton_hole_centres_mm':feet,'new_triton_hole_mm':2.4,
 'source_board_screw_centre_candidates_case_mm':[[28.5,6],[86.5,6],[28.5,55],[86.5,55]],
 'board_pattern_only_mm':[58,49],'Pi5_connector_compatibility':'NOT VERIFIED; original cutouts retained, wall extensions can recess sockets',
 'closed_mesh':bool(solid.is_watertight),'connected_bodies':len(solid.split()),
 'final_new_part_bounds':solid.bounds.tolist(),'volume_mm3':float(solid.volume),'export_3mf':three_mf,
 'limitations':['2 mm wall addition follows planar exterior skin bands, not a uniform spherical offset of every corner/vent',
                'Added bottom backing closes original underside lettering/vent apertures',
                'Original Pi standoffs/cavity preserved; actual Pi5 I/O/cooler fit requires check',
                '35 mm clearance is a user constraint; actual driver/plug envelope not measured',
                'Whole-headset collision and original foot fasteners not validated']}
(OUT/'V08_dimensions_and_checks.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print('CAD exported; 3MF:',three_mf,flush=True)

# Display simplification only. Full-fidelity export is retained above.
def display_mesh(m):
    man=mf.Manifold(mf.Mesh(vert_properties=np.array(m.vertices,dtype=np.float32),tri_verts=np.array(m.faces,dtype=np.uint32)))
    sm=man.as_original().simplify(.07).to_mesh()
    return trimesh.Trimesh(vertices=np.array(sm.vert_properties)[:,:3],faces=np.array(sm.tri_verts),process=False)
BLUE='#1687b7';DARK='#203d51';AMBER='#9b6315'
def surface(ax,m,col,shift=(0,0,0)):
    m=display_mesh(m)
    v,f=trimesh.remesh.subdivide_to_size(m.vertices,m.faces,max_edge=9,max_iter=7)
    m=trimesh.Trimesh(vertices=v,faces=f,process=False)
    light=np.array([-.4,-.6,1.]);light/=np.linalg.norm(light)
    shade=.6+.4*np.maximum(0,m.face_normals@light)
    ax.add_collection3d(Poly3DCollection(m.triangles+np.array(shift),facecolors=np.array(to_rgb(col))[None,:]*shade[:,None],edgecolor='none'))
def iso(ax,azim=-62):
    surface(ax,cover,'#929fa9');surface(ax,solid,BLUE,(0,0,5))
    ax.view_init(32,azim);ax.set_proj_type('ortho')
    ax.set(xlim=(-8,174),ylim=(-16,72),zlim=(-5,82));ax.set_box_aspect((182,88,87),zoom=1.1);ax.axis('off')
def dim(ax,a,b,text,off=0,vertical=False):
    if vertical:
        x=a[0]+off;ax.annotate('',(x,a[1]),(x,b[1]),arrowprops=dict(arrowstyle='<->',color=DARK,lw=.8))
        ax.text(x+1,(a[1]+b[1])/2,text,rotation=90,va='center',fontsize=8,color=DARK)
    else:
        y=a[1]+off;ax.annotate('',(a[0],y),(b[0],y),arrowprops=dict(arrowstyle='<->',color=DARK,lw=.8))
        ax.text((a[0]+b[0])/2,y+1.5,text,ha='center',fontsize=8,color=DARK)

plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9})
fig=plt.figure(figsize=(18,13),facecolor='white')
gs=fig.add_gridspec(2,2,left=.035,right=.965,top=.86,bottom=.19,hspace=.2,wspace=.15)
ax=fig.add_subplot(gs[:,0],projection='3d');iso(ax,120)
ax.set_title('A / ĐẾ 3MF GHÉP VÀO GÁ BỐN CHÂN',loc='left',fontweight='bold',fontsize=12)
ax=fig.add_subplot(gs[0,1]);ax.set_aspect('equal')
for m,col in [(source,'#7e9baf'),(reinforced,BLUE)]:
    sec=m.section(plane_origin=[0,0,20],plane_normal=[0,0,1])
    for loop in sec.discrete:ax.plot(loop[:,0],loop[:,1],color=col,lw=1)
dim(ax,(-2,63),(94.5,63),'96,5 — bao ngoài sau gia cường',off=8)
dim(ax,(-2,-2),(-2,63),'65',off=-7,vertical=True)
ax.text(45,30,'LÒNG ĐẾ / TRỤ GIỮ PI\nGIỮ THEO FILE NGƯỜI DÙNG',ha='center',va='center',fontsize=9,color=DARK)
ax.text(0,-12,'Xám: biên gốc • Xanh: phần ngoài tăng 2 mm\nKhông phóng to toàn bộ vỏ; không dịch lỗ giữ bo.',fontsize=8,color=DARK)
ax.set(xlim=(-18,112),ylim=(-17,80));ax.axis('off');ax.set_title('B / GIA CƯỜNG THÀNH NGOÀI — MẶT CẮT NGANG',loc='left',fontweight='bold',fontsize=11)
ax=fig.add_subplot(gs[1,1]);ax.set_aspect('equal')
ax.add_patch(Rectangle((0,-4),165,4,fc='#929fa9'))
for x0 in (-1.4,149):ax.add_patch(Rectangle((x0,0),17.4,3,fc=BLUE))
for pts in [[(9,2),(16,2),(45,36),(34.25,36)],[(149,2),(156,2),(130.75,36),(120,36)]]:ax.add_patch(Polygon(pts,fc=BLUE))
ax.add_patch(Rectangle((34.25,35),96.5,2,fc='#e3b24e',ec=DARK,lw=.5))
ax.add_patch(Rectangle((36.25,37),92.5,25,fill=False,ec=BLUE,lw=1,ls='--'))
ax.text(82.5,48,'Vỏ gốc cao 25\nbao tham khảo',ha='center',va='center',fontsize=8,color=DARK)
dim(ax,(171,0),(171,35),'35 — gầm giữ nguyên',vertical=True)
dim(ax,(171,0),(171,62),'62 — tới mép vỏ',off=15,vertical=True)
ax.annotate('Đáy gia cường thêm 2',xy=(70,36),xytext=(30,72),fontsize=8,color=AMBER,arrowprops=dict(arrowstyle='-',color=AMBER))
ax.text(18,11,'Driver ở dưới • kiểm tra cả đầu cắm và dây',fontsize=8,color=AMBER)
ax.set(xlim=(-10,207),ylim=(-12,80));ax.axis('off');ax.set_title('C / CAO ĐỘ LẮP — TỪ MẶT TRÊN NẮP CŨ',loc='left',fontweight='bold',fontsize=11)
fig.text(.035,.95,'TRITON V08 / ĐẾ RETRO PI + THÀNH NGOÀI THÊM 2 mm',fontsize=21,fontweight='bold',color=DARK)
fig.text(.035,.905,'Dùng đúng file 3MF người dùng • Giữ lòng đế và trụ có sẵn • Thay mặt phẳng bằng đế + lớp đỡ phía ngoài',fontsize=11,color=BLUE)
fig.text(.035,.145,'File gốc: 92,5 × 61 × 25 mm → bao ngoài gia cường: 96,5 × 65 × 25 mm; thêm 2 mm dưới đáy.',fontsize=10,color=DARK)
fig.text(.035,.117,'4 lỗ chân: tâm 157,8 × 41, Ø2,4. Pattern giữ bo nguồn: 58 × 49. Bản xuất là một khối kín.',fontsize=10,color=DARK)
fig.text(.035,.089,'Lớp ngoài đi theo da thành phẳng; giữ cửa bên theo mẫu gốc. Các góc/khe không phải offset đều mọi hướng.',fontsize=9,color=DARK)
fig.text(.035,.061,'CHƯA XÁC MINH cổng USB/HDMI/nguồn và tản nhiệt với Pi 5; thành dày hơn làm đầu cắm nằm sâu hơn. Cần thử lắp.',fontsize=9,color=AMBER)
fig.text(.035,.035,'MẪU CAD XEM XÉT: gầm35 yêu cầu thiết bị+dây+vít nhô xuống+khe hở≤35; chưa xác nhận giao thoa toàn headset.',fontsize=9,color=AMBER)
fig.savefig(OUT/'V08_retro_case_bridge_design.png',dpi=160);fig.savefig(OUT/'V08_retro_case_bridge_design.svg');plt.close(fig)
fig=plt.figure(figsize=(11,9),facecolor='white');ax=fig.add_subplot(111,projection='3d');iso(ax,120)
ax.set_box_aspect((182,88,87),zoom=1.25)
fig.suptitle('V08 / ĐẾ RETRO PI TRÊN GÁ TRITON',fontsize=18,fontweight='bold',color=DARK,y=.95)
fig.text(.5,.895,'Vỏ nguồn giữ lòng • Thành ngoài +2 mm • Đáy đỡ +2 mm • Gầm 35 mm',ha='center',fontsize=10,color=BLUE)
fig.text(.5,.07,'Dựng từ 3MF thực tế; chưa xác minh vị trí cổng / tản nhiệt với Pi 5.',ha='center',fontsize=10,color=AMBER)
fig.savefig(OUT/'V08_retro_case_bridge_preview.png',dpi=160);plt.close(fig)
print(json.dumps(data,ensure_ascii=False,indent=2),flush=True)
