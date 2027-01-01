import { Animator, Entity, GltfContainer, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent, engine } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { gunBase, type GunId } from '../shared/arsenal'
import { gunVisuals } from './gunVisuals'
type LoadedGun = Exclude<GunId,'empty'>
const models:Record<LoadedGun,string>={
  'pulse-rifle':'assets/Models/FPS/FPS_Rifle.glb','rail-pistol':'assets/Models/FPS/FPS_Pistol.glb',
  scattergun:'assets/Models/FPS/FPS_Shotgun.glb',
  viper:gunVisuals.viper.fps,spectre:gunVisuals.spectre.fps,nova:gunVisuals.nova.fps,
  talon:gunVisuals.talon.fps,arc:gunVisuals.arc.fps
}
const durations = {
  Idle:0, Walking:0, Sprinting:0, Firing:.075, Recoil:.18, Reloading:1.1,
  Inspection:2.3, Equip:.32, Unequip:.21, Aiming:.22, Empty:.36
}
type Clip = keyof typeof durations
let model: Entity | undefined
let current: LoadedGun | undefined
let clip: Clip | undefined
let remaining=0, speed=0, dip=0, elapsed=0
let last:Vector3|undefined
const basicProfiles = {
 'pulse-rifle': {caseSrc:'assets/Models/FPS/SpentRifle.glb',flashSrc:'Images/ui/flash-rifle.png',muzzle:[.024,-.032,1.035],port:[.166,-.072,.51],size:.29,duration:.062,speed:1.42},
 'rail-pistol': {caseSrc:'assets/Models/FPS/SpentPistol.glb',flashSrc:'Images/ui/flash-pistol.png',muzzle:[.05,-.007,.663],port:[.105,-.024,.49],size:.14,duration:.047,speed:1.13},
 scattergun: {caseSrc:'assets/Models/FPS/SpentShotgun.glb',flashSrc:'Images/ui/flash-shotgun.png',muzzle:[.007,-.031,1.113],port:[.175,-.079,.52],size:.41,duration:.074,speed:.94}
}
const shotProfiles = {
 ...basicProfiles,
 viper:{...basicProfiles['pulse-rifle'],muzzle:[.052,-.038,.92],size:.21,duration:.041},
 spectre:{...basicProfiles['pulse-rifle'],muzzle:[-.042,-.018,1.323],size:.44,duration:.082},
 nova:{...basicProfiles.scattergun,muzzle:[.007,-.031,1.113],size:.39},
 talon:{...basicProfiles['rail-pistol'],muzzle:[.037,-.005,.731],size:.24},
 arc:{...basicProfiles['pulse-rifle'],muzzle:[.009,-.03,1.1],size:.32}
}
let rig:Entity,phase=0,stride=0,recoil=0,kickSide=0
const muzzleFX:{e:Entity,age:number,life:number,smoke:boolean,x:number,y:number,z:number,dx:number,dy:number,dz:number,size:number}[]=[]
function animateRig(dt:number,running:boolean){
  const t=Transform.getMutable(rig)
  // Keep the same grip pose while moving. Only the shared camera rig moves,
  // so the hands and weapon cannot get out of phase when speed fluctuates.
  const pace=clip==='Idle'?Math.min(1,Math.max(0,(speed-.2)/2.8)):0
  const target=pace*(running?1:.4)
  const stepTime=Math.min(.05,dt)
  stride+=(target-stride)*(1-Math.exp(-stepTime*12))
  phase=(phase+stepTime*Math.min(11,speed*1.4))%(Math.PI*2)
  const sway=Math.sin(phase),step=Math.cos(phase*2),a=stride
  const weight=current==='spectre'?1.28:current==='viper'?.82:current&&gunBase(current)==='scattergun'?1.12:current&&gunBase(current)==='rail-pistol'?.76:1
  const kick=recoil*(1-Math.exp(-flashAge*115))*Math.exp(-flashAge*16)
  t.position=Vector3.create(.007*sway*a*weight,(-.007+.004*step)*a+.004*kick,-.004*a-.018*kick)
  t.rotation=Quaternion.fromEulerDegrees((.42+step*.24)*a-1.5*kick,a*sway*.42+kickSide*kick,(-.8+.6*sway)*a*weight+kickSide*kick*.7)
}
// Sample the same camera-relative barrel used by the flash, including sprint sway.
export function muzzlePosition(id:string){
  if(!current||(id!==current&&id!==gunBase(current))||!clip||model===undefined)return
  const cam=Transform.getOrNull(engine.CameraEntity),pose=Transform.getOrNull(rig)
  if(!cam||!pose)return
  const p=shotProfiles[current].muzzle
  const offset=Vector3.add(pose.position,Vector3.rotate(Vector3.create(p[0],p[1],p[2]),pose.rotation))
  return Vector3.add(cam.position,Vector3.rotate(offset,cam.rotation))
}
function emitMuzzle(id:LoadedGun){
  const profile=shotProfiles[id],p=profile.muzzle
  const base=gunBase(id)
  let sparks=base==='scattergun'?10:base==='pulse-rifle'?6:4,clouds=base==='scattergun'?3:2
  for(const fx of muzzleFX){
    if(fx.age<fx.life||(fx.smoke?clouds:sparks)<=0)continue
    if(fx.smoke)clouds--;else sparks--
    const angle=Math.random()*Math.PI*2
    fx.age=0;fx.life=fx.smoke?.32+Math.random()*.23:.065+Math.random()*.085
    fx.x=p[0];fx.y=p[1];fx.z=p[2]
    fx.dx=Math.cos(angle)*(fx.smoke?.12:1.15)
    fx.dy=fx.smoke?.17+Math.random()*.2:Math.sin(angle)*1.15
    fx.dz=fx.smoke?.33:1+Math.random()*2
    fx.size=fx.smoke?profile.size*(.51+Math.random()*.52):.004+Math.random()*.004
  }
}
const flashes=new Map<LoadedGun,Entity>()
const casings:{entity:Entity,id:LoadedGun,age:number,spin:number,lift:number}[]=[]
let flashAge=1,flashAngle=0

