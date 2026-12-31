import {
  AvatarAnchorPointType,
  AvatarAttach,
  CameraMode,
  CameraType,
  Entity,
  GltfContainer,
  Material,
  MeshRenderer,
  PlayerIdentityData,
  Transform,
  engine
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { PlayerState, TaxiState } from '../shared/schemas'
import { taxiActive } from './taxiDrive'
import { isInsideOutpost } from '../shared/config'
import { gunId, gunStats, gunBase, type GunId } from '../shared/arsenal'
import { worldGuns } from './gunVisuals'
import { clientState } from './state'
import { getLocalSoloPlayer } from './localSolo'

type WearableGun = { root: Entity; gripPivot: Entity; model: Entity; muzzleFlash: Entity; parts: Entity[]; weapon: GunId | ''; firingUntil:number }

const guns = new Map<string, WearableGun>()
let elapsed = 0

function gunPart(parent: Entity, position: Vector3, scale: Vector3, color: string, cylinder = false) {
  const entity = engine.addEntity()
  Transform.create(entity, { position, scale, parent })
  if (cylinder) MeshRenderer.setCylinder(entity, .5, .5); else MeshRenderer.setBox(entity)
  Material.setPbrMaterial(entity, { albedoColor: Color4.fromHexString(color), metallic: .7, roughness: .34 })
  return entity
}

function createGun(address: string) {
  const root = engine.addEntity()
  // AvatarAttach owns the hand transform. All weapon GLBs use a palm origin.
  Transform.create(root, {})
  AvatarAttach.create(root, { avatarId: address, anchorPointId: AvatarAnchorPointType.AAPT_RIGHT_HAND })
  const gripPivot = engine.addEntity()
  Transform.create(gripPivot, { parent: root, scale: Vector3.create(.001,.001,.001) })

  const model = engine.addEntity()
  Transform.create(model, { parent: gripPivot, position: Vector3.create(0,0,0), rotation: Quaternion.fromEulerDegrees(0,-90,0), scale: Vector3.create(.8,.8,.8) })


  // Muzzle flash follows the independent weapon pivot as well.
  const muzzleFlash=gunPart(gripPivot,Vector3.create(0,.02,.86),Vector3.create(.001,.001,.001),'#ffb020ff')
  Material.setPbrMaterial(muzzleFlash,{albedoColor:Color4.fromHexString('#fff2a0ff'),emissiveColor:Color4.fromHexString('#ff5a00ff'),emissiveIntensity:12,metallic:0,roughness:.1})
  const record={root,gripPivot,model,muzzleFlash,parts:[root,gripPivot,model,muzzleFlash],weapon:'' as GunId|'',firingUntil:0}
  guns.set(address,record)
  return record
}

function applyWeaponModel(gun:WearableGun, weapon:Exclude<GunId,'empty'>){
  if(gun.weapon===weapon)return
  gun.weapon=weapon
  const model=Transform.getMutable(gun.model)
  const asset=worldGuns[weapon]
  GltfContainer.createOrReplace(gun.model,{src:asset.world,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  model.position=Vector3.Zero()
  model.rotation=Quaternion.Identity()
  model.scale=Vector3.One()
  Transform.getMutable(gun.muzzleFlash).position=Vector3.add(model.position,Vector3.create(asset.muzzle[0],asset.muzzle[1],asset.muzzle[2]))
}

function removeGun(address:string){previous.delete(address);const gun=guns.get(address);if(!gun)return;for(const entity of [...gun.parts].reverse())engine.removeEntity(entity);guns.delete(address)}

function syncedStateFor(address:string){
  for(const[,candidate]of engine.getEntitiesWith(PlayerState))if(candidate.playerId.toLowerCase()===address)return candidate
  return undefined
}

function setGunVisible(gun:WearableGun,visible:boolean){
  Transform.getMutable(gun.gripPivot).scale=visible?Vector3.create(1,1,1):Vector3.create(.001,.001,.001)
}

export function triggerAvatarWeaponFire(address:string){
  const key=address.toLowerCase(),gun=guns.get(key)
  if(!gun)return
  if(gun.weapon&&gun.weapon!=='empty'&&Transform.get(gun.gripPivot).scale.x>.1){
    const base=gunBase(gun.weapon)
    const src=base==='rail-pistol'?'assets/Models/FPS/SpentPistol.glb':base==='scattergun'?'assets/Models/FPS/SpentShotgun.glb':'assets/Models/FPS/SpentRifle.glb'
    ejectCase(gun,src)
  }
  gun.firingUntil=Date.now()+210
  animateGun(gun)
}

// Bound third-person brass independently from the first-person camera pool.
const brass:{entity:Entity,gun:WearableGun,age:number,spin:number}[]=[]
function ejectCase(gun:WearableGun,src:string){
  if(brass.length>=16)return
  const entity=engine.addEntity()
  Transform.create(entity,{parent:gun.gripPivot,position:Vector3.add(Transform.get(gun.model).position,Vector3.create(.04,.07,.05))})
  GltfContainer.create(entity,{src,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  brass.push({entity,gun,age:0,spin:720+Math.random()*420})
}
function animateBrass(dt:number){
  for(let i=brass.length-1;i>=0;i--){
    const b=brass[i],t=b.age+=dt
    const model=Transform.getOrNull(b.gun.model)
    if(!model||t>=.55){
      if(Transform.has(b.entity))engine.removeEntity(b.entity)
      brass.splice(i,1)
      continue
    }
    const pose=Transform.getMutable(b.entity)
    pose.position=Vector3.add(model.position,Vector3.create(.04+1.45*t,.07+1.3*t-4.905*t*t,.05-.55*t))
    pose.rotation=Quaternion.fromEulerDegrees(90+t*b.spin,22+t*520,t*b.spin*.7)
  }
}

function animateGun(gun:WearableGun,outpost=false){
  const age=Math.max(0,Date.now()+210-gun.firingUntil)
  const kick=Math.max(0,1-age/210)**2*((gun.weapon==='scattergun'||gun.weapon==='nova')?1.35:(gun.weapon==='rail-pistol'||gun.weapon==='talon')?.75:1)
  const flare=Math.max(0,1-age/((gun.weapon==='scattergun'||gun.weapon==='nova')?85:62))
  const pivot=Transform.getMutable(gun.gripPivot)
  // The 480 ms shooting clips point hand +Y downrange and +Z upward.
  // Roll the receiver upright, then pitch the barrel onto the firing axis.
  const shooting=gun.firingUntil>0 && age<480
  // At rest the right hand hangs vertically. Align the barrel with the
  // fingers, keeping a small forward angle clear of the thigh.
  const pitch=outpost ? -72 : shooting ? -90-Math.min(2,2*kick) : 0
  pivot.rotation=Quaternion.fromEulerDegrees(pitch,0,180)
  pivot.position=Vector3.create(0,-.018*kick,0)
  Transform.getMutable(gun.muzzleFlash).scale=Vector3.create(.14*flare,.14*flare,.32*flare)
}

const packs=new Map<string,{root:Entity,jets:Entity[],last:number,until:number}>()
function wearPack(address:string,boostId:number){
 let pack=packs.get(address)
 if(!pack){
  const root=engine.addEntity()
  Transform.create(root)
  AvatarAttach.create(root,{avatarId:address,anchorPointId:AvatarAnchorPointType.AAPT_SPINE2})
  const body=engine.addEntity()
  Transform.create(body,{parent:root,position:Vector3.create(0,-.36,-.24),scale:Vector3.create(.7,.7,.7)})
  GltfContainer.create(body,{src:'assets/Models/YardJet.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  const jets=[-1,1].map(side=>{
   const e=gunPart(body,Vector3.create(.32*side,-.28,0),Vector3.Zero(),'#30deffff',true)
   Material.setPbrMaterial(e,{emissiveColor:Color4.fromHexString('#3ddcffff'),emissiveIntensity:5})
   return e
  })
  pack={root,jets,last:boostId,until:0}
  packs.set(address,pack)
 }
 if(boostId!==pack.last){pack.last=boostId;pack.until=Date.now()+360}
 for(const e of pack.jets)Transform.getMutable(e).scale=Date.now()<pack.until?Vector3.create(.12,.66,.12):Vector3.Zero()
}
// Only a dry, occupied slot becoming empty while alive is a discard.
// Changing slots, dying, restoring a starter loadout and swapping guns do not throw.
const previous=new Map<string,{slot:string,gun:GunId}>()
const throws:{entity:Entity,start:Vector3,velocity:Vector3,rotation:Quaternion,scale:Vector3,age:number}[]=[]
function observeDiscard(address:string,avatar:Entity,gun:WearableGun,state:NonNullable<ReturnType<typeof syncedStateFor>>,fps=false){
  const before=previous.get(address),w=gunStats(state)
  previous.delete(address)
  if(!state.alive||!state.joined)return
  if(w.gunId!=='empty'){
    if(!state[w.magazineField]&&!state[w.ammoField])previous.set(address,{slot:w.id,gun:w.gunId})
    return
  }
  if(!before||before.slot!==w.id||before.gun!==gun.weapon)return
  const pose=Transform.getOrNull(fps?engine.CameraEntity:avatar)
  const src=GltfContainer.getOrNull(gun.model)?.src
  if(!pose||!src)return
  const mesh=Transform.get(gun.model)
  const start=Vector3.add(pose.position,Vector3.rotate(Vector3.create(.18,fps?-.16:1.18,.64),pose.rotation))
  const velocity=Vector3.add(Vector3.rotate(Vector3.create(.94,0,2.55),pose.rotation),Vector3.create(0,1.74,0))
  const rotation=Quaternion.multiply(pose.rotation,mesh.rotation)
  const entity=engine.addEntity()
  Transform.create(entity,{position:start,rotation,scale:mesh.scale})
  GltfContainer.create(entity,{src,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  throws.push({entity,start,velocity,rotation,scale:Vector3.clone(mesh.scale),age:0})
}
function animateDiscards(dt:number){
  for(let i=throws.length-1;i>=0;i--){
    const item=throws[i],t=item.age+=dt
    if(t>=.72){engine.removeEntity(item.entity);throws.splice(i,1);continue}
    const pose=Transform.getMutable(item.entity)
    pose.position=Vector3.add(item.start,Vector3.scale(item.velocity,t))
    pose.position.y-=4.905*t*t
    pose.rotation=Quaternion.multiply(Quaternion.fromEulerDegrees(490*t,195*t,-270*t),item.rotation)
    pose.scale=Vector3.scale(item.scale,Math.min(1,(.72-t)/.18))
  }
}
export function setupAvatarWeapons(){
  engine.addSystem((dt)=>{
    animateDiscards(dt)
    animateBrass(dt)
    for(const gun of guns.values())if(gun.firingUntil){animateGun(gun);if(Date.now()>=gun.firingUntil)gun.firingUntil=0}
    elapsed+=dt;if(elapsed<.12)return;elapsed=0
    const localAddress=getPlayer()?.userId.toLowerCase()??'',present=new Set<string>()

    // AvatarModifierArea hides the avatar, but attached GLBs are independent.
    // Omit weapons and jetpacks throughout the ride, including local boarding.
    const drivers=new Set<string>()
    if(taxiActive()&&localAddress)drivers.add(localAddress)
    for(const [,vehicle] of engine.getEntitiesWith(TaxiState)){
      for(const occupant of [vehicle.driver,vehicle.front,vehicle.rearLeft,vehicle.rearRight])if(occupant)drivers.add(occupant.toLowerCase())
    }
    const equipped=new Set<string>()
    for(const [,p] of engine.getEntitiesWith(PlayerState)){
      if(!p.jetpack||!p.alive||!p.joined)continue
      const id=p.playerId.toLowerCase()
      if(drivers.has(id))continue
      if(id===localAddress&&CameraMode.getOrNull(engine.CameraEntity)?.mode!==CameraType.CT_THIRD_PERSON)continue
      wearPack(id,p.boostId)
      equipped.add(id)
    }
    for(const [id,pack] of packs)if(!equipped.has(id)){engine.removeEntityWithChildren(pack.root);packs.delete(id)}
    // Remote avatars: only the right-hand world weapon is rendered. The FPS hands/viewmodel
    // lives in viewmodel.ts and is never replicated or attached to another avatar.
    for(const[avatarEntity,identity]of engine.getEntitiesWith(PlayerIdentityData)){
      const address=identity.address.toLowerCase();if(!address||address===localAddress||drivers.has(address))continue
      const state=syncedStateFor(address)
      if(!state?.joined)continue
      present.add(address)
      const gun=guns.get(address)??createGun(address)
      observeDiscard(address,avatarEntity,gun,state)
      const weapon=gunId(state)
      setGunVisible(gun,!!state.alive && weapon!=='empty')
      if(weapon==='empty')continue
      applyWeaponModel(gun,weapon)
      const feet=Transform.getOrNull(avatarEntity)?.position
      animateGun(gun,!!feet && isInsideOutpost(feet))
    }

    // Local avatar: attach the same synchronized right-hand weapon so the player can see
    // their own avatar carrying it in third person. Hide it in first person to keep the
    // dedicated FPS hands/gun model clean and local-only.
    if(localAddress&&!drivers.has(localAddress)){
      const state=clientState.localSolo?getLocalSoloPlayer():syncedStateFor(localAddress)
      if(state?.joined || (clientState.localSolo && clientState.joined)){
        present.add(localAddress)
        const gun=guns.get(localAddress)??createGun(localAddress)
        const cameraMode=CameraMode.getOrNull(engine.CameraEntity)?.mode
        const thirdPerson=cameraMode===CameraType.CT_THIRD_PERSON || (clientState.insideOutpost && (clientState.mobileThirdPerson || cameraMode===undefined))
        if(state)observeDiscard(localAddress,engine.PlayerEntity,gun,state,!thirdPerson)
        const weapon=state?gunId(state):'empty'
        setGunVisible(gun,(state?.alive ?? true)&&thirdPerson&&weapon!=='empty')
        if(weapon!=='empty'){
          applyWeaponModel(gun,weapon)
          animateGun(gun,clientState.insideOutpost)
        }
      }
    }

    for(const address of guns.keys())if(!present.has(address))removeGun(address)
  })
}
