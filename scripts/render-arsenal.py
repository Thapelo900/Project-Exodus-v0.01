"""Run with Blender 5 in background from the scene root after forge-arsenal.py."""
import bpy as b, math, sys
from pathlib import Path
from mathutils import Vector
names=['Viper','Spectre','Nova','Talon','Arc']
labels=['Compact SMG','Long-range rifle','Drum shotgun','Heavy pistol','Energy rifle']
detail=['Curved magazine','Optical scope','Rotary feed','Vented slide','Ion rails']
def scene(width,height,samples):
 b.ops.wm.read_factory_settings(use_empty=True)
 s=b.context.scene
 s.render.engine='CYCLES'
 s.cycles.samples=samples;s.cycles.max_bounces=2;s.cycles.use_denoising=True
 s.render.resolution_x=width;s.render.resolution_y=height;s.render.resolution_percentage=100
 s.render.film_transparent=True
 s.world=b.data.worlds.new('Softbox');s.world.color=(.65,.69,.86)
 s.view_settings.view_transform='AgX'
 s.view_settings.look='AgX - Medium High Contrast'
 b.ops.object.camera_add()
 cam=b.context.object;s.camera=cam;cam.data.type='ORTHO'
 return s,cam
def light(center,delta,color,power,size):
 b.ops.object.light_add(type='AREA',location=Vector(center)+Vector(delta))
 o=b.context.object;o.rotation_euler=(-Vector(delta)).to_track_quat('-Z','Y').to_euler()
 o.data.energy=power;o.data.size=size;o.data.color=color
def paint(name,rgb):
 m=b.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes.new('ShaderNodeEmission');n.inputs['Color'].default_value=(*rgb,1)
 m.node_tree.links.new(n.outputs[0],m.node_tree.nodes.get('Material Output').inputs[0])
 return m
def rect(x,y,w,h,m,z=-.6):
 b.ops.mesh.primitive_plane_add(size=1, location=(x,y,z))
 o=b.context.object;o.scale=(w,h,1);o.data.materials.append(m)
def title(x,y,txt,font,size,mat):
 b.ops.object.text_add(location=(x,y,.4))
 o=b.context.object;o.data.body=txt;o.data.font=font;o.data.size=size
 o.data.materials.append(mat)
def importGLB(name):
 b.ops.import_scene.gltf(filepath=str(Path.cwd()/('assets/Models/'+name+'.glb')))
 b.context.view_layer.update()
 return next(o for o in b.context.selected_objects if o.type=='MESH')
def review():
 s,cam=scene(1650,1800,6)
 cam.location=(0,0,5);cam.data.ortho_scale=3
 bg=paint('Slate',(.006,.008,.016))
 panel=paint('Panel',(.019,.026,.046))
 red=paint('Red',(2,.013,.024));white=paint('White',(1.75,1.82,2))
 muted=paint('Grey',(.31,.39,.56))
 aqua=paint('Blue',(.01,1.2,2))
 bold=b.data.fonts.load('C:/Windows/Fonts/impact.ttf')
 mono=b.data.fonts.load('C:/Windows/Fonts/consolab.ttf')
 rect(0,0,3,3,bg,-.75)
 title(-1.285,1.28,'PROJECT',bold,.156,white)
 title(-.725,1.28,'EXODUS',bold,.156,red)
 title(.48,1.30,'// FIELD ARSENAL',mono,.093,white)
 rect(0,1.211,2.565,.009,red)
 for i,name in enumerate(names):
  y=.937-i*.535
  accent=red if i!=4 else aqua
  rect(0,y,2.565,.504,panel)
  rect(-1.277,y,.012,.504,accent,-.58)
  title(-1.206,y+.106,'0'+str(i+1)+'  /  '+labels[i].upper(),mono,.057,accent)
  title(-1.212,y-.063,name.upper(),bold,.189,white)
  title(-1.206,y-.167,detail[i].upper(),mono,.056,muted)
  obj=importGLB('Avatar'+name)
  q=Vector((1,.275,-.215)).normalized().to_track_quat('-Z','Y').inverted()
  obj.rotation_mode='QUATERNION';obj.rotation_quaternion=q
  pts=[q@v.co for v in obj.data.vertices]
  lo=Vector([min(v[j] for v in pts) for j in range(3)])
  hi=Vector([max(v[j] for v in pts) for j in range(3)])
  f=min(1.52/(hi.x-lo.x),.425/(hi.y-lo.y))
  obj.scale=(f,f,f);obj.location=Vector((.445,y,0))-(hi+lo)*f*.5
  light((.45,y,0),(.6,.19,.63),(.67,.76,1),5,.75)
  light((.45,y,0),(-.3,.35,-.32),(1,.015,.015) if i!=4 else (.015,.69,1),7,.44)
 light((.45,0,0),(-.7,1.4,1.4),(.87,.92,1),69,2.4)
 s.render.filepath=str(Path.home()/'Documents'/'Exodus-Arsenal.png')
 b.ops.render.render(write_still=True)
def icon(name):
 s,cam=scene(256,128,6)
 obj=importGLB('FPS/FPS_'+name)
 for o in s.objects:
  if o.type=='ARMATURE':
   o.animation_data_clear()
   for p in o.pose.bones:p.matrix_basis.identity()
 b.context.view_layer.update()
 keep={g.index for g in obj.vertex_groups if g.name in ('Motion','Cell','Impulse')}
 pts=[obj.matrix_world@v.co for v in obj.data.vertices if any(w.group in keep and w.weight>.5 for w in v.groups)]
 forward=Vector((-.78,-1,-.23)).normalized()
 q=forward.to_track_quat('-Z','Y')
 cam.rotation_euler=q.to_euler()
 local=[q.inverted()@p for p in pts]
 lo=Vector([min(v[i] for v in local) for i in range(3)])
 hi=Vector([max(v[i] for v in local) for i in range(3)])
 center=q@((lo+hi)*.5)
 cam.data.ortho_scale=max(hi.x-lo.x,2*(hi.y-lo.y))*1.17
 center-=q@Vector((0,cam.data.ortho_scale*.027,0))
 cam.location=center-forward*2
 for d,color,power,size in [((.7,.2,1.3),(.84,.91,1),65,1.3),((-.7,-.4,.7),(.5,.68,1),80,1.2),((.28,-.5,-.52),(1,.05,.028),14,.7),((1,.65,.1),(1,.78,.62),21,.5)]:
  light(center,d,color,power,size)
 s.render.filepath=str(Path.cwd()/('Images/ui/onyx-'+name.lower()+'.png'))
 b.ops.render.render(write_still=True)
if '--hud' not in sys.argv:review()
if '--preview' not in sys.argv:
 for name in names:icon(name)
