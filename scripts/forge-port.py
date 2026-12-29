"""Blender 5.1 background export, all dimensions metres. Run with blender -b -P scripts/forge-port.py."""
import bpy,math,random
from mathutils import Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
out=Path(__file__).resolve().parents[1]/'assets/Models/Metro'
out.mkdir(exist_ok=True,parents=True)
random.seed(140)
# Tiled weather map shared by all non-emissive materials in each asset.
import numpy as np
rng=np.random.default_rng(777)
size=192
yy,xx=np.mgrid[:size,:size]
def grain(w,h):
 grid=rng.normal(0,1,(h,w))
 x=xx*w/size;y=yy*h/size
 i=x.astype(int);j=y.astype(int)
 def row(k):return grid[k,i]*(1-x+i)+grid[k,(i+1)%w]*(x-i)
 return row(j)*(1-y+j)+row((j+1)%h)*(y-j)
dirt=grain(8,6)*.042+grain(32,16)*.052+grain(80,72)*.056+grain(192,192)*.054
drips=np.clip(grain(84,4)*.69+grain(19,8)*.64-dirt*2-1.12,0,1)
data=np.ones((size,size,4),dtype='f')
for i,c in enumerate((.18,.44,.6)):
 data[:,:,i]=np.clip(.839+dirt+.079*grain(82,5)-drips*c,.13,1)
