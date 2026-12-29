"""Run blender --background --python scripts/forge-urban.py. Metric Z-up kit."""
import bpy,bmesh,math,random
from mathutils import Matrix
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'assets/Models/Metro'
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(814)
# A packed, seamless rain and corrosion map keeps weathering independent of runtime shaders.
import numpy as np
n=192
yy,xx=np.mgrid[:n,:n]/n
noise=np.random.default_rng(714)
def layer(wx,wy):
 v=noise.normal(0,1,(wy,wx))
 x,y=xx*wx,yy*wy
 i,j=x.astype(int),y.astype(int)
 u,w=x-i,y-j
 return ((1-u)*v[j,i]+u*v[j,(i+1)%wx])*(1-w)+((1-u)*v[(j+1)%wy,i]+u*v[(j+1)%wy,(i+1)%wx])*w
stain=np.clip(.18*layer(49,3)+.15*layer(117,8)+.25*layer(9,5),0,.74)
grit=np.clip(.92+.09*layer(13,16)+.11*layer(122,93)-stain,.18,1)
img=bpy.data.images.new('Oxide',width=n,height=n,alpha=False)
img.pixels.foreach_set(np.stack([grit,grit*(1-stain*.33),grit*(1-stain*.46),np.ones_like(grit)],axis=-1).astype('float32').ravel())
img.update()
img.pack()
mats=[]
factors={}
def mat(name,rgb,rough=.6,metal=0,glow=0):
 m=bpy.data.materials.new(name)
 m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF')
 p.inputs['Base Color'].default_value=(*rgb,1)
 if not glow and name!='Insulated glazing':
  tex=m.node_tree.nodes.new('ShaderNodeTexImage')
  tex.image=img
  factors[name]=[*rgb,1]
  m.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
  # Base-color factor is set directly on each exported material.
 p.inputs['Metallic'].default_value=metal
 p.inputs['Roughness'].default_value=rough
 if glow:
  p.inputs['Emission Color'].default_value=(*rgb,1)
  p.inputs['Emission Strength'].default_value=glow
 mats.append(m)
 return len(mats)-1
ink=mat('Charcoal',(.021,.025,.03))
slab=mat('Poured concrete',(.265,.245,.216),.83)
steel=mat('Galvanised',(.125,.155,.175),.35,.67)
glass=mat('Insulated glazing',(.031,.097,.13),.12,.55)
shade=mat('Shuttered',(.051,.062,.078),.23,.45)
warm=mat('Occupied',(.84,.525,.23),.28,.16,.6)
ivory=mat('Ivory enamel',(.64,.64,.57))
brass=mat('Patina',(.46,.215,.075),.42,.5)
amber=mat('Amber',(.98,.355,.045),.3,.12,1)
cyan=mat('Cyan',(.05,.56,.67),.3,.12,1.1)
red=mat('Vermilion',(.95,.035,.021),.27,.15,1)
lit=mat('Signage',(.86,.91,.92),.32,.1,1)
taxi=mat('Ochre lacquer',(.87,.43,.025),.32,.44)
bm=bmesh.new()
rot=lambda a: Matrix.Rotation(a,4,'Z')
a=0
def part(i,x,y,z,w,d,h,tilt=0,cyl=False):
 r=bmesh.ops.create_cone(bm,cap_ends=True,segments=12,radius1=.5,radius2=.5,depth=1) if cyl else bmesh.ops.create_cube(bm,size=1)
 mx=rot(a)@Matrix.Translation((x,y,z))@Matrix.Rotation(tilt,4,'X')@Matrix.Diagonal((w,d,h,1))
 bmesh.ops.transform(bm,verts=r['verts'],matrix=mx)
 for v in r['verts']:
  for f in v.link_faces:f.material_index=i
def strip(material,x,y,z,dx,dz,width):
 # Thin planes for peeling paint, repairs, cracks and tape.
 mag=math.hypot(dx,dz)
 u,v=-dz*width/(2*mag),dx*width/(2*mag)
 verts=[bm.verts.new(rot(a)@__import__('mathutils').Vector((px,y,pz))) for px,pz in [(x-u,z-v),(x+dx-u,z+dz-v),(x+dx+u,z+dz+v),(x+u,z+v)]]
 bm.faces.new(verts).material_index=material
def stain(x,y,z,width,height):
 for j in range(7):
  xx=x+rng.uniform(-width,width)*.42
  strip(rng.choice([ink,brass,slab]),xx,y-j*.001,z,rng.uniform(-.03,.03),-rng.uniform(.07,.96)*height,rng.uniform(.03,.14)*width)
def crack(x,y,z,r):
 for j in range(6):
  theta=j*math.pi/3+rng.uniform(-.2,.2)
  dx,dz=r*math.cos(theta),r*math.sin(theta)
  strip(steel,x,y,z,dx*.55,dz*.55,.026)
  strip(ivory,x+dx*.55,y,z+dz*.55,dx*.39+dz*.21,dz*.39-dx*.21,.012)
