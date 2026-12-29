from pathlib import Path
exec(Path(__file__).with_name('preview-city.py').read_text().split('plane(240,-216')[0])
import tempfile,struct
b=(root/'assets/Models/ExodusWorld.glb').read_bytes()
end=20+struct.unpack_from('<I',b,12)[0]
world=json.loads(b[20:end])
world['scenes'][0]['nodes']=[next(i for i,node in enumerate(world['nodes']) if node.get('name')=='Outpost GLB')]
j=json.dumps(world).encode()
j+=b' '*(-len(j)%4)
with tempfile.TemporaryDirectory() as temp:
 file=Path(temp)/'outpost.glb'
 file.write_bytes(b[:8]+struct.pack('<II',len(b)-end+len(j)+20,len(j))+b'JSON'+j+b[end:])
 bpy.ops.import_scene.gltf(filepath=str(file))
for ob in list(sc.objects):
 if ob.parent is None and ob.type!='LIGHT':
  ob.matrix_world=Matrix.Translation((-144,-128,-1.7))@Matrix.Diagonal((16,16,4,1))@ob.matrix_world
bpy.ops.import_scene.gltf(filepath=str(root/'assets/Models/Metro/TeleportHouse.glb'))
plane(0,0,.95,170,170,(.062,.083,.064),.8)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.26
sun.energy=2.4
sc.cycles.samples=3
bpy.ops.object.camera_add(location=(11,-59,16))
cam=sc.camera=bpy.context.object
cam.rotation_euler=(Vector((0,1,9))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=27
sc.render.filepath=str(root/'scripts/preview-house.jpg')
bpy.ops.render.render(write_still=True)