patina=bpy.data.images.new('Salt, pitting and rain streaks',width=size,height=size,alpha=False)
patina.pixels.foreach_set(data.reshape(-1));patina.update();patina.pack()
tints={}
mats={}
for key,rgb in dict(iron='303d43',coal='151e24',rust='9f4a29',wood='835232',oak='bd9664',canvas='79724d',olive='474e36',paint='e2a124',signal='f65125',white='dfdfcc',sea='145969',glass='132937',steel='889593',neon='ffb650',light='b9eff7',sand='c6ab7b',silt='b49b73',frond='285831',tip='547838').items():
 m=bpy.data.materials.new(key)
 m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF')
 color=tuple((int(rgb[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
 tints[key]=color
 p.inputs['Base Color'].default_value=color
 p.inputs['Roughness'].default_value=.25 if key=='glass' else .7
 if key in ('steel','iron','rust','paint'):p.inputs['Metallic'].default_value=.46
 if key in ('light','neon'):
  p.inputs['Emission Color'].default_value=color
  p.inputs['Emission Strength'].default_value=2.2
 if key not in ('light','neon','glass'):
  nodes=m.node_tree.nodes
  tex=nodes.new('ShaderNodeTexImage');tex.image=patina
  mult=nodes.new('ShaderNodeMixRGB');mult.blend_type='MULTIPLY'
  mult.inputs[0].default_value=1;mult.inputs[1].default_value=color
  m.node_tree.links.new(tex.outputs['Color'],mult.inputs[2])
  m.node_tree.links.new(mult.outputs['Color'],p.inputs['Base Color'])
 mats[key]=m
verts=[];faces=[];indices=[]
def poly(m,v):
 n=len(verts);verts.extend(v);faces.append(tuple(range(n,len(verts))));indices.append(list(mats).index(m))
def loft(m,lo,hi):
 poly(m,lo[::-1]);poly(m,hi)
 for i in range(len(lo)):poly(m,[lo[i-1],lo[i],hi[i],hi[i-1]])
def beam(m,a,b,w,d=None,n=0):
 a=Vector(a);b=Vector(b);q=(b-a).to_track_quat('Z','Y')
 xy=[(.5*math.cos(i*math.tau/n),.5*math.sin(i*math.tau/n)) for i in range(n)] if n else [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]
 r=[q@Vector((x*w,y*(d or w),0)) for x,y in xy]
 loft(m,[a+v for v in r],[b+v for v in r])
def box(m,x,y,z,w,d,h):
 lo=[(x+i*w/2,y+j*d/2,z-h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
 loft(m,lo,[(x,y,z+h) for x,y,z in lo])
def cyl(m,x,y,z,w,h):beam(m,(x,y,z-h/2),(x,y,z+h/2),w,n=12)
# Blender can omit a constant multiplier from a MixRGB texture. Set it explicitly.
import struct,json
def preserve_tint(name):
 path=out/(name+'.glb')
 data=path.read_bytes()
 n=struct.unpack_from('<I',data,12)[0]
 doc=json.loads(data[20:20+n])
 for mat in doc['materials']:
  p=mat['pbrMetallicRoughness']
  if 'baseColorTexture' in p:
   p['baseColorFactor']=tints[mat['name']]
 chunk=json.dumps(doc,separators=(',',':')).encode()
 chunk+=b' '*(-len(chunk)%4)
 path.write_bytes(data[:8]+struct.pack('<II',len(data)-n+len(chunk),len(chunk))+data[16:20]+chunk+data[20+n:])
def export(name):
 mesh=bpy.data.meshes.new(name)
 mesh.from_pydata(verts,[],faces)
 for m in mats.values():mesh.materials.append(m)
 for f,i in zip(mesh.polygons,indices):f.material_index=i
 mesh.update()
 texcoords=mesh.uv_layers.new(name='Weather')
 for face in mesh.polygons:
  axis=max(range(3),key=lambda i:abs(face.normal[i]))
  for loop in face.loop_indices:
   p=mesh.vertices[mesh.loops[loop].vertex_index].co
   u,v=(p.y,p.z) if axis==0 else (p.x,p.z) if axis==1 else (p.x,p.y)
   if name=='Pier' and axis==2:u,v=v,u
   texcoords.data[loop].uv=(u*.48,v*.45)
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
 bpy.ops.object.select_all(action='DESELECT');obj.select_set(True)
 if name=='Palm':
  bpy.context.view_layer.objects.active=obj
  obj.shape_key_add(name='Basis')
  k=obj.shape_key_add(name='Wind')
  for v in k.data:
   x,y,z=v.co
   v.co.x+=.135*(z/7)**2
   v.co.z+=.115*math.sin(x+y)*min(1,max(0,z-4))
  for f,a in [(1,0),(31,1),(61,0)]:
   k.value=a;k.keyframe_insert('value',frame=f)
 bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_animations=True)
 preserve_tint(name)
 print(name,tuple(round(c,2) for c in obj.dimensions))
 verts.clear();faces.clear();indices.clear()
 obj.location.x=len(bpy.data.objects)*15
def drum(x,y,z):
 cyl('rust',x,y,z+.47,.6,.94)
 for k in (.04,.29,.66,.9):cyl('iron',x,y,z+k,.62,.04)
 cyl('steel',x+.16,y,z+.95,.095,.035)
def crate(x,y,z):
 box('wood',x,y,z+.5,1,1,1)
 for i in (-1,1):
  beam('oak',(x-.44,y+i*.51,z+.07),(x+.44,y+i*.51,z+.93),.095)
  for j in (-1,1):box('oak',x+i*.46,y+j*.46,z+.5,.12,.12,1)
  box('oak',x,y,z+.5+i*.43,1.04,1.04,.11)
def antenna(x,y,z):
 cyl('iron',x,y,(z+9.9)/2,.09,9.9-z)
 cyl('signal',x,y,9.95,.13,.1)
 for i in range(4):box('steel',x,y,9.65-.21*i,.55+.24*i,.05,.04)
wear=random.Random(91)
def stain(x,y,z,width,length,n):
 for i in range(n):
  u=x+wear.uniform(-.5,.5)*width
  d=wear.uniform(.008,.053)
  h=length*wear.uniform(.15,1)
  tri=[(u-d,y,z),(u+d,y,z),(u+d*.53,y,z-h)]
  poly('rust' if i%3 else 'iron',tri if y>0 else tri[::-1])
def stripe(x,y,z,count,step=.28):
 for j in range(count):
  u=x+(j-(count-1)/2)*step
  m='coal' if j%3 else 'iron'
  quad=[(u-step*.46,y,z-step*.4),(u+step*.23,y,z-step*.4),(u+step*.46,y,z+step*.4),(u-step*.23,y,z+step*.4)]
  poly(m,quad[::-1] if y>0 else quad)
def digits(x,y,z,text,scale):
 for i,n in enumerate(text):
  for seg in {'0':'abcedf','3':'abcdg','7':'abc','1':'bc','2':'abdeg','4':'fgbc'}[n]:
   j='abcdefg'.index(seg)
   dx=[0,1,1,0,-1,-1,0][j];dz=[2,1,-1,-2,-1,1,0][j]
   u=x+(-1 if y>0 else 1)*scale*((i-(len(text)-1)*.5)*3+dx)
   box('white',u,y,z+dz*scale,(.35 if dx else 1.8)*scale,.021,(1.79 if dx else .35)*scale)
S=(-1,1)
# Shipyard portal crane with cross bracing, travelling block and suspended container.
for s in S:
 box('iron',s*3,-1,.2,.86,6,.4)
 for j in S:
  beam('paint',(s*3,j*2.4-1,.36),(s*1.6,j*1.15-1,4.65),.52)
  beam('rust',(s*3,j*2.4-1,.36),(s*1.6,-j*1.15-1,4.65),.16)
 for i in range(9):
  x=i-4.45
  beam('paint',(x,s*.42,7),(x+1,s*.42,8),.1)
  beam('iron',(x,s*.42,8),(x+1,s*.42,7),.07)
 for k in (7,8):box('paint',0,s*.42,k,9.4,.19,.18)
 beam('coal',(s*4.55,0,8),(1,0,9.9),.055)
 beam('paint',(s*.65,0,8),(1,0,9.9),.16)
box('iron',0,-1,4.72,5.4,3.6,.36)
cyl('rust',0,-1,5.08,1.95,.43)
box('paint',0,-.65,6.08,2.8,2.85,1.64)
box('glass',0,-.65,6.33,2.87,2.9,.78)
for x in S:
 for y in S:box('iron',x*1.38,-.65+y*1.41,6.33,.13,.12,.9)
box('neon',0,.8,6.86,1.55,.12,.11)
box('iron',3.8,0,6.45,1.68,1.84,1.16)
for s in S:beam('coal',(-3.94,s*.4,7),(-3.94,s*1.55,3.6),.055)
box('sea',-3.94,0,2.79,1.64,4.3,1.62)
for s in S:
 for j in range(18):box('iron',-3.94+s*.83,j*.23-1.95,2.79,.07,.085,1.58)
 box('paint',-3.94,0,2.79+s*.81,1.78,4.4,.1)
crate(1,3,0);crate(2.1,3,0);drum(3.2,3,0)
for s in S:
 box('paint',3.82,s*.937,6.36,1.56,.04,.27)
 stripe(3.82,s*.964,6.36,6,.25)
 stain(3.8,s*.933,6.19,1.48,.28,10)
 box('iron',-3.94,s*2.17,2.82,1.52,.044,.84)
 digits(-3.94,s*2.21,2.82,'07',.15)
 stain(-3.94,s*2.161,2.35,1.52,.32,9)
stain(0,-2.086,5.92,2.68,.54,12)
export('DockCrane')
# Freight shed
box('sea',0,0,3.38,9.45,8.75,6.76)
for s in S:
 for i in range(25):box('iron',4.74*s,i*.35-4.2,3.3,.085,.085,6.6)
 for y in range(-3,4):box('glass',4.79*s,y,5.43,.08,.88,1.13)
 for x in (-2.34,2.34):
  box('coal',x,s*4.42,2.12,4,.14,4.24)
  for j in range(14):box('steel',x,s*4.51,.19+j*.29,3.7,.1,.245)
  box('paint',x,s*4.57,3.56,3.72,.05,.27)
  box('light',x,s*4.56,4.54,2.2,.18,.13)
  for a in S:cyl('paint',x+a*1.85,s*4.77,.48,.18,.96)
 for i in range(10):box('glass',i-.45*10,s*4.39,5.7,.86,.15,.89)
 for i in range(17):
  x=(i+.5)*.28*s
  box('iron',x,0,6.72+(4.76-abs(x))*.22,.285,9.55,.17)
  box('steel',x,0,6.81+(4.76-abs(x))*.22,.05,9.55,.06)
 for i in range(10):
  x=(i+.5)*.46*s
  box('sea',x,0,6.7+(4.76-abs(x))*.11,.46,8.7,(4.76-abs(x))*.22)
antenna(2,2,7)
for i in range(3):
 cyl('steel',-2,i*1.8,7.38,.72,1.02)
 cyl('coal',-2,i*1.8,7.94,.93,.12)
for s in S:
 for i,x in enumerate((-2.34,2.34)):
  stripe(x,s*4.608,3.56,14,.26)
  box('iron',x,s*4.596,2.24,2.14,.068,1.66)
  digits(x,s*4.65,2.24,'03' if i else '04',.32)
  for h in (3.42,1.39):stain(x,s*4.567,h,3.46,1.15,21)
  for a in S:
   for z in (.34,.68):cyl('coal',x+a*1.85,s*4.77,z,.184,.118)
 stain(0,s*4.383,5.25,9.24,.89,48)
export('Warehouse')
# Salvager compound, sheet metal, patched canvas, barricades and scrap
for x,y,h in [(-2.52,1.94,3.3),(2.26,2.1,4.35),(2.32,-2.47,2.78)]:
 box('wood',x,y,h/2,3.84,3.82,h)
 box('coal',x,y-1.94,1.08,1,.11,2.16)
 for i in S:
  box('glass',x+i*1.18,y-1.94,1.52,.85,.11,.8)
  for j in range(10):
   box(random.choice(['rust','canvas','olive','oak','steel']),x+i*1.94,y-1.7+j*.38,h*.51,.13,.34,h*random.uniform(.88,1.02))
  beam('wood',(x+i*1.98,y-1.89,.2),(x+i*1.98,y+1.89,h-.2),.14)
 for k in range(15):
  box(random.choice(['olive','rust','canvas']),x-1.96+k*.28,y,h+.12+abs(k-7)*-.049,.29,random.uniform(4,4.52),.17)
 box('neon',x,y-2,2.28,.58,.13,.08)
antenna(2,2,4)
for j in range(12):box(random.choice(['rust','iron','wood']),-4.65,-4.41+.36*j,.76,.13,.35,random.uniform(1.2,1.5))
for i in range(3):drum(-3.9+i*.68,-1.72,0)
crate(-3.48,-3.55,0);crate(-2.3,-3.55,0);crate(-3.05,-3.55,1)
for i in range(5):beam('iron',(-1.6,-4.48,i*.21+.11),(-1.6,-2.5,i*.21+.11),.22,n=8)
for x,y,h in [(-2.52,1.94,3.3),(2.26,2.1,4.35),(2.32,-2.47,2.78)]:
 for s in S:
  u=x+s*1.18
  for j in S:beam('oak' if j==1 else 'rust',(u-.52,y-2.024,1.52-.38*j),(u+.52,y-2.024,1.52+.38*j),.11)
  stain(u,y-1.924,1.11,.89,.98,10)
 for j in range(4):box('rust' if j%2 else 'iron',x+.19*j-.29,y-2.01,.72,.17,.05,1.42-j*.15)
 for i in range(7):box('coal',x+wear.uniform(-1.7,1.7),y-1.932,h-.63+wear.uniform(-.1,.1),.047,.031,.048)
export('Camp')
for s in S:
 for t in S:
  beam('wood',(s*3.35,t*3.35,.075),(s*1.85,t*1.85,7.9),.32)
  for k in range(2):
   a=3.35-.57*k;b=a-.57
   beam('rust',(s*a,t*a,k*3+.076),(s*b,-t*b,k*3+3),.16)
   beam('oak',(s*a,t*a,k*3),(-s*b,t*b,k*3+3),.16)
  box('iron',s*2.76,t*2.76,6.54,.09,.09,1.18)
 for z in (6.5,7.1):
  box('wood',0,s*2.76,z,5.58,.09,.09)
  box('wood',s*2.76,0,z,.09,5.58,.09)
 for i in range(10):
  box(random.choice(['olive','canvas','rust']),-1.75+i*.39,1.92*s,6.57,.39,.11,1.13)
  box('canvas',1.92*s,-1.75+i*.39,6.57,.11,.39,1.13)
 box('wood',s*.39,-2.58,3,.1,.1,6)
for i in range(17):box('steel',0,-2.58,.3+i*.33,.81,.08,.08)
box('wood',0,0,5.91,5.74,5.74,.23)
for i in range(15):box('olive' if i%3 else 'canvas',-2.38+i*.34,0,8.16-abs(i-7)*.052,.345,4.83,.14)
antenna(0,0,8)
for i in range(3):crate(-4,1.2*i,0);drum(4,-1.2*i,0)
for s in S:
 box('iron',0,s*2.82,6.65,1.76,.08,1.1)
 digits(0,s*2.89,6.65,'12',.21)
 stain(0,s*2.867,7.19,1.68,.64,10)
 for j in S:
  beam('rust',(j*2.76,s*2.76,7.1),(j*1.51,s*2.76,6.07),.09)
  box('neon',2.72*j,s*2.72,7.22,.15,.14,.16)
export('Watchtower')
# Pilot tug, chined hull and rubber fenders
outline=[(-1.65,-4.7),(1.65,-4.7),(1.9,2.64),(1,4.18),(0,4.88),(-1,4.18),(-1.9,2.64)]
def ring(z,s):return [(x*s,y*s,z) for x,y in outline]
loft('sea',ring(-.6,.73),ring(.63,1))
loft('signal',ring(.62,1),ring(.76,1))
loft('iron',ring(.76,1),ring(.86,.98))
box('white',0,.45,1.69,2.94,3.42,1.68)
box('glass',0,.45,2.17,3.01,3.51,.62)
box('signal',0,.45,2.6,3.27,3.8,.18)
for i in S:
 for y in [-1.26,0,1,2.16]:box('white',i*1.48,y,2.17,.1,.12,.72)
 for x in (-1,0,1):box('iron',x,i*1.75+.45,2.17,.07,.09,.64)
 for y in (-3,-1,1,2):
  beam('coal',(i*1.73,y,.61),(i*1.99,y,.61),.72,n=12)
  beam('iron',(i*1.73,y,.61),(i*2,y,.61),.36,n=12)
 cyl('iron',i,-1.61,1.95,.36,2.19)
 cyl('paint',i,-1.61,2.76,.38,.19)
cyl('steel',0,0,3.34,.11,1.32)
box('white',0,0,3.58,1.38,.2,.17)
box('light',0,2.34,2.62,1.35,.11,.07)
crate(.58,-3,.86);drum(-.68,-3,.86)
for s in S:
 stain(0,.45+s*1.72,1.84,2.83,.82,20)
 box('sea',0,.45+s*1.74,1.39,1.47,.045,.71)
 digits(0,.45+s*1.78,1.39,'07',.14)
 for z in (.96,1.26):
  beam('steel',(s*1.67,2.31,z),(s*.77,4.13,z),.048)
  beam('steel',(s*.77,4.13,z),(0,4.56,z),.048)
 for x,y in [(1.67,2.31),(.77,4.13)]:cyl('steel',x*s,y,1.06,.06,.48)
export('Boat')
for j in range(40):box(random.choice(['oak','wood','wood','canvas']),0,j*.35-6.825,-.1,5.96,.333,.2)
for s in S:
 box('iron',s*2.54,0,-.33,.32,14,.34)
 for i in range(5):
  y=-6.5+i*3.25
  cyl('wood',s*2.64,y,-1.15,.48,3.7)
  for z in (-.22,.38,.67):cyl('iron',s*2.64,y,z,.51,.08)
  if i<4:beam('wood',(s*2.64,y,-2.4),(s*2.64,y+3.25,-.32),.24)
crate(1.91,-2,0);crate(1.91,-.88,0);drum(-2.08,4.7,0)
for j in range(40):
 y=j*.35-6.825
 for s in S:
  x=s*wear.uniform(2.21,2.38)
  poly('iron',[(x-.036,y-.03,.009),(x+.036,y-.03,.009),(x+.036,y+.03,.009),(x-.036,y+.03,.009)])
  x=s*wear.uniform(1,2.54)
  poly('coal',[(x-.36,y-.014,.006),(x+.47,y,.006),(x-.15,y+.011,.006)])
for s in S:
 for t in S:
  for j in range(4):box('paint',s*2.07,t*(5.18+j*.42),.012,.21,.31,.014)
export('Pier')

# Wind-swept coconut palm, curved segmented fronds
for i in range(19):
 cyl('wood',.12*math.sin(i/6),0,.15+i*.3,.48-i*.01,.32)
 cyl('oak',.12*math.sin(i/6),0,.28+i*.3,.49-i*.01,.044)
for i in range(13):
 a=i*math.tau/13
 axis=Vector((math.cos(a),math.sin(a),0));side=Vector((-math.sin(a),math.cos(a),0))
 def mid(t):
  return Vector((0,0,5.56+4*t*(1-t)*(1.34 if i%2 else .96)-(i%3)*.56*t))+axis*t*(2.6+.32*(i%3))
 for j in range(7):
  p=mid(j/7);q=mid((j+1)/7)
  beam('olive',p,q,.056)
  for s in S:
   tip=(p+q)*.5+s*side*(.11+.36*math.sin((j+.5)*math.pi/7))+axis*.28-Vector((0,0,.25))
   tri=[p,q,tip]
   for face in [tri,tri[::-1]]:poly('frond' if (j+i)%3 else 'tip',face)
for i in S:cyl('wood',i*.2,.06,5.44,.23,.33)
for i in (2,5,7,11):
 a=i*math.tau/13
 axis=Vector((math.cos(a),math.sin(a),0));side=Vector((-math.sin(a),math.cos(a),0))
 for j in range(4):
  pos=Vector((0,0,5.54));p=pos+axis*(j*.4)-Vector((0,0,.085*j*j));q=pos+axis*((j+1)*.4)-Vector((0,0,.085*(j+1)**2))
  tri=[p,q,(p+q)*.5+side*.18-Vector((0,0,.21))]
  for face in (tri,tri[::-1]):poly('oak' if j>1 else 'olive',face)
export('Palm')
box('sand',0,0,-.089,10,10,.178)
for i in range(61):
 x=random.uniform(-4.3,4.3);y=random.uniform(-4.8,4.8)
 poly('silt',[(x-.51,y,.003),(x+.51,y+.044,.003),(x-.21,y+.09,.003)])
for i in range(90):
 x=wear.uniform(-4.85,4.85);y=wear.uniform(-4.85,4.85);r=wear.uniform(.018,.093)
 poly(wear.choice(['silt','oak','canvas','white']),[(x-r,y,.004),(x+r,y-.021,.004),(x-.44*r,y+r*.55,.004)])
export('Sand')
# Raised beach bar with striped parasols, stools, slatted teak and roof beacon.
box('wood',0,1.7,.16,8.2,5.7,.32)
box('sea',0,3.84,1.96,6.7,1.3,3.36)
box('coal',0,3.15,2.05,5.3,.12,2.08)
for z in (1.34,1.99,2.64):
 box('oak',0,2.97,z,5.45,.35,.095)
 for j in range(12):cyl(random.choice(['sea','olive','signal','white']),j*.43-2.35,2.96,z+.22,.14,.33)
for s in S:
 for t in S:cyl('wood',3.65*s,1.74+2.42*t,2.14,.26,3.8)
 box('sea',3.12*s,1,1.01,.56,2.14,1.4)
 box('oak',3.12*s,1,1.76,.73,2.33,.14)
 box('iron',3.73*s,-.72,2.86,.4,.4,.48)
 box('neon',3.73*s,-.945,2.86,.31,.05,.32)
box('sea',0,.15,1.01,6.5,.58,1.4)
box('oak',0,.15,1.76,6.8,.78,.14)
for i in range(7):
 cyl('iron',i*.87-2.61,-.75,.72,.13,.91)
 cyl('signal',i*.87-2.61,-.75,1.21,.49,.13)
for j in range(9):
 box('canvas' if j%2 else 'oak',0,1.6,3.9+j*.23,9-j*.81,6.56-j*.66,.28)
box('neon',0,-1.73,3.88,7,.075,.085)
antenna(0,1.6,5.6)
for s in S:
 x=s*2.95;y=-3.18
 cyl('iron',x,y,1.44,.092,2.88)
 cyl('oak',x,y,.97,1.47,.104)
 for i in range(12):
  def pt(t):return (x+1.55*math.cos(math.tau*t/12),y+1.55*math.sin(math.tau*t/12),2.24)
  tri=[pt(i),pt(i+1),(x,y,2.91)]
  for face in [tri,tri[::-1]]:poly('white' if i%2 else 'signal',face)
for j in range(17):
 box('oak' if j%4 else 'rust',j*.37-2.96,-.16,.99,.061,.07,1.28)
stain(0,-.146,1.65,6.3,.79,47)
stain(0,-1.685,4.036,8.78,.22,37)
for j in range(9):
 if j:beam('coal',(-3.65+(j-1)*.92,-1.72,3.69-.39*math.sin((j-1)*math.pi/8)),(-3.65+j*.92,-1.72,3.69-.39*math.sin(j*math.pi/8)),.012)
 cyl('neon' if j%3 else 'iron',-3.65+j*.92,-1.72,3.61-.39*math.sin(j*math.pi/8),.083,.16)
export('BeachBar')

