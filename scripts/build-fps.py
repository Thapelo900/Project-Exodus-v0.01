"""Project Exodus • first-person art exporter. Run from scene root with Python, numpy and Pillow."""
from pathlib import Path
import numpy as np, math,json,struct,io,sys
from PIL import Image, ImageDraw
from math import sin,cos,pi
OUT=Path('assets/Models/FPS')
V=lambda *p:np.array(p,float)
def unit(x):return x/max(1e-9,np.linalg.norm(x))
def basis(d):
 z=unit(d); x=unit(np.cross([0,1,0] if abs(z[1])<.95 else [0,0,1],z))
 return np.stack((x,np.cross(z,x),z),1)
def rot(a=0,b=0,c=0):
 a,b,c=np.radians([a,b,c])
 return np.array([[1,0,0],[0,cos(a),-sin(a)],[0,sin(a),cos(a)]])@np.array([[cos(b),0,sin(b)],[0,1,0],[-sin(b),0,cos(b)]])@np.array([[cos(c),-sin(c),0],[sin(c),cos(c),0],[0,0,1]])
def quat(a,b,c):
 a,b,c=np.radians([a,-b,-c])*.5
 return [sin(a)*cos(b)*cos(c)+cos(a)*sin(b)*sin(c),cos(a)*sin(b)*cos(c)-sin(a)*cos(b)*sin(c),cos(a)*cos(b)*sin(c)+sin(a)*sin(b)*cos(c),cos(a)*cos(b)*cos(c)-sin(a)*sin(b)*sin(c)]
