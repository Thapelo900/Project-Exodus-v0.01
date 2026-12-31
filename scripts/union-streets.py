"""Run with Python + shapely 2.1 before forge-network.py."""
import sys,json,math
from pathlib import Path
sys.path.insert(0,str(Path.home()/'AppData/Local/Temp/exodus-road-tools'))
import shapely as s
from shapely import LineString,Point,box
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'scripts/street-links.json').read_text())
tiles=json.loads((root/'src/shared/roadLevels.ts').read_text().split('[][]=')[1])
paths=[]; junctions=[]; stripes=[]; disks=[]; mouths=[]
for x,z,m,*h in tiles:
 if m.bit_count()>2:
  junctions.append(Point(x,z).buffer(5.3))
 for i,(dx,dz) in enumerate([(1,0),(0,1)]):
  if m&(1<<i):paths.append(LineString([(x,z),(x+dx*10,z+dz*10)]))
 if m.bit_count()>2:
  for i,(dx,dz) in enumerate([(1,0),(0,1),(-1,0),(0,-1)]):
   if not m&(1<<i):continue
   for j in range(-5,6):
    a=x+dx*4.4-dz*j*.55;b=z+dz*4.4+dx*j*.55
    stripes.append(box(a-.43,b-.13,a+.43,b+.13) if dx else box(a-.13,b-.43,a+.13,b+.43))
for a,b in data['links']:
 paths.append(LineString([a[:2],b[:2]]))
 if a[0]%1 or a[1]%1:mouths.append(Point(*a[:2]).buffer(3.6))
 for p in (a,b):junctions.append(Point(*p[:2]).buffer(3.9))
for x,z,m in data['remaining']:
 disks.append(Point(x,z).buffer(4.6))
 junctions.append(Point(x,z).buffer(4.6))
def union(parts):return s.union_all(parts,grid_size=.001)
# Close acute interior corners with a turning radius before generating the
# sidewalk and paint from the same exterior contours.
asphalt=union([p.buffer(3.42,quad_segs=6) for p in paths]+disks)
asphalt=asphalt.buffer(2.15,quad_segs=6).buffer(-2.15,quad_segs=6).simplify(.04)
outer=asphalt.buffer(1.37,quad_segs=5).simplify(.04)
walk=outer.difference(asphalt)
edge=asphalt.buffer(-.16).difference(asphalt.buffer(-.29)).difference(union(mouths))
cross=union(stripes).intersection(asphalt.buffer(-.42))
dashes=[]
for line in paths:
 n=max(1,round(line.length/3.35))
 for i in range(n):
  d=(i+.5)*line.length/n
  if d>.72:dashes.append(LineString([line.interpolate(d-.71),line.interpolate(d+.71)]).buffer(.066,cap_style=2))
dash=union(dashes).difference(union(junctions)).difference(cross.buffer(.55))
assert len(asphalt.geoms)==8,len(asphalt.geoms)
assert edge.intersection(dash).area<.01
out=[]
def emit(geom,mat):
 # Break large faces into small terrain-following patches with shared edges.
 geom=s.set_precision(geom,.002)
 for island in s.get_parts(geom):
  if island.area<.0001:continue
  if mat in (0,1,2):
   x,z,X,Z=island.bounds
   cells=s.box(*zip(*[(u,v,u+5,v+5) for u in range(math.floor(x/5)*5,math.ceil(X),5) for v in range(math.floor(z/5)*5,math.ceil(Z),5)]))
   parts=s.get_parts(s.intersection(cells,island))
  else:parts=[island]
  for tri in s.get_parts(s.constrained_delaunay_triangles(parts)):
   if tri.area<1e-6:continue
   a,b,c=list(tri.exterior.coords)[:3]
   if not tri.exterior.is_ccw:b,c=c,b
   out.append([mat,a,b,c])
for mat,g in [(0,asphalt),(1,walk),(2,edge),(3,dash),(3,cross)]:emit(g,mat)
blocked=[]
for x,z,m,*h in tiles:
 for dx,dz in [(4.74,-4.03),(4.03,4.74),(-4.74,4.03),(-4.03,-4.74)]:
  if s.contains_xy(asphalt,x+dx,z+dz):blocked.append([round(x+dx,2),round(z+dz,2)])
print('Islands',len(asphalt.geoms),'triangles',len(out),'pavement overlap',walk.intersection(asphalt).area)
(root/'scripts/network-mesh.tmp.json').write_text(json.dumps([out,blocked],separators=(',',':')))
