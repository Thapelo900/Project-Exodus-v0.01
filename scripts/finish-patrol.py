from pathlib import Path
import json,struct,shutil
root=Path(__file__).resolve().parents[1]
folder=root/'assets/Models/ExodusSoldier/Patrol'
side=root/'design/Patrol Outfit'
# Linear RGB, metallic, roughness. Keep the original rig, geometry and textures.
palette={
 'Carbon':([.009,.014,.022],.25,.64),
 'Signal crimson':([.55,.008,.013],.26,.44),
 'Titanium':([.045,.057,.075],.55,.48),
 'Glacier':([.008,.095,.16],.38,.25),
 'Ivory':([.68,.77,.84],.08,.55)
}
def decode(b):
 end=20+struct.unpack_from('<I',b,12)[0]
 return json.loads(b[20:end]),b[end:]
for src,slot in [('patrolFit','upper_body'),('patrol','lower_body'),('patrol','feet'),('patrol','helmet')]:
 name=src+'_'+slot+'.glb'
 original=(folder/name).read_bytes()
 g,body=decode(original)
 changed=[]
 for m in g['materials']:
  if m['name'] not in palette:continue
  rgb,metal,rough=palette[m['name']]
  m['pbrMetallicRoughness']=dict(baseColorFactor=rgb+[1],metallicFactor=metal,roughnessFactor=rough)
  changed.append(m['name'])
 assert changed
 js=json.dumps(g,separators=(',',':')).encode()
 js+=b' '*(-len(js)%4)
 out=(side if slot=='helmet' else folder)/('patrolOnyx_'+slot+'.glb')
 out.write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(js)+len(body),len(js),b'JSON')+js+body)
 check,chunk=decode(out.read_bytes())
 before,_=decode(original)
 assert body==chunk and all(check[k]==before[k] for k in before if k!='materials')
 assert all(m['pbrMetallicRoughness']['baseColorFactor'][:3]==palette[m['name']][0] for m in check['materials'] if m['name'] in changed)
 if slot!='helmet':shutil.copy2(out,side/out.name)
 print(out.name,changed)
