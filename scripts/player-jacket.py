"""Strip the Guide helmet triangles while retaining the fitted jacket rig and materials."""
import json,struct
from pathlib import Path
import numpy as np
folder=Path(__file__).resolve().parents[1]/'assets/Models/ExodusSoldier/Patrol'
raw=(folder/'patrolOnyx_upper_body.glb').read_bytes()
end=20+struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:end])
data=bytearray(raw[end+8:])
def array(i):
 a=g['accessors'][i]
 v=g['bufferViews'][a['bufferView']]
 return np.frombuffer(data,dtype={5126:'<f4',5121:'u1',5123:'<u2',5125:'<u4'}[a['componentType']],offset=v.get('byteOffset',0)+a.get('byteOffset',0),count=a['count']*(4 if a['type']=='VEC4' else 1)).reshape(a['count'],-1)
head=next(i for i,n in enumerate(g['skins'][0]['joints']) if g['nodes'][n]['name']=='Avatar_Head')
removed=0
for mesh in g['meshes']:
 keep=[]
 for p in mesh['primitives']:
  attr=p['attributes']
  helmet=((array(attr['JOINTS_0'])==head)*array(attr['WEIGHTS_0'])).sum(axis=1)>.99
  idx=array(p['indices']).reshape(-1,3)
  clean=idx[~helmet[idx].any(axis=1)]
  removed+=len(idx)-len(clean)
  if not len(clean):continue
  idx[:len(clean)]=clean
  a=g['accessors'][p['indices']]
  a.update(count=clean.size,min=[int(clean.min())],max=[int(clean.max())])
  keep.append(p)
 assert keep
 mesh['primitives']=keep
assert removed
js=json.dumps(g,separators=(',',':')).encode()
js+=b' '*(-len(js)%4)
(folder/'soldier_upper_body.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(data),len(js),b'JSON')+js+raw[end:end+8]+data)
print('Helmet triangles removed:',removed)