def sign(label,x,y,z,w,h,i=lit):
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
def export(name,bounds):
 global bm,a
 mesh=bpy.data.meshes.new(name);bm.to_mesh(mesh);bm.free();bm=bmesh.new()
 for m in mats:mesh.materials.append(m)
 mesh.update()
 uv=mesh.uv_layers.new(name='Metric')
 for f in mesh.polygons:
  axis=max(range(3),key=lambda k:abs(f.normal[k]))
  for j in f.loop_indices:
   x,y,z=mesh.vertices[mesh.loops[j].vertex_index].co
   uv.data[j].uv=((y if axis==0 else x)/3.2,(y if axis==2 else z)/3.2)
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
 bpy.ops.object.select_all(action='DESELECT')
 obj.select_set(True);bpy.context.view_layer.objects.active=obj
 bpy.context.view_layer.update()
 for v in mesh.vertices:
  x,y,z=v.co
  assert abs(x)<=bounds[0]/2+.001 and abs(y)<=bounds[1]/2+.001 and -.001<=z<=bounds[2]+.001,(name,x,y,z)
 print(name,len(mesh.loop_triangles),obj.dimensions)
 bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),use_selection=True,export_format='GLB',export_animations=False,export_yup=True)
 import json,struct
 target=out/(name+'.glb')
 raw=target.read_bytes()
 size=struct.unpack_from('<I',raw,12)[0]
 doc=json.loads(raw[20:20+size])
 for material in doc['materials']:
  if material['name'] in factors:
   pbr=material['pbrMetallicRoughness']
   assert 'baseColorTexture' in pbr
   pbr['baseColorFactor']=factors[material['name']]
 header=json.dumps(doc,separators=(',',':')).encode()
 header+=b' '*(-len(header)%4)
 payload=raw[20+size:]
 target.write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(header)+len(payload),len(header),b'JSON')+header+payload)
 a=0
