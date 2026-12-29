"""Offline asset study. The road bed and water are preview proxies for the terrain mesh."""
import bpy, math, json
from mathutils import Vector,Matrix
from pathlib import Path
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'src/shared/metroLayout.ts').read_text().split('city=')[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.device='CPU'
sc.cycles.samples=4
sc.cycles.max_bounces=3
sc.cycles.use_denoising=True
sc.render.resolution_x=960
sc.render.resolution_y=540
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='JPEG'
sc.render.image_settings.quality=92
sc.world=bpy.data.worlds.new('Sky')
sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.36,.5,.72,1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.85
sc.view_settings.look='AgX - Medium High Contrast'
bpy.ops.object.light_add(type='SUN',rotation=(.45,-.92,.4))
sun=bpy.context.object.data
sun.energy=4.2
sun.color=(1,.76,.53)
sun.angle=.105
def plane(x,y,z,w,d,color,roughness):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z-2))
 ob=bpy.context.object
 ob.scale=(w,d,4)
 m=bpy.data.materials.new('Ground')
 m.use_nodes=True
 n=m.node_tree.nodes['Principled BSDF']
 n.inputs['Base Color'].default_value=(*color,1)
 n.inputs['Roughness'].default_value=roughness
 ob.data.materials.append(m)
plane(240,-216,1.17,125,125,(.133,.122,.112),.74)
plane(387,-285,1.1,112,110,(.103,.095,.088),.66)
plane(300,-250,-.1,2000,2000,(.014,.081,.086),.21)
assets={}
for p in data:
 k=p['kind']
 if not (abs(p['x']-240)<64 and abs(p['z']-216)<64 or abs(p['x']-392)<62 and abs(p['z']-285)<56):continue
 if k not in assets:
  bpy.ops.import_scene.gltf(filepath=str(root/'assets/Models/Metro'/(k+'.glb')))
  assets[k]=[(o.data,o.matrix_world.copy()) for o in bpy.context.selected_objects if o.type=='MESH']
  for ob in list(bpy.context.selected_objects):bpy.data.objects.remove(ob,do_unlink=True)
 h=p['h']
 w=p['scale'] if k in ('Canopy','Pine','Palm') else 1.6 if k=='Range' else 1
 height=h/(30 if k in ('Mall','Hospital','Offices','Spire','Habitat','Foundry') else 10) if p['hp']==200 or k=='Range' else w
 mat=Matrix.Translation((p['x'],-p['z'],p['y']))@Matrix.Rotation(math.radians(p['yaw']),4,'Z')@Matrix.Diagonal((w,w,height,1))
 for mesh,base in assets[k]:
  ob=bpy.data.objects.new(k,mesh)
  sc.collection.objects.link(ob)
  ob.matrix_world=mat@base
bpy.ops.object.camera_add()
cam=sc.camera=bpy.context.object
def render(frame,loc,target,lens):
 cam.location=loc
 cam.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
 cam.data.lens=lens
 sc.render.filepath=str(root/'scripts'/('preview-'+frame+'.jpg'))
 bpy.ops.render.render(write_still=True)
render('city',(220,-262,5),(214,-240,10),21)
render('docks',(465,-264,10),(428,-290,5),29)

