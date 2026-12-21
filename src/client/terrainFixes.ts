import { ColliderLayer, Entity, GltfContainer, Material, MeshCollider, MeshRenderer, TextShape, Transform, engine } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'

function part(position:Vector3,scale:Vector3,rotation:Quaternion,color:Color4,collider=false){
  const e=engine.addEntity();Transform.create(e,{position,scale,rotation});MeshRenderer.setBox(e)
  if(collider)MeshCollider.setBox(e,ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER)
  Material.setPbrMaterial(e,{albedoColor:color,metallic:.35,roughness:.62});return e
}
function fixedBridge(ax:number,az:number,bx:number,bz:number){
  const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz)*180/Math.PI
  const rot=Quaternion.fromEulerDegrees(0,yaw,0),x=(ax+bx)/2,z=(az+bz)/2,ox=dz/length*4.15,oz=-dx/length*4.15
  part(Vector3.create(x,1.75,z),Vector3.create(8,.7,length),rot,Color4.fromHexString('#293036ff'),true)
  part(Vector3.create(x,2.12,z),Vector3.create(6.8,.12,length),rot,Color4.fromHexString('#1f2224ff'),true)
  part(Vector3.create(x+ox,2.65,z+oz),Vector3.create(.22,1.45,length),rot,Color4.fromHexString('#f04008ff'),true)
  part(Vector3.create(x-ox,2.65,z-oz),Vector3.create(.22,1.45,length),rot,Color4.fromHexString('#f04008ff'),true)
}
function box(parent:Entity,pos:Vector3,scale:Vector3,color:Color4,rot=Quaternion.Identity()){
 const e=engine.addEntity();Transform.create(e,{parent,position:pos,scale,rotation:rot});MeshRenderer.setBox(e);Material.setPbrMaterial(e,{albedoColor:color,emissiveColor:color,emissiveIntensity:1.25,metallic:.35,roughness:.28});return e
}
export const terminalInteractionTargets: Partial<Record<'mission'|'shop'|'gear',Entity>> = {}
// v67: authored, angled Project Exodus military terminal GLBs. The original named
// interaction entities are retained; these are visual-only children, not replacements.
// v71: All three console fronts face the Outpost doorway. Labels and heartbeat
// illumination are independent of GLB materials and preserve interaction targets.
function terminal3D(position:Vector3,kind:'gear'|'shop'|'mission'){
 const entity=engine.addEntity()
 const file=kind==='shop'?'trader':kind
 // The illuminated front is the local negative Z face.
 const partner=kind==='gear'?[105.3,121]:kind==='shop'?[88,119.75]:[91.5,102.5]
 const yaw=Math.atan2(position.x-partner[0],position.z-partner[1])*180/Math.PI
 Transform.create(entity,{position:Vector3.create(position.x,position.y,position.z),rotation:Quaternion.fromEulerDegrees(0,yaw,0)})
 GltfContainer.create(entity,{src:`assets/Models/exodus-terminal-${file}.glb`,visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS,invisibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS})
 const target=engine.addEntity()
 Transform.create(target,{position:Vector3.create(position.x,position.y+1.3,position.z),rotation:Quaternion.fromEulerDegrees(0,yaw,0),scale:Vector3.create(2.25,2.6,0.45)})
 MeshCollider.setBox(target,ColliderLayer.CL_POINTER)
 terminalInteractionTargets[kind]=target
 const title=kind==='mission'?'MISSION TERMINAL':kind==='shop'?'TRADER SHOP':'GEAR & STORAGE'
 const color=kind==='mission'?'#39ff14ff':kind==='shop'?'#ffb000ff':'#168bffff'
 const label=engine.addEntity()
 Transform.create(label,{position:Vector3.create(position.x,position.y+3.35,position.z),rotation:Quaternion.fromEulerDegrees(0,yaw,0)})
 TextShape.create(label,{text:title,fontSize:2,textColor:Color4.fromHexString(color),outlineColor:Color4.fromHexString(color),outlineWidth:0.12})
 const lights=[] as Entity[]
 for(const dx of [-0.8,0.8]){
  const light=engine.addEntity()
  Transform.create(light,{parent:entity,position:Vector3.create(dx,1.45,-0.66),scale:Vector3.create(.095,1.6,.06)})
  MeshRenderer.setBox(light)
  lights.push(light)
 }
 let elapsed=0
 engine.addSystem((dt)=>{
  elapsed+=dt

  // Double-pulse followed by a pause: recognizable heartbeat rhythm.
  const beat=Math.pow(Math.max(0,Math.sin(elapsed*5.5)),12)
  const intensity=0.75+4.2*beat
  for(const light of lights)Material.setPbrMaterial(light,{albedoColor:Color4.fromHexString(color),emissiveColor:Color4.fromHexString(color),emissiveIntensity:intensity,metallic:.72,roughness:.16})
 })
}


