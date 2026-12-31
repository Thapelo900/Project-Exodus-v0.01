import bpy,random,math
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'assets/Models/Metro'
bpy.ops.wm.read_factory_settings(use_empty=True)
r=random.Random(314)
sc=bpy.context.scene;sc.frame_start=1;sc.frame_end=49;sc.render.fps=24
def material(name,c,glow):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes['Principled BSDF']
 p.inputs['Base Color'].default_value=(*c,1)
 p.inputs['Emission Color'].default_value=(*c,1);p.inputs['Emission Strength'].default_value=glow
 return m
fire=[material('Cinder',(1,.028,.001),2.3),material('Flame',(1,.184,.003),3),material('Heart',(1,.62,.09),4)]
smoke=material('Soot',(.038,.031,.038),.23)
for i in range(18):
 if i<8:
  bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=.34,radius2=.035,depth=1)
  o=bpy.context.object
  for v in o.data.vertices:
   if v.co.z>0:v.co.x+=.15
  o.data.materials.append(fire[i%3])
 elif i<13:
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.5)
  o=bpy.context.object;o.data.materials.append(smoke)
 else:
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.037)
  o=bpy.context.object;o.data.materials.append(fire[2])
 x,y=r.uniform(-.66,.66),r.uniform(-.32,.32)
 for j in range(17):
  t=(j%16)/16;phase=t*math.tau
  if i<8:
   h=(1.65-.32*(i%3))*(.9+.24*math.sin(phase*3+i)+.19*math.cos(phase*5+i*2))
   o.location=(x+.08*math.sin(phase*2+i),y,h*.5-.38);o.scale=(1,1,h)
   o.rotation_euler.y=.21*math.sin(phase*3+i)
   o.keyframe_insert(data_path='rotation_euler',frame=1+j*3)
  else:
   a=(t+i*.2)%1
   o.location=(x+a*a*1.46,y+.29*math.sin(phase+i),.63+a*(5 if i<13 else 3))
   s=math.sin(a*math.pi)**.64
   if i<13:o.scale=(s*1.72,s*1.27,s*1.92)
   else:o.scale=(s,s,s*3)
  for attr in ['scale','location']:o.keyframe_insert(data_path=attr,frame=1+j*3)
sc.frame_set(1)
bpy.ops.export_scene.gltf(filepath=str(out/'Blaze.glb'),export_format='GLB',export_animation_mode='SCENE',export_frame_range=True,export_force_sampling=True)

# Bake one clip so every animated node shares a single SDK animator state.
import json,struct
path=out/'Blaze.glb'
data=path.read_bytes();end=20+struct.unpack_from('<I',data,12)[0]
g=json.loads(data[20:end]);clip={'name':'Burn','samplers':[],'channels':[]}
for anim in g['animations']:
 for channel in anim['channels']:
  channel['sampler']+=len(clip['samplers'])
  clip['channels'].append(channel)
 clip['samplers'].extend(anim['samplers'])
g['animations']=[clip]
raw=json.dumps(g,separators=(',',':')).encode()
raw+=b' '*(-len(raw)%4)
path.write_bytes(data[:8]+struct.pack('<II',20+len(raw)+len(data)-end,len(raw))+b'JSON'+raw+data[end:])
