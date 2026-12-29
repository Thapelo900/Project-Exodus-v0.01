import bpy as b,math
from mathutils import Vector
from pathlib import Path
for name in ['Pistol','Rifle','Shotgun']:
 b.ops.wm.read_factory_settings(use_empty=True)
 b.ops.import_scene.gltf(filepath=str(Path.cwd()/('assets/Models/FPS/FPS_'+name+'.glb')))
 s=b.context.scene
 print('IMPORT',name,len(b.data.actions),len(b.data.armatures),len(b.data.meshes),flush=True)
 for obj in list(s.objects):
  if obj.type=='ARMATURE':
   obj.animation_data_clear()
   for p in obj.pose.bones:p.matrix_basis.identity()
 s.render.engine='CYCLES'
 s.cycles.samples=2;s.cycles.max_bounces=2;s.cycles.use_denoising=True
 s.render.resolution_x=864;s.render.resolution_y=486;s.render.resolution_percentage=100
 s.render.film_transparent=True
 s.world=b.data.worlds.new('studio');s.world.color=(.52,.56,.65)
 b.ops.object.camera_add(location=(0,0,0),rotation=(math.pi/2,0,math.pi))
 s.camera=b.context.object;s.camera.data.lens=23;s.camera.data.clip_start=.018
 for xyz,color,power,w in [((1.2,-.4,1.6),(1,.85,.74),82,1.5),((-.5,-1.8,1.1),(.43,.55,1),126,1),((1,-1,-.28),(1,.074,.042),17,.7),((-.9,.1,.46),(.95,.4,.26),16,.55)]:
  b.ops.object.light_add(type='AREA',location=xyz)
  o=b.context.object;o.rotation_euler=(Vector((0,-.5,-.12))-o.location).to_track_quat('-Z','Y').to_euler()
  o.data.energy=power;o.data.size=w;o.data.color=color
 s.render.filepath=str(Path.cwd()/('design/FPS/'+name+'.png'))
 b.ops.render.render(write_still=True)
