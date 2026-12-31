// Run with node scripts/test-taxi-drive.cjs. Explorer and network timing are simulated.
// Use the real input loop, boarding flow, virtual camera and on-foot camera systems.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
function component(){
 const values=new Map()
 const create=(id,v)=>values.set(id,v)
 return {values,create,createOrReplace:create,deleteFrom:id=>values.delete(id),has:id=>values.has(id),
   get:id=>values.get(id),getMutable:id=>values.get(id),getMutableOrNull:id=>values.get(id),getOrNull:id=>values.get(id)}
}
async function test(label,crash=false){
 const localSolo=label==='Solo'
 const selectedMode=label==='PvP'?'pvp':'coop-bots'
 let opened,cleared
 let blocked=false,inside=false,dead=false
 const systems=[],city=[{x:20,y:1,z:30,yaw:0}],state={id:0,driver:'',...city[0]}
 let entity=10,click,time=0,waiting,recoveries=0,cameraResets=0,moves=0,lastMove=0,maxGap=0
 const engine={PlayerEntity:1,CameraEntity:2,addEntity:()=>entity++,removeEntity:id=>Transform.deleteFrom(id),
   getEntitiesWith:()=>[[4,state]],addSystem:fn=>systems.push(fn)}
 const Transform=component(),MainCamera=component(),CameraModeArea=component(),GltfContainer=component()
 const InputModifier={...component(),Mode:{Standard:m=>m}}
 const pointer={screenDelta:{x:0,y:0}}
 const ecs={PrimaryPointerInfo:{getOrNull:()=>pointer},engine,Transform,MainCamera,CameraModeArea,InputModifier,GltfContainer,
   Animator:component(),VirtualCamera:component(),CameraMode:component(),PointerLock:component(),
   CameraType:{CT_FIRST_PERSON:0,CT_THIRD_PERSON:1},AvatarModifierArea:component(),AvatarModifierType:{AMT_HIDE_AVATARS:1},
   MeshCollider:{setBox(){}},ColliderLayer:{CL_POINTER:2,CL_PHYSICS:1},InputAction:{},PointerEventType:{},
   inputSystem:{isTriggered:()=>false,isPressed:()=>false},pointerEventsSystem:{onPointerDown:(_,fn)=>click=fn}}
 const create=(x,y,z)=>({x,y,z})
 const Vector3={create,distance:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),
   subtract:(a,b)=>create(a.x-b.x,a.y-b.y,a.z-b.z),normalize:p=>p,lerp:(a,b,t)=>b}
 const feet=Transform.values
 Transform.create(1,{position:create(20,1.07,31.91)})
 Transform.create(3,{position:{...city[0]}})
 MainCamera.create(2,{virtualCameraEntity:8})
 GltfContainer.create(3,{})
 function movePlayerTo({newRelativePosition:point,duration}){
   if(duration===.32&&crash&&!localSolo)assert(time-cleared>=.97)
   if(duration!==0){
     feet.get(1).position=point
     return Promise.resolve({success:true})
   }
   assert(!waiting,'only one outstanding seat repair')
   recoveries++
   // No platform transport. Seat corrections arrive 200 ms late.
   return new Promise(resolve=>{waiting={until:time+.2,resolve,point}})
 }
 const room={send:async(_,m)=>{
   if(m.action==='claim')state.driver='driver'
   if(m.action==='ride')state.rearRight='driver'
   if(m.action==='leave'){
     if(state.rearRight==='driver')state.rearRight=''
     else state.driver=''
   }
   if(m.action==='move'){
     state.npc=false
     assert(Math.hypot(m.x-feet.get(1).position.x,m.z-feet.get(1).position.z)<=6)
     if(moves)maxGap=Math.max(maxGap,time-lastMove)
     lastMove=time;moves++
   }
 }}
 const deps={'@dcl/sdk/ecs':ecs,'@dcl/sdk/math':{Vector3,Quaternion:{fromEulerDegrees:()=>({}),lookRotation:q=>q}},
   '@dcl/sdk/src/players':{getPlayer:()=>({userId:'driver'})},'~system/RestrictedActions':{movePlayerTo},
   '../shared/metroLayout':{city},'../shared/metro':{demolished:new Set()},'../shared/messages':{room},
   '../shared/schemas':{},'../shared/config':{isInsideOutpost:()=>inside},'./localSolo':{useSoloPetrol:()=>{},soloRunOver:()=>{}},'./trafficDriver':{driverFrame(){},removeDriver(){
     assert(time-opened>=.47)
     cleared=time
   }},'./setup':{getLocalPlayerState:()=>({alive:true,petrol:360})},
   './state':{clientState:{localSolo,selectedMode,joined:true},notify:msg=>assert.fail(msg)},
   '../shared/taxi':{routes:new Map(),vehicleName:()=> 'Taxi',clearPoint:()=>true,bumperTarget:()=>undefined,drivable:()=>!blocked,insideCab:()=>false,taxiGround:()=>1,
     offset:(p,x,z)=>({x:p.x+x*Math.cos(p.yaw*Math.PI/180),z:p.z+z-x*Math.sin(p.yaw*Math.PI/180)}),setTaxiPose:(_,p)=>Object.assign(city[0],p)}}
 function load(name){
   const out={}
   const js=ts.transpile(fs.readFileSync('src/client/'+name+'.ts','utf8'),{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS})
   Function('require','exports',js)(id=>deps[id],out)
   return out
 }
 const taxi=load('taxiDrive')
 const camera=load('camera')
 camera.setupFirstPersonEnforcement(()=>dead,taxi.hasVehicleCamera,taxi.enteringVehicle)
 taxi.setupTaxiDrive()
 taxi.registerTaxi(0,3)
 async function frame(){
   time+=.05
   if(waiting&&waiting.until<=time){
     feet.get(1).position=waiting.point
     waiting.resolve({success:true});waiting=undefined
   }
   for(const fn of systems)fn(.05)
   await Promise.resolve();await Promise.resolve()
 }
 await frame()
 assert.equal(CameraModeArea.values.size,1)
 if(!localSolo){
   state.driving=true;state.x=22;state.yaw=359
   await frame()
   assert(city[0].x>20&&city[0].x<22)
   assert(Math.abs(city[0].yaw)<1)
   state.driving=false;state.x=20;state.yaw=0
   await frame()
 }
 if(label==='Passenger'){
   state.driver='owner';state.driving=true
   await frame();click()
   for(let i=0;i<12;i++)await frame()
   assert(taxi.cabControls.passenger)
   assert.equal(taxi.cabControls.phase,'drive')
   taxi.cabControls.throttle=1
   for(let i=0;i<50;i++){state.x+=.14;await frame()}
   assert(city[0].x>26)
   assert.equal(moves,0)
   if(crash){state.driver='';state.driving=false;state.rearRight=''}
   else taxi.exitTaxi()
   for(let i=0;i<20;i++)await frame()
   assert(!taxi.taxiActive())
   assert(!InputModifier.has(1))
   assert.equal(state.driver,crash?'':'owner')
   assert(!state.rearRight)
   console.log('Passenger tracking, no steering and exit passed',crash?'driver left':'independent')
   return
 }
 if(crash&&!localSolo)state.npc=true
 click()
 for(let i=0;i<45;i++){
   await frame()
   if(taxi.cabControls.phase==='opening' && opened && time-opened>.12)
     assert.equal([...CameraModeArea.values.values()][0].mode,ecs.CameraType.CT_THIRD_PERSON)
   if(ecs.Animator.getOrNull(3).states[0].clip==='Door')opened??=time
 }
 assert(opened)
 if(crash&&!localSolo)assert(cleared)
 assert.equal(ecs.Animator.getOrNull(3).states[0].clip,'Closed')
 assert.equal(taxi.cabControls.phase,'drive')
 const cam=MainCamera.getOrNull(2).virtualCameraEntity
 assert.notEqual(cam,8)
 assert.equal(ecs.Animator.getOrNull(3).states[0].clip,'Closed')
 const rear=Transform.getOrNull(cam).position.x
 pointer.screenDelta.x=375
 await frame()
 pointer.screenDelta.x=0
 assert(Math.abs(Transform.getOrNull(cam).position.x-rear)>3)
 taxi.cabControls.throttle=1
 for(let i=0;i<400;i++){
   if(i%40===20){MainCamera.deleteFrom(2);cameraResets++}
   await frame()
   assert.equal(taxi.cabControls.phase,'drive')
   assert.equal(MainCamera.getOrNull(2).virtualCameraEntity,cam)
   assert.equal(CameraModeArea.values.size,0)
   assert(InputModifier.has(1))
 }
 assert(city[0].x>100)
 assert(recoveries>10)
 if(!localSolo)assert(moves>100&&maxGap<.3)
 for(let i=0;i<20&&!waiting;i++)await frame()
 assert(waiting)
 if(crash){
   blocked=true
   await frame()
   assert.equal(taxi.cabControls.phase,'drive')
   assert.equal(taxi.cabControls.speed,0)
   assert.equal(MainCamera.getOrNull(2).virtualCameraEntity,cam)
   assert(Transform.getOrNull(cam).position.y-city[0].y>2)
 }
 if(crash)inside=true
 taxi.exitTaxi()
 for(let i=0;i<22;i++)await frame()
 assert(!taxi.taxiActive())
 const mode=()=>[...CameraModeArea.values.values()][0].mode
 assert.equal(mode(),inside ? ecs.CameraType.CT_THIRD_PERSON : ecs.CameraType.CT_FIRST_PERSON)
 assert.equal(ecs.PointerLock.getOrNull(2)?.isPointerLocked,true)
 if(inside){
   assert(!camera.isFirstPersonCamera())
   inside=false;await frame();await frame()
   assert.equal(mode(),ecs.CameraType.CT_FIRST_PERSON)
 }
 ecs.CameraMode.createOrReplace(2,{mode:0})
 const pos=feet.get(1).position
 Transform.createOrReplace(2,{position:{...pos,x:pos.x+4}})
 assert(!camera.isFirstPersonCamera())
 const initialArea=[...CameraModeArea.values.keys()][0]
 ecs.CameraMode.createOrReplace(2,{mode:1})
 for(let i=0;i<27;i++)await frame()
 assert(!CameraModeArea.has(initialArea))
 assert.equal(mode(),ecs.CameraType.CT_FIRST_PERSON)
 ecs.CameraMode.createOrReplace(2,{mode:0})
 Transform.createOrReplace(2,{position:pos})
 assert(camera.isFirstPersonCamera())
 assert(!InputModifier.has(1))
 assert.equal(ecs.PointerLock.getOrNull(2)?.isPointerLocked,true)
 assert.equal(MainCamera.getOrNull(2)?.virtualCameraEntity,undefined)
 assert.equal(CameraModeArea.values.size,1)
 assert.equal(state.driver,'')
 dead=true;await frame()
 assert.equal(CameraModeArea.values.size,0)
 inside=true;dead=false;await frame()
 assert.equal(mode(),ecs.CameraType.CT_THIRD_PERSON)
 assert(!camera.isFirstPersonCamera())
 ecs.CameraMode.createOrReplace(2,{mode:1})
 const outpostArea=[...CameraModeArea.values.keys()][0]
 for(let i=0;i<30;i++)await frame()
 assert(CameraModeArea.has(outpostArea))
 inside=false;await frame();await frame()
 assert.equal(mode(),ecs.CameraType.CT_FIRST_PERSON)
 assert(!camera.isFirstPersonCamera())
 ecs.CameraMode.createOrReplace(2,{mode:0})
 assert(camera.isFirstPersonCamera())
 inside=true;await frame();await frame()
 assert.equal(mode(),ecs.CameraType.CT_THIRD_PERSON)
 assert(!camera.isFirstPersonCamera())
 console.log(label,crash?'crash and Outpost exit passed':'combat exit passed',{recoveries,cameraResets,moves})
}
async function run(){
 for(const label of ['Solo','Co-op','PvP','Passenger']){
  await test(label)
  await test(label,true)
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
