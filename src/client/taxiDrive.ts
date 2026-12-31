import { soloCrash,soloRunOver,useSoloPetrol } from './localSolo'
import { driverFrame, removeDriver } from './trafficDriver'
import { bumperTarget, routes, vehicleName, advanceTraffic } from '../shared/taxi'
import { PrimaryPointerInfo, PointerLock, Animator, AvatarModifierArea, AvatarModifierType, ColliderLayer, Entity, GltfContainer, InputAction, InputModifier, MainCamera, MeshCollider, PointerEventType, Transform, VirtualCamera, engine, inputSystem, pointerEventsSystem } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { movePlayerTo } from '~system/RestrictedActions'
import { city } from '../shared/metroLayout'
import { demolished } from '../shared/metro'
import { clearPoint, drivable, insideCab, offset, setTaxiPose, taxiGround, TaxiPose } from '../shared/taxi'
import { room } from '../shared/messages'
import { TaxiState } from '../shared/schemas'
import { getLocalPlayerState } from './setup'
import { clientState, notify } from './state'

const cars=new Map<number,Entity>()
const traffic=new Map<number,number>()
const drivers=new Set<number>()
const openingTime=new Map<number,number>()
const remote=new Map<number,{driver:string,ready:boolean,count:number}>()
const seats=['front','rearLeft','rearRight'] as const
function seatPosition(s:Session){
 const p=city[s.id]
 const at=s.passenger?offset(p,s.passenger===1 ? .33:-.47,s.passenger===2 ? .43:-.43):p
 return Vector3.create(at.x,p.y+.37,at.z)
}
type Session={
 passenger?:number,driver?:string,id:number,entity:Entity,phase:'claim'|'approach'|'opening'|'boarding'|'drive'|'exit',
 timer:number,speed:number,sync:number,camera?:Entity,deck?:Entity,
 cameraArm?:number,orbit?:number,pitch?:number,hide?:Entity,driverExited?:boolean,takeover?:boolean,petrol:number,lastFuel:number,address:string,local:boolean,locked:boolean,correcting?:boolean,nextSeat?:number,seatFailures?:number,exitRequested?:boolean
}
let ride:Session|undefined
export const cabControls={passenger:false,count:1,name:'Taxi',fuel:0,throttle:0,steer:0,speed:0,phase:''}
export function enteringVehicle(){return ride!==undefined && ride.phase!=='claim' && ride.camera===undefined}
export function hasVehicleCamera(){return ride?.camera!==undefined}
export function taxiActive(){return ride!==undefined}
export function taxiConsumesClick(){
 const hit=inputSystem.getInputCommand(InputAction.IA_POINTER,PointerEventType.PET_DOWN)?.hit
 if(hit)for(const e of cars.values())if(e===hit.entityId)return true
 return false
}
function change(s:Session,phase:Session['phase']){
 s.phase=phase;cabControls.phase=phase;s.timer=0
}
function send(s:Session,action:string){
 if(s.local)return
 const {x,z,yaw}=city[s.id]
 void room.send('taxiControl',{id:s.id,action,x,z,yaw}).catch(()=>{
  if(ride===s&&(action==='claim'||action==='ride')){cancelTaxi();notify('Taxi connection lost.',2)}
 })
}
function door(e:Entity,open:boolean){
 if(!Transform.has(e))return
 
 Animator.createOrReplace(e,{states:[{clip:open?'Door':'Closed',playing:true,loop:!open,shouldReset:true,speed:1}]})
}
function mask(e:Entity,hide:boolean){
 if(hide)AvatarModifierArea.createOrReplace(e,{area:Vector3.create(4.5,5,2.05),modifiers:[AvatarModifierType.AMT_HIDE_AVATARS],excludeIds:[]})
 else AvatarModifierArea.deleteFrom(e)
}
function apply(id:number,e:Entity,p:TaxiPose){
 setTaxiPose(id,p)
 const t=Transform.getMutable(e)
 t.position=Vector3.create(p.x,city[id].y,p.z)
 t.rotation=Quaternion.fromEulerDegrees(0,p.yaw,0)
}
function feet(){return Transform.getOrNull(engine.PlayerEntity)?.position}
function approachPoint(id:number,forward:number,side:number){
 const p=offset(city[id],forward,side)
 return clearPoint(id,p.x,p.z,.34)?Vector3.create(p.x,taxiGround(p.x,p.z)+.07,p.z):undefined
}
function exitPoint(id:number,seat=0){
 if(seat){
  const side=seat===2?1:-1
  const point=approachPoint(id,seat===1 ? .28:-1.25,side*1.83)
  if(point)return point
 }
 for(const [along,side] of [[.28,1.83],[.28,-1.83],[-2.98,0],[2.98,0],[-1.7,1.8],[-1.7,-1.8],[-3.1,1.6],[-3.1,-1.6]]){
  const p=approachPoint(id,along,side)
  if(p)return p
 }
 return undefined
}
export function cancelTaxi(){
 const s=ride
 if(!s)return
 ride=undefined
 cabControls.passenger=false;cabControls.count=1;cabControls.phase='';cabControls.throttle=cabControls.steer=cabControls.speed=0
 if(s.camera!==undefined){
  if(MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity===s.camera){
   MainCamera.getMutable(engine.CameraEntity).virtualCameraEntity=undefined

  }
  engine.removeEntity(s.camera)
 }
 if(s.deck!==undefined&&Transform.has(s.deck))engine.removeEntity(s.deck)
 if(s.hide!==undefined)engine.removeEntity(s.hide)
 if(s.locked){
  InputModifier.deleteFrom(engine.PlayerEntity)
  PointerLock.deleteFrom(engine.CameraEntity)
 }
 const model=GltfContainer.getMutableOrNull(s.entity)
 if(model){
  mask(s.entity,!!s.passenger && !!remote.get(s.id)?.ready);door(s.entity,false)
  model.visibleMeshesCollisionMask=ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER
 }
 send(s,'leave')
}
export function exitTaxi(){
 const s=ride
 if(!s||s.phase==='exit')return
 if(s.correcting){s.speed=0;cabControls.throttle=0;s.exitRequested=true;return}
 if(s.phase!=='drive'){cancelTaxi();return}
 const to=exitPoint(s.id,s.passenger)
 if(!to){
  if(s.passenger&&!remote.get(s.id)?.ready){cancelTaxi();return}
  notify('Move the taxi into an open lane to exit.',2);return
 }
 s.speed=0;change(s,'exit')
 if(!s.passenger)door(s.entity,true)
 void movePlayerTo({newRelativePosition:to,duration:.48}).then(result=>{
  if(ride!==s)return
  if(result.success)cancelTaxi()
  else{door(s.entity,false);change(s,'drive');notify('Exit blocked. Try an open lane.',2)}
 }).catch(()=>{if(ride===s)cancelTaxi()})
}
async function approach(s:Session){
 const p=city[s.id],from=feet(),to=approachPoint(s.id,.18,1.91)
 if(!to||!from){cancelTaxi();notify('Driver door blocked.',2);return}
 change(s,'approach')
 const facing=Vector3.create(p.x,p.y+1,p.z)
 const path:Vector3[]=[]
 const front=offset(p,1,0),side=offset(p,0,1)
 const projection=(o:{x:number,z:number})=>(o.x-p.x)*(from.x-p.x)+(o.z-p.z)*(from.z-p.z)
 const along=projection(front),lateral=projection(side)
 if(lateral<1.25){
  const edge=along<0?-2.93:2.93
  const near=approachPoint(s.id,edge,-1.67),far=approachPoint(s.id,edge,1.73)
  if(!near||!far){cancelTaxi();notify('Approach the driver side.',2);return}
  if(Math.abs(along)<2.55&&lateral<0)path.push(near)
  path.push(far)
 }
 path.push(to)
 try{
  let start=from
  for(const point of path){
   const dist=Vector3.distance(start,point)
   const n=Math.ceil(dist/.28)
   for(let j=1;j<=n;j++){
    const at=Vector3.lerp(start,point,j/n)
    if(!clearPoint(s.id,at.x,at.z,.22)||insideCab(p,at.x,at.z,.09)){
     cancelTaxi();notify('Approach the driver side on the street.',2);return
    }
   }
   const result=await movePlayerTo({newRelativePosition:point,avatarTarget:facing,cameraTarget:facing,duration:Math.max(.17,dist/3.3)})
   if(ride!==s)return
   if(!result.success){cancelTaxi();return}
   start=point
  }
  change(s,'opening');door(s.entity,true);send(s,'open')

 }catch{if(ride===s)cancelTaxi()}
}
async function board(s:Session){
 if(InputModifier.has(engine.PlayerEntity)){cancelTaxi();return}
 const p=city[s.id]
 change(s,'boarding')
 InputModifier.create(engine.PlayerEntity,{mode:InputModifier.Mode.Standard({disableWalk:true,disableJog:true,disableRun:true,disableJump:true,disableDoubleJump:true,disableGliding:true})})
 s.locked=true
 GltfContainer.getMutable(s.entity).visibleMeshesCollisionMask=0
 // The floor collider carries the player with the taxi. Neither the avatar
 // Transform nor the server's player state is written by the vehicle.
 const deck=s.deck=engine.addEntity()
 Transform.create(deck,{parent:s.entity,position:Vector3.create(0,.23,0),scale:Vector3.create(1.62,.16,1.38)})
 MeshCollider.setBox(deck,ColliderLayer.CL_PHYSICS)
 try{
  if(!s.passenger){
  const sill=offset(p,.2,1.04)
  const step=await movePlayerTo({newRelativePosition:Vector3.create(sill.x,p.y+.08,sill.z),cameraTarget:Vector3.create(p.x,p.y+1,p.z),duration:.32})
  if(ride!==s)return
  if(!step.success){cancelTaxi();return}
  }
 // Keep the local hide box locked to the avatar even when deck transport lags.
 const hide=s.hide=engine.addEntity()
 Transform.create(hide,{parent:engine.PlayerEntity,position:Vector3.create(0,.85,0)})
 AvatarModifierArea.createOrReplace(hide,{area:Vector3.create(1.2,5,1.2),modifiers:[AvatarModifierType.AMT_HIDE_AVATARS],excludeIds:[]})
 mask(s.entity,!!s.passenger)
  const result=await movePlayerTo({newRelativePosition:seatPosition(s),duration:s.passenger ? .18:.33})
  if(ride!==s)return
  if(!result.success){cancelTaxi();return}
  door(s.entity,false)

  const camera=s.camera=engine.addEntity()
  Transform.create(camera,{position:Vector3.create(p.x,p.y+3,p.z)})
  VirtualCamera.create(camera,{})
  if(!clientState.isMobile)PointerLock.createOrReplace(engine.CameraEntity,{isPointerLocked:true})
  follow(p,camera,s.id)
  MainCamera.createOrReplace(engine.CameraEntity,{virtualCameraEntity:camera})
  traffic.delete(s.id);drivers.delete(s.id)
  change(s,'drive');send(s,s.passenger?'seated':'move')
 }catch{if(ride===s)cancelTaxi()}
}
function follow(p:TaxiPose,camera:Entity,id:number){
 const t=Transform.getMutable(camera)
 const s=ride
 if(!s)return
 const delta=PrimaryPointerInfo.getOrNull(engine.RootEntity)?.screenDelta
 if(delta&&!clientState.isMobile){
  s.orbit=((s.orbit??0)+delta.x*.24)%360
  s.pitch=Math.max(-1.8,Math.min(4,(s.pitch??0)+delta.y*.018))
 }
 const view={...p,yaw:p.yaw+(s.orbit??0)}
 let back=2.2
 for(let d=2.6;d<=6.6;d+=.36){
  const next=offset(view,-d,0)
  if(!clearPoint(id,next.x,next.z,.15))break
  back=d
 }
 // Ease the chase camera back out after passing an obstruction.
 s.cameraArm=Math.min(back,(s.cameraArm??back)+.14)
 const pos=offset(view,-s.cameraArm,0),target=offset(view,1.3,0)
 const y=city[id].y
 t.position=Vector3.create(pos.x,y+3.4+(s.pitch??0),pos.z)
 t.rotation=Quaternion.lookRotation(Vector3.normalize(Vector3.subtract(Vector3.create(target.x,y+.84,target.z),t.position)))
}

