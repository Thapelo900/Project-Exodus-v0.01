"""Blender 5.1, six-metre wind-combed grass patch. Units in metres."""
from pathlib import Path
import bpy,math,random
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
r=random.Random(824)
v=[];f=[];tones=[]
for i in range(40):
 x,y=r.uniform(-2.58,2.58),r.uniform(-2.58,2.58)
 if x*x+y*y>8.45:continue
 lush=r.random()
 for j in range(r.randint(7,13)):
  a=r.random()*math.tau
  d=r.uniform(.035,.156)
  h=.15+(.29 if i%7==0 else .22)*r.random()
  root=Vector((x+d*math.cos(a),y+d*math.sin(a),-.012))
  tangent=Vector((-math.sin(a),math.cos(a),0))*r.uniform(.013,.027)
  bend=Vector((math.cos(a)*.102+.067,math.sin(a)*.12,0))
  neck=root+bend*.31+Vector((0,0,h*.54))
  tip=root+bend+Vector((0,0,h+.012))
  n=len(v);v.extend([root-tangent,root+tangent,neck+tangent*.63,neck-tangent*.63,tip])
  f.extend([(n,n+1,n+2,n+3),(n+3,n+2,n+4)])
  tones.extend([0 if lush<.62 else 1,2 if lush<.62 else 3])
mesh=bpy.data.meshes.new('Meadow')
mesh.from_pydata(v,[],f)
for name,rgb in [('Thyme',(.065,.091,.028)),('Rush',(.133,.128,.037)),('Sedge',(.168,.204,.049)),('Dry straw',(.302,.244,.088))]:
 m=bpy.data.materials.new(name)
 m.diffuse_color=(*rgb,1)
 m.roughness=.9
 m.use_backface_culling=False
 mesh.materials.append(m)
for p,t in zip(mesh.polygons,tones):p.material_index=t
o=bpy.data.objects.new('Meadow',mesh);bpy.context.collection.objects.link(o)
out=Path(__file__).resolve().parents[1]/'assets/Models/Metro/Meadow.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=False,export_yup=True)
print('Meadow',len(v),len(f),o.dimensions)

