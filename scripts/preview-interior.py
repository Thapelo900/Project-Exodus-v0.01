from pathlib import Path
exec(Path(__file__).with_name('preview-city.py').read_text().split('plane(240,-216')[0])
bpy.ops.import_scene.gltf(filepath=str(root/'scripts/outpost-interior.glb'))
plane(7,8,.959,7,7,(.055,.074,.095),.48)
plane(7,10.65,5.8,7,.21,(.035,.055,.079),.6)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.38
sun.energy=.6
for loc,color,power in [((6,9.8,4.5),(.46,.78,1),155),((8,6.1,3.9),(1,.082,.025),87),((7.6,8.9,3),(.42,1,.1),35)]:
 bpy.ops.object.light_add(type='POINT',location=loc)
 lamp=bpy.context.object.data;lamp.energy=power;lamp.color=color;lamp.shadow_soft_size=.59
bpy.ops.object.camera_add(location=(4.3,9.35,2.6))
cam=sc.camera=bpy.context.object
cam.rotation_euler=(Vector((7.45,7.55,2.02))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=29
sc.cycles.samples=5
sc.render.filepath=str(root/'scripts/preview-interior.jpg')
bpy.ops.render.render(write_still=True)
