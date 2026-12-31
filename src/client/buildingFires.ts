import { Animator, Entity, GltfContainer, Transform, engine } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { city } from '../shared/metroLayout'
import { demolished } from '../shared/metro'

type Site = { parent: Entity, floors: number, yScale: number, effects: Entity[] }
const sites = new Map<number,Site>()
let started = false

// Keep the moving GLB count bounded even when the player sees several islands.
export function addBuildingFires(parent:Entity,id:number,floors:number,yScale:number){
  sites.set(id,{parent,floors,yScale,effects:[]})
  if(started)return
  started=true
  let elapsed=1
  engine.addSystem(dt=>{
    elapsed+=dt
    if(elapsed<.65)return
    elapsed=0
    const player=Transform.getOrNull(engine.PlayerEntity)?.position
    if(!player)return
    const near:{id:number,d:number}[]=[]
    for(const [index,site] of sites){
      if(demolished.has(index)||!Transform.has(site.parent)){
        sites.delete(index)
        continue
      }
      const p=city[index]
      const d=(p.x-player.x)**2+(p.z-player.z)**2
      if(d<130**2)near.push({id:index,d})
    }
    near.sort((a,b)=>a.d-b.d)
    const active=new Set(near.slice(0,15).map(v=>v.id))
    for(const [index,site] of sites){
      if(!active.has(index)){
        for(const fx of site.effects)engine.removeEntity(fx)
        site.effects.length=0
        continue
      }
      if(site.effects.length)continue
      const count=site.floors>4?2:1
      for(let j=0;j<count;j++){
        const fx=engine.addEntity()
        const floor=j?site.floors-1:Math.min(index%3,site.floors-2)
        const side=(index+j)%2?1:-1
        Transform.create(fx,{parent:site.parent,position:Vector3.create(-.95,floor*3.6+1.22,side*5.03),scale:Vector3.create(1,1/site.yScale,1)})
        GltfContainer.create(fx,{src:'assets/Models/Metro/Blaze.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
        Animator.create(fx,{states:[{clip:'Burn',playing:true,loop:true,speed:.77+((index*7+j)%11)*.047}]})
        site.effects.push(fx)
      }
    }
  })
}
