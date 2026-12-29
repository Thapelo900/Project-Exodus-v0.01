import { BuildKind, mutantSurfaceY } from './config'
import { Vector3 } from '@dcl/sdk/math'

export function inYard(x:number,z:number){return Math.abs(x-120)<=22&&Math.abs(z-380)<=22}
export const furnishings={bench:[2.65,1.84,1.16],chair:[1.09,1.5,.9],bed:[1.65,.89,2.66]}
export const storeys=6
export function blueprint(kind:BuildKind,x:number,z:number,angle:number,level:number){
 const yaw=((Math.round(angle/90)%4)+4)%4*90
 const wall=kind==='wall'
 const sx=wall&&yaw%180?2:0,sz=wall&&!sx?2:0
 x=Math.round((x-sx)/4)*4+sx
 z=Math.round((z-sz)/4)*4+sz
 const yard=inYard(x,z)
 const ground=yard?1.50:mutantSurfaceY({x,z})
 const deck=ground+level*3.2
 const furniture=kind==="bench"||kind==="chair"||kind==="bed"?furnishings[kind]:undefined
 const position=Vector3.create(x,deck+(furniture ? .19 : 0)+(kind==='platform'?.09:0),z)
 const size=furniture?Vector3.create(furniture[0],furniture[1],furniture[2]):wall?Vector3.create(4,3.15,.28):kind==='platform'?Vector3.create(4,.2,4):Vector3.create(4,.2,5.12)
 return {furniture,position,yaw,ground,yard,size,deck}
}
