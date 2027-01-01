import {engine,Entity,Transform,PlayerIdentityData} from '@dcl/sdk/ecs'
import {syncEntity} from '@dcl/sdk/network'
import {room} from '../shared/messages'
import {PlayerState,TaxiState} from '../shared/schemas'
import {city} from '../shared/metroLayout'
import {demolished} from '../shared/metro'
import {bumperTarget,vehicleDamage,advanceTraffic,routes,clearRoute,parking,setTaxiPose} from '../shared/taxi'

// Only the server issues leases. The driver predicts locally, bounded by the road
// footprint, the actual player position and a time-based travel allowance.
export function setupTaxiServer(save:(address:string)=>void=()=>{},hit:(id:number,damage:number,driver:string,start:{x:number,z:number,yaw:number})=>void=()=>{},crash:(index:number,damage:number,address:string)=>void=()=>{}){
 const traffic=new Map<number,number>()
 function tank(address:string){
  for(const [e,p] of engine.getEntitiesWith(PlayerState)){
   if(p.playerId.toLowerCase()===address)return PlayerState.getMutable(e)
  }
 }
 const seats=['front','rearLeft','rearRight'] as const
 const riders=new Map<string,{id:number,seat:typeof seats[number],expires:number}>()
 function releaseSeat(address:string){
  const rider=riders.get(address)
  if(!rider)return
  TaxiState.getMutable(cars.get(rider.id)!)[rider.seat]=''
  riders.delete(address)
 }
 const cars=new Map<number,Entity>()
 const leases=new Map<string,{id:number,expires:number,last:number,travel:number,speed:number,impactAt:number}>()
 for(const [id,pose] of parking){
  const e=engine.addEntity()
  cars.set(id,e)
  if(routes.has(id))traffic.set(id,6)
  TaxiState.create(e,{...pose,id,driver:'',front:'',rearLeft:'',rearRight:'',driving:false,opening:false,npc:routes.has(id)})
  syncEntity(e,[TaxiState.componentId])
 }
 function drop(address:string){
  const lease=leases.get(address)
  if(!lease)return
  const state=TaxiState.getMutable(cars.get(lease.id)!)
  for(const seat of seats)if(state[seat])releaseSeat(state[seat])
  state.driver='';state.driving=false;state.opening=false
  if(!state.npc)save(address)
  leases.delete(address)
 }
 function feet(address:string){
  for(const [,p] of engine.getEntitiesWith(PlayerState)){
   if(p.playerId.toLowerCase()!==address)continue
   if(!p.joined||!p.alive)return
   for(const [e,who] of engine.getEntitiesWith(PlayerIdentityData)){
    if(who.address.toLowerCase()===address)return Transform.getOrNull(e)?.position
   }
  }
 }
 room.onMessage('taxiControl',(msg,ctx)=>{
  if(!ctx)return
  const address=ctx.from.toLowerCase(),e=cars.get(msg.id)
  if(e===undefined)return
  const state=TaxiState.get(e),now=Date.now()
  if(msg.action==='leave'){
   if(state.driver===address)drop(address)
   else if(riders.get(address)?.id===msg.id)releaseSeat(address)
   return
  }
  const p=feet(address)
  if(!p||demolished.has(msg.id))return
  const delta=Math.hypot(p.x-state.x,p.z-state.z)
  if(msg.action==='ride'){
   if(!state.driving||!state.driver||leases.has(address)||riders.has(address)||delta>9||Math.abs(p.y-city[msg.id].y)>2.1)return
   const seat=seats.find(k=>!state[k])
   if(!seat)return
   riders.set(address,{id:msg.id,seat,expires:now+8000})
   TaxiState.getMutable(e)[seat]=address
   return
  }
  const rider=riders.get(address)
  if(rider){
   if(msg.action==='seated'&&rider.id===msg.id&&delta<9)rider.expires=now+4500
   return
  }
  if(msg.action==='claim'){
   if(state.driver||leases.has(address)||delta>10||Math.abs(p.y-city[msg.id].y)>2.1)return
   if((tank(address)?.petrol??0)<=0)return
   leases.set(address,{id:msg.id,expires:now+10000,last:now,travel:1.2,speed:0,impactAt:0})
   TaxiState.getMutable(e).driver=address
   return
  }
  const lease=leases.get(address)
  if(!lease||lease.id!==msg.id||state.driver!==address)return
  if(msg.action==='open'&&!state.driving&&delta<3){
   TaxiState.getMutable(e).opening=true
   return
  }
  const impact=msg.action==='impact'||msg.action==='reverseImpact'
  if(!impact&&msg.action!=='move')return
  const dt=Math.max(0,(now-lease.last)/1000)
  if(!impact&&dt<.045)return
  const credit=Math.min(6,lease.travel+dt*16)
  const travel=Math.hypot(msg.x-state.x,msg.z-state.z)
  if(!Number.isFinite(travel)||!Number.isFinite(msg.yaw)||Math.abs(msg.yaw-state.yaw)>110||travel>credit||
     Math.hypot(msg.x-p.x,msg.z-p.z)>6||Math.abs(p.y-city[msg.id].y)>2.5||!clearRoute(msg.id,state,msg)){
   drop(address);return
  }
  const player=tank(address)
  if(!player)return
  if(travel>player.petrol+.05){
   if(player.petrol<2){player.petrol=0;drop(address)}
   return
  }
  if(travel>0){
   const before=player.petrol
   player.petrol=Math.max(0,before-travel)
   if(player.petrol<.01)player.petrol=0
   if(!player.petrol||Math.floor(player.petrol/60)<Math.floor(before/60))save(address)
  }
  traffic.delete(msg.id)
  // Bound impact speed by both elapsed time and the accepted travel distance.
  const measured=Math.min(12,travel/Math.max(.075,dt))
  lease.speed=Math.min(lease.speed+Math.min(.4,dt)*10,Math.max(measured,lease.speed-dt*12))
  lease.travel=credit-travel;lease.last=now;lease.expires=now+3500
  const start={x:state.x,z:state.z,yaw:state.yaw}
  setTaxiPose(msg.id,msg)
  const damage=vehicleDamage(lease.speed)
  if(travel>.001)hit(msg.id,Math.max(1,damage),address,start)
  if(impact&&damage&&now-lease.impactAt>850){
   const target=bumperTarget(msg,msg.action==='reverseImpact')
   if(target!==undefined)crash(target,damage,address)
   lease.impactAt=now;lease.speed=0
  }
  if(!state.driving||travel>.0001||state.yaw!==msg.yaw){
   const m=TaxiState.getMutable(e)
   m.driving=true;m.opening=false;m.npc=false;m.x=msg.x;m.z=msg.z;m.yaw=msg.yaw
  }
 })
 let elapsed=0,trafficStep=0
 engine.addSystem(dt=>{
  trafficStep+=dt
  if(trafficStep>=.1){
   for(const [id,d] of traffic){
    const e=cars.get(id)!
    if(demolished.has(id)||TaxiState.get(e).driver)continue
    const next=advanceTraffic(id,d,trafficStep)
    if(next===d)continue
    traffic.set(id,next)
    const p=city[id],m=TaxiState.getMutable(e)
    m.x=p.x;m.z=p.z;m.yaw=p.yaw
   }
   trafficStep=0
  }
  elapsed+=dt
  if(elapsed<.35)return
  elapsed=0
  for(const [address,rider] of riders){
   if(!feet(address)||Date.now()>rider.expires)releaseSeat(address)
  }
  for(const [address,lease] of leases){
   const p=feet(address)
   if(!p||Date.now()>lease.expires||demolished.has(lease.id))drop(address)
  }
 })
}
