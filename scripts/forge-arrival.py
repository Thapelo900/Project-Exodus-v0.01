from pathlib import Path
exec(Path(__file__).with_name('forge-teleport.py').read_text().split('# Recessed heat shield')[0])
def plate(m,r,h,z):
 vs=bmesh.ops.create_cone(bm,cap_ends=True,segments=48,radius1=r,radius2=r-.04,depth=h)['verts']
 bmesh.ops.translate(bm,verts=vs,vec=(0,0,z))
 for v in vs:
  for f in v.link_faces:f.material_index=m
plate(ink,2.04,.082,.041)
plate(body,1.46,.026,.085)
plate(ink,1,.02,.099)
for m,r,z,w in [(silver,1.98,.083,.05),(cyan,1.9,.09,.047),(red,1.47,.096,.035),(ice,1.13,.102,.04),(cyan,.92,.115,.025)]:
 ring(m,r,z,w,.012,64,gap=.05)
for k in range(12):
 frame=rot(k*tau/12)
 box(silver,0,-1.68,.091,.61,.24,.023,bevel=.009)
 box(ink,0,-1.68,.108,.56,.18,.019)
 for i in range(5):box(red if k%3 else cyan,i*.086-.172,-1.68,.123,.045,.116,.01)
 box(cyan,0,-.79,.115,.027,.135,.012)
for k in range(3):
 frame=rot(k*tau/3)
 box(ice,0,-.32,.119,1.16,.063,.012)
 box(red,0,-.205,.122,.76,.035,.012)
frame=Matrix.Identity(4)
for m,r,z,w,h in [(body,1.79,5.65,.33,.34),(red,1.94,5.57,.036,.05),(cyan,1.74,5.46,.08,.032),(silver,1.25,5.88,.26,.21),(ice,1.2,5.76,.075,.03),(cyan,.8,6.02,.046,.04)]:
 ring(m,r,z,w,h,40,gap=.026)
for k in range(8):
 frame=rot(k*tau/8)
 box(ink,0,-1.8,5.98,.32,.47,1.12,bevel=.07)
 box(body,0,-1.27,5.89,.22,1.16,.19)
 box(red,0,-2.04,5.85,.09,.026,.48)
 box(ice,0,-1.8,5.406,.17,.24,.03)
mesh=bpy.data.meshes.new('Arrival');bm.to_mesh(mesh);bm.free()
for m in mats:mesh.materials.append(m)
obj=bpy.data.objects.new('Arrival',mesh);bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj;obj.select_set(True)
assert all(v.co.z<.14 or v.co.z>5 for v in mesh.vertices)
bpy.ops.export_scene.gltf(filepath=str(out/'Arrival.glb'),use_selection=True,export_format='GLB',export_animations=False,export_yup=True)
