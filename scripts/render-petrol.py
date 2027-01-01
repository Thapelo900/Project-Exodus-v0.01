from pathlib import Path
import bpy,sys
from mathutils import Vector
root = Path(__file__).resolve().parents[1]
for name,model in [('jetpack','YardJet'),('buildkits','YardKit'),('jetfuel','YardGas'),('petrol','YardGas')]:
    if '--' in sys.argv and name not in sys.argv[sys.argv.index('--')+1:]:continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/f'assets/Models/{model}.glb'))
    if name=='jetfuel':
        for mat in bpy.data.materials:
            if not mat.node_tree:continue
            for node in mat.node_tree.nodes:
                if node.type=='BSDF_PRINCIPLED':
                    color=node.inputs['Base Color']
                    if color.default_value[0]>.4:color.default_value=(.015,.35,.85,1)
    scene=bpy.context.scene
    pts=[obj.matrix_world@Vector(p) for obj in scene.objects if obj.type=='MESH' for p in obj.bound_box]
    lo,hi=(Vector(fn(p[i] for p in pts) for i in range(3)) for fn in (min,max))
    target=(hi+lo)*.5
    size=max(hi-lo)
    def place(obj,offset):
        obj.location=target+size*Vector(offset)
        obj.rotation_euler=(target-obj.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    place(cam,(.42,-1,.32) if hi.x-lo.x>hi.y-lo.y else (1,.42,.32))
    cam.data.type='ORTHO'
    cam.data.ortho_scale=size*(1.33 if name=="buildkits" else 1.17)
    for pos,power,tint in [((-.7,-1.2,1.4),82,(1,.9,.79)),((1.4,-.5,.7),55,(1,.86,.85)),((-.9,1,.9),120,(.35,.65,1))]:
        bpy.ops.object.light_add(type='AREA')
        obj=bpy.context.object
        place(obj,pos)
        obj.data.energy=power*size*size
        obj.data.size=size*.85
        obj.data.color=tint
    scene.render.engine='CYCLES'
    scene.cycles.samples=12
    scene.render.film_transparent=True
    scene.render.resolution_x=scene.render.resolution_y=192
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.filepath=str(root/f'Images/loot-{name}.png')
    bpy.ops.render.render(write_still=True)