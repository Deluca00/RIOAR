"""V07 flat blank platform, 35 mm clear underside height chosen by user.

No upper holes, bosses, slots, walls or underside ribs. Four foot holes only.
Height is an operator-selected constraint, not a measured driver envelope.
"""
from pathlib import Path
import json
import argparse
import numpy as np
import trimesh
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import to_rgb
from matplotlib.patches import Rectangle,Circle
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

parser=argparse.ArgumentParser()
parser.add_argument('--height',type=float,default=35,help='Existing cover upper face to flat platform underside, mm')
args=parser.parse_args()
assert args.height>=15,'Prototype leg geometry requires H >=15 mm'
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'Triton_Research/Pi5_Flat_Addon_V07';OUT.mkdir(exist_ok=True)
H=args.height;T=6.
FEET=[[3.6,4.],[161.4,4.],[3.6,45.],[161.4,45.]]

def box(lo,hi):
    lo=np.array(lo);hi=np.array(hi)
    m=trimesh.creation.box(extents=hi-lo);m.apply_translation((lo+hi)/2);return m
def cyl(x,y,z,h,r):
    m=trimesh.creation.cylinder(radius=r,height=h,sections=40)
    m.apply_translation([x,y,z+h/2]);return m
def prism(points,y0,y1):
    n=len(points);v=[[x,y,z] for y in (y0,y1) for x,z in points];f=[]
    for i in range(1,n-1):f.extend([[0,i+1,i],[n,n+i,n+i+1]])
    for i in range(n):
        j=(i+1)%n;f.extend([[i,j,n+j],[i,n+j,n+i]])
    m=trimesh.Trimesh(vertices=v,faces=f);m.fix_normals();return m

parts=[box([35,-6.5,H],[130,61.5,H+T])]
for y in (4,45):
    parts += [box([-1.4,y-5,0],[16,y+5,3]),box([149,y-5,0],[166.4,y+5,3]),
              prism([(9,2),(16,2),(45,H+1),(35,H+1)],y-5,y+5),
              prism([(149,2),(156,2),(130,H+1),(120,H+1)],y-5,y+5)]
solid=trimesh.boolean.union(parts,engine='manifold')
solid=trimesh.boolean.difference([solid]+[cyl(x,y,-1,5,1.2) for x,y in FEET],engine='manifold')
solid.remove_unreferenced_vertices();solid.fix_normals()
assert solid.is_watertight and len(solid.split())==1
# Plane sections above the leg joints must be exactly one solid rectangular
# plate contour: no leftover V06 bosses or notches.
sec=solid.section(plane_origin=[0,0,H+T/2],plane_normal=[0,0,1])
assert len(sec.discrete)==1
assert np.allclose(sec.bounds[:,:2],[[35,-6.5],[130,61.5]],atol=.001)
# Verify no part intrudes into the central usable box below the platform.
central=box([45.1,-6.4,3.1],[119.9,61.4,H-.01])
intrusion=trimesh.boolean.intersection([solid,central],engine='manifold')
assert intrusion is None or len(intrusion.faces)==0 or abs(intrusion.volume)<1e-6
for x,y in FEET:
    inter=trimesh.boolean.intersection([solid,cyl(x,y,.1,2.8,.9)],engine='manifold')
    assert inter is None or len(inter.faces)==0 or abs(inter.volume)<1e-6
solid.export(OUT/'triton_flat_addon_V07_H35_PROTOTYPE.stl' if H==35 else OUT/f'triton_flat_addon_V07_H{H:g}_PROTOTYPE.stl')
cover=trimesh.load_mesh(ROOT/'TritonProject/Mechanical/TritonSTLs/Top Cover.stl')
scene=trimesh.Scene()
c=cover.copy();c.visual.face_colors=[139,152,163,255];scene.add_geometry(c,node_name='ORIGINAL_COVER_UNMODIFIED')
a=solid.copy();a.apply_translation([0,0,5]);a.visual.face_colors=[24,141,196,255];scene.add_geometry(a,node_name='V07_FLAT_BLANK_NEW_PART')
scene.export(OUT/'V07_cover_and_flat_addon.glb')

