import { Animator, Entity, GltfContainer, Material, MeshRenderer, Transform, VisibilityComponent, engine } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { WeaponId } from '../shared/config'

const models: Record<WeaponId,string> = {
  'pulse-rifle':'FPS_Rifle', 'rail-pistol':'FPS_Pistol', scattergun:'FPS_Shotgun'
}
const durations = {
  Idle:0, Walking:0, Sprinting:0, Firing:.075, Recoil:.18, Reloading:1.1,
  Inspection:2.3, Equip:.32, Unequip:.21, Aiming:.22, Empty:.36
}
type Clip = keyof typeof durations
let model: Entity | undefined
let current: WeaponId | undefined
let clip: Clip | undefined
let remaining=0, speed=0, dip=0, elapsed=0
let last:Vector3|undefined
let flash:Entity
const casings:{entity:Entity,age:number}[]=[]

function play(next:Clip,repeat=false){
  if(model===undefined || (clip===next&&!repeat))return
  Animator.playSingleAnimation(model,next,true)
  clip=next
  remaining=durations[next]
}
function load(id:WeaponId){
  if(model!==undefined)engine.removeEntity(model)
  current=id
  clip=undefined
  model=engine.addEntity()
  Transform.create(model,{parent:engine.CameraEntity})
  GltfContainer.create(model,{src:'assets/Models/FPS/'+models[id]+'.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  Animator.create(model,{states:(Object.keys(durations) as Clip[]).map(name=>({
    clip:name,loop:durations[name]===0,playing:false,speed:1,shouldReset:true
  }))})
  play('Equip')
}
function visible(e:Entity,value:boolean){
  if(VisibilityComponent.getOrNull(e)?.visible!==value)VisibilityComponent.createOrReplace(e,{visible:value})
}
export function kickViewModel(){
  if(model===undefined||clip==='Unequip')return
  play('Firing',true)
  const casing=casings.find(c=>c.age>=.48)
  if(casing)casing.age=0
}
export function emptyViewModel(){if(clip!=='Unequip')play('Empty',true)}
export function reloadViewModel(){if(clip!=='Unequip')play('Reloading',true)}
export function switchViewModel(id:WeaponId){
  if(current===id&&remaining<=0)play('Inspection')
}
export function interactViewModel(){dip=.35;elapsed=0}
export function throwViewModel(){dip=.72;elapsed=0}
export function setViewModelAim(aiming:boolean){
  if(aiming)play('Aiming')
  else if(clip==='Aiming')play('Idle')
}
export function aimingIn(){return clip==='Aiming'&&remaining>0}
function effects(dt:number,show:boolean){
  const lit=show&&clip==='Firing'&&remaining>.024
  visible(flash,lit)
  if(lit){
    const t=Transform.getMutable(flash)
    t.position=current==='rail-pistol'?Vector3.create(.05,-.007,.663):current==='scattergun'?Vector3.create(.007,-.031,1.113):Vector3.create(.024,-.032,1.035)
    t.scale=Vector3.create(.039,.038,.084)
  }
  for(const c of casings){
    c.age=show?c.age+dt:1
    visible(c.entity,c.age<.48)
    if(c.age>=.48)continue
    const t=Transform.getMutable(c.entity),a=c.age
    t.position=Vector3.create(.18+1.3*a,-.094+.79*a-3.8*a*a,.48-.24*a)
    t.rotation=Quaternion.fromEulerDegrees(a*810,14,a*940)
  }
}
export function setupFirstPersonViewModel(weapon:()=>WeaponId,show:()=>boolean){
  flash=engine.addEntity()
  Transform.create(flash,{parent:engine.CameraEntity})
  MeshRenderer.setSphere(flash)
  Material.setPbrMaterial(flash,{albedoColor:Color4.fromHexString('#fff0a0ff'),emissiveColor:Color4.fromHexString('#ff7722ff'),emissiveIntensity:4})
  visible(flash,false)
  for(let i=0;i<4;i++){
    const entity=engine.addEntity()
    Transform.create(entity,{parent:engine.CameraEntity,scale:Vector3.create(.009,.024,.009)})
    MeshRenderer.setCylinder(entity)
    Material.setPbrMaterial(entity,{albedoColor:Color4.fromHexString('#bd8637ff'),metallic:.74,roughness:.3})
    visible(entity,false)
    casings.push({entity,age:1})
  }
  engine.addSystem(dt=>{
    remaining=Math.max(0,remaining-dt)
    const active=show()
    effects(dt,active)
    if(!active){
      if(model!==undefined&&clip){Transform.getMutable(model).position.y=0;visible(model,false);Animator.stopAllAnimations(model,true);clip=undefined}
      last=undefined;speed=0;dip=0
      return
    }
    const id=weapon()
    if(model===undefined||!clip){
      if(current!==id||model===undefined)load(id)
      else {visible(model,true);play('Equip')}
    }else if(clip==='Unequip'){
      if(!remaining)load(id)
      return
    }else if(id!==current){play('Unequip');return}
    const p=Transform.getOrNull(engine.PlayerEntity)?.position
    if(p){
      const v=last?Math.hypot(p.x-last.x,p.z-last.z)/Math.max(dt,.001):0
      speed+=((v<18?v:0)-speed)*Math.min(1,dt*10)
      last=Vector3.clone(p)
    }
    if(dip>0&&model!==undefined){
      elapsed+=dt
      const t=Transform.getMutable(model)
      t.position.y=-.25*Math.sin(Math.PI*Math.min(1,elapsed/dip))
      if(elapsed>=dip){dip=0;t.position.y=0}
    }
    if(remaining>0)return
    if(clip==='Firing'){play('Recoil');return}
    play(speed>(clip==='Sprinting'?5:5.5)?'Sprinting':speed>.35?'Walking':'Idle')
  })
}

