"""Connected weathered concrete, pedestrian curbs and parking courts. Blender Z up; scene mirrors GLTF x."""
import bpy,json,math,random
from pathlib import Path
root=Path(__file__).resolve().parents[1]
tiles=json.loads((root/'src/shared/roadLevels.ts').read_text().split('[][]=')[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
verts=[];faces=[];shades=[]
def tri(a,b,c,m):
 i=len(verts);verts.extend([a,b,c]);faces.append((i,i+1,i+2));shades.append(m)
network=json.loads((root/'scripts/street-links.json').read_text())
# Generate with scripts/union-streets.py first.
surfaces,blocked=json.loads((root/'scripts/network-mesh.tmp.json').read_text())
blocked=set(map(tuple,blocked))
samples={}
for x,z,mask,*h in tiles:
 for i in range(3):
  for j in range(3):
   samples[x+5*i-5,z+5*j-5]=h[i+3*j]
for x,z,mask,*h in tiles:
 mask|=network['open'].get(f'{x},{z}',0)
 def pt(a,b,t=0):
  u,v=1+a/5,1+b/5
  i,j=min(1,int(u)),min(1,int(v))
  k=i+j*3;u-=i;v-=j
  y=h[k]*(1-u-v)+h[k+1]*u+h[k+3]*v if u+v<=1 else h[k+4]*(u+v-1)+h[k+1]*(1-v)+h[k+3]*(1-u)
  return (240-x-a,240-z-b,y/100+t)
 def turn(a,b):return [(a,b),(-b,a),(-a,-b),(b,-a)][i]
 # Signs sit on the island corners of junctions and face the inbound lane.
 if mask.bit_count()>=3 or mask.bit_count()==1:
  choices=[n for n in range(4) if mask&(1<<n)]
  for i in choices[::2]:
   origin=pt(*turn(4.74,-4.03),.02)
   if (round(240-origin[0],2),round(240-origin[1],2)) in blocked:continue
   def point(u,v,w):
    dx,dz=turn(w,u)
    return (origin[0]-dx,origin[1]-dz,origin[2]+v)
   def quad(a,b,c,d,m):
    tri(a,b,d,m);tri(b,c,d,m);tri(d,b,a,m);tri(d,c,b,m)
   for w in [-.038,.038]:
    quad(point(w,0,-.038),point(w,2.2,-.038),point(w,2.2,.038),point(w,0,.038),6)
    quad(point(-.038,0,w),point(.038,0,w),point(.038,2.2,w),point(-.038,2.2,w),6)
   def plate(rad,depth,m):
    sides=8 if mask.bit_count()>1 else 24
    for j in range(sides):
     def edge(n):
      q=(n+.5)*math.tau/sides
      return point(rad*math.cos(q),2.16+rad*math.sin(q),depth)
     a,b,c=point(0,2.16,depth),edge(j),edge(j+1)
     tri(a,b,c,m);tri(c,b,a,m)
   plate(.465,.05,2);plate(.427,.057,7)
   if mask.bit_count()==1:
    quad(*[point(a,b,.067) for a,b in [(-.32,2.08),(.32,2.08),(.32,2.24),(-.32,2.24)]],2)
   else:
    # Pixel lettering, facing approaching traffic.
    for col,letter in enumerate(['111100111001111','111010010010010','111101101101111','111101111100100']):
     for j,bit in enumerate(letter):
      if bit=='0':continue
      a=(col*4+j%3-7.5)*.047;b=2.16+(1.5-j//3)*.047
      quad(*[point(u,v,.066) for u,v in [(a,b),(a+.047,b),(a+.047,b+.047),(a,b+.047)]],2)
from functools import lru_cache
@lru_cache(None)
def sample(x,z):
 heights=network['heights']
 base=heights.get(f'{x},{z}',108)+7
 near=[]
 for i in range(x-5,x+6):
  for j in range(z-5,z+6):
   if (i,j) in samples:
    w=max(0,5.1-math.hypot(i-x,j-z))
    if w:near.append((samples[i,j],w))
 if not near:return base/100
 total=sum(w for _,w in near)
 return (sum(h*w for h,w in near)+max(0,4-total)*base)/max(4,total)/100
def vertex(p,mat):
 x,z=p;i,j=math.floor(x),math.floor(z);a=x-i;b=z-j
 h=(1-b)*((1-a)*sample(i,j)+a*sample(i+1,j))+b*((1-a)*sample(i,j+1)+a*sample(i+1,j+1))
 return (240-x,240-z,h+[0,.008,.022,.024][mat])
for m,a,b,c in surfaces:
 tri(vertex(a,m),vertex(b,m),vertex(c,m),m)
mesh=bpy.data.meshes.new('Exodus streets')
mesh.from_pydata(verts,[],faces)
for name,rgb in [('Concrete',(.225,.238,.245)),('Paving',(.35,.36,.37)),('Chalk',(.99,.99,1)),('Safety',(.94,.965,.99)),('Tar',(.108,.126,.145)),('Gravel',(.18,.19,.20)),('Posts',(.09,.11,.125)),('Stop red',(.86,.018,.009))]:
 m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);m.roughness=.93;mesh.materials.append(m)
 if name in ('Stop red','Concrete','Safety','Chalk','Paving'):
  m.use_nodes=True
  b=m.node_tree.nodes.get('Principled BSDF')
  b.inputs['Base Color'].default_value=(*rgb,1)
  b.inputs['Emission Color'].default_value=(*rgb,1)
  b.inputs['Emission Strength'].default_value=.11 if name in ('Concrete','Paving') else .46
mesh.polygons.foreach_set('material_index',shades)
o=bpy.data.objects.new('District roads',mesh);bpy.context.collection.objects.link(o)
bpy.ops.export_scene.gltf(filepath=str(root/'assets/Models/Metro/Network.glb'),export_format='GLB',export_yup=True)
