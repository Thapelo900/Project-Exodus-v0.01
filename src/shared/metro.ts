import {interiorWallAt,interiorRay} from './metroInteriors'
import {storeys} from './metroShells'
import {arenaRayDistance} from './arenaShell'
import { city } from './metroLayout'
type Point={x:number,y:number,z:number}
export const demolished=new Set<number>()
const grid=new Map<number,number>()
const taxis:number[]=[]
const cell=(x:number,z:number)=>Math.floor(z*2)*960+Math.floor(x*2)
export function cityAt(x:number,z:number){
 for(const id of taxis){
  const car=city[id]
  if(!demolished.has(id)&&Math.abs(x-car.x)<car.w*.5&&Math.abs(z-car.z)<car.d*.5)return car
 }
 const index=grid.get(cell(x,z))
 if(index===undefined||demolished.has(index))return undefined
 const p=city[index]
 return interiorWallAt(p,x,z)?p:undefined
}
export function resetMetro(){
 demolished.clear()
 grid.clear()
 taxis.length=0
 city.forEach((p,i)=>{
  if(p.kind==='Taxi'){taxis.push(i);return}
  if(!p.hp)return
  for(let x=Math.floor((p.x-p.w/2)*2);x<Math.ceil((p.x+p.w/2)*2);x++)
   for(let z=Math.floor((p.z-p.d/2)*2);z<Math.ceil((p.z+p.d/2)*2);z++)grid.set(z*960+x,i)
 })
}
resetMetro()
export type Bounds=Point&{w:number,h:number,d:number}
export function boxRange(p:Bounds,a:Point,v:Point,max:number){
 let near=0,far=max
 for(const k of ['x','y','z'] as const){
  const lower=p[k]-(k==='y'?0:k==='x'?p.w:p.d)*.5
  const upper=lower+(k==='x'?p.w:k==='y'?p.h:p.d)
  if(Math.abs(v[k])<.000001){
   if(a[k]<lower||a[k]>upper)return Infinity
  }else{
   const t=(lower-a[k])/v[k],u=(upper-a[k])/v[k]
   near=Math.max(near,Math.min(t,u));far=Math.min(far,Math.max(t,u))
   if(near>far)return Infinity
  }
 }
 return near
}
export function distanceToBox(p:Bounds,a:Point){
 return Math.hypot(Math.max(0,Math.abs(a.x-p.x)-p.w/2),Math.max(0,a.y-p.y-p.h,p.y-a.y),Math.max(0,Math.abs(a.z-p.z)-p.d/2))
}
export function cityRay(a:Point,v:Point,max:number){
 let index=-1,distance=arenaRayDistance(a,v,max)
 for(let i=0;i<city.length;i++){
  const p=city[i]
  if(!p.hp||Math.abs(p.x-a.x)>max+6||Math.abs(p.z-a.z)>max+6||demolished.has(i))continue
  let d=boxRange(p,a,v,max)
  if(d<distance&&storeys[p.kind])d=interiorRay(p,a,v,max,boxRange)
  if(d<distance){index=i;distance=d}
 }
 return {index,distance}
}

import {roadLevels} from './roadLevels'
const pavement=new Map<number,number[]>()
for(const tile of roadLevels){
 for(let i=-5;i<5;i++)for(let j=-5;j<5;j++)pavement.set(tile[0]+i+512*(tile[1]+j),tile)
}
export function pavementHeight(x:number,z:number){
 const tile=pavement.get(Math.floor(x)+512*Math.floor(z))
 if(!tile)return 0
 const u=(x-tile[0]+5)/5,v=(z-tile[1]+5)/5
 const a=Math.floor(u),b=Math.floor(v),k=3+a+3*b,dx=u-a,dz=v-b
 const h=dx+dz<=1?tile[k]*(1-dx-dz)+tile[k+1]*dx+tile[k+3]*dz:
  tile[k+4]*(dx+dz-1)+tile[k+1]*(1-dz)+tile[k+3]*(1-dx)
 return h/100+.016
}
