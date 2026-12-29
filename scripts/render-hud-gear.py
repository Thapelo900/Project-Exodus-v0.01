"""Render the equipped GLBs as HUD thumbnails with the arm rig hidden."""
from pathlib import Path
import bpy as b,bmesh
from mathutils import Vector
for name in ['Rifle','Shotgun','Pistol']:
 b.ops.wm.read_factory_settings(use_empty=True)
 b.ops.import_scene.gltf(filepath=str(Path.cwd()/('assets/Models/FPS/FPS_'+name+'.glb')))
 s=b.context.scene
 obj=next(o for o in s.objects if o.type=='MESH' and o.vertex_groups)
 for o in s.objects:
  if o.type=='ARMATURE':
   o.animation_data_clear()
   for p in o.pose.bones:p.matrix_basis.identity()
 b.context.view_layer.update()
 keep={g.index for g in obj.vertex_groups if g.name in ('Motion','Cell','Impulse')}
 remove=[v.index for v in obj.data.vertices if not any(w.group in keep and w.weight>.5 for w in v.groups)]
 bm=bmesh.new();bm.from_mesh(obj.data);bm.verts.ensure_lookup_table()
 bmesh.ops.delete(bm,geom=[bm.verts[i] for i in remove],context='VERTS')
 bm.to_mesh(obj.data);bm.free()
 b.context.view_layer.update()
 pts=[obj.matrix_world@v.co for v in obj.data.vertices]
 assert pts and remove
 s.render.engine='CYCLES'
 s.cycles.samples=4;s.cycles.max_bounces=2;s.cycles.use_denoising=True
 s.render.resolution_x=384;s.render.resolution_y=192;s.render.resolution_percentage=100
 s.render.film_transparent=True
 s.world=b.data.worlds.new('Softbox');s.world.color=(.75,.8,.95)
 b.ops.object.camera_add()
 cam=b.context.object;s.camera=cam;cam.data.type='ORTHO'
 forward=Vector((-1,-.04,-.16)).normalized()
 q=forward.to_track_quat('-Z','Y')
 cam.rotation_euler=q.to_euler()
 local=[q.inverted()@p for p in pts]
 lo=Vector([min(v[i] for v in local) for i in range(3)])
 hi=Vector([max(v[i] for v in local) for i in range(3)])
 center=q@((lo+hi)*.5)
 cam.location=center-forward*2
 cam.data.ortho_scale=max(hi.x-lo.x,2*(hi.y-lo.y))*1.075
 for d,color,power,size in [((.7,.2,1.3),(.84,.91,1),96,1.3),((-.7,-.4,.7),(.5,.68,1),100,1.2),((.28,-.5,-.52),(1,.05,.028),14,.7),((1,.65,.1),(1,.78,.62),24,.5)]:
  b.ops.object.light_add(type='AREA',location=center+Vector(d))
  o=b.context.object;o.rotation_euler=(-Vector(d)).to_track_quat('-Z','Y').to_euler()
  o.data.energy=power;o.data.size=size;o.data.color=color
 s.render.filepath=str(Path.cwd()/('Images/ui/onyx-'+name.lower()+'.png'))
 print('HUD',name,len(pts),flush=True)
 b.ops.render.render(write_still=True)
