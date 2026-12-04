"""V06: additive bridge using four original Top Cover holes.

Parametric prototype, exported as an actual closed STL. Original mesh is
read only. Interface height, hardware access and full-headset fit remain to
be verified against the physical assembly.
"""
from pathlib import Path
import json
import numpy as np
import trimesh
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import to_rgb
from matplotlib.patches import Rectangle, Circle
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'Triton_Research/Pi5_FourHole_Addon_V06'
OUT.mkdir(exist_ok=True)
P={'original_hole_centres':[[3.6,4.0],[161.4,4.0],[3.6,45.0],[161.4,45.0]],
   'foot_hole_d':2.4,'foot_thickness':3.,'deck_bottom_H':35.,'deck_thickness':3.,
   'deck_bounds_xy':[[35.,-8.],[130.,70.]],'rib_total_depth':10.,
   'pi_holes':[[43.5,3.],[101.5,3.],[43.5,52.],[101.5,52.]],
   'pi_spacer_height':6.,'pi_spacer_OD':6.,'pi_hole_d':2.4,
   'cable_notch_xy':[[68.,56.],[94.,70.]],'guide_wall_height':8.,'guide_wall_thickness':2.,
   'datum':'z=0 at existing Top Cover upper face; original STL top is z=5',
   'status':'PROTOTYPE ONLY; four-hole pattern measured; H/cable/fasteners/full assembly unverified'}

def box(lo,hi):
    lo=np.asarray(lo);hi=np.asarray(hi)
    m=trimesh.creation.box(extents=hi-lo);m.apply_translation((lo+hi)/2);return m
def cylinder(x,y,z,h,r):
    m=trimesh.creation.cylinder(radius=r,height=h,sections=32);m.apply_translation([x,y,z+h/2]);return m
def prism_xz(points,y0,y1):
    v=np.array([[x,y,z] for y in (y0,y1) for x,z in points]);n=len(points)
    f=[]
    for i in range(1,n-1):f.extend([[0,i+1,i],[n,n+i,n+i+1]])
    for i in range(n):
        j=(i+1)%n;f.extend([[i,j,n+j],[i,n+j,n+i]])
    m=trimesh.Trimesh(vertices=v,faces=f,process=True);m.fix_normals();return m

H=P['deck_bottom_H'];T=P['deck_thickness']
parts=[]
for y in (4.,45.):
    parts += [box([-1.4,y-5,0],[16,y+5,3]),box([149,y-5,0],[166.4,y+5,3])]
    parts += [prism_xz([(9,2),(16,2),(42,H+.5),(35,H+.5)],y-4,y+4),
              prism_xz([(149,2),(156,2),(130,H+.5),(123,H+.5)],y-4,y+4)]
    parts.append(box([35,y-4,H-7],[130,y+4,H+.5]))
parts.append(box([35,-8,H],[130,70,H+T]))
for x,y in P['pi_holes']:parts.append(cylinder(x,y,H+T-.2,6.2,3))
# Rear cable guide: open at the rear, so a cable can be inserted sideways.
parts += [box([35,68,H+T-.1],[68,70,H+T+8]),box([94,68,H+T-.1],[130,70,H+T+8]),
          box([66,56,H+T-.1],[68,70,H+T+8]),box([94,56,H+T-.1],[96,70,H+T+8])]
solid=trimesh.boolean.union(parts,engine='manifold')
cuts=[]
for x,y in P['original_hole_centres']:cuts.append(cylinder(x,y,-1,6,1.2))
for x,y in P['pi_holes']:cuts.append(cylinder(x,y,H-9,20,1.2))
cuts.append(box([68,56,H-1],[94,71,H+T+10]))
# Three ventilation windows; preserve both stiffening rails and Pi mounting pads.
for x0,x1 in ((51,92),(109,122)):
    cuts.append(box([x0,13,H-.1],[x1,36,H+T+.1]))
solid=trimesh.boolean.difference([solid]+cuts,engine='manifold')
solid.remove_unreferenced_vertices();solid.fix_normals()
assert solid.is_watertight,'STL must be closed'
assert len(solid.split())==1,'Addon must be one connected body'
# Verify all eight hole axes are actually open using a small cutter. This is a
# geometric construction check, not a fastener fit or physical load test.
for x,y in P['original_hole_centres']:
    test=trimesh.boolean.intersection([solid,cylinder(x,y,.1,2.8,.95)],engine='manifold')
    assert test is None or test.volume<1e-5
solid.export(OUT/'triton_pi5_four_hole_addon_V06_PROTOTYPE.stl')
P.update({'mesh_volume_mm3':float(solid.volume),'watertight':bool(solid.is_watertight),
          'connected_bodies':len(solid.split()),'mesh_bounds':solid.bounds.tolist()})
