import { ColliderLayer, InputAction, Material, MeshCollider, MeshRenderer, TextShape, Transform, engine, pointerEventsSystem } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { clientState, notify } from './state'
let installed = false
export function setupSquadTerminal() {
 if (installed) return; installed=true
 // Right of NPC, facing the entrance; independent of the existing terminals.
 const x=100.25,z=106.0
 // Armored command console: plinth, tapered upright, angled display, side rails and cyan emitters.
 const body=engine.addEntity()
 Transform.create(body,{position:Vector3.create(x,1.35,z),scale:Vector3.create(1.45,.28,1.0),rotation:Quaternion.fromEulerDegrees(0,180,0)})
 MeshRenderer.setBox(body);MeshCollider.setBox(body,ColliderLayer.CL_POINTER)
 const parts: {entity:any,base:string,emissive:boolean}[]=[]
 const add=(dx:number,y:number,dz:number,sx:number,sy:number,sz:number,base:string,emissive=false,tilt=0)=>{
  const entity=engine.addEntity();Transform.create(entity,{position:Vector3.create(x+dx,y,z+dz),scale:Vector3.create(sx,sy,sz),rotation:Quaternion.fromEulerDegrees(tilt,180,0)});MeshRenderer.setBox(entity);parts.push({entity,base,emissive});
  pointerEventsSystem.onPointerDown({entity,opts:{button:InputAction.IA_PRIMARY,hoverText:'Squad Operations',maxDistance:7}},open)
  pointerEventsSystem.onPointerDown({entity,opts:{button:InputAction.IA_POINTER,hoverText:'Squad Operations',maxDistance:7}},open)
 }
 const open=()=>{if(clientState.welcomeOpen||clientState.cinematicActive)return;clientState.squadOpen=true;clientState.missionTerminalOpen=false;void import('../shared/messages').then(({room})=>room.send('squadAction',{action:'directory',target:'',capacity:clientState.squadSelectedCapacity}));notify('Squad Operations',2)}
 add(0,1.72,0,.98,.76,.55,'#1a2d3aff');add(0,2.18,-.18,1.35,.95,.16,'#142733ff',false,-17)
 add(0,2.19,-.28,1.16,.75,.045,'#062f46ff',true,-17)
 add(-.68,2.16,-.16,.12,1.04,.22,'#243e4cff');add(.68,2.16,-.16,.12,1.04,.22,'#243e4cff')
 add(0,1.58,-.51,1.18,.075,.12,'#15d9ffff',true)
 add(-.5,1.83,-.46,.08,.48,.1,'#15d9ffff',true);add(.5,1.83,-.46,.08,.48,.1,'#15d9ffff',true)
 add(0,1.15,0,1.1,.15,.83,'#152a36ff')
 const label=engine.addEntity()
 Transform.create(label,{position:Vector3.create(x,3.35,z)})
 TextShape.create(label,{text:'SQUAD OPERATIONS',fontSize:2.1,textColor:Color4.fromHexString('#32eaffff'),outlineColor:Color4.fromHexString('#001f30ff'),outlineWidth:.15})
 let t=0
 engine.addSystem(dt=>{
  t+=dt
  const glow=2.1+1.6*Math.max(0,Math.sin(t*5.5))
  Material.setPbrMaterial(body,{albedoColor:Color4.fromHexString('#152b38ff'),metallic:.8,roughness:.27})
  for(const part of parts) Material.setPbrMaterial(part.entity,{albedoColor:Color4.fromHexString(part.base),emissiveColor:Color4.fromHexString(part.emissive?'#13d8ffff':'#081a25ff'),emissiveIntensity:part.emissive?glow:0,metallic:.7,roughness:.22})
  const tr=Transform.getMutable(label)
  tr.rotation=Quaternion.fromEulerDegrees(0,(180+t*45)%360,0)
  tr.position.y=3.35+.12*Math.sin(t*2)
 })
 pointerEventsSystem.onPointerDown({entity:body,opts:{button:InputAction.IA_PRIMARY,hoverText:'Squad Operations',maxDistance:7}},open)
 pointerEventsSystem.onPointerDown({entity:body,opts:{button:InputAction.IA_POINTER,hoverText:'Squad Operations',maxDistance:7}},open)
}
