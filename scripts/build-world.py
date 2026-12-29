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
heights=np.zeros((960,960),np.uint8)
removed=set()
def measure(tri):
 # Sample actual walkable triangles, excluding roofs, foliage and props.
 for a,b,c in tri:
  if max(a[1],b[1],c[1])<.63 or min(a[1],b[1],c[1])>2:continue
  u=b-a;v=c-a;det=u[0]*v[2]-v[0]*u[2]
  if abs(det)<1e-7:continue
  lo=np.maximum(0,np.floor(np.minimum(np.minimum(a,b),c)*2).astype(int))
  hi=np.minimum(960,np.ceil(np.maximum(np.maximum(a,b),c)*2).astype(int))
  z,x=np.ogrid[lo[2]:hi[2],lo[0]:hi[0]]
  dx=x*.5+.25-a[0];dz=z*.5+.25-a[2]
  r=(dx*v[2]-dz*v[0])/det;t=(dz*u[0]-dx*u[2])/det
  y=a[1]+r*u[1]+t*v[1]
  mask=(r>=-1e-6)&(t>=-1e-6)&(r+t<=1.000001)&(y>.63)&(y<=2)
  h=heights[lo[2]:hi[2],lo[0]:hi[0]]
  np.maximum(h,np.where(mask,np.ceil(y*100),0).astype(np.uint8),out=h)
def raster(i,parent):
 n=j['nodes'][i];mat=parent@matrix(n)
 for k in n.get('children',[]):raster(k,mat)
 if 'mesh' not in n:return
 floor=terrain and n['name'] in ('CENTER_Grass','CENTER_Cliff0','CENTER_Sand')
 pine=n['name'].startswith('CENTER_Pine2_')
 if terrain and not floor and not pine and 'Trunk' not in n['name']:return
 draw=ImageDraw.Draw(land if floor else walls)
 for p in j['meshes'][n['mesh']]['primitives']:
  assert p.get('mode',4)==4
  points=array(p['attributes']['POSITION'])@mat[:3,:3].T+mat[:3,3]
  if pine:
   # Each Pine2 mesh contains the same 26 trees in contiguous index groups.
   idx=array(p['indices']).reshape(26,-1)
   centres=points[idx].mean(1)[:,[0,2]]
   cut=np.linalg.norm(centres-[136.5,133.2],axis=1)<1.5
   assert cut.sum()==1,(n['name'],centres)
   print('Removed',n['name'],centres[cut])
   removed.add(n['name'])
   kept=idx[~cut].flatten()
   idx.flat[:len(kept)]=kept
   j['accessors'][p['indices']]['count']=len(kept)
   if 'Trunk' not in n['name']:continue
  tri=points[array(p['indices']).reshape(-1,3)] if 'indices' in p else points.reshape(-1,3,3)
  if floor or n['name'] in ('Compound_Pad','MainEntryRoad','ArenaSand','IslandBase','CampGround','PlantGround','Outpost_Base','Bridge','HQ_Ramp') or n['name'].endswith(('Floor','_Ramp')) or n['name'].startswith(('Road','YellowEdge_')):
   measure(tri)
  y=tri[:,:,1]
  if floor:tri=tri[y.max(1)>.63]
  else:
   norm=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
   tri=tri[(y.max(1)>1.56)&(y.min(1)<2.95)&(abs(norm[:,1])<np.linalg.norm(norm,axis=1)*.65)]
  for f in tri[:,:,[0,2]]*2:draw.polygon(list(map(tuple,f.tolist())),fill=1)
for obj in c:
 src=obj['src'];terrain='IslandTerrain' in src
 b=(root/src).read_bytes();k=20+struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:k]);buf=bytearray(b[k+8:])
 t=obj['transform'];assert t['parent']==0
 q=t['rotation'];pos=vec(t['position']);rot=vec(q)+[q['w']]
 n=dict(name=obj['name'],translation=pos,rotation=rot,scale=vec(t['scale']))
 ids=j['scenes'][j.get('scene',0)]['nodes']
 world=matrix(n)
 # Unity imports glTF in a reflected X basis. Reflect vertex offsets about each authored pivot.
 world[:3,0]*=-1
 for i in ids:raster(i,world)
 # Preserve the existing terrain entity's non-uniform scale and origin.
 n['translation']=[(240-pos[0])/16,(pos[1]+1.6)/4,(pos[2]-240)/16]
 n['scale']=[x/y for x,y in zip(n['scale'],[16,4,16])]
 offset={key:len(out[key]) for key in fields}
 for v in j['bufferViews']:v['byteOffset']=v.get('byteOffset',0)+len(data)
 for a in j['accessors']:a['bufferView']+=offset['bufferViews']
 for im in j.get('images',[]):im['bufferView']+=offset['bufferViews']
 for tex in j.get('textures',[]):
  tex['source']+=offset['images']
  if 'sampler' in tex:tex['sampler']+=offset['samplers']
 def textures(d):
  for key,v in d.items():
   if isinstance(v,dict):
    if key.endswith('Texture'):v['index']+=offset['textures']
    else:textures(v)
 for m in j.get('materials',[]):textures(m)
 for mesh in j['meshes']:
  for p in mesh['primitives']:
   if 'indices' in p:p['indices']+=offset['accessors']
   if 'material' in p:p['material']+=offset['materials']
   for key in p['attributes']:p['attributes'][key]+=offset['accessors']
 for node in j['nodes']:
  if 'children' in node:node['children']=[i+offset['nodes'] for i in node['children']]
  if 'mesh' in node:node['mesh']+=offset['meshes']
 for key in fields:out[key].extend(j.get(key,[]))
 n['children']=[i+offset['nodes'] for i in ids]
 out['scenes'][0]['nodes'].append(len(out['nodes']));out['nodes'].append(n)
 data.extend(buf);data.extend(bytes(-len(data)%4))
 print(src,len(data),np.asarray(walls).sum())
assert len(removed)==3
out['buffers']=[dict(byteLength=len(data))]
js=json.dumps(out,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
(root/'assets/Models/ExodusWorld.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(data),len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
def encode(im):
 a=np.asarray(im)
 return [''.join('%02x'%x for x in np.packbits(row,bitorder='little')) if row.any() else '' for row in a]
(root/'src/shared/worldGrid.ts').write_text('// Generated by scripts/build-world.py. Two cells per metre.\n'+''.join('export const '+k+'='+json.dumps(encode(im))+'\n' for k,im in [('landRows',land),('wallRows',walls)]))
print('land cells',np.asarray(land).sum())

# Store runs of centimetre elevations per half-metre row.
runs=[]
for row in heights:
 edges=np.flatnonzero(np.diff(np.r_[0,row,0]))
 runs.append(''.join(f'{a:03x}{b:03x}{row[a]:02x}' for a,b in zip(edges,edges[1:]) if row[a]))
with (root/'src/shared/worldGrid.ts').open('a') as f:f.write('export const floorRows='+json.dumps(runs)+'\n')
for x,z in [(96,112),(240,216),(240,80),(384,107),(111,296),(387,285),(270,384),(360,384)]:
 print(x,z,heights[z*2,x*2],heights[z*2-20:z*2+20,x*2-20:x*2+20].max())
