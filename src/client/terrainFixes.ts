import { setupMetro } from './metro'
import { rubble } from '../shared/districtDetails'
import { isOnMutantBridge,mutantSurfaceY } from '../shared/config'
import { MUTANT_BRIDGES,bridgeSlopeLength } from '../shared/config'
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
export const terminalInteractionTargets: Partial<Record<'mission'|'shop'|'gear'|'badge',Entity>> = {}
function setupWorkstations(){
 for(const [kind,x,z,yaw,file,title] of [
  ['mission',103,105,180,'MissionDesk','MISSION TERMINAL'],
  ['badge',89,105,180,'BadgeDesk','BADGE ACHIEVEMENTS'],
  ['shop',105,112,90,'TraderDesk','TRADER SHOP'],
  ['gear',87,112,-90,'GearDesk','GEAR & STORAGE']
 ] as const){
  const desk=engine.addEntity()
  Transform.create(desk,{position:Vector3.create(x,1.06,z),rotation:Quaternion.fromEulerDegrees(0,yaw,0)})
  GltfContainer.create(desk,{src:'assets/Models/Metro/'+file+'.glb',visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS,invisibleMeshesCollisionMask:0})
  const screen=engine.addEntity()
  Transform.create(screen,{parent:desk,position:Vector3.create(0,1.17,0),scale:Vector3.create(2.85,1.95,1.28)})
  MeshCollider.setBox(screen,ColliderLayer.CL_POINTER)
  terminalInteractionTargets[kind]=screen
  const label=engine.addEntity()
  Transform.create(label,{parent:desk,position:Vector3.create(0,2.37,0)})
  TextShape.create(label,{text:title,fontSize:2.35,textColor:Color4.fromHexString(kind==='badge'?'#ff4562ff':kind==='shop'?'#ffbf50ff':kind==='gear'?'#40cfffff':'#73ffadff'),outlineColor:Color4.fromHexString('#080911ff'),outlineWidth:.18})
 }
 const pad=engine.addEntity()
 Transform.create(pad,{position:Vector3.create(96,1.07,112)})
 GltfContainer.create(pad,{src:'assets/Models/Metro/Arrival.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
 const floor=engine.addEntity()
 Transform.create(floor,{parent:pad,position:Vector3.create(0,.047,0),scale:Vector3.create(4,.12,4)})
 MeshCollider.setCylinder(floor,.5,.5,ColliderLayer.CL_PHYSICS)
 const motes=Array.from({length:16},(_,i)=>{
  const e=engine.addEntity()
  Transform.create(e,{parent:pad,scale:Vector3.create(.016,.12,.016)})
  MeshRenderer.setBox(e)
  const color=Color4.fromHexString(i%4?'#47edffff':'#ff3040ff')
  Material.setPbrMaterial(e,{albedoColor:color,emissiveColor:color,emissiveIntensity:3})
  return e
 })
 let time=0
 engine.addSystem(dt=>{
  time+=dt
  const player=Transform.getOrNull(engine.PlayerEntity)?.position
  const active=player&&Math.hypot(player.x-96,player.z-112)<2.1
  motes.forEach((e,i)=>{
   const angle=i*2.4+time*.36,t=(i*.618+time*.6)%1
   Transform.getMutable(e).position=Vector3.create(1.73*Math.cos(angle),.16+t*(active?5.15:.48),1.73*Math.sin(angle))
  })
 })
}
function districtArchitecture(){
 setupMetro()
 const v=Vector3.create,identity=Quaternion.Identity(),hex=Color4.fromHexString
 const steel='Images/ui/steel-grid.png',glass='Images/ui/night-glass.png'
 function surface(p:Vector3,size:Vector3,texture:string,rot=identity,solid=false){
  const e=part(p,size,rot,Color4.White(),solid)
  const tex=Material.Texture.Common({src:texture})
  Material.setPbrMaterial(e,{texture:tex,metallic:.33,roughness:.47,emissiveTexture:tex,
   emissiveColor:Color4.White(),emissiveIntensity:texture===glass?.78:.24})
 }
 function strip(p:Vector3,size:Vector3,color:string,rot=identity){
  box(engine.RootEntity,p,size,hex(color),rot)
 }
 const coast=engine.addEntity()
 Transform.create(coast,{position:v(240,0,240)})
 GltfContainer.create(coast,{src:'assets/Models/YardShore.glb',visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER})
 // Broken concrete, rusty beams and chunks of asphalt. Small debris is visual only.
 for(const [i,p] of rubble.entries()){
  const y=mutantSurfaceY(p)
  if(y<.5||isOnMutantBridge(p))continue
  for(let j=0;j<5;j++){
   const a=i*13+j*2.4,h=.18+(i+j)%4*.095
   part(v(p.x+Math.sin(a)*.86,y+h*.31,p.z+Math.cos(a)*.84),j===0?v(2.6,.14,.18):v(.52+j*.21,h,.68),
     Quaternion.fromEulerDegrees(Math.sin(a)*18,a*40,j*7-14),hex(['#874332ff','#716d64ff','#46454bff','#948a7bff','#373844ff'][j]))
  }
 }
 // Recycle a local pool of paper and foil in gusts across streets.
 const litter=Array.from({length:22},(_,i)=>part(v(0,-3,0),v(.15+i%4*.05,.012,.13+i%3*.04),identity,hex(['#d6c6a5ff','#9ca3a7ff','#714132ff','#dfdfd4ff'][i%4])))
 let time=0
 engine.addSystem(dt=>{
  const p=Transform.getOrNull(engine.PlayerEntity)?.position
  if(!p)return
  time+=dt
  const gust=time*1.8+1.6*Math.sin(time*.8)
  litter.forEach((e,i)=>{
   const local=(n:number,center:number)=>n+36*Math.round((center-n)/36)
   const x=local(gust+i*9.7,p.x),z=local(i*14.3+gust*.32+Math.sin(time+i),p.z)
   const t=Transform.getMutable(e),ground=mutantSurfaceY({x,z})
   const hop=Math.max(0,Math.sin(time*2.3+i*3.6))
   t.position=v(x,ground<.5||Math.hypot(x-96,z-112)<32?-4:ground+.065+hop*hop*(.3+.8*Math.sin(time*.8)**2),z)
   t.rotation=Quaternion.fromEulerDegrees(hop*160,i*59+time*90,hop*280)
  })
 })
 const cyan='#25daffff',amber='#ff681bff'
 const yard=MUTANT_BRIDGES[7]
 fixedBridge(yard.a.x,yard.a.z,yard.b.x,yard.b.z)
 surface(v(120,1.47,380),v(44,.06,44),steel,identity,true)
 for(const side of [-1,1]){
  strip(v(120,1.51,380+side*22),v(44,.03,.12),cyan)
  strip(v(120+side*22,1.51,380),v(.12,.03,44),cyan)
 }
 for(const [i,{a,b}] of MUTANT_BRIDGES.entries()){
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)
  const rot=Quaternion.fromEulerDegrees(0,Math.atan2(dx,dz)*180/Math.PI,0)
  function at(side:number,h:number,d:number){
   return v((a.x+b.x)/2+(dx*d+dz*side)/len,h,(a.z+b.z)/2+(dz*d-dx*side)/len)
  }
  // Match each bridge lip to its own surveyed landing, including the base yard.
  for(const end of [-1,1]){
   const limit=len/2,run=bridgeSlopeLength(i,end)
   const foot=at(0,0,end*(limit+run))
   const floor=Math.max(1.08,mutantSurfaceY(foot)-.03)
   const drop=2.18-floor
   const tilt=Quaternion.fromEulerDegrees(end*Math.atan2(drop,run)*180/Math.PI,0,0)
   surface(at(0,(2.18+floor)/2-.06,end*(limit+run/2)),v(6.8,.12,Math.hypot(run,drop)+.1),steel,Quaternion.multiply(rot,tilt),true)
  }
  surface(at(0,2.182,0),v(6.8,.012,len),steel,rot)
  for(const side of [-1,1]){
   strip(at(side*4.15,3.4,0),v(.19,.08,len),i%2?cyan:amber,rot)
   strip(at(side*3.18,2.20,0),v(.08,.015,len),cyan,rot)
   for(const end of [-1,1]){
    const d=end*(len/2-2)
    surface(at(side*4.16,4.1,d),v(.58,4.4,.78),steel,rot)
    strip(at(side*3.85,5.2,d),v(.06,1.8,.29),amber,rot)
   }
  }
  for(const end of [-1,1]){
   const d=end*(len/2-2)
   surface(at(0,6.35,d),v(8.9,.44,.82),steel,rot)
   strip(at(0,6.11,d),v(6.3,.06,.38),cyan,rot)
  }
  if(!i)strip(at(0,2.21,0),v(7,.025,.22),amber,rot)
 }

}
export function setupTerrainFixes(){
 districtArchitecture()
 setupWorkstations()
 // Outpost GF_Floor is at 1.057 m. Support spawn and respawn during GLB streaming.
 const landing=engine.addEntity()
 Transform.create(landing,{position:Vector3.create(96,.95,112),scale:Vector3.create(6,.2,6)})
 MeshCollider.setBox(landing,ColliderLayer.CL_PHYSICS)
 let done=false
 engine.addSystem(()=>{
  if(done)return
  const ready=engine.getEntityOrNullByName('Outpost Mission Board');if(ready===null||ready===undefined)return
  // v101 collision policy: every authored world GLB is solid for physics/raycast navigation.
  // Water/splash/FX are intentionally non-solid. First-person weapon models and projectile visuals
  // are also excluded because they are UI/combat visuals rather than world geometry.
  const nonSolidGlb=(src:string)=>{const s=src.toLowerCase();return s.includes('/metro/')||s.includes('/fps/')||s.includes('water')||s.includes('splash')||s.includes('bullet')||s.includes('playerhand')||s.includes('playerrifle')||s.includes('playerpistol')||s.includes('playershotgun')}
  for(const [e,gltf] of engine.getEntitiesWith(GltfContainer)){
    if(nonSolidGlb(gltf.src))continue
    GltfContainer.createOrReplace(e,{src:gltf.src,visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER,invisibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS})
  }
  const terrain=engine.getEntityOrNullByName('Island Terrain GLB');if(terrain!==null&&terrain!==undefined){const gt=GltfContainer.getOrNull(terrain as Entity);if(gt)GltfContainer.createOrReplace(terrain as Entity,{src:gt.src,visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER,invisibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS})}
  for(const bridge of ['Outpost City Bridge','Arena City Bridge','Camp City Bridge','Ruins City Bridge','Plant City Bridge','Docks City Bridge','Plant Docks Bridge'])for(const partName of ['Deck','Road','Rail Left','Rail Right']){const e=engine.getEntityOrNullByName(`${bridge} ${partName}`);if(e!==null&&e!==undefined)MeshCollider.setBox(e as Entity,ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER)}
  // v84: bridge geometry is authored directly at the approved Preview coordinates, so Edit and Preview stay identical.
  // Remove the obsolete small Beach plane/platform and its palm trees from the water.
  for(const name of ['Beach Bay','Beach Road','Beach Sand','Beach Firepit','Beach Fire','Beach Bench 0','Beach Bench 1','Beach Bench 2','Beach Sign', ...Array.from({length:4},(_,i)=>`Beach Palm ${i} Trunk`), ...Array.from({length:4},(_,i)=>Array.from({length:5},(_,j)=>`Beach Palm ${i} Leaf ${j}`)).flat()]){const e=engine.getEntityOrNullByName(name);if(e!==null&&e!==undefined){MeshCollider.deleteFrom(e as Entity);MeshRenderer.deleteFrom(e as Entity);GltfContainer.deleteFrom(e as Entity)}}
  // Ruins and Plant are baked into the combined map.
  for(const name of ['Outpost Mission Board','Outpost Shop Terminal','Outpost Inventory Terminal']){
   const e=engine.getEntityOrNullByName(name)
   if(e!==null&&e!==undefined){MeshRenderer.deleteFrom(e);MeshCollider.deleteFrom(e)}
  }
  done=true
 })
}
