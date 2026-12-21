import { Vector3 } from '@dcl/sdk/math'
import { isOnMutantBridge, mutantSurfaceY, isOnMutantIslandGround, isInsideOutpost } from './config'
import { crossesWall, groundStep } from './groundNavigation'

type Jump={start:number,from:Vector3,to:Vector3}
type Motion={phase:number,rate:number,eligible:boolean,nextJump:number,jump?:Jump}
export class EnemyMotion {
 private kings=0
 private motion=new Map<number,Motion>()
 register(id:number,king:boolean){
  this.motion.set(id,{phase:Math.random()*2*Math.PI,rate:(Math.random()<.5?-1:1)*(.32+Math.random()*.45),
    eligible:king&&this.kings++%3===2,nextJump:Date.now()+1500+Math.random()*2000})
 }
 remove(id:number){this.motion.delete(id)}
 clear(){this.motion.clear();this.kings=0}
 angle(id:number,now:number){
  const state=this.motion.get(id)
  return state?state.phase+now*.001*state.rate:id*2.4
 }
 // Move along a time-based arc. Validate the landing and path before leaving the ground.
 leap(id:number,pose:{position:Vector3},target:Vector3|undefined,now:number,onJump:()=>void,onLand:()=>void){
  const state=this.motion.get(id)
  if(!state?.eligible)return false
  if(!state.jump){
   if(!target||now<state.nextJump||isOnMutantBridge(pose.position))return false
   const dx=target.x-pose.position.x,dz=target.z-pose.position.z,d=Math.hypot(dx,dz)
   if(d<10||d>26)return false
   const sign=state.rate<0?-1:1
   const x=pose.position.x+(dx*6+dz*sign*4)/d,z=pose.position.z+(dz*6-dx*sign*4)/d
   const to=Vector3.create(x,mutantSurfaceY({x,z}),z)
   state.nextJump=now+800
   if(!isOnMutantIslandGround(to)||isInsideOutpost(to)||isOnMutantBridge(to)||crossesWall(pose.position,to))return false
   const landing=groundStep(id,pose.position,to)
   if(Math.hypot(landing.x-x,landing.z-z)>.05)return false
   state.jump={start:now,from:Vector3.clone(pose.position),to}
   state.nextJump=now+8000+Math.random()*3000
   onJump()
  }
  const {from,to,start}=state.jump,t=Math.min(1,(now-start)/780)
  pose.position=Vector3.create(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t+4*4.2*t*(1-t),from.z+(to.z-from.z)*t)
  if(t>=1){state.jump=undefined;onLand()}
  return true
 }
}
