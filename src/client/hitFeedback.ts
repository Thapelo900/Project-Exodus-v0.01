import { TargetVitals } from './enemyHealth'
import { playImpactSound } from './audio'

export const targetVitals=new TargetVitals()
let nextImpact=0
export function reportHit(id:string,hp:number,loss:number,metal:boolean){
  const now=Date.now()
  if(!targetVitals.confirm(id,hp,now,loss)||!loss||now<nextImpact)return
  nextImpact=now+75
  playImpactSound(metal)
}
