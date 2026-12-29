"""Blender 5.1. Original teleport array retrofit. Centre on existing Outpost (96,0.1,112), no collision."""
from pathlib import Path
import bpy,bmesh,math,random
from mathutils import Matrix,Vector
out=Path(__file__).resolve().parents[1]/'assets/Models/Metro'
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bm=bmesh.new()
mats=[]
def metal(name,c,metal=.55,glow=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF')
 p.inputs['Base Color'].default_value=(*c,1)
 p.inputs['Roughness'].default_value=.37
 p.inputs['Metallic'].default_value=metal
 if glow:
  p.inputs['Emission Color'].default_value=(*c,1)
  p.inputs['Emission Strength'].default_value=glow
 mats.append(m)
 return len(mats)-1
ink=metal('Carbon ceramic',(.018,.024,.036))
body=metal('Ballistic steel',(.078,.094,.121))
silver=metal('Brushed aluminium',(.31,.368,.43))
white=metal('Porcelain armor',(.63,.655,.68),.24)
paint=metal('Vermilion enamel',(.495,.027,.022),.28)
red=metal('Vermilion neon',(1,.012,.006),0,3.8)
cyan=metal('Ion discharge',(.015,.63,1),0,3.4)
ice=metal('Arc core',(.56,.93,1),0,3)
tau=math.tau
def rot(a):return Matrix.Rotation(a,4,'Z')
def pitch(a):return Matrix.Rotation(a,4,'X')
def roll(a):return Matrix.Rotation(a,4,'Y')
def pos(x,y,z):return Matrix.Translation((x,y,z))
frame=Matrix.Identity(4)
def box(m,x,y,z,w,d,h,tilt=0,slope=0,bevel=0):
 r=bmesh.ops.create_cube(bm,size=1)
 vs=r['verts']
 bmesh.ops.transform(bm,verts=vs,matrix=frame@pos(x,y,z)@roll(tilt)@pitch(slope)@Matrix.Diagonal((w,d,h,1)))
 for v in vs:
  for f in v.link_faces:f.material_index=m
 if bevel:
  edges=list({e for v in vs for e in v.link_edges})
  bevelled=bmesh.ops.bevel(bm,geom=edges,offset=bevel,segments=1,affect='EDGES')
  for f in bevelled['faces']:f.material_index=m
def ring(m,r,z,w,h,count=48,phase=0,gap=.012,skip=()):
 global frame
 home=frame
 for j in range(count):
  if j in skip:continue
  frame=home@rot(phase+j*tau/count)
  box(m,0,-r,z,2*r*math.tan(math.pi/count)*(1-gap),w,h)
 frame=home
a=0
def sign(label,x,y,z,w,h,i=ice):
 ob=bpy.data.curves.new(label,'FONT')
 ob.body=label
 ob.align_x=ob.align_y='CENTER'
 ob.resolution_u=2
 obj=bpy.data.objects.new(label,ob)
 bpy.context.collection.objects.link(obj)
 bpy.context.view_layer.update()
 me=bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
 xs=[v.co.x for v in me.vertices];ys=[v.co.y for v in me.vertices]
 me.transform(rot(a)@Matrix.Translation((x,y,z))@Matrix.Rotation(math.pi/2,4,'X')@Matrix.Diagonal((w/(max(xs)-min(xs)),h/(max(ys)-min(ys)),1,1))@Matrix.Translation((-(min(xs)+max(xs))/2,-(min(ys)+max(ys))/2,0)))
 for f in me.polygons:f.material_index=i
 bm.from_mesh(me)
 bpy.data.objects.remove(obj,do_unlink=True)
 bpy.data.meshes.remove(me)

# Recessed heat shield follows the original 50 m roofline above the windows.
for m,r,z,w,h in [(ink,24.85,7.22,.96,1.1),(body,24.7,7.78,.91,.23),(silver,25.39,7.9,.14,.18),(red,25.36,7.12,.09,.089),(ink,17.8,7.68,1.15,.43),(cyan,17.8,7.93,.22,.06)]:
 ring(m,r,z,w,h,48,skip=range(21,28))
for j in range(16):
 if j in (7,8,9):continue
 frame=rot(tau*j/16)
 # Near-oblique shoulders and white stripes silhouette against the sky.
 box(ink,0,-19.7,7.95,2.68,10.62,.58,bevel=.15)
 box(white if j%2==0 else body,0,-20.58,8.51,2.24,8.14,.57,slope=-.076,bevel=.22)
 box(paint,0,-23.19,8.92,2.28,.68,.24,slope=-.076)
 for k in [-1,1]:
  box(silver,1.39*k,-20,8.23,.12,8.5,.22)
  box(red,1.39*k,-21,8.37,.071,6.09,.08)
 for k in range(6):box(ink,0,-17.74-k*.41,8.66+k*.032,1.36,.18,.14,slope=-.076)
 # Magnetic braces stop at the eave, well above walking clearance.
 box(body,0,-25.23,7.22,2.07,1.25,1.66,bevel=.21)
 box(ink,0,-25.89,7.22,1.55,.15,.96)
 for k in [-1,0,1]:box(red,k*.39,-25.991,7.22,.155,.07,.57,tilt=.38)
 if j not in (0,):
  for s in [-1,1]:
   box(body,s*2.96,-22.68,5.99,.46,1.28,1.8,slope=-.21,bevel=.11)
   box(silver,s*2.96,-23.22,5.95,.21,.23,1.54,slope=-.21)
# Recessed doors retain the exact original 5 m clear span and 5.64 m header.
frame=Matrix.Identity(4)
for s in [-1,1]:
 box(body,3.22*s,-13.99,3.33,1.04,.46,5.28,bevel=.14)
 box(ink,3.22*s,-14.22,3.3,.79,.085,4.84)
 box(cyan,2.91*s,-14.28,3.24,.091,.057,4.52)
 for j in range(8):
  box(silver if j%3 else red,3.37*s,-14.29,1.58+.45*j,.35,.09,.14,tilt=-s*.36)
box(ink,0,-14.13,6.23,7.41,.51,.93,bevel=.12)
sign('EXODUS   /   01',0,-14.41,6.21,5.13,.49,ice)
# An outer sign canopy supported from the roof with no ground-level posts.
box(body,0,-24.82,7.98,13.8,2.88,2.58,bevel=.36)
box(ink,0,-26.29,7.98,12.84,.26,2.16,bevel=.11)
sign('OUTPOST',0,-26.47,8.2,7.82,1.02,ice)
sign('P R O J E C T      E X O D U S',0,-26.47,7.38,5.69,.26,red)
for s in [-1,1]:
 box(red,s*4.87,-26.475,7.39,2.21,.068,.061)
 box(paint,s*6.4,-25.12,8,.75,2.84,2.17,bevel=.12)
 for i in range(3):box(red,s*6.41,-26.59,7.51+i*.49,.48,.071,.14)
# Roof induction coils, separated contacts and radial fins.
for m,r,z,w,h in [(ink,11.3,9.76,2.41,.96),(silver,10.2,10.31,.26,.21),(body,8.3,10.51,2.37,1.32),(cyan,8.3,11.21,.19,.08),(ink,5.5,11.36,2.65,1.36),(red,5.5,12.08,.12,.06),(cyan,4.73,12.11,.38,.17)]:
 ring(m,r,z,w,h,40,gap=.002)
for j in range(12):
 frame=rot(tau*j/12)
 box(body,0,-10.7,9.17,2,6.9,1.92,slope=.29,bevel=.26)
 box(white,0,-10.6,10.28,1.51,6.24,.43,slope=.29,bevel=.16)
 box(ink,0,-10.6,10.54,.46,5.57,.14,slope=.29)
 box(red if j%3==0 else cyan,0,-10.6,10.63,.16,5.32,.073,slope=.29)
# Twin oblique gyroscopes and illuminated slotted crowns around the existing spire.
for t in [-1,1]:
 base=pos(0,0,19.58)@rot(t*.4)@pitch(t*1.08)
 frame=base
 radius=8.8 if t==1 else 7.25
 ring(ink,radius,0,.84,.63,48,gap=.003)
 ring(cyan if t==1 else red,radius-.47,0,.12,.39,48,gap=.005)
 ring(silver,radius+.43,0,.11,.48,48,gap=.03)
 for j in range(16):
  frame=base@rot(j*tau/16)
  box(white if j%4==0 else body,0,-radius,0,1.24,1.4,1.08,bevel=.16)
  box(ice,0,-radius-.74,0,.7,.08,.15)
  for face in [-1,1]:
   box(ink,0,-radius,.563*face,.83,.69,.06)
   box(cyan if t==1 else red,0,-radius,.602*face,.52,.11,.025)
frame=Matrix.Identity(4)
for j in range(4):
 ring(ice if j==3 else cyan,1.42-j*.19,25+j*.84,.095,.106,24,gap=.08)
# Rear annex, with its windows and existing door left untouched.
box(ink,0,29.89,10.51,19.22,.52,1.04,bevel=.12)
for s in [-1,1]:
 box(red,5.6*s,30.19,10.55,7.56,.11,.095)
 box(body,7.31*s,25,11.41,2.54,6.8,1.18,bevel=.23)
 for j in range(9):box(silver,s*7.31,22.8+j*.56,12.03,1.98,.16,.12)
a=math.pi
sign('01',0,-30.19,10.55,1.26,.76,ice)
mesh=bpy.data.meshes.new('Outpost')
bm.to_mesh(mesh);bm.free()
for m in mats:mesh.materials.append(m)
obj=bpy.data.objects.new('Outpost',mesh)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.context.view_layer.update()
assert all(v.co.z>4.92 or abs(v.co.x)>2.5 for v in mesh.vertices)
print('Portal triangles',len(mesh.loop_triangles),obj.dimensions)
bpy.ops.export_scene.gltf(filepath=str(out/'TeleportHouse.glb'),use_selection=True,export_format='GLB',export_animations=False,export_yup=True)

