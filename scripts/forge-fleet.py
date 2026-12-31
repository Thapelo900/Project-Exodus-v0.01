"""Build the Exodus fleet. Uses the cab's chassis, wheel geometry and identical driver door hinge."""
from pathlib import Path
import bpy, math, json, struct
from mathutils import Vector, Matrix
out=Path(__file__).resolve().parents[1]/'assets/Models/Metro'
source=Path(__file__).with_name('forge-cab.py').read_text(encoding='utf-8-sig')
# Share the existing cab's mesh utilities, tread and mechanical door animation.
def slice_cab(first,stop):
    return compile(source[source.index(first):source.index(stop,source.index(first))],'forge-cab.py','exec')
tools=slice_cab('def material(', 'block(0,0,.36')
wheels=slice_cab('for s in [-1,1]:\n for x in [-1.42', ' for front in [True,False]:')
finish=slice_cab('def join(', 'bpy.ops.export_scene.gltf(')

for kind in ['Rover','Courier']:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 exec(tools,globals())
 police=kind=='Interceptor'
 rover=kind=='Rover'
 van=kind=='Courier'
 gold=material(kind+' enamel',{'Interceptor':(.013,.031,.059),'Rover':(.122,.18,.105),'Courier':(.79,.115,.012)}[kind],.32,.35,.22)
 blue=material('Ion LED',(.012,.21,1),.18,0,3.1)
 accent=blue if police else amber if rover else light
 # Simplified underlying frame between the two wheel pairs.
 block(0,0,.36,4.17,1.45,.24,ink,b=.075)
 block(0,0,.55,4.32,1.52,.39,gold,b=.095)
 block(1.47,0,.677,1.45,1.77,.407,gold,b=.125,angle=-.048)
 block(-1.62,0,.69,1.12,1.77,.49,gold,b=.10)
 block(-.15,0,.806,2.38,1.58,.077,ink,b=.03)
 exec(wheels,globals())
 height=1.37 if police else 1.64
 rear=-.94 if police else -2.08
 front=.57 if police else .66
 block((front+rear)/2,0,height+.03,front-rear+.04,1.47,.092,gold,b=.043)
 panel([(1.033,-.796,.88),(1.033,.796,.88),(front,.697,height),(front,-.697,height)],glass)
 if police:
  panel([(-1.398,-.796,.88),(-1.398,.796,.88),(rear,.687,height),(rear,-.687,height)],glass)
  block(-1.84,0,.985,.28,1.67,.057,ink,b=.02)
  for y in [-.54,.54]:block(-1.84,y,.926,.07,.033,.108,steel)
  block(-.19,0,1.465,.24,1.26,.05,ink)
  for j in range(8):block(-.19,(j-3.5)*.153,1.53,.196,.144,.079,blue if j<4 else red,b=.016)
 elif rover:
  block(-2.055,0,1.232,.127,1.56,.728,gold,b=.044)
  block(-2.126,0,1.32,.018,1.34,.399,glass)
  for y in [-.69,.69]:block(-.68,y,1.762,2.62,.05,.09,ink,b=.019)
  for x in [-1.78,-1.02,-.32,.34]:block(x,0,1.8,.054,1.4,.054,steel)
  block(-.946,0,1.878,1.31,1.22,.133,ink,b=.04)
  for j in range(6):block(.499,(j-2.5)*.203,1.805,.107,.16,.11,light,b=.022)
 else:
  block(-1.134,0,1.433,1.965,1.757,1.343,ivory,b=.079)
  block(-.395,0,1.785,.483,1.729,.455,gold,b=.064)
  for s in [-1,1]:
   block(-2.129,s*.414,1.445,.042,.792,1.178,steel,b=.019)
   block(-2.156,s*.414,1.447,.018,.715,1.104,ivory)
   block(-2.174,s*.094,1.164,.022,.044,.236,ink)
   block(-2.177,s*.746,1.979,.01,.083,.064,red)
 for s in [-1,1]:
  g=door if s==1 else body
  panel([(1.033,s*.808,.85),(front,s*.702,height+.04),(front-.075,s*.709,height+.02),(.933,s*.825,.86)],gold)
  block(.414,s*.839,.578,.982,.108,.604,ivory if police else gold,g,.026)
  block(.096,s*.904,.706,.154,.025,.033,steel,g,.009)
  panel([(-.08,s*.838,.879),(.956,s*.812,.879),(front-.04,s*.71,height-.02),(-.08,s*.71,height-.02)],glass,g)
  block(.796,s*.909,.966,.189,.095,.093,ink,g,.027)
  block(.414,s*.902,.818,.976,.014,.046,accent,g)
  label('POLICE' if police else 'R-04' if rover else 'EX  24',.414,s*.907,.549,.16,ink if police else ivory,s,g)
  block(-.581,s*.839,.578,.982,.108,.604,ivory if police else gold,b=.026)
  block(-.581,s*.902,.818,.98,.014,.046,accent)
  if not van:
   end=-1.3 if police else -1.963
   panel([(end,s*.825,.879),(-.135,s*.833,.879),(-.135,s*.706,height-.02),(rear+.04,s*.705,height-.02)],glass)
   block(-.893,s*.904,.706,.154,.025,.033,steel,b=.009)
   if police:
    label('E  17',-.581,s*.908,.534,.134,ink,s)
    panel([(-1.398,s*.808,.85),(rear,s*.69,1.408),(rear+.088,s*.694,1.39),(-1.298,s*.825,.86)],gold)
   else:
    for x in [-1.134,-1.992]:
     block(x,s*.766,1.24,.118,.148,.8,ink).rotation_euler.x=-s*.147
    for j in range(4):
     block(-.81+j*.164,s*.896,.523,.101,.016,.243,ink,angle=.29)
    block(-1.538,s*.854,1.045,.72,.069,.114,steel)
    block(.048,s*.899,.319,2.334,.079,.129,ink,b=.024)
  else:
   block(-1.134,s*.884,1.163,1.881,.021,.514,gold)
   label('COURIER',-1.134,s*.903,1.18,.255,ivory,s)
   for j in range(6):block(-1.916+j*.306,s*.884,1.727,.187,.024,.385,steel,b=.01)
  block(-.11,s*.763,(height+.878)/2,.066,.065,height-.84,ink).rotation_euler.x=-s*.112/(height-.84)
  for x in [-.62,.25]:
   block(x,s*.402,.677,.395,.49,.764,ink,b=.078)
   block(x-.09,s*.402,1.116,.146,.31,.2,ink,b=.044)
  block(2.146,s*.59,.735,.066,.448,.133,light,b=.025)
  block(-2.165,s*.592,.755,.047,.483,.122,red,b=.018)
  block(-2.167,s*.592,.608,.041,.32,.041,amber)
  block(2.167,s*.632,.456,.03,.202,.047,amber)
  if rover or police:block(2.154,s*.388,.547,.071,.062,.635,ink,b=.012)
 block(2.159,0,.608,.054,.814,.354,ink,b=.018)
 for h in [.51,.57,.63,.69,.75]:block(2.192,0,h,.01,.788,.011,steel)
 if police:
  for s in [-1,1]:
   block(2.196,s*.24,.64,.011,.207,.082,blue if s==1 else red)
 for s in [-1,1]:
  block(2.108*s,0,.31,.168,1.74,.168,ink,b=.041)
  block(2.195*s,0,.365,.01,.357,.106,ivory)
 exec(finish,globals())
 cab.name=kind
 path=out/(kind+'.glb')
 bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_animation_mode='ACTIONS')
 import runpy; runpy.run_path(str(Path(__file__).with_name('close_doors.py')))['seal'](path)
 raw=path.read_bytes()
 data=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
 assert [a['name'] for a in data['animations']]==['Door','Closed']
 assert len(data['meshes'])==2
 extents=[max((obj.matrix_world@v.co)[i] for obj in [cab,driver] for v in obj.data.vertices)-min((obj.matrix_world@v.co)[i] for obj in [cab,driver] for v in obj.data.vertices) for i in range(3)]
 triangles=sum(data['accessors'][p['indices']]['count']//3 for m in data['meshes'] for p in m['primitives'])
 print('Fleet result',kind,extents,triangles,len(raw),flush=True)
