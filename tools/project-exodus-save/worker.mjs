const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}})
const bad=(error,status=400)=>reply({error},status)
const num=n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647
const ids=(a,max)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(n=>num(n)&&n>0&&n<=max)
function valid(s){
 const p=s?.loadout,o=s?.ops
 return s?.schema===1 && p && o && ['pulse-rifle','rail-pistol','scattergun'].includes(p.equippedWeapon)
 && ['lifetimeKills','missionsCompleted','lifeCredits','ammoRifle','ammoPistol','ammoShotgun','medkits','water','shieldCells','bombs','materials','deaths'].every(k=>num(p[k]))
 && ids(p.completedGeneratedMissions,100)&&ids(p.collectedMemoryIds,10)&&ids(p.collectedDataRamIds,14)
 && Number.isInteger(p.missionAcceptedIndex)&&p.missionAcceptedIndex>=-1&&p.missionAcceptedIndex<100
 && num(o.rp)&&num(o.kingKills)&&num(o.squadCompleted)&&o.periods&&typeof o.periods==='object'&&!Array.isArray(o.periods)
 && Object.values(o.periods).every(v=>v?.baseline&&Array.isArray(v.claimed)&&new Set(v.claimed).size===v.claimed.length)
}
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname
  if(path==='/health')return reply({configured:!!(env.SAVE_KEY&&env.ADMIN_KEY&&env.SAVES)})
  const admin=path.startsWith('/admin/')
  const key=admin?env.ADMIN_KEY:env.SAVE_KEY
  if(!key||req.headers.get('Authorization')!=='Bearer '+key)return bad('Unauthorized',401)
  if(req.method!=='POST')return bad('POST required',405)
  if(!['/load','/save','/board','/admin/inspect','/admin/reset','/admin/restore'].includes(path))return bad('Unknown route',404)
  if(Number(req.headers.get('content-length'))>32768)return bad('Too large',413)
  const stub=env.SAVES.get(env.SAVES.idFromName('project-exodus-v1'))
  return stub.fetch(req)
 }
}
export class ExodusSaves {
 constructor(ctx){
  this.storage=ctx.storage
  this.sql=ctx.storage.sql
  this.sql.exec('CREATE TABLE IF NOT EXISTS players(wallet TEXT PRIMARY KEY, rev INTEGER, body TEXT, rp INTEGER, kills INTEGER, missions INTEGER, updated INTEGER)')
  this.sql.exec('CREATE INDEX IF NOT EXISTS ranking ON players(rp DESC,kills DESC,missions DESC,wallet)')
  this.sql.exec('CREATE TABLE IF NOT EXISTS versions(wallet TEXT,rev INTEGER,body TEXT,at INTEGER,protected INTEGER,PRIMARY KEY(wallet,rev))')
  this.sql.exec('CREATE TABLE IF NOT EXISTS audit(wallet TEXT,rev INTEGER,action TEXT,source INTEGER,reason TEXT,at INTEGER,PRIMARY KEY(wallet,rev))')
 }
 async fetch(req){
  let input
  try{const raw=await req.text();if(raw.length>32768)return bad('Too large',413);input=JSON.parse(raw)}catch{return bad('Invalid JSON')}
  if(!/^0x[0-9a-f]{40}$/.test(input?.wallet)||typeof input.wallet!=='string')return bad('Wallet required')
  return this.storage.transactionSync(()=>this.apply(new URL(req.url).pathname,input))
 }
 apply(path,{wallet:w,rev,state,confirm,source,reason}){
  const rows=(q,...args)=>[...this.sql.exec(q,...args)]
  const old=rows('SELECT * FROM players WHERE wallet=?',w)[0]
  const current=old?.rev??0
  const snapshot=()=>({wallet:w,rev:current,state:old?.body?JSON.parse(old.body):null})
  if(path==='/load')return reply(snapshot())
  if(path==='/admin/inspect')return reply({...snapshot(),versions:rows('SELECT rev,at,protected FROM versions WHERE wallet=? ORDER BY rev DESC',w),history:rows('SELECT * FROM audit WHERE wallet=? ORDER BY rev DESC',w)})
  if(path==='/board'){
   const top=rows("SELECT substr(wallet,1,6)||'...'||substr(wallet,-4) AS tag,rp,kills,missions FROM players WHERE body IS NOT NULL ORDER BY rp DESC,kills DESC,missions DESC,wallet LIMIT 10")
   const me=old?.body?{rp:old.rp,kills:old.kills,missions:old.missions,rank:1+rows('SELECT count(*) n FROM players WHERE body IS NOT NULL AND (rp,kills,missions)>(?,?,?)',old.rp,old.kills,old.missions)[0].n}:null
   return reply({top,me})
  }
  const admin=path.startsWith('/admin/')
  let body=JSON.stringify(state)
  if(!admin&&path==='/save'&&old?.body&&rev===current-1&&body===old.body)return reply({rev:current,duplicate:true})
  if(rev!==current)return bad('Stale revision',409)
  const now=Date.now()
  if(admin){
   const action=path.slice(7)
   if(!old||confirm!==action+' '+w+' '+rev||typeof reason!=='string'||!reason.trim()||reason.length>240)return bad('Confirmation and reason required')
   if(action==='reset'){body=null;state=null}
   else if(action==='restore'&&num(source)){
    body=rows('SELECT body FROM versions WHERE wallet=? AND rev=?',w,source)[0]?.body
    if(!body)return bad('Missing backup',404)
    state=JSON.parse(body)
   }else return bad('Invalid action')
   rows('INSERT INTO audit VALUES(?,?,?,?,?,?)',w,current+1,action,action==='reset'?null:source,reason,now)
  }else{
   if(path!=='/save'||!valid(state))return bad('Invalid snapshot')
   if(old?.body&&(old.rp>state.ops.rp||old.kills>state.loadout.lifetimeKills||old.missions>state.loadout.missionsCompleted))return bad('Progress regression',409)
  }
  if(old?.body){
   rows('INSERT INTO versions VALUES(?,?,?,?,?)',w,current,old.body,now,admin?1:0)
   rows('DELETE FROM versions WHERE wallet=? AND protected=0 AND rev<=?',w,current-20)
  }
  rows('INSERT OR REPLACE INTO players VALUES(?,?,?,?,?,?,?)',w,current+1,body,state?.ops.rp??0,state?.loadout.lifetimeKills??0,state?.loadout.missionsCompleted??0,now)
  return reply({rev:current+1})
 }
}
