import { Vector3 } from '@dcl/sdk/math'
import { landRows, wallRows } from './worldGrid'

// Decode once. A 480 m square map uses one bit per half-metre cell.
function unpack(rows:string[]){
 const bits=new Uint8Array(960*120)
 rows.forEach((row,z)=>{
   for(let i=0;i<row.length;i+=2)bits[z*120+i/2]=parseInt(row.slice(i,i+2),16)
 })
 return bits
}
const land=unpack(landRows),walls=unpack(wallRows)
function occupied(bits:Uint8Array,x:number,z:number){
 return (bits[z*120+(x>>3)] & (1<<(x&7)))!==0
}
export function islandAt(x:number,z:number){
 return x>=0&&z>=0&&x<480&&z<480&&occupied(land,Math.floor(x*2),Math.floor(z*2))
}
function wallCost(x:number,z:number){
 if(x<1||z<1||x>=479||z>=479)return 100
 let cost=0
 for(let iz=Math.floor((z-.36)*2);iz<=Math.floor((z+.36)*2);iz++){
   for(let ix=Math.floor((x-.36)*2);ix<=Math.floor((x+.36)*2);ix++){
     if(occupied(walls,ix,iz))cost++
   }
 }
 return cost
}
type Point={x:number,z:number}
const buckets=new Map<number,Array<{id:number,p:Point}>>()
export function beginCrowd(){buckets.clear()}
export function reserveGround(id:number,p:Point){
 const key=Math.floor(p.z)*512+Math.floor(p.x)
 let entries=buckets.get(key)
 if(!entries){entries=[];buckets.set(key,entries)}
 entries.push({id,p})
}
function crowded(id:number,from:Point,x:number,z:number){
 const key=Math.floor(z)*512+Math.floor(x)
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const entries=buckets.get(key+i*512+j)
   if(!entries)continue
   for(const other of entries){
     if(other.id===id)continue
     const p=other.p,d=(p.x-x)**2+(p.z-z)**2
     if(d<.88**2&&d<=(p.x-from.x)**2+(p.z-from.z)**2)return true
   }
 }
 return false
}
// Sweep the body, not just the destination. Try sliding on both sides before stopping.
export function groundStep(id:number,from:Vector3,to:Vector3,deck=false){
 const dx=to.x-from.x,dz=to.z-from.z
 const length=Math.hypot(dx,dz)
 if(length<.00001)return from
 const samples=Math.ceil(length/.16),initial=deck?0:wallCost(from.x,from.z)
 function attempt(x:number,z:number){
   for(let i=1;i<=samples;i++){
     const px=from.x+x*i/samples,pz=from.z+z*i/samples
     const cost=deck?0:wallCost(px,pz)
     if(cost>0&&cost>=initial||crowded(id,from,px,pz))return
   }
   return Vector3.create(from.x+x,from.y,from.z+z)
 }
 if(deck)return attempt(dx,dz)||from
 const sign=id%2?1:-1
 return attempt(dx,dz)||attempt(-dz*sign,dx*sign)||attempt(dz*sign,-dx*sign)||from
}


// Test the full movement segment, including the first frame before physics replies.
export function crossesWall(a:Point,b:Point){
 const dx=b.x-a.x,dz=b.z-a.z
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)*5))
 for(let i=0;i<=n;i++){
   const x=Math.floor(2*(a.x+dx*i/n)),z=Math.floor(2*(a.z+dz*i/n))
   if(x>=0&&x<960&&z>=0&&z<960&&occupied(walls,x,z))return true
 }
 return false
}
