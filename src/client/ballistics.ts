import { inSession } from './sessions'
import { cityRay } from '../shared/metro'
import { muzzlePosition } from './viewmodel'
import { engine, Entity, GltfContainer, Material, MaterialTransparencyMode, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { BotState } from '../shared/schemas'
import { bulletSpeed, hitZone, wallDistance } from '../shared/ballistics'
import { mutantSurfaceY } from '../shared/config'
import { breakParts } from './breakParts'

type Impact={id:number,position:Vector3,direction:Vector3,variant:string,part:string,critical:boolean,sever:boolean,body:Vector3,yaw:number}
type Flight={e:Entity,start:Vector3,origin:Vector3,axis:Vector3,age:number,speed:number,limit:number,tail:number,hit?:Impact}
const flights=new Map<number,Flight>()
const particles=new Map<Entity,{v:Vector3,age:number,life:number,size:number,spin:number}>()

const corpses=new Map<Entity,{age:number,at:Vector3,yaw:number,sign:number}>()
const v=Vector3.create
function glow(e:Entity,hex:string,light:number,alpha=1){
 const c=Color4.fromHexString(hex)
 Material.setPbrMaterial(e,{albedoColor:Color4.create(c.r,c.g,c.b,alpha),emissiveColor:c,emissiveIntensity:light,
  roughness:1,metallic:0,castShadows:false,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
}
function clearFlight(id:number){
 const shot=flights.get(id)
 if(shot){engine.removeEntity(shot.e);flights.delete(id)}
}
let nextVisual=0
const predictions=new Map<number,number>()
export function predictShot(origin:Vector3,direction:Vector3,weapon:string){
 const sequence=++nextVisual
 tracer({id:-sequence,origin,direction,weapon},true)
 predictions.set(sequence,Date.now()+2500)
 return sequence
}
export function tracer(data:{id:number,origin:Vector3,direction:Vector3,weapon:string,sequence?:number},local:boolean){
 if(local&&data.sequence&&predictions.delete(data.sequence)){
  const predicted=flights.get(-data.sequence)
  if(predicted){
   flights.delete(-data.sequence)
   flights.set(data.id,predicted)
  }
  return
 }
 const camera=Transform.getOrNull(engine.CameraEntity)
 if(!camera||Vector3.distanceSquared(camera.position,data.origin)>160*160)return
 clearFlight(data.id)
 const e=engine.addEntity()
 const near=local&&Vector3.distanceSquared(camera.position,data.origin)<2.25
 const start=near?(muzzlePosition(data.weapon)??data.origin):data.origin
 const axis=Vector3.normalize(data.direction)
 let limit=Math.min(90,wallDistance(data.origin,axis,90),cityRay(data.origin,axis,90).distance)
 if(local){
  for(const [,bot,pose] of inSession(BotState,Transform)){
   if(!bot.active)continue
   const test=hitZone(data.origin,axis,limit,pose,bot.variant)
   if(test)limit=Math.min(limit,test.distance)
  }
 }
 const tail=data.weapon==='scattergun'?.78:data.weapon==='rail-pistol'?.96:1.48
 Transform.create(e,{position:Vector3.clone(start),rotation:Quaternion.lookRotation(axis),scale:v(.018,.018,.14)})
 MeshRenderer.setSphere(e)
 glow(e,data.weapon==='rail-pistol'?'#87eaffff':data.weapon==='scattergun'?'#ff903aff':'#ffe18aff',4)
 flights.set(data.id,{e,start,origin:data.origin,axis,age:0,speed:bulletSpeed(data.weapon),limit,tail})
}
function fragment(at:Vector3,velocity:Vector3,size:number,life:number,color:string,light:number,model?:string){
 if(particles.size>=160)return
 const e=engine.addEntity()
 Transform.create(e,{position:at,scale:v(size,size,size)})
 if(model)GltfContainer.create(e,{src:model,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
 else {MeshRenderer.setSphere(e);glow(e,color,light)}
 particles.set(e,{v:velocity,age:0,life,size,spin:Math.random()*500+260})
}
function separate(d:Impact){
 const type=d.variant==='king-mutant'?'king':'mutant'
 const root=engine.addEntity(),rot=Quaternion.fromEulerDegrees(0,d.yaw,0)
 Transform.create(root,{position:d.body,rotation:rot})
 corpses.set(root,{age:0,at:d.body,yaw:d.yaw,sign:d.direction.x<0?-1:1})
 for(const part of ['body','head','leftArm','rightArm','leftLeg','rightLeg']){
  const {src,offset}=breakParts[type+'-'+part],p=v(offset[0],offset[1],offset[2])
  if(part===d.part){
   fragment(Vector3.add(d.body,Vector3.rotate(p,rot)),Vector3.add(Vector3.scale(d.direction,3.4),v(Math.random()-.5,3.8,Math.random()-.5)),1,2.6,'',0,src)
  }else{
   const e=engine.addEntity()
   Transform.create(e,{parent:root,position:p})
   GltfContainer.create(e,{src,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  }
 }
}
export function impact(d:Impact){
 const shot=flights.get(d.id)
 if(shot){
  const range=Vector3.distance(shot.origin,d.position)
  if(range>shot.age*shot.speed+.01){
   shot.limit=range
   shot.hit=d
   return
  }
  clearFlight(d.id)
 }
 renderImpact(d)
}
function renderImpact(d:Impact){
 const cam=Transform.getOrNull(engine.CameraEntity)
 if(!d.part||!cam||Vector3.distanceSquared(cam.position,d.position)>120*120)return
 const organic=d.variant.endsWith('-mutant')
 if(d.sever&&organic)separate(d)
 const count=organic?(d.sever?22:d.critical?14:8):d.critical?26:17
 for(let i=0;i<count;i++){
  const a=i*2.4,r=.6+Math.random()*(organic?2.5:5)
  const vel=Vector3.add(Vector3.scale(d.direction,-Math.random()*2.8),v(Math.cos(a)*r,.5+Math.random()*3,Math.sin(a)*r))
  fragment(d.position,vel,organic?.035+Math.random()*.06:.034,organic?.37+Math.random()*.36:.25+Math.random()*.31,
    organic?(i%2?'#9b0010ff':'#ed1022ff'):(i%2?'#ff8a12ff':'#ffeac5ff'),organic?.4:4)
 }
 fragment(d.position,v(0,0,0),d.critical?.33:.17,.12,d.critical?'#ff2121ff':'#ffdf74ff',3)
}
export function aimAtZone(dir:Vector3,feet:Vector3){
 const cam=Transform.getOrNull(engine.CameraEntity)
 if(!cam)return dir
 let nearest=90
 for(const [,bot,t] of inSession(BotState,Transform)){
  if(!bot.active)continue
  const hit=hitZone(cam.position,dir,nearest,t,bot.variant)
  if(hit)nearest=hit.distance
 }
 if(nearest===90)return dir
 const toward=Vector3.subtract(Vector3.add(cam.position,Vector3.scale(dir,nearest)),Vector3.add(feet,v(0,1.35,0)))
 return Vector3.dot(toward,dir)>.01?Vector3.normalize(toward):dir
}
// Blend the barrel offset out within the first few metres, then follow the server ray.
function flightPoint(f:Flight,distance:number){
 const ray=Vector3.add(f.origin,Vector3.scale(f.axis,distance))
 const blend=Math.min(1,distance/Math.max(.001,Math.min(5,f.limit)))
 const correction=Vector3.scale(Vector3.subtract(f.start,f.origin),1-blend)
 return Vector3.add(ray,correction)
}
function advanceTracers(dt:number){
 const now=Date.now()
 for(const [seq,expiry] of predictions)if(expiry<now)predictions.delete(seq)
 for(const [id,f] of flights){
  f.age+=dt
  const distance=Math.min(f.limit,f.age*f.speed)
  const done=distance>=f.limit
  const end=done&&f.hit?f.hit.position:flightPoint(f,distance)
  const back=flightPoint(f,Math.max(0,distance-f.tail))
  const delta=Vector3.subtract(end,back),length=Vector3.length(delta)
  if(length>.001){
   const t=Transform.getMutable(f.e)
   t.position=Vector3.scale(Vector3.add(back,end),.5)
   t.rotation=Quaternion.lookRotation(Vector3.normalize(delta))
   t.scale=v(.021,.021,Math.min(f.tail,length))
  }
  if(done){
   clearFlight(id)
   if(f.hit)renderImpact(f.hit)
  }
 }
}
export function setupBallistics(){
 engine.addSystem(dt=>{
  advanceTracers(dt)
  for(const [e,p] of particles){
   p.age+=dt
   if(p.age>=p.life){engine.removeEntity(e);particles.delete(e);continue}
   const t=Transform.getMutable(e)
   p.v=v(p.v.x,p.v.y-12*dt,p.v.z)
   t.position=Vector3.add(t.position,Vector3.scale(p.v,dt))
   const floor=mutantSurfaceY(t.position)+(p.size===1?.14:.02)
   if(t.position.y<floor&&p.v.y<0){
    t.position.y=floor;p.v=v(p.v.x*.6,-p.v.y*.24,p.v.z*.6);p.spin*=.8
   }
   const size=p.size*Math.min(1,(p.life-p.age)*7)
   t.scale=v(size,size,size*(p.size===.034?4.5:p.size<.12?1.65:1))
   t.rotation=p.size===.034?Quaternion.lookRotation(Vector3.normalize(p.v)):Quaternion.fromEulerDegrees(p.spin*p.age,p.spin*p.age*.7,0)
  }
  for(const [e,p] of corpses){
   p.age+=dt
   if(p.age>2.65){engine.removeEntityWithChildren(e);corpses.delete(e);continue}
   const t=Transform.getMutable(e),u=Math.min(1,p.age/.52)
   const bounce=Math.sin(Math.min(Math.PI,Math.max(0,p.age-.52)*15))*Math.exp(-Math.max(0,p.age-.52)*6)
   const fall=u*u-.13*bounce
   t.rotation=Quaternion.fromEulerDegrees(-13*fall,p.yaw+11*p.sign*u,86*p.sign*fall)
   t.position=v(p.at.x,p.at.y+.26*fall+.08*bounce,p.at.z)
   const s=Math.min(1,(2.65-p.age)*5)
   t.scale=v(s,s,s)
  }
 })
}
