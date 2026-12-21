// Shared pacing for both simulation modes. Never queue delayed damage.
export const RELOAD_MS=1100
type Budget={time:number,available:number}
const pressure=new Map<string,Budget>()
export function resetPressure(id:string){pressure.delete(id)}
export function pacedDamage(id:string,amount:number,now=Date.now()){
 if(!Number.isFinite(amount)||amount<=0)return 0
 const b=pressure.get(id)??{time:now,available:8}
 b.available=Math.min(8,b.available+Math.max(0,now-b.time)/100)
 b.time=now
 const accepted=Math.min(Math.floor(b.available),Math.ceil(amount))
 b.available-=accepted
 pressure.set(id,b)
 return accepted
}
