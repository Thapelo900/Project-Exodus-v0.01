const fs=require('fs'), assert=require('node:assert/strict')
const code=fs.readFileSync(require('../scene.json').main,'utf8').split('//# sourceMappingURL')[0]
const services=new Proxy({},{get:()=>async()=>({data:{userId:'0x'+'1'.repeat(40),displayName:'test'},realmInfo:{isPreview:true},platform:'desktop',incomingMessages:[],events:[],isServer:true})})
const load=new Function('require','module','exports','assert',code+`
return async()=>{
 await main()
 async function add(n,mode='coop-bots'){
   const a='0x'+String(n).repeat(40),avatar=engine.addEntity()
   PlayerIdentityData2.create(avatar,{address:a,isGuest:false})
   Transform2.create(avatar,{position:{x:96,y:1.6,z:112}})
   await loadPlayer(a,'Runner'+n,mode)
   syncJoinedMission(a)
   return a
 }
 function launch(){
   MatchState.getMutable(matchEntity).startsAt=1
   serverSystem(.01)
   assert.equal(MatchState.get(matchEntity).phase,'active')
   assert(activeEnemyCount()>0)
 }
 const one=await add(1)
 startCountdown('coop-bots','normal',1)
 launch()
 const original=listed()[0],first=bots.values().next().value
 const count=activeEnemyCount()
 BotState.getMutable(first).hp=9
 const two=await add(2)
 assert.equal(MatchState.get(matchEntity).phase,'lobby')
 assert.equal(activeEnemyCount(),0)
 chooseSession(two,{action:'start',index:1})
 assert.equal(listed().length,1,'lock rejected')
 chooseSession(two,{action:'start',index:0})
 launch()
 const other=listed().find(r=>r.id!==original.id)
 assert(other)
 assert.equal(activeEnemyCount(),count)
 assert(![...bots.values()].includes(first))
 const three=await add(3)
 chooseSession(three,{action:'join',id:original.id})
 assert.equal(BotState.get(first).hp,9)
 assert.equal(activeEnemyCount(),count)
 assert.equal(joinedPlayerCount(),2)
 for(const e of bots.values())BotState.getMutable(e).active=false
 tickBattles(.01)
 assert.equal(clientProgress.get(one).missionAcceptedIndex,1)
 assert.equal(clientProgress.get(three).missionAcceptedIndex,1)
 assert.equal(clientProgress.get(two).missionAcceptedIndex,0)
 selectPlayer(two)
 assert.equal(activeEnemyCount(),count)
 const four=await add(4,'solo-bots')
 startCountdown('solo-bots','normal')
 chooseSession(four,{action:'join',id:other.id})
 assert.equal(joinedPlayerCount(),2)
 const five=await add(5,'pvp')
 startCountdown('pvp','normal')
 chooseSession(five,{action:'start',index:0})
 assert.equal(MatchState.get(matchEntity).mode,'coop-bots')
 assert.equal(joinedPlayerCount(),1)
 tickBattles(.01)
 assert.equal(listed().length,3)
 console.log('Separate deployments, mission locks, live join, independent progress, switching from solo and PvP passed')
}`)
load(()=>services,{exports:{}},{},assert)().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
