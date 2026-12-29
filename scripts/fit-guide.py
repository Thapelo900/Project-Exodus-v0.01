"""Normalize the scene jacket to the Decentraland reference skeleton's joint order."""
import json,struct,shutil
import numpy as np
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def load(path):
 data=path.read_bytes()
 end=20+struct.unpack_from('<I',data,12)[0]
 return json.loads(data[20:end]),bytearray(data[end+8:])
def array(g,data,i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
 dtype={5126:'<f4',5121:'u1',5123:'<u2',5125:'<u4'}[a['componentType']]
 cols={'VEC3':3,'VEC4':4,'MAT4':16,'SCALAR':1}[a['type']]
 return np.frombuffer(data,dtype,count=a['count']*cols,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,cols)
def names(g):return [g['nodes'][j]['name'] for j in g['skins'][0]['joints']]
ref,buf=load(Path.home()/'Downloads/AvatarShape_B.glb' if (Path.home()/'Downloads/AvatarShape_B.glb').exists() else Path('C:/Users/ntlab/Downloads/AvatarShape_B.glb'))
target=names(ref)
folder=root/'assets/Models/ExodusSoldier/Patrol'
g,data=load(folder/'patrolGuide_upper_body.glb')
old=names(g)
print('Head slot',old.index('Avatar_Head'),target[old.index('Avatar_Head')],target.index('Avatar_Head'))
assert set(old)==set(target)
order=[old.index(k) for k in target]
remap=np.argsort(order)
sk=g['skins'][0]
sk['joints']=[sk['joints'][i] for i in order]
# Match child traversal order as well as the skin's joint array.
for i in sk['joints']:
 n=g['nodes'][i]
 if 'children' in n:n['children'].sort(key=lambda j:sk['joints'].index(j))
bind=array(g,data,sk['inverseBindMatrices'])
base=array(ref,buf,ref['skins'][0]['inverseBindMatrices'])
print('bind deviation',np.max(abs(bind[order]-base)))
bind[:]=bind[order]
seen=set()
for p in g['meshes'][0]['primitives']:
 a=p['attributes']
 pos=array(g,data,a['POSITION'])
 j=array(g,data,a['JOINTS_0'])
 if a['JOINTS_0'] not in seen:
  j[:]=remap[j]
  seen.add(a['JOINTS_0'])
 mat=g['materials'][p['material']]['name']
 if mat=='Carbon':
  # Keep the chest backing and discard the two rigid hand boxes.
  t=array(g,data,p['indices']).reshape(-1,3)
  keep=t[(abs(pos[t,0])<.4).all(axis=1)]
  assert 0<len(keep)<len(t)
  t[:len(keep)]=keep
  ix=g['accessors'][p['indices']]
  ix.update(count=keep.size,min=[int(keep.min())],max=[int(keep.max())])
 if mat in ['EX07_Armor_MAT','Glacier','Signal crimson']:
  mask=j[:,0]==target.index('Avatar_Head')
  pos[mask]=(pos[mask]-[0,1.735,0])*[1.06,1.07,1.05]+[0,1.741,0]
  g['accessors'][a['POSITION']].update(min=pos.min(0).tolist(),max=pos.max(0).tolist())
out=folder/'patrolFit_upper_body.glb'
js=json.dumps(g,separators=(',',':')).encode()
js+=b' '*(-len(js)%4)
out.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(data),len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
shutil.copy2(out,root/'design/Patrol Outfit'/out.name)
assert names(load(out)[0])==target
