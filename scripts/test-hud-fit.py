from pathlib import Path
import json,struct,re
import numpy as np
from PIL import Image,ImageFont
ui=Path('src/client/ui.tsx').read_text('utf8')
assert "bar('shield','SHIELD'" in ui and "iconName==='shield'" in ui
assert 'weaponArt[w.id]' in ui and ui.count('weaponArt[')==4
for f in ['rifle','shotgun','pistol']:
 im=Image.open('Images/ui/onyx-'+f+'.png')
 l,t,r,b=im.getchannel('A').getbbox()
 print(f,im.size,(l,t,r,b))
 assert l>0 and t>0 and r<im.width and b<im.height and im.width==2*im.height
s=ui.split('function controlsOverlay(){')[1].split('const row=')[0]
rows=re.findall(r"\['([^']+)','([^']+)'\]",s)
assert len(rows)==12
for w,h,size in [(960,620,14),(1100,716,16)]:
 col=(w-2*round(.082*w)-48)//2
 row=(h-2*round(h*.115)-76)//4
 font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',size)
 title=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',size*2-6)
 widest=max(font.getlength(line) for _,body in rows for line in body.split('\\n'))
 print('HUD',w,'body',widest,col,'title',title.getlength('PROJECT EXODUS   /   HOW TO PLAY'),w-2*round(.082*w)-220)
 assert widest<col and title.getlength('PROJECT EXODUS   /   HOW TO PLAY')<w-2*round(.082*w)-220
 assert 3*size*1.32<row-31
for f in Path('assets/Models/FPS').glob('FPS*.glb'):
 data=f.read_bytes();end=20+struct.unpack_from('<I',data,12)[0]
 g=json.loads(data[20:end])
 def read(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
  return np.frombuffer(data,'<f4',offset=end+8+v.get('byteOffset',0),count=v['byteLength']//4).reshape(a['count'],-1)
 nodes=g['nodes']; ids={n['name']:i for i,n in enumerate(nodes)}
 for clip in g['animations'][:3]:
  tracks={(c['target']['node'],c['target']['path']):read(clip['samplers'][c['sampler']]['output']) for c in clip['channels']}
  xyz=tracks[ids['Motion'],'translation']
  for side in 'LR':
   p=tracks[ids['Sleeve.'+side],'translation']+nodes[ids['Arm.'+side]]['translation']
   q=tracks[ids['Motion'],'rotation'];v=q[:,:3]
   result=xyz+p+2*np.cross(v,np.cross(v,p)+q[:,3:]*p)
   assert np.ptp(result,axis=0).max()<.0001
   assert (result[:,1]<-result[:,2]).all()
   assert np.ptp(xyz[:,1])>.004
 print(f.name,'sleeve anchors stationary across 75 poses')
