"""Build the Arena Island stadium shell and the matching shared collision primitives.
Run with python scripts/build-arena-venue.py. Uses only the Python standard library.
"""
from pathlib import Path
import json, math, struct, itertools
ROOT = Path(__file__).resolve().parents[1]
palette = {
    'Carbon': (0x18212a, False), 'Plate': (0x455361, False), 'Steel': (0x8797a3, False),
    'Oxide': (0x6f2c21, False), 'Concrete': (0x54514d, False),
    'Signal': (0xff321c, True), 'Ice': (0x40e8ff, True), 'Lamp': (0xffebc4, True),
    'Roof': (0x243646, False), 'Collision': (0x101010, False)
}
parts = {m: ([],[],[]) for m in palette}
walls=[]
def rotate(x,z,yaw):
    c,s=math.cos(yaw),math.sin(yaw)
    return (c*x+s*z, -s*x+c*z)

def quad(mat,verts):
    a,b,c,d=verts
    u=[v-w for v,w in zip(b,a)]
    v=[v-w for v,w in zip(c,a)]
    normal=[u[(j+1)%3]*v[(j+2)%3]-u[(j+2)%3]*v[(j+1)%3] for j in range(3)]
    mag=math.sqrt(sum(w*w for w in normal))
    assert mag>1e-7
    p,n,t=parts[mat]
    # DCL's importer mirrors the authored glTF X basis.
    t.extend(len(p)+i for i in (0,2,1,0,3,2))
    for x,y,z in verts:
        p.append((-x,y,z))
        n.append((-normal[0]/mag,normal[1]/mag,normal[2]/mag))

def box(m,x,y,z,w,h,d,yaw=0,roll=0,solid=False):
    assert min(w,h,d)>0
    verts=[]
    for X,Y,Z in itertools.product((-w/2,w/2),(-h/2,h/2),(-d/2,d/2)):
        X,Y=rotate(X,Y,-roll)
        X,Z=rotate(x+rotate(X,Z,yaw)[0],z+rotate(X,Z,yaw)[1],face)
        verts.append((X,y+Y,Z))
    for k in ((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)):
        quad(m,[verts[i] for i in k])
        if solid:quad('Collision',[verts[i] for i in k])
    if solid:
        assert roll==0
        X,Z=rotate(x,z,face)
        walls.append([round(v,5) for v in (240+X,y,80+Z,w/2,h/2,d/2,math.cos(yaw+face),math.sin(yaw+face))])

def beam(x1,y1,x2,y2,z,w,m):
    box(m,(x1+x2)/2,(y1+y2)/2,z,math.hypot(x2-x1,y2-y1),w,w,roll=math.atan2(y2-y1,x2-x1))

