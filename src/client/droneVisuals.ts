import { inSession } from './sessions'
import { propHeight } from '../shared/groundNavigation'
import { playEnemyBigExplosionSound } from './audio'
import { Billboard, Entity, GltfContainer, Material, MaterialTransparencyMode, MeshRenderer, Transform, engine } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { BotState } from '../shared/schemas'
import { mutantSurfaceY } from '../shared/config'
import { clientState } from './state'

type Drone={root:Entity,model:Entity,hp:number,ready:number,hit:number,kick:number,smoke:number,arc:number,fall:number,start:Vector3}
type Effect={e:Entity,age:number,life:number,velocity:Vector3,size:number,kind:'arc'|'spark'|'smoke'|'flash'|'fire'|'wave'}
const visuals=new Map<string,Drone>()
const effects:Effect[]=[]
const crashes=new Set<Drone>()
const v=Vector3.create
function effect(kind:Effect['kind'],at:Vector3,velocity:Vector3,size:number,life:number){
 if(effects.length>=(kind==='fire'||kind==='wave'?150:120))return
 const e=engine.addEntity()
 Transform.create(e,{position:Vector3.clone(at),scale:v(size,size,size)})
 if(kind==='smoke'){
  MeshRenderer.setPlane(e)
  Billboard.create(e,{})
  Material.setPbrMaterial(e,{texture:Material.Texture.Common({src:'Images/ui/combat-smoke.png'}),albedoColor:Color4.fromHexString('#393d47cb'),transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
 }else{
  const color=Color4.fromHexString(kind==='arc'?'#50dfffff':kind==='fire'?'#ff570bff':kind==='wave'?'#ffda84ff':kind==='flash'?'#ffbd4aff':Math.random()<.55?'#b5f4ffff':'#ff892fff')
  MeshRenderer.setSphere(e)
  Material.setPbrMaterial(e,{albedoColor:color,emissiveColor:color,emissiveIntensity:kind==='arc'?6:4,castShadows:false})
 }
 effects.push({e,age:0,life,velocity,size,kind})
}
function discharge(p:Vector3,count:number){
 for(let i=0;i<count;i++){
  const a=i*2.4,r=1+Math.random()*3
  effect('spark',p,v(Math.cos(a)*r,Math.random()*4,Math.sin(a)*r),.024,.22+Math.random()*.32)
 }
 // Short branching strokes between motor and chassis.
 const side=Math.random()<.5?1:-1
 let start=Vector3.add(p,v(0,.16,0))
 for(let i=1;i<=5;i++){
  const end=Vector3.add(p,v(side*i*.18,(Math.random()-.5)*.48,(Math.random()-.5)*.36))
  effect('arc',Vector3.scale(Vector3.add(start,end),.5),Vector3.subtract(end,start),.026,.105)
  start=end
 }
}
function detonate(p:Vector3,impact:boolean){
 const k=impact?1:.58
 effect('fire',p,v(0,1,0),2.7*k,.36)
 if(impact){
  effect('wave',p,v(0,0,0),6,.34)
  playEnemyBigExplosionSound()
 }
 effect('flash',p,v(0,0,0),2.2*k,.18)
 for(let i=0;i<(impact?6:3);i++){
  const velocity=v(Math.cos(i*2.4)*2,1+i%3,Math.sin(i*2.4)*2)
  effect('fire',p,velocity,1.4*k,.36+i*.035)
  effect('smoke',p,Vector3.scale(velocity,.7),2*k,1.35+i*.1)
 }
 discharge(p,impact?26:14)
}
function animateEffects(dt:number){
 for(let i=effects.length-1;i>=0;i--){
  const fx=effects[i],t=Transform.getMutable(fx.e),u=fx.age/fx.life
  if(u>=1){engine.removeEntity(fx.e);effects.splice(i,1);continue}
  const s=fx.size*(1-u)
  if(fx.kind==='arc'){
   t.rotation=Quaternion.lookRotation(Vector3.normalize(fx.velocity))
   t.scale=v(s,s,Vector3.length(fx.velocity)*1.2)
  }else if(fx.kind==='spark'){
   fx.velocity=Vector3.add(fx.velocity,v(0,-11*dt,0))
   t.position=Vector3.add(t.position,Vector3.scale(fx.velocity,dt))
   t.rotation=Quaternion.lookRotation(Vector3.normalize(fx.velocity))
   t.scale=v(s,s,s*6)
  }else if(fx.kind==='smoke'){
   t.position=Vector3.add(t.position,Vector3.scale(fx.velocity,dt))
   const w=fx.size*(.3+u*1.6)*Math.min(1,(1-u)*3)
   t.scale=v(w,w,1)
   }else if(fx.kind==='fire'||fx.kind==='wave'){
   t.position=Vector3.add(t.position,Vector3.scale(fx.velocity,dt))
   const radius=fx.size*Math.sin(Math.PI*Math.sqrt(u))
   t.scale=v(radius,fx.kind==='wave'?.055:radius,radius)
  }else t.scale=v(s,s,s)
  fx.age+=dt
 }
}
function droneVisualSystem(dt:number){
 animateEffects(dt)
 const seen=new Set<string>(),camera=Transform.getOrNull(engine.CameraEntity)
 if(!clientState.localSolo)for(const [root,bot,pose] of inSession(BotState,Transform)){
  if(bot.family!=='drone')continue
  const id=bot.botId
  seen.add(id)
  let d=visuals.get(id)
  if(d&&d.root!==root){if(d.fall<0&&Transform.has(d.model))engine.removeEntity(d.model);visuals.delete(id);d=undefined}
  if(!d){
   if(!bot.active)continue
   const model=engine.addEntity()
   Transform.create(model,{parent:root,position:v(0,-.35,0),scale:v(1.15,1.15,1.15)})
   GltfContainer.create(model,{src:'assets/Models/Drones.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
   d={root,model,hp:bot.hp,ready:bot.attackReadyAt,hit:0,kick:0,smoke:0,arc:0,fall:-1,start:Vector3.clone(pose.position)}
   visuals.set(id,d)
  }
  const near=camera&&Vector3.distanceSquared(camera.position,pose.position)<75*75
  if(d.fall>=1)continue
  const t=Transform.getMutable(d.model)
  if(!bot.active){
   if(d.fall<0){
    d.fall=0;d.start=Vector3.clone(pose.position);t.parent=engine.RootEntity
    if(near)detonate(d.start,false)
   }
   crashes.add(d)
   continue
  }
  const ratio=bot.hp/bot.maxHp
  const center=Vector3.add(pose.position,v(0,-.28,0))
  if(near&&bot.hp<d.hp){discharge(center,7);d.hit=1;d.arc=.18}
  if(bot.attackReadyAt>d.ready&&bot.aiState==='attack'){
   d.kick=1
   if(near)effect('flash',Vector3.add(center,Vector3.rotate(v(0,0,.94),pose.rotation)),v(0,0,0),.45,.105)
  }
  d.hp=bot.hp;d.ready=bot.attackReadyAt
  const wobble=ratio<.35?Math.sin(Date.now()*.012+root)*9:0
  t.rotation=Quaternion.fromEulerDegrees(-10*d.kick+12*d.hit,0,wobble+17*d.hit*(root%2?1:-1))
  d.hit*=Math.exp(-dt*9)
  t.position=v(0,-.35+.055*d.kick,-.15*d.kick)
  d.kick*=Math.exp(-dt*14)
  if(near&&ratio<=.5){
   const severe=ratio<=.25
   if((d.smoke-=dt)<=0){
    effect('smoke',center,v(.35,1.35,0),severe?1.9:1.15,severe?1.4:1)
    d.smoke=severe?.11:.25
   }
   if((d.arc-=dt)<=0){discharge(center,severe?8:4);d.arc=(severe?.2:.52)+Math.random()*.28}
  }
 }
 // Continue the crash even when the server retires the wave mid-flight.
 for(const d of crashes){
   if(!Transform.has(d.model)){crashes.delete(d);continue}
   const t=Transform.getMutable(d.model)
   const near=camera&&Vector3.distanceSquared(camera.position,d.start)<75*75
   const ground=Math.max(mutantSurfaceY(d.start),propHeight(d.start.x,d.start.z)||0)+.22
   d.fall=Math.min(1,d.fall+dt/Math.max(.32,Math.sqrt(Math.max(0,d.start.y-ground)/8)))
   const a=d.fall
   t.position=v(d.start.x,d.start.y+(ground-d.start.y)*a*a,d.start.z)
   t.rotation=Quaternion.fromEulerDegrees(145*a,460*a,265*a)
   if(near&&(d.smoke-=dt)<=0){effect('smoke',t.position,v(.12,1,0),1.6,1.18);d.smoke=.075}
   if(a===1){
    if(near)detonate(t.position,true)
    engine.removeEntity(d.model);crashes.delete(d)
   }
 }
 for(const [id,d] of visuals)if(!seen.has(id)){
  if(d.fall<0&&Transform.has(d.model))engine.removeEntity(d.model)
  visuals.delete(id)
 }
}
export function setupDroneVisuals(){engine.addSystem(droneVisualSystem)}
