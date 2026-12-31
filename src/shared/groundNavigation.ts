import { arenaWallAt } from './arenaShell'
import { cityAt } from './metro'
import { shoreline } from './shore'
import { propTops } from './climbGrid'
import { Vector3 } from '@dcl/sdk/math'
import { landRows, wallRows, floorRows } from './worldGrid'

// Decode once. A 480 m square map uses one bit per half-metre cell.
function unpack(rows:string[]){
 const bits=new Uint8Array(960*120)
 rows.forEach((row,z)=>{
   for(let i=0;i<row.length;i+=2)bits[z*120+i/2]=parseInt(row.slice(i,i+2),16)
 })
 return bits
}
const land=unpack(landRows),walls=unpack(wallRows)
// Only the preserved Outpost still uses the baked collision map.
function legacy(x:number,z:number){return Math.abs(x-96)<42&&Math.abs(z-112)<42}
export function vehicleWall(x:number,z:number){
 return legacy(x,z)?occupied(walls,Math.floor(x*2),Math.floor(z*2)):arenaWallAt(x,z)
}
function blocked(ix:number,iz:number){
 const x=ix*.5+.25,z=iz*.5+.25
 return legacy(x,z)?occupied(walls,ix,iz):arenaWallAt(x,z)||!!cityAt(x,z)
}
// Decode once so each enemy step only needs a grid lookup.
const heights=new Uint8Array(960*960)
floorRows.forEach((row,z)=>{
 for(let i=0;i<row.length;i+=8){
  const start=parseInt(row.slice(i,i+3),16),end=parseInt(row.slice(i+3,i+6),16)
  heights.fill(parseInt(row.slice(i+6,i+8),16),960*z+start,960*z+end)
 }
})
function crossing(x:number,z:number){
 return (x>=439&&x<=453&&(Math.abs(z-275)<=3||Math.abs(z-295)<=3))||Math.abs(x-113)<=3&&Math.abs(z-338)<=11||Math.abs(x-345)<=8&&Math.abs(z-360)<=2.5
}
export function surfaceCm(x:number,z:number){
 if(x<0||x>=480||z<0||z>=480)return 0
 if(crossing(x,z))return 114
 return heights[Math.floor(z*2)*960+Math.floor(x*2)]||(shoreline[Math.floor(z)*480+Math.floor(x)]?110:0)
}
function occupied(bits:Uint8Array,x:number,z:number){
 return (bits[z*120+(x>>3)] & (1<<(x&7)))!==0
}
export function islandAt(x:number,z:number){
 return crossing(x,z)||x>=0&&z>=0&&x<480&&z<480&&(!!shoreline[Math.floor(z)*480+Math.floor(x)]||occupied(land,Math.floor(x*2),Math.floor(z*2)))
}
export const STEP_LIMIT=1.35
export function propHeight(x:number,z:number){
 if(!legacy(x,z)){const p=cityAt(x,z);return p?.kind==="Cargo"?p.y+p.h+.025:0}
 const top=propTops.get(Math.floor(z*2)*960+Math.floor(x*2))
 if(!top||!islandAt(x,z))return 0
 const base=surfaceCm(x,z)||120
 return top>base+6&&top<=base+Math.round(STEP_LIMIT*100)?top/100+.025:0
}
export function nearStep(p:Point,d:Point){
 for(let i=0;i<=5;i++)if(propHeight(p.x+d.x*i*.25,p.z+d.z*i*.25))return true
 return false
}
function wallCost(x:number,z:number,climb=false){
 if(x<1||z<1||x>=479||z>=479)return 100
 let cost=0
 for(let iz=Math.floor((z-.36)*2);iz<=Math.floor((z+.36)*2);iz++){
   for(let ix=Math.floor((x-.36)*2);ix<=Math.floor((x+.36)*2);ix++){
     if(blocked(ix,iz)&&!(climb&&propHeight(ix*.5+.25,iz*.5+.25)))cost++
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
export function groundStep(id:number,from:Vector3,to:Vector3,deck=false,climb=false){
 const dx=to.x-from.x,dz=to.z-from.z
 const length=Math.hypot(dx,dz)
 if(length<.00001)return from
 const samples=Math.ceil(length/.16),initial=deck?0:wallCost(from.x,from.z,climb)
 function attempt(x:number,z:number){
   for(let i=1;i<=samples;i++){
     const px=from.x+x*i/samples,pz=from.z+z*i/samples
     const cost=deck?0:wallCost(px,pz,climb)
     if(climb&&propHeight(px,pz)>from.y+STEP_LIMIT+.03)return
     if(cost>0&&cost>=initial||crowded(id,from,px,pz))return
   }
   return Vector3.create(from.x+x,from.y,from.z+z)
 }
 if(deck)return attempt(dx,dz)||from
 const sign=id%2?1:-1
 return attempt(dx,dz)||attempt(-dz*sign,dx*sign)||attempt(dz*sign,-dx*sign)||from
}


// Test the full movement segment, including the first frame before physics replies.
export function crossesWall(a:Point,b:Point,staticOnly=false){
 const dx=b.x-a.x,dz=b.z-a.z
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)*5))
 for(let i=0;i<=n;i++){
   const x=Math.floor(2*(a.x+dx*i/n)),z=Math.floor(2*(a.z+dz*i/n))
   if(x>=0&&x<960&&z>=0&&z<960&&(staticOnly?legacy(x/2,z/2)&&occupied(walls,x,z):blocked(x,z)))return true
 }
 return false
}