(OUT/'parameters_and_checks.json').write_text(json.dumps(P,ensure_ascii=False,indent=2),encoding='utf-8')

BLUE='#148ac1';GREEN='#21865f';DARK='#203c50';AMBER='#a86a18'
cover=trimesh.load_mesh(ROOT/'TritonProject/Mechanical/TritonSTLs/Top Cover.stl')
def draw_mesh(ax,m,color,shift=(0,0,0),alpha=1):
    faces=m.triangles.copy()+np.array(shift)
    light=np.array([-.4,-.6,1.]);light/=np.linalg.norm(light)
    shade=.6+.4*np.maximum(0,m.face_normals@light)
    colors=np.array(to_rgb(color))[None,:]*shade[:,None]
    ax.add_collection3d(Poly3DCollection(faces,facecolors=colors,edgecolor='none',alpha=alpha))
def iso(ax,with_pi=False):
    draw_mesh(ax,cover,'#8896a4')
    draw_mesh(ax,solid,BLUE,(0,0,5))
    if with_pi:
        pcb=box([40,-.5,H+T+6],[125,55.5,H+T+7.6])
        draw_mesh(ax,pcb,GREEN,(0,0,5),.65)
    for x,y in P['original_hole_centres']:
        ax.plot([x,x],[y,y],[-3,10],ls='--',lw=.7,color='#e6a21a')
    ax.view_init(27,-63);ax.set_proj_type('ortho')
    ax.set(xlim=(-7,173),ylim=(-16,81),zlim=(-5,65));ax.set_box_aspect((180,97,70));ax.axis('off')
def dim(ax,a,b,label,off=0,vertical=False):
    if vertical:
        x=a[0]+off
        ax.annotate('',(x,a[1]),(x,b[1]),arrowprops=dict(arrowstyle='<->',color=DARK,lw=.8))
        ax.text(x+1,(a[1]+b[1])/2,label,rotation=90,va='center',fontsize=8,color=DARK)
    else:
        y=a[1]+off
        ax.annotate('',(a[0],y),(b[0],y),arrowprops=dict(arrowstyle='<->',color=DARK,lw=.8))
        ax.text((a[0]+b[0])/2,y+1.5,label,ha='center',fontsize=8,color=DARK)

plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9})
fig=plt.figure(figsize=(18,12),facecolor='white')
grid=fig.add_gridspec(2,2,width_ratios=[1.05,1],left=.025,right=.97,top=.865,bottom=.135,hspace=.22,wspace=.12)
ax=fig.add_subplot(grid[0,0],projection='3d');iso(ax)
ax.set_title('A / GÁ MỚI TRÊN NẮP GỐC',loc='left',fontweight='bold',fontsize=12)
ax=fig.add_subplot(grid[1,0],projection='3d');iso(ax,True)
ax.set_title('B / VỊ TRÍ Pi + CỬA DÂY PHÍA SAU',loc='left',fontweight='bold',fontsize=12)

ax=fig.add_subplot(grid[0,1]);ax.set_aspect('equal')
sec=cover.section(plane_origin=[0,0,1.2],plane_normal=[0,0,1])
for p in sec.discrete:ax.plot(p[:,0],p[:,1],color='#9ba9b3',lw=.7)
for y in (4,45):
    ax.add_patch(Rectangle((-1.4,y-5),17.4,10,fc='#c5e6f4',ec=BLUE,lw=.8))
    ax.add_patch(Rectangle((149,y-5),17.4,10,fc='#c5e6f4',ec=BLUE,lw=.8))
    ax.plot([16,35],[y,y],color=BLUE,lw=4)
    ax.plot([130,149],[y,y],color=BLUE,lw=4)
ax.add_patch(Rectangle((35,-8),95,78,fc='#e6f5fb',ec=BLUE,lw=1))
ax.add_patch(Rectangle((40,-.5),85,56,fill=False,ec=GREEN,ls='--',lw=.9))
ax.add_patch(Rectangle((68,56),26,14,fc='white',ec=AMBER,lw=1))
for x,y in P['original_hole_centres']:ax.add_patch(Circle((x,y),1.2,fc='white',ec=BLUE,lw=.8))
for x,y in P['pi_holes']:ax.add_patch(Circle((x,y),1.2,fc='white',ec=GREEN,lw=.8))
ax.text(82.5,27,'4 lỗ Pi: tâm 58 × 49\nØ2,4 mới / M2',ha='center',color=GREEN)
ax.annotate('Cửa luồn dây mở\n26 × 14 (dự kiến)',xy=(81,63),xytext=(107,76),fontsize=8,color=AMBER,arrowprops=dict(arrowstyle='-',color=AMBER))
dim(ax,(3.6,4),(161.4,4),'157,80 — tâm 4 lỗ ngoài gốc',off=-22)
dim(ax,(161.4,4),(161.4,45),'41,00',off=10,vertical=True)
dim(ax,(35,70),(130,70),'95 — sàn Pi',off=18)
dim(ax,(35,-8),(35,70),'78 — gồm lối dây',off=-11,vertical=True)
ax.set(xlim=(-10,183),ylim=(-27,99));ax.axis('off')
ax.set_title('C / MẶT BẰNG — CÙNG HỆ TỌA ĐỘ STL NẮP',loc='left',fontweight='bold',fontsize=12)

