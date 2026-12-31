# Add a constant closed pose to each fleet GLB after generating the door swing.
from pathlib import Path
import struct,json,copy
def seal(path):
 b=path.read_bytes()
 off=20+struct.unpack_from('<I',b,12)[0]
 doc=json.loads(b[20:off])
 data=bytearray(b[off+8:])
 if any(a['name']=='Closed' for a in doc['animations']):return
 clip=copy.deepcopy(next(a for a in doc['animations'] if a['name']=='Door'))
 clip['name']='Closed'
 for s in clip['samplers']:
  a=copy.deepcopy(doc['accessors'][s['output']])
  assert a['type']=='VEC4' and a['componentType']==5126
  v=doc['bufferViews'][a['bufferView']]
  start=v.get('byteOffset',0)+a.get('byteOffset',0)
  q=data[start:start+16]
  assert abs(struct.unpack('<4f',q)[3])>.999
  a.update(bufferView=len(doc['bufferViews']),byteOffset=0)
  a.pop('min',None);a.pop('max',None)
  doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=16*a['count']))
  data.extend(q*a['count'])
  s['output']=len(doc['accessors'])
  doc['accessors'].append(a)
 doc['animations'].append(clip)
 doc['buffers'][0]['byteLength']=len(data)
 j=json.dumps(doc,separators=(',',':')).encode()
 j+=b' '*(-len(j)%4)
 path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(data),len(j),b'JSON')+j+struct.pack('<I4s',len(data),b'BIN\0')+data)
 print(path.name,'Closed')
if __name__=='__main__':
 for n in ['Taxi','Interceptor','Rover','Courier']:seal(Path('assets/Models/Metro')/(n+'.glb'))
