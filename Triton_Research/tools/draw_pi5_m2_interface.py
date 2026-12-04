"""Engineering review sheet: dimensioned Pi interface and M2 fastener stack.

This does not establish mounting feet on the full Triton assembly. The source
photo is shown unchanged to keep that distinction visible to the reviewer.
"""
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle,Circle,Polygon
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'Triton_Research/images'
BLUE='#12658d'; GREEN='#19845d'; DARK='#21394c'; AMBER='#9b6518'; GREY='#697b8c'
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9})
fig=plt.figure(figsize=(17,12),facecolor='white')
gs=fig.add_gridspec(2,2,height_ratios=[1.05,1],left=.045,right=.96,top=.86,bottom=.13,hspace=.26,wspace=.19)

def dimension(ax,p1,p2,text,offset=0,vertical=False):
    x1,y1=p1;x2,y2=p2
    kw=dict(arrowstyle='<->',color=DARK,lw=.85,shrinkA=0,shrinkB=0)
    if vertical:
        x=x1+offset
        for y in (y1,y2):ax.plot([x1,x],[y,y],color=GREY,lw=.45)
        ax.annotate('',(x,y1),(x,y2),arrowprops=kw)
        ax.text(x+1,(y1+y2)/2,text,rotation=90,ha='left',va='center',color=DARK,fontsize=8)
    else:
        y=y1+offset
        for x in (x1,x2):ax.plot([x,x],[y1,y],color=GREY,lw=.45)
        ax.annotate('',(x1,y),(x2,y),arrowprops=kw)
        ax.text((x1+x2)/2,y+1.3,text,ha='center',color=DARK,fontsize=8)

def note(ax,text,xy,xytext,color=DARK):
    ax.annotate(text,xy=xy,xytext=xytext,textcoords='data',fontsize=8,color=color,
                arrowprops=dict(arrowstyle='-',lw=.75,color=color),va='center')

ax=fig.add_subplot(gs[0,0]);ax.set_aspect('equal')
ax.set_title('A / MẶT BẰNG KHAY Pi — mm',loc='left',fontweight='bold',fontsize=12,pad=12)
ax.add_patch(Rectangle((0,0),95,68,fc='#f1f7fa',ec=BLUE,lw=1.4))
# The continuous outline is the proposed carrier envelope; inner structure
# depends on underside components and is deliberately not dimensioned here.
ax.add_patch(Rectangle((5,6),85,56,fill=False,ec=GREEN,lw=1.4,ls='--'))
holes=[(8.5,9.5),(66.5,9.5),(8.5,58.5),(66.5,58.5)]
for i,(x,y) in enumerate(holes,1):
    ax.add_patch(Circle((x,y),1.2,fc='white',ec=BLUE,lw=1))
    ax.plot([x-2,x+2],[y,y],color=GREY,lw=.5)
    ax.plot([x,x],[y-2,y+2],color=GREY,lw=.5)
    ax.text(x+2.5,y-3.4,f'H{i}',color=BLUE,fontsize=8)
ax.text(49,37,'PCB Pi 5\n85 × 56',ha='center',va='center',fontsize=12,color=GREEN,fontweight='bold')
ax.text(49,24,'4 × Ø2,4 THÔNG QUA\n(kích thước lỗ sau hoàn thiện)',ha='center',color=BLUE,fontsize=8)
dimension(ax,(0,68),(95,68),'95 — khay đề xuất',offset=9)
dimension(ax,(0,0),(0,68),'68 — khay đề xuất',offset=-10,vertical=True)
dimension(ax,(8.5,9.5),(66.5,9.5),'58 — tâm lỗ',offset=-17)
dimension(ax,(66.5,9.5),(66.5,58.5),'49 — tâm lỗ',offset=36,vertical=True)
dimension(ax,(0,0),(8.5,0),'8,5',offset=-17)
ax.plot(0,0,'o',color=DARK,ms=3);ax.text(1,-4,'O(0;0)',fontsize=8,color=DARK)
ax.text(0,-26,'Tọa độ H1…H4 từ O: (8,5;9,5), (66,5;9,5), (8,5;58,5), (66,5;58,5)',fontsize=8,color=DARK)
ax.set(xlim=(-16,118),ylim=(-29,85));ax.axis('off')

ax=fig.add_subplot(gs[0,1]);ax.set_aspect('equal')
ax.set_title('B / MẶT CẮT MỘT ĐIỂM GIỮ Pi',loc='left',fontweight='bold',fontsize=12,pad=12)
# z=0 is the underside of the local mounting pad. Each length is represented
# in real millimetres, so screw projection and driver clearance agree.
layers=[(-7,0,14,3,'#b8d9ea'),(-3,3,6,6,'#dccbaa'),(-10,9,20,1.6,GREEN),
        (-2.5,10.6,5,.5,'#e7e8e3'),(-2.5,-.3,5,.3,'#bec5ca'),(-2,-3.1,4,2.8,'#a9b3ba')]
