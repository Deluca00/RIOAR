"""Dimensioned proposal using the ORIGINAL top-cover mesh, units millimetres.

No claim is made about assembly transforms of other Triton STL parts. The LCD
driver is a reserved envelope only; its footprint and height need measurement.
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

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'Triton_Research' / 'images'
OUT.mkdir(exist_ok=True)
COVER = ROOT / 'TritonProject/Mechanical/TritonSTLs/Top Cover.stl'
cover = trimesh.load_mesh(COVER)
section = cover.section(plane_origin=[0, 0, 3], plane_normal=[0, 0, 1])
loops = section.discrete
centres = [(p.min(0) + p.max(0)) / 2 for p in loops[1:]]
anchors = sorted([p[:2] for p in centres if p[0] < 10 or p[0] > 150], key=lambda p: (p[1], p[0]))
pi_origin = np.array([40., -.5])
pi_holes = [pi_origin + [x, y] for x in (3.5, 61.5) for y in (3.5, 52.5)]
GREY, BLUE, GREEN, AMBER = '#758397', '#1389c4', '#14845f', '#d98d22'

def box(low, high):
    low, high = np.array(low), np.array(high)
    mesh = trimesh.creation.box(extents=high-low)
    mesh.apply_translation((low+high)/2)
    return mesh

def tube(x, y, bottom, top, outer, inner, n=28):
    angles = np.linspace(0, 2*np.pi, n, endpoint=False)
    vertices = []
    for z, r in [(bottom,outer),(bottom,inner),(top,outer),(top,inner)]:
        vertices.extend(np.column_stack([x+r*np.cos(angles),y+r*np.sin(angles),np.full(n,z)]))
    faces = []
    for i in range(n):
        j=(i+1)%n
        for a,b,c,d in [(i,j,2*n+j,2*n+i),(n+j,n+i,3*n+i,3*n+j),
                        (2*n+i,2*n+j,3*n+j,3*n+i),(j,i,n+i,n+j)]:
            faces.extend([[a,b,c],[a,c,d]])
    return trimesh.Trimesh(vertices=vertices,faces=faces,process=False)

# Four posts carry loads to the perimeter. All their positions are measured
# from the actual cover, not guessed from a photograph.
bridge = []
for x,y in anchors:
    bridge.append(tube(x,y,5,36,4.5,2.8))
for y in (4,45):
    bridge.append(box([3.6,y-4,36],[161.4,y+4,40]))

# Open carrier frame: 95 x 68, 3 mm thick. The open centre lets air and the
# driver's cables pass. The frame is a dimensional proposal, not released STL.
carrier = [box([35,-6.5,40],[130,-.5,43]), box([35,55.5,40],[130,61.5,43]),
           box([35,-.5,40],[41,55.5,43]),box([124,-.5,40],[130,55.5,43])]
for x in (43.5,101.5):
    carrier.append(box([x-4,-.5,40],[x+4,55.5,43]))
standoffs = [tube(x,y,43,49,3,1.35) for x,y in pi_holes]
pcb = box([40,-.5,49],[125,55.5,50.6])

def surface(ax,mesh,color,shift=0,alpha=1):
    faces=mesh.vertices[mesh.faces].copy()
    faces[:,:,2]+=shift
    light=np.array([-.2,-.5,1.]);light/=np.linalg.norm(light)
    shade=.65+.35*np.clip(mesh.face_normals@light,0,1)
    colors=np.asarray(to_rgb(color))[None,:]*shade[:,None]
    ax.add_collection3d(Poly3DCollection(faces,facecolor=colors,edgecolor='none',alpha=alpha,zsort='average'))

def assembly(ax, exploded=False):
    surface(ax,cover,GREY)
    bs,cs,ps = (12,29,43) if exploded else (0,0,0)
    for m in bridge: surface(ax,m,BLUE,bs)
    for m in carrier: surface(ax,m,'#86c8e5',cs)
    for m in standoffs: surface(ax,m,'#b7a57b',ps)
    surface(ax,pcb,GREEN,ps)
    for x,y in pi_holes:
        surface(ax,tube(x,y,50.61,50.8,2.4,1.35),'#e5c477',ps)
    # Fan/heatsink volume is intentionally a block, not an invented Pi CAD.
    surface(ax,box([60,14,50.6],[90,43,65.6]),'#344455',ps)
    ax.text(70,30,71+ps,'TẢN NHIỆT\n(khối dự trù)',fontsize=7,color='#172b40',ha='center')
    # Dotted prism reserves driver/cable space; dimensions are not asserted.
    low, high=np.array([50,12,6]),np.array([117,39,30])
    corners=np.array([[x,y,z] for z in (low[2],high[2]) for y in (low[1],high[1]) for x in (low[0],high[0])])
    for a,b in [(0,1),(0,2),(1,3),(2,3),(4,5),(4,6),(5,7),(6,7),(0,4),(1,5),(2,6),(3,7)]:
        ax.plot(*corners[[a,b]].T,color=AMBER,lw=1,ls='--')
    ax.text(86,26,19,'DRIVER / FPC\nMEASURE TO FIT',fontsize=7,ha='center',color='#956017')
    ax.set(xlim=(-8,174),ylim=(-25,78),zlim=(-4,125 if exploded else 80))
    ax.set_box_aspect((182,103,129 if exploded else 84))
    ax.view_init(28,-64)
    ax.set_axis_off()
    ax.set_proj_type('ortho')

def dim(ax,a,b,label,offset=0,vertical=False):
    if vertical:
        x=a[0]+offset
        ax.annotate('',(x,a[1]),(x,b[1]),arrowprops=dict(arrowstyle='<->',color='#38495d',lw=.8))
        ax.text(x+1,(a[1]+b[1])/2,label,rotation=90,va='center',fontsize=8,color='#38495d')
    else:
        y=a[1]+offset
        ax.annotate('',(a[0],y),(b[0],y),arrowprops=dict(arrowstyle='<->',color='#38495d',lw=.8))
        ax.text((a[0]+b[0])/2,y+1.5,label,ha='center',fontsize=8,color='#38495d')

plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9})
fig=plt.figure(figsize=(17,11),facecolor='#f8fafc')
grid=fig.add_gridspec(2,2,width_ratios=[1.1,1],hspace=.26,wspace=.08,left=.025,right=.98,bottom=.14,top=.87)
ax=fig.add_subplot(grid[:,0],projection='3d'); assembly(ax,True)
ax.set_title('01 / PHỐI CẢNH TÁCH LỚP\nNắp Triton gốc + khung gá Pi đề xuất',loc='left',fontsize=12,fontweight='bold')
top=fig.add_subplot(grid[0,1]); top.set_aspect('equal')
for p in loops: top.plot(p[:,0],p[:,1],color=GREY,lw=1)
top.add_patch(Rectangle((35,-6.5),95,68,fill=False,ec=BLUE,lw=1.3,ls='--'))
top.add_patch(Rectangle(pi_origin,85,56,fc='#e2f0e9',ec=GREEN,lw=1.4,alpha=.85))
for x,y in pi_holes: top.add_patch(Circle((x,y),1.35,fc='white',ec=GREEN,lw=1))
for x,y in anchors:
    top.add_patch(Circle((x,y),4.5,fill=False,ec=BLUE,lw=1))
    top.plot(x,y,'+',color=BLUE,ms=5)
dim(top,(0,0),(165,0),'165 — nắp gốc',offset=-20)
dim(top,(40,0),(125,0),'85 — PCB Pi 5',offset=68)
dim(top,(43.5,0),(101.5,0),'58 — tâm lỗ Pi',offset=58)
dim(top,(0,0),(0,55),'55',offset=-10,vertical=True)
dim(top,(125,-.5),(125,55.5),'56 — PCB Pi',offset=15,vertical=True)
top.text(80,27,'Pi 5: 85 × 56\n4 lỗ, tâm 58 × 49',ha='center',va='center',color=GREEN,fontsize=10,fontweight='bold')
top.text(0,81,'02 / NHÌN TỪ TRÊN — mm',fontweight='bold',fontsize=12)
top.set(xlim=(-17,179),ylim=(-29,87));top.axis('off')

side=fig.add_subplot(grid[1,1]);side.set_aspect('equal')
side.add_patch(Rectangle((0,1),165,4,fc=GREY))
for x in (3.6,161.4):side.add_patch(Rectangle((x-4.5,5),9,31,fc=BLUE))
side.add_patch(Rectangle((3.6,36),157.8,4,fc=BLUE))
side.add_patch(Rectangle((35,40),95,3,fc='#86c8e5',ec=BLUE))
for x in (43.5,101.5):side.add_patch(Rectangle((x-3,43),6,6,fc='#b7a57b'))
side.add_patch(Rectangle((40,49),85,1.6,fc=GREEN))
side.add_patch(Rectangle((60,50.6),30,15,fc='#344455'))
side.add_patch(Rectangle((50,6),67,24,fill=False,ec=AMBER,lw=1,ls='--'))
side.text(83,17,'Vùng driver + FPC\nđo bo thật để chốt chiều cao',ha='center',va='center',fontsize=8,color='#956017')
side.text(95,58,'Quạt / tản nhiệt:\nkhối dự trù 15 mm',fontsize=8,color='#344455')
dim(side,(35,0),(130,0),'95 — khung gá đề xuất',offset=-8)
dim(side,(170,5),(170,40),'35 — dự kiến',vertical=True)
side.text(0,77,'03 / MẶT BÊN — mm',fontsize=12,fontweight='bold')
side.set(xlim=(-17,187),ylim=(-15,82));side.axis('off')

fig.text(.04,.95,'TRITON / GÁ Pi 5 TRÊN CỤM MÀN HÌNH',fontsize=22,fontweight='bold',color='#18354b')
fig.text(.04,.918,'BẢN PHÁC CƠ KHÍ V02  •  Hình học nắp lấy trực tiếp từ Top Cover.stl  •  Đơn vị: mm',fontsize=11,color='#52657b')
fig.text(.04,.105,'XÁM: nắp STL gốc     XANH DƯƠNG: chi tiết gá đề xuất     XANH LÁ: kích thước PCB Pi 5     CAM NÉT ĐỨT: vùng driver cần đo',fontsize=10,color='#334b61')
fig.text(.04,.073,'Đường tải: Pi → trụ M2.5 → khung gá → hai thanh cầu → bốn điểm nắp/Halo. Cần kiểm tra vít và độ bền ngàm Halo trước khi chế tạo.',fontsize=9,color='#334b61')
fig.text(.04,.045,'Chưa xác nhận: vị trí lắp trong toàn cụm, kích thước bo driver, đầu cáp, tản nhiệt thực tế. Hình chưa phải bản vẽ phát hành để in/lắp.',fontsize=9,color='#8c601b')
target=OUT/'07_pi5_mount_dimensioned_v02.png'
fig.savefig(target,dpi=160,facecolor=fig.get_facecolor())
fig.savefig(OUT/'07_pi5_mount_dimensioned_v02.svg',facecolor=fig.get_facecolor())
plt.close(fig)
fig=plt.figure(figsize=(11,8),facecolor='#f8fafc')
ax=fig.add_subplot(111,projection='3d');assembly(ax,False)
ax.set_facecolor('#f8fafc')
fig.suptitle('TRITON / GÁ Pi 5 — PHỐI CẢNH LẮP',fontsize=18,fontweight='bold',color='#18354b')
fig.text(.5,.9,'Nắp gốc 165 × 55 mm  |  Pi 5: 85 × 56 mm  |  Khung gá đề xuất: 95 × 68 mm',ha='center',fontsize=10)
fig.text(.5,.05,'Phác cơ khí dựa trên Top Cover.stl; cần đo bo driver, cáp và tản nhiệt để chốt chiều cao.',ha='center',fontsize=9,color='#8c601b')
fig.savefig(OUT/'08_pi5_mount_assembled_v02.png',dpi=170,facecolor=fig.get_facecolor())
plt.close(fig)
print(json.dumps({'drawing':str(target),'cover_anchors_mm':np.round(anchors,3).tolist(),'pi_holes_mm':[p.tolist() for p in pi_holes]},indent=2))
