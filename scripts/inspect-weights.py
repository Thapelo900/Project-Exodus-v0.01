from pathlib import Path
import json,struct,numpy as np
for path in list(Path('assets/Models/ExodusSoldier').glob('*.glb'))+list(Path('assets/Models/ExodusSoldier/Patrol').glob('patrol*.glb')):
 b=path.read_bytes();end=20+struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:end])
 def read(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
  return np.frombuffer(b,dtype={5126:'f4',5121:'u1',5123:'u2'}[a['componentType']],count=a['count']*4,offset=end+8+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,4)
 joints=set()
 for mesh in g['meshes']:
  for p in mesh['primitives']:
   a=p['attributes'];w=read(a['WEIGHTS_0']);j=read(a['JOINTS_0'])
   joints.update(g['nodes'][g['skins'][0]['joints'][k]]['name'] for k in np.unique(j[w>.1]))
 print(path.name,len(joints),sorted(joints)[:18])
