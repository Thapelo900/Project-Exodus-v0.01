import { ColliderLayer, Material, MeshCollider, MeshRenderer, TextShape, GltfContainer, Transform, engine, pointerEventsSystem, InputAction } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { clientState, notify } from './state'
const badgeYaw=Math.atan2(91.5-104,102.5-101.75)*180/Math.PI
let installed=false
function part(parent:number,pos:Vector3,scale:Vector3,color:string){const e=engine.addEntity();Transform.create(e,{parent:parent as any,position:pos,scale});MeshRenderer.setBox(e);Material.setPbrMaterial(e,{albedoColor:Color4.fromHexString(color),emissiveColor:Color4.fromHexString(color),emissiveIntensity:2});return e}
export function setupBadgeTerminal(){engine.addSystem((dt)=>{if(installed)return;installed=true;const root=engine.addEntity();Transform.create(root,{position:Vector3.create(91.5,1.15,102.5),rotation:Quaternion.fromEulerDegrees(0,badgeYaw,0)});MeshCollider.setBox(root,ColliderLayer.CL_POINTER|ColliderLayer.CL_PHYSICS);
 GltfContainer.create(root,{src:'assets/Models/exodus-terminal-badge.glb',visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS,invisibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS});
 const title=engine.addEntity();Transform.create(title,{position:Vector3.create(91.5,4.5,102.5),rotation:Quaternion.fromEulerDegrees(0,badgeYaw,0)});
 TextShape.create(title,{text:'BADGE ACHIEVEMENTS',fontSize:4,textColor:Color4.fromHexString('#ff172cff'),outlineColor:Color4.fromHexString('#240000ff'),outlineWidth:.22});
 const lamps=[] as number[];
 for(const x of [-.78,.78]){const e=engine.addEntity();Transform.create(e,{parent:root,position:Vector3.create(x,1.4,-.65),scale:Vector3.create(.095,1.5,.06)});MeshRenderer.setBox(e);lamps.push(e)}
 let beatTime=0;engine.addSystem((dt)=>{beatTime+=dt;const intensity=.75+4.2*Math.pow(Math.max(0,Math.sin(beatTime*5.5)),12);for(const e of lamps)Material.setPbrMaterial(e as any,{albedoColor:Color4.fromHexString('#d50920ff'),emissiveColor:Color4.fromHexString('#ff172cff'),emissiveIntensity:intensity,metallic:.72,roughness:.16})});pointerEventsSystem.onPointerDown({entity:root,opts:{button:InputAction.IA_PRIMARY,hoverText:'View Badge Collection',maxDistance:7}},()=>{clientState.badgesOpen=true;clientState.inventoryOpen=false;clientState.shopOpen=false;notify('Badge Collection Terminal online',2)})})}
