"""Exodus municipal rescue cab. Local +X is forward in the scene, +Z driver side."""
import bpy,bmesh,math
from mathutils import Vector,Matrix
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'assets/Models/Metro'
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,color,rough=.36,metal=.12,glow=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF')
 bs.inputs['Base Color'].default_value=(*color,1)
 bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
 bs.inputs['Emission Color'].default_value=(*color,1);bs.inputs['Emission Strength'].default_value=glow
 return m
gold=material('Amber enamel',(1,.49,.009),.25,.37,.14)
rubber=material('Tread',(.013,.014,.016),.88)
ink=material('Carbon',(.025,.028,.032))
steel=material('Brushed nickel',(.52,.57,.61),.24,.68)
glass=material('Blue reflective glass',(.032,.095,.14),.135,.48,.22)
light=material('Headlamp',(.8,.96,1),.18,0,3)
red=material('Rear LEDs',(1,.009,.004),.33,0,2)
amber=material('Roof light',(1,.64,.06),.22,0,2)
ivory=material('Registration',(.91,.93,.9),.36,0,.32)
body=[];door=[]
def part(o,m,g,bev=0):
 o.data.materials.append(m)
 if bev:
  b=o.modifiers.new('Rolled edge','BEVEL');b.width=bev;b.segments=2
 g.append(o)
 return o
def block(x,y,z,w,d,h,m=gold,g=body,b=0,angle=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(-x,-y,z))
 o=bpy.context.object
 o.data.transform(Matrix.Diagonal((w,d,h,1)));o.rotation_euler.y=angle
 return part(o,m,g,b)
def cyl(x,y,z,r,d,m):
 bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r,depth=d,location=(-x,-y,z),rotation=(math.pi/2,0,0))
 return part(bpy.context.object,m,body,.009)
def panel(pts,m,g=body):
 me=bpy.data.meshes.new('Skin')
 me.from_pydata([(-x,-y,z) for x,y,z in pts],[],[tuple(range(len(pts)))])
 o=bpy.data.objects.new('Panel',me);bpy.context.collection.objects.link(o)
 sol=o.modifiers.new('Thickness','SOLIDIFY');sol.thickness=.009
 return part(o,m,g)
def label(text,x,y,z,size,m,side=1,g=body):
 bpy.ops.object.text_add(location=(-x,-y,z),rotation=(math.pi/2,0,0 if side==1 else math.pi))
 o=bpy.context.object;o.data.body=text;o.data.align_x='CENTER';o.data.align_y='CENTER';o.data.size=size;o.data.extrude=.002
 bpy.ops.object.convert(target='MESH');part(bpy.context.object,m,g)
block(0,0,.36,4.17,1.45,.24,ink,b=.075)
block(0,0,.549,4.32,1.52,.39,gold,b=.095)
block(1.47,0,.677,1.45,1.77,.407,gold,b=.125,angle=-.048)
block(-1.62,0,.69,1.12,1.77,.49,gold,b=.10)
block(-.15,0,.806,2.38,1.58,.077,ink,b=.03)
block(-.18,0,1.398,1.54,1.41,.087,gold,b=.041)
# Raked front and rear screens
for side,low,high in [(1,1.033,.57),(-1,-1.398,-.94)]:
 panel([(low,-.796,.88),(low,.796,.88),(high,.679,1.37),(high,-.679,1.37)],glass)
 for y in [-1,1]:
  panel([(low,y*.808,.85),(high,y*.69,1.408),(high-.088*side,y*.694,1.39),(low-.1*side,y*.825,.86)],gold)
