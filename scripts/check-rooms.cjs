// node scripts/check-rooms.cjs — no SDK runtime, no asset mutations.
const fs = require('fs')
const ts = require('typescript')
const assert = require('node:assert/strict')
const modules = {}
function load(name) {
  if (!modules[name]) {
    const code = ts.transpileModule(fs.readFileSync('src/shared/' + name + '.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
    }).outputText
    Function('require','exports',code)(load, modules[name] = {})
  }
  return modules[name]
}
const { city } = load('./metroLayout')
const { interiorFor, interiorRay, interiorWallAt } = load('./metroInteriors')
const { boxRange } = load('./metro')
const tested = new Map()
let count=0, floorCount=0, triangleCount=0, bytes=0
const worldMin=[Infinity,Infinity,Infinity], worldMax=[-Infinity,-Infinity,-Infinity]
function readRoom(src) {
  if(tested.has(src))return tested.get(src)
  const file=fs.readFileSync(src)
  bytes+=file.length
  assert.equal(file.toString('ascii',0,4),'glTF')
  assert.equal(file.readUInt32LE(8),file.length)
  const jsonSize=file.readUInt32LE(12)
  const data=JSON.parse(file.toString('utf8',20,20+jsonSize))
  const shapes=[]
  let triangles=0
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity]
  function get(id) {
    const a=data.accessors[id], view=data.bufferViews[a.bufferView]
    const offset=file.byteOffset+28+jsonSize+view.byteOffset
    return a.componentType===5126?new Float32Array(file.buffer,offset,a.count*3):
      new Uint16Array(file.buffer,offset,a.count)
  }
  for(const node of data.nodes) {
    const solid=node.name.endsWith('_collider')
    for(const p of data.meshes[node.mesh].primitives) {
      const a=data.accessors[p.attributes.POSITION]
      for(let i=0;i<3;i++) {
        min[i]=Math.min(min[i],(i===0?-a.max[0]:a.min[i])+node.translation[i])
        max[i]=Math.max(max[i],(i===0?-a.min[0]:a.max[i])+node.translation[i])
      }
      const indices=get(p.indices),vertices=get(p.attributes.POSITION)
      assert.equal(indices.length%3,0)
      triangles+=indices.length/3
      for(const i of indices)assert(i*3<vertices.length)
      if(!solid)continue
      assert.equal(p.material,undefined)
      // Actual DCL basis conversion, read from vertices rather than authored shell metadata.
      for(let j=0;j<indices.length;j+=36) {
        const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
        for(let k=j;k<j+36;k++)for(let ax=0;ax<3;ax++){
          const value=(ax===0?-1:1)*vertices[3*indices[k]+ax]+node.translation[ax]
          lo[ax]=Math.min(lo[ax],value);hi[ax]=Math.max(hi[ax],value)
        }
        const start=node.translation[1]+vertices[3*indices[j]+1]
        const last=node.translation[1]+vertices[3*indices[j+6]+1]
        shapes.push({lo,hi,start,last})
      }
    }
  }
  const model={shapes,min,max,triangles}
  tested.set(src,model)
  return model
}

let pathSamples=0
function walk(model,def,p) {
  function at(x,y,z){
    pathSamples++
    let support=false
    for(const {lo,hi,start,last} of model.shapes){
      if(x<lo[0]-.3||x>hi[0]+.3||z<lo[2]-.3||z>hi[2]+.3)continue
      const slope=last-start
      const bottom=slope?start+slope*(z-lo[2])/(hi[2]-lo[2]):lo[1]
      const top=slope?bottom+.13:hi[1]
      if(Math.abs(y-top)<.08&&x>=lo[0]-.001&&x<=hi[0]+.001&&z>=lo[2]-.001&&z<=hi[2]+.001)support=true
      if(top>y+.11&&bottom<y+2.06/def.yScale) {
        throw Error(JSON.stringify({kind:p.kind,x,y,z,top,bottom,lo,hi}))
      }
    }
    assert(support,JSON.stringify({kind:p.kind,x,y,z}))
  }
  function line(x,y,z,a,b,c){
    const n=Math.ceil(Math.hypot(a-x,b-y,c-z)/.25)
    for(let i=0;i<=n;i++)at(x+(a-x)*i/n,y+(b-y)*i/n,z+(c-z)*i/n)
  }
  if(def.floors===1){line(0,0,-1,0,0,1);return}
  line(1.4,0,-4.78,1.4,0,4.78)
  for(let i=0;i<def.floors;i++) {
    const h=i*3.6
    line(1.4,h,-3.7,1.4,h,3.7)
    line(1.4,h,-3.7,-1.71,h,-3.7)
    if(i===def.floors-1)break
    line(-1.71,h,-3.7,-3.61,h,-3.7)
    line(-3.61,h,-3.7,-3.61,h,-2.65)
    line(-3.61,h,-2.65,-3.61,h+1.8,2.65)
    line(-3.61,h+1.8,2.65,-3.61,h+1.8,3.6)
    line(-3.61,h+1.8,3.6,-1.71,h+1.8,3.6)
    line(-1.71,h+1.8,3.6,-1.71,h+1.8,2.65)
    line(-1.71,h+1.8,2.65,-1.71,h+3.6,-2.65)
    line(-1.71,h+3.6,-2.65,-1.71,h+3.6,-3.7)
  }
}
for(const p of city){
  const def=interiorFor(p)
  if(!def)continue
  count++;floorCount+=def.floors
  const room=readRoom(def.src)
  triangleCount+=room.triangles
  const a=p.yaw*Math.PI/180,s=Math.sin(a),c=Math.cos(a)
  const pt=(x,y,z)=>({x:p.x+c*x+s*z,y:p.y+y*def.yScale,z:p.z-s*x+c*z})
  for(const x of [room.min[0],room.max[0]])for(const y of [room.min[1],room.max[1]])for(const z of [room.min[2],room.max[2]]){
    const t=pt(x,y,z)
    ;[t.x,t.y,t.z].forEach((v,i)=>{worldMin[i]=Math.min(worldMin[i],v);worldMax[i]=Math.max(worldMax[i],v)})
    assert(t.x>0&&t.x<480&&t.z>0&&t.z<480&&t.y>0&&t.y<=p.y+p.h+.001)
  }
  const centre=def.floors===1?0:1.4
  const start=pt(centre,1.5,-6)
  assert.equal(interiorRay(p,start,{x:s,y:0,z:c},12,boxRange),Infinity)
  const door=pt(centre,1.5,def.floors===1?1:4.7)
  assert(!interiorWallAt(p,door.x,door.z))
  assert(Number.isFinite(interiorRay(p,pt(centre,.55,0),{x:c,y:0,z:-s},10,boxRange)))
  walk(room,def,p)
}
console.log({count,floorCount,pathSamples,files:tested.size,triangleCount,bytes,worldMin,worldMax})


