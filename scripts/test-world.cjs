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
for(let i=0;i<36;i++){
 const x=Math.cos(i*Math.PI/36)*4.4,z=Math.sin(i*Math.PI/36)*4.4
 const a=point(96-x,112-z),b=point(96+x,112+z)
 assert(!nav.crossesWall(a,b)&&!nav.crossesWall(a,b,true),'blocked Outpost atrium')
}
console.log('36 clear paths across Outpost atrium')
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
for(let z=145;z<300;z++){
 const row=Buffer.from(rows[z],'hex')
 for(let x=116;x<269;x++){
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
  let pos=point((a.x+b.x)/2-direction*ux*(len/2-.05),(a.z+b.z)/2-direction*uz*(len/2-.05))
  for(let i=0;i<(len-.1)/.2;i++){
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
console.log('Damage, 16 bridge traversals, rail constraints, King alignment and jump allocation passed')

assert.equal(spawn.position.x,96)
assert.equal(spawn.position.z,112)
assert.equal(spawn.cameraTarget.z,108.5)
assert.equal(spawn.cameraTarget.x,spawn.position.x)
assert(!nav.crossesWall(spawn.position,spawn.cameraTarget))
assert(nav.surfaceCm(spawn.position.x,spawn.position.z)>0)
assert(config.mutantSurfaceY(point(111,296))>=1.44)
for(let i=0;i<config.COMBAT_LAND_ZONES.length;i++){
 let min=Infinity,max=0
 for(let a=-20;a<=20;a++)for(let b=-20;b<=20;b++){
  const p=config.mutantSpawnPoint(i,a/20,b/20)
  assert(p.y>.63,JSON.stringify(p))
  assert(p.y>=nav.surfaceCm(p.x,p.z)/100)
  min=Math.min(min,p.y);max=Math.max(max,p.y)
 }
 console.log(config.COMBAT_LAND_ZONES[i].name,min,max)
}
for(const n of glb.nodes.filter(n=>n.name?.startsWith('CENTER_Pine2_'))){
 const p=glb.meshes[n.mesh].primitives[0]
 assert.equal(glb.accessors[p.indices].count,25*(n.name.endsWith('Trunk')?96:42))
}
assert.equal(parseInt(rows[266].slice(68,70),16)&1,0)
const {slamHits,SLAM_MS,droneInterval}=load('./enemyMotion')
modules['@dcl/sdk/math'].Vector3.clone=p=>({...p})
const kingMotion=new EnemyMotion()
for(let i=0;i<3;i++)kingMotion.register(i,true)
nav.beginCrowd()
let landed=0,warning,pose
let now=Date.now()+5000
outer:for(let z=190;z<245;z++)for(let x=210;x<255;x++){
 const a=point(x,z),b=point(x+10,z)
 if(!nav.islandAt(x,z)||!nav.islandAt(b.x,z)||nav.crossesWall(a,point(x+14,z)))continue
 now+=501
 pose={position:a}
 if(kingMotion.leap(2,pose,b,now,()=>{},()=>landed++,to=>warning={...to}))break outer
}
assert(warning)
const center={...warning}
kingMotion.leap(2,pose,point(0,0),now+SLAM_MS/2,()=>{},()=>landed++,to=>assert.deepEqual(to,center))
assert(pose.position.y>4&&landed===0)
kingMotion.leap(2,pose,undefined,now+SLAM_MS,()=>{},()=>landed++,()=>{})
assert.equal(landed,1)
assert.deepEqual(pose.position,center)
assert(slamHits(center,point(center.x+2.99,center.z)))
assert(!slamHits(center,point(center.x+3.01,center.z)))
assert(!slamHits(center,{...center,y:center.y+4}))
for(let i=0;i<250;i++){
 assert(droneInterval('attack-drone',i)>=1350)
 assert(droneInterval('scout-drone',i)>droneInterval('attack-drone',i))
 assert(droneInterval('support-drone',i)>droneInterval('scout-drone',i))
}
let steps=0
const {city}=load('./metroLayout'),metro=load('./metro')
for(const [index,p] of city.entries()){
 if(!p.hp)continue
 const start=point(p.x-1.4,p.z),end=point(p.x,p.z)
 if(p.kind==='Cargo'&&nav.groundStep(5,start,end,false,true).x===p.x)steps++
 const interior=load('./metroInteriors').interiorFor(p)
 if(interior){
  const a=p.yaw*Math.PI/180,s=Math.sin(a),c=Math.cos(a)
  const at=(x,z)=>({x:p.x+c*x+s*z,y:p.y+1,z:p.z-s*x+c*z})
  const x=interior.floors===1?0:1.4
  const depth=interior.floors===1?1.2:5.1
  const axis={x:s,y:0,z:c}
  const outside=interior.floors===1?1.47:5.15
  assert([at(x,-outside),at(x,outside)].some(q=>{
   const ground=Math.max(nav.surfaceCm(q.x,q.z)/100,metro.pavementHeight(q.x,q.z))
   return !metro.cityAt(q.x,q.z)&&Math.abs(ground-p.y-.05*interior.yScale)<.35
  }),p.kind+' accessible ground approach')
  const through=at(x,-depth)
  assert(!nav.crossesWall(through,at(x,depth)),p.kind+' doorway')
  assert.notEqual(metro.cityRay(through,axis,2*depth).index,index)
  const from=at(interior.floors===1?1.49:5.1,0)
  const direction={x:-c,y:0,z:s}
  const inside=at(interior.floors===1?.75:4.15,0)
  assert(nav.crossesWall(from,inside),p.kind+' wall')
  const aim={...from,y:p.y+.55}
  assert.equal(metro.cityRay(aim,direction,1).index,index)
  metro.demolished.add(index)
  assert(!nav.crossesWall(from,inside))
  assert.notEqual(metro.cityRay(aim,direction,1).index,index)
  metro.demolished.delete(index)
 }else if(p.hp===200){
  assert(nav.crossesWall(start,end))
  assert.equal(metro.cityRay({x:p.x,y:p.y+1,z:p.z-5.1},{x:0,y:0,z:1},2).index,index)
  metro.demolished.add(index)
  assert(!nav.crossesWall(start,end))
  metro.demolished.delete(index)
 }
}
assert(steps>0)
const tiles=load('./roadLevels').roadLevels
const remaining=new Map(tiles.map(t=>[t[0]+512*t[1],t]))
let networks=0
while(remaining.size){
 const group=new Set([remaining.values().next().value])
 for(const [x,z,mask] of group){
  const k=x+512*z
  remaining.delete(k)
  for(const [i,delta] of [10,5120,-10,-5120].entries()){
   const other=remaining.get(k+delta)
   if(!other)continue
   assert(mask&(1<<i))
   assert(other[2]&(1<<((i+2)%4)))
   group.add(other)
  }
 }
 assert(group.size>=10)
 networks++
}
assert.equal(networks,8)
assert(fs.existsSync('assets/Models/Metro/Network.glb'))
assert(fs.existsSync('assets/Models/Metro/TeleportHouse.glb'))
console.log(tiles.length,'tiles in',networks,'connected island road networks')

for(const [index,{a,b}] of config.MUTANT_BRIDGES.entries()){
 const l=Math.hypot(b.x-a.x,b.z-a.z),u=(b.x-a.x)/l,v=(b.z-a.z)/l
 for(const p of city){
  if(!p.hp&&!['Standard','Pine','Canopy','Range','Street','Junction'].includes(p.kind))continue
  const along=(p.x-a.x)*u+(p.z-a.z)*v,side=(p.x-a.x)*v-(p.z-a.z)*u
  assert(Math.abs(along-l/2)>=l/2+11+(Math.abs(u)*p.w+Math.abs(v)*p.d)/2||Math.abs(side)>=4.9+(Math.abs(v)*p.w+Math.abs(u)*p.d)/2,'blocked approach '+p.kind+' '+p.x+','+p.z)
 }
 for(const sign of [-1,1]){
  const p=sign===1?b:a
  const run=config.bridgeSlopeLength(index,sign),heights=[]
  assert(run<=9,'slope encroaches on road setback')
  for(let d=run;d<=run+.5;d+=.25)for(let r=-3.4;r<=3.41;r+=.2){
   heights.push(nav.surfaceCm(p.x+sign*u*d+v*r,p.z+sign*v*d-u*r))
  }
  assert(Math.min(...heights)>95&&Math.max(...heights)-Math.min(...heights)<14,'uneven landing '+JSON.stringify(p))
 }
}
for(const p of city)if(p.kind!=='Crossing')assert(fs.existsSync('assets/Models/Metro/'+p.kind+'.glb'),p.kind)
for(const p of city.filter(p=>p.kind==='Crossing'||p.kind==='Pier')){
 assert(nav.islandAt(p.x,p.z))
 assert(nav.surfaceCm(p.x,p.z)>=110)
 for(const q of city)if(q.hp)assert(Math.abs(p.x-q.x)>=(p.w+q.w)/2||Math.abs(p.z-q.z)>=(p.d+q.d)/2,'blocked '+p.kind+' '+q.kind)
}
for(const p of city.filter(p=>['Street','Junction'].includes(p.kind))){
 for(const q of city)if(q.hp===200||['Pine','Canopy','Palm'].includes(q.kind))assert(Math.abs(p.x-q.x)>=(p.w+q.w)/2||Math.abs(p.z-q.z)>=(p.d+q.d)/2,'street blocked by '+q.kind+' '+q.x+','+q.z)
}
assert.equal(city.filter(p=>p.kind==='Standard').length,9)
console.log('Checked both landings of every bridge and island flag count')
console.log('Checked',city.length,'metro placements and destructible tower collision')
console.log('Locked landing, slam radius, drone cooldowns and',steps,'low obstacle approaches passed')

assert(config.protectedApproach(point(155,154)))
assert(!config.protectedApproach(point(175,171)))
const plan=load('./construction').blueprint
assert.equal(plan('wall',120,380,90,0).position.x,122)
assert.equal(plan('platform',120,380,0,1).deck,4.7)
console.log('Bridge protection and base grid passed')
const {roomLoot,withinPickupFloor}=load('./roomLoot')
const zone=config.OUTPOST_ZONE
const accessible=roomLoot.filter(p=>Math.abs(p.x-zone.centerX)>zone.halfWidth||Math.abs(p.z-zone.centerZ)>zone.halfDepth)
console.log('Indoor pickups',accessible.length,'buildings',new Set(accessible.map(p=>p.building)).size,'excluded',roomLoot.length-accessible.length)
for(const p of accessible){
 assert(!nav.crossesWall(p,p),JSON.stringify(p))
 assert(withinPickupFloor('room-test',{...p,y:p.y+.8},p))
 assert(!withinPickupFloor('room-test',{...p,y:p.y-2.5},p))
 assert(!withinPickupFloor('room-test',{...p,y:p.y+3},p))
 assert(!withinPickupFloor('room-test',{...p,x:p.x+2},p))
}
const {supplySpawns,reservePacks}=load('./roomLoot')
const {newGuns}=load('./arsenal')
assert.equal(new Set(supplySpawns.map(p=>p.building+'-'+p.floor)).size,supplySpawns.length)
for(const p of supplySpawns)assert(!nav.crossesWall(p,p),JSON.stringify(p))
for(const gun of [...Object.keys(newGuns),...Object.keys(config.WEAPONS)]){
 const ammo=({'pulse-rifle':'rifle','rail-pistol':'pistol',scattergun:'shotgun'})[gun]||gun
 for(const indoor of [false,true]){
  const pool=supplySpawns.filter(p=>(p.building>=0)===indoor)
  assert(pool.some(p=>p.kind==='gun-'+gun),gun)
  assert(pool.some(p=>p.kind==='ammo-'+ammo),ammo)
  if(gun in newGuns)assert(reservePacks['ammo-'+ammo]>0)
 }
}
assert(!supplySpawns.some(p=>p.building===-2))
const outdoors=supplySpawns.filter(p=>p.building<0)
assert.equal(outdoors.filter(p=>p.kind==='petrol').length,14)
for(const p of outdoors){
 assert(!config.isInsideOutpost(p)&&!config.isOnMutantBridge(p))
 for(const q of outdoors)if(p!==q)assert(Math.hypot(p.x-q.x,p.z-q.z)>2.5)
}
console.log('Checked all 8 indoor and outdoor guns, unique pickup IDs, matching ammo and 14 petrol caches',supplySpawns.length)