force=(.15*9.80665*3+5)*2
L=90.;b=68.;E=600.;I=b*T**3/12
calculations={'status':'REVIEW PROTOTYPE — user selected H35, actual occupied envelope not measured',
 'height_underside_mm':H,'plate_thickness_mm':T,'height_top_mm':H+T,
 'plate_xy_bounds_mm':[[35,-6.5],[130,61.5]],'plate_size_mm':[95,68],
 'foot_hole_centres_mm':FEET,'foot_holes_mm':2.4,'foot_thickness_mm':3,
 'upper_surface':'Flat blank, no holes/bosses/windows/cable walls; underside has no ribs',
 'whole_shape_bounds_mm':solid.bounds.tolist(),'mesh_closed':solid.is_watertight,'bodies':len(solid.split()),
 'full_solid_volume_mm3':float(solid.volume),
 'clearance_rule':'Dmax + clearance + added_hardware_protrusion <= H; also check XY/legs/LCD/straps',
 'max_driver_and_plug_height_for_5mm_gap_without_hardware_mm':H-5,
 'max_driver_and_plug_height_for_8mm_gap_without_hardware_mm':H-8,
 'clear_central_box_xy_mm':[[45.1,-6.4],[119.9,61.4]],
 'geometry_checks':['closed single solid','flat plate section has one rectangle contour','no centre underside intrusion','four foot-hole axes open'],
 'plate_screen_assumptions':{'effective_span_mm':L,'whole_blank_width_mm':b,'assumed_effective_E_MPa':E,'factored_load_N':force},
 'plate_screen_results':{'deflection_mm':force*L**3/(48*E*I),'stress_MPa':force*L*T/(8*I)},
 'limits':['Flat-plate calculation excludes angled-leg/foot/cover flex and creep',
           'Drilling/cutting can invalidate stiffness and add screw tips into clearance',
           'No actual driver/plug height was supplied; H35 is user preference',
           'Complete original headset assembly fit and foot fastener engagement not verified']}
(OUT/'V07_dimensions_and_checks.json').write_text(json.dumps(calculations,ensure_ascii=False,indent=2),encoding='utf-8')

BLUE='#168ac0';DARK='#213e53';AMBER='#a56717'
def surface(ax,m,color,shift=(0,0,0)):
    # Split long planar triangles for painter sorting in matplotlib. The CAD
    # mesh stays unchanged; otherwise rear legs show through a large top face.
    vertices,faces=trimesh.remesh.subdivide_to_size(m.vertices,m.faces,max_edge=8,max_iter=8)
    m=trimesh.Trimesh(vertices=vertices,faces=faces,process=False)
    light=np.array([-.4,-.6,1.]);light/=np.linalg.norm(light)
    shade=.62+.38*np.maximum(0,m.face_normals@light)
    ax.add_collection3d(Poly3DCollection(m.triangles+np.array(shift),facecolors=np.array(to_rgb(color))[None,:]*shade[:,None],edgecolor='none'))
def iso(ax):
    surface(ax,cover,'#909da8');surface(ax,solid,BLUE,(0,0,5))
    ax.view_init(25,-62);ax.set_proj_type('ortho')
    ax.set(xlim=(-8,174),ylim=(-16,72),zlim=(-5,H+T+16));ax.set_box_aspect((182,88,H+T+21),zoom=1.15);ax.axis('off')
def dim(ax,a,b,label,off=0,vertical=False):
    if vertical:
        x=a[0]+off;ax.annotate('',(x,a[1]),(x,b[1]),arrowprops={'arrowstyle':'<->','lw':.8,'color':DARK})
        ax.text(x+1,(a[1]+b[1])/2,label,rotation=90,va='center',fontsize=8,color=DARK)
    else:
        y=a[1]+off;ax.annotate('',(a[0],y),(b[0],y),arrowprops={'arrowstyle':'<->','lw':.8,'color':DARK})
        ax.text((a[0]+b[0])/2,y+1.5,label,ha='center',fontsize=8,color=DARK)
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9})
fig=plt.figure(figsize=(17,11),facecolor='white')
grid=fig.add_gridspec(2,2,left=.035,right=.97,top=.85,bottom=.16,hspace=.22,wspace=.12)
ax=fig.add_subplot(grid[:,0],projection='3d');iso(ax)
ax.set_title('A / TẤM TRÊN PHẲNG — GIỮ BỐN CHÂN',loc='left',fontsize=12,fontweight='bold')
ax=fig.add_subplot(grid[0,1]);ax.set_aspect('equal')
sec0=cover.section(plane_origin=[0,0,1.2],plane_normal=[0,0,1])
for p in sec0.discrete:ax.plot(p[:,0],p[:,1],color='#b6c0c7',lw=.7)
for y in (4,45):
    for x0 in (-1.4,149):ax.add_patch(Rectangle((x0,y-5),17.4,10,fc='#d3eaf4',ec=BLUE,lw=.8))
    ax.plot([16,35],[y,y],color=BLUE,lw=3);ax.plot([130,149],[y,y],color=BLUE,lw=3)
