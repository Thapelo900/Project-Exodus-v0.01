"""Check self-contained GLB layout, skin inputs and all viewmodel animation channels."""
from pathlib import Path
import struct,json,io
from PIL import Image
import numpy as np
expected=['Idle','Walking','Sprinting','Firing','Recoil','Reloading','Inspection','Equip','Unequip','Aiming','Empty']
for name in ('Rifle','Pistol','Shotgun'):
 data=Path('assets/Models/FPS/FPS_'+name+'.glb').read_bytes()
 magic,ver,total,size,typ=struct.unpack_from('<4sIII4s',data)
 assert magic==b'glTF' and ver==2 and total==len(data) and typ==b'JSON'
 g=json.loads(data[20:20+size]);buf=data[28+size:]
 assert len(buf)==g['buffers'][0]['byteLength']
 def read(i):
  a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]
  return np.frombuffer(buf,{5126:'<f4',5121:'u1',5123:'<u2',5125:'<u4'}[a['componentType']],offset=v['byteOffset'],count=a['count']*{'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]).reshape(a['count'],-1)
 assert len(g['meshes'])==len(g['materials'])==len(g['skins'])==1
 assert 'cameras' not in g and len(g['images'])==3
 for im in g['images']:
  v=g['bufferViews'][im['bufferView']]
  image=Image.open(io.BytesIO(buf[v['byteOffset']:v['byteOffset']+v['byteLength']]))
  assert image.size==(512,512)
  image.verify()
 mesh=g['meshes'][0]['primitives'][0]
 a={key:read(i) for key,i in mesh['attributes'].items()}
 ids=read(mesh['indices']).ravel()
 assert ids.max()<len(a['POSITION']) and len(ids)%3==0
 assert all(np.isfinite(read(i)).all() for i in range(len(g['accessors'])))
 assert np.allclose(np.linalg.norm(a['NORMAL'],axis=1),1,atol=1e-4)
 assert np.allclose(a['WEIGHTS_0'].sum(axis=1),1)
 assert a['JOINTS_0'].max()<len(g['skins'][0]['joints'])
 assert [an['name'] for an in g['animations']]==expected
 pinned={}
 for an in g['animations']:
  for ch in an['channels']:
   s=an['samplers'][ch['sampler']];t=read(s['input']).ravel();k=read(s['output'])
   if an['name'] in expected[:3]:
    key=(ch['target']['node'],ch['target']['path'])
    assert np.allclose(k,pinned.setdefault(key,k[0]))
   assert len(k)==len(t) and t[0]==0 and (np.diff(t)>0).all()
   assert ch['target']['node'] in g['skins'][0]['joints']
   if ch['target']['path']=='rotation':assert np.allclose(np.linalg.norm(k,axis=1),1)
   if an['name'] in expected[:3]:assert np.allclose(k[0],k[-1],atol=1e-5)
 print(name,len(ids)//3,'triangles',len(data),'bytes',len(g['animations']),'clips')
