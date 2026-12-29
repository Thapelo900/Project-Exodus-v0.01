import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import worker,{ExodusSaves} from './worker.mjs'
const db=new DatabaseSync(':memory:')
const storage={sql:{exec:(q,...args)=>db.prepare(q).all(...args)},transactionSync(fn){
 db.exec('BEGIN')
 try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}
}}
let obj=new ExodusSaves({storage})
const env={SAVE_KEY:'test-server',ADMIN_KEY:'test-admin',SAVES:{idFromName:n=>n,get:()=>obj}}
const wallet='0x'+'1'.repeat(40),other='0x'+'2'.repeat(40)
const send=(path,data={},key=env.SAVE_KEY)=>worker.fetch(new Request('https://local/'+path,{method:'POST',headers:{authorization:'Bearer '+key},body:JSON.stringify({wallet,...data})}),env)
const state={schema:1,ops:{rp:25,periods:{},kingKills:0,squadCompleted:0},loadout:{equippedWeapon:'pulse-rifle',ammoRifle:5,ammoPistol:2,ammoShotgun:3,lifeCredits:1,medkits:1,water:1,shieldCells:1,bombs:1,materials:1,deaths:0,lifetimeKills:3,missionsCompleted:2,collectedMemoryIds:[1],collectedDataRamIds:[2],completedGeneratedMissions:[1],missionAcceptedIndex:1}}
assert.equal((await send('save',{},'')).status,401)
assert.equal((await send('admin/reset')).status,401)
assert.equal((await send('save',{rev:0,state:{}})).status,400)
assert.equal((await send('save',{rev:0,state})).status,200)
assert.equal((await (await send('save',{rev:0,state})).json()).duplicate,true)
obj=new ExodusSaves({storage})
assert.deepEqual((await (await send('load')).json()).state,state)
assert.equal((await (await send('load',{wallet:other})).json()).state,null)
const concurrent=await Promise.all([26,27].map(rp=>send('save',{rev:1,state:{...state,ops:{...state.ops,rp}}})))
assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409])
assert.equal((await send('save',{rev:2,state})).status,409)
assert.equal((await (await send('board')).json()).top.length,1)
const admin=(a,data={})=>send('admin/'+a,{reason:'test',...data},env.ADMIN_KEY)
assert.equal((await admin('reset',{rev:2})).status,400)
assert.equal((await admin('reset',{rev:2,confirm:'reset '+wallet+' 2'})).status,200)
assert.equal((await (await send('load')).json()).state,null)
assert.equal((await admin('restore',{rev:3,source:1,confirm:'restore '+wallet+' 3'})).status,200)
assert.deepEqual((await (await admin('inspect')).json()).state,state)
assert.equal((await (await admin('inspect')).json()).history.length,2)
const source=ts.transpileModule(readFileSync(new URL('../../src/server/cloud.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText
let pending=null,fail='',clock=0,writes=0
const sdk={EnvVar:{get:async()=>env.SAVE_KEY},Storage:{player:{get:async()=>pending,set:async(w,k,v)=>{pending=structuredClone(v);return true}}}}
function server(){
 const exports={}
 new Function('exports','require','fetch','Date',source)(exports,()=>sdk,async(url,opt)=>{
  if(fail==='offline')throw Error('offline')
  const r=await worker.fetch(new Request(url,opt),env)
  if(url.endsWith('/save')){
   writes++
   if(fail==='lost')throw Error('lost response')
  }
  return r
 },{now:()=>clock})
 return exports
}
let client=server()
fail='offline'
await assert.rejects(()=>client.openSave(other,()=>assert.fail('never import on a failed read')))
assert.equal(writes,0)
fail=''
await client.openSave(other,async()=>state)
const clone=structuredClone(state)
clone.ops.rp=40
fail='lost'
await client.queueSave(other,clone,assert.fail)
fail=''
clock+=60000
clone.ops.rp=55
await client.queueSave(other,clone,assert.fail)
assert.equal((await client.leaderboard(other)).me.rp,55)
assert.equal((await client.leaderboard(other)).me.rank,1)
fail='offline'
clone.ops.rp=65
await client.queueSave(other,clone,assert.fail)
fail=''
client=server()
assert.equal((await client.openSave(other,assert.fail)).ops.rp,65)
const stale=server()
await stale.openSave(other,assert.fail)
clone.ops.rp=80
await client.queueSave(other,clone,assert.fail)
let blocked=false
clone.ops.rp=90
await stale.queueSave(other,clone,()=>blocked=true)
assert.ok(blocked)
assert.equal((await client.leaderboard(other)).me.rp,80)
console.log('PASS SQLite, authentication, migration, isolation, duplicate/reordered saves, reconnect, leaderboard, failed reads, lost acknowledgements, journal recovery, admin confirmations and history')

// Exercise the compiled Decentraland room with mocked transport and SDK storage.
const code=readFileSync('bin/exodus.js','utf8').split('//# sourceMappingURL')[0]
const roomWallet='0x'+'3'.repeat(40)
const svc=new Proxy({},{get:()=>async()=>({realmInfo:{isPreview:false},data:{userId:roomWallet},platform:'desktop',incomingMessages:[],events:[],isServer:true})})
const legacy=new Map([['project-exodus-loadout',{...state.loadout,lifetimeKills:9}],['project-exodus-operations-v1',state.ops]])
const transport={EnvVar:sdk.EnvVar,Storage:{player:{get:async(w,k)=>legacy.get(k)??null,set:async(w,k,v)=>{legacy.set(k,v);return true}}}}
const boot=new Function('require','module','exports','fetch','transport','address',code+`
init_setup()
EnvVar=transport.EnvVar
Storage=transport.Storage
syncEntity=()=>{}
getAvatar=()=>123
PlayerIdentityData2={getOrNull:()=>({address,isGuest:false})}
let received={},sent=[]
room={onMessage:(name,f)=>received[name]=f,send:async(name,d)=>sent.push([name,d])}
executeTask=fn=>fn()
protectAuthoritativeState=()=>{}
setupServer()
let testRoomEntity;return {partsByPlayer,loadPlayer:async(...args)=>{testRoomEntity=await loadPlayer(...args)},savePlayer,sendProgress,clientProgress,opsRecords,received,sent,player:()=>PlayerState.getMutable(testRoomEntity)}
`)
function roomInstance(){
 const mod={exports:{}}
 return boot(()=>svc,mod,mod.exports,(url,opt)=>worker.fetch(new Request(url,opt),env),transport,roomWallet)
}
const roomA=roomInstance()
await roomA.loadPlayer(roomWallet,'Test')
assert.equal(roomA.player().kills,9)
roomA.player().materials=123
roomA.player().buildStock=17
roomA.player().jetpack=true
roomA.player().gas=40
roomA.partsByPlayer.set(roomWallet,{'1':['2','4','12']})
roomA.sendProgress(roomWallet,roomA.clientProgress.get(roomWallet))
assert.equal(JSON.parse(roomA.sent.at(-1)[1].payload).owner,roomWallet)
roomA.received.saveProgress({payload:JSON.stringify({owner:wallet,completedGeneratedMissions:[99]})},{from:roomWallet})
assert.deepEqual(roomA.clientProgress.get(roomWallet).completedGeneratedMissions,[1])
roomA.received.operationsRequest({action:'claimAll',id:'',rp:999999},{from:roomWallet})
assert.equal(roomA.opsRecords.get(roomWallet).rp,25)
await roomA.savePlayer(roomWallet)
const roomB=roomInstance()
await roomB.loadPlayer(roomWallet,'Test')
assert.equal(roomB.player().materials,123)
assert.equal(roomB.player().buildStock,17)
assert.deepEqual(roomB.partsByPlayer.get(roomWallet),{'1':['2','4','12']})
assert.equal(roomB.player().gas,40)
assert.equal(roomB.player().jetpack,true)
console.log('PASS cross-room building balance, mission claims, jetpack and fuel')
assert.equal(roomB.player().kills,9)
console.log('PASS compiled room migration, inventory restore, wallet ownership, forged claim rejection')
