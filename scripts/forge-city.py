"""Blender 5.1: metres, Z up. Export one reusable GLB per city module."""
import bpy,bmesh,math,random
from mathutils import Matrix,Vector
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/'assets/Models/Metro'
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(75)
mats=[]
def mat(name,rgb,light=0,alpha=1):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF')
 color=(*rgb,1)
 p.inputs['Base Color'].default_value=color
 p.inputs['Roughness'].default_value=.38
 if light:
  p.inputs['Emission Color'].default_value=color
  p.inputs['Emission Strength'].default_value=light
 if alpha<1:
  p.inputs['Alpha'].default_value=alpha;m.surface_render_method='DITHERED'
 mats.append(m)
for n,c in [('basalt',(.045,.064,.09)),('concrete',(.32,.345,.34)),('titanium',(.115,.168,.21)),('smoked windows',(.02,.08,.135)),('asphalt',(.052,.062,.076)),('bark',(.16,.072,.04)),('fir',(.018,.137,.086)),('moss',(.094,.29,.12)),('lawn',(.07,.177,.09)),('rust',(.35,.104,.026))]:mat(n,c)
mat('argon',(.025,.73,1),2);mat('sodium',(1,.28,.035),2);mat('ivory',(.82,.91,1),.55)
mat('glass',(.19,.74,.91),.22,.38)
mat('crimson',(.7,.025,.026))
bm=bmesh.new()
def add(i,x,y,z,w,d,h,shape=0,angle=0):
 if shape==1:r=bmesh.ops.create_icosphere(bm,subdivisions=1,radius=.5)
 elif shape==2:r=bmesh.ops.create_cone(bm,cap_ends=True,segments=9,radius1=.5,radius2=.025,depth=1)
 else:r=bmesh.ops.create_cube(bm,size=1)
 vs=r['verts']
 bmesh.ops.transform(bm,verts=vs,matrix=Matrix.Translation((x,y,z))@Matrix.Rotation(angle,4,'Z')@Matrix.Diagonal((w,d,h,1)))
 for v in vs:
  for f in v.link_faces:f.material_index=i
def export(name,wind=0):
 global bm
 mesh=bpy.data.meshes.new(name);bm.to_mesh(mesh);bm.free();bm=bmesh.new()
 for m in mats:mesh.materials.append(m)
 o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 if wind:
  o.shape_key_add(name='Basis')
  k=o.shape_key_add(name='Wind')
  for v in k.data:
   x,y,z=v.co
   if wind==1:v.co.x+=.24*(z/7)**2
   elif x>.09:v.co.y+=.46*math.sin(x*2.5+.5*z)*(x/3)
  for f,a in [(1,0),(29,1),(57,0)]:
   k.value=a;k.keyframe_insert('value',frame=f)
 bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),use_selection=True,export_format='GLB',export_animations=bool(wind),export_yup=True)
 o.location=(len(bpy.data.objects)%5*20,len(bpy.data.objects)//5*20,0)
for i,name in enumerate(['Spire','Habitat','Foundry']):
 # Standard plot 10 by 10, height 30 m. Stepped skyline and rooftop mechanical equipment.
 tint=[10,11,12][i]
 add(0,0,0,1.7,10,10,3.4)
 for face in range(4):
  a=face*math.pi/2
  def band(m,x,y,z,w,d,h):add(m,x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a),z,w,d,h,0,a)
  band(2,0,-5,2.85,9.9,.28,.55)
  band(tint,0,-5.15,2.84,6.7,.04,.095)
  for x in [-3,0,3]:band(3,x,-5,1.32,2.62,.07,2.36)
 for j in range(10):
  z=4.4+2.38*j
  w=9.45-(1.45 if j>6+i else 0)
  add(3,0,0,z,w,w,2.3)
  add(2 if j%3 else 1,0,0,z+.98,w+.34,w+.34,.35)
  for sign in [-1,1]:
   for a in [0,math.pi/2]:
    def line(m,x,y,w,h):add(m,x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a),z,w,.08,h,0,a)
    line(tint if (j+sign+i)%4==0 else 2,sign*1.4,sign*w/2,3.4,.19)
    if i==1:line(1,0,sign*w/2,6.3,.47)
 for x in [-4.55,4.55]:
  for y in [-4.55,4.55]:
   add(2,x,y,14.8,.52,.52,23)
   add(tint,x*1.055,y,15,.06,.23,21)
 add(0,0,0,27,7,7,1.8)
 add(2,1,1,28.3,3.8,4,1.3)
 add(tint,-2,-2,28.9,.12,.12,2.2)
 export(name)
add(13,0,0,1.5,6,.08,3)
for x in [-2.95,0,2.95]:add(2,x,0,1.5,.08,.14,3)
add(10,0,0,.8,6,.1,.035)
export('Screen')
for i in range(2):
 add(5,0,0,1.83,.48,.46,3.68)
 if i==0:
  for k in range(5):
   w=4.3-k*.6
   add(6+k%2,0,0,2.7+k*.87,w,w,3.1,2,k*.76)
 else:
  for k in range(9):
   a=k*2.4;r=1.45 if k<7 else .38
   add(6+k%2,r*math.cos(a),r*math.sin(a),3.9+k*.24,3.4,3.2,3.3,1,a)
 export(['Pine','Canopy'][i],1)
for i in range(8):
 x=.24+.36*i
 add(14 if i<6 else 0,x,.10*math.sin(2*x),5.6,.375,.045,1.66)
 add(12,x,.10*math.sin(2*x),5.65,.375,.061,.16 if i!=2 else 1.25)
add(2,0,0,3.4,.14,.14,6.8);add(11,0,0,6.84,.23,.23,.26,1)
export('Standard',2)
add(4,0,0,-.06,9,10,.12)
for side in [-1,1]:
 add(1,4*side,0,.04,1,10,.08)
 add(12,3.26*side,0,.01,.09,10,.018)
 for j in [-3,0,3]:add(11,.12*side,j,.012,.055,1.65,.02)
export('Street')
add(8,0,0,-.045,12,12,.09)
for side in [-1,1]:add(1,side*4,0,.015,.9,12,.03)
export('Garden')
add(2,0,0,.64,1.8,1.45,1.28)
for x in [-.73,.73]:add(9,x,0,.65,.21,1.54,1.34)
add(11,0,0,.86,1.22,1.48,.085)
export('Cargo')
add(2,0,0,2.8,.15,.15,5.6);add(2,.8,0,5.6,1.8,.17,.22);add(12,1.1,0,5.45,1.24,.24,.09)
export('Lamp')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'scripts/Exodus-Metro.blend'))
