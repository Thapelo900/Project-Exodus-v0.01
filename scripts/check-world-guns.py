import json,struct,numpy as np
from pathlib import Path
def read(path):
 raw=path.read_bytes()
 l=struct.unpack_from('<I',raw,12)[0]
 glb=json.loads(raw[20:20+l]);data=raw[28+l:]
 def view(i):
  v=glb['bufferViews'][i];s=v.get('byteOffset',0)
  return data[s:s+v['byteLength']]
 def arr(i):
  a=glb['accessors'][i]
  v=np.frombuffer(view(a['bufferView']),dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']])
  return v.reshape(a['count'],-1)
 mesh=glb['meshes'][0]['primitives'][0]
 ix=arr(mesh['indices']).reshape(-1)
 return glb,arr(mesh['attributes']['POSITION'])[ix],arr(mesh['attributes']['TEXCOORD_0'])[ix],[view(i['bufferView']) for i in glb['images']]
for kind in ['Rifle','Shotgun','Pistol','Viper','Spectre','Nova','Talon','Arc']:
 models=Path('assets/Models')
 fps,pts,uvs,textures=read(models/'FPS'/('FPS_'+kind+'.glb'))
 world,guns,worldUV,worldTextures=read(models/('Avatar'+kind+'.glb'))
 inv=fps['accessors'][fps['skins'][0]['inverseBindMatrices']]
 b=(models/'FPS'/('FPS_'+kind+'.glb')).read_bytes()
 mat=np.frombuffer(b,dtype='<f4',offset=28+struct.unpack_from('<I',b,12)[0]+fps['bufferViews'][inv['bufferView']]['byteOffset'],count=16).reshape(4,4)
 local=pts[:len(guns)]@mat[:3,:3]+mat[3,:3]
 err=np.max(np.abs(guns-local))
 print(kind,len(guns)//3,'matching textures',textures==worldTextures,'uv',np.array_equal(uvs[:len(guns)],worldUV),'mesh error',err,'clips',len(fps['animations']))
 assert err<1e-5 and textures==worldTextures and np.array_equal(uvs[:len(guns)],worldUV)
