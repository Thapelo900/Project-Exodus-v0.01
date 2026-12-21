import { engine, GltfContainer, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { LootState } from './schemas'
import { archiveSites, dropSites } from './pickupSites'
import { MUTANT_BRIDGES } from './config'

type Point={x:number,z:number}
const distance2=(a:Point,b:Point)=>(a.x-b.x)**2+(a.z-b.z)**2
const archives=Object.values(archiveSites).flatMap(([x,z,a,b])=>[{x,z},{x:a,z:b}])

export function coversPickup(p:Point){
 if(archives.some(a=>distance2(p,a)<16))return true
 for(const [,item,t] of engine.getEntitiesWith(LootState,Transform)){
  if(item.active && distance2(p,t.position)<16)return true
 }
 return false
}

// Keep bridge drops on the deck, between rails and clear of the fixed trail.
const deckSites=MUTANT_BRIDGES.flatMap(({a,b})=>{
 const count=Math.floor(Math.hypot(a.x-b.x,a.z-b.z)/3)
 return Array.from({length:count-1},(_,i)=>{
  const t=(i+1)/count
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:2.75}
 })
})
const sites=[...deckSites,...dropSites.map(([x,z])=>({x,z,y:1.35}))]

export function clearEnemyDrop(origin:Point){
 const busy:Point[]=[],buildings:Point[]=[]
 for(const [,item,t] of engine.getEntitiesWith(LootState,Transform)){
  if(item.active)busy.push(t.position)
 }
 for(const [,model,t] of engine.getEntitiesWith(GltfContainer,Transform)){
  if(model.src.startsWith('assets/Models/Build'))buildings.push(t.position)
 }
 let best=Infinity,chosen:typeof sites[number]|undefined
 for(const site of sites){
  const d=distance2(origin,site)
  if(d>=best||busy.some(p=>distance2(p,site)<6.25)||buildings.some(p=>distance2(p,site)<16))continue
  chosen=site;best=d
 }
 if(!chosen)return undefined
 return Vector3.create(chosen.x,chosen.y,chosen.z)
}
