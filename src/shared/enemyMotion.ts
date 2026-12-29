import { Vector3 } from '@dcl/sdk/math'
import { isOnMutantBridge, mutantSurfaceY, isOnMutantIslandGround, isInsideOutpost } from './config'
import { pavementHeight } from './metro'
import { crossesWall, groundStep, propHeight } from './groundNavigation'

// The king has a wider stance than an avatar. Sample both feet across kerb edges.
// At 10x render scale the walking clip's planted sole is ~4 cm below its pivot.
export function mutantFootY(p:{x:number,z:number},king=false){
 const {x,z}=p
 let y=Math.max(mutantSurfaceY(p),propHeight(x,z)||-Infinity,pavementHeight(x,z)||-Infinity)
 if(!king)return y
 for(const [dx,dz] of kingStance){
  const px=x+dx,pz=z+dz
  const foot=Math.max(mutantSurfaceY({x:px,z:pz}),pavementHeight(px,pz)||-Infinity)
  if(foot-y<.28)y=Math.max(y,foot)
 }
 return y+.04
}
const kingStance=[[.42,0],[-.42,0],[0,.42],[0,-.42]]
export const SLAM_RADIUS=3
export const SLAM_MS=1250
export function slamHits(center:Vector3,p:Vector3){
 return Math.hypot(center.x-p.x,center.z-p.z)<=SLAM_RADIUS&&Math.abs(center.y-p.y)<2.4&&!isInsideOutpost(p)&&!crossesWall(center,p)
}
export function droneInterval(variant:string,id:number){
 return (variant==='attack-drone'?1350:variant==='support-drone'?2400:1850)+(id*97)%251
}
type Jump={start:number,from:Vector3,to:Vector3}
type Motion={phase:number,rate:number,eligible:boolean,nextJump:number,jump?:Jump}
export class EnemyMotion {
 private kings=0
 private nextSlam=0
 private motion=new Map<number,Motion>()
 register(id:number,king:boolean){
  this.motion.set(id,{phase:Math.random()*2*Math.PI,rate:(Math.random()<.5?-1:1)*(.32+Math.random()*.45),
    eligible:king&&this.kings++%3===2,nextJump:Date.now()+1500+Math.random()*2000})
 }
 remove(id:number){this.motion.delete(id)}
 clear(){this.motion.clear();this.kings=0;this.nextSlam=0}
 angle(id:number,now:number){
  const state=this.motion.get(id)
  return state?state.phase+now*.001*state.rate:id*2.4
 }
 // Lock the landing before takeoff. A second King cannot stack a slam on the same frame.
 leap(id:number,pose:{position:Vector3},target:Vector3|undefined,now:number,onJump:()=>void,onLand:(to:Vector3)=>void,warn:(to:Vector3)=>void){
  const state=this.motion.get(id)
  if(!state?.eligible)return false
  if(!state.jump){
   if(!target||now<state.nextJump||now<this.nextSlam||isOnMutantBridge(pose.position))return false
   const d=Math.hypot(target.x-pose.position.x,target.z-pose.position.z)
   if(d<6||d>18)return false
   const to=Vector3.create(target.x,mutantFootY(target,true),target.z)
   state.nextJump=now+500
   if(!isOnMutantIslandGround(to)||isInsideOutpost(to)||isOnMutantBridge(to)||crossesWall(pose.position,to))return false
   if(Math.abs(to.y-target.y)>2.4)return false
   const landing=groundStep(id,pose.position,to)
   if(Math.hypot(landing.x-to.x,landing.z-to.z)>.05)return false
   state.jump={start:now,from:Vector3.clone(pose.position),to}
   this.nextSlam=now+2200
   state.nextJump=now+9000+Math.random()*3000
   onJump()
  }
  const {from,to,start}=state.jump,t=Math.min(1,(now-start)/SLAM_MS)
  warn(to)
  pose.position=Vector3.create(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t+4*4.2*t*(1-t),from.z+(to.z-from.z)*t)
  if(t>=1){state.jump=undefined;onLand(to)}
  return true
 }
}
