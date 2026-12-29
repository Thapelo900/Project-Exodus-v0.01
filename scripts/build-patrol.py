import bpy,math,shutil
from mathutils import Matrix,Vector
from pathlib import Path
b=bpy
b.ops.wm.read_factory_settings(use_empty=True)
root=Path.cwd()
dest=root/'assets/Models/ExodusSoldier/Patrol'
dest.mkdir(exist_ok=True)
side=root/'design/Patrol Outfit'
side.mkdir(exist_ok=True)
def mat(name,col,metal=.35):
 m=b.data.materials.new(name); m.diffuse_color=(*col,1);m.metallic=metal;m.roughness=.42
 return m
dark=mat('Carbon',(.012,.019,.032))
red=mat('Signal crimson',(.65,.014,.025))
silver=mat('Titanium',(.42,.51,.56))
ice=mat('Glacier',(.04,.71,.94))
white=mat('Ivory',(.96,.97,1))
def box(p,size,m):
 b.ops.mesh.primitive_cube_add(size=1,location=p)
 o=b.context.object;o.dimensions=size;b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 o.data.materials.append(m)
 v=o.modifiers.new('Chamfer','BEVEL');v.width=min(size)*.2;v.segments=1
 return o
for name in ['upper','lower','boots','helmet']:
 before=set(b.data.objects)
 b.ops.import_scene.gltf(filepath=str(dest.parent/(name+'.glb')))
 o=next(x for x in set(b.data.objects)-before if x.type=='MESH' and x.name!='Icosphere' and not x.name.startswith('Icosphere'))
 rig=o.find_armature()
 print('CHECK',name,[(p.name,tuple(round(x,2) for x in rig.matrix_world@p.head)) for p in rig.pose.bones if p.name in ['Avatar_LeftArm','Avatar_LeftHand','Avatar_RightArm']])
 for k,m in enumerate(o.data.materials):
  if m.use_nodes:
   bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
   if name=='helmet' and k==1:o.data.materials[k]=ice
   elif k==0:
    socket=bs.inputs['Base Color']
    socket.default_value=(.18,.32,.45,1)
  elif k==0:o.data.materials[k]=silver
 parts=[o]
 if name=='upper':
  parts += [box((0,-.191,1.36),(.345,.047,.102),dark),box((0,-.217,1.398),(.311,.006,.009),red)]
  b.ops.object.text_add(location=(0,-.219,1.35),rotation=(math.pi/2,0,0))
  t=b.context.object;t.data.body='PROJECT EXODUS';t.data.align_x='CENTER';t.data.align_y='CENTER';t.data.extrude=.008;t.data.materials.append(white)
  b.context.view_layer.update();t.scale=(.307/t.dimensions.x,.045/t.dimensions.y,.04)
  b.ops.object.convert(target='MESH');parts.append(b.context.object)
  for s in (-1,1):
   hand=rig.pose.bones['Avatar_'+('Left' if s==1 else 'Right')+'Hand']
   pt=rig.matrix_world@hand.head
   print('CHECK hand',pt)
   parts.append(box(pt+Vector((s*.052,0,0)),(.18,.128,.105),dark))
 if name=='helmet':
  parts+=[box((0,-.234,1.727),(.249,.025,.028),ice)]
  for s in (-1,1):parts.append(box((s*.169,-.025,1.69),(.036,.125,.107),red))
 if name=='boots':
  for s in (-1,1):parts.append(box((s*.094,-.163,.065),(.139,.177,.084),dark));parts.append(box((s*.094,-.241,.078),(.113,.025,.016),red))
 if name=='lower':parts.append(box((0,-.137,.987),(.136,.04,.065),silver));parts.append(box((0,-.16,.987),(.08,.009,.022),red))

 # Keep the original garment weights and bind each added detail in rest space.
 category={'upper':'upper_body','lower':'lower_body','boots':'feet','helmet':'helmet'}[name]
 for detail in parts[1:]:
  x=detail.location.x
  sideName='Left' if x>0 else 'Right'
  bone={'upper':sideName+'Hand' if abs(x)>.4 else 'Spine2','lower':'Hips','boots':sideName+'Foot','helmet':'Head'}[name]
  joint='Avatar_'+bone
  assert joint in rig.data.bones,joint
  b.ops.object.select_all(action='DESELECT')
  detail.select_set(True);b.context.view_layer.objects.active=detail
  b.ops.object.convert(target='MESH')
  group=detail.vertex_groups.new(name=joint)
  group.add(list(range(len(detail.data.vertices))),1,'REPLACE')
 b.ops.object.select_all(action='DESELECT')
 for piece in [o]+parts[1:]:piece.select_set(True)
 b.context.view_layer.objects.active=o
 b.ops.object.join()
 if name=='helmet':
  # The entire shell, visor and trim must follow the same rigid joint.
  o.vertex_groups.clear()
  o.vertex_groups.new(name='Avatar_Head').add(list(range(len(o.data.vertices))),1.0,'REPLACE')
 if name=='upper':
  jacket=o
  jacketRig=rig
 rig.name='Armature'
 print('WEIGHTS',name,len(o.data.vertices),sum(not v.groups for v in o.data.vertices),[g.name for g in o.vertex_groups if any(w.group==g.index and w.weight>.1 for v in o.data.vertices for w in v.groups)])
 rig.select_set(True)
 path=dest/('patrol_'+category+'.glb')
 b.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_skins=True,export_animations=False)
 shutil.copy2(path,side/path.name)
 rig.name=name+'Rig'

# Use one shared armature for the jacket and helmet on the NPC.
assert (rig.matrix_world@rig.data.bones['Avatar_Head'].head_local-jacketRig.matrix_world@jacketRig.data.bones['Avatar_Head'].head_local).length < .001
b.ops.object.select_all(action='DESELECT')
jacket.select_set(True)
o.select_set(True)
b.context.view_layer.objects.active=jacket
b.ops.object.join()
jacketRig.name='Armature'
jacketRig.select_set(True)
path=dest/'patrolGuide_upper_body.glb'
b.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_skins=True,export_animations=False)
shutil.copy2(path,side/path.name)
