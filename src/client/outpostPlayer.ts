import { AvatarEquippedData, AvatarShape, ColliderLayer, Entity, GltfContainer, PlayerIdentityData, Transform, engine } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { movePlayerTo, stopEmote, triggerEmote } from '~system/RestrictedActions'
import { clientState, notify } from './state'

const uniform=['soldier_upper_body','patrolOnyx_lower_body','patrolOnyx_feet'].map(name=>'assets/Models/ExodusSoldier/Patrol/'+name+'.glb')
function dress(player:Entity){
 const profile=AvatarEquippedData.getOrNull(player)?.wearableUrns ?? []
 const current=AvatarShape.getOrNull(player)?.wearables
 if(current && current.length===profile.length+3 && profile.every((v,i)=>current[i]===v) &&
    uniform.every((v,i)=>current[profile.length+i]===v))return
 AvatarShape.createOrReplace(player,{id:'',emotes:[],wearables:[...profile,...uniform]})
}
let elapsed=1
export function updateOutpostPlayer(dt:number){
 elapsed+=dt
 if(elapsed>=.35){
  elapsed=0
  dress(engine.PlayerEntity)
  for(const [player] of engine.getEntitiesWith(PlayerIdentityData)){
   if(player!==engine.PlayerEntity) dress(player)
  }
 }
 if(!active)return
 const p=Transform.getOrNull(engine.PlayerEntity)?.position
 if((active.seated && (!active.visible() || !p || Vector3.distance(p,active.spot)>.85)) ||
    (!active.seated && (active.remaining-=dt)<=0)) release()
}

type Session={desk:Entity,spot:Vector3,visible:()=>boolean,seated:boolean,remaining:number}
let active:Session|undefined
function release(){
 const previous=active
 active=undefined
 if(!previous)return
 const model=GltfContainer.getMutableOrNull(previous.desk)
 if(model)model.visibleMeshesCollisionMask=ColliderLayer.CL_PHYSICS
 if(previous.seated)void stopEmote({}).catch(()=>{})
}
export async function useDesk(screen:Entity,key:string,open:()=>void){
 if(active)return
 const desk=Transform.get(screen).parent!
 const t=Transform.get(desk)
 const p=Transform.getOrNull(engine.PlayerEntity)?.position
 if(!p){open();return}
 // Blender exports the chair behind the display on local -Z. The seated hip trails the root.
 const depth=(key==='gear'?1.98:1.1)-.37
 const spot=Vector3.add(t.position,Vector3.rotate(Vector3.create(0,.21,-depth),t.rotation))
 const facing=Vector3.add(t.position,Vector3.create(0,1.3,0))
 const visible=()=>key==='gear'?clientState.inventoryOpen:key==='badge'?clientState.badgesOpen:
  key==='mission'?clientState.missionTerminalOpen:clientState.shopOpen
 const session:Session={desk,spot,visible,seated:false,remaining:5}
 active=session
 GltfContainer.getMutable(desk).visibleMeshesCollisionMask=0
 try{
  const result=await movePlayerTo({newRelativePosition:spot,avatarTarget:facing,cameraTarget:facing,
   duration:Math.max(.25,Math.min(2.6,Vector3.distance(p,spot)/2.4))})
  if(active!==session)return
  if(!result.success){release();notify('Approach interrupted. Select the terminal again.',2);return}
  session.seated=true
  open()
  await triggerEmote({predefinedEmote:'sittingChair1'})
 }catch{
  if(active!==session)return
  release()
  if(!visible())open()
 }
}
