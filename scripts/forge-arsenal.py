"""Build Onyx expansion from the live game's art generator. Run from scene root with Python.
Follow with Blender -b -P scripts/render-arsenal.py for the HUD and review render.
"""
import sys,runpy,json,struct,io
from pathlib import Path
import numpy as np
from PIL import Image
models={'Viper':'Rifle','Spectre':'Rifle','Talon':'Pistol','Nova':'Shotgun','Arc':'Rifle'}
requested=sys.argv[1:] or list(models)
sys.argv=['build-fps.py','library']
base=runpy.run_path('scripts/build-fps.py')
export=base['export']
g=export.__globals__
shell=g['shell']
tube,block,bar,rot,bolt,line,use=[g[k] for k in ('tube','block','bar','rot','bolt','line','use')]
out=Path('assets/Models')
originalMaps=g['maps']

def segment(y,z,end,r,m,n=16):
 tube((0,y,z),(0,y,end),r,m,n)
def sight():
 for z in [-1,11]:
  block((0,12.5,z),(4.8,3,2.4),1,.35,edge=3)
  segment(16,z-1,z+1,3.2,2)
 segment(16,-8,22,2.54,1,20)
 for a,b,r,m in [(-9.8,-5,3.87,2),(-10.2,-9.8,3.58,1),(-10.32,-10.2,3.06,5),(-10.44,-10.3,2.86,4),(-5,-4.25,3.55,5),(14,17,3.14,4),(17,24,4.25,2),(23,24,4.35,5),(24,24.25,3.66,4)]:
  segment(16,a,b,r,m,20)
 for i in range(5):segment(16,-9+i*.65,-8.64+i*.65,4,4)
 tube((0,18,5),(0,20.45,5),1.8,4,16)
 for s in (-1,1):
  tube((s*1.9,16,5),(s*4,16,5),1.67,1)
  bolt((s*4,16,5),(s,0,0),.84)
 line([(-1.6,16,-10.5),(1.6,16,-10.5)],.046)
 line([(0,14.4,-10.5),(0,17.6,-10.5)],.046)

def upgraded():
 global shellMesh
 shell()
 use('Motion')
 vs=g['vertices']
 for i,v in enumerate(vs):
  x,y,z=v[:3]
  if variant=='Viper':
   # Fold the stock, shorten the front end without moving the supporting hand.
   if z< -7:z=-7+(z+7)*.38
   if z>36:z=36+(z-36)*.485
   if v[8]==list(g['bones']).index('Cell'):
    y*=1.35
    z+=max(0,-y)**2*.013
   if y>11.6:y=11.6+(y-11.6)*.68
  elif variant in ('Spectre','Arc') and y>11.45 and -1<z<10 and variant=='Spectre':
   y=11.45+(y-11.45)*.17
  vs[i]=(x,y,z,*v[3:])
 if variant=='Viper':
  for s in (-1,1):
   for i in range(3):
    block((s*3.64,6.2,10.9+i*2.1),(.34,3.35,.85),5,.14,rot(-23))
   bar((s*3.55,7,-5),(s*3.55,8.5,-13),.45,.66,3)
  segment(7.8,41,48,2.45,4)
  segment(7.8,46,46.6,2.61,5)
  segment(7.8,47,48,2.61,1)
 elif variant=='Spectre':
  sight()
  segment(7.8,58,89.5,1.48,3)
  for a,b,r,m in [(58,62,2.34,2),(72,73,2.5,5),(73,88,2.8,2),(88,89.5,2.85,1)]:
   segment(7.8,a,b,r,m)
  for i in range(6):segment(7.8,75+i*1.8,75.85+i*1.8,2.91,4)
  for s in (-1,1):
   bar((s*2,5,45),(s*3,2,67),1.1,1.1,3)
   tube((s*2,6,45),(s*3.5,6,45),1.3,4)
   block((s*3.5,6.9,15),(.6,2.4,7.8),3,.1)
   block((s*3.84,6.9,15),(.1,.4,6.5),5)
 elif variant=='Talon':
  use('Impulse')
  block((0,7,23.5),(6.4,6.2,9.9),1,.95,edge=3)
  segment(7,28,28.55,2.2,4)
  segment(7,28.5,28.61,1.6,5)
  segment(7,28.6,28.65,1.39,4)
  for s in (-1,1):
   block((s*2.8,6.4,11.9),(.6,4.5,13.1),3,.45)
   for i in range(3):block((s*3.22,7,20+i*2.75),(.18,3.62,1.43),4,.4,rot(-15))
   for a in [-1,1]:
    bar((s*3.17,4.6,12-a*2.3),(s*3.17,8.2,12+a*2.3),.26,.61,5)
   block((s*3,6.4,7.2),(.4,3.2,.5),5)
  use('Motion')
  block((0,3,21),(4.6,2.2,8.85),2,.5)
  block((0,-6.8,1.3),(5.2,1.6,6.8),2,.47)
 elif variant=='Nova':
  block((0,-.8,14),(7,6,9),1,.5)
  tube((-7,-5,14),(7,-5,14),7.7,2,24)
  for s in (-1,1):
   for x,r,m in [(7,7.4,1),(7.25,6.83,5),(7.44,6.42,2),(7.57,4.83,4),(7.73,3.45,1),(7.9,2.2,2)]:
    tube((s*(x-.15),-5,14),(s*(x+.18),-5,14),r,m,24)
   for i in range(12):
    a=i*np.pi/6
    y=-5+5.6*np.cos(a);z=14+5.6*np.sin(a)
    tube((s*7.48,y,z),(s*7.74,y,z),.5,7,8)
   for i in range(4):
    z=38+i*3.2
    tube((s*3,5,z),(s*3,10,z),1.29,6)
    tube((s*3,9.5,z),(s*3,10.55,z),1.34,7)
  segment(7.54,59,68,3.5,2)
  for z in (60,63,66):segment(7.54,z,z+.68,3.59,5)
 elif variant=='Arc':
  # Twin containment rails, cyan capacitor and induction rings.
  for s in (-1,1):
   block((s*3.3,7.8,49),(2.81,6.45,36),2,.6,edge=3)
   block((s*4.75,7.8,52),(.22,2.32,25),7,.18)
   for i in range(6):block((s*4.89,7.8,40+i*4.1),(.25,4,1.4),1,.18,rot(20))
   block((s*3.45,11,54),(1.01,.4,24),7)
   block((s*4.1,6.98,14),(1.1,5.6,11),4,.7)
   tube((s*4.56,6.98,14),(s*4.76,6.98,14),2.56,7,20)
   tube((s*4.69,6.98,14),(s*4.86,6.98,14),1.96,2,16)
   tube((s*4.8,6.98,14),(s*4.97,6.98,14),1.1,7)
  segment(7.8,46,61,2.45,7)
  for z in (45,50,55):segment(7.8,z,z+1.7,5.72,1)
 shellMesh=(np.array(g['vertices']),list(g['indices']))

