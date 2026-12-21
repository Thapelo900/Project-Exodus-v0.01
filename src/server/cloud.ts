import { EnvVar, Storage } from '@dcl/sdk/server'

const endpoint='https://project-exodus-save.hq-standings.workers.dev'
const journal='project-exodus-outbox-v1'
export type Snapshot={schema:1, loadout:any, ops:any}
type Session={rev:number, committed:string, next?:string, uncertain?:string, running?:Promise<void>, retry:number, failures:number, blocked:boolean}
const sessions=new Map<string,Session>()
let key=''
export class Conflict extends Error {}

async function request(path:string,body:object){
 if(!key)key=await EnvVar.get('PROJECT_EXODUS_SAVE_KEY')
 if(!key)throw Error('Missing room credential')
 const r=await fetch(endpoint+'/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)})
 if(r.status===409)throw new Conflict('Stale save')
 if(!r.ok){if(r.status===401)key='';throw Error('Exodus service '+r.status)}
 return await r.json()
}
function check(s:any){
 const p=s?.loadout,o=s?.ops
 const count=(n:any)=>Number.isSafeInteger(n)&&n>=0
 if(s?.schema!==1||!p||!o?.periods||!count(o.rp)||!count(o.kingKills)||!count(o.squadCompleted)
    ||!['pulse-rifle','rail-pistol','scattergun'].includes(p.equippedWeapon)
    ||!['lifetimeKills','missionsCompleted','lifeCredits','ammoRifle','ammoPistol','ammoShotgun','medkits','water','shieldCells','bombs','materials','deaths'].every(k=>count(p[k]))
    ||!['completedGeneratedMissions','collectedMemoryIds','collectedDataRamIds'].every(k=>Array.isArray(p[k]))
    ||!Number.isInteger(p.missionAcceptedIndex)||p.missionAcceptedIndex< -1||p.missionAcceptedIndex>99
    ||!Object.values(o.periods).every((v:any)=>v?.baseline&&Array.isArray(v.claimed)))throw Error('Invalid save')
}
async function write(wallet:string,rev:number,state:Snapshot){
 const result=await request('save',{wallet,rev,state})
 if(result?.rev!==rev+1)throw Error('Unconfirmed write')
 return result.rev as number
}
export async function openSave(wallet:string,legacy:()=>Promise<Snapshot>):Promise<Snapshot|null>{
 if(!/^0x[0-9a-f]{40}$/.test(wallet))throw Error('Invalid player')
 const prior=sessions.get(wallet)
 if(prior?.running)await prior.running
 if((prior?.next||prior?.uncertain)&&!prior.blocked)throw Error('Pending upload')
 const row=await request('load',{wallet})
 if(row?.wallet!==wallet||!Number.isSafeInteger(row.rev)||row.rev<0||!('state' in row))throw Error('Invalid read')
 let state=row.state,rev=row.rev
 if(state!==null){if(rev===0)throw Error("Invalid revision");check(state)}
 const pending=await Storage.player.get<{rev:number,state:Snapshot}>(wallet,journal,{fresh:true})
 if(pending&&pending.rev===rev){
  check(pending.state)
  rev=await write(wallet,rev,pending.state)
  state=pending.state
 }else if(rev===0&&state===null){
  state=await legacy()
  check(state)
  rev=await write(wallet,0,state)
 }
 // A tombstone has a positive revision. Never reimport legacy data after an admin reset.
 sessions.set(wallet,{rev,committed:JSON.stringify(state),retry:0,failures:0,blocked:false})
 return state
}

export function queueSave(wallet:string,state:Snapshot,conflict:()=>void){
 const s=sessions.get(wallet)
 if(!s||s.blocked)return
 const next=JSON.stringify(state)
 if(!s.running&&next===s.committed&&!s.next&&!s.uncertain)return
 s.next=next
 if(s.running)return s.running
 if(Date.now()<s.retry)return
 s.running=(async()=>{
  while(s.uncertain||s.next){
   const body=(s.uncertain??s.next)!
   if(!s.uncertain)s.next=undefined
   if(body===s.committed)continue
   try{
    const snapshot=JSON.parse(body)
    // Journal before dispatch. Only the matching cloud revision can replay after a crash.
    try{if(!await Storage.player.set(wallet,journal,{rev:s.rev,state:snapshot}))console.error('[SAVE] Journal unavailable')}catch{console.error('[SAVE] Journal unavailable')}
    s.rev=await write(wallet,s.rev,snapshot)
    s.uncertain=undefined
    s.committed=body
    s.failures=0
   }catch(e){
    if(e instanceof Conflict){s.blocked=true;conflict();return}
    // Retry the exact ambiguous request before sending any subsequent snapshot.
    s.uncertain=body
    s.retry=Date.now()+Math.min(60000,1000*Math.pow(2,++s.failures))
    console.error('[SAVE] Retry scheduled')
    return
   }
  }
 })().finally(()=>{s.running=undefined})
 return s.running
}
export function closeSave(wallet:string){
 const s=sessions.get(wallet)
 if(s&&!s.running&&!s.next&&!s.uncertain)sessions.delete(wallet)
}
export async function leaderboard(wallet:string){
 if(!sessions.has(wallet))throw Error('Not connected')
 return await request('board',{wallet})
}
