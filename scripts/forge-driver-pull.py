"""Driver ejection emote on the project's native DCL rig. Run with Python and numpy."""
from pathlib import Path
import json, math, numpy as np, struct
out=Path(__file__).resolve().parents[1]/'assets/Models'
raw=(out/'Project_Exodus_Rifle_Shoot_emote.glb').read_bytes()
pos=20+struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:pos])
data=bytearray(raw[pos+8:])
nodes={n.get('name'):i for i,n in enumerate(doc['nodes'])}
anim={'name':'DriverPull','channels':[],'samplers':[]}
def add(arr,kind):
 arr=np.array(arr,dtype='<f4')
 doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=arr.nbytes))
 data.extend(arr.tobytes())
 acc=dict(bufferView=len(doc['bufferViews'])-1,componentType=5126,type=kind,count=len(arr))
 if kind=='SCALAR':acc.update(min=[0],max=[1.25])
 doc['accessors'].append(acc)
 return len(doc['accessors'])-1
t=add([0,.09,.215,.32,.405,.525,.65,.77,.875,1.04,1.25],'SCALAR')
def track(name,values):
 for j in range(1,len(values)):
  if np.dot(values[j],values[j-1])<0:values[j]=-values[j]
 assert len(values)==11 and np.allclose(np.linalg.norm(values,axis=1),1)
 sam=len(anim['samplers'])
 anim['samplers'].append(dict(input=t,output=add(values,'VEC4'),interpolation='LINEAR'))
 anim['channels'].append(dict(sampler=sam,target=dict(node=nodes['Avatar_'+name],path='rotation')))
def qmul(a,b):
 return np.r_[a[3]*b[:3]+b[3]*a[:3]+np.cross(a[:3],b[:3]),a[3]*b[3]-np.dot(a[:3],b[:3])]
def inv(a):return a*[-1,-1,-1,1]
def norm(a):return a/np.linalg.norm(a)
def turn(x,y,z):
 a,b,c=np.radians([x,y,z])*.5
 return qmul(np.array([0,0,math.sin(c),math.cos(c)]),qmul(np.array([0,math.sin(b),0,math.cos(b)]),np.array([math.sin(a),0,0,math.cos(a)])))
def align(a,b):return norm(np.r_[np.cross(a,b),1+np.dot(a,b)])
def spin(q,v):return qmul(qmul(q,np.r_[v,0]),inv(q))[:3]
# Hands in upper chest coordinates, centimetres. Shoulder basis is mirrored on the left.
for side,s in [('Left',1),('Right',-1)]:
 upper=[];lower=[]
 shoulder=norm(np.array(doc['nodes'][nodes['Avatar_'+side+'Shoulder']]['rotation'],float))
 pivot=np.array([s*17.707,11.431,0])
 for x,y,z,span in [(0,-37,16,24),(0,-23,23,28),(0,-6,44,21),(0,4,51,11),(0,4,51,10),(0,-1,25,11),(10,2,32,14),(28,8,38,16),(24,3,31,20),(7,-18,24,25),(0,-37,16,24)]:
  delta=np.array([x+s*span,y,z])-pivot
  d=min(np.linalg.norm(delta),53.95)
  u=norm(delta)
  pole=np.array([s*.95,-1,-.64])
  bend=norm(pole-u*np.dot(pole,u))
  a=(d*d+27.324**2-26.717**2)/(2*d)
  elbow=u*a+bend*math.sqrt(27.324**2-a*a)
  arm=norm(elbow)
  fore=norm(d*u-elbow)
  axis=spin(shoulder,[0,1,0])
  upperWorld=qmul(align(axis,arm),shoulder)
  upper.append(qmul(inv(shoulder),upperWorld))
  lower.append(qmul(qmul(inv(upperWorld),align(arm,fore)),upperWorld))
 track(side+'Arm',upper)
 track(side+'ForeArm',lower)
 track(side+'Hand',[turn(0,s*v,0) for v in [0,0,8,7,3,12,10,0,-4,0,0]])
 for finger in ['Index','Middle','Ring','Pinky']:
  for digit in [1,2,3]:
   name=side+'Hand'+finger+str(digit)
   base=np.array(doc['nodes'][nodes['Avatar_'+name]].get('rotation',[0,0,0,1]))
   track(name,[qmul(base,turn(-s*v,0,0)) for v in [7,9,2,0,42,51,50,14,0,5,7]])
angles=[(0,0,0),(-5,-5,1),(10,-7,0),(18,-5,0),(16,-4,0),(-10,7,-2),(-6,28,-6),(6,39,-9),(7,33,-9),(0,14,-3),(0,0,0)]
for name,factor in [('Spine1',.5),('Spine2',.5),('Neck',-.4)]:
 track(name,[turn(*(np.array(a)*factor)) for a in angles])
doc['animations']=[anim]
doc['buffers'][0]['byteLength']=len(data)
js=json.dumps(doc,separators=(',',':')).encode()
js+=b' '*(-len(js)%4)
path=out/'DriverPull.glb'
path.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(data),len(js),0x4e4f534a)+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
print(path,len(anim['channels']),path.stat().st_size)
