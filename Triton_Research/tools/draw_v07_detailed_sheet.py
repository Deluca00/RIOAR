"""Review drawing with dimensions and construction notes inside the image.
Uses existing V07 STL; does not modify the source geometry or original cover.
"""
from pathlib import Path
import json
import numpy as np
import trimesh
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle,Circle,Polygon
from matplotlib.colors import to_rgb
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
from mpl_toolkits.mplot3d import proj3d

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'Triton_Research/Pi5_Flat_Addon_V07'
p=json.loads((OUT/'V07_dimensions_and_checks.json').read_text(encoding='utf-8'))
new=trimesh.load_mesh(OUT/'triton_flat_addon_V07_H35_PROTOTYPE.stl')
cover=trimesh.load_mesh(ROOT/'TritonProject/Mechanical/TritonSTLs/Top Cover.stl')
BLUE='#1286b6';DARK='#1d3b50';GREY='#8797a3';AMBER='#975e12'
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9})
fig=plt.figure(figsize=(20,15),facecolor='white')
gs=fig.add_gridspec(2,2,left=.035,right=.965,top=.875,bottom=.24,hspace=.24,wspace=.14)

def dim(ax,a,b,text,off=0,v=False):
    kw={'arrowstyle':'<->','color':DARK,'lw':.8,'shrinkA':0,'shrinkB':0}
    if v:
        x=a[0]+off
        for y in (a[1],b[1]):ax.plot([a[0],x],[y,y],color=GREY,lw=.4)
        ax.annotate('',(x,a[1]),(x,b[1]),arrowprops=kw)
        ax.text(x+1.2,(a[1]+b[1])/2,text,rotation=90,va='center',fontsize=8,color=DARK)
    else:
        y=a[1]+off
        for x in (a[0],b[0]):ax.plot([x,x],[a[1],y],color=GREY,lw=.4)
        ax.annotate('',(a[0],y),(b[0],y),arrowprops=kw)
        ax.text((a[0]+b[0])/2,y+1.3,text,ha='center',fontsize=8,color=DARK)

def render(ax,m,c,shift=(0,0,0)):
    vertices,faces=trimesh.remesh.subdivide_to_size(m.vertices,m.faces,max_edge=8,max_iter=8)
    mesh=trimesh.Trimesh(vertices=vertices,faces=faces,process=False)
    light=np.array([-.4,-.6,1.]);light/=np.linalg.norm(light)
    shade=.64+.36*np.clip(mesh.face_normals@light,0,1)
    ax.add_collection3d(Poly3DCollection(mesh.triangles+shift,facecolors=np.array(to_rgb(c))[None,:]*shade[:,None],edgecolor='none'))

ax=fig.add_subplot(gs[0,0],projection='3d')
render(ax,cover,GREY);render(ax,new,BLUE,np.array([0,0,5]))
ax.view_init(25,-62);ax.set_proj_type('ortho');ax.set(xlim=(-12,178),ylim=(-20,80),zlim=(-5,60))
ax.set_box_aspect((190,100,65),zoom=1.18);ax.axis('off')
ax.set_title('A / CẤU TRÚC 3D — PART MỚI TRÊN NẮP CŨ',loc='left',fontsize=13,fontweight='bold',pad=10)
def callout(text,point,text_xy):
    x,y,_=proj3d.proj_transform(*point,ax.get_proj())
    ax.annotate(text,xy=(x,y),xycoords='data',xytext=text_xy,textcoords='axes fraction',fontsize=9,color=DARK,
                arrowprops={'arrowstyle':'-','lw':.8,'color':DARK},
                bbox={'boxstyle':'square,pad=.25','fc':'white','ec':'#b8c8d2','lw':.6},zorder=100)
callout('① Tấm trên phẳng kín\n95 × 68 × 6', (82.5,27.5,46),(.46,.92))
callout('② Bốn chân nghiêng\nbề ngang Y = 10', (142,4,22),(.74,.14))
callout('③ Bàn chân bắt vít\n17,4 × 10 × 3', (3.6,4,8),(-.04,.33))
callout('④ Nắp Triton có sẵn\ngiữ nguyên', (82.5,8,3),(.05,.03))

ax=fig.add_subplot(gs[0,1]);ax.set_aspect('equal')
section=cover.section(plane_origin=[0,0,1.2],plane_normal=[0,0,1])
for line in section.discrete:ax.plot(line[:,0],line[:,1],color='#b6c1c9',lw=.6,zorder=0)
for y in (4,45):
    ax.add_patch(Rectangle((-1.4,y-5),17.4,10,fc='#d1e9f2',ec=BLUE,lw=.8))
    ax.add_patch(Rectangle((149,y-5),17.4,10,fc='#d1e9f2',ec=BLUE,lw=.8))
    ax.plot([16,35],[y,y],color=BLUE,lw=4);ax.plot([130,149],[y,y],color=BLUE,lw=4)
