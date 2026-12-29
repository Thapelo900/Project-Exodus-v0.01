const fs=require('fs'),assert=require('node:assert/strict')
const scene=require('../scene.json')
const source=fs.readFileSync(scene.main,'utf8').split('//# sourceMappingURL')[0]
const services=new Proxy({},{get:()=>async()=>({data:{userId:'0x1111111111111111111111111111111111111111',displayName:'test'},realmInfo:{isPreview:true},platform:'desktop',incomingMessages:[],events:[],isServer:false})})
const mod={exports:{}}
const run=new Function('require','module','exports','assert',source+`
 return async()=>{
  await main()
  const hooks=[]
  pointerEventsSystem.onPointerDown=(args,cb)=>hooks.push({...args,cb})
  installInteractions();installInteractions()
  assert.equal(hooks.length,8)
  for(const [key,field] of Object.entries({badge:'badgesOpen',gear:'inventoryOpen',shop:'shopOpen',mission:'missionTerminalOpen'})){
   for(const button of [InputAction.IA_PRIMARY,InputAction.IA_POINTER]){
    const hook=hooks.find(h=>h.entity===terminalInteractionTargets[key]&&h.opts.button===button)
    assert(hook,key)
    lastOpenAt=0;clientState[field]=false;hook.cb()
    assert(clientState[field],key)
   }
  }
  console.log('Four workstations opened by primary and pointer input, no duplicate bindings')
 }`)(()=>services,mod,mod.exports,assert)
run().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
