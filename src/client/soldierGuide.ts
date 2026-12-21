import { AvatarShape, ColliderLayer, InputAction, MeshCollider, MeshRenderer, Material, TextShape, Transform, engine, pointerEventsSystem } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { clientState, notify } from './state'

export const guideState = {open:false,step:0}
let installed=false
const IDLE='urn:decentraland:matic:collections-v2:0x8fc19bad393947590caf8adf27afaf74b6e099a5:0'
const GREET='urn:decentraland:matic:collections-v2:0x8ac9d70106cc01e4aa74b1a79d4be1e87f58c59d:10'
const TALK='urn:decentraland:matic:collections-v2:0xdc85f7d1004877c52257a29755690328e2577f2d:0'
// Helmet is skinned to Avatar_Head inside the jacket. Do not equip a second copy.
const WEARABLES=[
 'assets/Models/ExodusSoldier/Patrol/patrolOnyx_upper_body.glb',
 'assets/Models/ExodusSoldier/Patrol/patrolOnyx_lower_body.glb',
 'assets/Models/ExodusSoldier/Patrol/patrolOnyx_feet.glb'
]
function bridgeBoard(){
 // Read from the north exit, looking toward increasing Z.
 const frame=engine.addEntity()
 Transform.create(frame,{position:Vector3.create(98,1.05,140)})
 function beam(x:number,y:number,z:number,w:number,h:number,d:number,color:string,angle=0){
  const e=engine.addEntity()
  Transform.create(e,{parent:frame,position:Vector3.create(x,y,z),scale:Vector3.create(w,h,d),rotation:Quaternion.fromEulerDegrees(0,0,angle)})
  MeshRenderer.setBox(e)
  Material.setPbrMaterial(e,{albedoColor:Color4.fromHexString(color),metallic:.45,roughness:.36})
 }
 const steel='#49525fff',red='#fc2030ff'
 for(const x of [-1.15,1.15])beam(x,.8,.08,.12,1.6,.12,steel)
 beam(0,1.88,0,3.55,1.32,.17,steel)
 beam(0,1.88,-.095,3.43,1.2,.05,'#090f19ff')
 for(const y of [1.34,2.42])beam(0,y,-.13,3.22,.045,.025,red)
 beam(1,1.73,-.14,.94,.105,.03,red)
 for(const sign of [-1,1])beam(1.32,1.73+sign*.144,-.14,.46,.105,.03,red,-sign*42)
 function label(text:string,x:number,y:number,size:number,color:string){
  const e=engine.addEntity()
  Transform.create(e,{parent:frame,position:Vector3.create(x,y,-.15)})
  TextShape.create(e,{text,fontSize:size,textColor:Color4.fromHexString(color)})
 }
 label('PROJECT EXODUS',0,2.18,1.65,'#ff5252ff')
 label('BRIDGE',-.54,1.73,3.5,'#ffffffff')
}
let avatar:any
let hitbox:any
let animStart=0
let lastExpression=''
function animate(expression:string){
 if(!avatar||lastExpression===expression)return
 const a=AvatarShape.getMutableOrNull(avatar)
 if(a){a.expressionTriggerId=expression;a.expressionTriggerTimestamp=Date.now()}
 lastExpression=expression
}
export function guideOpen(){
 if(clientState.welcomeOpen||clientState.cinematicActive)return
 guideState.open=true;guideState.step=0;animStart=Date.now();animate(GREET)
 clientState.badgesOpen=false;clientState.missionTerminalOpen=false
}
export function guideClose(){guideState.open=false;animate(IDLE)}
export function guideNext(){
 if(!guideState.open)return
 if(guideState.step>=4){guideClose();return}
 guideState.step=Math.min(4,guideState.step+1)
 notify('Soldier Guide: briefing '+(guideState.step+1)+'/5',1)
 animate(TALK)
}
export function setupSoldierGuide(){
 if(installed)return
 installed=true
 avatar=engine.addEntity()
 Transform.create(avatar,{position:Vector3.create(97.75,1.2,106.0),rotation:Quaternion.fromEulerDegrees(0,180,0)})
 AvatarShape.create(avatar,{id:'exodus-soldier-guide',name:'EXODUS SOLDIER GUIDE',bodyShape:'urn:decentraland:off-chain:base-avatars:BaseMale',showOnlyWearables:false,
  wearables:WEARABLES,
  emotes:[IDLE,GREET,TALK]
 })
 bridgeBoard()
 // AvatarShape is not a pointer-collidable mesh. A separate, invisible
 // pointer collider is essential for DCL NPC clicks and E interaction.
 hitbox=engine.addEntity()
 Transform.create(hitbox,{position:Vector3.create(97.75,2.2,106.0),scale:Vector3.create(1.15,2.25,0.9)})
 MeshRenderer.setBox(hitbox)
 MeshCollider.setBox(hitbox,ColliderLayer.CL_POINTER)
 Material.setPbrMaterial(hitbox,{albedoColor:Color4.fromHexString('#00000000')})
 // v83: compact racing-style all-caps marker; per-client persistence.
 const marker=engine.addEntity()
 Transform.create(marker,{position:Vector3.create(97.75,4.08,106.0)})
 TextShape.create(marker,{
  text:'CLICK FOR INFO',fontSize:2.15,
  textColor:Color4.fromHexString('#38eaffff'),
  outlineColor:Color4.fromHexString('#05222fff'),outlineWidth:0.18
 })
 const halo=engine.addEntity()
 Transform.create(halo,{position:Vector3.create(97.75,3.79,106.0),scale:Vector3.create(.27,.27,.27)})
 MeshRenderer.setSphere(halo)
 let markerTime=0
 engine.addSystem((dt)=>{
  markerTime+=dt
  // Hide only on this client's open briefing; new players see their own marker.
  const visible=!guideState.open&&!clientState.welcomeOpen&&!clientState.cinematicActive
  const floatY=Math.sin(markerTime*2.3)*.12
  // v83: rotate continuously at the same 45 degrees/second as terminal labels.
  const yaw=(180+markerTime*45)%360
  const mt=Transform.getMutable(marker)
  mt.position.y=4.08+floatY
  mt.rotation=Quaternion.fromEulerDegrees(0,yaw,0)
  mt.scale=visible?Vector3.One():Vector3.create(.001,.001,.001)
  const ht=Transform.getMutable(halo)
  ht.position.y=3.79+floatY
  const pulse=.8+.25*Math.sin(markerTime*5.5)
  ht.scale=visible?Vector3.create(.27*pulse,.27*pulse,.27*pulse):Vector3.create(.001,.001,.001)
  Material.setPbrMaterial(halo,{
   albedoColor:Color4.fromHexString('#16c8faff'),
   emissiveColor:Color4.fromHexString('#16c8faff'),
   emissiveIntensity:2.5+2*Math.max(0,Math.sin(markerTime*5.5)),
   metallic:.15,roughness:.2
  })
 })
 const open=()=>{guideOpen();notify('Soldier Guide: briefing opened',3)}
 pointerEventsSystem.onPointerDown({entity:hitbox,opts:{button:InputAction.IA_PRIMARY,hoverText:'Click for Info',maxDistance:9}},open)
 pointerEventsSystem.onPointerDown({entity:hitbox,opts:{button:InputAction.IA_POINTER,hoverText:'Click for Info',maxDistance:9}},open)
 engine.addSystem(()=>{
  // Fallback: keyboard E/primary interaction while standing near the guide.
  // PointerEvents callbacks remain the preferred interaction path.

  if(clientState.welcomeOpen||clientState.cinematicActive)return
  if(guideState.open&&Date.now()-animStart>2200)animate(TALK)
  if(!guideState.open)animate(IDLE)
 })
}
