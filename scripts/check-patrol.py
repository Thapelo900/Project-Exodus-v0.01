from pathlib import Path
import re,json,struct
from PIL import Image
land,walls=[[bytes.fromhex(r) if r else bytes(120) for r in json.loads(line.split('=')[1])] for line in Path('src/shared/worldGrid.ts').read_text().splitlines()[1:]]
def clear(x,z):
 i,j=int(2*x),int(2*z)
 return all(land[b][a//8] & (1<<(a%8)) and not walls[b][a//8] & (1<<(a%8)) for a in range(i-4,i+5) for b in range(j-4,j+5))
loot,boxes,drops,archives=[json.loads(line.split('=',1)[1]) for line in Path('src/shared/pickupSites.ts').read_text().splitlines()[1:]]
assert (len(loot),len(boxes),len(archives))==(84,7,8)
fixed=loot+boxes
for x,z,a,b in archives.values():
 fixed.extend([[x,z],[a,b]])
 assert (x-a)**2+(z-b)**2>=100
for i,(x,z) in enumerate(fixed):
 assert all((x-a)**2+(z-b)**2>=4.5**2 for a,b in fixed[:i])
for x,z in fixed+drops:
 assert clear(x,z) and (abs(x-96)>40 or abs(z-112)>42),(x,z)
print(len(fixed),'clear fixed land sites and',len(drops),'drop sites')
folder=Path('design/Patrol Outfit')
assert (folder/'Guide.glb').read_bytes()==Path('assets/Models/ExodusSoldier/Patrol/Guide.glb').read_bytes()
for name in ['upper','lower','boots','helmet','Guide']:
 data=(folder/(name+'.glb')).read_bytes()
 assert data[:4]==b'glTF' and struct.unpack_from('<I',data,8)[0]==len(data)
 g=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
 assert g['meshes'] and all('uri' not in i for i in g.get('images',[]))
 print(name,sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives']))
icons=list(Path('Images/ui/soldier-ranks').glob('*-icon.png'))
assert len(icons)==20 and all(Image.open(f).size==(252,176) for f in icons)
print('20 rank icons')
