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

const t=load('./taxi'),{city}=load('./metroLayout')
for(const [id,route] of t.routes){
 let stuck=0
 for(let d=0;d<t.circuit;d+=.2){
  const p=t.trafficPose(id,d)
  if(!t.drivable(id,p)&&!stuck++)console.log(route.model,'blocked',p)
 }
 assert.equal(stuck,0,route.model+' route blocked')
}
for(const {a,b} of config.MUTANT_BRIDGES){
 const length=Math.hypot(b.x-a.x,b.z-a.z)
 let failed=[]
 for(let d=-3;d<length+3;d+=.5){
  const p={x:a.x+(b.x-a.x)*d/length,z:a.z+(b.z-a.z)*d/length,yaw:-Math.atan2(b.z-a.z,b.x-a.x)*180/Math.PI}
  if(!t.drivable(-1,p))failed.push(d)
 }
 assert.equal(failed.length,0,'Bridge blocked '+a.x)
}
const cars=new Map(),player={playerId:'driver',joined:true,alive:true,petrol:1}
const identity={},stats={},avatar={position:{x:0,y:1.2,z:0}}
let now=10000,step,onMessage,saved=0,idx=0
const team=[player,...['one','two','three','four'].map(playerId=>({playerId,joined:true,alive:true,petrol:0}))]
const sdk={PlayerIdentityData:identity,engine:{
 addEntity:()=>++idx,addSystem:f=>step=f,
 getEntitiesWith:c=>team.map((p,i)=>[100+i,c===stats?p:{address:p.playerId}])
},Transform:{getOrNull:()=>avatar}}
const deps={'@dcl/sdk/ecs':sdk,'@dcl/sdk/network':{syncEntity(){}},
 '../shared/schemas':{PlayerState:Object.assign(stats,{getMutable:e=>team[e-100]}),
 TaxiState:{create:(e,s)=>cars.set(e,s),get:e=>cars.get(e),getMutable:e=>cars.get(e)}},
 '../shared/messages':{room:{onMessage:(k,fn)=>onMessage=fn}},
 '../shared/taxi':t,'../shared/metro':load('./metro'),'../shared/metroLayout':{city}}
const out={}
Function('require','exports','Date',ts.transpile(fs.readFileSync('src/server/taxiServer.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(n=>deps[n],out,{now:()=>now})
let buildingHit,runOver
out.setupTaxiServer(()=>saved++,(id,damage)=>runOver={id,damage},(index,damage)=>buildingHit={index,damage})
assert.equal(cars.size,15)
const car=[...cars.values()].find(c=>c.npc)
const initial=car.x
step(.12)
assert(car.x>initial)
avatar.position.x=car.x;avatar.position.z=car.z
const send=(action,x=car.x,from='driver')=>onMessage({...car,action,x},{from})
send('claim')
assert.equal(car.driver,'driver')
const stopped=car.x
step(.15)
assert.equal(car.x,stopped)
now+=200
send('move')
assert(!car.npc&&car.driving)
const seats=()=>[car.front,car.rearLeft,car.rearRight]
for(const id of ['one','one','two','three','four'])send('ride',car.x,id)
assert.deepEqual(seats(),['one','two','three'])
send('move',car.x+1,'one')
send('claim',car.x,'two')
assert.equal(car.driver,'driver')
assert.equal(car.x,stopped)
send('leave',car.x,'two')
send('ride',car.x,'four')
assert.deepEqual(seats(),['one','four','three'])
team[3].alive=false;step(.4)
assert.deepEqual(seats(),['one','four',''])
assert(team.slice(1).every(p=>p.petrol===0))
console.log('Four-seat cap, independent exits, seat reuse, driver authority and passenger death passed')
send('move',car.x+1,'stranger')
assert.equal(car.x,stopped)
now+=200
send('move',car.x+1)
assert.equal(player.petrol,0)
assert(saved)
send('leave')
assert.deepEqual(seats(),['','',''])
send('claim')
assert.equal(car.driver,'')
player.petrol=200
send('claim')
assert.equal(car.driver,'driver')
now+=200
send('move',car.x+.5)
assert.equal(player.petrol,199.5)
send('leave')
send('claim')
assert.equal(player.petrol,199.5)
console.log('Traffic routes, eight bridge crossings, NPC takeover, ownership, empty tank, refuel and reentry passed')
assert(!Array.from(t.routes.values()).some(r=>r.model==='Interceptor'))
assert.equal(t.vehicleDamage(3),0)
assert(t.vehicleDamage(12)>=200)
assert(t.struckByCar(car,1.2,{x:car.x+.5,y:1.3,z:car.z}))
assert(!t.struckByCar(car,1.2,{x:car.x,y:7,z:car.z}))
assert(!t.struckByCar(car,1.2,{x:car.x,y:1.2,z:car.z+4}))
// Locate an actual open approach to a destructible facade.
let wall
for(const [index,b] of city.entries()){
 if(b.hp!==200||config.isInsideOutpost(b))continue
 const x=b.x-b.w/2-2.46,z=b.z
 if(t.bumperTarget({x,z,yaw:0},false)!==index)continue
 if(t.clearRoute(car.id,{x:x-11,z,yaw:0},{x,z,yaw:0})){wall={x,z,index};break}
}
assert(wall,'no drivable approach')
Object.assign(car,{x:wall.x-11,z:wall.z,yaw:0})
t.setTaxiPose(car.id,car)
for(let i=1;i<=11;i++){
 now+=100;avatar.position.x=car.x;avatar.position.z=car.z;avatar.position.y=city[car.id].y
 send(i===11?'impact':'move',car.x+1)
}
assert.equal(runOver?.id,car.id)
assert.equal(buildingHit?.index,wall.index)
assert(buildingHit.damage>=150)
console.log('Validated impact speed, building collision and ground enemy hit volume passed')

const from={x:0,z:0,yaw:0},to={x:6,z:0,yaw:0}
assert(t.crossedByCar(from,to,1,{x:3,y:1,z:0}))
assert(!t.crossedByCar(from,to,1,{x:3,y:5,z:0}))
assert.equal(t.runOverDamage(t.vehicleDamage(4),{hp:125,variant:'mutant'}),125)
assert.equal(t.runOverDamage(t.vehicleDamage(3),{hp:125,variant:'mutant'}),0)
assert.equal(t.runOverDamage(80,{hp:500,variant:'king-mutant'}),500)

avatar.position.x=car.x;avatar.position.z=car.z
send('ride',car.x,'one')
assert.equal(car.front,'one')
now+=11000
step(.5)
assert.equal(car.driver,'')
assert.deepEqual(seats(),['','',''])
console.log('Driver timeout releases all seats')
