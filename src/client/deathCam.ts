import { Entity,MainCamera,PointerLock,Transform,VirtualCamera,engine } from '@dcl/sdk/ecs'
import { Quaternion,Vector3 } from '@dcl/sdk/math'
import { crossesWall } from '../shared/groundNavigation'
import { clientState } from './state'

const tips:Record<string,string>={
 melee:'Sidestep when the mutant winds up. Fire as it recovers.',
 charge:'When the King roars, move sideways to dodge the charge.',
 slam:'Leave the landing circle before the King hits the ground.',
 acid:'Strafe past the acid shot, then fire while the King recovers.',
 drone:'Break line of sight behind a building. Aim for the drone core.',
 blast:'Move away from the explosion before the fuse runs out.',
 storm:'Move toward the safe zone before the storm closes in.',
 pvp:'Change cover after firing so your opponent has to find you again.'
}
export function deathHint(cause:string){return tips[cause]??'Recharge your shield before heading back into combat.'}
type Victim={alive:boolean,joined:boolean,deaths:number,deathCause:string,deathSource:string,deathFocus:Vector3}
export const shot={active:false,progress:0,source:'',hint:''}
let camera:Entity|undefined,previous:number|undefined
let start=Vector3.Zero(),axis=Vector3.Forward(),target=Vector3.Zero()
let wasAlive=false
export function skipDeathCam(){
 if(camera!==undefined){
  if(MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity===camera)
   MainCamera.createOrReplace(engine.CameraEntity,{virtualCameraEntity:previous})
  engine.removeEntity(camera)
  camera=undefined
 }
 shot.active=false
}
export function updateDeathCam(p:Victim|null|undefined,dt:number){
 const dead=!!(clientState.joined&&p?.joined&&!p.alive&&!clientState.joining)
 if(!dead||!p){
  if(shot.active)skipDeathCam()
  wasAlive=!!(clientState.joined&&p?.alive)
  return
 }
 if(wasAlive){
  wasAlive=false
  const feet=Transform.getOrNull(engine.PlayerEntity)?.position
  if(!feet||!p.deaths)return
  clientState.scopeToggled=clientState.aiming=clientState.mapOpen=clientState.inventoryOpen=false
  clientState.memoryStoryOpen=clientState.dataStoryOpen=clientState.controlsOpen=false
  clientState.shopOpen=clientState.missionTerminalOpen=clientState.badgesOpen=false
  clientState.eliminationDismissed=false
  PointerLock.createOrReplace(engine.CameraEntity,{isPointerLocked:false})
  start=Vector3.add(feet,Vector3.create(0,1.08,0))
  const delta=Vector3.subtract(p.deathFocus??start,start)
  const flat=Vector3.create(delta.x,0,delta.z)
  axis=Vector3.length(flat)>.05?Vector3.normalize(flat):Vector3.Forward()
  target=Vector3.add(start,Vector3.scale(delta,Math.min(.58,4/Math.max(.1,Vector3.length(delta)))))
  shot.source=p.deathSource||'Hostile forces'
  shot.hint=deathHint(p.deathCause)
  shot.active=true;shot.progress=0
  previous=MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
  camera=engine.addEntity()
  Transform.create(camera,{position:start})
  VirtualCamera.create(camera,{})
  MainCamera.createOrReplace(engine.CameraEntity,{virtualCameraEntity:camera})
 }
 if(!shot.active||camera===undefined)return
 shot.progress=Math.min(1,shot.progress+dt/3.5)
 if(shot.progress>=1){skipDeathCam();return}
 const ease=1-(1-shot.progress)**3
 const distance=1.4+2.6*ease
 const t=Transform.getMutable(camera)
 // Test the entire pullback against the same walls that block gunfire.
 let back=distance
 while(back>.1&&crossesWall(start,Vector3.subtract(start,Vector3.scale(axis,back))))back-=.25
 t.position=Vector3.add(Vector3.subtract(start,Vector3.scale(axis,Math.max(0,back))),Vector3.create(0,1+ease*1.6,0))
 t.rotation=Quaternion.lookRotation(Vector3.normalize(Vector3.subtract(target,t.position)))
}