for s in [-1,1]:
 for x in [-1.42,1.42]:
  cyl(x,s*.796,.345,.341,.247,rubber)
  cyl(x,s*.92,.345,.235,.019,steel)
  cyl(x,s*.933,.345,.197,.012,ink)
  cyl(x,s*.943,.345,.074,.013,gold)
  for j in range(7):
   a=j*math.tau/7
   block(x+.122*math.cos(a),s*.941,.345+.122*math.sin(a),.159,.013,.046,steel,angle=a)
  for j in range(11):
   a=.145+(math.pi-.29)*j/10
   block(x+.368*math.cos(a),s*.904,.345+.368*math.sin(a),.124,.067,.055,ink,angle=a+math.pi/2)
 block(-.09,s*.83,.236,1.97,.099,.095,ink,b=.018)
 for front in [True,False]:
  g=door if front and s==1 else body
  x=.414 if front else -.581
  block(x,s*.839,.578,.982,.108,.604,gold,g,.026)
  block(x,s*.899,.81,.974,.014,.084,ink,g)
  for j in range(12):
   block(x-.448+.081*j,s*.91,.81+(.019 if j%2 else -.019),.04,.009,.04,ivory,g)
  block(x-.318,s*.904,.706,.154,.025,.033,steel,g,.009)
  if front:
   panel([(-.08,s*.838,.879),(.956,s*.812,.879),(.532,s*.701,1.35),(-.08,s*.702,1.35)],glass,g)
   block(.796,s*.909,.966,.189,.095,.093,ink,g,.027)
   label('TAXI',x,s*.907,.541,.177,ink,s,g)
  else:
   panel([(-1.30,s*.825,.879),(-.135,s*.833,.879),(-.135,s*.706,1.35),(-.909,s*.705,1.35)],glass)
   label('EX  07',x,s*.908,.533,.126,ink,s)
 block(-.11,s*.763,1.129,.066,.065,.51,ink).rotation_euler.x=-s*.241
 block(-.149,s*.82,.884,2.24,.034,.024,steel)
 for x in [-.62,.25]:
  block(x,s*.402,.677,.395,.49,.764,ink,b=.078)
  block(x-.09,s*.402,1.116,.146,.31,.2,ink,b=.044)
 block(2.146,s*.59,.735,.066,.448,.133,light,b=.025)
 block(-2.165,s*.592,.755,.047,.483,.122,red,b=.018)
 block(-2.167,s*.592,.608,.041,.32,.041,amber)
 block(2.167,s*.632,.456,.03,.202,.047,amber)
block(2.159,0,.608,.054,.814,.354,ink,b=.018)
for h in [.51,.57,.63,.69,.75]:block(2.192,0,h,.01,.788,.011,steel)
for s in [-1,1]:
 block(2.108*s,0,.31,.168,1.74,.168,ink,b=.041)
 block(2.195*s,0,.365,.01,.357,.106,ivory)
block(-.207,0,1.487,.451,.589,.146,amber,b=.034)
for s in [-1,1]:label('TAXI',-.207,.30*s,1.49,.128,ink,s)
def join(group,name,pivot):
 bpy.ops.object.select_all(action='DESELECT')
 for o in group:o.select_set(True)
 bpy.context.view_layer.objects.active=group[0]
 bpy.ops.object.convert(target='MESH')
 bpy.ops.object.join()
 o=bpy.context.object;o.name=name
 bpy.context.scene.cursor.location=pivot
 bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
 bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
 return o
cab=join(body,'Exodus cab',(0,0,0))
driver=join(door,'Driver door',(-.905,-.836,.57))
scene=bpy.context.scene;scene.render.fps=30;scene.frame_start=1;scene.frame_end=13
for f,a in [(1,0),(4,-.22),(10,-1.04),(13,-1.16)]:
 driver.rotation_euler.z=a;driver.keyframe_insert(data_path='rotation_euler',frame=f)
driver.animation_data.action.name='Door'
scene.frame_set(1)
bpy.ops.export_scene.gltf(filepath=str(out/'Taxi.glb'),export_format='GLB',export_yup=True,export_animation_mode='ACTIONS')
import runpy; runpy.run_path(str(Path(__file__).with_name('close_doors.py')))['seal'](out/'Taxi.glb')
# Studio proof of the model, not part of the published scene.
scene.render.engine='CYCLES';scene.cycles.samples=3;scene.cycles.use_denoising=False
scene.render.resolution_x=720;scene.render.resolution_y=420;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.44,.48,.58)
for pos,power in [((-3,-4,6),480),((3,2,4),260)]:
 bpy.ops.object.light_add(type='AREA',location=pos)
 l=bpy.context.object;l.data.energy=power;l.data.size=4;l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(-5,-7,3.1))
cam=scene.camera=bpy.context.object;cam.data.lens=48
cam.rotation_euler=(Vector((0,0,.72))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(Path.home()/'Documents'/'Exodus-Cab.png')
bpy.ops.render.render(write_still=True)
