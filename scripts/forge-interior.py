"""Blender: outbreak site, Outpost local coordinates in metres. +Y points to rear."""
from pathlib import Path
exec(Path(__file__).with_name('forge-teleport.py').read_text().split('# Recessed heat shield')[0])
rng=random.Random(322)
acid=metal('Spore lumen',(.27,1,.06),0,3.5)
resin=metal('Iridescent carapace',(.054,.14,.095),.78)
purple=metal('Chitin plates',(.137,.044,.147),.64)
pad=metal('Aramid padding',(.036,.054,.067),.05)
soot=metal('Carbonised',(.006,.005,.008),.02)
amber=metal('Distress beacon',(1,.24,.008),0,3)
def rod(m,p,q,r,s=None,n=6):
 v=Vector(q)-Vector(p)
 if v.length<.0001:return
 vs=bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r if s is None else s,depth=v.length)['verts']
 bmesh.ops.transform(bm,verts=vs,matrix=frame@Matrix.Translation(Vector(p)+v*.5)@v.to_track_quat('Z','Y').to_matrix().to_4x4())
 for vert in vs:
  for f in vert.link_faces:f.material_index=m
def ball(m,p,d):
 vs=bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1)['verts']
 bmesh.ops.transform(bm,verts=vs,matrix=frame@pos(*p)@Matrix.Diagonal((*d,1)))
 for v in vs:
  for f in v.link_faces:f.material_index=m
def vein(points,size):
 for j,(p,q) in enumerate(zip(points,points[1:])):
  r=size*(1-j/len(points))
  rod(resin,p,q,r,r*.8)
  rod(acid,Vector(p)+Vector((0,r*.92,0)),Vector(q)+Vector((0,r*.74,0)),.009)
  ball(purple,p,(r*1.21,r*1.24,r*1.32))
def label(txt,x,y,z,w,h,m):
 global a
 a=math.pi
 ob=bpy.data.curves.new(txt,'FONT');ob.body=txt;ob.align_x=ob.align_y='CENTER';ob.resolution_u=2
 obj=bpy.data.objects.new(txt,ob);bpy.context.collection.objects.link(obj);bpy.context.view_layer.update()
 me=bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
 me.transform(frame@pos(x,y,z)@rot(math.pi)@pitch(math.pi/2)@Matrix.Diagonal((w/max(.001,obj.dimensions.x),h/max(.001,obj.dimensions.y),1,1)))
 for f in me.polygons:f.material_index=m
 bm.from_mesh(me);bpy.data.objects.remove(obj,do_unlink=True);bpy.data.meshes.remove(me)
def chair(base,broken):
 global frame
 frame=base
 rod(ink,(0,0,.03),(0,0,.12),.4,.32,12)
 rod(silver,(0,0,.12),(0,0,.56),.109,.087,10)
 rod(red,(0,0,.18),(0,0,.215),.122,.122,10)
 frame=base@pos(0,0,.54)@rot(-.34 if broken else .03)@pitch(-.27 if broken else -.06)
 box(body,0,0,.055,.82,.79,.16,bevel=.06)
 box(pad,0,-.04,.16,.65,.64,.13,bevel=.055)
 box(ink,0,.325,.64,.74,.2,1.03,bevel=.09)
 for j in range(5):box(pad,0,.201,.35+.157*j,.55,.105,.135,bevel=.03)
 for side in [-1,1]:
  box(body,.344*side,.25,.69,.105,.26,.93,tilt=-side*.08,bevel=.035)
  box(paint,side*.34,.365,.73,.088,.074,.56)
  box(ink,side*.395,.01,.24,.085,.12,.42)
  box(body,side*.397,-.066,.45,.125,.47,.08,bevel=.02)
  box(red,side*.397,-.302,.446,.071,.01,.022)
 box(body,0,.322,1.17,.52,.255,.33,bevel=.061)
 box(pad,0,.17,1.17,.44,.115,.22,bevel=.037)
 box(red,0,.454,1.18,.31,.016,.036)
 for j in range(3):box(silver,0,.433,.51+j*.14,.32,.026,.04)
