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

for name,x,y,h,angle in [('Arrival',0,0,.97,0),('TraderDesk',-9,0,.96,-90),('GearDesk',9,0,.96,90),('MissionDesk',-7,7,.96,180),('BadgeDesk',7,7,.96,180)]:
 bpy.ops.import_scene.gltf(filepath=str(root/'assets/Models/Metro'/(name+'.glb')))
 for ob in bpy.context.selected_objects:
  if ob.parent is None:ob.matrix_world=Matrix.Translation((x,y,h))@Matrix.Rotation(math.radians(angle),4,'Z')@ob.matrix_world
for x,y in [(0,0),(5,4),(-5,4),(0,-6)]:
 bpy.ops.object.light_add(type='AREA',location=(x,y,5.9))
 light=bpy.context.object.data;light.energy=480;light.size=5;light.color=(.65,.81,1)
bpy.ops.object.camera_add(location=(0,-8,3.05))
cam=sc.camera=bpy.context.object
cam.rotation_euler=(Vector((0,2,3.05))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=14
sc.cycles.samples=3
sc.render.filepath=str(root/'scripts/preview-atrium.jpg')
bpy.ops.render.render(write_still=True)