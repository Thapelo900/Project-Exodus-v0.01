"""Rebuild the combined static map and matching half-metre navigation data."""
from pathlib import Path
import json,struct
import numpy as np
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]
c=json.loads((root/'scripts/exodus-layout.json').read_text())
data=bytearray()
fields='nodes meshes accessors bufferViews textures samplers images materials'.split()
out={key:[] for key in fields}
out.update(asset={'version':'2.0'},scene=0,scenes=[{'nodes':[]}],extensionsUsed=['KHR_materials_emissive_strength'])
land=Image.new('1',(960,960)); walls=Image.new('1',land.size)
def vec(x):return [x[k] for k in 'xyz']
def matrix(n):
 if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
 x,y,z,w=n.get('rotation',[0,0,0,1])
 r=np.eye(4)
 r[:3,:3]=np.array([[1-2*y*y-2*z*z,2*x*y-2*z*w,2*x*z+2*y*w],[2*x*y+2*z*w,1-2*x*x-2*z*z,2*y*z-2*x*w],[2*x*z-2*y*w,2*y*z+2*x*w,1-2*x*x-2*y*y]])*n.get('scale',[1,1,1])
 r[:3,3]=n.get('translation',[0,0,0]);return r
def array(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
 dtype=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']])
 d=3 if a['type']=='VEC3' else 1
 return np.ndarray((a['count'],d),dtype,buf,v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',d*dtype.itemsize),dtype.itemsize))
def raster(i,parent):
 n=j['nodes'][i];mat=parent@matrix(n)
 for k in n.get('children',[]):raster(k,mat)
 if 'mesh' not in n:return
 floor=terrain and n['name'] in ('CENTER_Grass','CENTER_Cliff0','CENTER_Sand')
 if terrain and not floor and 'Trunk' not in n['name']:return
 draw=ImageDraw.Draw(land if floor else walls)
 for p in j['meshes'][n['mesh']]['primitives']:
  assert p.get('mode',4)==4
  points=array(p['attributes']['POSITION'])@mat[:3,:3].T+mat[:3,3]
  tri=points[array(p['indices']).reshape(-1,3)] if 'indices' in p else points.reshape(-1,3,3)
  y=tri[:,:,1]
  if floor:tri=tri[y.max(1)>.63]
  else:
   norm=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
   tri=tri[(y.max(1)>1.48)&(y.min(1)<12)]
  for f in tri[:,:,[0,2]]*2:draw.polygon(list(map(tuple,f.tolist())),fill=1)
for obj in c:
 src=obj['src'];terrain='IslandTerrain' in src
 if terrain:continue
 b=(root/src).read_bytes();k=20+struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:k]);buf=b[k+8:]
 t=obj['transform'];assert t['parent']==0
 q=t['rotation'];pos=vec(t['position']);rot=vec(q)+[q['w']]
 n=dict(name=obj['name'],translation=pos,rotation=rot,scale=vec(t['scale']))
 ids=j['scenes'][j.get('scene',0)]['nodes']
 world=matrix(n)
 # Unity imports glTF in a reflected X basis. Reflect vertex offsets about each authored pivot.
 world[:3,0]*=-1
 for i in ids:raster(i,world)
from PIL import ImageFilter
def decode(line):
 rows=json.loads(line.split('=')[1])
 return np.unpackbits(np.array([list(bytes.fromhex(r)) if r else [0]*120 for r in rows],dtype=np.uint8),axis=1,bitorder='little').astype(bool)
lines=(root/'src/shared/worldGrid.ts').read_text().splitlines()
ground=decode(lines[1]) & ~decode(lines[2]) & ~np.asarray(walls)

def clear(radius):
 return np.asarray(Image.fromarray(ground.astype('uint8')).filter(ImageFilter.MinFilter(2*radius+1))).astype(bool)
openArea=clear(4)
zones=[(240,216),(240,80),(111,296),(270,384),(387,285),(384,107),(360,384)]
# Reject enclosed courtyards and isolated slivers of terrain.
walk=clear(1)
reachable=np.zeros_like(openArea)
for z,x in zip(*np.where(openArea)):
 if not walk[z,x]:continue
 component=[(int(z),int(x))]
 walk[z,x]=False
 for j,i in component:
  for v,u in ((j-1,i),(j+1,i),(j,i-1),(j,i+1)):
   if 0<=v<960 and 0<=u<960 and walk[v,u]:
    walk[v,u]=False
    component.append((v,u))
 if len(component)>500:
  for j,i in component:reachable[j,i]=True
openArea &= reachable
openArea[136:313,108:277]=False
config=(root/'src/shared/config.ts').read_text('utf8')
import re,math
roads=[]
for row in re.findall(r'bridgeTrail\((\d+,\d+,\d+,\d+,\d+)\)',config):
 x,z,a,b,count=map(int,row.split(','))
 dx,dz=a-x,b-z
 length=math.hypot(dx,dz)
 for k in range(1,count+1):
  roads.append((x+dx*k/(count+1)+1.45*dz/length,z+dz*k/(count+1)-1.45*dx/length))
assert len(roads)==29
zz,xx=np.where(openArea)
xx=xx/2;zz=zz/2
available=np.ones(len(xx),bool)
def reserve(x,z):
 available[((xx-x)**2+(zz-z)**2)<4.5**2]=False
for x,z in roads: reserve(x,z)
def take(x,z):
 d=(xx-x)**2+(zz-z)**2
 d[~available]=np.inf
 k=np.argmin(d)
 assert d[k]<55**2,(x,z,d[k])
 p=(float(xx[k]),float(zz[k]))
 reserve(*p)
 return p
archives={}
for key,(x,z) in zip(['outpost','city','arena','ruins','plant','docks','camp','beach'],[(96,112)]+zones):
 a,b=([(141,100),(141,124)] if key=='outpost' else [(x-12,z-12),(x+12,z+12)])
 archives[key]=[*take(*a),*take(*b)]
print(archives)
assert archives['outpost']==[141,100,141,124]
loot=[];boxes=[]
for x,z in zones:
 boxes.append(take(x,z))
 for k in range(12):
  angle=math.pi*k/6
  loot.append(take(x+17*math.cos(angle),z+17*math.sin(angle)))
 print(x,z,max(round(math.hypot(i-x,j-z),1) for i,j in loot[-12:]))
# A sparse set of clear fallback spots for airborne drops.
drops=[(float(x),float(z)) for x,z in zip(xx[available],zz[available]) if x%4==0 and z%4==0]
assert len(loot)==84 and len(boxes)==7 and len(drops)>50
print('drop candidates',len(drops))
def encode(a):return json.dumps(a,separators=(',',':')).replace('.0,',',').replace('.0]',']')
assert all(openArea[int(z*2),int(x*2)] for x,z in loot+boxes+drops)
assert all(math.dist(p,q)>=4.5 for i,p in enumerate(loot+boxes) for q in (loot+boxes)[:i]+roads)
out='// Generated by scripts/build-pickups.py from scene geometry. Coordinates are X,Z.\n'
for name,points in [('groundLoot',loot),('boxSites',boxes),('dropSites',drops)]:
 out+='export const '+name+':number[][]='+encode(points)+'\n'
out+='export const archiveSites='+encode(archives)+'\n'
(root/'src/shared/pickupSites.ts').write_text(out)
