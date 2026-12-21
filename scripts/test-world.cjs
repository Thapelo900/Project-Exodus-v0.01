const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
const modules={'@dcl/sdk/math':{Vector3:{create:(x,y,z)=>({x,y,z})}}}
function load(name){
 if(!modules[name]){
  const out=ts.transpileModule(fs.readFileSync('src/shared/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  const exports=modules[name]={}
  Function('require','exports',out)(load,exports)
 }
 return modules[name]
}
const nav=load('./groundNavigation'),config=load('./config'),rows=load('./worldGrid').wallRows
const point=(x,z)=>({x,y:1.3,z})
assert(nav.islandAt(96,112))
assert(config.mutantSurfaceY(point(5,5))<.6)
assert(config.mutantSurfaceY(point(96,112))>.6)
const bridge=config.MUTANT_BRIDGES[0]
assert.equal(config.mutantSurfaceY(point((bridge.a.x+bridge.b.x)/2,(bridge.a.z+bridge.b.z)/2)),2.18)
nav.beginCrowd()
nav.reserveGround(2,point(11,10))
assert(nav.groundStep(1,point(10,10),point(10.4,10)).x<10.4)
nav.beginCrowd()
assert.equal(nav.groundStep(1,point(10,10),point(10.4,10)).x,10.4)
let tested=0
for(let z=10;z<950;z++){
 const row=Buffer.from(rows[z],'hex')
 for(let x=10;x<950;x++){
  if(!(row[x>>3]&(1<<(x&7))))continue
  const start=point(x/2-1,z/2+.25),end=point(x/2+1,z/2+.25)
  if([z-1,z,z+1].some(i=>[x-3,x-2,x-1].some(j=>Buffer.from(rows[i],'hex')[j>>3]&(1<<(j&7)))))continue
  assert.notEqual(nav.groundStep(1,start,end).x,end.x)
  tested++
 }
}
assert(tested>100)
console.log('Checked terrain, water, bridge, crowd and',tested,'wall crossings')

// Verify the merged roots using the Explorer's reflected X axis.
const binary=fs.readFileSync('assets/Models/ExodusWorld.glb')
const glb=JSON.parse(binary.subarray(20,20+binary.readUInt32LE(12)))
const layout=JSON.parse(fs.readFileSync('scripts/exodus-layout.json'))
const terrain=layout.find(o=>o.name==='Island Terrain GLB').transform
assert.equal(glb.scenes[0].nodes.length,layout.length)
for(const id of glb.scenes[0].nodes){
 const node=glb.nodes[id],expected=layout.find(o=>o.name===node.name).transform
 for(const [i,key] of ['x','y','z'].entries()){
  const actual=terrain.position[key]+node.translation[i]*terrain.scale[key]*(i===0?-1:1)
  assert(Math.abs(actual-expected.position[key])<.001,node.name+' '+key)
  assert(Math.abs(node.scale[i]*terrain.scale[key]-expected.scale[key])<.001)
 }
}
const spawn=JSON.parse(fs.readFileSync('scene.json')).spawnPoints.find(p=>p.default)
const base=layout.find(o=>o.name==='Outpost GLB').transform.position
assert(Math.hypot(spawn.position.x-base.x,spawn.position.z-base.z)<10)
assert(config.isInsideOutpost(spawn.position))
console.log('All eight world transforms and Outpost spawn verified')

const pace=load('./pacing')
for(const id of ['solo','server']){
 let pool=150,t=0
 for(;pool>0&&t<30000;t+=100){
  let burst=0
  for(let i=0;i<12;i++)burst+=pace.pacedDamage(id,36,t)
  assert.equal(burst,t===0?8:1)
  pool-=burst
 }
 assert.equal(t-100,14200)
 pace.resetPressure(id)
 assert.equal(pace.pacedDamage(id,30,t),8)
}
for(const {a,b} of config.MUTANT_BRIDGES){
 const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len
 for(const direction of [-1,1]){
  let pos=point((a.x+b.x)/2-direction*ux*(len/2+9.95),(a.z+b.z)/2-direction*uz*(len/2+9.95))
  for(let i=0;i<(len+19.8)/.2;i++){
   assert(config.isOnMutantBridge(pos))
   assert.equal(config.mutantSurfaceY(pos),2.18)
   pos=config.deckMotion(pos,{x:ux*direction,z:uz*direction},.2)
   assert(pos)
  }
 }
 let p=point((a.x+b.x)/2,(a.z+b.z)/2)
 for(let i=0;i<60;i++)p=config.deckMotion(p,{x:uz,z:-ux},.18)
 assert(Math.abs((p.x-a.x)*uz-(p.z-a.z)*ux)<=3.121)
}
const forward={x:0,y:0,z:0,w:1}
assert(config.alignedForCharge(point(0,0),forward,point(0,5)))
assert(!config.alignedForCharge(point(0,0),forward,point(5,0)))
const {EnemyMotion}=load('./enemyMotion'),motion=new EnemyMotion()
for(let i=0;i<12;i++)motion.register(i,true)
assert.equal([...motion.motion.values()].filter(m=>m.eligible).length,4)
console.log('Damage, 14 bridge traversals, rail constraints, King alignment and jump allocation passed')