ax=fig.add_subplot(grid[1,1]);ax.set_aspect('equal')
ax.add_patch(Rectangle((0,-4),165,4,fc='#8896a4'))
for x0 in (-1.4,149):ax.add_patch(Rectangle((x0,0),17.4,3,fc=BLUE))
for pts in [[(9,2),(16,2),(42,H+.5),(35,H+.5)],[(149,2),(156,2),(130,H+.5),(123,H+.5)]]:
    ax.add_patch(plt.Polygon(pts,fc=BLUE))
ax.add_patch(Rectangle((35,H-7),95,10,fc=BLUE))
for x in (43.5,101.5):ax.add_patch(Rectangle((x-3,H+3),6,6,fc=BLUE))
ax.add_patch(Rectangle((40,H+9),85,1.6,fc=GREEN))
ax.add_patch(Rectangle((35,H+3),95,8,fill=False,ec=AMBER,ls='--'))
for x in (3.6,161.4):ax.plot([x,x],[-5,10],ls='--',lw=.7,color=AMBER)
dim(ax,(173,0),(173,H),'H=35 mẫu thử; cần đo driver/cáp',vertical=True)
ax.text(30,12,'Khoang driver giữ nguyên\nKhông dùng ba lỗ giữa làm chân mới',fontsize=9,color=DARK)
ax.text(0,-14,'Mặt nắp gốc = Z0; dày chân 3. Sàn dày 3 + gân xuống 7.\nMặt dưới gân thấp hơn sàn: kiểm tra driver, đầu vít và FPC tại đây.',fontsize=8,color=DARK)
ax.set(xlim=(-10,193),ylim=(-20,65));ax.axis('off')
ax.set_title('D / MẶT BÊN — NẮP GỐC + BỘ GÁ BỔ SUNG',loc='left',fontweight='bold',fontsize=12)
fig.text(.035,.955,'TRITON / GÁ BỐN LỖ NGOÀI + SÀN NÂNG Pi + LỐI DÂY',fontsize=20,fontweight='bold',color=DARK)
fig.text(.035,.91,'V06 • Theo ý tưởng bốn chân trên nắp có sẵn • XÁM = nắp gốc; XANH = part mới; XANH LÁ = bao PCB Pi',fontsize=10,color=BLUE)
fig.text(.035,.095,'4 tâm chân mới: (3,60;4,00), (161,40;4,00), (3,60;45,00), (161,40;45,00) mm, theo tọa độ STL gốc.',fontsize=10,color=DARK)
fig.text(.035,.062,'Chỉ xuất STL bộ gá mới. H, lối dây, dung sai in và chiều dài vít chân cần đối chiếu cụm thật; chưa xác minh lắp vào Halo.',fontsize=9,color=AMBER)
fig.text(.035,.035,'Lỗ M2 mới Ø2,4; lỗ nắp gốc Ø2,7. Chân cần giải pháp vít/đai ốc hoặc ren hiện có phù hợp — không khoan hay ép vít vào part gốc.',fontsize=9,color=AMBER)
fig.savefig(OUT/'V06_four_hole_addon_design.png',dpi=160)
fig.savefig(OUT/'V06_four_hole_addon_design.svg')
plt.close(fig)
fig=plt.figure(figsize=(11,8),facecolor='white')
ax=fig.add_subplot(111,projection='3d');iso(ax)
ax.set_box_aspect((180,97,70),zoom=1.3)
fig.suptitle('V06 / PART GÁ BỔ SUNG DÙNG BỐN LỖ NGOÀI',fontsize=17,fontweight='bold',color=DARK,y=.94)
fig.text(.5,.875,'Nắp gốc màu xám • Gá mới màu xanh • Sàn nâng giữa + vách/cửa luồn dây',ha='center',fontsize=10,color=BLUE)
fig.text(.5,.08,'Tâm chân 157,8 × 41 mm • H=35 mm và cửa dây 26 × 14 mm là kích thước mẫu',ha='center',fontsize=10,color=DARK)
fig.text(.5,.04,'CAD thực từ mesh; cần đối chiếu driver/cáp và liên kết Halo trước khi chốt bản in.',ha='center',fontsize=9,color=AMBER)
fig.savefig(OUT/'V06_addon_3D_preview.png',dpi=160)
plt.close(fig)
print(json.dumps(P,ensure_ascii=False,indent=2))