def atlas():
 rng=np.random.default_rng(57)
 rgb=np.zeros((512,512,3),np.uint8);orm=rgb.copy();glow=rgb.copy()
 y,x=np.mgrid[0:128,0:128]
 for n,(color,rough,metal) in enumerate([
 ((18,18,23),192,6),((54,59,72),103,193),((29,33,42),134,151),((90,96,110),92,199),
 ((14,15,20),135,90),((236,12,25),80,40),((148,12,24),87,114),((193,124,51),89,205),
 ((32,32,38),190,12),((68,72,85),130,175),((130,140,153),79,220),((255,128,41),110,105),
 ((32,33,42),200,10),((100,10,22),125,107),((20,20,23),223,5),((238,240,244),112,55)]):
  s=np.s_[n//4*128:n//4*128+128,n%4*128:n%4*128+128]
  grain=rng.normal(0,5,(128,128))
  if n in (0,8,12,14):
   grain+=np.sin((x+y)*1.7)*4+np.sin((x-y)*1.65)*4
   grain+=rng.normal(0,7,(64,64)).repeat(2,0).repeat(2,1)
  else:
   grain+=rng.normal(0,1.9,(128,1))
   scratches=Image.new('L',(128,128));pen=ImageDraw.Draw(scratches)
   for _ in range(44):
    u,v=rng.integers(0,128,2);pen.line((u,v,u+rng.integers(-2,6),v+rng.integers(-9,13)),int(rng.integers(5,46)))
   grain+=np.asarray(scratches)
   edge=np.minimum.reduce([x,y,127-x,127-y])
   grain+=np.where((edge<7)&(grain>0),22,0)
  rgb[s]=np.clip(np.array(color)+grain[:,:,None],0,255)
  orm[s]=np.stack((np.full_like(x,255),np.clip(rough-grain,0,255),np.full_like(x,metal)),2)
  if n in (5,11):glow[s]=[255,6,9] if n==5 else [255,108,18]
 maps=[]
 for arr in (rgb,orm,glow):
  f=io.BytesIO();Image.fromarray(arr).save(f,'PNG',compress_level=8);maps.append(f.getvalue())
 return maps
maps=atlas()
def bone(name,p=(0,0,0),parent='Motion'):
 global current
 bones[name]=(np.array(p,float),parent);current=name
def use(n):
 global current
 current=n
def face(points,m,out,smooth=None):
 p=np.array(points);n=unit(np.cross(p[1]-p[0],p[2]-p[0]))
 if np.dot(n,out)<0:n=-n
 idx=len(vertices);k=list(bones).index(current)
 uv=[(.04,.04),(.96,.04),(.96,.96),(.04,.96)]
 for j,q in enumerate(p):
  u,v=uv[j] if len(p)<=4 else (.5+.46*cos(2*pi*j/len(p)),.5+.46*sin(2*pi*j/len(p)))
  vertices.append((*q,*(n if smooth is None else smooth[j]),(m%4+u)/4,(m//4+v)/4,k))
 flip=np.dot(n,np.cross(p[1]-p[0],p[2]-p[0]))>0
 for i in range(1,len(p)-1):indices.extend([idx,idx+i+1,idx+i] if flip else [idx,idx+i,idx+i+1])
def loft(p,R,sections,m,n=8,rounding=False,edge=None):
 p=np.array(p);loops=[];norm=[]
 for z,w,h,r in sections:
  if rounding:xy=[(w*cos(i*2*pi/n),h*sin(i*2*pi/n)) for i in range(n)]
  else:
   r=min(w*.95,h*.95,r)
   xy=[(-w+r,-h),(w-r,-h),(w,-h+r),(w,h-r),(w-r,h),(-w+r,h),(-w,h-r),(-w,-h+r)]
  loops.append([p+R@V(x,y,z) for x,y in xy])
  norm.append([unit(R@V(x/w**2,y/h**2,0)) for x,y in xy])
 for i in range(len(loops)-1):
  for j in range(n):
   l=(j+1)%n
   q=[loops[i][j],loops[i][l],loops[i+1][l],loops[i+1][j]]
   ns=[norm[i][j],norm[i][l],norm[i+1][l],norm[i+1][j]] if rounding and abs(sections[i+1][0]-sections[i][0])>abs(sections[i+1][1]-sections[i][1]) else None
   face(q,edge if edge!=None and i in (0,len(loops)-2) else m,np.mean(q,0)-p-R[:,2]*np.mean([sections[i][0],sections[i+1][0]]),ns)
 face(loops[0],m,-R[:,2]);face(loops[-1],m,R[:,2])
I=np.eye(3)
def block(p,size,m=1,r=.22,R=I,edge=None):
 w,h,d=np.array(size)*.5;e=min(d*.28,r*.35,w*.28,h*.28)
 loft(p,R,[(-d,w-e,h-e,r),(-d+e,w,h,r),(d-e,w,h,r),(d,w-e,h-e,r)],m,edge=edge)
def bar(a,b,w,h,m,r=.08):
 a=np.array(a);b=np.array(b);block((a+b)/2,(w,h,np.linalg.norm(b-a)+.025),m,r,basis(b-a))
def tube(a,b,r,m,n=12,edge=None):
 a=np.array(a);b=np.array(b);d=np.linalg.norm(b-a);k=min(d*.2,r*.12)
 loft(a,basis(b-a),[(0,.92*r,.92*r,0),(k,r,r,0),(d-k,r,r,0),(d,.92*r,.92*r,0)],m,n,True,edge)
def line(pts,r=.095,m=5):
 for a,b in zip(pts,pts[1:]):bar(a,b,r*2,r*2,m,r*.4)
def bolt(p,axis,r=.24):
 p=np.array(p);v=np.array(axis)
 tube(p-.06*v,p+.04*v,r*1.35,4,8)
 tube(p+.04*v,p+.11*v,r,3,6)
 tube(p+.11*v,p+.12*v,r*.48,4,6)
def crest(x,y,z,s):
 # Faceted four-point Exodus star in the side armour
 pts=[(-1,1),(-.16,.22),(.94,.8),(.32,.02),(.91,-1),(-.07,-.26),(-1,-.83),(-.33,.02),(-1,1)]
 line([(x,y+v*s,z+u*s) for u,v in pts],s*.065)
 line([(x,y+v*s,z+u*s) for u,v in [(0,.23),(.24,0),(0,-.23),(-.24,0),(0,.23)]],s*.05)

def shell():
 W=3.5 if heavy else 3.1
 block((0,0,0),(3.8,13,5.1),4,.66,rot(-12))
 for i in range(6):block((0,2-i*1.25,0),(3.94,.36,5.31),0,.13)
 if pistol:
  block((0,4,8),(4.9,4.1,23),2,.69,edge=1)
  bone('Impulse',(0,7,1))
  for z,d,m in [(-1,6,1),(5,5.6,2),(13.8,11.6,1)]:
   block((0,7,z),(5.3,5,d),m,.88,edge=3)
  block((0,9,9),(3.6,.84,14),2,.2)
  block((0,6.5,-4.14),(2.1,3.45,.53),4,.35)
  block((0,6.2,-4.6),(1.38,2.2,.91),2,.23)
  for i in range(4):block((0,5.55+.38*i,-5.1),(1.4,.11,.12),1,.04)
  line([(-1.83,7.92,-4.08),(-1.49,8.69,-4.08),(1.49,8.69,-4.08),(1.83,7.92,-4.08)],.14)
  for s in (-1,1):
   block((s*1.61,9.9,-1.82),(1.18,1.64,2.18),2,.2)
   bolt((s*1.8,6,-4.05),(0,0,-1),.17)
   block((s*2.68,7.22,12.8),(.14,.21,11.6),5,.04)
   for i in range(6):block((s*2.66,6.72,-2.35+i*.74),(.22,3.21,.36),4,.08,rot(-13))
   crest(s*2.73,5.99,10,.94)
   for z in (4,15):bolt((s*2.68,7.91,z),(s,0,0))
  block((0,9.94,18.5),(1.04,1.34,1.51),2)
  block((0,10,17.7),(.28,.5,.1),5)
  tube((0,7,19),(0,7,21),1.88,4)
  use('Motion')
  block((0,2.5,15),(3.8,1.2,8),4)
  for i in range(5):block((0,2.27,12.3+i*1.37),(4.18,.67,.71),1)
  return
 block((0,6,7),(W*2,8.5,28),2,1.05,edge=3)
 block((0,7.1,-12),(W*1.86,6.1,11),1,1.07,edge=3)
 block((0,6.6,-20),(W*1.96,7,6.65),2,.95)
 block((0,8,-18),(4.65,4.65,12),4,.9)
 for s in (-1,1):
  x=s*W
  block((x,6.18,2),(.92,5.73,14),1,.41,edge=3)
  block((x,6.87,15),(.52,4.96,10.8),1,.23)
  block((x,6.41,14),(.74,2.9,7.28),4,.22)
  block((x,6.43,14),(.91,1.61,5.94),2)
  block((x,6.7,10.2),(1.44,3,1.16),3)
  for z in [-3.9,7.86,19.48]:bolt((x+s*.48,7.71,z),(s,0,0))
  crest(x+s*.51,6.2,1.76,2.05)
  line([(s*W,7.9,-16),(s*W,8.13,-10),(s*W,6.28,-8),(s*W,4.74,-10),(s*W,4.74,-15)],.14)
  block((s*2.6,5,-12),(1.11,5.6,10),2,.45)
 block((0,10.22,8),(4.7,1.28,28),4,.35)
 for i in range(21):block((0,11.04,-5+i*1.31),(4.6,.84,.84),1,.18)
 for z in [-8,-6.7]:block((0,10.19,z),(4.72,.89,.82),1)
 line([(-1.45,10.43,-16),(0,10.43,-14),(1.45,10.43,-16)],.14)
 if not heavy:
  block((0,1.43,13),(5.86,5.1,8.1),2,.77)
  bone('Cell',(0,0,13))
  block((0,-6.2,13),(4.38,15,6.55),1,.51,rot(-8))
  for s in [-1,1]:
   for i in range(3):block((s*2.21,-6,11.25+i*1.76),(.21,12,.54),4,.091,rot(-8))
  block((0,-13.44,14),(4.97,1.81,7.1),4,.39)
  use('Motion')
  block((0,11.97,5.7),(7.08,1.58,7.83),2,.4)
  # Chamfered open holographic frame.
  for z,w,h,m in [(5.5,1.13,5.8,1),(2.39,.35,.43,4),(2.1,.16,.21,5)]:
   a,b=(3.51,2.96) if m==1 else (3.06,2.55)
   corners=[(-a+.86,-b),(a-.86,-b),(a,-b+.86),(a,b-.86),(a-.86,b),(-a+.86,b),(-a,b-.86),(-a,-b+.86)]
   for (x,y),(u,v) in zip(corners,corners[1:]+corners[:1]):
    d=math.hypot(u-x,v-y)
    block(((x+u)*.5,16+(y+v)*.5,z),(d+w*.46,w,h),m,min(.16,w*.28),rot(0,0,math.degrees(math.atan2(v-y,u-x))))
  for s in (-1,1):
   bolt((s*2.44,12.19,1.74),(0,0,-1),.38)
   tube((s*3.34,13,5.6),(s*4.22,13,5.6),1.35,4)
   tube((s*4.21,13,5.6),(s*4.32,13,5.6),.99,5)
   bolt((s*4.33,13,5.6),(s,0,0),.61)
   for i in range(3):block((s*4.085,16.91+.22*i,5.6),(.11,.12,1.5),11,.025)
  block((0,7.36,34),(5.59,6.52,26),1,.93)
  for s in [-1,1]:
   block((s*2.85,7.81,34),(.34,.24,24.56),5)
   for i in range(15):
    block((s*2.76,5.76,23+i*1.58),(.65,3.37,.9),2,.19)
    block((s*2.82,9.28,23+i*1.58),(.2,.86,1.04),4,.09)
  for z,m in [(20,2),(21,5),(22.05,1),(46.5,2)]:block((0,7.27,z),(6.47,7.78,.85),m,.82)
  tube((0,7.8,46),(0,7.8,60),1.65,2)
  for z,m in [(51,3),(54,1),(57,4),(59,1)]:tube((0,7.8,z),(0,7.8,z+1.6),2.31,m)
 else:
  tube((0,7.54,19),(0,7.54,68),2.61,1,16)
  for z in (20,25,48,61,64):tube((0,7.54,z),(0,7.54,z+1.16),2.82,4,16)
  for s in [-1,1]:
   for i in range(10):block((s*2.46,8.32,28+i*3.1),(.36,1.32,1.77),4,.17,rot(0,0,s*19))
  tube((0,2.96,20),(0,2.96,59),1.93,2)
  for i in range(12):tube((0,3,27+i*1.62),(0,3,28.39+i*1.62),2.61,0,12,2)
  for i in range(4):
   z=-4.23+i*2.38
   tube((-4.8,-2,z),(-4.8,3.91,z),1.09,6)
   tube((-4.8,1.24,z),(-4.8,2.79,z),1.13,7)
   tube((-4.8,3.91,z),(-4.8,4.05,z),.65,7)
   tube((-4.8,4.05,z),(-4.8,4.11,z),.25,4)
  for s in [-1,1]:block((s*1.82,12.01,6),(1,2.63,2.56),2,.31,rot(0,0,9*s))
  block((0,11.41,6),(4.92,1,3.66),1)
  block((0,10.31,-11),(2.66,.16,.53),5)
 for i in range(19 if not heavy else 28):block((0,10.83,22+i*1.25),(2.95,.56,.68),2,.11)
 z=55 if heavy else 45
 block((0,11.19,z),(2.66,1.62,1.93),1)
 for s in [-1,1]:block((s*1.07,12.98,z),(.52,2.65,1.01),2,.17)
 block((0,12.3,z),(.39,1.35,.61),5)

def finger(points,r,m=0):
 # Parallel transport a rounded glove cross-section along the digit.
 pts=np.array(points,float)
 path=[]
 for i,p in enumerate(pts):
  if i==0:path.append((p,1.02))
  elif i==len(pts)-1:
   v=unit(p-pts[i-1])
   path.extend([(p,.83),(p+v*r*.38,.68),(p+v*r*.6,.38)])
  else:
   d=1-i*.042
   path.extend([(p-.24*unit(p-pts[i-1]),d),(p,d*.94),(p+.24*unit(pts[i+1]-p),d)])
 prev=None
 for i,(p,width) in enumerate(path):
  axis=unit(path[min(i+1,len(path)-1)][0]-path[max(i-1,0)][0])
  u=basis(axis)[:,0] if not i else unit(u-axis*np.dot(u,axis))
  v=np.cross(axis,u)
  normals=[u*cos(j*pi/4)+v*sin(j*pi/4) for j in range(8)]
  ring=[p+r*width*n for n in normals]
  if prev:
   for j in range(8):
    l=(j+1)%8
    face([prev[j],prev[l],ring[l],ring[j]],4 if i%3==2 and i<len(path)-2 else m,normals[j],[pn[j],pn[l],normals[l],normals[j]])
  else:face(ring,m,-axis)
  prev=ring;pn=normals
 face(ring,m,axis)
def arm(left):
 side='L' if left else 'R'
 s=-1 if left else 1
 support=left and not pistol
 z=33 if not heavy else 35
 y=1.26 if heavy else 2.53
 if support:
  wrist=V(-4,y-3.1,z-5.5);elbow=V(-35,-16,-29)
 elif left:
  wrist=V(-5,-5.96,-5);elbow=V(-22,-18,-36)
 else:
  wrist=V(4.4,-4.39,-6.38);elbow=V(19,-17,-37)
 if not pistol:
  # Build each forearm straight from the wrist to its offscreen endpoint.
  x=(-9 if heavy else -14) if left else (25 if heavy else 22)
  elbow=rot(-2.55,-13,0).T@(V(x,-38,17)-V(16,-13.6,45))
 bone('Arm.'+side,wrist)
 bone('Sleeve.'+side,elbow,'Arm.'+side)
 use('Arm.'+side)
 R=basis(wrist-elbow);L=np.linalg.norm(wrist-elbow)
 def offset(x,y,z):return wrist+R@V(x,y,z)
 loft(wrist,R,[(-L,5.97,6.14,0),(-L*.64,5.65,5.57,0),(-9,4.38,4.52,0),(-2,3.67,3.62,0),(1,3.36,3.23,0)],12,12,True)
 for q in [-3,-4.5,-6,-9,-10.5,-13,-15,-19,-23,-27,-31]:
  radius=3.69+min(-q/L,.85)*2.5
  tube(offset(0,0,q),offset(0,0,q+.55),radius,0,12)
 for q,r,d in [(-7.55,4.66,5.8),(-23.15,5.73,4.54)]:
  tube(offset(0,0,q-d*.5),offset(0,0,q+d*.5),r,2,12,3)
  tube(offset(0,0,q+1.29),offset(0,0,q+1.7),r+.11,5,12)
  for i in range(8):
   A=R@rot(0,0,45*i)
   block(offset(0,0,q)+A[:,1]*r,(r*.68,.75,d*.7),1,.22,A,3)
 for i in range(-2,3):
  A=R@rot(0,0,38*i)@rot(3.65)
  base=offset(0,0,-15.68)+A[:,1]*5.14
  block(base,(3.28,1.1,10.6),1 if i%2==0 else 2,.41,A,3)
  block(base+A[:,1]*.56,(2.38,.29,8.46),2,.13,A)
  if i%2:
   block(base+A[:,1]*.75,(.29,.12,6.88),5,.05,A)
  else:
   for j in [-1,1]:bolt(base+A[:,1]*.73+A[:,2]*3.5*j,A[:,1],.19)
 # Segmented dorsal leather, wrist seal and illuminated cuff.
 for i in [-2.6,-1.36,-.25]:
  tube(offset(0,0,i-.18),offset(0,0,i+.19),3.94 if i< -1 else 3.79,4,12)
 tube(offset(0,0,-4.95),offset(0,0,-4.65),4.74,5,16)
 for i in (-1,0,1):
  T=R@rot(0,0,34*i)
  ctr=offset(0,0,-1.46)+T[:,1]*3.75
  block(ctr,(2.08,.58,4.68),0,.22,T)
  if i==0:
   block(ctr+T[:,1]*.332,(.26,.125,4.25),5,.042,T)
  else:
   for f in [-1.42,-.64,.14,.92,1.7]:
    block(ctr+T[:,1]*.296+T[:,2]*f,(1.42,.13,.18),8,.05,T)
 bone('Palm.'+side,wrist,'Arm.'+side)
 if support:
  palm=V(-2.67,y-1.24,z)
  tube(wrist,palm,3.31,0,12)
  block(palm,(5.9,4.85,8.58),0,1.72,rot(0,0,-23))
  finger([wrist+V(-.75,1.5,2),(-4.42,y+1.33,z-2),(-4.09,y+3.67,z),(-3.7,y+4.18,z+3.31)],1.46)
  for i in range(4):
   a=z+3.44-i*2.12
   pts=[(-3,y-2,a),(-.3,y-2.31,a),(2.14,y-1.92,a),(3.05,y-.16,a),(3,y+1.68-i*.15,a)]
   bone(side+'.Digit'+str(i),pts[0],'Palm.'+side)
   finger(pts,1.14-i*.048)
  use('Palm.'+side)
  line([wrist+V(-2.94,1.1,-1),(-5.75,y-.42,z-2.42),(-5.82,y+.21,z+1.4)],.15)
  block((-5.27,y-1.48,z),(1.1,2.06,6.3),2,.41,rot(0,0,24))
 else:
  shift=V(-1.27,-1.35,1.67) if left else V(0,0,0)
  palm=V(s*2.91,-1.36,-2.37)+shift
  tube(wrist,palm,3.49,0,12)
  block(palm,(4.68,8.3,6.24),0,1.49,rot(-8,0,9*s))
  for i in range(4):
   h=1.81-i*2.07
   pts=[V(s*3.44,h,-1.2),V(s*3.48,h,1.65),V(s*2.54,h,3),V(.15,h,3.57),V(-s*1.51,h,2.84)]
   if i==0 and not left:pts=[V(3.55,1.74,-.2),V(3.63,2.22,2.16),V(3.19,2.38,4.55),V(2.45,2.13,6.02)]
   pts=[p+shift for p in pts]
   bone(side+'.Digit'+str(i),pts[0],'Palm.'+side)
   finger(pts,1.15-i*.046)
   block(pts[1]+V(s*.95,0,0),(.53,1.61,1.66),2,.22)
  use('Palm.'+side)
  if left:pts=[(-5.55,-3.3,-3.48),(-5.52,-.33,-1.96),(-4.88,.75,1.77),(-4.4,1.13,4.5)]
  else:pts=[(3.6,-1.32,-4.24),(1.26,.33,-5.07),(-1.45,1.08,-4.58),(-3.21,1.45,-3.03),(-3.73,1.49,.22)]
  finger(pts,1.42,0)
  for a,b in zip(pts[1:-1],pts[2:]):
   a,b=V(*a),V(*b)
   T=basis(b-a)
   block((a+b)/2+T[:,1]*1.23,(1.6,.29,np.linalg.norm(b-a)*.74),8,.12,T)
  for i in range(3):
   block(palm+V(s*2.21,1.86-2.05*i,-.5),(.72,1.67,3.59),2,.24,rot(-8))
  line([wrist+V(s*2.62,1.43,-1.45),palm+V(s*2.7,.52,-1.74),palm+V(s*2.7,2.91,-.78)],.13)
 use('Motion')
def export(name):
 global pistol,heavy,bones,current,vertices,indices
 pistol=name=='Pistol';heavy=name=='Shotgun';bones={};vertices=[];indices=[]
 bone('Motion',parent=None)
 shell();arm(False);arm(True)
 pos=[8.7,-8.45,45] if pistol else [16,-13.6,45]
 ang=[-2,-10,0] if pistol else [-2.55,-13,0]
 bones['Motion']=(np.zeros(3),None)
 data=bytearray()
 g=dict(asset={'version':'2.0','generator':'Project Exodus / Onyx'},scenes=[{'nodes':[0,1]}],scene=0,nodes=[{'name':'Viewmodel','children':[2]},{'mesh':0,'skin':0,'name':name}],accessors=[],bufferViews=[],images=[],textures=[],animations=[])
 def view(b):
  i=len(g['bufferViews']);g['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(b)));data.extend(b);data.extend(bytes(-len(data)%4));return i
 def acc(a,typ='VEC3',ct=5126,bounds=False):
  a=np.array(a,dtype={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[ct])
  v=dict(bufferView=view(a.tobytes()),componentType=ct,type=typ,count=len(a))
  if bounds:v.update(min=a.reshape(len(a),-1).min(0).tolist(),max=a.reshape(len(a),-1).max(0).tolist())
  g['accessors'].append(v);return len(g['accessors'])-1
 for i,b in enumerate(maps):
  g['images'].append(dict(name=['Worn alloy and leather','Baked surface response','Crimson LED mask'][i],bufferView=view(b),mimeType='image/png'));g['textures'].append(dict(source=i))
 g['materials']=[dict(name='Onyx • Exodus',pbrMetallicRoughness=dict(baseColorTexture={'index':0},metallicRoughnessTexture={'index':1}),emissiveTexture={'index':2},emissiveFactor=[1,1,1],doubleSided=False)]
 raw=np.array(vertices);j=np.zeros((len(raw),4),int);j[:,0]=raw[:,8]
 weight=np.zeros(j.shape);weight[:,0]=1
 # Follow the hand at the wrist, then progressively lock the sleeve to the viewport.
 for side in ('L','R'):
  wrist=bones['Arm.'+side][0]
  axis=bones['Sleeve.'+side][0]-wrist
  mask=j[:,0]==list(bones).index('Arm.'+side)
  t=np.clip(((raw[mask,:3]-wrist)@axis/(axis@axis)-.08)/.88,0,1)
  t=t*t*(3-2*t)
  j[mask,1]=list(bones).index('Sleeve.'+side)
  weight[mask,0]=1-t
  weight[mask,1]=t
 def coords(p):return np.array(p)*[-.01,.01,.01]
 M=rot(*ang);xyz=coords(raw[:,:3]@M.T+pos)
 N=(raw[:,3:6]@M.T)*[-1,1,1]
 attrs=dict(POSITION=acc(xyz,bounds=True),NORMAL=acc(N),TEXCOORD_0=acc(raw[:,6:8],'VEC2'),JOINTS_0=acc(j,'VEC4',5121),WEIGHTS_0=acc(weight,'VEC4'))
 g['meshes']=[dict(name='FPS_'+name,primitives=[dict(attributes=attrs,indices=acc(indices,'SCALAR',5123 if len(raw)<65536 else 5125),material=0)])]
 ix=lambda k:list(bones).index(k)+2
 inv=[]
 for k,(p,parent) in bones.items():
  node=dict(name=k,translation=coords(pos if not parent else p-bones[parent][0]).tolist())
  if not parent:node['rotation']=quat(*ang)
  children=[ix(c) for c,(_,q) in bones.items() if q==k]
  if children:node['children']=children
  g['nodes'].append(node)
  T=np.eye(4);T[:3,:3]=np.diag([-1,1,1])@M@np.diag([-1,1,1]);T[:3,3]=coords(M@p+pos)
  inv.append(np.linalg.inv(T).T.flatten())
 g['skins']=[dict(name='Exodus arms',skeleton=2,joints=list(range(2,len(bones)+2)),inverseBindMatrices=acc(inv,'MAT4'))]

 def clip(title,duration,keys,extra={}):
  anim=dict(name=title,samplers=[],channels=[])
  for k,rows in {'Motion':keys,**extra}.items():
   time=acc([t*duration for t,*_ in rows],'SCALAR',bounds=True)
   for path in ['translation','rotation']:
    vals=[]
    for t,x,y,z,a,b,c in rows:
     if path=='translation':vals.append(coords((pos if k=='Motion' else bones[k][0]-bones[bones[k][1]][0])+V(x,y,z)))
     else:vals.append(quat(*(V(a,b,c)+(np.array(ang) if k=='Motion' else 0))))
    anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=ix(k),path=path)))
    anim['samplers'].append(dict(input=time,output=acc(vals,'VEC4' if path=='rotation' else 'VEC3'),interpolation='LINEAR'))
  g['animations'].append(anim)
 A=(0,0,0,0,0,0,0);B=(1,0,0,0,0,0,0)
 for title,seconds,x,y,bend in [('Idle',3.6,.18,.27,0),('Walking',.76,.97,.81,0),('Sprinting',.52,1.82,1.44,1)]:
  # Locomotion never moves the camera-relative weapon or bends the sleeves.
  keys=[A,B]
  anchors={}
  for side in ('L','R'):
   k='Sleeve.'+side
   elbow=bones[k][0]
   # Hold the arm ends below the frustum as the camera-relative pose bobs.
   target=V(-5 if side=='L' else 33,-34,19) if pistol else rot(*ang)@elbow+pos
   rows=[]
   for t,x0,y0,z0,a,b,c in keys:
    delta=rot(*(np.array(ang)+V(a,b,c))).T@(target-pos-V(x0,y0,z0))-elbow
    rows.append((t,*delta,0,0,0))
   anchors[k]=rows
  clip(title,seconds,keys,anchors)
 k=1.33 if heavy else 1
 kick=(0,.64*k,-2.38*k,-3.88*k,.39,-.58)
 impulse={'Impulse':[A,(.45,0,0,-2.1,0,0,0),B]} if pistol else {}
 clip('Firing',.075,[A,(.52,0,.24,-1,-1.8,0,0),(1,*kick)],impulse)
 clip('Recoil',.18,[(0,*kick),(.29,0,.78,-1.1,-2,0,.34),(.76,0,-.12,.22,.42,0,0),B])
 reach=4 if pistol else 17
 extra={'Arm.L':[A,(.15,0,0,0,0,0,0),(.31,-2,-4,-reach,9,9,-19),(.43,0,-8,-reach,12,6,-25),(.56,0,-16,-reach,16,5,-31),(.77,0,-6,-reach,7,5,-15),(.9,-1,-3,-reach*.4,3,4,-8),B]}
 if not pistol and not heavy:extra['Cell']=[A,(.32,0,0,0,0,0,0),(.56,0,-12,1,5,0,0),(.78,0,0,0,0,0,0),B]
 for digit in range(4):
  extra['L.Digit'+str(digit)]=[A,(.27,0,0,0,-12,0,15+digit*3),(.52,0,0,0,2,0,-4),(.82,0,0,0,-8,0,13),B]
 clip('Reloading',1.1,[A,(.16,-3,1,1,-7,-10,-18),(.43,-6,3,3,-11,-12,-29),(.66,-6,2,4,-8,-13,-26),(.79,-5,3,2,-9,-10,-22),B],extra)
 clip('Inspection',2.3,[A,(.2,-7,2,4,-10,-21,-20),(.44,-6,1,5,-5,-27,-30),(.68,-10,1,4,-13,9,18),(.84,-5,0,1,-7,3,11),B])
 down=(6,-32,-3,43,12,-26)
 clip('Equip',.32,[(0,*down),(.66,1,-2,1,5,0,-6),(.86,0,.5,0,-1,0,0),B])
 clip('Unequip',.21,[A,(.31,0,-4,-1,8,2,-3),(1,*down)])
 aim=(-pos[0],-pos[1]-(10.42 if pistol else 13 if heavy else 16),3,-ang[0],-ang[1],0)
 clip('Aiming',.22,[A,(.55,*[v*.62 for v in aim]),(1,*aim)])
 clip('Empty',.36,[A,(.16,0,-.51,0,1,0,1),(.53,.7,-1.05,0,2,-1,4),B])
 g['buffers']=[dict(byteLength=len(data))]
 js=json.dumps(g,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
 out=OUT/('FPS_'+name+'.glb')
 out.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(data),len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
 print(name,len(vertices),len(indices)//3,len(data),len(bones))
for name in ('Rifle','Pistol','Shotgun'):
 if len(sys.argv)==1 or name in sys.argv[1:]:export(name)