ax.add_patch(Rectangle((35,-6.5),95,68,fc='#eaf6fa',ec=BLUE,lw=1.1))
for i,(x,y) in enumerate(p['foot_hole_centres_mm'],1):
    ax.add_patch(Circle((x,y),1.2,ec=BLUE,fc='white',lw=.8))
    ax.plot([x-2,x+2],[y,y],color=GREY,lw=.4);ax.plot([x,x],[y-2,y+2],color=GREY,lw=.4)
    ax.text(x+2,y+3,f'F{i}',fontsize=8,color=DARK)
ax.text(82.5,28,'PHẲNG KÍN — KHÔNG KHOAN SẴN\nTự đo vị trí Pi và khoét đường dây',ha='center',va='center',fontsize=9,color=BLUE)
ax.plot([-1.4,166.4],[4,4],color=AMBER,lw=.6,ls='-.')
ax.text(20,7,'A',color=AMBER,fontsize=8);ax.text(141,7,'A',color=AMBER,fontsize=8)
dim(ax,(35,61.5),(130,61.5),'95 — tấm trên',off=10)
dim(ax,(35,-6.5),(35,61.5),'68',off=-12,v=True)
dim(ax,(3.6,4),(161.4,4),'157,80 — tâm hai cột lỗ',off=-21)
dim(ax,(161.4,4),(161.4,45),'41,00 — tâm hai hàng',off=12,v=True)
dim(ax,(-1.4,-6.5),(166.4,-6.5),'167,80 — bao ngoài part mới',off=-21)
ax.set(xlim=(-12,190),ylim=(-33,80));ax.axis('off')
ax.set_title('B / MẶT BẰNG — ĐƠN VỊ mm',loc='left',fontsize=13,fontweight='bold',pad=10)

ax=fig.add_subplot(gs[1,0]);ax.set_aspect('equal')
ax.add_patch(Rectangle((0,-4),165,4,fc='#d8dfe4',ec=GREY,lw=.7,hatch='//'))
for x0 in (-1.4,149):ax.add_patch(Rectangle((x0,0),17.4,3,fc='#c3e4f1',ec=BLUE,lw=.8))
left=[(9,2),(16,2),(45,36),(35,36)]
right=[(149,2),(156,2),(130,36),(120,36)]
ax.add_patch(Polygon(left,fc='#c3e4f1',ec=BLUE,lw=.8));ax.add_patch(Polygon(right,fc='#c3e4f1',ec=BLUE,lw=.8))
ax.add_patch(Rectangle((35,35),95,6,fc='#c3e4f1',ec=BLUE,lw=.8,hatch='//'))
for x,y in p['foot_hole_centres_mm'][:2]:ax.plot([x,x],[-4,8],color=AMBER,lw=.7,ls='-.')
ax.plot([-4,170],[0,0],color=DARK,lw=.7,ls='-.');ax.text(61,-7,'Z0 = MẶT TRÊN NẮP CŨ',fontsize=8,color=DARK)
ax.add_patch(Rectangle((48,0),69,30,fill=False,ec=AMBER,lw=.8,ls='--'))
ax.text(82.5,17,'GIỚI HẠN THIẾT BỊ + DÂY\n≤30 để còn khe hở 5',ha='center',fontsize=9,color=AMBER)
dim(ax,(169,0),(169,35),'35 — gầm',v=True)
dim(ax,(169,0),(169,41),'41 — tới mặt trên',off=14,v=True)
dim(ax,(35,35),(35,41),'6',off=-10,v=True)
dim(ax,(130,30),(130,35),'5',off=7,v=True)
dim(ax,(-1.4,0),(-1.4,3),'3',off=-8,v=True)
ax.text(0,49,'Tấm và chân là một khối; không có khoang kín bên trong vật liệu.\nPhần dưới tấm là gầm mở. Chân có tiết diện biến đổi theo hình cắt.',fontsize=9,color=DARK)
ax.set(xlim=(-15,202),ylim=(-11,60));ax.axis('off')
ax.set_title('C / MẶT CẮT A–A QUA HÀNG CHÂN Y=4',loc='left',fontsize=13,fontweight='bold',pad=10)

