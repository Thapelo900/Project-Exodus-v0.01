import { storeys } from './metroShells'

type Point={x:number,y:number,z:number}
type Plot=Point&{kind:string,h:number,yaw:number}
type Hull={x:number,y:number,z:number,w:number,h:number,d:number}
export function interiorFor(p:{kind:string,h:number}){
 if(!storeys[p.kind])return undefined
 const floors=p.kind==='Kiosk'?1:Math.max(2,Math.round(p.h/3.6))
 return {src:'assets/Models/Metro/Interiors/'+p.kind+'-'+floors+'.glb',floors,yScale:p.h/(3.6*floors)}
}

// A plot bounds check is only a broad phase. Reuse the same per-storey boxes
// exported with the GLBs for line of fire and ground-level navigation.
function inverseYaw(x:number,z:number,yaw:number) {
 return yaw===90?[ -z,x ]:yaw===180?[ -x,-z ]:yaw===270?[ z,-x ]:[x,z]
}
export function interiorWallAt(p:Plot,x:number,z:number){
 const shell=storeys[p.kind]
 if(!shell)return true
 const [u,v]=inverseYaw(x-p.x,z-p.z,p.yaw)
 for(const box of shell[0]){
  const [cx,b,cz,w,h,d]=box
  if(b+h>.35&&b<1.75&&Math.abs(u-cx)<w/2+.17&&Math.abs(v-cz)<d/2+.17)return true
 }
 return false
}

export function interiorRay(p:Plot,a:Point,v:Point,max:number,test:(b:Hull,a:Point,v:Point,max:number)=>number){
 const model=interiorFor(p)
 if(!model)return Infinity
 const [x,z]=inverseYaw(a.x-p.x,a.z-p.z,p.yaw)
 const [dx,dz]=inverseYaw(v.x,v.z,p.yaw)
 const start={x,y:(a.y-p.y)/model.yScale,z}
 const dir={x:dx,y:v.y/model.yScale,z:dz}
 const end=start.y+dir.y*max
 const minFloor=Math.max(0,Math.floor((Math.min(start.y,end)-.1)/3.6))
 const maxFloor=Math.min(model.floors,Math.floor((Math.max(start.y,end)+.25)/3.6))
 const shell=storeys[p.kind]
 let near=Infinity
 for(let f=minFloor;f<=maxFloor;f++){
  const boxes=shell[f===0?0:f===model.floors?3:f===model.floors-1?2:1]
  for(const [cx,b,cz,w,h,d] of boxes){
   const t=test({x:cx,y:b+3.6*f,z:cz,w,h,d},start,dir,max)
   if(t<near)near=t
  }
 }
 return near
}

