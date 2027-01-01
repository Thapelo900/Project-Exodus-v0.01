import { inSession } from './sessions'
import { Animator,ColliderLayer,Entity,GltfContainer,MeshCollider,MeshRenderer,Material,Transform,engine } from '@dcl/sdk/ecs'
import { Quaternion,Vector3 } from '@dcl/sdk/math'
import { MatchState } from '../shared/schemas'
import { city } from '../shared/metroLayout'
import { demolished } from '../shared/metro'
import { setupArenaVenue } from './arenaVenue'
import { interiorFor } from '../shared/metroInteriors'
import { vehicleName } from '../shared/taxi'
import { setupTaxiDrive, registerTaxi } from './taxiDrive'
import { addBuildingFires } from './buildingFires'
import { fracture } from './bombVisuals'

const models=new Map<number,Entity>()
function place(i:number){
 const p=city[i]
 if(p.kind==='Street'||p.kind==='Junction'){models.set(i,engine.RootEntity);return}
 const e=engine.addEntity()
 models.set(i,e)
 if(p.kind==='Crossing'){
  Transform.create(e,{position:Vector3.create(p.x,p.y-.1,p.z),scale:Vector3.create(p.w,.2,p.d)})
  MeshRenderer.setBox(e);MeshCollider.setBox(e,ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER)
  Material.setPbrMaterial(e,{texture:Material.Texture.Common({src:'Images/ui/steel-grid.png'}),roughness:.72})
  return
 }
 const plant=['Canopy','Pine','Palm'].includes(p.kind),flag=p.kind==='Standard',tower=p.hp===200
 const s=plant?p.scale:1
 const solid=p.hp>0||flag||plant||p.kind==='Pier'||p.kind==='Range'
 const highrise=['Mall','Offices','Hospital','Habitat','Spire','Foundry'].includes(p.kind)
 const interior=interiorFor(p)
 const yScale=interior ? interior.yScale : tower?p.h/(highrise?30:10):p.kind==='Range'?p.h/10:s
 const width=p.kind==='Range'?1.6:s
 Transform.create(e,{position:Vector3.create(p.x,p.y,p.z),rotation:Quaternion.fromEulerDegrees(0,p.yaw,0),
  scale:Vector3.create(width,yScale,width)})
 const mask=solid&&!plant&&!flag?ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER:0
 GltfContainer.create(e,{
  src:interior?.src ?? ('assets/Models/Metro/'+(p.kind==='Taxi'?vehicleName(i):p.kind)+'.glb'),
  visibleMeshesCollisionMask:interior ? 0 : mask,
  invisibleMeshesCollisionMask:interior ? mask : 0
 })
 if(p.kind==='Taxi')registerTaxi(i,e)
 if(interior && p.kind!=='Kiosk')addBuildingFires(e,i,interior.floors,yScale)
 if(plant||flag){
  Animator.create(e,{states:[{clip:p.kind+'Action',playing:true,loop:true,speed:(flag?1.25:.58)+(i%9)*.055}]})
  const trunk=engine.addEntity()
  Transform.create(trunk,{parent:e,position:Vector3.create(0,1.6,0),scale:Vector3.create(flag?.18:.46,3.2,flag?.18:.46)})
  MeshCollider.setBox(trunk,ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER)
 }
}
export function setupMetro(){
 setupTaxiDrive()
 setupArenaVenue()
 const house=engine.addEntity(),roads=engine.addEntity()
 Transform.create(house,{position:Vector3.create(96,.1,112)})
 GltfContainer.create(house,{src:'assets/Models/Metro/TeleportHouse.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
 Transform.create(roads,{position:Vector3.create(240,0,240)})
 GltfContainer.create(roads,{src:'assets/Models/Metro/Network.glb',visibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER,invisibleMeshesCollisionMask:0})
 let last:string|undefined
 engine.addSystem(()=>{
  let value=''
  for(const [,state] of inSession(MatchState)){value=state.destroyedCity??'';break}
  if(last!==value){
   const ids=new Set(value?value.split(',').map(Number):[])
   for(const id of demolished)if(!ids.has(id))demolished.delete(id)
   for(const i of ids){
    if(!city[i]?.hp||demolished.has(i))continue
    demolished.add(i)
    const e=models.get(i)
    if(e!==undefined){
     engine.removeEntityWithChildren(e);models.delete(i)
     if(last!==undefined)fracture(city[i])
    }
   }
   last=value
  }
  if(models.size+demolished.size===city.length)return
  let budget=20
  for(let i=0;i<city.length&&budget;i++)if(!models.has(i)&&!demolished.has(i)){place(i);budget--}
 })
}