for kind,title,trim,tone in [('Hospital','HOSPITAL',red,ivory),('Mall','ARCADE   MALL',amber,brass),('Offices','AXIS   HQ',cyan,steel)]:
 mall=kind=='Mall';med=kind=='Hospital'
 part(ink,0,0,1.95,9.2,9.2,3.9)
 for side in range(4):
  a=math.pi/2*side
  for x in [-4.24,-1.44,1.44,4.24]:
   part(slab,x,-4.71,1.62,.33,.44,3.24)
   part(steel,x,-4.71,.38,.37,.5,.76)
  for x in [-2.84,0,2.84]:
   part(glass,x,-4.635,1.34,2.42,.07,2.42)
   part(steel,x,-4.70,1.34,.073,.08,2.44)
   part(trim,x,-4.71,1.1,2.4,.04,.06)
   if x:
    for j in range(5):
     part(shade if j%2 else steel,x,-4.74,2.43-j*.15,2.4,.05,.14)
  # Scrap plywood and public notices on the shuttered shopfronts.
  strip(brass,-4.04,-4.794,.47,2.39,1.03,.19)
  strip(slab,-3.95,-4.81,1.64,2.26,-.98,.235)
  for x in [-3.81,-1.92]:
   part(steel,x,-4.84,1.13,.09,.05,1.8)
  part(ivory,-2.94,-4.88,1.27,1.25,.026,.61)
  part(ink,-2.94,-4.902,1.43,1.14,.02,.21)
  sign(['CURFEW','MISSING','EVAC','LOCKDOWN'][side],-2.94,-4.915,1.43,.97,.135)
  for k in range(3):strip(ink,-3.45,-4.913,1.27-.09*k,1.01-k*.08,0,.039)
  crack(.66,-4.695,1.73,.51)
  stain(1.44,-4.966,2.42,.24,1.44)
  part(tone,0,-4.68,3.32,9.33,.34,1.12)
  part(ink,0,-4.86,3.32,6.7,.035,.9)
  sign(title,0,-4.89,3.32,5.25,.55,lit)
  part(steel,0,-4.72,2.68,8.06,.56,.16)
  part(trim,0,-4.991,2.68,7.97,.016,.07)
  if med:
   for x in [-3.94,3.94]:
    part(red,x,-4.89,3.34,.64,.08,.22)
    part(red,x,-4.89,3.34,.22,.085,.64)
  if side%2:
   part(ink,2.8,-4.79,1.06,1.8,.08,1.84)
   for j in range(4):part(steel,2.8,-4.87,.53+j*.24,1.61,.09,.083)
 a=0
 top=3.9
 for j in range(8):
  w=(9.48 if j<4 else 7.4) if mall else ((9.2 if j<6 else 8) if med else 8.56-j//3*.65)
  z=top+1.45
  part(ink,0,0,z,w-.12,w-.12,2.9)
  part(tone if med else steel,0,0,z+1.22,w+.27,w+.27,.46)
  for side in range(4):
   a=math.pi/2*side
   for k in range(5):
    x=(k-2)*w/5
    color=rng.choices([shade,glass,warm],[3,7,1])[0]
    part(color,x,-w/2,z-.15,w/5-.14,.17,1.54 if med else 2.22)
    if rng.random()<.1:crack(x,-w/2-.109,z,.63)
    if rng.random()<.18:stain(x,-w/2-.142,z+.99,.67,1.59)
    if med:part(ivory,x,-w/2,z-.99,w/5,.24,.56)
   if mall:
    if j==2:
     part(ink,0,-4.866,z,8.1,.22,2.7)
     sign(['MARKET','CINEMA','FASHION','FOOD HALL'][side],0,-4.986,z,6,.95,amber)
    else:
     for k in [-1,1]:part(brass,k*w*.34,-w/2-.144,z,.41,.16,2.91)
   if med and j==7:
    part(ink,0,-4.15,z,2.65,.16,2.58)
    part(red,0,-4.26,z,2,.11,.64)
    part(red,0,-4.26,z,.64,.12,2)
   if not mall and not med:
    for k in [-1,1]:
     part(steel,k*w*.46,-w/2-.11,z,.25,.23,2.91)
     part(trim,k*w*.46,-w/2-.24,z,.047,.038,2.91)
   if j in [0,3,7]:part(trim,0,-w/2-.15,z+1.22,w*.86,.04,.065)
  top+=2.9
 a=0
 part(ink,0,0,27.16,w,w,.12)
 if med:
  part(slab,0,0,27.35,9.1,9.1,.29,cyl=True)
  part(ivory,0,0,27.51,7.98,7.98,.045,cyl=True)
  part(shade,0,0,27.54,7.47,7.47,.04,cyl=True)
  for x in [-1.36,1.36]:part(ivory,x,0,27.57,.62,4.65,.04)
  part(ivory,0,0,27.58,2.75,.6,.04)
  for j in range(8):
   a=j*math.pi/4
   part(red,4.26,0,27.55,.13,.13,.15)
 else:
  for x in [-2,1]:
   part(steel,x,1,27.86,2.32,2.94,1.3)
   for y in [.38,1.63]:
    part(ink,x,y,28.57,1.22,1.22,.16,cyl=True)
    for j in range(-3,4):part(slab,x+j*.135,y,28.66,.05,.84,.04)
  for j in range(3):part(brass,-.5,-1.26-j*.3,27.51,5.3,.17,.17)
 a=0
 part(steel,3,3,28.57,.13,.13,2.66)
 part(red,3,3,29.93,.16,.16,.14)
 export(kind,(10,10,30))

part(ink,0,0,.45,4.38,1.8,.29)
part(taxi,0,0,.745,4.34,1.83,.43)
part(glass,-.18,0,1.15,2.5,1.58,.48)
part(taxi,-.18,0,1.41,2.52,1.63,.06)
part(warm,-.18,0,1.49,.47,.45,.12)
for s in [-1,1]:
 for x in [-1.41,1.41]:
  part(ink,x,s*.795,.345,.68,.68,.31,math.pi/2,True)
  part(steel,x,s*.944,.345,.39,.39,.012,math.pi/2,True)
 for x in [-1.39,-.18,1.03]:part(steel,x,s*.8,1.15,.073,.065,.51)
 part(ink,0,s*.92,.82,4.28,.02,.127)
 part(lit,2.175,s*.61,.79,.04,.41,.17)
 part(red,-2.175,s*.61,.79,.04,.4,.17)
part(ink,2.18,0,.71,.04,.75,.31)
for a in [0,math.pi]:
 for j in range(13):
  strip(ivory,-.8+.13*j,-.941,.82,.054,0,.06)
 stain(.28,-.938,.75,.77,.2)
 crack(.4,-.797,1.16,.2)
a=0
export('Taxi',(4.4,1.9,1.55))
part(steel,0,0,2.67,4,1.6,.25)
part(cyan,0,-.791,2.7,3.94,.016,.042)
part(glass,0,.69,1.39,3.8,.11,2.3)
for x in [-1.87,0,1.87]:part(steel,x,.69,1.28,.12,.22,2.56)
part(brass,-.57,.2,.48,2.51,.59,.12)
for x in [-1.52,.36]:part(steel,x,.22,.22,.11,.46,.44)
part(ink,1.28,.55,1.36,1,.1,1.98)
sign('M3',1.28,.48,1.94,.72,.42,cyan)
for j in range(6):part(ivory,1.28,.48,1.47-.14*j,.66,.025,.04)
crack(-1.11,.614,1.75,.61)
stain(.03,.594,2.36,.45,1.12)
part(ink,-.29,-.792,2.61,2.42,.016,.14)
sign('CENTRAL    /    EAST',-.29,-.8,2.61,2.18,.091)
export('BusStop',(4,1.6,2.8))
part(steel,0,.13,1.44,2.63,1.9,2.88)
part(ink,0,-.84,1.61,2.39,.09,1.12)
part(brass,0,-.9,1.05,2.75,.4,.14)
part(amber,0,0,2.91,2.8,2.2,.18)
sign('NEWS',0,-.85,2.51,1.9,.42)
for i in range(8):part([red,slab,ivory,brass][i%4],-1+i*.28,-.93,1.36,.23,.07,.45)
part(ink,0,-.859,.52,2.18,.043,.66)
sign('NO  SIGNAL',0,-.894,.55,1.87,.31,amber)
stain(-1.205,-.858,.91,.17,.82)
export('Kiosk',(2.8,2.2,3))