export function registerTaxi(id:number,e:Entity){
 cars.set(id,e)
 if(routes.has(id)){traffic.set(id,6);drivers.add(id)}
 door(e,false)
 pointerEventsSystem.onPointerDown({entity:e,opts:{button:InputAction.IA_POINTER,hoverText:'Drive / ride in '+vehicleName(id),maxDistance:7}},()=>{
  const from=feet(),p=city[id],address=getPlayer()?.userId.toLowerCase()??''
  if(ride||!from||!clientState.joined||!getLocalPlayerState()?.alive||demolished.has(id)||
     Math.hypot(from.x-p.x,from.z-p.z)>9||Math.abs(p.y-from.y)>2)return
  const car=clientState.localSolo?undefined:remote.get(id)
  if(car?.driver&&!car.ready){notify('Wait for the driver to board.',2);return}
  if(car&&car.count>=4){notify('Vehicle full (4/4).',2);return}
  const fuel=getLocalPlayerState()?.petrol??0
  if(!car?.driver&&fuel<=0){notify('Out of fuel. Collect a vehicle petrol can.',3);return}
  cabControls.name=vehicleName(id);cabControls.fuel=fuel
  const s:Session={petrol:fuel,lastFuel:fuel,takeover:drivers.has(id),id,entity:e,phase:'claim',timer:0,speed:0,sync:0,address,local:clientState.localSolo,locked:false}
  s.driver=car?.driver||undefined
  ride=s;change(s,'claim')
  clientState.scopeToggled=clientState.aiming=false
  if(s.local)void approach(s)
  else send(s,s.driver?'ride':'claim')
 })
}
function syncCars(dt:number){
 for(const [,st] of engine.getEntitiesWith(TaxiState)){
  const e=cars.get(st.id)
  if(e===undefined||!Transform.has(e)||demolished.has(st.id))continue
  const s=ride
  const count=Number(!!st.driver)+seats.filter(k=>!!st[k]).length
  remote.set(st.id,{driver:st.driver,ready:st.driving,count})
  const observing=s?.id!==st.id
  if(observing&&st.opening){
   const elapsed=openingTime.get(st.id)
   if(elapsed===undefined)door(e,true)
   else if(elapsed>=.48&&st.npc&&drivers.delete(st.id))removeDriver(st.id,true,false)
   openingTime.set(st.id,(elapsed??0)+dt)
  }else if(openingTime.delete(st.id))door(e,false)
  if(st.npc&&!st.opening)drivers.add(st.id)
  else if(st.npc){}
  else if(drivers.delete(st.id))removeDriver(st.id,st.driving,false)
  if(s&&s.id===st.id){
   cabControls.count=Math.max(1,count)
   if(s.driver){
    const seat=seats.findIndex(k=>st[k]===s.address)+1
    if(st.driver!==s.driver||!st.driving||(!seat&&s.phase!=='claim')){
     if(s.phase==='drive')exitTaxi()
     else if(s.phase!=='exit')cancelTaxi()
     continue
    }
    if(s.phase==='claim'){
     if(!seat){
      if(count===4){cancelTaxi();notify('Vehicle full (4/4).',2)}
      continue
     }
     s.passenger=seat
     cabControls.passenger=true
     apply(st.id,e,st)
     void board(s)
    }
   }else{
    if(s.phase==='claim'){
    if(st.driver&&st.driver===s.address){
     apply(st.id,e,st);s.takeover=st.npc;void approach(s)
    }
    else if(st.driver){cancelTaxi();notify('Taxi occupied.',2)}
   }else if(st.driver!==s.address)cancelTaxi()
   }
   if(!s.driver)continue
  }
  const p=city[st.id]
  // Smooth replicated 10 Hz motion, taking the shortest turn at the yaw wrap.
  const dx=st.x-p.x,dz=st.z-p.z
  const angle=((st.yaw-p.yaw)%360+540)%360-180
  const blend=1-Math.exp(-13*dt)
  if((st.npc||st.driving)&&Math.hypot(dx,dz)<7&&(Math.abs(dx)+Math.abs(dz)+Math.abs(angle)>.002))
   apply(st.id,e,{x:p.x+dx*blend,z:p.z+dz*blend,yaw:p.yaw+angle*blend})
  else if(p.x!==st.x||p.z!==st.z||p.yaw!==st.yaw)apply(st.id,e,st)
  if(AvatarModifierArea.has(e)!==st.driving)mask(e,st.driving)

 }
}
function drive(s:Session,dt:number){
 const p=city[s.id],at=feet()
 // Moving colliders do not carry riders reliably on all Explorer clients.
 // Recover small offsets before a lagging avatar can break the server lease.
 if(MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity!==s.camera)
  MainCamera.createOrReplace(engine.CameraEntity,{virtualCameraEntity:s.camera})
 s.sync+=dt
 if(s.sync>=(s.passenger?1:.11)){send(s,s.passenger?'seated':'move');s.sync=0}
 if(!at)return
 const seat=seatPosition(s)
 const drift=Math.hypot(at.x-seat.x,at.z-seat.z)
 if(drift>5.5||Math.abs(at.y-p.y)>3){cancelTaxi();return}
 if(drift>.55&&!s.correcting&&s.timer>=(s.nextSeat??0)){
  s.correcting=true
  s.nextSeat=s.timer+.15
  void movePlayerTo({newRelativePosition:seat,duration:0})
   .then(result=>result.success,()=>false).then(ok=>{
    if(ride!==s||s.phase!=='drive')return
    s.correcting=false
    if(s.exitRequested){s.exitRequested=false;exitTaxi();return}
    s.seatFailures=ok?0:(s.seatFailures??0)+1
    if(s.seatFailures>=5){notify('Driver seat blocked. Leaving taxi.',2);exitTaxi()}
   })
 }
 if(s.passenger)return
 // Pause travel while Explorer catches up. Continue sending stationary updates.
 if(drift>1.6)dt*=Math.max(0,Math.min(1,(3.6-drift)/2))
 const reported=getLocalPlayerState()?.petrol??0
 // Account for distance already predicted between server snapshots.
 if(s.local)s.petrol=reported
 else if(reported>s.lastFuel)s.petrol=reported
 else s.petrol=Math.min(s.petrol,reported)
 s.lastFuel=reported
 const fuel=s.petrol
 if(fuel<=.001){s.speed=0;cabControls.speed=0;cabControls.fuel=0;return}
 cabControls.fuel=Math.ceil(fuel)
 const pressed=(a:InputAction)=>Number(inputSystem.isPressed(a))
 const gas=cabControls.throttle||pressed(InputAction.IA_FORWARD)-pressed(InputAction.IA_BACKWARD)
 const steer=cabControls.steer||pressed(InputAction.IA_RIGHT)-pressed(InputAction.IA_LEFT)
 const target=gas>0?12:gas<0?-5:0
 const step=dt*(gas===0?5:gas*s.speed<0?14:7)
 s.speed+=Math.max(-step,Math.min(step,target-s.speed))
 if(s.speed){
  const start={x:p.x,z:p.z,yaw:p.yaw},speedBefore=Math.abs(s.speed)
  const travel=Math.sign(s.speed)*Math.min(fuel,Math.abs(s.speed)*dt)
  const n=Math.max(1,Math.ceil(Math.abs(travel)/.32))
  for(let i=0;i<n;i++){
   const yaw=p.yaw+steer*Math.max(-85,Math.min(85,s.speed*16))*dt/n
   const next={...offset({x:p.x,z:p.z,yaw},travel/n,0),yaw}
   if(!drivable(s.id,next)){
    const speed=Math.abs(s.speed)
    const target=bumperTarget(p,s.speed<0)
    if(speed>=4&&target!==undefined){
     if(s.local)soloCrash(target,speed)
     else send(s,s.speed<0?'reverseImpact':'impact')
    }
    s.speed=0
    break
   }
   setTaxiPose(s.id,next)
   s.petrol=Math.max(0,s.petrol-Math.abs(travel)/n)
   if(s.local)useSoloPetrol(Math.abs(travel)/n)
  }
  apply(s.id,s.entity,p)
  if(s.local&&speedBefore>0&&(start.x!==p.x||start.z!==p.z))soloRunOver(s.id,speedBefore,start)

 }
 cabControls.speed=Math.round(Math.abs(s.speed)*3.6)
}
export function setupTaxiDrive(){
 engine.addSystem(dt=>{
  if(!clientState.localSolo)syncCars(dt)
  for(const id of drivers){
   const car=cars.get(id)
   if(car===undefined||!Transform.has(car)||demolished.has(id)){removeDriver(id,false);continue}
   if(clientState.localSolo&&ride?.id!==id&&traffic.has(id)){
    traffic.set(id,advanceTraffic(id,traffic.get(id)!,dt))
    apply(id,car,city[id])
   }
   if(ride?.id!==id||ride.phase==='claim'||ride.phase==='approach')driverFrame(id,car)
  }
  const s=ride
  if(!s)return
  s.timer+=dt
  if(!clientState.joined||!getLocalPlayerState()?.alive||s.local!==clientState.localSolo||
    demolished.has(s.id)||!Transform.has(s.entity)){cancelTaxi();return}
  if(s.phase==='opening'){
   if(s.takeover&&!s.driverExited&&s.timer>=.48){
    removeDriver(s.id,true)
    s.driverExited=true
    s.timer=0
   }else if(s.timer>=(s.takeover ? .98:.48))void board(s)
  }
  else if(s.phase==='drive'){
   if(inputSystem.isTriggered(InputAction.IA_PRIMARY,PointerEventType.PET_DOWN))exitTaxi()
   else drive(s,Math.min(.09,dt))
   if(ride===s&&s.camera!==undefined)follow(city[s.id],s.camera,s.id)
  }else if(s.timer>(s.phase==='approach'?7:4)){cancelTaxi();notify('Taxi unavailable. Try again.',2)}
 })
}

