"""Street wear and layered wind-blown crowns, run after forge-city.py."""
from pathlib import Path
exec(Path(__file__).with_name('forge-city.py').read_text().split("for i,name in enumerate(['Spire'")[0])
for n,c in [('aggregate',(.072,.078,.08)),('patch',(.038,.044,.049)),('paint',(.64,.54,.31)),('kerb',(.24,.25,.25)),('spruce',(.02,.072,.049)),('olive',(.117,.158,.053)),('eucalyptus',(.054,.118,.07)),('ochre',(.245,.195,.063))]:mat(n,c)
add(4,0,0,-.06,9,10,.12)
for side in [-1,1]:
 for i in range(5):
  add(18,4*side,i*2-4,.024,.99,1.98,.048)
  add(1,3.55*side,i*2-4,.035,.12,1.98,.07)
 for i in range(20):
  if i%13:add(17,3.26*side,i*.5-4.75,.006,.08,.48,.008)
 for j in [-3,0,3]:add(17,.12*side,j,.009,.055,1.65,.01)
 for j in range(3):
  add(0,side*3,j*3-3,.006,.45,.63,.012)
  for q in range(5):add(2,side*3,j*3-3+q*.105-.21,.014,.41,.034,.009)
for i in range(64):
 x,y=random.uniform(-3,3),random.uniform(-4.5,4.5)
 add(15+i%2,x,y,.002,.05+random.random()*.18,.08+random.random()*.6,.003,0,random.uniform(-.2,.2))
for i in range(5):
 x,y=random.uniform(-2,2),random.uniform(-3,3)
 for j in range(8):
  angle=random.uniform(-1.2,1.2)
  add(0,x,y,.005,.022,.26,.004,0,angle)
  x-=.21*math.sin(angle);y+=.21*math.cos(angle)
export('Street')
for pine in [True,False]:
 def branch(a,b,r,t):
  v=Vector(b)-Vector(a)
  vs=bmesh.ops.create_cone(bm,cap_ends=True,segments=6,radius1=r,radius2=t,depth=v.length)['verts']
  bmesh.ops.transform(bm,verts=vs,matrix=Matrix.Translation(Vector(a)+v*.5)@v.to_track_quat('Z','Y').to_matrix().to_4x4())
  for vert in vs:
   for f in vert.link_faces:f.material_index=5
 branch((0,0,-.1),(0,0,6.7 if pine else 4.8),.24,.043)
 for i in range(27 if pine else 16):
  a=i*2.4
  z=1.65+i*.185 if pine else 2.3+i*.15
  r=(7-z)*.28 if pine else random.uniform(1,2)
  def point(t,h):return (t*r*math.cos(a),t*r*math.sin(a),z+h)
  branch((0,0,z),point(1,.14 if pine else 1.21),.074,.022)
  for j in range(4):
   x,y,b=point(.55+j*.19,.24 if pine else 1.42)
   s=(.27+r*.45) if pine else 1.2
   add(random.choice([19,21,6] if pine else [20,21,21,22]),x+random.uniform(-.24,.24),y+random.uniform(-.22,.22),b+random.random()*.47,s*1.25,s,s*(.83 if pine else 1.3),1,i+j)
 export('Pine' if pine else 'Canopy',1)
add(4,0,0,-.06,10,10,.12)
for side in [-1,1]:
 for other in [-1,1]:
  add(18,4.27*side,4.27*other,.02,1.46,1.46,.04)
 for i in range(-5,6):
  if (side*i)%7==4:continue
  add(1,i*.55,4.2*side,.008,.28,1.13,.012)
  add(1,4.2*side,i*.55,.008,1.13,.28,.012)
 for i in range(8):
  add(17,side*1.76,i*.44-1.54,.004,.07,.26,.008)
for i in range(52):
 add(15+i%2,random.uniform(-4.8,4.8),random.uniform(-4.8,4.8),.003,.05,.45,.004,0,i)
export('Junction')
for m,name in [(9,'Freight'),(2,'ColdStore')]:
 add(m,0,0,1.29,6,2.3,2.54)
 for side in [-1,1]:
  for j in range(25):
   x=j*.228-2.74
   add(m,x,side*1.17,1.31,.112,.07,2.36)
   if j%4==0:add(9,x,side*1.212,2.35,.074,.009,random.uniform(.23,.42))
  for z in [.09,2.53]:
   add(0,0,side*1.18,z,6,.1,.13)
   add(0,2.96*side,0,z,.1,2.35,.13)
  for j in [-.84,-.21,.21,.84]:
   add(1,side*3.01,j,1.32,.08,.056,2.33)
   for z in [.52,1.3,2.2]:add(0,side*3.06,j,z,.06,.17,.08)
  for j in range(7):
   add(17,side*3.07,-.68+j*.057,1.91,.025,.023,.28)
  for j in [-1,1]:add(17,j*2.74,side*1.22,2.1,.23,.025,.32)
 export(name)
