import { Vector3 } from '@dcl/sdk/math'

// Each swing locks a point in space so sidestepping during the animation matters.
export function swingTiming(variant:string){
  switch(variant){
    case 'berserker-mutant':return {reach:2.75,windup:480,recovery:800}
    case 'stalker-mutant':return {reach:2,windup:210,recovery:620}
    case 'infected-mutant':return {reach:2.3,windup:340,recovery:690}
    default:return {reach:2.2,windup:300,recovery:650}
  }
}
export function inStrikeArc(from:Vector3,aim:Vector3,target:Vector3,reach:number){
  const x=target.x-from.x,z=target.z-from.z,d=Math.hypot(x,z)
  const ax=aim.x-from.x,az=aim.z-from.z
  return d<=reach&&Math.abs(from.y-target.y)<2.4&&x*ax+z*az>=.52*d*Math.hypot(ax,az)
}

// Tangential movement plus a soft correction toward each drone's preferred range.
export function droneGoal(id:number,variant:string,from:Vector3,target:Vector3,range:number,now:number){
  const phase=now*.001+id*2.4
  const dx=from.x-target.x,dz=from.z-target.z,d=Math.hypot(dx,dz)
  const x=d>.01?dx/d:Math.cos(phase),z=d>.01?dz/d:Math.sin(phase)
  const radius=range*(variant==='support-drone'?.83:variant==='attack-drone'?.55:.69)
  const adjust=Math.max(-5,Math.min(5,radius-d)),side=(id%2?1:-1)*3
  return Vector3.create(from.x+x*adjust-z*side,7+id%4+Math.sin(phase)*1.15,from.z+z*adjust+x*side)
}
export function pursuitOffset(id:number,variant:string,from:Vector3,target:Vector3,angle:number,slot=0){
  const dx=target.x-from.x,dz=target.z-from.z,d=Math.hypot(dx,dz)
  if(d<.01)return {x:0,z:0}
  // Lead attacker closes directly. Following pairs fan out on opposite sides.
  if(slot===0&&variant!=='stalker-mutant')return {x:0,z:0}
  const side=(slot%2?1:-1)
  const width=variant==='stalker-mutant'?Math.min(6,d*.52):variant==='berserker-mutant'?0:Math.min(3+slot%4,d*(d>4?.44:.23))
  const lateral=side*width*(.85+.15*Math.sin(angle)+.12*(slot%3))
  return {x:-dz*lateral/d,z:dx*lateral/d}
}