function play(next:Clip,repeat=false){
  if(model===undefined || (clip===next&&!repeat))return
  Animator.playSingleAnimation(model,next,true)
  clip=next
  remaining=durations[next]
}
function load(id:LoadedGun){
  if(model!==undefined)engine.removeEntity(model)
  current=id
  clip=undefined
  model=engine.addEntity()
  Transform.create(model,{parent:rig})
  GltfContainer.create(model,{src:models[id],visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  Animator.create(model,{states:(Object.keys(durations) as Clip[]).map(name=>({
    clip:name,loop:durations[name]===0,playing:false,speed:1,shouldReset:true
  }))})
  play('Equip')
}
function visible(e:Entity,value:boolean){
  if(VisibilityComponent.getOrNull(e)?.visible!==value)VisibilityComponent.createOrReplace(e,{visible:value})
}
export function kickViewModel(){
  if(model===undefined||!clip||clip==='Unequip')return
  play('Firing',true)
  recoil=current==='spectre'?1.65:current==='viper'?.58:current==='nova'?1.16:current==='arc'?.78:current==='scattergun'?1.4:current==='rail-pistol'?.8:1
  kickSide=Math.random()*.9-.45
  if(current)emitMuzzle(current)
  flashAge=0
  flashAngle=Math.random()*360
  const casing=casings.find(c=>c.id===current&&c.age>=.48)
  if(casing){
    casing.age=0
    casing.spin=740+Math.random()*460
    casing.lift=.9+Math.random()*.42
  }
  effects(0,true)
}
export function emptyViewModel(){if(clip!=='Unequip')play('Empty',true)}
export function reloadViewModel(){if(clip!=='Unequip')play('Reloading',true)}
export function switchViewModel(id:GunId){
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
  if(!show)flashAge=1
  for(const fx of muzzleFX){
    if(!show)fx.age=fx.life
    visible(fx.e,fx.age<fx.life)
    if(fx.age>=fx.life)continue
    const t=Transform.getMutable(fx.e),a=fx.age,f=a/fx.life
    t.position=Vector3.create(fx.x+fx.dx*a,fx.y+fx.dy*a-(fx.smoke?0:3*a*a),fx.z+fx.dz*a)
    const size=fx.size*(fx.smoke?(.2+1.5*f)*Math.min(1,(1-f)*3):1-f)
    t.scale=Vector3.create(size,size,fx.smoke?1:size*6)
    t.rotation=fx.smoke?Quaternion.fromEulerDegrees(0,0,fx.dx*900+a*75):Quaternion.lookRotation(Vector3.create(fx.dx,fx.dy,fx.dz))
    fx.age+=dt
  }
  for(const [id,e] of flashes){
    const profile=shotProfiles[id]
    const lit=show&&id===current&&clip==='Firing'&&flashAge<profile.duration
    visible(e,lit)
    if(!lit)continue
    const t=Transform.getMutable(e),p=profile.muzzle
    const size=profile.size*(.9+.14*Math.sin(flashAngle))*Math.pow(1-flashAge/profile.duration,.7)
    t.position=Vector3.create(p[0],p[1],p[2])
    t.rotation=Quaternion.fromEulerDegrees(0,0,flashAngle)
    t.scale=Vector3.create(size,size,1)
  }
  flashAge+=dt
  for(const c of casings){
    if(!show)c.age=1
    visible(c.entity,c.age<.48)
    if(c.age>=.48)continue
    const t=Transform.getMutable(c.entity),a=c.age,p=shotProfiles[c.id]
    t.position=Vector3.create(p.port[0]+p.speed*a,p.port[1]+c.lift*a-4.905*a*a,p.port[2]-.29*a)
    t.rotation=Quaternion.fromEulerDegrees(90+a*c.spin,15+a*340,a*c.spin*.77)
    c.age+=dt
  }
}
export function setupFirstPersonViewModel(weapon:()=>GunId,show:()=>boolean,shift:()=>boolean){
  rig=engine.addEntity()
  Transform.create(rig,{parent:engine.CameraEntity})
  const haze=Material.Texture.Common({src:'Images/ui/combat-smoke.png'})
  for(let i=0;i<24;i++){
    const e=engine.addEntity(),smoke=i<9
    Transform.create(e,{parent:rig})
    if(smoke){
      MeshRenderer.setPlane(e)
      Material.setPbrMaterial(e,{texture:haze,albedoColor:Color4.fromHexString('#cad5df52'),transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
    }else{
      MeshRenderer.setSphere(e)
      Material.setPbrMaterial(e,{emissiveColor:Color4.fromHexString('#ff9c39ff'),emissiveIntensity:5,castShadows:false})
    }
    visible(e,false)
    muzzleFX.push({e,smoke,age:1,life:0,x:0,y:0,z:0,dx:0,dy:0,dz:0,size:0})
  }
  for(const id of Object.keys(shotProfiles) as LoadedGun[]){
    const profile=shotProfiles[id],e=engine.addEntity()
    Transform.create(e,{parent:rig})
    MeshRenderer.setPlane(e)
    const texture=Material.Texture.Common({src:profile.flashSrc})
    Material.setPbrMaterial(e,{texture,emissiveTexture:texture,emissiveColor:Color4.White(),emissiveIntensity:2.2,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
    visible(e,false)
    flashes.set(id,e)
    for(let i=0;i<(id==='viper'?7:gunBase(id)==='pulse-rifle'?5:3);i++){
      const entity=engine.addEntity()
      Transform.create(entity,{parent:rig})
      GltfContainer.create(entity,{src:profile.caseSrc,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
      visible(entity,false)
      casings.push({entity,id,age:1,spin:0,lift:0})
    }
  }
  engine.addSystem(dt=>{
    remaining=Math.max(0,remaining-dt)
    const id=weapon()
    const active=show() && id!=='empty'
    if(!active)effects(dt,false)
    if(!active){
      if(model!==undefined&&clip){Transform.getMutable(model).position.y=0;visible(model,false);Animator.stopAllAnimations(model,true);clip=undefined}
      last=undefined;speed=0;dip=0;stride=0;recoil=0;animateRig(0,false)
      return
    }
    effects(dt,true)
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
      speed+=((v<36?Math.min(v,12):0)-speed)*(1-Math.exp(-dt*12))
      last=Vector3.clone(p)
    }
    const running=shift()
    animateRig(dt,running)
    if(dip>0&&model!==undefined){
      elapsed+=dt
      const t=Transform.getMutable(model)
      t.position.y=-.25*Math.sin(Math.PI*Math.min(1,elapsed/dip))
      if(elapsed>=dip){dip=0;t.position.y=0}
    }
    if(remaining>0)return
    if(clip==='Firing'){play('Recoil');return}
    play('Idle')
  })
}

