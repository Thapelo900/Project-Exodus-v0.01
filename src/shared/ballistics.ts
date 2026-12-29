import { Vector3, Quaternion } from '@dcl/sdk/math'
import { crossesWall } from './groundNavigation'

export type Zone={part:string,x:number,y:number,z:number,rx:number,ry:number,rz:number,critical:boolean}
function zone(part:string,x:number,y:number,z:number,rx:number,ry:number,rz:number,critical=false):Zone{
 return {part,x,y,z,rx,ry,rz,critical}
}
// Dimensions in world metres, before yaw. Render the same ellipsoids used by the server.
const human=[
 zone('head',0,1.68,.035,.18,.22,.19,true),
 zone('chest',0,1.26,0,.285,.36,.19),zone('hips',0,.91,0,.245,.225,.18)
]
const king=[
 zone('head',0,1.94,1.08,.49,.57,.53,true),
 zone('chest',0,1.86,.38,.69,.94,.67),zone('hips',0,1.06,0,.52,.62,.52),
 zone('tail',0,.72,-.68,.39,.39,.85),zone('tail',0,.55,-1.68,.23,.26,.61)
]
const drone=[
 zone('core',0,-.28,.53,.34,.35,.6,true),zone('hull',0,-.35,-.35,.48,.54,.76),
 zone('sensor',0,.22,0,.23,.33,.3),zone('hull',0,-.89,0,.27,.34,.33)
]
for(const sign of [-1,1]){
 const arm=sign<0?'leftArm':'rightArm',leg=sign<0?'leftLeg':'rightLeg'
 human.push(zone(arm,.34*sign,1.24,.035,.12,.33,.155),zone(arm,.36*sign,.98,.17,.115,.22,.19),
  zone(leg,.145*sign,.585,0,.136,.33,.175),zone(leg,.15*sign,.23,.05,.118,.255,.18))
 king.push(zone(arm,.73*sign,1.88,.41,.315,.69,.42),zone(arm,.77*sign,1.21,.56,.31,.42,.46),
  zone(leg,.31*sign,.57,.02,.255,.6,.32))
 drone.push(zone('rotor',sign*.64,-.31,.03,.29,.31,.84))
}
export function zones(variant:string){return variant==='king-mutant'?king:variant.endsWith('-drone')?drone:human}
export const bulletSpeed=(weapon:string)=>weapon==='pulse-rifle'?145:weapon==='rail-pistol'?113:98
export function detachable(part:string){return part==='head'||part.endsWith('Arm')||part.endsWith('Leg')}
export function hitZone(origin:Vector3,dir:Vector3,limit:number,pose:{position:Vector3,rotation:Quaternion},variant:string){
 const p=pose.position,q=pose.rotation
 const x=origin.x-p.x,y=origin.y-p.y,z=origin.z-p.z
 const along=-(x*dir.x+y*dir.y+z*dir.z)
 const radius=variant==='king-mutant'?4:2.25
 if(along< -radius||along>limit+radius||x*x+y*y+z*z-along*along>radius*radius)return
 const c=1-2*q.y*q.y,s=2*q.w*q.y
 const ox=c*x-s*z,oz=s*x+c*z,dx=c*dir.x-s*dir.z,dz=s*dir.x+c*dir.z
 let best:Zone|undefined,distance=limit
 for(const h of zones(variant)){
  const a=(ox-h.x)/h.rx,b=(y-h.y)/h.ry,f=(oz-h.z)/h.rz
  const u=dx/h.rx,v=dir.y/h.ry,w=dz/h.rz
  const A=u*u+v*v+w*w,B=a*u+b*v+f*w,C=a*a+b*b+f*f-1
  const disc=B*B-A*C
  if(disc<0||B>0&&C>0)continue
  const t=Math.max(0,(-B-Math.sqrt(disc))/A)
  if(t<=distance){best=h;distance=t}
 }
 return best?{zone:best,distance}:undefined
}
export function wallDistance(from:Vector3,dir:Vector3,length:number){
 const at=(d:number)=>Vector3.add(from,Vector3.scale(dir,d))
 if(!crossesWall(from,at(length),true))return Infinity
 let lo=0,hi=length
 for(let n=0;n<7;n++){const mid=(lo+hi)/2;if(crossesWall(from,at(mid),true))hi=mid;else lo=mid}
 return hi
}
