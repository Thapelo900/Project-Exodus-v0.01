const fs=require('fs'), assert=require('node:assert/strict')
const code=fs.readFileSync(require('../scene.json').main,'utf8').split('//# sourceMappingURL')[0]
const services=new Proxy({},{get:()=>async()=>({data:{userId:'0x'+'1'.repeat(40),displayName:'test'},realmInfo:{isPreview:true},platform:'desktop',incomingMessages:[],events:[],isServer:false})})
const load=new Function('require','module','exports','assert',code+`
return async()=>{
 await main()
 Object.assign(clientState,{joined:true,welcomeOpen:false,joining:false,insideOutpost:true,selectedMode:'coop-bots',completedGeneratedMissions:new Set()})
 const render=()=>outpostLobby(terminalMissionId)
 function find(node,key){
   if(!node||typeof node!=='object')return
   if(node.key===key)return node
   for(const child of [].concat(Array.isArray(node)?node:node.props?.children||[])){
     const hit=find(child,key)
     if(hit)return hit
   }
 }
 function click(key){
   const button=find(render(),key)
   assert(button,'missing '+key)
   button.props.onMouseDown()
 }
 open()
 assert(clientState.outpostLobbyOpen)
 click('m1')
 assert(!clientState.missionTerminalOpen)
 click('PETROL')
 click('gear')
 assert(clientState.inventoryOpen&&!clientState.outpostLobbyOpen)
 clientState.inventoryOpen=false
 open()
 click('m0')
 assert(clientState.missionTerminalOpen)
 clientState.missionTerminalOpen=false
 open()
 click('close')
 assert(!clientState.outpostLobbyOpen&&!InputModifier3.has(engine.PlayerEntity))
 coopSessions.rooms=[{id:'run-42',index:0,host:'Runner',players:2}]
 open()
 click('join')
 assert(coopSessions.pending)
 click('close')
 coopSessions.pending=false
 open()
 click('start')
 assert(coopSessions.pending)
 click('close')
 console.log('Outpost lobby open, lock, inventory, terminal, camera release, join and start passed')
}`)
load(()=>services,{},{},assert)().catch(e=>{console.error(e);process.exitCode=1})
