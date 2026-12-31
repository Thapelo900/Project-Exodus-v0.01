import { islandAt, vehicleWall } from './groundNavigation'
import { mutantSurfaceY, isOnMutantBridge } from './config'
import { city } from './metroLayout'
import { demolished, pavementHeight } from './metro'

export type TaxiPose = {x:number,z:number,yaw:number}
export const parking = new Map<number,TaxiPose>()
// The last three cars are added after layout generation to keep persistent plot IDs stable.
export const routes=new Map<number,{x:number,z:number,model:string}>()
for(const [x,z,model] of [[230,184.5,'Taxi'],[270,184.5,'Rover'],[230,224.5,'Courier']] as const){
 const id=city.length
 routes.set(id,{x,z,model})
 city.push({kind:'Taxi',x,z:z-10,y:pavementHeight(x,z-10),yaw:0,w:4.4,h:2.1,d:1.9,hp:80,scale:1})
}
export const vehicleName=(id:number)=>routes.get(id)?.model??'Taxi'
// Only moving vehicles need a dynamic scan. Static props are indexed once.
const blocks=new Map<number,number[]>()
const key=(x:number,z:number)=>Math.floor(x/10)+64*Math.floor(z/10)
const empty:number[]=[]
city.forEach((p,i)=>{
 if(p.kind==='Taxi')parking.set(i,{x:p.x,z:p.z,yaw:p.yaw})
 if(p.kind==='Taxi'||(!p.hp&&p.kind!=='Range'&&p.kind!=='Standard'))return
 for(let x=Math.floor((p.x-p.w/2-2)/10);x<=Math.floor((p.x+p.w/2+2)/10);x++)
  for(let z=Math.floor((p.z-p.d/2-2)/10);z<=Math.floor((p.z+p.d/2+2)/10);z++){
   const k=x+64*z,bucket=blocks.get(k)??[]
   bucket.push(i);blocks.set(k,bucket)
  }
})

export function offset(p:TaxiPose,forward:number,side:number){
 const a=p.yaw*Math.PI/180
 return {x:p.x+Math.cos(a)*forward+Math.sin(a)*side,z:p.z-Math.sin(a)*forward+Math.cos(a)*side}
}
export function taxiGround(x:number,z:number){if(x<1||z<1||x>479||z>479)return 0
 const p={x,z}
 if(isOnMutantBridge(p))return 2.18
 const road=pavementHeight(x,z)
 if(road)return road
 const height=mutantSurfaceY(p)
 return islandAt(x,z)||height>1.21?Math.max(0,height):0}
export function setTaxiPose(id:number,pose:TaxiPose) {
 const p=city[id]
 if(p?.kind!=='Taxi')return
 p.x=pose.x;p.z=pose.z;p.yaw=pose.yaw
 p.y=taxiGround(p.x,p.z)||1.2
 // The combat index uses axis-aligned boxes. Update its broad phase as the body turns.
 const angle=p.yaw*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
 p.w=4.4*c+1.9*s;p.d=4.4*s+1.9*c
}
export function insideCab(p:TaxiPose,x:number,z:number,margin=0){
 const a=p.yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 return Math.abs((x-p.x)*c-(z-p.z)*s)<2.2+margin&&Math.abs((x-p.x)*s+(z-p.z)*c)<.95+margin
}
export function clearPoint(id:number,x:number,z:number,r:number) {
 if(!taxiGround(x,z)||vehicleWall(x,z))return false
 for(const i of parking.keys()){
  if(i!==id&&Math.abs(city[i].x-x)<5&&Math.abs(city[i].z-z)<5&&!demolished.has(i)&&insideCab(city[i],x,z,r))return false
 }
 return propAt(x,z,r)===undefined
}
function propAt(x:number,z:number,r:number){
 for(const i of blocks.get(key(x,z))??empty){
  if(demolished.has(i))continue
  const p=city[i]
  if(p.kind==='Pine'||p.kind==='Canopy'){if(Math.hypot(x-p.x,z-p.z)<.26+r)return i;continue}
  if(Math.abs(x-p.x)<p.w*.5+r&&Math.abs(z-p.z)<p.d*.5+r)return i
 }
}
export function drivable(id:number,pose:TaxiPose){
 for(const distance of [-1.34,0,1.34]){
  const point=offset(pose,distance,0)
  if(!clearPoint(id,point.x,point.z,1.04))return false
  for(const side of [-.85,.85]){
   const q=offset(pose,distance,side)
   if(!taxiGround(q.x,q.z)||vehicleWall(q.x,q.z))return false
  }
 }
 return true
}
export function clearRoute(id:number,a:TaxiPose,b:TaxiPose) {
 const steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.32))
 for(let k=1;k<=steps;k++){
  const t=k/steps
  if(!drivable(id,{x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),yaw:a.yaw+t*(b.yaw-a.yaw)}))return false
 }
 return true
}


export const circuit=48+8*Math.PI
export function trafficPose(id:number,d:number):TaxiPose{
 const center=routes.get(id)!
 const span=circuit/4,side=Math.floor((d%circuit)/span),s=d%span
 const a=Math.max(0,s-12)/4
 const x=Math.min(s,12)-6+4*Math.sin(a),z=-6-4*Math.cos(a)
 const theta=side*Math.PI/2
 return {x:center.x+x*Math.cos(theta)-z*Math.sin(theta),z:center.z+x*Math.sin(theta)+z*Math.cos(theta),yaw:-(theta+a)*180/Math.PI}
}
export function advanceTraffic(id:number,distance:number,dt:number){
 const next=(distance+Math.min(dt,.2)*4.5)%circuit
 const pose=trafficPose(id,next)
 if(!drivable(id,pose))return distance
 setTaxiPose(id,pose)
 return next
}

export function bumperTarget(p:TaxiPose,reverse:boolean){
 const bumper=offset(p,reverse?-1.65:1.65,0)
 const i=propAt(bumper.x,bumper.z,1.08)
 return i!==undefined&&city[i].hp>0?i:undefined
}
export function vehicleDamage(speed:number){
 return speed<4?0:Math.round(Math.min(12,speed)**2*1.65)
}
export function struckByCar(p:TaxiPose,y:number,enemy:{x:number,y:number,z:number}){
 return enemy.y>=y-1.2&&enemy.y<y+1.95&&insideCab(p,enemy.x,enemy.z,.34)
}

// Sample the whole accepted path, including the last stretch before a wall.
export function crossedByCar(start:TaxiPose,end:TaxiPose,y:number,enemy:{x:number,y:number,z:number}){
 const dx=end.x-start.x,dz=end.z-start.z,turn=((end.yaw-start.yaw)%360+540)%360-180
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.6))
 for(let i=0;i<=steps;i++){
  const t=i/steps
  if(struckByCar({x:start.x+dx*t,z:start.z+dz*t,yaw:start.yaw+turn*t},y,enemy))return true
 }
 return false
}
export function runOverDamage(damage:number,bot:{hp:number,variant:string}){
 return damage>0 ? Math.max(bot.hp,damage) : 0
}
