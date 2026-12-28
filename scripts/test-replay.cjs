const fs=require('fs'),assert=require('node:assert/strict')
const scene=require('../scene.json')
assert(scene.authoritativeMultiplayer)
const code=fs.readFileSync(scene.main,'utf8').split('//# sourceMappingURL')[0]
assert(code.includes('function clientInputSystem('),'Run after SDK build, before minification')
async function boot(server){
 const services=new Proxy({},{get:()=>async()=>({data:{userId:'0x1111111111111111111111111111111111111111',displayName:'test'},platform:'desktop',incomingMessages:[],events:[],isServer:server})})
 const load=new Function('require','module','exports',code.replace('room.onMessage("actionResult", (data) => {','room.onMessage("actionResult", capture = (data) => {')+`
 var capture
 return async()=>{await main()
 if(${server})return {match:MatchState.get(matchEntity),tick:serverSystem}
 const sent=[]
 let player,match
 getLocalPlayerState=()=>player
 getMatchState=()=>match
 isStateSyncronized=()=>!!match
 room.send=async(kind,data)=>sent.push({kind,data})
 return {s:clientState,hud,lobby,elimination,requestRespawn,sent,result:capture,
 tick:()=>clientInputSystem(.016),connect:()=>{match={heartbeat:Date.now(),round:1,phase:'active',announcement:''}},
 player:p=>{player=p},finishIntroCinematic}
 }`)
 const mod={exports:{}}
 return load(()=>services,mod,mod.exports)()
}
async function run(){
 const server=await boot(true)
 assert.equal(server.match.phase,'lobby')
 assert(server.match.heartbeat)
 console.log('Server startup passed')
 for(const mobile of [false,true]){
 const c=await boot(false),s=c.s
 s.welcomeOpen=false;s.isMobile=mobile
 const play=()=>{c.lobby().props.children.flat().filter(Boolean).at(-1).props.onMouseDown();c.finishIntroCinematic()}
 play()
 s.joinStartedAt-=15000;c.tick()
 assert(s.joining&&!s.localSolo&&!s.joined&&c.hud())
 s.joinStartedAt-=16000;c.tick()
 assert(!s.joining&&s.connectionError&&c.lobby())
 c.result({action:'join',ok:true,detail:'late'})
 assert(!s.joined)
 c.connect()
 for(const choice of ['continue','rejoin','outpost','outpost']){
 if(!s.joined){
 play();c.tick()
 assert.equal(c.sent.at(-1).kind,'joinMatch')
 c.player({alive:true,joined:true})
 c.result({action:'join',ok:true,detail:'Ready'})
 }
 assert(s.joined&&!s.localSolo)
 s.insideOutpost=false;c.player({alive:false,joined:true})
 assert(c.elimination())
 c.requestRespawn(choice)
 assert.deepEqual(c.sent.at(-1),{kind:'respawnPlayer',data:{choice}})
 c.player({alive:true,joined:choice!=='outpost'})
 c.result({action:'respawn',ok:true,detail:choice})
 assert.equal(s.joined,choice!=='outpost')
 assert(!c.elimination()&&c.hud())
 if(choice==='continue'){
 s.heartbeatObservedAt-=9000;c.tick();assert(s.joining&&!s.joined)
 s.lastHeartbeat=-1;c.tick();assert.equal(c.sent.at(-1).kind,'joinMatch')
 c.result({action:'join',ok:true,detail:'Reconnected'})
 }
 }
 console.log(mobile?'mobile':'desktop','timeout, reconnect and replay passed')
 }
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