ax.add_patch(Rectangle((35,-6.5),95,68,fc='#e8f5fa',ec=BLUE,lw=1))
for x,y in FEET:ax.add_patch(Circle((x,y),1.2,fc='white',ec=BLUE,lw=.8))
ax.text(82.5,27,'TẤM PHẲNG KÍN\nTự đo và khoan/khoét',ha='center',va='center',color=BLUE,fontsize=11,fontweight='bold')
dim(ax,(35,61.5),(130,61.5),'95',off=10);dim(ax,(35,-6.5),(35,61.5),'68',off=-11,vertical=True)
dim(ax,(3.6,4),(161.4,4),'157,80 — tâm chân',off=-24);dim(ax,(161.4,4),(161.4,45),'41,00',off=11,vertical=True)
ax.set(xlim=(-10,185),ylim=(-27,79));ax.axis('off');ax.set_title('B / MẶT BẰNG — mm',loc='left',fontsize=12,fontweight='bold')
ax=fig.add_subplot(grid[1,1]);ax.set_aspect('equal')
ax.add_patch(Rectangle((0,-4),165,4,fc='#909da8'))
for x0 in (-1.4,149):ax.add_patch(Rectangle((x0,0),17.4,3,fc=BLUE))
for pts in [[(9,2),(16,2),(45,H+1),(35,H+1)],[(149,2),(156,2),(130,H+1),(120,H+1)]]:ax.add_patch(plt.Polygon(pts,fc=BLUE))
ax.add_patch(Rectangle((35,H),95,T,fc=BLUE))
# Driver envelope is explicitly conditional, not a measured representation.
ax.add_patch(Rectangle((48,0),69,H-5,fill=False,ec=AMBER,lw=1,ls='--'))
ax.text(82.5,(H-5)/2,f'Driver + đầu cắm ≤ {H-5:g} mm\nđể còn khe hở 5 mm',ha='center',va='center',fontsize=8,color=AMBER)
dim(ax,(170,0),(170,H),f'{H:g} — GẦM THÔNG',vertical=True)
dim(ax,(35,H),(35,H+T),'6 — dày tấm',off=-10,vertical=True)
dim(ax,(120,H-5),(120,H),'5',off=4,vertical=True)
ax.text(0,-13,'Mốc Z0: mặt trên nắp cũ. Không có gân/trụ nhô xuống gầm giữa.\nĐường nét đứt là giới hạn chiều cao cho phép, không phải số đo driver.',fontsize=8,color=DARK)
ax.set(xlim=(-10,191),ylim=(-17,H+T+11));ax.axis('off');ax.set_title('C / MẶT BÊN — CHIỀU CAO TỪ MẶT NẮP CŨ',loc='left',fontsize=12,fontweight='bold')
fig.text(.035,.95,f'TRITON V07 / TẤM PHẲNG — GẦM {H:g} mm',fontsize=23,fontweight='bold',color=DARK)
fig.text(.035,.9,'Theo yêu cầu: phần trên để trống hoàn toàn; giữ bốn lỗ chân trên nắp cũ. CAD mẫu, đơn vị mm.',fontsize=11,color=BLUE)
fig.text(.035,.105,f'Kích thước tấm 95 × 68 × 6 mm. Mặt trên cao {H+T:g} mm so với mặt nắp cũ. Lỗ M2 chỉ có ở bốn bàn chân: Ø2,4.',fontsize=10,color=DARK)
fig.text(.035,.068,f'Quy tắc không cấn: chiều cao driver + đầu cắm/dây + phần vít nhô xuống + khe hở ≤ {H:g} mm.',fontsize=10,color=AMBER)
fig.text(.035,.035,'H được chọn theo người dùng; cần xác nhận chiều cao thiết bị thật và giao thoa chân/LCD trước bản in cuối.',fontsize=9,color=AMBER)
fig.savefig(OUT/'V07_flat_plate_design.png',dpi=160)
fig.savefig(OUT/'V07_flat_plate_design.svg');plt.close(fig)
fig=plt.figure(figsize=(11,8),facecolor='white');ax=fig.add_subplot(111,projection='3d');iso(ax)
ax.set_box_aspect((182,88,H+T+21),zoom=1.3)
fig.suptitle(f'V07 / TẤM PHẲNG TRÊN BỐN CHÂN — GẦM {H:g} mm',fontsize=16,fontweight='bold',color=DARK,y=.94)
fig.text(.5,.87,'Màu xám: nắp cũ • Màu xanh: part mới • Tấm 95 × 68 × 6 mm',ha='center',fontsize=10,color=BLUE)
fig.text(.5,.075,'Không lỗ Pi, trụ, vách, cửa dây hay gân dưới tấm; bạn tự đo khoan/khoét.',ha='center',fontsize=10,color=DARK)
fig.text(.5,.035,f'Gầm {H:g} mm theo yêu cầu; thiết bị và đầu cắm ≤ {H-5:g} mm để còn khe hở 5 mm.',ha='center',fontsize=9,color=AMBER)
fig.savefig(OUT/'V07_flat_plate_preview.png',dpi=160);plt.close(fig)
print(json.dumps(calculations,ensure_ascii=False,indent=2))
