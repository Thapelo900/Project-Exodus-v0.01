from pathlib import Path
import numpy as np,struct,json
def read(path):
 b=path.read_bytes()
 end=20+struct.unpack_from('<I',b,12)[0]
 g=json.loads(b[20:end])
 def attr(n):
  a=g['accessors'][n];v=g['bufferViews'][a['bufferView']]
  t={5126:'f4',5121:'u1',5123:'u2'}[a['componentType']]
  cols={'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
  return np.frombuffer(b,t,count=a['count']*cols,offset=end+8+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,cols)
 sk=g['skins'][0]
 head=next(i for i,j in enumerate(sk['joints']) if g['nodes'][j]['name']=='Avatar_Head')
 pts=[]
 for prim in g['meshes'][0]['primitives']:
  a=prim['attributes']
  j=attr(a['JOINTS_0']);w=attr(a['WEIGHTS_0'])
  take=((j==head)*w).sum(axis=1)>.9999
  if take.any():pts.append(attr(a['POSITION'])[take])
 xyz=np.concatenate(pts)
 pivot=np.linalg.inv(attr(sk['inverseBindMatrices'])[head].reshape(4,4).T)[:3,3]
 print(path.name,len(xyz),'center',((xyz.min(0)+xyz.max(0))/2).round(3),'head',pivot.round(3))
 assert abs((xyz.min(0)+xyz.max(0))[0]/2-pivot[0])<.001
 assert np.all((xyz.min(0)<pivot)&(xyz.max(0)>pivot))
 return sorted(map(tuple,xyz.round(4)))
root=Path('assets/Models/ExodusSoldier/Patrol')
assert read(root/'patrol_helmet.glb')==read(root/'patrolGuide_upper_body.glb')