def terminal(i,x,y,floor,angle,width,offset,title,damaged):
 global frame
 base=pos(x,y,floor)@rot(angle)
 frame=base
 half=width*.5
 glow=amber if damaged else cyan
 # Reinforced gantry and service drawers
 box(ink,0,0,.765,width,1.15,.205,bevel=.075)
 box(silver,0,0,.881,width-.11,1.04,.045,bevel=.014)
 box(body,0,-.47,.46,width-.35,.16,.52,bevel=.05)
 box(red,0,-.558,.54,width-.68,.026,.035)
 box(glow,0,.579,.77,width-.22,.018,.024)
 for side in [-1,1]:
  col=(half-.3)*side
  box(body,col,0,.361,.48,.9,.693,bevel=.065)
  box(ink,col,0,.08,.55,.96,.15,bevel=.04)
  for j in range(3):
   box(ink,col,.452,.21+j*.17,.39,.041,.14)
   box(silver,col,.481,.236+j*.17,.19,.031,.022)
  box(paint,side*(half-.073),0,.868,.12,1.06,.065)
  for j in range(5):box(ink,side*(half-.073),.08+j*.083,.904,.096,.042,.009)
 # Touch controls and status keys
 box(ink,0,.294,.922,1.2,.36,.045,bevel=.02)
 for j in range(3):
  for k in range(12):box(glow if (k+j)%9==i else pad,(k-5.5)*.092,.18+.09*j,.954,.074,.063,.02)
 for k in range(3):box([red,amber,ice][k],.78,.18+.091*k,.916,.163,.061,.028)
 count=2 if width<3 else 3
 for j in range(count):
  xx=(j-(count-1)/2)*1.25
  hit=damaged and j==0
  frame=base@pos(xx,-.308,1.49)@rot(xx*.17)@roll(.20 if hit else 0)
  box(body,0,-.05,-.34,.112,.105,.51,bevel=.02)
  box(ink,0,0,0,1.215,.114,.81,bevel=.046)
  box(soot,0,.061,0,1.122,.014,.707)
  box(glow,0,.073,.30,1.03,.01,.014)
  label('BREACH' if hit else title,0,.077,.2,.77,.092,red if hit else ice)
  # Bioscan telemetry
  for k in range(19):
   h=rng.uniform(.025,.19)
   box(glow if k%5 else red,-.47+.032*k,.075,-.225+h/2,.019,.009,h)
  for k in range(5):box(glow,.325,.075,.04-k*.062,.17+.1*rng.random(),.009,.015)
  if hit:
   ball(soot,(.07,.081,-.01),(.11,.023,.092))
   for k in range(9):
    t=k*tau/9
    pt=(.07,.092,-.01)
    for m in range(3):
     t+=rng.uniform(-.49,.49)
     q=(pt[0]+.13*math.cos(t),.092,pt[2]+.11*math.sin(t))
     rod(silver if k%3 else acid,pt,q,.008,.004,3);pt=q
   for k in range(4):
    pts=[(-.32+.083*k,.02,-.34),(-.48+.08*k,.11,-.48),(-.46+.07*k,.26,-.57),(-.38+.085*k,.53,-.56)]
    for p,q in zip(pts,pts[1:]):rod(red if k==1 else ink,p,q,.013)
 frame=base
 if damaged:
  # Chitin anchoring around the busted monitor, splitting into luminous tendrils.
  for k in range(9):
   a=k*2.4
   start=(-half+.19,-.19,.94)
   tip=(-half+.14+math.cos(a)*.26,-.2+.27*math.sin(a),1.22+rng.random()*.85)
   rod(purple,start,tip,.155,.006)
   ball(acid,(-half+.19+.16*math.cos(a),-.19+.15*math.sin(a),1.05+rng.random()*.31),(.051,.065,.099))
  for k in range(4):
   xx=-half+.04+k*.095
   vein([(xx,-.13,1.2),(xx,.24,1.01),(xx,.59,.91),(xx+.12,.62,.63),(xx-.02,.58,.29),(xx+.08,.65,.073),(xx+.26,.87,.035)],.075)
  for k in range(19):
   angle=k*2.4;dist=rng.uniform(.15,.52)
   ball(soot,(-half+.25+math.cos(angle)*dist,.49+math.sin(angle)*dist,.017),(.22,.16,.019))
   box(silver if k%3==0 else body,-half+.29+.47*math.cos(angle),.67+.36*math.sin(angle),.052,.118,.066,.049,tilt=k*.15)
 chair(base@pos(0,offset,0),damaged)