def portable():
 raw,indices=shellMesh
 doc=dict(asset={'version':'2.0','generator':'Exodus Arsenal'},scene=0,scenes=[{'nodes':[0]}],nodes=[dict(name=variant,mesh=0)],accessors=[],bufferViews=[],images=[],textures=[])
 data=bytearray()
 def view(b):
  index=len(doc['bufferViews'])
  doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(b)))
  data.extend(b);data.extend(bytes(-len(data)%4))
  return index
 def acc(a,t):
  a=np.array(a,dtype='<u2' if t=='SCALAR' else '<f4')
  item=dict(bufferView=view(a.tobytes()),componentType=5123 if t=='SCALAR' else 5126,type=t,count=len(a))
  if t=='VEC3':item.update(min=a.min(0).tolist(),max=a.max(0).tolist())
  doc['accessors'].append(item)
  return len(doc['accessors'])-1
 for i,b in enumerate(g['maps']):
  doc['images'].append(dict(bufferView=view(b),mimeType='image/png'))
  doc['textures'].append(dict(source=i))
 doc['materials']=[dict(name='Onyx '+variant,pbrMetallicRoughness=dict(baseColorTexture={'index':0},metallicRoughnessTexture={'index':1}),emissiveTexture={'index':2},emissiveFactor=[1,1,1])]
 # Merge coincident vertices that share the same UV and normals.
 raw,inv=np.unique(raw[:,:8],axis=0,return_inverse=True)
 assert len(raw)<65536
 attrs=dict(POSITION=acc(raw[:,:3]*[-.01,.01,.01],'VEC3'),NORMAL=acc(raw[:,3:6]*[-1,1,1],'VEC3'),TEXCOORD_0=acc(raw[:,6:8],'VEC2'))
 doc['meshes']=[dict(name=variant,primitives=[dict(attributes=attrs,indices=acc(inv.reshape(-1)[indices],'SCALAR'),material=0)])]
 doc['buffers']=[dict(byteLength=len(data))]
 js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
 (out/('Avatar'+variant+'.glb')).write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(data),len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)

if requested==['--starters']:
 # Export the exact same Onyx geometry as FPS_*, without adding the arm meshes or clips.
 for variant in ['Rifle','Pistol','Shotgun']:
  g.update(pistol=variant=='Pistol',heavy=variant=='Shotgun',bones={},vertices=[],indices=[])
  g['bone']('Motion',parent=None)
  shell()
  shellMesh=(np.array(g['vertices']),list(g['indices']))
  print(variant,len(g['indices'])//3,'triangles, muzzle (cm)',shellMesh[0][:,2].max())
  portable()
 sys.exit(0)

g['shell']=upgraded
for variant in requested:
 g['maps']=list(originalMaps)
 if variant=='Arc':
  for i in (0,2):
   atlas=Image.open(io.BytesIO(g['maps'][i]))
   atlas.paste((0,199,255),(384,128,512,256))
   f=io.BytesIO();atlas.save(f,'PNG');g['maps'][i]=f.getvalue()
 g['OUT']=Path('scripts/.arsenal-staging')
 g['OUT'].mkdir(exist_ok=True)
 export(models[variant])
 (g['OUT']/('FPS_'+models[variant]+'.glb')).replace(out/'FPS'/('FPS_'+variant+'.glb'))
 portable()