ax=fig.add_subplot(gs[1,1]);ax.axis('off')
ax.set_title('D / CHI TIẾT BÀN CHÂN + THÔNG SỐ LẮP',loc='left',fontsize=13,fontweight='bold',pad=10)
detail=ax.inset_axes([.01,.52,.39,.43]);detail.set_aspect('equal')
detail.add_patch(Rectangle((0,0),17.4,10,fc='#d2ebf5',ec=BLUE,lw=1))
detail.add_patch(Rectangle((10.4,0),7,10,fill=False,ec=GREY,hatch='//',lw=.7))
detail.add_patch(Circle((5,5),1.2,fc='white',ec=BLUE,lw=1))
detail.plot([2.5,7.5],[5,5],color=GREY,lw=.5);detail.plot([5,5],[2.5,7.5],color=GREY,lw=.5)
dim(detail,(0,10),(17.4,10),'17,4',off=4)
dim(detail,(0,0),(0,10),'10',off=-4,v=True)
dim(detail,(0,0),(5,0),'5',off=-4)
detail.annotate('Ø2,4',xy=(5,5),xytext=(19,8),fontsize=8,color=BLUE,arrowprops={'arrowstyle':'-','color':BLUE,'lw':.7})
detail.set(xlim=(-8,27),ylim=(-7,17));detail.axis('off')
ax.text(.45,.88,'Lỗ mới: 4 × Ø2,4 cho M2\nDày bàn chân: 3 mm\nTâm lỗ cách mép ngoài X: 5 mm\nTâm lỗ cách mỗi mép Y: 5 mm\nVùng gạch: nối sang chân nghiêng',transform=ax.transAxes,va='top',fontsize=9,color=DARK,linespacing=1.6)
rows=[['Tọa độ lỗ theo nắp STL','X (mm)','Y (mm)'],['F1 / trái, Y thấp','3,60','4,00'],['F2 / phải, Y thấp','161,40','4,00'],['F3 / trái, Y cao','3,60','45,00'],['F4 / phải, Y cao','161,40','45,00']]
table=ax.table(cellText=rows,colWidths=[.58,.21,.21],cellLoc='left',bbox=[0,.05,1,.42]);table.auto_set_font_size(False);table.set_fontsize(9)
for (r,c),cell in table.get_celld().items():
    cell.set_edgecolor('#c6d4dd');cell.set_linewidth(.5);cell.set_facecolor('#e7f1f6' if r==0 else 'white');cell.get_text().set_color(DARK)

fig.text(.035,.952,'TRITON V07 / BẢN VẼ CẤU TRÚC VÀ KÍCH THƯỚC',fontsize=25,fontweight='bold',color=DARK)
fig.text(.035,.911,'Part bổ sung: tấm phẳng 95 × 68 × 6 • gầm 35 • 4 chân dùng lỗ ngoài nắp cũ • một khối CAD • đơn vị mm',fontsize=12,color=BLUE)
# Bottom explanatory strip: all essential assumptions are part of the image.
fig.add_artist(plt.Line2D([.035,.965],[.215,.215],transform=fig.transFigure,color='#b8cbd8',lw=1))
fig.text(.035,.189,'CẤU TRÚC & ĐƯỜNG TRUYỀN LỰC',fontweight='bold',fontsize=11,color=DARK)
fig.text(.035,.165,'Pi + gá lắp tay → tấm phẳng 6 mm → 4 chân nghiêng → bàn chân 3 mm → vít → kết cấu Triton.',fontsize=10,color=DARK)
fig.text(.035,.141,'Bản CAD đặc, chưa chỉ định infill. Khi in FDM cần chọn hướng in/support và cấu trúc thành theo vật liệu thực tế.',fontsize=9,color=DARK)
fig.text(.035,.117,'Vít chân: chưa chốt chiều dài/ren Halo. Ø2,4 là lỗ thoáng M2 mới; lỗ xuyên nắp cũ Ø2,7, không cần khoan nắp.',fontsize=9,color=DARK)
fig.text(.035,.093,'Điều kiện không cấn: Dmax thiết bị + đầu cắm/dây + phần vít mới nhô xuống + khe hở ≤35 mm; cần kiểm tra chân và LCD nghiêng.',fontsize=9,color=AMBER)
fig.text(.035,.069,'Tính sơ bộ tấm nguyên: nhịp 90, rộng 68, dày 6; tải 18,826 N; E giả thiết 600 MPa → võng ≈0,389 mm. Chưa kiểm định toàn gá.',fontsize=9,color=DARK)
fig.text(.035,.045,'BẢN XEM XÉT / MẪU THỬ • Không lấy tỷ lệ ảnh làm thước. Khoan/khoét có thể đổi độ cứng. Chưa kiểm tra lắp toàn headset thực tế.',fontsize=9,color=AMBER)
fig.savefig(OUT/'V07_detailed_structure_and_dimensions.png',dpi=180,facecolor='white')
fig.savefig(OUT/'V07_detailed_structure_and_dimensions.svg',facecolor='white')
plt.close(fig)
print(OUT/'V07_detailed_structure_and_dimensions.png')