# Ground floor workstations export separately with inward-facing interactive screens.
def station(name,title,offset,damage):
 global bm
 terminal(1,0,0,0,0,2.8,offset,title,damage)
 mesh=bpy.data.meshes.new(name);bm.to_mesh(mesh);bm.free();bm=bmesh.new()
 for m in mats:mesh.materials.append(m)
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
 bpy.context.view_layer.objects.active=obj;obj.select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),use_selection=True,export_format='GLB',export_animations=False,export_yup=True)
 obj.select_set(False)
station('MissionDesk','MISSIONS',1.1,True)
station('BadgeDesk','BADGES',1.1,True)
station('TraderDesk','TRADER',1.1,False)
station('GearDesk','STORAGE',1.98,False)
terminal(5,8,7.5,5.24,0,4.3,1.1,'OPERATIONS',False)
terminal(6,-8,7.5,5.24,0,4.3,1.1,'RESEARCH',True)
# Breached east equipment bay. A blackened crater with peeled plating,
# an embedded spore pod, and split conduits running down the wall.
for level in [0,1]:
 frame=pos(7.6 if level==0 else -8.2,10.28,3.05+level*3.45)
 box(ink,0,0,0,4,.16,2.43,bevel=.08)
 for side in [-1,1]:
  box(silver,side*1.88,-.11,0,.075,.085,2.25)
  box(red,side*1.77,-.115,0,.045,.056,1.92)
  for j in range(6):box(body,side*1.4,-.12,j*.32-.8,.46,.08,.25,bevel=.018)
 ball(soot,(0,-.18,0),(1.27,.13,1.15))
 for j in range(30):
  a=j*tau/30
  def rim(r,depth):return (math.sin(a)*r,depth,math.cos(a)*r*.82)
  rod(body if j%3 else silver,rim(1.1,-.18),rim(.82,-rng.uniform(.41,.8)),.15,.01,4)
  rod(resin,rim(.22,-.3),rim(rng.uniform(.53,.88),-rng.uniform(.42,.77)),.105,.02)
  if j%3==0:rod(acid,rim(.19,-.84),rim(.54,-.63),.016,.006)
 for j in range(12):
  a=j*2.399
  ball(purple,(.32*math.sin(a),-.69,.35*math.cos(a)),(.16,.195,.22))
  ball(acid,(.32*math.sin(a),-.853,.35*math.cos(a)),(.068,.073,.12))
 ball(resin,(0,-.76,0),(.24,.21,.34))
 ball(acid,(0,-.937,0),(.056,.07,.28))
 for k in range(5):
  s=(k-2)*.17
  vein([(s,-.44,-.31),(s+.27,-.45,-.68),(s+.33,-.29,-.97),(s+.24,-.31,-1.14)],.064)
# Ceiling service conduits and hanging cut wires. All high above desk footprints.
for x in [-7,7]:
 frame=pos(x,7,4.86)
 box(ink,0,0,0,3.4,.63,.13)
 for j in [-1,1]:
  box(body,j*.88,0,-.094,1.54,.47,.11,bevel=.034)
  box(red if x>0 else cyan,j*.88,0,-.154,1.39,.145,.02)
 for k in range(5):
  xx=.76+.12*k
  points=[(xx,0,-.08),(xx+.07,0,-.35),(xx+.02,.12,-.52),(xx+.13,.13,-.62-.12*k)]
  for p,q in zip(points,points[1:]):rod(ink,p,q,.019)
  ball(amber,points[-1],(.022,.022,.032))
mesh=bpy.data.meshes.new('Outpost Interior')
bm.to_mesh(mesh);bm.free()
for m in mats:mesh.materials.append(m)
obj=bpy.data.objects.new('Outpost Interior',mesh)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.context.view_layer.update()
print('Interior triangles',len(mesh.loop_triangles),obj.dimensions)
bpy.ops.export_scene.gltf(filepath=str(out.parents[2]/'scripts'/'outpost-interior.glb'),use_selection=True,export_format='GLB',export_animations=False,export_yup=True)

