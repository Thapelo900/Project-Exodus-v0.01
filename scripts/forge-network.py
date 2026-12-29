"""Connected asphalt, pedestrian curbs and parking courts. Blender Z up; scene mirrors GLTF x."""
import bpy,json,math,random
from pathlib import Path
root=Path(__file__).resolve().parents[1]
tiles=json.loads((root/'src/shared/roadLevels.ts').read_text().split('[][]=')[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
verts=[];faces=[];shades=[]
def tri(a,b,c,m):
 i=len(verts);verts.extend([a,b,c]);faces.append((i,i+1,i+2));shades.append(m)
random.seed(42)
for x,z,mask,*h in tiles:
 def pt(a,b,t=0):
  u,v=1+a/5,1+b/5
  i,j=min(1,int(u)),min(1,int(v))
  k=i+j*3;u-=i;v-=j
  y=h[k]*(1-u-v)+h[k+1]*u+h[k+3]*v if u+v<=1 else h[k+4]*(u+v-1)+h[k+1]*(1-v)+h[k+3]*(1-u)
  return (240-x-a,240-z-b,y/100+t)
 def rect(a,b,c,d,m,t=.01):
  A,B,C,D=pt(a,b,t),pt(c,b,t),pt(c,d,t),pt(a,d,t)
  tri(A,B,D,m);tri(B,C,D,m)
 for a in [-5,0]:
  for b in [-5,0]:rect(a,b,a+5,b+5,0,0)
 for i in range(4):
  def turn(a,b):return [(a,b),(-b,a),(-a,-b),(b,-a)][i]
  def box(a,b,c,d,m,t=.01):
   A,B,C,D=[pt(*turn(*p),t) for p in [(a,b),(c,b),(c,d),(a,d)]]
   tri(A,B,D,m);tri(B,C,D,m)
  box(3.5,3.5,5,5,1,.018)
  if mask&(1<<i):
   for s in [-3.32,3.32]:box(3.56,s-.043,5,s+.043,2)
   if mask in (5,10):
    for s in [-.11,.11]:
     for r in [.1,3.1]:box(r,s-.04,r+1.65,s+.04,3)
   elif mask.bit_count()==1:
    for s in [-2.85,-1.25,.35,1.95]:box(-3.22,s,-.5,s+.075,2)
    box(-3.24,-2.85,-3.16,2,2)
   else:
    for j in range(-5,6):box(3.68,j*.56-.145,4.6,j*.56+.145,2)
    box(3.34,-3.18,3.43,-.15,2)
  else:
   for k in range(4):box(3.5,-3.5+k*1.75,5,-1.77+k*1.75,1,.018)
   box(3.49,-3.5,3.61,3.5,2,.024)
   if mask.bit_count()==1:
    for j in range(-4,5):box(3.2,j*.75,3.44,j*.75+.37,3,.025)
   A,B=pt(*turn(5,-5)),pt(*turn(5,5))
   C,D=(*B[:2],B[2]-.65),(*A[:2],A[2]-.65)
   tri(A,D,B,4);tri(B,D,C,4)
 for k in range(20):
  a,b=random.uniform(-3,3),random.uniform(-3,3)
  rect(a,b,a+.03+random.random()*.13,b+random.random()*.43,4 if k%2 else 5,.004)
mesh=bpy.data.meshes.new('Exodus streets')
mesh.from_pydata(verts,[],faces)
for name,rgb in [('Asphalt',(.058,.066,.073)),('Paving',(.21,.226,.22)),('Chalk',(.61,.59,.49)),('Safety',(.76,.41,.09)),('Tar',(.035,.044,.049)),('Gravel',(.08,.086,.089))]:
 m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);m.roughness=.93;mesh.materials.append(m)
mesh.polygons.foreach_set('material_index',shades)
o=bpy.data.objects.new('District roads',mesh);bpy.context.collection.objects.link(o)
bpy.ops.export_scene.gltf(filepath=str(root/'assets/Models/Metro/Network.glb'),export_format='GLB',export_yup=True)
