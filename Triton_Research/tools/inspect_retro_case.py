from pathlib import Path
import numpy as np
import trimesh
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

ROOT=Path(__file__).resolve().parents[2]
path=ROOT/'Triton_Research/Pi5_Flat_Addon_V07/Retro Pi Case - Bottom (IO Pins).3mf'
OUT=ROOT/'Triton_Research/Pi5_Retro_Case_V08';OUT.mkdir(exist_ok=True)
scene=trimesh.load(path)
m=scene.to_geometry()
m.apply_translation(-m.bounds[0])
m.export(OUT/'retro_case_original_normalized_REFERENCE.stl')
print('NORMALIZED BOUNDS',m.bounds.tolist(),'VOLUME',m.volume)
fig=plt.figure(figsize=(14,9),facecolor='white')
for i,(elev,azim) in enumerate([(35,-60),(35,120),(5,-90),(5,0)],1):
 ax=fig.add_subplot(2,2,i,projection='3d')
 light=np.array([-.4,-.6,1.]);light/=np.linalg.norm(light)
 colors=np.array([.1,.55,.75])[None,:]*(.55+.45*np.maximum(0,m.face_normals@light))[:,None]
 ax.add_collection3d(Poly3DCollection(m.triangles,facecolors=colors,edgecolor='none'))
 ax.set(xlim=(-3,96),ylim=(-3,64),zlim=(-3,30));ax.set_box_aspect((99,67,33));ax.view_init(elev,azim);ax.axis('off')
 ax.set_title(f'Source case — elev {elev}, azim {azim}')
fig.tight_layout();fig.savefig(OUT/'source_case_inspection.png',dpi=125);plt.close(fig)
for z in (.5,1.5,2.5,3.5,5,8,12,16,20,24):
 section=m.section(plane_origin=[0,0,z],plane_normal=[0,0,1])
 print('SECTION',z)
 if section is not None:
  for loop in section.discrete:
   lo,hi=loop.min(0),loop.max(0)
   print('n',len(loop),'lo',lo[:2].round(3).tolist(),'hi',hi[:2].round(3).tolist())
