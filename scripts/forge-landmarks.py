"""Blender kit for the collapsed quarter, refinery, stadium and coastal range."""
from pathlib import Path
exec(Path(__file__).with_name('forge-city.py').read_text().split("for i,name in enumerate(['Spire'")[0])
def drum(m,x,y,z,r,h):
 vs=bmesh.ops.create_cone(bm,cap_ends=True,segments=20,radius1=r,radius2=r,depth=h)['verts']
 bmesh.ops.translate(bm,verts=vs,vec=(x,y,z))
 for v in vs:
  for f in v.link_faces:f.material_index=m
for i in range(4):
 x,y=((-2,-2),(2,-2),(-2,2),(2,2))[i]
 h=[6,4,5,7][i]
 drum(2,x,y,h/2,1.6,h)
 for z in [.3,h*.6,h-.2,h]:drum(9 if z<h else 1,x,y,z,1.68,.18)
 for j in range(10):
  a=j*.628
  drum(0,x+1.58*math.sin(a),y+1.58*math.cos(a),h/2,.056,h)
 drum(0,x,y,h+.2,.55,.4)
 drum(9,x,y,(h+9)/2,.39,9-h)
 for z in [8.4,8.8,9]:drum(12,x,y,z,.42,.15)
 add(11,x,y,9.18,.18,.18,.25,1)
 for z in [h-.9,h-.5]:add(11,x,y-1.61,z,1.1,.06,.14)
for y in [-4.3,4.3]:
 for i in range(3):add(9,0,y,1+i*.42,9,.32,.32)
 for x in [-4,0,4]:add(0,x,y,1,.28,.58,2.2)
export('Refinery')
for side in [-1,1]:
 for i in range(4):
  h=3+i*1.35
  x=(i-1.5)*2.55
  add(1,x,side*4,h*.5,.65,.78,h)
  for k in range(3):add(9,x+k*.18-.18,side*4,h,.05,.06,random.uniform(.6,2.8))
  for z in [2,4,6]:
   if z<h:
    add(2,x,side*4,z,2.55,.42,.45)
    add(1,x,side*4,z-.42,2.5,.28,.45)
for i in range(55):
 x,y=random.uniform(-3.8,3.8),random.uniform(-3.8,3.8)
 add(random.choice([1,2,0,9]),x,y,random.random()*1.5,2,1,random.uniform(.6,3),1,i)
for z in [2.4,5.1]:add(1,2,0,z,4.5,8,.31)
export('Ruin')
for i in range(8):
 y=i-3.5;z=.54+i*.72
 add(2,0,y,z/2,9.9,1,z)
 add(1,0,y-.46,z-.06,9.9,.08,.1)
 for x in [-4,-3,-2,-1,1,2,3,4]:
  m=14 if i%4<2 else 0
  add(m,x,y,z+.22,.78,.69,.18)
  add(m,x,y+.31,z+.48,.78,.13,.56)
for x in [-4,4]:
 add(0,x,4,5,.24,.24,10)
 for i in range(4):add(12,x+i*.46-.69,3.9,9.7,.4,.28,.42)
add(0,0,3.8,8,9.8,.45,1.3)
for x in range(-4,5):add(11 if x%2 else 10,x,3.55,8,.85,.04,.15)
# The arena layout uses yaw zero on the +Z edge. Face the seats toward -Z.
bmesh.ops.rotate(bm,verts=list(bm.verts),cent=(0,0,0),matrix=Matrix.Rotation(math.pi,3,'Z'))
export('Stand')
# Fractured ridges with scree fans and exposed strata
for i in range(12):
 x,y=random.uniform(-5,5),random.uniform(-5,5)
 height=10 if not i else random.uniform(2,8)
 prev=[]
 for j in range(8):
  r=(1-j/7.2)*min(5,9-abs(x),9-abs(y))
  row=[]
  for k in range(15):
   a=k*math.tau/15
   rr=r*(.7+random.random()*.42)
   row.append(bm.verts.new((x+rr*math.cos(a)+.17*j,y+rr*math.sin(a),height*(j/7-.06+random.random()*.06))))
  if prev:
   for k in range(15):
    for face in [(prev[k-1],prev[k],row[k]),(prev[k-1],row[k],row[k-1])]:
     f=bm.faces.new(face);f.material_index=random.choice([1,1,2] if j>=6 else [0,2,2,2,6])
  prev=row
 bm.faces.new(row).material_index=1
export('Range')
