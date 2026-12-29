"""Batch modular construction panels by material to keep large bases affordable."""
import struct,json
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]
def module(name):
 data=bytearray()
 views=[];access=[];prims=[]
 def view(raw):
  views.append(dict(buffer=0,byteOffset=len(data),byteLength=len(raw)))
  data.extend(raw);data.extend(bytes(-len(data)%4))
  return len(views)-1
 def attr(values,n):
  a=np.array(values,dtype='<f4')
  access.append(dict(bufferView=view(a.tobytes()),componentType=5126,type='VEC'+str(n),count=len(a),min=a.min(0).tolist(),max=a.max(0).tolist()))
  return len(access)-1
 image=view((root/'Images/ui/steel-grid.png').read_bytes())
 groups=[[],[],[]]
 def box(m,x,y,z,w,h,d):groups[m].append(([x,y,z],[w,h,d]))
 if name in ['ConcreteWall','RuinedWall','ConcreteFloor','RuinedFloor']:
  damaged=name.startswith('Ruined')
  wall=name.endswith('Wall')
  def panel(m,x,y,z,w,h,d):
   if wall:box(m,x,y+1.6,z,w,h,d)
   else:box(m,x,z,y*1.25,w,d,h*1.25)
  panel(0,0,0,0,4,3.2,.15)
  for row in range(8):
   for col in range(6):
    left=max(-2,-2+.8*col-.4*(row%2))
    right=min(2,-2+.8*(col+1)-.4*(row%2))
    if right<=left:continue
    broken=damaged and (row*7+col*11)%13 in (1,2,4,5)
    shade=0 if broken else 1+(row+col)%2
    panel(shade,(left+right)/2,row*.4-1.4,0,right-left-.018,.378,.158 if broken else .18)
  if damaged:
   for j in range(3):
    for k in range(4):
     panel(0,-1.6+j*1.28+k*.12,.98-j*.55-k*.25,0,.045,.29,.186)
     panel(0,-1.54+j*1.28+k*.12,.86-j*.55-k*.25,0,.16,.04,.186)
 elif name=='Kit':
  for i in range(4):
   box(1,0,.09+i*.13,0,1.05,.1,.62)
   box(0,0,.13+i*.13,0,1.12,.03,.68)
  for side in [-1,1]:box(2,side*.34,.28,0,.08,.56,.7)
 elif name=='Gas':
  box(0,0,.37,0,.52,.72,.29)
  box(2,0,.39,0,.54,.16,.31)
  box(1,.18,.78,0,.14,.12,.16)
  for x in [-.22,.03]:box(1,x,.8,0,.055,.19,.09)
  box(1,-.095,.9,0,.31,.05,.09)
 elif name=='Jet':
  box(0,0,.44,0,.51,.81,.29)
  for side in [-1,1]:
   box(1,side*.32,.49,0,.24,.75,.32)
   box(2,side*.32,.11,0,.19,.13,.22)
   box(2,side*.32,.69,0,.25,.075,.33)
   box(1,side*.49,.57,0,.14,.28,.11)
  box(2,0,.43,-.16,.12,.48,.04)
 elif name=='Shore':
  import math
  from PIL import Image,ImageFilter
  rows=json.loads((root/'src/shared/worldGrid.ts').read_text().split('landRows=')[1].splitlines()[0])
  land=np.unpackbits(np.array([list(bytes.fromhex(row or '00'*120)) for row in rows],dtype=np.uint8),axis=1,bitorder='little').reshape(480,2,480,2).all(axis=(1,3))
  # Keep detached rocks and the narrow Ruins channel clear.
  z,x=np.mgrid[:480,:480]
  mask=np.zeros_like(land)
  # Hand traced shorelines in metres. Preserve deep water between the landings.
  from PIL import ImageDraw
  X,Z=x+.5,z+.5
  def coast(points,rough=True):
   canvas=Image.new('L',(480,480))
   ImageDraw.Draw(canvas).polygon(points,fill=1)
   iy,ix=z,x
   if rough:
    ix=np.clip(np.rint(X+1.7*np.sin(Z*.27)+.72*np.sin(Z*1.15+X*.4)),0,479).astype(int)
    iy=np.clip(np.rint(Z+2.1*np.sin(X*.21)+.85*np.sin(X*.67+Z*.45)),0,479).astype(int)
   mask[:]|=np.asarray(canvas,dtype=bool)[iy,ix]
  # Outpost: sheltered bay, split western promontory and narrow southern point
  coast([(17,126),(41,113),(28,91),(47,82),(44,51),(81,61),(94,45),(108,22),(122,51),(158,64),(144,94),(163,111),(147,150),(119,155),(93,184),(83,168),(58,171),(63,147),(22,150)])
  # City: flood barriers, wharves and a customs basin
  coast([(169,190),(188,190),(188,163),(212,163),(212,152),(263,152),(263,160),(288,160),(288,175),(308,175),(308,195),(296,195),(296,206),(311,206),(311,232),(296,232),(296,259),(286,259),(286,278),(266,278),(266,292),(248,292),(248,277),(217,277),(217,269),(186,269),(186,243),(171,243),(171,227),(181,227),(181,214),(169,214)],False)
  # Arena: long ridge with a broken escarpment
  coast([(157,86),(183,64),(171,37),(211,36),(236,10),(254,25),(287,16),(279,46),(307,61),(293,92),(279,118),(252,133),(209,136),(206,116),(176,119)])
  # Camp: wooded peninsula and salt flats
  coast([(316,98),(343,69),(333,44),(378,56),(401,32),(444,37),(429,66),(458,95),(441,110),(461,143),(418,135),(406,161),(368,182),(367,157),(330,151)])
  # Ruins: fractured headlands on the west of the channel
  coast([(17,313),(63,285),(43,244),(82,247),(96,210),(124,237),(146,225),(146,253),(159,271),(148,303),(172,326),(116,330),(85,329),(56,320)])
  # Base: shipbreaking yards, western inlet and sheltered construction plateau
  coast([(26,394),(59,374),(46,349),(97,347),(156,348),(172,365),(167,405),(181,427),(150,427),(125,452),(107,423),(71,440),(69,412),(35,421)])
  # Docks: quay fingers, cutouts and freight apron
  coast([(331,255),(358,248),(358,221),(391,221),(391,231),(414,231),(414,213),(427,213),(427,249),(452,249),(452,259),(439,259),(439,269),(442,269),(442,302),(433,302),(433,316),(459,316),(459,327),(414,327),(414,344),(383,344),(383,333),(357,333),(357,318),(333,312)],False)
  # Plant: wide cooling reservoir perimeter and a stepped service peninsula
  coast([(205,369),(231,351),(234,323),(277,330),(283,305),(306,309),(295,339),(312,369),(323,399),(308,422),(280,418),(263,453),(226,438),(232,405),(202,406)])
  # Beach: scimitar spit around an inlet and lagoon
  coast([(302,379),(326,354),(341,356),(357,350),(361,367),(392,380),(368,389),(366,411),(395,432),(352,421),(332,397),(307,403)])
  mask[326:332,109:118]=True
  mask[345:352,109:118]=True
  mask[355:364,332:355]=True
  mask[268:303,433:443]=True
  # Cut into the new sand only, leaving the sea visible beneath this inlet.
  lagoon=((X-343)/8)**2+((Z-369)/5)**2<1
  inlet=(Z<=369)&(Z>=346)&(np.abs(X-343-4*np.sin((369-Z)*.28))<2.2)
  mask &= ~(lagoon|inlet)
  assert not (land & lagoon).any()
  sand=(X>310+np.sin(Z*.32)*2)&(Z>348)&(X<370)&(Z<420)
  # Bind each row to one terrain material, including the rim of the lagoon.
  terrain=np.where(sand,2,np.where((Z>250)&(X<180) | (Z<166)&(X>320),1,0))
  # Tuck the rim one metre under the old coastline to seal fractional cells.
  mask &= ~np.asarray(Image.fromarray(land.astype('uint8')).filter(ImageFilter.MinFilter(3))).astype(bool)
  print('New full land cells',int((mask & ~land).sum()))
  # Shared one-metre footprint, in positive scene coordinates. GLTF X is mirrored.
  strips=[]
  for m in range(3):
   for iz,line in enumerate(mask & (terrain==m)):
    edges=np.flatnonzero(np.diff(np.r_[0,line,0]))
    for lo,hi in zip(edges[::2],edges[1::2]):
     strips.append([int(lo),int(hi),iz])
     box(m,240-(lo+hi)/2,.55,iz-239.5,hi-lo,1.1,1)
  strips.sort(key=lambda row:(row[2],row[0]))
  (root/'src/shared/shore.ts').write_text('// Generated by build-yard.py\nexport const shoreline=new Uint8Array(480*480)\nfor(const [a,b,z] of '+json.dumps(strips,separators=(',',':'))+')shoreline.fill(1,z*480+a,z*480+b)\n')
  print('Extra square metres',mask.sum(),'strips',len(strips))
 elif name=='Bench':
  box(0,0,.94,0,2.65,.14,1.16)
  for side in [-1,1]:
   box(1,side*1.02,.45,0,.48,.9,1)
   for i in range(3):box(2,side*1.02,.23+i*.22,-.51,.3,.025,.04)
  box(1,0,1.42,.43,2.55,.84,.14)
  box(2,-.65,1.46,.35,.78,.49,.03)
  for i in range(5):box(0,.14+i*.23,1.44,.28,.095,.38+i*.045,.12)
  box(1,0,1.05,-.22,1.56,.08,.4)
  box(2,0,1.095,-.22,1.28,.014,.15)
 elif name=='Chair':
  box(0,0,.55,0,.95,.18,.9)
  box(1,0,1,.39,.96,1,.15)
  box(2,0,1.34,.3,.69,.04,.04)
  for side in [-1,1]:
   box(1,side*.4,.26,0,.1,.52,.81)
   box(0,side*.48,.78,0,.13,.22,.89)
 elif name=='Bed':
  box(1,0,.24,0,1.65,.46,2.65)
  box(0,0,.54,0,1.59,.18,2.59)
  box(1,0,.76,.96,1.21,.26,.48)
  box(2,0,.31,-1.33,1.28,.05,.03)
 elif name=='Wall':
  box(0,0,1.6,0,4,3.2,.18)
  for x in [-1.9,0,1.9]:box(1,x,1.6,0,.14,3.2,.28)
  for y in [.14,2.97]:box(1,0,y,0,4,.22,.32)
  for x in [-1,1]:
   box(2,x,2.97,0,1.34,.055,.34)
   for i in range(4):box(1,x,.52+i*.11,0,1.22,.06,.22)
 elif name=='Floor':
  box(0,0,0,0,4,.18,4)
  for x in [-1.92,1.92]:
   box(1,x,0,0,.16,.20,4)
   box(2,x,0,0,.045,.208,3.52)
 else:
  for i in range(16):
   y=.1+i*.2;z=-1.875+i*.25
   box(0,0,y,z,4,.20,.25)
   for x in [-1.83,1.83]:box(2 if i%3==0 else 1,x,y,z,.09,.22,.25)
 for m,group in enumerate(groups):
  if not group:continue
  pts=[];normals=[];uv=[]
  for center,size in group:
   for k in range(3):
    for sign in [-1,1]:
     normal=np.eye(3)[k]*sign
     a,b=(k+1)%3,(k+2)%3
     for u,v in [(0,0),(1,0),(1,1),(0,0),(1,1),(0,1)]:
      p=normal*.5;p[a]=(u-.5)*sign;p[b]=v-.5
      pts.append(center+p*size);normals.append(normal);uv.append([u,v])
  prims.append(dict(attributes=dict(POSITION=attr(pts,3),NORMAL=attr(normals,3),TEXCOORD_0=attr(uv,2)),material=m))
 mats=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=.32,roughnessFactor=.5)),dict(pbrMetallicRoughness=dict(baseColorFactor=[.055,.084,.13,1],metallicFactor=.62)),dict(emissiveFactor=[.03,.82,1],pbrMetallicRoughness=dict(baseColorFactor=[.03,.6,.9,1]))]
 if name.startswith(('Ruined','Concrete')):
  colors=[[.045,.035,.03,1],[.33,.22,.155,1],[.205,.155,.12,1]] if damaged else [[.14,.14,.13,1],[.56,.52,.45,1],[.49,.47,.42,1]]
  mats=[dict(pbrMetallicRoughness=dict(baseColorFactor=c,metallicFactor=0,roughnessFactor=.97)) for c in colors]
 if name in ['Kit','Gas']:
  mats[0]=dict(pbrMetallicRoughness=dict(baseColorFactor=[.65,.035,.01,1] if name=='Gas' else [.37,.44,.5,1],metallicFactor=.35))
  mats[2]['emissiveFactor']=[1,.45,.02]
 if name=='Shore':
  mats=[dict(pbrMetallicRoughness=dict(baseColorFactor=c,roughnessFactor=.94,metallicFactor=0)) for c in [[.18,.195,.19,1],[.205,.164,.092,1],[.69,.49,.245,1]]]
 j=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=prims)],accessors=access,bufferViews=views,buffers=[dict(byteLength=len(data))],images=[dict(bufferView=image,mimeType='image/png')],textures=[dict(source=0)],materials=mats)
 head=json.dumps(j).encode();head+=b' '*(-len(head)%4)
 (root/('assets/Models/'+('' if name.startswith(('Concrete','Ruined')) else 'Yard')+name+'.glb')).write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(head)+len(data),len(head),b'JSON')+head+struct.pack('<I4s',len(data),b'BIN\0')+data)
import sys
for name in (['Shore'] if '--shore-only' in sys.argv else ['Kit','Gas','Jet','ConcreteWall','ConcreteFloor','RuinedWall','RuinedFloor','Shore','Bench','Chair','Bed','Wall','Ramp','Floor']):module(name)
