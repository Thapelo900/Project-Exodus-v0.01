# Run in Blender: blender -b --python create_holographic_drone.py -- <project-root>
import bpy,sys,os
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
root=Path(args[0]) if args else Path.cwd()
src=root/'assets/Models/Drones.glb'; dst=root/'assets/Models/Drones_Companion_Hologram.glb'
if not src.exists(): raise FileNotFoundError(f'Missing existing drone model: {src}')
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(src))
for obj in bpy.data.objects:
 if obj.type!='MESH':continue
 for i,old in enumerate(obj.data.materials):
  mat=bpy.data.materials.new(name='Companion_Holographic_White')
  mat.diffuse_color=(.86,.96,1.0,.52);mat.use_nodes=True
  bsdf=mat.node_tree.nodes.get('Principled BSDF')
  if bsdf:
   bsdf.inputs['Base Color'].default_value=(.86,.96,1.0,1)
   bsdf.inputs['Alpha'].default_value=.52
   bsdf.inputs['Metallic'].default_value=.12
   bsdf.inputs['Roughness'].default_value=.23
   if 'Emission Color' in bsdf.inputs:bsdf.inputs['Emission Color'].default_value=(.65,.86,1,1)
   if 'Emission Strength' in bsdf.inputs:bsdf.inputs['Emission Strength'].default_value=.55
  if hasattr(mat,'surface_render_method'):mat.surface_render_method='BLENDED'
  elif hasattr(mat,'blend_method'):mat.blend_method='BLEND'
  obj.data.materials[i]=mat
os.makedirs(dst.parent,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(dst),export_format='GLB',export_apply=True)
print('Created:',dst)
