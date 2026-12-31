// Run from scene root: node scripts/test-arena.cjs
const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict')
const modules={'@dcl/sdk/math':{Vector3:{create:(x,y,z)=>({x,y,z})}}}
function load(name){
 if(!modules[name]){
  const src=fs.readFileSync('src/shared/'+name+'.ts','utf8')
  const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  Function('require','exports',out)(load,modules[name]={})
 }
 return modules[name]
}
const {arenaWallAt,arenaRayDistance}=load('./arenaShell')
const nav=load('./groundNavigation')
const {cityRay}=load('./metro')
const {archiveSites,groundLoot,dropSites}=load('./pickupSites')
const bytes=fs.readFileSync('assets/Models/Metro/ArenaVenue.glb')
const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
assert.equal(bytes.length,bytes.readUInt32LE(8))
assert.equal(gltf.nodes[1].name,'ArenaShell_collider')
const positions=gltf.meshes[0].primitives.map(m=>gltf.accessors[m.attributes.POSITION])
const min=[0,1,2].map(i=>Math.min(...positions.map(a=>a.min[i])))
const max=[0,1,2].map(i=>Math.max(...positions.map(a=>a.max[i])))
console.log('Arena mesh bounds',min,max)
assert(min[0]>=-39&&min[1]>=0&&min[2]>=-39&&max[0]<=39&&max[1]<25&&max[2]<=39)
assert(!gltf.animations)
const near=(a,b)=>Math.abs(a-b)<.001
for(let k=0;k<4;k++){
 const s=Math.round(Math.sin(k*Math.PI/2)),c=Math.round(Math.cos(k*Math.PI/2))
 const at=(x,z,y=2)=>({x:240+x*c+z*s,z:80+z*c-x*s,y})
 const axis={x:-s,z:-c,y:0}
 // Four central doors. Approach, split left or right, rejoin in the bowl.
 for(const sign of [-1,1]){
  const lane=sign*3
  const path=[at(0,43),at(0,35),at(lane,35),at(lane,29),at(0,26),at(0,0)]
  for(let i=1;i<path.length;i++){
   for(const r of [-.38,0,.38]){
    const a=path[i-1],b=path[i]
    assert(!nav.crossesWall({...a,x:a.x+c*r,z:a.z-s*r},{...b,x:b.x+c*r,z:b.z-s*r}),'main approach blocked '+k)
   }
  }
  for(let u=0;u<=8;u+=.25){
   const p=at(sign*20,42-u)
   assert(nav.islandAt(p.x,p.z),'road portal outside island '+k)
  }
  for(const offset of [-4,0,4])assert(!nav.crossesWall(at(sign*20+offset,42),at(sign*20+offset,24)),'road blocked')
 }
 assert(near(arenaRayDistance(at(0,41),axis,15),8))
 assert(near(cityRay(at(9,41),axis,15).distance,3.8))
 assert.equal(arenaRayDistance(at(20,41),axis,15),Infinity)
 assert(near(arenaRayDistance(at(20,41,10),axis,15),3.8))
}
const [x,z,a,b]=archiveSites.arena
for(const [u,v] of [...groundLoot,...dropSites,[x,z],[a,b]])assert(!arenaWallAt(u,v),'pickup blocked '+u+','+v)
assert(near(arenaRayDistance({x:240,z:80,y:1},{x:0,y:1,z:0},20),17.505))
assert.equal(arenaRayDistance({x:240,z:80,y:1},{x:0,y:1,z:0},5),Infinity)
console.log('All 12 entrances, 8 alternate pedestrian paths, pickups, wall and roof rays passed')