export function setupTerrainFixes(){
 // Outpost GF_Floor is at 1.057 m. Support spawn and respawn during GLB streaming.
 const landing=engine.addEntity()
 Transform.create(landing,{position:Vector3.create(96.5,.95,106.5),scale:Vector3.create(6,.2,6)})
 MeshCollider.setBox(landing,ColliderLayer.CL_PHYSICS)
 let done=false
 engine.addSystem(()=>{
  if(done)return
  const ready=engine.getEntityOrNullByName('Outpost Mission Board');if(ready===null||ready===undefined)return
  // v101 collision policy: every authored world GLB is solid for physics/raycast navigation.
  // Water/splash/FX are intentionally non-solid. First-person weapon models and projectile visuals
  // are also excluded because they are UI/combat visuals rather than world geometry.
  const nonSolidGlb=(src:string)=>{const s=src.toLowerCase();return s.includes('/fps/')||s.includes('water')||s.includes('splash')||s.includes('bullet')||s.includes('playerhand')||s.includes('playerrifle')||s.includes('playerpistol')||s.includes('playershotgun')}
  for(const [e,gltf] of engine.getEntitiesWith(GltfContainer)){
    if(nonSolidGlb(gltf.src))continue
    GltfContainer.createOrReplace(e,{src:gltf.src,visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER,invisibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS})
  }
  const terrain=engine.getEntityOrNullByName('Island Terrain GLB');if(terrain!==null&&terrain!==undefined){const gt=GltfContainer.getOrNull(terrain as Entity);if(gt)GltfContainer.createOrReplace(terrain as Entity,{src:gt.src,visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER,invisibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS})}
  for(const bridge of ['Outpost City Bridge','Arena City Bridge','Camp City Bridge','Ruins City Bridge','Plant City Bridge','Docks City Bridge'])for(const partName of ['Deck','Road','Rail Left','Rail Right']){const e=engine.getEntityOrNullByName(`${bridge} ${partName}`);if(e!==null&&e!==undefined)MeshCollider.setBox(e as Entity,ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER)}
  // v84: bridge geometry is authored directly at the approved Preview coordinates, so Edit and Preview stay identical.
  // Remove the obsolete small Beach plane/platform and its palm trees from the water.
  for(const name of ['Beach Bay','Beach Road','Beach Sand','Beach Firepit','Beach Fire','Beach Bench 0','Beach Bench 1','Beach Bench 2','Beach Sign', ...Array.from({length:4},(_,i)=>`Beach Palm ${i} Trunk`), ...Array.from({length:4},(_,i)=>Array.from({length:5},(_,j)=>`Beach Palm ${i} Leaf ${j}`)).flat()]){const e=engine.getEntityOrNullByName(name);if(e!==null&&e!==undefined){MeshCollider.deleteFrom(e as Entity);MeshRenderer.deleteFrom(e as Entity);GltfContainer.deleteFrom(e as Entity)}}
  // Ruins and Plant are baked into the combined map.
  // v80: Trader Shop target uses the debug-panel position supplied by the user.
  // Verify this against the complete scene origin in Creator Hub before publishing.
  // Replace flat picture terminals with actual 3D hologram geometry.
  for(const [name,pos,kind] of [['Outpost Mission Board',Vector3.create(104,1,101.75),'mission'],['Outpost Shop Terminal',Vector3.create(105.3,1.1,121.0),'shop'],['Outpost Inventory Terminal',Vector3.create(88,1,119.75),'gear']] as const){const e=engine.getEntityOrNullByName(name);if(e!==null&&e!==undefined){MeshRenderer.deleteFrom(e as Entity);if(kind==='shop'){const tr=Transform.getMutable(e as Entity);tr.position=Vector3.create(pos.x,tr.position.y,pos.z)}}terminal3D(pos,kind)}
  done=true
 })
}
