"""Regenerate walkable Metro districts with Blender in background mode.
blender -b -t 4 -P scripts/forge-rooms.py
Model coordinates here are DCL X, elevation Y, depth Z. The exporter mirrors X once.
"""
from pathlib import Path
import bpy, math, random, struct, json, zlib, functools
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
target=root/'assets/Models/Metro/Interiors'
target.mkdir(exist_ok=True)
read=(root/'src/shared/metroLayout.ts').read_text(encoding='utf-8-sig')
layout=json.JSONDecoder().raw_decode(read.split('city=')[1])[0]
bpy.ops.wm.read_factory_settings(use_empty=True)

# Two shared visual materials, weathered concrete and self-lit accents.
# Use an RGB atlas so Explorer renderers need no COLOR_0 multiplication.
def texture(palette):
    def chunk(k,v):
        return struct.pack('>I',len(v))+k+v+struct.pack('>I',zlib.crc32(k+v))
    assert len(palette)<=64
    buf=bytearray()
    for y in range(128):
        buf.append(0)
        for x in range(128):
            index=(y//16)*8+x//16
            rgb=palette[index] if index<len(palette) else (0,0,0)
            grain=((x*13+y*17+x*y)%11)-5
            buf.extend(max(0,min(255,v+grain)) for v in rgb)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',128,128,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(bytes(buf)))+chunk(b'IEND',b'')

def original(kind):
    raw=(target.parent/(kind+'.glb')).read_bytes()
    doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
    return {m['name']:''.join('%02x'%round(255*v**(1/2.2)) for v in m.get('pbrMetallicRoughness',{}).get('baseColorFactor',[1,1,1])[:3]) for m in doc['materials']}

charcoal='282d36'; steel='626e76'; rubble='95877a'; stone='9fa3a0'; white='e2ddcf'; teal='347c85'
rust='984530'; sand='cf995f'; bark='775138'; black='17191d'; window='214855'
red='ff2413'; cyan='0adfff'; amber='ff9a12'; warm='fff2bb'; ember='f74113'
types={
 'Hospital':('HOSPITAL',white,red),
 'Offices':('AXIS HQ',steel,cyan),
 'Spire':('RELAY',charcoal,cyan),
 'Habitat':('RESIDENCES',stone,amber),
 'Mall':('ARCADE MALL',sand,amber),
 'Warehouse':('FREIGHT',rust,amber),
 'Refinery':('REACTOR',steel,red),
 'BeachBar':('TIDE BAR',bark,cyan),
 'Ruin':('ARCHIVES',rubble,amber),
 'Watchtower':('LOOKOUT',steel,red),
 'Camp':('SCAVENGERS',bark,amber),
 'Kiosk':('SUPPLIES',teal,cyan),
}
@functools.lru_cache(None)
def glyphs(name):
    data=bpy.data.curves.new(name,'FONT')
    data.body=name;data.resolution_u=2
    o=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    m=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    vs=[v.co for v in m.vertices]
    lo=[min(v[k] for v in vs) for k in range(2)]
    span=[max(v[k] for v in vs)-lo[k] for k in range(2)]
    return [[tuple((vs[i][k]-lo[k])/span[k]-.5 for k in range(2)) for i in t.vertices] for t in m.loop_triangles]

# One indexed batch per material per reusable floor. Dedicated collider nodes carry no material.
def batch():
    return [dict(v=[],i=[]) for _ in range(3)]
def poly(id,vs,color=steel):
    b=parts[id];base=len(b['v'])
    vs=[Vector((-x,y,z)) for x,y,z in vs]
    n=(vs[1]-vs[0]).cross(vs[2]-vs[0]).normalized()
    c=tuple(bytes.fromhex(color))
    for pt in vs:
        x,y,z=pt
        uv=(z if abs(n.x)>.5 else x,z if abs(n.y)>.5 else y)
        b['v'].append((tuple(pt),tuple(n),c,tuple(a*.39 for a in uv)))
    b['i'].extend([base,base+1,base+2])
    if len(vs)==4:b['i'].extend([base,base+2,base+3])
# Coordinates are centres except for vertical bottom.
def box(c,x,y,z,w,h,d,solid=False,lit=False,slope=0):
    if c is not None or solid:
        v=[(x+i*w*.5,y+j*h+slope*k*d*.5,z+k*d*.5) for k in [-1,1] for j in [0,1] for i in [-1,1]]
        for q in [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]:
            pts=[v[i] for i in q]
            if c is not None:poly(int(lit),pts,c)
            if solid:poly(2,pts)
    if solid:
        if slope:
            for j in range(10):
                dz=d*((j+.5)/10-.5)
                hulls.append([x,y+slope*dz-.09,z+dz,w,h+.18,d/10])
        else:hulls.append([x,y,z,w,h,d])
def sign(text,x,y,z,w,h,side):
    for tri in glyphs(text):
        poly(1,[(x-u*w*side,y+v*h,z) for u,v in tri],warm)
def interior(kind,level):
    label,tone,glow=types[kind]
    e=level==0
    rand=random.Random(kind+str(level))
    if kind=='Kiosk':
        if level==0:
            box(steel,0,-.09,0,2.78,.15,2.18,True)
            for s in [-1,1]:
                box(tone,s*1.32,0,0,.13,3.6,2.17,True)
                box(black,0,2.91,s*1.035,2.64,.67,.1,True)
                sign(label,0,3.22,s*1.095,2.05,.36,s)
                for j in range(3):
                    box(sand,s*1.07,.55+j*.78,0,.33,.07,1.7)
                    for k in range(-2,3):box(teal if k%2 else stone,s*1.08,.62+j*.78,k*.3,.23,.23,.22)
        if level==3:box(steel,0,-.12,0,2.8,.12,2.2,True)
        return
    if level==3:
        box(charcoal,0,-.19,0,9.82,.19,9.82,True)
        for s in [-1,1]:
            box(glow,s*4.925,-.126,0,.026,.06,8.7,lit=True)
        return
    if e:box(stone,0,-.16,0,9.66,.21,9.66,True)
    else:
        box(steel,2.045,-.16,0,5.57,.16,9.66,True)
        box(steel,-2.785,-.16,-3.74,4.09,.16,2.18,True)
        box(amber,-2.75,.001,-2.72,3.89,.018,.063,lit=True)
    # Dual entrances and a clear 2.6 m cross-building corridor. Burnt-out windows.
    for side in [-1,1]:
        X=4.72*side
        box(tone,X,0,0,.24,.89,9.6,True)
        box(steel,X,2.86,0,.24,.74,9.6,True)
        for z in [-4.58,-1.59,1.59,4.58]:
            box(tone,X,.89,z,.25,1.97,.25,True)
        for j,z in enumerate([-3.08,0,3.08]):
            if j and rand.random()>.44:box(window,X,.9,z,.08,1.95,2.74,True)
            else:
                box(charcoal,X,.89,z-.92,.1,.58,.63)
                for k in range(4):
                    h=rand.uniform(.1,.63)
                    box(rust,X,2.87-h,z+k*.32-.58,.065,h,.057)
        Z=side*4.72
        box(steel,0,2.82,Z,9.58,.78,.26,True)
        if e:
            box(black,0,2.85,side*4.88,6.18,.69,.067)
            sign(label,0,3.21,4.93*side,4.86,.43,side)
            for x in [.045,2.755]:
                box(glow,x,0,Z,.125,2.82,.33,True,True)
            if kind=='Hospital':
                for x in [-3.72,3.72]:
                    box(red,x,3.07,side*4.91,.6,.15,.1,lit=True)
                    box(red,x,2.85,side*4.91,.15,.6,.1,lit=True)
        else:
            box(tone,1.4,0,Z,2.86,.98,.24,True)
            box(glow,1.4,2.9,side*4.87,2.72,.077,.09,lit=True)
        for x,w in [(-2.4,4.8),(3.8,2)]:
            box(tone,x,0,Z,w,.98,.22,True)
            box(charcoal,x+w/2-.12,.98,Z,.23,1.84,.23,True)
            box(steel,x-w/2+.11,.98,Z,.22,1.84,.23,True)
            if x>0:
                box(window,x,.98,Z,1.54,1.84,.095,True)
                continue
            # Broken mullions, soot patterns and exposed reinforcement.
            box(charcoal,-3.4,.98,Z,1.51,1.84,.12,True)
            for j in range(7):
                h=rand.uniform(.16,.91)
                box(rand.choice([rust,charcoal]),-2.7+.31*j,.98-h,side*4.84,.19,h,.045)
                if j%2==0:box(rust,-2.7+.31*j,2.82-h,Z,.043,h,.041)
            box(ember,-1.55,.99,Z,1.6,.046,.2,lit=True)
            for j in range(5):
                x=rand.uniform(-2.5,-.38)
                box(rand.choice([charcoal,rubble,rust]),x,.05 if e else .001,side*4.18,rand.uniform(.14,.43),rand.uniform(.06,.25),rand.uniform(.16,.4)) if side>0 and e else None
        box(glow,X,3.11,0,.3,.08,8.76,lit=True)
    for z in [-2.,2.]:
        box(charcoal,1.4,3.29,z,2.3,.074,.4)
        box(warm if z<0 else glow,1.4,3.26,z,2.02,.035,.145,lit=True)
    # An accessible dogleg. The invisible flight is a single continuous inclined box.
    if level!=2:
        for j,side in enumerate([1,-1]):
            x=-3.61+1.9*j
            for step in range(10):
                y=.18*step+j*1.8
                z=side*(-2.65+.53*(step+.5))
                box(steel,x,y-.06,z,1.88,.24,.53)
                box(amber,x,y+.18,z-side*.23,1.82,.008,.043,lit=True)
            box(None,x,j*1.8+.77,0,1.9,.13,5.30,True,slope=side*1.8/5.3)
            box(steel,x,j*1.8+.7,0,1.89,.12,5.3,slope=side*1.8/5.3)
        box(steel,-2.66,1.64,3.61,3.82,.16,1.92,True)
        box(charcoal,-2.66,0,0,.1,3.55,5.25,True)
        box(amber,-2.66,3.55,0,.11,.03,5.25,lit=True)
    # Guard the open stairwell without closing the lower landing.
    box(steel,-.757,.0,.94,.12,.88,7.16,True)
    box(glow,-.757,.88,.94,.15,.059,7.16,lit=True)
    if level==2:
        box(steel,-3.61,0,-2.65,1.89,.89,.13,True)
        box(glow,-3.61,.89,-2.65,1.89,.045,.145,lit=True)
    furnish(kind,glow,e)
def furnish(kind,glow,ground):
    def desk(x,z):
        box(steel,x,.84,z,.84,.08,1.61)
        box(charcoal,x,.04,z+.52,.7,.8,.48)
        box(steel,x,.04,z-.62,.62,.8,.085)
        box(charcoal,x,.92,z,.09,.4,.09)
        box(black,x,1.17,z,.14,.62,1.05)
        box(glow,x-.078,1.23,z,.025,.49,.96,lit=True)
        box(black,x-.24,.92,z,.23,.04,.71)
        box(teal,x-.84,.43,z,.56,.14,.61)
        box(charcoal,x-.84,.04,z,.13,.4,.13)
        box(teal,x-1.1,.5,z,.08,.68,.57)
        box(None,x,.0,z,.84,.93,1.62,True)
    def rack(x,z):
        box(charcoal,x,.04,z,.97,2.16,1.9,True)
        for j in range(7):
            box(steel,x-.5,.16+j*.278,z,.064,.195,1.71)
            box(glow if j%3 else red,x-.54,.23+j*.278,z-.64,.047,.057,.25,lit=True)
    def crates(x,z):
        for y in [0,1]:
            box(bark if not y else rust,x,.05+y*.82,z,1.21,.8,1.36,True)
            for delta in [-.44,.44]:
                box(charcoal,x,.05+y*.82,z+delta,1.244,.8,.085)
            box(sand,x-.612,.54+y*.82,z,.025,.17,.4)
    if kind in ['Hospital','Habitat','Camp']:
        bed=white if kind=='Hospital' else sand
        for z in [-2.15,1.96]:
            box(steel,3.72,.21,z,1.35,.23,2.39)
            box(bed,3.72,.44,z,1.3,.27,2.22)
            box(white,3.72,.71,z-.86,.82,.13,.41)
            box(teal if kind=='Hospital' else rust,3.72,.71,z+.38,1.32,.1,1.41)
            for k in [-1,1]:box(charcoal,3.72,.04,z+k*1.13,1.31,.42,.09)
            box(None,3.72,.04,z,1.35,.76,2.38,True)
            if kind=='Hospital':
                box(steel,2.91,0,z-.77,.07,2.1,.07)
                box(cyan,2.91,1.69,z-.82,.14,.33,.16,lit=True)
                box(black,4.45,1.3,z,.11,.54,.77)
                for i in range(4):box(cyan,4.39,1.44+i*.06,z,.025,.02,.28+i*.06,lit=True)
        if kind=='Hospital':rack(4,0)
        elif kind=='Camp':crates(3.68,0)
        else:
            box(bark,3.95,.04,0,.98,1.88,1.28,True)
            for sign in [-1,1]:box(sand,3.43,.8,sign*.12,.06,.28,.05)
    elif kind in ['Offices','Watchtower','Spire']:
        desk(3.95,-2.55)
        if kind=='Offices':desk(3.95,2.5)
        else:rack(3.99,2.41)
        rack(3.99,0)
    elif kind in ['Warehouse','Refinery','Ruin']:
        for z in (-2.52,0,2.52):
            if kind=='Warehouse':crates(3.72,z)
            elif kind=='Refinery':
                box(steel,3.74,0,z,1.33,2.02,1.55,True)
                box(charcoal,3.74,2.02,z,.54,1.38,.56)
                for y in [.27,1.76]:box(amber,3.74,y,z,1.4,.09,1.61,lit=True)
                box(black,3.04,.84,z,.13,.65,1.12)
                for i in [-1,0,1]:box(red if i else amber,2.97,1.26,z+i*.28,.04,.09,.13,lit=True)
            else:
                box(bark,4.34,0,z,.4,2.27,2.07,True)
                for y in range(3):
                    box(sand,4,.12+y*.67,z,.54,.07,1.99)
                    for k in range(5):box([teal,white,rust][k%3],4,.19+y*.67,z+k*.33-.81,.38,.21+.073*k,.26)
    elif kind in ['Mall','BeachBar']:
        box(bark,3.55,.04,0,.8,1.08,4.38,True)
        box(white,3.55,1.12,0,.94,.08,4.58)
        box(glow,3.124,.97,0,.08,.03,4.4,lit=True)
        for j in range(8):
            z=j*.51-1.81
            box(teal if j%2 else rust,3.66,1.2,z,.24,.28,.27)
            if kind=='BeachBar':box(sand,3.66,1.48,z,.1,.13,.1)
        for z in [-3.46,3.46]:
            if kind=='Mall':crates(3.7,z)
            else:
                box(steel,3.61,0,z,.2,.69,.2)
                box(bark,3.61,.69,z,.86,.12,.86,True)

def build(kind,level):
    global parts,hulls
    parts=batch();hulls=[]
    interior(kind,level)
    return parts,[[round(v,4) for v in b] for b in hulls]

def emit(kind,floors,choices):
    # Single mesh instance per unique storey, no animation, physics meshes unmaterialed.
    d={'asset':{'version':'2.0','generator':'Exodus / Blender storey kit'},'scenes':[{'nodes':[]}],'scene':0,
       'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],
       'materials':[{'name':'Pitted enamel','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':.16,'roughnessFactor':.75}},
                    {'name':'Emergency lamps','pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.25},'emissiveFactor':[.065,.04,.01],'doubleSided':True,'extensions':{'KHR_materials_unlit':{}}}],
       'extensionsUsed':['KHR_materials_unlit'],'textures':[{'source':0}]}
    payload=bytearray()
    def view(raw):
        payload.extend(b'\0'*(-len(payload)%4))
        d['bufferViews'].append(dict(buffer=0,byteOffset=len(payload),byteLength=len(raw)))
        payload.extend(raw)
        return len(d['bufferViews'])-1
    palette=sorted({v[2] for parts,_ in choices for part in parts[:2] for v in part['v']})
    d['materials'][0]['emissiveTexture']={'index':0}
    d['materials'][0]['emissiveFactor']=[.22,.22,.22]
    d['materials'][1]['pbrMetallicRoughness']['baseColorTexture']={'index':0}
    d['materials'][1].update(emissiveTexture={'index':0},emissiveFactor=[.65,.65,.65])
    d['images']=[{'bufferView':view(texture(palette)),'mimeType':'image/png'}]
    def accessor(data,n,fmt,ct,bounds=False):
        if fmt=='f':
            import array
            raw=array.array('f',(f for row in data for f in row)).tobytes()
        elif fmt=='H':
            import array
            raw=array.array('H',data).tobytes()
        else:
            raw=bytes(k for row in data for k in (*row,255))
        a=dict(bufferView=view(raw),componentType=ct,count=len(data),type='SCALAR' if n==1 else 'VEC'+str(n))
        if bounds:
            a['min']=list(map(min,zip(*data)));a['max']=list(map(max,zip(*data)))
        if fmt=='B':a['normalized']=True
        d['accessors'].append(a)
        return len(d['accessors'])-1
    cache={}
    for i in range(floors+1):
        layer=3 if i==floors else 0 if i==0 else 2 if i==floors-1 else 1
        for col in (False,True):
            name='%s_%02d'%(kind,i)+('_collider' if col else '')
            if (layer,col) not in cache:
                prim=[]
                for typeid,b in enumerate(choices[layer][0]):
                    if (typeid==2)!=col or not b['i']:continue
                    assert len(b['v'])<65535
                    vertices,normals,colors,uv=zip(*b['v'])
                    attrs=dict(POSITION=accessor(vertices,3,'f',5126,True))
                    piece=dict(attributes=attrs,indices=accessor(b['i'],1,'H',5123))
                    if not col:
                        mapped=[]
                        for color,(u,v) in zip(colors,uv):
                            slot=palette.index(color)
                            mapped.append(((slot%8+.5+.32*math.sin(u))/8,(slot//8+.5+.32*math.sin(v))/8))
                        attrs.update(NORMAL=accessor(normals,3,'f',5126),TEXCOORD_0=accessor(mapped,2,'f',5126))
                        piece['material']=typeid
                    prim.append(piece)
                assert prim
                cache[layer,col]=len(d['meshes'])
                d['meshes'].append(dict(name=name,primitives=prim))
            d['scenes'][0]['nodes'].append(len(d['nodes']))
            d['nodes'].append(dict(name=name,mesh=cache[layer,col],translation=[0,round(i*3.6,2),0]))
    payload.extend(b'\0'*(-len(payload)%4))
    d['buffers']=[dict(byteLength=len(payload))]
    js=json.dumps(d,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    data=struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(payload),len(js),b'JSON')+js+struct.pack('<I4s',len(payload),b'BIN\0')+payload
    (target/f'{kind}-{floors}.glb').write_bytes(data)
    return len(data)

shells={}
for kind in types:
    old=original(kind)
    label,tone,accent=types[kind]
    paints={'Hospital':'Ivory enamel','Mall':'Patina','Offices':'Galvanised','Habitat':'concrete','Spire':'basalt','Refinery':'rust','Ruin':'concrete','Warehouse':'rust','Camp':'wood','BeachBar':'oak','Watchtower':'iron','Kiosk':'Patina'}
    accents={'Hospital':'Vermilion','Mall':'Amber','Offices':'Cyan','Habitat':'sodium','Spire':'argon','Refinery':'sodium','Warehouse':'paint','Camp':'neon','BeachBar':'sea','Watchtower':'signal','Kiosk':'Amber'}
    types[kind]=(label,old.get(paints[kind],tone),old.get(accents.get(kind),accent))
    window=old.get('Insulated glazing',old.get('smoked windows',old.get('glass','214855')))
    choices=[build(kind,i) for i in range(4)]
    models=sorted({1 if kind=='Kiosk' else max(2,math.floor(p['h']/3.6+.5)) for p in layout if p['kind']==kind})
    print(kind,models,sum(emit(kind,n,choices) for n in models),flush=True)
    shells[kind]=[c[1] for c in choices]
(root/'src/shared/metroShells.ts').write_text('// Generated by scripts/forge-rooms.py. [x, bottom, z, width, height, depth] local metres.\nexport const storeys:Record<string,number[][][]>='+json.dumps(shells,separators=(',',':'))+'\n',encoding='utf-8')

