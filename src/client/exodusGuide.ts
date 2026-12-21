import { AvatarShape, Transform, InputAction, engine, pointerEventsSystem, MeshRenderer, Material } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { clientState } from './state'

// Wearable URNs correspond to the four user-provided marketplace references.
const wearables=[
 'urn:decentraland:matic:collections-v2:0xac932751992fe921f9d3944729d204491278dd64:105312291668557186697918027683670432318895095400549111254310977558',
 'urn:decentraland:matic:collections-v2:0xac932751992fe921f9d3944729d204491278dd64:33',
 'urn:decentraland:matic:collections-v2:0x3786b880f988b04c8f7a88443b25c777bcfb325e:746',
 'urn:decentraland:matic:collections-v2:0x7cf465d90bcb0c7da69757e6ba029123cf9b64db:0'
]
export const guideEmoteUrns={
 waiting:'urn:decentraland:matic:collections-v2:0x8fc19bad393947590caf8adf27afaf74b6e099a5:262',
 greeting:'urn:decentraland:matic:collections-v2:0x8ac9d70106cc01e4aa74b1a79d4be1e87f58c59d:1053122916685571866979180276836704323188950954005491112543109779540',
 talking:'urn:decentraland:matic:collections-v2:0xdc85f7d1004877c52257a29755690328e2577f2d:0'
}
let created=false
export function setupExodusGuide(){
 if(created)return
 created=true
 const npc=engine.addEntity()
 // Player spawn ~97.75, 1.2, 102.1. The guide stands ahead toward +Z.
 Transform.create(npc,{position:Vector3.create(97.75,1.2,106.4),rotation:Quaternion.fromEulerDegrees(0,180,0)})
 AvatarShape.create(npc,{id:'exodus-soldier-guide',name:'EXODUS SOLDIER GUIDE',bodyShape:'urn:decentraland:off-chain:base-avatars:BaseMale',wearables,emotes:[]})
 // Use a separate clickable proxy; AvatarShape meshes aren't guaranteed to receive clicks.
 const target=engine.addEntity()
 Transform.create(target,{parent:npc,position:Vector3.create(0,1,0),scale:Vector3.create(1.05,1.85,.8)})
 MeshRenderer.setBox(target)
 Material.setBasicMaterial(target,{diffuseColor:Color4.fromHexString('#00000000')})
 pointerEventsSystem.onPointerDown({entity:target,opts:{button:InputAction.IA_PRIMARY,hoverText:'Click on me to talk',maxDistance:7}},()=>{
  if(clientState.welcomeOpen||clientState.cinematicActive||!clientState.joined)return
  clientState.guidePage=0;clientState.guideOpen=true
  clientState.badgesOpen=false;clientState.missionTerminalOpen=false
  clientState.shopOpen=false;clientState.inventoryOpen=false
 })
}
