const fs=require('fs'),assert=require('node:assert/strict')
const scene=JSON.parse(fs.readFileSync('scene.json','utf8'))
const code=fs.readFileSync(scene.main,'utf8').split('//# sourceMappingURL')[0]
const services=new Proxy({},{get:(_,k)=>async()=>({data:[],platform:'desktop',incomingMessages:[],events:[],isServer:false})})
async function run(){
const load=new Function('require','module','exports',code+'\n;return async()=>{await main(); return {clientState,hud,clientInputSystem,startIntroCinematic,finishIntroCinematic}}')
const mod={exports:{}}
const start=load(()=>services,mod,mod.exports)
const c=await start()
console.log('initial',c.clientState.welcomeOpen,c.clientState.joined)
assert(c.clientState.welcomeOpen&&c.hud())
c.clientInputSystem(.016)
c.clientState.welcomeLoadingUntil=Date.now()-1
c.clientInputSystem(.016)
assert(!c.clientState.welcomeOpen&&!c.clientState.joined&&c.hud())
console.log('mode menu reached')
let done=false
c.startIntroCinematic('coop-bots',()=>{done=true})
assert(c.clientState.cinematicActive&&c.hud())
c.finishIntroCinematic()
assert(done&&!c.clientState.cinematicActive)
console.log('cinematic entered and finished')
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})

