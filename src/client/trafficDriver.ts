import { AvatarMask, AvatarShape, Entity, Transform, engine } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { triggerSceneEmote } from '~system/RestrictedActions'
import { city } from '../shared/metroLayout'
import { offset, taxiGround } from '../shared/taxi'

const seats = new Map<number,Entity>()
const base = 'urn:decentraland:off-chain:base-avatars:'
export function driverFrame(id:number,car:Entity){
 if(seats.has(id))return
 const e=engine.addEntity()
 seats.set(id,e)
 Transform.create(e,{parent:car,position:Vector3.create(.24,-.19,.4),rotation:Quaternion.fromEulerDegrees(0,90,0),scale:Vector3.create(.82,.82,.82)})
 AvatarShape.create(e,{id:'traffic-'+id,name:'',bodyShape:base+'BaseMale',
  wearables:['eyebrows_07','eyes_08','mouth_03',['black_tshirt','green_tshirt','red_tshirt'][id%3],'cargo_pants','sport_shoes','short_hair'].map(s=>base+s),
  expressionTriggerId:'sit',expressionTriggerTimestamp:Date.now(),emotes:[]})
}

let started=false
const falls=new Map<Entity,{id:number,time:number}>()
export function removeDriver(id:number,eject:boolean,local=true){
 const e=seats.get(id)
 if(e===undefined)return
 seats.delete(id)
 if(!eject){engine.removeEntity(e);return}
 if(local)void triggerSceneEmote({src:'assets/Models/DriverPull.glb',mask:AvatarMask.AM_UPPER_BODY,loop:false}).catch(()=>{})
 falls.set(e,{id,time:0})
 if(started)return
 started=true
 engine.addSystem(dt=>{
  for(const [actor,f] of falls){
   f.time+=dt
   if(f.time<.04)continue
   if(f.time>2.2||!Transform.has(actor)){engine.removeEntity(actor);falls.delete(actor);continue}
   const p=city[f.id],t=Transform.getMutable(actor)
   if(t.parent!==engine.RootEntity){
    t.parent=engine.RootEntity
    const a=AvatarShape.getMutable(actor)
    a.expressionTriggerId='getHit';a.expressionTriggerTimestamp=Date.now()
   }
   // Slide out through the open door, then stagger away on the pavement.
   const u=Math.min(1,(f.time-.04)/.78),v=u*u*(3-2*u)
   const at=offset(p,.24-.96*v,.4+2.16*v)
   const ground=taxiGround(at.x,at.z)||p.y
   t.position=Vector3.create(at.x,ground-.19*(1-v),at.z)
   t.rotation=Quaternion.fromEulerDegrees(12*Math.sin(Math.PI*u),p.yaw+90-110*v,0)
   const scale=.82*Math.min(1,(2.2-f.time)*3)
   t.scale=Vector3.create(scale,scale,scale)
  }
 })
}