letters = {'A':'010101111101101','R':'110101110101101','E':'111100110100111','N':'100110111101101','1':'010110010010111','2':'111001111100111','3':'111001111001111','4':'101101111001001'}
def sign(label,y,z):
    unit=.355
    for j,ch in enumerate(label):
        for k,value in enumerate(letters[ch]):
            if value=='1':
                box('Lamp',((len(label)-1)*2-j*4+1-k%3)*unit+(.135 if ch!='1' and ch!='2' and ch!='3' and ch!='4' else -.135),y+(2-k//3)*unit,z,.295,.295,.06)
def wall(a,b):
    x=(a+b)/2;w=b-a
    box('Plate',x,9.25,R,w,18.5,.8,solid=True)
    for direction in [-1,1]:
        z=R+.42*direction
        box('Concrete',x,2.3,z,w,4.6,.22)
        box('Carbon',x,11,z,w,8,.18)
        for j in range(5):
            t=x+w*((j+.5)/5-.5)
            box('Plate' if j!=2 else 'Oxide',t,10.5,z+.12*direction,w/5-.12,8,.12)
            box('Signal',t,6.55,z+.23*direction,w/5-.25,.095,.12)
        for edge in [a+.31,b-.31]:
            box('Steel',edge,9.4,z+.2*direction,.55,17.9,.43)
            box('Ice',edge,4.8,z+.43*direction,.115,3,.08)
        beam(a+.52,7,b-.52,14,z+.32*direction,.28,'Carbon')
        beam(b-.52,7,a+.52,14,z+.32*direction,.28,'Carbon')

R=36.8
L=25.7
for i in range(4):
    face=i*math.pi/2
    wall(-14.4,-4.3);wall(4.3,14.4)
    # The paired roadside tunnels share the ground network's clear widths.
    for x in (-20,0,20):
        w=11.4 if x else 8.6
        box('Carbon',x,13.25,R,w,10.5,.8,solid=True)
        box('Steel',x,8.45,R,w,.65,3.25)
        for side in (-1,1):
            box('Ice' if x else 'Signal',x,8.23,R+side*1.65,w,.18,.11)
            if x:
                for j in [-3,-1,1,3]:
                    box('Lamp',x+j,10.3,R+.43*side,1.2,.18,.11)
    sign('ARENA'+str(i+1),10.4,R+.5)
    box('Plate',0,15.1,R,51.4,1.5,1.16)
    box('Signal',0,14.25,R,51.4,.18,1.19)
    box('Steel',0,18.45,R,51.4,.5,1.4)
    # A split funnel inside the central gate, leaving both side passages free.
    box('Concrete',0,1.94,32.4,3.65,3.88,1.2,solid=True)
    box('Carbon',0,3.4,32.4,3.7,.62,1.3)
    for k in (-1,1):
        beam(.33*k,3.63,1.43*k,3.39,33.09,.12,'Ice')
        beam(.33*k,3.15,1.43*k,3.39,33.09,.12,'Ice')
    # Chamfered corners, industrial ribs and strip lighting on both faces.
    c=(R+L)/2;w=(R-L)*math.sqrt(2)
    box('Carbon',c,9.25,c,w+.3,18.5,.8,math.pi/4,solid=True)
    for j in range(-3,4):
        t=j*1.49
        box('Plate',c+t,9.4,c-t,1.8,17.8,1.,math.pi/4)
        box('Ice' if j%2 else 'Signal',c+t,11.6,c-t,.26,7.,1.06,math.pi/4)
    box('Steel',c,18.45,c,w,.5,1.4,math.pi/4)
    # Inner ring lighting and a suspended diamond truss around the combat court.
    box('Carbon',0,14.4,15,30,.52,.5)
    box('Steel',0,15.85,15,30,.23,.23)
    for j in range(-5,5):
        beam(3*j,14.4 if j%2 else 15.85,3*j+3,15.85 if j%2 else 14.4,15,.18,'Plate')
        box('Lamp',3*j+1.5,14.05,15,2.38,.14,.44)
    for x in (-13,0,13):box('Steel',x,17,15,.12,3.6,.12)
    box('Signal',0,14.4,14.7,29.85,.14,.1)
    # Four suspended score ribbons, facing the bowl.
    box('Carbon',0,13.38,14.76,12,2.4,.46)
    box('Signal',0,12.19,14.48,11.9,.075,.1)
    for x in (-1,1):
        for k in range(8):
            box('Signal' if x<0 else 'Ice',x*(1.1+.56*k),13.31,14.5,.42,1.28,.1)
        beam(-.59*x,12.75,.59*x,13.94,14.42,.18,'Lamp')
    # Stadium catwalk above each facade with flood arrays and tiebacks.
    for x in (-19,19):
        for dx in (-3.4,3.4):
            box('Steel',x+dx,20.96,35.5,.34,5.3,.36)
            box('Carbon',x+dx,19.39,35.5,1,.68,1)
        box('Carbon',x,22.9,35.5,8.66,1.95,.54)
        for row in (-1,1):
            for k in range(-5,6):
                box('Lamp',x+k*.73,22.9+row*.42,35.5,.58,.61,.62)
        for signum in (-1,1):
            box('Signal',x+signum*4,24.1,35.5,.3,.39,.31)
    for x in (-12,12):
        beam(x,19,0,22.15,34.5,.37,'Steel')
        beam(x,19,0,22.15,34.22,.095,'Ice')
    box('Carbon',0,20.63,34.5,.4,3.28,.4)
    # Stepped roof bands retain the octagonal silhouette.
    for j in range(12):
        h=(R-L)/12
        z=L+(j+.5)*h
        box('Roof',0,18.78,z,2*(R-j*h if i%2==0 else L),.55,h,solid=True)
        if j%4==0:box('Steel',0,19.15,z,2*(R-j*h if i%2==0 else L),.21,.3)
face=0
box('Roof',0,18.78,0,L*2,.55,L*2,solid=True)
for k in range(-4,5):
    box('Plate',k*5.7,18.22,0,.49,.65,51.4)
    box('Steel',0,19.16,k*5.7,51.4,.23,.33)
# Blackout identification emblem visible from the bridge towers and jetpacks.
face=0
box('Carbon',0,19.42,0,24,.29,24)
for angle in (-.78539816,.78539816):
    box('Oxide',0,19.66+angle*.02,0,27,.19,3.8,angle)
    box('Signal',0,19.81+angle*.02,0,27,.12,1.24,angle)
for k in (-1,1):
    box('Ice',k*9,18.1,0,.24,.1,18)
    box('Ice',0,18.1,k*9,18,.1,.24)

g={'asset':{'version':'2.0','generator':'Project Exodus / Arena Venue'},'scene':0,
   'scenes':[{'nodes':[0,1]}],'nodes':[],'meshes':[],'bufferViews':[],'accessors':[],'materials':[]}
buf=bytearray()
def access(data,fmt):
    count=len(data)
    start=len(buf)
    vector=fmt=='3f'
    for row in data:
        buf.extend(struct.pack('<'+fmt,*(row if vector else (row,))))
    g['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=len(buf)-start,target=34962 if vector else 34963))
    while len(buf)%4:buf.extend(b'\0')
    a=dict(bufferView=len(g['bufferViews'])-1,componentType=5126 if vector else 5123,count=count,type='VEC3' if vector else 'SCALAR')
    if vector:
        a.update(min=list(map(min,zip(*data))), max=list(map(max,zip(*data))))
    g['accessors'].append(a)
    return len(g['accessors'])-1
for k,name in enumerate(('ArenaShell','ArenaShell_collider')):
    g['nodes'].append(dict(name=name,mesh=k))
    primitives=[]
    for m,(pos,norm,indices) in parts.items():
        if (m=='Collision')!=bool(k):continue
        color,glow=palette[m]
        rgb=[((color>>s&255)/255)**2.2 for s in (16,8,0)]
        mat=dict(name=m,pbrMetallicRoughness=dict(baseColorFactor=rgb+[1],roughnessFactor=.68,metallicFactor=.18))
        if glow:mat['emissiveFactor']=rgb
        g['materials'].append(mat)
        primitives.append(dict(attributes={'POSITION':access(pos,'3f'),'NORMAL':access(norm,'3f')},indices=access(indices,'H'),material=len(g['materials'])-1))
    g['meshes'].append(dict(name=name,primitives=primitives))
g['buffers']=[dict(byteLength=len(buf))]
header=json.dumps(g,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
glb=struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(buf),len(header),b'JSON')+header+struct.pack('<I4s',len(buf),b'BIN\0')+buf
(ROOT/'assets/Models/Metro/ArenaVenue.glb').write_bytes(glb)
(ROOT/'src/shared/arenaBounds.ts').write_text('// Generated by scripts/build-arena-venue.py. Centre, half extents, cosine and sine.\nexport const arenaBounds:number[][]=[\n'+',\n'.join(json.dumps(w) for w in walls)+'\n]\n',encoding='utf-8')
print('Triangles:',sum(len(t)//3 for p,n,t in parts.values()),'bytes:',len(glb),'colliders:',len(walls))