for x,y,w,h,c in layers:ax.add_patch(Rectangle((x,y),w,h,fc=c,ec=DARK,lw=.7))
ax.add_patch(Rectangle((-1.2,0),2.4,3,fc='white',ec=DARK,lw=.5))
ax.add_patch(Rectangle((-1, -4.9),2,16,fc='#d5dbe0',ec=DARK,lw=.65))
ax.add_patch(Rectangle((-1.2,3),2.4,6,fill=False,ec=DARK,lw=.5))
ax.add_patch(Rectangle((-1.35,9),2.7,1.6,fill=False,ec=DARK,lw=.5))
ax.add_patch(Rectangle((-1, -3.1),2,2.8,fc='#d5dbe0',ec=DARK,lw=.4))
ax.add_patch(Rectangle((-2,11.1),4,1.6,fc='#bbc5cc',ec=DARK,lw=.7))
ax.add_patch(Rectangle((-8,-10),16,2,fc='#ece3d3',ec=AMBER,lw=.6,hatch='//'))
ax.plot([-9,9],[-8,-8],color=AMBER,ls='--',lw=.8)
note(ax,'Đầu vít minh họa\nM2×16, dài dưới đầu',(-2,12),(-25,13))
note(ax,'Đệm cách điện 0,5',(-2.5,10.8),(-25,10.2))
note(ax,'PCB 1,6 (giả thiết)',(10,9.8),(13,10.8))
note(ax,'Trụ trơn cách điện\ncao 6,0', (3,6),(13,6.5))
note(ax,'Pad cục bộ dày 3,0',(7,1.5),(13,2))
note(ax,'Đệm 0,3 + Nyloc 2,8',(-2,-1.4),(-25,-1))
note(ax,'Đầu vít thừa 1,8',(-1,-4.3),(-25,-5.1))
note(ax,'Đỉnh linh kiện driver\n(vị trí dự trù)',(8,-8),(13,-8.6),AMBER)
dimension(ax,(-7,-8),(-7,0),'8,0 tối thiểu mục tiêu',offset=-5,vertical=True)
dimension(ax,(0,-8),(0,-4.9),'3,1',offset=7,vertical=True)
ax.text(-25,-14.5,'Tổng tới hết đai ốc: 14,2 → M2×16 dư 1,8 mm.\nCần kiểm tra stack thật và khoảng trống PCB trước chế tạo.',fontsize=8,color=DARK)
ax.set(xlim=(-27,38),ylim=(-17,17));ax.axis('off')

ax=fig.add_subplot(gs[1,0])
ax.set_title('C / CỤM TRITON GỐC — ĐỐI CHIẾU VỊ TRÍ',loc='left',fontweight='bold',fontsize=12,pad=12)
photo=Image.open(OUT/'reference_BuiltView.jpg')
ax.imshow(photo);ax.axis('off')
ax.text(.5,-.055,'Ảnh tác giả: BuiltView.jpg • Gá Pi dự kiến phía trên driver.\nChân gá vào Triton chưa được xác lập tọa độ trên bản này.',
        transform=ax.transAxes,ha='center',va='top',fontsize=8,color=DARK)

ax=fig.add_subplot(gs[1,1]);ax.axis('off')
ax.set_title('D / QUY CÁCH VÀ PHẠM VI BẢN VẼ',loc='left',fontweight='bold',fontsize=12,pad=12)
rows=[['Ren liên kết mới','M2 × 0,4'],['Lỗ trên gá mới','Ø2,4 sau hoàn thiện'],
      ['Vít giữ Pi (phương án trụ trơn)','4 × M2×16, dự kiến'],['Đai ốc giữ Pi','4 × M2 Nyloc, cao 2,8'],
      ['Đệm dưới pad','4 × ID2,2 / OD5 / dày0,3'],['Trụ cách điện','4 × cao6; bore cho M2'],
      ['Pad tại lỗ','3 mm; kết cấu xung quanh chưa chốt'],['Độ sâu thanh/gân sơ bộ','8 mm cho nhịp giả thiết 70 mm'],
      ['Chân gá vào Triton','CHƯA CHỐT: vị trí, lỗ và vít'],['Chiều cao toàn cụm','CHƯA CHỐT: cần bo/quạt/cáp thật']]
table=ax.table(cellText=rows,colWidths=[.51,.49],cellLoc='left',bbox=[0,.22,1,.77]);table.auto_set_font_size(False);table.set_fontsize(9)
for (r,c),cell in table.get_celld().items():
    cell.set_edgecolor('#c7d2da');cell.set_linewidth(.55)
    cell.set_facecolor('#f0f6fa' if r%2==0 else 'white')
    cell.get_text().set_color(AMBER if r>=8 else DARK)
ax.text(0,.13,'Tải giả thiết: cụm 150 g; 3g; kéo cáp 5 N; nhân tải 2.\nCác giá trị này dùng sàng lọc, cần cập nhật theo cụm thực tế.',fontsize=9,color=DARK)
ax.text(0,.035,'Chưa có tọa độ chân gá / kiểm tra giao thoa toàn cụm.\nBản này dùng xem xét giao tiếp Pi–M2, chưa dùng đặt in hoặc khoan lắp.',fontsize=9,color=AMBER)

fig.text(.045,.95,'TRITON / GIAO TIẾP GÁ Pi 5 — VÍT M2',fontsize=23,fontweight='bold',color=DARK)
fig.text(.045,.907,'V04-R1 • Bản vẽ xem xét thiết kế • Đơn vị mm • Không đo kích thước bằng tỷ lệ ảnh',fontsize=11,color=BLUE)
fig.text(.045,.078,'ĐƯỜNG TRUYỀN LỰC ĐỀ XUẤT: Pi → trụ cách điện → khay/gân → chân cầu ngoài PCB → kết cấu Triton.',fontsize=10,color=DARK)
fig.text(.045,.046,'Cần chốt trước phát hành: vị trí chân trên cụm lắp, hình bao driver/cáp, bộ quạt, vật liệu và hướng in; kiểm tra cản khay LCD nghiêng.',fontsize=9,color=AMBER)
fig.savefig(OUT/'10_pi5_M2_interface_review_v04.png',dpi=170,facecolor='white')
fig.savefig(OUT/'10_pi5_M2_interface_review_v04.svg',facecolor='white')
plt.close(fig)
print(OUT/'10_pi5_M2_interface_review_v04.png')
