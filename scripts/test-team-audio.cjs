const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript')
const shots=[],audio={},arsenal={newGuns:{viper:{},spectre:{},nova:{},talon:{},arc:{}}}
let id=0
const sdk={engine:{PlayerEntity:0,addEntity:()=>++id},Transform:{create(){},getOrNull:()=>({position:{x:0}})},
 AudioSource:{create(){},getMutable:()=>{const clip={};shots.push(clip);return clip}}}
const deps={'../shared/arsenal':arsenal,'../shared/config':{isWeaponId:w=>['pulse-rifle','rail-pistol','scattergun'].includes(w)},
 '@dcl/sdk/ecs':sdk,'@dcl/sdk/math':{Vector3:{Zero:()=>({}),distance:(a,b)=>Math.abs(a.x-b.x)}}}
Function('require','exports',ts.transpile(fs.readFileSync('src/client/audio.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(k=>deps[k],audio)
const guns={'pulse-rifle':'rifle','rail-pistol':'pistol',scattergun:'shotgun',viper:'viper',spectre:'spectre',nova:'nova',talon:'talon',arc:'arc'}
let seq=0
for(const [gun,clip] of Object.entries(guns)){
 const start=shots.length
 const event={id:++seq,playerId:'PLAYER1',gun,origin:{x:1}}
 audio.hearTeamShot(event,'player1')
 assert.equal(shots.length,start)
 audio.hearTeamShot(event,'player2')
 audio.hearTeamShot(event,'player2')
 assert.equal(shots.length,start+1)
 const near=shots.at(-1)
 assert.equal(near.audioClipUrl,'assets/Audio/User/'+clip+'-shot.mp3')
 assert(fs.existsSync(near.audioClipUrl))
 audio.hearTeamShot({...event,playerId:'player2',origin:{x:450}},'player1')
 assert(shots.at(-1).volume>0&&shots.at(-1).volume<near.volume)
}
console.log('Eight weapon sounds, both directions, distant shots, local echo and replay suppression passed')
