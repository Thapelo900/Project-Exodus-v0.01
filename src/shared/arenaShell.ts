import {arenaBounds} from './arenaBounds'

type Point = {x:number,y:number,z:number}
// Each gate has a physical opening below its lintel. Exclude the canopy and
// lintels from pathfinding, while keeping them in the projectile volume.
const low = arenaBounds.filter(b=>b[1]-b[4]<3)
export function arenaWallAt(x:number,z:number){
  const r=Math.max(Math.abs(x-240),Math.abs(z-80))
  if(r<30||r>38)return false
  for(const [cx,,cz,w,,d,c,s] of low){
    const dx=x-cx,dz=z-cz
    if(Math.abs(dx*c-dz*s)<=w && Math.abs(dx*s+dz*c)<=d)return true
  }
  return false
}

export function arenaRayDistance(a:Point,v:Point,max:number){
  if(Math.abs(a.x-240)>38+max || Math.abs(a.z-80)>38+max)return Infinity
  let best=Infinity
  for(const [x,y,z,w,h,d,c,s] of arenaBounds){
    const dx=a.x-x,dz=a.z-z
    let near=0,far=Math.min(best,max)
    for(let k=0;k<3;k++){
      const origin=k===0?dx*c-dz*s:k===1?a.y-y:dx*s+dz*c
      const dir=k===0?v.x*c-v.z*s:k===1?v.y:v.x*s+v.z*c
      const extent=k===0?w:k===1?h:d
      if(Math.abs(dir)<1e-7){
        if(Math.abs(origin)>extent){far=-1;break}
      }else{
        const u=(-extent-origin)/dir,t=(extent-origin)/dir
        near=Math.max(near,Math.min(u,t))
        far=Math.min(far,Math.max(u,t))
        if(near>far)break
      }
    }
    if(near<=far)best=near
  }
  return best
}

